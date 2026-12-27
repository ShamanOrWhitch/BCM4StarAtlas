// IDEA-157, step 5: the Crew lives on the open deck of the Calico by the rules and the save of the hold.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const scope = {};
for (const file of ["ship-deck-items.js", "calico-voyage-core.js", "calico-deck-core.js", "calico-deck-items.js", "ship-deck-builds.js", "hold-life.js", "calico-deck-life.js"]) {
  vm.runInThisContext("(function(window){\n" + readFileSync(new URL("../mini-sim/assets/js/" + file, import.meta.url), "utf8") + "\n})", { filename: file })(scope);
}
const D = scope.BCMCalicoDeckCore, C = scope.BCMCalicoDeckItems, B = scope.BCMShipDeckBuilds, L = scope.BCMHoldLife, Life = scope.BCMCalicoDeckLife;
const ROSTER = [["pilot-1", "bridge"], ["navigator-1", "bridge"], ["medical-1", "medbay"], ["rig-1", "power"], ["weapons-1", "turret"]];
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

function ship(t, { needs = {}, saved = {}, bunk = false, storage = memory(), hooks = {} } = {}) {
  D.configureDeckSection(D.refineDeckFit({ originX: 0, originZ: 0, cellX: 1, cellZ: 3 }), () => ({ minX: -6, maxX: 6 })); t.after(() => D.configureDeckSection(null, null));
  const actors = D.createWalkCrew(ROSTER.map(([id, room]) => ({ id, room }))), items = [];
  D.configureSystemProps(actors.map((a) => a.cell));
  const grid = { cells: D.WALK_CELLS, sites: [], crew: actors, isBlocked: C.fixedBlocked };
  if (bunk) grid.sites.push({ id: "bunk-1", type: "bunk", status: "built", cell: { x: 9, y: 34 }, cells: [{ x: 9, y: 34 }, { x: 9, y: 35 }] });
  const calm = Object.fromEntries(ROSTER.map(([id]) => [id, { toilet: 100, food: 100, rest: 100 }]));
  if (!storage.getItem(Life.storageKey("calico"))) storage.setItem(Life.storageKey("calico"), JSON.stringify({ meals: 5, garden: { stage: "growing", t: 0 }, ...saved, needs: { ...calm, ...needs } }));
  const busy = new Set(), blocked = (c) => C.fixedBlocked(c) || grid.sites.some((s) => s.cells.some((p) => p.x === c.x && p.y === c.y));
  const life = Life.create({ actors, grid, items, hooks: { storage, shipId: "calico", random: () => 0.4, busy: (a) => busy.has(a.id), blocked, canCross: () => true, safe: () => true, home: (a) => ROSTER.find(([id]) => id === a.id)[1], seated: (a) => /^navigator/.test(a.id), ...hooks } });
  const get = (id) => actors.find((a) => a.id === id), view = (id) => life.people().find((p) => p.id === id);
  const run = (seconds, until = () => false) => { for (let i = 0; i < seconds * 10; i += 1) { for (const a of actors) D.stepWalk(a, 0.1, blocked); life.step(0.1); if (until()) return i / 10; } return null; };
  return { actors, grid, life, get, view, run, busy, storage, blocked };
}
const near = (a, p) => Math.abs(a.cell.x - p.x) + Math.abs(a.cell.y - p.y) === 1;
const fixture = (kind) => C.fixedProps.find((p) => p.kind === kind);

test("the table and the toilet stand on free cells and shut no way", (t) => {
  ship(t);
  for (const kind of ["table", "wc"]) { const p = fixture(kind); assert.ok(p?.life, kind); assert.ok(C.fixedBlocked(p)); assert.equal(D.walkCell(p.x, p.y).room, p.room); }
  const start = D.roomCell("bridge"); for (const c of D.WALK_CELLS) if (!C.fixedBlocked(c)) assert.ok(D.walkPath(start, c, C.fixedBlocked), "cut off: " + c.x + "," + c.y);
});
test("a hungry Crew walks to the table, eats one meal and goes back to their own room", (t) => {
  const s = ship(t, { needs: { "rig-1": { toilet: 100, food: 10, rest: 100 } } }), a = s.get("rig-1");
  assert.ok(s.run(60, () => s.view("rig-1").doing === "food") !== null); assert.ok(near(a, fixture("table"))); assert.equal(s.view("rig-1").look.kind, "table"); assert.ok(s.life.errand("rig-1"));
  assert.ok(s.run(20, () => s.life.meals() === 4) !== null); assert.ok(s.run(60, () => a.cell.room === "power" && !a.moving) !== null, "back in the reactor room");
});
test("the toilet is for one, is hidden inside and takes the ship's water", (t) => {
  const s = ship(t, { needs: { "medical-1": { toilet: 5, food: 100, rest: 100 }, "weapons-1": { toilet: 8, food: 100, rest: 100 } } }); let most = 0;
  assert.ok(s.run(60, () => s.view("medical-1").doing === "toilet") !== null); assert.equal(s.view("medical-1").hidden, true); assert.ok(near(s.get("medical-1"), fixture("wc")));
  assert.ok(s.run(120, () => { most = Math.max(most, s.life.people().filter((p) => p.doing === "toilet").length); return s.life.toilet().uses === 2; }) !== null); assert.equal(most, 1);
});
test("the tired one takes a free bunk, gets up beside it; without a bunk sleeps on a mat", (t) => {
  const tired = { "weapons-1": { toilet: 100, food: 100, rest: 5 } }, s = ship(t, { needs: tired, bunk: true }), a = s.get("weapons-1");
  assert.ok(s.run(60, () => a.restingBunk === "bunk-1") !== null); assert.ok(s.run(40, () => !a.restingBunk) !== null); assert.equal(s.blocked(a.cell), false); assert.ok(s.view("weapons-1").needs.rest > 90);
  const m = ship(t, { needs: tired }); assert.ok(m.run(60, () => m.view("weapons-1").mat) !== null); assert.equal(m.get("weapons-1").cell.room, "turret");
});
test("work under the floor is done down a hatch, over its place", (t) => {
  const s = ship(t, { saved: { garden: { stage: "ripe", t: 60 } } });
  let who; assert.ok(s.run(90, () => (who = s.life.people().find((p) => p.doing === "harvest"))) !== null); assert.equal(who.below, true); assert.equal(who.hidden, true);
  assert.ok(Math.abs(C.holdCellX(s.get(who.id).cell) - L.PLACES.calico.garden) < 1.2);
});
test("the player's order comes first: the walk stops at the next cell, the bunk is left, the pilot never leaves the helm", (t) => {
  const s = ship(t, { needs: { "rig-1": { toilet: 100, food: 5, rest: 100 }, "weapons-1": { toilet: 100, food: 100, rest: 5 } }, bunk: true }), a = s.get("rig-1"), pilot = { ...s.get("pilot-1").cell };
  s.busy.add("weapons-1"); s.run(20, () => a.moving && a.path.length > 3); s.busy.add("rig-1"); s.run(0.1); assert.ok(a.path.length <= 1); s.run(1); assert.equal(a.moving, false); const at = a.cell; s.run(20); assert.equal(a.cell, at); assert.equal(s.life.errand("rig-1"), false);
  const w = s.get("weapons-1"); s.busy.delete("weapons-1"); s.run(60, () => w.restingBunk); assert.equal(w.restingBunk, "bunk-1"); s.busy.add("weapons-1"); s.run(0.1); assert.equal(w.restingBunk ?? null, null); assert.equal(s.blocked(w.cell), false);
  s.run(60); assert.equal(s.life.people().some((p) => /^pilot/.test(p.id)), false); assert.deepEqual({ ...s.get("pilot-1").cell }, pilot);
});
test("a bunk the player ordered and a walk somebody else ordered are not touched", (t) => {
  const s = ship(t, { needs: { "weapons-1": { toilet: 5, food: 5, rest: 100 }, "rig-1": { toilet: 100, food: 5, rest: 100 } }, bunk: true }), w = s.get("weapons-1"), a = s.get("rig-1");
  Object.assign(w, { cell: D.walkCell(9, 34), x: 9, y: 34, path: [], restingBunk: "bunk-1" }); D.orderWalk(a, D.roomCell("cargo"), s.blocked); const path = a.path;
  s.run(1); assert.equal(a.path, path); s.run(30); assert.equal(w.restingBunk, "bunk-1");
});
test("a shut way is tried again later, nobody is teleported", (t) => {
  let open = false; const s = ship(t, { needs: { "rig-1": { toilet: 100, food: 5, rest: 100 } }, hooks: { canCross: (a, b) => open || a.room === b.room } }), a = s.get("rig-1");
  s.run(30); assert.equal(a.cell.room, "power"); open = true; assert.ok(s.run(60, () => s.view("rig-1").doing === "food") !== null);
});
test("deck and hold share one save: the needs of whoever is absent are kept", (t) => {
  const storage = memory(), s = ship(t, { storage, needs: { "medical-1": { toilet: 61, food: 62, rest: 63 }, "pilot-1": { toilet: 41, food: 42, rest: 43 } } }); s.run(1); s.life.save();
  const saved = JSON.parse(storage.getItem("bcm-hold-life-1:calico")); assert.deepEqual(saved.needs["pilot-1"], { toilet: 41, food: 42, rest: 43 });
  const hold = L.create({ crew: [{ id: "medical-1", x: 0 }], stations: L.PLACES.calico, saved }); assert.ok(Math.abs(hold.people()[0].needs.food - 62) < 1); assert.ok(hold.snapshot().needs["weapons-1"]);
});
test("half an hour without the player: nobody starves, nobody stands on a blocked or a shared cell", (t) => {
  const s = ship(t, { bunk: true }); let worst = 100;
  for (let i = 0; i < 1800; i += 1) { s.run(1); const still = s.actors.filter((a) => !a.moving); for (const a of still) if (!a.restingBunk) assert.equal(s.blocked(a.cell), false); assert.equal(new Set(still.map((a) => a.cell.x + "," + a.cell.y)).size, still.length, "two in one cell"); worst = Math.min(worst, ...s.life.people().map((p) => p.needs.food)); }
  assert.ok(worst > 0, "hunger " + worst); const w = s.life.water(); assert.ok(Math.abs(w.clean + w.dirty + w.bed + s.life.pipes().reduce((n, q) => n + q.spill, 0) - w.total) < 1e-6);
});
test("on the deck they go round the machines, one after another, and the seated ones stay", (t) => {
  const done = {}, s = ship(t, { hooks: { partX: (id) => ({ engine: 4.45, gun: 0.15, radar: -2.9, shields: 1.35, life: 2.9 })[id], onDuty: (kind, id, place) => { (done[kind] ||= new Set()).add(id); const thing = C.fixedProps.find((p) => p.system === place); if (thing) assert.ok(near(s.get(id), thing), kind); } } });
  s.run(400); for (const k of ["fuel", "load", "shield", "vent", "stow", "kit"]) assert.ok(done[k], "nobody did " + k); assert.ok(!Object.values(done).some((who) => who.has("navigator-1") || who.has("pilot-1")));
});
