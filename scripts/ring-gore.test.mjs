// IDEA-155 (owner 26.12.2026): "пролетала кровь на стенах, сзади него появлялась, и чтобы выстрелы было видно в стене, в монстре".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const c = vm.createContext({ Math, Number, Array, Object, JSON, String });
c.window = c;
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/ring-mobs.js", import.meta.url), "utf8"), c);
const M = c.BCMRingMobs;

function land(burst, dt = 1 / 60, env = {}) {
  const marks = [], flying = [...burst];
  for (let i = 0; i < 5 / dt && flying.length; i += 1) for (let k = flying.length - 1; k >= 0; k -= 1) {
    const mark = M.goreStep(flying[k], dt, env);
    if (mark) { marks.push(mark); flying.splice(k, 1); }
  }
  return { marks, left: flying };
}

test("a hit marks the wall behind the mob, on the far side from the shooter", () => {
  for (const dir of [1, -1]) for (let seed = 1; seed < 30; seed += 1) {
    const wall = land(M.goreBurst({ x: 0, y: 0.8, z: 0.45, dir, seed })).marks.filter((m) => m.surface === "wall");
    assert.ok(wall.length >= 2, "seed " + seed + ": the wall stays clean");
    assert.ok(wall.every((m) => m.x * dir > 0 && m.y > 0 && m.z === -1.5), "blood flies back at the shooter");
  }
});
test("a slow computer gets the same spray", () => {
  const at = (dt) => land(M.goreBurst({ x: 0, y: 0.8, z: 0.45, down: true, seed: 5 }), dt).marks.filter((m) => m.surface === "wall").length;
  assert.ok(Math.abs(at(1 / 60) - at(1 / 8)) <= 3, at(1 / 60) + " against " + at(1 / 8));
});
test("the insides of a dead mob fall out, bounce and lie on the floor", () => {
  const { left } = land(M.goreBurst({ x: 0, y: 0.8, z: 0.45, down: true, seed: 7 }));
  assert.equal(left.length, 8);
  assert.ok(left.every((p) => p.chunk && p.rest && p.y >= 0 && p.y < 0.2 && Math.abs(p.x) < 4));
  assert.equal(M.goreBurst({ x: 0, y: 0.8, seed: 7 }).filter((p) => p.chunk).length, 0, "a wound alone drops nothing");
});
test("a block stops the blood, and its top takes a mark", () => {
  const solid = (x, y) => x > 0.6 && y < 0.5;
  const { marks } = land(M.goreBurst({ x: 0, y: 0.8, z: 0.45, down: true, seed: 3 }), 1 / 60, { wallZ: -99, solid });
  assert.ok(marks.some((m) => m.surface === "floor" && m.x > 0.6 && m.y >= 0.5), "nothing on the block");
  assert.ok(marks.every((m) => m.surface === "gone" || !solid(m.x, m.y)), "a mark inside a block");
});
test("each kind bleeds its own colour and a crystal crab is not red", () => {
  const seen = new Set([...M.KINDS].map((kind) => M.goreLook(kind).blood));
  assert.equal(seen.size, M.KINDS.length);
  assert.notEqual(M.goreLook("base", "teal").blood, M.goreLook("base").blood);
});
