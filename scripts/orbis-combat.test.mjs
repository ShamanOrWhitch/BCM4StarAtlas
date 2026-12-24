// Owner 30.11.2026 (BUG-056): "башня не пробиваемая … тебя протыкивают враги, а ты их нет"; "не Копьё, а
// Mamba Ex, и все остальные … ближе к лору". A player flies higher than the test bot (the hills and the
// tower's own gunship invite it) and points the nose roughly, not exactly: the shots must still land.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("../mini-sim/assets/js/ship-core.js");
const { createOrbis, FLEET, ORBIS } = await import("../mini-sim/first-planet/src/game/sphere/orbis.ts");

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const turn = (v, axis, angle) => {
  // Rodrigues: v rotated around a unit axis.
  const c = Math.cos(angle), s = Math.sin(angle), k = cross(axis, v), d = dot(axis, v);
  return { x: v.x * c + k.x * s + axis.x * d * (1 - c), y: v.y * c + k.y * s + axis.y * d * (1 - c), z: v.z * c + k.z * s + axis.z * d * (1 - c) };
};

/** Put the ship `away` metres short of a tower at `height` over the ground, the nose off by `offDeg`. */
function lineUp(game, tower, { away = 30, height = 10, offDeg = 4 } = {}) {
  const ship = game.state.ship;
  const n = norm(tower.at);
  // A point on the great circle towards the tower, `away` metres back along the ground.
  const side = norm(cross(n, { x: 0.3, y: 0.2, z: 0.9 }));
  const back = turn(n, side, away / ORBIS.radius);
  ship.hold = height;
  ship.position = game.state.ground(back, height);
  ship.up = norm(ship.position);
  const toward = sub(tower.at, ship.position);
  const flat = norm(sub(toward, { x: ship.up.x * dot(toward, ship.up), y: ship.up.y * dot(toward, ship.up), z: ship.up.z * dot(toward, ship.up) }));
  ship.forward = norm(turn(flat, ship.up, (offDeg * Math.PI) / 180));
  ship.velocity = { x: 0, y: 0, z: 0 };
}

test("the player's fire brings a tower down from where a player flies, not only from the bot's exact line", () => {
  for (const height of [3.2, 10, 15]) {
    const game = createOrbis(5);
    game.takeShip("lancer");
    game.state.hp = 999; // the tower answers back; this test is about the player's hits
    const tower = game.state.towers[2];
    lineUp(game, tower, { height, offDeg: 4 });
    const hp0 = tower.hp;
    for (let i = 0; i < 6 * 60 && tower.hp > 0; i += 1) {
      game.step(1 / 60, { fire: true });
      if (game.state.ship) lineUp(game, tower, { height, offDeg: 4 });
    }
    assert.ok(tower.hp < hp0, `the tower takes no hit from a ship ${height} m over the ground, nose 4° off (hp ${tower.hp}/${hp0})`);
    assert.ok(tower.hp <= 0, `the tower does not fall in six seconds of fire from ${height} m (hp ${tower.hp}/${hp0})`);
  }
});

test("a shot that hits says so: the player sees the tower's strength going down", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  game.state.hp = 999;
  const tower = game.state.towers[2];
  lineUp(game, tower, { height: 10, offDeg: 2 });
  let seen = "";
  for (let i = 0; i < 3 * 60 && tower.hp === 4; i += 1) {
    game.step(1 / 60, { fire: true });
    lineUp(game, tower, { height: 10, offDeg: 2 });
    seen = game.state.note;
  }
  assert.match(seen, /башн/i, "a hit on the tower leaves no word on the screen");
});

test("a shot far to the side does not hit: the aid is a narrow cone, not a homing gun", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  game.state.hp = 999;
  const tower = game.state.towers[2];
  lineUp(game, tower, { height: 10, offDeg: 35 });
  for (let i = 0; i < 3 * 60; i += 1) {
    game.step(1 / 60, { fire: true });
    lineUp(game, tower, { height: 10, offDeg: 35 });
  }
  assert.equal(tower.hp, 4, "a shot 35° off the tower still hits it");
});

test("the captain's ships carry their catalogue names and models (lore), not invented ones", () => {
  const catalog = JSON.parse(readFileSync(new URL("../mini-sim/assets/mesh/ships/catalog.json", import.meta.url), "utf8")).families;
  for (const make of FLEET) {
    const family = catalog.find((f) => f.id === make.model);
    assert.ok(family, `${make.name}: model ${make.model} is not in the ship catalogue`);
    assert.equal(make.name, family.name, `the ship on model ${make.model} is called "${make.name}", the catalogue says "${family.name}"`);
  }
  assert.ok(FLEET.some((f) => f.model === "mamba-ex"), "the combat ship is not the Fimbul Mamba EX (owner: «не Копьё, а Mamba Ex»)");
});


test("destroying the last hostile tower announces the shield collapse even when friendly towers stand", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  const tower = game.state.towers[2];
  for (const t of game.state.towers) if (t !== tower) t.captured = true;
  tower.hp = 1;
  game.state.hp = 999;
  assert.equal(game.shieldUp(), true);
  lineUp(game, tower, { height: 10, offDeg: 2 });
  for (let i = 0; i < 3 * 60 && tower.hp > 0; i++) game.step(1 / 60, { fire: true });
  assert.equal(tower.hp, 0);
  assert.equal(game.shieldUp(), false);
  assert.match(game.state.note, /щит крепости погас/);
  assert.equal(game.state.towers.filter(t => t.captured && t.hp > 0).length, 5);
});
