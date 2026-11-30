// Owner 30.11.2026: "раз у нас появляется урон, следовало бы проработать игру в трюме, чтобы его вычинивать" (and
// "Ремонт в трюме" as the next step). The race damages the ship; the damage stays in the ship's hold as broken
// compartments (nose, middle, stern — where the hit landed); the next race starts with that hull, dents showing;
// in the hold the crew mends it from inside: hold repair at the hole until it is patched, then weld the compartment
// back to 100%.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const sim = await import(new URL("mini-sim/first-planet/src/game/sim.ts", ROOT).href);
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

/** The page's hold contract, as hull-dive.js sets it up (no DOM needed until the hold opens). */
function hold() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/hull-dive.js"), ctx);
  const state = ctx.BCMHullRepairState;
  for (const c of state.compartments) { c.integrity = 100; c.externalHole = false; }
  globalThis.BCMHullRepairState = state;
  return state;
}

function ramFromFront(race) {
  const you = race.cars[0], B = race.cars[1];
  B.x = you.x - Math.sin(you.yaw) * 2.4; B.z = you.z - Math.cos(you.yaw) * 2.4; B.yaw = you.yaw + Math.PI;
  you.speed = 4; B.speed = 30; you.ramCd = B.ramCd = 0;
  for (let i = 0; i < 30 && !you.impacts.length; i += 1) race.step(1 / 60, IDLE, true);
}

test("a hit in the race breaks the hold compartment where it landed", () => {
  const state = hold();
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "first", 1, "derby");
  race.go = 0;
  for (const k of ["boxes", "traps", "mobs", "slicks", "blocks", "ramps"]) race[k] = [];
  ramFromFront(race);
  assert.ok(race.cars[0].impacts.length >= 1, "the ram did not land");
  const [nose, middle, stern] = state.compartments.map((c) => c.integrity);
  assert.ok(nose < 100, `a hit on the nose left the nose compartment at ${nose}`);
  assert.equal(stern, 100, "a hit on the nose broke the stern");
  void middle;
  delete globalThis.BCMHullRepairState;
});

test("the next race starts with the hold's hull, the dents already there", () => {
  const state = hold();
  state.compartments[0].integrity = 40;
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "first", 1, "laps");
  const you = race.cars[0];
  assert.ok(Math.abs(you.hull - 80) < 1, `the race starts with hull ${you.hull}, the hold says 80`);
  assert.ok(you.impacts.length >= 1 && you.impacts[0].z < 0, "the nose damage from the hold shows no dent");
  assert.equal(race.cars[1].hull, 100, "a rival took the player's damage");
  delete globalThis.BCMHullRepairState;
});

test("in the hold the crew patches a hole from inside and welds the compartment back", () => {
  const state = hold();
  state.compartments[2].integrity = 0;
  state.compartments[2].externalHole = true;
  assert.equal(typeof state.mend, "function", "the hold has no way to mend a compartment from inside");
  for (let t = 0; t < 12; t += 0.1) state.mend(3, 0.1);
  assert.equal(state.compartments[2].externalHole, false, "12 s of repair at the hole did not patch it");
  for (let t = 0; t < 12; t += 0.1) state.mend(3, 0.1);
  assert.equal(state.compartments[2].integrity, 100, "welding does not bring the compartment back to 100%");
  globalThis.localStorage.clear();
  assert.equal(sim.createRace(7, "first", 1, "laps").cars[0].hull, 100, "the mended ship still races broken");
  delete globalThis.BCMHullRepairState;
});

test("the hold's own loop mends where the crew stands, not only the old centre seam", () => {
  const src = read("mini-sim/assets/js/hull-dive.js");
  const tick = src.slice(src.indexOf("function tick("), src.indexOf("window.BCMHullDive"));
  assert.match(tick, /repairState\.mend\(/, "holding repair in a broken compartment does nothing");
  assert.doesNotMatch(src, /patch it from outside first|сначала требуется наружная заплата/, "the hold still sends the crew outside for a hole");
});
