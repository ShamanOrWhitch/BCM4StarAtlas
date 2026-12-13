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
 * Three more (owner 04.12.2026: "у всех мобов надо свою технологию поведения прикинуть"):
 *   'k' кусач — wanders at random; sees only ahead (a ray forward and one beside it, until something solid); a still ball
 *       is not noticed, a ball moving in its sight is hunted every tick; it calms down after three ticks unseen, even while the player moves;
 *   'r' шар-бот — nearly blind: standing, it checks the way (the free axis toward the ball), rolls straight until it hits
 *       something, stands a tick to check again; at most one cell per tick;
 *   'w' червь — under the board; a mound warns two ticks where it will surface (a random free cell of its room, never
 *       next to the ball); up for four ticks, then it dives. Only a worm that is up catches the ball or gets crushed.
 * Their chance is a seed in each mob's state, so the solver can still prove a room; mirrored rooms mirror it too.
 *
 * Buffs (owner 04.12.2026: "бафы, например пилюлю чтобы их можно было съесть, дискетки которые можно оставить чтобы
 * они взрывались"):
 *   'p' пилюля — eaten, it powers the ball for PILL ticks: a mob it touches (or that touches it) is eaten, not a catch;
 *   'f' дискета — picked up; 'B' leaves one where the ball stands. It goes off FUSE ticks later and blows its 3×3:
 *       board, rocks, fragile chips '%', pills and diskettes are gone, mobs die, the ball in it is caught ("blast");
 *       hardware, chips, plates, holes, doors and gates stand. Another diskette in the blast goes off with it;
 *   '%' fragile chip — a wall that only a blast breaks.
 *   'j' violet relay pad — every pad on a face must bear a rock to power
 *   'Q' shutters on the opposite face of this room. Local red circuits are independent.
 */
export type Dir = "U" | "D" | "L" | "R" | "W" | "B";
/** Ticks a pill powers the ball; ticks from leaving a diskette to its blast. */
export const PILL = 12;
export const FUSE = 3;
export type Bomb = { s: number; x: number; y: number; t: number };
export type MobKind = "b" | "d" | "s" | "k" | "r" | "w";
/** dir: 0 up, 1 right, 2 down, 3 left. */
export type Mob = {
  kind: MobKind; x: number; y: number; side: 0 | 1; dir: number; alive: boolean; mirror: boolean;
  /** кусач: wander | hunt; шар-бот: check | roll; червь: down | warn | up. */
  mode?: string; rng?: number; timer?: number; acc?: number; calm?: number;
};
export type Side = { cells: string[][]; plates: boolean[][]; doors?: boolean[][];relayPlates?:boolean[][];relayDoors?:boolean[][] };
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
  /** The ball moved this turn (the кусач notices only a moving ball). */
  ballMoved: boolean;
  /** Ticks of pill power left (0: none). */
  power: number;
  /** Diskettes the ball carries. */
  disks: number;
  /** Diskettes left on the board, counting down. */
  bombs: Bomb[];
  /** Cells blown in the last tick, for the view: [side, x, y]. */
  blasts: Array<[number, number, number]>;
  /** What caught the ball: a falling rock, a mob or a diskette's blast. */
  cause: "rock" | "mob" | "blast" | null;
};
export type Cell = [number, number, number];
/** The rooms of a big board: room size, grid width, play order (grid indices), each room's gate and start, chips needed. */
export type RoomsSpec = { rw: number; rh: number; cols: number; order: number[]; gates: Cell[]; starts: Cell[]; need: number[]; roll: boolean[]; solutions?: Dir[][]; sizes?: [number, number][] };
export type Rooms = RoomsSpec & { count: number; at: number; got: number[]; save: string | null };
export type LevelSpec = { sides: [string[], string[] | null] | string[][]; need?: number; rollRight?: boolean; rooms?: RoomsSpec; theme?: number };

const STEP: Record<Dir, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0], W: [0, 0], B: [0, 0] };
const key = (s: number, x: number, y: number) => s + ":" + x + ":" + y;

export function createBoard(level: LevelSpec): Board {
  const rows0 = level.sides[0] as string[];
  const rows1 = (level.sides[1] as string[] | null) ?? rows0.map((r) => "#".repeat(r.length));
  const h = rows0.length, w = rows0[0].length;
  let player = { x: 1, y: 1, side: 0 as 0 | 1 };
  let chips = 0;
  const mobs: Mob[] = [];
  const side = (rows: string[], s: 0 | 1): Side => {
    const cells: string[][] = [], plates: boolean[][] = [], doors: boolean[][] = [];
    const relayPlates:boolean[][]=[],relayDoors:boolean[][]=[];
    for (let y = 0; y < h; y += 1) {
      const row: string[] = [], prow: boolean[] = [], drow: boolean[] = [];
      const rp:boolean[]=[],rd:boolean[]=[];
      for (let x = 0; x < w; x += 1) {
        let c = (rows[y] ?? "")[x] ?? "#";
        if (c === "@") { player = { x, y, side: s }; c = " "; }
        if (c === "*") chips += 1;
        if (c === "b" || c === "d" || c === "s" || c === "k" || c === "r" || c === "w") { mobs.push({ kind: c, x, y, side: s, dir: 3, alive: true, mirror: false }); c = " "; }
        prow.push(c === "_");
        drow.push(c === "D");rp.push(c==="j");rd.push(c==="Q");
        row.push(c);
      }
      cells.push(row);
      plates.push(prow);
      doors.push(drow);relayPlates.push(rp);relayDoors.push(rd);
    }
    return { cells, plates, doors,relayPlates,relayDoors };
  };
  const sides: [Side, Side] = [side(rows0, 0), side(rows1, 1)];
  const need = level.need && level.need > 0 ? level.need : chips;
  const r = level.rooms;
  const rooms: Rooms | null = r ? { ...r, count: r.order.length, at: 0, got: r.order.map(() => 0), save: null } : null;
  const b: Board = { w, h, sides, player, cores: 0, need, state: "play", falling: new Set(), ticks: 0, rollRight: !!level.rollRight, moved: [], rooms, theme: level.theme ?? 0, mobs, cause: null, phase: 0, ballMoved: false, power: 0, disks: 0, bombs: [], blasts: [] };
  // Each mob takes its room's mirroring: drones and bugs start to the right, the bug keeps the wall on its right.
  for (const mob of mobs) {
    mob.mirror = rooms ? rooms.roll[rooms.order.indexOf(Math.floor(mob.y / rooms.rh) * rooms.cols + Math.floor(mob.x / rooms.rw))] : !!level.rollRight;
    mob.dir = mob.mirror ? 1 : 3;
    // A seed from the mob's place in its room, read the mirrored way in a mirrored room.
    const q = rooms ? roomRect(b, rooms.order.indexOf(Math.floor(mob.y / rooms.rh) * rooms.cols + Math.floor(mob.x / rooms.rw))) : [0,0,w-1,h-1];
    const W = q[2] - q[0] + 1;
    let lx = mob.x - q[0];
    if (mob.mirror) lx = W - 1 - lx;
    const ly = mob.y - q[1];
    mob.rng = ((lx + 1) * 73856093 ^ (ly + 1) * 19349663 ^ (mob.kind.charCodeAt(0) * 83492791)) >>> 0 || 1;
    if (mob.kind === "k") { mob.mode = "wander"; mob.calm = 0; }
    if (mob.kind === "r") { mob.mode = "check"; mob.acc = 0; }
    if (mob.kind === "w") { mob.mode = "down"; mob.timer = 4 + Math.floor(rand(mob) * 5); }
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
  const [width,height] = r.sizes?.[at] ?? [r.rw,r.rh];
  return [x0, y0, x0 + width - 1, y0 + height - 1];
}
const inRect = (q: [number, number, number, number], x: number, y: number) => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];

function snapshot(b: Board) {
  return JSON.stringify({ c: b.sides.map((s) => s.cells.map((r) => r.join(""))), p: b.player, k: b.cores, g: b.rooms?.got, f: [...b.falling], m: b.mobs, pw: b.power, dk: b.disks, bm: b.bombs });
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
  b.power = v.pw ?? 0;
  b.disks = v.dk ?? 0;
  b.bombs = (v.bm ?? []).map((x: Bomb) => ({ ...x }));
  b.blasts = [];
  b.cause = null;
  b.state = "play";
  b.moved = [];
  b.ticks += 1;
  b.phase = b.ticks;
  b.ballMoved=false;
  return true;
}

const at = (b: Board, s: number, x: number, y: number) =>
  x < 0 || y < 0 || x >= b.w || y >= b.h ? "#" : b.sides[s].cells[y][x];
// A rock can cross an open door, but cannot erase the underlying circuit.
const emptyOf = (b: Board, s: number, x: number, y: number) =>
  b.sides[s].plates[y][x] ? "_" : b.sides[s].relayPlates?.[y]?.[x]?"j":
  b.sides[s].doors?.[y]?.[x] ? "D" : b.sides[s].relayDoors?.[y]?.[x]?"Q":" ";

/** Every plate of a side bears a rock (a side with no plate keeps its doors shut). On a big board: the plates of the
 *  room of (x, y), or of the ball's room. */
export function doorsOpen(b: Board, s: number, x?: number, y?: number): boolean {
  return circuitPowered(b,s,x,y,false);
}
/** All violet pads on the opposite face of this room must carry a rock. */
export function relayOpen(b:Board,s:number,x?:number,y?:number):boolean{
  return circuitPowered(b,1-s,x,y,true);
}
function circuitPowered(b:Board,s:number,x:number|undefined,y:number|undefined,relay:boolean):boolean{
  const mask=relay?b.sides[s].relayPlates:b.sides[s].plates;
  if(!mask)return false;
  let plates = 0;
  let q: [number, number, number, number] = [0, 0, b.w - 1, b.h - 1];
  if (b.rooms) {
    q = roomRect(b);
    if (x != null && y != null && !inRect(q, x, y)) {
      const r = b.rooms;
      const gx = Math.floor(x / r.rw), gy = Math.floor(y / r.rh);
      const index = r.order.indexOf(gy * r.cols + gx);
      if (index < 0) return false;
      q = roomRect(b, index);
    }
  }
  for (let y = q[1]; y <= q[3]; y += 1) for (let x = q[0]; x <= q[2]; x += 1) {
    if (!mask[y][x]) continue;
    plates += 1;
    if (b.sides[s].cells[y][x] !== "o") return false;
  }
  return plates > 0;
}

const doorPassable=(b:Board,s:number,x:number,y:number,c:string)=>c==="D"?doorsOpen(b,s,x,y):c==="Q"?relayOpen(b,s,x,y):false;
const DIRS: Array<[number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** The live mob in a cell, or undefined (a worm counts only while it is up). */
export const mobAt = (b: Board, s: number, x: number, y: number) =>
  b.mobs.find((m) => m.alive && m.side === s && m.x === x && m.y === y && (m.kind !== "w" || m.mode === "up"));
/** A mob's own chance: a seeded step kept in its state. */
function rand(m: Mob) {
  m.rng = ((m.rng ?? 1) + 0x6d2b79f5) >>> 0;
  let t = m.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Left and right swap in a mirrored room. */
const md = (m: Mob, d: number) => (m.mirror && (d === 1 || d === 3) ? 4 - d : d);

/** A diskette left in a cell, or undefined. */
export const bombAt = (b: Board, s: number, x: number, y: number) => b.bombs.find((k) => k.s === s && k.x === x && k.y === y);

/** Where a rock may go: empty, an empty plate, an open door; never where the ball or a diskette is. */
function freeForRock(b: Board, s: number, x: number, y: number): boolean {
  if(!inRect(roomRect(b),x,y))return false;
  const c = at(b, s, x, y);
  if (b.player.side === s && b.player.x === x && b.player.y === y) return false;
  if (bombAt(b, s, x, y)) return false;
  return c === " " || c === "_" || c==="j" || doorPassable(b,s,x,y,c);
}

export function move(b: Board, dir: Dir): Board {
  if (b.state !== "play") return b;
  b.moved = [];
  b.blasts = [];
  const before = b.player.x + ":" + b.player.y + ":" + b.player.side;
  const [dx, dy] = STEP[dir] ?? [0, 0];
  if (dir === "B") {
    // Leave a diskette where the ball stands.
    const p = b.player;
    if (b.disks > 0 && !bombAt(b, p.side, p.x, p.y)) { b.disks -= 1; b.bombs.push({ s: p.side, x: p.x, y: p.y, t: FUSE }); }
  } else if (dx || dy) {
    const s = b.player.side;
    const x = b.player.x + dx, y = b.player.y + dy;
    const c = inRect(roomRect(b),x,y)?at(b, s, x, y):"#";
    const go = () => { b.player.x = x; b.player.y = y; };
    const mob = inRect(roomRect(b),x,y)?mobAt(b, s, x, y):undefined;
    if (mob && b.power > 0) {
      // A powered ball eats the mob.
      mob.alive = false;
    } else if (mob) {
      go();
      b.state = "crushed";
      b.cause = "mob";
      return b;
    }
    if (bombAt(b, s, x, y)) {
      // A diskette left on the board is in the way.
    } else if (c === "p") {
      b.power = PILL;
      b.sides[s].cells[y][x] = " ";
      go();
    } else if (c === "f") {
      b.disks += 1;
      b.sides[s].cells[y][x] = " ";
      go();
    } else if (c === " " || c === "_" || c==="j" || c === ".") {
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
      // A hole is a physical connection, not permission to enter solid
      // hardware or to materialize inside an armed diskette on the far face.
      const other=(1-s) as 0|1;
      const dest=at(b,other,x,y);
      const enemy=mobAt(b,other,x,y);
      if((dest==="O"||dest===" "||dest==="_"||dest==="j")&&!bombAt(b,other,x,y)){
        go();b.player.side=other;
        if(enemy){
          if(b.power>0)enemy.alive=false;
          else {b.state="crushed";b.cause="mob";return b;}
        }
      }
    } else if (c === "G") {
      const r = b.rooms;
      const gate = r && r.gates[r.at];
      if (r && gate && gate[0] === x && gate[1] === y && gate[2] === s && r.got[r.at] >= r.need[r.at] && r.at + 1 < r.count) {
        // Through the gate into the next room: it starts as it was drawn, saved for a restart; no tick this move.
        r.at += 1;
        const st = r.starts[r.at];
        b.player = { x: st[0], y: st[1], side: st[2] as 0 | 1 };
        b.falling = new Set();
        b.bombs = [];
        b.power = 0;
        b.ticks += 1;
        b.phase = b.ticks;
        b.ballMoved=false;
        r.save = snapshot(b);
        return b;
      }
    } else if (c === "D"||c==="Q") {
      if (doorPassable(b,s,x,y,c)) go();
    } else if (c === "o" && dy === 0 && !b.falling.has(key(s, x, y))) {
      const bx = x + dx;
      const beyond = at(b, s, bx, y);
      if (inRect(roomRect(b),bx,y) && (beyond === " " || beyond === "_" || beyond==="j" || doorPassable(b,s,bx,y,beyond)) && !mobAt(b, s, bx, y) && !bombAt(b, s, bx, y)) {
        b.sides[s].cells[y][bx] = "o";
        b.sides[s].cells[y][x] = emptyOf(b, s, x, y);
        b.moved.push([s, x, y, bx, y]);
        go();
      }
    }
  }
  b.ballMoved = before !== b.player.x + ":" + b.player.y + ":" + b.player.side;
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
  if (b.state === "play") fuse(b);
  if (b.state === "play") moveMobs(b, q);
  if (b.power > 0) b.power -= 1;
  return b;
}

/** Diskettes count down; one at zero blows its 3×3 (and sets off any diskette in it). */
function fuse(b: Board) {
  for (const k of b.bombs) k.t -= 1;
  const q=roomRect(b);
  const queue = b.bombs.filter((k) => k.t <= 0);
  b.bombs = b.bombs.filter((k) => k.t > 0);
  while (queue.length) {
    const k = queue.shift()!;
    for (let y = k.y - 1; y <= k.y + 1; y += 1) for (let x = k.x - 1; x <= k.x + 1; x += 1) {
      if (x < 0 || y < 0 || x >= b.w || y >= b.h || !inRect(q,x,y)) continue;
      const c = b.sides[k.s].cells[y][x];
      if (c === "#" || c === "*" || c === "E" || c === "O" || c === "G" || c === "D"||c==="Q") continue;
      if (c === "." || c === "o" || c === "%" || c === "p" || c === "f") b.sides[k.s].cells[y][x] = emptyOf(b, k.s, x, y);
      b.blasts.push([k.s, x, y]);
      for (const m of b.mobs) if (m.alive && m.side === k.s && m.x === x && m.y === y) m.alive = false;
      const chain = bombAt(b, k.s, x, y);
      if (chain) { b.bombs = b.bombs.filter((o) => o !== chain); queue.push(chain); }
      if (b.player.side === k.s && b.player.x === x && b.player.y === y) { b.state = "crushed"; b.cause = "blast"; }
    }
  }
}

/** Toward the ball: the axis with the larger gap first (horizontal on a tie), then the other. */
function towardBall(b: Board, m: Mob) {
  const dx = b.player.x - m.x, dy = b.player.y - m.y;
  const h = dx > 0 ? 1 : dx < 0 ? 3 : -1, v = dy > 0 ? 2 : dy < 0 ? 0 : -1;
  return Math.abs(dx) >= Math.abs(dy) ? [h, v] : [v, h];
}
const clear = (b: Board, s: number, x: number, y: number) => { const c = at(b, s, x, y); return c === " " || c === "_"||c==="j"; };

/** кусач: sight ahead, hunt a moving ball, else wander. */
function biter(b: Board, m: Mob, tryDir: (d: number) => boolean) {
  const [fx, fy] = DIRS[m.dir];
  let seen = false;
  if (b.ballMoved && m.side === b.player.side) {
    for (const off of [0, -1, 1]) {
      let x = m.x - fy * off, y = m.y + fx * off;
      if (off && !(clear(b, m.side, x, y) || (x === b.player.x && y === b.player.y))) continue;
      if (off && x === b.player.x && y === b.player.y) { seen = true; break; }
      for (let k = 0; k < 8 && !seen; k += 1) {
        x += fx; y += fy;
        if (x === b.player.x && y === b.player.y) seen = true;
        else if (!clear(b, m.side, x, y)) break;
      }
      if (seen) break;
    }
  }
  if (seen) { m.mode = "hunt"; m.calm = 0; }
  else if (m.mode === "hunt" && (m.calm = (m.calm ?? 0) + 1) >= 3) m.mode = "wander";
  if (m.mode === "hunt") {
    for (const d of towardBall(b, m)) if (d >= 0 && tryDir(d)) return;
    return;
  }
  // Wander: mostly straight on; now and then, or when blocked, a turn by its own chance.
  if (rand(m) < 0.7 && tryDir(m.dir)) return;
  const a = Math.floor(rand(m) * 4), turn = m.mirror ? 3 : 1;
  for (let i = 0; i < 4; i += 1) { const d = md(m, (a + i * turn) % 4); if (d !== (m.dir + 2) % 4 && tryDir(d)) return; }
  tryDir((m.dir + 2) % 4);
}

/** шар-бот: check the way, roll straight to the next obstacle, at most one cell per tick. */
function roller(b: Board, m: Mob, tryDir: (d: number) => boolean) {
  const stepOnce = () => {
    if (m.mode === "check") {
      const [p, q2] = towardBall(b, m);
      const order = [p, q2, q2 >= 0 ? (q2 + 2) % 4 : -1, p >= 0 ? (p + 2) % 4 : -1, md(m, 1), md(m, 3), 0, 2];
      for (const d of order) if (d >= 0 && tryDir(d)) { m.mode = "roll"; return; }
      return;
    }
    if (!tryDir(m.dir)) m.mode = "check";
  };
  // One cell maximum: a rolling bot cannot outrun a held player direction.
  stepOnce();
}

/** червь: down a while, a mound two ticks where it will surface, up four ticks, down again. */
function worm(b: Board, m: Mob, q: [number, number, number, number]) {
  m.timer = (m.timer ?? 0) - 1;
  if (m.timer > 0) return;
  if (m.mode === "down") {
    const cells: Array<[number, number]> = [];
    for (let y = q[1]; y <= q[3]; y += 1) for (let i = 0; i <= q[2] - q[0]; i += 1) {
      const x = m.mirror ? q[2] - i : q[0] + i;
      if (!clear(b, m.side, x, y) || mobAt(b, m.side, x, y)) continue;
      if (m.side === b.player.side && Math.abs(x - b.player.x) + Math.abs(y - b.player.y) <= 1) continue;
      cells.push([x, y]);
    }
    if (!cells.length) { m.timer = 3; return; }
    const [x, y] = cells[Math.floor(rand(m) * cells.length)];
    m.x = x; m.y = y; m.mode = "warn"; m.timer = 2;
  } else if (m.mode === "warn") {
    if (!clear(b, m.side, m.x, m.y) || mobAt(b, m.side, m.x, m.y)) { m.mode = "down"; m.timer = 3; return; }
    m.mode = "up"; m.timer = 4;
  } else {
    m.mode = "down"; m.timer = 6 + Math.floor(rand(m) * 5);
  }
}

/** A mob may step into an empty cell or plate (the ball's cell too: it catches it), never into another mob. */
function mobFree(b: Board, s: number, x: number, y: number) {
  const c = at(b, s, x, y);
  return (c === " " || c === "_"||c==="j") && !mobAt(b, s, x, y) && !bombAt(b, s, x, y);
}

/** One step of every live mob in the ball's room, each by its habit. */
function moveMobs(b: Board, q: [number, number, number, number]) {
  for (const m of b.mobs) {
    if (!m.alive || m.x < q[0] || m.x > q[2] || m.y < q[1] || m.y > q[3]) continue;
    const tryDir = (d: number) => {
      const [dx, dy] = DIRS[d];
      if (!inRect(q,m.x+dx,m.y+dy)||!mobFree(b, m.side, m.x + dx, m.y + dy)) return false;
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
    } else if (m.kind === "k") {
      biter(b, m, tryDir);
    } else if (m.kind === "r") {
      roller(b, m, tryDir);
    } else if (m.kind === "w") {
      worm(b, m, q);
    } else if (m.kind === "s") {
      if ((b.ticks - b.phase) % 2 !== 0 || m.side !== b.player.side) continue;
      const dx = b.player.x - m.x, dy = b.player.y - m.y;
      const h = dx > 0 ? 1 : dx < 0 ? 3 : -1, v = dy > 0 ? 2 : dy < 0 ? 0 : -1;
      const order = Math.abs(dx) >= Math.abs(dy) ? [h, v] : [v, h];
      for (const d of order) if (d >= 0 && tryDir(d)) break;
    }
    if ((m.kind !== "w" || m.mode === "up") && m.side === b.player.side && m.x === b.player.x && m.y === b.player.y) {
      // A powered ball eats a mob that runs into it.
      if (b.power > 0) { m.alive = false; continue; }
      b.state = "crushed"; b.cause = "mob"; return;
    }
  }
}


/** BUG-070: exact bounded search from the current room, never from the whole
 * 65×35 plate. Search copies are isolated from the real board; a cap means
 * unknown, never a claimed proof. The caller advances a small number of
 * expanded states per animation frame. */
export type DeadlockResult = { status: "searching" | "winnable" | "deadlock" | "unknown"; states: number };
function scanSnapshot(b: Board): Board {
  const q=roomRect(b), [x0,y0,x1,y1]=q;
  const side=(s:Side):Side=>({cells:s.cells.slice(y0,y1+1).map(row=>row.slice(x0,x1+1).map(c=>c==="G"?"E":c)),plates:s.plates.slice(y0,y1+1).map(row=>row.slice(x0,x1+1)),doors:s.doors?.slice(y0,y1+1).map(row=>row.slice(x0,x1+1)),
    relayPlates:s.relayPlates?.slice(y0,y1+1).map(row=>row.slice(x0,x1+1)),
    relayDoors:s.relayDoors?.slice(y0,y1+1).map(row=>row.slice(x0,x1+1))});
  return {...b,w:x1-x0+1,h:y1-y0+1,sides:[side(b.sides[0]),side(b.sides[1])],
    player:{...b.player,x:b.player.x-x0,y:b.player.y-y0},
    cores:b.rooms?b.rooms.got[b.rooms.at]:b.cores,need:b.rooms?b.rooms.need[b.rooms.at]:b.need,
    rollRight:b.rooms?b.rooms.roll[b.rooms.at]:b.rollRight,rooms:null,
    mobs:b.mobs.filter(m=>inRect(q,m.x,m.y)).map(m=>({...m,x:m.x-x0,y:m.y-y0})),
    bombs:b.bombs.filter(m=>inRect(q,m.x,m.y)).map(m=>({...m,x:m.x-x0,y:m.y-y0})),
    falling:new Set([...b.falling].flatMap(k=>{const [s,x,y]=k.split(":").map(Number);return inRect(q,x,y)?[key(s,x-x0,y-y0)]:[];})),
    moved:[],blasts:[]};
}
function scanClone(b:Board):Board {
  return {...b,sides:b.sides.map(s=>({cells:s.cells.map(row=>row.slice()),plates:s.plates,doors:s.doors,relayPlates:s.relayPlates,relayDoors:s.relayDoors})) as [Side,Side],
    player:{...b.player},falling:new Set(b.falling),moved:[],blasts:[],
    mobs:b.mobs.map(m=>({...m})),bombs:b.bombs.map(k=>({...k}))};
}
function scanSignature(b:Board):string {
  return [b.player.x,b.player.y,b.player.side,b.cores,[...b.falling].sort().join(";"),
    b.sides.map(s=>s.cells.map(r=>r.join("")).join("")).join("/"),
    b.mobs.map(m=>m.alive?[m.x,m.y,m.dir,m.mode,m.timer,m.rng,m.acc,m.calm].join("."):"x").join(";"),
    // move() overwrites ballMoved before every tick; the previous value is
    // not part of the next move's state. Only a living slime reads tick parity.
    // Keep every other mob, gravity, bomb and inventory dimension unchanged.
    b.mobs.some(m=>m.alive&&m.kind==="s")?(b.ticks-b.phase)%2:0,b.power,b.disks,
    b.bombs.map(k=>[k.s,k.x,k.y,k.t].join(".")).join(";")].join("|");
}
export function createDeadlockScan(board:Board,limit=60000) {
  const start=scanSnapshot(board);
  let status:DeadlockResult["status"]=start.state==="play"?"searching":start.state==="won"?"winnable":"unknown";
  const seen=new Set<string>([scanSignature(start)]);
  let queue:Array<Board|undefined>=[start],head=0,states=0;
  const finish=(s:DeadlockResult["status"])=>{status=s;queue=[];seen.clear();};
  function advance(expansions=64,maxMs=Infinity):DeadlockResult {
    const deadline=Number.isFinite(maxMs)?performance.now()+Math.max(0,maxMs):Infinity;
    for(let i=0;status==="searching"&&i<expansions;i++){
      // Stop at a time budget as well as a state budget. Check every eight
      // expansions to avoid a clock call for each successor; never block an
      // entire render frame on the proof.
      if((i&7)===0&&performance.now()>=deadline)break;
      if(head===queue.length){finish("deadlock");break;}
      const b=queue[head]!;queue[head++]=undefined;
      const dirs:Dir[]=b.disks>0?["U","D","L","R","W","B"]:["U","D","L","R","W"];
      for(const d of dirs){
        const n=move(scanClone(b),d);
        if(n.state==="won"){finish("winnable");break;}
        if(n.state!=="play")continue;
        const sig=scanSignature(n);
        if(seen.has(sig))continue;
        if(states>=limit){finish("unknown");break;}
        states++;seen.add(sig);queue.push(n);
      }
      if(status==="searching"&&head>1024){queue=queue.slice(head);head=0;}
    }
    if(status==="searching"&&head===queue.length)finish("deadlock");
    return {status,states};
  }
  return {advance};
}
