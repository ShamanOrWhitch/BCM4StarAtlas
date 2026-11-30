// Owner 29.11.2026: "я к тому, что корабли-то должны ломаться так-то" (after Carmageddon's add-on tools). A ship
// does not jump from whole to wreck: each hit dents its hull where it landed, and as the hull runs low pieces tear
// off and stay on the road. The sim records where a hit landed in the car's own frame; the race world dents its own
// copy of the model there and tears pieces off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const sim = await import(SRC + "game/sim.ts");
const damage = await import(SRC + "game/damage.ts").catch(() => null);
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

test("a ram leaves an impact on each car, on the side it came from", () => {
  globalThis.localStorage.clear();
  const race = sim.createRace(7, "fable", 1, "derby");
  race.go = 0;
  const A = race.cars[0], B = race.cars[1];
  B.x = A.x - Math.sin(A.yaw) * 2.2; B.z = A.z - Math.cos(A.yaw) * 2.2; B.yaw = A.yaw;
  A.speed = 30; B.speed = 4; A.ramCd = B.ramCd = 0;
  race.step(1 / 60, IDLE, true);
  assert.ok(B.impacts && B.impacts.length === 1, "the rammed car keeps no impact");
  assert.ok(A.impacts && A.impacts.length === 1, "the rammer keeps no impact");
  // B was hit from behind: its impact is at its tail (+z in the car's frame, the nose is -z). A hit with its nose.
  assert.ok(B.impacts[0].z > 0.7, `the rammed car's impact is at z ${B.impacts[0].z.toFixed(2)}, not its tail`);
  assert.ok(A.impacts[0].z < -0.7, `the rammer's impact is at z ${A.impacts[0].z.toFixed(2)}, not its nose`);
  assert.ok(B.impacts[0].power > A.impacts[0].power);
});

test("a dent pushes the hull in around the hit and leaves the far side alone", () => {
  assert.ok(damage, "no ship damage module");
  // Two vertices: one at the tail, one at the nose of a 4 m hull centred on the origin.
  const pos = new Float32Array([0, 0.5, 2, 0, 0.5, -2]);
  const moved = damage.dent(pos, { x: 0, y: 0.5, z: 2 }, 1.2, 0.4, { x: 0, y: 0.5, z: 0 }, 1);
  assert.ok(moved >= 1);
  assert.ok(pos[2] < 2 - 0.2, `the tail vertex moved to z ${pos[2]}`);
  assert.equal(pos[5], -2, "the nose moved under a tail hit");
});

test("a piece tears off: the triangles near the hit leave the hull and become the piece", () => {
  assert.ok(damage, "no ship damage module");
  // Two triangles: one at the tail (z ~ 2), one at the nose (z ~ -2).
  const pos = new Float32Array([
    -0.3, 0, 2, 0.3, 0, 2, 0, 0.4, 2.2,
    -0.3, 0, -2, 0.3, 0, -2, 0, 0.4, -2.2,
  ]);
  const col = new Float32Array(18).fill(0.5);
  const piece = damage.tearOff(pos, col, { x: 0, y: 0, z: 2 }, 0.8);
  assert.equal(piece.positions.length, 9, "the piece is not the one tail triangle");
  // The torn triangle is collapsed in the hull (zero area), the nose triangle untouched.
  assert.ok(pos[0] === pos[3] && pos[3] === pos[6], "the torn triangle still has area in the hull");
  assert.equal(pos[9], Math.fround(-0.3));
});

test("the race world dents its own copy of each ship and drops the torn pieces on the road", () => {
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  assert.match(world, /dent\(/, "the race world never dents a ship");
  assert.match(world, /tearOff\(/, "no piece ever tears off");
  assert.match(world, /geometry\.clone\(\)/, "the karts share one geometry: a dent would show on every ship");
});

await import("../mini-sim/assets/js/ship-core.js");
const battle = await import(SRC + "game/battle/battle.ts");

test("in the faction battle a hit leaves an impact on the side the bolt came from; the scene dents and tears", () => {
  const b = battle.createBattle(7);
  const s = b.state;
  b.launch();
  const victim = s.ships.find((x) => x.faction === "mud");
  victim.hp = 99;
  // The player right behind the victim, nose on it: the bolt comes in at its tail (-forward in its own frame).
  for (let i = 0; i < 30 && !(victim.impacts || []).length; i += 1) {
    const p = victim.body.position, f = victim.body.forward;
    s.player.position = { x: p.x - f.x * 12, y: p.y - f.y * 12, z: p.z - f.z * 12 };
    s.player.forward = { ...f };
    s.player.velocity = { ...victim.body.velocity };
    b.step(1 / 30, { fire: true });
  }
  assert.ok(victim.impacts && victim.impacts.length > 0, "a fighter hit by a bolt keeps no impact");
  assert.ok(victim.impacts[0].z < -0.7, `the impact is at z ${victim.impacts[0].z.toFixed(2)}, not the tail the bolt hit`);
  const scene = readFileSync(new URL("mini-sim/first-planet/src/game/battle/battle-scene.ts", ROOT), "utf8");
  assert.match(scene, /dent\(/, "the battle never dents a ship");
  assert.match(scene, /tearOff\(/, "no piece ever tears off in the battle");
});

// Owner 30.11.2026 (on the live 0.16.65): "поломки постепенной корабля визуально тоже не вижу". A dent alone moved the
// low-poly hull too little to see from the chase camera. Now each hit also blackens and scrapes the paint around it,
// the dents go deeper, and pieces tear off at six steps of the hull, not three.
test("a hit marks the paint you can see: blackened around the hit, bare metal scraped through", () => {
  assert.ok(typeof damage.scorch === "function", "no paint marks: a hit leaves the colours as they were");
  const pos = new Float32Array([0, 0.5, 2, 0.1, 0.5, 1.9, 0, 0.5, -2]);
  const col = new Float32Array([0.8, 0.2, 0.2, 0.8, 0.2, 0.2, 0.8, 0.2, 0.2]);
  const marked = damage.scorch(col, pos, { x: 0, y: 0.5, z: 2 }, 1.2, 1);
  assert.ok(marked >= 2, "the paint near the hit is untouched");
  const lum = (i) => col[i * 3] + col[i * 3 + 1] + col[i * 3 + 2];
  assert.ok(Math.abs(lum(0) - 1.2) > 0.25, "the paint at the hit barely changed");
  assert.equal(lum(2).toFixed(3), (1.2).toFixed(3), "the far side changed too");
});

test("the race world shows damage in steps: deep dents, marks, six pieces", () => {
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  const tear = world.match(/const TEAR_AT = \[([^\]]+)\]/);
  assert.ok(tear && tear[1].split(",").length >= 6, "pieces tear off at fewer than six steps of the hull");
  assert.match(world, /scorch\(/, "the race world never marks the paint");
});
