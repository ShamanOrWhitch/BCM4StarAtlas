// BUG-123 (owner 26.12.2026): a click on the Galaxy map threw the page down to the game. The map says itself what is in a sector.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { LORE, PLACES, inside, sectorAt } from "./galaxy.ts";
import { SAGE_STARS } from "./sage-plane.ts";

test("every named sector, station, planet and star tells what it is; an empty one says so and shows the way", () => {
  assert.ok(LORE.length >= 15);
  for (const s of LORE) { const c = sectorAt(s.x, s.y); assert.equal(c.title, s.name); assert.ok(c.about.length > 30 && c.facts.length); }
  const home = sectorAt(-40, 30); assert.equal(home.faction, "ONI"); assert.ok(home.facts.includes("Главная станция ONI")); assert.ok(home.near.every((n) => n.cells <= 2));
  assert.equal(sectorAt(-41, 30).title, "Opus");
  for (const s of SAGE_STARS) assert.ok(sectorAt(s.x, s.y).star, `${s.x},${s.y}`);
  const none = sectorAt(5, 5); assert.equal(none.title, "Пустой сектор"); assert.equal(none.near.length, 3); assert.ok(none.near[0].cells <= none.near[1].cells);
  assert.ok(PLACES.every((p) => inside(p.x, p.y))); assert.equal(inside(51, 0), false);
});

test("the Desk and the game tell the same story of every sector", () => {
  const w: { BCMGaliaLore?: { sectors: Array<Record<string, unknown>> } } = {};
  vm.runInNewContext(readFileSync(new URL("../../mini-sim/assets/js/galia-lore.js", import.meta.url), "utf8"), { window: w, Map });
  assert.deepEqual(JSON.parse(JSON.stringify(LORE)), JSON.parse(JSON.stringify(w.BCMGaliaLore!.sectors.map(({ look, ...s }) => s))));
});
