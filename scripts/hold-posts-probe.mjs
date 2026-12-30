#!/usr/bin/env node
// Probe (IDEA-032; owner 30.11.2026: "отдельный пост … чтобы персонажи внутри трюма сами выбирали, кто будет
// управлять кораблём, а кто щиты или стрелять … пилот корабля имеет простой выстрел перед собой по прямой, а второй
// пилот, вставший за пушки, … управлять прицельно"). In the hold the first crew member leaves the helm, walks to the
// shields and takes the post with X (the bubble shows round the ship), covers the stern, leaves, walks to the gun,
// takes it, aims right and fires (the bolt leaves the ship turned from its nose); the pilot's own shot (T) goes
// straight ahead.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-posts-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, process.env.BCM_QA_OUT || ".qa-artifacts/hold-posts");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], console: [], status: "FAIL", repositoryCommit: process.env.GITHUB_SHA || null, stationActions: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") report.console.push(m.text().slice(0, 200)); });
const look = () => page.evaluate(() => {
  const D = window.BCMShipDamage;
  const runtime = window.BCMiniSimAPI && window.BCMiniSimAPI.getRuntime ? window.BCMiniSimAPI.getRuntime() : null;
  const scene = runtime ? runtime.scene : null;
  const bubble = scene ? scene.getObjectByName("ship-shields") : null;
  return {
    posts: { ...D.posts() },
    vents: D.ship().rooms.map(r => r.ventOpen),
    hatches: D.ship().bulkheads.map(d => d.open),
    focus: D.shieldFocus(),
    aim: D.gunAim(),
    shields: +D.postPower("shields").toFixed(2),
    // IDEA-160, D4: the ability of the first crew member at each post, and what the ship was told.
    talent: Object.fromEntries(["helm", "radar", "gun", "shields"].map((id) => [id, window.BCMHoldLife.postSkill(window.BCMMiniCrewSelection?.players?.[0], id)])),
    told: Object.fromEntries(["helm", "radar", "gun", "shields"].map((id) => [id, D.postSkill(id)])),
    bubble: !!(bubble && bubble.visible),
    line: document.querySelector("#bcm-hull-dive [data-hull-posts]")?.textContent || "",
  };
});
/** Presses the trigger; the angle of the bolt to the nose, read as the shot leaves the ship: a slow machine may draw no frame of its 1.5 s. */
async function shoot(name, press = () => page.keyboard.press("Space")) {
  await page.evaluate((bolt) => {
    window.__qaBolt = null;
    const seen = () => {
      const { scene, ship } = window.BCMiniSimAPI.getRuntime(), T = window.THREE, found = scene.getObjectByName(bolt);
      if (!found) return;
      window.removeEventListener("bcm:ship-shot", seen);
      // The tracer flies along its own up axis.
      const d = new T.Vector3(0, 1, 0).applyQuaternion(found.quaternion).normalize();
      window.__qaBolt = { angle: Math.round(d.angleTo(new T.Vector3(0, 0, -1).applyQuaternion(ship.quaternion)) * 180 / Math.PI) };
    };
    window.addEventListener("bcm:ship-shot", seen);
  }, name);
  await press();
  return page.waitForFunction(() => window.__qaBolt, null, { timeout: 10000 }).then(async (h) => (await h.jsonValue()).angle).catch(() => null);
}
/** Walks the first crew member step by step into the post's floor zone, then presses X once. */
async function takePost(key, post) {
  for (let i = 0; i < 120; i += 1) {
    const me = (await page.evaluate(() => window.BCMHullDive.crew()))[0];
    if (me.station === post) break;
    await page.keyboard.down(key);
    await page.waitForTimeout(90);
    await page.keyboard.up(key);
  }
  report.zones = report.zones || [];
  const crew = (await page.evaluate(() => window.BCMHullDive.crew()))[0];
  report.zones.push(crew);
  if (crew.station !== post || crew.holds !== null) throw new Error("Crew did not reach free "+post+": "+JSON.stringify(crew));
  const before = await look();
  await page.keyboard.press("x");
  // Wait for real frame acknowledgement, including incorrect equipment actions.
  await page.waitForFunction(({post, vents, hatches}) => {
    const D = window.BCMShipDamage;
    return D.posts()[post] === 0 ||
      JSON.stringify(D.ship().rooms.map(r => r.ventOpen)) !== JSON.stringify(vents) ||
      JSON.stringify(D.ship().bulkheads.map(d => d.open)) !== JSON.stringify(hatches);
  }, {post, vents: before.vents, hatches: before.hatches}, {timeout: 5000});
  const after = await look();
  const unchanged = JSON.stringify(before.vents) === JSON.stringify(after.vents) &&
    JSON.stringify(before.hatches) === JSON.stringify(after.hatches);
  report.stationActions.push({post, crew, before: {posts:before.posts, vents:before.vents, hatches:before.hatches},
    after: {posts:after.posts, vents:after.vents, hatches:after.hatches}, unchanged});
  if (!unchanged || after.posts[post] !== 0) throw new Error("X did not exclusively take "+post+": "+JSON.stringify(report.stationActions.at(-1)));
  return true;
}

try {
  // BCM_QA_CPU=8: the browser's processor eight times slower, for a check of a slow machine.
  if (Number(process.env.BCM_QA_CPU) > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.BCM_QA_CPU) });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  // A gunner by ability, whoever the default roster puts first.
  report.crewIsSkilled = await page.evaluate(() => { const p = window.BCMMiniCrewSelection.players[0]; p.aptitudes = [{ name: "Command", xp: 50 }, { name: "Engineering", xp: 25 }]; return window.BCMHoldLife.postSkill(p, "gun") === 2; });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive && !!window.BCMShipDamage, null, { timeout: 40000 });
  await page.evaluate(() => { window.BCMShipDamage.reset(); window.BCMHullDive.open(() => {}); });
  await page.waitForTimeout(1200);
  report.start = await look();
  const speed = () => page.evaluate(() => { const r = window.BCMiniSimAPI.getRuntime(); return +(r.ship.velocity ? r.ship.velocity.length() : 0).toFixed(2); });
  const helmThrust = () => page.evaluate(() => (window.BCMHullHelmState ? +Number(window.BCMHullHelmState.thrust || 0).toFixed(2) : null));
  // At the helm, W in the hold is the ship's thrust.
  await page.keyboard.down("w");
  await page.waitForTimeout(900);
  report.helmFlies = { thrust: await helmThrust(), speed: await speed() };
  await page.keyboard.up("w");
  await page.keyboard.press("x"); // leave the helm
  await page.waitForTimeout(300);
  await page.keyboard.down("w");
  await page.waitForTimeout(500);
  report.offHelm = { thrust: await helmThrust(), engaged: await page.evaluate(() => !!(window.BCMHullHelmState && window.BCMHullHelmState.engaged)) };
  await page.keyboard.up("w");
  // X again right where the pilot stepped off: the helm comes back, not the radar.
  await page.keyboard.press("x");
  await page.waitForTimeout(300);
  report.retake = await look();
  await page.keyboard.press("x"); // and off again for the walk to the posts
  await page.waitForTimeout(400);
  report.walkedPastTheGun = (await look()).posts.gun < 0;
  report.tookShields = await takePost("d", "shields");
  await page.keyboard.down("d"); await page.waitForTimeout(300); await page.keyboard.up("d"); // cover the stern
  await page.waitForTimeout(600);
  await page.waitForFunction(() => {
    const rt=window.BCMiniSimAPI.getRuntime(), bubble=rt.scene.getObjectByName("ship-shields");
    return !!(bubble?.visible && bubble.position.distanceTo(rt.ship.position)<0.01);
  }, null, {timeout:5000});
  report.atShields = await look();
  await page.screenshot({ path: resolve(out, "01-shields.png") });
  await page.keyboard.press("x"); // leave the shields
  await page.waitForTimeout(300);
  report.tookGun = await takePost("a", "gun");
  await page.keyboard.down("d"); await page.waitForTimeout(2200); await page.keyboard.up("d"); // aim right (few frames headless)
  const gunBolt = await shoot("ship-gun-bolt");
  report.atGun = { ...await look(), gunBolt };
  await page.screenshot({ path: resolve(out, "02-gun.png") });
  // Back to the helm: the pilot's own shot (fire at the helm) goes straight ahead.
  await page.keyboard.press("x"); // leave the gun
  await page.waitForTimeout(300);
  report.tookHelm = await takePost("a", "helm");
  await page.waitForTimeout(500);
  // The game clock counts at most 0.033 s of a frame (mini-sim.js render): how much of it the gun has rested, frame by frame.
  await page.evaluate(() => {
    const clock = window.__qaClock = { rest: 0, frames: [] }; let last = performance.now();
    const step = (now) => { const dt = Math.max(0, (now - last) / 1000); last = now; clock.rest += Math.min(dt, 0.033); clock.frames.push(Math.round(dt * 1000)); requestAnimationFrame(step); };
    requestAnimationFrame(step);
    window.addEventListener("bcm:ship-shot", () => { clock.rest = 0; clock.frames = []; });
  });
  const pilotBolt = await shoot("ship-pilot-bolt");
  // A tap shorter than a frame of a slow machine: the key is up again before the hold draws. It is still a shot.
  // The gun rests 0.35 s of game time after a shot: counted by the game's clock, not by frames (CI e4d1bda6: the ship refused a tap after 30 frames).
  await page.waitForFunction(() => window.__qaClock.rest > 0.45, null, { timeout: 15000 });
  // CI 5b7415aa lost this tap once and the report could not say where: did the hold ask for a shot, and what did the ship answer?
  await page.evaluate(() => {
    const log = window.__qaTap = { calls: [], blurs: 0, frames: 0 }, fire = window.BCMiniSimPilotShot;
    window.addEventListener("blur", () => { log.blurs += 1; });
    window.BCMiniSimPilotShot = () => { const rest = +window.__qaClock.rest.toFixed(3), frames = window.__qaClock.frames.slice(-40), fired = fire();
      // CI b775c307: 14 refusals in a row with the gun rested. Which of the ship's reasons was it?
      const why = fired ? null : { guns: window.BCMShipDamage.effects().guns, power: window.BCMShipDamage.electricalPower?.() ?? null, foot: !!(window.BCMSectorSpace?.footReady?.() || window.BCMSectorSpace?.onFoot?.()) };
      log.calls.push({ at: Math.round(performance.now()), fired, rest, why, frames }); return fired; };
    const count = () => { log.frames += 1; requestAnimationFrame(count); };
    requestAnimationFrame(count);
  });
  const tapBolt = await shoot("ship-pilot-bolt", () => page.evaluate(() => {
    for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true }));
  }));
  // A tap while the gun still rests is not lost: it fires as soon as the gun is ready.
  await page.waitForFunction(() => window.__qaClock.rest > 0.45, null, { timeout: 15000 });
  const tap = () => { for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "Space", key: " ", bubbles: true, cancelable: true })); };
  report.earlyTap = await page.evaluate(`(async () => {
    const tap = ${tap}, at = [];
    window.addEventListener("bcm:ship-shot", () => { at.push(Math.round(performance.now())); if (at.length === 1) setTimeout(tap, 0); });
    tap();
    const from = performance.now();
    while (at.length < 2 && performance.now() - from < 6000) await new Promise(requestAnimationFrame);
    const rest = window.__qaClock.rest;
    // One tap is one shot: nothing more comes by itself.
    while (window.__qaClock.rest < rest + 0.8 && performance.now() - from < 14000) await new Promise(requestAnimationFrame);
    return { shots: at.length, apart: at.length > 1 ? at[1] - at[0] : null };
  })()`);
  report.pilot = { ...await look(), pilotBolt, tapBolt };
  report.tap = await page.evaluate(() => ({ ...window.__qaTap, hidden: document.hidden, focused: document.hasFocus(), holdOpen: !!document.getElementById("bcm-hull-dive"),
    footReady: !!window.BCMSectorSpace?.footReady?.(), guns: window.BCMShipDamage.effects().guns, power: window.BCMShipDamage.electricalPower?.() ?? null }));
  report.checks = {
    helmAtStart: report.start.posts.helm === 0,
    abilitiesReachThePosts: [["helm", report.start], ["shields", report.atShields], ["gun", report.atGun]].every(([id, seen]) => seen.told[id] === seen.talent[id]),
    abilityShownInTheLine: report.crewIsSkilled && report.atGun.line.includes("★"),
    helmFliesTheShip: report.helmFlies.thrust > 0.5 && report.helmFlies.speed > 0,
    offHelmNoThrust: report.offHelm.thrust === 0 && !report.offHelm.engaged,
    xTakesTheHelmBack: report.retake.posts.helm === 0 && report.retake.posts.radar < 0,
    notTakenByWalking: report.walkedPastTheGun,
    shieldsTaken: report.tookShields && report.atShields.shields > 0.9,
    stationActionsPreserveEquipment: report.stationActions.length === 3 && report.stationActions.every(action => action.unchanged && action.after.posts[action.post] === 0),
    bubbleOutside: report.atShields.bubble,
    sternCovered: report.atShields.focus === 2,
    gunTaken: report.tookGun,
    aimedRight: report.atGun.aim.yaw > 0.3,
    gunBoltTurned: report.atGun.gunBolt != null && report.atGun.gunBolt >= 15,
    helmTaken: report.tookHelm,
    pilotStraight: report.pilot.pilotBolt != null && report.pilot.pilotBolt <= 2,
    shortTapFires: report.pilot.tapBolt != null && report.pilot.tapBolt <= 2,
    tapWhileTheGunRestsFires: report.earlyTap.shots === 2,
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
