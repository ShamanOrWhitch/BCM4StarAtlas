// Owner 24.11.2026: "неужели нельзя сделать простой космический оригинальный сектор … все сектора
// с планетами, проверенные мной, одинаковые". Every planet sector gets its own space: planet,
// surface, rings, moons, light, sky tint; outside ONI CSS the ONI station sphere and traffic hide.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

test("every planet has its own sector look, and no two looks are the same", () => {
  const ctx = vm.createContext({ Math, Object, Array, Number, String });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/sector-look.js"), ctx);
  const S = ctx.BCMSectorLook;
  const ids = ["fable", "first", "opus", "pearce", "ioki"];
  const looks = ids.map((id) => S.lookFor(id));
  looks.forEach((look, i) => assert.ok(look, `${ids[i]} has no sector look`));
  const sig = looks.map((l) => [l.surface.kind, l.surface.base, l.nebula, !!l.ring, l.moons.length, l.suns].join("|"));
  assert.equal(new Set(sig).size, ids.length, "two planet sectors look the same");
  assert.equal(new Set(looks.map((l) => l.surface.kind)).size, ids.length, "two planets share one kind of surface");
  // 29.11.2026 the owner's picture replaced the purple Fable of 18.11: a living world under cyclones.
  assert.equal(S.lookFor("fable").surface.kind, "cyclones", "Fable is not the cyclone world");
  // 29.11.2026: Twinsun's two suns stand over its poles ("poles": one warm north, one cool south).
  assert.equal(S.lookFor("first").suns, "poles", "Twinsun has no second sun");
  assert.equal(S.lookFor("first").keepStation, false, "Twinsun keeps the ONI station in its sky");
  assert.equal(S.lookFor("opus").keepStation, false, "Opus keeps the ONI station in its sky");
});

test("the Warp dresses the sector on arrival, ONI CSS dresses Fable, the maze clears it; the page loads the module", () => {
  const warp = read("mini-sim/assets/js/deep-space-warp.js");
  const arrive = warp.slice(warp.indexOf("function arriveAtPlanetSector("), warp.indexOf("function returnToOniCss("));
  assert.match(arrive, /dressSector\(mark && mark\.planet, sector\)/, "a planet sector arrival keeps the ONI CSS scene");
  const z = Number((arrive.match(/engine\.teleport\(\{ x: 0, y: 0, z: (-?[\d.]+)/) || [])[1]);
  assert.ok(z < -84.5, `a planet sector arrival puts the ship back in the start hangar (z ${z})`);
  const home = warp.slice(warp.indexOf("function returnToOniCss("), warp.indexOf("function returnToOniCss(") + 400);
  // 24.11.2026 (owner): ONI CSS keeps its own station and planet — the return clears the sector dress.
  assert.match(home, /dressSector\(null, \{ x: -40, y: 30 \}\)/);
  // 26.11.2026: an asteroid sector has its own look (warp-neighbours.test.mjs), not the ONI CSS sky.
  assert.match(warp, /function enterAsteroidMaze(?:Impl)?\(\) \{[\s\S]{0,200}dressSector\("asteroid", state\.target\)/);
  const sim = read("mini-sim/assets/js/mini-sim.js");
  assert.match(sim, /BCMSectorLook\.update\(dt\)/);
  assert.doesNotMatch(sim, /BCMSectorLook\.apply\(\{ scene, THREE: window\.THREE \}, "fable"\)/, "ONI CSS is dressed as Fable again");
  const php = read("mini-sim/bcm-mini-sim.php");
  assert.match(php, /'bcm-sector-look', BCM_MINI_SIM_URL \. 'assets\/js\/sector-look\.js'/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /sector-look\.js/);
});

// Owner 24.11.2026: "зачем ты планету onicss подставляешь в каждый сектор". The landing gate was the
// ONI CSS video (onicss.mp4) in every sector. Outside ONI CSS the gate's ONI picture is hidden: a planet
// sector gets its own landing beacon and label; a lore sector without a landing planet gets no gate.
test("outside ONI CSS the ONI landing screen is gone: own beacon on planet sectors, no gate in lore sectors", () => {
  const ctx = vm.createContext({ Math, Object, Array, Number, String, Map });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/galia-lore.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/sector-look.js"), ctx);
  const S = ctx.BCMSectorLook;
  assert.equal(S.lookFor("opus").landing, true, "Opus has no landing of its own");
  assert.equal(S.lookFor("first").landing, true, "Twinsun has no landing of its own");
  // 30.11.2026 (D-143): ONI CSS is Akenat under the station; Fable has its own sector and landing.
  assert.equal(S.lookFor("akenat").landing, undefined, "ONI CSS keeps its own screen");
  assert.equal(S.lookFor("fable").landing, true, "Fable has no landing of its own");
  assert.equal(S.lookFor("segal").landing, false, "a lore sector without a planet lands on Fable");
  // 27.12.2026 (owner): Free Harbors is entered through Tower; below it lies the ground of the tale, not a First Planet island.
  assert.equal(S.lookFor("free-harbors").landing, true); assert.equal(S.lookFor("free-harbors").planet.tale, "ticket");
  const src = read("mini-sim/assets/js/sector-look.js");
  assert.match(src, /userData\.facePlayer/, "the ONI landing screen is not found");
  // 29.11.2026 (owner: "вместо кольца для планеты сделать нормальный вход"): no beacon ring; the landing gate
  // follows the planet's own surface facing the ship (entryPoint).
  assert.match(src, /state\.entry = true/, "a planet sector has no way in of its own");
  assert.match(src, /entryPoint\(c, state\.look\.planet\.radius, sp\)/);
  assert.equal(typeof S.landingLabel, "function");
  const sim = read("mini-sim/assets/js/mini-sim.js");
  assert.match(sim, /BCMSectorLook\.landingLabel\(\)/, "the approach still says ONICSS in every sector");
});

test("Opus leaves a clear gap between the companion belts and a clear landing silhouette", () => {
  const ctx = {window: {}};
  vm.runInNewContext(read("mini-sim/assets/js/sector-look.js"), ctx);
  const {planet, companion: c} = ctx.window.BCMSectorLook.lookFor("opus");
  const {inner, outer, gap: [a, b]} = c.ring;
  assert.ok(1 < inner && inner < a && a < b && b < outer);
  for (const z of [0, -200]) {
    const scale = (z - planet.at[2]) / (z - planet.at[2] - c.offset[2]);
    const left = (planet.at[0] + c.offset[0] - outer * c.radius) * scale;
    assert.ok(left > planet.at[0] + planet.radius);
  }
});
