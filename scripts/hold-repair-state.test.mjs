// BUG-071: actual damage core and flight contact callback, no WebGL dependency.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../mini-sim/assets/js/", import.meta.url);
const read = p => readFileSync(new URL(p, root), "utf8");
function core(store=new Map()) {
  const window={localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}};
  return new Function("window",read("ship-damage-core.js")+";return window.BCMShipDamage;")(window);
}
test("the upper breach is reachable from the dry floor and only its plate is repaired",()=>{
  const D=core(); D.setShip({id:"s",size:"small"}); D.cargo().toolkits=100;
  D.hit({z:-1,power:40,side:"high"});
  const old=D.hp(), target=D.partAt(-4.1,-1.43);
  assert.equal(target?.id,"nose-high","dry-floor repair selected the wrong part");
  const p=D.part(target.id);
  assert.ok(p.breach>0);
  let progress=0;
  for(let i=0;i<240;i++){ const result=D.repair(target.id,.05); progress=Math.max(progress,result.progress); }
  assert.equal(p.breach,0,"holding repair did not close the upper breach");
  assert.ok(D.hp()>old && progress>0,"repair did not restore flight HP");
  assert.ok(D.ship().parts.filter(q=>q.kind==="plate"&&q.id!==p.id).every(q=>q.condition===100&&q.breach===0),"unhit plates changed");
});
test("partial welding spends available kits instead of locking the patched plate",()=>{
  const D=core(); D.setShip({id:"m",size:"medium"}); D.cargo().toolkits=3;
  D.hit({z:-1,power:40,side:"high"});
  for(let i=0;i<240;i++)D.repair("nose-high",.05);
  assert.ok(D.part("nose-high").condition>30,"patch trapped repair at 30 with kits still available");
  assert.equal(D.cargo().toolkits,0);
  assert.ok(D.part("nose-high").condition<=30+3*600/320+0.02,"weld exceeded paid HP");
});
test("flight hits are saved immediately; malformed null fields do not create six breaches",()=>{
  const store=new Map(),D=core(store);
  D.hit({z:-1,power:40,side:"low"});
  assert.ok(core(store).part("nose-low").breach>0,"flight hit vanished on reload");
  const key=[...store.keys()][0], saved=JSON.parse(store.get(key));
  saved.parts.forEach(p=>{p.condition=null}); saved.rooms.forEach(p=>{p.air=null});
  store.set(key,JSON.stringify(saved));
  const recovered=core(store);
  assert.equal(recovered.ship().parts.filter(p=>p.breach>0).length,0,"invalid null conditions created phantom breaches");
  assert.ok(recovered.ship().rooms.every(r=>r.air===1));
});
test("the actual tube collision callback damages the struck plate",()=>{
  const D=core(),src=read("mini-sim.js");
  const start=src.indexOf("  function applyTubeCollisionDamage(");
  const helper=start<0?"":src.slice(start,src.indexOf("  // Posts in the hold",start));
  const callback=src.split("onCollision: (contact) => {")[1].split("}")[0];
  const vector={x:0,y:1,z:1,clone(){return {...this}},sub(){return this},applyQuaternion(){return this},negate(){this.x*=-1;this.y*=-1;this.z*=-1;return this},lengthSq(){return 2},normalize(){return this},set(x,y,z){Object.assign(this,{x,y,z});return this}};
  const ship={position:vector,quaternion:{clone:()=>({invert:()=>({})})}};
  const feedback = [];
  const invoke = new Function("window","ship","positionBeforeSectorCollision","triggerCollisionImpact","contact",helper+"\n"+callback);
  invoke({BCMShipDamage:D},ship,{},force=>feedback.push(force),{force:0});
  assert.deepEqual(feedback,[],"a debounced contact still flashes");
  assert.equal(D.hp(),D.maxHp(),"a debounced contact still damages the ship");
  invoke({BCMShipDamage:D},ship,{},force=>feedback.push(force),{force:.62});
  assert.deepEqual(feedback,[.62],"the real contact lost its impact feedback");
  assert.equal(D.ship().parts.filter(p=>p.breach>0).length,1,"flight tube contact did not create one real breach");
  assert.ok(D.part("nose-low").breach>0);
  assert.ok(D.hp()<D.maxHp());
});
test("pointer conversion uses the live orthographic camera, not the old bounds",()=>{
  const src=read("hull-dive.js");
  const code=src.match(/const pointerWorld = \(event\) => \{[\s\S]*?\n      \};/)[0];
  const camera={left:-10,right:10,top:5,bottom:-7};
  const canvas={getBoundingClientRect:()=>({left:100,top:50,width:400,height:240})};
  const point=new Function("camera","canvas",code+"\nreturn pointerWorld({clientX:300,clientY:170});")(camera,canvas);
  assert.deepEqual(point,{x:0,y:-1},"pointer maps to the wrong world position");
});

test("Hull Dive real input functions map solo and co-op pads, held repair, RT fire, X post and Y reload",()=>{
  const src=read("hull-dive.js");
  const start=src.indexOf("    function readAssignedGamepads(");
  const end=src.indexOf("    function makeHullSideTexture",start);
  assert.ok(start>=0&&end>start);
  const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
  const pad={connected:true,index:2,axes:[.8,0],buttons};
  buttons[0].pressed=true;buttons[7].value=.8;buttons[3].pressed=true;
  const fake={getGamepads:()=>[null,pad]};
  const get=(count,keys={})=>new Function("navigator","players","keys","const sharedCargo=null,companion=false;"+src.slice(start,end)+";return {readAssignedGamepads,playerInput};")(fake,Array.from({length:count},()=>({})),keys);
  let a=get(1);assert.equal(a.readAssignedGamepads()[0],pad);
  let input=a.playerInput(0,pad);assert.ok(input.dx>0&&input.repair&&input.shoot&&input.reload);
  a=get(2);assert.equal(a.readAssignedGamepads()[0],null);assert.equal(a.readAssignedGamepads()[1],pad);
  assert.equal(a.playerInput(0,null).shoot,false);
  input=a.playerInput(1,pad);assert.ok(input.repair&&input.shoot&&input.reload);
  // Owner 24.12.2026: the screen says "X — leave", the pad's X fired instead and the pilot stuck to the helm.
  buttons[7].value=0;buttons[2].pressed=true;assert.equal(a.playerInput(1,pad).shoot,false);assert.equal(a.playerInput(1,pad).helm,true);
  buttons[2].pressed=false;assert.equal(a.playerInput(1,pad).helm,false);
  assert.equal(get(1,{space:true}).playerInput(0,null).shoot,true);
});

test("Hull Dive wall paint retains its 4:1 layout at one-quarter pixel budget",()=>{
  const src=read("hull-dive.js");
  const a=src.indexOf("    function makeHullSideTexture("),b=src.indexOf("    let waters = [];",a);
  const calls=[],ctx={
    scale:(...v)=>calls.push(["scale",...v]),
    createLinearGradient:(...v)=>{calls.push(["gradient",...v]);return {addColorStop(){}};},
    fillRect:(...v)=>calls.push(["fill",...v]),strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){}
  };
  const canvas={getContext:()=>ctx};
  const THREE={CanvasTexture:class{constructor(image){this.image=image;}},LinearFilter:7};
  const texture=new Function("document","THREE","setCrewTextureColorSpace",src.slice(a,b)+";return makeHullSideTexture(THREE);")({createElement:()=>canvas},THREE,(_,t)=>t);
  assert.equal(texture.image.width,768);assert.equal(texture.image.height,192);
  assert.deepEqual(calls[0],["scale",.5,.5]);assert.deepEqual(calls[1],["gradient",0,0,0,384]);
  assert.ok(calls.some(v=>v[0]==="fill"&&v[1]===0&&v[2]===0&&v[3]===1536&&v[4]===384));
  assert.ok(calls.some(v=>v[0]==="fill"&&v[1]===1034&&v[2]===52&&v[3]===492&&v[4]===260));
  assert.ok(calls.some(v=>v[0]==="fill"&&v[1]===1518&&v[2]===370));
  assert.equal(texture.generateMipmaps,false);assert.equal(texture.minFilter,THREE.LinearFilter);
});

test("Hull Dive suppressant is finite, shared, persistent by ship and recharged only in safe powered rooms",()=>{
 const store=new Map(),D=core(store);D.setShip({id:"fire-a",size:"small"});
 const r=D.ship().rooms[0];r.fire=1;
 D.douse(0,1);assert.ok(Math.abs(r.fire-.7)<1e-9);assert.ok(Math.abs(r.suppressant-1.05)<1e-9);
 for(let i=0;i<4;i++){r.fire=1;D.douse(0,1);}
 assert.equal(r.suppressant,0);assert.ok(r.fire>0);
 const before=r.fire;D.douse(0,1);assert.equal(r.fire,before);
 D.save();const restored=core(store);assert.equal(restored.ship().rooms[0].suppressant,0);
 D.setShip({id:"fire-b",size:"small"});assert.equal(D.ship().rooms[0].suppressant,D.SUPPRESSION_CAP);
 D.setShip({id:"fire-a",size:"small"});assert.equal(D.ship().rooms[0].suppressant,0);
 const room=D.ship().rooms[0];room.fire=0;D.part("engine").condition=0;D.step(10,"space");assert.equal(room.suppressant,0);
 D.part("engine").condition=100;room.air=1;room.water=.6;D.setBulkhead(0,false);D.step(10,"space");assert.equal(room.suppressant,0);
 room.water=0;D.step(10,"space");assert.ok(room.suppressant>.44&&room.suppressant<.46);
});
test("Hull Dive emergency work chooses one physical task, fire first and water after depletion",()=>{
 const D=core(),r=D.ship().rooms[0];
 const hull=read("hull-dive.js");
 const code=hull.slice(hull.indexOf("    function emergencyWork("),hull.indexOf("    const repairTargets"));
 const work=new Function(code+";return emergencyWork")();
 r.fire=.8;r.water=.5;assert.equal(work(D,0,1),"suppress");assert.equal(r.water,.5);
 r.suppressant=0;assert.equal(work(D,0,1),"pump");assert.ok(r.water<.5);
 r.water=0;assert.equal(work(D,0,1),"depleted");
 r.fire=0;assert.equal(work(D,0,1),"idle");
});

test("flooded branch breakers isolate systems and persist through hull changes",()=>{
 const store=new Map(),D=core(store);D.setShip({id:"wet-a",size:"small"});
 D.setBulkhead(0,false);D.setBulkhead(1,false);
 D.ship().rooms[1].water=.52;D.setEquipment("pump",false);D.step(.1,"space");
 assert.equal(D.breakerStatus("gun").tripped,true);
 assert.equal(D.breakerStatus("shields").tripped,true);
 assert.equal(D.breakerStatus("pump").tripped,false);
 assert.equal(D.effects().guns,0);assert.equal(D.effects().shields,0);
 assert.ok(D.effects().thrust>.99);assert.equal(D.resetBreaker("gun"),false);
 D.save();assert.equal(core(store).breakerStatus("gun").tripped,true);
 D.setShip({id:"wet-b",size:"small"});assert.equal(D.breakerStatus("gun").tripped,false);
 D.setShip({id:"wet-a",size:"small"});assert.equal(D.breakerStatus("gun").tripped,true);
 for(let i=0;i<10;i++)D.handPump(1,.5);
 assert.equal(D.ship().rooms[1].water,0);assert.equal(D.effects().guns,0);
 assert.equal(D.resetBreaker("gun"),true);assert.ok(D.effects().guns>.99);
 assert.equal(D.effects().shields,0);assert.equal(D.resetBreaker("shields"),true);
});
test("flooded engine trips the bus; engine restart does not reset life support",()=>{
 const D=core();D.setShip({id:"wet-engine",size:"small"});
 D.setBulkhead(0,false);D.setBulkhead(1,false);D.ship().rooms[2].water=.76;
 D.step(.1,"space");
 assert.equal(D.breakerStatus("engine").tripped,true);assert.equal(D.breakerStatus("life").tripped,true);
 assert.equal(D.electricalPower(),0);assert.equal(D.effects().thrust,0);assert.equal(D.equipmentPower("pump"),0);
 for(let i=0;i<10;i++)D.handPump(2,.5);
 assert.equal(D.electricalPower(),0);assert.equal(D.resetBreaker("engine"),true);
 assert.ok(D.electricalPower()>.99);assert.equal(D.equipmentPower("life"),0);
 assert.equal(D.resetBreaker("life"),true);assert.ok(D.equipmentPower("life")>.99);
});
test("breaker restart requires real Hull Dive local console contact",()=>{
 const D=core();D.setShip({id:"wet-ui",size:"small"});
 D.setBulkhead(0,false);D.setBulkhead(1,false);
 D.ship().rooms[1].water=.6;D.step(.1,"space");
 const src=read("hull-dive.js"),code=src.slice(src.indexOf("    function localControl("),src.indexOf("    function takePost("));
 const ventDeclaration=src.match(/^\s*const VENT_X\s*=\s*\[[^\n]+\];$/m)?.[0];
 assert.ok(ventDeclaration,"real Hull Dive ventilation coordinates must exist");
 const calls=[],players=[{x:.15,y:-1.43,recovering:false}];
 const control=new Function("core","players","helmOwner","postOf","notifyStatus","say",ventDeclaration+"\n"+code+";return localControl")(()=>D,players,-1,()=>null,m=>calls.push(m),(ru,en)=>en);
 assert.equal(control(players[0],0),true);assert.equal(D.breakerStatus("gun").tripped,true);
 for(let i=0;i<10;i++)D.handPump(1,.5);
 players[0].x=-4.1;assert.equal(control(players[0],0),false);
 assert.equal(D.breakerStatus("gun").tripped,true);
 players[0].x=.15;assert.equal(control(players[0],0),true);
 assert.equal(D.breakerStatus("gun").tripped,false);
 assert.ok(calls.some(x=>x.includes("Breaker reset")));
 const ventX=new Function(ventDeclaration+";return VENT_X")()[1];
 players[0].x=ventX;
 const before=D.ship().rooms[1].ventOpen;
 assert.equal(control(players[0],0,ventX+2),false,"a remote pointer must not operate the vent");
 assert.equal(D.ship().rooms[1].ventOpen,before);
 assert.equal(control(players[0],0,ventX),true,"physical vent control must work");
 assert.equal(D.ship().rooms[1].ventOpen,!before);
});
