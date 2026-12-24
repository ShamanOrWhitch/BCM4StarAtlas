// IDEA-056 step 5: the pilot kicks off a wall. Rules live in Crew Core, the wall itself is found in ring-panels.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (name) => readFileSync(new URL("../mini-sim/assets/js/" + name, import.meta.url), "utf8");
const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
box.window = box;
for (const name of ["crew-rig.js", "crew-core.js", "ring-panels.js"]) vm.runInContext(read(name), box);
const P = box.BCMRingPanels, C = box.BCMCrewCore, Feel = C.motion, DT = 1 / 60;

const row = (s, n) => Array.from({ length: n }, () => s);
const shaft = row("...M...M..........", 12);   // two walls, x 3..4 and 7..8, three open metres between them
const single = row(".......M..........", 12);
const crate = [...row("..................", 11), ".......C.........."];

/** The order of ring-platformer.js: sideways, jump, wall, fall, up or down, floor. */
function pilot(grid, x, scale = 1, g = 21, v = 8.8) {
  const body = C.crewBodyDimensions(scale);
  const p = { x, y: 0, vx: 0, vy: 0, grounded: true, facing: 1, feel: Feel.state(), kicks: [], slid: 0, peak: 0, body };
  p.frame = ({ dir = 0, jump = false, held = false }) => {
    if (dir && !(p.feel.kickRemaining > 0)) p.facing = dir;
    p.vx = Feel.horizontal(p.vx, Feel.steer(p.feel, dir), DT, p.grounded);
    const hit = P.sweepPanelBody(grid, 0, p.x, p.y, p.vx * DT, "x", body);
    p.x = hit.value; if (hit.blocked) p.vx = 0;
    const jumped = Feel.jumpNow(p.feel, jump, p.grounded, DT);
    const wall = Feel.wall(p.feel, { side: p.grounded ? 0 : P.panelWallBeside(grid, 0, p.x, p.y, body, p.facing), dir, grounded: p.grounded, jumped, vy: p.vy }, DT);
    if (jumped) { p.vy = v; p.grounded = false; }
    else if (wall.jump) { p.vy = v * Feel.FEEL.wallRise; p.vx = wall.vx; p.facing = wall.dir; p.kicks.push(wall.dir); }
    p.vy = Feel.fall(p.feel, p.vy, held || jump, g, DT);
    if (wall.slide) { p.vy = Math.max(p.vy, -Feel.FEEL.wallSlide); p.slid++; }
    const move = P.sweepPanelBody(grid, 0, p.x, p.y, p.vy * DT, "y", body);
    p.y = move.value; if (move.blocked) p.vy = 0;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.grounded = true; Feel.land(p.feel); }
    p.peak = Math.max(p.peak, p.y);
    assert.equal(P.panelBodyBlocked(grid, 0, p.x, p.y, { halfWidth: body.halfWidth - .004, height: body.height - .004 }), false, "inside a wall");
  };
  return p;
}

/** Hold into the wall ahead, press at the wall, then turn to the other one. */
function climb(grid, scale, g, v) {
  const p = pilot(grid, 5.5, scale, g, v);
  let dir = 1;
  p.frame({ dir, jump: true });
  for (let i = 0; i < 200 && !(p.grounded && i > 5); i++) {
    const side = P.panelWallBeside(grid, 0, p.x, p.y, p.body, p.facing), before = p.kicks.length;
    p.frame({ dir, held: true, jump: side === dir && p.feel.wallUsed !== side && !p.feel.buffered });
    if (p.kicks.length > before) dir = p.kicks.at(-1);
  }
  return p;
}

test("two facing walls are climbed in turn, for every body size and in heavy gravity", () => {
  for (const scale of [.48, .8, 1, 1.12]) for (const [g, v, rise] of [[21, 8.8, 4], [27, 8.2, 2.4]]) {
    const p = climb(shaft, scale, g, v);
    assert.ok(p.kicks.length >= 3, `size ${scale}, gravity ${g}: ${p.kicks.length} kicks`);
    p.kicks.forEach((d, i) => i && assert.equal(d, -p.kicks[i - 1], "the kicks alternate"));
    assert.ok(p.peak > rise, `size ${scale}, gravity ${g}: only ${p.peak.toFixed(2)} m`);
  }
});

test("one wall kicks once until a landing, so it is no ladder", () => {
  const p = pilot(single, 5.5);
  p.frame({ dir: 1, jump: true });
  let landed = false;
  for (let i = 0; i < 300 && !landed; i++) { p.frame({ dir: 1, held: true, jump: i % 6 === 0 && i < 60 }); landed = p.grounded; }
  assert.deepEqual(p.kicks, [-1]);
  for (let i = 0; i < 40; i++) p.frame({ dir: 1 });
  p.frame({ dir: 1, jump: true });
  for (let i = 0; i < 40; i++) p.frame({ dir: 1, held: true, jump: i === 10 });
  assert.deepEqual(p.kicks, [-1, -1], "a landing gives the kick back");
});

test("the kick carries the pilot away even while the stick is still held into the wall", () => {
  const p = pilot(single, 6);
  p.frame({ dir: 1, jump: true });
  while (!p.kicks.length) p.frame({ dir: 1, held: true, jump: P.panelWallBeside(single, 0, p.x, p.y, p.body, 1) === 1 });
  const from = p.x;
  for (let i = 0; i < 9; i++) p.frame({ dir: 1, held: true });
  assert.ok(from - p.x > .8, `only ${(from - p.x).toFixed(2)} m from the wall`);
});

test("pushing into a wall slows the fall; without the push the pilot falls as before", () => {
  const drop = (dir) => { const p = pilot(single, 7 - C.crewBodyDimensions(1).halfWidth - .01); p.y = 8; p.grounded = false; let n = 0; while (!p.grounded) { p.frame({ dir }); n++; } return { n, slid: p.slid }; };
  const push = drop(1), free = drop(0);
  assert.ok(push.slid > 20 && free.slid === 0);
  assert.ok(push.n > free.n * 2, `${push.n} and ${free.n} frames`);
});

test("a press just before the touch and just after leaving the wall both count, a late one does not", () => {
  const F = () => ({ ...Feel.state(), sinceGround: 1 });
  const press = (s) => Feel.jumpNow(s, true, false, DT);
  const early = F(); press(early);
  assert.equal(Feel.wall(early, { side: 0, dir: 1, vy: -1 }, DT).jump, false);
  Feel.jumpNow(early, false, false, DT);
  assert.equal(Feel.wall(early, { side: 1, dir: 1, vy: -1 }, DT).jump, true);
  for (const [gap, ok] of [[4, true], [9, false]]) {
    const s = F(); Feel.wall(s, { side: 1, dir: 1, vy: -1 }, DT);
    for (let i = 0; i < gap; i++) Feel.wall(s, { side: 0, dir: -1, vy: -1 }, DT);
    press(s);
    assert.equal(Feel.wall(s, { side: 0, dir: -1, vy: -1 }, DT).jump, ok, `${gap} frames after the wall`);
  }
  const neutral = F(); press(neutral);
  assert.equal(Feel.wall(neutral, { side: 1, dir: 0, vy: -1 }, DT).jump, false, "a jump without a direction stays a jump");
});

test("a crate at knee height is no wall", () => {
  const body = C.crewBodyDimensions(1), x = 7 - body.halfWidth - .01;
  assert.equal(P.panelWallBeside(crate, 0, x, .5, body, 1), 0);
  assert.equal(P.panelWallBeside(single, 0, x, .5, body, 1), 1);
  assert.equal(P.panelWallBeside(single, 0, 8 + body.halfWidth + .01, .5, body, 1), -1);
});

test("the Ring uses the wall rules, and not in the jet cells", () => {
  const ring = read("ring-platformer.js");
  assert.match(ring, /const wallCell = [^;]*!flightPanel && !lowGravity && !player\.hang/);
  assert.match(ring, /Feel\.steer\(player\.combat\?\.feel, locomotionInputX\)/);
  assert.match(ring, /if \(wall\?\.slide\)/);
});
