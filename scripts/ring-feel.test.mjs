// Parkour physics belongs to Crew Core; Ring and Tower only consume the shared model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./ring-player-core.test.mjs";

const corePath = new URL("../mini-sim/assets/js/crew-core.js", import.meta.url);
function loadCore() {
  const box = { window: {}, console, Promise, Map, Set, Math, Number, String, Array, Object };
  vm.createContext(box);
  vm.runInContext(readFileSync(corePath, "utf8"), box, { filename: "crew-core.js" });
  return box.window.BCMCrewCore;
}
const DT = 1 / 60;
const G = 21;
const V = 8.8;
const hold = (n, input) => Array.from({ length: n }, (_, i) => ({ ...input, jumpEdge: !!input.jumpEdge && i === 0 }));

function run(Core, frames) {
  const F = Core.motion;
  const p = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, feel: F.state() };
  let peak = 0, landedAt = -1;
  frames.forEach((input, i) => {
    p.vx = F.horizontal(p.vx, input.moveX || 0, DT, p.grounded);
    p.x += p.vx * DT;
    if (input.ledge && p.grounded) p.grounded = false;
    if (F.jumpNow(p.feel, !!input.jumpEdge, p.grounded, DT)) { p.vy = V; p.grounded = false; }
    p.vy = F.fall(p.feel, p.vy, !!input.jump, G, DT);
    p.y += p.vy * DT;
    if (p.y <= 0 && !input.pit) {
      if (!p.grounded && landedAt < 0) landedAt = i;
      p.y = 0; p.vy = 0; p.grounded = true;
    }
    peak = Math.max(peak, p.y);
  });
  return { ...p, peak, landedAt };
}

test("Crew Core owns one run-up and braking curve for 2D and 3D consumers", () => {
  const C = loadCore();
  const F = C.motion;
  const one = F.horizontal(0, 1, DT, true);
  assert.ok(one > 0 && one < 7.2 * 0.5);
  let v = 0, t = 0;
  while (v < 7.2 * 0.98 && t < 1) { v = F.horizontal(v, 1, DT, true); t += DT; }
  assert.ok(t <= 0.2);
  const stop = F.horizontal(7.2, 0, DT, true);
  assert.ok(stop > 0 && stop < 7.2);
  assert.equal(F.horizontal(7.2, 0, 0.5, true), 0);
});

test("jump height follows press duration and keeps the full jump useful", () => {
  const C = loadCore();
  let oy = 0, ov = V, old = 0;
  for (let i = 0; i < 90; i += 1) { ov -= G * DT; oy += ov * DT; old = Math.max(old, oy); }
  const held = run(C, hold(90, { jumpEdge: true, jump: true }));
  assert.ok(held.peak >= old);
  const tap = run(C, [{ jumpEdge: true, jump: true }, { jump: true }, ...hold(88, {})]);
  assert.ok(tap.peak < 1.0 && tap.peak > 0.4);
});

test("coyote time accepts a late edge jump but expires cleanly", () => {
  const C = loadCore();
  const late = (n) => run(C, [{ ledge: true, pit: true }, ...hold(n, { pit: true }), { jumpEdge: true, jump: true, pit: true }, ...hold(30, { jump: true, pit: true })]);
  assert.ok(late(4).peak > 0.2);
  assert.ok(late(20).peak < 0.05);
});

test("jump buffer remembers the press through a landing", () => {
  const C = loadCore();
  const up = run(C, hold(70, { jumpEdge: true, jump: true }));
  assert.ok(up.landedAt > 0);
  const n = up.landedAt;
  const buffer = [...hold(n - 4, { jump: true }), { jumpEdge: true, jump: true }, ...hold(40, { jump: true })];
  const jumped = run(C, buffer);
  assert.ok(jumped.y > 0.5 || jumped.vy > 0);
});

test("Ring and Tower source their player motion from Crew Core", () => {
  const ring = readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");
  const tower = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
  const php = readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8");
  assert.match(php, /'bcm-ring-platformer'[^;]*'bcm-crew-core'/);
  assert.doesNotMatch(php, /bcm-ring-feel/);
  assert.match(ring, /window\.BCMCrewCore && window\.BCMCrewCore\.motion/);
  assert.match(ring, /Feel\.horizontal\(/);
  assert.match(ring, /Feel\.jumpNow\(/);
  assert.match(ring, /Feel\.fall\(/);
  assert.match(tower, /window\.BCMCrewCore\?\.createCrewControls/);
  assert.match(tower, /motion\.horizontal\(p\.parkour\.horizontalVelocity/);
  assert.match(tower, /motion\.jumpNow\(p\.parkour/);
  assert.match(tower, /motion\.fall\(p\.parkour/);
});


test("Crew Core owns landing reset and the bounded air-jump transition", () => {
  const C = loadCore();
  const state = C.motion.state();
  state.rising = true;
  state.cut = true;
  state.buffered = 0.12;
  state.airJumpsUsed = 2;
  C.motion.land(state);
  assert.equal(state.rising, false);
  assert.equal(state.cut, false);
  assert.equal(state.buffered, 0.12, "landing must preserve a buffered input");
  assert.equal(state.airJumpsUsed, 0, "landing resets the shared jump budget");
  assert.equal(C.motion.jumpNow(state, true, true, DT), true);
  assert.equal(state.airJumpsUsed, 1, "the ground jump is counted by Crew Core");
  assert.equal(C.motion.airJump(state, 2), 2);
  assert.equal(state.rising, true);
  assert.equal(state.buffered, 0);
  assert.equal(state.airJumpsUsed, 2);
  assert.equal(C.motion.airJump(state, 2), 0, "the shared gate must reject a third jump");
});
