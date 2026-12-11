/**
 * Original connected-board prototype (owner 11.12.2026, IDEA-051/052).
 * A single two-sided field, with no room gates or teleport chain.
 * Not yet selected by levelFor: whole-board UI, checkpoint, performance and
 * real-input balance need work before replacing the production tower boards.
 * OpenSupaplex is a design reference; no external level or code is copied.
 */
import type { Dir, LevelSpec } from "./core";

const W = 60, H = 24;
type Segment = [number, number, number, number, number];
type Tile = [number, number, number, string];

export function connectedPrototype(): LevelSpec {
  const grid = [0, 1].map(() => Array.from({ length: H }, () => Array<string>(W).fill("#")));
  // Green: an interconnected loop with a rockfall shortcut; blue: an
  // inventory detour and a fragile wall; green return: a pressure plate.
  const segments: Segment[] = [
    [0,2,5,28,5], [0,2,5,2,18], [0,2,18,22,18],
    [0,22,5,22,18], [0,12,5,12,12], [0,12,12,22,12],
    [0,40,18,49,18], [0,41,10,41,18], [0,41,10,56,10],
    [1,28,5,28,12], [1,28,12,40,12], [1,30,8,30,12],
    [1,30,8,34,8], [1,40,12,40,18],
  ];
  for (const [side,x,y,X,Y] of segments) {
    for(let j=Math.min(y,Y);j<=Math.max(y,Y);j++)
      for(let i=Math.min(x,X);i<=Math.max(x,X);i++) grid[side][j][i]=".";
  }
  const tiles: Tile[] = [
    [0,2,5,"@"], [0,12,5,"*"], [0,22,12,"*"], [0,8,18,"*"],
    [0,10,17,"o"], [0,28,5,"O"], [1,28,5,"O"],
    [1,30,12,"f"], [1,34,8,"*"], [1,34,12,"%"], [1,38,12,"*"],
    [1,40,18,"O"], [0,40,18,"O"],
    [0,48,18,"o"], [0,49,18,"_"], [0,53,10,"*"],
    [0,55,10,"D"], [0,56,10,"E"],
  ];
  for (const [side,x,y,tile] of tiles) grid[side][y][x]=tile;
  return { sides: [grid[0].map(r=>r.join("")),grid[1].map(r=>r.join(""))], need:6 };
}

type Leg = [Dir, number];
const tail: Leg[] = [
  ["D",7],["R",2],["U",4],["R",4],["L",4],["D",4],["R",3],
  ["B",1],["L",2],["R",9],["D",6],["R",8],["L",7],["U",8],["R",15],
];
const routes: Leg[][] = [
  [["R",10],["D",7],["R",10],["D",6],["L",20],["U",13],["R",26],...tail],
  [["D",13],["R",6],["L",6],["U",13],["R",20],["D",7],["U",7],["L",10],["R",16],...tail],
];
export const CONNECTED_ROUTES: Dir[][] = routes.map(route=>route.flatMap(([dir,count])=>Array<Dir>(count).fill(dir)));
