// IDEA-056 step 5: a gate in the middle of some Ring panels and a pressure plate by each door. The plate lifts the
// bars, they come down some seconds after the pilot steps off; the run must always be possible, never a gift.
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
for (let seed = 1; seed <= 400; seed += 1) {
  const panel = P.buildPanel(seed, { x: seed % 7, y: seed % 3, z: seed % 5 }, { run: seed });
  const trap = panel.traps.find((t) => t.kind === "gate");
  if (trap) found.push({ seed, panel, trap }); else plain += 1;
}
const body = (scale = 1) => C.crewBodyDimensions(scale);
/** Run on a clear floor from x towards dir after waiting `wait` seconds off the plate; where the pilot ends up. */
function run(trap, dir, wait, scale) {
  const b = body(scale), state = { bottom: 0, hold: 0 };
  let x = -7.5 * dir, vx = 0, passed = -1;
  const pilot = () => [{ x, y: 0, grounded: true, ...b }];
  for (let i = 0; i < 60; i += 1) P.gateStep(trap, state, DT, pilot());
  assert.equal(state.bottom, trap.height, "the plate does not lift the bars");
  x = -5.5 * dir;
  for (let t = 0; t < 12; t += DT) {
    P.gateStep(trap, state, DT, pilot());
    if (t < wait) continue;
    vx = Feel.horizontal(vx, dir, DT, true);
    const to = P.gateStop(trap, state, x, x + vx * DT, 0, b);
    if (to !== x + vx * DT) vx = 0;
    x = to;
    if (passed < 0 && x * dir > 1) passed = t;
    if (x * dir > 4) break;
  }
  return { x: x * dir, passed, state };
}

test("some panels have a gate, most do not; the bars reach from the floor to a lintel up to the ceiling", () => {
  assert.ok(found.length >= 40 && plain > found.length * 2, `${found.length} gates, ${plain} without`);
  for (const { seed, panel, trap } of found) {
    assert.match(panel.label, /РЕШЁТКА/);
    assert.ok(!panel.traps.some((t) => t.kind === "pendulum"), `seed ${seed}: a pendulum over the gate`);
    assert.ok(P.crossable(panel.grid) && P.physicalPanelRoute(panel.grid), `seed ${seed}: cannot be crossed`);
    panel.grid.forEach((row, i) => assert.equal(row.slice(6, 12), i < panel.rows - trap.height ? "..MM.." : "......", `seed ${seed}, row ${i}`));
    for (const x of trap.plates) assert.equal(panel.grid[panel.rows - 1][Math.floor(x + panel.half)], ".", `seed ${seed}: no floor at the plate`);
  }
});

test("a room with a hatch in the middle has no gate", () => {
  for (let seed = 1; seed <= 200; seed += 1)
    for (const [cell, opts] of [[{ x: seed, open: { yp: true } }, {}], [{ x: seed, open: { yn: true } }, {}], [{ x: seed }, { entry: true }]])
      assert.ok(!P.buildPanel(seed, cell, opts).traps.some((t) => t.kind === "gate"), `seed ${seed}`);
});

test("the bars stay up longer than the panel's own route from either plate, and not for ever", () => {
  for (const { seed, panel, trap } of found) for (const route of P.physicalPanelRoute(panel.grid, { times: [[1, 10], [16, 7]] })) {
    assert.ok(route > 1 && trap.open >= route * 1.35 + 0.5, `seed ${seed}: open ${trap.open}, route ${route}`);
    assert.ok(trap.open < 12, `seed ${seed}: open ${trap.open} s`);
  }
});

test("a pilot who runs at once gets through both ways, one who dawdles meets shut bars", () => {
  const trap = found.map((f) => f.trap).sort((a, b) => a.open - b.open)[0];
  for (const scale of [0.8, 1, 1.12]) for (const dir of [1, -1]) {
    assert.ok(run(trap, dir, 0, scale).passed > 0, `scale ${scale}, dir ${dir}: the bars shut in his face`);
    const late = run(trap, dir, trap.open + 2, scale);
    assert.ok(late.passed < 0 && late.x < 0, `scale ${scale}, dir ${dir}: walked through shut bars`);
  }
});

test("the bars stop a dash on a slow frame and a jump, and never come down through a pilot", () => {
  const trap = found[0].trap, b = body(), shut = { bottom: 0, hold: 0 };
  for (const y of [0, 0.9, 1.84]) for (const dir of [1, -1])
    assert.ok(P.gateStop(trap, shut, -2 * dir, 3 * dir, y, b) * dir < 0, `y ${y}, dir ${dir}`);
  const state = { bottom: trap.height, hold: 0 };
  const under = [{ x: 0.1, y: 0, grounded: true, ...b }];
  for (let i = 0; i < 300; i += 1) P.gateStep(trap, state, DT, under);
  assert.ok(state.bottom >= b.height, "the bars went through the pilot");
  assert.equal(P.gateStop(trap, state, 0.1, 0.3, 0, b), 0.3, "the pilot under the bars cannot leave");
  for (let i = 0; i < 300; i += 1) P.gateStep(trap, state, DT, []);
  assert.equal(state.bottom, 0);
});

test("one pilot on a plate holds the bars for the other", () => {
  const trap = found[0].trap, state = { bottom: 0, hold: 0 };
  for (let i = 0; i < 60 * 30; i += 1) P.gateStep(trap, state, DT, [{ x: -7.4, y: 0, grounded: true, ...body() }, { x: 4, y: 0, grounded: true, ...body() }]);
  assert.equal(state.bottom, trap.height);
});

test("the Ring draws the gate, moves it and lets it stop the pilot", () => {
  const ring = read("ring-platformer.js");
  assert.match(ring, /ring-cell-gate-plate/);
  assert.match(ring, /gateStep\(gate\.trap, gate\.state, step, bodies\)/);
  assert.match(ring, /BCMRingPanels\.gateStop\(path\.gate\.trap/);
  assert.match(ring, /gate:entry\.gate/, "a panel from the cache loses its gate");
});
