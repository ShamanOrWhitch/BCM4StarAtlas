#!/usr/bin/env node
// Ring movement feel, in the real Ring (owner 04.12.2026: "что по движениям, что по паркуру … PoP classic намного лучше").
// A pilot in a cell: a tapped jump rises less than a held one; the run-up takes a few frames; a running jump goes further.
// Run: MINISIM_QA_CHILD=scripts/ring-feel-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { openWarpList } from "./warp-list-open.mjs";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-feel");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], failedRequests: [], httpErrors: [], checks: {}, status: "FAIL" };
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
  await openWarpList(page);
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
  await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 10000 });
  await page.waitForTimeout(8000);
  const qa = (fn, arg) => page.evaluate(fn, arg);
  // The game records the pilot every frame of its own loop (pilot(true) starts a track, the next call returns it).
  const track = () => qa(() => window.__BCM_RING_BOSS_QA__.pilot(true));
  const read = async () => (await qa(() => window.__BCM_RING_BOSS_QA__.pilot(false))).track;
  // A cell of normal gravity (purple cells fly on the jet, blue ones are heavy).
  let cellN = -1;
  for (let n = 0; n < 20 && cellN < 0; n += 1) {
    const c = await qa((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
    if (c && !c.astral) cellN = n;
  }
  report.cell = cellN;
  if (cellN < 0) throw new Error("no cell of normal gravity");
  const fresh = async () => { await qa((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), cellN); await page.waitForTimeout(900); return qa(() => window.__BCM_RING_BOSS_QA__.pilot(false)); };
  report.start = await fresh();
  // A tap and a held jump, measured from where the pilot stood.
  let base = (await track()).y;
  await page.keyboard.down("Space"); await page.waitForTimeout(30); await page.keyboard.up("Space");
  await page.waitForTimeout(2500);
  const tap = await read();
  report.tap = { rise: +(tap.peak - base).toFixed(2), frames: tap.frames };
  await fresh();
  base = (await track()).y;
  await page.keyboard.down("Space"); await page.waitForTimeout(1500); await page.keyboard.up("Space");
  await page.waitForTimeout(1000);
  const held = await read();
  report.held = { rise: +(held.peak - base).toFixed(2), frames: held.frames, ys: held.ys };
  report.checks.tapLowerThanHeld = report.tap.rise > 0.2 && report.tap.rise < report.held.rise - 0.4;
  report.checks.heldClearsATile = report.held.rise > 1.5;
  await page.screenshot({ path: resolve(out, "cell.png") });
  // The run-up: the speed in the first frames is below full.
  await fresh();
  await track();
  await page.keyboard.down("ArrowRight"); await page.waitForTimeout(900); await page.keyboard.up("ArrowRight");
  const run = await read();
  report.runUp = { vx: run.vx.slice(0, 8), frames: run.frames };
  report.checks.runUp = run.vx.length > 2 && run.vx[0] < 5 && Math.max(...run.vx) > 6.5;
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error && error.stack || error);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 1));
if (report.status !== "PASS") process.exitCode = 1;
