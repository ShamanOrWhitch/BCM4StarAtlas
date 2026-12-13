import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../mini-sim/assets/js/calico-deck-core.js",import.meta.url),"utf8");

function check(core,assert){
  assert.equal(typeof core.walkPath,"function","physical deck path missing");
  const a=core.roomCell("medbay"),b=core.roomCell("cargo"),route=core.walkPath(a,b);
  assert.ok(route.length>0);
  assert.ok(route.some(c=>c.door&&c.x===4&&c.y===7));
  assert.ok(route.some(c=>c.door&&c.x===5&&c.y===15));
  let last=a;
  for(const c of route){assert.equal(Math.abs(c.x-last.x)+Math.abs(c.y-last.y),1);assert.equal(core.walkCell(c.x,c.y),c);last=c;}
  assert.equal(last,b);
  assert.equal(core.walkPath(a,b,c=>c.x===4&&c.y===7),null,"sealed room cannot be crossed through wall");
  assert.equal(core.walkPath(a,{x:0,y:0}),null);
  const [actor,partner]=core.createWalkCrew([{id:"p1",room:"medbay"},{id:"p2",room:"power"}]);
  const initial=actor.cell,partnerStart=partner.cell;
  assert.ok(core.orderWalk(actor,b));
  const visited=new Set();
  for(let i=0;i<600&&actor.moving;i++){core.stepWalk(actor,1/60);visited.add(actor.cell.x+","+actor.cell.y);}
  assert.ok(visited.size>4,"crew changes cells");assert.notEqual(actor.cell,initial);assert.equal(actor.cell,b);
  assert.equal(actor.moving,false);assert.equal(partner.cell,partnerStart);
  assert.ok(core.orderWalk(actor,a));core.stepWalk(actor,.1);
  const x=actor.x,y=actor.y;
  assert.ok(core.orderWalk(actor,b));assert.equal(actor.x,x);assert.equal(actor.y,y);
  for(let i=0;i<600&&actor.moving;i++)core.stepWalk(actor,1/60);
  assert.equal(actor.cell,b);
  return {length:route.length,visited:visited.size};
}

test("Calico deck: BFS through real door cells, tick movement and independent crew",()=>{const scope={};vm.runInNewContext(src,scope);check(scope.BCMCalicoDeckCore,assert);});
