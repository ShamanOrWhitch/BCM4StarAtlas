// BUG-104: a pointer-lock request the browser never answers must not leave the flight keys dead.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mini = readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cut = (from, to) => { const a = mini.indexOf(from), b = mini.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return mini.slice(a, b); };
const request = cut("  function requestPointerFlight(", "  function disarmPointerFallback(");
const change = cut('    document.addEventListener("pointerlockchange"', '    window.addEventListener("blur", disarmPointerFallback);');
const hands = cut("    const hands = touchDevice", "    const keyOn =");

function game(legacy = false) {
  const timers = [], asked = [], on = {};
  const canvas = { requestPointerLock: () => new Promise((resolve, reject) => asked.push({ resolve, reject })) };
  if (legacy) canvas.requestPointerLock = () => undefined;
  const document = { exitPointerLock: () => { document.pointerLockElement = null; }, pointerLockElement: null, getElementById: () => null, addEventListener: (name, f) => { on[name] = f; } };
  const api = new Function("canvas", "document", "window", "navigator", "setTimeout", `
    const tactics = {}, settings = {}, root = { classList: { contains: () => false } }, keys = {};
    const running = true, externalPause = false, transitionBusy = false, holdHasFlight = () => null;
    let pointerLocked = false, pointerLockBlocked = false, pointerFallbackArmed = false, pointerLockPending = false;
    ${request}
    ${cut("  function disarmPointerFallback(", "  let last = performance.now()")}
    ${change}
    return { release: disarmPointerFallback, pending: () => !!pointerLockPending, request: requestPointerFlight, keys, blocked: () => pointerLockBlocked,
      hands: () => { const touchDevice = false, padLive = false; ${hands} return !!hands; } };`)(
    canvas, document, {}, { maxTouchPoints: 0 }, (f, ms) => timers.push({ f, ms }));
  return { ...api, asked, timers, error: () => on.pointerlockerror(), captured: () => document.pointerLockElement === canvas,
    second: () => timers.splice(0).forEach((t) => { assert.equal(t.ms, 1000); t.f(); }),
    lock: (held) => { document.pointerLockElement = held ? canvas : null; on.pointerlockchange(); } };
}

test("no answer in a second: the keys fly the ship", () => {
  const g = game();
  g.request(true);
  assert.equal(g.hands(), false);
  g.second();
  assert.equal(g.hands(), true);
});

test("a click asks again after silence, and the keys work while it waits", () => {
  const g = game();
  g.request(true); g.second(); g.request(true);
  assert.equal(g.asked.length, 2);
  assert.equal(g.hands(), true);
  g.lock(true);
  assert.equal(g.blocked(), false);
  g.lock(false);
  assert.equal(g.hands(), false, "the released mouse stops the keys as before");
});

test("a late grant is accepted; an old timer does not touch a held mouse", () => {
  const late = game();
  late.request(true); late.second(); late.lock(true);
  assert.equal(late.blocked(), false);
  const quick = game();
  quick.request(true); quick.lock(true); quick.second();
  assert.equal(quick.blocked(), false);
});

test("an old timer does not end a newer request", () => {
  const g = game();
  g.request(true); g.lock(true); g.lock(false);
  const old = g.timers.splice(0);
  g.request(true);
  old.forEach((t) => t.f());
  assert.equal(g.blocked(), false);
  assert.equal(g.hands(), false);
});

test("a real refusal is still not asked again", async () => {
  const g = game();
  g.request(true); g.asked[0].reject(new Error("denied"));
  await new Promise((r) => setImmediate(r));
  assert.equal(g.hands(), true);
  g.request(true);
  assert.equal(g.asked.length, 1);
});

test("a stale rejection and its untagged error cannot cancel a retry or a granted lock", async () => {
  const g = game();
  g.request(true); g.second(); g.request(true);
  g.asked[0].reject(new Error("old request"));
  await new Promise(resolve => setImmediate(resolve));
  g.error();
  assert.equal(g.pending(), true);
  g.lock(true);
  g.error();
  assert.equal(g.blocked(), false);
  assert.equal(g.captured(), true);
});

test("legacy pointerlockerror still activates the sandbox fallback", () => {
  const g = game(true);
  g.request(true);
  g.error();
  assert.equal(g.pending(), false);
  assert.equal(g.blocked(), true);
});

test("leaving flight while waiting for the browser cancels even a late grant", () => {
  const g = game();
  g.request(true);
  g.release();
  g.lock(true);
  assert.equal(g.captured(), false);
  assert.equal(g.hands(), false);
  g.second();
  assert.equal(g.blocked(), false);
  g.request(true);
  g.lock(true);
  assert.equal(g.captured(), true);
});

test("movement auto-repeat neither restores released keys nor asks for a new lock", () => {
  const keys = {};
  let requests = 0;
  const keydown = new Function("keys","requestPointerFlight","e",`
    const running = true, root = {classList:{contains:()=>false}}, window = {}, navigator = {};
    const pointerLocked = false, pointerLockBlocked = false;
    ${cut("      const flightCodes = ", "      const inTower = ")}
  `);
  for (const code of ["KeyW","KeyS","KeyA","KeyD","KeyE","KeyQ","Space","KeyC"]) {
    const before = requests;
    const press = repeat => keydown(keys,() => requests++,{code,repeat});
    press(true);
    assert.equal(requests,before);
    assert.ok(!keys[code]);
    press(false);
    press(true);
    assert.equal(requests,before+1);
    assert.equal(keys[code],true);
  }
});
