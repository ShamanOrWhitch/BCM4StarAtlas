// Owner 29.11.2026: "я хочу на одной из планет гонки в стиле Carpocalypse2 на наших моделях кораблей" — Fable
// (IDEA-044; Carmageddon 2 genre only, no code or data from the fan port). And the owner's 20.11.2026 order (WORK
// LOCK #143): one race-mode choice for every planet. Derby: cars ram each other, a wrecked car stays as its wreck,
// a countdown that hits extend; win by the laps, by wrecking everyone, or lose when wrecked or out of time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const sim = await import(SRC + "game/sim.ts");
const modes = await import(SRC + "game/race-modes.ts");
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

test("Fable races the derby by default; every mode can be chosen on every planet", () => {
  globalThis.localStorage.clear();
  assert.equal(modes.raceModeFor("fable").kind, "derby", "Fable's race is not the ramming derby");
  assert.deepEqual([...modes.RACE_KINDS].sort(), ["derby", "elimination", "laps", "slalom"]);
  for (const planet of ["first", "fable", "opus", "pearce"]) {
    for (const kind of modes.RACE_KINDS) assert.equal(modes.raceModeFor(planet, 1, kind).kind, kind, `${planet} cannot race ${kind}`);
  }
  assert.equal(modes.raceModeFor("opus").kind, "elimination");
  assert.equal(modes.raceModeFor("first").kind, "laps");
  assert.equal(sim.createRace(7, "first", 1, "slalom").mode.kind, "slalom", "the chosen mode does not reach the race");
});

/** Put car b 2 m in front of car a on the road, a faster, and step until they touch. */
function ram(race, a, b) {
  const A = race.cars[a], B = race.cars[b];
  B.x = A.x - Math.sin(A.yaw) * 2.2; B.z = A.z - Math.cos(A.yaw) * 2.2; B.yaw = A.yaw;
  A.speed = 30; B.speed = 4;
  A.ramCd = B.ramCd = 0; // each ram here is a separate meeting (the half-second between hits is the rule)
  race.go = 0;
  race.step(1 / 60, IDLE, true);
}

test("ramming hurts the one rammed far more than the one ramming", () => {
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "fable", 1);
  race.go = 0;
  const before = race.cars.map((c) => c.hull);
  ram(race, 0, 1);
  const hitter = before[0] - race.cars[0].hull, hit = before[1] - race.cars[1].hull;
  assert.ok(hit > 10, `the rammed car lost only ${hit.toFixed(1)}`);
  assert.ok(hitter < hit * 0.5, `the rammer lost ${hitter.toFixed(1)} of the ${hit.toFixed(1)} it dealt`);
});

test("a wrecked car stays on the road as its wreck; wrecking all rivals wins; the clock runs down", () => {
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "fable", 1);
  race.go = 0;
  const t0 = race.hud().timeLeft;
  assert.ok(t0 > 30, `the derby has ${t0} s on the clock`);
  for (const i of [1, 2, 3]) {
    race.cars[i].hull = 5;
    ram(race, 0, i);
    assert.ok(race.cars[i].wrecked, `car ${i} is not wrecked`);
  }
  assert.equal(race.wrecks.length, 3, "wrecked cars left no wrecks");
  const hud = race.hud();
  assert.equal(hud.result, "wrecked", `the race ends as ${hud.result}`);
  assert.ok(hud.timeLeft > t0, "wrecking rivals did not add time");

  globalThis.localStorage.clear();
  const slow = sim.createRace(7, "fable", 1);
  slow.go = 0;
  // This check is about the clock alone: nobody can be wrecked (30.11.2026: in the city the rivals smash themselves
  // on the walls and on a player standing still long before the clock runs out).
  for (const c of slow.cars) c.hull = 1e6;
  for (let i = 0; i < 60 * (t0 + 5); i += 1) slow.step(1 / 60, IDLE, true);
  assert.equal(slow.hud().result, "timeout", "standing still never runs out of time");
});

test("other modes keep cars passing through each other (their physics unchanged)", () => {
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "first", 1);
  race.go = 0;
  const hull = race.cars[1].hull;
  ram(race, 0, 1);
  assert.equal(race.cars[1].hull, hull, "a laps race started to ram");
});

test("the race screen offers the mode choice and shows the derby clock and wrecks", () => {
  const screen = readFileSync(new URL("mini-sim/first-planet/src/components/shoal-race.tsx", ROOT), "utf8");
  assert.match(screen, /data-race-kind/, "no mode choice before the start");
  assert.match(screen, /timeLeft/, "no derby clock on screen");
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  assert.match(world, /wreckFile/, "a wrecked car is not drawn as its wreck");
});
