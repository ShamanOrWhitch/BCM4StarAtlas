// O1 (owner 24.12.2026: "Да, как в космосе"): the mouse flies Orbis and A/D slip, with the numbers of the flight in mini-sim.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";
const { createFlightMouse } = await import("../mini-sim/first-planet/src/game/sphere/flight-mouse.ts");
const { flightIntent } = await import("../mini-sim/first-planet/src/game/sphere/flight-intent.ts");
const { orbisHints } = await import("../mini-sim/first-planet/src/game/sphere/control-hints.ts");
const read = (p) => readFileSync(new URL("../mini-sim/" + p, import.meta.url), "utf8");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

function desk({ lock = "ok" } = {}) {
  const win = new EventTarget(), doc = new EventTarget(), canvas = new EventTarget(), state = { flying: true };
  const own = (el) => { doc.pointerLockElement = el; doc.dispatchEvent(new Event("pointerlockchange")); };
  Object.assign(doc, { defaultView: win, pointerLockElement: null, exitPointerLock: () => own(null) });
  Object.assign(canvas, { ownerDocument: doc, requestPointerLock: () => { if (lock === "ok") { own(canvas); return Promise.resolve(); } return Promise.reject(new Error("denied")); } });
  const mouse = createFlightMouse(canvas, () => state.flying);
  const fire = (type, props = {}, on = doc) => {
    const event = new Event(type, { cancelable: true });
    for (const [k, value] of Object.entries({ movementX: 0, movementY: 0, buttons: 0, button: 0, target: canvas, ...props })) Object.defineProperty(event, k, { value });
    on.dispatchEvent(event);
  };
  return { win, doc, canvas, state, mouse, fire, click: () => fire("click", { pointerType: "mouse" }, canvas) };
}

test("the push per pixel and its fade are the space ship's", () => {
  const space = read("assets/js/mini-sim.js"), own = read("first-planet/src/game/sphere/flight-mouse.ts"), core = read("assets/js/ship-core.js");
  assert.match(space, /angularVelocity\.y -= \(fallback[^;]*\* 0\.0032;/); assert.match(own, /TURN_PER_PX = 0\.0032;/);
  assert.match(space, /angularVelocity\.x -= \(fallback[^;]*\* 0\.0036;/); assert.match(own, /PITCH_PER_PX = 0\.0036;/);
  assert.match(space, /angularDrag: 0\.55,/); assert.match(own, /DRAG = 0\.55;/);
  assert.match(core, /turnRate: 1\.5,[^\n]*\n\s*hold: 60/); assert.match(own, /FULL = 1\.5;/);
});

test("a click captures the mouse; right turns right, up raises the nose, the push fades, the left button fires", () => {
  const d = desk();
  d.fire("mousemove", { movementX: 100 });
  assert.equal(d.mouse.read(0).yaw, 0, "an uncaptured mouse steers");
  d.click(); assert.equal(d.doc.pointerLockElement, d.canvas);
  d.fire("mousemove", { movementX: 100, movementY: -50 });
  const now = d.mouse.read(1);
  near(now.yaw, .32 / 1.5); near(now.pitch, .18 / 1.5); assert.equal(now.fire, false);
  near(d.mouse.read(0).yaw, .32 / 1.5 * Math.exp(-.55));
  d.fire("mousedown"); assert.equal(d.mouse.read(0).fire, true);
  d.fire("mouseup"); assert.equal(d.mouse.read(0).fire, false);
  d.fire("mousemove", { movementX: 1e5 }); assert.equal(d.mouse.read(0).yaw, 1, "a jerk turns faster than the hull can");
});

test("Esc, the middle button, the hack and leaving give the cursor back and stop the ship", () => {
  const d = desk();
  d.click(); d.fire("mousedown"); d.doc.exitPointerLock();
  assert.equal(d.mouse.read(0).fire, false, "the gun keeps firing after Esc");
  d.click(); d.fire("mousedown", { button: 1 }); assert.equal(d.doc.pointerLockElement, null);
  d.click(); d.fire("mousemove", { movementX: 90 }); d.mouse.release();
  assert.equal(d.doc.pointerLockElement, null); assert.equal(d.mouse.read(0).yaw, 0);
  d.state.flying = false; d.click(); assert.equal(d.doc.pointerLockElement, null, "a menu click captures the mouse");
  d.state.flying = true; d.fire("click", { pointerType: "touch" }, d.canvas); assert.equal(d.doc.pointerLockElement, null, "a finger captures the mouse");
  d.click(); d.mouse.dispose(); assert.equal(d.doc.pointerLockElement, null);
  d.fire("mousemove", { movementX: 90 }); assert.equal(d.mouse.read(0).yaw, 0);
});

test("a browser that refuses the capture still flies over the planet, not over the panels", async () => {
  const d = desk({ lock: "no" });
  d.click(); await new Promise((ok) => setTimeout(ok));
  d.fire("mousemove", { movementX: 500, target: {} }); assert.equal(d.mouse.read(0).yaw, 0);
  d.fire("mousemove", { movementX: 500 }); near(d.mouse.read(0).yaw, 80 * .0032 / 1.5);
  d.win.dispatchEvent(new Event("blur")); d.fire("mousemove", { movementX: 50 }); assert.equal(d.mouse.read(0).yaw, 0);
});

test("A/D slip and Q/E or the arrows turn; the mouse adds up to full", () => {
  const fly = (codes, mouse) => flightIntent(new Set(codes), null, false, null, null, mouse);
  assert.equal(fly(["KeyA"]).strafe, -1); assert.equal(fly(["KeyD"]).strafe, 1); assert.ok(!fly(["KeyD"]).yaw);
  assert.equal(fly(["KeyQ"]).yaw, -1); assert.equal(fly(["ArrowRight"]).yaw, 1); assert.ok(!fly(["KeyE"]).strafe);
  const both = fly(["KeyE", "KeyR"], { yaw: .5, pitch: .5, fire: true });
  assert.deepEqual([both.yaw, both.lift, both.pitch, both.fire], [1, 1, .5, true]);
  assert.match(orbisHints("pointer").flight, /A\/D — сдвиг · Q\/E — поворот/);
});

test("reversing the mouse pitches down immediately and Esc clears the stroke", () => {
  const d = desk();
  d.click();
  d.fire("mousemove", { movementY: -180 });
  assert.ok(d.mouse.read(0).pitch > 0);
  d.fire("mousemove", { movementY: 25 });
  near(d.mouse.read(0).pitch, -.09 / 1.5);
  d.doc.exitPointerLock();
  assert.equal(d.mouse.read(0).pitch, 0);
});
