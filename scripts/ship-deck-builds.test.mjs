import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const scope={};
for(const file of ["ship-deck-items.js","ship-deck-builds.js"]){
  const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");
  vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);
}
const I=scope.BCMShipDeckItems,B=scope.BCMShipDeckBuilds;
const pos=(x,y)=>({x,y});
function fixture(){
  const cells=[];
  for(let y=0;y<4;y++)for(let x=0;x<7;x++)if(x!==3||y===1)cells.push({x,y,room:x<3?"bridge":x>3?"cargo":null,door:x===3});
  const crew={id:"worker",cell:pos(0,0),moving:false},grid={cells,sites:[],crew:[crew]},items=[];
  return {grid,items,crew};
}
function deliver(f,type,quantity,to,id){
  const item=I.createItem({id,type,quantity,cell:f.crew.cell});f.items.push(item);
  assert.equal(I.pickUp(f.crew,item),true);f.crew.cell={...to};assert.equal(I.drop(f.crew,to),true);return item;
}
function builtBed(f){
  const site=B.placeBlueprint(f.grid,f.items,"hydro_bed",pos(0,0));assert.ok(site);
  deliver(f,"scrap",3,site.cell,"scrap-bed");f.crew.cell=pos(0,1);
  assert.equal(B.workOn(f.crew,site,6),true);assert.equal(site.status,"built");return site;
}
test("catalog contains the six physical buildings",()=>{
  assert.deepEqual(Object.keys(B.CATALOG),["hydro_bed","water_filter","workbench","bunk","rack","turret_post"]);
  for(const def of Object.values(B.CATALOG))for(const n of [def.width,def.height,def.scrap,def.seconds])assert.ok(Number.isInteger(n)&&n>0);
});
test("blueprint waits for physical scrap delivered by crew, never spends remote or carried stock",()=>{
  const f=fixture(),site=B.placeBlueprint(f.grid,f.items,"rack",pos(0,0));assert.ok(site);
  f.crew.cell=pos(0,1);assert.equal(B.workOn(f.crew,site,10),false);assert.equal(site.progress,0);assert.equal(B.isOccupied(f.grid,site.cell),false);
  const scrap=I.createItem({id:"s",type:"scrap",quantity:3,cell:f.crew.cell});f.items.push(scrap);
  assert.equal(B.workOn(f.crew,site,10),false);assert.equal(I.pickUp(f.crew,scrap),true);
  assert.equal(B.workOn(f.crew,site,10),false);assert.equal(site.progress,0);
  f.crew.cell=site.cell;assert.equal(I.drop(f.crew,site.cell),true);f.crew.cell=pos(0,1);
  assert.equal(B.workOn(f.crew,site,2),true);assert.equal(site.progress,2);assert.equal(I.stockFromItems(f.items).scrap,3);
  assert.equal(B.workOn(f.crew,site,2),true);assert.equal(site.status,"built");assert.equal(B.isOccupied(f.grid,site.cell),true);
  assert.equal(I.stockFromItems(f.items).scrap,1);assert.equal(scrap.quantity,1);assert.equal(B.workOn(f.crew,site,10),false);
});
test("work only advances from a legal stationary adjacent cell; no remote or diagonal labour",()=>{
  const f=fixture(),site=B.placeBlueprint(f.grid,f.items,"workbench",pos(0,0));assert.ok(site);
  deliver(f,"scrap",5,site.cell,"s");
  for(const cell of [pos(5,1),pos(2,1),pos(0,0)]){f.crew.cell=cell;assert.equal(B.workOn(f.crew,site,2),false);}
  f.crew.cell=pos(0,1);f.crew.moving=true;assert.equal(B.workOn(f.crew,site,2),false);f.crew.moving=false;
  f.grid.canTraverse=()=>false;assert.equal(B.workOn(f.crew,site,2),false);assert.equal(site.progress,0);delete f.grid.canTraverse;
  assert.equal(B.workOn(f.crew,site,2),true);assert.equal(site.progress,2);
  f.grid.crew.push({id:"other",cell:pos(1,0)});assert.equal(B.workOn(f.crew,site,10),false);assert.equal(I.stockFromItems(f.items).scrap,5);
  f.grid.crew.pop();assert.equal(B.workOn(f.crew,site,10),true);assert.equal(I.stockFromItems(f.items).scrap,0);
});
test("BFS rejects door, choke point, overlapping blueprint and combined disconnection",()=>{
  const f=fixture();assert.equal(B.placeBlueprint(f.grid,f.items,"rack",pos(3,1)),null);
  assert.equal(B.placeBlueprint(f.grid,f.items,"rack",pos(2,1)),null,"last access to door");
  assert.equal(B.placeBlueprint(f.grid,f.items,"turret_post",pos(6,3)),null);
  assert.ok(B.placeBlueprint(f.grid,f.items,"rack",pos(1,0)));
  assert.equal(B.placeBlueprint(f.grid,f.items,"rack",pos(1,0)),null);
  // Two separate placements would each be safe, but together close the
  // two-wide corridor between left and right halves.
  const grid={cells:[],sites:[]};for(let x=0;x<5;x++)for(let y=0;y<2;y++)grid.cells.push({x,y,room:x<2?"left":x>2?"right":null});
  assert.ok(B.placeBlueprint(grid,[],"rack",pos(2,0)));
  assert.equal(B.placeBlueprint(grid,[],"rack",pos(2,1)),null);
  assert.equal(grid.sites.length,1);
});
test("construction rejects non-scrap objects and blocked cells",()=>{
  const f=fixture();f.items.push(I.createItem({id:"food",type:"food",cell:pos(0,0)}));
  assert.equal(B.placeBlueprint(f.grid,f.items,"rack",pos(0,0)),null);
  f.grid.isBlocked=c=>c.x===1&&c.y===0;assert.equal(B.placeBlueprint(f.grid,f.items,"rack",pos(1,0)),null);
});
test("hydroponics spends delivered water, dry growth is zero and harvest creates one food stack",()=>{
  const f=fixture(),site=builtBed(f);assert.equal(B.plant(site,"greens"),true);assert.equal(B.plant(site,"other"),false);
  assert.equal(B.grow(site,100),false);assert.equal(site.crop.elapsed,0);assert.equal(B.harvest(site),null);
  const water=I.createItem({id:"w",type:"water",quantity:2,cell:pos(5,1)});f.items.push(water);
  assert.equal(B.water(site,water),false);f.crew.cell=pos(5,1);assert.equal(I.pickUp(f.crew,water),true);
  f.crew.cell=pos(0,1);assert.equal(B.water(site,water),false);assert.equal(I.drop(f.crew,f.crew.cell),true);
  assert.equal(B.water(site,water),true);assert.equal(B.water(site,water),false);assert.equal(I.stockFromItems(f.items).water,1);
  assert.equal(B.grow(site,15),true);assert.equal(B.harvest(site),null);assert.equal(B.grow(site,15),true);
  const food=B.harvest(site);assert.ok(food);assert.equal(food.type,"food");assert.deepEqual(food.cell,site.cell);assert.equal(food.quantity,1);
  assert.equal(I.stockFromItems(f.items).food,1);assert.equal(B.harvest(site),null);assert.equal(site.crop,null);
  assert.equal(B.plant(site,"greens"),true);assert.equal(B.grow(site,30),false);assert.equal(B.water(site,water),true);
  assert.equal(B.grow(site,30),true);const second=B.harvest(site);assert.notEqual(second.id,food.id);assert.equal(I.stockFromItems(f.items).food,2);assert.equal(I.stockFromItems(f.items).water,0);
});

test("C3 hologram is read-only, priced, topology checked and warns only powered devices",()=>{
  const f=fixture(),cell=pos(0,2);
  f.items.push(I.createItem({id:"scrap-source",type:"scrap",quantity:2,cell:pos(0,0)}));
  const before=JSON.stringify(f),preview=B.plan(f.grid,f.items,"hydro_bed",cell,0);
  assert.equal(preview.valid,true);assert.equal(preview.cost,3);assert.equal(preview.missing,1);assert.equal(preview.powerWarning,true);
  assert.deepEqual(preview.cells,[pos(0,2),pos(1,2)]);assert.equal(JSON.stringify(f),before);
  assert.equal(B.plan(f.grid,f.items,"rack",cell,0).powerWarning,false);
  assert.equal(B.plan(f.grid,f.items,"hydro_bed",cell,1).powerWarning,false);
  assert.equal(B.plan(f.grid,f.items,"rack",pos(3,1),1).valid,false);
  assert.ok(B.placeBlueprint(f.grid,f.items,"hydro_bed",cell));assert.equal(B.plan(f.grid,f.items,"hydro_bed",cell,1).valid,false);
});

test("C4 nitrogen shortage pauses growth and the rack receives the exact amount removed from the room",()=>{
  const w={};
  for(const f of ["ship-damage-core","ship-deck-items","ship-deck-builds","calico-deck-core","calico-deck-items","calico-deck-builds-live"])new Function("window",readFileSync(new URL("../mini-sim/assets/js/"+f+".js",import.meta.url),"utf8"))(w);
  const {BCMShipDamage:M,BCMCalicoDeckCore:D,BCMCalicoDeckItems:C,BCMCalicoDeckBuildsLive:L,BCMShipDeckBuilds:B}=w;
  let crew=D.createWalkCrew([{id:"a",room:"bridge"}]),a=crew[0],g=L.createGrid(crew),items=C.initialItems();
  function build(type,room){for(const cell of D.WALK_CELLS.filter(c=>c.room===room)){let s=B.placeBlueprint(g,items,type,cell);if(s){s.status="built";return s}}throw Error(type)}
  let b=build("hydro_bed","bridge"),r=build("rack","cargo");
  let t=C.createTransport(crew,items,()=>{},{blocked:c=>B.isOccupied(g,c),storage:c=>c.x===r.cell.x&&c.y===r.cell.y}),q=L.createConstruction(g,items,t,()=>{},{damage:()=>M});
  assert(q.activate(a,b));let room=D.compartment(D.walkCell(b.cell.x,b.cell.y));M.setRoomGas(room,"N2",0);
  for(let i=0;i<1000;i++)q.advanceFrame(.1);
  assert.equal(b.crop.elapsed,0);M.setRoomGas(room,"N2",.78);let start=M.nitrogenReserve(room);
  for(let i=0;i<2000&&q.job(a);i++)q.advanceFrame(.1);
  let food=items.find(i=>i.id.startsWith(b.id+":food:"));assert.ok(Math.abs(food.nitrogen-.0001)<1e-10);assert(Math.abs(start-M.nitrogenReserve(room)-food.nitrogen)<1e-10);assert.deepEqual(food.cell,r.cell)
});
