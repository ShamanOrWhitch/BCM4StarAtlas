import test from "node:test";
import assert from "node:assert/strict";
import { createPirateBattle, hitPirate, pirateFrame, stepPirateBattle } from "../../mini-sim/network/pirate-battle.mjs";

const FIGHTER = { category: "Fighter", size: "small" };
const HAULER = { category: "Transport / rescue", size: "medium" };
const pilot = (id, position, guard = FIGHTER) => ({ id, position, guard });
const AT = [-36, 29];
const run = (battle, pilots, seconds) => Array.from({ length: seconds * 20 }, () => stepPirateBattle(battle, pilots, 0.05)).flat();
const shotAt = (battle, i, from) => ({ i, from, dir: (() => {
  const p = battle.pirates[i], way = [p.x - from[0], p.y - from[1], p.z - from[2]], length = Math.hypot(...way);
  return way.map((n) => n / length);
})() });

test("a sector has its own pirates, a quiet one and the test asteroid none", () => {
  assert.equal(pirateFrame(createPirateBattle(...AT)).length, 4);
  assert.deepEqual(pirateFrame(createPirateBattle(...AT)), pirateFrame(createPirateBattle(...AT)));
  assert.equal(createPirateBattle(-41, 31), null);
});

test("pirates hunt the armed ship, not the hauler beside them, and shoot where they aimed", () => {
  const battle = createPirateBattle(...AT);
  const events = run(battle, [pilot("hauler", [0, 0, -300], HAULER), pilot("fighter", [0, 0, -140])], 30);
  const aims = events.filter(({ event }) => event === "aim"), shots = events.filter(({ event }) => event === "fire");
  assert.ok(aims.length > 2 && shots.length > 2, `${aims.length} aims, ${shots.length} shots`);
  assert.ok(aims.every(({ id }) => id === "fighter"));
  assert.ok(shots.every(({ to }) => Math.hypot(to[0], to[1], to[2] + 140) < 1e-9));
  assert.equal(run(createPirateBattle(...AT), [pilot("hauler", [0, 0, -140], HAULER)], 30).length, 0);
});

test("two pilots wear down one pirate, and both are named when it falls", () => {
  const battle = createPirateBattle(...AT), p = battle.pirates[0];
  const from = [p.x + 80, p.y, p.z], a = pilot("a", from), b = pilot("b", from);
  assert.deepEqual([a, b, a].map((who, n) => hitPirate(battle, who, shotAt(battle, 0, from), n * 300)).map(({ event, hp }) => [event, hp]),
    [["hit", 2], ["hit", 1], ["down", 0]]);
  assert.deepEqual([...p.by], ["a", "b"]);
  assert.equal(pirateFrame(battle)[0][3], 0);
  assert.equal(hitPirate(battle, a, shotAt(battle, 0, from), 5000), null, "a fallen pirate is hit again");
});

test("a slow screen shows the pirate late, and a shot at that place still counts, but not at one long left", () => {
  const battle = createPirateBattle(...AT), p = battle.pirates[0];
  const old = [p.x, p.y, p.z];
  const across = (place) => ({ i: 0, from: [place[0], place[1] + 50, place[2]], dir: [0, -1, 0] });
  const a = pilot("a", [old[0], old[1] + 50, old[2]]);
  run(battle, [], 0.8);
  assert.ok(Math.hypot(p.x - old[0], p.y - old[1], p.z - old[2]) > 14, "the pirate stands still");
  assert.equal(hitPirate(battle, a, across(old), 0)?.event, "hit");
  run(battle, [], 2);
  assert.equal(hitPirate(battle, a, across(old), 5000), null);
});

test("a shot past the pirate, out of reach, from elsewhere or too fast does not count; nonsense is refused", () => {
  const battle = createPirateBattle(...AT), p = battle.pirates[0];
  const near = [p.x + 80, p.y, p.z], far = [p.x + 400, p.y, p.z];
  assert.equal(hitPirate(battle, pilot("a", near), { i: 0, from: near, dir: [0, 1, 0] }, 0), null);
  assert.equal(hitPirate(battle, pilot("a", far), shotAt(battle, 0, far), 0), null);
  assert.equal(hitPirate(battle, pilot("a", far), shotAt(battle, 0, near), 0), null);
  assert.equal(p.hp, 3);
  p.hp = 100;
  const counted = Array.from({ length: 30 }, (_, n) => hitPirate(battle, pilot("a", near), shotAt(battle, 0, near), n * 10)).filter(Boolean);
  assert.equal(counted.length, 8);
  for (const bad of [{ i: 9, from: near, dir: [1, 0, 0] }, { i: 0, from: [NaN, 0, 0], dir: [1, 0, 0] }, { i: 0, from: near, dir: [0, 0, 0] }]) {
    assert.throws(() => hitPirate(battle, pilot("a", near), bad, 0), TypeError);
  }
});
