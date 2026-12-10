import test from "node:test";
import assert from "node:assert/strict";
import {createStationPortalCore} from "../mini-sim/assets/js/station-portal-core.mjs";
const P=createStationPortalCore();
test("every 40 seconds the same station graph changes routes; all rooms remain reachable",()=>{
 for(let n=3;n<=32;n++){
 const ids=Array.from({length:n},(_,i)=>"room-"+i),g=P.create(123,ids),other=P.create(123,ids.slice().reverse());
 for(let e=0;e<8;e++){
 let at=ids[0],visited=new Set();
 for(let i=0;i<n;i++){visited.add(at);const r=g.route(at,e*40000);assert.deepEqual(r,other.route(at,e*40000));assert.notEqual(r.to,at);assert.notEqual(r.to,g.route(at,(e+1)*40000).to);at=r.to;}
 assert.equal(visited.size,n);assert.equal(at,ids[0]);
 }}
});
test("a portal transit keeps its chosen destination across a shuffle",()=>{
 const g=P.create(77,["room0","room1","room2","hangar","market"]);
 const transit=g.route("room1",39999);
 assert.equal(transit.epoch,0);assert.equal(g.route("room1",40000).epoch,1);
 assert.notEqual(transit.to,g.route("room1",40000).to);
 assert.ok(Object.isFrozen(transit));assert.equal(transit.from,"room1");
 assert.throws(()=>g.route("unknown",0));assert.throws(()=>g.route("room1",-1));
});
