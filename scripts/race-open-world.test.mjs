import "./lib/first-planet-sim.mjs";
import {test} from "node:test";import assert from "node:assert/strict";
const {createOpenRoadWorld,gateCrossing}=await import("../mini-sim/first-planet/src/game/race-open-world.ts");
const {createRace}=await import("../mini-sim/first-planet/src/game/sim.ts");
test("world lookup distinguishes dry off-road, water and a road causeway; gate needs actual forward crossing",()=>{
 const h={x:0,z:60,r:4,yaw:0,model:"test"};
 const world=createOpenRoadWorld({roads:[{points:[{x:-10,z:0},{x:10,z:0}]}],streets:[],towns:[{houses:[h]}],roadHalf:9,sea:0,height:(x,z)=>z>20?4:-2,roadHeight:()=>1.2});
 assert.deepEqual(world.surface(0,0),{road:true,height:1.2,water:false});
 assert.equal(world.surface(0,-30).water,true);assert.equal(world.surface(0,60).water,false);assert.ok(world.nearbyHouses(0,60).includes(h));
 const g={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
 assert.equal(gateCrossing({x:-1,z:2},{x:1,z:2},g,4),true);
 assert.equal(gateCrossing({x:-1,z:9},{x:1,z:9},g,4),false);
 assert.equal(gateCrossing({x:1,z:2},{x:-1,z:2},g,4),false);
});
test("Twinsun world derby is not a road corridor, classic remains available",()=>{
 const r=createRace(7,"first",1,"derby","world");
 assert.ok(r.map&&r.openWorld);assert.equal(createRace(7,"first",1,"derby","classic").openWorld,null);
 const you=r.cars[0],t=r.map.towns[0];
 const candidate=Array.from({length:16},(_,i)=>({x:t.x+70*Math.cos(i*Math.PI/8),z:t.z+70*Math.sin(i*Math.PI/8)})).find(p=>!r.openWorld.surface(p.x,p.z).water&&!r.openWorld.nearbyHouses(p.x,p.z).some(h=>Math.hypot(h.x-p.x,h.z-p.z)<h.r+3));
 assert.ok(candidate);
 Object.assign(you,candidate,{speed:0,lat:0});r.step(1/60,{throttle:0,brake:0,steer:0,drift:false,handbrake:false,use:false},true);
 assert.ok(Math.hypot(you.x-candidate.x,you.z-candidate.z)<1);
});
