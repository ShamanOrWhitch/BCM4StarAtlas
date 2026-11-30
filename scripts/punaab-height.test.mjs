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

// Owner 30.11.2026: "phunaab меньше надо делать ростом и в Tower, и в других играх, где они задействованы, а не только
// 3d-модель". Tower, the Ring and the hold draw the Crew cut-out through crew-core; crew-core sizes it by race.
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
function core() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/crew-rig.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/crew-core.js"), ctx);
  return ctx.BCMCrewCore;
}
class V { constructor() { this.x = 0; this.y = 0; this.z = 0; } set(x, y, z) { this.x = x; this.y = y; if (z !== undefined) this.z = z; return this; } }
const sprite = () => ({ position: new V(), scale: new V(), center: new V(), visible: true, userData: {}, material: { map: null, rotation: 0 } });
const tex = () => ({ image: { width: 300, height: 500 }, repeat: { x: 1 }, offset: { x: 0 }, wrapS: 0, userData: {} });

test("in Tower, the Ring and the hold a Punaab cut-out stands at a human's waist", () => {
  const C = core();
  const tall = (species) => {
    const s = sprite();
    C.applyCrewFigure({ Vector3: V }, s, null, { crew: { species }, index: 0 }, 1 / 60, { texture: tex(), height: 2.15, feetY: 0 });
    return s.scale.y;
  };
  const human = tall("Human");
  for (const species of ["High Punaab", "Profound Punaab", "Punaab"]) {
    const h = tall(species);
    assert.ok(h <= human * 0.6 && h >= human * 0.28, `${species} is drawn ${h.toFixed(2)} tall next to a ${human.toFixed(2)} human`);
  }
  // The hold sizes the sprite through applyPlatformSprite.
  const plat = (species) => { const s = sprite(); s.scale.set(1.4, 2, 1); C.applyPlatformSprite(s, { crew: { species }, facing: 1 }, 1 / 60); return s.scale.y; };
  assert.ok(plat("Punaab") <= plat("Human") * 0.6, "the hold draws a Punaab as tall as a human");
});
