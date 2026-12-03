// SupaFlex (owner 03.12.2026): the terminal hack that captures Orbis towers — "головоломка с колобком, пожирающим плату и
// двигающим тяжёлые куски, которые ещё и могут придавить всё … дырки на обратную сторону, одну сторону зелёной, другую
// синей, некоторые камни надо скинуть на красные платформочки, чтобы открывать мини-дверцы … 3 уровня … несколько
// вариаций для seed". Supaplex is a genre reference only: the rules are written here, the levels are our own.
// The core is pure (supaflex/core.ts): a grid of two sides, one tick of gravity after every move.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const core = await import("../mini-sim/first-planet/src/game/supaflex/core.ts").catch(() => null);
const levels = await import("../mini-sim/first-planet/src/game/supaflex/levels.ts").catch(() => null);

const board = (green, blue = null, need = 0) => core.createBoard({ sides: [green, blue || green.map((r) => "#".repeat(r.length))], need });
const play = (b, moves) => { for (const m of moves) core.move(b, m); return b; };

test("the ball eats the board, takes the chips, leaves by the exit once every chip is in", () => {
  assert.ok(core, "there is no SupaFlex: the towers have nothing to hack");
  const b = board(["#######", "#@.*.E#", "#######"], null, 1);
  core.move(b, "R");
  assert.equal(b.sides[0].cells[1][2], " ", "the board is not eaten");
  core.move(b, "R");
  assert.equal(b.cores, 1, "the chip is not taken");
  play(b, ["R", "R"]);
  assert.equal(b.state, "won", "the exit does not let the ball out with every chip in");
  const c = board(["######", "#@..E#", "#.*..#", "######"], null, 1);
  play(c, ["R", "R", "R"]);
  assert.equal(c.state, "play", "the exit lets the ball out without the chips");
});

test("a rock falls when the board under it is eaten, and a falling rock crushes the ball", () => {
  const b = board(["#####", "#.o.#", "#.#.#", "#@..#", "#####"]);
  // Eat the board under nothing: the rock stands on the wall.
  core.move(b, "U");
  assert.equal(b.sides[0].cells[1][2], "o", "a rock on a wall falls");
  // Standing under a resting rock is safe; walking under a falling one is not.
  const safe = board(["#####", "#.o.#", "#...#", "#@..#", "#####"]);
  play(safe, ["R", "U", "W", "W"]);
  assert.equal(safe.state, "play", "a resting rock crushes the ball standing under it");
  const c = board(["#####", "#.o.#", "#. .#", "#@ .#", "#####"]);
  core.move(c, "R");
  core.tick(c);
  assert.equal(c.state, "crushed", "a falling rock does not crush the ball");
});

test("rocks roll off other rocks; a rock can be pushed sideways into empty space, not up", () => {
  const b = board(["######", "#.o  #", "#.o  #", "#@#  #", "######"]);
  core.tick(b);
  core.tick(b);
  const s = b.sides[0].cells;
  assert.ok(s[1][3] === "o" || s[2][3] === "o" || s[3][3] === "o", "a rock on a rock does not roll off");
  const p = board(["######", "#@o  #", "######"]);
  core.move(p, "R");
  assert.equal(p.sides[0].cells[1][3], "o", "the rock is not pushed");
  assert.equal(p.player.x, 2);
});

test("a hole takes the ball to the other side of the board (green, then blue) at the same place", () => {
  const b = board(["#####", "#@O.#", "#####"], ["#####", "#.O*#", "#####"], 1);
  core.move(b, "R");
  assert.equal(b.player.side, 1, "the hole does not lead to the blue side");
  assert.equal(b.player.x, 2);
  core.move(b, "R");
  assert.equal(b.cores, 1, "the blue side's chip cannot be taken");
});

test("a rock pushed onto every red plate of a side opens its doors", () => {
  const b = board(["########", "#@o_D.E#", "########"]);
  assert.equal(core.doorsOpen(b, 0), false);
  core.move(b, "R");
  assert.equal(b.sides[0].cells[1][3], "o", "the rock is not on the plate");
  assert.equal(core.doorsOpen(b, 0), true, "a pressed plate does not open the door");
});

// Owner 03.12.2026 (after 0.16.89): "уровней слишком много, я прошёл даже, но не вышел, за это башня прям наша
// становиться должна". One big board (25 rooms) per tower; it teaches all three mechanics in turn.
test("one big board per tower teaches all three mechanics: board and rocks, holes, plates and doors", () => {
  assert.ok(levels, "there are no SupaFlex levels");
  assert.equal(levels.TOWER_LEVELS, 1, "a tower asks for " + levels.TOWER_LEVELS + " boards of 25 rooms");
  for (const seed of [1, 5, 99]) {
    const b = core.createBoard(levels.levelFor(seed, 0));
    const cells = b.sides.flatMap((s) => s.cells.flat());
    assert.ok(cells.includes("O"), "seed " + seed + ": the tower's board has no hole to the other side");
    assert.ok(cells.includes("_") && cells.includes("D"), "seed " + seed + ": the tower's board has no plates and doors");
  }
});

test("several variations per stage, every variation can be solved", () => {
  const seen = new Set();
  for (let stage = 0; stage < 3; stage += 1) {
    const variants = new Set();
    for (let seed = 1; seed <= 40; seed += 1) {
      const lv = levels.levelFor(seed, stage);
      variants.add(lv.id);
      const b = core.createBoard(lv);
      play(b, lv.solution);
      assert.equal(b.state, "won", `stage ${stage + 1}, ${lv.id}: the solution does not win (${b.state})`);
      seen.add(lv.id);
    }
    assert.ok(variants.size >= 4, `stage ${stage + 1} has only ${variants.size} variations`);
  }
  // Stage 2 teaches the two sides, stage 3 the plates and doors.
  const two = core.createBoard(levels.levelFor(1, 1));
  assert.ok(two.sides[0].cells.flat().includes("O"), "stage 2 has no hole to the other side");
  const three = core.createBoard(levels.levelFor(1, 2));
  assert.ok(three.sides.some((s) => s.cells.flat().includes("_")) && three.sides.some((s) => s.cells.flat().includes("D")), "stage 3 has no plates and doors");
});

// Owner 03.12.2026: "нужно больше уровней … для проектирования случайного seed, по возможности прохождения".
// Generated boards (tools/supaflex/generate.mjs) join the hand-made ones; each keeps its solver's solution.
test("many proven boards per stage: every template's solution wins, mirrored and with its sides swapped", () => {
  for (let stage = 0; stage < 3; stage += 1) {
    const pool = levels.TEMPLATES.filter((t) => t.stage === stage);
    assert.ok(pool.length >= 10, `stage ${stage + 1} has only ${pool.length} boards`);
  }
  for (const t of levels.TEMPLATES) {
    for (const mirror of [false, true]) for (const swap of t.sides[1] ? [false, true] : [false]) {
      const lv = levels.variant(t, mirror, swap);
      const b = core.createBoard(lv);
      play(b, lv.solution);
      assert.equal(b.state, "won", `${lv.id}: its solution does not win (${b.state})`);
    }
  }
});

// Owner 03.12.2026: "выглядит пока слишком просто, уровни надо расширить в 25 раз каждый и ещё нам надо переплюнуть
// Supaplex". A board is now 5×5 rooms, each a proven board, joined by gates: a room's gate lets the ball on into the next
// room once that room's chips are in. Rooms wait as they were drawn until the ball comes in, so each room's own solution
// still wins it: the board is solvable by construction. A crush restarts the room, not the whole board.
test("every board is 25 times a board of 0.16.88: 25 rooms joined by gates, and its solution wins it", () => {
  for (let stage = 0; stage < 3; stage += 1) for (const seed of [1, 7, 2026]) {
    const lv = levels.levelFor(seed, stage);
    const b = core.createBoard(lv);
    assert.ok(b.w * b.h >= 25 * 13 * 7, `stage ${stage + 1}, seed ${seed}: the board is ${b.w}×${b.h}, not 25 times 13×7`);
    assert.equal(b.rooms?.count, 25, `stage ${stage + 1}: the board has ${b.rooms?.count ?? 1} rooms`);
    play(b, lv.solution);
    assert.equal(b.state, "won", `stage ${stage + 1}, seed ${seed} (${lv.id}): the solution does not win (${b.state}, room ${b.rooms?.at})`);
    assert.equal(b.cores, b.need);
  }
});

test("a gate stays shut until its room's chips are in; rooms wait until the ball comes in; a crush restarts the room", () => {
  const lv = levels.levelFor(3, 0);
  const b = core.createBoard(lv);
  // Room 2's rocks have not moved while the ball works room 1.
  const before = JSON.stringify(b.sides[0].cells.map((r) => r.slice(13, 26)));
  const firstRoom = lv.rooms.solutions[0];
  play(b, firstRoom.slice(0, -1));
  assert.equal(JSON.stringify(b.sides[0].cells.map((r) => r.slice(13, 26))), before, "the next room's rocks moved before the ball came in");
  core.move(b, firstRoom[firstRoom.length - 1]);
  assert.equal(b.rooms.at, 1, "the gate does not lead into the next room");
  // A gate with a chip left in its room does not open.
  const c = core.createBoard(lv);
  const gate = lv.rooms.gates[0];
  c.player = { x: gate[0] - 1, y: gate[1], side: gate[2] };
  c.sides[gate[2]].cells[gate[1]][gate[0] - 1] = " ";
  core.move(c, "R");
  assert.equal(c.rooms.at, 0, "the gate lets the ball out with the room's chips left");
  // Crushed in room 2: restart puts the ball back at room 2's start, room 1 stays won.
  b.state = "crushed";
  const cores = b.cores;
  core.restartRoom(b);
  assert.equal(b.state, "play");
  assert.equal(b.rooms.at, 1, "a crush restarts the whole board, not the room");
  assert.equal(b.cores, cores);
  play(b, lv.rooms.solutions[1]);
  assert.equal(b.rooms.at, 2, "room 2 cannot be won after its restart");
});

// Owner 03.12.2026: "разные типы плиток и важно они же держат камушки — это основа механики".
test("the board holds a rock until the ball eats it; then the rock falls", () => {
  const b = board(["#####", "#.o.#", "#...#", "#.@.#", "#####"]);
  core.tick(b); core.tick(b);
  assert.equal(b.sides[0].cells[1][2], "o", "a rock on the board falls through it");
  core.move(b, "U");
  assert.equal(b.sides[0].cells[2][2], " ", "the ball does not eat the board under the rock");
  core.move(b, "L");
  assert.notEqual(b.sides[0].cells[1][2], "o", "the rock stays up with the board under it eaten");
});
