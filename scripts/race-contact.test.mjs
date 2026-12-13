import "./lib/first-planet-sim.mjs";
import {test} from "node:test";import assert from "node:assert/strict";
const {velocity,pairImpulse,wallImpulse,damageSystems}=await import("../mini-sim/first-planet/src/game/race-contact.ts");
test("contact conserves momentum and separates, with lateral friction",()=>{
 const a={yaw:0,speed:30,lat:4},b={yaw:0,speed:5,lat:0};const va=velocity(a),vb=velocity(b);
 assert.equal(pairImpulse(a,b,0,-1),25);const x=velocity(a),y=velocity(b);
 assert.ok(Math.abs(x.x+y.x-va.x-vb.x)<1e-8&&Math.abs(x.z+y.z-va.z-vb.z)<1e-8);assert.ok(x.z>y.z);assert.ok(Math.abs(x.x-y.x)<4);assert.equal(pairImpulse(a,b,0,-1),0);
});
test("glancing wall preserves tangential motion, side and rear damage affect distinct systems",()=>{
 const a={yaw:0,speed:30,lat:-10};assert.equal(wallImpulse(a,1,0),10);assert.ok(a.speed>25&&a.lat>0);
 const c={left:100,right:100,brake:100,engine:100};damageSystems(c,-1,0,40);assert.ok(c.left<100);assert.equal(c.right,100);assert.equal(c.engine,100);damageSystems(c,0,1,40);assert.ok(c.engine<100);damageSystems(c,0,-1,40);assert.ok(c.brake<100);
});
