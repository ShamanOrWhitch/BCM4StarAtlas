import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../mini-sim/tower/assets/js/tower.js",import.meta.url),"utf8");
const extract=(n,next)=>src.slice(src.indexOf("function "+n+"("),src.indexOf("function "+next+"("));
const reset=src.match(/function resetPlanetPreload\(\) \{[\s\S]*?\n    \}/)[0];
test("route generation prevents stale preloads and duplicate timers",()=>{
 const timers=[],events=[];
 const run=new Function("timers","events",`let planetPreloadQueued=false,planetPreloadGeneration=0,gameStarted=true,ascentMode=false,planetHandoffStarted=false,seed=1;const window={setTimeout:fn=>timers.push(fn)};const root={dispatchEvent:e=>events.push(e.detail)};const CustomEvent=class{constructor(type,opts){this.detail=opts.detail;}};const currentPlanetDetail=()=>({seed});${reset}\n${extract("queuePlanetPreload","beginFirstPlanetHandoff")}\nreturn {queuePlanetPreload,resetPlanetPreload,seed:n=>{seed=n}};`)(timers,events);
 run.queuePlanetPreload();run.resetPlanetPreload();run.seed(2);run.queuePlanetPreload();
 timers.shift()();assert.deepEqual(events,[]);timers.shift()();assert.deepEqual(events,[{seed:2,assetsOnly:true}]);run.queuePlanetPreload();assert.equal(timers.length,0);
});
test("retry keeps completed route",()=>{
 const calls=[];
 new Function("calls",`let gameStarted=true,planetHandoffFailed=true,ascentMode=false,planetHandoffStarted=true;const beginFirstPlanetHandoff=()=>calls.push("retry");const resetPlanetPreload=()=>calls.push("reset");${extract("startNewTower","setAction")}\nstartNewTower();`)(calls);
 assert.deepEqual(calls,["retry"]);
});
