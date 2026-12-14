// IDEA-014: one SAGE map for Galia and Mini-Sim. Galia src/data is the source;
// Mini-Sim's Warp map names real sectors from it and opens the CSS system the
// way Galia does (ONI CSS → Akenat with the station on orbit).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import vm from "node:vm";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");

test("sage-map.js is generated from Galia and in sync", () => {
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "scripts/build-sage-map.mjs", "--check"], { encoding: "utf8" });
  assert.match(out, /in sync/);
});

async function sageCore() {
  const context = vm.createContext({ console, Math, Number, String, Array, Object, JSON });
  context.window = context;
  vm.runInContext(await read("mini-sim/assets/js/sage-map.js"), context);
  vm.runInContext(await read("mini-sim/assets/js/galia-lore.js"), context); // the page loads it first
  context.Map = Map;
  vm.runInContext(await read("mini-sim/assets/js/planet-ids.js"), context);
  vm.runInContext(await read("mini-sim/assets/js/sage-map-core.js"), context);
  return context.BCMSageMapCore;
}

test("sector names and system lookup come from the Galia map", async () => {
  const core = await sageCore();
  // Owner 23.11.2026: the menus name the planet that stands in a station sector. 07.12.2026: "ONI CSS не Fable…
  // надо убрать все упоминания Fable из ONI CSS" — the station's planet is Akenat.
  assert.equal(core.sectorTitle(-40, 30), "Akenat · ONI Central Space Station");
  assert.equal(core.sectorTitle(0, -39), "Pearce · MUD Central Space Station");
  assert.equal(core.sectorTitle(40, 30), "Ioki · Ustur Central Space Station");
  // 24.11.2026: lore sectors carry their Star Atlas names; other stars keep their class.
  assert.equal(core.sectorTitle(-38, 25), "Segal · ONI-4 [-38, 25]");
  assert.match(core.sectorTitle(-36, -7), /^(White Dwarf|Red Dwarf|Solar|Hot Blue|Red Giant) \[-36, -7\]$/);
  // [-39, 29] holds Orbis since 26.11.2026 (IDEA-033); [-38, 30] is still empty.
  assert.equal(core.sectorTitle(-38, 30), "[-38, 30] · пустой сектор");
  const oni = core.systemForSector(-40, 30);
  assert.equal(oni.id, "oni");
  assert.match(oni.planet, /Akenat/);
  assert.ok(oni.markers.some((m) => m.id === "oni-css" && m.placement === "orbit"), "ONI CSS is a station on orbit");
  assert.equal(core.systemForSector(-38, 25), null);
  assert.equal(core.starColor(core.starAt(-38, 25)), core.data.kindColor[core.starAt(-38, 25).kind]);
});

test("Mini-Sim Warp map uses the Galia map, not test cells and hard-coded points", async () => {
  const warp = await read("mini-sim/assets/js/deep-space-warp.js");
  assert.doesNotMatch(warp, /NEIGHBOR CELLS ARE TEST ONLY/, "local navigation still labelled as test-only");
  assert.doesNotMatch(warp, /ЛОКАЛЬНЫЙ ТЕСТ · ONI \/ NEUNO/, "map status still says local test");
  assert.match(warp, /BCMSageMapCore\.sectorTitle\(/, "ring cells are not named after real sectors");
  assert.match(warp, /BCMSageMapCore\.systemForSector\(/, "selecting a CSS does not open its Galia system");
  assert.match(warp, /bcm-warp-system-card/, "no system card in the sector panel");
  const php = await read("mini-sim/bcm-mini-sim.php");
  assert.match(php, /'bcm-sage-map', BCM_MINI_SIM_URL \. 'assets\/js\/sage-map\.js'/);
  assert.match(php, /'bcm-sage-map-core', BCM_MINI_SIM_URL \. 'assets\/js\/sage-map-core\.js'/);
  assert.match(php, /'bcm-deep-space-warp', [^;]*'bcm-sage-map-core'/, "Warp does not depend on the SAGE map");
  const shell = await read("tools/minisim-qa/standalone-shell.html");
  assert.ok(shell.indexOf("sage-map-core.js") > 0, "standalone QA shell does not load the SAGE map");
});

test("Sirius tale is a separate navigable story overlay, never a Galia planet or fake school landing",async()=>{
 const core=await sageCore(),mark=core.storyAt(-39,34);
 assert.equal(mark.id,"sirius-school");assert.equal(mark.taleId,"TALE-008");assert.equal(core.starAt(-39,34),null);assert.equal(core.cssAt(-39,34),null);assert.equal(core.loreAt(-39,34),null);
 assert.equal(core.planetForSector(-39,34),null);assert.match(core.sectorTitle(-39,34),/Сириус/);assert.match(mark.locations[2].detail,/Шесть лет/);
 const warp=await read("mini-sim/assets/js/deep-space-warp.js");assert.match(warp,/storyAt\?\.\(sector\?\.x,sector\?\.y\)/);assert.match(warp,/discoverStory\(sector.x,sector.y\)/);
});

test("planet phases branch, skip optional apocalypse, preserve independence and reload",async()=>{
 const src=await read("mini-sim/assets/js/planet-phases.js"),ids=await read("mini-sim/assets/js/planet-ids.js"),store=new Map();
 const context=vm.createContext({localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});context.window=context;
 vm.runInContext(ids,context);vm.runInContext(src,context);let P=context.BCMPlanetPhases;
 assert.equal(P.signal("sirius","story-outbreak"),false);P.visit("sirius");
 assert.equal(P.signal("sirius","school-lesson","lesson-1"),true);assert.equal(P.signal("sirius","help-children","help-1"),true);assert.equal(P.signal("sirius","world-game-restored"),true);
 assert.equal(JSON.stringify(P.read("sirius").history),"[1,3,2,5]");assert.equal(P.signal("sirius","story-outbreak"),false);
 assert.equal(P.read("ioki").phase,1);P.visit("oni");assert.equal(P.signal("akenat","local-milestone","contract"),true);assert.equal(P.signal("akenat","surface-explored"),true);
 assert.equal(JSON.stringify(P.read("akenat").history),"[1,3,2]");
 vm.runInContext(src,context);P=context.BCMPlanetPhases;assert.equal(P.read("sirius").phase,5);assert.equal(P.read("akenat").phase,2);assert.equal(P.signal("sirius","school-lesson","lesson-1"),false);
});
