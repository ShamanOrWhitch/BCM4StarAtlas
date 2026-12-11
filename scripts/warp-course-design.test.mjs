import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js",import.meta.url),"utf8");
const from=src.indexOf("    function warpNormalizedTime("),to=src.indexOf("    // ---------------------------------------------------------------------\n    // WARP SPACE",from);
const api=new Function("const WARP_DURATION=42;\n"+src.slice(from,to)+"\nreturn {buildWarpCourse,warpLayerCrossing,warpObstacleProgress,angleDifference};")();
test("128 seeded routes have readable timing and a reachable lane across all hazard families",()=>{
 for(let seed=1;seed<=128;seed++){let s=seed;const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const l=api.buildWarpCourse(rng);assert.equal(l.length,24);
 for(let i=0;i<l.length;i++){const q=l[i];assert.ok(q.at>=2.9&&q.at<=39.1);
 if(i){assert.ok(q.at-l[i-1].at>1.4);assert.ok(Math.abs(api.angleDifference(q.safeAngle,l[i-1].safeAngle))<=.91);}
 assert.equal(q.progress,api.warpObstacleProgress(q.at));
 if(q.type==="sweeper")assert.ok(Math.abs(api.angleDifference(q.safeAngle,q.sweepAngle+q.at*q.sweepSpeed))>1.5);
 if(q.type==="spikes")assert.ok(q.blockedAngles.every(a=>Math.abs(api.angleDifference(a,q.safeAngle))>1));
 assert.notEqual(api.warpLayerCrossing(q,q.at+1,q.at-1,q.safeAngle,q.safeAngle),null);
 }}
});
test("late crossing cannot skip a hazard and interpolates across angle wrap",()=>{
 const l={at:10,resolved:false};
 assert.equal(api.warpLayerCrossing(l,9,8,0,0),null);
 assert.ok(Math.abs(api.warpLayerCrossing(l,11,9,3,-3)-Math.PI)<1e-9);
 l.resolved=true;assert.equal(api.warpLayerCrossing(l,12,11,0,0),null);
});
