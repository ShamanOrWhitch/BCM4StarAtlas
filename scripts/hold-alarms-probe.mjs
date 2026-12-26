#!/usr/bin/env node
// IDEA-157, step 4: the alarms of the hold in the running game: words, the press that shows the place, and the list that empties when the Crew is done.
// BCM_ALARMS_SHIP=calico (default), plain or phone (plain ship, 375×812, by touch only).
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-alarms-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const ship = ["plain", "phone"].includes(process.env.BCM_ALARMS_SHIP) ? process.env.BCM_ALARMS_SHIP : "calico", phone = ship === "phone", url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/hold-alarms/", root); await mkdir(out, { recursive: true });
const report = { ship, status: "FAIL", errors: [] }, browser = await chromium.launch({ ...qaBrowser() });
const context = await browser.newContext(phone ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
const page = await context.newPage(); page.setDefaultTimeout(45000); page.on("pageerror", (e) => report.errors.push(e.message));
const shot = (name) => { console.log(name); return page.screenshot({ path: fileURLToPath(new URL(ship + "-" + name + ".png", out)), timeout: 15000 }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0])); };
await page.addInitScript(() => {
  window.__lt = false; window.__pad = false;
  navigator.getGamepads = () => (window.__pad ? [{ connected: true, index: 0, id: "probe", mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 6 && window.__lt, value: i === 6 && window.__lt ? 1 : 0 })) }] : []);
  // The toilet is clogged from the start, there is no food, and time in the hold nearly stands still.
  window.BCM_LIFE_SPEED = 0.02; const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { return get.call(this, k) ?? (String(k).startsWith("bcm-hold-life-1:") ? JSON.stringify({ meals: 0, toilet: { uses: 12 }, garden: { stage: "ripe" }, needs: Object.fromEntries(["navigator", "medical", "rig", "engineer", "gunner"].map((id) => [id, { food: 30, toilet: 80, rest: 90 }])) }) : null); };
});
const life = () => page.evaluate(() => window.BCMHullDive.life()), press = (loc) => (phone ? loc.tap() : loc.click()), until = (test, arg) => page.waitForFunction(test, arg, { polling: 50 });
const rows = page.locator("[data-hull-alarms] button"), pin = page.locator("[data-hull-alarm-pin]");
/** The ring comes to stand in the window over the place it names. All of it is read in one moment: the ring is there for 3.5 s only. */
const pinned = async (code) => {
  const seen = await until((c) => {
    const p = document.querySelector("[data-hull-alarm-pin]"), a = window.BCMHullDive.life().alarms.find((r) => r.code === c); if (!a || p.hidden || p.textContent !== a.title) return null;
    const b = p.getBoundingClientRect(), mid = b.left + b.width / 2, at = window.BCMHullDive.worldToScreen(a.x, 0).x; return Math.abs(mid - at) < 30 && mid > 0 && mid < innerWidth ? { mid, at } : null;
  }, code);
  (report.pins ||= []).push({ code, ...(await seen.jsonValue()) });
};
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
  await until(() => window.BCMHullDive?.life?.()?.figures >= 1); await rows.first().waitFor(); await page.waitForTimeout(1500);
  if (ship !== "calico") { report.small = await rows.count(); await shot("0-window"); assert.equal(report.small, 1); }
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (phone) await press(page.locator("[data-hull-size]")); else if (await wide.isVisible().catch(() => false)) await press(wide);
  await until(() => document.querySelectorAll("[data-hull-alarms] button").length > 1); await page.waitForTimeout(700);
  report.rows = await rows.allInnerTexts(); report.advice = await page.locator("[data-hull-advice]").textContent({ timeout: 500 }).catch(() => null); await shot("1-list");
  assert.ok(report.rows.some((t) => /Туалет засорён/.test(t)) && report.rows.some((t) => /Голод/.test(t)), String(report.rows));
  if (ship === "calico") assert.match(report.advice, /Туалет засорён/);
  const boxes = await page.evaluate(() => [...document.querySelectorAll("[data-hull-alarms] button, #bcm-hull-dive [data-hull-header] button")].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent, alarm: !!b.dataset.alarm, l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
  for (const a of boxes.filter((b) => b.alarm)) { assert.ok(a.l >= 0 && a.r <= page.viewportSize().width && (!phone || a.b - a.t >= 44), JSON.stringify(a)); for (const o of boxes) if (o !== a) assert.ok(a.r <= o.l || o.r <= a.l || a.b <= o.t + 0.5 || o.b <= a.t + 0.5, a.name + " over " + o.name); }
  await press(rows.filter({ hasText: "Туалет" }).first()); await pinned("clog"); await shot("2-place"); report.pointer = true;
  if (!phone) {
    await page.waitForFunction(() => document.querySelector("[data-hull-alarm-pin]").hidden); await page.keyboard.press("j"); await until(() => !document.querySelector("[data-hull-alarm-pin]").hidden); report.key = await pin.textContent();
    await page.evaluate(() => { window.__pad = true; }); await page.waitForTimeout(300); await page.evaluate(() => { window.__lt = true; }); await until((was) => { const p = document.querySelector("[data-hull-alarm-pin]"); return !p.hidden && p.textContent !== was; }, report.key);
    report.pad = await pin.textContent(); await page.evaluate(() => { window.__lt = false; }); await page.waitForTimeout(200); await page.evaluate(() => { window.__pad = false; });
  }
  // The Crew clears the toilet and picks the harvest: the list empties by itself.
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 6; }); await until(() => window.BCMHullDive.life().people.some((p) => p.doing === "unclog")); await page.evaluate(() => { window.BCM_LIFE_SPEED = 1; }); await page.waitForTimeout(500); await shot("3-clearing");
  await until(() => !window.BCMHullDive.life().alarms.some((a) => a.code === "clog")); assert.equal((await life()).toilet.clogged, false);
  // A pipe breaks: it is on the list, and the advice line does not say that all is well.
  await page.evaluate(() => { window.BCM_LIFE_SPEED = 0.02; const p = window.BCMShipDamage.part("stern-low"); p.condition = 20; p.breach = 0.4; }); await until(() => window.BCMHullDive.life().alarms.some((a) => a.code === "leak"));
  await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 100; p.breach = 0; }); await until(() => !window.BCMHullDive.life().alarms.some((a) => a.code === "breach"));
  await press(rows.filter({ hasText: "труба" }).first()); await pinned("leak"); if (ship === "calico") { report.leakAdvice = await page.locator("[data-hull-advice]").textContent(); assert.doesNotMatch(report.leakAdvice, /в порядке/); } await shot("4-leak");
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e?.stack || e); report.life = await life().catch(() => null); await shot("failure"); process.exitCode = 1; }
finally { await browser.close(); await writeFile(new URL(ship + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); }
