// Owner 30.11.2026 (live 0.16.65): "ONI CSS — это не Fable … даже несмотря на то, что я их поменял местами, это не
// означает, что имя планеты надо было менять на Fable. Это ONI CSS, конкретно космическая самая большая в Галактике
// станция рядом с родиной ONI … А Fable — это отдельная планета от Dr Fable, и имя его стёрлось … Я их поменял
// местами, потому что у планеты фиолетовая атмосфера подходила. И, кстати, трасса не имеет тех же атмосфер."
// His answer to the question that followed: ONI CSS + Akenat; Fable back in the north-east; Orbis stays.
// So: the sector and the station are ONI CSS; the landing there is Akenat, the Punaab homeworld under the station,
// with the violet sky, and its race has that sky too. Fable, the blue storm world, is its own planet at [-39, 31].
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;

function page() {
  const c = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, URLSearchParams });
  c.window = c;
  vm.runInContext(read("mini-sim/assets/js/sage-map.js"), c);
  vm.runInContext(read("mini-sim/assets/js/sage-map-core.js"), c);
  vm.runInContext(read("mini-sim/assets/js/planet-ids.js"), c);
  vm.runInContext(read("mini-sim/assets/js/planet-landing.js"), c);
  vm.runInContext(read("mini-sim/assets/js/sector-look.js"), c);
  return c;
}

test("ONI CSS lands on Akenat; Fable is its own planet at [-39, 31]; Orbis stays", async () => {
  const w = page();
  const core = w.BCMSageMapCore;
  const land = (x, y) => w.BCMPlanetLanding.planetId({ sector: { x, y }, core });
  assert.equal(land(-40, 30), "akenat", "ONI CSS still lands on a planet called Fable");
  assert.equal(w.BCMPlanetLanding.planetId({}), "akenat", "the start still lands on Fable");
  assert.equal(land(-39, 31), "fable", "Fable has no sector of its own");
  assert.equal(land(-39, 29), "orbis", "Orbis moved");
  assert.equal(land(-40, 31), "first", "Twinsun moved");
  assert.match(core.sectorTitle(-39, 31), /Fable/);
  const { resolvePlanetId, PLANETS } = await import(SRC + "game/island/planet.ts");
  const lookups = { systemForSector: core.systemForSector.bind(core), planetForSector: core.planetForSector.bind(core) };
  assert.equal(resolvePlanetId({}), "akenat");
  assert.equal(resolvePlanetId({ sector: { x: -40, y: 30 }, ...lookups }), "akenat");
  assert.equal(resolvePlanetId({ sector: { x: -39, y: 31 }, ...lookups }), "fable");
  // The names on the planets.
  assert.equal(PLANETS.akenat.title, "Akenat");
  assert.match(PLANETS.akenat.kicker, /ONI CSS/);
  assert.doesNotMatch(PLANETS.fable.kicker + PLANETS.fable.blurb, /стартов|ONI CSS \[-40/, "Fable still says it is the start at ONI CSS");
  // Akenat keeps the violet sky the owner chose; Fable's sky is a blue day.
  const blueness = (c) => ({ r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 });
  const ak = blueness(PLANETS.akenat.sky.mid), fa = blueness(PLANETS.fable.sky.mid);
  assert.ok(ak.r > ak.g && ak.b > ak.g, "Akenat's sky is not violet");
  assert.ok(fa.b > fa.r && fa.g > fa.r, "Fable's sky is not a blue day");
});

test("from space: ONI CSS shows its station over Akenat; Fable stands alone", () => {
  const w = page();
  const L = w.BCMSectorLook;
  const ak = L.lookFor("akenat");
  assert.ok(ak, "no look for Akenat from space");
  assert.equal(ak.keepStation, true, "the ONI CSS station is not over Akenat");
  assert.equal(L.lookFor("fable").keepStation, false, "the ONI CSS station still stands at Fable");
  // What a neighbour sees (D-185: the station's planet comes from planet-ids.js): ONI CSS glows with Akenat's light.
  const oni = L.neighboursOf(-41, 30).find((n) => n.kind === "station" && n.x === -40 && n.y === 30);
  assert.ok(oni, "ONI CSS is not among Opus's neighbours");
  assert.equal(oni.glow, ak.light, "ONI CSS's neighbours still see Fable");
});

test("the Akenat race has Akenat's violet sky; the Fable race keeps its blue day", async () => {
  const map = await import(SRC + "game/world-map.ts");
  const sim = await import(SRC + "game/sim.ts");
  const ak = map.createPlanetMap("akenat", 1), fa = map.createPlanetMap("fable", 1);
  assert.ok(ak.sky && fa.sky, "a planet map has no sky of its own");
  const rgb = (c) => ({ r: (c >> 16) & 255, g: (c >> 8) & 255, b: c & 255 });
  const a = rgb(ak.sky.mid), f = rgb(fa.sky.mid);
  assert.ok(a.r > a.g && a.b > a.g, "the Akenat race sky is not violet");
  assert.ok(f.b > f.r, "the Fable race sky is not blue");
  globalThis.localStorage.clear();
  const race = sim.createRace(3, "akenat", 1, "laps");
  assert.equal(race.map && race.map.planet, "akenat", "the Akenat race is not on Akenat's map");
  const world = read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world, /map\.sky/, "the race world paints a fixed sky, not the planet's");
});

test("Tower: the start at ONI CSS keeps its landing; Akenat has its own Tower backdrop, not Fable's", () => {
  const tower = read("mini-sim/tower/assets/js/tower.js");
  assert.match(tower, /id !== "akenat" && CONFIG\.planetTransitions/, "the ONI CSS start plays a planet's own landing film");
  // Owner 07.12.2026: "у ONI CSS должен быть другой задник, этот задник под посадочный ролик Fable".
  assert.match(read("mini-sim/tower/bcm-tower.php"), /'akenat' => bcm_tower_pick_asset\(\$assets, array\('tower-bg-akenat/);
  assert.match(read("mini-sim/tower/bcm-tower.php"), /'fable' => bcm_tower_pick_asset\(\$assets, array\('tower-bg-fable/);
});
