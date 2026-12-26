import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../mini-sim/assets/js/warp-bridge.js", import.meta.url), "utf8");
const canvas = () => { const c = { width: 0, height: 0, draws: 0 }; c.getContext = () => ({ drawImage() { c.draws += 1; } }); return c; };
const window = {};
runInNewContext(source, { window, document: { createElement: canvas } });
const { ringAt, ringFactor, drawRingBreak } = window.BCMWarpBridge.flight;

test("IDEA-154: the ring changes three times in a jump, never at its start or end", () => {
  for (let seed = -40; seed < 400; seed += 1) {
    const shapes = new Set(), breaks = new Set();
    for (let t = 0; t <= 42; t += 0.05) {
      const ring = ringAt(t, seed * 7919);
      if (ring.k >= 0) { breaks.add(ring.index); assert.ok(t > 8 && t < 36, "break at " + t); }
      else shapes.add(ring.to);
    }
    assert.deepEqual([...shapes].sort(), ["hexagon", "petals", "round", "square"]);
    assert.equal(breaks.size, 3);
  }
});

test("IDEA-154: the wall never jumps and never shrinks onto the ship", () => {
  for (const seed of [1, 22, 333]) for (let a = -7; a < 7; a += 0.13) {
    let last = ringFactor(ringAt(0, seed), a);
    assert.equal(last, 1);
    for (let t = 1 / 60; t < 42; t += 1 / 60) {
      const now = ringFactor(ringAt(t, seed), a);
      assert.ok(now > 0.7 && now <= 1.0001, String(now));
      assert.ok(Math.abs(now - last) < 0.02, `jump ${last} -> ${now} at ${t}`);
      last = now;
    }
  }
});

test("IDEA-154: a rock hidden behind the squares does not hit the ship", () => {
  const hit = { x: 640, y: 660, px: 40, damage: 6, depth: 1, angle: 1.5, size: "large" };
  const core = { drawWarpSpaceAsteroids: () => ({ drawn: 1, near: 0, hits: [hit] }), warpSpacePanelVisible: () => false };
  const flight = window.BCMWarpBridge.flight, g = new Proxy({}, { get: (t, k) => t[k] ?? (() => {}) });
  window.BCMWarpSpace = core;
  const run = (rocksHidden, t) => { flight.resetImpacts(); return flight.drawArt(g, { point: () => ({ x: 0, y: 0 }), w: 1280, h: 720, t, elapsed: t / 1000, rocksHidden, ship: { x: 640, y: 660, size: 28, angle: 1.5, depth: 1 } }).impacts; };
  flight.configure({ density: 1 });
  assert.equal(run(false, 5000), 1, "a seen rock hits");
  assert.equal(run(true, 9000), 0);
});

test("IDEA-154: squares are drawn only during a break, stay finite and leave the way ahead open", () => {
  const drawn = [];
  const g = { canvas: { width: 1280, height: 720 }, save() {}, restore() {}, fillRect(...v) { drawn.push(v); },
    drawImage(image, ...v) { drawn.push(v); } };
  const view = { w: 1280, h: 720, x: 640, y: 360, radius: 313 };
  assert.equal(drawRingBreak(g, { ...view, ring: ringAt(2, 5) }), 0);
  assert.equal(drawn.length, 0);
  let most = 0;
  for (let k = 0; k < 1; k += 0.02) for (const low of [false, true]) {
    const count = drawRingBreak(g, { ...view, low, ring: { index: 1, k } });
    if (!low) most = Math.max(most, count);
  }
  assert.ok(most > 200 && most < 2500, "squares in one frame: " + most);
  assert.ok(drawn.flat().every(Number.isFinite));
  // Cells taken from the picture are never the far end of the tube.
  drawn.length = 0;
  drawRingBreak(g, { ...view, ring: { index: 1, k: 0.19 } });
  for (const [c, r] of drawn) assert.ok(Math.hypot((c + 0.5) * 1280 / 48 - 640, (r + 0.5) * 720 / 27 - 360) > 313 * 0.4);
});
