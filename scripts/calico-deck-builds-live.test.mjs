import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const scope={};
for(const file of ["ship-deck-items.js","ship-deck-builds.js","calico-voyage-core.js","calico-deck-core.js","calico-deck-items.js","calico-deck-builds-live.js"]){
  const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");
  vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);
}
const {BCMCalicoDeckCore:D,BCMCalicoDeckItems:C,BCMShipDeckBuilds:B,BCMShipDeckItems:I,BCMCalicoDeckBuildsLive:L}=scope;
function fixture(saved,options={}){
  const actors=D.createWalkCrew([{id:"pilot",room:"bridge"},{id:"medic",room:"medbay"}]),a=actors[0];
  const items=saved?.items??C.initialItems(),grid=L.createGrid(actors);
  if(saved)B.restoreSites(grid,items,saved.sites);
  const t=C.createTransport(actors,items,()=>{}, {blocked:c=>B.isOccupied(grid,c),storage:c=>grid.sites.some(s=>s.type==="rack"&&s.status==="built"&&s.cell.x===c.x&&s.cell.y===c.y)}),l=L.createConstruction(grid,items,t,()=>{},options);
  const step=()=>{for(const p of actors){t.tick(p,1/30);l.tick(p,1/30);}l.advance(1/30);};
  function until(done,observe=()=>{}){for(let i=0;i<3600&&!done();i++){step();observe();}assert.ok(done(),"order failed: "+JSON.stringify(l.job(a)));}
  return {a,actors,items,grid,t,l,step,until};
}
test("live blueprint, physical scrap haul, work, irrigation and food delivered to storage",()=>{
  const f=fixture(),{a,items,t,l,grid}=f,before=t.stock(),cell=D.walkCell(7,11);
  const s=l.place(a,"hydro_bed",cell);assert.ok(s);assert.equal(s.status,"blueprint");assert.equal(s.progress,0);assert.deepEqual(t.stock(),before);
  assert.equal(B.isOccupied(grid,cell),false);
  let carried=false,delivered=false,working=false;
  f.until(()=>s.status==="built",()=>{carried||=a.carrying?.type==="scrap";delivered||=items.some(i=>i.type==="scrap"&&i.cell?.x===cell.x&&i.cell?.y===cell.y);working||=s.progress>0&&s.status==="building";});
  assert.ok(carried&&delivered&&working);assert.equal(B.isOccupied(grid,cell),true);assert.equal(t.stock().scrap,before.scrap-B.CATALOG.hydro_bed.scrap);
  assert.ok(l.activate(a,s));let waterHand=false,dry=false,foodHand=false,stages=new Set();
  f.until(()=>!l.job(a),()=>{waterHand||=a.carrying?.type==="water";foodHand||=a.carrying?.type==="food";if(s.crop){if(!s.crop.watered){dry=true;assert.equal(s.crop.elapsed,0);}stages.add(Math.min(3,1+Math.floor(s.crop.elapsed/10)));}});
  assert.ok(waterHand&&dry&&foodHand);assert.deepEqual([...stages],[1,2,3]);
  const food=items.find(i=>i.id.startsWith(s.id+":food:"));assert.ok(food);assert.equal(food.carriedBy,null);assert.equal(D.walkCell(food.cell.x,food.cell.y).room,"cargo");
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-3,water:before.water-1,food:before.food+1});
  const saved=JSON.parse(JSON.stringify({items,sites:grid.sites})),r=fixture(saved);
  assert.equal(r.grid.sites[0].status,"built");assert.deepEqual(r.t.stock(),t.stock());assert.ok(B.isOccupied(r.grid,cell));
});
test("live construction waits without delivered scrap; cancel preserves stack and blueprint",()=>{
  const f=fixture();f.items.splice(f.items.findIndex(i=>i.type==="scrap"),1);
  const s=f.l.place(f.a,"hydro_bed",D.walkCell(7,11));assert.ok(s);for(let i=0;i<300;i++)f.step();assert.equal(s.progress,0);assert.equal(s.status,"blueprint");
  const item=I.createItem({id:"delivery",type:"scrap",quantity:3,cell:{x:3,y:17}});f.items.push(item);
  f.until(()=>f.a.carrying===item);assert.ok(f.l.cancel(f.a));for(let i=0;i<60;i++)f.step();assert.equal(f.a.carrying,item);assert.equal(s.progress,0);assert.equal(f.t.stock().scrap,3);
});

test("harvest produces exactly one stack and reuses the retired cargo view across ticks",()=>{
  const f=fixture(),{a,items,t,l}=f;
  let made=0,attached=0,detached=0,destroyed=0;
  const views=L.createItemViews({
    create(item){made++;return {item};},
    attach(view,item){view.item=item;attached++;},
    detach(view){assert.ok(view.item);detached++;},
    destroy(){destroyed++;}
  });
  views.sync(items);const initial=views.stats();assert.equal(initial.live,items.length);
  const before=t.stock(),s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
  f.until(()=>s.status==="built",()=>views.sync(items));
  assert.equal(views.stats().pooled,1);assert.equal(views.stats().created,initial.created);
  assert.ok(l.activate(a,s));let sawFood=false;
  f.until(()=>!l.job(a),()=>{views.sync(items);const harvested=items.filter(i=>i.id.startsWith(s.id+":food:"));assert.ok(harvested.length<=1);if(harvested.length)sawFood=true;});
  assert.ok(sawFood);assert.equal(s.harvestCount,1);assert.equal(views.stats().reused,1);
  const stable=views.stats(),stock=t.stock();
  for(let i=0;i<1800;i++){f.step();views.sync(items);}
  assert.equal(items.filter(i=>i.id.startsWith(s.id+":food:")).length,1);
  assert.equal(s.harvestCount,1);assert.deepEqual(t.stock(),stock);assert.deepEqual(stock,{...before,scrap:before.scrap-3,water:before.water-1,food:before.food+1});
  assert.deepEqual(views.stats(),stable);assert.equal(made,initial.created);assert.equal(attached,made+1);assert.equal(detached,1);assert.equal(destroyed,0);
  views.clear();assert.equal(destroyed,made);assert.equal(views.stats().live,0);assert.equal(views.stats().pooled,0);
});

test("building completes with pooled views when a third crew stops on the footprint late",()=>{
  const f=fixture(),{a,actors,items,t,l,grid}=f;
  const before=t.stock(),third=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];actors.push(third);
  const views=L.createItemViews({create:item=>({item}),attach(v,i){v.item=i;},detach(){},destroy(){}});
  views.sync(items);const initial=views.stats(),s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
  let hauled=false;f.until(()=>s.status==="building"&&s.progress>=1,()=>{views.sync(items);hauled||=a.carrying?.type==="scrap";});
  assert.ok(hauled);assert.equal(t.stock().scrap,before.scrap);
  // Another crew walks to the second footprint cell after construction starts.
  assert.equal(t.orderCell(third,D.walkCell(8,11)),true);
  let entered=false;for(let i=0;i<1800&&s.status!=="built";i++){f.step();views.sync(items);entered||=third.cell.x===8&&third.cell.y===11;}
  assert.ok(entered,"third crew reached the footprint");
  assert.equal(s.status,"built",JSON.stringify({progress:s.progress,crew:actors.map(p=>({id:p.id,cell:p.cell})),job:l.job(a)}));
  assert.equal(t.stock().scrap,before.scrap-3);assert.equal(B.isOccupied(grid,s.cell),true);
  assert.ok(!s.cells.some(c=>actors.some(p=>p.cell.x===c.x&&p.cell.y===c.y)));
  assert.equal(views.stats().pooled,1);assert.equal(views.stats().created,initial.created);assert.equal(views.stats().live,items.length);
  views.clear();
});

test("active deck clock advances real elapsed time in bounded simulation steps on slow frames",()=>{
  const f=fixture(),{a,items,t,l}=f,views=L.createItemViews({create:item=>({item}),attach(v,i){v.item=i;},detach(){},destroy(){}});
  const s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);const initial=t.stock();let elapsed=0;
  for(let i=0;i<100&&s.status!=="built";i++){l.advanceFrame(.5);views.sync(items);elapsed+=.5;}
  assert.equal(s.status,"built");assert.ok(elapsed<25,"construction should not take 5x longer at 2 FPS: "+elapsed);
  assert.equal(t.stock().scrap,initial.scrap-3);assert.equal(views.stats().live,items.length);
  // A suspended tab does not accumulate hours of work on the first frame.
  assert.ok(l.activate(a,s));const clock=l.clock();l.advanceFrame(120);assert.ok(l.clock()-clock<=1.000001);
  views.clear();
});

test("BUILD-01: occupied scrap delivery anchor clears before construction",()=>{
  const f=fixture(),{a,actors,items,t,l,grid}=f;
  const blocker=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];
  actors.push(blocker);
  const anchor=D.walkCell(7,11),scrap=items.find(i=>i.type==="scrap");
  const before=t.stock(),price=B.CATALOG.hydro_bed.scrap;
  assert.equal(scrap.quantity,price);
  assert.equal(t.canDrop(anchor,scrap,true),true);
  assert.equal(t.orderCell(blocker,anchor),true);
  f.until(()=>!blocker.moving);
  assert.equal(blocker.cell,anchor);
  assert.equal(t.canDrop(anchor,scrap,true),false);
  const s=l.place(a,"hydro_bed",anchor);
  assert.ok(s);assert.deepEqual(s.cell,{x:anchor.x,y:anchor.y});
  assert.equal(s.status,"blueprint");assert.equal(s.progress,0);
  const views=L.createItemViews({create:item=>({item}),attach(v,i){v.item=i;},detach(){},destroy(){}});
  views.sync(items);const initial=views.stats();
  f.until(()=>a.carrying===scrap,()=>views.sync(items));
  assert.equal(scrap.carriedBy,a.id);assert.equal(scrap.cell,null);
  assert.equal(s.progress,0);assert.deepEqual(t.stock(),before);
  let delivered=false;
  for(let i=0;i<1800&&s.status!=="built";i++){
    f.step();views.sync(items);
    delivered ||= items.includes(scrap)&&scrap.carriedBy===null&&scrap.cell?.x===anchor.x&&scrap.cell?.y===anchor.y;
  }
  assert.equal(s.status,"built",JSON.stringify({progress:s.progress,stock:t.stock(),carrier:scrap.carriedBy,hand:a.carrying?.id??null,task:t.task(a),...l.diagnostics(s)}));
  assert.ok(delivered);assert.equal(s.progress,B.CATALOG.hydro_bed.seconds);
  assert.ok(!s.cells.some(c=>actors.some(p=>p.cell.x===c.x&&p.cell.y===c.y)));
  assert.ok(s.cells.every(c=>B.isOccupied(grid,c)));
  assert.equal(a.carrying,null);assert.equal(l.job(a),null);assert.ok(!items.includes(scrap));
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-price});
  assert.equal(views.stats().created,initial.created);assert.equal(views.stats().pooled,1);assert.equal(views.stats().live,items.length);
  views.clear();
});

test("BUILD-02: two crew clear a blueprint without sharing escape routes or endpoints",()=>{
  const f=fixture(),{a,actors,t,l,grid}=f;
  const b=actors[1],c=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];actors.push(c);
  const before=t.stock(),s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
  f.until(()=>s.status==="building"&&s.progress>=1);
  // Recreate an overlapping stop on the second cell, allowed by existing walking orders.
  const cell=D.walkCell(8,11);
  assert.ok(t.orderCell(b,cell));assert.ok(t.orderCell(c,cell));
  // Freeze only the builder's work while both other orders finish; no teleport.
  for(let i=0;i<1800&&(b.moving||c.moving);i++){t.tick(b,1/30);t.tick(c,1/30);}
  assert.equal(b.cell,cell);assert.equal(c.cell,cell);assert.ok(!b.moving&&!c.moving);
  const key=p=>p.x+","+p.y;
  let sawEscape=false;
  for(let i=0;i<1800&&s.status!=="built";i++){
    f.step();
    if(b.path.length&&c.path.length){
      const reserved=new Set(b.path.map(key));
      assert.ok(c.path.every(p=>!reserved.has(key(p))),"evacuation routes overlap");
    }
    if(b.cell!==cell&&c.cell!==cell){
      sawEscape=true;assert.notEqual(key(b.cell),key(c.cell),"distinct evacuation cells");
    }
  }
  assert.equal(s.status,"built",JSON.stringify(l.diagnostics(s)));
  assert.ok(sawEscape,"both crew cleared");assert.equal(s.progress,B.CATALOG.hydro_bed.seconds);
  assert.ok(!s.cells.some(p=>actors.some(q=>key(p)===key(q.cell))));
  assert.ok(s.cells.every(p=>B.isOccupied(grid,p)));
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-B.CATALOG.hydro_bed.scrap});
});

test("BUILD-03: a full workshop clears through the door without deleting cargo",()=>{
  const f=fixture(),{a,actors,items,t,l}=f,anchor=D.walkCell(7,11);
  const b=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];actors.push(b);
  assert.ok(t.orderCell(b,anchor));f.until(()=>!b.moving);
  const s=l.place(a,"hydro_bed",anchor);assert.ok(s);
  for(const c of D.WALK_CELLS.filter(c=>c.room==="workshop"&&!C.fixedBlocked(c)&&!s.cells.some(p=>p.x===c.x&&p.y===c.y))){
    items.push(I.createItem({id:"full-"+c.x+"-"+c.y,type:"crate",quantity:1,cell:c}));
  }
  const before=t.stock();
  f.until(()=>s.status==="built");
  assert.notEqual(b.cell.room,"workshop");assert.equal(a.carrying,null);
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-B.CATALOG.hydro_bed.scrap});
});
test("BUILD-03: if every safe parking cell is full, show a reason and preserve material until a cell opens",()=>{
  const f=fixture(),{a,actors,items,t,l}=f,anchor=D.walkCell(7,11);
  const b=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];actors.push(b);
  assert.ok(t.orderCell(b,anchor));f.until(()=>!b.moving);
  const s=l.place(a,"hydro_bed",anchor);assert.ok(s);
  for(const c of D.WALK_CELLS.filter(c=>c.room&&!C.fixedBlocked(c)&&!s.cells.some(p=>p.x===c.x&&p.y===c.y)&&!items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y))){
    items.push(I.createItem({id:"full-"+c.x+"-"+c.y,type:"crate",quantity:1,cell:c}));
  }
  const before=t.stock(),scrap=items.find(i=>i.type==="scrap");
  f.until(()=>a.carrying===scrap);for(let i=0;i<180;i++)f.step();
  assert.equal(l.waitReason(s),"clearance");
  assert.equal(a.carrying,scrap);assert.equal(s.progress,0);assert.deepEqual(t.stock(),before);
  assert.equal(b.cell,anchor);
  // A second Crew physically picks up a crate, opening a parking cell.
  const medic=actors[1],crate=items.find(i=>i.id==="full-7-12");
  assert.ok(crate);assert.ok(t.orderPickup(medic,crate));f.until(()=>medic.carrying===crate);
  // An explicit walking order for the carrier keeps the crate in hand.
  assert.ok(D.orderWalk(medic,D.walkCell(5,12),c=>C.fixedBlocked(c)||B.isOccupied(f.grid,c)));
  f.until(()=>s.status==="built");
  assert.equal(l.waitReason(s),null);assert.equal(medic.carrying,crate);
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-B.CATALOG.hydro_bed.scrap});
});

test("BUILD-04: idle crew holding a physical crate walks off the footprint without dropping it",()=>{
  const f=fixture(),{a,actors,items,t,l,grid}=f,anchor=D.walkCell(7,11);
  const b=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];actors.push(b);
  const s=l.place(a,"hydro_bed",anchor);assert.ok(s);
  const crate=I.createItem({id:"late-crate",type:"crate",quantity:1,cell:anchor});items.push(crate);
  assert.ok(t.orderPickup(b,crate));
  for(let i=0;i<300&&b.carrying!==crate;i++)t.tick(b,1/30);
  assert.equal(b.carrying,crate);assert.equal(b.cell,anchor);assert.equal(t.task(b),null);
  const before=t.stock();
  f.until(()=>s.status==="built",()=>{assert.equal(b.carrying,crate);assert.equal(crate.carriedBy,b.id);assert.equal(crate.cell,null);});
  assert.ok(!s.cells.some(c=>c.x===b.cell.x&&c.y===b.cell.y));
  assert.ok(s.cells.every(c=>B.isOccupied(grid,c)));
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-B.CATALOG.hydro_bed.scrap});
});

test("BUILD-02 follow-up: construction waits for crew entering the footprint on an existing walk order",()=>{
  const f=fixture(),{a,actors,items,t,l,grid}=f,anchor=D.walkCell(7,11);
  const b=D.createWalkCrew([{id:"engineer",room:"workshop"}])[0];actors.push(b);
  const s=l.place(a,"hydro_bed",anchor);assert.ok(s);
  const def=B.CATALOG.hydro_bed;
  f.until(()=>s.status==="building"&&s.progress>=def.seconds-0.08);
  const before=t.stock(),target=D.walkCell(8,11);
  assert.ok(t.orderCell(b,target));assert.ok(b.moving);
  assert.ok(b.path.some(p=>s.cells.some(c=>p.x===c.x&&p.y===c.y)));
  let entered=false;
  for(let i=0;i<900&&s.status!=="built";i++){
    f.step();
    entered ||= b.cell===target;
  }
  assert.ok(entered,"existing walk order must reach the target before the blueprint solidifies");
  assert.equal(s.status,"built");assert.ok(!s.cells.some(c=>c.x===b.cell.x&&c.y===b.cell.y));
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-def.scrap});
});


test("Missing construction material reports a waiting reason without spending stock",()=>{const f=fixture();f.items.splice(f.items.findIndex(i=>i.type==="scrap"),1);const site=f.l.place(f.a,"hydro_bed",D.walkCell(7,11));assert.ok(site);f.step();assert.equal(f.l.waitReason(site),"missing-scrap");assert.equal(site.progress,0);});

test("Cancelled harvest resumes the same physical food crate before planting again",()=>{
  const f=fixture(),{a,actors,items,t,l}=f,before=t.stock();
  const s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
  f.until(()=>s.status==="built");assert.ok(l.activate(a,s));
  f.until(()=>s.harvestCount===1);
  const food=items.find(i=>i.id===s.id+":food:1");assert.ok(food);assert.equal(food.carriedBy,null);
  assert.ok(l.cancel(a));f.until(()=>!a.moving);
  const medic=actors[1];assert.ok(l.activate(medic,s));
  f.until(()=>!l.job(medic));
  assert.equal(s.harvestCount,1);assert.equal(s.crop,null);
  assert.equal(food.carriedBy,null);assert.equal(D.walkCell(food.cell.x,food.cell.y).room,"cargo");
  assert.deepEqual(t.stock(),{...before,scrap:before.scrap-3,water:before.water-1,food:before.food+1});
});

test("Workbench hauls ore, refines it while staffed and stores physical scrap",()=>{
 const f=fixture(),{a,items,t,l}=f;
 items.find(i=>i.type==="scrap").quantity=5;
 items.push(I.createItem({id:"ore-test",type:"ore",quantity:2,cell:{x:6,y:17}}));
 const before=t.stock(),s=l.place(a,"workbench",D.walkCell(7,11));assert.ok(s);
 f.until(()=>s.status==="built");assert.ok(l.activate(a,s));
 let carried=false,worked=false,output=false;
 f.until(()=>!l.job(a),()=>{carried||=a.carrying?.type==="ore";worked||=l.job(a)?.phase==="manufacture";output||=a.carrying?.type==="scrap";});
 assert.ok(carried&&worked&&output);
 assert.deepEqual(t.stock(),{...before,scrap:2,ore:1});
 const stack=items.find(i=>i.id.startsWith(s.id+":product:"));assert.ok(stack);assert.equal(D.walkCell(stack.cell.x,stack.cell.y).room,"cargo");
 assert.equal(s.harvestCount,1);
});

test("Staffed water condenser recovers one physical water stack and hauls it to cargo",()=>{
 const gasScope={};vm.runInNewContext(readFileSync(new URL("../mini-sim/assets/js/ship-damage-core.js",import.meta.url),"utf8"),{window:gasScope});
 const damage=gasScope.BCMShipDamage;damage.setShip({id:"hydro-water-fixture"});
 const f=fixture(undefined,{damage:()=>damage}),{a,items,t,l}=f;
 items.find(i=>i.type==="scrap").quantity=4;
 const before=t.stock(),s=l.place(a,"water_filter",D.walkCell(7,11));assert.ok(s);
 f.until(()=>s.status==="built");assert.ok(l.activate(a,s));
 const room=D.compartment(D.walkCell(s.cell.x,s.cell.y));
 f.until(()=>l.waitReason(s)==="missing-vapor");for(let i=0;i<600;i++)f.step();assert.equal(t.stock().water,before.water);
 assert.equal(damage.evaporateWater(room,1),true);
 damage.part("engine").condition=0;f.until(()=>l.waitReason(s)==="missing-power");for(let i=0;i<600;i++)f.step();assert.equal(damage.waterVapor(room),1);
 damage.part("engine").condition=100;
 f.until(()=>l.job(a)?.phase==="manufacture");
 assert.equal(t.stock().water,before.water);
 let carried=false;f.until(()=>!l.job(a),()=>{carried||=a.carrying?.type==="water";});
 assert.ok(carried);assert.deepEqual(t.stock(),{...before,scrap:before.scrap-4,water:before.water+1});
 const stack=items.find(i=>i.id.startsWith(s.id+":product:"));assert.ok(stack);assert.equal(D.walkCell(stack.cell.x,stack.cell.y).room,"cargo");
 assert.equal(s.harvestCount,1);assert.ok(damage.waterVapor(room)<1e-9);
 assert.ok(l.activate(a,s));f.until(()=>l.waitReason(s)==="missing-vapor");
 for(let i=0;i<120;i++)f.step();
 assert.equal(t.stock().water,before.water+1);
});

test("built rack accepts one physical stack from adjacent crew and releases it after reload",()=>{
  const f=fixture(),{a,actors,items,t,l,grid}=f,cell=D.walkCell(7,11);
  const rack=l.place(a,"rack",cell);assert.ok(rack);
  f.until(()=>rack.status==="built");
  const before=t.stock(),scrap=items.find(i=>i.type==="scrap");
  assert.deepEqual(scrap.cell,{x:cell.x,y:cell.y});assert.equal(scrap.quantity,1);
  assert.ok(t.orderPickup(a,scrap),"excess construction scrap is retrievable");
  f.until(()=>a.carrying===scrap);
  assert.ok(t.orderDelivery(a,D.roomCell("cargo")));f.until(()=>!a.carrying);
  const item=items.find(i=>i.type==="food");
  assert.ok(t.orderPickup(a,item));f.until(()=>a.carrying===item);
  assert.equal(t.orderCell(a,cell),false);
  assert.ok(t.orderRack(a,cell),"rack can store cargo after excess scrap is removed");f.until(()=>!a.carrying);
  assert.deepEqual(item.cell,{x:cell.x,y:cell.y});assert.equal(Math.abs(a.cell.x-cell.x)+Math.abs(a.cell.y-cell.y),1);
  const other=items.find(i=>i.type==="water");assert.ok(t.orderPickup(actors[1],other));f.until(()=>actors[1].carrying===other);
  assert.equal(t.orderRack(actors[1],cell),false);
  assert.deepEqual(t.stock(),before);
  const r=fixture(JSON.parse(JSON.stringify({items,sites:grid.sites}))),saved=r.items.find(i=>i.id===item.id);
  assert.ok(r.t.orderPickup(r.a,saved));r.until(()=>r.a.carrying===saved);
  assert.deepEqual(r.t.stock(),before);
});


test("cancelled manufacturing delivery recovers the exact physical product before making more",()=>{
 const f=fixture(),{a,actors,items,t,l,grid}=f;
 items.find(i=>i.type==="scrap").quantity=5;
 items.push(I.createItem({id:"ore-resume",type:"ore",quantity:2,cell:{x:6,y:17}}));
 const before=t.stock(),s=l.place(a,"workbench",D.walkCell(7,11));assert.ok(s);
 f.until(()=>s.status==="built");assert.ok(l.activate(a,s));
 f.until(()=>a.carrying?.id.startsWith(s.id+":product:"));
 const product=a.carrying;assert.equal(s.harvestCount,1);assert.ok(l.cancel(a));
 f.until(()=>!a.moving);
 const cell=D.WALK_CELLS.find(c=>c.room==="workshop"&&!c.door&&!C.fixedBlocked(c)&&!B.isOccupied(grid,c)&&t.canDrop(c,product)&&D.walkPath(a.cell,c,x=>C.fixedBlocked(x)||B.isOccupied(grid,x)));
 assert.ok(cell);assert.ok(t.orderCell(a,cell));f.until(()=>!a.carrying);
 assert.equal(product.carriedBy,null);assert.equal(D.walkCell(product.cell.x,product.cell.y).room,"workshop");
 assert.ok(!s.cells.some(c=>c.x===product.cell.x&&c.y===product.cell.y));
 // Reload the canonical physical items and sites. No detached manufacture job
 // survives a reload; the new worker must discover the existing output.
 const r=fixture(JSON.parse(JSON.stringify({items,sites:grid.sites}))),site=r.grid.sites[0],worker=r.actors[1],saved=r.items.find(i=>i.id===product.id);
 assert.ok(saved);assert.ok(r.l.activate(worker,site));
 let carried=false;r.until(()=>!r.l.job(worker),()=>{carried||=worker.carrying===saved;});
 assert.ok(carried);assert.equal(site.harvestCount,1);
 assert.equal(saved.carriedBy,null);assert.equal(D.walkCell(saved.cell.x,saved.cell.y).room,"cargo");
 assert.deepEqual(r.t.stock(),{...before,scrap:2,ore:1});
 assert.equal(r.items.filter(i=>i.id.startsWith(site.id+":product:")).length,1);
});


test("physical work pauses in unsafe ship atmosphere and resumes without consuming extra ore",()=>{
 const rooms=["nose","hold","stern"].map(id=>({id,air:1,fire:0,smoke:0,water:0,temperatureC:20,co2:.001}));
 const damage={ship:()=>({rooms}),gasAt:i=>({pressureKPa:rooms[i].air*101.3,unsafe:rooms[i].air<.3})};
 const f=fixture(undefined,{damage:()=>damage}),{a,items,t,l}=f;
 items.find(i=>i.type==="scrap").quantity=5;
 items.push(I.createItem({id:"ore-air",type:"ore",quantity:2,cell:{x:6,y:17}}));
 const site=l.place(a,"workbench",D.walkCell(7,11));assert.ok(site);
 f.until(()=>site.status==="building"&&site.progress>0);
 const at=rooms[D.compartment(D.walkCell(site.cell.x,site.cell.y))],progress=site.progress;
 at.air=.05;for(let i=0;i<600;i++)f.step();
 assert.equal(site.progress,progress);assert.equal(l.waitReason(site),"unsafe-atmosphere");assert.equal(t.stock().scrap,5);
 at.air=1;f.until(()=>site.status==="built");assert.ok(l.activate(a,site));
 f.until(()=>l.job(a)?.phase==="manufacture"&&l.job(a).work>0);
 const work=l.job(a).work,stock=t.stock();at.air=.05;
 for(let i=0;i<600;i++)f.step();
 assert.equal(l.job(a).work,work);assert.equal(l.waitReason(site),"unsafe-atmosphere");
 assert.equal(site.harvestCount,0);assert.deepEqual(t.stock(),stock);
 at.air=1;f.until(()=>!l.job(a));assert.equal(site.harvestCount,1);
 assert.equal(t.stock().ore,stock.ore-1);assert.equal(t.stock().scrap,stock.scrap+2);
});
test("watered hydroponics stops growing in vacuum and resumes after repressurization",()=>{
 const rooms=["nose","hold","stern"].map(id=>({id,air:1,fire:0,smoke:0,water:0,temperatureC:20,co2:.001}));
 const damage={ship:()=>({rooms}),gasAt:i=>({pressureKPa:rooms[i].air*101.3,unsafe:rooms[i].air<.3})};
 const f=fixture(undefined,{damage:()=>damage}),{a,l,t}=f,s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
 f.until(()=>s.status==="built");assert.ok(l.activate(a,s));f.until(()=>s.crop?.watered&&s.crop.elapsed>0);
 const at=rooms[D.compartment(D.walkCell(s.cell.x,s.cell.y))],elapsed=s.crop.elapsed,stock=t.stock();
 at.air=0;for(let i=0;i<1200;i++)f.step();
 assert.equal(s.crop.elapsed,elapsed);assert.equal(l.waitReason(s),"unsafe-atmosphere");assert.deepEqual(t.stock(),stock);
 at.air=1;f.until(()=>!l.job(a));assert.equal(s.harvestCount,1);assert.equal(t.stock().food,stock.food+1);
});

test("C4: crop growth follows actual electrical power; no additional water or crop after outage",()=>{
 const rooms=["nose","hold","stern"].map(id=>({id,air:1,fire:0,smoke:0,water:0,temperatureC:20,co2:.001}));
 let power=1;
 const damage={ship:()=>({rooms}),gasAt:()=>({pressureKPa:101.3,unsafe:false}),electricalPower:()=>power};
 const f=fixture(undefined,{damage:()=>damage}),{a,l,t}=f,s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
 f.until(()=>s.status==="built");assert.ok(l.activate(a,s));f.until(()=>s.crop?.watered&&s.crop.elapsed>1);
 const elapsed=s.crop.elapsed,stock=t.stock();power=0;
 for(let i=0;i<300;i++)f.step();
 assert.equal(s.crop.elapsed,elapsed);assert.equal(l.waitReason(s),"missing-power");assert.deepEqual(t.stock(),stock);
 power=.5;for(let i=0;i<120;i++)f.step();
 assert.ok(Math.abs(s.crop.elapsed-elapsed-2)<1e-7);
 power=1;f.until(()=>!l.job(a));
 assert.equal(s.harvestCount,1);assert.deepEqual(t.stock(),{...stock,food:stock.food+1});
});

test("C4: a crop in cargo must deliver its existing harvest before a new cycle",()=>{
 const f=fixture(),{a,l,t,grid,items,actors}=f;
 const cell=D.WALK_CELLS.find(c=>c.room==="cargo"&&B.canPlace(grid,items,"hydro_bed",c));
 assert.ok(cell);
 const s=l.place(a,"hydro_bed",cell);assert.ok(s);
 f.until(()=>s.status==="built");assert.ok(l.activate(a,s));f.until(()=>s.harvestCount===1);
 const food=items.find(i=>i.id===s.id+":food:1");assert.ok(food);assert.deepEqual(food.cell,s.cell);
 assert.ok(l.cancel(a));f.until(()=>!a.moving);
 const before=t.stock(),medic=actors[1];
 assert.ok(l.activate(medic,s));assert.equal(l.siteJob(s).harvestId,food.id);
 f.until(()=>!l.job(medic));
 assert.equal(s.crop,null);assert.equal(s.harvestCount,1);assert.equal(food.carriedBy,null);
 assert.notDeepEqual(food.cell,s.cell);assert.equal(D.walkCell(food.cell.x,food.cell.y).room,"cargo");assert.deepEqual(t.stock(),before);
});

test("C4: empty water stock leaves the planted bed dry, then irrigation recovers on physical supply",()=>{
 const f=fixture(),{a,l,t,items}=f,s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
 f.until(()=>s.status==="built");
 for(let i=items.length-1;i>=0;i--)if(items[i].type==="water")items.splice(i,1);
 assert.ok(l.activate(a,s));f.until(()=>l.waitReason(s)==="missing-water");
 for(let i=0;i<300;i++)f.step();
 assert.equal(s.crop.elapsed,0);assert.equal(s.crop.watered,false);assert.equal(s.harvestCount,0);
 items.push(I.createItem({id:"new-water",type:"water",quantity:1,cell:{x:6,y:17}}));
 f.until(()=>!l.job(a));assert.equal(s.harvestCount,1);assert.equal(t.stock().water,0);
});

test("Biomass: live crop consumes the actual compartment CO2, releases O2 and retains carbon in its delivered food",()=>{
 const gasScope={};vm.runInNewContext(readFileSync(new URL("../mini-sim/assets/js/ship-damage-core.js",import.meta.url),"utf8"),{window:gasScope});
 const damage=gasScope.BCMShipDamage;damage.setShip({id:"hydro-carbon-fixture",size:"medium"});
 const f=fixture(undefined,{damage:()=>damage}),{a,l,t,items}=f,s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);
 const room=D.compartment(D.walkCell(s.cell.x,s.cell.y));
 damage.setRoomGas(room,"CO2",0);f.until(()=>s.status==="built");assert.ok(l.activate(a,s));f.until(()=>s.crop?.watered);
 const stock=t.stock();for(let i=0;i<120;i++)f.step();assert.equal(s.crop.elapsed,0);assert.equal(l.waitReason(s),"missing-co2");assert.deepEqual(t.stock(),stock);
 damage.setRoomGas(room,"CO2",.002,0);damage.setRoomGas(room,"CO2",.001,1);
 const sum=(i,k)=>damage.ship().rooms[i].gasLayers.reduce((n,g)=>n+g[k],0);
 const c0=sum(room,"CO2"),o0=sum(room,"O2"),other=damage.ship().rooms.filter((_,i)=>i!==room).map(r=>JSON.stringify(r.gasLayers));
 for(let i=0;i<300;i++)f.step();assert.ok(s.crop.elapsed>9&&s.crop.carbon>0);
 assert.ok(Math.abs(c0-sum(room,"CO2")-s.crop.carbon)<1e-12);assert.ok(Math.abs(sum(room,"O2")-o0-s.crop.carbon)<1e-12);
 const before={elapsed:s.crop.elapsed,carbon:s.crop.carbon,CO2:sum(room,"CO2"),O2:sum(room,"O2")};damage.part("engine").condition=0;for(let i=0;i<120;i++)f.step();
 assert.deepEqual({elapsed:s.crop.elapsed,carbon:s.crop.carbon,CO2:sum(room,"CO2"),O2:sum(room,"O2")},before);
 damage.part("engine").condition=100;f.until(()=>!l.job(a));const food=items.find(i=>i.id===s.id+":food:1");assert.ok(food?.carbon>0&&food.carriedBy===null);
 assert.ok(Math.abs(food.carbon-.0006)<1e-10);assert.ok(Math.abs(c0-sum(room,"CO2")-food.carbon)<1e-12);assert.ok(Math.abs(sum(room,"O2")-o0-food.carbon)<1e-12);
 assert.deepEqual(damage.ship().rooms.filter((_,i)=>i!==room).map(r=>JSON.stringify(r.gasLayers)),other);
 assert.equal(t.stock().food,stock.food+1);assert.equal(t.stock().water,stock.water);assert.ok(Math.abs(damage.waterVapor(room)-1)<1e-9);
 const reloaded=fixture(JSON.parse(JSON.stringify({items,sites:f.grid.sites})));assert.equal(reloaded.items.find(i=>i.id===food.id).carbon,food.carbon);
});

test("H4: an idle Crew takes over an abandoned blueprint, then walks back",()=>{
  const f=fixture(),{a,actors,l,t,grid}=f,helper=actors[1],home={x:helper.cell.x,y:helper.cell.y};
  const s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(s);assert.ok(l.cancel(a));
  const onlyHelper=c=>c!==a;
  const run=(n,eligible)=>{for(let i=0;i<n&&s.status!=="built";i++){f.step();l.assist(1/30,eligible);}};
  run(180,onlyHelper);assert.equal(l.siteJob(s),null,"the player gets time to come back first");
  run(600,()=>false);assert.equal(l.siteJob(s),null,"player-controlled or duty crew are never taken");
  run(7200,onlyHelper);
  assert.equal(s.status,"built");assert.equal(l.job(a),null,"the first builder was not re-assigned");
  for(let i=0;i<3600;i++){f.step();l.assist(1/30,onlyHelper);}
  assert.deepEqual({x:helper.cell.x,y:helper.cell.y},home);assert.equal(helper.carrying,null);
});
test("H4: nobody is sent to a blueprint without enough scrap",()=>{
  const f=fixture(),{a,items,l}=f;
  const s=l.place(a,"hydro_bed",D.walkCell(7,11));assert.ok(l.cancel(a));
  for(let i=items.length-1;i>=0;i--)if(items[i].type==="scrap")items.splice(i,1);
  for(let i=0;i<900;i++){f.step();assert.equal(l.assist(1/30),null);}
  assert.equal(l.siteJob(s),null);
});

test("H4: an idle Crew sows, waters, leaves the growing bed and returns to harvest",()=>{
  const f=fixture(),{a,actors,items,l,t,grid}=f,helper=actors[1],home={x:helper.cell.x,y:helper.cell.y};
  const s=l.place(a,"hydro_bed",D.walkCell(7,11));f.until(()=>s.status==="built");
  for(let i=items.length-1;i>=0;i--)if(["food","water"].includes(items[i].type))items.splice(i,1);
  items.push(I.createItem({id:"w",type:"water",quantity:2,cell:{x:6,y:17}}));
  const only=c=>c!==a,run=(n,done)=>{for(let i=0;i<n&&!done();i++){f.step();l.assist(1/30,only);}return done();};
  assert.ok(run(7200,()=>s.crop?.watered),"sown and watered without an order");
  assert.ok(run(900,()=>!l.job(helper)),"the helper does not stand by the growing crop");assert.ok(s.crop.elapsed<30);
  assert.ok(run(7200,()=>s.harvestCount===1&&!l.job(helper)&&t.stock().food===1),"harvest is stored");
  // One food, one water left: the drinking reserve is not turned into another crop.
  for(let i=0;i<3600;i++){f.step();l.assist(1/30,only);}
  assert.equal(s.crop,null);assert.equal(t.stock().water,1);assert.equal(l.job(a),null);
  assert.deepEqual({x:helper.cell.x,y:helper.cell.y},home);assert.equal(helper.carrying,null);
});

test("H4: a harvest is lifted from the open side when the anchor cell has no free neighbour",()=>{
  const cell=D.walkCell(7,11),anchorSide=c=>Math.abs(c.x-cell.x)+Math.abs(c.y-cell.y)===1&&!(c.x===cell.x+1&&c.y===cell.y);
  const f=fixture(),{a,l,t,items,grid}=f,s=l.place(a,"hydro_bed",cell);f.until(()=>s.status==="built");
  // Racks close every side of the anchor; only the second cell of the bed stays reachable.
  let closed=0;
  for(const c of D.WALK_CELLS.filter(anchorSide)){
    if(f.actors.some(p=>p.cell.x===c.x&&p.cell.y===c.y)){const away=grid.cells.find(n=>n.x===cell.x+2&&n.y===cell.y)||grid.cells.find(n=>n.room&&Math.abs(n.x-cell.x-1)+Math.abs(n.y-cell.y)===1&&n.y!==cell.y);f.actors.find(p=>p.cell.x===c.x&&p.cell.y===c.y).cell=away;}
    grid.sites.push({id:"rack:"+c.x+","+c.y,type:"rack",cell:{x:c.x,y:c.y},cells:[{x:c.x,y:c.y}],status:"built",progress:4,crop:null,harvestCount:0});closed++;
  }
  assert.ok(closed>0);
  s.crop={seed:"greens",watered:true,elapsed:B.CATALOG.hydro_bed.growSeconds};
  const food=t.stock().food;assert.ok(l.activate(a,s));
  f.until(()=>!l.job(a));
  const crate=items.find(i=>i.id===s.id+":food:1");
  assert.equal(crate.carriedBy,null);assert.equal(D.walkCell(crate.cell.x,crate.cell.y).room,"cargo");assert.equal(t.stock().food,food+1);
});

function built(f,type,cell){const s=B.placeBlueprint(f.grid,f.items,type,cell);assert.ok(s,type);s.status="built";s.progress=B.CATALOG[type].seconds;return s;}
const keep=(items,type,quantity)=>{let left=quantity;for(let i=items.length-1;i>=0;i--)if(items[i].type===type){const q=Math.min(left,items[i].quantity);left-=q;if(q)items[i].quantity=q;else items.splice(i,1);}};
test("H4: an idle Crew works ore into scrap only while a blueprint is short of it",()=>{
  const f=fixture(),{a,actors,items,l,t,grid}=f,helper=actors[1],home={x:helper.cell.x,y:helper.cell.y};
  const bench=built(f,"workbench",D.walkCell(7,11)),only=c=>c!==a;
  const run=(n,done=()=>false)=>{for(let i=0;i<n&&!done();i++){f.step();l.assist(1/30,only);}return done();};
  keep(items,"scrap",0);items.push(I.createItem({id:"h4-ore",type:"ore",quantity:2,cell:{x:6,y:17}}));const ore=t.stock().ore;assert.ok(ore>=2);
  bench.study=B.STUDY.levels; // nothing left to study: see the study test
  run(1200);assert.equal(t.stock().ore,ore,"ore is kept while nothing needs scrap");assert.equal(l.siteJob(bench),null);
  const rack=B.placeBlueprint(grid,items,"rack",D.WALK_CELLS.find(c=>c.room==="medbay"&&B.canPlace(grid,items,"rack",c)&&!actors.some(p=>p.cell.x===c.x&&p.cell.y===c.y)));assert.ok(rack);
  assert.ok(run(14400,()=>rack.status==="built"),"ore became scrap and the rack was finished");
  assert.equal(t.stock().ore,ore-1,"one cycle was enough");assert.equal(l.job(a),null);
  assert.ok(run(3600,()=>!l.job(helper)&&!helper.moving&&helper.cell.x===home.x&&helper.cell.y===home.y),"the helper walks back");
});
test("H4: an idle Crew condenses water while it is shorter than food, and never without vapor",()=>{
  const gasScope={};vm.runInNewContext(readFileSync(new URL("../mini-sim/assets/js/ship-damage-core.js",import.meta.url),"utf8"),{window:gasScope});
  const damage=gasScope.BCMShipDamage;damage.setShip({id:"h4-condenser",size:"medium"});
  const f=fixture(undefined,{damage:()=>damage}),{a,actors,items,l,t}=f,only=c=>c!==a;
  const filter=built(f,"water_filter",D.walkCell(7,11)),room=D.compartment(D.walkCell(7,11));
  const run=(n,done=()=>false)=>{for(let i=0;i<n&&!done();i++){f.step();l.assist(1/30,only);}return done();};
  keep(items,"food",1);keep(items,"water",0);
  assert.ok(damage.waterVapor(room)<1);run(900);assert.equal(l.siteJob(filter),null,"dry air: nobody is sent");
  damage.evaporateWater(room,2);assert.ok(damage.waterVapor(room)>=2-1e-9);
  assert.ok(run(9000,()=>t.stock().water===1&&!l.job(actors[1])),"water is condensed and stored");
  const water=items.find(i=>i.id.startsWith(filter.id+":product:"));assert.equal(D.walkCell(water.cell.x,water.cell.y).room,"cargo");
  run(1800);assert.equal(t.stock().water,1,"stops once water matches food");assert.equal(l.job(a),null);
});
test("H4: the player's order takes the bench from a helper, but not goods already in the helper's hands",()=>{
  const setup=()=>{
    const f=fixture(),{a,actors,items,l}=f,bench=built(f,"workbench",D.walkCell(7,11)),helper=actors[1];bench.harvestCount=1;
    const cell=D.WALK_CELLS.find(c=>c.room==="workshop"&&!c.door&&!bench.cells.some(p=>p.x===c.x&&p.y===c.y)&&!items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y)&&!actors.some(p=>p.cell.x===c.x&&p.cell.y===c.y));
    const product=I.createItem({id:bench.id+":product:1",type:"scrap",quantity:2,cell});items.push(product);
    const until=done=>{for(let i=0;i<9000&&!done();i++){f.step();l.assist(1/30,c=>c!==a);}assert.ok(done());};
    until(()=>l.job(helper));return {f,a,l,bench,helper,product,until};
  };
  const x=setup();assert.equal(x.helper.carrying,null);
  assert.ok(x.l.activate(x.a,x.bench),"the order is accepted");
  assert.equal(x.l.job(x.helper),null);assert.equal(x.l.siteJob(x.bench),x.l.job(x.a));
  x.until(()=>x.a.carrying===x.product);x.until(()=>!x.l.job(x.a));
  assert.equal(D.walkCell(x.product.cell.x,x.product.cell.y).room,"cargo");assert.equal(x.bench.harvestCount,1,"no second cycle");
  const y=setup();y.until(()=>y.helper.carrying===y.product);
  assert.equal(y.l.activate(y.a,y.bench),false);assert.equal(y.helper.carrying,y.product);assert.ok(y.l.job(y.helper));
});
test("H4: other posts own a room: Crew inside stays, Crew outside returns beside the station or to a free cell",()=>{
  const f=fixture(),{actors,items,l,grid}=f,medic=actors[1],near=(c,s)=>Math.abs(c.x-s.x)+Math.abs(c.y-s.y)===1;
  const room=grid.cells.filter(c=>c.room==="medbay"&&!c.door&&!grid.isBlocked(c));
  const station={...room.find(s=>room.some(c=>near(c,s))&&room.some(c=>!near(c,s)&&!(c.x===s.x&&c.y===s.y))&&!near(medic.cell,s)),room:"medbay",roomy:true};
  const run=(n,eligible=true)=>{let sent=0;for(let i=0;i<n;i++){f.step();if(l.keepWatch(1/30,medic,station,eligible))sent++;}return sent;};
  const put=c=>{medic.cell=c;medic.x=c.x;medic.y=c.y;},away=D.roomCell("cargo");
  assert.equal(run(600),0,"already on post");
  put(away);assert.equal(run(600,false),0,"a led or ordered Crew stays");assert.equal(medic.cell,away);
  assert.equal(run(1800),1);assert.ok(near(medic.cell,station)&&!medic.moving);assert.equal(medic.cell.room,"medbay");
  put(away);items.push(...room.filter(c=>near(c,station)).map((c,i)=>I.createItem({id:"side-"+i,type:"scrap",quantity:1,cell:{x:c.x,y:c.y}})));
  assert.equal(run(1800),1);assert.equal(medic.cell.room,"medbay");assert.ok(!near(medic.cell,station)&&!medic.cell.door);
});
test("H4: the watch walks back to the console, but not under a player, an order or a blocked seat",()=>{
  const f=fixture(),{actors,items,l,grid}=f,pilot=actors[1],bridge=grid.cells.filter(c=>c.room==="bridge"&&!c.door&&!grid.isBlocked(c));
  const near=(c,s)=>Math.abs(c.x-s.x)+Math.abs(c.y-s.y)===1;
  const station={...bridge.find(s=>bridge.filter(c=>near(c,s)).length>1&&!near(pilot.cell,s)),room:"bridge"};
  const run=(n,eligible)=>{let sent=0;for(let i=0;i<n;i++){f.step();if(l.keepWatch(1/30,pilot,station,eligible))sent++;}return sent;};
  const from={x:pilot.cell.x,y:pilot.cell.y};
  assert.equal(run(600,false),0);assert.deepEqual({x:pilot.cell.x,y:pilot.cell.y},from,"a led or ordered watchkeeper stays");
  assert.equal(run(200,true),0,"the player gets time first");
  const crates=bridge.filter(c=>near(c,station)).map((c,i)=>I.createItem({id:"seat-"+i,type:"scrap",quantity:1,cell:{x:c.x,y:c.y}}));items.push(...crates);
  assert.equal(run(300,true),0,"no free seat: nobody is sent");
  for(const c of crates)items.splice(items.indexOf(c),1);
  assert.equal(run(1800,true),1,"sent exactly once");
  assert.ok(near(pilot.cell,station)&&!pilot.moving);assert.equal(D.walkCell(pilot.cell.x,pilot.cell.y).room,"bridge");
});
test("H4: with nothing to build an idle Crew studies ore; the bench gets faster, the ore stays, the save keeps it",()=>{
  const f=fixture(),{a,actors,items,l,t,grid}=f,bench=built(f,"workbench",D.walkCell(7,11)),helper=actors[1],home={x:helper.cell.x,y:helper.cell.y};
  const run=(n,done=()=>false)=>{for(let i=0;i<n&&!done();i++){f.step();l.assist(1/30,c=>c!==a);}return done();};
  keep(items,"ore",0);run(1200);assert.equal(l.siteJob(bench),null,"no ore: nobody is sent");
  items.push(I.createItem({id:"study-ore",type:"ore",quantity:1,cell:{x:6,y:17}}));
  const before=t.stock();assert.equal(B.cycleSeconds(bench),8);
  assert.ok(run(9000,()=>l.job(helper)?.phase==="study"));assert.equal(bench.study,undefined,"not before the work is done");
  assert.ok(run(20000,()=>bench.study===3),"three studies");assert.equal(B.cycleSeconds(bench),5);assert.deepEqual(t.stock(),before);
  run(2400);assert.equal(bench.study,3);assert.equal(l.siteJob(bench),null);assert.deepEqual({x:helper.cell.x,y:helper.cell.y},home,"the helper walks back");
  const saved=JSON.parse(JSON.stringify({items,sites:grid.sites})),r=fixture(saved);assert.equal(r.grid.sites[0].study,3);
  for(const study of [0,4,1.5,"3"])assert.throws(()=>fixture({items:saved.items,sites:[{...saved.sites[0],study}]}));
  const plain=structuredClone(saved.sites[0]);delete plain.study;assert.equal(B.cycleSeconds(fixture({items:saved.items,sites:[plain]}).grid.sites[0]),8,"older saves still load");
  assert.ok(l.activate(a,bench));let worked=0;f.until(()=>!l.job(a),()=>{if(l.job(a)?.phase==="manufacture")worked++;});
  assert.ok(worked<=5*30+2,"a studied bench needs five seconds: "+worked/30);assert.equal(t.stock().ore,before.ore-1);
});
test("H4: scrap already on its way to a blueprint counts; the last ore is not refined for it",()=>{
  const f=fixture(),{a,actors,items,l,t,grid}=f,bench=built(f,"workbench",D.walkCell(7,11)),builder=actors[1];
  keep(items,"ore",0);keep(items,"scrap",0);
  const cell=D.WALK_CELLS.find(c=>c.room==="bridge"&&!c.door&&!actors.some(p=>p.cell===c)&&B.canPlace(grid,items,"rack",c));
  const rack=B.placeBlueprint(grid,items,"rack",cell);assert.ok(rack);
  items.push(I.createItem({id:"way-scrap",type:"scrap",quantity:2,cell:{x:5,y:17}}),I.createItem({id:"way-ore",type:"ore",quantity:1,cell:{x:6,y:17}}));
  const made=bench.harvestCount;assert.ok(l.activate(builder,rack));let hauling=0;
  // The bench is watched all the while: the scrap in the builder's hands is not missing scrap.
  for(let i=0;i<9000&&rack.status!=="built";i++){f.step();l.assist(1/30);if(builder.carrying?.type==="scrap")hauling++;
    assert.notEqual(l.siteJob(bench)?.kind,"manufacture","ore refined while scrap is on its way");}
  assert.equal(rack.status,"built");assert.ok(hauling>0);assert.equal(bench.harvestCount,made);assert.equal(t.stock().ore,1);
});
test("H4: the player's order at the bench replaces a study",()=>{
  const f=fixture(),{a,actors,items,l}=f,bench=built(f,"workbench",D.walkCell(7,11)),helper=actors[1];
  keep(items,"ore",0);items.push(I.createItem({id:"order-ore",type:"ore",quantity:1,cell:{x:6,y:17}}));
  for(let i=0;i<9000&&l.job(helper)?.phase!=="study";i++){f.step();l.assist(1/30,c=>c!==a);}
  assert.equal(l.job(helper)?.phase,"study");assert.ok(l.activate(a,bench));assert.equal(l.job(helper),null);assert.equal(l.job(a).kind,"manufacture");assert.equal(bench.study,undefined);
});
test("H4: an idle Crew cooks stored food into a ration only while the larder is short",()=>{
  let larder=3,cooked=0;const meals={wanted:()=>larder<2,add:()=>{larder++;cooked++;}};
  const f=fixture(undefined,{meals}),{a,actors,l,t}=f,helper=actors[1],home={x:helper.cell.x,y:helper.cell.y},before=t.stock();
  const run=(n,done=()=>false)=>{for(let i=0;i<n&&!done();i++){f.step();l.assist(1/30,c=>c!==a);}return done();};
  run(1200);assert.equal(l.job(helper),null,"a full larder: nobody cooks");assert.deepEqual(t.stock(),before);
  larder=0;let cooking=0;
  assert.ok(run(9000,()=>{if(l.job(helper)?.phase==="cook"){cooking++;if(!cooked)assert.deepEqual(t.stock(),before,"food is spent only by a finished meal");}return larder===2&&!l.job(helper);}));
  assert.ok(cooking>=2*12*30-4,"two meals of twelve seconds: "+cooking/30);
  run(2400);assert.equal(cooked,2);assert.deepEqual(t.stock(),{...before,food:before.food-2});
  assert.deepEqual({x:helper.cell.x,y:helper.cell.y},home,"the cook walks back");assert.equal(l.job(a),null);
});
test("H4: cooking stops without loss when the food is taken, the order is cancelled or the hold is empty",()=>{
  let larder=0;const f=fixture(undefined,{meals:{wanted:()=>larder<2,add:()=>larder++}}),{a,actors,items,l,t}=f,helper=actors[1];
  const run=(n,done=()=>false)=>{for(let i=0;i<n&&!done();i++){f.step();l.assist(1/30,c=>c!==a);}return done();};
  const before=t.stock();assert.ok(run(9000,()=>l.job(helper)?.phase==="cook"));
  const item=l.job(helper).item;item.cell=null;item.carriedBy=a.id;a.carrying=item;f.step();
  assert.equal(l.job(helper),null,"the player took the food");assert.deepEqual(t.stock(),before);assert.equal(larder,0);
  assert.ok(run(9000,()=>l.job(helper)?.phase==="cook"),"the other stack is cooked");assert.ok(l.cancel(helper));assert.deepEqual(t.stock(),before);assert.equal(larder,0);
  a.carrying=null;for(let i=items.length-1;i>=0;i--)if(items[i].type==="food")items.splice(i,1);
  run(1200);assert.equal(l.job(helper),null);assert.equal(larder,0);
});
