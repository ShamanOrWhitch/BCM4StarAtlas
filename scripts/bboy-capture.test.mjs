import {test} from "node:test";
import assert from "node:assert/strict";
// Register the same real Vite/TypeScript resolver as the island and race tests before importing the battle.
import "./lib/first-planet-sim.mjs";
const {createBattle,stepBattle,POWER}=await import("../mini-sim/first-planet/src/game/bboy/battle.ts");
const dt=1/60;
test("queued freeze reaches the authored pose without skipping the motion",()=>{
 const b=createBattle("solo");stepBattle(b,dt,{power:true});stepBattle(b,dt,{freeze:true});
 while(b.clipT+dt<POWER.freezeAt){const before=b.clipT;stepBattle(b,dt,{});assert.equal(b.move,"99");assert.ok(Math.abs(b.clipT-before-dt)<1e-8);}
 stepBattle(b,dt,{});assert.equal(b.move,"freeze");assert.equal(b.clipT,POWER.freezeAt);
 for(let i=0;i<60;i++)stepBattle(b,dt,{});assert.equal(b.move,"99");assert.ok(b.clipT>POWER.freezeAt);
});
test("late freeze never rewinds the clip or awards a fake capture",()=>{
 const b=createBattle("solo");stepBattle(b,dt,{power:true});
 while(b.clipT<=POWER.freezeAt+0.2)stepBattle(b,dt,{});
 const before=b.clipT,score=b.scores[0];stepBattle(b,dt,{freeze:true});assert.equal(b.move,"99");assert.ok(b.clipT>before);assert.equal(b.scores[0],score);
});
test("one capture per take and held freeze caps at three seconds",()=>{
 const b=createBattle("solo");stepBattle(b,dt,{power:true});for(let i=0;i<500;i++)stepBattle(b,dt,{freeze:true});
 assert.equal(b.freezeHeld,3);assert.equal(b.move,"99");const before=b.clipT;stepBattle(b,dt,{});stepBattle(b,dt,{freeze:true});assert.ok(b.clipT>before);assert.equal(b.move,"99");
});
