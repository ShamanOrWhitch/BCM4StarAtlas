// Owner 16.11.2026: "2 videos landing on 2 planets — connect them as the
// bridge to the planet, like the ONI CSS landing". The Tower → planet bridge
// plays the clip of the planet the ship lands on. Owner 19.11.2026: the
// hurricane Earth clip is Fable's (landing-fable.mp4; since 30.11.2026 Fable's own sector [-39, 31]),
// Opus, Pearce and Twinsun also have their own films. CONFIG below deliberately
// models the older deployment, before Twinsun received its film.
// The ascent back to space plays the same clip reversed, and First Planet
// receives the same planet, so the clip and the island always match.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const has = (p) => existsSync(new URL(p, ROOT));

const CONFIG = {
  planetTransition: "assets/onicss.mp4",
  planetTransitions: { fable: "assets/landing-fable.mp4", opus: "assets/landing-opus.mp4", pearce: "assets/landing-pearce.mp4" },
};

/** The page as Mini-Sim builds it: Galia map, map core, then the landing picker. */
function page(extra = {}) {
  const context = vm.createContext({ console, Math, Number, String, Array, Object, JSON, URLSearchParams, ...extra });
  context.window = context;
  vm.runInContext(read("mini-sim/assets/js/sage-map.js"), context);
  vm.runInContext(read("mini-sim/assets/js/sage-map-core.js"), context);
  if (has("mini-sim/assets/js/planet-ids.js")) vm.runInContext(read("mini-sim/assets/js/planet-ids.js"), context);
  if (has("mini-sim/assets/js/planet-landing.js")) vm.runInContext(read("mini-sim/assets/js/planet-landing.js"), context);
  return context;
}

test("Tower config carries a landing clip for Fable and Pearce; ONI keeps onicss.mp4", () => {
  const php = read("mini-sim/tower/bcm-tower.php");
  assert.match(php, /'planetTransition'\s*=>[^\n]*onicss\.mp4/, "the ONI CSS clip must stay the default bridge");
  const block = php.match(/'planetTransitions'\s*=>\s*array_filter\(array\(([\s\S]*?)\)\)/);
  assert.ok(block, "Tower has one bridge clip for every planet: only 'planetTransition' => onicss.mp4");
  assert.match(block[1], /'fable'\s*=>[^\n]*landing-fable\.mp4/);
  assert.match(block[1], /'opus'\s*=>[^\n]*landing-opus\.mp4/);
  // Owner 24.11.2026: "вот это видео — приземление в Галии у MUD" — Pearce stands at MUD CSS.
  assert.match(block[1], /'pearce'\s*=>[^\n]*landing-pearce\.mp4/, "Pearce lands with a copy of the ONI CSS landing");
  for (const file of ["landing-fable.mp4", "landing-opus.mp4", "landing-pearce.mp4"]) {
    assert.ok(has(`mini-sim/assets/${file}`), `${file} is not in the plugin assets`);
  }
  // The picker loads before Tower, on the Tower page and in the standalone QA shell.
  assert.match(php, /'bcm-planet-landing'[\s\S]{0,200}planet-landing\.js/);
  assert.match(php, /'bcm-tower',\s*BCM_TOWER_URL \. 'assets\/js\/tower\.js',\s*array\([^)]*'bcm-planet-landing'/);
  const qa = read("scripts/minisim-standalone-qa.mjs");
  assert.match(qa, /planetTransitions:\s*\{[\s\S]{0,200}landing-fable\.mp4/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /planet-landing\.js[\s\S]*bcm-tower-js/);
});

test("the bridge clip follows the planet the Warp sector picks", () => {
  const w = page();
  const landing = w.BCMPlanetLanding;
  assert.ok(landing, "Tower picks the bridge clip without knowing the planet: every planet lands with onicss.mp4");
  const at = (x, y) => landing.clipFor(CONFIG, landing.planetId({ sector: { x, y }, core: w.BCMSageMapCore }));
  const mud = w.BCMSageMapCore.data.css.find((c) => c.system === "mud");
  const ustur = w.BCMSageMapCore.data.css.find((c) => c.system === "ustur");
  const oni = w.BCMSageMapCore.data.css.find((c) => c.system === "oni");
  // Owner 18.11.2026 (D-069): Fable took the start at ONI CSS; the desert (Twinsun) lies north.
  assert.equal(at(-40, 31), CONFIG.planetTransition, "Twinsun has no own clip and keeps onicss.mp4");
  assert.equal(at(mud.x, mud.y), CONFIG.planetTransitions.pearce, "Pearce (MUD CSS) does not land with its own MUD clip");
  assert.equal(at(-41, 30), CONFIG.planetTransitions.opus, "Opus does not land with its snowy-mountain clip");
  assert.equal(at(ustur.x, ustur.y), CONFIG.planetTransition, "Ioki has no own clip yet and keeps the ONI CSS one");
  // 30.11.2026 (D-143): ONI CSS lands on Akenat with the ONI CSS clip; the hurricane clip is Fable's own sector's
  // (the owner: "ролик показывает, что мы садимся на шар рядом с текстурой планеты, какая-то путаница").
  assert.equal(at(oni.x, oni.y), CONFIG.planetTransition, "ONI CSS lands with Fable's hurricane clip");
  assert.equal(landing.clipFor(CONFIG, landing.planetId({})), CONFIG.planetTransition, "the start lands with Fable's hurricane clip");
  assert.equal(at(-39, 31), CONFIG.planetTransitions.fable, "Fable's sector does not land with Fable's clip");
  assert.equal(landing.clipFor({ planetTransition: "x.mp4" }, "fable"), "x.mp4", "an old Tower config without planetTransitions keeps working");
  // Owner test switch, as on First Planet.
  assert.equal(landing.planetId({ search: "?bcm_planet=fable", sector: { x: oni.x, y: oni.y }, core: w.BCMSageMapCore }), "fable");
  // On the page the picker reads the same globals First Planet reads.
  const live = page({
    location: { search: "" },
    BCMMiniSimSession: {},
    BCMDeepSpaceWarpGetReturnSnapshot: () => ({ current: { x: -40, y: 31 } }),
  });
  assert.equal(live.BCMPlanetLanding.planetId(), "first", "on the page the picker ignores the Warp sector (Twinsun north of ONI)");
});

test("Tower and First Planet choose the same planet for every input", async () => {
  const { resolvePlanetId } = await import("../mini-sim/first-planet/src/game/island/planet.ts");
  const w = page();
  const landing = w.BCMPlanetLanding;
  assert.ok(landing);
  const core = w.BCMSageMapCore;
  const lookups = {
    systemForSector: core.systemForSector.bind(core),
    planetForSector: core.planetForSector.bind(core),
  };
  const mismatches = [];
  for (let x = -50; x <= 50; x++) {
    for (let y = -50; y <= 50; y++) {
      const a = landing.planetId({ sector: { x, y }, core });
      const b = resolvePlanetId({ sector: { x, y }, ...lookups });
      if (a !== b) mismatches.push(`[${x}, ${y}] Tower ${a}, First Planet ${b}`);
    }
  }
  for (const search of ["?bcm_planet=mud", "?bcm_planet=ustur", "?bcm_planet=fable", "?bcm_planet=oni", "?bcm_planet=nope"]) {
    const a = landing.planetId({ search, sector: { x: 40, y: 30 }, core });
    const b = resolvePlanetId({ search, sector: { x: 40, y: 30 }, ...lookups });
    if (a !== b) mismatches.push(`${search}: Tower ${a}, First Planet ${b}`);
  }
  for (const session of ["fable", "earth", "", "mars"]) {
    const a = landing.planetId({ sessionPlanet: session, core });
    const b = resolvePlanetId({ sessionPlanet: session, ...lookups });
    if (a !== b) mismatches.push(`session ${session}: Tower ${a}, First Planet ${b}`);
  }
  assert.deepEqual(mismatches.slice(0, 8), [], `${mismatches.length} inputs land on a different planet than the clip shows`);
});

test("Tower plays the planet clip on landing, reversed on ascent, and tells First Planet the planet", () => {
  const tower = read("mini-sim/tower/assets/js/tower.js");
  const handoff = tower.slice(tower.indexOf("function beginFirstPlanetHandoff()"), tower.indexOf("function updateHud()"));
  assert.ok(handoff.length > 100);
  // Owner 24.11.2026: "анимация приземления запускается не перед меню single или multi перед башней,
  // а уже после — это неправильно … на деле на планете мы уже в Tower, просто спускаемся с горы".
  // The landing film plays at the Tower entry (before the menu); after the descent there is no
  // film, only a cover that stays up until the planet is live (no pilot stuck at the bottom).
  assert.doesNotMatch(handoff, /landingClip\(\)/, "the landing film still plays after the Tower descent");
  assert.match(handoff, /СПУСК НА ПОВЕРХНОСТЬ/, "no cover while the planet loads: the pilot hangs at the bottom");
  const entry = tower.slice(tower.indexOf("function transitionUrl()"), tower.indexOf("function primeTransitionVideo()"));
  assert.match(entry, /CONFIG\.planetTransitions/, "the Tower entry plays tower.mp4 (ONI CSS) on every planet");
  const loader = read("mini-sim/first-planet/loader.js");
  assert.match(loader, /bcm-tower-transition/, "a failed planet load leaves the cover over the Tower");
  const reverse = tower.slice(tower.indexOf("function beginReverseSpaceLabyrinthReturn()"), tower.indexOf("function currentPlanetDetail("));
  assert.ok(reverse.length > 100);
  assert.doesNotMatch(reverse, /String\(CONFIG\.planetTransition \|\| ""\)/, "the ascent still plays onicss.mp4 reversed on every planet");
  assert.match(reverse, /landingClip\(/);
  const detail = tower.slice(tower.indexOf("function currentPlanetDetail("), tower.indexOf("function queuePlanetPreload("));
  assert.match(detail, /planet:\s*landingPlanet\(\)/, "First Planet is not told which planet the clip showed");
  const ascent = tower.slice(tower.indexOf("window.BCMTowerAPI.beginAscent"), tower.indexOf("window.BCMTowerAPI.mount"));
  assert.doesNotMatch(ascent, /transitionVideo\.src = CONFIG\.planetTransition/, "the ascent preloads the ONI CSS clip instead of the planet's");
});

// Owner 19.11.2026: "4706288d… — отлёт с Опуса". A planet may have its own
// departure film; it plays forward. Planets without one keep the landing clip
// played backwards, as before.
test("Opus has its own departure clip, played forward; others reverse the landing clip", () => {
  const php = read("mini-sim/tower/bcm-tower.php");
  const block = php.match(/'planetAscents'\s*=>\s*array_filter\(array\(([\s\S]*?)\)\)/);
  assert.ok(block, "Tower has no departure clips: leaving Opus plays its landing film backwards");
  assert.match(block[1], /'opus'\s*=>[^\n]*departure-opus\.mp4/);
  assert.ok(has("mini-sim/assets/departure-opus.mp4"), "departure-opus.mp4 is not in the plugin assets");
  const qa = read("scripts/minisim-standalone-qa.mjs");
  assert.match(qa, /planetAscents:\s*\{[\s\S]{0,120}departure-opus\.mp4/);
  const tower = read("mini-sim/tower/assets/js/tower.js");
  const reverse = tower.slice(tower.indexOf("function beginReverseSpaceLabyrinthReturn()"), tower.indexOf("function currentPlanetDetail("));
  assert.match(reverse, /departureClip\(\)/, "the ascent never looks for a departure clip");
  assert.match(reverse, /const play = departure \? playForward : playReverse;/, "a departure clip is not played forward");
  assert.match(tower, /function departureClip\(\)[\s\S]{0,300}planetAscents/);
});

// Owner 19.11.2026: "задний фон у всех трёх башен в разных планетах свой ...
// background в Tower — основа ощущения планеты". Each planet may bring its own
// Tower backdrop (tower-bg-<planet>.*); without one the old menu background stays.
test("Tower takes the backdrop of the planet it leads to", () => {
  const php = read("mini-sim/tower/bcm-tower.php");
  const block = php.match(/'towerBackgrounds'\s*=>\s*array_filter\(array\(([\s\S]*?)\)\)/);
  assert.ok(block, "every Tower has the same backdrop: there is no per-planet Tower background");
  // Owner 07.12.2026: every planet its own backdrop; the green aurora under the Fable landing film is Fable's,
  // ONI CSS (Akenat) gets another one. Each file is a light picture of its own in the Tower assets.
  const files = {};
  for (const id of ["akenat", "fable", "opus", "first", "pearce", "ioki"]) {
    const slot = block[1].match(new RegExp("'" + id + "'\\s*=>\\s*bcm_tower_pick_asset\\(\\$assets, array\\('([^']+)'"));
    assert.ok(slot, "no backdrop slot for " + id);
    files[id] = slot[1];
    const path = "mini-sim/tower/assets/" + slot[1];
    assert.ok(existsSync(path), id + ": the backdrop " + slot[1] + " is not in the Tower assets");
    assert.ok(readFileSync(path).length < 400 * 1024, id + ": " + slot[1] + " is heavier than 400 KB");
  }
  assert.equal(new Set(Object.values(files)).size, Object.keys(files).length, "two planets share a backdrop: " + JSON.stringify(files));
  assert.equal(files.fable, "tower-bg-fable.jpg", "Fable does not get the backdrop of its landing film");
  const tower = read("mini-sim/tower/assets/js/tower.js");
  assert.match(tower, /function applyPlanetBackground\(\)[\s\S]{0,500}towerBackgrounds[\s\S]{0,300}backgroundMenu/,
    "Tower does not choose its backdrop by planet with the old one as fallback");
  const enter = tower.slice(tower.indexOf("window.BCMTowerAPI.enter = "), tower.indexOf("window.BCMTowerAPI.mount"));
  assert.ok((enter.match(/applyPlanetBackground\(\)/g) || []).length >= 2, "entering or ascending Tower does not set the planet's backdrop");
});

test("BUG-031: the Twinsun sector loads its own silent descent in WP and standalone",()=>{
  const film="landing-twinsun.mp4";
  const php=read("mini-sim/tower/bcm-tower.php");
  assert.match(php,/'planetTransitions'\s*=>[^;]{0,150}'first'\s*=>\s*bcm_tower_pick_asset\(\$assets, array\('landing-twinsun\.mp4'\), 'video'\)/);
  assert.match(read("scripts/minisim-standalone-qa.mjs"),/planetTransitions:\s*\{\s*first: pick\(\["landing-twinsun\.mp4"\], "video", allAssets\)/);
  const bytes=readFileSync(new URL("mini-sim/assets/"+film,ROOT));
  assert.ok(bytes.length>1024 && bytes.length<1024*1024);
  assert.equal(bytes.toString("ascii",4,8),"ftyp");
  assert.ok(bytes.includes("avc1") && bytes.includes("vide") && !bytes.includes("soun"));
  assert.ok(bytes.indexOf("moov")>0 && bytes.indexOf("moov")<bytes.indexOf("mdat"));
  const w=page(),landing=w.BCMPlanetLanding;
  const config={...CONFIG,planetTransitions:{...CONFIG.planetTransitions,first:"assets/"+film}};
  const id=landing.planetId({sector:{x:-40,y:31},core:w.BCMSageMapCore});
  assert.equal(id,"first");
  assert.equal(landing.clipFor(config,id),"assets/"+film);
  assert.equal(landing.clipFor(config,"akenat"),CONFIG.planetTransition);
  assert.equal(landing.clipFor(CONFIG,id),CONFIG.planetTransition);
});
