// IDEA-159, N5: a friend works in the hold of another's ship; the ship, its damage and its toolkits stay the owner's.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { isHoldActs, isHoldPeople, isHoldState } from "../mini-sim/network/shared-hold.mjs";

const source = readFileSync(new URL("../mini-sim/assets/js/ship-damage-core.js", import.meta.url), "utf8");
function ship(id, size) {
  const store = new Map();
  const box = vm.createContext({ console, performance: { now: () => 0 },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } });
  box.window = box;
  vm.runInContext(source, box);
  box.BCMShipDamage.setShip({ id, size });
  return box.BCMShipDamage;
}
const wire = (value) => JSON.parse(JSON.stringify(value));

test("the picture and the orders pass the server's check and fit one message", () => {
  const D = ship("packlite", "medium"), picture = wire(D.holdPicture());
  assert.ok(isHoldState(picture));
  assert.ok(JSON.stringify(picture).length < 1500);
  assert.equal(isHoldState({ ...picture, extra: 1 }), false);
  assert.equal(isHoldState({ ...picture, kits: null }), false);
  assert.equal(isHoldState({ ...picture, rooms: picture.rooms.slice(1) }), false);
  assert.ok(isHoldActs([["repair", "hold-low", 0.1], ["douse", 1, 0.1]]));
  assert.equal(isHoldActs([["refit", "hold-low", 1]]), false);
  assert.equal(isHoldPeople([[0, null, 1]]), false);
});

test("the guest mends the owner's breach with the owner's toolkits; the guest's own ship is untouched", () => {
  const host = ship("packlite", "medium"), guest = ship("pearce-x5", "xx-small");
  host.cargo().toolkits = 60; guest.cargo().toolkits = 7;
  const plate = host.part("hold-low"); plate.condition = 20; plate.breach = 0.4;
  guest.part("engine").condition = 64;
  assert.ok(guest.beginVisit(wire(host.holdPicture())));
  assert.equal(guest.shipInfo().id, "packlite");
  assert.ok(guest.part("hold-low").breach > 0);
  assert.equal(guest.available(), 60);
  for (let i = 0; i < 80; i += 1) {
    guest.repair("hold-low", 0.1);
    host.doOrders(wire(guest.takeOrders()));
    guest.seePicture(wire(host.holdPicture()));
  }
  assert.equal(host.part("hold-low").breach, 0);
  assert.ok(host.cargo().toolkits < 60);
  assert.equal(guest.available(), host.cargo().toolkits);
  assert.equal(guest.cargo().toolkits, 7, "the flight still sees the guest's own cargo");
  assert.ok(guest.endVisit());
  assert.equal(guest.shipInfo().id, "pearce-x5");
  assert.equal(guest.part("engine").condition, 64);
  assert.equal(guest.part("hold-low").condition, 100);
});

test("fire, water, hatches and switches answer to the guest, posts and refits do not", () => {
  const host = ship("packlite", "medium"), guest = ship("pearce-x5", "xx-small");
  host.ship().rooms[1].fire = 0.4; host.ship().rooms[2].water = 0.5;
  guest.beginVisit(wire(host.holdPicture()));
  guest.douse(1, 0.4); guest.handPump(2, 0.4); guest.toggleBulkhead(0); guest.setVent(1, false); guest.setEquipment("pump", false);
  host.doOrders(wire(guest.takeOrders()));
  assert.ok(host.ship().rooms[1].fire < 0.3 && host.ship().rooms[2].water < 0.45);
  assert.deepEqual([host.ship().bulkheads[0].open, host.ship().rooms[1].ventOpen, host.ship().equipment.pump], [false, false, false]);
  assert.equal(guest.takeOrders().length, 0);
  host.part("gun").condition = 10;
  host.doOrders([["refit", 0, 1], ["setShip", 0, 1], ["repair", "gun", 1e9], ["repair", "no-such-part", 1]]);
  assert.ok(host.part("gun").condition < 20, "one message never does more than half a second of work");
});

test("a hit during the visit lands on the guest's own ship, and a new ship ends the visit", () => {
  const host = ship("packlite", "medium"), guest = ship("pearce-x5", "xx-small");
  guest.beginVisit(wire(host.holdPicture()));
  guest.hit({ z: 0, power: 20, side: "low" });
  assert.equal(guest.part("hold-low").condition, 100);
  assert.ok(guest.effects().hull < 100 && guest.effects(true).hull === 100);
  guest.setShip({ id: "pearce-x5", size: "xx-small" });
  assert.ok(guest.visiting(), "the flight binds its own ship every frame");
  guest.setShip({ id: "opal", size: "xx-small" });
  assert.equal(guest.visiting(), false);
  assert.equal(guest.shipInfo().id, "opal");
});
