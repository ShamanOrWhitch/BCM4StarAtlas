// Owner 04.12.2026: "Оружие-заклинания" — IDEA-057 step 4. In the Magic Carpet genre (genre only) the hero's might is a
// book of spells found in the world, not one gun: a missile that seeks, a blast on the ground, a shield, a heal. On
// Orbis they are the ship's second weapon with charges; orbs of them fall from the towers and the fortress. The test
// plays them through the level: the cast, the frame step and the towers' own fire. The new calls are made with `?.`
// so that before the change the assertions fail on the game's state (the tower untouched), not on a missing function.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("../mini-sim/assets/js/ship-core.js");
const { createOrbis, TOWER_HP, ORBIS } = await import("../mini-sim/first-planet/src/game/sphere/orbis.ts");

const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** Stand the ship `back` metres from a point over the ground, `height` up, its nose `turn` degrees off the point. */
function placeBy(game, target, back, height = 3.2, turn = 0) {
  const s = game.state;
  const n = norm(target);
  const ref = { x: 0, y: 1, z: 0 };
  const t = norm({ x: ref.x - n.x * dot(ref, n), y: ref.y - n.y * dot(ref, n), z: ref.z - n.z * dot(ref, n) });
  const a = back / ORBIS.radius;
  const m = norm({ x: n.x * Math.cos(a) + t.x * Math.sin(a), y: n.y * Math.cos(a) + t.y * Math.sin(a), z: n.z * Math.cos(a) + t.z * Math.sin(a) });
  const p = s.ground(m, height);
  const up = norm(p);
  let f = { x: target.x - p.x, y: target.y - p.y, z: target.z - p.z };
  f = norm({ x: f.x - up.x * dot(f, up), y: f.y - up.y * dot(f, up), z: f.z - up.z * dot(f, up) });
  const side = cross(up, f);
  const r = (turn * Math.PI) / 180;
  f = norm({ x: f.x * Math.cos(r) + side.x * Math.sin(r), y: f.y * Math.cos(r) + side.y * Math.sin(r), z: f.z * Math.cos(r) + side.z * Math.sin(r) });
  Object.assign(s.ship, { position: p, velocity: { x: 0, y: 0, z: 0 }, forward: f, up, hold: height });
}
const play = (game, seconds, intent = {}) => { for (let i = 0; i < seconds * 60; i += 1) game.step(1 / 60, intent); };
const ready = (id = "lancer") => { const g = createOrbis(5); g.takeShip(id); play(g, 0.2); return g; };
const give = (game, spell, n = 1) => { if (game.state.spells) game.state.spells[spell] = n; game.chooseSpell?.(spell); };

test("a missile cast with the nose away from a tower finds it and hits harder than a bolt", () => {
  const game = ready();
  const tower = game.state.towers[0];
  placeBy(game, tower.at, 30, 3.2, 70);
  give(game, "missile", 2);
  game.castSpell?.();
  play(game, 4);
  assert.ok(tower.hp <= TOWER_HP - 2, `a missile cast beside a tower does not find it: tower ${tower.hp}/${TOWER_HP}`);
});

test("a blast strikes the ground ahead: the tower there is hurt and the loot by it is marked ours", () => {
  const game = ready();
  const tower = game.state.towers[0];
  placeBy(game, tower.at, 20);
  const crate = { kind: "crate", at: game.state.ground(norm({ x: tower.at.x + 3, y: tower.at.y, z: tower.at.z + 2 }), 0.4), taken: false };
  game.state.drops.push(crate);
  give(game, "blast");
  game.castSpell?.();
  play(game, 0.3);
  assert.ok(tower.hp <= TOWER_HP - 2, `the blast left the tower at ${tower.hp}/${TOWER_HP}`);
  assert.ok(crate.ours, "the blast did not mark the loot by the tower");
});

test("a shield takes the towers' fire; without it the same fire hurts the hull", () => {
  const bare = ready();
  placeBy(bare, bare.state.towers[0].at, 20);
  const before = bare.state.hp;
  play(bare, 5);
  assert.ok(bare.state.hp < before, "the control fails: the tower does not hit a ship 20 m away in 5 s");

  const game = ready();
  placeBy(game, game.state.towers[0].at, 20);
  const hp = game.state.hp;
  give(game, "shield");
  game.castSpell?.();
  play(game, 5);
  assert.equal(game.state.hp, hp, "the shield does not keep the towers' fire off the hull");
});

test("a repair gives the hull back, not over its make", () => {
  const game = ready();
  game.state.hp = 1;
  give(game, "repair");
  game.castSpell?.();
  assert.equal(game.state.hp, 3, "the repair does not mend the hull");
  give(game, "repair", 3);
  game.castSpell?.(); game.castSpell?.(); game.castSpell?.();
  assert.equal(game.state.hp, 5, "the repair mends past the ship's make");
});

test("a tower brought down drops a spell orb; flying over it adds charges", () => {
  const game = ready();
  const tower = game.state.towers[0];
  tower.hp = 1;
  placeBy(game, tower.at, 20);
  play(game, 1.5, { fire: true });
  assert.equal(tower.hp, 0, "the tower did not fall to the bolts");
  const orbs = game.state.orbs ?? [];
  assert.ok(orbs.length >= 1, "a fallen tower drops no spell");
  const orb = orbs[0];
  const total = () => Object.values(game.state.spells ?? {}).reduce((a, b) => a + b, 0);
  const had = total();
  placeBy(game, orb.at, 1, 2.5);
  play(game, 0.3);
  assert.ok(orb.taken, "the ship flies over the orb and does not take it");
  assert.ok(total() > had, "the orb taken adds no charges");
});

test("the keys: G or the pad's D-pad up casts; Z, C or D-pad left, right choose; 1–4 choose at once", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/components/sphere-world.tsx", import.meta.url), "utf8");
  assert.match(src, /pressed\("KeyG"\)[^\n]*castSpell/, "G does not cast");
  assert.match(src, /chooseSpell\(/, "no key chooses a spell");
  assert.match(src, /const dpadNow = \[12, 14, 15\]\.map\(i => !!wavePad\?\.buttons\[i\]\?\.pressed\)/, "the pad does not read the D-pad");
  assert.match(src, /pressed\("KeyG"\) \|\| dpadEdges\[0\]\) game\.castSpell\(\)/, "the pad cannot cast");
  assert.match(src, /pressed\("KeyZ"\) \|\| dpadEdges\[1\]\) game\.chooseSpell\(-1\)/);
  assert.match(src, /pressed\("KeyC"\) \|\| dpadEdges\[2\]\) game\.chooseSpell\(1\)/);
  const start=src.indexOf("const dpadNow ="),end=src.indexOf("padWas = dpadNow;",start);
  assert.ok(start>=0&&end>start);
  const step=Function("wavePad","padWas",src.slice(start,end)+";return {down:dpadNow,edges:dpadEdges}");
  const pad=(...held)=>({buttons:Array.from({length:17},(_,i)=>({pressed:held.includes(i)}))});
  let f=step(pad(12),[false,false,false]);assert.deepEqual(f.edges,[true,false,false]);
  f=step(pad(12),f.down);assert.deepEqual(f.edges,[false,false,false]);
  f=step(pad(14,15),f.down);assert.deepEqual(f.edges,[false,true,true]);
  f=step(pad(),f.down);assert.deepEqual(f.edges,[false,false,false]);
  f=step(pad(12),f.down);assert.deepEqual(f.edges,[true,false,false]);
  assert.match(src, /data-orbis-spell/, "the HUD does not show the chosen spell");
});
