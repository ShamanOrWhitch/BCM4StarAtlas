import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../mini-sim/assets/js/scene-transition.js",import.meta.url),"utf8");
const scope={};vm.runInNewContext(src,scope);
const T=scope.BCMSceneTransition;
test("V1: transition data retains exact crew, location and arrival, and interpolates actual camera angles",()=>{
 const input={id:"hatch-1",from:"deck",to:"side",label:"Трюм",crewId:"pilot",position:{x:5,y:16},arrival:{room:1,x:-.2}};
 const p=T.point(input);input.position.x=8;assert.equal(p.position.x,5);assert.equal(p.crewId,"pilot");assert.equal(p.arrival.x,-.2);
 const track=T.track(p,100);
 const start=T.sample(track,100),mid=T.sample(track,460),end=T.sample(track,820);
 assert.equal(start.x,0);assert.equal(start.y,24);assert.equal(start.zoom,1.45);
 assert.equal(mid.progress,.5);assert.equal(mid.x,17);assert.equal(mid.y,14.5);assert.equal(mid.done,false);
 assert.equal(end.x,34);assert.equal(end.y,5);assert.equal(end.zoom,2.1);assert.equal(end.done,true);
 assert.equal(T.sample(track,1e5).x,end.x);assert.equal(T.sample(track,-5).x,start.x);
});
test("V1: room door and reverse side track have exact endpoints; reduced motion never delays ownership",()=>{
 const point=(from,to)=>T.point({id:"door",from,to,label:"Лазарет",position:{x:3,y:7},arrival:{room:0}});
 const initial={...T.views.deck,zoom:1.2},door=T.track(point("deck","room"),10,{initial});
 assert.equal(T.sample(door,10).zoom,1.2);assert.equal(T.sample(door,730).zoom,1.72);
 const back=T.track(point("side","deck"),100,{reduced:true});assert.equal(T.sample(back,100).done,true);
 assert.equal(T.sample(back,100).x,0);assert.equal(T.sample(back,100).zoom,1.45);
 assert.throws(()=>T.point({id:"invalid",from:"unknown",to:"side"}),/Incomplete/);
});
