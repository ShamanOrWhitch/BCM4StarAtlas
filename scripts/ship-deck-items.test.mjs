import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../mini-sim/assets/js/ship-deck-items.js",import.meta.url),"utf8");
const scope={};
// Evaluate the browser script in the test realm: strict object/TypeError
// assertions must not compare prototypes across VM realms.
vm.runInThisContext("(function(window){\n"+src+"\n})",{filename:"ship-deck-items.js"})(scope);
const api=scope.BCMShipDeckItems;
const {TYPES,createItem,pickUp,drop,stockFromItems}=api;
test("all seven physical item types contribute their quantities",()=>{
  const items=TYPES.map((type,i)=>createItem({id:"item-"+i,type,quantity:i+1,cell:{x:i,y:2}}));
  assert.deepEqual(stockFromItems(items),{crate:1,scrap:2,ore:3,food:4,water:5,tools:6,airpump:7});
  assert.deepEqual(stockFromItems([]),{crate:0,scrap:0,ore:0,food:0,water:0,tools:0,airpump:0});
});
test("pickup, walk through cells, drop: one item identity and unchanged total",()=>{
  const item=createItem({id:"ore-1",type:"ore",quantity:7,cell:{x:5,y:16}});
  const crew={id:"pilot",cell:{x:5,y:16},carrying:null},items=[item];
  const before=stockFromItems(items);
  assert.equal(pickUp(crew,item),true);
  assert.equal(crew.carrying,item);assert.equal(item.cell,null);assert.equal(item.carriedBy,"pilot");
  assert.deepEqual(stockFromItems(items),before);
  for(const y of [15,14,13,12]){crew.cell={x:5,y};assert.deepEqual(stockFromItems(items),before);}
  assert.equal(drop(crew,crew.cell),true);
  assert.deepEqual(item.cell,{x:5,y:12});assert.equal(item.carriedBy,null);assert.equal(crew.carrying,null);
  assert.deepEqual(stockFromItems(items),before);
  crew.cell.y=11;assert.deepEqual(item.cell,{x:5,y:12});
});
test("two crew cannot claim the same object or carry two stacks",()=>{
  const a={id:"a",cell:{x:2,y:2}},b={id:"b",cell:{x:2,y:2}};
  const item=createItem({id:"crate",type:"crate",cell:a.cell});
  const other=createItem({id:"food",type:"food",cell:a.cell});
  assert.equal(pickUp(a,item),true);
  assert.equal(pickUp(b,item),false);assert.equal(pickUp(a,other),false);
  assert.equal(item.carriedBy,"a");assert.equal(other.carriedBy,null);
  assert.equal(drop({...b,carrying:item},b.cell),false);
  assert.equal(drop(a,a.cell),true);assert.equal(pickUp(b,item),true);assert.equal(item.carriedBy,"b");
});
test("no remote pickup, diagonal pickup or crossing a denied hatch",()=>{
  const crew={id:"a",cell:{x:1,y:1}};
  const near=createItem({id:"near",type:"scrap",cell:{x:2,y:1}});
  const far=createItem({id:"far",type:"water",cell:{x:4,y:1}});
  const diagonal=createItem({id:"diag",type:"food",cell:{x:2,y:2}});
  assert.equal(pickUp(crew,near),false);
  assert.equal(pickUp(crew,near,()=>false),false);
  assert.equal(pickUp(crew,far,()=>true),false);
  assert.equal(pickUp(crew,diagonal,()=>true),false);
  assert.equal(pickUp(crew,near,(from,to)=>from.x===1&&to.x===2),true);
});
test("failed drop and movement leave hand ownership and stock intact",()=>{
  const crew={id:"a",cell:{x:1,y:1},moving:true};
  const item=createItem({id:"water",type:"water",quantity:4,cell:crew.cell});
  assert.equal(pickUp(crew,item),false);
  crew.moving=false;assert.equal(pickUp(crew,item),true);
  crew.moving=true;assert.equal(drop(crew,crew.cell),false);
  crew.moving=false;
  assert.equal(drop(crew,{x:2,y:1}),false);
  assert.equal(drop(crew,crew.cell,()=>false),false);
  assert.equal(crew.carrying,item);assert.equal(item.carriedBy,"a");assert.equal(item.cell,null);
  assert.equal(stockFromItems([item]).water,4);
  assert.equal(drop(crew,crew.cell,(cell,stack)=>cell.x===1&&stack===item),true);
  assert.equal(drop(crew,crew.cell),false);
});
test("invalid and duplicate records are rejected, stock cannot overflow",()=>{
  for(const bad of [{type:"gold"},{id:""},{quantity:0},{quantity:-1},{quantity:1.5},{cell:{x:-1,y:2}},{cell:{x:1.1,y:2}}]){
    assert.throws(()=>createItem({id:"a",type:"crate",cell:{x:1,y:2},...bad}),TypeError);
  }
  const item=createItem({id:"a",type:"crate",cell:{x:1,y:2}});
  assert.throws(()=>stockFromItems([item,item]),/Duplicate/);
  assert.throws(()=>stockFromItems([{...item,cell:null}]),TypeError);
  assert.throws(()=>stockFromItems([{...item,quantity:Number.MAX_SAFE_INTEGER},{...item,id:"b"}]),RangeError);
});
test("JSON item state keeps carried quantities without needing renderer or crew object",()=>{
  const crew={id:"a",cell:{x:1,y:1}},item=createItem({id:"food",type:"food",quantity:3,cell:crew.cell});
  assert.equal(pickUp(crew,item),true);
  const saved=JSON.parse(JSON.stringify([item]));
  assert.deepEqual(stockFromItems(saved),{crate:0,scrap:0,ore:0,food:3,water:0,tools:0,airpump:0});
  assert.equal(saved[0].carriedBy,"a");assert.equal(saved[0].cell,null);
});

test("browser export exposes the same independent API",()=>{
  const scope={window:{}};
  vm.runInNewContext(readFileSync(new URL("../mini-sim/assets/js/ship-deck-items.js",import.meta.url),"utf8"),scope);
  const browser=scope.window.BCMShipDeckItems;
  assert.deepEqual(Object.keys(browser),Object.keys(api));
  const item=browser.createItem({id:"crate",type:"crate",cell:{x:1,y:2}});
  assert.equal(browser.stockFromItems([item]).crate,1);
});
