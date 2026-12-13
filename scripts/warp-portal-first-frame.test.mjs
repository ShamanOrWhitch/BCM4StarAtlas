import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const warp = await readFile(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");
const mini = await readFile(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
const tower = await readFile(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

test("Tube section geometry and speed interpolate cyclically without a loop seam jump", () => {
  const helper = section(warp, "function tubeSectionBlend(values, elapsed)", "function angleDifference");
  assert.match(helper, /const eased = t \* t \* \(3 - 2 \* t\)/);
  assert.match(helper, /const next = \(current \+ 1\) % count/);
  assert.match(helper, /phase: position \* Math\.PI \* 2 \/ count/);
  assert.match(warp, /tubeSectionBlend\(speedBySection, state\.elapsed\)\.value/);
  assert.match(warp, /const WARP_DURATION = 42/);
});

test("Tube rendering is a rotating cylinder, not a fixed trapezoid", () => {
  const draw = section(warp, "function drawTubeTunnel", "function drawBackdrop");
  assert.match(draw, /const twistAt = \(d\) => courseTwist\(d\)/);
  assert.match(draw, /const radiusX = \(d\) =>/);
  assert.match(draw, /const radiusY = \(d\) => radiusX\(d\) \* 0\.91/);
  assert.doesNotMatch(draw, /Circumferential rings and seams|for \(let ring = 0/);
  assert.match(draw, /theta \+ \(d - 0\.92\) \* 0\.36/);
  assert.match(draw, /for \(let seam = 0; seam < 12; seam \+= 1\)/);
  assert.match(draw, /warpSpace\.warpSpaceShipRollFor\(craftRing, Number\(state\.warpShipRoll\) \|\| 0\)/);
  assert.match(draw, /\(state\.steerBank \|\| 0\) \* 1\.4/);
  assert.match(draw, /Math\.sin\(loopPhase \+ d \* Math\.PI \* 2\.4\) \* loopMix/);
  assert.doesNotMatch(draw, /const roadY=d=>|const half=d=>|Continuous floor panels and centre dashes/);
});

test("Tube displays multiple obstacle types and tests collisions against their visible open angles", () => {
  const create = section(warp, "const courseLayerCount = 24", "tubeTitle.textContent");
  const update = section(warp, "function updateTube(dt, now)", "window.BCMDeepSpaceWarpToggle");
  const draw = section(warp, "function drawTubeTunnel", "function drawBackdrop");
  assert.match(create, /const typeRoll = rng\(\)/);
  assert.match(create, /typeRoll < 0\.34 \? "gate"/);
  assert.match(create, /typeRoll < 0\.55 \? "sweeper"/);
  assert.match(create, /typeRoll < 0\.70 \? "spikes"/);
  assert.match(create, /typeRoll < 0\.86 \? "boost" : "launcher"/);
  assert.match(create, /gapHalf: type === "gate" \? 0\.94 : 0\.86/);
  assert.match(draw, /layer\.type === "gate"/);
  assert.match(draw, /layer\.type === "sweeper"/);
  assert.match(draw, /layer\.type === "spikes"/);
  assert.doesNotMatch(draw, /layer\.type === "boost"|layer\.type === "launcher"/);
  assert.match(update, /layer\.type === "boost"/);
  assert.match(update, /layer\.type === "launcher"/);
  assert.match(update, /angleDifference\(playerAngle, layer\.safeAngle\)/);
  assert.match(update, /layer\.blockedAngles\.some/);
  assert.match(update, /layer\.sweepAngle \+ state\.elapsed \* layer\.sweepSpeed/);
  assert.match(update, /state\.playerAngle = Number\(state\.playerAngle \|\| 0\) - steer \* dt \* 2\.2/);
});

test("a successful Warp automatically enters the selected destination without a Continue button", () => {
  const finish = section(warp, "function finishTube(success)", "function isOniCssDestination");
  assert.doesNotMatch(warp, /data-tube-continue|tubeContinue/);
  assert.match(finish, /Автоматический вход в сектор/);
  assert.match(finish, /window\.setTimeout\(\(\) => \{[\s\S]{0,110}if \(canConfirmWarpArrival\(state,ticket\)\) confirmTubeArrival\(\)/);
  assert.doesNotMatch(finish, /returnToOniCss\(\)/);
  const confirm = section(warp, "function confirmTubeArrival()", "function returnToOniCss()");
  assert.match(confirm, /isOniCssDestination\(state\.target\)/);
  assert.match(confirm, /returnToOniCss\(\)/);
  assert.match(confirm, /enterAsteroidMaze\(\)/);
  const home = section(warp, "function returnToOniCss()", "function makeMazeTexture");
  assert.match(home, /candidate\.x === -40 && candidate\.y === 30/);
  assert.match(home, /name = "ONI · NEUNO"/);
  assert.match(home, /closeOverlay\(false\)/);
  assert.match(home, /engine\.teleport\(\{ x: 0, y: 0, z: 2, yaw: 0 \}, null\)/);
  assert.match(warp, /tubeAbort\.addEventListener\("click", \(\) => closeOverlay\(true\)\)/);
});

test("portal buffering leaves the live flight controls and velocity untouched", () => {
  const portal = section(mini, "function playPortalVideo(direction)", "function tryPortal()");
  const activation = portal.indexOf("const activateTransition = () =>");
  assert.ok(activation > 0);
  assert.doesNotMatch(portal.slice(0, activation), /transitionBusy = true|ship\.velocity\.set\(0, 0, 0\)|ship\.angularVelocity\.set\(0, 0, 0\)/);
  assert.match(portal, /transitionVideo\.onloadeddata = requestPlayback/);
  assert.match(portal, /transitionVideo\.oncanplay = requestPlayback/);
  assert.match(portal, /transitionVideo\.onplaying = activateTransition/);
  assert.match(portal, /transitionBusy = true/);
  assert.match(portal, /transitionVideo\.onerror = \(\) => \{\s*transitionLoading = false;\s*transitionBusy = false/);
});

test("Tower keeps H1 and its overlay hidden until tower.mp4 actually starts playback", () => {
  const transition = section(tower, "function triggerTransition()", "function startNewTower()");
  assert.match(transition, /transition\.hidden = true/);
  assert.match(transition, /transitionVideo\.onloadeddata = requestPlayback/);
  assert.match(transition, /transitionVideo\.oncanplay = requestPlayback/);
  assert.match(transition, /transitionVideo\.onplaying = \(\) => \{/);
  assert.match(transition, /transition\.hidden = false/);
  assert.match(transition, /if \(landingHandoffPending && !landingFrameNotified\)/);
  assert.match(transition, /resolveLandingFirstFrame\(true\)/);
  assert.doesNotMatch(transition, /const revealFirstFrame/);
});

test("Tower OST starts with the first playing frame and is retained across the mode menu", () => {
  const transition = section(tower, "function triggerTransition()", "function startNewTower()");
  const mode = section(tower, "function startMode(nextMode)", "function showMenu()");
  assert.match(transition, /transitionVideo\.onplaying = \(\) => \{[\s\S]*?playTowerAudio\(\)/);
  assert.match(mode, /if \(!towerAudio \|\| towerAudio\.paused \|\| towerAudio\.ended\) playTowerAudio\(\)/);
  assert.match(tower, /window\.BCMTowerAPI\.preloadLanding = \(\) => primeTransitionVideo\(\)/);
  const bootTail = tower.slice(tower.lastIndexOf("resize();"));
  assert.doesNotMatch(bootTail, /primeTransitionVideo\(\);/);
});
