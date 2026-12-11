import "./lib/first-planet-sim.mjs";
import {test} from "node:test";import assert from "node:assert/strict";
const {createSim}=await import("../mini-sim/first-planet/src/game/island/sim.ts");
const {captureIslandReturn,restoreIslandReturn}=await import("../mini-sim/first-planet/src/game/island/race-return.ts");
test("island race handoff preserves story, day and event state without copying the old scene callbacks",()=>{
 localStorage.clear();const a=createSim(77,"first");a.daySeconds=220;a.coins=19;a.quests.sera="go";a.crystals[0]=true;a.x=5;a.z=8;a.body.heat=43;a.depart=true;
 const oldBoard=()=>true;a.board=oldBoard;const data=captureIslandReturn(a);
 localStorage.clear();const b=createSim(77,"first");const newBoard=()=>false;b.board=newBoard;
 assert.equal(restoreIslandReturn(b,data),true);assert.equal(b.daySeconds,220);assert.equal(b.coins,19);assert.equal(b.quests.sera,"go");assert.equal(b.crystals[0],true);assert.equal(b.body.heat,43);assert.equal(b.x,5);assert.equal(b.z,8);assert.equal(b.cargoEvent,a.cargoEvent);assert.equal(b.depart,false);assert.equal(b.board,newBoard);
 assert.equal(restoreIslandReturn(createSim(78,"first"),data),false);assert.equal(restoreIslandReturn(createSim(77,"fable"),data),false);
});
