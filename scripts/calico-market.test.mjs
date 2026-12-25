import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const context = {};
vm.runInNewContext(await readFile(new URL("../mini-sim/assets/js/calico-voyage-core.js", import.meta.url), "utf8"), context);
const C = context.BCMCalicoVoyageCore, on = { powered: true };
const plain = (value) => JSON.parse(JSON.stringify(value));
const rich = () => ({ ...C.createState(), credits: 500, convoy: "repelled" });
const at = (state, port) => C.locate(state, C.PORTS[port]);
const run = (state, from, count) => {
  for (let tick = from + 1; tick <= from + count; tick++) state = C.marketTick(state, tick);
  return state;
};

test("one ore has two prices, and a delivery moves both of them", () => {
  let s = at(rich(), "oni");
  const before = C.status(s, on);
  assert.ok(before.sellPrice > before.buyPrice);
  for (let i = 0; i < 4; i++) s = C.trade(s, "buy", on);
  assert.ok(C.status(s, on).buyPrice > before.buyPrice, "an emptier dock asks more");
  s = at(s, "opus");
  const paid = [];
  while (s.ore) { const c = s.credits; s = C.trade(s, "sell", on); paid.push(s.credits - c); }
  assert.deepEqual(paid, [7, 7, 6, 6]);
  assert.equal(C.status(s, on).sellPrice, 5);
  assert.equal(s.market.opus, 4);
});

test("time brings both prices back: ONI mines, Opus uses the ore up", () => {
  const s = { ...rich(), market: { oni: 2, opus: 6, vein: 24, survey: 0, veins: 1 } };
  const low = C.status(s, on), later = C.status(run(s, 0, C.MARKET.useTicks * 6), on);
  assert.ok(later.buyPrice < low.buyPrice);
  assert.ok(later.sellPrice > low.sellPrice);
});

test("mined ore comes out of the vein, one for one, and a dry vein stops mining", () => {
  let s = { ...rich(), market: { oni: 0, opus: 0, vein: 2, survey: 0, veins: 1 } };
  s = run(s, 0, C.MARKET.mineTicks * 2);
  assert.deepEqual(plain(s.market), { oni: 2, opus: 0, vein: 0, survey: 0, veins: 1 });
  s = at({ ...s, market: { ...s.market, oni: 0 } }, "oni");
  assert.equal(C.status(s, on).canBuy, false);
  assert.equal(C.trade(s, "buy", on), s);
  const waiting = run(s, C.MARKET.mineTicks * 2, C.MARKET.mineTicks * (C.MARKET.surveySteps - 1));
  assert.equal(waiting.market.oni, 0, "nothing is mined during the survey");
  const found = run(waiting, C.MARKET.mineTicks * (C.MARKET.surveySteps + 1), C.MARKET.mineTicks);
  assert.deepEqual(plain(found.market), { oni: 0, opus: 0, vein: C.MARKET.vein, survey: 0, veins: 2 });
});

test("a full dock leaves the vein alone, a full Opus takes no more", () => {
  const s = rich();
  assert.equal(run(s, 0, 500), s);
  const full = at({ ...s, ore: 1, market: { ...s.market, opus: C.MARKET.opusMax } }, "opus");
  assert.equal(C.trade(full, "sell", on), full);
});

test("old saves get a fresh market, broken ones are bounded, the live clock saves it", () => {
  const old = plain(C.createState()); delete old.market;
  assert.deepEqual(plain(C.normalizeState(old).market), plain(C.createState().market));
  assert.deepEqual(plain(C.normalizeState({ ...old, market: { oni: 99, opus: -3, vein: 0, survey: 99, veins: 0 } }).market),
    { oni: 8, opus: 0, vein: 0, survey: 11, veins: 1 });
  const data = new Map(), storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const deck = { normalizeState: (v) => v };
  const session = C.createSession(storage, "calico-evac", deck);
  session.start();
  session.setVoyage({ ...session.voyage(), market: { oni: 3, opus: 4, vein: 5, survey: 0, veins: 1 } });
  for (let i = 0; i < C.MARKET.useTicks; i++) session.tick({});
  assert.deepEqual(plain(session.voyage().market), { oni: 4, opus: 3, vein: 4, survey: 0, veins: 1 });
  assert.deepEqual(plain(C.createSession(storage, "calico-evac", deck).voyage().market), plain(session.voyage().market));
});
