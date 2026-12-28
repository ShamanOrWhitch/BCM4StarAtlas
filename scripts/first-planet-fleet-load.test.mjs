// Owner 17.12 (race): Start stayed locked while 13 ships (39 GLBs) loaded one after another,
// up to the 45 s deadline. Ships now load a few at a time and keep catalogue order.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { loadInOrder, FLEET_CONCURRENCY } = await import("../mini-sim/first-planet/src/game/fleet-load.ts");

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

test("several ships load at once, never more than the limit", async () => {
  // Each load waits for a manual "network" tick: with N at once, 13 ships need ceil(13/N) ticks, not 13.
  let live = 0, peak = 0, ticks = 0;
  const waiting = [];
  const run = loadInOrder([...Array(13).keys()], async (i) => { live++; peak = Math.max(peak, live); await new Promise((r) => waiting.push(r)); live--; return i; });
  let finished = false;
  run.finished.then(() => { finished = true; });
  while (!finished && ticks < 20) { await delay(0); ticks++; waiting.splice(0).forEach((r) => r()); await delay(0); }
  assert.equal(peak, FLEET_CONCURRENCY);
  assert.ok(FLEET_CONCURRENCY >= 3 && FLEET_CONCURRENCY <= 6);
  assert.ok(ticks <= Math.ceil(13 / FLEET_CONCURRENCY) + 1, `ticks ${ticks}: faster than one after another`);
  assert.deepEqual(run.done(), [...Array(13).keys()]);
});

test("result keeps catalogue order even when later ships finish first; failures are skipped", async () => {
  const seen = [];
  const run = loadInOrder(["a", "b", "c", "d", "e"], async (x, i) => {
    await delay((5 - i) * 10);
    if (x === "c") throw new Error("missing glb");
    return x.toUpperCase();
  }, { onItem: (done) => seen.push(done.join("")) });
  await run.finished;
  assert.deepEqual(run.done(), ["A", "B", "D", "E"]);
  for (const s of seen) assert.match(s, /^A?B?D?E?$/, "every partial fleet is in catalogue order");
});

test("stop (deadline or teardown) starts no new ship, running ones still land", async () => {
  const started = [];
  const run = loadInOrder([...Array(10).keys()], async (i) => { started.push(i); await delay(30); return i; }, { concurrency: 2 });
  await delay(10);
  run.stop();
  await run.finished;
  assert.deepEqual(started, [0, 1]);
  assert.deepEqual(run.done(), [0, 1]);
});

test("the race world loads its fleet through loadInOrder, not a one-by-one loop", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/world.ts", import.meta.url), "utf8");
  assert.match(src, /loadInOrder\(RACE_SHIP_FORMS/);
  assert.doesNotMatch(src, /for \(const form of RACE_SHIP_FORMS\)/);
  assert.match(src, /stopFleetLoad\(\)/);
});

test("the four starters retain their previous seeded hulls, reserves load only on failure", async () => {
  const {raceShipOrder,createSeededRandom,seededShuffle}=await import("../mini-sim/first-planet/src/game/seed.ts");
  const catalogue=Array.from({length:13},(_,id)=>({id}));
  for (const seed of [0,1,7,11,9876]) {
    const order=raceShipOrder(catalogue,seed);
    const old=seededShuffle(catalogue.map(c=>c.id),createSeededRandom(seed||1,"race-ships"));
    assert.deepEqual(order.map(c=>c.id),old);
    const calls=[];
    const batch=loadInOrder(order.slice(0,4),async c=>{calls.push(c.id);return c;});
    await batch.finished;
    assert.deepEqual(calls,old.slice(0,4));
    assert.deepEqual(batch.done().map(c=>c.id),old.slice(0,4));
  }
});
