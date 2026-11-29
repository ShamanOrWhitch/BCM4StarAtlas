// Owner 29.11.2026: "Раса Phunaab — все ростом примерно по пояс или по колено человеку".
// The 3D Crew on the planets is fitted to characterHeight(species): every Punaab
// (High, Profound, plain) stands about at a human's waist, not as tall as a human.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./lib/first-planet-sim.mjs";

const ships = await import(new URL("../mini-sim/first-planet/src/game/ships.ts", import.meta.url).href);

test("every Punaab stands about at a human's waist on the planets", () => {
  const human = ships.characterHeight("Human");
  for (const species of ["High Punaab", "Profound Punaab", "Punaab", "high", "profound"]) {
    const h = ships.characterHeight(species);
    assert.ok(h <= human * 0.6 && h >= human * 0.28, `${species} is ${h} m next to a ${human} m human`);
  }
  assert.ok(ships.characterHeight("Sogmian") > human, "Sogmian stays taller than a human");
});
