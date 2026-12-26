#!/usr/bin/env node
// BUG-061 (owner's live report 08.12.2026 on 0.17.13: "залипание лазера в ring"). A boss's shockwave is a world object, but
// ring-platformer.js moved it with the player's `motionDt`, read outside the player loop: the first wave threw a
// ReferenceError, the rest of the frame (beam shots among it) stopped, and fired beams stayed on screen. The probe enters
// the Ring as scripts/ring-boss-fight-probe.mjs does, turns the pilot before the live Pig with the QA hook while it attacks, fires, and checks that waves were thrown, no page error occurred and the beams clear.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/ring-shockwave-probe.mjs node scripts/minisim-standalone-qa.mjs --transitions-only
import { openWarpList } from "./warp-list-open.mjs";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-shockwave");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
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
  await openWarpList(page);
  const cells = page.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected");
  await cells.first().waitFor({ state: "visible", timeout: 15000 });
  const labels = await cells.evaluateAll((list) => list.map((el) => el.textContent.replace(/\s+/g, " ")));
  const pick = Math.max(0, labels.findIndex((text) => !/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(text)));
  await cells.nth(pick).click({ force: true });
  await page.locator("[data-warp-start]").click();
  await page.locator('[data-warp-view="tube"]:not([hidden])').waitFor({state:"visible",timeout:15000});
  const result=await page.waitForFunction(()=>{
    const stats=window.BCMDeepSpaceWarpCourseStats?.();
    return stats?.mode==="result"?stats:null;
  },null,{timeout:120000});
  report.warp=await result.jsonValue();
  check("real Warp course completed",report.warp.success&&report.warp.elapsed>=42&&report.warp.layers.length===24&&report.warp.layers.every(l=>l.resolved),report.warp);
  await page.waitForFunction(()=>window.BCMDeepSpaceWarpState()?.overlayHidden,null,{timeout:30000});
  check("asteroid maze available",await page.evaluate(()=>window.BCMDeepSpaceWarpEnterAsteroid()));
  const placement=await page.evaluate(()=>window.BCMDeepSpaceWarpQAApproachRing?.());
  check("real Ring beacon approached by swept segment",placement?.armed&&placement.distance<.01,placement);
  await page.waitForFunction(()=>{
    const state=window.BCMDeepSpaceWarpState();
    return state.ringTransitionActive||state.ringPlatformer||state.ringEntryFailed;
  },null,{timeout:15000});
  report.ringEntry=await page.evaluate(()=>window.BCMDeepSpaceWarpState());
  check("Ring transition not failed",!report.ringEntry.ringEntryFailed,report.ringEntry);
  const skip=page.locator('#bcm-ring-transition button[aria-label="Start the Ring level"]');
  const single=page.locator("#bcm-ring-platformer [data-ring-single]");
  await skip.or(single).first().waitFor({state:"visible",timeout:30000});
  if(await skip.isVisible()){
    try{await skip.click({timeout:5000});}catch(error){if(!(await single.isVisible()))throw error;}
  }
  await single.click({timeout:30000});
  await page.waitForFunction(()=>window.__BCM_RING_BOSS_QA__?.splitSnapshot()?.players.length===1,null,{timeout:20000});
  check("no page errors before the fight", report.errors.length === 0, report.errors);

  // The pilot stands 6 m before the live Pig in its arena (QA hook); the Pig wakes and throws shockwaves along the floor.
  report.pig = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.fightPig());
  check("the QA hook found a live Pig and the pilot", !!report.pig, report.pig);
  // Record the actual live mesh identities on animation frames so short
  // 105ms beams cannot fall between slow Playwright polling requests.
  await page.evaluate(()=>{
    const seen=new Map(),beams=new Set(),expired=new Set();
    const proof=window.__qaShockwaveProof={active:true,waves:0,moved:0,beams:0,expired:0};
    const frame=()=>{
      if(!proof.active)return;
      const state=window.__BCM_RING_BOSS_QA__.combatEffects();
      for(const w of state.waves){
        const old=seen.get(w.id);
        if(!old)seen.set(w.id,{x:w.x,moved:false});
        else if(!old.moved&&Math.abs(w.x-old.x)>.1){old.moved=true;proof.moved++;}
      }
      const live=new Set(state.beams.map(b=>b.id));
      for(const id of live)beams.add(id);
      for(const id of beams)if(!live.has(id))expired.add(id);
      proof.waves=Math.max(proof.waves,state.waves.length);
      proof.beams=beams.size;proof.expired=expired.size;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  // F is melee in the shared Crew Core. Q is P1 laser; do not mistake a
  // successful melee action for a beam. Let a live wave travel before firing.
  await page.waitForFunction(()=>window.__qaShockwaveProof.moved>=1,null,{timeout:20000});
  for(let i=0;i<24;i++){
    await page.keyboard.down("KeyQ");
    await page.waitForTimeout(250);
    await page.keyboard.up("KeyQ");
    await page.waitForTimeout(250);
    if(report.errors.length)break;
  }
  await page.waitForFunction(()=>window.__BCM_RING_BOSS_QA__.combatEffects().beams.length===0,null,{timeout:5000});
  report.effects=await page.evaluate(()=>{
    const proof=window.__qaShockwaveProof;proof.active=false;
    return {...proof,remaining:window.__BCM_RING_BOSS_QA__.combatEffects().beams.length};
  });
  await page.screenshot({path:resolve(out,"fight.png")});
  report.waves=report.effects.waves;
  check("boss shockwaves move without a page or renderer error",report.errors.length===0,report.errors.slice(0,3));
  check("at least one actual shockwave traveled",report.waves>=1&&report.effects.moved>=1,report.effects);
  check("trusted keyboard firing created and cleared actual beam meshes",report.effects.beams>=1&&report.effects.expired===report.effects.beams&&report.effects.remaining===0,report.effects);
  report.status = "PASS";
} catch (error) {
  report.failure = String(error.stack || error);
  report.finalWarpState=await page.evaluate(()=>window.BCMDeepSpaceWarpState?.()).catch(()=>null);
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, waves: report.waves, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name), failure: report.failure, effects:report.effects, finalWarpState:report.finalWarpState, errors: report.errors.slice(0, 3) }, null, 2));
  await browser.close();
  process.exitCode = report.status === "PASS" ? 0 : 1;
}
