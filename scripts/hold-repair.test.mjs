// Owner 30.11.2026: "раз у нас появляется урон, следовало бы проработать игру в трюме, чтобы его вычинивать" (D-144),
// then the same day: the hold game is weak, make a proper damage and repair mechanic (IDEA-045, ship-damage-core.js).
// The hold's compartment contract (BCMHullRepairState) is now a view of the ship core: the Warp and the asteroid
// that still hit compartments land on the ship's plates, the race's hits go into the ship, and a race starts with
// the ship's hull, dents showing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const sim = await import(new URL("mini-sim/first-planet/src/game/sim.ts", ROOT).href);
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

/** The page: the ship core, then the hold's contract on top of it (no DOM needed until the hold opens). */
function page() {
  const store = new Map();
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/hull-dive.js"), ctx);
  globalThis.BCMShipDamage = ctx.BCMShipDamage;
  return { D: ctx.BCMShipDamage, hold: ctx.BCMHullRepairState };
}
const plate = (D, id) => D.ship().parts.find((p) => p.id === id);

test("a Warp or asteroid hit on a compartment lands on that compartment's plates", () => {
  const { D, hold } = page();
  hold.triggerExternalImpact(1, 60);
  assert.ok(plate(D, "nose-low").condition < 100 || plate(D, "nose-high").condition < 100, "a compartment hit missed the ship");
  assert.ok(hold.compartments[0].integrity < 100, "the compartment view does not follow the ship");
  assert.equal(hold.compartments[2].integrity, 100);
  delete globalThis.BCMShipDamage;
});

test("a ram on the nose in the race damages the ship's nose, not its stern", () => {
  const { D } = page();
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "first", 1, "derby");
  race.go = 0;
  for (const k of ["boxes", "traps", "mobs", "slicks", "blocks", "ramps"]) race[k] = [];
  const you = race.cars[0], B = race.cars[1];
  B.x = you.x - Math.sin(you.yaw) * 2.4; B.z = you.z - Math.cos(you.yaw) * 2.4; B.yaw = you.yaw + Math.PI;
  you.speed = 4; B.speed = 30; you.ramCd = B.ramCd = 0;
  for (let i = 0; i < 30 && !you.impacts.length; i += 1) race.step(1 / 60, IDLE, true);
  assert.ok(you.impacts.length >= 1, "the ram did not land");
  const nose = Math.min(plate(D, "nose-low").condition, plate(D, "nose-high").condition);
  assert.ok(nose < 100, "a hit on the nose left the ship's nose whole");
  assert.equal(plate(D, "stern-low").condition, 100);
  assert.equal(plate(D, "stern-high").condition, 100);
  delete globalThis.BCMShipDamage;
});

test("the next race starts with the ship's hull, the dents already there", () => {
  const { D } = page();
  plate(D, "nose-low").condition = 40;
  globalThis.localStorage.clear();
  const you = sim.createRace(7, "first", 1, "laps").cars[0];
  assert.ok(Math.abs(you.hull - 90) < 1, `the race starts with hull ${you.hull}, the ship says 90`);
  assert.ok(you.impacts.length >= 1 && you.impacts[0].z < 0, "the nose damage shows no dent");
  delete globalThis.BCMShipDamage;
});


function checkRepairWorkers(src) {
 const start=src.indexOf("      const mending = [];"),end=src.indexOf("      const activities=",start);
 const run=new Function("players","inputs","helmOwner","postOf","D","repairTargets","notifyStatus","say","dt","pointerInteraction","emergencyWorkers","towing","const toolboxNear=()=>false,TOOLBOX_SPEED=1.5;"+src.slice(start,end)+";return mending.map(m=>m.part.id)");
 const parts=[{id:"a",condition:50},{id:"b",condition:50}],p={x:0,y:0};
 const D={part:id=>parts.find(p=>p.id===id),partAt:()=>parts[0],canReach:p=>!!p,repair:()=>({stage:"fixing"})};
 const result=run([p],[{repair:true}],-1,()=>null,D,[null],()=>{},x=>x,.1,{action:"repair",partId:"b",playerIndex:0},new Set(),new Set());
 const independent=run([p,p],[{repair:true},{repair:false}],-1,()=>null,D,[null,null],()=>{},x=>x,.1,{action:"repair",partId:"b",playerIndex:1},new Set(),new Set());
 return [result.join(","),independent.join(",")];
}
test("One Crew cannot repair two different parts in the same frame",()=>{assert.deepEqual(checkRepairWorkers(readFileSync(new URL("../mini-sim/assets/js/hull-dive.js",import.meta.url),"utf8")),["a","a,b"]);});
