// O1: the same controls on Orbis as in space. A phone in space is flown by tilting it, so the planet
// takes the tilt too, with the numbers and the axes of tiltLook() in mini-sim.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";
const { createFlightTilt } = await import("../mini-sim/first-planet/src/game/sphere/flight-tilt.ts");
const { flightIntent } = await import("../mini-sim/first-planet/src/game/sphere/flight-intent.ts");

const read = (p) => readFileSync(new URL("../mini-sim/" + p, import.meta.url), "utf8");
const space = (() => {
  const sim = read("assets/js/mini-sim.js"), start = sim.indexOf("  function tiltLook() {");
  const body = sim.slice(start, sim.indexOf("\n  }\n", start) + 4);
  return (angle, beta, gamma) => new Function("tilt", "screen", "window", "settings", body + "; return tiltLook();")(
    { enabled: true, available: true, filteredB: beta, filteredG: gamma, neutralB: 0, neutralG: 0 },
    { orientation: { angle } }, {}, { invertPitch: true, invertYaw: false });
})();

function phone({ angle = 90, permission } = {}) {
  const listeners = new Set();
  const win = {
    screen: { orientation: { angle } },
    DeviceOrientationEvent: permission ? { requestPermission: permission } : {},
    addEventListener: (type, fn) => { assert.equal(type, "deviceorientation"); listeners.add(fn); },
    removeEventListener: (_type, fn) => listeners.delete(fn),
  };
  return { win, listeners, hold: (beta, gamma, times = 120) => { for (let i = 0; i < times; i++) listeners.forEach((fn) => fn({ beta, gamma })); } };
}
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-3, `${why ?? ""} ${a} is not ${b}`);

test("tilt on Orbis turns and climbs exactly as the space ship turns and pitches, whichever way the phone is held", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const angle of [0, 90, 180, 270]) {
    const p = phone({ angle }), tilt = createFlightTilt(p.win);
    await tilt.toggle();
    p.hold(20, -30);
    assert.equal(tilt.read(), null, "the ship moves while the phone is being levelled");
    t.mock.timers.tick(1000);
    assert.equal(tilt.status(), "on");
    assert.deepEqual({ ...tilt.read() }, { yaw: 0, pitch: 0 }, "the pose it was levelled in is not neutral");
    for (const [beta, gamma] of [[12, 0], [-12, 0], [0, 12], [0, -12], [8, -20], [2, 2], [60, -60]]) {
      p.hold(20 + beta, -30 + gamma);
      const got = tilt.read(), want = space(angle, beta, gamma);
      near(got.yaw, -want.yaw, `turn at ${angle}°, beta ${beta}, gamma ${gamma}:`); // space counts left as +, Orbis right
      near(got.pitch, want.pitch, `nose at ${angle}°, beta ${beta}, gamma ${gamma}:`);
    }
    tilt.dispose();
    assert.equal(p.listeners.size, 0, "leaving Orbis keeps the sensor running");
  }
});

test("tilt adds to the stick and the buttons and never exceeds full", () => {
  const fly = (tilt, touch = null, keys = new Set()) => flightIntent(keys, null, false, touch, tilt);
  near(fly({ yaw: .3, pitch: -.2 }).yaw, .3); near(fly({ yaw: .3, pitch: -.2 }).pitch, -.2);
  assert.ok(!fly({ yaw: .5, pitch: .5 }).thrust, "tilt aims, the finger gives thrust");
  assert.equal(fly({ yaw: .5, pitch: .5 }, { x: 1, y: -1 }, new Set(["KeyR"])).yaw, 1);
  assert.equal(fly({ yaw: .5, pitch: .5 }, { x: 1, y: -1 }, new Set(["KeyR"])).lift, 1);
  assert.ok(!fly(null).yaw && !fly(null).pitch);
});

test("off, refused, no sensor, and a turned screen", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = phone(), seen = [], tilt = createFlightTilt(p.win, (s) => seen.push(s));
  await tilt.toggle(); p.hold(0, 0); t.mock.timers.tick(1000); p.hold(20, 0);
  assert.ok(tilt.read().yaw);
  p.win.screen.orientation.angle = 270;
  assert.equal(tilt.read(), null, "the old level still flies after the screen turned");
  p.hold(20, 0); t.mock.timers.tick(1000);
  near(tilt.read().yaw, 0);
  tilt.toggle();
  assert.equal(tilt.read(), null); assert.equal(p.listeners.size, 0);
  assert.deepEqual(seen, ["calibrating", "on", "calibrating", "on", "off"]);

  const refused = phone({ permission: async () => "denied" }), no = createFlightTilt(refused.win);
  await no.toggle(); assert.equal(no.status(), "denied"); assert.equal(refused.listeners.size, 0);

  let answer; const late = phone({ permission: () => new Promise((ok) => { answer = ok; }) }), gone = createFlightTilt(late.win);
  const asking = gone.toggle(); gone.dispose(); answer("granted"); await asking;
  assert.equal(late.listeners.size, 0, "permission granted after leaving starts the sensor");

  const bare = phone(), none = createFlightTilt(bare.win);
  await none.toggle(); bare.listeners.forEach((fn) => fn({ beta: null, gamma: null })); t.mock.timers.tick(1000);
  assert.equal(none.status(), "no-sensor"); assert.equal(none.read(), null); assert.equal(bare.listeners.size, 0);
});

test("the phone's flight pad has the TILT button and the flight reads it", () => {
  const world = read("first-planet/src/components/sphere-world.tsx");
  assert.match(world, /game\.step\(dt, flightIntent\([^\n]*tiltRef\.current\?\.read\(\), mouse\.read\(dt\)\)\)/);
  assert.match(world.slice(world.indexOf("data-orbis-touch-flight className")), /onTilt=\{toggleTilt\}/);
});
