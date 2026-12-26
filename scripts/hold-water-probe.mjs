#!/usr/bin/env node
// IDEA-157, step 2: the water of the hold goes round in the running game. BCM_WATER_SHIP=plain (default) or calico.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-water-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const ship = process.env.BCM_WATER_SHIP === "calico" ? "calico" : "plain", url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/hold-water/", root); await mkdir(out, { recursive: true });
const report = { ship, status: "FAIL", errors: [] }, browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(45000); page.on("pageerror", (e) => report.errors.push(e.message));
const shot = (name) => { step(name); return page.screenshot({ path: fileURLToPath(new URL(ship + "-" + name + ".png", out)), timeout: 15000 }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0])); };
const began = Date.now(), step = (name) => console.log(((Date.now() - began) / 1000).toFixed(0) + "s", name);
// A dead tab answers nothing: say so and leave at once. Look at the clock first: an outer "timeout" that kills Brave is reported as a crash too.
page.on("crash", () => { console.log(JSON.stringify({ ...report, failure: "the tab crashed" }, null, 2)); process.exit(1); });
// The day starts with a nearly full filter, so that its wash comes within the minute.
await page.addInitScript(() => { const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return get.call(this, k) ?? (String(k).startsWith("bcm-hold-life-1:") ? JSON.stringify({ meals: 6, water: { dirty: 0, bed: 0, filter: 42 } }) : null); }; });
const water = () => page.evaluate(() => window.BCMHullDive.life().water);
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
    await page.locator(".bcm-mini-sim-start").first().click(); await page.locator("[data-crew-start]").first().click();
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive);
    await page.waitForTimeout(1500); await page.keyboard.press("u");
  }
  await page.waitForFunction(() => window.BCMHullDive?.life?.()?.figures >= 1);
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (await wide.isVisible().catch(() => false)) await wide.click();
  await page.waitForTimeout(2500); report.start = await water(); await shot("1-start");
  assert.equal(report.start.clean + report.start.dirty + report.start.bed, report.start.total);
  // Life support off: what is used stays dirty. The switch is the player's own (X beside it).
  await page.evaluate(() => { window.BCMShipDamage.setEquipment("life", false); window.BCM_LIFE_SPEED = 16; });
  await page.waitForFunction(() => window.BCMHullDive.life().water.dirty >= 4);
  report.off = await water(); await shot("2-life-support-off"); assert.equal(report.off.running, false);
  await page.evaluate(() => { window.BCMShipDamage.setEquipment("life", true); window.BCM_LIFE_SPEED = 1; });
  await page.waitForFunction(() => window.BCMHullDive.life().water.running); await page.waitForTimeout(800); report.on = await water(); await shot("3-reclaimer-runs");
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 16; });
  await page.waitForFunction((was) => window.BCMHullDive.life().water.filter < was, report.off.filter);
  await page.waitForFunction(() => window.BCMHullDive.life().people.some((p) => p.doing === "clean"), null, { timeout: 60000, polling: 50 });
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 0.05; }); await page.waitForTimeout(700); await shot("4-washing-the-filter");
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 4; }); await page.waitForFunction(() => window.BCMHullDive.life().water.filter > 80);
  report.end = await water(); assert.ok(Math.abs(report.end.clean + report.end.dirty + report.end.bed - report.end.total) < 1e-6); assert.deepEqual(report.errors, []);
  report.status = "PASS";
} catch (e) { report.failure = String(e?.stack || e); report.life = await page.evaluate(() => window.BCMHullDive?.life?.()).catch(() => null); await shot("failure"); process.exitCode = 1; }
finally { await browser.close(); await writeFile(new URL(ship + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); }
