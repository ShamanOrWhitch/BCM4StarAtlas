import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { Script } from "node:vm";
// 0.16.x: the Ring runtime moved out of deep-space-warp.js into ring-platformer.js (Dr Arena); read both.

const warp = (await readFile(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8")) + "\n/*@@ring-platformer.js@@*/\n" + (await readFile(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8"));
const bridge = await readFile(new URL("../mini-sim/assets/js/warp-bridge.js", import.meta.url), "utf8"); // tube wall and shimmer since c757459
const location = await readFile(new URL("../mini-sim/assets/js/asteroid-maze-location.js", import.meta.url), "utf8");
const sim = await readFile(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
const hull = await readFile(new URL("../mini-sim/assets/js/hull-dive.js", import.meta.url), "utf8");
const tower = await readFile(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
const css = await readFile(new URL("../mini-sim/assets/css/mini-sim.css", import.meta.url), "utf8");

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  // Warp and ring-platformer.js are joined with a boundary: a section stays in its own file.
  const boundary = source.indexOf("/*@@ring-platformer.js@@*/");
  const limit = boundary > start ? boundary : source.length;
  let end = source.indexOf(endMarker, start + startMarker.length);
  if (end === -1 || end > limit) end = source.indexOf(endMarker) > -1 && source.indexOf(endMarker) < start ? limit : end;
  if (end > limit) end = limit;
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

test("asteroid exit returns to Warp, Ring stays separate and Hull Dive is enterable in first-person", () => {
  assert.match(warp, /exitButton\.textContent = nextWarpDestinationLabel\(\)/);
  assert.match(warp, /exitButton\.addEventListener\("click", returnToWarpMap\)/);
  assert.match(location, /maze\.count === 3 \? "GOLD RING IS OPEN"/);
  assert.match(location, /if \(state\.ringApproachArmed && !state\.ringEntryFailed && !state\.ringPlatformer &&[\s\S]{0,160}ringDistance < 2\.6\)\s*\{\s*attemptOpenRingPlatformer\(maze\)/);
  const mazeFrame = section(location, "function updateMazeFrame(frame)", "function disposeMaze");
  assert.match(mazeFrame, /const ringDistance = pos\.distanceTo\(maze\.beacon\.position\)/);
  assert.match(mazeFrame, /state\.ringDistance = ringDistance/);
  assert.match(warp, /function openHullInterior\(\)/);
  assert.match(warp, /hullEnterButton\.textContent = "ВНУТРЬ КОРАБЛЯ · U \/ R3"/);
  assert.match(warp, /hullEnterButton\.addEventListener\("click", \(\) => openHullInterior\(\)\)/);
  // 0.16.x: openRingPlatformer moved to ring-platformer.js; Hull Dive ends before setMazeStatus.
  const hull = section(warp, "function openHullInterior()", "function setMazeStatus");
  assert.match(hull, /state\.hullOpen = true/);
  assert.doesNotMatch(hull, /engine\.pauseForWarp\(true\)/);
  assert.match(hull, /BCMHullHelmState/);
  assert.doesNotMatch(hull, /ship\.position\.copy\(maze\.beacon\.position\)/);
  assert.match(warp, /function openRingPlatformer\(maze, afterTransition = false\)/);
  assert.match(warp, /maze\.ringCompleted = success/);
});

test("Ring maze does not finish after a short backtrack before reaching its objective", () => {
  const attach = section(warp, "function attachAsteroidCellPath", "function applyRingCellLook");
  assert.match(attach, /const hydrogenRouteActive = !!mission\.hydrogenUnlocked[\s\S]*?routeCrystals\.length > 0/);
  assert.match(attach, /const large = \[\.\.\.nodes\.values\(\)\]\.find\(\(candidate\) => candidate\.large\)/);
  assert.match(attach, /if \(!hydrogenRouteActive && !visitedLarge && large && large !== fromNode\) return large/);
  const route = section(warp, "function faceAsteroidRoute", "function enterRingCell");
  assert.match(route, /const objectiveReached = hydrogenRouteActive[\s\S]*?: !!path\.visitedLarge/);
  assert.match(route, /path\.departed&&home&&node===home&&objectiveReached&&!pending/);
  const home={},away={},boss={large:true};
  const path={nodes:new Map([["home",home]]),keyOf:()=>"home",objectiveNode:()=>away,nextDirectionToward:()=>1,visitedLarge:false,departed:false,pendingReturn:false};
  const window={BCMWorldMission:{}},maze={startCell:{x:0,y:0,z:0}};
  const face=Function("maze","window",route+"\n;return faceAsteroidRoute")(maze,window);
  const world={cellPath:path};
  face(world,home);assert.equal(path.pendingReturn,false);
  face(world,away);face(world,home);assert.equal(path.pendingReturn,false);
  path.visitedLarge=true;face(world,boss);face(world,home);assert.equal(path.pendingReturn,true);
  path.pendingReturn=false;path.routeCrystals=[{taken:false},{taken:true}];window.BCMWorldMission={hydrogenUnlocked:true,hydrogenCount:1};
  face(world,home);assert.equal(path.pendingReturn,false);
  path.routeCrystals[0].taken=true;face(world,home);assert.equal(path.pendingReturn,true);
  const enter = section(warp, "function enterRingCell", "const oldBackground = scene.background");
  assert.match(enter, /if \(node\.large\) path\.visitedLarge = true/);
  assert.match(attach, /visitedLarge: !!start\?\.large, departed: false, pendingReturn: false/);
});

test("returning to the sector map keeps the asteroid locale and pauses the ship", () => {
  const whole = section(warp, "function returnToWarpMap()", "function resizeBackdrop()");
  // Dr Arena rev. 33 (upload 29.11.2026): with no live maze (a stale reference) the exit still opens the map
  // and clears what is left. The normal path, with a live maze, keeps the asteroid.
  assert.match(whole, /if \(!maze \|\| maze\.active !== true\) \{[\s\S]*?openMap\(\);\s*return;\s*\}/);
  const body = whole.slice(whole.indexOf("Leaving the asteroid run"));
  assert.ok(body.length > 100, "the normal return path is gone");
  assert.doesNotMatch(body, /disposeMaze\(\)/);
  assert.match(body, /Keep the asteroid in the scene/);
  assert.match(body, /state\.nav = navigationAfterArrival\(arrivedSector\)/);
  assert.match(body, /overlay\.hidden = false/);
  assert.match(body, /state\.mode = "map"/);
  assert.match(body, /engine\.pauseForWarp\(true\)/);
  assert.doesNotMatch(body, /stopWarpAudio\(\)|resumeLevelOst\(\)/);
  assert.doesNotMatch(body, /state\.savedPosition = null|state\.savedQuaternion = null/);
  assert.match(body, /state\.returnPosition = runtime\.ship\.position\.clone\(\)/);
  assert.match(body, /state\.returnQuaternion = runtime\.ship\.quaternion\.clone\(\)/);
  assert.doesNotMatch(body, /engine\.teleport\(state\.savedPosition,\s*state\.savedQuaternion\)/);
  assert.match(warp, /CANCEL KEEPS THE ASTEROID LOCALE/);
  // Dr Arena rev. 33 (upload 29.11.2026): disposeMaze wraps disposeMazeImpl, so the state is cleared even if
  // the location throws.
  assert.match(warp, /function disposeMaze(?:Impl)?\(\) \{[\s\S]{0,260}asteroidMazeLocation\.dispose\(\)/);
  assert.match(warp, /function disposeMaze\(\) \{[\s\S]{0,400}disposeMazeImpl\(\)/);
});

test("asteroid maze uses speed mode 2 and restores the previous mode", () => {
  assert.match(location, /state\.savedSpeedMode = engine\.getSpeedMode \? engine\.getSpeedMode\(\) : 1/);
  assert.match(location, /engine\.setSpeedMode\(2\)/);
  assert.match(warp, /engine\.setSpeedMode\(state\.savedSpeedMode\)/);
  assert.match(sim, /window\.BCMiniSimAPI\.getSpeedMode = \(\) => speedMode/);
  assert.match(sim, /window\.BCMiniSimAPI\.setSpeedMode = \(mode\) => setSpeedMode\(mode\)/);
});

test("new live sectors do not inherit the previous sector's connection list", () => {
  const body = section(warp, "function navigationAfterArrival(sector)", "function sectorText(sector)");
  assert.match(body, /raw\[key\]/);
  assert.match(body, /adapter\.getNeighbors/);
  assert.match(body, /const references = Array\.isArray\(list\) \? list : \[\]/);
  assert.match(body, /do not reuse the previous[\s\S]*?sector's links/);
  assert.match(body, /localPreview: true/);
  assert.match(body, /live: false/);
});

test("Warp map identifies the current sector by data, not the fixed ONI CSS label", () => {
  const body = section(warp, "function renderSectorGrid()", "function selectTarget(sector)");
  assert.match(body, /current\.name \|\| "CURRENT SECTOR"/);
  assert.match(body, /"CURRENT SECTOR"/);
  assert.doesNotMatch(body, /title\.textContent = isCurrent \? "ONI CSS"/);
});

test("Warp gamepad horizontal directions use the corrected left/right mapping", () => {
  const body = section(sim, "function pollGamepadMenu()", "function focusGamepadMenuChoice");
  assert.match(body, /const isWarpMapMenu = menu\.classList\.contains\("bcm-warp-map-view"\)/);
  // 09.12.2026: left / right first step a focused list (ship, crew seat); otherwise the same mapping moves focus.
  assert.match(body, /if \(left && !gamepadMenuNav\.previous\.left\) \{ if \(!stepList\(-1\)\) move\(isWarpMapMenu \? 1 : -1\); \}/);
  assert.match(body, /if \(right && !gamepadMenuNav\.previous\.right\) \{ if \(!stepList\(1\)\) move\(isWarpMapMenu \? -1 : 1\); \}/);
});

test("Warp Tube is a rolling circular cylinder with a curved / corkscrew route", () => {
  const body = section(warp, "function drawTubeTunnel", "function drawBackdrop");
  const update = section(warp, "function updateTube(dt, now)", "window.BCMDeepSpaceWarpToggle");
  assert.match(warp, /const WARP_DURATION = 42/);
  assert.match(body, /const twistAt = \(d\) => courseTwist\(d\)/);
  assert.match(body, /const radiusX = \(d\) =>/);
  assert.match(body, /const radiusY = \(d\) => radiusX\(d\) \* 0\.91/);
  assert.match(body, /const point = \(d, theta, extra\)/);
  // 17.11.2026: the tube wall panels live in warp-bridge.js (owner upload c757459).
  assert.match(bridge, /for \(var panel = 0; panel < panelCount; panel \+= 1\)/);
  assert.match(body, /for \(let seam = 0; seam < 12; seam \+= 1\)/);
  assert.match(body, /Keep the established 12 longitudinal frame lines/);
  assert.doesNotMatch(body, /Circumferential rings and seams make the enclosing cylinder legible/);
  assert.match(body, /const geometry=warpLayerGeometry\(layer,state\.elapsed\)/);
  assert.match(body, /if \(geometry\.gaps\)/);
  assert.match(body, /warpBlockedSpans\(geometry\.gaps\)/);
  assert.match(body, /layer\.type === "sweeper"/);
  assert.match(body, /layer\.type === "spikes" \|\| layer\.type === "driftSpikes"/);
  assert.match(update, /if\(outcome\.collected\)/);
  assert.match(update, /layer\.type === "launcher"/);
  assert.match(body, /warpSpace\.warpSpaceShipRollFor\(craftRing, Number\(state\.warpShipRoll\) \|\| 0\)/);
  assert.match(body, /\(state\.steerBank \|\| 0\) \* 1\.4/);
  assert.match(update, /const next=warpSteerStep\(previousAngle,previousVelocity,steer,steerDuration\)/);
  assert.match(update, /state\.playerAngle=next\.angle/);
  assert.match(update, /advanceWarpLayer\(layer,previousElapsed,state\.elapsed,previousAngle,playerAngle,angleAt\)/);
  assert.match(warp, /const geometry=warpLayerGeometry\(layer,time\)/);
  assert.match(warp, /layer\.sweepAngle\+time\*layer\.sweepSpeed/);
  assert.doesNotMatch(update, /state\.playerX = nextX \/ radial \* 0\.78/);
  assert.doesNotMatch(body, /const roadY=d=>|const half=d=>|Continuous floor panels and centre dashes/);
});


function liveWarpCourse() {
  const source=section(warp,"function warpNormalizedTime(","function tubeSectionBlend(");
  const angle=section(warp,"function angleDifference(","const warpSpace =");
  return Function("WARP_DURATION",source+"\n"+angle+"\nreturn {buildWarpCourse,warpHazardHit,warpObstacleProgress,warpSpeedMultiplier,warpPilotSpeed,warpSteerStep,advanceWarpLayer};")(42);
}

test("Warp keeps 24 seeded varied obstacle layers with a collision-safe opening", () => {
  const api=liveWarpCourse();
  const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  assert.match(warp,/state\.layers = buildWarpCourse\(randomFrom\(warpRunSeed\)\)/);
  for(let seed=1;seed<=64;seed++){
    const layers=api.buildWarpCourse(rng(seed));
    assert.deepEqual(layers,api.buildWarpCourse(rng(seed)));
    assert.equal(layers.length,24);
    assert.equal(new Set(layers.map(x=>x.type)).size,8);
    assert.ok(layers[0].at>=2.9&&layers.at(-1).at<=39.1);
    for(const [i,layer] of layers.entries()){
      assert.equal(layer.progress,api.warpObstacleProgress(layer.at));
      if(i)assert.ok(layer.at-layers[i-1].at>1.3,"late course must not compress reaction windows");
      if(layer.type==="boost"||layer.type==="launcher")continue;
      for(let n=0;n<=20;n++){
        const t=layer.at-layer.halfWindow+2*layer.halfWindow*n/20;
        assert.equal(api.warpHazardHit(layer,layer.safeAngle,t),false,"suggested lane must remain safe throughout contact");
      }
      const outcome=api.advanceWarpLayer(layer,layer.at-.4,layer.at+.4,layer.safeAngle,layer.safeAngle);
      assert.equal(outcome.hit,false);assert.equal(layer.resolved,true);
    }
  }
  assert.notDeepEqual(api.buildWarpCourse(rng(1)),api.buildWarpCourse(rng(2)));
});

test("Warp opens with a free pointer and keyboard focus, without requiring Escape", () => {
  const openBody = section(warp, "function openMap()", "function closeOverlay");
  assert.match(openBody, /engine\.releaseFlightPointerLock\(\)/);
  assert.match(openBody, /overlay\.hidden = false/);
  assert.match(openBody, /renderGalaxyMap\(\)/);
  assert.match(openBody, /focusInitialMapChoice\(\)/);
  const handlers = section(warp, "function bindWarpInput()", "launchButton.addEventListener");
  assert.match(handlers, /const step = MAP_KEY_STEPS\[event\.code\]/);
  assert.match(handlers, /padStepTarget\(step\[0\], step\[1\]\)/);
  assert.match(handlers, /active\.click\(\)/);
  assert.match(warp, /function renderGalaxyMap\(\)/);
  assert.match(warp, /data-warp-galaxy-map/);
});

test("reopening Warp retains the arrived local sector instead of resetting to the adapter launch sector", () => {
  const body = section(warp, "function readNavigation()", "function sectorText(sector)");
  assert.match(body, /if \(state\.sectorProgressed && state\.nav\) return state\.nav/);
  const openBody = section(warp, "function openMap()", "function closeOverlay");
  assert.match(openBody, /state\.nav = readNavigation\(\)/);
});


test("mobile Warp caps canvas frame rate and pixel ratio to reduce load", () => {
  assert.ok(warp.includes('const mobileRenderTarget = !!('));
  assert.ok(warp.includes('const warpFrameInterval = mobileRenderTarget ? 1000 / 30 : 1000 / 60;'));
  const sizing = section(warp, "function resizeBackdrop()", "function startBackdropLoop()");
  assert.ok(sizing.includes('Math.min(window.devicePixelRatio || 1, mobileRenderTarget ? 1 : 1.25)'));
  // Dr Arena rev. 33-35 reordered the blocks; the frame cap is checked in the whole file.
  assert.ok(warp.includes("if (state.lastFrame && now - state.lastFrame < warpFrameInterval)"));
  const src=section(warp,"let backdropFrameId=null;","function startBackdropLoop()");
  const queued=[],drawn=[],overlay={hidden:false},document={hidden:false};
  const queue=Function("overlay","document","requestAnimationFrame","drawBackdrop",src+"\nreturn queueBackdropFrame")(overlay,document,fn=>{queued.push(fn);return queued.length;},t=>drawn.push(t));
  queue();queue();assert.equal(queued.length,1,"no duplicate frame requests");
  queued[0](17);assert.deepEqual(drawn,[17]);queue();assert.equal(queued.length,2);
  queued[1](34);document.hidden=true;queue();assert.equal(queued.length,2,"hidden document cannot schedule frames");
});


test("Warp Tube restores a moderated axial roll and phone tilt steering", () => {
  const draw = section(warp, "function drawTubeTunnel", "function drawBackdrop");
  const update = section(warp, "function updateTube(dt, now)", "window.BCMDeepSpaceWarpToggle");
  assert.match(warp, /data-warp-control="tilt"/);
  assert.match(warp, /function enableWarpTilt\(recalibrate\)/);
  assert.match(draw, /const axialRoll = Number\(state\.tubeRoll \|\| 0\) \+ Math\.sin\(state\.elapsed \* 0\.8\) \* 0\.20/);
  // Dr Arena rev. 33-35: a slow sway joins the axial roll.
  assert.match(draw, /return axialRoll \+ swayRoll \+ ahead \* 0\.12/);
  assert.match(update, /const rollRates = \[0\.42, 0\.82, 0\.55, 1\.12, 0\.31, 0\.72\]/);
  assert.match(update, /tubeSectionBlend\(rollRates, state\.elapsed\)\.value \* 0\.72/);
  assert.match(update, /state\.tilt\.value \* 0\.9/);
});

test("Warp Tube mobile HUD hides instructional blocks and keeps only compact telemetry", () => {
  assert.match(css, /\.bcm-warp-tube-help \{\s*display: none !important/);
  assert.match(css, /\.bcm-warp-tube-meta \{[\s\S]*?font-size: 9px/);
  assert.match(warp, /tubeMeta\.textContent = Math\.ceil\(Math\.max\(0, WARP_DURATION - state\.elapsed\)\) \+ "s · "/);
});


test("Warp comeback cancellation restores a non-asteroid anchor before resuming flight", () => {
  const close = section(warp, "function closeOverlay(restoreMain)", "function showTube()");
  assert.match(close, /const anchorPosition = state\.returnPosition \|\| state\.savedPosition/);
  assert.match(close, /const anchorQuaternion = state\.returnQuaternion \|\| state\.savedQuaternion/);
  assert.match(close, /engine\.teleport\(anchorPosition, anchorQuaternion\)/);
  const teleport = close.indexOf("engine.teleport(anchorPosition, anchorQuaternion)");
  const unpauseAfter = close.indexOf("engine.pauseForWarp(false)", teleport);
  assert.ok(teleport >= 0 && unpauseAfter > teleport, "unpause only after the non-asteroid teleport");
});

test("Warp hazards stay varied across all 24 layers and the faster ramp remains synchronized", () => {
  assert.match(warp, /function warpObstacleProgress\(elapsed\)/);
  assert.match(warp, /Math\.pow\(warpCourseProgress\(elapsed\), 0\.86\)/);
  assert.equal(liveWarpCourse().buildWarpCourse(()=>.5).length,24);
  assert.match(warp, /const warpRun = Number\(runCounters\.warp \|\| 0\) \+ 1/);
  assert.match(warp, /const warpBaseSeed = Number\.isSafeInteger\(Number\(locationSeeds\.warp\)\)/);
  assert.match(warp, /const warpRunSeed = hashSeed\(warpBaseSeed \+ "\\|" \+ warpRun/);
  assert.match(warp, /localSession\.activeSeeds\.warp = warpRunSeed/);
  assert.match(location, /const asteroidRun = Number\(runCounters\.asteroid \|\| 0\) \+ 1/);
  assert.match(location, /localSession\.activeSeeds\.asteroid = seed/);
  assert.match(warp, /Math\.pow\(warpNormalizedTime\(elapsed\), 0\.60\)/);
  const api=liveWarpCourse();
  assert.equal(api.warpSpeedMultiplier(0),4);assert.equal(api.warpSpeedMultiplier(42),24);
  assert.equal(api.warpObstacleProgress(0),0);assert.equal(api.warpObstacleProgress(42),1);
  for(let i=1;i<=42;i++){
    assert.ok(api.warpSpeedMultiplier(i)>api.warpSpeedMultiplier(i-1));
    assert.ok(api.warpObstacleProgress(i)>api.warpObstacleProgress(i-1));
    assert.ok(api.warpPilotSpeed(i,true,1)<=30);
  }
  assert.match(warp, /state\.tubeTravel \+= dt \* speed \* 1\.48/);
  assert.match(warp, /state\.tubeShimmerTime = Number\(state\.tubeShimmerTime \|\| 0\) \+ dt \* Math\.min\(12, speed\)/);
  assert.match(bridge, /Math\.sin\(shimmerTime \* 1\.05/); // Dr Arena rev. 37-38: the wall shimmer on the shimmer clock
  const steer=api.warpSteerStep;
  const run=dt=>{let a=0,v=0;for(let t=0;t<1-1e-8;t+=dt){const s=steer(a,v,1,dt);a=s.angle;v=s.velocity;}return {a,v};};
  assert.ok(Math.abs(run(.1).a-run(1/60).a)<1e-8,"steering must integrate independently of FPS");
  assert.equal(run(.1).v,-2.2);
});


test("starting another Tube after asteroid comeback resets the cancel anchor to this trip's launch pose", () => {
  const tube = section(warp, "function showTube()", "function finishTube");
  assert.match(tube, /state\.savedPosition = startRuntime\.ship\.position\.clone\(\)/);
  assert.match(tube, /state\.savedQuaternion = startRuntime\.ship\.quaternion\.clone\(\)/);
  assert.match(tube, /state\.returnPosition = null/);
  assert.match(tube, /state\.returnQuaternion = null/);
});

test("cancelling Warp on the asteroid keeps that locale and those coordinates", () => {
  const close = section(warp, "function closeOverlay(restoreMain)", "function showTube()");
  assert.match(close, /CANCEL KEEPS THE ASTEROID LOCALE/);
  assert.match(close, /const keepAsteroid = !!\(state\.maze && state\.maze\.active\)/);
  assert.match(close, /state\.mode = "maze"/);
  assert.match(close, /window\.BCMDeepSpaceWarpFrame = updateMazeFrame/);
  assert.match(close, /!\(state\.place && state\.place\.id === "asteroid"\)/);
  assert.match(close, /engine\.setExternalHUD\(placeLabel/);
  assert.doesNotMatch(close, /if \(state\.maze && state\.maze\.active\) return/);
});

test("a new Tube attempt snapshots the currently selected sector as its own origin", () => {
  const tube = section(warp, "function showTube()", "function finishTube");
  assert.match(tube, /state\.launchNav = state\.nav/);
  assert.match(tube, /state\.launchSectorProgressed = state\.sectorProgressed/);
});


test("Hull Dive has dense bounded smoke, water-dependent bubbles and independent Crew gamepads", () => {
  assert.match(hull, /const puffCount = 54/);
  assert.match(hull, /const bubbleCount = 96/);
  assert.match(hull, /activeCount = level > 0\.01 \? Math\.min\(bubble\.particleCount, Math\.max\(6, Math\.ceil\(level \* bubble\.particleCount \* 2\.2\)\)\)/);
  assert.match(hull, /function readAssignedGamepads\((padIndex=null)?\)/);
  assert.match(hull, /if \(connected\.length === 1\) return \[null, connected\[0\]\]/);
  assert.match(hull, /return \[connected\[0\] \|\| null, connected\[1\] \|\| null\]/);
  assert.match(hull, /canvas\.addEventListener\("pointerdown"/);
  assert.match(hull, /pointerInteraction\.action === "pump"/);
  assert.match(hull, /pointerInteraction\.action === "repair"/);
  assert.match(hull, /root\.style\.cssText = "position:fixed;left:auto;top:auto;right:max\(10px,env\(safe-area-inset-right\)\)/);
});

test("Warp tube impacts progressively call the compartment damage contract", () => {
  assert.match(warp, /state\.warpCollisionCount = Math\.min\(99, Number\(state\.warpCollisionCount \|\| 0\) \+ 1\)/);
  assert.match(warp, /const damage = Math\.min\(24, 4 \+ state\.warpCollisionCount \* 1\.6\)/);
  assert.match(warp, /repair\.triggerExternalImpact\(compartmentId, damage\)/);
  assert.match(location, /if \(approachDistance < 22 && approachDistance > 2\.65\)/);
  assert.match(warp, /state\.ringPlatformer \|\| state\.hullOpen/);
  assert.match(warp, /findRingAudioSource\(\)/);
  assert.match(warp, /candidate === "ring\.mp3"/);
});


test("Ring intro plays ringgummy.mp4 and starts ring.mp3 on the first rendered video frame", () => {
  assert.match(warp, /function findRingTransitionVideoSource\(\)/);
  assert.match(warp, /fileName\(asset\) === "ringgummy\.mp4"/);
  const transition = section(warp, "function playRingTransition", "function openRingPlatformer");
  assert.match(transition, /prepareRingAudio\(\)/);
  assert.match(transition, /video\.requestVideoFrameCallback\(startSoundOnFirstFrame\)/);
  assert.match(transition, /video\.addEventListener\("ended", enterLevel/);
  assert.match(transition, /attemptOpenRingPlatformer\(maze, true\)/);
  assert.match(warp, /ringTransitionActive: false/);
});

test("Ring Frontier is a continuous side-scrolling action level with three large boss arenas", () => {
  const ring = section(warp, "function openRingPlatformer(maze, afterTransition = false)", "function finishRingPlatformer");
  assert.ok(ring.includes('world.name = "bcm-ring-frontier-side-scroll"'));
  assert.ok(ring.includes("function buildRingWorld()"));
  assert.ok(ring.includes("new THREE.OrthographicCamera"));
  assert.ok(ring.includes("window.BCMDeepSpaceWarpRender = renderRingViews"));
  assert.ok(ring.includes("data-ring-single"));
  assert.ok(ring.includes("data-ring-multi"));
  assert.ok(ring.includes("window.BCMMiniCrewSelection?.players"));
  assert.ok(ring.includes("BCMCrewCore?.requestCrewTexture"), "Ring asks crew-core for the Crew, not Tower");
  assert.ok(ring.includes("function updateSplitState()"));
  assert.ok(ring.includes("function renderRingViews(frameContext)"));
  assert.ok(ring.includes("function drawMiniMap()"));
  assert.ok(ring.includes("function updateBosses(dt, now)"));
  assert.ok(ring.includes("const bosses = ["));
  assert.ok(ring.includes("СБОЙНЫЙ СТРАЖ"));
  assert.ok(ring.includes("ПЛАЗМЕННЫЙ СЕРДЕЧНИК"));
  assert.ok(ring.includes("СТАРШИЙ СИНГУЛЯРНОСТИ"));
  assert.ok(ring.includes("defeatedBosses < barrier.unlockAfter"));
  assert.match(ring, /maze\.cells/);
  assert.match(ring, /bcm-asteroid-cell-room/);
  assert.match(ring, /respawnMs: 240000/);
  assert.doesNotMatch(ring, /function triggerTurn\(|function triggerFloor\(/);
  assert.ok(warp.includes("maze.ringCompleted = success"));
  assert.match(warp, /ringApproachArmed: true/);
  assert.match(warp, /state\.ringApproachArmed = false/);
  assert.match(location, /if \(ringDistance > 4\.2\) \{\s*state\.ringApproachArmed = true;\s*state\.ringEntryFailed = false;/);
  assert.match(location, /state\.ringApproachArmed && !state\.ringEntryFailed && !state\.ringPlatformer &&[\s\S]{0,80}!maze\.ringCompleted/);
  assert.ok(ring.includes("function makeComicBackdrop(zone)"));
  assert.ok(ring.includes("new THREE.CanvasTexture(canvas)"));
  assert.ok(ring.includes("Each boss gets a framed arena"));
  assert.ok(ring.includes("bossOutlineGeometry"));
  assert.ok(ring.includes("worldTextures.push(texture)"));
});
test("Ring uses the shared WebGL renderer and exposes Tower's Crew alpha-cleaning helper", () => {
  assert.match(sim, /window\.BCMDeepSpaceWarpRender\(\{/);
  assert.match(sim, /deepSpaceCustomRendered = window\.BCMDeepSpaceWarpRender/);
  assert.match(sim, /window\.BCMDeepSpaceWarpPoll\(\{/);
  assert.match(tower, /window\.BCMTowerAPI\.makeCrewSpriteTexture = \(url\)/);
  assert.match(tower, /assetTexture\(String\(url \|\| ""\), renderer, \{ cutout: true \}\)/);
  assert.match(warp, /function renderRingViews\(frameContext\)/);
  assert.match(warp, /renderer\.render\(activeScene, view\.camera\)/);
  assert.doesNotMatch(warp, /new THREE\.WebGLRenderer/);
  assert.match(warp, /function updateRoomSlice\(\)/);
});

test("Ring transition video asset is present in the Mini-Sim merge checkout", async () => {
  const info = await stat(new URL("../mini-sim/assets/ringgummy.mp4", import.meta.url));
  assert.equal(info.isFile(), true);
  assert.ok(info.size > 0, "ringgummy.mp4 must not be an empty placeholder");
});

test("Ring soundtrack asset is present in the Mini-Sim merge checkout", async () => {
  const info = await stat(new URL("../mini-sim/assets/ring.mp3", import.meta.url));
  assert.equal(info.isFile(), true);
  assert.ok(info.size > 0, "ring.mp3 must not be an empty placeholder");
});


test("asteroid wall contact and flight radius match the 0.11.2 baseline", () => {
  const body = section(location, "function updateMazeFrame(frame)", "function disposeMaze");
  assert.match(body, /for \(let pass = 0; pass < 2; pass \+= 1\)/);
  assert.match(body, /ship\.velocity\.x \*= 0\.15/);
  assert.match(body, /ship\.velocity\.y \*= 0\.15/);
  assert.match(body, /ship\.velocity\.z \*= 0\.15/);
  assert.doesNotMatch(body, /Sweep the ship's previous-to-current segment/);
  assert.doesNotMatch(body, /const previousPosition = maze\.lastPosition/);
  assert.match(location, /flyRadius: 160/);
  const radialBoundary = section(body, "const fromCenter = pos.clone().sub(maze.center);", "// Local artificial gravity activates near the gold ring");
  assert.match(radialBoundary, /ship\.velocity\.multiplyScalar\(0\.25\)/);
  assert.doesNotMatch(radialBoundary, /boundaryNormal|outwardSpeed|addScaledVector/);
});

test("Ring entry remains armed when the engine runtime is unavailable", () => {
  const body = section(warp, "function openRingPlatformer(maze, afterTransition = false)", "function finishRingPlatformer");
  const unavailable = body.indexOf("if (!runtime?.ship || !runtime.THREE || !runtime.scene) return false");
  const disarm = body.indexOf("state.ringApproachArmed = false");
  assert.ok(unavailable >= 0 && disarm > unavailable, "validate the engine before disarming Ring entry");
});


test("Ring transition hides duplicate entry UI and re-arms after a failed level start", () => {
  const body = section(warp, "function playRingTransition(maze, source, engine)", "function pauseLevelOst()");
  assert.match(body, /state\.ringTransitionActive = true;[\s\S]{0,120}ringEnterButton\.hidden = true/);
  assert.match(body, /if \(!attemptOpenRingPlatformer\(maze, true\)\) \{[\s\S]*?state\.ringEntryFailed = true;[\s\S]*?syncRingButtonVisibility\(\);/);
  const entry = section(warp, "function attemptOpenRingPlatformer(maze, afterTransition = false)", "if (typeof MutationObserver");
  assert.match(entry, /state\.ringEntryFailed = true/);
  assert.match(entry, /state\.ringApproachArmed = true/);
  assert.match(entry, /RING ENTRY FAILED/);
  assert.match(location, /if \(ringDistance > 4\.2\) \{[\s\S]{0,120}state\.ringEntryFailed = false/);
});


test("Ring entry failures are retryable and don't disable the asteroid collision callback", () => {
  const entry = section(warp, "function attemptOpenRingPlatformer(maze, afterTransition = false)", "if (typeof MutationObserver");
  assert.match(entry, /state\.ringEntryFailed = true/);
  assert.match(entry, /state\.ringApproachArmed = true/);
  assert.match(entry, /RING ENTRY FAILED/);
  assert.match(location, /!state\.ringEntryFailed && !state\.ringPlatformer/);
  assert.match(location, /if \(ringDistance > 4\.2\) \{[\s\S]{0,100}state\.ringEntryFailed = false/);
  const callbacks = section(sim, "function reportDeepSpaceCallbackError(label, error)", "function toggleSettings()");
  assert.doesNotMatch(callbacks, /window\.BCMDeepSpaceWarpFrame = null/);
  assert.doesNotMatch(callbacks, /window\.BCMDeepSpaceWarpPoll = null/);
});


test("Ring initialization is transactional and restores the asteroid on setup failure", () => {
  const entry = section(warp, "function attemptOpenRingPlatformer(maze, afterTransition = false)", "if (typeof MutationObserver");
  assert.ok(entry.includes("const snapshot = {"));
  assert.ok(entry.includes("sceneChildren: new Set"));
  assert.ok(entry.includes("function restoreEntrySnapshot()"));
  assert.ok(entry.includes("partialCleanup"));
  assert.ok(entry.includes("snapshot.mazeGroup.visible = snapshot.mazeVisible"));
  assert.ok(entry.includes("snapshot.shipVisual.visible = snapshot.shipVisible"));
  assert.ok(entry.includes("snapshot.scene.background = snapshot.sceneBackground"));
  assert.ok(entry.includes("RING ENTRY FAILED · ASTEROID RESTORED"));

  const ring = section(warp, "function openRingPlatformer(maze, afterTransition = false)", "function finishRingPlatformer");
  const cleanupReady = ring.indexOf("state.ringPlatformerCleanup = () => {");
  assert.ok(cleanupReady >= 0);
  assert.ok(ring.indexOf("maze.group.visible = false;") > cleanupReady,
    "do not hide the asteroid before failure cleanup is registered");
  assert.ok(ring.indexOf("scene.background = new THREE.Color(0x030812)") > cleanupReady,
    "commit the Ring scene switch only after setup is ready");
});

test("Room 2 collision surfaces do not extend into open space", () => {
  const collisionSource = section(sim, "function collideCorridorShell(before)", "function collide(previousPosition)");
  const makeCollider = (ship, shellCrossed) => new Function(
    "ship", "shellCrossed", "hasOpenBacksideDoor",
    "let exteriorFlight = false;\n" + collisionSource +
      "\nreturn { run: collideCorridorShell, isExterior: () => exteriorFlight };"
  )(ship, shellCrossed, () => true);
  const collide = (before, after) => {
    const ship = { position: { ...after }, velocity: { x: 0, y: 0, z: 0 } };
    const collider = makeCollider(ship, (a, b, edge) =>
      (a >= edge && b < edge) || (a <= edge && b > edge));
    const blocked = collider.run({ ...before });
    return { ship, blocked, exterior: collider.isExterior() };
  };

  const openSide = collide({ x: 5.5, y: 20, z: -60 }, { x: 6.5, y: 20, z: -60 });
  assert.equal(openSide.blocked, false, "X wall plane outside the side wall must be open");
  assert.equal(openSide.ship.position.x, 6.5);

  const openYSide = collide({ x: 20, y: 3, z: -60 }, { x: 20, y: 4, z: -60 });
  assert.equal(openYSide.blocked, false, "Y wall plane outside the side wall must be open");
  assert.equal(openYSide.ship.position.y, 4);

  const openCap = collide({ x: 20, y: 0, z: -46.5 }, { x: 20, y: 0, z: -48.5 });
  assert.equal(openCap.blocked, false, "Room 2 front plane outside its cross-section must be open");
  assert.equal(openCap.ship.position.z, -48.5);

  const openRoom1Band = collide({ x: 20, y: 0, z: 5.8 }, { x: 20, y: 0, z: 0 });
  assert.equal(openRoom1Band.blocked, false, "Room 1 fallback must not capture a ship in space");
  assert.equal(openRoom1Band.ship.position.x, 20);
  assert.equal(openRoom1Band.ship.position.z, 0);

  const actualSide = collide({ x: 5.5, y: 0, z: -60 }, { x: 6.5, y: 0, z: -60 });
  assert.equal(actualSide.blocked, true, "the actual Room 2 side wall remains solid");
  assert.equal(actualSide.ship.position.x, 5.94);

  const actualCap = collide({ x: 0, y: 0, z: -46.5 }, { x: 0, y: 0, z: -48.5 });
  assert.equal(actualCap.blocked, false, "the central Room 2 return opening is passable in both directions");
  assert.equal(actualCap.ship.position.z, -48.5);

  const offCenterCap = collide({ x: 5.95, y: 0, z: -46.5 }, { x: 5.95, y: 0, z: -48.5 });
  assert.equal(offCenterCap.blocked, true, "the Room 2 cap stays solid outside the central opening");
  assert.equal(offCenterCap.ship.position.z, -47.44);

  const room2Exit = collide({ x: 0, y: 0, z: -84.4 }, { x: 0, y: 0, z: -84.8 });
  assert.equal(room2Exit.blocked, false, "the normal Room 2 rear exit remains open");
  assert.equal(room2Exit.exterior, true);
  assert.equal(room2Exit.ship.position.z, -84.8);
});

test("V opens the next-destination map from asteroid flight without resetting the ship", () => {
  assert.match(warp, /window\.BCMDeepSpaceWarpToggle = function \(\) \{[\s\S]*?state\.mode === "closed"\)[\s\S]*?state\.mode === "maze"[\s\S]*?returnToWarpMap\(\)/);
  const body = section(warp, "function returnToWarpMap()", "function resizeBackdrop()");
  assert.match(body, /state\.returnPosition = runtime\.ship\.position\.clone\(\)/);
  assert.match(body, /state\.returnQuaternion = runtime\.ship\.quaternion\.clone\(\)/);
  assert.doesNotMatch(body, /engine\.teleport\(state\.savedPosition,\s*state\.savedQuaternion\)/);
  assert.match(warp, /NEXT WARP DESTINATION · V/);
  assert.match(warp, /СЛЕДУЮЩИЙ ПЕРЕХОД · V/);
  assert.match(warp, /z-index:1001400/);
  assert.match(warp, /ENTER THE RING/);
  assert.match(warp, /BCMDialogue\?\.hideOperator/);
  assert.match(warp, /canvasEl\.clientWidth/);
  assert.match(warp, /ЯЧЕЙКА · ОТКРЫТАЯ ДВЕРЬ ВЕДЁТ К МЕСТУ ВЫСАДКИ/);
  assert.match(warp, /nextDirectionTowardLarge\(start\)/);
});


test("every backside shell tile is a proximity door; Room 2 corridor walls remain solid", () => {
  const shellBuild = section(sim, "function buildStarbaseExterior(parent)", "function trackSurfaceName");
  assert.ok(shellBuild.includes("function addPanel(material, x, y, z, w, h, rx, ry, surface)"));
  assert.ok(shellBuild.includes("const doorEligible = !!surfaceInfo;"));
  assert.ok(!shellBuild.includes("Math.random() < 0.095"));
  assert.ok(shellBuild.includes('addPanel(sideLeft, -outerX, y, center, segmentWidth, sideCellH, 0, -Math.PI / 2, "left")'));
  assert.ok(shellBuild.includes('addPanel(sideRight, outerX, y, center, segmentWidth, sideCellH, 0, Math.PI / 2, "right")'));
  assert.ok(shellBuild.includes('rotationY === 0 ? "front" : "rear"'));
  assert.ok(sim.includes("function updateBacksideDoors(dt, now)"));
  assert.ok(sim.includes("const openRange = 12.0"));
  assert.ok(sim.includes("const closeRange = 14.5"));
  assert.ok(sim.includes("panel.halfA + footprintPadding"));
  assert.ok(sim.includes("panel.halfB + footprintPadding"));

  const roomInterior = section(sim, "function collide(previousPosition)", "function updatePhysics(dt)");
  assert.match(roomInterior, /const room2Interior =/);
  assert.match(roomInterior, /ship\.position\.x = Math\.max\(-5\.3, Math\.min\(5\.3, ship\.position\.x\)\)/);
  assert.match(roomInterior, /ship\.position\.y = Math\.max\(-3\.2, Math\.min\(3\.2, ship\.position\.y\)\)/);

  const shellCollider = section(sim, "function collideStarbaseShell(before, allowInteriorOpenings)", "function collideCorridorShell(before)");
  assert.ok(shellCollider.includes('hasOpenBacksideDoor("x"'));
  assert.ok(shellCollider.includes('hasOpenBacksideDoor("y"'));
  assert.ok(shellCollider.includes('hasOpenBacksideDoor("z"'));
  const corridorCollider = section(sim, "function collideCorridorShell(before)", "function collide(previousPosition)");
  assert.ok(corridorCollider.includes('hasOpenBacksideDoor("z", room.rearZ, before, after)'));
  assert.ok(corridorCollider.includes("if (rearPassageOpen)"));
  assert.ok(!corridorCollider.includes("else if (before.z > room.rearZ && after.z < room.rearZ)"));
});

test("a backside passage needs every tile under the ship footprint fully open", () => {
  const helperSource = section(sim, "function hasOpenBacksideDoor(axis, edge, before, after)", "function collideStarbaseShell(before, allowInteriorOpenings)");
  const makeCheck = (panels) => new Function(
    "backside",
    "shellCrossed",
    helperSource + "\nreturn hasOpenBacksideDoor;"
  )({ panels }, (a, b, edge) => (a >= edge && b < edge) || (a <= edge && b > edge));
  const panel = {
    doorEligible: true,
    doorState: "OPEN",
    normalAxis: "x",
    base: { x: 16, y: 0, z: -60 },
    tangentA: "z",
    tangentB: "y",
    halfA: 2.25,
    halfB: 3
  };
  const before = { x: 15, y: 0, z: -60 };
  const after = { x: 17, y: 0, z: -60 };
  assert.equal(makeCheck([panel])("x", 16, before, after), true);
  assert.equal(makeCheck([{ ...panel, doorState: "CLOSING" }])("x", 16, before, after), false);
  assert.equal(makeCheck([{ ...panel, doorEligible: false }])("x", 16, before, after), false);

  const upper = { ...panel, base: { ...panel.base, y: 3 } };
  const lower = { ...panel, base: { ...panel.base, y: -3 } };
  assert.equal(makeCheck([upper, { ...lower, doorState: "CLOSED" }])("x", 16, before, after), false,
    "a ship on the tile seam must not pass while a neighboring tile is closed");
  assert.equal(makeCheck([upper, lower])("x", 16, before, after), true,
    "neighboring tiles open together to provide real clearance at a seam");
});

test("asteroid physics restores the 0.11.2 wall-contact and flight-radius baseline", () => {
  const body = section(location, "function updateMazeFrame(frame)", "function disposeMaze");
  assert.match(body, /for \(let pass = 0; pass < 2; pass \+= 1\)/);
  assert.match(body, /ship\.velocity\.x \*= 0\.15/);
  assert.match(body, /ship\.velocity\.y \*= 0\.15/);
  assert.match(body, /ship\.velocity\.z \*= 0\.15/);
  assert.doesNotMatch(body, /Sweep the ship's previous-to-current segment/);
  assert.doesNotMatch(body, /const previousPosition = maze\.lastPosition/);
  assert.match(location, /flyRadius: 160/);
  const radialBoundary = section(body, "const fromCenter = pos.clone().sub(maze.center);", "// Local artificial gravity activates near the gold ring");
  assert.match(radialBoundary, /ship\.velocity\.multiplyScalar\(0\.25\)/);
  assert.doesNotMatch(radialBoundary, /boundaryNormal|outwardSpeed|addScaledVector/);
});

test("asteroid Hydrogen pickup has an obvious H+1 effect and updates the real mission counter", () => {
  const effect = section(location, "function spawnCrystalPickupEffect(position, pickupLabel)", "function updateCrystalPickupEffects(dt)");
  assert.match(effect, /new THREE\.CanvasTexture\(labelCanvas\)/);
  assert.match(effect, /pickupLabel \|\| "CORE \+1"/);
  assert.match(effect, /pickupLabel === "H \+1"/);
  assert.match(effect, /labelSprite\.scale\.set/);

  const collect = section(location, "maze.crystals.forEach((crystal) => {", "updateCrystalPickupEffects(Math.min");
  // BUG-122: a core shard is a core shard, Hydrogen is a thing of its own.
  assert.match(collect, /spawnCrystalPickupEffect\(pickupPosition, "CORE \+1"\)/);
  assert.doesNotMatch(collect.slice(0, collect.indexOf("placeHydrogen(")), /hydrogen/i);
  {
    const code = section(location, "function hydrogenCells(maze, mission)", "function enterAsteroidMaze()"), said = [], sent = [];
    const world = { BCMWorldMission: { hydrogenUnlocked: false, hydrogenCount: 0, hydrogenCollectedIds: {} }, dispatchEvent: (e) => { sent.push(e.detail); const m = world.BCMWorldMission; m.hydrogenCollectedIds[e.detail.crystalId] = true; m.hydrogenCount += 1; } };
    class V { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } copy(v) { return Object.assign(this, { x: v.x, y: v.y, z: v.z }); } clone() { return new V(this.x, this.y, this.z); } distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } }
    class Mesh { constructor() { this.position = new V(); this.rotation = { x: 0, y: 0 }; this.visible = true; } add() {} }
    const T = { SphereGeometry: class {}, TorusGeometry: class {}, MeshBasicMaterial: class {}, Mesh, Group: Mesh };
    const api = new Function("window", "CustomEvent", "hashSeed", "setMazeStatus", code + "\nreturn { hydrogenCells, placeHydrogen, stepHydrogen };")(world, class { constructor(t, o) { this.type = t; this.detail = o.detail; } },
      (t) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }, (t) => said.push(t));
    const cells = []; for (let x = 0; x < 5; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 5; z++) cells.push({ x, y, z });
    // The pilot has taken the whole core long before the quest: the owner's dead end.
    const maze = { seed: 77, cells, startCell: { x: 0, y: 1, z: 0 }, exitCell: { x: 4, y: 1, z: 4 }, crystals: [{ cell: { x: 2, y: 1, z: 2 }, taken: true }], group: new Mesh(), spawnCrystalPickupEffect: (p, label) => said.push(label) }, at = (x, y, z) => new V(x * 9, y * 9, z * 9);
    api.placeHydrogen(maze, T, at); assert.equal(maze.hydrogens, undefined, "Hydrogen before the quest");
    world.BCMWorldMission.hydrogenUnlocked = true; api.placeHydrogen(maze, T, at); assert.equal(maze.hydrogens.length, 3);
    const names = maze.hydrogens.map((h) => JSON.stringify(h.cell)); assert.equal(new Set(names).size, 3); assert.ok(maze.hydrogens.every((h) => h.cell.y === 1 && JSON.stringify(h.cell) !== '{"x":2,"y":1,"z":2}'));
    api.stepHydrogen(maze, at(0, 1, 0), 0.016); assert.equal(sent.length, 0);
    for (const h of maze.hydrogens.slice(0, 2)) { api.stepHydrogen(maze, h.mesh.position.clone(), 0.016); api.stepHydrogen(maze, h.mesh.position.clone(), 0.016); }
    assert.equal(sent.length, 2); assert.equal(sent[0].type, "asteroid-hydrogen"); assert.ok(said.includes("H +1"));
    // Away and back, to the same asteroid: only the last one waits, in a new place or its own.
    const again = { ...maze, hydrogens: undefined }; api.placeHydrogen(again, T, at); assert.equal(again.hydrogens.length, 1); api.stepHydrogen(again, again.hydrogens[0].mesh.position.clone(), 0.016); assert.equal(world.BCMWorldMission.hydrogenCount, 3);
    const done = { ...maze, hydrogens: undefined }; api.placeHydrogen(done, T, at); assert.equal(done.hydrogens.length, 0);
  }

  const missionSource = section(sim, "function recordHydrogenShard(detail)", "window.BCMWorldMissionAPI = {");
  assert.match(missionSource, /worldMission\.hydrogenCollectedIds\[id\]/);
  assert.match(missionSource, /worldMission\.hydrogenCount = Math\.min\(3, worldMission\.hydrogenCount \+ 1\)/);
  const mission = { hydrogenUnlocked: true, medusaUnlocked: false, hydrogenCount: 0, hydrogenCollectedIds: {} };
  const labels = [];
  const dialogs = [];
  const events = [];
  const record = new Function(
    "worldMission", "updateHydrogenMissionLabel", "interfaceLanguage",
    "showOperatorDialog", "window", "CustomEvent", "labyrinthSeed",
    missionSource + "\nreturn recordHydrogenShard;"
  )(
    mission,
    () => labels.push(mission.hydrogenCount),
    "en",
    (...args) => dialogs.push(args),
    { dispatchEvent: (event) => events.push(event) },
    function CustomEvent(type, init) { this.type = type; this.detail = init.detail; },
    123
  );
  record({ crystalId: "seed-a:1,1,2", asteroidSeed: "seed-a", cell: { x: 1, y: 1, z: 2 } });
  record({ crystalId: "seed-a:1,1,2", asteroidSeed: "seed-a", cell: { x: 1, y: 1, z: 2 } });
  assert.equal(mission.hydrogenCount, 1, "duplicate crystal IDs must not increment Hydrogen twice");
  record({ crystalId: "seed-a:2,1,2", asteroidSeed: "seed-a", cell: { x: 2, y: 1, z: 2 } });
  record({ crystalId: "seed-a:3,1,2", asteroidSeed: "seed-a", cell: { x: 3, y: 1, z: 2 } });
  assert.equal(mission.hydrogenCount, 3);
  assert.equal(mission.medusaUnlocked, true);
  assert.equal(events.filter((event) => event.type === "bcm:mission:medusa-unlocked").length, 1);
  assert.ok(labels.includes(1) && labels.includes(2) && labels.includes(3));
});


test("Tower Player 2 jump uses Right Ctrl through Crew Core, not a private key map", () => {
  const start = tower.indexOf("const controls = [0, 1].map");
  const end = tower.indexOf("let towerMenuCursor", start);
  assert.ok(start >= 0 && end > start, "Tower must create its player adapters in Crew Core");
  const adapters = tower.slice(start, end);
  assert.match(adapters, /replaceBindings: true/);
  assert.match(adapters, /ArrowLeft: "left"/);
  assert.match(adapters, /ArrowRight: "right"/);
  assert.match(adapters, /ArrowUp: "up"/);
  assert.match(adapters, /ArrowDown: "down"/);
  assert.match(adapters, /ControlRight: "jump"/);
  assert.match(adapters, /ShiftRight: "activate"/);
  assert.doesNotMatch(tower, /const keyMap =/);
  assert.match(tower, /P2: ←\/→ \+ ↑\/↓ \+ Right Ctrl \+ Shift/);
  assert.doesNotMatch(tower, /P2: ←\/→ \+ ↑\/↓ \+ X \+ Shift/);
});

test("Ring QA relocation resets swept collision origin without bypassing the normal entry guard", () => {
  const source = section(warp, "    // Standalone QA can place the ship in the exit cell", "    function enableWarpTilt(recalibrate)");
  const vector = (x, y, z) => ({x, y, z,
    clone(){return vector(this.x, this.y, this.z);},
    copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;},
    distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}
  });
  const ship = {position: vector(0, 0, 0), quaternion: {}};
  const maze = {active:true, lastPosition:vector(0,0,0), beacon:{getWorldPosition(out){return out.copy(vector(7,8,9));}}};
  const state = {mode:"maze", maze, ringApproachArmed:true};
  let teleports=0;
  const engine={getRuntime:()=>({ship}), teleport(pos,q){assert.equal(q,ship.quaternion);ship.position.copy(pos);teleports++;return true;}};
  const install = (hostname, search) => {
    const window = {location:{hostname,search}};
    new Script(source).runInNewContext({window,URLSearchParams,state,api:()=>engine});
    return window.BCMDeepSpaceWarpQAApproachRing;
  };
  assert.equal(install("walkingyog.com","?bcm_qa_ring_boss=1"),undefined);
  assert.equal(install("127.0.0.1",""),undefined);
  const approach=install("127.0.0.1","?bcm_qa_ring_boss=1");
  state.hullOpen=true;
  assert.equal(approach(),null);
  state.hullOpen=false;state.ringApproachArmed=false;
  assert.equal(approach(),null);
  state.ringApproachArmed=true;
  const result=approach();
  assert.equal(teleports,1);
  assert.equal(result.distance,0);
  assert.equal(result.armed,true);
  assert.equal(maze.lastPosition.distanceTo(ship.position),0);
  assert.equal(state.ringPlatformer,undefined,"fixture must not open Ring itself");
  assert.equal(state.ringTransitionActive,undefined);
  assert.equal(state.mode,"maze");
});

test("Warp More displays just the active layout even when a pad remains connected", () => {
  const nodes = {};
  const overlay = {querySelector: key => nodes[key] = {}};
  let changed;
  const win = { BCMInputDevice:{kind:"pointer"}, addEventListener(name, fn) {
    assert.equal(name,"bcm:input-device");
    changed = fn;
  }};
  new Function("window","overlay","mobileRenderTarget",
    section(warp, "    const mapHints = {", "    const closeButton = overlay.querySelector"))(win,overlay,true);
  for (const [kind, label] of [["pointer","key"],["pad","pad"],["touch","touch"],["pointer","key"]]) {
    win.BCMInputDevice.kind = kind;
    changed();
    assert.deepEqual(Object.keys(nodes).filter(key => !nodes[key].hidden), ["[data-warp-" + label + "-hint]"]);
  }
});

test("Warp tube replaces the map introduction with the current steering controls", () => {
  const launch = section(warp, "function showTube()", 'state.elapsed = 0;');
  assert.match(launch, /state\.mode = "tube";\s*window\.BCMDialogue\?\.hideControlsFor\?\.\("warp"\)/);
  const win = { BCMInputDevice:{kind:"pad"} };
  const help = {dataset:{}}, controls = {hidden:true}, state = {mode:"tube",touch:{}};
  const sync = new Function("window","state","tubeHelp","touchControls",
    section(warp,"function syncWarpTouchControls()", "function updateTube(dt, now)") +
    ";return syncWarpTouchControls;")(win,state,help,controls);
  for (const [kind, label] of [["pad",/Стик/],["touch",/пальцем/],["pointer",/A\/D/]]) {
    win.BCMInputDevice.kind = kind;
    sync();
    assert.match(help.textContent,label);
    assert.equal(controls.hidden,kind !== "touch");
  }
});
