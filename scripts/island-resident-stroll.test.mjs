// Owner 17.12 (Twinsun): "мир мёртвый: никто не двигается" — residents stroll and come home.
import test from "node:test";
import assert from "node:assert/strict";
const { strollStart, strollStep, STROLL_RADIUS, STROLL_CALL } = await import("../mini-sim/first-planet/src/game/island/stroll.ts");
const { NPC } = await import("../mini-sim/first-planet/src/game/island/terrain.ts");
const run = (s, post, seconds, dist, talking = false, dt = 1 / 60, seen = []) => {
  for (let t = 0; t < seconds; t += dt) { s = strollStep(s, post, dt, dist, talking); seen.push(s); }
  return s;
};

test("a resident with nobody near walks a loop around the post, never past its radius", () => {
  for (const [slot, seed] of [["sera", 0], ["bulb", 3]]) {
    const post = NPC[slot], seen = [];
    const start = strollStart(post, seed);
    assert.deepEqual([start.x, start.z, start.moving], [post.x, post.z, false]);
    run(start, post, 60, 30, false, 1 / 60, seen);
    const far = Math.max(...seen.map(s => Math.hypot(s.x - post.x, s.z - post.z)));
    assert.ok(far > 1, slot + " should leave the post: " + far);
    assert.ok(far <= STROLL_RADIUS + 1e-9, slot + " wandered " + far);
    assert.ok(seen.filter(s => s.moving).length > seen.length * 0.3, slot + " mostly idle");
    assert.ok(seen.some(s => !s.moving), slot + " never pauses");
    assert.ok(new Set(seen.map(s => s.leg)).size >= 4, slot + " loop stuck");
    // Walks forward: every moving step goes the way the body faces.
    for (let i = 1; i < seen.length; i++) if (seen[i].moving) {
      const dx = seen[i].x - seen[i - 1].x, dz = seen[i].z - seen[i - 1].z;
      assert.ok(dx * Math.sin(seen[i].yaw) + dz * Math.cos(seen[i].yaw) > 0, slot + " walked backwards");
    }
  }
});

test("the player coming near or a dialogue calls the resident home, facing its post yaw", () => {
  const post = NPC.sera;
  let s = run(strollStart(post, 0), post, 9, 30);
  assert.ok(Math.hypot(s.x - post.x, s.z - post.z) > 0.3, "precondition: away from post");
  for (const [dist, talking] of [[STROLL_CALL - 0.5, false], [30, true]]) {
    const back = run(s, post, 4, dist, talking);
    assert.ok(Math.hypot(back.x - post.x, back.z - post.z) < 1e-6, "home in 4 s");
    assert.ok(Math.abs(Math.atan2(Math.sin(back.yaw - post.yaw), Math.cos(back.yaw - post.yaw))) < 1e-6, "faces the player side");
    assert.equal(back.moving, false);
  }
  // Inside the 2.3 m talk circle well before the player reaches it at a run (6 m/s from 6 m).
  const quick = run(s, post, 0.6, 2, false);
  assert.ok(Math.hypot(quick.x - post.x, quick.z - post.z) < 2.3 - 1.6 + 0.5);
});

test("a long frame stays inside the radius and finite", () => {
  const post = NPC.bulb;
  let s = strollStart(post, 3);
  for (let i = 0; i < 200; i++) s = strollStep(s, post, 0.05, 40, false);
  assert.ok([s.x, s.z, s.yaw].every(Number.isFinite));
  assert.ok(Math.hypot(s.x - post.x, s.z - post.z) <= STROLL_RADIUS + 1e-9);
});

test("Sera's loop keeps 0.8 m off her house wall; a post boxed in by houses stays home", async () => {
  const { strollFreeOfPlots } = await import("../mini-sim/first-planet/src/game/island/stroll.ts");
  const house = { x: -11, z: 17, w: 8, d: 7 }, free = strollFreeOfPlots([house]);
  const post = NPC.sera, seen = [];
  const start = strollStart(post, 0, free);
  assert.ok(start.loop.length >= 2 && start.loop.length < 5, "wall-side points dropped: " + start.loop.length);
  run(start, post, 60, 30, false, 1 / 60, seen);
  assert.ok(seen.every(s => free(s.x, s.z)), "walked into the house margin");
  assert.ok(Math.max(...seen.map(s => Math.hypot(s.x - post.x, s.z - post.z))) > 1, "still strolls");
  const boxed = strollStart(post, 0, () => false);
  assert.equal(boxed.loop.length, 0);
  const still = run(boxed, post, 20, 30);
  assert.deepEqual([still.x, still.z, still.moving], [post.x, post.z, false]);
});
