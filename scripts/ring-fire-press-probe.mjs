#!/usr/bin/env node
// BUG-128 in the Ring: a short press of the laser is a shot, a press during the cooldown is the next one (key and screen button).
// Run: MINISIM_QA_CHILD=scripts/ring-fire-press-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-fire-press" + (process.env.RING_FIRE_CONTROL ? "-before" : ""));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const began = Date.now();
const report = { errors: [], failedRequests: [], httpErrors: [], models: [], status: "FAIL" };
// RING_FIRE_CONTROL=1: the same presses on the committed code.
if (process.env.RING_FIRE_CONTROL) for (const file of ["crew-core.js", "ring-platformer.js"]) {
  const body = execFileSync("git", ["show", "HEAD:mini-sim/assets/js/" + file], { cwd: root, encoding: "utf8", maxBuffer: 1e8 });
  await page.route((u) => u.pathname.endsWith("/" + file), (route) => route.fulfill({ body, contentType: "text/javascript" }));
}
page.on("crash", () => { report.crashedAfter = Math.round((Date.now() - began) / 1000); });
page.on("pageerror", (error) => report.errors.push(error.message));
page.on("requestfailed", (request) => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText || "failed" }));
page.on("response", (response) => { if (response.status() >= 400) report.httpErrors.push({ status: response.status(), url: response.url() }); });
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 40000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press("V");
  await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({ state: "visible", timeout: 15000 });
  await openWarpNeighbours(page);
  const cells = page.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected");
  await cells.first().waitFor({ state: "visible", timeout: 15000 });
  const labels = await cells.evaluateAll((list) => list.map((el) => el.textContent.replace(/\s+/g, " ")));
  const pick = Math.max(0, labels.findIndex((text) => !/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(text)));
  await cells.nth(pick).click();
  await page.locator("[data-warp-start]").click();
  await page.locator("[data-tube-abort]").waitFor({ state: "visible", timeout: 90000 });
  await page.waitForTimeout(5000);
  const beaconFound = await page.evaluate(() => {
    const runtime = window.BCMiniSimAPI.getRuntime();
    let beacon = null;
    runtime.scene.traverse((object) => { if (object.name === "return-warp-beacon") beacon = object; });
    if (!beacon) return false;
    const position = new runtime.ship.position.constructor();
    beacon.getWorldPosition(position);
    runtime.ship.position.copy(position);
    return true;
  });
  report.beaconFound = beaconFound;
  if (!beaconFound) throw new Error("Asteroid return-warp beacon not found");
  await page.waitForFunction(() => !!document.getElementById("bcm-ring-platformer"), null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 30000 });
  await page.waitForTimeout(8000);
  // A room with a floor under the pilot: a fall into the acid would take the press away.
  for (let n = 0; n < 24 && !report.standing; n += 1) {
    const cell = await page.evaluate((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
    await page.waitForTimeout(700);
    const pilot = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.pilot());
    report.standing = !!cell && !cell.astral && pilot.grounded && Math.abs(pilot.y) < 0.1;
  }
  if (!report.standing) throw new Error("No room with a floor under the pilot");
  const ammo = () => page.evaluate(() => Number(/(\d+)\/\d+/.exec(document.querySelector("[data-ring-ammo]")?.textContent || "")?.[1] ?? NaN));
  const frames = (n) => page.evaluate((count) => new Promise((done) => { const step = () => (count-- > 0 ? requestAnimationFrame(step) : done()); step(); }), n);
  // Down and up inside one task: no frame ever sees the key held.
  const key = () => page.evaluate(() => { for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "KeyQ", key: "q", bubbles: true })); });
  const button = () => page.evaluate(() => {
    const el = document.querySelector('#bcm-ring-platformer [data-ring-action="fire"]');
    for (const type of ["pointerdown", "pointerup"]) el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true }));
  });
  report.shots = {};
  for (const [name, press] of [["key", key], ["button", button]]) {
    const full = await ammo();
    await press(); await page.waitForTimeout(900);
    const one = await ammo();
    await press(); await frames(2); await press(); // the second press lands in the 0.2 s cooldown
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(out, name + ".png") });
    await page.waitForTimeout(900);
    report.shots[name] = { full, oneTap: full - one, twoTaps: one - await ammo() };
  }
  report.status = !report.errors.length && Object.values(report.shots).every((s) => s.oneTap === 1 && s.twoTaps === 2) ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error?.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(JSON.stringify({ status: report.status, failure: report.failure, crashedAfter: report.crashedAfter, errors: report.errors.slice(0, 3), shots: report.shots }, null, 1));
process.exitCode = report.status === "PASS" ? 0 : 1;
