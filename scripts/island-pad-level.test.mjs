// 26.12.2026: on Opus the landing pad was half buried, its edge up to 1.8 m under the sand
// (Pearce 1.05 m, Twinsun 0.9 m, Akenat 0.56 m). The ground must stay under the slab everywhere.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const ISLAND = "../mini-sim/first-planet/src/game/island/";
const terrain = await import(ISLAND + "terrain.ts");
const { applyLayout } = await import(ISLAND + "layout.ts");
const { planetLook } = await import(ISLAND + "planet.ts");

for (const planet of ["first", "akenat", "fable", "opus", "pearce", "ioki"]) {
  test(`${planet}: no ground above the landing pad, and a walkable slope around it`, () => {
    terrain.setRelief(planetLook(planet).relief);
    applyLayout(planet);
    const { x, z } = terrain.PAD;
    const top = terrain.groundY(x, z) + 0.05;
    let steepest = 0;
    for (let i = 0; i < 72; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)];
      // surfaceY is the drawn triangle, not only the height formula.
      for (let r = 0; r <= 6.6; r += 0.6) {
        const y = terrain.surfaceY(x + c * r, z + s * r);
        assert.ok(y < top, `ground ${(y - top).toFixed(2)} m above the slab at ${r.toFixed(1)} m`);
        assert.ok(y > top - 0.3, `the slab hangs ${(top - y).toFixed(2)} m over the ground at ${r.toFixed(1)} m`);
      }
      for (let r = 7; r < 15; r += 0.5) {
        const rise = terrain.groundY(x + c * (r + 0.5), z + s * (r + 0.5)) - terrain.groundY(x + c * r, z + s * r);
        steepest = Math.max(steepest, Math.abs(rise) / 0.5);
      }
    }
    assert.ok(steepest < 1.2, `the apron is a wall: slope ${steepest.toFixed(2)}`);
  });
}
