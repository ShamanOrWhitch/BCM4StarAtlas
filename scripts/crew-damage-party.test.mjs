// Owner 24.12.2026: "своя команда до сих пор не двигается. Ничего никто не занят, ничего никто не чинит … корабль, если он
// стукнется, и пока кто-нибудь не прибежит внутри и не починит, под интеллектом он или под игроком, вообще должен тухнуть".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (n) => readFileSync(new URL("../mini-sim/assets/js/" + n, import.meta.url), "utf8");
function ship({ crew = ["navigator", "medical", "rig"], host = false } = {}) {
  const store = new Map();
  const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Date, performance: { now: () => 0 },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    BCMMiniSimConfig: { shipCatalog: [{ id: "calico-evac", crewPosts: ["pilot", "navigator", "medical", "rig"] }] }, BCMCalicoDeckCore: { normalizeState: (s) => s } });
  box.window = box;
  vm.runInContext(read("ship-damage-core.js"), box);
  const D = box.BCMShipDamage; D.setShip({ id: "calico-evac", size: "medium" });
  if (host) {
    vm.runInContext(read("calico-voyage-core.js"), box); vm.runInContext(read("calico-voyage-host.js"), box);
    box.session = box.BCMCalicoVoyageCore.createSession(box.localStorage, "calico-evac", box.BCMCalicoDeckCore);
    box.BCMCalicoVoyageHost.bindSession(box.session);
  } else if (crew) D.setPartySource(() => crew.map((id, i) => ({ id, x: [-4.4, -1, 2.6][i] })));
  return { D, box };
}
const run = (D, s, each) => { for (let i = 0; i < s * 20; i++) { D.step(.05, "space"); each?.(i / 20); } };
const breach = (D) => { const p = D.part("stern-low"); p.condition = 20; p.breach = .6; };

test("free Crew notices a breach, runs there and closes it; one goes, not everybody", () => {
  const { D } = ship(); D.cargo().toolkits = 80; breach(D); let started = null, ran = false, most = 0;
  run(D, 40, (t) => { const busy = D.partyState().filter((w) => w.part); most = Math.max(most, busy.length); if (busy.length && started === null) started = t; ran ||= busy.some((w) => w.doing === "run"); });
  assert.ok(started >= 2.3 && started < 4, "starts at " + started); assert.ok(ran);
  assert.equal(D.part("stern-low").breach, 0); assert.equal(most, 1);
  assert.ok(D.partyState().every((w) => !w.part), "they do not go home");
});

test("fire, water and a dying reactor are worked on at once by different hands", () => {
  const { D } = ship(); D.setEquipment("pump", false); D.cargo().toolkits = 30;
  D.ship().rooms[0].fire = .4; D.ship().rooms[1].water = .5; D.part("engine").condition = 20;
  let most = 0; run(D, 60, () => { most = Math.max(most, new Set(D.partyState().map((w) => w.part).filter(Boolean)).size); });
  assert.equal(most, 3); assert.ok(D.ship().rooms[0].fire < .02 && D.ship().rooms[1].water <= .12);
  assert.ok(D.part("engine").condition >= 75 && D.part("engine").condition < 90, "the full repair is the player's: " + D.part("engine").condition);
});

test("with nobody to come the ship goes dark; with the Crew it does not", () => {
  const left = (crew) => { const { D } = ship({ crew }); D.setPartySource(() => crew.map((id) => ({ id, x: 0 }))); D.part("engine").condition = 40; run(D, 240); return D.electricalPower(); };
  assert.equal(left([]), 0); assert.ok(left(["rig"]) > .9);
});

test("the unconscious, the claimed and those behind a closed hatch stay; an empty suit does not enter vacuum", () => {
  const { D } = ship({ crew: ["navigator"] }); D.setBulkhead(0, false); breach(D); run(D, 12);
  assert.ok(!D.partyState()[0]?.part && D.part("stern-low").breach > 0);
  const b = ship({ crew: ["rig"] }); const lease = b.D.claimCrewSurvival("rig"); breach(b.D); run(b.D, 8);
  assert.equal(b.D.partyState().length, 0); lease.release();
});

test("the ship's session sends its Crew, but not the pilot at the helm nor the ones a player leads", () => {
  const { D, box } = ship({ host: true }); breach(D); run(D, 4);
  const ids = D.partyState().map((w) => w.id); assert.ok(ids.length >= 2 && !ids.includes("pilot"), ids.join());
  box.BCMCalicoVoyageHost.setLedCrew([ids[0]]); run(D, 1); assert.ok(!D.partyState().some((w) => w.id === ids[0]));
});

// IDEA-157, step 5: the alarm is not for the Calico only.
const other = (posts, id = "packlite") => { const { D, box } = ship({ crew: null }); box.BCMMiniSimConfig.shipCatalog.push({ id, crewPosts: posts });
  vm.runInContext(read("calico-voyage-core.js"), box); vm.runInContext(read("calico-voyage-host.js"), box); D.setShip({ id, size: "small" }); D.cargo().toolkits = 80; return { D, box, host: box.BCMCalicoVoyageHost }; };

test("on every other ship the Crew of its own seats answers the alarm too, without an open deck", () => {
  const { D, box, host } = other(["pilot", "engineer", "medical"]); breach(D); D.ship().rooms[0].fire = .4; run(D, 40);
  assert.deepEqual([...D.partyState().map((w) => w.id)].sort(), ["engineer", "medical"]);
  assert.equal(D.part("stern-low").breach, 0); assert.ok(D.ship().rooms[0].fire < .02);
  // The one a player walks with in the hold is his, and comes back to the party when the hold closes.
  host.setHoldPlayers(["engineer"]); breach(D); run(D, 1); assert.deepEqual([...D.partyState().map((w) => w.id)], ["medical"]);
  assert.deepEqual([...host.holdCrew("packlite", null, ["engineer"]).map((m) => m.id)], ["medical"], "the hold draws the same people");
  host.setHoldPlayers([]); run(D, 5); assert.equal(D.partyState().length, 2);
  // A seat left empty before the flight stays empty.
  box.BCMMiniCrewSelection = { shipId: "packlite", players: [{ shipSeat: 0 }, { shipSeat: 2 }] }; run(D, 1); assert.deepEqual([...D.partyState().map((w) => w.id)], ["medical"]);
});

test("a ship with the pilot alone has no party, and nothing in it wears out faster than before", () => {
  const { D } = other(["pilot"], "solo"); D.part("engine").condition = 40; breach(D); run(D, 60);
  assert.equal(D.partyState().length, 0); assert.equal(D.part("engine").condition, 40); assert.ok(D.part("stern-low").breach > 0);
});

test("the deck and the hold show the party", () => {
  const deck = read("calico-voyage.js"), hold = read("hull-dive.js");
  assert.match(deck, /answerAlarm\(damage\);/); assert.match(deck, /setLedCrew\?\.\(\[\]\)/);
  assert.match(hold, /moveParty\?\.\(dt\);/); assert.equal(hold.match(/crewViews\.set\(/g).length, 3);
});

test("without toolkits they still slow the leak with a patch, and do not stand there for ever", () => {
  const { D } = ship(); D.cargo().toolkits = 0; breach(D); run(D, 20);
  assert.ok(D.part("stern-low").patched && D.part("stern-low").breach < .05); assert.ok(D.partyState().every((w) => !w.part));
});

// IDEA-160, step D4: the aptitudes of the Crew NFT.
test("an engineer is sent to the broken system from farther away and mends it faster; without skills nothing changes", () => {
  const time = (work, only) => { const { D } = ship(); D.cargo().toolkits = 30; const x = D.part("engine").x;
    D.setPartySource(() => [{ id: "near", x }, { id: "far", x: x - 2, work }].filter((c) => !only || c.id === only)); D.part("engine").condition = 20; let who = null, done = null;
    run(D, 60, (t) => { who ||= D.partyState().find((w) => w.part)?.id; if (D.part("engine").condition >= 75) done ??= t; }); return { who, done }; };
  assert.equal(time(null).who, "near"); assert.equal(time({ repair: 2 }).who, "far");
  const slow = time(null, "far").done, fast = time({ repair: 2 }, "far").done; assert.ok(fast < slow - 1, fast + " against " + slow); assert.equal(time({ repair: NaN }, "far").done, slow);
});

test("the medic's treatment gives health back, but wakes nobody and heals no healthy one", () => {
  const { D } = ship(); const all = D.ship().crewSurvival; all.rig = { reserveMs: 1000, hpMilli: 40000 }; all.medical = { reserveMs: 1000, hpMilli: 0 };
  assert.equal(D.treatCrew("rig", 25), true); assert.equal(D.crewSurvival("rig").health, 65); D.treatCrew("rig", 90); assert.equal(D.crewSurvival("rig").health, 100);
  assert.equal(D.treatCrew("rig", 25), false); assert.equal(D.treatCrew("medical", 25), false); assert.equal(D.treatCrew("nobody", 25), false); assert.equal(D.treatCrew("rig", NaN), false);
});
