// Owner 30.11.2026: "Да, город" — the derby arena on Fable becomes a ruined city (Carmageddon genre only): houses and
// ruins wall both edges of the arena with alleys between them, city blocks in the middle split the road in two,
// arches span the road (their columns stand solid). Models: the repository's mesh library.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const sim = await import(SRC + "game/sim.ts");
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };
// 30.11.2026: Fable races on its planet map, its towns beside the roads; the city lining the lap is the derby arena of
// the planets that keep the lap (Twinsun here).
const derby = () => { globalThis.localStorage.clear(); const r = sim.createRace(7, "first", 1, "derby"); r.go = 0; return r; };

test("the derby arena is a city: houses along both edges, blocks in the middle, arches over the road", () => {
  const r = derby();
  const houses = r.blocks.filter((b) => b.kind === "house");
  const edge = houses.filter((b) => Math.abs(b.lat) > r.track.halfWidth - 1);
  assert.ok(edge.filter((b) => b.lat > 0).length >= 10 && edge.filter((b) => b.lat < 0).length >= 10, "the edges are not lined with houses");
  const islands = houses.filter((b) => Math.abs(b.lat) < 3);
  assert.ok(islands.length >= 2, `${islands.length} city blocks in the middle of the road`);
  assert.ok((r.arches || []).length >= 2, "no arches over the road");
  for (const a of r.arches) assert.ok(r.blocks.some((b) => b.kind === "column" && Math.abs(b.s - a.s) < 1), "an arch without its columns");
  for (const b of houses) assert.ok(existsSync(new URL("mini-sim/first-planet/mesh/library/" + b.model, ROOT)), `${b.model} is not in the library`);
  const laps = sim.createRace(7, "first", 1, "laps");
  assert.equal(laps.blocks.length, 0, "a laps race got a city");
});

test("a city block in the middle stands solid; the rivals take the road round it", () => {
  const r = derby();
  const isle = r.blocks.find((b) => b.kind === "house" && Math.abs(b.lat) < 3);
  for (let i = 0; i < 60 * 40; i += 1) {
    r.step(1 / 60, IDLE, true);
    for (const c of r.cars.slice(1)) {
      const d = Math.hypot(c.x - isle.x, c.z - isle.z);
      assert.ok(d >= isle.r + 1.1, `${c.name} drove ${d.toFixed(1)} m from the middle of a block of ${isle.r.toFixed(1)} m`);
    }
  }
});

test("the race world draws the houses from the library and the arches over the road", () => {
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  assert.match(world, /libraryUrl\(b\.model\)/, "the houses are not the library's models");
  assert.match(world, /race\.arches/, "the arches are not drawn");
});
