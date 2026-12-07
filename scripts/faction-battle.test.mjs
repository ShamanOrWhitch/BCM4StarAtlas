// Owner 26.11.2026 (IDEA-035): "в районе центра карты экспериментировать с боями ИИ кораблей фракций"; the
// middle is an asteroid assembly, the battles go on outside it. IDEA-036: "выстрелишь в одну фракцию — станет
// врагом, выбьет четверть жизней, потом нейтрал, если не атакуешь; выстрелишь ещё раз — бьётся до конца".
// 29.11.2026: "Бои фракций в центре". The map's centre [0, 0] leads to the battle the way [-39, 29] leads to
// Orbis; the battle plays on the one ship core; ships and rocks are the repository's GLBs.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function loadPageScripts(files) {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}

test("the centre of the map [0, 0] is the faction battle, and a landing there opens it", () => {
  const page = loadPageScripts([
    "mini-sim/assets/js/sage-map.js",
    "mini-sim/assets/js/galia-lore.js",
    "mini-sim/assets/js/sage-map-core.js",
    "mini-sim/assets/js/planet-ids.js",
    "mini-sim/assets/js/planet-landing.js",
  ]);
  const mark = page.BCMSageMapCore.landmarkAt(0, 0);
  assert.ok(mark, "nothing marks the centre of the map");
  assert.equal(mark.planet, "battle");
  assert.equal(page.BCMSageMapCore.planetForSector(0, 0).id, "battle", "a landing at [0, 0] does not stand on the battle");
  // The landing reads the sector the Warp brought the ship to (deep-space-warp.js return snapshot).
  const landing = page.BCMPlanetLanding.planetId({ search: "", sessionPlanet: null, sector: { x: 0, y: 0 }, core: page.BCMSageMapCore });
  assert.equal(landing, "battle", "a landing in sector [0, 0] does not open the battle");
  assert.equal(page.BCMPlanetLanding.idFrom("battle"), "battle");
  const embed = read("mini-sim/first-planet/src/first-planet-embed.tsx");
  assert.match(embed, /context\.planet === "battle"[\s\S]{0,200}<BattleWorld/, "First Planet does not open the battle for it");
});

await import("../mini-sim/assets/js/ship-core.js");
const battlePath = new URL("mini-sim/first-planet/src/game/battle/battle.ts", ROOT);
const mod = existsSync(battlePath) ? await import(battlePath.href) : null;

const run = (b, seconds, intent = {}) => { for (let i = 0; i < seconds * 30; i += 1) b.step(1 / 30, intent); };

test("three factions fight each other round the asteroid assembly by themselves", () => {
  assert.ok(mod, "no faction battle module");
  const b = mod.createBattle(7);
  const s = b.state;
  assert.deepEqual(Object.keys(mod.FACTIONS).sort(), ["mud", "oni", "ustur"]);
  assert.ok(s.ships.length >= 12, `${s.ships.length} AI ships`);
  run(b, 60);
  const kills = s.kills.mud + s.kills.oni + s.kills.ustur;
  assert.ok(kills >= 3, `a minute of battle downed ${kills} ships`);
  for (const ship of s.ships) {
    const r = Math.hypot(ship.body.position.x, ship.body.position.y, ship.body.position.z);
    assert.ok(r > mod.BATTLE.coreRadius, `${ship.faction} ship flew into the asteroid assembly (${r.toFixed(1)} m)`);
    assert.ok(r < mod.BATTLE.arena * 1.3, `${ship.faction} ship left the battle (${r.toFixed(0)} m)`);
  }
  assert.ok(s.ships.every((x) => s.standing[x.faction] === "neutral"), "nobody minds the player who never fired");
});

test("ships and rocks are the repository's GLBs", () => {
  assert.ok(mod, "no faction battle module");
  const catalog = JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json"));
  for (const f of Object.values(mod.FACTIONS)) {
    for (const id of [...f.fighters, f.carrier]) assert.ok(catalog.families.some((c) => c.id === id), `${id} is not in the ship catalogue`);
  }
  for (const rock of mod.CORE_ROCKS) assert.ok(existsSync(new URL("mini-sim/assets/mesh/" + rock.model, ROOT)), `${rock.model} is not in the repository`);
  const scene = read("mini-sim/first-planet/src/game/battle/battle-scene.ts");
  assert.match(scene, /GLTFLoader/);
  assert.doesNotMatch(scene, /new THREE\.WebGLRenderer[\s\S]*new THREE\.WebGLRenderer/, "a second WebGL context");
});

/** Put the player right behind a ship of `faction`, nose on it, and fire until it takes a hit. */
function shootAt(b, faction) {
  const s = b.state;
  const victim = s.ships.find((x) => x.faction === faction && x.hp > 0);
  const before = s.standing[faction];
  for (let i = 0; i < 90 && s.standing[faction] === before; i += 1) {
    const p = victim.body.position, f = victim.body.forward;
    s.player.position = { x: p.x - f.x * 12, y: p.y - f.y * 12, z: p.z - f.z * 12 };
    s.player.forward = { ...f };
    s.player.velocity = { ...victim.body.velocity };
    b.step(1 / 30, { fire: true });
  }
  // The player then hangs still by the battle (an idle ship at full speed would just drift away from it).
  s.player.velocity = { x: 0, y: 0, z: 0 };
  return victim;
}

test("first shot: the faction takes a quarter of the player's hull, then is neutral again", () => {
  assert.ok(mod, "no faction battle module");
  const b = mod.createBattle(11);
  const s = b.state;
  b.launch();
  shootAt(b, "oni");
  assert.equal(s.standing.oni, "angry", "a hit ONI ship does not turn on the player");
  assert.equal(s.standing.mud, "neutral", "MUD minds a shot at ONI");
  const full = s.hpMax;
  run(b, 90);
  assert.equal(s.standing.oni, "forgiven", `ONI is still ${s.standing.oni} after 90 s`);
  const lost = full - s.hp;
  assert.ok(lost >= full / 4 && lost < full / 2, `ONI took ${lost} of ${full}, not a quarter`);
  const hp = s.hp;
  run(b, 30);
  assert.ok(s.hp >= hp, "a forgiven faction keeps shooting the player");
});

test("second shot: the faction fights to the end", () => {
  assert.ok(mod, "no faction battle module");
  const b = mod.createBattle(13);
  const s = b.state;
  b.launch();
  shootAt(b, "ustur");
  run(b, 90);
  assert.equal(s.standing.ustur, "forgiven");
  shootAt(b, "ustur");
  assert.equal(s.standing.ustur, "war", "a second shot does not start the fight to the end");
  const downs = s.downs;
  run(b, 240);
  assert.ok(s.downs > downs, "Ustur stopped before the player was shot down");
  assert.equal(s.standing.ustur, "neutral", "after the player is down the score is settled");
});

test("one burst is one shot, and the carriers are solid", () => {
  assert.ok(mod, "no faction battle module");
  const b = mod.createBattle(17);
  const s = b.state;
  b.launch();
  const victim = s.ships.find((x) => x.faction === "mud");
  victim.hp = 99; // a target that does not fall during the burst
  let hits = 0;
  for (let i = 0; i < 30; i += 1) {
    const p = victim.body.position, f = victim.body.forward;
    s.player.position = { x: p.x - f.x * 12, y: p.y - f.y * 12, z: p.z - f.z * 12 };
    s.player.forward = { ...f };
    s.player.velocity = { ...victim.body.velocity };
    const before = victim.hp;
    b.step(1 / 30, { fire: true });
    if (victim.hp < before) hits += 1;
  }
  assert.ok(hits >= 2, `the burst hit ${hits} times`);
  assert.equal(s.standing.mud, "angry", "one burst of a second started the war at once");

  const home = mod.FACTIONS.oni.home;
  s.player.position = { x: home.x, y: home.y + 60, z: home.z };
  s.player.forward = { x: 0, y: -1, z: 0 };
  s.player.velocity = { x: 0, y: -30, z: 0 };
  run(b, 4, { thrust: 1 });
  const d = Math.hypot(s.player.position.x - home.x, s.player.position.y - home.y, s.player.position.z - home.z);
  assert.ok(d >= mod.BATTLE.carrierRadius, `the player flew ${d.toFixed(1)} m from the ONI carrier's centre, inside its hull`);
});
