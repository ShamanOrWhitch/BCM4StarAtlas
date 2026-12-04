// Owner 04.12.2026: "у нас фигня … что по движениям, что по паркуру … PoP classic намного лучше реализован … не
// дотягивает до уровня Battletoads and Double Dragon". The Ring pilot ran at 7.2 m/s from the first frame and stopped
// dead, jumped one fixed height whatever the press, could not jump a frame after leaving a ledge and lost a press made
// just before landing. 8- and 16-bit platformers settled these long ago: a short run-up, a jump as high as the press
// is long, a moment of grace at the edge, a press remembered just before landing, a running jump that carries further
// than a standing one. ring-feel.js holds those rules (pure maths); ring-platformer.js applies them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import "./ring-player-core.test.mjs";

const path = new URL("../mini-sim/assets/js/ring-feel.js", import.meta.url);
const load = () => {
  assert.ok(existsSync(path), "there is no ring-feel.js: the Ring pilot moves with no run-up, no grace, one jump height");
  const box = { window: {} };
  vm.createContext(box);
  vm.runInContext(readFileSync(path, "utf8"), box);
  return box.window.BCMRingFeel;
};
const G = 21, V = 8.8, DT = 1 / 60;

/** The Ring's own frame loop for one pilot on a flat floor (what updatePlayers does), with the feel applied. */
function run(F, frames) {
  const p = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, feel: F.state() };
  let peak = 0, airborneAt = -1, landedAt = -1;
  frames.forEach((input, i) => {
    p.vx = F.horizontal(p.vx, input.moveX || 0, DT, p.grounded);
    p.x += p.vx * DT;
    const ledge = input.ledge && p.grounded; // the floor ends under the pilot this frame
    if (ledge) p.grounded = false;
    if (F.jumpNow(p.feel, !!input.jumpEdge, p.grounded, DT)) { p.vy = V; p.grounded = false; }
    p.vy = F.fall(p.feel, p.vy, !!input.jump, G, DT);
    p.y += p.vy * DT;
    if (p.y <= 0 && !input.pit) { if (!p.grounded && airborneAt >= 0 && landedAt < 0) landedAt = i; p.y = 0; p.vy = 0; p.grounded = true; }
    if (!p.grounded && airborneAt < 0) airborneAt = i;
    peak = Math.max(peak, p.y);
  });
  return { ...p, peak, airborneAt, landedAt };
}
const hold = (n, input) => Array.from({ length: n }, (_, i) => ({ ...input, jumpEdge: input.jumpEdge && i === 0 }));

test("a short run-up and a short stop: no full speed on the first frame, no dead stop", () => {
  const F = load();
  const one = F.horizontal(0, 1, DT, true);
  assert.ok(one > 0 && one < 7.2 * 0.5, `the pilot is at ${one.toFixed(2)} m/s on the first frame`);
  let v = 0, t = 0;
  while (v < 7.2 * 0.98 && t < 1) { v = F.horizontal(v, 1, DT, true); t += DT; }
  assert.ok(t <= 0.2, `full speed takes ${t.toFixed(2)} s: sluggish`);
  const stop = F.horizontal(7.2, 0, DT, true);
  assert.ok(stop > 0 && stop < 7.2, "the pilot stops dead (or does not slow down) when the stick is let go");
  assert.equal(F.horizontal(7.2, 0, 0.5, true), 0, "the pilot slides on and on");
});

test("the jump is as high as the press is long; a held jump is no lower than the old one, a tap stays under 1 m", () => {
  const F = load();
  // The old Ring jump, frame by frame: vy = 8.8, then vy -= 21·dt; y += vy·dt.
  let oy = 0, ov = V, old = 0;
  for (let i = 0; i < 90; i += 1) { ov -= G * DT; oy += ov * DT; old = Math.max(old, oy); }
  const held = run(F, hold(90, { jumpEdge: true, jump: true }));
  assert.ok(held.peak >= old, `a held jump rises ${held.peak.toFixed(2)} m, the old one ${old.toFixed(2)} m`);
  const tap = run(F, [{ jumpEdge: true, jump: true }, { jump: true }, ...hold(88, {})]);
  assert.ok(tap.peak < 1.0 && tap.peak > 0.4, `a tapped jump rises ${tap.peak.toFixed(2)} m`);
});

test("coyote time: a jump a few frames after the floor ends still jumps; much later it does not", () => {
  const F = load();
  const late = (frames) => run(F, [{ ledge: true, pit: true }, ...hold(frames, { pit: true }), { jumpEdge: true, jump: true, pit: true }, ...hold(30, { jump: true, pit: true })]);
  assert.ok(late(4).vy > -2 || late(4).peak > 0.2, "a jump 4 frames after the ledge is lost");
  assert.ok(late(20).peak < 0.05, "a jump 20 frames after the ledge still jumps (that is a double jump)");
});

test("jump buffer: a press just before landing jumps on landing", () => {
  const F = load();
  // Up, then press 4 frames before touching down, and nothing more.
  const up = run(F, hold(70, { jumpEdge: true, jump: true }));
  assert.ok(up.landedAt > 0, "the first jump never lands");
  const n = up.landedAt;
  const frames = [...hold(n - 4, { jumpEdge: true, jump: true }), { jumpEdge: true, jump: true }, ...hold(40, { jump: true })];
  frames[0].jumpEdge = true;
  const b = run(F, frames);
  assert.ok(b.y > 0.5 || b.vy > 0, "the press made just before landing is lost");
});

test("a running jump carries further than a standing one", () => {
  const F = load();
  const standing = run(F, [{ jumpEdge: true, jump: true, moveX: 1 }, ...hold(80, { jump: true, moveX: 1 })]);
  const running = run(F, [...hold(30, { moveX: 1 }), { jumpEdge: true, jump: true, moveX: 1 }, ...hold(80, { jump: true, moveX: 1 })]);
  const standDist = standing.x, runDist = running.x - run(F, hold(30, { moveX: 1 })).x;
  assert.ok(runDist > standDist + 0.3, `running ${runDist.toFixed(2)} m vs standing ${standDist.toFixed(2)} m`);
});

test("the Ring uses the feel: loaded with the game, applied in the pilot's step", () => {
  const ring = readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");
  const php = readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../tools/minisim-qa/standalone-shell.html", import.meta.url), "utf8");
  assert.match(php, /bcm-ring-feel', BCM_MINI_SIM_URL \. 'assets\/js\/ring-feel\.js'/, "WordPress does not load ring-feel.js");
  assert.match(php, /'bcm-ring-platformer'[^;]*'bcm-ring-feel'/, "the Ring does not wait for ring-feel.js");
  assert.match(shell, /ring-feel\.js/, "the standalone shell does not load ring-feel.js");
  assert.match(ring, /const Feel = window\.BCMRingFeel;/, "the Ring does not read ring-feel.js");
  assert.match(ring, /Feel\.horizontal\(/, "the Ring pilot still runs at full speed from the first frame");
  assert.match(ring, /Feel\.jumpNow\(/, "the Ring pilot has no coyote time or jump buffer");
  assert.match(ring, /Feel\.fall\(/, "the Ring jump is one height whatever the press");
});
