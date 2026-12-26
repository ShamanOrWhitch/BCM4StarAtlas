#!/usr/bin/env node
// BUG-053 browser probe (owner 30.11.2026: "боссы при потере HP сначала проигрывают простейшие анимации, затем
// нормальные переходные … не надо простейшие анимации перед тем проигрывать"). Every frame from the hit to the first
// frame of the owner's clip: the old form stands as it is (no particles, no fading, no transform clip), the new one
// is not shown, and the clip comes soon after the hit (it is loaded while the form before it fights).
// Run: MINISIM_QA_CHILD=scripts/ring-boss-transition-order-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { openWarpList } from "./warp-list-open.mjs";
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-boss-transition-order");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], failedRequests: [], httpErrors: [], models: [], status: "FAIL" };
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
  report.stage = "warp-course";
  await page.locator('[data-warp-view="tube"]:not([hidden])').waitFor({state:"visible",timeout:15000});
  const course=await page.waitForFunction(()=>{const stats=window.BCMDeepSpaceWarpCourseStats?.();return stats?.mode==="result"?stats:null;},null,{timeout:120000});
  report.warp=await course.jsonValue();
  assert.ok(report.warp.success&&report.warp.elapsed>=42&&report.warp.layers.length===24&&report.warp.layers.every(l=>l.resolved),"real Warp course completed");
  await page.waitForFunction(()=>window.BCMDeepSpaceWarpState()?.overlayHidden,null,{timeout:30000});
  report.stage="ring-entry";
  assert.equal(await page.evaluate(()=>window.BCMDeepSpaceWarpEnterAsteroid()),true,"asteroid maze available");
  const placement=await page.evaluate(()=>window.BCMDeepSpaceWarpQAApproachRing?.());
  report.beaconFound=!!placement;
  assert.ok(placement?.armed&&placement.distance<.01,"actual Ring beacon approached through shared QA fixture");
  // The fixture only relocates the pilot; real maze physics still owns entry.
  await page.waitForFunction(()=>{const s=window.BCMDeepSpaceWarpState();return s.ringTransitionActive||s.ringPlatformer||s.ringEntryFailed;},null,{timeout:15000});
  report.ringEntry=await page.evaluate(()=>window.BCMDeepSpaceWarpState());
  assert.equal(!!report.ringEntry.ringEntryFailed,false,"Ring transition must not fail");
  const skip=page.locator('#bcm-ring-transition button[aria-label="Start the Ring level"]');
  const single=page.locator("#bcm-ring-platformer [data-ring-single]");
  await skip.or(single).first().waitFor({state:"visible",timeout:30000});
  if(await skip.isVisible()){try{await skip.click({timeout:5000});}catch(error){if(!(await single.isVisible()))throw error;}}
  await single.click({timeout:30000});
  await page.waitForFunction(()=>window.__BCM_RING_BOSS_QA__?.splitSnapshot()?.players.length===1,null,{timeout:20000});
  await page.screenshot({path:resolve(out,"ring-entry.png")});
  report.stage="boss-form-order";
  // A frame recorder in the page: one snapshot per drawn frame, so no frame between the hit and the clip is missed.
  await page.evaluate(() => {
    window.__rec = [];
    const tick = () => {
      if (window.__recOn) {
        const s = window.__BCM_RING_BOSS_QA__.snapshot();
        window.__rec.push({ t: performance.now(), phaseIndex: s.phaseIndex, phaseState: s.phaseState, from: s.transitionFromIndex,
          vfx: s.vfxActive, opacities: s.opacities, visible: s.visiblePhases, clip: s.modelClips, video: s.transformVideo });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const rows = [];
  for (let phase = 1; phase <= 6; phase += 1) {
    await page.evaluate(() => { window.__rec = []; window.__recOn = true; window.__hitAt = performance.now(); });
    await page.evaluate(() => window.__BCM_RING_BOSS_QA__.transition());
    await page.waitForFunction((p) => { const s = window.__BCM_RING_BOSS_QA__.snapshot(); return s.phaseIndex === p && s.phaseState !== "transition"; }, phase, { timeout: 30000 });
    const rec = await page.evaluate(() => { window.__recOn = false; return { hitAt: window.__hitAt, frames: window.__rec }; });
    await page.screenshot({path:resolve(out,`ring-form-${phase}.png`)});
    if (phase === 1) continue; // Pig → Roller has no clip: its particle transition is the transition.
    const frames = rec.frames.filter((f) => f.phaseState === "transition");
    const first = frames.findIndex((f) => f.video && f.video.started && f.video.time > 0);
    const before = first < 0 ? frames : frames.slice(0, first);
    const from = phase - 1;
    const bad = [];
    for (const f of before) {
      if (f.vfx) bad.push("particles");
      if ((f.opacities[from - 1] ?? 1) < 0.99) bad.push("old form fading " + (f.opacities[from - 1] ?? 1).toFixed(2));
      if ((f.opacities[phase - 1] ?? 0) > 0.01 && f.visible.includes(phase)) bad.push("new form shown " + f.opacities[phase - 1].toFixed(2));
      if (f.clip === "transform_in") bad.push("new form plays transform_in");
      if (f.video && f.video.opacity > 0.01) bad.push("empty clip plane shown");
    }
    const row = { phase, framesBeforeClip: before.length, clipSeen: first >= 0,
      clipAfterMs: first >= 0 ? Math.round(frames[first].t - rec.hitAt) : null,
      problems: [...new Set(bad)] };
    row.ok = row.clipSeen && !row.problems.length;
    rows.push(row);
  }
  report.rows = rows;
  report.status = rows.length === 5 && rows.every((r) => r.ok) ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error?.stack || error);
  report.diagnostics=await page.evaluate(()=>({warp:window.BCMDeepSpaceWarpState?.(),boss:window.__BCM_RING_BOSS_QA__?.snapshot?.()})).catch(()=>null);
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(JSON.stringify({ status: report.status, failure: report.failure,
  rows: (report.rows || []).map((r) => `form ${r.phase}: clip after ${r.clipAfterMs} ms, ${r.framesBeforeClip} frames before it${r.problems.length ? ": " + r.problems.join("; ") : ""} ${r.ok ? "ok" : "BAD"}`) }, null, 1));
process.exitCode = report.status === "PASS" ? 0 : 1;
