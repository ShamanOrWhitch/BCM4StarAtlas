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


test("Twinsun bypasses: reproducible, separate surfaces, gravity and landing",async()=>{
 const {stepElevation,sameElevation}=await import("../mini-sim/first-planet/src/game/race-elevation.ts");
 const r=createRace(7,"first",1,"derby","world"),w=r.openWorld;
 assert.ok(w.viaducts.length>=1);
 assert.deepEqual(w.viaducts,createRace(7,"first",1,"derby","world").openWorld.viaducts);
 assert.notDeepEqual(w.viaducts,createRace(8,"first",1,"derby","world").openWorld.viaducts);
 const deck=w.viaducts[0],middle=deck.points[Math.floor(deck.points.length/2)],surfaces=w.surfaces(middle.x,middle.z);
 assert.ok(surfaces.some(s=>s.deck===deck.id&&s.height-surfaces[0].height>6));
 const c={altitude:surfaces[0].height,verticalSpeed:0,deck:null,airT:0};
 stepElevation(c,surfaces,1/60);assert.equal(c.deck,null);
 const ground={height:0,road:true,water:false,deck:null},upper={...ground,height:10,deck:1};
 const a={altitude:10,verticalSpeed:0,deck:1,airT:0};
 stepElevation(a,[ground],1/60);assert.ok(a.airT>0&&a.altitude<10);
 let hit=0;for(let i=0;i<180;i++)hit=Math.max(hit,stepElevation(a,[ground],1/60));
 assert.equal(a.altitude,0);assert.equal(a.airT,0);assert.ok(hit>10);
 assert.equal(sameElevation(0,10),false);
 const jump={altitude:0,verticalSpeed:0,deck:null,airT:0};
 stepElevation(jump,[ground,upper],1/60,8);assert.ok(jump.altitude>0&&jump.airT>0);
 for(let i=0;i<180;i++)stepElevation(jump,[ground,upper],1/60);
 assert.equal(jump.altitude,0);assert.equal(jump.deck,null);
});


test("viaduct guide follows entrance, deck and exit; physical wedge has matching elevation",async()=>{
 const {guideViaduct,rampHeight}=await import("../mini-sim/first-planet/src/game/race-elevation.ts");
 const d={id:1,half:5.5,points:Array.from({length:12},(_,i)=>({x:i*8,y:Math.min(i,11-i)*2,z:0}))};
 const c={x:-12,z:0,yaw:-Math.PI/2,deck:null,airT:0,deckGoal:null};
 assert.deepEqual(guideViaduct(c,[d],true),{x:0,z:0});
 assert.equal(c.deckGoal.direction,1);
 Object.assign(c,{x:32,deck:1});
 assert.deepEqual(guideViaduct(c,[d],true),{x:48,z:0});
 Object.assign(c,{x:92,deck:null});
 assert.equal(guideViaduct(c,[d],true),null);
 assert.equal(c.deckGoal,null);
 const ramp={x:0,z:0,yaw:0,half:3,len:4};
 assert.equal(rampHeight(0,2,[ramp]),0);
 assert.equal(rampHeight(0,0,[ramp]),.55);
 assert.equal(rampHeight(0,-2,[ramp]),1.1);
 assert.equal(rampHeight(4,0,[ramp]),0);
});
