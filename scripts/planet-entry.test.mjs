// Owner 29.11.2026: "ну неужели нельзя вместо кольца для планеты сделать нормальный вход, прорисованную планету
// Twinsun как на скрине; вторая сторона пустая, только посередине храм посреди океана". The landing trigger of a
// planet sector stands on the planet itself, facing the ship (flying into its atmosphere lands), no ring; Twinsun is
// an ocean world with islands and a snowy mountain belt, its far side open sea with one temple island.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../mini-sim/assets/js/sector-look.js", import.meta.url), "utf8");

test("a planet sector has no landing ring: the way in is the planet's own surface, facing the ship", () => {
  assert.doesNotMatch(src, /TorusGeometry\(6, 0\.35/, "the landing ring is still built");
  assert.match(src, /entryPoint\(/, "no entry point on the planet");
  // The entry point: on the line from the planet's centre to the ship, just above its surface.
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const at = ctx.BCMSectorLook.entryPoint({ x: 0, y: 0, z: -400 }, 60, { x: 0, y: 0, z: 0 });
  assert.ok(Math.abs(at.z - (-400 + 64)) < 0.01 && Math.abs(at.x) < 1e-9, `entry at ${JSON.stringify(at)}`);
});

test("Twinsun is an ocean world with islands and a mountain belt; its far side is open sea with one temple", () => {
  const ctx = { console, document: null };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const t = ctx.BCMSectorLook.lookFor("first");
  assert.equal(t.surface.kind, "twinsun");
  assert.ok(/^#1|^#0|^#2[0-4]/i.test(t.surface.base) && parseInt(t.surface.base.slice(5, 7), 16) > parseInt(t.surface.base.slice(1, 3), 16), `Twinsun's base ${t.surface.base} is not ocean blue`);
  assert.match(src, /temple/i, "no temple on Twinsun's far side");
  assert.equal(t.suns, "poles");
});
