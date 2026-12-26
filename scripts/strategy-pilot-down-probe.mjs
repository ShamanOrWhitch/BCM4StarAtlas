#!/usr/bin/env node
// Probe (BUG-116): the strategy with an unconscious Calico pilot says so beside the ship, one press raises him, and the
// ordered ship flies and turns its nose. Frames: .qa-artifacts/strategy-pilot-down/.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/strategy-pilot-down-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = fileURLToPath(new URL("../.qa-artifacts/strategy-pilot-down/", import.meta.url));
await mkdir(out, { recursive: true });
const report = { status: "FAIL", errors: [], steps: [] };
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  const state = () => page.evaluate(() => {
    const api = window.BCMiniSimAPI, r = api.getRuntime(), s = api.getTacticalState(), q = r.ship.quaternion, b = document.querySelector("[data-ship-refit]");
    return { ship: api.getVoyageShip().id, active: s.active, target: s.target, state: s.state, pos: r.ship.position.toArray(), speed: r.ship.velocity.length(),
      yaw: Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 180 / Math.PI,
      panel: document.querySelector("[data-tactical-panel]")?.innerText.split("\n")[0], button: b && !b.hidden ? b.textContent : null };
  });
  const step = async (name) => { const s = await state(); report.steps.push({ name, ...s }); console.log(name, JSON.stringify(s));
    await page.screenshot({ path: out + report.steps.length + "-" + name + ".png" }); return s; };
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 30000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 30000 });
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime?.().running && document.querySelector(".bcm-mini-sim")?.classList.contains("game-active"), null, { timeout: 45000 });
  assert.equal((await state()).ship, "calico-evac");
  // The fixture: every Crew who can steer has fainted, as in the owner's save.
  await page.evaluate(() => {
    const D = window.BCMShipDamage;
    window.BCMiniSimAPI.teleport({ x: 70, y: 25, z: -155 });
    for (const c of window.BCMCalicoVoyageCore.rosterFor("calico-evac")) D.ship().crewSurvival[c.id] = { reserveMs: 0, hpMilli: 0 };
  });
  await page.keyboard.press("m");
  await page.waitForFunction(() => { const b = document.querySelector("[data-ship-refit]"); return b && !b.hidden; }, null, { timeout: 15000 });
  const down = await step("down");
  assert.match(down.panel, /без сознания/); assert.match(down.button, /ПОДНЯТЬ ПИЛОТА/); assert.equal(down.target, null);
  const box = await page.locator(".bcm-mini-sim-canvas").boundingBox();
  await page.locator(".bcm-mini-sim-canvas").click({ position: { x: box.width / 2 + box.height * 0.3, y: box.height / 2 } });
  await page.waitForTimeout(2500);
  const stuck = await step("ordered");
  assert.ok(stuck.target); assert.ok(Math.hypot(...stuck.pos.map((v, i) => v - down.pos[i])) < 1, "nobody steers, the ship stands");
  await page.locator("[data-ship-refit]").click();
  await page.waitForFunction((x) => Math.abs(window.BCMiniSimAPI.getRuntime().ship.position.x - x) > 8, down.pos[0], { timeout: 60000 });
  const flies = await step("flies");
  assert.equal(flies.button, null); assert.ok(Math.abs(flies.yaw - down.yaw) > 20, "the nose turns to the course");
  assert.deepEqual(report.errors, []);
  report.status = "PASS";
} catch (e) { report.fail = String(e.message || e); throw e; } finally {
  await writeFile(out + "report.json", JSON.stringify(report, null, 2));
  await browser.close();
}
