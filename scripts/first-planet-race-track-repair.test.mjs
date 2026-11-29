// 29.11.2026 (WORK LOCK #183): Dr Grok's race commits of 27.11 (a7cb6ee, ee640da, 621905d) left
// three red race tests and a camera crash. The seeded laps on Fable and Opus had hairpins of
// 2-3 m that no kart takes (18 control points aliased the second harmonic); the hazard colours
// were named `look` and hid the race camera's look vector, so `look.set` threw on every frame;
// rivals without a pit kept every hit and fell behind on the higher levels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const SRC = new URL("../mini-sim/first-planet/src/", import.meta.url);
const track = await import(new URL("game/track.ts", SRC).href);
const sim = await import(new URL("game/sim.ts", SRC).href);

test("every planet lap on every level bends no tighter than a kart can drive", () => {
  for (const planet of ["first", "fable", "opus", "pearce", undefined]) {
    for (const level of [1, 2, 3]) {
      for (const seed of [1, 7, 42, 991]) {
        const t = track.buildTrack(seed, planet, level);
        const worst = Math.max(...t.samples.map((s) => s.curvature));
        assert.ok(worst < 1 / 12, `${planet} level ${level} seed ${seed}: a bend of ${(1 / worst).toFixed(1)} m`);
      }
    }
  }
});

test("the race camera keeps its own look vector (no hazard tint named look)", () => {
  const world = readFileSync(new URL("game/world.ts", SRC), "utf8");
  const declared = world.match(/\b(?:const|let)\s+look\s*=/g) || [];
  assert.equal(declared.length, 1, `look is declared ${declared.length} times in world.ts`);
  assert.match(world, /look\s*=\s*new THREE\.Vector3\(\)/);
});

test("rivals steer round traps and mobs on their way, and patch up on the move", () => {
  globalThis.localStorage.clear();
  // The slalom on Fable (the derby rivals do not patch up: that is the point of a derby).
  const race = sim.createRace(7, "fable", 3, "slalom");
  const idle = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };
  let hits = 0;
  for (let i = 0; i < 20 * 60; i += 1) {
    const before = race.cars.map((c) => c.hit);
    race.step(1 / 60, idle, true);
    race.cars.forEach((c, k) => { if (k > 0 && c.hit && !before[k]) hits += 1; });
  }
  assert.ok(hits <= 6, `three rivals took ${hits} hits in 20 s on level 3`);
  for (const car of race.cars.slice(1)) assert.ok(car.hull > 80, `a rival is left at hull ${car.hull.toFixed(0)}`);
});
