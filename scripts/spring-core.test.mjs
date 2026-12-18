import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
context.window = context;
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/spring-core.js", import.meta.url), "utf8"), context);
const S = context.BCMSpringCore;

function run(spring, seconds, dt = 1 / 60, onStep) {
  for (let t = 0; t < seconds; t += dt) { S.step(spring, dt); onStep?.(spring.value); }
}

test("push dips, rebounds past rest and settles", () => {
  const s = S.push(S.create(), -3);
  let min = 0, max = 0;
  run(s, 3, 1 / 60, (v) => { min = Math.min(min, v); max = Math.max(max, v); });
  assert.ok(min < -0.1, `dip ${min}`);
  assert.ok(max > 0.005, `rebound ${max}`);
  assert.equal(s.atRest, true);
  assert.equal(s.value, 0);
});

test("result does not depend on frame rate", () => {
  const a = S.push(S.create(), -3), b = S.push(S.create(), -3);
  for (let i = 0; i < 15; i++) S.step(a, 1 / 60);
  for (let i = 0; i < 36; i++) S.step(b, 1 / 144);
  assert.ok(Math.abs(a.value - b.value) < 0.02, `${a.value} vs ${b.value}`);
});

test("huge frame gap is capped and stays finite", () => {
  const s = S.push(S.create(), -3);
  S.step(s, 10);
  assert.ok(Number.isFinite(s.value) && Math.abs(s.value) < 1);
});

test("follower lags behind leader (secondary motion)", () => {
  const lead = S.setTarget(S.create({ stiffness: 300, damping: 20 }), 1);
  const tail = S.create({ stiffness: 80, damping: 10 });
  S.step(lead, 0.1); S.follow(tail, lead, 0.1);
  assert.ok(tail.value < lead.value, `${tail.value} < ${lead.value}`);
  for (let i = 0; i < 300; i++) { S.step(lead, 1 / 60); S.follow(tail, lead, 1 / 60); }
  assert.ok(Math.abs(tail.value - 1) < 0.01);
});
