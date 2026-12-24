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

test("overlapping crew orders cannot reserve the same destination",()=>{
  const [pilot,navigator]=D.createWalkCrew([{id:"pilot",room:"bridge"},{id:"navigator",room:"medbay"}]);
  const transport=C.createTransport([pilot,navigator],[]);
  const destination=D.roomCell("cargo");
  const selected=[pilot.id,navigator.id];
  const order=slot=>transport.handlePick(selected,slot,{cell:destination,cellIntent:true});
  assert.equal(order(0)?.kind,"walk");
  assert.equal(order(1),null,"P2 cannot overwrite P1's destination");
  transport.cancel(pilot);finish(transport,pilot);
  assert.equal(order(1)?.kind,"walk","Cancel releases the destination for P2");
  finish(transport,navigator);
  assert.equal(order(0),null,"P2 now occupies the destination");
});
test("physical cargo travels through doors in a crew hand and remains in the canonical stock",()=>{
  const actors=D.createWalkCrew([{id:"p1",room:"bridge"},{id:"p2",room:"power"}]);
  const items=C.initialItems(),before=scope.BCMShipDeckItems.stockFromItems(items),events=[];
  assert.equal(items.filter(i=>i.type==="crate").length,2);for(const i of items)assert.equal(D.walkCell(i.cell.x,i.cell.y).room,"cargo");
  const t=C.createTransport(actors,items,()=>events.push(t.stock())),a=actors[0],item=items[0],start={...item.cell};
  assert.equal(t.orderPickup(a,item),true);assert.equal(item.carriedBy,null);assert.equal(a.carrying,null);
  const path=finish(t,a);assert.ok(path.some(c=>c.door&&c.y===16));assert.equal(item.carriedBy,a.id);assert.equal(item.cell,null);assert.equal(a.carrying,item);
  assert.equal(t.orderPickup(actors[1],item),false);assert.deepEqual(t.stock(),before);
  const goal=D.roomCell("medbay");assert.equal(t.orderCell(a,goal),true);
  const returning=finish(t,a);assert.ok(returning.some(c=>c.door&&c.x===4));assert.equal(a.carrying,null);assert.equal(item.carriedBy,null);assert.deepEqual(item.cell,{x:goal.x,y:goal.y});assert.notDeepEqual(item.cell,start);
  assert.deepEqual(t.stock(),before);assert.equal(events.length,2);assert.deepEqual(events,[before,before]);
});
test("cancel keeps a carried stack; blocked drop fails; competing orders cannot duplicate cargo",()=>{
  const actors=D.createWalkCrew([{id:"a",room:"cargo"},{id:"b",room:"cargo"}]),items=C.initialItems(),t=C.createTransport(actors,items),a=actors[0],b=actors[1],item=items[0],before=t.stock();
  assert.equal(t.orderPickup(a,item),true);assert.equal(t.orderPickup(b,item),true);finish(t,a);finish(t,b);assert.equal(a.carrying,item);assert.equal(b.carrying,null);
  assert.equal(t.orderCell(a,D.walkCell(5,16)),false);assert.equal(t.orderCell(a,D.walkCell(7,18)),false);assert.equal(t.orderCell(a,D.roomCell("bridge")),true);t.tick(a,.1);t.cancel(a);finish(t,a);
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
  assert.deepEqual({x:pick.target.x,y:pick.target.y},{x:2,y:6});assert.equal(pick.target.room,"medbay");
  finish(t,a);assert.equal(item.carriedBy,null);assert.deepEqual(item.cell,{x:2,y:6});assert.deepEqual(t.stock(),stock);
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


function cargoDriftFixture(scope,check){
 const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,I=scope.BCMShipDeckItems,damage=scope.BCMShipDamage;
 damage.setShip({id:"calico-evac"});damage.setEquipment("life",false);damage.setBulkhead(0,false);damage.setBulkhead(1,false);
 const actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]);
 const items=[I.createItem({id:"loose",type:"crate",cell:{x:5,y:6}}),I.createItem({id:"anchored",type:"scrap",cell:{x:5,y:5}}),I.createItem({id:"held",type:"water",cell:{x:5,y:1}})];
 items[2].carriedBy="pilot";items[2].cell=null;
 let saves=0;const t=C.createTransport(actors,items,()=>saves++,{anchored:c=>c.x===5&&c.y===5});
 const stock=JSON.stringify(t.stock());
 damage.ship().rooms[1].air=.01;damage.step(.1,"space");
 const advance=(n)=>{for(let i=0;i<n;i++)t.drift?.(.1,damage);};
 advance(10);check(items[0].cell.y===6,"sealed hatch does not move cargo");
 damage.setBulkhead(0,true);damage.step(.1,"space");
 check(damage.ship().bulkheads[0].flow>0,"real flow points toward hold");
 advance(10);check(items[0].cell.y===7&&items[0].cell.x===5,"loose cargo crosses one actual open boundary");
 check(items[1].cell.y===5&&items[2].carriedBy==="pilot","secured and held cargo remain in place");
 check(JSON.stringify(t.stock())===stock&&saves>0,"stock conserved and movement persisted");
 damage.setBulkhead(0,false);advance(20);check(items[0].cell.y===7,"closing hatch stops movement immediately");
 damage.ship().rooms[0].air=.01;damage.ship().rooms[1].air=1;damage.setBulkhead(0,true);damage.step(.1,"space");
 advance(10);check(items[0].cell.y===6,"reversed pressure moves cargo in reverse");
 const t2=C.createTransport(actors,items,()=>{},{blocked:c=>c.x===5&&c.y===7});
 damage.ship().rooms[1].air=.01;damage.ship().rooms[0].air=1;damage.step(.1,"space");
 for(let i=0;i<20;i++)t2.drift?.(.1,damage);
 check(items[0].cell.y===6,"solid obstacle blocks cargo movement");
 check(JSON.stringify(t2.stock())===stock,"no loss or duplication");
}

test("loose physical cargo follows actual signed hatch flow, preserving stock, walls and secured items",()=>{
 for(const file of ["calico-voyage-core.js","ship-damage-core.js"]){const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);}
 cargoDriftFixture(scope,(v,m)=>assert.ok(v,m));
});


function gateFixture(scope,check){
 const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,I=scope.BCMShipDeckItems,damage=scope.BCMShipDamage;
 damage.setShip({id:"gate-fixture"});damage.setBulkhead(0,true);damage.setBulkhead(1,true);
 const actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]),a=actors[0],start=D.walkCell(5,6),end=D.walkCell(5,7);
 a.cell=start;a.x=start.x;a.y=start.y;
 const item=I.createItem({id:"crate",type:"crate",cell:end}),t=C.createTransport(actors,[item],()=>{},{damage:()=>damage});
 damage.setBulkhead(0,false);
 check(t.orderPickup(a,item)===false,"sealed hatch rejects pickup route");
 check(t.orderCell(a,end)===false,"sealed hatch rejects walk");
 damage.setBulkhead(0,true);check(t.orderPickup(a,item),"open hatch permits pickup");
 t.tick(a,.1);check(a.y>6&&a.y<7,"crew actually enters edge");
 const mid=a.y;damage.setBulkhead(0,false);t.tick(a,.05);
 check(a.y<mid&&a.y>6,"closing hatch retreats at walking speed");
 for(let i=0;i<10;i++)t.tick(a,.05);
 check(a.cell===start&&a.y===6&&!a.moving,"crew stops on original side");
 check(item.carriedBy===null&&a.carrying===null,"no transfer through door");
 damage.setBulkhead(0,true);check(t.orderPickup(a,item),"reopen allows retry");
 for(let i=0;i<20;i++)t.tick(a,.05);
 check(a.carrying===item&&a.cell===end,"pickup succeeds after reopen");
 damage.setBulkhead(0,false);
 check(t.orderCell(a,start)===false&&a.carrying===item,"carrier cannot cross closed hatch or lose cargo");
}

test("living deck crew and cargo obey shared physical hatch, including mid-edge closure",()=>{
 for(const file of ["calico-voyage-core.js","ship-damage-core.js"]){const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);}
 gateFixture(scope,(v,m)=>assert.ok(v,m));
});


function hatchOrderFixture(scope,check){
 const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,damage=scope.BCMShipDamage;
 damage.setShip({id:"hatch-action"});damage.setEquipment("life",false);damage.setBulkhead(0,false);damage.ship().rooms[1].air=.1;
 const actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]),a=actors[0],events=[];
 const t=C.createTransport(actors,[],()=>{},{damage:()=>damage,onHatch:v=>events.push(v)});
 const near=D.walkCell(5,6),far=D.walkCell(5,7);
 check(t.orderHatch?.(a,near,far)===true,"reachable hatch receives walk order");
 check(damage.ship().bulkheads[0].open===false&&events.length===0,"no remote operation");
 for(let i=0;i<100;i++)t.tick(a,.1);
 check(a.cell===near&&damage.ship().bulkheads[0].open,"arrived crew opens shared door");
 check(events.length===1&&events[0].pressure>25&&events[0].open,"pressure warning from actual gas");
 check(t.orderHatch(a,near,far),"close order accepted");
 t.tick(a,.1);check(!damage.ship().bulkheads[0].open&&events.length===2,"nearby crew closes hatch");
 check(t.orderHatch(a,near,far),"second open order accepted");
 damage.setBulkhead(0,true);t.tick(a,.1);
 check(damage.ship().bulkheads[0].open&&events.length===2,"stale order never reverses current state");
 check(t.orderHatch(a,near,far),"pending close accepted");t.cancel(a);t.tick(a,.1);
 check(damage.ship().bulkheads[0].open,"cancelled order cannot close");
 check(t.orderHatch(a,near,far),"pending old hull action");
 damage.setShip({id:"another-hull"});t.tick(a,.1);
 check(damage.ship().bulkheads[0].open&&events.length===2,"old hull order cannot mutate new hull");
}

test("crew operates physical hatch only after reaching its side; stale, cancelled and other-hull orders are safe",()=>{
 for(const file of ["calico-voyage-core.js","ship-damage-core.js"]){const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);}
 hatchOrderFixture(scope,(v,m)=>assert.ok(v,m));
});

function ductOrderFixture(scope,check){
 const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,damage=scope.BCMShipDamage;
 damage.setShip({id:"duct-action"});damage.setEquipment("life",false);damage.setBulkhead(0,false);damage.setBulkhead(1,false);
 damage.ship().rooms[1].air=.1;
 const actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]),a=actors[0],events=[];
 const t=C.createTransport(actors,[],()=>{},{damage:()=>damage,onDuct:v=>events.push(v)});
 const near=D.walkCell(5,6),far=D.walkCell(5,7);
 check(t.orderDuct?.(a,near,far)===true,"valve receives physical order");
 check(!damage.ship().ducts[0].open&&events.length===0,"no remote valve operation");
 for(let i=0;i<100;i++)t.tick(a,.1);
 check(a.cell===near&&damage.ship().ducts[0].open,"arrived crew opens valve");
 check(!damage.ship().bulkheads[0].open&&t.orderCell(a,far)===false,"duct cannot open walking route");
 check(events.length===1&&events[0].pressure>25,"actual pressure warning");
 const before=damage.gasAt(1).pressureKPa;damage.step(1,"space");
 check(damage.gasAt(1).pressureKPa>before&&damage.ship().ducts[0].flow>0,"gas flows through same actual ShipDamage");
 check(t.orderDuct(a,near,far),"close order accepted");
 t.cancel(a);t.tick(a,.1);check(damage.ship().ducts[0].open,"cancel preserves valve");
 check(t.orderDuct(a,near,far),"close again");t.tick(a,.1);
 check(!damage.ship().ducts[0].open&&events.length===2,"nearby crew closes valve");
 check(t.orderDuct(a,near,far),"pending old hull action");
 damage.setShip({id:"different-duct-hull"});t.tick(a,.1);
 check(!damage.ship().ducts[0].open&&events.length===2,"no mutation across ships");
}

test("physical Calico duct valve requires an arriving crew and never opens the hatch",()=>{
 for(const file of ["calico-voyage-core.js","ship-damage-core.js"]){const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);}
 ductOrderFixture(scope,(v,m)=>assert.ok(v,m));
});

function fanOrderFixture(scope,check){
 const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,damage=scope.BCMShipDamage;
 damage.setShip({id:"fan-action"});damage.setEquipment("life",false);damage.setBulkhead(0,false);damage.setBulkhead(1,false);damage.setDuct(0,true);
 const actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]),a=actors[0],events=[];
 const t=C.createTransport(actors,[],()=>{},{damage:()=>damage,onDuctFan:v=>events.push(v)});
 const near=D.walkCell(5,6),far=D.walkCell(5,7);
 check(t.orderDuctFan?.(a,near,far)===true,"fan walk ordered");
 check(damage.ship().ducts[0].fan===0&&events.length===0,"no remote fan command");
 for(let i=0;i<100;i++)t.tick(a,.1);
 check(a.cell===near&&damage.ship().ducts[0].fan===1&&events[0].power===1,"arrived crew activates powered fan");
 check(t.orderDuctFan(a,near,far),"reverse order");t.tick(a,.1);
 check(damage.ship().ducts[0].fan===-1&&events.length===2,"second action reverses");
 check(t.orderDuctFan(a,near,far),"off order");t.cancel(a);t.tick(a,.1);
 check(damage.ship().ducts[0].fan===-1,"cancel keeps command");
 check(t.orderDuctFan(a,near,far),"stale off order");damage.setDuctFan(0,1);t.tick(a,.1);
 check(damage.ship().ducts[0].fan===1&&events.length===2,"stale order cannot overwrite");
 check(t.orderDuctFan(a,near,far),"reverse again");t.tick(a,.1);
 check(t.orderDuctFan(a,near,far),"off again");t.tick(a,.1);
 check(damage.ship().ducts[0].fan===0&&damage.ship().ducts[0].open&&!damage.ship().bulkheads[0].open,"off preserves separate valve and hatch");
 check(t.orderDuctFan(a,near,far),"old hull command");damage.setShip({id:"another-fan-hull"});t.tick(a,.1);
 check(damage.ship().ducts[0].fan===0&&events.length===4,"no mutation of new hull");
}

test("physical Calico fan control cycles direction after Crew arrival and rejects stale or cancelled commands",()=>{
 for(const file of ["calico-voyage-core.js","ship-damage-core.js"]){const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);}
 fanOrderFixture(scope,(v,m)=>assert.ok(v,m));
});

function ductFilterOrderFixture(scope,check){
 const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,damage=scope.BCMShipDamage;
 damage.setShip({id:"filter-order"});damage.setBulkhead(0,false);damage.setBulkhead(1,false);damage.setDuct(0,true);damage.setDuctFan(0,1);
 const actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]),a=actors[0],events=[];
 const t=C.createTransport(actors,[],()=>{},{damage:()=>damage,onDuctFilter:v=>events.push(v)});
 const near=D.walkCell(5,6),far=D.walkCell(5,7);
 check(t.orderDuctFilter?.(a,near,far)===true,"filter walk ordered");
 check(!damage.ductFilterStatus(0).enabled&&events.length===0,"no remote action");
 for(let i=0;i<100;i++)t.tick(a,.1);
 check(a.cell===near&&damage.ductFilterStatus(0).enabled&&events.length===1,"arrived crew enables filter");
 check(t.orderDuctFilter(a,near,far),"off ordered");t.cancel(a);t.tick(a,.1);
 check(damage.ductFilterStatus(0).enabled,"cancel preserves filter");
 check(t.orderDuctFilter(a,near,far),"off again");t.tick(a,.1);
 check(!damage.ductFilterStatus(0).enabled&&events.length===2&&damage.ship().ducts[0].fan===1&&damage.ship().ducts[0].open&&!damage.ship().bulkheads[0].open,"filter bypass preserves fan, valve and hatch");
 check(t.orderDuctFilter(a,near,far),"old hull order");damage.setShip({id:"other-filter-order"});t.tick(a,.1);
 check(!damage.ductFilterStatus(0).enabled&&events.length===2,"no cross hull action");
}
test("physical Calico gas filter requires Crew arrival and preserves independent controls",()=>{const source=readFileSync(new URL("../mini-sim/assets/js/ship-damage-core.js",import.meta.url),"utf8");vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:"ship-damage-core.js"})(scope);ductFilterOrderFixture(scope,(v,m)=>assert.ok(v,m));});


test("C2: six distinct canonical cargo appearances, exact food total, stable GLB identity in hands and after reload",()=>{
 const items=C.initialItems({food:7,water:5,scrap:3,ore:2}),I=scope.BCMShipDeckItems;
 const stock=I.stockFromItems(items);assert.equal(stock.food,7);assert.equal(stock.ore,2);assert.equal(stock.water,5);
 assert.deepEqual([...new Set(items.map(D.cargoVisual))].sort(),["crate","jar","ore","ration","scrap","water"]);
 const paths=Object.values(D.CARGO_VISUALS).map((spec,i)=>spec.file||"procedural:"+i);assert.equal(new Set(paths).size,7);
 for(const spec of Object.values(D.CARGO_VISUALS))if(spec.file){const bytes=readFileSync(new URL("../mini-sim/"+spec.file,import.meta.url));assert.equal(bytes.toString("ascii",0,4),"glTF");}
 const jar=items.find(i=>D.cargoVisual(i)==="jar"),a=D.createWalkCrew([{id:"crew",room:"cargo"}])[0],t=C.createTransport([a],items);
 assert.ok(t.orderPickup(a,jar));finish(t,a);assert.equal(a.carrying,jar);assert.equal(D.cargoVisual(a.carrying),"jar");assert.deepEqual(t.stock(),stock);
 const restored=JSON.parse(JSON.stringify(items));assert.equal(D.cargoVisual(restored.find(i=>i.id===jar.id)),"jar");
 assert.deepEqual(I.stockFromItems(restored),stock);
});

test("T3 side view manipulates the same item and stock, respects physical reach, and returns with a carried stack",()=>{
  const S=scope.BCMShipDeckItems,actors=D.createWalkCrew([{id:"p1",room:"cargo"},{id:"p2",room:"bridge"}]),a=actors[0],items=C.initialItems();
  const t=C.createTransport(actors,items),before=t.stock(),item=items[0],original={...item.cell},x=C.holdCellX(item.cell);
  let saves=0;const hold=C.createHoldCargo(a,items,t,()=>saves++);
  assert.equal(hold.interact(-4,item.id),null);assert.equal(hold.interact(x,item.id).kind,"pickup");
  assert.equal(a.carrying,item);assert.equal(item.carriedBy,a.id);assert.equal(item.cell,null);
  const result=hold.interact(4);assert.equal(result.kind,"drop");assert.equal(D.compartment(D.walkCell(item.cell.x,item.cell.y)),2);assert.notDeepEqual(item.cell,original);
  assert.equal(hold.interact(C.holdCellX(item.cell),item.id).kind,"pickup");
  const restored=C.createTransport(actors,items);assert.equal(a.carrying,item);assert.deepEqual(restored.stock(),before);
  assert.equal(saves,3);assert.equal(S.stockFromItems(items).crate,2);
  assert.equal(D.compartment(hold.returnCell(-4,c=>C.fixedBlocked(c))),0);
});

test("Calico side-view cargo stays reachable and honors a selected nearby stack",()=>{
  const items=C.initialItems(),crate=items.find(i=>i.id==="crate-1"),scrap=items.find(i=>i.id==="scrap-1");
  const actor=D.createWalkCrew([{id:"pilot",room:"cargo"}])[0];
  const transport=C.createTransport([actor],items),hold=C.createHoldCargo(actor,items,transport);
  const crateX=C.holdCellX(crate.cell),scrapX=C.holdCellX(scrap.cell);
  assert.ok(scrapX-crateX>.65&&crateX>-2&&scrapX<2);
  const between=(crateX+scrapX)/2;
  assert.equal(hold.pickupTarget(between,scrap.id)?.id,scrap.id);
  assert.equal(hold.interact(crateX,scrap.id),null,"selection cannot bypass pickup reach");
  assert.equal(hold.interact(between,scrap.id)?.id,scrap.id);
  assert.equal(hold.interact(.25)?.kind,"drop");
});

test("C2 direct rack: same jar, occupied shelf, no walk or duplicate stock",()=>{
  const actors=D.createWalkCrew([{id:"p",room:"bridge"},{id:"q",room:"cargo"}]),a=actors[0];
  const shelf=D.WALK_CELLS.find(c=>Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)===1);
  const items=C.initialItems({food:7}),jar=items.find(i=>i.id==="food-jar-1");
  jar.cell={x:shelf.x,y:shelf.y};
  let saves=0;
  const t=C.createTransport(actors,items,()=>saves++,{storage:c=>c.x===shelf.x&&c.y===shelf.y});
  const stock=t.stock();
  assert.equal(t.handRack(actors[1],shelf),false);
  assert.equal(t.handRack(a,shelf),true);assert.equal(a.carrying,jar);
  const old=items[0].cell;items[0].cell={x:shelf.x,y:shelf.y};
  assert.equal(t.handRack(a,shelf),false);assert.equal(a.carrying,jar);
  items[0].cell=old;
  assert.equal(t.handRack(a,shelf),true);assert.equal(a.carrying,null);
  assert.equal(jar.cell.x,shelf.x);assert.equal(jar.cell.y,shelf.y);
  assert.equal(saves,2);assert.equal(t.task(a),null);assert.deepEqual(t.stock(),stock);
});

test("Coop: a centred bridge order beyond the pilot's own silhouette walks without changing either selection",()=>{
  const actors=D.createWalkCrew([{id:"pilot",room:"bridge"},{id:"builder",room:"workshop"}]);
  const t=C.createTransport(actors,[]),selected=["pilot","builder"],a=actors[0];
  const target=D.WALK_CELLS.find(c=>c.room==="bridge"&&!C.fixedBlocked(c)&&Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)===1);
  assert.ok(target);
  assert.equal(t.handlePick(selected,0,{cell:target,crewHit:a,crewDirect:true,cellIntent:true}).kind,"walk");
  assert.equal(a.moving,true);assert.deepEqual(selected,["pilot","builder"]);
  finish(t,a);assert.equal(a.cell,target);
});
