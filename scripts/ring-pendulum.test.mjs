// IDEA-056 step 5: a pendulum blade in some Ring panels. It must be passable on foot by a pilot who picks the
// moment, must hit one who stands under it, and must leave safe floor on both sides.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (name) => readFileSync(new URL("../mini-sim/assets/js/" + name, import.meta.url), "utf8");
const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
box.window = box;
for (const name of ["crew-rig.js", "crew-core.js", "ring-panels.js"]) vm.runInContext(read(name), box);
const P = box.BCMRingPanels, C = box.BCMCrewCore, Feel = C.motion, DT = 1 / 60;

const found = [];
let plain = 0;
for (let seed = 1; seed <= 300; seed += 1) {
  const panel = P.buildPanel(seed, { x: seed % 7, y: seed % 3, z: seed % 5 }, { run: seed });
  const trap = panel.traps.find((t) => t.kind === "pendulum");
  if (trap) found.push({ seed, panel, trap }); else plain += 1;
}
const trap = found[0]?.trap;

test("some panels have a pendulum, most do not; the panel stays crossable and the swing meets no block", () => {
  assert.ok(found.length >= 45 && plain > found.length, `${found.length} pendulums, ${plain} plain panels`);
  for (const { seed, panel, trap: t } of found) {
    assert.ok(P.crossable(panel.grid) && P.physicalPanelRoute(panel.grid), `seed ${seed}: cannot be crossed`);
    assert.match(panel.label, /МАЯТНИК/);
    for (let s = 0; s < t.period; s += 0.02) {
      const at = P.pendulumAt(t, s), r = t.radius;
      assert.ok(!P.panelBodyBlocked(panel.grid, -panel.half, at.x, at.y - r, { halfWidth: r, height: r * 2 }), `seed ${seed}: blade inside a block`);
    }
  }
});

test("a room with a hatch in the middle never has a pendulum over the arrival place", () => {
  for (let seed = 1; seed <= 200; seed += 1)
    for (const [cell, opts] of [[{ x: seed, open: { yp: true } }, {}], [{ x: seed, open: { yn: true } }, {}], [{ x: seed }, { entry: true }]])
      assert.ok(!P.buildPanel(seed, cell, opts).traps.some((t) => t.kind === "pendulum"), `seed ${seed}`);
});

test("the outer thirds are safe to wait on; the middle is not", () => {
  for (const scale of [0.8, 1, 1.12]) {
    const body = C.crewBodyDimensions(scale);
    let middle = 0;
    for (let s = 0; s < trap.period; s += 0.01) {
      for (const x of [-9, -5, -3.1, 3.1, 5, 9]) assert.ok(!P.pendulumHits(trap, s, x, 0, body), `x ${x}, scale ${scale}`);
      if (P.pendulumHits(trap, s, 0, 0, body)) middle += 1;
    }
    assert.ok(middle > 10, "a pilot standing in the middle is never hit");
  }
});

test("a pilot on foot gets past in either direction with a fair choice of moments, and not at every moment", () => {
  for (const scale of [0.8, 1, 1.12]) for (const dir of [1, -1]) {
    const body = C.crewBodyDimensions(scale);
    let clean = 0, total = 0, best = 0, run = 0;
    for (let start = 0; start < trap.period * 2; start += 0.02, total += 1) {
      let x = -3.1 * dir, vx = 0, hit = false;
      for (let t = start; x * dir < 3.1 && t < start + 4; t += DT) {
        vx = Feel.horizontal(vx, dir, DT, true);
        x += vx * DT;
        if (P.pendulumHits(trap, t, x, 0, body)) { hit = true; break; }
      }
      if (hit) run = 0; else { clean += 1; run += 1; best = Math.max(best, run); }
    }
    assert.ok(best * 0.02 >= 0.25, `scale ${scale}, dir ${dir}: the window is only ${(best * 0.02).toFixed(2)} s`);
    assert.ok(clean / total < 0.8, "the pendulum can be ignored");
  }
});

test("the Ring draws the pendulum, turns it and lets it hurt", () => {
  const ring = read("ring-platformer.js");
  assert.match(ring, /ring-cell-pendulum/);
  assert.match(ring, /rotation\.z = window\.BCMRingPanels\.pendulumAt\(/);
  assert.match(ring, /pendulumHits\([\s\S]{0,400}damagePlayer\(player, now, bladeX\)/);
  assert.match(ring, /pendulums:entry\.pendulums/, "a panel from the cache loses its pendulum");
});

test("BUG-133: on a slow computer the blade waits for the pilot: the moment that is safe at 60 frames a second is safe at 5", () => {
  const ring = read("ring-platformer.js");
  const code = ring.slice(ring.indexOf("      function holdFlightClocks("), ring.indexOf("      function rememberRingPanel("));
  const { holdFlightClocks, ringTrapTime } = new Function(code + ";return {holdFlightClocks,ringTrapTime}")();
  const body = C.crewBodyDimensions(1);
  // The pilot runs under the blade, a frame moves him by 0.05 s at most; is he hit when he starts at this moment?
  const hit = (start, fps, hold) => {
    const plate = { crumbleAt: start * 1000 + 1 }, path = { crumbles: [plate], panelCache: new Map([["here", { crumbles: [plate], flight: null }]]) };
    const real = 1000 / fps, dt = Math.min(0.05, real / 1000);
    let now = start * 1000, x = -3.2, lived = 0;
    while (x < 3.2) {
      now += real; lived += dt * 1000;
      if (hold) holdFlightClocks(path, real - dt * 1000);
      x += 6 * dt;
      if (P.pendulumHits(trap, ringTrapTime(path, now), x, 0, body)) return true;
    }
    if (hold) assert.ok(Math.abs(now - plate.crumbleAt + 1 - lived) < 0.01, "a touched plate ages by the pilot's time, once a frame");
    return false;
  };
  const starts = Array.from({ length: 140 }, (_, i) => i * trap.period / 140), hits = (fps, hold) => starts.map((s) => hit(s, fps, hold));
  const smooth = hits(60, true), differs = (list) => list.filter((h, i) => h !== smooth[i]).length;
  assert.ok(smooth.includes(true) && smooth.includes(false), "a moment to wait for, a moment to go");
  const held = [20, 10, 5, 3].map((fps) => differs(hits(fps, true))), wall = [10, 5, 3].map((fps) => differs(hits(fps, false)));
  assert.ok(Math.max(...held) <= 14, `held clock: ${held}`);
  assert.ok(Math.min(...wall) > 28, `wall clock: ${wall}`);
  // Every trap of the room reads the room's clock.
  const traps = ring.slice(ring.indexOf("// Traps of the panel: plates crumble"), ring.indexOf("// In the Orbiter pit the fall ends"));
  assert.equal(/now \/ 1000/.test(traps), false);
  assert.match(traps, /gate\.updated \? Math\.min\(0\.05,/);
});
