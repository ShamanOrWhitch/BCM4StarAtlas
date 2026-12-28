import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../mini-sim/tower/assets/js/tower.js",import.meta.url),"utf8");
const extract=(n,next)=>src.slice(src.indexOf("function "+n+"("),src.indexOf("function "+next+"("));
const reset=src.match(/function resetPlanetPreload\(\) \{[\s\S]*?\n    \}/)[0];
test("route generation prevents stale preloads and duplicate timers",()=>{
 const timers=[],events=[];
 const run=new Function("timers","events",`const landingGround=()=>null;let planetPreloadQueued=false,planetPreloadGeneration=0,gameStarted=true,ascentMode=false,planetHandoffStarted=false,seed=1;const window={setTimeout:fn=>timers.push(fn)};const root={dispatchEvent:e=>events.push(e.detail)};const CustomEvent=class{constructor(type,opts){this.detail=opts.detail;}};const currentPlanetDetail=()=>({seed});${reset}\n${extract("queuePlanetPreload","beginFirstPlanetHandoff")}\nreturn {queuePlanetPreload,resetPlanetPreload,seed:n=>{seed=n}};`)(timers,events);
 run.queuePlanetPreload();run.resetPlanetPreload();run.seed(2);run.queuePlanetPreload();
 timers.shift()();assert.deepEqual(events,[]);timers.shift()();assert.deepEqual(events,[{seed:2,assetsOnly:true}]);run.queuePlanetPreload();assert.equal(timers.length,0);
});
test("retry keeps completed route",()=>{
 const calls=[];
 new Function("calls",`let gameStarted=true,planetHandoffFailed=true,ascentMode=false,planetHandoffStarted=true;const beginFirstPlanetHandoff=()=>calls.push("retry");const resetPlanetPreload=()=>calls.push("reset");${extract("startNewTower","setAction")}\nstartNewTower();`)(calls);
 assert.deepEqual(calls,["retry"]);
});

function reverseHarness(decodeDelay=160) {
  let now=0, pending=null, displayed=0, overwrite=0;
  const frames=[], targets=[], visible=[];
  const video={duration:3,readyState:2,seeking:false,muted:true,pause(){},playbackRate:1,
    get currentTime(){return displayed;},set currentTime(n){if(pending)overwrite++;pending={n,at:now+decodeDelay};this.seeking=true;this.readyState=1;targets.push(n);}};
  const finish=()=>{finish.done=true;};finish.done=false;
  const run=new Function("performance","requestAnimationFrame",extract("playDecodedReverseClip","beginReverseSpaceLabyrinthReturn")+"\nreturn playDecodedReverseClip;")({now:()=>now},cb=>frames.push(cb));
  run(video,()=>visible.push(video.currentTime),finish);
  while(!finish.done&&now<41000){now+=16;if(pending&&pending.at<=now){displayed=pending.n;pending=null;video.seeking=false;video.readyState=2;}for(const cb of frames.splice(0))cb(now);}
  return {targets,visible,overwrite,finished:finish.done,now,muted:video.muted};
}
test("Tower reverse displays decoded frames without overwriting slow seeks",()=>{
 const r=reverseHarness();assert.equal(r.finished,true);assert.equal(r.overwrite,0);assert.equal(r.targets[0],2.96);assert.deepEqual(r.visible,r.targets);assert.ok(r.visible.length>=5);assert.equal(r.visible.at(-1),0);assert.ok(r.visible.every((t,i)=>i===0||t<r.visible[i-1]));assert.equal(r.muted,true);
});
test("Tower reverse never strands pilots if decoder stalls",()=>{
 const r=reverseHarness(Infinity);assert.equal(r.finished,true);assert.equal(r.targets.length,1);assert.deepEqual(r.visible,[]);assert.equal(r.overwrite,0);assert.ok(r.now>=16000&&r.now<16032);
});
