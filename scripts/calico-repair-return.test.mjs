// Owner 24.12.2026 (0.17.660): BUG-089 "почему-то я не могу лететь", BUG-088 "чини сам, а как его чинить?",
// BUG-087 "toolbox … вообще никак не соприкасается с реальностью".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (name) => readFileSync(new URL("../mini-sim/assets/js/" + name, import.meta.url), "utf8");

function flight() {
  const data = new Map(), state = { power: 1, down: false, claimed: false, breaker: null };
  const damage = {
    shipInfo: () => ({ id: "calico-evac" }), systemPower: () => state.power, breakerStatus: () => state.breaker,
    crewSurvival: (id) => ({ incapacitated: id === "pilot" && state.down }), isCrewSurvivalClaimed: (id) => id === "pilot" && state.claimed,
  };
  const box = vm.createContext({
    BCMMiniSimConfig: { shipCatalog: [{ id: "calico-evac", crewPosts: ["pilot", "navigator", "medical"] }] },
    BCMCalicoDeckCore: { normalizeState: (s) => s }, BCMShipDamage: damage, BCMiniSimAPI: { getVoyageShip: () => ({ id: "calico-evac" }) },
    localStorage: { getItem: (k) => data.get(k) || null, setItem: (k, v) => data.set(k, v) }, performance: { now: () => 0 },
  });
  box.window = box;
  vm.runInContext(read("calico-voyage-core.js"), box); vm.runInContext(read("calico-voyage-host.js"), box);
  const session = box.BCMCalicoVoyageCore.createSession(box.localStorage, "calico-evac", box.BCMCalicoDeckCore);
  session.start(); box.BCMCalicoVoyageHost.bindSession(session);
  const helm = (now, extra) => box.BCMCalicoVoyageHost.helmStatus("calico-evac", { now, ...extra });
  return { state, session, damage, helm };
}

test("the pilot taken off for a repair walks back when the ship is asked to fly", () => {
  const { session, damage, helm } = flight();
  assert.equal(helm(0).ready, true);
  session.setPhysicalHelm(null); // calico-voyage.js requestRepair
  assert.equal(session.helmReady(damage), false, "the ship used to stand here for good");
  const first = helm(1000);
  assert.equal(first.reason, "walking"); assert.equal(first.text, "Пилот идёт к штурвалу · 4 с");
  assert.equal(helm(3500).ready, false);
  assert.equal(helm(5000).ready, true); assert.equal(session.helmCrewId(), "pilot");
  assert.match(helm(1).text, /^$/);
});

test("what the walk cannot fix is said aloud", () => {
  const { state, session, helm } = flight();
  session.setPhysicalHelm(null);
  assert.equal(helm(0, { deckOpen: true }).reason, "deck"); assert.equal(helm(9000, { deckOpen: true }).ready, false, "an open deck shows the real walk");
  state.claimed = true; assert.equal(helm(10000).reason, "busy"); state.claimed = false;
  state.down = true; assert.match(helm(10000).text, /без сознания/); assert.equal(helm(90000).ready, false); state.down = false;
  state.power = 0; assert.match(helm(10000).text, /без питания/);
  state.breaker = { tripped: true }; assert.match(helm(10000).text, /залит водой/); assert.match(helm(10000, { english: true }).text, /flooded/);
  state.power = 1; assert.equal(helm(20000).reason, "walking"); assert.equal(helm(24000).ready, true);
});

test("the flight asks for the pilot and shows the reason in the cockpit and in the strategy", () => {
  const sim = read("mini-sim.js");
  assert.match(sim, /BCMCalicoVoyageHost\?\.helmStatus\?\.\(chosenFlight\.id/);
  assert.match(sim, /calicoHelmNote\|\|tactics\.state/);
  const deck = read("calico-voyage.js");
  assert.equal(deck.match(/seatPilot\(\);/g).length, 2, "the deck must find the returned pilot at the console");
});

test("the toolbox is one real thing on the deck, also in an old save, and never on a taken cell", () => {
  const scope = {};
  for (const file of ["ship-deck-items.js", "calico-deck-core.js", "calico-deck-items.js"]) vm.runInThisContext("(function(window){\n" + read(file) + "\n})")(scope);
  const D = scope.BCMCalicoDeckCore, C = scope.BCMCalicoDeckItems, items = C.initialItems();
  const before = items.length;
  C.ensureToolbox(items); C.ensureToolbox(items);
  assert.equal(items.length, before + 2, "the toolbox and the gas pump");
  const box = items.find((i) => i.type === "tools"), cell = D.walkCell(box.cell.x, box.cell.y);
  assert.equal(box.type, "tools"); assert.equal(cell.room, "cargo"); assert.ok(!cell.door);
  assert.ok(!items.some((i) => i !== box && i.cell.x === box.cell.x && i.cell.y === box.cell.y));
  const other = C.ensureToolbox([], [box.cell]).find((i) => i.type === "tools");
  assert.ok(other.cell.x !== box.cell.x || other.cell.y !== box.cell.y);
  const [pilot] = D.createWalkCrew([{ id: "pilot", room: "cargo" }]);
  const transport = C.createTransport([pilot], items);
  assert.ok(transport.orderPickup(pilot, box));
  for (let i = 0; i < 1200 && (pilot.moving || transport.task(pilot)); i++) transport.tick(pilot, 1 / 60);
  assert.equal(pilot.carrying, box, "the toolbox cannot be taken");
  assert.equal(D.cargoVisual(box), "tools"); assert.equal(D.CARGO_VISUALS.tools.label, "Инструменты");
  const hold = C.createHoldCargo(pilot, items, transport);
  assert.ok(hold.view().some((i) => i.type === "tools" && i.carried), "the hold does not see it in the hands");
});

test("repair answers the gamepad's A on the deck and says what to hold in the hold", () => {
  const deck = read("calico-voyage.js"), hold = read("hull-dive.js");
  assert.match(deck, /return heroRepair\(a,slot,padIndex\);/); assert.equal(deck.match(/\)padPick\(|else padPick\(/g).length, 2);
  assert.match(hold, /держи A \/ F, чтобы чинить/); assert.match(hold, /inHands&&!\(mend&&inHands\.type==="tools"\)/);
  assert.equal(hold.match(/D\.repair\(target\.id, dt\*\(toolboxNear\(player,index\)\?TOOLBOX_SPEED:1\)\)/g).length, 2);
});

test("BUG-096: a wrecked save is one press away from a ship that flies, and the cargo stays", () => {
  const store = new Map();
  const load = () => {
    const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Date, performance: { now: () => 0 },
      localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
      BCMMiniSimConfig: { shipCatalog: [{ id: "calico-evac", crewPosts: ["pilot", "navigator", "medical"] }] },
      BCMCalicoDeckCore: { normalizeState: (s) => s }, BCMiniSimAPI: { getVoyageShip: () => ({ id: "calico-evac" }) } });
    box.window = box;
    for (const f of ["ship-damage-core.js", "calico-voyage-core.js", "calico-voyage-host.js"]) vm.runInContext(read(f), box);
    box.BCMShipDamage.setShip({ id: "calico-evac", size: "medium" }); return box;
  };
  const a = load(), D = a.BCMShipDamage; a.BCMCalicoVoyageHost.helmStatus("calico-evac", { now: 0 });
  D.part("helm").condition = 0; D.part("engine").condition = 0; D.ship().rooms[2].water = .9; D.cargo().toolkits = 9; D.save();
  const b = load(), H = b.BCMCalicoVoyageHost;
  assert.equal(H.helmStatus("calico-evac", { now: 0 }).reason, "power", "the wreck is still there after a reload");
  assert.equal(H.refit("calico-evac"), true);
  assert.equal(H.helmStatus("calico-evac", { now: 1 }).ready, true); assert.equal(b.BCMShipDamage.effects().thrust, 1);
  assert.equal(b.BCMShipDamage.cargo().toolkits, 9);
  assert.equal(load().BCMCalicoVoyageHost.helmStatus("calico-evac", { now: 2 }).ready, true, "the repair is saved too");
  const sim = read("mini-sim.js"); assert.match(sim, /else if\(wantsThrust\)\{/); assert.match(sim, /dataset\.setting="refitShip"/);
});

test("BUG-116: the strategy sees an unconscious pilot before the order, and one press raises him", () => {
  const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Date, performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    BCMMiniSimConfig: { shipCatalog: [{ id: "calico-evac", crewPosts: ["pilot", "navigator", "medical"] }] },
    BCMCalicoDeckCore: { normalizeState: (s) => s }, BCMiniSimAPI: { getVoyageShip: () => ({ id: "calico-evac" }) } });
  box.window = box;
  for (const f of ["ship-damage-core.js", "calico-voyage-core.js", "calico-voyage-host.js"]) vm.runInContext(read(f), box);
  const D = box.BCMShipDamage, H = box.BCMCalicoVoyageHost;
  D.setShip({ id: "calico-evac", size: "medium" });
  assert.equal(H.helmStatus("calico-evac", { now: 0, peek: true }).ready, true);
  assert.equal(H.aidPilot("calico-evac"), false, "a pilot on his feet needs no aid");
  D.part("engine").condition = 0.4;
  D.ship().crewSurvival.pilot = { reserveMs: 0, hpMilli: 0 };
  assert.equal(H.helmStatus("calico-evac", { now: 0, peek: true }).reason, "down");
  const lease = D.claimCrewSurvival("pilot");
  assert.equal(D.aidCrew("pilot"), false, "a Crew walked by a player keeps his own survival"); lease.release();
  assert.equal(H.aidPilot("calico-evac"), true);
  assert.equal(D.crewSurvival("pilot").incapacitated, false);
  assert.equal(D.part("engine").condition, 0.4, "first aid does not repair the ship");
  const after = [0, 5000].map((now) => H.helmStatus("calico-evac", { now }));
  assert.equal(after[1].ready, true, "the pilot reaches the helm");
});

test("BUG-116: a look from the strategy does not call the pilot away from his work", () => {
  const sim = read("mini-sim.js");
  assert.match(sim, /else if\(tactics\.active\)\{[\s\S]{0,300}peek:true/);
  assert.match(sim, /else if\(!calicoHelmNote&&\(!follow\|\|tactics\.waypoint\)\)tactics\.progress\+=dt;/);
});
