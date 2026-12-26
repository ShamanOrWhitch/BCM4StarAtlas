#!/usr/bin/env node
// IDEA-157, step 3: the pipes of the hold in the running game: the layer view, its portions, a pipe broken by a hole and mended by the Crew.
// BCM_PIPES_SHIP=plain (default), calico or phone (plain ship, 375×812, by touch only).
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-pipes-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const ship = ["calico", "phone"].includes(process.env.BCM_PIPES_SHIP) ? process.env.BCM_PIPES_SHIP : "plain", phone = ship === "phone", url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/hold-pipes/", root); await mkdir(out, { recursive: true });
const report = { ship, status: "FAIL", errors: [] }, browser = await chromium.launch({ ...qaBrowser() });
const context = await browser.newContext(phone ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage(); page.setDefaultTimeout(45000); page.on("pageerror", (e) => report.errors.push(e.message));
const began = Date.now(), shot = (name) => { console.log(((Date.now() - began) / 1000).toFixed(0) + "s", name); return page.screenshot({ path: fileURLToPath(new URL(ship + "-" + name + ".png", out)), timeout: 15000 }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0])); };
page.on("crash", () => { console.log(JSON.stringify({ ...report, failure: "the tab crashed" }, null, 2)); process.exit(1); });
// A gamepad that only has its left stick pressed when the probe says so.
await page.addInitScript(() => { window.__l3 = false; window.__pad = false; navigator.getGamepads = () => (window.__pad ? [{ connected: true, index: 0, id: "probe", mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 10 && window.__l3, value: i === 10 && window.__l3 ? 1 : 0 })) }] : []); });
// The bed waits for its water, so that the first portions run at once.
await page.addInitScript(() => { const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return get.call(this, k) ?? (String(k).startsWith("bcm-hold-life-1:") ? JSON.stringify({ meals: 6, garden: { stage: "sown" } }) : null); }; });
const life = () => page.evaluate(() => window.BCMHullDive.life()), press = (loc) => (phone ? loc.tap() : loc.click());
const until = (test, arg) => page.waitForFunction(test, arg, { polling: 50 });
try {
  if (ship === "calico") {
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!window.THREE?.GLTFLoader && !!window.BCMHoldLife);
    await page.locator('[data-calico-entry="start"]').click();
    await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
    await page.locator("[data-calico-hold-entry]").click();
  } else {
    await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
    await page.goto(url.href + (url.search ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded" });
    await press(page.locator(".bcm-mini-sim-start").first()); await press(page.locator("[data-crew-start]").first());
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive);
    await page.waitForTimeout(1500); await page.keyboard.press("u");
  }
  await until(() => window.BCMHullDive?.life?.()?.figures >= 1);
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (await wide.isVisible().catch(() => false)) await press(wide);
  await page.waitForTimeout(2000); await shot("1-plain-view"); assert.equal((await life()).layer, false);
  // The layer opens from each control.
  await press(page.locator("[data-hull-pipes]")); await until(() => window.BCMHullDive.life().layer); report.button = true;
  if (!phone) {
    await page.keyboard.press("l"); await until(() => !window.BCMHullDive.life().layer); report.key = true;
    await page.evaluate(() => { window.__pad = true; }); await page.waitForTimeout(200); await page.evaluate(() => { window.__l3 = true; }); await until(() => window.BCMHullDive.life().layer);
    await page.evaluate(() => { window.__l3 = false; }); await page.waitForTimeout(200); await page.evaluate(() => { window.__pad = false; }); report.pad = true; assert.equal((await life()).layer, true, "one press toggled twice");
  }
  // Somebody flushes or waters: the portions run.
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 8; }); const sent = (await life()).pipes.map((q) => q.sent);
  await until((was) => window.BCMHullDive.life().pipes.some((q, i) => q.line === "clean" && q.sent > was[i] + 1), sent);
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 0.2; }); await page.waitForTimeout(900); report.portions = (await life()).portions; await shot("2-layer"); assert.ok(report.portions > 4);
  // A hole in the stern: the pipe over it breaks. Nobody mends while time stands still.
  await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 20; p.breach = 0.4; });
  await until(() => window.BCMHullDive.life().pipes.some((q) => q.broken !== null));
  await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 100; p.breach = 0; window.BCM_LIFE_SPEED = 1; });
  await until(() => window.BCMHullDive.life().pipes.some((q) => q.spill > 0.15)); report.leak = (await life()).pipes.find((q) => q.broken !== null); await shot("3-leak-in-layer");
  await press(page.locator("[data-hull-pipes]")); await until(() => !window.BCMHullDive.life().layer); await page.waitForTimeout(300); await shot("4-leak-plain-view");
  await until(() => window.BCMHullDive.life().people.some((p) => p.doing === "mend")); await page.waitForTimeout(1200); await shot("5-mending");
  await until(() => window.BCMHullDive.life().pipes.every((q) => q.broken === null && !q.spill)); const w = (await life()).water;
  assert.ok(Math.abs(w.clean + w.dirty + w.bed - w.total) < 1e-6); assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e?.stack || e); report.life = await life().catch(() => null); await shot("failure"); process.exitCode = 1; }
finally { await browser.close(); await writeFile(new URL(ship + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); }
