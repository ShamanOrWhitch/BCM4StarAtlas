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

test("Tube displays all obstacle families and uses shared geometry for visual and physical contact", () => {
  const helper=section(warp,"function warpNormalizedTime(","// ---------------------------------------------------------------------\n    // WARP SPACE");
  const api=new Function("const WARP_DURATION=42;\n"+helper+"\nreturn {buildWarpCourse,warpLayerGeometry,warpBlockedSpans,warpHazardHit,advanceWarpLayer,warpSteerStep,angleDifference};")();
  const draw = section(warp, "function drawTubeTunnel", "function drawBackdrop");
  const update = section(warp, "function updateTube(dt, now)", "function hideMapBrowse()");
  assert.match(draw,/warpLayerGeometry\(layer,state\.elapsed\)/);
  assert.match(draw,/warpBlockedSpans\(geometry\.gaps\)/);
  assert.match(draw,/layer\.type === "sweeper"/);
  assert.match(draw,/layer\.type === "spikes" \|\| layer\.type === "driftSpikes"/);
  assert.match(draw,/layer\.type === "boost" \|\| layer\.type === "launcher"/);
  assert.match(draw,/const pad=geometry\.pickup/);
  assert.match(update,/advanceWarpLayer\(layer,previousElapsed,state\.elapsed,previousAngle,playerAngle,angleAt\)/);
  assert.match(update,/warpSteerStep\(previousAngle,previousVelocity,steer,steerDuration\)/);
  assert.match(update,/state\.elapsed >= WARP_DURATION && state\.layers\.every\(layer=>layer\.resolved\)/);
  assert.match(update,/state\.shields = Math\.max\(0, state\.shields - 25\)/);
  const types=["boost","driftSpikes","gate","iris","launcher","spikes","splitGate","sweeper"];
  for(let seed=1;seed<=64;seed++){
    let n=seed;
    const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
    const layers=api.buildWarpCourse(rng);
    assert.equal(layers.length,24);
    assert.deepEqual([...new Set(layers.map(l=>l.type))].sort(),types);
    assert.equal(layers.filter(l=>["boost","launcher"].includes(l.type)).length,6);
    for(const layer of layers){
      const g=api.warpLayerGeometry(layer,layer.at);
      if(g.gaps){
        assert.ok(g.gaps.every(x=>x.half>.5));
        const blocked=api.warpBlockedSpans(g.gaps);
        for(let a=.003;a<2*Math.PI;a+=.041)
          assert.equal(api.warpHazardHit(layer,a,layer.at,0),blocked.some(([lo,hi])=>a>lo&&a<hi));
      }else if(g.blocked){
        assert.ok(g.blocked.length>=2);
        assert.ok(g.blocked.every(x=>api.warpHazardHit(layer,x.angle,layer.at)));
        assert.equal(api.warpHazardHit(layer,layer.safeAngle,layer.at),false);
      }else {
        assert.ok(g.pickup&&g.pickup.half>.5);
        const hit=api.advanceWarpLayer({...layer},layer.at-.2,layer.at+.2,g.pickup.angle,g.pickup.angle);
        assert.deepEqual([hit.hit,hit.collected],[false,true]);
      }
    }
  }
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
  const home = section(warp, "function returnToOniCss()", "let asteroidMazeLocation = null");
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

test("repeat portal transit bypasses the cinematic, retains per-direction introduction, and delivers contextual arrival", () => {
  const memory = new Map();
  const sessionStorage = { getItem: k => memory.get(k), setItem: (k,v) => memory.set(k,v) };
  const code = section(mini, "  const completedPortalRoutes = new Set();", "  function finishTeleport()");
  const routes = new Function("sessionStorage", code + "\nreturn { completedPortalRoutes, rememberPortalRoute, portalArrivalCopy };")(sessionStorage);
  assert.equal(routes.completedPortalRoutes.size, 0);
  routes.rememberPortalRoute("FORWARD");
  assert.equal(routes.completedPortalRoutes.has("BACK"), false);
  const restored = new Function("sessionStorage", code + "\nreturn { completedPortalRoutes, portalArrivalCopy };")(sessionStorage);
  assert.equal(restored.completedPortalRoutes.has("FORWARD"), true);
  assert.notEqual(restored.portalArrivalCopy("BACK","ru"),restored.portalArrivalCopy("FORWARD","ru"));
  assert.notEqual(restored.portalArrivalCopy("BACK","ru"),restored.portalArrivalCopy("BACK","en"));
  const play = section(mini, "function playPortalVideo(direction)", "function tryPortal()");
  let arrivals = 0, videoReads = 0;
  const portal = { direction:"FORWARD" };
  const repeat = new Function("portal","completedPortalRoutes","finishTeleport","portalVideoUrl", "let transitionBusy=false,transitionLoading=false;\n"+play+"\nreturn playPortalVideo;");
  repeat(portal,restored.completedPortalRoutes,()=>arrivals++,()=>{videoReads++;throw Error("repeat transit must not request video");})("FORWARD");
  assert.equal(arrivals,1);
  assert.equal(videoReads,0);
  const finish = section(mini,"function finishTeleport()","function portalVideoUrl(direction)");
  assert.match(finish,/rememberPortalRoute\(direction\)/);
  assert.match(finish,/ship\.position\.set\(0, 0, 2\)/);
  assert.match(finish,/ship\.position\.set\(0, 0, -52\)/);
  assert.match(finish,/camera\.position\.copy\(ship\.position\)/);
  assert.match(finish,/showOperatorDialog\(interfaceLanguage/);
});
