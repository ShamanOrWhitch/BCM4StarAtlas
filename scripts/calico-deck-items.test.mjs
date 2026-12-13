import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const scope={};
for(const file of ["ship-deck-items.js","calico-deck-core.js","calico-deck-items.js"]){
  const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");
  vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);
}
const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems;
function finish(t,a){const visited=[];for(let i=0;i<1200&&(a.moving||t.task(a));i++){t.tick(a,1/60);visited.push(a.cell);}assert.equal(a.moving,false);assert.equal(t.task(a),null);return visited;}
test("physical cargo travels through doors in a crew hand and remains in the canonical stock",()=>{
  const actors=D.createWalkCrew([{id:"p1",room:"bridge"},{id:"p2",room:"power"}]);
  const items=C.initialItems(),before=scope.BCMShipDeckItems.stockFromItems(items),events=[];
  assert.equal(items.filter(i=>i.type==="crate").length,2);for(const i of items)assert.equal(D.walkCell(i.cell.x,i.cell.y).room,"cargo");
  const t=C.createTransport(actors,items,()=>events.push(t.stock())),a=actors[0],item=items[0],start={...item.cell};
  assert.equal(t.orderPickup(a,item),true);assert.equal(item.carriedBy,null);assert.equal(a.carrying,null);
  const path=finish(t,a);assert.ok(path.some(c=>c.door&&c.y===15));assert.equal(item.carriedBy,a.id);assert.equal(item.cell,null);assert.equal(a.carrying,item);
  assert.equal(t.orderPickup(actors[1],item),false);assert.deepEqual(t.stock(),before);
  const goal=D.roomCell("medbay");assert.equal(t.orderCell(a,goal),true);
  const returning=finish(t,a);assert.ok(returning.some(c=>c.door&&c.x===4));assert.equal(a.carrying,null);assert.equal(item.carriedBy,null);assert.deepEqual(item.cell,{x:goal.x,y:goal.y});assert.notDeepEqual(item.cell,start);
  assert.deepEqual(t.stock(),before);assert.equal(events.length,2);assert.deepEqual(events,[before,before]);
});
test("cancel keeps a carried stack; blocked drop fails; competing orders cannot duplicate cargo",()=>{
  const actors=D.createWalkCrew([{id:"a",room:"cargo"},{id:"b",room:"cargo"}]),items=C.initialItems(),t=C.createTransport(actors,items),a=actors[0],b=actors[1],item=items[0],before=t.stock();
  assert.equal(t.orderPickup(a,item),true);assert.equal(t.orderPickup(b,item),true);finish(t,a);finish(t,b);assert.equal(a.carrying,item);assert.equal(b.carrying,null);
  assert.equal(t.orderCell(a,D.walkCell(5,15)),false);assert.equal(t.orderCell(a,D.walkCell(7,17)),false);assert.equal(t.orderCell(a,D.roomCell("bridge")),true);t.tick(a,.1);t.cancel(a);finish(t,a);
  assert.equal(a.carrying,item);assert.equal(item.carriedBy,a.id);assert.deepEqual(t.stock(),before);
  const restored=C.createTransport(actors,JSON.parse(JSON.stringify(items)));assert.equal(a.carrying.id,item.id);assert.deepEqual(restored.stock(),before);
});

test("selected carrier receives floor orders despite an overlapping Crew frame; occupied goal redirects inside room",()=>{
  const actors=D.createWalkCrew([{id:"pilot",room:"bridge"},{id:"medical",room:"medbay"}]);
  const [a,b]=actors,items=C.initialItems(),t=C.createTransport(actors,items),item=items[0],stock=t.stock(),selected=[a.id,null];
  assert.equal(t.orderPickup(a,item),true);finish(t,a);assert.equal(selected[0],a.id);assert.equal(a.carrying,item);
  const goal=D.roomCell("medbay");assert.equal(b.cell,goal);
  const pick=t.handlePick(selected,0,{cell:goal,crewHit:b,crewDirect:true,cellIntent:true});
  assert.equal(pick.kind,"walk");assert.equal(selected[0],a.id);
  assert.deepEqual({x:pick.target.x,y:pick.target.y},{x:2,y:5});assert.equal(pick.target.room,"medbay");
  finish(t,a);assert.equal(item.carriedBy,null);assert.deepEqual(item.cell,{x:2,y:5});assert.deepEqual(t.stock(),stock);
  assert.equal(t.orderPickup(a,item),true);finish(t,a);assert.equal(selected[0],a.id);
  const free=D.roomCell("power");
  assert.equal(t.handlePick(selected,0,{cell:free,crewHit:b,crewDirect:false}).kind,"walk");
  finish(t,a);assert.deepEqual(item.cell,{x:free.x,y:free.y});assert.equal(item.carriedBy,null);assert.deepEqual(t.stock(),stock);assert.equal(selected[0],a.id);
});
test("precise Crew figure can change selection; late occupancy reroutes delivery without losing cargo",()=>{
  const actors=D.createWalkCrew([{id:"pilot",room:"bridge"},{id:"medical",room:"medbay"}]);
  const [a,b]=actors,items=C.initialItems(),t=C.createTransport(actors,items),item=items[0],stock=t.stock(),selected=[a.id,null];
  assert.equal(t.orderPickup(a,item),true);finish(t,a);
  assert.equal(t.handlePick(selected,0,{cell:b.cell,crewHit:b,crewDirect:true,cellIntent:false}).kind,"select");assert.equal(selected[0],b.id);assert.equal(a.carrying,item);
  selected[0]=a.id;const goal=D.roomCell("power");assert.equal(t.handlePick(selected,0,{cell:goal}).kind,"walk");
  b.cell=goal;b.x=goal.x;b.y=goal.y;finish(t,a);
  assert.equal(item.carriedBy,null);assert.notDeepEqual(item.cell,{x:goal.x,y:goal.y});assert.equal(D.walkCell(item.cell.x,item.cell.y).room,"power");assert.deepEqual(t.stock(),stock);
});
