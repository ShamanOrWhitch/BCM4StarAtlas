/**
 * SupaFlex levels — our own designs (Supaplex is a genre reference only). A tower is hacked in TOWER_LEVELS stages:
 *   1. the board: eat it, take the chips, mind the rocks above;
 *   2. the two sides: holes lead from the green side to the blue one and back (owner: "дырки на обратную сторону,
 *      одну сторону сделаем зелёной, другую синей");
 *   3. plates and doors: push rocks onto the red plates to open the doors (owner: "некоторые камни надо скинуть на
 *      красные платформочки, чтобы открывать мини-дверцы");
 *   4. buffs (owner 04.12.2026): a pill to eat the mobs, a diskette to blow fragile chips (levels-buffs.ts).
 * Each stage has a few templates; a seed picks one and its variation (mirrored, sides swapped). Every template keeps
 * the shortest solution found by tools/supaflex/solve.mjs; the test replays it on every variation.
 */
import type { Cell, Dir, LevelSpec, RoomsSpec } from "./core";
import { GENERATED } from "./levels-generated";
import { MOB_ROOMS } from "./levels-mobs";
import { BUFF_ROOMS } from "./levels-buffs";
import { AUTHORED_ROOMS } from "./levels-authored";

/** Boards a tower asks for (owner 03.12.2026 after 0.16.89: "уровней слишком много … за это башня прям наша
 *  становиться должна"): one board of 25 rooms, teaching the three mechanics in turn. */
export const TOWER_LEVELS = 1;

export type Template = { id: string; stage: number; title: string; sides: [string[], string[] | null]; need?: number; solution: string };

/** The hand-made boards; the generated ones (tools/supaflex/generate.mjs, levels-generated.ts) join them below. */
const HAND: Template[] = [
  {
    id: "s1a", stage: 0, title: "Плата",
    sides: [[
      "#############",
      "#@  o   *   #",
      "#  ### ###  #",
      "# *  ...  o #",
      "#  ## ## .# #",
      "# o *..*. *E#",
      "#############",
    ], null],
    solution: "DDRRRRRUURRLLDDLDDLRRRRRRR",
  },
  {
    id: "s1b", stage: 0, title: "Камнепад",
    sides: [[
      "#############",
      "#.*..o..#..E#",
      "#.###.#.#.#.#",
      "#...*.o...o.#",
      "#o#.###.#.#.#",
      "#@..*...*...#",
      "#############",
    ], null],
    solution: "RRUULLUURLDDRRRLDDRRRRRRUUUURR",
  },
  {
    id: "s2a", stage: 1, title: "Изнанка",
    sides: [[
      "#############",
      "#@  *#     E#",
      "# ## # ###  #",
      "#  O # * O  #",
      "######## ####",
      "#############",
      "#############",
    ], [
      "#############",
      "#####   #####",
      "#####.#.#####",
      "#  O  o  O  #",
      "# ####.#### #",
      "#*    *    *#",
      "#############",
    ]],
    solution: "RRRDDLLLDDRRRRRRRRRRUULLLLLUURRRRR",
  },
  {
    id: "s2b", stage: 1, title: "Две стороны",
    sides: [[
      "#############",
      "#@  * #  O  #",
      "# ### # ### #",
      "#  O  #  *  #",
      "##### ##### #",
      "#E         *#",
      "#############",
    ], [
      "#############",
      "#    o   O  #",
      "# # ### ### #",
      "#  O  *  o  #",
      "# ##### ### #",
      "# *         #",
      "#############",
    ]],
    solution: "RRRRDDLLLLDDRRRRRRUULRUURRLLDDRRRRDDLLLLLLLLLL",
  },
  {
    id: "s3a", stage: 2, title: "Платформы",
    sides: [[
      "#############",
      "#@ o       D#",
      "# ###_#####E#",
      "# *  #  *  ##",
      "# ### # #####",
      "#  o    _   #",
      "#############",
    ], null],
    solution: "DDDDRRRRRRUURLDDLLLLLLUURLUURRRRRRRRRRD",
  },
  {
    id: "s3b", stage: 2, title: "Замок",
    sides: [[
      "#############",
      "#@..O...*..E#",
      "#.###.####D##",
      "#.*o   _....#",
      "#############",
      "#############",
      "#############",
    ], [
      "#############",
      "#...O.......#",
      "#.###.#####.#",
      "#..*..o   _.#",
      "#############",
      "#############",
      "#############",
    ]],
    solution: "DDRLUURRRRDDLLRRUULRRRRRRR",
  },
];

/** Cross-face circuits: both faces share power, not just a portal. */
export const RELAY_ROOMS:Template[]=[
  {
    "id": "relay-reciprocal",
    "stage": 2,
    "title": "Двусторонняя блокировка",
    "sides": [
      [
        "#############",
        "#####   #####",
        "#@ O ojQ*O###",
        "#############",
        "#############",
        "#############",
        "#############"
      ],
      [
        "#############",
        "#############",
        "###O oj##OQE#",
        "#############",
        "#############",
        "#############",
        "#############"
      ]
    ],
    "solution": "RRRRLLRRURRDRRRR"
  },
  {
    "id": "relay-gravity",
    "stage": 2,
    "title": "Гравитационная линия питания",
    "sides": [
      [
        "#############",
        "#############",
        "#@ OQ*E######",
        "#############",
        "#############",
        "#############",
        "#############"
      ],
      [
        "#############",
        "######o#o####",
        "###O  . .####",
        "######j#j####",
        "#############",
        "#############",
        "#############"
      ]
    ],
    "solution": "RRRRRRRLLLLLRRR"
  },
  {
    "id": "relay-dual-bus",
    "stage": 2,
    "title": "Две независимые линии",
    "sides": [
      [
        "#####################",
        "#####################",
        "#@.O......Q.*E#######",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################"
      ],
      [
        "#####################",
        "#####################",
        "###O.oj##############",
        "####.################",
        "####.################",
        "####.##.....#########",
        "####..o j..*#########",
        "#####################",
        "#####################",
        "#####################",
        "#####################"
      ]
    ],
    "solution": "RRRRLDDDDRRRURRRRDULLLLDLLLUUUULRRRRRRRRRR"
  },
  {
    "id": "relay-gravity-array",
    "stage": 2,
    "title": "Три гравитационных реле",
    "sides": [
      [
        "#####################",
        "#####################",
        "#####################",
        "#@.O......Q.*E#######",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################"
      ],
      [
        "#####################",
        "#####################",
        "#####o##o##o#########",
        "###O........*########",
        "#####j##j##j#########",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################",
        "#####################"
      ]
    ],
    "solution": "RRRRRRRRRRRWWLLLLLLLLLRRRRRRRRRR"
  }
];
/** Rooms without mobs (tools/supaflex/mobs.mjs adds mobs to these). */
export const HAND_AND_GENERATED: Template[] = [...HAND, ...GENERATED];
/** Every proven room: hand-made, generated, and the same with a mob (owner 04.12.2026: "мобов с разными повадками"). */
export const TEMPLATES: Template[] = [...HAND, ...GENERATED, ...MOB_ROOMS, ...BUFF_ROOMS, ...AUTHORED_ROOMS,...RELAY_ROOMS];

const MIRROR: Record<string, Dir> = { L: "R", R: "L", U: "U", D: "D", W: "W", B: "B" };

export type Level = LevelSpec & { id: string; title: string; solution: Dir[]; rooms?: RoomsSpec & { solutions: Dir[][] } };

/** A big board: GRID × GRID rooms (owner 03.12.2026: "уровни надо расширить в 25 раз каждый"). */
export const GRID = 5;
const STAGE_TITLE = ["Плата башни", "Изнанка", "Дверцы", "Бафы"];
/** Which stage's rooms fill room k of a stage's board: the first rooms recall the earlier stages, the rest teach this one. */
const roomStage = (stage: number, k: number) =>
  stage === 0 ? (TOWER_LEVELS === 1 ? (k < 6 ? 0 : k < 12 ? 1 : k < 18 ? 2 : 3) : 0) : stage === 1 ? (k < 6 ? 0 : 1) : k < 4 ? 0 : k < 10 ? 1 : 2;

/** The board of stage `stage` for a tower's seed: 25 proven rooms (templates, mirrored and/or sides swapped) in a 5×5
 *  grid, played in a snake from the top left; each room's exit becomes its gate to the next room, the last keeps the exit.
 *  The solution is the rooms' own solutions in turn, so the board is solvable by construction. */
export function levelFor(seed: number, stage: number): Level {
  let s = ((seed >>> 0) * 2654435761 + stage * 40503 + 1) >>> 0;
  const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const bags: Template[][] = [[], [], [], []];
  const pick = (st: number) => {
    if (!bags[st].length) { bags[st] = TEMPLATES.filter((t) => t.stage === st && !AUTHORED_ROOMS.includes(t)&&!RELAY_ROOMS.includes(t)); for (let i = bags[st].length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [bags[st][i], bags[st][j]] = [bags[st][j], bags[st][i]]; } }
    return bags[st].pop()!;
  };
  const rooms: Level[] = [];
  const authoredSlots = [4, 5, 8, 9, 14, 20, 21, 15];
  const reserved = new Map(authoredSlots.map((slot, i) => [slot, AUTHORED_ROOMS[i]]));
  // Preserve the original seeded door rooms at slots 12/13, including
  // the live critic and deadlock fixtures. Advanced relays are late puzzles.
  reserved.set(22,RELAY_ROOMS[2]);reserved.set(23,RELAY_ROOMS[3]);
  reserved.set(16,RELAY_ROOMS[0]);reserved.set(17,RELAY_ROOMS[1]);
  for (let k = 0; k < GRID * GRID; k += 1) { let t = pick(roomStage(stage, k));
    // First two rooms teach the board without mobs; the later seeded bag is unchanged.
    if (k < 2) {
      // Intro: proven short boards without mobs; later rooms retain the seeded
      // bag and all mechanics. Do not choose the longest puzzle as a tutorial.
      const safe = HAND_AND_GENERATED.filter(room => room.stage === 0 && room.solution.length <= 20 && !room.sides.some(rows => rows?.some(row => /[bdskrw]/.test(row))));
      if(safe.length)t = safe[((seed >>> 0) + k) % safe.length];
    }
    if (stage === 0 && reserved.get(k)) t = reserved.get(k)!;
    rooms.push(variant(t, rand() < 0.5, t.sides[1] != null && rand() < 0.5)); }
  // Owner: diskettes are never seen if all buff rooms are at the end.
  // Keep two calm tutorials, then reuse a short, proven, mob-free disk puzzle.
  // Swap a suitable existing room instead of adding another mandatory room.
  if(stage===0 && TOWER_LEVELS===1) {
    const isShortDisk=(lv:Level)=>lv.solution.length<=25 && lv.solution.includes("B") &&
      lv.sides.some(rows=>rows?.some(row=>row.includes("f"))) &&
      !lv.sides.some(rows=>rows?.some(row=>/[bdskrw]/.test(row)));
    const at=rooms.findIndex((lv,i)=>i>=2&&isShortDisk(lv));
    if(at>=0)[rooms[2],rooms[at]]=[rooms[at],rooms[2]];
    else {
      const template=BUFF_ROOMS.find(t=>t.id==="g1-26024-f");
      if(template)rooms[2]=variant(template,(seed>>>0)%2===1,false);
    }
  }
  return compose(rooms, `b${stage + 1}-${(seed >>> 0) % 100000}`, STAGE_TITLE[stage] ?? "Плата", Math.floor(rand() * 4));
}

/** Rooms laid in a GRID×GRID snake; each room's '@' is its start, its 'E' its gate (the last room keeps 'E'). */
export function compose(rooms: Level[], id: string, title: string, theme = 0): Level {
  const sizes = rooms.map(lv => [lv.sides[0]![0].length, lv.sides[0]!.length] as [number, number]);
  const rw = Math.max(...sizes.map(s => s[0])), rh = Math.max(...sizes.map(s => s[1]));
  const W = rw * GRID, H = rh * GRID;
  const out = [0, 1].map(() => Array.from({ length: H }, () => Array.from({ length: W }, () => "#")));
  const order: number[] = [], gates: Cell[] = [], starts: Cell[] = [], need: number[] = [], roll: boolean[] = [], solutions: Dir[][] = [];
  rooms.forEach((lv, k) => {
    const gy = Math.floor(k / GRID), gx = gy % 2 ? GRID - 1 - (k % GRID) : k % GRID;
    order.push(gy * GRID + gx);
    const x0 = gx * rw, y0 = gy * rh;
    let chips = 0;
    [0, 1].forEach((side) => {
      const rows = (lv.sides[side] as string[] | null) ?? null;
      if (!rows) return;
      const [width,height] = sizes[k];
      if (rows.length !== height || rows.some((r) => r.length !== width)) throw new Error(`room ${lv.id} is not ${width}×${height}`);
      rows.forEach((row, y) => row.split("").forEach((c, x) => {
        if (c === "@") { starts.push([x0 + x, y0 + y, side]); c = " "; }
        else if (c === "E" && k < rooms.length - 1) { gates.push([x0 + x, y0 + y, side]); c = "G"; }
        else if (c === "*") chips += 1;
        out[side][y0 + y][x0 + x] = c;
      }));
    });
    need.push(lv.need && lv.need > 0 ? lv.need : chips);
    roll.push(!!lv.rollRight);
    solutions.push(lv.solution);
  });
  // The ball starts in the first room.
  const st = starts[0];
  out[st[2]][st[1]][st[0]] = "@";
  const total = need.reduce((a, b) => a + b, 0);
  return {
    id, title, theme,
    sides: [out[0].map((r) => r.join("")), out[1].map((r) => r.join(""))],
    need: total,
    solution: solutions.flat(),
    rooms: { rw, rh, cols: GRID, order, gates, starts, need, roll, solutions, sizes },
  };
}

/** One template as a one-room board (the gallery and the template tests). */
export function roomFor(seed: number, stage: number): Level {
  const pool = TEMPLATES.filter((t) => t.stage === stage);
  let s = ((seed >>> 0) * 2654435761 + stage * 40503) >>> 0;
  const t = pool[s % pool.length];
  s = (s >>> 8) ^ (s * 31);
  return variant(t, (s & 1) === 1, t.sides[1] != null && (s & 2) === 2);
}

/** A template mirrored left to right and/or with its two sides swapped; its solution follows. */
export function variant(t: Template, mirror: boolean, swap: boolean): Level {
  swap = swap && t.sides[1] != null;
  const flip = (rows: string[] | null) => (rows && mirror ? rows.map((r) => r.split("").reverse().join("")) : rows);
  let sides: [string[], string[] | null] = [flip(t.sides[0])!, flip(t.sides[1])];
  if (swap) sides = [sides[1]!, sides[0]];
  const solution = t.solution.split("").map((d) => (mirror ? MIRROR[d] : (d as Dir)));
  return { id: t.id + (mirror ? "m" : "") + (swap ? "s" : ""), title: t.title, sides, need: t.need, solution, rollRight: mirror };
}
