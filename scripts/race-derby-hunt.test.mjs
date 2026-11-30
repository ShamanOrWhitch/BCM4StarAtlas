// Owner 30.11.2026 (live 0.16.65): "поведение ИИ слабо, совсем не похоже, что было в Кармагеддоне, другие запросто
// поломали мне двигатель и просто улетели по кругу". In the derby a rival only went for a car a little ahead of it on
// the road and then raced on. Carmageddon as a genre only: rivals hunt the player wherever the player is — behind
// them too, turning round on the road for it — hit, back off, and come again.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const sim = await import(SRC + "game/sim.ts");
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

function stage(planet) {
  globalThis.localStorage.clear();
  const race = sim.createRace(11, planet, 1, "derby");
  race.go = 0;
  race.boxes = [];
  race.traps = [];
  race.mobs = [];
  race.slicks = [];
  race.blocks = [];
  race.ramps = [];
  const L = race.track.length;
  const S = race.track.samples;
  const put = (car, s) => {
    const k = Math.floor((((s % L) + L) % L) / L * S.length) % S.length, p = S[k];
    car.x = p.x; car.z = p.z; car.s = p.s; car.hint = k; car.lat = 0; car.speed = 0;
    car.yaw = Math.atan2(-p.tx, -p.tz);
  };
  const you = race.cars[0];
  put(you, 400);
  // One hunter 70 m AHEAD of the player (the player is behind it), the rest half a lap away.
  put(race.cars[1], 470);
  for (let i = 2; i < race.cars.length; i += 1) put(race.cars[i], 400 + L / 2 + i * 30);
  for (const c of race.cars) c.hull = 1000;
  return { race, you, hunter: race.cars[1] };
}

for (const planet of ["first", "fable"]) {
  test(`${planet}: a derby rival turns round and rams a player who is behind it, then comes again`, () => {
    const { race, you } = stage(planet);
    let closest = Infinity;
    for (let i = 0; i < 60 * 14; i += 1) {
      race.step(1 / 60, IDLE, true);
      const h = race.cars[1];
      closest = Math.min(closest, Math.hypot(h.x - you.x, h.z - you.z));
      you.speed = 0;
    }
    const hits = (you.impacts || []).length;
    assert.ok(closest < 5, `the rival never came for the player behind it: closest ${closest.toFixed(1)} m`);
    assert.ok(hits >= 2, `the player was rammed ${hits} time(s) in 14 s: the rival hit once and raced on`);
  });
}
