import "./lib/first-planet-sim.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
const {createLapGhost,ghostTrackKey}=await import("../mini-sim/first-planet/src/game/race-ghost.ts");
const {buildTrack}=await import("../mini-sim/first-planet/src/game/track.ts");
const pos=(x,yaw=0)=>({x,y:0,z:0,yaw});
test("ghost stores actual pose, interpolates shortest yaw, separates routes and grid/flying lap",()=>{
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const key=ghostTrackKey(buildTrack(7,"first",1),"first","laps",1);
 assert.notEqual(key,ghostTrackKey(buildTrack(8,"first",1),"first","laps",1));
 const a=createLapGhost(key,true,storage);a.begin(true,pos(0,3.1));a.capture(1,pos(10,-3.1));a.split(1,1);assert.equal(a.finish(2,pos(20,-3.1)),true);
 const b=createLapGhost(key,true,storage);b.begin(true,pos(0));assert.equal(b.best(),2);assert.equal(b.pose(.5).x,5);assert.ok(Math.abs(b.pose(.5).yaw-Math.PI)<.01);b.split(1,1.25);assert.equal(b.delta(),.25);
 b.invalidate();assert.equal(b.finish(1.5,pos(20)),false);b.begin(false,pos(0));assert.equal(b.best(),0);
});
test("ghost rejects invalid records and slower laps",()=>{
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const a=createLapGhost("t",true,storage);a.begin(true,pos(0));a.capture(.2,pos(2));a.capture(.2,pos(999));a.finish(2,pos(20));
 a.begin(true,pos(0));a.capture(1,pos(5));assert.equal(a.finish(3,pos(20)),false);
 assert.equal(a.best(),2);assert.equal(a.pose(2.01),null);store.set("t:grid","{\"v\":1}");a.begin(true,pos(0));assert.equal(a.best(),0);
});

test("projection checks both sides of a vertex and is continuous through a lap seam",async()=>{
 const {project}=await import("../mini-sim/first-planet/src/game/track.ts");
 const samples=[{x:0,z:0,tx:1,tz:0,nx:0,nz:1,s:0,curvature:0},{x:10,z:0,tx:0,tz:1,nx:-1,nz:0,s:10,curvature:0},{x:10,z:10,tx:-1,tz:0,nx:0,nz:-1,s:20,curvature:0},{x:0,z:10,tx:0,tz:-1,nx:1,nz:0,s:30,curvature:0}];
 const track={seed:1,samples,length:40,halfWidth:3,checkpoints:[0,10,20,30]};
 const a=project(track,8,-1,1);assert.equal(a.index,0);assert.equal(a.s,8);assert.equal(a.lat,-1);
 const b=project(track,-1,2,0);assert.equal(b.index,3);assert.equal(b.s,38);
 const c=project(track,2,-1,3);assert.equal(c.s,2);
});
