// Owner 26.11.2026 (live check on Opus): "расположение города и всего остального идентично до сих пор всем
// остальным планетам … у каждой планеты свой дизайн … Opus для того чтобы Opus придумало ему свой дизайн";
// "с редизайна планет персонажей и квестов". Every place on the island was one module constant shared by all
// planets (terrain.ts: HOUSES, NPC, CRYSTALS, KEY_SPOT, BRAZIERS, CHEST, JOURNAL…), and the Opus lines were
// left from an old snow planet. A planet now lays out its own settlement, residents and quest places
// (layout.ts); ONI CSS's Fable and the other planets keep the classic layout until their own step.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ISLAND = "../mini-sim/first-planet/src/game/island/";
const terrain = await import(ISLAND + "terrain.ts");
const { createSim } = await import(ISLAND + "sim.ts");
const { planetContent } = await import(ISLAND + "content.ts");
const { planetLook } = await import(ISLAND + "planet.ts");

function placesOf(planet) {
  terrain.setRelief(planetLook(planet).relief);
  createSim(0, planet);
  const pick = (p) => ({ x: p.x, z: p.z });
  return {
    houses: terrain.HOUSES.map((h) => ({ id: h.id, x: h.x, z: h.z })),
    npc: { sera: pick(terrain.NPC.sera), orr: pick(terrain.NPC.orr), bulb: pick(terrain.NPC.bulb) },
    crystals: terrain.CRYSTALS.map(pick),
    key: pick(terrain.KEY_SPOT),
    braziers: terrain.BRAZIERS.map(pick),
    chest: pick(terrain.CHEST),
    journal: pick(terrain.JOURNAL),
  };
}

const moved = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) > 6;

test("Opus lays out its own settlement and quest places; the classic planets keep theirs", () => {
  const twinsun = placesOf("first");
  const opus = placesOf("opus");
  const fable = placesOf("fable");
  assert.deepEqual(fable, twinsun, "the start planet Fable lost the classic layout");
  const housesMoved = opus.houses.filter((h, i) => moved(h, twinsun.houses[i])).length;
  assert.ok(housesMoved >= 3, `Opus houses stand where Twinsun's do (${housesMoved} of ${opus.houses.length} moved)`);
  for (const slot of ["sera", "orr", "bulb"]) assert.ok(moved(opus.npc[slot], twinsun.npc[slot]), `Opus ${slot} stands on Twinsun's spot`);
  assert.ok(opus.crystals.every((c, i) => moved(c, twinsun.crystals[i])), "the Opus collect places are Twinsun's ridge");
  assert.ok(moved(opus.key, twinsun.key) && moved(opus.chest, twinsun.chest) && moved(opus.journal, twinsun.journal));
  assert.ok(opus.braziers.every((b, i) => moved(b, twinsun.braziers[i])));
});

test("every Opus place stands on dry ground, on its own terrace, and the quests spread over the planet", () => {
  const opus = placesOf("opus");
  const spots = [...opus.crystals, opus.key, ...opus.braziers, opus.chest, ...Object.values(opus.npc)];
  for (const s of spots) {
    const y = terrain.groundY(s.x, s.z);
    assert.ok(y > -0.3, `an Opus place at (${s.x}, ${s.z}) is under water (${y.toFixed(2)})`);
    // Not on a pillar shaft or a cliff: the ground around is walkable.
    const around = [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].map(([dx, dz]) => terrain.groundY(s.x + dx, s.z + dz));
    assert.ok(Math.max(...around) - Math.min(...around) < 2.2, `an Opus place at (${s.x}, ${s.z}) sits on a cliff`);
  }
  // Each house stands level on its own terrace, not dug down to a valley town.
  for (const h of terrain.HOUSES) {
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => terrain.groundY(h.x + sx * h.w * 0.35, h.z + sz * h.d * 0.35));
    assert.ok(Math.max(...corners) - Math.min(...corners) < 0.6, `Opus house ${h.id} stands on a slope`);
  }
  const observatory = terrain.HOUSES.find((h) => h.id === "archive");
  assert.ok(terrain.groundY(observatory.x, observatory.z) > 3.5, "the Opus observatory is not up on the ridge");
  const xs = spots.map((s) => s.x), zs = spots.map((s) => s.z);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 70 && Math.max(...zs) - Math.min(...zs) > 70, "the Opus quests huddle in one valley");
});

test("the Opus residents and quests are Opus's own: limestone, pillars, the carpet and its castle — no old snow", () => {
  const c = planetContent("opus");
  const text = JSON.stringify(c, (k, v) => (typeof v === "function" ? v(2, "X") : v));
  assert.doesNotMatch(text, /снег|лавин|мороз|Заснеж/i, "the Opus lines are left from an old snow planet");
  assert.match(text, /ковёр|ковр/i, "no Opus resident tells about the carpet");
  assert.match(text, /замок|замк/i, "no Opus resident tells about the castle");
  const twinsun = planetContent("first");
  for (const slot of ["sera", "orr", "bulb"]) assert.notEqual(c.residents[slot].name, twinsun.residents[slot].name);
});

test("the castle on the Opus base grows with each upgrade", () => {
  const src = readFileSync(new URL(ISLAND + "opus-look.ts", import.meta.url), "utf8");
  assert.match(src, /castle/i, "the Opus base has no castle");
  assert.match(src, /carpet\.owned\.length/, "the castle does not follow the bought upgrades");
});

// The stock audit distinguishes actual new models from copies under preview aliases.
test("Twinsun pack02/03: 19 exact GLB aliases and three genuinely new scenery variants",()=>{
  const read=path=>readFileSync(new URL("../mini-sim/"+path,import.meta.url));
  const pairs=[["twinsun_pack02",[["coin_gold","coin"],["potion_blue","potion"],["rune_stone","rune"],["treasure_chest","chest"],["mushrooms_teal","mushrooms"]]],["twinsun_pack03",[["bench_teal","bench"],["tree_teal","tree"],["coral_blue","coral"],["brazier_fire","brazier"],["floating_grass_island","float_isle"],["glowing_bud_plant","bud"],["key_gold_blue","key"],["lamp_post","lamp"],["lily_pads","lily"],["orb_blue","orb"],["potted_plant","pot"],["spiral_fern","fern"],["wood_bridge","bridge"],["wood_fence","fence"]]]];
  for(const [pack,entries] of pairs)for(const [stock,alias] of entries)assert.deepEqual(read("assets/mesh/"+pack+"/"+stock+".glb"),read("first-planet/mesh/"+alias+".glb"),stock);
  const src=read("first-planet/src/game/island/scene.ts").toString();
  const variants=[["twinsun_pack02/mushrooms_violet.glb","mushrooms",1968],["twinsun_pack03/fan_shell.glb","coral",560],["twinsun_pack02/crystal_pedestal.glb","crystal_violet",90]];
  for(const [file,alias,budget] of variants){
    const buf=read("assets/mesh/"+file);
    assert.notDeepEqual(buf,read("first-planet/mesh/"+alias+".glb"));
    const json=JSON.parse(buf.toString("utf8",20,20+buf.readUInt32LE(12)));
    assert.equal(json.images?.length||0,0);
    assert.equal(json.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+json.accessors[p.indices??p.attributes.POSITION].count/3,0),budget);
    assert.ok(src.includes('loadTwinsunVariant("'+file+'"'));
  }
  assert.match(src,/planet\.id !== "first" \|\| !alive/);
  assert.match(src,/drop\(violetShroom \?\? shroom, 16, -28, 1\.1\)/);
  assert.match(src,/drop\(fanShell \?\? coral, -0\.6, -19\.2, 1\.2, -0\.35\)/);
  assert.match(src,/drop\(crystalPedestal \?\? crabHouses\[2\]\.shellOnly\(\), 27, 12, 1\.2\)/);
  // IDEA-006: the three quest crystals are crab houses now.
  assert.match(src,/const crabHouses = await Promise\.all/);
  assert.match(src,/loadCrabHouseProp\("crystal_amber\.glb", 1\.2\)/);
  assert.match(src,/loadCrabHouseProp\("crystal_cyan\.glb", 1\.3\)/);
  assert.match(src,/loadCrabHouseProp\("crystal_violet\.glb", 1\.1\)/);
});

test("Dec09 missing original landmark has a real bounded fallback, rejected geometry is retired",async()=>{
 const {loadIslandPropWithFallback,retireRejectedLandmark}=await import(ISLAND+"bake.ts");
 const tracked=new Set();
 let reports=0,loads=0;
 const mesh=await loadIslandPropWithFallback("desert_next_stage/models/mesa_tall.glb",16,"y",async()=>{loads++;throw Error("missing")},()=>true,m=>tracked.add(m.geometry),()=>reports++);
 assert.equal(loads,1);assert.equal(reports,1);assert.ok(mesh.geometry.boundingBox);assert.ok(Math.abs(mesh.geometry.boundingBox.max.y-16)<.001);
 let disposed=0;mesh.geometry.addEventListener("dispose",()=>disposed++);
 retireRejectedLandmark(mesh,tracked);retireRejectedLandmark(mesh,tracked);
 assert.equal(disposed,1);assert.equal(tracked.size,0);
 await assert.rejects(loadIslandPropWithFallback("desert_next_stage/models/mesa_tall.glb",16,"y",async()=>{throw Error("closed")},()=>false,()=>assert.fail("retired scene adopted mesh"),()=>assert.fail("retired scene reported fallback")),/closed/);
 const scene=readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts",import.meta.url),"utf8");
 assert.match(scene,/height=originalHeight;\s*mesh=await loadIslandPropWithFallback/);
 assert.doesNotMatch(scene,/libraryUrl\(propPath\) \|\| meshUrl\(previewFile\)/);
});

function checkTown(id) {
  const classic = placesOf("fable"), town = placesOf(id);
  assert.ok(town.houses.filter((h, i) => moved(h, classic.houses[i])).length >= 3);
  assert.ok(moved(town.chest, classic.chest) && moved(town.journal, classic.journal));
  const archive = terrain.HOUSES.find(h => h.id === "archive");
  assert.ok(Math.abs(archive.x - town.journal.x) < archive.w / 2 - 1);
  assert.ok(Math.abs(archive.z - town.journal.z) < archive.d / 2 - 1);
  for (const [i, h] of terrain.HOUSES.entries()) {
    for (const other of terrain.HOUSES.slice(i + 1)) {
      assert.ok(Math.abs(h.x - other.x) > (h.w + other.w) / 2 + 2 ||
        Math.abs(h.z - other.z) > (h.d + other.d) / 2 + 2, h.id + " and " + other.id);
    }
    for (const p of [...Object.values(town.npc), town.chest, ...town.braziers]) {
      assert.ok(terrain.footY(p.x, p.z, 0) > -.3);
      assert.ok(Math.abs(h.x - p.x) > h.w / 2 + 1 || Math.abs(h.z - p.z) > h.d / 2 + 1, h.id);
    }
  }
  assert.deepEqual(placesOf("fable"), classic);
  return town;
}

test("Pearce has a survey depot off the square and an accessible archive", () => {
  const town = checkTown("pearce");
  assert.ok(town.npc.sera.z > 20 && town.npc.orr.z < -6);
});

test("Ioki: the archive precedes the glyph house, the east lane reaches the hall", () => {
  const town = checkTown("ioki");
  assert.ok(town.npc.orr.z > town.npc.sera.z);
  assert.ok(town.houses.find(h => h.id === "hall").x > 20);
});

test("the HUD names the local settlement at both entrances and keeps the race landmark", () => {
  for (const [id, name] of [["pearce", "Станция MUD"], ["ioki", "Поселение Ustur"]]) {
    const town = placesOf(id);
    for (const spot of [town.npc.sera, town.npc.orr, town.houses.find(h => h.id === "hall")]) {
      assert.equal(terrain.regionName(spot.x, spot.z, 1), name);
    }
    assert.equal(terrain.regionName(terrain.RING.x, terrain.RING.z, 1), "Северное кольцо");
  }
});
