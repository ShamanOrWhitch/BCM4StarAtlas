// Owner 16.12.2026: Ring and SupaFlex creatures live in Tower too, with their own moves; each planet its own.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
require("../mini-sim/assets/js/ring-mobs.js");
const M = globalThis.BCMRingMobs;
require("../mini-sim/tower/assets/js/tower-creatures.js");
const T = globalThis.BCMTowerCreatures;

const route = [];
for (let level = 0; level < 40; level++) route.push({ level, sector: level % 18, surface: level % 7 === 0 ? "ice" : "platform", route: true, object: null });
route.push({ level: 20, sector: 5, surface: "lift", route: true, object: null });

test("every planet uses only real Ring mob kinds, and the planets differ", () => {
  const sets = new Set();
  for (const planet of ["first", "pearce", "ioki", "fable", "opus", "akenat"]) {
    const kinds = T.roster(planet).kinds;
    for (const k of kinds) assert.ok(M.KINDS.includes(k), planet + ": " + k);
    sets.add(kinds.join());
    assert.ok(T.label(kinds[0]).length > 2);
  }
  assert.equal(sets.size, 6);
});

test("plan spaces creatures down the route and skips start, bottom, lifts and objects", () => {
  const cells = route.concat([{ level: 30, sector: 3, surface: "platform", route: true, object: "box" }]);
  const plan = T.plan(cells, { levels: 40, seed: 7, planet: "opus" });
  assert.ok(plan.length >= 6 && plan.length <= 10, "count " + plan.length);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i - 1].level - plan[i].level >= 4);
  for (const s of plan) {
    assert.ok(s.level >= 3 && s.level <= 36);
    const cell = cells.find((c) => c.level === s.level && c.sector === s.sector);
    assert.ok(cell && cell.surface !== "lift" && !cell.object);
    if (cell.surface === "ice") assert.equal(s.kind, "ice");
  }
  assert.deepEqual(plan, T.plan(cells, { levels: 40, seed: 7, planet: "opus" }), "same seed, same tower");
});

test("a walking pig throws the Crew off; a stomp from above knocks it", () => {
  const mob = M.create("base", { offset: 0, dir: 1, limit: 1 });
  const out = mob.step(0.016, { targetOffset: 0.2, targetY: 0, near: true });
  const knock = T.contact(out, { offset: out.offset + 0.2, y: 0, vy: 0 });
  assert.equal(knock?.type, "knock");
  assert.equal(knock.dir, 1);
  const stomp = T.contact(out, { offset: out.offset, y: out.box.y1 - 0.1, vy: -6 });
  assert.equal(stomp?.type, "stomp");
  assert.equal(T.contact(out, { offset: out.offset + 3, y: 0, vy: 0 }), null);
});

test("the spiky pig cannot be stomped", () => {
  const out = M.create("spiky", { offset: 0, limit: 1 }).step(0.016, {});
  assert.equal(T.contact(out, { offset: out.offset, y: out.box.y1 - 0.1, vy: -6 })?.type, "knock");
});

test("the tank's shell along the floor throws a Crew who did not jump it", () => {
  const mob = M.create("tank", { offset: 0, dir: 1, limit: 1, chargeLimit: 1.3 });
  let shell = null;
  for (let i = 0; i < 400 && !shell; i++) {
    const out = mob.step(0.02, { targetOffset: 1.2, targetY: 0, near: true });
    shell = (out.hazards || []).find((h) => h.kind === "shell") ? out : null;
  }
  assert.ok(shell, "the tank fires within 8 s of seeing the Crew");
  const h = shell.hazards.find((x) => x.kind === "shell");
  const mid = (h.x0 + h.x1) / 2;
  assert.equal(T.contact({ ...shell, box: null }, { offset: mid, y: 0, vy: 0 })?.type, "knock");
  assert.equal(T.contact({ ...shell, box: null }, { offset: mid, y: 1.2, vy: 0 }), null, "jumped over");
});

test("a knocked pig does not come back on top of a Crew standing on its spot", () => {
  assert.equal(T.mayReturn(0.3, [{ offset: 0.3, y: 0 }]), false, "standing there");
  assert.equal(T.mayReturn(0.3, [{ offset: 9, y: 0 }, { offset: -0.5, y: 1.2 }]), false, "the second Crew jumps over it");
  assert.equal(T.mayReturn(0.3, [{ offset: 3, y: 0 }]), true, "stepped aside");
  assert.equal(T.mayReturn(0.3, [{ offset: 0.3, y: -4 }]), true, "already a floor below");
  assert.equal(T.mayReturn(0.3, []), true);
});

test("Tower keeps a knocked pig away while its spot is taken, then brings it back", () => {
  const src = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
  const a = src.indexOf("function updateCreatures("), b = src.indexOf("const TOWER_SHELLS", a);
  assert.ok(a >= 0 && b > a);
  const p = { angle: 0, y: 0, vy: 0 };
  let spawned = 0;
  const c = { cell: {}, kind: "base", offset: 0, down: 0.05, mesh: { visible: true, position: { set() {} }, rotation: {}, scale: { set() {} }, material: {} }, hazards: [] };
  const update = Function("window", "creatures", "players", "spawnCreatureMob",
    "const tower={},mode='solo',doorTransit=[false,false];const creatureFrame=()=>({angle:0,r:10,floor:0,half:2});" +
    "const drawCreatureHazards=()=>{};const angleDelta=(x,y)=>x-y;" + src.slice(a, b) + ";return updateCreatures")(
    { BCMTowerCreatures: T }, [c], [p, {}], () => { spawned++; c.mob = { step: () => ({ offset: 0, y: 0, height: 1, width: 1, facing: 1, hp: 1, hazards: [] }) }; });
  for (let i = 0; i < 60; i++) update(0.1);
  assert.equal(spawned, 0, "six seconds on the spot: no pig");
  assert.ok(c.down > 0);
  p.angle = 0.4;
  for (let i = 0; i < 5 && !spawned; i++) update(0.1);
  assert.equal(spawned, 1);
});
