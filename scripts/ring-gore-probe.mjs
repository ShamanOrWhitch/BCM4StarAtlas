#!/usr/bin/env node
// IDEA-155 browser probe: a hit sprays the wall behind the mob, a shot leaves a burn, a dead mob drops what was inside.
// Run: MINISIM_QA_CHILD=scripts/ring-gore-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-gore");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const began = Date.now();
const report = { errors: [], failedRequests: [], httpErrors: [], models: [], status: "FAIL" };
// RING_GORE_CONTROL=1: the same walk on the committed code, to tell our own crash from the machine's.
if (process.env.RING_GORE_CONTROL) for (const file of ["ring-mobs.js", "ring-platformer.js"]) {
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
  await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 10000 });
  await page.waitForTimeout(8000);
  const look = () => page.evaluate(() => {
    const out = { mobs: [], marks: 0, burns: 0, wounds: 0, drops: 0 };
    window.BCMiniSimAPI.getRuntime().scene.traverse((o) => {
      if (o.name === "ring-cell-mob" && o.visible) out.mobs.push({ id: o.uuid, kind: o.userData.bcmMobKind, x: o.position.x, y: o.position.y });
      const key = { "ring-gore-marks": "marks", "ring-shot-burns": "burns", "ring-shot-wounds": "wounds", "ring-gore-drops": "drops" }[o.name];
      if (key) out[key] = o.count;
    });
    return out;
  });
  const shoot = async (x) => {
    await page.evaluate((at) => window.__BCM_RING_BOSS_QA__.placePilot(at, 0), x);
    await page.keyboard.down("ArrowRight"); await page.waitForTimeout(60); await page.keyboard.up("ArrowRight");
    await page.keyboard.press("q");
  };
  report.fights = [];
  // Shots with nobody in the way: along the floor until one ends in a block or a wall.
  report.burns = 0;
  for (let n = 0; n < 10 && !report.burns; n += 1) {
    await page.evaluate((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
    await page.waitForTimeout(250);
    const x = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.pilot().x);
    for (const step of [0, 3, 6, 9, 12]) { await shoot(x + step); await page.waitForTimeout(260); report.burns = Math.max(report.burns, (await look()).burns); if (report.burns) break; }
    if (report.burns) await page.screenshot({ path: resolve(out, "burn.png") });
  }
  // Each kind bleeds its own colour: up to four different mobs that stand on the floor.
  const kinds = new Set();
  for (let n = 0; n < 24 && report.fights.length < 2; n += 1) {
    const cell = await page.evaluate((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
    if (!cell) break;
    if (cell.astral) continue; // low gravity lifts the mob over a shot from the floor
    await page.waitForTimeout(250);
    const target = (await look()).mobs.find((m) => !/angel|spider|spiky/.test(m.kind) && m.y < 1.2 && !kinds.has(m.kind));
    if (!target) continue;
    const fight = { cell: n, kind: target.kind, shots: 0, wounds: 0, marks: 0, drops: 0, down: false };
    for (let k = 0; k < 6 && !fight.down; k += 1) {
      const now = (await look()).mobs.find((m) => m.id === target.id);
      if (!now) { fight.down = true; break; }
      if (k === 0) await page.screenshot({ path: resolve(out, target.kind + "-0-before.png") });
      await shoot(now.x - 1.8); fight.shots += 1;
      for (let i = 0; i < 5; i += 1) {
        const seen = await look();
        fight.drops = Math.max(fight.drops, seen.drops); fight.wounds = Math.max(fight.wounds, seen.wounds); fight.marks = Math.max(fight.marks, seen.marks);
        if (!seen.mobs.some((m) => m.id === target.id)) fight.down = true;
        if (i === 1) await page.screenshot({ path: resolve(out, target.kind + "-" + (fight.down ? "2-death" : "1-hit") + ".png") });
        await page.waitForTimeout(90);
      }
    }
    if (!fight.marks) continue;
    kinds.add(target.kind);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: resolve(out, target.kind + "-3-after.png") });
    report.fights.push(fight);
  }
  report.status = !report.errors.length && report.fights.length >= 2 && report.fights.some((f) => f.down) && report.fights.every((f) => f.drops > 0) &&
    report.fights.some((f) => f.wounds > 0) && report.burns > 0 ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error?.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(JSON.stringify({ status: report.status, failure: report.failure, crashedAfter: report.crashedAfter, errors: report.errors.slice(0, 3), fights: report.fights, burns: report.burns }, null, 1));
process.exitCode = report.status === "PASS" ? 0 : 1;
