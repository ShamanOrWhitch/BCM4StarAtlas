import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { holdDuringPress } from "../mini-sim/first-planet/src/game/press-hold.ts";

function fixture() {
  const target = new EventTarget();
  const timers = new Map();
  let id = 0;
  target.setTimeout = (fn) => { timers.set(++id, fn); return id; };
  target.clearTimeout = (n) => timers.delete(n);
  const seen = [];
  const held = holdDuringPress(target, (v) => seen.push(v));
  const send = (type, pointerId = 1) => target.dispatchEvent(Object.assign(new Event(type), { pointerId }));
  const tick = () => { const due = [...timers.values()]; timers.clear(); due.forEach((fn) => fn()); };
  return { seen, held, send, tick, timers };
}

test("labels change at once when nothing is pressed", () => {
  const { seen, held } = fixture();
  held.set("pad");
  assert.deepEqual(seen, ["pad"]);
});

test("a change under a finger waits until its click has passed", () => {
  const { seen, held, send, tick } = fixture();
  send("pointerdown");
  held.set("touch");
  assert.deepEqual(seen, []);
  send("pointerup");
  assert.deepEqual(seen, [], "the click comes after pointerup");
  tick();
  assert.deepEqual(seen, ["touch"]);
});

test("a change between pointerup and the click waits too; the last one wins", () => {
  const { seen, held, send, tick } = fixture();
  send("pointerdown");
  send("pointerup");
  held.set("pad");
  held.set("touch");
  assert.deepEqual(seen, []);
  tick();
  assert.deepEqual(seen, ["touch"]);
});

test("a second finger keeps the labels; a cancelled one lets them go", () => {
  const { seen, held, send, tick } = fixture();
  send("pointerdown", 1); send("pointerdown", 2);
  held.set("touch");
  send("pointerup", 1); tick();
  assert.deepEqual(seen, []);
  send("pointercancel", 2); tick();
  assert.deepEqual(seen, ["touch"]);
});

test("a lost pointerup does not freeze the labels, and dispose leaves nothing behind", () => {
  const { seen, held, send, timers } = fixture();
  send("pointerdown");
  held.set("touch");
  send("blur");
  assert.deepEqual(seen, ["touch"]);
  send("pointerdown"); send("pointerup");
  held.dispose();
  assert.equal(timers.size, 0);
  send("pointerdown"); send("pointerup");
  assert.equal(timers.size, 0);
});

test("the shared hook of Orbis, SupaFlex, the island and the race uses it", async () => {
  const hook = await readFile(new URL("../mini-sim/first-planet/src/components/use-input-kind.ts", import.meta.url), "utf8");
  assert.match(hook, /device\.onChange\([^\n]*held\.set\(/);
});
