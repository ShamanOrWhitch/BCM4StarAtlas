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

test("three levels per tower, several variations each, every variation can be solved", () => {
  assert.ok(levels, "there are no SupaFlex levels");
  assert.equal(levels.TOWER_LEVELS, 3);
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
