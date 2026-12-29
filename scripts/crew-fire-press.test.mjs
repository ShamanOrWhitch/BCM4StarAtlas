// BUG-128: one press of the Crew laser is one shot, whatever the frame rate and the cooldown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
function core() {
  const context = vm.createContext({ console });
  context.window = context;
  for (const file of ["crew-rig.js", "crew-core.js"]) vm.runInContext(read("mini-sim/assets/js/" + file), context);
  return context.BCMCrewCore;
}
const fired = (player) => player.events.filter((event) => event.type === "beam-fired").length;
function run(C, player, seconds, input = {}, dt = 1 / 60) {
  let shots = 0;
  for (let t = 0; t < seconds; t += dt) { C.crewStepCombat(player, input, dt); shots += fired(player); }
  return shots;
}
function tap(C, player, dt = 1 / 60) { C.crewStepCombat(player, { fire: true, fireEdge: true }, dt); return fired(player); }

test("a key pressed and released between two frames is one shot", () => {
  const C = core(), controls = C.createCrewControls({ playerIndex: 0 });
  controls.key("KeyQ", true, false); controls.key("KeyQ", false, false);
  const first = controls.intent(), second = controls.intent();
  assert.deepEqual([first.fire, first.fireEdge, second.fire, second.fireEdge], [true, true, false, false]);
  controls.touch("fire", true); controls.touch("fire", false);
  assert.equal(controls.intent().fire, true, "the screen button too");
  controls.key("KeyQ", true, false); controls.clear();
  assert.equal(controls.intent().fire, false, "a lost focus drops the press");
});

test("a held key repeats the shot without new presses", () => {
  const C = core(), controls = C.createCrewControls({ playerIndex: 0 });
  controls.key("KeyQ", true, false); controls.intent(); controls.key("KeyQ", true, true);
  const held = controls.intent();
  assert.deepEqual([held.fire, held.fireEdge], [true, false]);
});

test("a press during the cooldown fires once when the weapon is ready, at 60 and at 5 frames a second", () => {
  for (const dt of [1 / 60, 1 / 5]) for (const type of ["pointer", "spectrum"]) {
    const C = core(), player = C.createCrewPlayer({ x: 2 });
    C.crewSetBeamWeapon(player, type, 1);
    assert.equal(tap(C, player, dt), 1);
    assert.equal(tap(C, player, dt), 0, "still cooling");
    assert.equal(run(C, player, 3, {}, dt), 1, type + " at " + dt);
  }
});

test("a press too early for a slow weapon is forgotten", () => {
  const C = core(), player = C.createCrewPlayer({ x: 2 });
  C.crewSetBeamWeapon(player, "pulse", 1); // 0.588 s
  tap(C, player); tap(C, player);
  assert.equal(run(C, player, 2), 0);
});

test("a hit, a dodge, a reload and a new weapon drop the waiting press", () => {
  const cases = {
    hit: (C, player) => C.crewReceiveHit(player, -2, 1, 1),
    dodge: (C, player) => C.crewStepCombat(player, { dodgeEdge: true }, 1 / 60),
    weapon: (C, player) => C.crewSetBeamWeapon(player, "spectrum", 1),
    reload: (C, player) => { C.crewBeamWeaponState(player).ammo = 3; C.crewStepCombat(player, { reloadEdge: true }, 1 / 60); }
  };
  for (const [name, act] of Object.entries(cases)) {
    const C = core(), player = C.createCrewPlayer({ x: 2 });
    tap(C, player); tap(C, player);
    act(C, player);
    assert.equal(run(C, player, 3), 0, name);
  }
});

test("a press during the hit pause is a shot after it", () => {
  const C = core(), player = C.createCrewPlayer({ x: 2 });
  player.hitstopRemaining = 0.05;
  assert.equal(tap(C, player), 0);
  assert.equal(run(C, player, 1), 1);
});
