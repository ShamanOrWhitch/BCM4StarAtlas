/**
 * SupaFlex levels — our own designs (Supaplex is a genre reference only). A tower is hacked in TOWER_LEVELS stages:
 *   1. the board: eat it, take the chips, mind the rocks above;
 *   2. the two sides: holes lead from the green side to the blue one and back (owner: "дырки на обратную сторону,
 *      одну сторону сделаем зелёной, другую синей");
 *   3. plates and doors: push rocks onto the red plates to open the doors (owner: "некоторые камни надо скинуть на
 *      красные платформочки, чтобы открывать мини-дверцы").
 * Each stage has a few templates; a seed picks one and its variation (mirrored, sides swapped). Every template keeps
 * the shortest solution found by tools/supaflex/solve.mjs; the test replays it on every variation.
 */
import type { Dir, LevelSpec } from "./core";
import { GENERATED } from "./levels-generated";

export const TOWER_LEVELS = 3;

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

export const TEMPLATES: Template[] = [...HAND, ...GENERATED];

const MIRROR: Record<string, Dir> = { L: "R", R: "L", U: "U", D: "D", W: "W" };

export type Level = LevelSpec & { id: string; title: string; solution: Dir[] };

/** The level of stage `stage` for a tower's seed: one of its templates, mirrored and/or with its sides swapped. */
export function levelFor(seed: number, stage: number): Level {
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
