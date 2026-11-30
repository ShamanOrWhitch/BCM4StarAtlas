// Owner 30.11.2026 (live): "кораблик в гонках слишком слабый, а у ПК-персонажей слишком силён или даже неуязвим"
// (his screenshot: a race starting at "Корпус 0 · Двигатель 5" after hits in space carried over from the ship core).
// Carmageddon as a genre only: the rivals are dangerous but the player can wreck them, and a race never starts with a
// dead ship.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const sim = await import(new URL("mini-sim/first-planet/src/game/sim.ts", ROOT).href);
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

function stage(seed = 11) {
  globalThis.localStorage.clear();
  const race = sim.createRace(seed, "first", 1, "derby");
  race.go = 0;
  for (const k of ["boxes", "traps", "mobs", "slicks", "blocks", "ramps"]) race[k] = [];
  return race;
}

test("a race never starts with a dead ship: hull and engine at least half, the damage still carried", () => {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  ctx.window = ctx;
  vm.runInContext(readFileSync(new URL("mini-sim/assets/js/ship-damage-core.js", ROOT), "utf8"), ctx);
  const D = ctx.BCMShipDamage;
  for (const p of D.ship().parts) p.condition = p.kind === "plate" ? 5 : 5;
  globalThis.BCMShipDamage = D;
  const you = stage().cars[0];
  delete globalThis.BCMShipDamage;
  assert.ok(you.hull >= 50, `the race starts with hull ${you.hull}`);
  assert.ok(you.engine >= 50, `the race starts with engine ${you.engine}`);
  assert.ok(you.impacts.length > 0, "the ship's damage no longer shows");
});

test("the player can wreck a rival by ramming it a few times", () => {
  const race = stage();
  const you = race.cars[0], r = race.cars[1];
  let rams = 0;
  for (let n = 0; n < 6 && !r.wrecked; n += 1) {
    r.x = you.x - Math.sin(you.yaw) * 2.6; r.z = you.z - Math.cos(you.yaw) * 2.6; r.yaw = you.yaw; r.speed = 2;
    you.speed = 26; you.ramCd = r.ramCd = 0; r.aiBack = 5;
    const before = r.hull;
    for (let i = 0; i < 20 && r.hull === before; i += 1) race.step(1 / 60, { ...IDLE, throttle: 1 }, true);
    if (r.hull < before) rams += 1;
  }
  assert.ok(r.wrecked, `four or five head-on rams at speed left the rival at ${r.hull.toFixed(0)}`);
  assert.ok(rams <= 5, `it took ${rams} rams`);
});

test("standing still for 20 s in a level 1 derby the player is hurt, not wrecked", () => {
  const race = stage();
  for (let i = 0; i < 60 * 20; i += 1) { race.step(1 / 60, IDLE, true); }
  const you = race.cars[0];
  assert.ok(!you.wrecked && you.hull > 25, `20 s of waiting left the player at hull ${you.hull.toFixed(0)}${you.wrecked ? " (wrecked)" : ""}`);
});
