/**
 * SupaFlex — the terminal hack of Orbis towers (owner 03.12.2026: "головоломка с колобком, пожирающим плату и двигающим
 * тяжёлые куски, которые ещё и могут придавить всё … дырки на обратную сторону, одну сторону зелёной, другую синей,
 * некоторые камни надо скинуть на красные платформочки, чтобы открывать мини-дверцы"). Supaplex is a genre reference
 * only: these rules and the levels (levels.ts) are our own. Pure: no THREE, no DOM; view.ts draws it.
 *
 * A board has two sides (0 green, 1 blue) of the same size. Cells:
 *   '#' hardware (solid)   '.' board (the ball eats it)   ' ' empty   'o' rock (heavy: falls, rolls off rocks)
 *   '*' data chip (take them all)   'E' exit   'O' hole to the other side   '_' red plate   'D' door (opens when every
 *   plate of its side bears a rock) 'G' gate of a room (below). The ball starts at '@'. One tick of gravity follows every move; a falling rock
 *   that comes down on the ball crushes it. A rock resting on the ball does not: step away and it falls.
 *
 * Rooms (owner 03.12.2026: "уровни надо расширить в 25 раз каждый и ещё нам надо переплюнуть Supaplex"): a big board is
 * a grid of rooms, each a proven board of its own, walled in. The ball works one room at a time; the room's gate lets it
 * on to the next room's start once that room's chips are in. Only the ball's room lives (gravity, doors and plates):
 * a room waits as it was drawn until the ball comes in, so its own solution still wins it. Entering a room saves it, so a
 * crush restarts the room, not the whole board (restartRoom).
 *
 * Mobs (owner 04.12.2026: "надо добавлять мобов в уровни с разными повадками"), each with its own habit, one step per
 * tick after the rocks: 'b' bug — follows the wall with its left side (turns left whenever it can); 'd' drone — patrols
 * its row back and forth; 's' slime — slow, every second tick creeps one cell toward the ball. Mobs walk empty cells and
 * plates only; touching one catches the ball; a rock falling into a mob's cell crushes the mob. A mirrored room mirrors
 * the habits (the bug keeps the wall on its right, drones start the other way), so it plays as the mirror image.
 */
export type Dir = "U" | "D" | "L" | "R" | "W";
export type MobKind = "b" | "d" | "s";
/** dir: 0 up, 1 right, 2 down, 3 left. */
export type Mob = { kind: MobKind; x: number; y: number; side: 0 | 1; dir: number; alive: boolean; mirror: boolean };
export type Side = { cells: string[][]; plates: boolean[][] };
export type Board = {
  w: number;
  h: number;
  sides: [Side, Side];
  player: { x: number; y: number; side: 0 | 1 };
  cores: number;
  need: number;
  state: "play" | "won" | "crushed";
  falling: Set<string>;
  ticks: number;
  /** A rock on a rock rolls to this side first (a mirrored board rolls right, so it plays as the mirror image). */
  rollRight: boolean;
  /** Rocks that moved in the last tick, for the view's animation: [side, fromX, fromY, toX, toY]. */
  moved: Array<[number, number, number, number, number]>;
  /** A big board's rooms (null on a one-room board). */
  rooms: Rooms | null;
  theme: number;
  mobs: Mob[];
  /** The tick the ball came into its room: slow mobs keep their beat from it, so a room plays alike wherever it stands. */
  phase: number;
  /** What caught the ball: a falling rock or a mob. */
  cause: "rock" | "mob" | null;
};
export type Cell = [number, number, number];
/** The rooms of a big board: room size, grid width, play order (grid indices), each room's gate and start, chips needed. */
export type RoomsSpec = { rw: number; rh: number; cols: number; order: number[]; gates: Cell[]; starts: Cell[]; need: number[]; roll: boolean[]; solutions?: Dir[][] };
export type Rooms = RoomsSpec & { count: number; at: number; got: number[]; save: string | null };
export type LevelSpec = { sides: [string[], string[] | null] | string[][]; need?: number; rollRight?: boolean; rooms?: RoomsSpec; theme?: number };

const STEP: Record<Dir, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0], W: [0, 0] };
const key = (s: number, x: number, y: number) => s + ":" + x + ":" + y;

export function createBoard(level: LevelSpec): Board {
  const rows0 = level.sides[0] as string[];
  const rows1 = (level.sides[1] as string[] | null) ?? rows0.map((r) => "#".repeat(r.length));
  const h = rows0.length, w = rows0[0].length;
  let player = { x: 1, y: 1, side: 0 as 0 | 1 };
  let chips = 0;
  const mobs: Mob[] = [];
  const side = (rows: string[], s: 0 | 1): Side => {
    const cells: string[][] = [], plates: boolean[][] = [];
    for (let y = 0; y < h; y += 1) {
      const row: string[] = [], prow: boolean[] = [];
      for (let x = 0; x < w; x += 1) {
        let c = (rows[y] ?? "")[x] ?? "#";
        if (c === "@") { player = { x, y, side: s }; c = " "; }
        if (c === "*") chips += 1;
        if (c === "b" || c === "d" || c === "s") { mobs.push({ kind: c, x, y, side: s, dir: 3, alive: true, mirror: false }); c = " "; }
        prow.push(c === "_");
        row.push(c);
      }
      cells.push(row);
      plates.push(prow);
    }
    return { cells, plates };
  };
  const sides: [Side, Side] = [side(rows0, 0), side(rows1, 1)];
  const need = level.need && level.need > 0 ? level.need : chips;
  const r = level.rooms;
  const rooms: Rooms | null = r ? { ...r, count: r.order.length, at: 0, got: r.order.map(() => 0), save: null } : null;
  const b: Board = { w, h, sides, player, cores: 0, need, state: "play", falling: new Set(), ticks: 0, rollRight: !!level.rollRight, moved: [], rooms, theme: level.theme ?? 0, mobs, cause: null, phase: 0 };
  // Each mob takes its room's mirroring: drones and bugs start to the right, the bug keeps the wall on its right.
  for (const mob of mobs) {
    mob.mirror = rooms ? rooms.roll[rooms.order.indexOf(Math.floor(mob.y / rooms.rh) * rooms.cols + Math.floor(mob.x / rooms.rw))] : !!level.rollRight;
    mob.dir = mob.mirror ? 1 : 3;
  }
  if (rooms) { b.player = { x: r!.starts[0][0], y: r!.starts[0][1], side: r!.starts[0][2] as 0 | 1 }; rooms.save = snapshot(b); }
  return b;
}

/** The cell rectangle [x0, y0, x1, y1] (inclusive) of the room the ball is in, or the whole board. */
export function roomRect(b: Board, at = b.rooms?.at ?? 0): [number, number, number, number] {
  const r = b.rooms;
  if (!r) return [0, 0, b.w - 1, b.h - 1];
  const g = r.order[at];
  const x0 = (g % r.cols) * r.rw, y0 = Math.floor(g / r.cols) * r.rh;
  return [x0, y0, x0 + r.rw - 1, y0 + r.rh - 1];
}
const inRect = (q: [number, number, number, number], x: number, y: number) => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];

function snapshot(b: Board) {
  return JSON.stringify({ c: b.sides.map((s) => s.cells.map((r) => r.join(""))), p: b.player, k: b.cores, g: b.rooms?.got, f: [...b.falling], m: b.mobs });
}
/** Back to the moment the ball came into its room (a crushed ball tries the room again). */
export function restartRoom(b: Board): boolean {
  const r = b.rooms;
  if (!r || !r.save) return false;
  const v = JSON.parse(r.save);
  v.c.forEach((rows: string[], s: number) => rows.forEach((row, y) => { b.sides[s].cells[y] = row.split(""); }));
  b.player = { ...v.p };
  b.cores = v.k;
  r.got = [...v.g];
  b.falling = new Set(v.f);
  b.mobs = v.m.map((x: Mob) => ({ ...x }));
  b.cause = null;
  b.state = "play";
  b.moved = [];
  b.ticks += 1;
  b.phase = b.ticks;
  return true;
}

const at = (b: Board, s: number, x: number, y: number) =>
  x < 0 || y < 0 || x >= b.w || y >= b.h ? "#" : b.sides[s].cells[y][x];
const emptyOf = (b: Board, s: number, x: number, y: number) => (b.sides[s].plates[y][x] ? "_" : " ");

/** Every plate of a side bears a rock (a side with no plate keeps its doors shut). On a big board: the plates of the
 *  room of (x, y), or of the ball's room. */
export function doorsOpen(b: Board, s: number, x?: number, y?: number): boolean {
  let plates = 0;
  let q: [number, number, number, number] = [0, 0, b.w - 1, b.h - 1];
  if (b.rooms) {
    q = roomRect(b);
    if (x != null && y != null && !inRect(q, x, y)) {
      const r = b.rooms;
      const gx = Math.floor(x / r.rw), gy = Math.floor(y / r.rh);
      q = [gx * r.rw, gy * r.rh, gx * r.rw + r.rw - 1, gy * r.rh + r.rh - 1];
    }
  }
  for (let y = q[1]; y <= q[3]; y += 1) for (let x = q[0]; x <= q[2]; x += 1) {
    if (!b.sides[s].plates[y][x]) continue;
    plates += 1;
    if (b.sides[s].cells[y][x] !== "o") return false;
  }
  return plates > 0;
}

const DIRS: Array<[number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** The live mob in a cell, or undefined. */
export const mobAt = (b: Board, s: number, x: number, y: number) => b.mobs.find((m) => m.alive && m.side === s && m.x === x && m.y === y);

/** Where a rock may go: empty, an empty plate, an open door; never where the ball is. */
function freeForRock(b: Board, s: number, x: number, y: number): boolean {
  const c = at(b, s, x, y);
  if (b.player.side === s && b.player.x === x && b.player.y === y) return false;
  return c === " " || c === "_" || (c === "D" && doorsOpen(b, s, x, y));
}

export function move(b: Board, dir: Dir): Board {
  if (b.state !== "play") return b;
  b.moved = [];
  const [dx, dy] = STEP[dir] ?? [0, 0];
  if (dx || dy) {
    const s = b.player.side;
    const x = b.player.x + dx, y = b.player.y + dy;
    const c = at(b, s, x, y);
    const go = () => { b.player.x = x; b.player.y = y; };
    if (mobAt(b, s, x, y)) {
      go();
      b.state = "crushed";
      b.cause = "mob";
      return b;
    }
    if (c === " " || c === "_" || c === ".") {
      if (c === ".") b.sides[s].cells[y][x] = " ";
      go();
    } else if (c === "*") {
      b.cores += 1;
      if (b.rooms) b.rooms.got[b.rooms.at] += 1;
      b.sides[s].cells[y][x] = " ";
      go();
    } else if (c === "E") {
      if (b.cores >= b.need) { go(); b.state = "won"; }
    } else if (c === "O") {
      go();
      b.player.side = (1 - s) as 0 | 1;
    } else if (c === "G") {
      const r = b.rooms;
      const gate = r && r.gates[r.at];
      if (r && gate && gate[0] === x && gate[1] === y && gate[2] === s && r.got[r.at] >= r.need[r.at] && r.at + 1 < r.count) {
        // Through the gate into the next room: it starts as it was drawn, saved for a restart; no tick this move.
        r.at += 1;
        const st = r.starts[r.at];
        b.player = { x: st[0], y: st[1], side: st[2] as 0 | 1 };
        b.falling = new Set();
        b.ticks += 1;
        b.phase = b.ticks;
        r.save = snapshot(b);
        return b;
      }
    } else if (c === "D") {
      if (doorsOpen(b, s, x, y)) go();
    } else if (c === "o" && dy === 0 && !b.falling.has(key(s, x, y))) {
      const bx = x + dx;
      const beyond = at(b, s, bx, y);
      if ((beyond === " " || beyond === "_" || (beyond === "D" && doorsOpen(b, s, bx, y))) && !mobAt(b, s, bx, y)) {
        b.sides[s].cells[y][bx] = "o";
        b.sides[s].cells[y][x] = emptyOf(b, s, x, y);
        b.moved.push([s, x, y, bx, y]);
        go();
      }
    }
  }
  if (b.state === "play") tick(b);
  return b;
}

/** One tick of gravity on both sides: rocks fall into free cells and roll off rocks; a falling rock crushes the ball. */
export function tick(b: Board): Board {
  b.ticks += 1;
  const falling = new Set<string>();
  const moved = b.moved;
  // Only the ball's room lives; the others wait as they were drawn (or left).
  const q = roomRect(b);
  const roll = b.rooms ? b.rooms.roll[b.rooms.at] : b.rollRight;
  for (let s = 0; s < 2; s += 1) {
    const done = new Set<string>();
    const cells = b.sides[s].cells;
    for (let y = Math.min(q[3], b.h - 2); y >= q[1]; y -= 1) {
      for (let x = q[0]; x <= q[2]; x += 1) {
        if (cells[y][x] !== "o" || done.has(key(s, x, y))) continue;
        const shift = (nx: number, ny: number) => {
          cells[ny][nx] = "o";
          cells[y][x] = emptyOf(b, s, x, y);
          done.add(key(s, nx, ny));
          falling.add(key(s, nx, ny));
          const under = mobAt(b, s, nx, ny);
          if (under) under.alive = false;
          moved.push([s, x, y, nx, ny]);
        };
        if (b.player.side === s && b.player.x === x && b.player.y === y + 1) {
          if (b.falling.has(key(s, x, y))) { b.state = "crushed"; b.cause = "rock"; }
          continue;
        }
        if (freeForRock(b, s, x, y + 1)) { shift(x, y + 1); continue; }
        if (cells[y + 1][x] === "o") {
          const first = roll ? 1 : -1;
          if (freeForRock(b, s, x + first, y) && freeForRock(b, s, x + first, y + 1)) shift(x + first, y);
          else if (freeForRock(b, s, x - first, y) && freeForRock(b, s, x - first, y + 1)) shift(x - first, y);
        }
      }
    }
  }
  b.falling = falling;
  if (b.state === "play") moveMobs(b, q);
  return b;
}

/** A mob may step into an empty cell or plate (the ball's cell too: it catches it), never into another mob. */
function mobFree(b: Board, s: number, x: number, y: number) {
  const c = at(b, s, x, y);
  return (c === " " || c === "_") && !mobAt(b, s, x, y);
}

/** One step of every live mob in the ball's room, each by its habit. */
function moveMobs(b: Board, q: [number, number, number, number]) {
  for (const m of b.mobs) {
    if (!m.alive || m.x < q[0] || m.x > q[2] || m.y < q[1] || m.y > q[3]) continue;
    const tryDir = (d: number) => {
      const [dx, dy] = DIRS[d];
      if (!mobFree(b, m.side, m.x + dx, m.y + dy)) return false;
      m.dir = d;
      m.x += dx;
      m.y += dy;
      return true;
    };
    if (m.kind === "d") {
      if (!tryDir(m.dir)) tryDir((m.dir + 2) % 4);
    } else if (m.kind === "b") {
      const turn = m.mirror ? 1 : 3;
      for (const d of [(m.dir + turn) % 4, m.dir, (m.dir + 4 - turn) % 4, (m.dir + 2) % 4]) if (tryDir(d)) break;
    } else if (m.kind === "s") {
      if ((b.ticks - b.phase) % 2 !== 0 || m.side !== b.player.side) continue;
      const dx = b.player.x - m.x, dy = b.player.y - m.y;
      const h = dx > 0 ? 1 : dx < 0 ? 3 : -1, v = dy > 0 ? 2 : dy < 0 ? 0 : -1;
      const order = Math.abs(dx) >= Math.abs(dy) ? [h, v] : [v, h];
      for (const d of order) if (d >= 0 && tryDir(d)) break;
    }
    if (m.side === b.player.side && m.x === b.player.x && m.y === b.player.y) { b.state = "crushed"; b.cause = "mob"; return; }
  }
}
