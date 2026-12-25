// IDEA-056 step 6: the hostile balloon of a flight panel. Feet from above pop it, any other
// touch throws the pilot back; the room can always be crossed without touching it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const read = (n) => fs.readFileSync(new URL("../mini-sim/assets/js/" + n, import.meta.url), "utf8");
// In this context: the crossing search is some 30 times slower in a sandboxed one.
vm.runInThisContext(read("ring-panels.js"));
const P = globalThis.BCMRingPanels, DT = 1 / 60;
const rooms = Array.from({ length: 24 }, (_, i) => P.buildFlightPanel(i + 1, { x: i % 5, y: 1, z: 3 }, { run: 1 }));

test("every flight room has a balloon clear of the door pads, the gates and the ceiling", () => {
  const sides = new Set();
  rooms.forEach(({ flight: F }, i) => {
    const b = F.balloon;
    sides.add(Math.sign(b.x));
    for (let t = 0; t < 14; t += 0.1) {
      const at = P.balloonAt(b, t);
      assert.ok(at.x - b.radius > F.pit.minX && at.x + b.radius < F.pit.maxX, `room ${i}: over a pad`);
      for (const g of F.gates) assert.ok(Math.abs(at.x - g.x) > b.radius + g.width / 2, `room ${i}: inside a gate`);
      assert.ok(at.y - b.radius > 0.4 && at.y + b.radius + 1.7 < F.ceilingY - 0.5, `room ${i}: no way over it`);
    }
  });
  assert.equal(sides.size, 2, "the balloon is always by the same door");
});

test("rooms are crossed both ways without touching the balloon", () => {
  rooms.forEach((panel, i) => {
    for (const [t, direction] of [[0, 1], [1.1, 1], [2.2, -1], [3.3, -1]])
      assert.ok(P.flightCrossable(panel, t, { direction }).ok, `room ${i}, time ${t}, direction ${direction}`);
  });
});

// The pilot flies a straight line at the balloon until the first touch.
function fly(b, from, v, t = 0) {
  let { x, y } = from;
  for (let i = 0; i < 240; i += 1, t += DT) {
    const y0 = y;
    x += v.x * DT; y += v.y * DT;
    const touch = P.balloonTouch(b, t, t + DT, y0, x, y);
    if (touch) return touch;
  }
  return null;
}

test("a drop from above pops it at any moment of its drift; sides, below and a rise do not", () => {
  for (const { flight: F } of rooms.slice(0, 8)) for (let t = 0; t < 6; t += 0.5) {
    const b = F.balloon, at = P.balloonAt(b, t);
    assert.equal(fly(b, { x: at.x, y: at.y + 0.9 }, { x: 0, y: -1.5 }, t), "pop");
    assert.equal(fly(b, { x: at.x - 1.5, y: at.y - 0.85 }, { x: 3, y: 0 }, t), "bump");
    assert.equal(fly(b, { x: at.x + 1.5, y: at.y - 0.85 }, { x: -3, y: 0 }, t), "bump");
    assert.equal(fly(b, { x: at.x, y: at.y - 2.6 }, { x: 0, y: 2.4 }, t), "bump");
    assert.equal(fly(b, { x: at.x - 1.5, y: at.y + 0.8 }, { x: 3, y: 0 }, t), null, "flying over it is safe");
  }
});

test("the Ring draws it, bounces the pilot off it and remembers a popped one", () => {
  const ring = read("ring-platformer.js");
  assert.match(ring, /ring-flight-balloon/);
  assert.match(ring, /player\.vy = foe\.b\.bounce/);
  const code = ring.slice(ring.indexOf("      const RING_PANEL_CACHE_LIMIT"), ring.indexOf("      function buildCellPanel("));
  const { rememberRingPanel, restoreRingPanel } = new Function(code + ";return {rememberRingPanel,restoreRingPanel}")();
  const make = () => ({ flightCell: true, group: { traverse() {} }, flight: { startedAt: 5, bubbles: [], balloon: { backAt: 0, mesh: {} } } });
  const cache = new Map(), states = new Map(), a = make();
  a.flight.balloon.backAt = 9000;
  for (const [k, e] of [["a", a], ["b", make()], ["c", make()], ["d", make()]]) rememberRingPanel(cache, k, e, states);
  const again = make();
  restoreRingPanel(again, states.get("a"), 2000);
  assert.equal(again.flight.balloon.backAt, 9000);
});
