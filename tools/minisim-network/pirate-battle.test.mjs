import test from "node:test";
import assert from "node:assert/strict";
import { battleFrame, createPirateBattle, hitInBattle, stepPirateBattle } from "../../mini-sim/network/pirate-battle.mjs";

const FIGHTER = { category: "Fighter", size: "small" };
const HAULER = { category: "Transport / rescue", size: "medium" };
const pilot = (id, position, guard = FIGHTER) => ({ id, position, guard });
const AT = [-36, 29];
// Three pirates, two hidden Tufa and many small rocks.
const MIXED = [-35, 28];
const pirateFrame = (battle) => battleFrame(battle).list;
const hitPirate = (battle, who, shot, now) => hitInBattle(battle, who, { what: "pirate", ...shot }, now)[0] ?? null;
const lineTo = (from, p) => { const way = [p.x - from[0], p.y - from[1], p.z - from[2]], length = Math.hypot(...way); return way.map((n) => n / length); };
const run = (battle, pilots, seconds) => Array.from({ length: seconds * 20 }, () => stepPirateBattle(battle, pilots, 0.05)).flat();
const shotAt = (battle, i, from) => ({ i, from, dir: (() => {
  const p = battle.pirates[i], way = [p.x - from[0], p.y - from[1], p.z - from[2]], length = Math.hypot(...way);
  return way.map((n) => n / length);
})() });

test("a sector has its own pirates, the test asteroid none", () => {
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

test("a hidden Tufa wakes for the pilot who comes near, unfolds, hunts and shoots that pilot (IDEA-159, N4)", () => {
  const battle = createPirateBattle(...MIXED), [t] = battle.tufa;
  const far = pilot("far", [t.x + 2000, t.y, t.z], HAULER), near = pilot("near", [t.x + 100, t.y, t.z], HAULER);
  assert.deepEqual(run(battle, [far], 3).filter(({ type }) => type === "tufa"), []);
  assert.equal(battleFrame(battle).tufa[0][4], 0);
  const events = run(battle, [far, near], 25).filter(({ type, i }) => type === "tufa" && i === 0);
  assert.deepEqual(events[0], { type: "tufa", event: "wake", i: 0, at: near.position });
  const shots = events.filter(({ event }) => event === "fire");
  assert.ok(shots.length > 5 && shots.every(({ id }) => id === "near"));
  assert.ok(shots.some(({ hit }) => hit) && shots.some(({ hit }) => !hit));
  assert.equal(battleFrame(battle).tufa[0][4], 2.4);
});

test("a shot from afar wakes a Tufa, and two pilots bring it down together", () => {
  const battle = createPirateBattle(...MIXED), t = battle.tufa[1];
  const from = [t.x, t.y + 300, t.z], shot = { what: "tufa", i: 1, from, dir: [0, -1, 0] };
  const seen = ["a", "b", "a", "b"].flatMap((id, n) => hitInBattle(battle, pilot(id, from), shot, n * 300));
  assert.deepEqual(seen.map(({ event }) => event), ["wake", "hit", "hit", "hit", "down"]);
  assert.deepEqual(seen.at(-1).by, ["a", "b"]);
  assert.deepEqual(hitInBattle(battle, pilot("a", from), shot, 5000), []);
  assert.equal(battleFrame(battle).tufa[1][3], 0);
});

test("the hits of two pilots break one rock, once; a big rock stays", () => {
  const battle = createPirateBattle(...MIXED);
  const i = battle.rocks.findIndex(({ need }) => need === 2), rock = battle.rocks[i];
  const from = [rock.x + 80, rock.y, rock.z], shot = { what: "rock", i, from, dir: lineTo(from, rock) };
  assert.deepEqual(["a", "b", "a"].flatMap((id, n) => hitInBattle(battle, pilot(id, from), shot, n * 300)), [
    { type: "rock", event: "hit", i, hits: 1, id: "a" }, { type: "rock", event: "broken", i, hits: 2, id: "b" }]);
  assert.deepEqual(battleFrame(battle).broken, [i]);
  const big = battle.rocks.findIndex(({ need }) => need === 0), there = [battle.rocks[big].x + 80, battle.rocks[big].y, battle.rocks[big].z];
  assert.deepEqual(hitInBattle(battle, pilot("a", there), { what: "rock", i: big, from: there, dir: [-1, 0, 0] }, 5000), []);
  for (const what of ["planet", "constructor", undefined]) assert.throws(() => hitInBattle(battle, pilot("a", from), { ...shot, what }, 0), TypeError);
});
