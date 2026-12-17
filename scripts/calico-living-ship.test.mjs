// IDEA-037: actual cores share HP; keyed fitting/voyage and damage survive closing and ship switches.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
function fixture(store=new Map()){
  const window={localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}};
  for(const name of ["ship-damage-core","calico-deck-core","calico-voyage-core"])
    new Function("window",readFileSync(new URL("../mini-sim/assets/js/"+name+".js",import.meta.url),"utf8"))(window);
  return {window,store,D:window.BCMShipDamage,C:window.BCMCalicoVoyageCore,F:window.BCMCalicoDeckCore};
}
test("pirate damage reaches actual hull; external repair is projected back",()=>{
  const {D,C}=fixture();D.setShip({id:"calico-evac",size:"medium"});
  let s=C.trade(C.locate(C.createState(),C.PORTS.oni),"buy",{powered:true});
  s=C.locate(s,C.PORTS.opus);
  for(let i=0;i<4;i++)s=C.step(s,{powered:true,damage:D});
  assert.ok(D.hp()<D.maxHp(),"pirate damaged the panel but not physical HP");
  const hp=D.hp();D.cargo().toolkits=100;
  const plate=D.ship().parts.find(p=>p.kind==="plate"&&p.condition<100);
  for(let i=0;i<400;i++)D.repair(plate.id,.05);
  assert.ok(D.hp()>hp);assert.equal(C.projectDamage(s,D).hull,8);
});
test("damage belongs to ship ID; shared cargo never duplicates",()=>{
  const {D,store}=fixture();D.setShip({id:"calico-evac",size:"medium"});D.cargo().toolkits=11;
  D.hit({z:-1,power:40,side:"high"});const hp=D.hp();
  D.setShip({id:"other",size:"medium"});
  assert.equal(D.hp(),D.maxHp(),"another ship inherited Calico's damage");
  assert.equal(D.cargo().toolkits,11);
  D.setShip({id:"calico-evac",size:"medium"});assert.equal(D.hp(),hp);
  const reloaded=fixture(store).D;reloaded.setShip({id:"calico-evac",size:"medium"});assert.equal(reloaded.hp(),hp);
  assert.equal(reloaded.cargo().toolkits,11);
});
test("one keyed fitting/voyage session ticks independently of visible panel and persists",()=>{
  const {C,F,window,store}=fixture();
  const s=C.createSession(window.localStorage,"calico-evac",F);
  s.start();s.setVoyage(C.order(s.voyage(),"gunner","turret"));
  for(let i=0;i<5;i++)s.tick({powered:true,encounterActive:false});
  assert.equal(s.voyage().crew.gunner.at,"turret","crew stopped while deck hidden");
  assert.equal(s.ticks(),5);assert.equal(s.voyage().charge,3);
  assert.ok(store.has(s.key));assert.equal(JSON.parse(store.get(s.key)).voyage.hull,undefined);
  const resumed=C.createSession(window.localStorage,"calico-evac",F);
  assert.equal(resumed.ticks(),5);assert.equal(resumed.voyage().crew.gunner.at,"turret");
  const other=C.createSession(window.localStorage,"other",F);
  assert.equal(other.voyage().crew.gunner.at,"bridge");assert.equal(other.ticks(),0);
});

test("one staffed workshop action closes a breached plate and spends credits once",()=>{
  const {D,C}=fixture();D.setShip({id:"calico-evac",size:"medium"});D.hit({z:-1,power:40,side:"high"});D.cargo().toolkits=100;
  let s=C.order(C.locate(C.createState(),C.PORTS.oni),"gunner","workshop");
  for(let i=0;i<5;i++)s=C.step(s,{powered:true,damage:D});
  const hp=D.hp(),credits=s.credits;
  s=C.repair(s,{powered:true,damage:D});
  assert.ok(D.hp()>hp,"one workshop action must actually close breach");assert.equal(s.credits,credits-2);
});

// Exercise the actual close handler with the browser's queued-close ordering.
// The native event is also covered by the real standalone parity probe.
test("queued Calico close cannot hide or unpause a newly opened deck",()=>{
  const src=readFileSync(new URL("../mini-sim/assets/js/calico-deck.js",import.meta.url),"utf8");
  const start=src.indexOf('  dialog.addEventListener("close", () => {');
  const end=src.indexOf("\n  });",start)+6;
  const calls=[];let handler;
  const dialog={open:true,classList:{remove:name=>calls.push(["class",name])},addEventListener:(name,fn)=>{assert.equal(name,"close");handler=fn;}};
  const springStart=src.indexOf("  function cancelPanelSpring()");
  const springEnd=src.indexOf("\n  // IDEA-079:",springStart);
  assert.ok(springStart>=0&&springEnd>springStart);
  new Function("dialog","pausedApi","voyage","living","openedBy","warpAfterClose","launchAfterClose","spring", 
    "let panelSpring=spring;let inHold=false;let originLease=null;"+src.slice(springStart,springEnd)+src.slice(start,end))(
    dialog,{pauseForWarp:v=>calls.push(["pause",v])},{show:v=>calls.push(["show",v])},{show:v=>calls.push(["living",v])},{focus:opts=>calls.push(["focus",opts.preventScroll])},false,false,{cancel:()=>calls.push(["cancel"])});
  handler();assert.deepEqual(calls,[],"late close disabled the reopened voyage");
  dialog.open=false;handler();assert.deepEqual(calls,[["cancel"],["class","bcm-calico-living-open"],["pause",false],["show",false],["living",false],["focus",true]],"real close did not cancel spring, hide both views, restore focus and release the pause");
});

test("IDEA-077-1 active clock advances once, caps delays and never catches up offline",()=>{
  const {C,F,window,store}=fixture();
  const s=C.createSession(window.localStorage,"calico-evac",F);
  let beforeTicks=0;const opt={powered:true,encounterActive:false,beforeTick(){beforeTicks++;}};
  s.advanceTo(1,opt);assert.equal(s.ticks(),0);
  s.start();s.advanceTo(100,opt);s.advanceTo(949,opt);assert.equal(s.ticks(),0);
  s.advanceTo(950,opt);assert.equal(s.ticks(),1);
  s.advanceTo(950,opt);s.advanceTo(800,opt);assert.equal(s.ticks(),1);
  s.advanceTo(2650,opt);assert.equal(s.ticks(),3);assert.equal(beforeTicks,3);
  s.suspend();s.advanceTo(1000000,opt);assert.equal(s.ticks(),3);
  s.advanceTo(1000850,opt);assert.equal(s.ticks(),4);
  const resumed=C.createSession(window.localStorage,"calico-evac",F);
  resumed.advanceTo(999999999,opt);assert.equal(resumed.ticks(),4);
  resumed.advanceTo(999999999+900000,opt);
  assert.equal(resumed.ticks(),4+Math.floor(C.MAX_ADVANCE_MS/C.VOYAGE_TICK_MS));
  assert.ok(Math.abs(resumed.activeSeconds()-resumed.ticks()*.85)<1e-8);
  assert.equal(JSON.parse(store.get(s.key)).voyage.hull,undefined);
});
test("IDEA-077-1 phases reflect actual host and encounter state, not a stale location",()=>{
  const {C}=fixture();let s=C.createState();
  assert.equal(C.voyagePhase(s,{}),"docked");
  assert.equal(C.voyagePhase(s,{running:true}),"voyage");
  s=C.trade(C.locate(s,C.PORTS.oni),"buy",{powered:true});
  s=C.locate(s,C.PORTS.opus);
  assert.ok(s.pirate);
  assert.equal(C.voyagePhase(s,{running:true,sector:C.PORTS.opus}),"encounter");
  assert.equal(C.voyagePhase(s,{running:true,sector:null}),"voyage");
  assert.equal(C.voyagePhase({...s,hull:0},{running:true,sector:C.PORTS.opus}),"disabled");
});

test("IDEA-077-2 needs follow active ship time, separate work, and never offline",()=>{
  const {C,F,window,store}=fixture();
  const s=C.createSession(window.localStorage,"calico-evac",F);
  s.start();const active={powered:true,encounterActive:false,crewActive:true};
  assert.deepEqual(s.needs("gunner"),{satiety:100,water:100,energy:100});
  s.setVoyage(C.order(s.voyage(),"gunner","medbay"));
  for(let i=0;i<10;i++)s.tick(active);
  assert.equal(s.voyage().crew.gunner.at,"medbay");
  for(let i=0;i<100;i++)s.tick(active);
  assert.deepEqual(s.needs("engineer"),{satiety:99,water:99,energy:98});
  assert.deepEqual(s.needs("gunner"),{satiety:99,water:99,energy:100});
  const snapshot=s.needs("engineer");
  for(let i=0;i<200;i++)s.tick({crewActive:false});
  assert.deepEqual(s.needs("engineer"),snapshot);
  s.suspend();s.advanceTo(90000000,active);assert.deepEqual(s.needs("engineer"),snapshot);
  const restored=C.createSession(window.localStorage,"calico-evac",F);
  assert.deepEqual(restored.needs("engineer"),snapshot);
  const saved=JSON.parse(store.get(s.key));assert.equal(saved.needsTicks,110);
  assert.equal(saved.voyage.crew.engineer.satiety,undefined);
  delete saved.needsTicks;delete saved.workTicks;delete saved.foodTicks;delete saved.waterTicks;delete saved.supplies;store.set(s.key,JSON.stringify(saved));
  assert.deepEqual(C.createSession(window.localStorage,"calico-evac",F).needs("engineer"),{satiety:100,water:100,energy:100});
  assert.equal(restored.needs("unknown"),null);
  assert.deepEqual(C.crewNeeds(1000000,1000000),{satiety:0,water:0,energy:0});
});

test("IDEA-077-2: food and water restore only chosen crew, consume real ship-local stock, rest restores work debt",()=>{
  const {C,F,window,store}=fixture();
  const s=C.createSession(window.localStorage,"calico-evac",F);
  s.start();
  assert.deepEqual(s.supplies(),{food:3,water:3,capacity:6});
  assert.equal(s.useSupply("engineer","food"),false);
  const active={powered:true,encounterActive:false,crewActive:true};
  for(let i=0;i<12000;i++)s.tick(active);
  assert.deepEqual(s.needs("engineer"),{satiety:0,water:0,energy:0});
  assert.equal(s.useSupply("engineer","food"),true);
  assert.equal(s.needs("engineer").satiety,0,"ration cannot be consumed remotely");
  assert.equal(s.supplies().food,3);
  for(let i=0;i<20&&s.supplies().food===3;i++)s.tick(active);
  assert.equal(s.voyage().crew.engineer.at,"cargo");
  assert.equal(s.needs("engineer").satiety,25);
  assert.equal(s.needs("gunner").satiety,0);
  assert.equal(s.needs("engineer").water,0);
  for(let i=0;i<20&&s.job("engineer").task!=="duty";i++)s.tick(active);
  assert.equal(s.voyage().crew.engineer.at,"power");
  assert.equal(s.useSupply("engineer","water"),true);
  assert.equal(s.needs("engineer").water,0);
  for(let i=0;i<20&&s.supplies().water===3;i++)s.tick(active);
  assert.equal(s.needs("engineer").water,25);
  assert.deepEqual(s.supplies(),{food:2,water:2,capacity:6});
  for(let i=0;i<20&&s.job("engineer").task!=="duty";i++)s.tick(active);
  assert.equal(s.buySupply("food",active),false,"bought off port");
  s.setVoyage(C.locate(s.voyage(),C.PORTS.oni));
  const credits=s.voyage().credits;
  assert.equal(s.buySupply("food",{powered:false}),false);
  assert.equal(s.buySupply("food",active),true);
  assert.equal(s.voyage().credits,credits-C.SUPPLY_RULES.price);
  assert.equal(s.supplies().food,3);
  s.setVoyage(C.order(s.voyage(),"engineer","medbay"));
  for(let i=0;i<10;i++)s.tick(active);
  assert.equal(s.voyage().crew.engineer.at,"medbay");
  for(let i=0;i<106;i++)s.tick(active);
  assert.ok(s.needs("engineer").energy>=2);
  assert.equal(s.needs("gunner").energy,0);
  const restored=C.createSession(window.localStorage,"calico-evac",F);
  assert.deepEqual(restored.needs("engineer"),s.needs("engineer"));
  assert.deepEqual(restored.supplies(),s.supplies());
  const other=C.createSession(window.localStorage,"other",F);
  assert.deepEqual(other.supplies(),{food:3,water:3,capacity:6});
  const before=restored.needs("engineer");restored.suspend();restored.advanceTo(1e9,active);
  assert.deepEqual(restored.needs("engineer"),before);
});

test("IDEA-077-2: exhausted crew moves seven tenths of normal speed and turret accuracy halves",()=>{
  const {C,F,window}=fixture();
  const s=C.createSession(window.localStorage,"calico-evac",F);
  s.start();const active={powered:true,encounterActive:false,crewActive:true};
  for(let i=0;i<5400;i++)s.tick(active);
  assert.equal(s.needs("gunner").energy,0);
  s.setVoyage(C.order(s.voyage(),"gunner","cargo"));
  s.tick(active);assert.equal(s.voyage().crew.gunner.at,"bridge");
  for(let i=0;i<4;i++)s.tick(active);
  assert.notEqual(s.voyage().crew.gunner.at,"cargo","exhausted crew moved at full speed");
  s.tick(active);assert.equal(s.voyage().crew.gunner.at,"cargo");
  s.setVoyage(C.order(s.voyage(),"gunner","turret"));
  for(let i=0;i<15;i++)s.tick(active);
  assert.equal(s.voyage().crew.gunner.at,"turret");assert.equal(s.voyage().charge,3);
  s.setVoyage(C.trade(C.locate(s.voyage(),C.PORTS.oni),"buy",active));
  s.setVoyage(C.locate(s.voyage(),C.PORTS.opus));
  assert.equal(s.voyage().pirate.hp,4);
  assert.deepEqual(s.fire(active),{fired:true,hit:true});assert.equal(s.voyage().pirate.hp,2);
  for(let i=0;i<3;i++)s.tick(active);
  const resumed=C.createSession(window.localStorage,"calico-evac",F);
  assert.deepEqual(resumed.fire(active),{fired:true,hit:false});assert.equal(resumed.voyage().pirate.hp,2);
  assert.equal(resumed.voyage().charge,0);
  assert.deepEqual(resumed.fire(active),{fired:false,hit:false});
  for(let i=0;i<3;i++)resumed.tick(active);
  assert.deepEqual(resumed.fire(active),{fired:true,hit:true});assert.equal(resumed.voyage().pirate,null);
});


test("Voyager renders authored GLB Crew by ship seat, species and path direction",()=>{
  const source=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const begin=source.indexOf("  function voyageCrewModel("),end=source.indexOf("  function createVoyageCrewModels(",begin);
  const {voyageCrewModel, voyageCrewProfile,voyageCrewYaw,voyagePoseJoints}=Function(source.slice(begin,end)+";return {voyageCrewModel,voyageCrewProfile,voyageCrewYaw,voyagePoseJoints};")();
  for(const species of ["High Punaab","Profound Punaab","Human","Mierese","Sogmian","Ustur","Victorn"]){
    const model=voyageCrewModel(species);
    const bytes=readFileSync(new URL("../mini-sim/assets/mesh/characters 3d/"+model.file,import.meta.url));
    const data=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8"));
    for(const name of ["thigh_L","shin_L","foot_L","upper_arm_R","forearm_R","hand_R"])
      assert.ok(data.nodes.some(n=>n.name===name),species+" missing "+name);
  }
  assert.equal(voyageCrewModel("High Punaab").height,.95);
  assert.ok(voyageCrewModel("Sogmian").height>voyageCrewModel("Human").height);
  const p={shipSeat:3,species:"Ustur"},selection={shipId:"calico",players:[p]};
  assert.equal(voyageCrewProfile("calico",3,selection),p);
  assert.equal(voyageCrewProfile("calico",0,selection),null);
  assert.equal(voyageCrewProfile("other",3,selection),null);
  assert.notEqual(voyageCrewYaw(1,0),voyageCrewYaw(-1,0));
  assert.equal(voyageCrewYaw(0,0,.8),.8);
  const node={rotation:{x:.2}};
  voyagePoseJoints([{node,rest:.2,kind:"shin",side:"L"}],{kneeL:-.6},.5);
  assert.ok(Math.abs(node.rotation.x-.5)<1e-9);
  assert.match(source,/renderer\.render\(scene,camera\);ctx\.drawImage\(renderer\.domElement/);
  assert.match(source,/crewModels\.dispose\(\)/);
});

test("Voyager keeps large rosters within the live camera depth and refreshes assigned portraits",()=>{
  const source=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  assert.match(source,/let depthRank=0/);
  assert.match(source,/depthRank\+\+\*48/);
  assert.match(source,/if\(!chosen\.has\(p\.id\)\)continue/);
  assert.match(source,/profile\?\.image\|\|crewArt/);
  assert.match(source,/document\.hidden\|\|now-last<32/);
});

test("Voyager defaults to classic figures and opt-in 3D is reversible without allocating models in classic mode",()=>{
  const source=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const a=source.indexOf("  function createVoyagePresentation("),b=source.indexOf("  // Canvas deck:",a);
  const create=Function(source.slice(a,b)+";return createVoyagePresentation;")();
  let created=0,disposed=0;
  const view=create(()=>{created++;return {paint:()=>new Set(["crew"]),dispose(){disposed++;}};});
  assert.equal(view.enabled(),false);assert.equal(view.paint().size,0);assert.equal(created,0);
  view.set(true);assert.equal(view.paint().size,1);assert.equal(created,1);
  view.set(false);assert.equal(disposed,1);assert.equal(view.paint().size,0);
  view.set(true);view.paint();view.release();view.paint();view.dispose();
  assert.equal(created,3);assert.equal(disposed,3);assert.equal(view.enabled(),false);
  assert.match(source,/if\(!crewModels\.enabled\(\)\)/);
  assert.match(source,/data-voyage-model-view/);
  assert.match(source,/deckView\.setModelView\(modelView\)/);
});
