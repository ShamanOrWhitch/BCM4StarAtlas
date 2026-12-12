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

test("Warp active clock gives slow frames the same steering time and pauses suspended tabs",()=>{
 const advance=new Function(src.slice(src.indexOf("    function warpActiveStep("),src.indexOf("    function warpNormalizedTime("))+";return warpActiveStep")();
 for(const hz of [60,30,15,10]){
   let elapsed=0,last=1000;
   for(let i=1;i<=hz*42;i++){const now=1000+i*1000/hz;elapsed+=advance(last,now);last=now;}
   assert.ok(Math.abs(elapsed-42)<1e-8);
 }
 assert.equal(advance(1000,10000,true),0);
 assert.equal(advance(1000,10000),.12);
 assert.equal(advance(0,10000),0);
});
test("aborted or superseded Warp arrival cannot commit a later route",()=>{
 const check=new Function(src.slice(src.indexOf("    function canConfirmWarpArrival("),src.indexOf("    function warpNormalizedTime("))+";return canConfirmWarpArrival")();
 const target={},run={},ticket={target,run};
 const state={mode:"result",tubeSucceeded:true,arrivalPending:ticket,target,warpLoading:run};
 assert.equal(check(state,ticket),true);
 assert.equal(check({...state,mode:"map"},ticket),false);
 assert.equal(check({...state,tubeSucceeded:false},ticket),false);
 assert.equal(check({...state,arrivalPending:{...ticket}},ticket),false);
 assert.equal(check({...state,target:{}},ticket),false);
 assert.equal(check({...state,warpLoading:{}},ticket),false);
});
test("Canvas exceptions never advance gameplay or grant arrival",()=>{
 const body=src.slice(src.indexOf("    function drawBackdrop(now)"),src.indexOf("    // Сторож:"));
 let frames=0;
 const state={mode:"tube",elapsed:12},overlay={hidden:false};
 const draw=new Function("state","overlay","drawBackdropFrame","queueBackdropFrame","console",body+";return drawBackdrop")(
 state,overlay,()=>{throw Error("GPU");},()=>frames++,{error(){}});
 draw(90000);assert.equal(state.elapsed,12);assert.equal(state.mode,"tube");assert.equal(frames,1);
});
