import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
context.window = context;
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/calico-deck-core.js", import.meta.url), "utf8"), context);
const deck = context.BCMCalicoDeckCore;
const serialize = (value) => JSON.parse(JSON.stringify(value));

test("Calico Evac requires power, storage and a crew assignment before preparation", () => {
  const empty = deck.createState();
  assert.deepEqual(serialize(deck.readiness(empty)), { ready: false, missing: ["power", "storage", "crew"] });
  assert.equal(deck.prepare(empty), empty);

  const powered = deck.place(empty, "r1c2", "power");
  const stocked = deck.place(powered, "r2c1", "storage");
  assert.equal(deck.prepare(stocked), stocked);
  assert.equal(deck.assignCrew(stocked, "r2c1"), stocked);
  const crewed = deck.assignCrew(stocked, "r1c2");
  const prepared = deck.prepare(crewed);
  assert.deepEqual(serialize(deck.readiness(crewed)), { ready: true, missing: [] });
  assert.equal(crewed.prepared, false);
  assert.equal(prepared.prepared, true);
  assert.equal(deck.prepare(prepared), prepared);
  assert.deepEqual(serialize(empty.layout), {});
});

test("only empty deck bays accept unique modules, and changing the fitted deck invalidates preparation", () => {
  const empty = deck.createState();
  assert.equal(deck.place(empty, "r0c2", "power"), empty);
  assert.equal(deck.place(empty, "r0c0", "power"), empty);
  assert.equal(deck.place(empty, "r2c1", "invalid"), empty);
  const powered = deck.place(empty, "r2c1", "power");
  assert.equal(deck.place(powered, "r2c2", "power"), powered);
  assert.equal(deck.place(powered, "r2c1", "storage"), powered);

  const fitted = deck.place(powered, "r2c2", "storage");
  const ready = deck.prepare(deck.assignCrew(fitted, "r2c1"));
  const disarmed = deck.assignCrew(ready, null);
  assert.equal(disarmed.prepared, false);
  assert.equal(disarmed.crewCell, null);

  const removed = deck.place(ready, "r2c1", null);
  assert.equal(removed.crewCell, null);
  assert.equal(removed.prepared, false);
  assert.deepEqual(serialize(removed.layout), { r2c2: "storage" });
  assert.equal(ready.crewCell, "r2c1");
  assert.equal(ready.prepared, true);
  assert.ok(Object.isFrozen(removed.layout));
});

test("four camera headings change visual cells while preserving fit and readiness", () => {
  const prepared = deck.normalizeState({
    layout: { r1c1: "power", r3c4: "storage" }, crewCell: "r1c1", prepared: true
  });
  const bridge = deck.CELLS.find((cell) => cell.kind === "bridge");
  assert.deepEqual([0, 1, 2, 3].map((rotation) => serialize(deck.viewPosition(bridge, rotation))), [
    { row: 0, col: 2 }, { row: 2, col: 4 }, { row: 4, col: 2 }, { row: 2, col: 0 }
  ]);
  const changed = deck.rotate(prepared, -1);
  assert.equal(changed.rotation, 3);
  assert.equal(changed.layout, prepared.layout);
  assert.equal(changed.prepared, true);
  assert.equal(deck.rotate(changed, 5).rotation, 0);
  assert.deepEqual(serialize(deck.normalizeState(serialize(changed))), serialize(changed));
});

test("restoring a partial or malformed save retains the first valid modules and rejects unearned readiness", () => {
  const result = deck.normalizeState({
    layout: { r0c0: "storage", r0c2: "storage", r2c0: "power", r1c3: "power", r2c2: "storage", r2c3: "unknown" },
    crewCell: "r2c0", rotation: -5, prepared: true
  });
  assert.deepEqual(serialize(result), {
    layout: { r1c3: "power", r2c2: "storage" }, crewCell: null, rotation: 3, prepared: false
  });
  assert.deepEqual(serialize(deck.normalizeState({ layout: ["power"], rotation: "2", prepared: true })), {
    layout: {}, crewCell: null, rotation: 0, prepared: false
  });
  assert.deepEqual(serialize(deck.normalizeState(null)), serialize(deck.createState()));
});
