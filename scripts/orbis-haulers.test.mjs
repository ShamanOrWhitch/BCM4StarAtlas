// Owner 04.12.2026: "magic carpet — это механики Орбиса, сейчас в разработке, нужны доработки оттуда". In that
// genre the loot is not ferried by the hero: the hero marks it as his, and carriers from his castle fly out, fetch it
// and bring it home, while a rival's carriers steal what is not marked; shooting a carrier down drops what it holds.
// On Orbis the carriers are Maxhog haulers (owner 03.12.2026: "Maxhog — это грузовой транспорт, по планете грузы
// возить"). The test plays it through the level: the pilot's bolts, the frame step, nothing set by hand but loot.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

await import("../mini-sim/assets/js/ship-core.js");
const { createOrbis } = await import("../mini-sim/first-planet/src/game/sphere/orbis.ts");

const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const stock = (s) => Object.values(s.materials).reduce((a, b) => a + b, 0);

/** A drop on the ground, `ahead` metres along the ship's nose and `side` metres to its right. */
function lootBy(game, ahead, side = 0) {
  const ship = game.state.ship;
  const right = norm({ x: ship.up.y * ship.forward.z - ship.up.z * ship.forward.y, y: ship.up.z * ship.forward.x - ship.up.x * ship.forward.z, z: ship.up.x * ship.forward.y - ship.up.y * ship.forward.x });
  const n = norm(add(add(ship.position, ship.forward, ahead), right, side));
  const drop = { kind: "crate", at: game.state.ground(n, 0.4), taken: false };
  game.state.drops.push(drop);
  return drop;
}

function play(game, seconds, intent = () => ({})) {
  for (let i = 0; i < seconds * 60; i += 1) game.step(1 / 60, intent(i));
}

test("loot the pilot shoots past is marked ours, and a hauler from the base brings it home; the pilot does not fly it", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  play(game, 0.5);
  const drop = lootBy(game, 12);
  play(game, 0.6, () => ({ fire: true }));
  assert.equal(game.state.hold.length, 0, "the pilot took the loot himself");
  play(game, 120);
  assert.ok(drop.taken, "the loot shot past is never fetched: the pilot still has to ferry every crate himself");
  assert.equal(stock(game.state), 1, `the base holds ${stock(game.state)} materials, not the one crate the hauler brought`);
  assert.equal(game.state.hold.length, 0, "the crate went into the pilot's hold, not a hauler's");
});

test("loot nobody marked is stolen by a pirate hauler and taken to the fortress while the pirates hold a tower", () => {
  const game = createOrbis(5);
  game.takeShip("barge");
  play(game, 0.5);
  const drop = lootBy(game, 70, 20);
  play(game, 300); // twice the way since the planet is twice as big
  assert.ok(drop.taken, "loot left unmarked lies there for ever: nobody contests it");
  assert.equal(stock(game.state), 0, "unmarked loot reached the base by itself");
  assert.equal(game.state.stolen, 1, "the pirates' haul is not counted");
});

test("a pirate hauler shot down drops what it carries; while it is down it steals nothing", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  play(game, 0.5);
  const drop = lootBy(game, 45, 0);
  const thief = () => game.state.haulers.find((h) => h.pirate);
  let downed = false;
  // Wait for the thief to come for the loot, then turn to it and fire.
  for (let i = 0; i < 160 * 60 && !downed; i += 1) {
    const t = thief();
    const ship = game.state.ship;
    let intent = {};
    if (t && t.task !== "down" && dist(t.at, ship.position) < 55) {
      const to = { x: t.at.x - ship.position.x, y: t.at.y - ship.position.y, z: t.at.z - ship.position.z };
      const u = ship.up, f = ship.forward;
      const h = to.x * u.x + to.y * u.y + to.z * u.z;
      const flat = norm({ x: to.x - u.x * h, y: to.y - u.y * h, z: to.z - u.z * h });
      const side = (f.y * flat.z - f.z * flat.y) * u.x + (f.z * flat.x - f.x * flat.z) * u.y + (f.x * flat.y - f.y * flat.x) * u.z;
      const ahead = f.x * flat.x + f.y * flat.y + f.z * flat.z;
      intent = { yaw: side > 0 ? -0.8 : 0.8, fire: ahead > 0.98 };
    }
    game.step(1 / 60, intent);
    downed = thief().task === "down";
  }
  assert.ok(downed, "the pirate hauler cannot be shot down");
  assert.equal(game.state.stolen, 0, "the pirates still got the loot");
  assert.ok(game.state.drops.some((d) => !d.taken) || drop.taken, "the thief's cargo vanished with it");
});

test("pirate towers fire at haulers too; a hauler shot down spills its cargo and comes back after a while", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  play(game, 0.5);
  const tower = game.state.towers[0];
  // Marked loot at the foot of a pirate tower: the hauler has to fly into its fire.
  const n = norm(tower.at);
  game.state.drops.push({ kind: "board", at: game.state.ground(n, 0.4), taken: false, ours: true });
  const own = () => game.state.haulers.filter((h) => !h.pirate);
  let wasDown = false, back = false;
  for (let i = 0; i < 200 * 60 && !back; i += 1) {
    game.step(1 / 60, {});
    if (own().some((h) => h.task === "down")) wasDown = true;
    else if (wasDown) back = true;
  }
  assert.ok(wasDown, "the towers never touch a hauler: hauling under a tower costs nothing");
  assert.ok(back, "a downed hauler never comes back");
});


test("an outbound pirate abandons its pickup when the last hostile tower is captured", () => {
  const game = createOrbis(5);
  game.takeShip("barge");
  const drop = lootBy(game, 70, 20);
  const thief = game.state.haulers.find(h => h.pirate);
  game.step(0.1, {});
  assert.equal(thief.task, "out");
  assert.equal(thief.target, drop);
  for (const t of game.state.towers) t.captured = true;
  game.step(0.1, {});
  assert.equal(thief.task, "back");
  assert.equal(thief.target, null);
  assert.equal(thief.cargo, null);
  play(game, 100);
  assert.equal(thief.task, "idle");
  assert.equal(drop.taken, false);
  assert.equal(game.state.stolen, 0);
});

test("cargo already aboard the pirate is not erased by the final shield collapse", () => {
  const game = createOrbis(5);
  game.takeShip("barge");
  const thief = game.state.haulers.find(h => h.pirate);
  thief.task = "back";
  thief.cargo = "crate";
  for (const t of game.state.towers) t.hp = 0;
  game.step(0.1, {});
  assert.equal(thief.task, "idle");
  assert.equal(thief.cargo, null);
  assert.equal(game.state.stolen, 1);
});
