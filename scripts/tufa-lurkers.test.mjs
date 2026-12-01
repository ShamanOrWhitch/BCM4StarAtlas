// IDEA-049 (owner 01.12.2026): "Там есть ещё tufa корабли в спрятанной форме, они выглядят как астероиды, нужно научить
// их разворачиваться, в общем некоторые астероиды должны быть скрытой угрозой — эту анимацию трансформации попробуй
// сделать … feist_darker_gray … идентичный к некоторым формам больших астероидов".
// The Feist Tufa's rock form (feist_gray_asteroid.glb) and the rock core of its flight form (rock_main) are one mesh:
// the same 2562 vertices and the same triangles, the core flattened. A hidden Tufa lies among the big rocks in the
// field's colour; close by (or shot) it unfolds: the rock flows into the core, the rock wings and shields slide out,
// then hull, hinges, claws, guns, engines, nozzles, and last the jets. Then it fights. Browser proof:
// scripts/tufa-unfold-probe.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise, Float32Array });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/sector-kinds.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/sector-space.js"), ctx);
  return ctx;
}

test("a Tufa sector hides its guardians as rocks; other fields now and then hide one too", () => {
  const w = page();
  const K = w.BCMSectorKinds, S = w.BCMSectorSpace;
  assert.equal(typeof S.unfoldAt, "function", "there are no hidden Tufa: every rock is just a rock");
  let tufa = null, otherWith = 0, others = 0;
  for (let x = -30; x <= 30; x += 1) for (let y = -30; y <= 30; y += 3) {
    const info = K.at(x, y);
    if (info.maze) continue;
    const plan = S.layout(info);
    if (info.kind === "tufa" && !tufa) tufa = plan;
    if (info.kind !== "tufa") { others += 1; if ((plan.lurkers || []).length) otherWith += 1; }
  }
  assert.ok(tufa, "no Tufa sector on the map to check");
  assert.ok(tufa.lurkers.length >= 3, "a Tufa sector hides fewer than three Tufa");
  assert.ok(!tufa.features.some((f) => f.kind === "guardian"), "the Tufa guardians still stand as open ships");
  for (const l of tufa.lurkers) assert.ok(l.size >= 24 && l.size <= 42, "a hidden Tufa is not the size of a big rock");
  assert.ok(otherWith > 0 && otherWith < others * 0.6, `hidden Tufa in other fields: ${otherWith} of ${others} sectors`);
});

test("the unfolding goes in order: the rock flows into the core, wings and shields out, then guns, engines, jets", () => {
  const w = page();
  const S = w.BCMSectorSpace;
  const T = S.LURKER.unfold;
  const parts = ["rock_main_1", "wing_root_5", "upper_shield_7", "hull_2", "cockpit_3", "hinge_4", "claw_6", "gun_8", "engine_9", "nozzle_10", "jet_11"];
  for (const p of parts) assert.equal(S.unfoldAt(p, 0), 0, `${p} is out before the rock moves`);
  for (const p of parts) assert.equal(S.unfoldAt(p, T), 1, `${p} is not in place when the unfolding ends`);
  const first = (p) => { for (let t = 0; t <= T; t += 0.01) if (S.unfoldAt(p, t) > 0) return t; return Infinity; };
  assert.ok(first("rock_main_1") < first("wing_root_5"), "the wings come out before the rock starts to flow");
  assert.ok(first("wing_root_5") < first("gun_8"), "the guns come out before the wings");
  assert.ok(first("gun_8") < first("jet_11"), "the jets light before the guns are out");
  assert.ok(T >= 1.8 && T <= 3.2, `the unfolding takes ${T} s: too quick to see or too slow to play`);
  assert.equal(S.unfoldAt("unknown_part", T / 2), 1, "a part the plan does not name is not out halfway through");
});

test("a hidden Tufa wakes when the ship comes close or when it is shot", () => {
  const S = page().BCMSectorSpace;
  assert.equal(S.lurkerWakes(S.LURKER.wake - 1, false), true);
  assert.equal(S.lurkerWakes(S.LURKER.wake + 1, false), false);
  assert.equal(S.lurkerWakes(900, true), true, "a shot does not wake it");
  assert.ok(S.LURKER.wake >= 100 && S.LURKER.wake <= 220);
});
