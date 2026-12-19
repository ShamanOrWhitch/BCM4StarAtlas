// Owner 17.12 (Twinsun): "мир мёртвый: никто не двигается" — small ships cross the sky.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const T = await import("../mini-sim/first-planet/src/game/island/sky-traffic.ts");
const { PLANETS } = await import("../mini-sim/first-planet/src/game/island/planet.ts");
const { trafficPass, trafficPose, TRAFFIC_PERIOD, TRAFFIC_PASS, TRAFFIC_FIRST, TRAFFIC_HALF, TRAFFIC_ALT, TRAFFIC_MISS } = T;

test("only Twinsun has sky traffic, with a couple of hulls", () => {
  const withTraffic = Object.values(PLANETS).filter(p => p.extras?.traffic).map(p => p.id);
  assert.deepEqual(withTraffic, ["first"]);
  assert.ok(PLANETS.first.extras.traffic.ships >= 1 && PLANETS.first.extras.traffic.ships <= 3);
});

test("a ship flies soon after arrival and then every period, with quiet sky between", () => {
  assert.equal(trafficPass(0, 1, 2), null);
  assert.equal(trafficPass(TRAFFIC_FIRST - 0.01, 1, 2), null);
  assert.ok(trafficPass(TRAFFIC_FIRST + 0.5, 1, 2));
  assert.equal(trafficPass(TRAFFIC_FIRST + TRAFFIC_PASS + 1, 1, 2), null, "gap after a pass");
  let flying = 0, samples = 0;
  for (let t = TRAFFIC_FIRST; t < TRAFFIC_FIRST + TRAFFIC_PERIOD * 10; t += 0.25, samples++) if (trafficPass(t, 9, 2)) flying++;
  const share = flying / samples;
  assert.ok(Math.abs(share - TRAFFIC_PASS / TRAFFIC_PERIOD) < 0.02, `share of sky time ${share}`);
  assert.equal(trafficPass(TRAFFIC_FIRST + 1, 1, 0), null, "no hulls loaded: nothing flies");
  assert.equal(trafficPass(NaN, 1, 2), null);
});

test("passes vary: different headings and both hulls take turns", () => {
  const headings = new Set(), ships = new Set(), sides = new Set();
  for (let k = 0; k < 12; k++) {
    const p = trafficPass(TRAFFIC_FIRST + k * TRAFFIC_PERIOD + 1, 4242, 2);
    assert.equal(p.index, k);
    assert.ok(p.altitude >= TRAFFIC_ALT[0] && p.altitude <= TRAFFIC_ALT[1]);
    assert.ok(Math.abs(p.miss) >= TRAFFIC_MISS[0] && Math.abs(p.miss) <= TRAFFIC_MISS[1]);
    sides.add(Math.sign(p.miss));
    headings.add(Math.round(p.heading * 2));
    ships.add(p.ship);
  }
  assert.ok(headings.size >= 6, "headings spread around the compass");
  assert.deepEqual([...ships].sort(), [0, 1]);
  assert.equal(sides.size, 2, "passes on both sides of the player");
});

test("the ship crosses from far edge to far edge beside the centre, nose forward", () => {
  const t0 = TRAFFIC_FIRST + 3 * TRAFFIC_PERIOD;
  const at = u => { const p = trafficPass(t0 + u * TRAFFIC_PASS, 77, 2); return [p, trafficPose(p, 10, 2, -5)]; };
  const [p0, a] = at(0), [, mid] = at(0.5), [, b] = at(0.999);
  assert.ok(Math.hypot(a.x - 10, a.z + 5) > TRAFFIC_HALF * 0.95, "enters far away (in the fog)");
  assert.ok(Math.hypot(b.x - 10, b.z + 5) > TRAFFIC_HALF * 0.95, "leaves far away");
  const side = Math.hypot(mid.x - 10, mid.z + 5);
  assert.ok(side >= TRAFFIC_MISS[0] - 1e-6 && side <= TRAFFIC_MISS[1] + 1e-6, "passes beside the centre, not overhead");
  assert.ok(mid.y - 2 >= TRAFFIC_ALT[0] - 5, "high over the ground");
  // Travel direction matches the nose: a hull with nose on local −Z turned by yaw faces (-sin, -cos).
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  const nx = -Math.sin(mid.yaw), nz = -Math.cos(mid.yaw);
  assert.ok((dx * nx + dz * nz) / len > 0.999, "flies nose first");
  assert.ok(Math.abs(mid.bank) <= 0.12 + 1e-9, "gentle bank");
  // Smooth: no jump between frames.
  for (let u = 0; u < 0.99; u += 0.01) {
    const [, q] = at(u), [, r] = at(u + 0.01);
    assert.ok(Math.hypot(r.x - q.x, r.y - q.y, r.z - q.z) < TRAFFIC_HALF * 2 * 0.012, `step at u=${u.toFixed(2)}`);
  }
  assert.equal(p0.u, 0);
});

test("the scene owns the hulls through hullLifetime and drives them each frame", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  assert.match(src, /planet\.extras\?\.traffic/);
  assert.match(src, /hullLifetime\.adopt\(hull\)[\s\S]{0,200}settleNose\(hull, spec\.nose\)/);
  assert.match(src, /skyTraffic\?\.\(elapsed\)/);
  assert.match(src, /shipUrl\(spec\.flightFile\)/, "repo GLB hulls, not boxes");
});

test("low enough to be seen from behind the player, and clear of the mesas", () => {
  // Third-person camera (Planet Lab 19.12): the horizon sits ~18° above the
  // frame centre, so the top edge is ~11° over the horizon. The closest point
  // of a pass (beside the player, highest altitude, climb of the pass) stays under it.
  const deg = Math.atan((T.TRAFFIC_ALT[1] + 4) / T.TRAFFIC_MISS[0]) * 180 / Math.PI;
  assert.ok(deg < 25, `closest approach ${deg.toFixed(1)}° up`);
  const typical = Math.atan(((T.TRAFFIC_ALT[0] + T.TRAFFIC_ALT[1]) / 2 - 3) / ((T.TRAFFIC_MISS[0] + T.TRAFFIC_MISS[1]) / 2)) * 180 / Math.PI;
  assert.ok(typical < 11, `typical pass ${typical.toFixed(1)}° up, inside the frame`);
  assert.ok(T.TRAFFIC_HALF > 150, "enters out of the fog, far beyond the town");
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  assert.match(src, /TRAFFIC_CLEARANCE;[\s\S]{0,120}SKY\.y \+ 16[\s\S]{0,120}- pose\.y/, "ground and the sky isle under and ahead of the ship lift it");
});
