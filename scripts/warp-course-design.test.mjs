import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js",import.meta.url),"utf8");
const from=src.indexOf("    function warpNormalizedTime("),to=src.indexOf("    // ---------------------------------------------------------------------\n    // WARP SPACE",from);
const api=new Function("const WARP_DURATION=42;\n"+src.slice(from,to)+"\nreturn {buildWarpCourse,warpLayerCrossing,warpObstacleProgress,angleDifference,warpLayerGeometry,warpBlockedSpans,warpHazardHit,advanceWarpLayer,warpSteerStep};")();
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

test("Warp physical steering accelerates, brakes and has equal travel at normal and slow frame rates",()=>{
 const initial=Math.PI/2;
 const direct=api.warpSteerStep(initial,0,-1,1);
 for(const hz of [60,30,15,10]){
   let pose={angle:initial,velocity:0};
   for(let i=0;i<hz;i++)pose=api.warpSteerStep(pose.angle,pose.velocity,-1,1/hz);
   assert.ok(Math.abs(api.angleDifference(pose.angle,direct.angle))<1e-8);
   assert.equal(pose.velocity,2.2);
   pose=api.warpSteerStep(pose.angle,pose.velocity,0,.2);
   assert.ok(Math.abs(pose.velocity)<1e-8);
 }
});
test("Warp moving gates, second opening and visible blocked spans use one collision geometry",()=>{
 const q={type:"splitGate",at:10,safeAngle:0,alternateAngle:2.15,gapHalf:1,halfWindow:.1};
 assert.equal(api.warpHazardHit(q,0,10),false);assert.equal(api.warpHazardHit(q,2.15,10),false);
 assert.equal(api.warpHazardHit(q,1.2,10),true);assert.equal(api.warpHazardHit(q,.85,10),true);
 const gaps=api.warpLayerGeometry(q,10).gaps,spans=api.warpBlockedSpans(gaps);
 for(let angle=0;angle<Math.PI*2;angle+=.017){
   const blocked=spans.some(([lo,hi])=>angle>lo&&angle<hi);
   assert.equal(blocked,api.warpHazardHit(q,angle,10,0));
 }
 const iris={...q,type:"iris",motionAmp:.42,motionSpeed:1.3};
 assert.notEqual(api.warpLayerGeometry(iris,9).gaps[0].angle,api.warpLayerGeometry(iris,10).gaps[0].angle);
 assert.equal(api.warpHazardHit(iris,0,9.9),false);
 const drift={...q,type:"driftSpikes",blockedAngles:[1,-1,Math.PI],obstacleWidth:.15,motionAmp:.34,motionSpeed:1.3};
 assert.notEqual(api.warpLayerGeometry(drift,9).blocked[0].angle,api.warpLayerGeometry(drift,10).blocked[0].angle);
});
test("Warp hazard volume detects an early or late collision exactly once, including skipped render frames",()=>{
 const gate=()=>({type:"gate",at:10,safeAngle:0,gapHalf:.8,halfWindow:.12,resolved:false});
 const early=gate(),late=gate(),clean=gate();
 const e=api.advanceWarpLayer(early,9.7,10.3,1.2,0,t=>t<9.94?1.2:0);
 assert.equal(e.hit,true);assert.equal(api.advanceWarpLayer(early,10.3,10.4,0,0),null);
 const l=api.advanceWarpLayer(late,9.7,10.3,0,1.2,t=>t>10.04?1.2:0);
 assert.equal(l.hit,true);
 assert.equal(api.advanceWarpLayer(clean,9.7,10.02,0,0),null);
 assert.equal(api.advanceWarpLayer(clean,10.02,10.3,0,0).hit,false);
 assert.equal(api.advanceWarpLayer(clean,10.3,10.4,0,0),null);
});

// Production updateTube runs with graphics and external scene services stubbed, no QA damage bypass.
const warpRuntimeFixture=[
"const WARP_DURATION=42;let result=null,hullHits=0,pad=null;\nconst window={BCMHullRepairState:{triggerExternalImpact(){hullHits++}}};\nconst navigator={getGamepads:()=>pad?[pad]:[]};\nconst syncWarpTouchControls=()=>{},activeWarpVisualClass=()=>1,warpSpaceProfile=()=>({});\nconst warpSpace={warpSpaceDirectionRamp:()=>0,warpSpaceDirectionFor:()=>0};\nconst warpPrepareNextLocation=()=>{},warpRouteLabel=()=>\"\",qaNoDamage=()=>false;\nconst tubeShield={style:{}},tubeMeta={};\nfunction finishTube(success){result=success;state.mode=\"result\"}\nconst rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);",
src.slice(src.indexOf("    function warpNormalizedTime("),src.indexOf("    // ---------------------------------------------------------------------\n    // WARP SPACE",src.indexOf("    function warpNormalizedTime("))),
src.slice(src.indexOf("    function updateTube(dt, now)"),src.indexOf("    function hideMapBrowse()",src.indexOf("    function updateTube(dt, now)"))),
"const state={mode:\"tube\",elapsed:0,playerAngle:Math.PI/2,steerVelocity:0,tubeTravel:0,keys:{},touch:{},tilt:{enabled:false},\n  layers:buildWarpCourse(rng(seed)),shields:100,warpCleanPasses:0,warpPickups:0,warpCombo:0,warpBestCombo:0,warpCollisionCount:0};\nfor(let frame=0;state.mode===\"tube\"&&frame<Math.ceil(43/dt);frame++){\n  const next=state.layers.find(q=>!q.resolved);\n  const target=next?.safeAngle??state.playerAngle;\n  const error=angleDifference(target,state.playerAngle),v=state.steerVelocity;\n  const signal=error-v*.10;\n  if(device===\"keys\"){\n    state.keys.KeyA=signal>.065;state.keys.KeyD=signal<-.065;\n  }else if(device===\"pad\"){\n    pad={connected:true,axes:[Math.max(-1,Math.min(1,-signal*2.8)),0],buttons:[]};\n  }else state.pointerTarget=target;\n  updateTube(dt,frame*dt*1000);\n}\n({success:result,elapsed:state.elapsed,hits:hullHits,shields:state.shields,passes:state.warpCleanPasses,pickups:state.warpPickups,combo:state.warpBestCombo,resolved:state.layers.filter(q=>q.resolved).length});"
].join("\n");

test("Warp keyboard, gamepad and pointer targets traverse complete seeded courses at 10–60 FPS",()=>{
 const run=new Function("seed","dt","device","return eval("+JSON.stringify(warpRuntimeFixture)+")");
 for(let seed=1;seed<=16;seed++)for(const hz of [60,30,15,10])for(const device of ["keys","pad","pointer"]){
   const r=run(seed,1/hz,device),scenario=JSON.stringify({seed,hz,device,result:r});
   assert.equal(r.success,true,scenario);assert.equal(r.elapsed,42,scenario);
   assert.equal(r.hits,0,scenario);assert.equal(r.shields,100,scenario);
   assert.equal(r.passes,18,scenario);assert.equal(r.pickups,6,scenario);
   assert.equal(r.combo,18,scenario);assert.equal(r.resolved,24,scenario);
 }
});
