import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source=fs.readFileSync(new URL("../mini-sim/assets/js/ring-panels.js",import.meta.url),"utf8");
const sandbox={};vm.runInNewContext(source,sandbox);
const M=sandbox.BCMRingPanels;
test("jet corridor inertia, braking and combat-speed clamp",()=>{
  const F=M.FLIGHT;
  let v=M.flightVelocity(0,1,.1,F);
  assert.ok(v>0&&v<F.airSpeed);
  assert.equal(M.flightVelocity(30,1,.1,F),F.airSpeed);
  for(let i=0;i<10;i++)v=M.flightVelocity(v,0,.1,F);
  assert.equal(v,0);
  assert.ok(M.flightVelocity(1,-1,.05,F)>0);
});
test("swept gates stop crossing from both directions, but allow the open gap",()=>{
  const g={x:0,width:.8,gap:3.2,base:2.7,amp:0,period:3,phase:0,ceilingY:5.4};
  assert.equal(M.flightGateHit(g,-3,0,3,0,0,.1,0),true);
  assert.equal(M.flightGateHit(g,3,0,-3,0,0,.1,0),true);
  assert.equal(M.flightGateHit(g,-3,1.5,3,1.5,0,.1,0),false);
  assert.equal(M.flightGateHit(g,-4,0,-3,0,0,.1,0),false);
});
test("generated flight corridor supports held thrust and reverse traversal",()=>{
  const p=M.buildFlightPanel(123,{x:1,y:2,z:3},{run:1});
  for(const t of [0,1.1,2.2,3.3])for(const direction of [-1,1]){
    const r=M.flightCrossable(p,t,{direction});
    assert.ok(r.ok&&r.presses>0,`time ${t}, direction ${direction}`);
  }
  assert.equal(M.flightCrossable(p,0,{noJet:true}).ok,false);
});
