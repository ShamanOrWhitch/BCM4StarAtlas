// Owner 17.12 (Twinsun): "мир мёртвый" + "швы … маскировать песком, пылью, движением поверх".
import test from "node:test";
import assert from "node:assert/strict";
const { createSandDrift, sandDriftFill, DRIFT_MIN_Y, DRIFT_MAX_Y, DRIFT_SPEED } = await import("../mini-sim/first-planet/src/game/island/sand-drift.ts");
const { PLANETS } = await import("../mini-sim/first-planet/src/game/island/planet.ts");

const dune = (x, z) => 1 + Math.sin(x * 0.2) * 0.8 + Math.cos(z * 0.13) * 0.5;

test("only Twinsun carries drifting sand, a modest grain count", () => {
  const withDrift = Object.values(PLANETS).filter(p => p.extras?.drift).map(p => p.id);
  assert.deepEqual(withDrift, ["first"]);
  assert.ok(PLANETS.first.extras.drift.count <= 600, "one cheap draw call");
});

test("grains stay in the box around the player and skim the ground", () => {
  const d = createSandDrift(300, 7, 22);
  const out = new Float32Array(900);
  for (const [t, cx, cz] of [[0, 0, 0], [3.3, 10, -4], [60, -25, 40], [600, 5, 5]]) {
    sandDriftFill(d, t, cx, cz, dune, out);
    for (let i = 0; i < 300; i++) {
      const x = out[i * 3], y = out[i * 3 + 1], z = out[i * 3 + 2];
      assert.ok(Math.abs(x - cx) <= 22 + 1e-4 && Math.abs(z - cz) <= 22 + 1e-4, `grain ${i} left the box at t=${t}`);
      const h = y - Math.max(0, dune(x, z)); // below the water line the grain rides the sea
      assert.ok(h >= DRIFT_MIN_Y - 1e-6 && h <= DRIFT_MAX_Y + 1e-6, `grain ${i} at ${h} m above ground`);
    }
  }
});

test("the sand moves downwind at grain speed, not frozen and not dragged by the player", () => {
  const d = createSandDrift(200, 3, 22);
  const a = new Float32Array(600), b = new Float32Array(600);
  const flat = () => 0;
  const dt = 0.1;
  sandDriftFill(d, 10, 0, 0, flat, a);
  sandDriftFill(d, 10 + dt, 0, 0, flat, b);
  let moved = 0, downwind = 0;
  for (let i = 0; i < 200; i++) {
    const dx = b[i * 3] - a[i * 3], dz = b[i * 3 + 2] - a[i * 3 + 2];
    const step = Math.hypot(dx, dz);
    if (step > 10) continue; // wrapped across the box
    if (step > DRIFT_SPEED[0] * dt * 0.5) moved++;
    if (dx * d.wx + dz * d.wz > 0) downwind++;
    assert.ok(step < (DRIFT_SPEED[1] + 2) * dt, `grain ${i} jumped ${step}`);
  }
  assert.ok(moved > 190, "most grains move: " + moved);
  assert.ok(downwind > 190, "grains go with the wind: " + downwind);
  // A player walking 1 m does not drag the grains: unwrapped world spots stay put.
  const c = new Float32Array(600);
  sandDriftFill(d, 10, 1, 0, flat, c);
  let same = 0;
  for (let i = 0; i < 600; i++) if (Math.abs(a[i] - c[i]) < 1e-4) same++;
  assert.ok(same > 540, "world-anchored grains: " + same);
});

test("over the sea grains sit on the water line, and the same seed repeats", () => {
  const d = createSandDrift(50, 11, 22), e = createSandDrift(50, 11, 22);
  const a = new Float32Array(150), b = new Float32Array(150);
  sandDriftFill(d, 4, 0, 0, () => -3, a);
  sandDriftFill(e, 4, 0, 0, () => -3, b);
  assert.deepEqual(a, b);
  for (let i = 0; i < 50; i++) assert.ok(a[i * 3 + 1] >= DRIFT_MIN_Y - 1e-6);
});
