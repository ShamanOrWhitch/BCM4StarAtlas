// Owner 29.11.2026: "самолётик надо сместить к краю цветного варпа, потому что по факту там фиксируется урон".
// Obstacles contact across a finite time window; the entire interval must be drawn at the outer rim,
// where the ship is drawn. Pickups still resolve at the center.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const warp = readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");

test("the ship rides the rim of the coloured tube, where hits are counted", () => {
  // Where obstacles are when they resolve: obstacleDepth at a distance just above 0 is clamped to 1.
  assert.match(warp, /return Math\.min\(1, 0\.055 \/ \(distance \+ 0\.05\)\);/);
  assert.match(warp, /if\(layer\.resolved\)return;/);
  const depth = Number((warp.match(/const nearDepth = ([0-9.]+);/) || [])[1]);
  assert.ok(depth >= 0.99, `the ship is drawn at depth ${depth}, the hits are counted at depth 1`);
  const inward = Number((warp.match(/let craftPoint = point\(nearDepth, playerAngle, -radiusX\(nearDepth\) \* ([0-9.]+)\);/) || [])[1]);
  assert.ok(inward <= 0.06, `the ship is pulled ${Math.round(inward * 100)}% of the radius in from the rim`);
});

test("real Warp paint and collision agree throughout the finite contact window", () => {
  const take=(from,to,source=warp)=>{const a=source.indexOf(from),b=source.indexOf(to,a+from.length);assert.ok(a>=0&&b>a,from);return source.slice(a,b);};
  const render=take("function drawTubeTunnel(","function drawBackdrop");
  const paint=take("const routeProgress = warpObstacleProgress(state.elapsed);","const rx = radiusX(d);",render);
  const depth=Function("layer","elapsed","progress","const state={layers:[layer],elapsed};const warpObstacleProgress=()=>progress;let result=null;"+paint+"result=d;});return result;");
  const collide=Function(take("function angleDifference(","// ---------------------------------------------------------------------")+
    take("function warpLayerCrossing(","function warpSteerStep(")+
    take("function warpLayerGeometry(","function tubeSectionBlend(")+";return advanceWarpLayer;")();
  const gate=()=>({type:"gate",at:10,progress:.5,halfWindow:.15,safeAngle:0,gapHalf:.5});
  assert.equal(depth(gate(),9.84,.48),.055/(.5-.48+.05)); // still approaching before contact
  assert.equal(depth(gate(),9.85,.48),1); // leading edge is now at the ship
  assert.equal(depth(gate(),10,.5),1);
  assert.equal(depth(gate(),10.15,.51),1); // trailing edge is still at the ship
  assert.equal(depth(gate(),10.16,.51),null);
  const blocked=gate();const hit=collide(blocked,9.8,9.85,Math.PI,Math.PI);
  assert.equal(hit.hit,true);assert.equal(blocked.resolved,true);
  assert.equal(depth(blocked,9.85,.48),null);assert.equal(collide(blocked,9.85,10,Math.PI,Math.PI),null);
  const safe=gate();assert.equal(collide(safe,9.8,10,0,0),null);
  assert.equal(collide(safe,10,10.16,0,0).hit,false);assert.equal(safe.resolved,true);
  const pickup={...gate(),type:"boost"};
  assert.ok(depth(pickup,9.85,.48)<1);assert.equal(collide(pickup,9.8,9.85,0,0),null);
  assert.equal(collide(pickup,9.85,10,0,0).collected,true);
});
