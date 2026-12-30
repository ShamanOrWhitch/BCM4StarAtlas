#!/usr/bin/env node
// IDEA-155: a hit boss bleeds on the far wall of its arena and keeps the wound; a dead Pig drops its insides.
// Run: MINISIM_QA_CHILD=scripts/ring-boss-gore-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { qaBrowser, openWarpNeighbours, enterRingFromAsteroid } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-boss-gore");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const began = Date.now();
const report = { errors: [], failedRequests: [], httpErrors: [], models: [], status: "FAIL" };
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
  await enterRingFromAsteroid(page);
  await page.waitForTimeout(1000);
  await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 30000 });
  await page.waitForTimeout(6000);
  const look = () => page.evaluate(() => {
    const seen = { marks: 0, wounds: 0, drops: 0 };
    window.BCMiniSimAPI.getRuntime().scene.traverse((o) => {
      const key = { "ring-gore-marks": "marks", "ring-shot-wounds": "wounds", "ring-gore-drops": "drops" }[o.name];
      if (!key) return;
      let shown = o.visible;
      for (let up = o.parent; up; up = up.parent) shown &&= up.visible; // hidden with its room is not on the screen
      if (shown) seen[key] = o.count;
    });
    return seen;
  });
  const snap = () => page.evaluate(() => window.__BCM_RING_BOSS_QA__.snapshot());
  const shot = (name) => page.screenshot({ path: resolve(out, name + ".png") });
  const keepMax = (into, seen) => { for (const key of ["marks", "wounds", "drops"]) into[key] = Math.max(into[key] || 0, seen[key]); };
  // The Pig, by the laser of the pilot. Its own health, its own arena.
  const pig = report.pig = { shots: 0, marks: 0, wounds: 0, drops: 0, down: false };
  const first = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.bossList().findIndex((b) => b.alive));
  await page.evaluate(() => window.__BCM_RING_BOSS_QA__.fightPig());
  const live = () => page.evaluate((i) => { const b = window.__BCM_RING_BOSS_QA__.bossList()[i]; return b.alive ? b.x : null; }, first);
  await page.waitForTimeout(700);
  await shot("pig-0-before");
  for (; pig.shots < 14 && !pig.down; pig.shots += 1) {
    const x = await live();
    if (x === null) { pig.down = true; break; }
    await page.evaluate((at) => window.__BCM_RING_BOSS_QA__.placePilot(at, 0), x - 4);
    await page.keyboard.down("ArrowRight"); await page.waitForTimeout(60); await page.keyboard.up("ArrowRight");
    await page.keyboard.press("q");
    for (let i = 0; i < 5; i += 1) {
      keepMax(pig, await look());
      if (i === 1) await shot((await live()) === null ? "pig-2-death" : "pig-1-hit");
      await page.waitForTimeout(110);
    }
  }
  await page.waitForTimeout(1200);
  pig.after = await look();
  await shot("pig-3-after");
  // A later form: the QA hook opens it, then hits land through damageBoss as in the fight.
  const form = report.form = { marks: 0, wounds: 0, drops: 0, hits: 0 };
  await page.evaluate(() => window.__BCM_RING_BOSS_QA__.transition());
  await page.waitForFunction(() => window.__BCM_RING_BOSS_QA__.snapshot().phaseState !== "transition", null, { timeout: 25000 });
  const until = Date.now() + 25000;
  while (form.hits < 1 && Date.now() < until) {
    const now = await snap();
    await page.evaluate((at) => window.__BCM_RING_BOSS_QA__.placePilot(at, 0), now.bossX - 4);
    await page.keyboard.down("ArrowRight"); await page.waitForTimeout(60); await page.keyboard.up("ArrowRight");
    const before = (await look()).wounds;
    await page.keyboard.press("q");
    await page.waitForTimeout(150);
    const seen = await look();
    keepMax(form, seen);
    if (seen.wounds > before) { form.hits += 1; await shot("form-hit-" + form.hits); }
    await page.waitForTimeout(250);
  }
  report.status = !report.errors.length && pig.down && pig.marks > 0 && pig.wounds > 0 && pig.drops > 0 && pig.after.marks > 0 && pig.after.wounds === 0 &&
    form.hits > 0 && form.wounds > 0 ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error?.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(JSON.stringify({ status: report.status, failure: report.failure, errors: report.errors.slice(0, 3), pig: report.pig, form: report.form }, null, 1));
process.exitCode = report.status === "PASS" ? 0 : 1;
