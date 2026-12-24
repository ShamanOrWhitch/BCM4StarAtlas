// Owner 24.12.2026: "газы вверху, надо взять этот насос и перетащить его выше … кислород закачивать в баллон … кто легче, кто тяжелее".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (n) => readFileSync(new URL("../mini-sim/assets/js/" + n, import.meta.url), "utf8");
function ship(saved) {
  const store = new Map(saved ? [["bcm-ship-damage-v1", saved]] : []);
  const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Date, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } });
  box.window = box; vm.runInContext(read("ship-damage-core.js"), box);
  return { D: box.BCMShipDamage, store };
}
const run = (D, s) => { for (let i = 0; i < s * 10; i++) D.step(.1); };
const closed = (D, room) => { D.setBulkhead?.(0, false); D.setBulkhead?.(1, false); D.setVent(room, false); };

test("light gas gathers under the ceiling, heavy gas on the floor", () => {
  const { D } = ship(); closed(D, 1);
  for (const k of ["H2", "CO2", "Cl2"]) D.setRoomGas(1, k, .1);
  run(D, 20);
  const [low, high] = D.ship().rooms[1].gasLayers;
  assert.ok(high.H2 > low.H2 * 2 && low.CO2 > high.CO2 && low.Cl2 > high.Cl2 * 2);
  assert.ok(low.Cl2 / high.Cl2 > low.CO2 / high.CO2, "chlorine is heavier than CO2");
});

test("the pump clears hydrogen only when its nozzle is raised", () => {
  const left = (high) => {
    const { D } = ship(); closed(D, 1); D.setRoomGas(1, "H2", 0, 0); D.setRoomGas(1, "H2", .2, 1);
    D.setGasPump({ room: 1, high, mode: "waste" }); run(D, 3);
    return D.ship().rooms[1].gasLayers.reduce((n, l) => n + l.H2, 0);
  };
  assert.ok(left(true) < left(false) * .65, `raised ${left(true)}, on the floor ${left(false)}`);
  const { D } = ship(); closed(D, 1); D.setRoomGas(1, "H2", .2, 1); D.setGasPump({ room: -1, high: true, mode: "waste" });
  assert.equal(D.gasPump().room, -1); run(D, 2); assert.equal(D.gasPump().work, "", "a pump in the hands works");
});

test("oxygen goes into the tank and back out, none is lost, and it makes a thin room breathable", () => {
  const { D } = ship(); closed(D, 0); closed(D, 2); D.setVent(1, false); D.setEquipment("life", false);
  const o2 = () => D.ship().rooms.reduce((n, r) => n + (r.gasLayers[0].O2 + r.gasLayers[1].O2) / 2 * (r.x1 - r.x0), 0) + D.gasPump().tank;
  const before = o2();
  D.setGasPump({ room: 0, high: false, mode: "fill" }); run(D, 20);
  assert.ok(Math.abs(D.gasPump().tank - D.gasPump().cap) < 1e-6 && Math.abs(o2() - before) < 1e-6);
  D.ship().rooms[2].air = .1; const thin = o2();
  D.setGasPump({ room: 2, mode: "release" }); run(D, 15);
  assert.ok(D.ship().rooms[2].air > .8 && Math.abs(o2() - thin) < 1e-6, "air " + D.ship().rooms[2].air);
});

test("a broken reactor lets hydrogen out, repair stops it, and fire turns it into water", () => {
  const { D } = ship(); closed(D, 2); D.part("engine").condition = 30; const at = D.part("engine").room;
  run(D, 12); const leaked = D.ship().rooms[at].gasLayers[1].H2; assert.ok(leaked > .04, "no leak: " + leaked);
  assert.deepEqual({ ...D.airAdvice(at) }, { code: "leak", room: at, part: "engine", gas: "H2" });
  D.part("engine").condition = 100;
  assert.deepEqual({ ...D.airAdvice(at) }, { code: "gas", room: at, gas: "H2", high: true });
  const steam = D.ship().rooms[at].gasLayers[1].H2O; D.ship().rooms[at].fire = .1; D.step(.1);
  assert.ok(D.ship().rooms[at].gasLayers[1].H2 < leaked * .1 && D.ship().rooms[at].gasLayers[1].H2O > steam && D.ship().rooms[at].fire > .15);
});

test("automatic mode: bad air out, then oxygen in; the next step is told; the setting survives a reload", () => {
  const { D, store } = ship(); closed(D, 1); D.setEquipment("life", false);
  D.setRoomGas(1, "Cl2", .05, 0); D.ship().rooms[1].air = .4;
  D.setGasPump({ room: 1, high: false, mode: "auto" }); D.step(.1); assert.equal(D.gasPump().work, "waste");
  assert.equal(D.gasAt(1, 0).unsafe, true); run(D, 25);
  assert.equal(D.gasAt(1, 0).unsafe, false); assert.ok(D.ship().rooms[1].air > .5, "air " + D.ship().rooms[1].air);
  D.ship().rooms[1].air = 1; assert.equal(D.airAdvice(1).code, "ok"); D.ship().rooms[2].water = .5; assert.equal(D.airAdvice(1).code, "go");
  D.save(); const again = ship([...store.values()][0]).D.gasPump(); assert.equal(again.mode, "auto"); assert.equal(again.room, 1);
});

test("the Crew models get their own colours instead of bare metal, and the Crew no longer crawls", () => {
  const core = read("crew-core.js");
  assert.match(core, /m\.vertexColors = true; m\.metalness = 0;/);
  assert.equal((read("calico-voyage.js").match(/paintCrewModel/g) || []).length, 2);
  assert.equal((read("hull-dive.js").match(/paintCrewModel/g) || []).length, 2);
  assert.match(read("calico-deck-core.js"), /WALK_CELLS_PER_SECOND\*\(rowScale===3\?2\.2:1\)/);
});
