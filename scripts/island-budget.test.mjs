import test from "node:test";
import assert from "node:assert/strict";
import {islandBudget} from "../mini-sim/first-planet/src/game/island/island-budget.ts";

test("software island budget ignores stalls, pauses and unstable recovery",()=>{
  const budget=islandBudget();
  const frames=(n,ms)=>Array.from({length:n},()=>budget.sample(ms,true)).filter(Boolean).length;
  assert.equal(frames(7,400),0);
  assert.equal(budget.sample(1000,false),false);
  assert.equal(frames(4,120),0);
  assert.equal(frames(1,20),0);
  assert.equal(budget.pixels(),832*468);
  assert.equal(frames(30,90),1);
  assert.equal(budget.pixels(),640*360);
  assert.equal(frames(89,18),0);
  assert.equal(frames(1,45),0);
  assert.equal(frames(89,18),0);
  assert.equal(frames(1,18),1);
  assert.equal(budget.pixels(),832*468);
});
