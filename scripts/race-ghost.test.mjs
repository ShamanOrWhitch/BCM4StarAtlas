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
