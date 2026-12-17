import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
context.window = context;
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/calico-deck-core.js", import.meta.url), "utf8"), context);
const deck = context.BCMCalicoDeckCore;
const serialize = (value) => JSON.parse(JSON.stringify(value));

test("Calico Evac requires power, storage and a crew assignment before preparation", () => {
  const empty = deck.createState();
  assert.deepEqual(serialize(deck.readiness(empty)), {
    ready: false, missing: ["power", "storage", "crew"], poweredCells: []
  });
  assert.equal(deck.prepare(empty), empty);

  const powered = deck.place(empty, "r1c2", "power");
  const stocked = deck.place(powered, "r2c2", "storage");
  assert.equal(deck.prepare(stocked), stocked);
  assert.equal(deck.assignCrew(stocked, "r2c2"), stocked);
  const crewed = deck.assignCrew(stocked, "r1c2");
  const prepared = deck.prepare(crewed);
  assert.deepEqual(serialize(deck.readiness(crewed)), {
    ready: true, missing: [], poweredCells: ["r1c2", "r2c2"]
  });
  assert.equal(crewed.prepared, false);
  assert.equal(prepared.prepared, true);
  assert.equal(deck.prepare(prepared), prepared);
  assert.deepEqual(serialize(empty.layout), {});
});

test("only empty deck bays accept unique modules, and changing the fitted deck invalidates preparation", () => {
  const empty = deck.createState();
  assert.equal(deck.place(empty, "r0c2", "power"), empty);
  assert.equal(deck.place(empty, "r0c0", "power"), empty);
  assert.equal(deck.place(empty, "r2c1", "invalid"), empty);
  const powered = deck.place(empty, "r2c1", "power");
  assert.equal(deck.place(powered, "r2c2", "power"), powered);
  assert.equal(deck.place(powered, "r2c1", "storage"), powered);

  const fitted = deck.place(powered, "r2c2", "storage");
  const ready = deck.prepare(deck.assignCrew(fitted, "r2c1"));
  const disarmed = deck.assignCrew(ready, null);
  assert.equal(disarmed.prepared, false);
  assert.equal(disarmed.crewCell, null);

  const removed = deck.place(ready, "r2c1", null);
  assert.equal(removed.crewCell, null);
  assert.equal(removed.prepared, false);
  assert.deepEqual(serialize(removed.layout), { r2c2: "storage" });
  assert.equal(ready.crewCell, "r2c1");
  assert.equal(ready.prepared, true);
  assert.ok(Object.isFrozen(removed.layout));
});

test("four camera headings change visual cells while preserving fit and readiness", () => {
  const prepared = deck.normalizeState({
    layout: { r1c1: "power", r2c1: "storage" }, crewCell: "r1c1", prepared: true
  });
  const bridge = deck.CELLS.find((cell) => cell.kind === "bridge");
  assert.deepEqual([0, 1, 2, 3].map((rotation) => serialize(deck.viewPosition(bridge, rotation))), [
    { row: 0, col: 2 }, { row: 2, col: 4 }, { row: 4, col: 2 }, { row: 2, col: 0 }
  ]);
  const changed = deck.rotate(prepared, -1);
  assert.equal(changed.rotation, 3);
  assert.equal(changed.layout, prepared.layout);
  assert.equal(changed.prepared, true);
  assert.equal(deck.rotate(changed, 5).rotation, 0);
  assert.deepEqual(serialize(deck.normalizeState(serialize(changed))), serialize(changed));
});

test("restoring a partial or malformed save retains the first valid modules and rejects unearned readiness", () => {
  const result = deck.normalizeState({
    layout: { r0c0: "storage", r0c2: "storage", r2c0: "power", r1c3: "power", r2c2: "storage", r2c3: "unknown" },
    crewCell: "r2c0", rotation: -5, prepared: true
  });
  assert.deepEqual(serialize(result), {
    layout: { r1c3: "power", r2c2: "storage" }, crewCell: null, rotation: 3, prepared: false
  });
  assert.deepEqual(serialize(deck.normalizeState({ layout: ["power"], rotation: "2", prepared: true })), {
    layout: {}, crewCell: null, rotation: 0, prepared: false
  });
  assert.deepEqual(serialize(deck.normalizeState(null)), serialize(deck.createState()));
});

test("orthogonally connected relays power distant cargo and a broken link cancels readiness", () => {
  const offline = deck.normalizeState({
    layout: { r1c1: "power", r2c1: "relay", r3c2: "storage" }
  });
  assert.deepEqual(serialize(deck.readiness(offline).poweredCells), []);

  const disconnected = deck.assignCrew(offline, "r1c1");
  assert.deepEqual(serialize(deck.readiness(disconnected)), {
    ready: false, missing: ["connection"], poweredCells: ["r1c1", "r2c1"]
  });
  assert.equal(deck.prepare(disconnected), disconnected);

  const connected = deck.place(disconnected, "r3c1", "relay");
  assert.deepEqual(serialize(deck.readiness(connected)), {
    ready: true, missing: [], poweredCells: ["r1c1", "r2c1", "r3c1", "r3c2"]
  });
  const prepared = deck.prepare(connected);
  assert.equal(prepared.prepared, true);

  const broken = deck.place(prepared, "r2c1", null);
  assert.equal(broken.prepared, false);
  assert.deepEqual(serialize(deck.readiness(broken)), {
    ready: false, missing: ["connection"], poweredCells: ["r1c1"]
  });
  assert.equal(broken.layout.r3c1, "relay");
  assert.equal(prepared.layout.r2c1, "relay");
});

test("terminal storage does not pass power and relays are limited to two", () => {
  const state = deck.normalizeState({
    layout: { r1c1: "power", r1c2: "storage", r1c3: "relay", r2c3: "relay", r3c3: "relay" },
    crewCell: "r1c1"
  });
  assert.deepEqual(serialize(deck.readiness(state).poweredCells), ["r1c1", "r1c2"]);
  assert.deepEqual(serialize(state.layout), {
    r1c1: "power", r1c2: "storage", r1c3: "relay", r2c3: "relay"
  });
  assert.equal(deck.place(state, "r3c3", "relay"), state);
  assert.equal(deck.place(deck.place(state, "r1c3", null), "r3c3", "relay").layout.r3c3, "relay");
});

test("a previously prepared disconnected layout keeps its fittings and view", () => {
  const state = deck.normalizeState({
    layout: { r1c2: "power", r2c1: "storage" }, crewCell: "r1c2", rotation: 3, prepared: true
  });
  assert.deepEqual(serialize(state), {
    layout: { r1c2: "power", r2c1: "storage" }, crewCell: "r1c2", rotation: 3, prepared: false
  });
  assert.deepEqual(serialize(deck.readiness(state).missing), ["connection"]);
});

test("R1: measured hull widens rooms without changing saved cell addresses or doors",()=>{
 const base=deck.WALK_CELLS,fit={originX:0,originZ:0,cellX:1,cellZ:1};
 const sample=z=>Math.abs(z+7)<.6?{minX:-4.8,maxX:4.8}:{minX:-6,maxX:6};
 const expanded=deck.configureDeckSection(fit,sample);
 try{
  assert.ok(expanded.length>base.length);
  for(const c of base)assert.equal(deck.walkCell(c.x,c.y),c);
  assert.equal(deck.walkCell(1,2).room,"bridge");
  assert.equal(deck.walkCell(0,2),null,"narrow row excludes outer cell");
  assert.equal(deck.walkCell(0,5).room,"medbay");
  assert.equal(deck.walkCell(4,5),null,"corridor wall is not an extra door");
  assert.ok(deck.walkPath(deck.walkCell(1,2),deck.walkCell(5,16)));
  assert.equal(deck.configureDeckSection(fit,sample),expanded,"reopen keeps identities");
  for(const c of expanded.filter(c=>!base.includes(c))){
   const q=deck.deckCellBounds(fit,c);
   for(let k=0;k<=4;k++){const s=sample(q.minZ+(q.maxZ-q.minZ)*k/4);assert.ok(q.minX>=s.minX&&q.maxX<=s.maxX);}
  }
 }finally{deck.configureDeckSection(null,null);}
 assert.equal(deck.WALK_CELLS,base);
});

test("R1 refined longitudinal rows preserve old world centres, compartment topology, doors and save payload",()=>{
 const fit={originX:0,originZ:0,cellX:1,cellZ:2.7},sample=()=>({minX:-6,maxX:6}),base=deck.sectionRoomCells(fit,sample);
 const refined=deck.refineDeckFit(fit);assert.ok(Math.abs(refined.cellZ/refined.cellX-1)<.15);
 try{
  deck.configureDeckSection(refined,sample);
  assert.ok(deck.WALK_CELLS.length>base.length*2.5);
  for(const c of base){
   const next=deck.walkCell(c.x,c.y*3);assert.ok(next);assert.equal(next.room,c.room);assert.equal(next.door,c.door);
   const a=deck.deckCellBounds(fit,c),b=deck.deckCellBounds(refined,next);
   assert.ok(Math.abs((a.minZ+a.maxZ)-(b.minZ+b.maxZ))<1e-9);
  }
  assert.equal(deck.walkCell(4,20),null);assert.ok(deck.walkCell(4,21).door);assert.equal(deck.walkCell(4,22),null);
  for(const room of ["bridge","medbay","turret","power","workshop","cargo"])assert.ok(deck.walkPath(deck.roomCell("bridge"),deck.roomCell(room)));
  const old={items:[{id:"ore",type:"ore",quantity:7,cell:{x:4,y:17},carriedBy:null},{id:"held",type:"food",quantity:3,cell:null,carriedBy:"pilot"}],sites:[{id:"build:bunk:4,1",type:"bunk",cell:{x:4,y:1},cells:[{x:4,y:1},{x:4,y:2}],status:"built",progress:6,harvestCount:2,crop:null}]};
  const next=deck.migratePhysicalDeck(old);assert.equal(next.rowScale,3);assert.equal(next.items[0].cell.y,51);assert.equal(next.items[0].quantity,7);assert.equal(JSON.stringify(next.items[1]),JSON.stringify(old.items[1]));
  assert.equal(next.sites[0].id,"build:bunk:4,3");assert.equal(next.sites[0].cells[1].y,4);assert.equal(next.sites[0].progress,6);assert.equal(next.sites[0].harvestCount,2);
  assert.equal(old.items[0].cell.y,17);assert.equal(deck.migratePhysicalDeck(next).items,next.items);
 }finally{deck.configureDeckSection(null,null);}
});
