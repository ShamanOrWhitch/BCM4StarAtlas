import test from "node:test";
import assert from "node:assert/strict";
import { playIsland } from "./lib/first-planet-sim.mjs";
const { createCargoEvents, cargoHeight, CARGO_REWARD, createCargoPresentation, cargoLandingBounce } = await import("../mini-sim/first-planet/src/game/island/events.ts");
test("falling supply reward is awarded once, after landing and on foot", () => {
  const e=createCargoEvents(7,"fable"), p={x:100,y:0,z:100,mode:"foot"};
  assert.equal(e.step(e.nextAt-.1,p,()=>1),0); assert.equal(e.active,null);
  assert.equal(e.step(e.nextAt,p,()=>1),0); const a=e.active; assert.ok(a);
  assert.ok(cargoHeight(a,a.born)>cargoHeight(a,a.lands));
  Object.assign(p,{x:a.x,y:a.ground,z:a.z}); assert.equal(e.step(a.lands-.1,p,()=>1),0);
  p.mode="bike"; assert.equal(e.step(a.lands,p,()=>1),0); p.mode="foot";
  assert.equal(e.step(a.lands,p,()=>1),CARGO_REWARD); assert.equal(e.active,null);
  assert.equal(e.step(a.lands+.1,p,()=>1),0); assert.equal(e.collected,1);
});
test("real island sim spawns a reachable dry cargo and credits coins once", () => {
  const {sim,hold,terrain}=playIsland(7,"fable"); const before=sim.coins;
  sim.daySeconds=sim.cargoEvent.nextAt; hold([],.1); const a=sim.cargoEvent.active; assert.ok(a);
  assert.ok(terrain.surfaceY(a.x,a.z)>=.7); sim.daySeconds=a.lands+.1;
  Object.assign(sim,{x:a.x,z:a.z,y:a.ground,vx:0,vy:0,vz:0,mode:"foot"});hold([],.2);
  assert.equal(sim.coins,before+CARGO_REWARD);hold([],1);assert.equal(sim.coins,before+CARGO_REWARD);
});

test("T24: falling, landed, collected visuals follow actual event without extra reward or expired crates", () => {
  const e=createCargoEvents(7,"fable"), p={x:100,y:0,z:100,mode:"foot"}, show=createCargoPresentation();
  assert.equal(show(e.active,e.collected,0),null);
  e.step(e.nextAt,p,()=>1);
  const a=e.active;
  assert.equal(show(a,e.collected,a.born).phase,"falling");
  const ground=show(a,e.collected,a.lands);
  assert.deepEqual(ground,{phase:"closed",x:a.x,y:a.ground,z:a.z});
  Object.assign(p,{x:a.x,z:a.z,y:a.ground});
  assert.equal(e.step(a.lands,p,()=>1),CARGO_REWARD);
  assert.equal(e.active,null);
  assert.deepEqual(show(e.active,e.collected,a.lands),{...ground,phase:"open"});
  assert.equal(show(null,e.collected,a.lands+1.9).phase,"open");
  assert.equal(show(null,e.collected,a.lands+2),null);
  assert.equal(e.step(a.lands+2,p,()=>1),0);
  const other=createCargoPresentation();
  other(a,0,a.lands);
  assert.equal(other(null,0,a.expires),null,"expired but uncollected cargo must not open");
});

test("IDEA-079: cargo rebound is deterministic, bounded, and settles without moving the event anchor",()=>{
  const e=createCargoEvents(7,"fable"), p={x:100,y:0,z:100,mode:"foot"};
  e.step(e.nextAt,p,()=>1);
  const a=e.active, snapshot={...a};
  assert.equal(cargoLandingBounce(a,a.lands-.1),0);
  assert.equal(cargoLandingBounce(a,a.lands),0);
  assert.ok(cargoLandingBounce(a,a.lands+.1)>.1);
  for(let t=0;t<2;t+=1/120){
    const b=cargoLandingBounce(a,a.lands+t);
    assert.ok(b>=0&&b<.31);
    assert.equal(b,cargoLandingBounce(a,a.lands+t));
  }
  assert.equal(cargoLandingBounce(a,a.lands+1.25),0);
  assert.equal(cargoLandingBounce(null,a.lands+.1),0);
  assert.deepEqual(a,snapshot);
  Object.assign(p,{x:a.x,z:a.z,y:a.ground});
  assert.equal(e.step(a.lands,p,()=>1),CARGO_REWARD);
});
