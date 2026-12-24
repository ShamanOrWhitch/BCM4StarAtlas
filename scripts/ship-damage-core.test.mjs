// Owner 30.11.2026: "ремонт в трюме — это старая наша недоработанная механика … совсем слабая, похожая механика в
// Barotrauma … работаем над нормальной механикой урона и починки внутри корабля … включая ремонтные материалы
// toolkits, которые можно раздобыть на некоторых рынках в планетах, за квесты или собрать с разбитых кораблей".
// Barotrauma as a genre only. Design: mini-sim/SHIP_REPAIR.md (IDEA-045). The ship's own damage state, shared by
// every game: compartments, hull plates that breach, systems that fail and weaken the ship outside, air that vents
// through a breach in space, fire only where there is air, repair at the part that spends toolkits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page() {
  const store = new Map();
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  ctx.window = ctx;
  let src = null;
  try { src = read("mini-sim/assets/js/ship-damage-core.js"); } catch { return { ctx, D: null, store }; }
  vm.runInContext(src, ctx);
  return { ctx, D: ctx.BCMShipDamage, store };
}
const part = (ship, id) => ship.parts.find((p) => p.id === id);

test("a hit lands where it struck: the nose plate and the nose systems, nothing in the stern", () => {
  const { D } = page();
  assert.ok(D, "no shared ship damage core");
  const ship = D.ship();
  D.hit({ z: -1, x: 0, power: 40, side: "low" });
  assert.ok(part(ship, "nose-low").condition < 100, "the nose plate took nothing");
  assert.ok(part(ship, "helm").condition < 100 || part(ship, "radar").condition < 100, "the nose systems took nothing");
  for (const id of ["stern-low", "stern-high", "engine", "life"]) assert.equal(part(ship, id).condition, 100, id + " took a nose hit");
});

test("a breach vents the air of its compartment in space, the next one follows, life support cannot keep up", () => {
  const { D } = page();
  const ship = D.ship();
  D.hit({ z: -1, power: 50, side: "low" });
  D.hit({ z: -1, power: 50, side: "low" });
  assert.ok(part(ship, "nose-low").breach > 0, "a plate at " + part(ship, "nose-low").condition + " has no breach");
  for (let t = 0; t < 20; t += 0.1) D.step(0.1, "space");
  const air = ship.rooms.map((r) => r.air);
  assert.ok(air[0] < 0.4, `the breached nose still has ${air[0].toFixed(2)} air`);
  assert.ok(air[1] < 0.95, "the air of the next compartment did not follow through the open bulkhead");
  assert.equal(ship.rooms[0].water, 0, "water came in through a breach in open space");
});

test("in water a breach floods instead; fire burns only where there is air", () => {
  const { D } = page();
  const ship = D.ship();
  D.hit({ z: 1, power: 50, side: "low" });
  D.hit({ z: 1, power: 50, side: "low" });
  for (let t = 0; t < 5; t += 0.1) D.step(0.1, "water");
  assert.ok(ship.rooms[2].water > 0.2, "a breach under water does not flood");
  const { D: D2 } = page();
  const s2 = D2.ship();
  s2.rooms[1].fire = 0.6;
  for (const r of s2.rooms) r.air = 0; // the neighbours' air would flow in through the open bulkheads
  D2.step(0.5, "space");
  assert.equal(s2.rooms[1].fire, 0, "fire burns without air");
});

test("repair spends toolkits; without them only a temporary patch", () => {
  const { D } = page();
  const ship = D.ship();
  assert.equal(D.cargo().toolkits, 3, "the ship does not start with three toolkits");
  // 30.11.2026 (owner: "1 toolkit = 1 hp корабля"): a whole plate of a small ship (180 HP over six plates) is 30 HP.
  D.setShip({ id: "s", size: "small" });
  D.cargo().toolkits = 100;
  D.hit({ z: 0, power: 60, side: "low" });
  D.hit({ z: 0, power: 60, side: "low" });
  const plate = part(ship, "hold-low");
  assert.ok(plate.breach > 0);
  for (let t = 0; t < 20; t += 0.1) D.repair("hold-low", 0.1);
  assert.equal(plate.breach, 0, "20 s at the breach did not close it");
  assert.equal(plate.condition, 100, "the plate was not welded back to 100");
  assert.equal(D.cargo().toolkits, 70, `a whole plate (30 HP) cost ${100 - D.cargo().toolkits} toolkits`);
  // No toolkits left: a breach can only be patched over, the plate stays weak and still leaks a little.
  D.cargo().toolkits = 0;
  D.hit({ z: 0, power: 60, side: "low" });
  D.hit({ z: 0, power: 60, side: "low" });
  for (let t = 0; t < 30; t += 0.1) D.repair("hold-low", 0.1);
  assert.ok(plate.condition <= 30, `without toolkits the plate came back to ${plate.condition}`);
  assert.ok(plate.patched, "without toolkits there is not even a temporary patch");
});

test("a broken engine weakens the ship outside; wrecks and contracts bring toolkits; the state survives a reload", () => {
  const { D, ctx, store } = page();
  const ship = D.ship();
  part(ship, "engine").condition = 20;
  assert.ok(D.effects().thrust < 0.7, "a broken engine still gives full thrust");
  const before = D.cargo().toolkits;
  D.addToolkits(1, "wreck");
  D.addToolkits(2, "contract");
  assert.equal(D.cargo().toolkits, before + 3);
  D.save();
  assert.ok(store.size > 0, "nothing was saved");
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"), ctx);
  assert.equal(part(ctx.BCMShipDamage.ship(), "engine").condition, 20, "a reload forgot the broken engine");
  assert.equal(ctx.BCMShipDamage.cargo().toolkits, before + 3, "a reload forgot the toolkits");
});

test("the race takes its engine and hull from the ship; the hold, the salvage and the contracts are wired to it", async () => {
  const { D } = page();
  globalThis.BCMShipDamage = D;
  const ship = D.ship();
  part(ship, "engine").condition = 10;
  const sim = await import(new URL("mini-sim/first-planet/src/game/sim.ts", ROOT).href);
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "first", 1, "laps");
  // 30.11.2026 (owner, a race at "Двигатель 5"): a broken engine carries into the race, but never below half.
  assert.equal(race.cars[0].engine, 50, `a race with a broken engine starts with engine ${race.cars[0].engine}`);
  delete globalThis.BCMShipDamage;
  const holdSrc = read("mini-sim/assets/js/hull-dive.js");
  assert.match(holdSrc, /window\.BCMShipDamage/, "the hold does not use the ship core");
  assert.match(holdSrc, /D\.repair\(target\.id, dt\*\(toolboxNear/, "the hold does not repair through the ship core");
  assert.match(holdSrc, /D\.step\(dt \* pressure, medium\)/, "the hold does not run the ship's leaks and fire");
  assert.match(read("mini-sim/assets/js/galia-quests.js"), /addToolkits\(/, "contracts give no toolkits");
  assert.match(read("mini-sim/first-planet/src/game/battle/battle.ts"), /addToolkits/, "salvaged wrecks give no toolkits");
  assert.match(read("mini-sim/bcm-mini-sim.php"), /ship-damage-core\.js/, "the page does not load the ship core");
});


test("crew reserve uses physical compartment air, exact exposure, keyed storage and safe medbay healing",()=>{
  const {D}=page();
  D.setShip({id:"calico-evac"});
  D.ship().rooms[1].air=0;
  for(let i=0;i<59;i++)D.advanceCrewSurvival("gunner",1000,"hold",false);
  D.advanceCrewSurvival("gunner",850,"hold",false);
  assert.equal(D.crewSurvival("gunner").airSeconds,.15);
  D.advanceCrewSurvival("gunner",850,"hold",false);
  assert.equal(D.crewSurvival("gunner").health,96.5);
  assert.equal(D.crewSurvival("engineer").health,100);
  D.save();D.setShip({id:"other"});assert.equal(D.crewSurvival("gunner").airSeconds,60);
  D.setShip({id:"calico-evac"});assert.equal(D.crewSurvival("gunner").health,96.5);
  for(let i=0;i<20;i++)D.advanceCrewSurvival("gunner",1000,"hold",true);
  assert.equal(D.crewSurvival("gunner").incapacitated,true,"vacuum cannot heal");
  D.advanceCrewSurvival("gunner",1000,"nose",true);
  assert.equal(D.crewSurvival("gunner").health,5);
  assert.equal(D.crewSurvival("gunner").airSeconds,1);
  assert.equal(D.ship().rooms[1].air,0,"personal reserve must not write room atmosphere");
});

test("manual hold lease is exclusive, consumes the same reserve and cannot cross ship keys",()=>{
  const {D}=page();D.setShip({id:"calico-evac"});
  const lease=D.claimCrewSurvival("gunner");assert.ok(lease);
  assert.equal(D.isCrewSurvivalClaimed("gunner"),true);
  assert.equal(D.claimCrewSurvival("gunner"),null);
  D.ship().rooms[1].air=0;
  assert.equal(D.advanceCrewSurvival("gunner",850,"hold",false),false);
  lease.advance(850,"hold",false,false);
  assert.equal(D.crewSurvival("gunner").airSeconds,59.15);
  lease.advance(1000,"nose",false,true);
  assert.equal(lease.read().airSeconds,58.15);
  lease.release();assert.equal(D.isCrewSurvivalClaimed("gunner"),false);
  D.advanceCrewSurvival("gunner",1000,"nose",false);
  assert.equal(D.crewSurvival("gunner").airSeconds,59.15);
  const old=D.claimCrewSurvival("gunner");D.setShip({id:"other"});
  assert.equal(old.read(),null);assert.equal(old.advance(1000,"hold",false),false);
  assert.equal(D.crewSurvival("gunner").airSeconds,60);
  D.setShip({id:"calico-evac"});assert.equal(D.crewSurvival("gunner").airSeconds,59.15);
});

test("surface thermal injury is the same persistent HP with exact active time and no oxygen refill",()=>{
  const {D}=page();D.setShip({id:"s"});const lease=D.claimCrewSurvival("pilot");
  lease.advance(1000,"nose",false,true);
  lease.surface(850,true,false);assert.equal(lease.read().health,98.3);
  assert.equal(lease.read().airSeconds,59);
  lease.surface(1000,false,false);assert.equal(lease.read().health,98.3);
  for(let i=0;i<50;i++)lease.surface(1000,true,false);
  assert.equal(lease.read().incapacitated,true);
  for(let i=0;i<6;i++)lease.surface(1000,false,true);
  assert.equal(lease.read().health,25);
  lease.release();D.save();D.setShip({id:"other"});D.setShip({id:"s"});
  assert.equal(D.crewSurvival("pilot").health,25);
  assert.equal(lease.surface(1000,true,false),false);
});

test("installed filter boosts only physical atmosphere and persists remaining operating time per ship",()=>{
  const {D}=page();D.setShip({id:"s"});
  D.ship().rooms.forEach(r=>r.air=.1);
  assert.equal(D.installFilter(),true);assert.equal(D.installFilter(),false);
  D.step(1,"space");assert.ok(Math.abs(D.ship().rooms[0].air-.16)<1e-9);
  assert.ok(Math.abs(D.filterRemaining()-59)<1e-9);
  D.part("life").condition=0;D.step(1,"space");assert.ok(Math.abs(D.filterRemaining()-59)<1e-9);
  D.part("life").condition=100;D.save();D.setShip({id:"other"});
  assert.equal(D.filterRemaining(),0);D.setShip({id:"s"});assert.ok(Math.abs(D.filterRemaining()-59)<1e-9);
  for(let i=0;i<59;i++)D.step(1,"space");assert.equal(D.filterRemaining(),0);
  D.ship().rooms.forEach(r=>r.air=.1);D.step(1,"space");assert.ok(Math.abs(D.ship().rooms[0].air-.14)<1e-9);
});


test("Dec09 IDEA-077: Opus vacuum drains the leased physical suit reserve exactly and only the base refills",()=>{
 const {D}=page();D.setShip({id:"s"});const lease=D.claimCrewSurvival("pilot");
 const air=D.ship().rooms.map(r=>r.air);
 for(let i=0;i<59;i++)assert.equal(lease.surface(1000,false,false,"vacuum"),true);
 assert.equal(lease.read().airSeconds,1);assert.equal(lease.read().health,100);
 lease.surface(750,false,false,"vacuum");assert.equal(lease.read().airSeconds,.25);
 lease.surface(1000,false,false,"vacuum");assert.equal(lease.read().airSeconds,0);assert.equal(lease.read().health,96.25);
 lease.surface(1000,false,false);assert.equal(lease.read().airSeconds,0);
 lease.surface(1000,false,false,"refill");assert.equal(lease.read().airSeconds,1);assert.equal(lease.read().health,96.25);
 assert.deepEqual(D.ship().rooms.map(r=>r.air),air);
 assert.equal(D.advanceCrewSurvival("pilot",1000,"nose",false),false);
 lease.release();assert.equal(lease.surface(1000,false,false,"vacuum"),false);
 D.save();D.setShip({id:"other"});D.setShip({id:"s"});assert.equal(D.crewSurvival("pilot").airSeconds,1);assert.equal(D.crewSurvival("pilot").health,96.25);
});

test("closed bulkheads isolate vacuum and fire, reopen exchanges atmosphere, block crew and remote repair",()=>{
  const {D}=page();D.setShip({id:"rescue"});
  D.setEquipment("life",false);D.setBulkhead(0,false);D.setBulkhead(1,false);
  D.hit({z:-1,power:60,side:"low"});D.ship().rooms[0].fire=0;
  D.step(4,"space");assert.ok(D.ship().rooms[0].air<.2);assert.equal(D.ship().rooms[1].air,1);
  assert.equal(D.constrainCrewX(-3,3),-2.22);
  assert.equal(D.constrainCrewX(0,-4),-1.78);
  D.setBulkhead(0,true);D.step(.5,"space");assert.ok(D.ship().rooms[1].air<1);
  D.setBulkhead(0,false);
  assert.equal(D.canReach(D.part("pump"),-2.3,-.9),false);
  D.ship().rooms[1].fire=.8;D.step(1,"space");
  assert.ok(D.ship().rooms[1].smoke>0);assert.equal(D.ship().rooms[2].smoke,0);
  assert.equal(D.ship().rooms[2].fire,0);
});
test("bulkheads conserve fluid, local pump and electrical failure are physical and per ship",()=>{
  const {D,ctx}=page();D.setShip({id:"rescue"});
  D.setEquipment("life",false);D.setEquipment("pump",false);
  D.ship().rooms[0].water=.8;
  const total=()=>D.ship().rooms.reduce((n,r)=>n+r.water*(r.x1-r.x0),0);
  const before=total();D.step(2,"space");assert.ok(Math.abs(total()-before)<1e-8);
  D.setBulkhead(0,false);D.handPump(0,.5);assert.ok(total()<before);
  D.setEquipment("life",true);D.part("engine").condition=0;
  D.ship().rooms[2].air=.5;D.setBulkhead(1,false);D.step(1,"space");assert.equal(D.ship().rooms[2].air,.5);
  D.part("engine").condition=100;D.step(1,"space");assert.ok(D.ship().rooms[2].air>.5);
  D.save();vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
  const R=ctx.BCMShipDamage;assert.equal(R.ship().bulkheads[0].open,false);assert.equal(R.ship().equipment.pump,false);
  R.setShip({id:"new"});assert.equal(R.ship().bulkheads[0].open,true);
  R.setShip({id:"rescue"});assert.equal(R.ship().bulkheads[0].open,false);
});

test("smoke and flame injure real crew, and safe recovery cannot occur during fire",()=>{
 const {D}=page();D.setShip({id:"s"});const r=D.ship().rooms[1];r.smoke=.9;r.fire=.5;
 D.advanceCrewSurvival("engineer",1000,"hold",false);
 assert.equal(D.crewSurvival("engineer").airSeconds,59);assert.equal(D.crewSurvival("engineer").health,96);
 r.smoke=0;r.fire=0;D.advanceCrewSurvival("engineer",1000,"hold",true);assert.equal(D.crewSurvival("engineer").health,100);
});

test("vacuum extinguishes fire before it can ignite a neighbour, sealed breathable room still burns",()=>{
 const {D}=page();D.setShip({id:"fire-test"});D.setEquipment("life",false);const r=D.ship().rooms;
 r[0].air=0;r[0].fire=.9;D.step(.1,"space");assert.equal(r[0].fire,0);assert.equal(r[1].fire,0);
 D.setBulkhead(0,false);r[0].air=1;r[0].fire=.8;D.step(.1,"space");assert.ok(r[0].fire>0);assert.equal(r[1].fire,0);
 D.setBulkhead(0,true);D.step(.1,"space");assert.ok(r[1].fire>0);
});

test("fire warms the actual compartment, sealed hatches isolate it, and power restores safe temperature",()=>{
  const {D}=page();D.setShip({id:"thermal"});D.setEquipment("life",false);D.setBulkhead(0,false);D.setBulkhead(1,false);
  const r=D.ship().rooms;
  assert.equal(r[1].temperatureC,22);r[1].fire=.8;D.step(3,"space");
  assert.ok(r[1].temperatureC>45);assert.equal(r[0].temperatureC,22);assert.equal(r[2].temperatureC,22);
  r[1].fire=0;D.advanceCrewSurvival("engineer",1000,"hold",true);
  assert.ok(D.crewSurvival("engineer").health<100);
  D.setBulkhead(0,true);D.step(3,"space");assert.ok(r[0].temperatureC>22);
  D.setBulkhead(0,false);const hot=r[1].temperatureC;D.setEquipment("life",true);
  D.part("engine").condition=0;D.step(5,"space");assert.equal(r[1].temperatureC,hot);
  D.part("engine").condition=100;D.step(10,"space");assert.ok(r[1].temperatureC<hot);
});
test("thermal state survives a reload and remains specific to the same ship",()=>{
  const {D,ctx}=page();D.setShip({id:"hot-hull"});D.ship().rooms[0].temperatureC=76;D.save();
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
  const R=ctx.BCMShipDamage;assert.equal(R.ship().rooms[0].temperatureC,76);
  R.setShip({id:"cold-hull"});assert.equal(R.ship().rooms[0].temperatureC,22);
  R.setShip({id:"hot-hull"});assert.equal(R.ship().rooms[0].temperatureC,76);
});
test("legacy room save gets a safe initial temperature, flooded rooms cool",()=>{
  const {D,ctx,store}=page();
  store.set("bcm-ship-damage-v1",JSON.stringify({rooms:[{air:.6,water:0,fire:0}]}));
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
  const R=ctx.BCMShipDamage;assert.equal(R.ship().rooms[0].air,.6);assert.equal(R.ship().rooms[0].temperatureC,22);
  R.setEquipment("life",false);R.setEquipment("pump",false);R.setBulkhead(0,false);
  R.ship().rooms[0].water=.8;R.step(5,"water");assert.ok(R.ship().rooms[0].temperatureC<22);
});

test("CO2: isolated breathing accumulates, open hatches mix, powered scrubber cleans, and reload preserves gas",()=>{
  const {D,ctx}=page();D.setShip({id:"gas-test"});D.setEquipment("life",false);
  D.setBulkhead(0,false);D.setBulkhead(1,false);
  const rooms=D.ship().rooms;
  for(let i=0;i<30;i++){D.advanceCrewSurvival("pilot",1000,"hold",false);D.step(1,"space");}
  assert.ok(rooms[1].co2>.01);assert.equal(rooms[0].co2,.0004);
  D.setBulkhead(0,true);const before=rooms[1].co2;D.step(5,"space");
  assert.ok(rooms[0].co2>.0004&&rooms[1].co2<before);
  D.setBulkhead(0,false);rooms[1].co2=.08;
  D.advanceCrewSurvival("pilot",1000,"hold",false);assert.equal(D.crewSurvival("pilot").airSeconds,59);
  D.save();vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
  const next=ctx.BCMShipDamage;assert.equal(next.ship().rooms[1].co2,.08);
  next.setEquipment("life",true);next.step(10,"space");assert.ok(next.ship().rooms[1].co2<.03);
});

test("local ventilation isolates a room from powered air and scrubbers without disabling neighbours",()=>{
  const {D,ctx}=page();D.setShip({id:"vent-test"});D.setBulkhead(0,false);D.setBulkhead(1,false);
  D.setVent(1,false);const rooms=D.ship().rooms;
  rooms[0].air=rooms[1].air=.4;rooms[0].co2=rooms[1].co2=.08;
  D.step(5,"space");assert.equal(rooms[1].air,.4);assert.equal(rooms[1].co2,.08);
  assert.ok(rooms[0].air>.4&&rooms[0].co2<.08);
  D.save();vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
  const next=ctx.BCMShipDamage;assert.equal(next.ship().rooms[1].ventOpen,false);
  next.setVent(1,true);next.step(5,"space");assert.ok(next.ship().rooms[1].air>.4&&next.ship().rooms[1].co2<.08);
});

test("nine gases conserve molar inventories across pressure-driven hatches, stratify, persist, and vent into vacuum",()=>{
 const {D,ctx}=page();D.setShip({id:"multi-gas"});D.setEquipment("life",false);D.setBulkhead(0,false);D.setBulkhead(1,false);
 const rooms=D.ship().rooms;rooms[0].air=.2;D.setRoomGas(1,"H2",.1);D.setRoomGas(1,"CO2",.1);D.setRoomGas(1,"CH4",.02);
 const inventory=k=>rooms.reduce((n,r,i)=>n+(r.x1-r.x0)*D.gasAt(i).inventory[k],0);
 const totals=Object.fromEntries(Object.keys(D.GAS_MASS).map(k=>[k,inventory(k)]));const p0=D.gasAt(0).pressureKPa;
 D.step(4,"space");assert.ok(Math.abs(D.gasAt(0).pressureKPa-p0)<1e-8);assert.equal(D.gasAt(0).inventory.H2,0);
 assert.ok(D.gasAt(1,1).inventory.H2>D.gasAt(1,0).inventory.H2);assert.ok(D.gasAt(1,0).inventory.CO2>D.gasAt(1,1).inventory.CO2);
 D.setBulkhead(0,true);D.step(.5,"space");assert.ok(D.gasAt(0).pressureKPa>p0+10);assert.ok(D.ship().bulkheads[0].flow<0);assert.ok(D.gasAt(0).inventory.CH4>0);
 for(const k of Object.keys(totals))assert.ok(Math.abs(inventory(k)-totals[k])<1e-9,k+" not conserved");
 D.step(8,"space");assert.ok(Math.abs(D.gasAt(0).pressureKPa-D.gasAt(1).pressureKPa)<1);
 D.setBulkhead(0,false);const before=D.gasAt(0).pressureKPa;rooms[0].temperatureC+=30;assert.ok(D.gasAt(0).pressureKPa>before);
 D.setRoomGas(2,"CO",.002);assert.equal(D.gasAt(2).unsafe,true);
 D.save();const snapshot=D.gasAt(1,1).inventory;vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);const R=ctx.BCMShipDamage;assert.deepEqual(R.gasAt(1,1).inventory,snapshot);
 const old=R.gasAt(1).inventory.H2;R.hit({z:0,power:60,side:"low"});R.ship().rooms[1].fire=0;R.step(3,"space");assert.ok(R.gasAt(1).inventory.H2<old*.3);
});

test("decompression drafts carry free crew toward low pressure and shut off at a sealed hatch",()=>{
 const {D}=page();D.setEquipment("life",false);D.setBulkhead(0,false);D.setBulkhead(1,false);
 D.ship().rooms[1].air=.1;D.step(.1,"space");assert.equal(D.draftAt(-2),0);
 D.setBulkhead(0,true);D.step(.1,"space");assert.ok(D.draftAt(-2)>1);assert.equal(D.draftAt(-5),0);
 const x=-2.2,free=D.driftCrewX(x,.1),braced=D.driftCrewX(x,.1,true);assert.ok(free>braced&&braced>x);
 assert.ok(free-x<=.35+1e-9);D.setBulkhead(0,false);assert.equal(D.draftAt(-2),0);assert.equal(D.driftCrewX(x,.1),x);
 D.ship().rooms[0].air=.1;D.ship().rooms[1].air=1;D.setBulkhead(0,true);D.step(.1,"space");assert.ok(D.draftAt(-2)<-1);
 D.step(10,"space");assert.ok(Math.abs(D.draftAt(-2))<.1);
});


function breachFlowFixture(D,check) {
 D.setShip({id:"breach-jet"});D.setEquipment("life",false);D.setBulkhead(0,false);D.setBulkhead(1,false);
 D.hit({z:-1,power:60,side:"low"});D.ship().rooms[0].fire=0;
 const inv=()=>Object.values(D.gasAt(0).inventory).reduce((a,b)=>a+b,0)*(D.ship().rooms[0].x1-D.ship().rooms[0].x0);
 const before=inv();D.step(.1,"space");
 check(D.draftAt(-3)<-.5,"crew moves toward nose breach");
 check(D.draftAt(-1.9)===0,"sealed neighbouring room unaffected");
 check(D.driftCrewX(-3,.1)<-3,"actual crew drift");
 check(D.driftCrewX(-3,.1,true)>D.driftCrewX(-3,.1),"braced crew resists");
 check(Math.abs(D.breachFlow("nose-low")-(before-inv())/.1)<1e-8,"measured molar loss matches jet");
 check(D.breachFlow("nose-high")===0,"intact plate does not vent");
 const initial=D.breachFlow("nose-low");
 D.repair("nose-low",4);
 check(D.breachFlow("nose-low")<initial*.1,"patch immediately restricts jet");
 D.addToolkits(200,"test");D.repair("nose-low",4);
 check(D.part("nose-low").breach===0&&D.breachFlow("nose-low")===0&&D.draftAt(-3)===0,"sealed plate stops jet");
 D.hit({z:-1,power:60,side:"low"});D.ship().rooms[0].fire=0;D.step(.1,"water");
 check(D.breachFlow("nose-low")===0&&D.draftAt(-3)===0,"flooding is not vacuum suction");
 D.step(.1,"space");check(D.breachFlow("nose-low")>0,"space venting resumes");
 D.step(10,"space");check(Math.abs(D.draftAt(-3))<.1,"depleted atmosphere loses suction");
 D.setShip({id:"new-hull"});check(D.breachFlow("nose-low")===0&&D.draftAt(-3)===0,"no stale jet on ship switch");
}

test("external breach jet follows real gas loss and stops on sealing, flooding or ship switch",()=>{
 const {D}=page();breachFlowFixture(D,(v,m)=>assert.ok(v,m));
});

test("closed duct isolates; open narrow duct exchanges the real gases without opening hatch or passing water",()=>{
  const {D}=page();D.setEquipment("life",false);D.setEquipment("pump",false);
  D.setBulkhead(0,false);D.setBulkhead(1,false);
  const rooms=D.ship().rooms;rooms[0].air=.2;rooms[1].water=.2;rooms[1].smoke=.4;
  D.setRoomGas(1,"H2",.08);D.setRoomGas(1,"CO2",.06);
  const inventory=k=>rooms.reduce((n,r,i)=>n+(r.x1-r.x0)*D.gasAt(i).inventory[k],0);
  const totals=Object.fromEntries(Object.keys(D.GAS_MASS).map(k=>[k,inventory(k)]));
  const start=D.gasAt(0).pressureKPa;
  assert.equal(D.ship().ducts[0].open,false);
  D.step(1,"space");assert.equal(D.gasAt(0).inventory.H2,0);
  assert.ok(D.setDuct(0,true));D.step(1,"space");
  assert.ok(D.gasAt(0).pressureKPa>start+1);
  assert.ok(D.gasAt(0).inventory.H2>0);assert.ok(D.gasAt(0).inventory.CO2>.0004);
  assert.ok(D.ship().ducts[0].flow<0);assert.equal(D.ship().bulkheads[0].open,false);
  assert.equal(D.ship().bulkheads[0].flow,0);assert.equal(rooms[0].water,0);
  assert.ok(rooms[0].smoke>0);assert.equal(D.gasAt(2).inventory.H2,0);
  for(const k of Object.keys(totals))assert.ok(Math.abs(inventory(k)-totals[k])<1e-8,k+" inventory");
  assert.ok(D.setDuct(0,false));assert.equal(D.ship().ducts[0].flow,0);
  const pressure=D.gasAt(0).pressureKPa;D.step(1,"space");
  assert.ok(Math.abs(D.gasAt(0).pressureKPa-pressure)<1e-7);
});
test("duct valves persist per ship, but transient flow does not; flooded ducts cannot transfer gas",()=>{
  const {D,ctx}=page();D.setShip({id:"duct-test"});
  D.setEquipment("life",false);D.setEquipment("pump",false);
  D.setBulkhead(0,false);D.setBulkhead(1,false);
  assert.equal(D.setDuct(-1,true),false);assert.equal(D.setDuct(0,"true"),false);
  D.setRoomGas(1,"CH4",.1);D.ship().rooms[1].water=.98;
  assert.ok(D.setDuct(0,true));D.step(1,"space");
  assert.equal(D.gasAt(0).inventory.CH4,0);assert.equal(D.ship().ducts[0].flow,0);
  D.ship().rooms[1].water=0;D.step(1,"space");
  assert.ok(D.gasAt(0).inventory.CH4>0);assert.ok(D.ship().ducts[0].flow<0);
  D.save();vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
  const R=ctx.BCMShipDamage;assert.equal(R.ship().ducts[0].open,true);assert.equal(R.ship().ducts[0].flow,0);
  R.setShip({id:"other-duct-ship"});assert.equal(R.ship().ducts[0].open,false);
  R.setShip({id:"duct-test"});assert.equal(R.ship().ducts[0].open,true);
});

test("powered duct fan moves gas against a mild pressure gradient and conserves each species",()=>{
 const {D}=page();D.setEquipment("life",false);D.setEquipment("pump",false);
 D.setBulkhead(0,false);D.setBulkhead(1,false);D.setDuct(0,true);
 const r=D.ship().rooms;r[0].air=.95;D.setRoomGas(0,"H2",.012);
 const inventory=k=>r.reduce((n,room,i)=>n+(room.x1-room.x0)*D.gasAt(i).inventory[k],0);
 const before=Object.fromEntries(Object.keys(D.GAS_MASS).map(k=>[k,inventory(k)]));
 assert.ok(D.gasAt(0).pressureKPa<D.gasAt(1).pressureKPa);
 assert.equal(D.setDuctFan(0,1),true);assert.equal(D.ductFanPower(0),1);
 D.step(.5,"space");assert.ok(D.ship().ducts[0].flow>0);
 assert.ok(D.gasAt(1).inventory.H2>0);assert.equal(D.gasAt(2).inventory.H2,0);
 assert.equal(D.ship().bulkheads[0].open,false);
 for(const k of Object.keys(before))assert.ok(Math.abs(inventory(k)-before[k])<1e-8,k);
 assert.equal(D.setDuctFan(0,-1),true);D.step(.2,"space");assert.ok(D.ship().ducts[0].flow<0);
 D.setDuctFan(0,1);r[0].air=.1;D.step(.1,"space");assert.ok(D.ship().ducts[0].flow<0,"fan cannot beat a severe adverse pressure");
});
test("fan loses power with reactor or flooded machinery; passive flow survives and commands persist",()=>{
 const {D,ctx}=page();D.setShip({id:"fan-hull"});
 D.setEquipment("life",false);D.setEquipment("pump",false);D.setBulkhead(0,false);D.setBulkhead(1,false);
 assert.equal(D.setDuctFan(9,1),false);assert.equal(D.setDuctFan(0,.5),false);
 D.setDuct(0,true);D.setDuctFan(0,1);D.part("engine").condition=0;
 assert.equal(D.ductFanPower(0),0);D.ship().rooms[0].air=.7;D.step(.5,"space");
 assert.ok(D.ship().ducts[0].flow<0,"unpowered fan permits passive exchange");
 D.part("engine").condition=100;assert.equal(D.ductFanPower(0),1);
 D.ship().rooms[1].water=.7;assert.equal(D.ductFanPower(0),0);
 D.ship().rooms[1].water=0;D.setDuct(0,false);assert.equal(D.ductFanPower(0),0);
 D.step(.1,"space");assert.equal(D.ship().ducts[0].flow,0);
 D.setDuct(0,true);D.save();vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);
 const R=ctx.BCMShipDamage;assert.equal(R.ship().ducts[0].fan,1);assert.equal(R.ship().ducts[0].flow,0);
 R.setShip({id:"other-fan-hull"});assert.equal(R.ship().ducts[0].fan,0);
 R.setShip({id:"fan-hull"});assert.equal(R.ship().ducts[0].fan,1);
});

test("filter cartridge pauses when all vents are shut and resumes through the selected open vent",()=>{const {D}=page();D.setShip({id:"filter-valves"});D.setBulkhead(0,false);D.setBulkhead(1,false);for(let i=0;i<3;i++){D.setVent(i,false);D.setRoomGas(i,"CO2",.08);}assert.equal(D.installFilter(),true);assert.equal(D.filterOperating(),false);D.step(1,"space");assert.equal(D.filterRemaining(),60);const before=D.gasAt(1).inventory.CO2;D.setVent(1,true);assert.equal(D.filterOperating(),true);D.step(1,"space");assert.ok(Math.abs(D.filterRemaining()-59)<1e-9);assert.ok(D.gasAt(1).inventory.CO2<before);assert.ok(Math.abs(D.gasAt(0).inventory.CO2-.08)<1e-8);D.setVent(1,false);D.step(1,"space");assert.ok(Math.abs(D.filterRemaining()-59)<1e-9);});

function ductFilterFixture(D,check){
 D.setShip({id:"filter-duct-fixture"});D.setEquipment("life",false);D.setEquipment("pump",false);
 D.setBulkhead(0,false);D.setBulkhead(1,false);D.setDuct(0,true);D.setDuctFan(0,1);
 D.setRoomGas(0,"CO2",.10);D.setRoomGas(0,"CO",.025);D.setRoomGas(0,"CH4",.12);D.setRoomGas(0,"H2",.03);
 const inventory=k=>D.ship().rooms.reduce((n,r,i)=>n+(r.x1-r.x0)*D.gasAt(i).inventory[k],0);
 const before=Object.fromEntries(Object.keys(D.GAS_MASS).map(k=>[k,inventory(k)]));
 check(D.setDuctFilter?.(0,true)===true,"selective filter installed in flow path");
 check(D.ductFilterStatus(0).operating,"powered filter active");
 D.step(.5,"space");let f=D.ductFilterStatus(0);
 check(f.captured.CO2>0&&f.captured.CO>0&&f.captured.CH4>0,"three contaminants trapped");
 for(const k of Object.keys(before))check(Math.abs(before[k]-inventory(k)-(f.captured[k]||0))<1e-8,"conserved including sorbent "+k);
 D.setDuctFan(0,-1);D.step(1,"space");
 check(D.ductFilterStatus(0).load>=f.load,"reverse flow cannot unload sorbent");
 D.part("engine").condition=0;f=D.ductFilterStatus(0);D.step(1,"space");
 check(!D.ductFilterStatus(0).operating&&D.ductFilterStatus(0).load===f.load,"unpowered bypass no capture");
 D.part("engine").condition=100;D.setDuct(0,false);D.step(1,"space");
 check(D.ductFilterStatus(0).load===f.load,"closed duct no capture");
 D.setDuct(0,true);D.setDuctFan(0,1);D.setRoomGas(0,"CH4",2);
 for(let i=0;i<60;i++)D.step(.5,"space");
 f=D.ductFilterStatus(0);check(f.remaining<1e-9&&!f.operating&&f.load<=f.capacity+1e-10,"finite saturated cartridge");
 check(D.ductFilterStatus(1).load===0,"independent duct");
 D.save();return f;
}
test("selective duct sorbent conserves captured gas, saturates, bypasses without power and persists",()=>{const {D,ctx}=page();const f=ductFilterFixture(D,(v,m)=>assert.ok(v,m));vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"),ctx);const R=ctx.BCMShipDamage;R.setShip({id:"filter-duct-fixture"});assert.ok(Math.abs(R.ductFilterStatus(0).load-f.load)<1e-9);R.setShip({id:"other-sorbent-hull"});assert.equal(R.ductFilterStatus(0).load,0);});

 test("H/O: recovered water conserves volume-weighted H2O across different compartments and power loss",()=>{
 const {D}=page();D.setShip({id:"condense"});
 for(let i=0;i<3;i++){assert.equal(D.waterVapor(i),0);assert.equal(D.condenseWater(i),false);}
 assert.equal(D.evaporateWater(0,.25),true);assert.equal(D.evaporateWater(0,.75),true);assert.equal(D.evaporateWater(2,2),true);
 const other=D.gasAt(1).inventory.H2O;D.part("engine").condition=0;assert.equal(D.condenseWater(0),false);assert.ok(Math.abs(D.waterVapor(0)-1)<1e-9);
 D.part("engine").condition=100;assert.equal(D.condenseWater(0),true);assert.equal(D.condenseWater(0),false);
 assert.equal(D.condenseWater(2),true);assert.ok(Math.abs(D.waterVapor(2)-1)<1e-9);assert.equal(D.gasAt(1).inventory.H2O,other);
 D.step(2,"space");assert.ok(Math.abs([0,1,2].reduce((n,i)=>n+D.waterVapor(i),0)-1)<1e-8,"sealed ventilation must not destroy humidity");
 });

test("a save where every Crew is down starts a whole ship with a living crew (owner 19.12 live dead end)", () => {
  const dead = { reserveMs: 0, hpMilli: 0 };
  const save = { version: 1, shipId: "", rooms: [{ id: "nose", air: 0 }, { id: "hold", air: 0 }, { id: "stern", air: 0 }],
    crewSurvival: { pilot: dead, navigator: dead, rig: dead } };
  const store = new Map([["bcm-ship-damage-v1", JSON.stringify(save)]]);
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"), ctx);
  const D = ctx.BCMShipDamage;
  assert.equal(D.crewSurvival("pilot").incapacitated, false);
  assert.ok(D.ship().rooms.every((r) => r.air > 0.9), "the refitted ship holds air");
  // One survivor keeps the save: a rescue is still possible.
  const one = { ...save, crewSurvival: { pilot: dead, navigator: { reserveMs: 30000, hpMilli: 40000 } } };
  store.set("bcm-ship-damage-v1", JSON.stringify(one));
  const ctx2 = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise, localStorage: ctx.localStorage });
  ctx2.window = ctx2;
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"), ctx2);
  assert.equal(ctx2.BCMShipDamage.crewSurvival("pilot").incapacitated, true);
});
