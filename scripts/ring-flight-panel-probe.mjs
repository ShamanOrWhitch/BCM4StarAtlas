#!/usr/bin/env node
// Browser probe of the Ring rooms (owner 23.11.2026: a jetpack crossing on the way to the boss; IDEA-056 steps 5 and 6):
// the abyss, the jet and the hostile balloon of a flight room, then the pendulum and the gate with its plates.
// Every step waits for the state it needs, not for a fixed time: CI draws the scene in software, a few frames a second.
//   MINISIM_QA_CHILD=scripts/ring-flight-panel-probe.mjs node scripts/minisim-standalone-qa.mjs --transitions-only
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-flight-panel");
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
  await openWarpNeighbours(page);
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
  check("no page errors before the rooms", report.errors.length === 0, report.errors);


  // Comic words live less than a second: collect them on animation frames, with the path of the blade and the bars.
  await page.evaluate(() => {
    const qa = window.__BCM_RING_BOSS_QA__, log = window.__qaRooms = { pops: [], angles: [0, 0], topY: 0, lowY: 0 };
    const frame = () => {
      const s = qa.trapSnapshot();
      if (s) {
        s.pops.forEach((text) => { if (!log.pops.includes(text)) log.pops.push(text); });
        if (s.pendulum) log.angles = [Math.min(log.angles[0], s.pendulum.angle), Math.max(log.angles[1], s.pendulum.angle)];
        log.topY = Math.max(log.topY, s.y); log.lowY = Math.min(log.lowY, s.y);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  const flight = () => page.evaluate(() => window.__BCM_RING_BOSS_QA__.flightSnapshot());
  const trap = () => page.evaluate(() => window.__BCM_RING_BOSS_QA__.trapSnapshot());
  const log = () => page.evaluate(() => window.__qaRooms);
  const clear = () => page.evaluate(() => { Object.assign(window.__qaRooms, { pops: [], angles: [0, 0], topY: 0, lowY: 0 }); });
  const shot = (name) => page.screenshot({ path: resolve(out, name + ".png") });
  const until = async (name, test, timeout = 30000) => {
    const end = Date.now() + timeout;
    let last;
    do { last = await test(); if (last && last.ok) return last; await page.waitForTimeout(100); } while (Date.now() < end);
    check(name, false, last);
  };

  // 1. The flight room: over the edge without the jet the pilot falls and comes back on the pad.
  const room = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.enterFlightCell());
  check("a flight room with gates and a balloon", room?.flight && room.gates.length >= 2 && !!room.balloon, room);
  await until("the pilot is in the flight room", async () => { const s = await flight(); return { ok: s.inPanel && s.grounded, s }; });
  await shot("flight-enter");
  check("the asteroid's exit button does not show through the Ring", await page.locator(".bcm-warp-exit").isHidden());
  check("the ship's gear and crystal are not on the Ring's screen", await page.evaluate(() =>
    [...document.querySelectorAll("[data-ship-panel-toggle],[data-ship-panel],.bcm-mini-sim-crystal-main")].every((node) => !node.getClientRects().length)));
  await clear();
  await page.keyboard.down("ArrowRight");
  await until("the pilot walks off the pad and falls", async () => { const s = await log(); return { ok: s.lowY < -0.3, s }; });
  await page.keyboard.up("ArrowRight");
  const back = await until("the abyss returns the pilot to the pad", async () => { const s = await flight(); return { ok: s.grounded && s.y > -0.05 && s.x < room.pit[0], s }; });
  check("the pilot came back on the left pad", true, back.s);

  // 2. The jet lifts the pilot while the button is held and burns fuel.
  await clear();
  const fuel = (await flight()).jet;
  await page.keyboard.down("Space");
  const risen = await until("the held jet lifts the pilot", async () => { const s = await flight(); return { ok: s.y > 1 && s.jet < fuel, s }; });
  await shot("flight-air");
  await page.keyboard.up("Space");
  check("the jet lifts and burns fuel", true, { y: risen.s.y, fuel, jet: risen.s.jet });

  // 3. The balloon: a touch from the side throws back and leaves it whole, feet from above pop it.
  const beside = (dx, dy) => page.evaluate(([ox, oy]) => {
    const qa = window.__BCM_RING_BOSS_QA__, s = qa.flightSnapshot();
    if (s.balloon.up) qa.placePilot(s.hx + s.balloon.x + ox, s.balloon.y + oy);
    return s.balloon;
  }, [dx, dy]);
  const said = (...words) => async () => { const s = await log(); return { ok: words.some((word) => s.pops.includes(word)), s }; };
  await clear();
  await beside(-0.5, -0.85);
  await until("a side touch throws the pilot back", said("БОИНГ!", "BOING!"));
  await shot("balloon-side");
  const whole = await flight();
  check("the balloon outlives a side touch", whole.balloon.up && !(await log()).pops.some((text) => /ХЛОП|POP!/.test(text)), whole);
  await clear();
  let popped = false;
  for (let i = 0; i < 5 && !popped; i += 1) {
    await beside(0, 0.7);
    for (let n = 0; n < 40 && !popped; n += 1) { await page.waitForTimeout(100); popped = (await said("ХЛОП!", "POP!")()).ok; }
  }
  await shot("balloon-pop");
  check("feet from above pop the balloon", popped, { log: await log(), now: await flight() });

  // 4. The pendulum swings both ways and hits a pilot standing in the middle.
  const swing = await page.evaluate(() => window.__BCM_RING_BOSS_QA__.enterTrapCell("pendulum"));
  check("a room with a pendulum", !!swing?.pendulum, swing);
  await clear();
  await until("the blade swings to both sides", async () => { const s = await log(); return { ok: s.angles[0] < -swing.pendulum.swing * 0.7 && s.angles[1] > swing.pendulum.swing * 0.7, s }; });
  await shot("pendulum");
  let struck = false;
  for (let i = 0; i < 8 && !struck; i += 1) {
    await page.evaluate((x) => window.__BCM_RING_BOSS_QA__.placePilot(x, 0), swing.homeX);
    for (let n = 0; n < 30 && !struck; n += 1) { await page.waitForTimeout(100); struck = (await said("ВЖУХ!", "SWOOSH!")()).ok; }
  }
  await shot("pendulum-hit");
  check("the blade hits a pilot in the middle", struck, { log: await log(), now: await trap() });

  // 5. The gate: a plate lifts the bars, without a pilot on it they come down and stop him, lifted they let him pass.
  const enterGate = () => page.evaluate(() => window.__BCM_RING_BOSS_QA__.enterTrapCell("gate"));
  let barred = await enterGate();
  check("a room with a gate", !!barred?.gate, barred);
  // Thrown out through a door by a creature: into a gate room again.
  const reenter = async () => { report.gateReentered = (report.gateReentered || 0) + 1; barred = await enterGate(); check("a gate room again", !!barred?.gate, barred); return { ok: false }; };
  const place = (x) => page.evaluate((at) => window.__BCM_RING_BOSS_QA__.placePilot(at, 0), barred.homeX + x);
  const lift = () => until("the plate lifts the bars", async () => {
    const s = await trap();
    if (!s?.gate) return reenter();
    if (s.grounded && !s.gate.pressed.length) await place(barred.gate.plates[0]);
    return { ok: s.gate.drawn > s.gate.height - 0.05, s };
  });
  await lift();
  await shot("gate-open");
  // CI-6: a roaming creature may throw the pilot back to the door while he pushes the bars; he then walks over the plate
  // and lifts them, as he should. Such a push says nothing about the bars: it is made again.
  let stopped = null;
  for (let i = 0; i < 6; i += 1) {
    // Kept in the middle third: its floor is clear in every gate room.
    await until("the bars come down again", async () => {
      const s = await trap();
      if (!s?.gate) return reenter();
      if (Math.abs(s.x + 2) > 0.6) await place(-2);
      return { ok: s.gate.drawn <= 0.001, s };
    }, 90000);
    await page.keyboard.down("ArrowRight");
    // The key is let go as soon as the push is spoiled: behind lifted bars the pilot would walk on into the next room.
    let thrown = false;
    const push = async () => { stopped = await trap(); thrown ||= stopped.x < -3 || stopped.gate?.drawn > 0.001; return stopped; };
    await until("the pilot reaches the bars", async () => { const s = await push(); return { ok: thrown || !s.gate || s.x > -0.8, s }; });
    for (let n = 0; n < 15 && !thrown; n += 1) { await page.waitForTimeout(100); await push(); }
    await page.keyboard.up("ArrowRight");
    report.gateThrown = i + (thrown ? 1 : 0);
    if (!thrown) break;
  }
  await shot("gate-shut");
  check("shut bars stop the pilot", stopped.x > -1.5 && stopped.x < 0 && stopped.gate?.drawn <= 0.001, stopped);
  await lift();
  await place(-1.5);
  await page.keyboard.down("ArrowRight");
  // A roaming creature may send the pilot back to the door, or the bars come down first: lift them and walk again.
  const through = await until("lifted bars let the pilot pass", async () => {
    const s = await trap();
    if (!s?.gate) { await page.keyboard.up("ArrowRight"); await reenter(); await lift(); await place(-1.5); await page.keyboard.down("ArrowRight"); return { ok: false }; }
    if (s.x < -3 || (s.x < 0 && s.gate.drawn <= 0.001)) {
      await page.keyboard.up("ArrowRight");
      await lift();
      await place(-1.5);
      await page.keyboard.down("ArrowRight");
    }
    return { ok: s.x > 0.5, s };
  }, 90000);
  await page.keyboard.up("ArrowRight");
  check("the pilot passed under the bars", true, through.s);
  check("no page or renderer error in the rooms", report.errors.length === 0, report.errors.slice(0, 3));
  report.status = "PASS";
} catch (error) {
  report.failure = String(error.stack || error);
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name), gateThrown: report.gateThrown, gateReentered: report.gateReentered, failure: report.failure, errors: report.errors.slice(0, 3) }, null, 2));
  await browser.close();
  process.exitCode = report.status === "PASS" ? 0 : 1;
}
