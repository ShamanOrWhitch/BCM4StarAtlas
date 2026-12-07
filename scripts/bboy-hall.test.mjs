// Owner 07.12.2026: "Тренировочные залы для танцев с multi или single по очереди добавить в локации планет".
// Played through the island sim of each planet: the pilot walks in through the hall door with W, stands on the
// floor, presses 1 (solo) or 2 (a battle of two on one keyboard, turn by turn) and dances with the hall keys.
// Nothing about the dance is set by hand: only keys and the frame step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const terrain = await import("../mini-sim/first-planet/src/game/island/terrain.ts");
const planets = await import("../mini-sim/first-planet/src/game/island/planet.ts");
const input = await import("../mini-sim/first-planet/src/game/input.ts");
const { createSim } = await import("../mini-sim/first-planet/src/game/island/sim.ts");
const DT = 1 / 60;

function sim(id) {
  terrain.setRelief(planets.planetLook(id).relief ?? "desert");
  return createSim(0, id);
}
function run(s, keys, seconds) {
  input.setForced(keys);
  for (let t = 0; t < seconds; t += DT) s.step(DT);
  input.setForced(null);
}
const tap = (s, key) => { run(s, [key], DT * 2); run(s, [], DT * 2); };
const dance = (s) => s.hud().dance ?? null;

/** Stand outside the hall door, walk in with W. */
function walkIn(s) {
  const hall = terrain.HOUSES.find((h) => h.id === "hall");
  assert.ok(hall, "the planet has no training hall");
  assert.ok(hall.door === "w" || hall.door === "e", `the hall door faces ${hall.door}`);
  const side = hall.door === "w" ? -1 : 1;
  s.x = hall.x + side * (hall.w / 2 + 3); s.z = hall.z; s.y = terrain.footY(s.x, s.z, 0);
  // Facing into the door: yaw -π/2 walks +x, +π/2 walks −x.
  s.vx = 0; s.vz = 0; s.yaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
  run(s, ["KeyW"], 1.6);
  run(s, [], 0.3);
  return hall;
}

for (const id of ["fable", "first", "pearce", "ioki", "opus"]) {
  test(`${id}: the hall is a level room the pilot walks into; on its floor 1 and 2 are offered`, () => {
    const s = sim(id);
    const hall = walkIn(s);
    const floor = [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, 0]].map(([dx, dz]) => terrain.groundY(hall.x + dx, hall.z + dz));
    assert.ok(Math.max(...floor) - Math.min(...floor) < 0.05, `the hall floor is not level: ${floor.map((v) => v.toFixed(2)).join(" ")}`);
    assert.ok(floor[4] > 0, "the hall stands under water");
    assert.ok(Math.abs(s.x - hall.x) < hall.w / 2 - 0.5, `the pilot did not get in through the door: x ${s.x.toFixed(1)} of the hall ${hall.x - hall.w / 2}…${hall.x + hall.w / 2}`);
    assert.match(s.hud().prompt, /соло/i, `on the hall floor the prompt is "${s.hud().prompt}"`);
    assert.match(s.hud().prompt, /баттл/i);
  });
}

test("a battle: two players take turns, the moves score, the clock passes the turn, a winner is named", () => {
  const s = sim("fable");
  walkIn(s);
  tap(s, "Digit2");
  const start = dance(s);
  assert.ok(start, "pressing 2 on the hall floor starts no battle");
  assert.equal(start.mode, "battle");
  assert.equal(start.player, 1);
  const x0 = s.x;
  // Player 1: toprock 3 s, then the 99 to its landing, then gives the turn away.
  run(s, ["KeyW"], 3);
  assert.equal(s.x, x0, "W walks the pilot off the floor instead of toprocking");
  assert.equal(dance(s).move, "toprock", "W does not toprock");
  run(s, [], DT * 2);
  assert.equal(dance(s).move, "idle", "the toprock goes on after W is let go");
  const afterTop = dance(s).scores[0];
  assert.ok(afterTop >= 2, `3 s of toprock scored ${afterTop}`);
  tap(s, "Space");
  assert.equal(dance(s).move, "99", "Space does not start the 99");
  run(s, [], 3.5);
  run(s, ["KeyQ"], 1.5);
  assert.equal(dance(s).move, "freeze", "Q in the handstand does not freeze");
  run(s, [], 7);
  const p1 = dance(s).scores[0];
  assert.ok(p1 >= afterTop + 6 + 2, `the landed 99 with a freeze added only ${p1 - afterTop}`);
  tap(s, "KeyE");
  assert.equal(dance(s).player, 2, "E does not give the turn to player 2");
  // Player 2 just toprocks; the clock ends the turn by itself.
  run(s, [], 2.2);
  run(s, ["KeyW"], 20);
  assert.equal(dance(s).player, 1, "the clock does not pass the turn back");
  assert.equal(dance(s).round, 2);
  // Round 2: both pass at once.
  run(s, [], 2.2); tap(s, "KeyE"); run(s, [], 2.2); tap(s, "KeyE");
  const end = dance(s);
  assert.equal(end.over, true, "the battle does not end after two rounds");
  assert.equal(end.winner, 0, `player 1 (${end.scores[0]}) should beat player 2 (${end.scores[1]})`);
  tap(s, "KeyE");
  assert.equal(dance(s), null, "E after the battle does not let the pilot go");
  run(s, ["KeyW"], 0.5);
  assert.notEqual(s.x, x0, "after the battle the pilot cannot walk");
});

test("solo: one 30 s set; a 99 done twice scores half the second time; R leaves at once", () => {
  const s = sim("opus");
  walkIn(s);
  tap(s, "Digit1");
  assert.equal(dance(s)?.mode, "solo", "pressing 1 on the hall floor starts no solo");
  tap(s, "Space"); run(s, [], 9.5);
  const one = dance(s).scores[0];
  tap(s, "Space"); run(s, [], 9.5);
  const two = dance(s).scores[0] - one;
  assert.ok(one >= 6 && Math.abs(two - one / 2) < 1, `the first 99 scored ${one}, the second ${two}`);
  run(s, [], 12);
  assert.equal(dance(s).over, true, "the solo does not end after 30 s");
  tap(s, "KeyR");
  assert.equal(dance(s), null, "R does not leave the hall game");
});

test("the scene poses the dancers from the battle: the mocap for the 99 and the freeze, the rig for toprock", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  assert.match(src, /bindCrewDance\(/, "the scene never binds the mocap to a body");
  assert.match(src, /sim\.dance/, "the scene does not read the hall game");
  assert.match(src, /99\.clip\.json/, "the scene does not load the 99 take");
});
