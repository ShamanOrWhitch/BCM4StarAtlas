// SupaFlex critic bot (tools/supaflex/critic.mjs): the rooms it plays are the tower board's own, it plays by the board's
// rules and wins a plain room, and it tells a dead end (the room can no longer be won) from a room it did not understand.
import test from "node:test";
import assert from "node:assert/strict";
import { boardRooms, playRoom, PROFILES, rng } from "../tools/supaflex/critic.mjs";

const core = await import("../mini-sim/first-planet/src/game/supaflex/core.ts");

test("the critic cuts a tower board into its 25 rooms, each named and won by its own solution", () => {
  for (const seed of [1, 2, 3]) {
    const rooms = boardRooms(seed);
    assert.equal(rooms.length, 25);
    for (const r of rooms) {
      assert.notEqual(r.id, "?", `seed ${seed} room ${r.k} is not a known template`);
      let b = core.createBoard(r);
      for (const d of r.solution) b = core.move(b, d);
      assert.equal(b.state, "won", `seed ${seed} room ${r.k} (${r.id}) is not won by its own solution`);
    }
  }
});

test("the medium player wins the first plain room of a tower board by play, not by its solution", () => {
  const room = boardRooms(1).find((r) => r.stage === 0 && !/[bdskrw]/.test(r.sides.join("").replace(/[#.o*E@ _O]/g, "")));
  assert.ok(room, "a plain board room");
  const res = playRoom(room, PROFILES.medium, rng(1));
  assert.equal(res.won, true, JSON.stringify(res));
  assert.ok(res.moves > 0);
});

test("a room that can no longer be won is a dead end; the bot gives up", () => {
  // The chip is behind a rock that cannot be pushed (a chip, not an empty cell, is beyond it).
  const res = playRoom({ sides: [["#######", "#@ o*E#", "#######"], null], solution: [] }, PROFILES.medium, rng(2));
  assert.equal(res.won, false);
  assert.equal(res.gaveUp, true);
  assert.ok(res.deadEnds >= 1, JSON.stringify(res));
});

const { createProgressHint } = await import("../mini-sim/first-planet/src/game/supaflex/input.ts");

test("first two rooms are mob-free for all ten critic seeds", () => {
  for (let seed = 1; seed <= 10; seed++) for (const room of boardRooms(seed).slice(0, 2)) {
    const b = core.createBoard(room);
    assert.equal(b.mobs.length, 0, `seed ${seed}, room ${room.k}`);
    for (const d of room.solution) core.move(b, d);
    assert.equal(b.state, "won");
  }
});

test("stuck hint uses useful progress, not movement; resets on restart and exit", () => {
  const b = core.createBoard({sides: [["#######", "#@ * E#", "#######"], null]});
  const hint = createProgressHint();
  assert.equal(hint(b, 0), false);
  core.move(b, "R"); core.move(b, "L");
  assert.equal(hint(b, 19999), false);
  assert.equal(hint(b, 20000), true);
  core.move(b, "R"); core.move(b, "R");
  assert.equal(hint(b, 21000), false);
  assert.equal(hint(b, 41000), true);
  b.phase = b.ticks;
  assert.equal(hint(b, 41001), false);
  assert.equal(hint(null, 60000), false);
});
