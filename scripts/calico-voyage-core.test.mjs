import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
context.window = context;
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/calico-voyage-core.js", import.meta.url), "utf8"), context);
const voyage = context.BCMCalicoVoyageCore;
const powered = { powered: true };

function steps(state, count, options = powered) {
  for (let index = 0; index < count; index += 1) state = voyage.step(state, options);
  return state;
}

function loadedShip() {
  const docked = voyage.locate(voyage.createState(), voyage.PORTS.oni);
  return voyage.trade(docked, "buy", powered);
}

test("each Crew order walks through real adjacent deck nodes before becoming staffed", () => {
  const initial = voyage.createState();
  const moved = voyage.order(initial, "gunner", "turret");
  assert.equal(voyage.order(moved, "gunner", "turret"), moved);
  assert.equal(voyage.order(moved, "gunner", "port"), moved, "Corridors are not duty stations");
  assert.equal(voyage.order(moved, "crew-outside-ship", "turret"), moved);
  assert.equal(voyage.status(moved, powered).turretStaffed, false);

  const first = voyage.step(moved, powered);
  assert.equal(first.crew.gunner.at, "spine");
  assert.equal(first.charge, 0);
  const second = voyage.step(first, powered);
  assert.equal(second.crew.gunner.at, "starboard");
  assert.equal(voyage.status(second, powered).turretStaffed, false);
  const third = voyage.step(second, powered);
  assert.equal(third.crew.gunner.at, "turret");
  assert.equal(voyage.status(third, powered).turretStaffed, true);
  assert.equal(third.charge, 1);
  assert.equal(initial.crew.gunner.at, "bridge");
});

test("trading requires a confirmed port, powered systems, and physically staffed cargo and power", () => {
  const fresh = voyage.createState();
  assert.equal(voyage.trade(fresh, "buy", powered), fresh);
  const docked = voyage.locate(fresh, voyage.PORTS.oni);
  assert.equal(voyage.trade(docked, "sell", powered), docked);
  assert.equal(voyage.trade(docked, "buy"), docked);
  const unstaffed = voyage.order(docked, "engineer", "workshop");
  assert.equal(voyage.status(unstaffed, powered).powerStaffed, false);
  assert.equal(voyage.trade(unstaffed, "buy", powered), unstaffed);
  const noCargo = voyage.order(docked, "quartermaster", "bridge");
  assert.equal(voyage.trade(noCargo, "buy", powered), noCargo);
  const loaded = voyage.trade(docked, "buy", powered);
  assert.equal(loaded.credits, 9);
  assert.equal(loaded.ore, 1);

  let full = loaded;
  for (let index = 0; index < 3; index += 1) full = voyage.trade(full, "buy", powered);
  assert.equal(full.ore, voyage.RULES.maxOre);
  assert.equal(full.credits, 0);
  assert.equal(voyage.trade(full, "buy", powered), full);
  const inSpace = voyage.locate(full, { x: -39, y: 29 });
  assert.equal(voyage.status(inSpace, powered).port, null);
  assert.equal(voyage.trade(inSpace, "sell", powered), inSpace);
});

test("a loaded Warp arrival at Opus leads to combat and profitable delivery only after resistance", () => {
  const armed = steps(voyage.order(loadedShip(), "gunner", "turret"), 5);
  assert.equal(armed.charge, voyage.RULES.maxCharge);
  const arrived = voyage.locate(armed, voyage.PORTS.opus);
  assert.equal(arrived.pirate.hp, voyage.RULES.pirateHull);
  assert.equal(voyage.locate(arrived, { x: -41, y: 30 }), arrived);
  assert.equal(voyage.trade(arrived, "sell", powered), arrived);
  assert.equal(voyage.fire(arrived), arrived, "Firing needs active power");
  const firstShot = voyage.fire(arrived, powered);
  assert.equal(firstShot.pirate.hp, 2);
  assert.equal(firstShot.charge, 0);
  assert.equal(voyage.fire(firstShot, powered), firstShot);

  const fought = voyage.fire(steps(firstShot, 4), powered);
  assert.equal(fought.hull, voyage.RULES.maxHull - 1);
  assert.equal(fought.pirate, null);
  assert.equal(fought.convoy, "repelled");
  const sold = voyage.trade(fought, "sell", powered);
  assert.equal(sold.ore, 0);
  assert.equal(sold.credits, 16);
  assert.equal(sold.deliveries, 1);
  assert.equal(voyage.trade(sold, "sell", powered), sold);

  const anotherTrip = voyage.trade(voyage.locate(sold, voyage.PORTS.oni), "buy", powered);
  assert.equal(voyage.locate(anotherTrip, voyage.PORTS.opus).pirate, null, "No repeat reward or encounter replay");
});

test("leaving Opus pauses the remaining threat and reentry preserves its state", () => {
  const atOpus = steps(voyage.locate(loadedShip(), voyage.PORTS.opus), 3);
  const outside = steps(voyage.locate(atOpus, voyage.PORTS.oni), 8);
  assert.equal(outside.hull, atOpus.hull);
  assert.equal(voyage.status(outside, powered).combat, null);
  const returned = voyage.locate(outside, voyage.PORTS.opus);
  assert.equal(voyage.status(returned, powered).combat, atOpus.pirate);
  assert.equal(voyage.step(returned, powered).hull, atOpus.hull - 1);
});

test("loss has lasting cargo consequences but a staffed workshop can recover a disabled crew ship", () => {
  const loaded = voyage.trade(loadedShip(), "buy", powered);
  const unprotected = voyage.locate(loaded, voyage.PORTS.opus);
  const takingDamage = voyage.order(unprotected, "engineer", "workshop");
  const lost = steps(takingDamage, voyage.RULES.maxHull * voyage.RULES.pirateInterval);
  assert.equal(lost.hull, 0);
  assert.equal(lost.ore, 1);
  assert.equal(lost.convoy, "lost");
  assert.equal(lost.pirate, null);
  assert.equal(voyage.trade(lost, "sell", powered), lost);

  assert.equal(voyage.status(lost).canRepair,false);
  assert.equal(voyage.repair(lost),lost,"ordinary workshop cannot repair zero hull");
  const rescued = voyage.emergencyRepair(lost);
  assert.equal(rescued.hull, 2);
  assert.equal(rescued.credits, lost.credits, "The emergency repair cannot be credit-locked");
  const restored = voyage.repair(rescued);
  assert.equal(restored.hull, 4);
  assert.equal(restored.credits, rescued.credits - voyage.RULES.repairCost);
});

test("saved crew positions, active battle and resources normalize without replaying arrival", () => {
  const arrived = voyage.locate(loadedShip(), voyage.PORTS.opus);
  const moving = voyage.step(voyage.order(arrived, "gunner", "turret"), powered);
  const fromDisk = voyage.normalizeState(JSON.parse(JSON.stringify(moving)));
  assert.equal(fromDisk.crew.gunner.at, "spine");
  assert.equal(fromDisk.crew.gunner.target, "turret");
  assert.equal(fromDisk.pirate.turn, moving.pirate.turn);
  assert.equal(voyage.locate(fromDisk, voyage.PORTS.opus), fromDisk);

  const corrupted = voyage.normalizeState({
    credits: -7, hull: 104, ore: Number.NaN, charge: 22, deliveries: "19", convoy: "corrupt",
    crew: { engineer: { at: "__proto__", target: "port" } },
    sector: { x: 1.2, y: 30 }, pirate: { hp: 3 }
  });
  assert.equal(corrupted.credits, 0);
  assert.equal(corrupted.hull, voyage.RULES.maxHull);
  assert.equal(corrupted.ore, 0);
  assert.equal(corrupted.charge, voyage.RULES.maxCharge);
  assert.equal(corrupted.deliveries, 0);
  assert.equal(corrupted.convoy, "pending");
  assert.equal(corrupted.crew.engineer.at, "power");
  assert.equal(corrupted.crew.engineer.target, "power");
  assert.equal(corrupted.sector, null);
  assert.equal(corrupted.pirate, null);
});


test("Calico projects live compartment air and stops unsafe staffed posts without a separate air store", () => {
  const rooms=[{id:"nose",air:1},{id:"hold",air:1},{id:"stern",air:1}];
  const damage={ship:()=>({rooms}),effects:()=>({hull:100}),hp:()=>100,maxHp:()=>100};
  const options={powered:true,damage};
  let state=voyage.locate(voyage.createState(),voyage.PORTS.oni);
  assert.equal(voyage.status(state,options).canBuy,true);
  rooms[1].air=.29;
  assert.equal(voyage.compartmentAir("cargo",damage),.29);
  assert.equal(voyage.status(state,options).canBuy,false);
  assert.equal(voyage.status(state,options).cargoStaffed,false);
  assert.equal(voyage.compartmentAir("bridge",damage),1);
  assert.equal(voyage.compartmentAir("unknown",damage),null);
  assert.equal(voyage.compartmentAir("cargo",null),null);
  state=steps(voyage.order(state,"gunner","turret"),4,options);
  assert.equal(state.crew.gunner.at,"turret");
  assert.equal(state.charge,0);
  rooms[1].air=.3;
  state=steps(state,1,options);
  assert.equal(state.charge,1);
  rooms[2].air=0;
  assert.equal(voyage.status(state,options).online,false);
  assert.equal(rooms[1].air,.3,"the physical source must not be mutated");
  assert.equal(voyage.status(state,powered).online,true,"legacy no-damage fallback");
});


test("active Calico tick advances physical survival once and evacuates incapacitated crew along graph",()=>{
  const calls=[];let saves=0;
  const damage={ship:()=>({rooms:[{id:"nose",air:1},{id:"hold",air:0},{id:"stern",air:1}]}),effects:()=>({hull:100}),
    crewSurvival:id=>({airSeconds:30,health:id==="quartermaster"?0:100,incapacitated:id==="quartermaster"}),
    advanceCrewSurvival:(id,ms,room,rest)=>{calls.push({id,ms,room,rest});return id==="quartermaster";},save:()=>saves++};
  const session=voyage.createSession(null,"calico-evac",{normalizeState:s=>s});
  session.start({auto:true});session.tick({powered:true,damage,crewActive:false});assert.equal(calls.length,0);
  session.tick({powered:true,damage,crewActive:true});
  assert.equal(calls.length,3);assert.equal(saves,1);
  assert.equal(calls.find(x=>x.id==="quartermaster").room,"hold");
  assert.equal(calls[0].ms,850);
  assert.equal(session.rescue("quartermaster")?.destination,"medbay");
  assert.equal(session.voyage().crew.quartermaster.at,"cargo","wait for the rescuer");
  assert.equal(session.voyage().crew.engineer.at,"aft");
  session.tick({powered:true,damage,crewActive:true});
  assert.equal(session.voyage().crew.engineer.at,"cargo");
  session.tick({powered:true,damage,crewActive:true});
  assert.equal(session.voyage().crew.quartermaster.at,"cargo","carrying takes two active ticks per edge");
  session.tick({powered:true,damage,crewActive:true});
  assert.equal(session.voyage().crew.quartermaster.at,"aft","the stretcher moves along one graph edge");
});

test("manual avatar slot follows catalog seat including repeated posts and blocks strategic duplicate work",()=>{
  const catalog=[{id:"s",crewPosts:["pilot","weapons","weapons"]}];
  assert.equal(voyage.crewSeatId("s",2,"weapons",catalog),"weapons-2");
  assert.equal(voyage.crewSeatId("s",1,"weapons",catalog),"weapons-1");
  assert.equal(voyage.crewSeatId("s",0,"weapons",catalog),null);
  assert.equal(voyage.crewSeatId("unknown",0,"pilot",catalog),null);
  const calls=[];
  const damage={ship:()=>({rooms:[{id:"nose",air:1},{id:"hold",air:1},{id:"stern",air:1}]}),effects:()=>({hull:100}),
    isCrewSurvivalClaimed:id=>id==="gunner",crewSurvival:()=>({incapacitated:false}),
    advanceCrewSurvival:id=>{calls.push(id);return false;}};
  const session=voyage.createSession(null,"calico-evac",{normalizeState:s=>s});
  session.start();
  session.setVoyage(voyage.order(session.voyage(),"gunner","turret"));
  session.tick({powered:true,damage,crewActive:true});
  assert.equal(calls.includes("gunner"),false);
  assert.equal(session.voyage().crew.gunner.at,"bridge");
  assert.equal(voyage.staffed(session.voyage().crew,"bridge",damage),false);
});

test("crew hauls one ration and scrap before producing and saving one filter",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const deck={normalizeState:s=>s};
  const s=voyage.createSession(storage,"calico-evac",deck);s.start();
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));
  assert.equal(s.craftFilter(powered),false);
  assert.equal(s.buyScrap(powered),true);
  assert.equal(s.voyage().credits,11);assert.equal(s.workshopStock().scrap,1);
  const water=s.supplies().water;
  assert.equal(s.craftFilter({powered:false},"gunner"),false);
  assert.equal(s.craftFilter(powered,"gunner"),true);
  assert.equal(s.craftFilter(powered,"gunner"),false);
  assert.equal(s.supplies().water,water);
  assert.equal(s.workshopStock().scrap,1);
  assert.equal(s.workshopStock().filter,0);
  for(let tick=0;tick<24&&s.production();tick++)s.tick({...powered,crewActive:true});
  assert.equal(s.production(),null);
  assert.equal(s.supplies().water,water-1);assert.equal(s.workshopStock().scrap,0);
  assert.equal(s.workshopStock().filter,1);assert.equal(s.craftFilter(powered),false);
  const reload=voyage.createSession(storage,"calico-evac",deck);
  assert.equal(reload.workshopStock().filter,1);assert.equal(reload.supplies().water,water-1);
  assert.equal(voyage.createSession(storage,"other",deck).workshopStock().filter,0);
});

test("installing a cartridge debits the existing workshop inventory once and rejects another ship",()=>{
  const s=voyage.createSession(null,"calico-evac",{normalizeState:s=>s});s.start();
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));s.buyScrap(powered);
  assert.equal(s.command("gunner","workshop"),true);
  assert.equal(s.craftFilter(powered,"gunner"),true);
  for(let tick=0;tick<24&&s.production();tick++)s.tick({...powered,crewActive:true});
  assert.equal(s.production(),null);
  assert.equal(s.voyage().crew.gunner.at,"workshop");
  let active=false,ship="other";
  const damage={shipInfo:()=>({id:ship}),canInstallFilter:()=>!active,installFilter:()=>{active=true;return true;},
    effects:()=>({hull:100}),ship:()=>({rooms:[{id:"nose",air:1},{id:"hold",air:1},{id:"stern",air:1}]}),hp:()=>100,maxHp:()=>100};
  const options={powered:true,damage};
  assert.equal(s.installFilter(options),false);ship="calico-evac";
  assert.equal(s.installFilter(options),true);assert.equal(s.workshopStock().filter,0);
  assert.equal(s.installFilter(options),false);
});

test("a sealed hatch hands a rescue to the crew member who still has a route", () => {
  const bulkheads = [{ open: true }, { open: true }];
  const ship = {
    rooms: [{ id: "nose", air: 1 }, { id: "hold", air: 0 }, { id: "stern", air: 1 }],
    bulkheads,
  };
  let recovery = 0;
  const damage = {
    ship: () => ship,
    effects: () => ({ hull: 100 }),
    crewSurvival: (id) => id === "quartermaster"
      ? { health: recovery, incapacitated: recovery === 0, airSeconds: 0 }
      : { health: 100, incapacitated: false, airSeconds: 30 },
    advanceCrewSurvival(id, ms, room, resting) {
      if (id !== "quartermaster" || !resting || room !== "nose") return false;
      recovery += ms * 0.005;
      return true;
    },
    save() {},
  };
  const session = voyage.createSession(null, "calico-evac", { normalizeState: (state) => state });
  session.start({ auto: true });
  const initial = session.voyage();
  session.setVoyage({
    ...initial,
    crew: { ...initial.crew, quartermaster: { at: "workshop", target: "workshop" } },
  });
  const options = { powered: true, crewActive: true, damage };
  session.tick(options);
  assert.equal(session.rescue("quartermaster")?.helper, "engineer");
  assert.equal(session.voyage().crew.engineer.at, "aft");

  bulkheads[0].open = false;
  bulkheads[1].open = false;
  session.tick(options);
  assert.equal(session.rescue("quartermaster")?.phase, "blocked");
  assert.equal(session.voyage().crew.quartermaster.at, "workshop");
  assert.equal(session.voyage().crew.gunner.at, "bridge");

  bulkheads[0].open = true;
  for (let tick = 0; tick < 3; tick++) session.tick(options);
  assert.equal(session.rescue("quartermaster")?.helper, "gunner", "a crew member on the open side must take over");
  assert.equal(session.voyage().crew.quartermaster.at, "workshop");
  assert.equal(session.voyage().crew.engineer.at, "power");
  for (let tick = 0; tick < 32 && recovery < voyage.RESCUE.recoveryHealth; tick++) session.tick(options);
  assert.equal(session.voyage().crew.quartermaster.at, "medbay");
  assert.ok(recovery >= voyage.RESCUE.recoveryHealth, "the replacement must complete first aid");
});

test("a turret operator pauses fabrication for combat and finishes the same order afterwards", () => {
  const session = voyage.createSession(null, "calico-evac", { normalizeState: state => state });
  const active = { powered: true, crewActive: true, encounterActive: true };
  session.start();
  session.setVoyage(voyage.locate(session.voyage(), voyage.PORTS.oni));
  assert.equal(session.buyScrap(active), true);
  assert.equal(session.command("gunner", "turret"), true);
  assert.equal(session.craftFilter(active, "gunner"), true);
  for (let tick = 0; tick < 12 && !session.production()?.loaded; tick++) session.tick(active);
  assert.equal(session.production()?.loaded, true);
  const water = session.supplies().water;
  session.setVoyage(voyage.locate({ ...session.voyage(), ore: 1 }, voyage.PORTS.opus));
  session.tick(active);
  assert.equal(session.voyage().crew.gunner.target, "turret");
  assert.equal(session.production()?.phase, "paused");
  for (let shot = 0; shot < 2; shot++) {
    for (let tick = 0; tick < 10 && !voyage.status(session.voyage(), active).canFire; tick++) session.tick(active);
    assert.equal(session.fire(active).hit, true);
  }
  assert.equal(session.voyage().pirate, null);
  const recoveredScrap = session.workshopStock().scrap;
  for (let tick = 0; tick < 24 && session.production(); tick++) session.tick(active);
  assert.equal(session.workshopStock().filter, 1);
  assert.equal(session.workshopStock().scrap, recoveredScrap);
  assert.equal(session.supplies().water, water);
});

test("Two local crew controls cannot claim the same actor and release independently", () => {
  const session = voyage.createSession(null, "calico-evac", {normalizeState: state => state});
  session.start();
  const first = "gunner", second = "quartermaster";
  assert.equal(session.beginControl(first, null, 0), true);
  assert.equal(session.beginControl(first, null, 1), false);
  assert.equal(session.beginControl(second, null, 1), true);
  assert.equal(session.controlled(0), first);
  assert.equal(session.controlled(1), second);
  const firstStep = session.neighbours(first)[0], secondStep = session.neighbours(second)[0];
  assert.equal(session.moveControlled(firstStep, null, 0), true);
  assert.equal(session.moveControlled(secondStep, null, 1), true);
  session.tick({powered:true,crewActive:true});
  assert.equal(session.voyage().crew[first].at, firstStep);
  assert.equal(session.voyage().crew[second].at, secondStep);
  assert.equal(session.endControl(1), true);
  assert.equal(session.controlled(0), first);
  assert.equal(session.controlled(1), null);
});

test("Calico reads physical vent state and separates thermal refuge danger from suit reserve",()=>{
 const rooms=[{id:"nose",air:1,temperatureC:80,ventOpen:false},{id:"hold",air:1,temperatureC:22,co2:.04,ventOpen:true},{id:"stern",air:1,temperatureC:22,ventOpen:true}];
 const D={ship:()=>({rooms})};
 const hot=voyage.compartmentConditions("bridge",D),bad=voyage.compartmentConditions("turret",D),safe=voyage.compartmentConditions("power",D);
 assert.equal(hot.ventOpen,false);assert.equal(voyage.habitableRoom(hot),false);assert.equal(voyage.breathableRoom(hot),true);assert.ok(voyage.thermalExposure(hot)>0);
 assert.equal(voyage.habitableRoom(bad),false);assert.equal(voyage.breathableRoom(bad),false);assert.equal(voyage.habitableRoom(safe),true);
 assert.equal(voyage.staffed({pilot:{at:"bridge",target:"bridge"}},"bridge",D),false);
 rooms[0].temperatureC=22;rooms[0].ventOpen=true;assert.equal(voyage.staffed({pilot:{at:"bridge",target:"bridge"}},"bridge",D),true);
});

test("R3 occupied physical bunk restores energy and health on the shared active clock only in a safe room",()=>{
 const s=voyage.createSession(null,"calico-evac",{normalizeState:s=>s});s.start();
 const crew=Object.keys(s.voyage().crew),id=crew[0],other=crew[1];
 const rooms=["nose","hold","stern"].map(id=>({id,air:1,fire:0,smoke:0,water:0}));
 let calls=[],claimed=false;
 const damage={ship:()=>({rooms}),effects:()=>({hull:100}),isCrewSurvivalClaimed:i=>claimed&&i===id,
  advanceCrewSurvival(i,ms,room,rest){calls.push({i,ms,room,rest});return false;}};
 for(let n=0;n<120;n++)s.tick({powered:true,crewActive:true,damage});
 const before=s.needs(id),otherBefore=s.needs(other);calls=[];
 for(let n=0;n<60;n++)s.tick({powered:true,crewActive:false,damage,deckRest:{[id]:"workshop"}});
 assert.ok(s.needs(id).energy>before.energy);assert.ok(s.needs(id).water<before.water);
 assert.deepEqual(s.needs(other),otherBefore);assert.equal(calls.length,60);
 assert.ok(calls.every(c=>c.i===id&&c.room==="hold"&&c.rest&&c.ms===voyage.VOYAGE_TICK_MS));
 rooms[1].fire=.8;const safe=s.needs(id).energy;calls=[];
 for(let n=0;n<60;n++)s.tick({powered:true,crewActive:false,damage,deckRest:{[id]:"workshop"}});
 assert.ok(s.needs(id).energy<safe);assert.ok(calls.every(c=>!c.rest));
 claimed=true;calls=[];const blocked=s.needs(id);
 s.tick({powered:true,crewActive:false,damage,deckRest:{[id]:"workshop"}});
 assert.deepEqual(s.needs(id),blocked);assert.equal(calls.length,0);
});

test("R6 only a living physical pilot at the helm permits thrust; an explicit empty helm survives reload",()=>{
 const old=context.BCMMiniSimConfig;context.BCMMiniSimConfig={shipCatalog:[{id:"calico-evac",crewPosts:["pilot","navigator","medical"]}]};
 const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},deck={normalizeState:s=>s};
 let alive=true,claimed=false,power=1;
 const damage={crewSurvival:id=>({incapacitated:id==="pilot"&&!alive}),isCrewSurvivalClaimed:id=>id==="pilot"&&claimed,systemPower:()=>power};
 try{
  let s=voyage.createSession(storage,"calico-evac",deck);s.start();
  assert.equal(s.helmCrewId(),"pilot");assert.equal(s.helmReady(damage),true);
  assert.equal(s.setPhysicalHelm("navigator",damage),false);
  assert.ok(s.setPhysicalHelm(null,damage));assert.equal(s.helmReady(damage),false);
  s=voyage.createSession(storage,"calico-evac",deck);assert.equal(s.helmCrewId(),null);assert.equal(s.helmReady(damage),false);
  assert.ok(s.setPhysicalHelm("pilot",damage));assert.equal(s.helmReady(damage),true);
  claimed=true;assert.equal(s.helmReady(damage),false);claimed=false;
  alive=false;assert.equal(s.helmReady(damage),false);assert.equal(s.setPhysicalHelm("pilot",damage),false);
  alive=true;power=0;assert.equal(s.helmReady(damage),false);power=1;
  s.command("pilot","medbay");assert.equal(s.helmReady(damage),false);
  assert.ok(s.setPhysicalHelm("pilot",damage));assert.equal(s.helmReady(damage),true);assert.equal(s.voyage().crew.pilot.at,"bridge");
 }finally{context.BCMMiniSimConfig=old;}
});

test("R7 step 1: EVA crew hauls one free scrap per open-space sector, never in port or under pirates",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const deck={normalizeState:s=>s};
  const s=voyage.createSession(storage,"calico-eva",deck);s.start();
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));
  assert.equal(s.salvageScrap(powered),false);
  s.setVoyage(voyage.locate(s.voyage(),{x:-39,y:30}));
  const credits=s.voyage().credits;
  assert.equal(s.salvageScrap({powered:false}),false);
  assert.equal(s.salvageScrap(powered),true);
  assert.equal(s.workshopStock().scrap,1);assert.equal(s.voyage().credits,credits);
  assert.equal(s.salvageScrap(powered),false);
  const reload=voyage.createSession(storage,"calico-eva",deck);
  assert.equal(reload.workshopStock().scrap,1);assert.equal(reload.salvageScrap(powered),false);
  reload.setVoyage(voyage.locate(reload.voyage(),{x:-39,y:31}));
  assert.equal(reload.salvageScrap(powered),true);assert.equal(reload.workshopStock().scrap,2);
});

test("R7 step 2: each EVA haul spends one suit air tank; empty suit blocks EVA until refilled in port",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const deck={normalizeState:s=>s};
  const s=voyage.createSession(storage,"calico-suit",deck);s.start();
  assert.equal(s.workshopStock().suitAir,3);
  for(let y=30;y<33;y++){s.setVoyage(voyage.locate(s.voyage(),{x:-39,y}));assert.equal(s.salvageScrap(powered),true);}
  assert.equal(s.workshopStock().suitAir,0);
  s.setVoyage(voyage.locate(s.voyage(),{x:-39,y:33}));
  assert.equal(s.salvageScrap(powered),false,"no air, no EVA");
  assert.equal(s.refillSuit(),false,"no refill in open space");
  const reload=voyage.createSession(storage,"calico-suit",deck);
  assert.equal(reload.workshopStock().suitAir,0);
  reload.setVoyage(voyage.locate(reload.voyage(),voyage.PORTS.oni));
  assert.equal(reload.refillSuit(),true);assert.equal(reload.workshopStock().suitAir,3);
  assert.equal(reload.refillSuit(),false);
});

test("R7 step 3: Calico panel wires EVA haul and suit refill buttons to the core",async()=>{
  const {readFileSync}=await import("node:fs");
  const src=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  for(const id of ["salvageScrap","refillSuit"]){
    assert.match(src,new RegExp('"'+id+'", '),id+" button created");
    assert.match(src,new RegExp('\\["'+id+'","'+id+'"\\]'),id+" click calls session."+id);
  }
  assert.match(src,/salvageScrap"\)\.disabled=!onboard\|\|!session\.canSalvageScrap/);
  assert.match(src,/stock\.suitAir\+"\/3"/,"air tanks visible on the EVA button");
  assert.match(src,/setText\(actions\.get\("refillSuit"\),l\.refillSuit\+" · "\+stock\.suitAir\+"\/3"\)/,"tank level on the refill button");
});

test("R7 step 7: a full hold blocks the EVA haul until scrap is used",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const s=voyage.createSession(storage,"calico-hold",{normalizeState:x=>x});s.start();
  const cap=s.workshopStock().capacity;
  assert.ok(cap>0);
  let y=30;
  while(s.workshopStock().scrap<cap){
    if(s.workshopStock().suitAir<1){s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));assert.equal(s.refillSuit(),true);}
    s.setVoyage(voyage.locate(s.voyage(),{x:-39,y:y++}));
    assert.equal(s.salvageScrap(powered),true,"haul "+s.workshopStock().scrap);
    assert.ok(y<30+cap*2+5,"loop bound");
  }
  assert.equal(s.workshopStock().scrap,cap);
  if(s.workshopStock().suitAir<1){s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));s.refillSuit();}
  s.setVoyage(voyage.locate(s.voyage(),{x:-39,y:y++}));
  assert.ok(s.workshopStock().suitAir>0);
  assert.equal(s.canSalvageScrap(powered),false,"hold full blocks EVA");
  assert.equal(s.salvageScrap(powered),false);
  assert.equal(s.workshopStock().scrap,cap);
});

test("R7 physical airlock payout checks sector, crew and physical capacity, and credits only on return",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const s=voyage.createSession(storage,"calico-eva-physical",{normalizeState:s=>s});s.start();
  const id=s.roster()[0].id,sector={x:-39,y:30},cap=s.workshopStock().capacity;
  const opts={powered:true,sectorKey:"-39,30",physicalScrap:3};
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));assert.equal(s.canPhysicalSalvage(id,opts),false);
  s.setVoyage(voyage.locate(s.voyage(),sector));
  // A minimal damage fixture must preserve standard voyage power/hull checks.
  assert.equal(s.canPhysicalSalvage(id,{...opts,physicalScrap:cap}),false);
  assert.equal(s.canPhysicalSalvage(id,{...opts,sectorKey:"-38,30"}),false);
  assert.equal(s.canPhysicalSalvage("missing",opts),false);
  assert.equal(s.canPhysicalSalvage(id,opts),true);
  assert.equal(s.workshopStock().scrap,0);assert.equal(s.workshopStock().suitAir,3);
  assert.equal(s.completePhysicalSalvage(id,opts),true);
  assert.equal(s.workshopStock().scrap,1);assert.equal(s.workshopStock().suitAir,2);
  assert.equal(s.completePhysicalSalvage(id,opts),false);
  assert.equal(s.salvageScrap(powered),false);
  const reload=voyage.createSession(storage,"calico-eva-physical",{normalizeState:s=>s});assert.equal(reload.canPhysicalSalvage(id,opts),false);
});

test("R7 layers: a wreck strips fittings, systems, then hull plates over three visits and then stays empty",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const deck={normalizeState:s=>s};
  const s=voyage.createSession(storage,"calico-wreck",deck);s.start();
  assert.deepEqual([...voyage.WRECK_LAYERS],["fittings","systems","plates"]);
  const A={x:-39,y:30},B={x:-39,y:31};
  const seen=[];
  for(let i=0;i<3;i++){
    s.setVoyage(voyage.locate(s.voyage(),A));seen.push(s.workshopStock().wreckLayer);
    assert.equal(s.salvageScrap(powered),true,"layer "+i);
    assert.equal(s.salvageScrap(powered),false,"one layer per visit");
    s.setVoyage(voyage.locate(s.voyage(),B));
    assert.equal(s.workshopStock().wreckLayer,["fittings","systems","plates"][i],"other wreck keeps its own layers");
    assert.equal(s.salvageScrap(powered),true);
    s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));s.refillSuit();
  }
  assert.deepEqual(seen,["fittings","systems","plates"]);
  s.setVoyage(voyage.locate(s.voyage(),A));
  assert.equal(s.workshopStock().wreckLayer,null);
  const reload=voyage.createSession(storage,"calico-wreck",deck);
  reload.setVoyage(voyage.locate(reload.voyage(),voyage.PORTS.oni));reload.refillSuit();
  reload.setVoyage(voyage.locate(reload.voyage(),A));
  assert.equal(reload.workshopStock().wreckLayer,null,"stripped wreck survives reload");
  assert.equal(reload.salvageScrap(powered),false);
});

test("a cooked meal adds one ration only while the larder is below half of its starting stock",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},deck={normalizeState:s=>s};
  const open=()=>voyage.createSession(storage,"calico-evac",deck),first=open();
  assert.equal(first.addMeal(),false,"not before the voyage starts");first.start();
  const initial=first.supplies().food;assert.equal(first.larderShort(),false);assert.equal(first.addMeal(),false);
  const key=[...map.keys()].find(k=>k.startsWith("bcm-calico-ship-1:")),saved=JSON.parse(map.get(key));saved.supplies.food=0;map.set(key,JSON.stringify(saved));
  const s=open();let n=0;while(s.addMeal())n++;
  assert.equal(n,Math.ceil(initial/2));assert.equal(s.larderShort(),false);assert.equal(open().supplies().food,n,"saved");
});

test("ONI ambush weighs a richer load against losses and Calico escort",()=>{
  const raid=voyage.supplyRun(0,false);
  assert.ok(raid.surprise && raid.guard>3 && raid.attack);
  assert.equal(voyage.supplyRun(0,true).attack,false);
  assert.equal(voyage.supplyRun(1,false).attack,false);
  assert.ok(voyage.supplyRun(2,true).attack);
});

test("ONI freight follows the running clock and resolves once across reload",()=>{
  const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const open=()=>voyage.createSession(store,"calico-evac",{normalizeState:s=>s});
  const s=open(), live={crewActive:true};
  s.start();
  s.tick({crewActive:false});
  assert.equal(s.traffic().step,0);
  const manifest=s.traffic();
  for(let i=1;i<manifest.duration;i++)s.tick(live);
  const resumed=open();
  assert.deepEqual(resumed.traffic(),s.traffic());
  assert.equal(resumed.traffic().delivered+resumed.traffic().stolen,0);
  let loaded=0;
  for(let i=0;i<8;i++){
    loaded+=resumed.traffic().crates;
    resumed.tick(live);
    const r=resumed.traffic();
    assert.equal(r.serial,i+1);
    assert.equal(r.delivered+r.stolen,loaded);
    for(let j=1;j<r.duration;j++)resumed.tick(live);
  }
  assert.ok(resumed.traffic().delivered>0 && resumed.traffic().stolen>0);
});

test("ONI shift counts actual work across travel, pauses, reload, return and collection",()=>{
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const open=()=>voyage.createSession(storage,"calico-evac",{normalizeState:s=>s});
  const s=open(), live={crewActive:true}, travel={...live,encounterActive:false,inTransit:true};
  s.start();
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));
  for(let i=0;i<48;i++)s.tick(live);
  const supplies=s.supplies();
  assert.equal(s.stationShift().kits,3);
  s.tick({...live,encounterActive:false});
  assert.equal(s.stationShift().away,false,"map is not travel");
  const dt=voyage.VOYAGE_TICK_MS;
  s.advanceTo(0,travel);
  s.advanceTo(dt*11,travel);
  assert.equal(s.stationShift().jobs,0);
  assert.equal(s.stationShift().kits,3);
  s.suspend();
  s.advanceTo(1000000,travel);
  assert.equal(s.stationShift().elapsed,11);
  const next=open();
  assert.deepEqual(next.stationShift(),s.stationShift());
  next.tick(travel);
  assert.equal(next.stationShift().completed,1);
  assert.equal(next.stationShift().kits,2);
  assert.equal(next.collectStationScrap(),0);
  next.setVoyage(voyage.locate(next.voyage(),voyage.PORTS.opus));
  for(let i=0;i<160;i++)next.tick(live);
  const shift=next.stationShift();
  assert.equal(shift.bin,shift.capacity);
  assert.equal(shift.jobs,shift.bin);
  assert.equal(shift.jobs+shift.kits,next.traffic().delivered);
  assert.equal(next.collectStationScrap(),0);
  next.setVoyage(voyage.locate(next.voyage(),voyage.PORTS.oni));
  next.tick(live);
  assert.equal(next.stationShift().elapsed,172);
  assert.equal(next.collectStationScrap(),shift.bin);
  assert.equal(open().collectStationScrap(),0);
  assert.equal(open().workshopStock().scrap,shift.bin);
  assert.deepEqual(next.supplies(),supplies,"the base uses its own rations");
  next.tick(travel);
  assert.equal(next.stationShift().completed,0);
  assert.equal(next.stationShift().jobs,shift.jobs);
});

test("no ONI production in preflight or without a delivered kit",()=>{
  const s=voyage.createSession(null,"calico-evac",{normalizeState:s=>s});
  s.start();
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.opus));
  for(let i=0;i<30;i++)s.tick({crewActive:false});
  assert.equal(s.stationShift().elapsed,0);
  for(let i=0;i<23;i++)s.tick({crewActive:true});
  assert.equal(s.stationShift().progress,0);
  assert.equal(s.stationShift().bin,0);
});

test("ONI unloading leaves excess scrap at the station, even on reload",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const open=()=>voyage.createSession(storage,"calico-evac",{normalizeState:s=>s});
  const s=open();
  s.start();
  s.setVoyage(voyage.locate(s.voyage(),voyage.PORTS.oni));
  const save=JSON.parse(map.get(s.key));
  save.workshopStock.scrap=s.workshopStock().capacity-1;
  save.traffic.delivered=5;
  save.shift={jobs:3,bin:3,start:0,elapsed:36};
  map.set(s.key,JSON.stringify(save));
  const full=open();
  assert.equal(full.collectStationScrap(),1);
  assert.equal(full.workshopStock().scrap,full.workshopStock().capacity);
  assert.equal(open().collectStationScrap(),0);
  assert.equal(open().stationShift().bin,2);
  assert.equal(open().stationShift().jobs,3);
});

test("only completed Ring exits pay one ship, once, and the balance survives reload", () => {
  const source = readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");
  const finish = source.slice(source.indexOf("    function finishRingPlatformer("),source.indexOf("    function setMuted(",source.indexOf("    function finishRingPlatformer(")));
  const world = {};
  const exit = Function("window", `
    const state={}, api=()=>null, stopRingAudio=()=>{}, syncHullButtonVisibility=()=>{}, setMazeStatus=()=>{};
    ${finish}
    return completed=>{state.ringPlatformer=true;return finishRingPlatformer({},completed);};
  `)(world);
  const storage = new Map();
  const ship = id=>voyage.createSession({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},id,{normalizeState:s=>s});
  const first=ship("calico-evac"), other=ship("opal-jetjet");
  const credits=first.voyage().credits;
  exit(false);
  assert.equal(first.claimRingReward(world.BCMRingWeaponProgress),0);
  exit(true);
  exit(true);
  const progress=world.BCMRingWeaponProgress;
  assert.equal(first.claimRingReward(progress),4);
  assert.equal(progress.pendingUpgrade,true);
  assert.equal(other.claimRingReward(progress),0);
  const restored=ship("calico-evac");
  assert.equal(restored.voyage().credits,credits+4);
  assert.equal(restored.ringEarnings(),4);
  assert.equal(restored.claimRingReward(progress),0);
  exit(true);
  assert.equal(other.claimRingReward(progress),2);
  assert.equal(first.claimRingReward({completedRuns:NaN}),0);
  assert.equal(first.claimRingReward({completedRuns:1,paidRuns:-1}),0);
});

test("Ring inbox survives navigation and an interrupted ship save or acknowledgement",()=>{
  for (const failure of ["ship","ack","none"]) {
    const data=new Map();
    let fail=failure;
    const storage={getItem:k=>data.get(k),setItem(k,v){
      if ((fail==="ship" && k.startsWith("bcm-calico-ship-1:")) ||
          (fail==="ack" && JSON.parse(v).paid===2)) {fail=null;throw Error("quota");}
      data.set(k,v);
    }};
    const ship=id=>voyage.createSession(storage,id,{normalizeState:s=>s});
    const progress={completedRuns:2};
    voyage.recordRingRuns(progress,storage);
    voyage.recordRingRuns(progress,storage);
    const first=ship("calico-evac");
    const before=first.voyage().credits;
    assert.equal(first.claimRingReward(undefined),failure==="ship"?0:4);
    const other=ship("opal-jetjet");
    assert.equal(other.claimRingReward(undefined),failure==="ship"?4:0);
    assert.equal(ship("calico-evac").voyage().credits+ship("opal-jetjet").voyage().credits,2*before+4);
    assert.equal(first.claimRingReward(progress),0);
    voyage.recordRingRuns({completedRuns:1},storage);
    assert.equal(ship("calico-evac").claimRingReward(undefined),2);
    assert.equal(other.claimRingReward(undefined),0);
  }
});

test("Warp records the successful Ring exit before the player opens Calico",()=>{
  const warp=readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js",import.meta.url),"utf8");
  const start=warp.indexOf("    function getRingPlatformer()");
  const factory=warp.slice(start,warp.indexOf("    function stopRingAudio(",start));
  const storage=new Map();
  const world={BCMRingPlatformer:{create:hooks=>hooks},BCMCalicoVoyageCore:{
    recordRingRuns:p=>voyage.recordRingRuns(p,{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)})
  }};
  let synced=0;
  const hooks=Function("window","syncHullButtonVisibility",`
    let ringPlatformerInstance,state,api,config,root,hullEnterButton,ringEnterButton,
      startWarpAudio,warpAudio,setMazeStatus,syncRingButtonVisibility,attemptOpenRingPlatformer,hashSeed,publishAsteroidChart;
    ${factory}
    return getRingPlatformer();
  `)(world,()=>synced++);
  hooks.syncHullButtonVisibility();
  assert.equal(storage.size,0);
  world.BCMRingWeaponProgress={completedRuns:1};
  hooks.syncHullButtonVisibility();
  hooks.syncHullButtonVisibility();
  assert.equal(synced,3);
  assert.equal(JSON.parse(storage.get("bcm-calico-ring-1")).earned,1);
});

test("Tower first descent: full party only, no ascent, repeat or second hull payout",()=>{
  const src=readFileSync(new URL("../mini-sim/tower/assets/js/tower.js",import.meta.url),"utf8");
  const start=src.indexOf("    function beginFirstPlanetHandoff()");
  const body=src.slice(start,src.indexOf("      planetHandoffStarted = true;",start));
  const finish=Function("window","mode","players","ascentMode",`
    const beginReverseSpaceLabyrinthReturn=()=>{},planetHandoffStarted=false;
    ${body} }
    beginFirstPlanetHandoff();
  `);
  const data=new Map();
  let deny=false;
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>{
    if (deny && k.startsWith("bcm-calico-ship-1:")) throw Error("quota");
    data.set(k,v);
  }};
  const ship=id=>voyage.createSession(storage,id,{normalizeState:s=>s});
  const world={BCMCalicoVoyageCore:{recordFirstWin:id=>voyage.recordFirstWin(id,storage)}};
  const done={finished:true};
  finish(world,"single",[done],true);
  finish(world,"multi",[done],false);
  finish(world,"multi",[done,{finished:false}],false);
  assert.equal(voyage.recordFirstWin("unknown",storage),false);
  assert.equal(data.size,0);
  finish(world,"multi",[done,done],false);
  const first=ship("calico-evac"), credits=first.voyage().credits;
  deny=true;
  assert.equal(first.claimFirstWins(),0);
  assert.equal(first.voyage().credits,credits);
  deny=false;
  assert.equal(ship("opal-jetjet").claimFirstWins(),0);
  assert.equal(ship("calico-evac").claimFirstWins(),2);
  finish(world,"single",[done],false);
  const reloaded=ship("calico-evac");
  assert.equal(reloaded.claimFirstWins(),0);
  assert.equal(reloaded.voyage().credits,credits+2);
  assert.deepEqual([...reloaded.awards()],["tower"]);
  assert.equal(ship("opal-jetjet").claimFirstWins(),0);
});
