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
  const [nx,ny,nX,nY] = core.roomRect(b,1);
  const nextRoom = () => JSON.stringify(b.sides[0].cells.slice(ny,nY+1).map(r=>r.slice(nx,nX+1)));
  const before = nextRoom();
  const firstRoom = lv.rooms.solutions[0];
  play(b, firstRoom.slice(0, -1));
  assert.equal(nextRoom(), before, "the next room's rocks moved before the ball came in");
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

// Owner 04.12.2026: "управление на джойстике какое-то тугое". The hack's stepper: the stick's dominant axis gives the
// direction; a new direction moves at once; a held one repeats after a short delay, quicker than before.
test("hack input: dominant stick axis, an instant first step, a quick repeat while held", async () => {
  const input = await import("../mini-sim/first-planet/src/game/supaflex/input.ts").catch(() => null);
  assert.ok(input, "there is no hack stepper: the pad goes through the up-before-left key order");
  const pad = (x, y, b = []) => ({ axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: b.includes(k), value: b.includes(k) ? 1 : 0 })) });
  assert.equal(input.padDir(pad(0.8, -0.45)), "R", "a stick mostly to the right goes up");
  assert.equal(input.padDir(pad(-0.3, 0.9)), "D");
  assert.equal(input.padDir(pad(0.2, 0.25)), null, "a stick in its dead zone moves the ball");
  assert.equal(input.padDir(pad(0, 0, [14])), "L", "the d-pad does not move the ball");
  const st = input.createStepper();
  let moves = 0;
  for (let t = 0; t <= 1000; t += 16) if (input.step(st, "R", t)) moves += 1;
  assert.ok(moves >= 7, `holding a direction for a second gives only ${moves} steps`);
  const s2 = input.createStepper();
  assert.ok(input.step(s2, "R", 0));
  assert.ok(input.step(s2, "U", 40), "a new direction does not move at once");
});

// Owner 04.12.2026: "надо добавлять мобов в уровни с разными повадками". Each mob has its own habit; touching one
// catches the ball; a falling rock crushes a mob.
test("mobs: a bug follows the wall, a drone patrols its row, a slime creeps toward the ball; touch catches, a rock crushes", () => {
  // Drone: back and forth along its row.
  const d = board(["#########", "#d     .#", "#.......#", "#@......#", "#########"]);
  assert.equal(d.mobs?.length, 1, "the board has no mobs");
  const xs = [];
  for (let i = 0; i < 12; i += 1) { core.move(d, "W"); xs.push(d.mobs[0].x); }
  assert.ok(Math.max(...xs) === 6 && xs.slice(xs.indexOf(6)).some((x) => x < 6), "the drone does not patrol its row: " + xs.join(","));
  // Bug: round a block, keeping it on its left.
  const g = board(["#######", "#     #", "# ### #", "# ### #", "#b    #", "#######", "#@....#", "#######"]);
  const seen = new Set();
  for (let i = 0; i < 16; i += 1) { core.move(g, "W"); seen.add(g.mobs[0].x + ":" + g.mobs[0].y); }
  assert.ok(seen.has("5:1") && seen.has("1:1"), "the bug does not go round the block along the wall");
  // Slime: slow, toward the ball.
  const s = board(["#########", "#s      #", "#       #", "#      @#", "#########"]);
  for (let i = 0; i < 4; i += 1) core.move(s, "W");
  const m = s.mobs[0];
  assert.ok(m.x + m.y > 2 && m.x + m.y <= 4, `the slime is at ${m.x},${m.y} after 4 ticks (it should creep 2 steps toward the ball)`);
  // Touch catches.
  const t = board(["######", "#@ d #", "######"]);
  core.move(t, "R");
  assert.equal(t.state, "crushed", "a drone running into the ball does not catch it");
  // A falling rock crushes a mob.
  const r = board(["#######", "#@.#o.#", "#..# .#", "#..#d##", "#######"]);
  for (let i = 0; i < 4; i += 1) core.move(r, "W");
  assert.ok(r.mobs.some((x) => !x.alive), "a falling rock does not crush a mob under it");
});

test("mob rooms: proven rooms with mobs join the boards, and their solutions still win, mirrored too", () => {
  const withMobs = levels.TEMPLATES.filter((t) => t.sides.some((rows) => rows && rows.some((r) => /[bdskrw]/.test(r))));
  assert.ok(withMobs.length >= 12, `only ${withMobs.length} rooms have mobs`);
  const kinds = new Set(withMobs.flatMap((t) => t.sides.flatMap((rows) => (rows || []).join("").match(/[bdskrw]/g) || [])));
  assert.deepEqual([...kinds].sort(), ["b", "d", "k", "r", "s", "w"], "not every kind of mob is in the rooms");
  let boardsWithMobs = 0;
  for (const seed of [1, 7, 2026, 33]) {
    const lv = levels.levelFor(seed, 0);
    const b = core.createBoard(lv);
    if (b.mobs.length) boardsWithMobs += 1;
    for (const d of lv.solution) core.move(b, d);
    assert.equal(b.state, "won", `seed ${seed}: the board with mobs is not won by its solution (${b.state})`);
  }
  assert.equal(boardsWithMobs, 4, "the towers' boards have no mobs");
});

// Owner 04.12.2026: "у всех мобов надо свою технологию поведения прикинуть". Three more, each with its own way.
test("кусач: wanders, a still ball is not noticed, a ball moving in its sight is hunted", () => {
  // Facing right along an open row, the ball still below its sight line, then stepping into it.
  const make = () => {
    const b = board(["##########", "#k       #", "#       @#", "##########"]);
    b.mobs[0].dir = 1;
    return b;
  };
  const still = make();
  still.player = { x: 6, y: 1, side: 0 };
  core.move(still, "W");
  assert.equal(still.mobs[0].kind, "k", "there is no кусач");
  assert.notEqual(still.mobs[0].mode, "hunt", "the кусач hunts a ball standing still");
  const moving = make();
  core.move(moving, "U");
  assert.equal(moving.mobs[0].mode, "hunt", "the кусач does not notice the ball moving in front of it");
  // From behind it sees nothing.
  const behind = board(["##########", "#       @#", "#     k  #", "##########"]);
  behind.mobs[0].dir = 3;
  core.move(behind, "L");
  assert.notEqual(behind.mobs[0].mode, "hunt", "the кусач sees behind its back");
  // It wanders: over many ticks it visits several cells.
  const w = board(["#########", "#k      #", "#       #", "#       #", "#.......#", "#@......#", "#########"]);
  const cells = new Set();
  for (let i = 0; i < 40; i += 1) { core.move(w, "W"); cells.add(w.mobs[0].x + ":" + w.mobs[0].y); }
  assert.ok(cells.size >= 6, `the кусач does not wander (${cells.size} cells)`);
});

test("шар-бот: checks the way, rolls straight to the wall, never gets an extra step", () => {
  const b = board(["##########################################", "#r                                       #", "#.......................................@#", "##########################################"]);
  assert.equal(b.mobs[0].kind, "r", "there is no шар-бот");
  for (let i = 0; i < 34; i += 1) core.move(b, "W");
  assert.equal(b.mobs[0].x, 35, "34 ticks permit only 34 cells");
  // It rolls into the far wall, stands one tick checking, then goes on.
  for (let i = 0; i < 6; i += 1) core.move(b, "W");
  assert.equal(b.mobs[0].x, 40);
  const r = b.mobs[0];
  assert.equal(r.mode, "check", "the шар-бот does not stop to check the way at the wall");
});

test("червь: hidden, warns where it surfaces, comes up in different places, never next to the ball, dives again", () => {
  const b = board(["###########", "#w        #", "#         #", "#         #", "#         #", "#@........#", "###########"]);
  assert.equal(b.mobs[0].kind, "w", "there is no червь");
  const ups = new Set();
  let warned = 0, prev = "";
  for (let i = 0; i < 120; i += 1) {
    core.move(b, "W");
    const m = b.mobs[0];
    if (m.mode === "warn") warned += 1;
    if (m.mode === "up" && prev !== "up") {
      ups.add(m.x + ":" + m.y);
      assert.ok(Math.abs(m.x - b.player.x) + Math.abs(m.y - b.player.y) > 1, "the worm comes up next to the ball");
    }
    prev = m.mode;
  }
  assert.ok(warned >= 4, "the worm surfaces without warning");
  assert.ok(ups.size >= 3, `the worm comes up in only ${ups.size} places`);
  assert.equal(b.state, "play");
  assert.equal(core.mobAt(b, 0, -1, -1), undefined);
});

// Owner 04.12.2026: "бафы, например пилюлю чтобы их можно было съесть, дискетки которые можно оставить чтобы они
// взрывались … больше уровней под новые механики".
test("пилюля: the ball eats a pill and for a while eats the mobs it touches; without it a mob catches", () => {
  const make = (pill) => board(["##########", `#@${pill ? "p" : " "}  d   #`, "##########"]);
  const caught = make(false);
  play(caught, ["R", "R", "R"]);
  assert.equal(caught.state, "crushed", "a mob does not catch the ball without a pill");
  const b = make(true);
  core.move(b, "R");
  assert.ok(b.power > 0, "the pill gives the ball no power");
  play(b, ["R", "R"]);
  assert.equal(b.state, "play", "a powered ball is caught by the mob");
  assert.equal(b.mobs[0].alive, false, "the powered ball does not eat the mob");
  // The power wears off.
  const w = make(true);
  core.move(w, "R");
  for (let i = 0; i < 30; i += 1) core.move(w, "W");
  assert.equal(w.power, 0, "the pill's power never wears off");
});

test("дискета: picked up, left on the board, it blows up three ticks later: board, fragile chips, rocks and mobs round it", () => {
  const b = board(["##########", "#@f.%.  E#", "##########"]);
  assert.equal(b.sides[0].cells[1][4], "%", "there is no fragile chip wall");
  play(b, ["R", "R"]);
  assert.equal(b.disks, 1, "the diskette is not picked up");
  core.move(b, "B");
  assert.equal(b.disks, 0, "the diskette is not left on the board");
  assert.equal(b.bombs.length, 1, "no diskette is armed");
  play(b, ["L", "L"]);
  assert.equal(b.bombs.length, 0, "the diskette has not gone off three ticks after it was left");
  assert.equal(b.sides[0].cells[1][4], " ", "the blast leaves the fragile chip wall");
  assert.equal(b.sides[0].cells[1][5], ".", "the blast reaches beyond its 3×3");
  assert.equal(b.sides[0].cells[0][4], "#", "the blast breaks the hardware");
  play(b, ["R", "R", "R", "R", "R", "R", "R"]);
  assert.equal(b.state, "won", "the way through the blown wall does not lead out");
  // Without a diskette the wall stands and B does nothing.
  const none = board(["##########", "#@ .%.  E#", "##########"]);
  play(none, ["R", "R", "B"]);
  assert.equal(none.bombs.length, 0, "a diskette is left without one picked up");
  play(none, ["R", "R", "R", "R", "R", "R"]);
  assert.notEqual(none.state, "won", "the fragile wall lets the ball through");
  // Standing by it is deadly; a mob and a rock in the blast are gone.
  const self = board(["##########", "#@f  o   #", "#   d    #", "##########"]);
  play(self, ["R", "R", "B", "W", "W"]);
  assert.equal(self.state, "crushed", "the blast spares the ball standing on it");
  assert.equal(self.cause, "blast", "the blast is not named");
});

test("bafs rooms: proven rooms with a pill or a diskette join the tower's board, the buff is needed, solutions win mirrored", () => {
  const bafs = levels.TEMPLATES.filter((t) => /[pf]/.test(t.sides.map((r) => (r || []).join("")).join("")));
  const pills = bafs.filter((t) => t.sides.some((r) => (r || []).join("").includes("p")));
  const disks = bafs.filter((t) => t.sides.some((r) => (r || []).join("").includes("f")));
  assert.ok(pills.length >= 4, `only ${pills.length} rooms with a pill`);
  assert.ok(disks.length >= 4, `only ${disks.length} rooms with a diskette`);
  for (const t of bafs) {
    for (const [mirror, swap] of [[false, false], [true, false], [false, true]]) {
      const lv = levels.variant(t, mirror, swap);
      const b = core.createBoard(lv);
      for (const d of lv.solution) core.move(b, d);
      assert.equal(b.state, "won", `${lv.id}: its solution does not win (${b.state})`);
    }
    // Take the buff away and the same moves no longer win: the buff is the way.
    const bare = { ...t, sides: t.sides.map((rows) => rows && rows.map((r) => r.replace(/[pf]/g, " "))) };
    const b = core.createBoard(levels.variant(bare, false, false));
    for (const d of t.solution) core.move(b, d);
    assert.notEqual(b.state, "won", `${t.id}: the buff is not needed`);
  }
  for (const seed of [1, 7, 2026, 33]) {
    const lv = levels.levelFor(seed, 0);
    assert.match(lv.sides.map((r) => r.join ? r.join("") : r).join(""), /[pf]/, `seed ${seed}: the tower's board has no buff room`);
    const b = core.createBoard(lv);
    for (const d of lv.solution) core.move(b, d);
    assert.equal(b.state, "won", `seed ${seed}: the board is not won by its solution (${b.state})`);
  }
});

// BUG-070a: exercise the actual renderer's coordinate calculation without WebGL.
test("mob glides from its old cell without a first-frame jump or rebound", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/supaflex/view.ts", import.meta.url), "utf8");
  const block = src.split("// Mobs: on the side shown, alive, gliding to their new cell.")[1]
    .split("if (!grp) return;")[1].split("grp.visible = mb.alive && mb.side === s;")[0]
    .replace(" as { x: number; y: number } | undefined", "").replaceAll("last!", "last");
  const frame = new Function("mobFrom", "grp", "mb", "now", "GLIDE_MS", "i", block + "\nreturn [mx, my];");
  const from = [{ x: 1, y: 1, t0: 0 }], grp = { userData: { at: { x: 1, y: 1 } } };
  const mb = { x: 2, y: 1 };
  const at = (t) => frame(from, grp, mb, t, 140, 0);
  assert.deepEqual(at(1000), [1, 1], "mob jumps to target on the first frame");
  assert.deepEqual(at(1070), [1.5, 1]);
  assert.deepEqual(at(1140), [2, 1]);
  mb.x = 3;
  assert.deepEqual(at(1200), [2, 1]);
  assert.deepEqual(at(1270), [2.5, 1]);
  mb.x = 4;
  assert.deepEqual(at(1270), [2.5, 1], "interrupted glide jumps instead of continuing from its displayed position");
  assert.deepEqual(at(1410), [4, 1]);
  mb.x = 9;
  assert.deepEqual(at(1500), [9, 1], "nonadjacent relocation must snap");
});


test("early stocked diskette puzzle is visible and solvable in the third room for seeds 1–10",()=>{
 for(let seed=1;seed<=10;seed++){
   const lv=levels.levelFor(seed,0),b=core.createBoard(lv);
   for(let i=0;i<2;i++)for(const d of lv.rooms.solutions[i])core.move(b,d);
   assert.equal(b.rooms.at,2,lv.id);
   const [x0,y0,x1,y1]=core.roomRect(b);
   assert.ok(b.sides.some(s=>s.cells.slice(y0,y1+1).some(row=>row.slice(x0,x1+1).includes("f"))),lv.id+" disk absent");
   assert.ok(lv.rooms.solutions[2].includes("B"),lv.id+" no arming move");
   let armed=false;
   for(const d of lv.rooms.solutions[2]){core.move(b,d);armed ||= b.bombs.length>0;}
   assert.ok(armed,lv.id+" disk not armed");assert.equal(b.rooms.at,3,lv.id+" third room not solved");
 }
});


test("Dec09 IDEA-079: real powered-ball hit triggers one short visual impact, with no solver state change",async()=>{
 const {createMobImpactTracker}=await import("../mini-sim/first-planet/src/game/spring.ts");
 const tracker=createMobImpactTracker();
 const b=board(["##########","#@p  d   #","##########"]);
 const mob=b.mobs[0];
 assert.equal(tracker.sample(mob,mob.alive,true,0),0);
 play(b,["R","R","R"]);assert.equal(mob.alive,false);assert.equal(b.state,"play");
 const snapshot=JSON.stringify(b);
 assert.ok(tracker.sample(mob,mob.alive,true,100)>.8);
 for(let t=101;t<340;t++){const scale=tracker.sample(mob,mob.alive,true,t);assert.ok(scale>=0&&scale<=.9);}
 assert.equal(tracker.sample(mob,false,true,340),0);
 assert.equal(tracker.sample(mob,false,true,900),0);
 assert.equal(JSON.stringify(b),snapshot);
 tracker.reset();assert.equal(tracker.sample(mob,false,true,901),0);
 const unseen={};tracker.sample(unseen,true,false,1000);assert.equal(tracker.sample(unseen,false,true,1010),0);
 const off={};tracker.sample(off,true,true,1000);assert.ok(tracker.sample(off,false,true,1010)>0);assert.equal(tracker.sample(off,false,false,1020),0);assert.equal(tracker.sample(off,false,true,1030),0);
 const {readFileSync}=await import("node:fs");
 const view=readFileSync(new URL("../mini-sim/first-planet/src/game/supaflex/view.ts",import.meta.url),"utf8");
 assert.match(view,/mobImpact\.sample\(mb,mb\.alive,impactVisible,now\)/);
 assert.match(view,/grp\.scale\.setScalar\(impact\)/);
});


test("BUG-070: biter gives up after three unseen moving ticks, including across a wall",()=>{
 const b=board(["#############","#k    #@    #","#     #     #","#     #     #","#############"]);
 const m=b.mobs[0];m.mode="hunt";m.calm=0;m.dir=1;
 for(const d of ["R","R"]){core.move(b,d);assert.equal(b.ballMoved,true);assert.equal(m.mode,"hunt");}
 core.move(b,"R");assert.equal(b.ballMoved,true);assert.equal(m.mode,"wander");assert.equal(b.state,"play");
});


test("authored puzzle families actually occur in tower and mixed sizes preserve exact room bounds",async()=>{
 const {AUTHORED_ROOMS}=await import("../mini-sim/first-planet/src/game/supaflex/levels-authored.ts");
 for(const seed of [1,7,2026]){
  const lv=levels.levelFor(seed,0), b=core.createBoard(lv);
  assert.equal(b.w,145); assert.equal(b.h,75);
  assert.equal(AUTHORED_ROOMS.length,8);
  const seen=new Set();
  for(let i=0;i<lv.rooms.solutions.length;i++){
   assert.equal(b.rooms.at,i);
   const q=core.roomRect(b); assert.deepEqual([q[2]-q[0]+1,q[3]-q[1]+1],lv.rooms.sizes[i]);
   seen.add(lv.rooms.sizes[i].join("x"));
   play(b,lv.rooms.solutions[i]);
   assert.notEqual(b.state,"crushed",`seed ${seed}, room ${i}`);
  }
  assert.deepEqual([...seen].sort(),["13x7","21x11","29x15"]);assert.equal(b.state,"won");
 }
});


test("connected junction: two routes, real gravity, diskette and counterweight on all orientations",async()=>{
 const {AUTHORED_ROOMS}=await import("../mini-sim/first-planet/src/game/supaflex/levels-authored.ts");
 const t=AUTHORED_ROOMS.find(t=>t.id==="auth-09");
 assert.ok(t);
 for(const route of [t.solution,"DDDDDDDDRRRLLLUUUUUUUURRRRRRRRDDDDLLLLUUUURRRRRRRRDDDDRUURRRLLLDDRRBLLRRRRRRRDDDDRRRLLUUUUUURRRR"])for(const mirror of [false,true])for(const swap of [false,true]){
  const lv=levels.variant({...t,solution:route},mirror,swap),b=core.createBoard(lv);
  let blast=false,fall=false;const sides=new Set();
  for(const d of lv.solution){core.move(b,d);assert.notEqual(b.state,"crushed");sides.add(b.player.side);blast ||= b.blasts.length>0;fall ||= b.moved.some(m=>m[4]>m[2]);}
  assert.equal(b.state,"won");assert.equal(b.cores,6);assert.equal(sides.size,2);assert.ok(blast&&fall);
  assert.ok(core.doorsOpen(b,swap?1:0));
 }
 for(const [s,x,y] of [[1,15,7],[0,25,11]]){
  const sides=t.sides.map(rows=>rows.slice());
  sides[s][y]=sides[s][y].slice(0,x)+" "+sides[s][y].slice(x+1);
  const b=core.createBoard({...t,sides});
  for(const d of t.solution)core.move(b,d);
  assert.notEqual(b.state,"won","required tool removed");
 }
});


test("a counterweight can pass an open door without destroying its ability to close",()=>{
 const b=board(["###########","#@ o_     #","#.###.#####","#..o D   E#","###########"]);
 play(b,"RRLLDDRRR");
 assert.equal(b.sides[0].cells[3][5],"o");
 assert.ok(core.doorsOpen(b,0));
 core.move(b,"R");
 assert.equal(b.sides[0].cells[3][5],"D","the vacated gate must remain a gate");
 assert.equal(b.sides[0].cells[3][6],"o");
 play(b,"UUL");
 assert.equal(b.sides[0].cells[1][4],"_");
 assert.equal(core.doorsOpen(b,0),false);
 play(b,"RDD");
 assert.deepEqual(b.player,{x:5,y:2,side:0},"closed gate cannot be crossed");
 assert.equal(b.sides[0].cells[3][5],"D");
});


test("SupaFlex holes reject a solid or armed destination, and resolve far-face enemies immediately",()=>{
 const fixture=(dest)=>board(["#######","#@O  E#","#######"],["#######","# "+dest+"   #","#######"]);
 for(const dest of ["#","o","%","D"]){
   const b=fixture(dest);core.move(b,"R");assert.deepEqual(b.player,{x:1,y:1,side:0});assert.equal(b.state,"play");
 }
 const armed=fixture("O");armed.bombs=[{s:1,x:2,y:1,t:3}];core.move(armed,"R");
 assert.equal(armed.player.side,0);assert.equal(armed.player.x,1);
 const enemy=fixture("O");enemy.mobs.push({kind:"d",x:2,y:1,side:1,dir:1,alive:true,mirror:false});
 core.move(enemy,"R");assert.equal(enemy.state,"crushed");assert.equal(enemy.cause,"mob");
 const powered=fixture("O");powered.power=2;powered.mobs.push({kind:"d",x:2,y:1,side:1,dir:1,alive:true,mirror:false});
 core.move(powered,"R");assert.equal(powered.player.side,1);assert.equal(powered.state,"play");assert.equal(powered.mobs[0].alive,false);
});
test("room walls are an actual simulation boundary even with an open edge",()=>{
 const b=core.createBoard({sides:[["########","#@   o #","#     %#","########"],null],rooms:{rw:4,rh:4,cols:2,order:[0,1],gates:[[3,1,0],[6,1,0]],starts:[[1,1,0],[4,1,0]],need:[0,0],roll:[false,false]}});
 core.move(b,"R");core.move(b,"R");core.move(b,"R");
 assert.equal(b.player.x,3);assert.equal(b.rooms.at,0);
 assert.equal(b.sides[0].cells[1][5],"o","inactive rock must not fall");
 b.disks=1;core.move(b,"B");core.move(b,"L");core.move(b,"L");
 assert.ok(b.blasts.every(([side,x,y])=>x<=3),"blast crossed room boundary");
 assert.equal(b.sides[0].cells[2][6],"%");
});

test("cross-face relay circuits physically depend on the opposite face, in all orientations",()=>{
 for(const template of levels.RELAY_ROOMS)for(const mirror of [false,true])for(const swap of [false,true]){
  const lv=levels.variant(template,mirror,swap),b=core.createBoard(lv);
  let flips=0,falls=0;
  for(const d of lv.solution){const side=b.player.side;core.move(b,d);assert.notEqual(b.state,"crushed");if(side!==b.player.side)flips++;falls+=b.moved.filter(m=>m[4]>m[2]).length;}
  assert.equal(b.state,"won",lv.id);assert.ok(flips>=2);
  assert.ok(core.relayOpen(b,swap?1:0));assert.equal(core.doorsOpen(b,swap?1:0),false);
  if(template.id==="relay-gravity")assert.ok(falls>=4);
 }
});
test("relay requires all remote pads, never a pad in another room; moving weights preserves the pad",()=>{
 const b=board(["########","#@ Q E##","########"],["########","#  j j##","########"]);
 assert.equal(core.relayOpen(b,0),false);
 b.sides[1].cells[1][3]="o";assert.equal(core.relayOpen(b,0),false);
 b.sides[1].cells[1][5]="o";assert.equal(core.relayOpen(b,0),true);
 b.player={side:1,x:2,y:1};core.move(b,"R");
 assert.equal(b.sides[1].cells[1][3],"j");assert.equal(core.relayOpen(b,0),false);
 const lv=levels.variant(levels.RELAY_ROOMS[0],false,false);
 const big=core.createBoard(levels.compose([lv,lv],"relay-local","relay-local"));
 assert.equal(core.relayOpen(big,0),false);
 const q=core.roomRect(big,1);big.sides[1].cells[q[1]+2][q[0]+6]="o";
 assert.equal(core.relayOpen(big,0),false);assert.equal(core.relayOpen(big,0,q[0]+7,q[1]+2),true);
 big.sides[1].cells[q[1]+2][q[0]+6]="j";
 play(big,lv.solution);assert.equal(big.rooms.at,1);
 core.restartRoom(big);assert.equal(big.rooms.at,1);
});
test("relay deadlock scanner preserves the opposite-face masks on a cropped room",()=>{
 const lv=levels.variant(levels.RELAY_ROOMS[1],false,false),b=core.createBoard(levels.compose([lv,lv],"relay-scan","relay-scan"));
 const scanner=core.createDeadlockScan(b,12000);let r;
 for(let i=0;i<200;i++){r=scanner.advance(128);if(r.status!=="searching")break;}
 assert.equal(r.status,"winnable");assert.equal(b.cores,0);
});


test("SupaFlex releases a held direction into a full idle interval",async()=>{const {step}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");const st={dir:"R",since:0,last:0,repeats:2};assert.equal(step(st,"W",600),false);assert.equal(step(st,"W",1079),false);assert.equal(step(st,"W",1080),true);assert.equal(step(st,"L",1081),true);});

 test("two new relay puzzles require every remote pad and win in all four orientations",()=>{
 const rooms=levels.RELAY_ROOMS.filter(t=>["relay-dual-bus","relay-gravity-array"].includes(t.id));assert.equal(rooms.length,2);
 for(const t of rooms){
 for(const mirror of [false,true])for(const swap of [false,true]){const lv=levels.variant(t,mirror,swap),b=core.createBoard(lv);assert.equal(core.relayOpen(b,b.player.side),false);play(b,lv.solution);assert.equal(b.state,"won");assert.equal(core.relayOpen(b,b.player.side),true);}
 }
});
