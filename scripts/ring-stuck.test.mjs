// Owner 24.12.2026 (played 0.17.660): "стоит мне куда-то к какому-то кубику подойти, я к нему прилипаю и всё, не могу от
// него отлипнуть … персонаж проникает сквозь текстуру и там застревает".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (name) => readFileSync(new URL("../mini-sim/assets/js/" + name, import.meta.url), "utf8");
const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
box.window = box;
for (const name of ["crew-rig.js", "crew-core.js", "ring-panels.js"]) vm.runInContext(read(name), box);
const P = box.BCMRingPanels, C = box.BCMCrewCore, Feel = C.motion, DT = 1 / 60;

/** One pilot in one cell, moved in the order of ring-platformer.js: sideways, up or down, landing, ledge. */
function pilot(panel, x, scale = 1, old = false) {
  const body = C.crewBodyDimensions(scale), grid = panel.grid, half = grid[0].length / 2;
  const floor = { minX: -half, maxX: half, y: 0, cellRoom: true };
  const platforms = [floor, ...panel.platforms.map((p) => ({ ...p, cellPanel: true }))];
  const p = { x, y: 0, vx: 0, vy: 0, grounded: true, hang: null, regrab: 0, facing: 1, support: null, feel: C.createCrewPlayer().feel };
  const holds = (q, at) => old ? at >= q.minX && at <= q.maxX : P.panelSupports(q, at, body);
  const clear = (cx, cy, d = body) => !P.panelBodyBlocked(grid, -half, cx, cy, d);
  p.inside = () => !p.hang && P.panelBodyBlocked(grid, -half, p.x, p.y, { halfWidth: body.halfWidth - .004, height: body.height - .004 });
  p.frame = (input) => {
    p.regrab = Math.max(0, p.regrab - DT);
    if (input.dir && !p.hang) p.facing = input.dir;
    let from = p.x;
    p.vx = p.hang ? 0 : Feel.horizontal(p.vx, input.dir, DT, p.grounded);
    if (!p.hang) {
      const goal = Math.max(-half + .35, Math.min(half - .35, from + p.vx * DT)), step = goal - from;
      if (!old) { const free = P.freePanelBody(grid, -half, from, p.y, body); if (free.moved) { from = free.x; p.y = free.y; } }
      const hit = P.sweepPanelBody(grid, -half, from, p.y, step, "x", body);
      p.x = hit.value; if (hit.blocked) p.vx = 0;
      const y0 = p.y;
      if (Feel.jumpNow(p.feel, input.jump, p.grounded, DT)) { p.vy = 8.8; p.grounded = false; p.support = null; }
      p.vy = Feel.fall(p.feel, p.vy, input.held, 21, DT);
      p.y += p.vy * DT;
      if (p.vy > 0) { const up = P.sweepPanelBody(grid, -half, p.x, y0, p.y - y0, "y", body); p.y = up.value; if (up.blocked) p.vy = 0; }
      if (p.vy <= 0) {
        const land = platforms.filter((q) => holds(q, p.x) && y0 >= q.y && p.y <= q.y).sort((a, b) => b.y - a.y)[0];
        if (land) { p.y = land.y; p.vy = 0; p.grounded = true; p.support = land; Feel.land(p.feel); } else p.grounded = false;
      }
    }
    const at = (h) => platforms.find((q) => q.cellPanel && Math.abs(q.y - h.top) < .02 && h.edgeX + h.dir * body.standOffset >= q.minX && h.edgeX + h.dir * body.standOffset <= q.maxX);
    const low = old ? .01 : body.hangDrop;
    const step = C.crewLedgeStep({ ...p, vy: p.vy, bodyScale: scale, regrab: p.regrab }, { jumpEdge: input.jump, dir: input.dir, climb: false, drop: false },
      (cx, cy, dir, s) => C.crewFindLedge(platforms.filter((q) => q.cellPanel && q.y >= low), cx - dir * .5 * s, cy, dir, s), DT,
      (h) => !!at(h) && clear(h.edgeX + h.dir * body.standOffset, h.top), clear);
    if (step) { p.hang = step.hang; p.x = step.x; p.y = step.y; p.vy = step.vy; p.grounded = step.grounded; p.vx = 0; if (step.dropped) p.regrab = .3; }
    if (p.grounded && p.support?.y > 0 && !holds(p.support, p.x)) { p.grounded = false; p.vy = -.2; p.support = null; }
  };
  return p;
}
const cube = { grid: ["..................", "..................", "..................", "..................", "........M.........", "........M........."], platforms: [{ minX: -1, maxX: 0, y: 2 }] };

test("walking off a cube lands beside it and the pilot walks on, for every body size", () => {
  const walk = (scale, old) => {
    const p = pilot(cube, -.5, scale, old); p.y = 2;
    let worst = 0;
    for (let i = 0; i < 240; i++) { p.frame({ dir: 1 }); worst = Math.max(worst, p.inside() ? 1 : 0); }
    return { x: p.x, worst };
  };
  assert.ok(walk(1, true).worst && walk(1, true).x < 2, "the harness no longer shows the owner's bug");
  for (const scale of [.48, .8, 1, 1.12]) {
    const now = walk(scale, false);
    assert.equal(now.worst, 0, `size ${scale} sinks into the cube`);
    assert.ok(now.x > 6, `size ${scale} stays at the cube: ${now.x}`);
  }
});

test("a body left inside a cube comes out, and never through the floor or a wall", () => {
  const body = C.crewBodyDimensions(1), grid = cube.grid;
  assert.equal(P.freePanelBody(grid, 0, 4, 0, body).moved, false);
  for (let x = 7.7; x <= 9.3; x += .1) for (const y of [0, .4, 1.2, 1.9]) {
    const out = P.freePanelBody(grid, 0, x, y, body);
    assert.equal(P.panelBodyBlocked(grid, 0, out.x, out.y, body), false, `still inside at ${x}, ${y}`);
    assert.ok(out.y >= 0 && out.x > 0 && out.x < 18 && Math.hypot(out.x - x, out.y - y) < 1.5);
  }
  const corner = ["......", "......", "......", "......", "M.....", "M....."];
  assert.ok(P.freePanelBody(corner, 0, .4, 0, body).x >= 1, "pushed into the wall");
});

test("a cube beside a standing pilot is a wall, not a floor", () => {
  const body = C.crewBodyDimensions(1), top = { minX: 0, maxX: 1, y: 1, cellPanel: true };
  assert.equal(P.panelSupports(top, -body.halfWidth, body), false);
  assert.equal(P.panelSupports(top, -.2, body), true);
  assert.equal(P.panelSupports({ ...top, gone: true }, .5, body), false);
  const p = pilot(cube, -3);
  for (let i = 0; i < 120; i++) p.frame({ dir: 1 });
  assert.ok(p.y === 0 && p.x < -1.3, "walks into the cube");
  for (let i = 0; i < 60; i++) p.frame({ dir: -1 });
  assert.ok(p.x < -4, "cannot walk away from the cube: " + p.x);
});

test("random play in generated cells never leaves the pilot inside a block or unable to move", () => {
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let oldInside = 0;
  for (const old of [true, false]) for (let cell = 0; cell < 24; cell++) {
    const panel = P.buildPanel(100 + cell, { x: cell, y: cell % 3, z: 1, open: { xn: true, xp: true } }, { run: 1 });
    const p = pilot(panel, panel.grid[0].length / -2 + .8, [.48, 1, 1.12][cell % 3], old);
    let dir = 1, held = false, inside = 0;
    for (let i = 0; i < 1500; i++) {
      if (rnd() < .03) dir = rnd() < .15 ? 0 : rnd() < .5 ? -1 : 1;
      const jump = rnd() < .04; held = jump || held && rnd() > .08;
      p.frame({ dir, jump, held });
      if (p.inside()) inside++;
    }
    if (old) { oldInside += inside; continue; }
    assert.equal(inside, 0, `cell ${cell} (${panel.chunks}): inside a block for ${inside} frames`);
    if (p.hang) for (let i = 0; i < 40; i++) p.frame({ dir: -p.hang?.dir || 0 });
    for (let i = 0; i < 60; i++) p.frame({ dir: 0 });
    const x = p.x; let reach = 0;
    for (const way of [-1, 1]) for (let i = 0; i < 40; i++) { p.frame({ dir: way, jump: i === 5, held: i > 4 }); reach = Math.max(reach, Math.abs(p.x - x), Math.abs(p.y)); }
    assert.ok(reach > .15, `cell ${cell} (${panel.chunks}): stuck at ${x}, ${p.y}`);
  }
  assert.ok(oldInside > 0, "the harness no longer shows the owner's bug");
});

test("holding the direction on an edge grips it, then pulls the pilot up, for every body size (IDEA-152)", () => {
  for (const scale of [.48, .8, 1, 1.12]) for (const dir of [-1, 1]) {
    const d = C.crewBodyDimensions(scale), ledge = () => ({ top: 2, edgeX: 0 });
    const run = (input) => {
      let a = { x: -dir * d.hangOffset, y: 2 - d.hangDrop, vy: -1, facing: dir, grounded: false, bodyScale: scale };
      const phases = [];
      for (let i = 0; i < 120; i++) {
        a = { ...a, ...C.crewLedgeStep(a, { dir: input(i) }, ledge, DT) };
        phases.push(a.hang ? a.hang.pulling ? "pull" : "grip" : a.climbed ? "up" : "off");
        if (!a.hang) break;
      }
      return { a, phases, grip: phases.filter((x) => x === "grip").length };
    };
    const held = run(() => dir);
    assert.deepEqual([...new Set(held.phases)], ["grip", "pull", "up"], `size ${scale}`);
    assert.ok(held.grip >= 12 && held.grip <= 18, `the grip lasts ${held.grip} frames`);
    assert.ok(held.a.grounded && held.a.y === 2);
    assert.deepEqual([...new Set(run((i) => i ? 0 : dir).phases)], ["grip"], "without a direction the pilot hangs on");
    assert.equal(run((i) => i < 5 ? dir : -dir).phases.at(-1), "off", "the other way still lets go");
    assert.deepEqual([...new Set(run((i) => i % 10 < 8 ? dir : 0).phases)], ["grip"], "short taps do not add up to a pull");
  }
});

test("both hands reach for the edge while the pilot grips it", () => {
  const core = read("crew-core.js");
  assert.match(core, /const contact = isArm && grip && \(!grip\.pulling \|\| grip\.progress < 0\.47\) \? crewGripPose/);
});

test("the Ring uses these rules, and no block lower than a hanging body is grabbed", () => {
  const ring = read("ring-platformer.js");
  assert.match(ring, /freePanelBody\(path\.panelGrid,path\.homeX-path\.half,previousX,player\.worldY,body\)/);
  assert.equal(ring.match(/BCMRingPanels\.panelSupports\(/g).length, 2);
  assert.match(ring, /p\.y>=Math\.max\(\.01,drop\)/);
});

test("a pilot with a weapon holds it: the leading forearm points ahead and the hand is at the grip", () => {
  const core = read("crew-core.js"), ring = read("ring-platformer.js");
  assert.match(ring, /holding: !player\.hang && !\(player\.combat && player\.combat\.attack\)/);
  assert.match(core, /isArm && aim \? aim \* \(k === lead \? 1\.3 : 1\.05 \* held\.support\)/);
});
