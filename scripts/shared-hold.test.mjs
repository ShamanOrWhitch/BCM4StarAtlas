// IDEA-159, N5: a friend works in the hold of another's ship; the ship, its damage and its toolkits stay the owner's.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { isHoldActs, isHoldHeroes, isHoldLife, isHoldPeople, isHoldState } from "../mini-sim/network/shared-hold.mjs";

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

// The Crew and the garden of the owner at the guest's screen.
const lifeBox = vm.createContext({ console });
lifeBox.window = lifeBox;
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/hold-life.js", import.meta.url), "utf8"), lifeBox);
const L = lifeBox.BCMHoldLife;
const faces = { a: { card: 565475, species: "Profound Punaab", name: "Arlinasija Otheelkorgar" }, b: { card: 1011784, species: "Mierese", name: "Crudzor Lexi Eko" } };
const day = () => L.create({ stations: L.PLACES.plain, crew: [{ id: "a", x: -2, profile: { aptitudes: [{ name: "Medical", xp: 50 }] } }, { id: "b", x: 2, profile: null }] });

test("the day of a full crew passes the server's check and fits one message at any hour", () => {
  const crew = Array.from({ length: 14 }, (_, i) => ({ id: "c" + i, x: i - 6, profile: null }));
  // With the machines of the ship, so the round of duties runs too.
  const machines = { engine: 2.6, gun: -2.7, radar: -4.4, shields: 0.5, life: 3 }, did = new Set();
  const life = L.create({ stations: { ...L.PLACES.plain, ...L.dutyPlaces((id) => machines[id]) }, crew });
  for (let i = 0; i < 6000; i += 1) {
    life.step(0.1);
    if (i % 20) continue;
    const wired = wire(L.picture(life, "plain", () => ({ card: 1011784, species: "Profound Punaab", name: "Щщщщщщщщщщщщщщщщщ Фамилия" })));
    assert.ok(isHoldLife(wired), JSON.stringify(wired));
    for (const row of wired.crew) did.add(row[7]);
    assert.ok(new TextEncoder().encode(JSON.stringify({ type: "hold:life", live: true, life: wired })).length < 2048);
  }
  assert.ok(Object.keys(L.DUTIES).some((kind) => did.has(kind)), "the round of duties was on the wire");
  // A new work in the game must be known to the server, or the guest loses the whole Crew.
  const row = wire(L.picture(life, "plain", () => ({ card: 1 })));
  for (const kind of Object.keys(L.WORK)) { row.crew[0][7] = kind; row.crew[0][8] = kind; assert.ok(isHoldLife(row), kind); }
});

test("a link, a script or an unknown word does not pass for a Crew", () => {
  const good = wire(L.picture(day(), "plain", (id) => faces[id]));
  const spoiled = (i, value) => ({ ...good, crew: [Object.assign([...good.crew[0]], { [i]: value })] });
  assert.ok(isHoldLife(good));
  assert.equal(JSON.stringify(good).includes("Otheelkorgar"), false, "only the first name goes out");
  for (const [i, value] of [[0, "https://example.com/x.png"], [0, 1.5], [2, "<img src=x>"], [3, "constructor"], [7, "toString"], [4, null], [11, ["boom", 0, 0, 0]]]) assert.equal(isHoldLife(spoiled(i, value)), false, i + " " + value);
  assert.equal(isHoldLife({ ...good, place: "moon" }), false);
  assert.ok(isHoldHeroes([[565475, "Mierese"], [0, ""]]));
  assert.equal(isHoldHeroes([["565475", "Mierese"]]), false);
});

test("the guest sees the owner's Crew as it is, and it lives on when the owner shuts the hold", () => {
  const owner = day();
  const send = () => wire(L.picture(owner, "plain", (id) => faces[id]));
  const guest = L.mirror(send(), { stations: L.PLACES.plain });
  for (let i = 0; i < 900; i += 1) {
    owner.step(0.1);
    guest.see(send(), true);
    const [mine, theirs] = [owner.people(), guest.people()];
    theirs.forEach((p, k) => {
      assert.ok(Math.abs(p.x - mine[k].x) < 0.01);
      assert.deepEqual([p.doing, p.going, p.moving], [mine[k].doing, mine[k].going, mine[k].moving]);
    });
    assert.equal(guest.garden().stage, owner.garden().stage);
    assert.ok(Math.abs(guest.water().clean - owner.water().clean) < 0.01);
  }
  assert.deepEqual({ ...guest.people()[0].skills }, { Medical: 1 });
  const last = send(), before = guest.people().map((p) => p.x), stage = guest.garden().stage;
  guest.see(last, false);
  assert.deepEqual(guest.people().map((p) => Math.round(p.x * 100)), before.map((x) => Math.round(x * 100)), "nobody jumps");
  assert.equal(guest.garden().stage, stage);
  const did = new Set();
  for (let i = 0; i < 900; i += 1) { guest.see(last, false); guest.step(0.1); guest.people().forEach((p) => did.add(p.doing)); }
  assert.ok(did.size > 3, [...did].join());
  assert.deepEqual(guest.people().map((p) => p.id), last.crew.map(L.crewId));
});
