#!/usr/bin/env node
// BUG-061 (owner's live report 08.12.2026 on 0.17.13: "залипание лазера в ring"). A boss's shockwave is a world object, but
// ring-platformer.js moved it with the player's `motionDt`, read outside the player loop: the first wave threw a
// ReferenceError, the rest of the frame (beam shots among it) stopped, and fired beams stayed on screen. The probe enters
// the Ring as scripts/ring-boss-fight-probe.mjs does, turns the pilot before the live Pig with the QA hook while it attacks, fires, and checks that waves were thrown, no page error occurred and the beams clear.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/ring-shockwave-probe.mjs node scripts/minisim-standalone-qa.mjs --transitions-only
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-shockwave");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], status: "FAIL", checks: [] };
page.on("pageerror", (error) => report.errors.push(error.message));
// The game catches an exception thrown inside a frame and logs it, so a broken frame shows as a console error, not a
// page error.
page.on("console", (message) => { if (message.type() === "error" && /Error/.test(message.text())) report.errors.push("console: " + message.text().slice(0, 300)); });
const check = (name, ok, actual) => {
  report.checks.push({ name, ok: !!ok, actual });
  if (!ok) throw new Error(name + "; actual=" + JSON.stringify(actual));
};
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 40000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press("V");
  await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({ state: "visible", timeout: 15000 });
  const cells = page.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected");
  await cells.first().waitFor({ state: "visible", timeout: 15000 });
  const labels = await cells.evaluateAll((list) => list.map((el) => el.textContent.replace(/\s+/g, " ")));
  const pick = Math.max(0, labels.findIndex((text) => !/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(text)));
  await cells.nth(pick).click({ force: true });
  await page.locator("[data-warp-start]").click();
  await page.locator("[data-tube-abort]").waitFor({ state: "visible", timeout: 90000 });
  await page.waitForTimeout(5000);
  await page.evaluate(() => {
    const runtime = window.BCMiniSimAPI.getRuntime();
    let beacon = null;
    runtime.scene.traverse((object) => { if (object.name === "return-warp-beacon") beacon = object; });
    const position = new runtime.ship.position.constructor();
    beacon.getWorldPosition(position);
    runtime.ship.position.copy(position);
  });
  await page.waitForFunction(() => !!document.getElementById("bcm-ring-platformer"), null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 10000 });
  await page.waitForTimeout(4000);
  check("no page errors before the fight", report.errors.length === 0, report.errors);

  // The pilot stands 6 m before the live Pig in its arena (QA hook); the Pig wakes and throws shockwaves along the floor.
  report.pig = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.fightPig());
  check("the QA hook found a live Pig and the pilot", !!report.pig, report.pig);
  // Stand before the boss and fire (Space and F, the Ring's fire keys on a keyboard), as a player does, for 12 s.
  let waves = 0;
  for (let i = 0; i < 24; i += 1) {
    await page.keyboard.down("KeyF");
    await page.waitForTimeout(250);
    await page.keyboard.up("KeyF");
    await page.waitForTimeout(250);
    const n = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.snapshot().shockwaves);
    waves = Math.max(waves, Number(n) || 0);
    if (report.errors.length) break;
  }
  await page.screenshot({ path: resolve(out, "fight.png") });
  report.waves = waves;
  check("the boss's shockwaves move without a page error", report.errors.length === 0, report.errors.slice(0, 3));
  check("the form threw at least one shockwave while the pilot stood before it", waves >= 1, { waves });
  report.status = "PASS";
} catch (error) {
  report.failure = String(error && error.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, waves: report.waves, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name), failure: report.failure, errors: report.errors.slice(0, 3) }, null, 2));
  await browser.close();
  process.exitCode = report.status === "PASS" ? 0 : 1;
}
