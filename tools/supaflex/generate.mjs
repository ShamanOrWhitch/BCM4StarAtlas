#!/usr/bin/env node
// SupaFlex level generator (owner 03.12.2026: "нужно больше уровней … для проектирования случайного seed, по возможности
// прохождения"). For each stage it draws candidate boards from a seed by that stage's rules, keeps those the solver
// (solve.mjs) wins within its limit and that use the stage's mechanic, and writes them with their shortest solution to
// mini-sim/first-planet/src/game/supaflex/levels-generated.ts. The game then picks among hand-made and generated boards.
//   node tools/supaflex/generate.mjs [perStage=10] [masterSeed=2026]
//   stage 1 — board and rockfall: the solution must move a rock (fall or push) at least twice;
//   stage 2 — the two sides: the green side is cut in two by a wall, the exit beyond it: only the blue side leads there;
//   stage 3 — plates and doors: the exit is walled in, its only way in a door; plates stand on hardware.
import "../../scripts/lib/first-planet-sim.mjs";
import { writeFileSync, renameSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { solve } from "./solve.mjs";

const core = await import("../../mini-sim/first-planet/src/game/supaflex/core.ts");
const {variant}=await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");
const PER = Number(process.argv[2] || 10);
const MASTER = Number(process.argv[3] || 2026);
const W = 13, H = 7;
const LIMIT = 150000;

function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const frame = () => Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? "#" : " ")));
const fill = (g, rand, wall, board) => { for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const r = rand(); g[y][x] = r < wall ? "#" : r < wall + board ? "." : " "; } };
const free = (g, rand, ok = () => true) => { for (let k = 0; k < 400; k += 1) { const x = 1 + Math.floor(rand() * (W - 2)), y = 1 + Math.floor(rand() * (H - 2)); if (g[y][x] !== "#" && g[y][x] !== "@" && "*oEO_D".indexOf(g[y][x]) < 0 && ok(x, y)) return [x, y]; } return null; };
const rows = (g) => g.map((r) => r.join(""));

function stage0(rand) {
  const g = frame();
  fill(g, rand, 0.16, 0.34);
  const p = free(g, rand); if (!p) return null; g[p[1]][p[0]] = "@";
  const e = free(g, rand, (x, y) => Math.abs(x - p[0]) + Math.abs(y - p[1]) >= 8); if (!e) return null; g[e[1]][e[0]] = "E";
  const chips = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < chips; i += 1) { const c = free(g, rand); if (c) g[c[1]][c[0]] = "*"; }
  const rocks = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < rocks; i += 1) { const c = free(g, rand, (x, y) => y < H - 2 && Math.abs(x - p[0]) + Math.abs(y - p[1]) > 2); if (c) g[c[1]][c[0]] = "o"; }
  return { sides: [rows(g), null] };
}

function stage1(rand) {
  const a = frame(), b = frame();
  fill(a, rand, 0.14, 0.3);
  fill(b, rand, 0.16, 0.3);
  for (let y = 1; y < H - 1; y += 1) a[y][6] = "#";
  const holeL = free(a, rand, (x) => x < 6 && x > 1), holeR = free(a, rand, (x) => x > 6 && x < W - 2);
  if (!holeL || !holeR) return null;
  for (const [x, y] of [holeL, holeR]) { a[y][x] = "O"; b[y][x] = "O"; }
  const p = free(a, rand, (x) => x < 6); if (!p) return null; a[p[1]][p[0]] = "@";
  const e = free(a, rand, (x) => x > 6); if (!e) return null; a[e[1]][e[0]] = "E";
  for (let i = 0, n = 1 + Math.floor(rand() * 2); i < n; i += 1) { const c = free(a, rand); if (c) a[c[1]][c[0]] = "*"; }
  for (let i = 0, n = 2 + Math.floor(rand() * 2); i < n; i += 1) { const c = free(b, rand); if (c) b[c[1]][c[0]] = "*"; }
  for (let i = 0, n = 1 + Math.floor(rand() * 2); i < n; i += 1) { const c = free(a, rand, (x, y) => y < H - 2); if (c) a[c[1]][c[0]] = "o"; }
  for (let i = 0, n = 2 + Math.floor(rand() * 3); i < n; i += 1) { const c = free(b, rand, (x, y) => y < H - 2); if (c) b[c[1]][c[0]] = "o"; }
  return { sides: [rows(a), rows(b)] };
}

function stage2(rand) {
  const g = frame();
  fill(g, rand, 0.12, 0.26);
  // The exit walled in on the right; its only way in a door to its left.
  const ey = 1 + Math.floor(rand() * (H - 2));
  const ex = W - 2;
  for (let y = 1; y < H - 1; y += 1) g[y][ex] = "#";
  g[ey][ex] = "E";
  g[ey][ex - 1] = "D";
  for (const y of [ey - 1, ey + 1]) if (y >= 1 && y <= H - 2) g[y][ex - 1] = "#";
  const plates = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < plates; i += 1) {
    const c = free(g, rand, (x, y) => x < ex - 2 && (y === H - 2 || g[y + 1][x] === "#")); if (!c) return null;
    g[c[1]][c[0]] = "_";
  }
  const p = free(g, rand, (x) => x < 5); if (!p) return null; g[p[1]][p[0]] = "@";
  for (let i = 0, n = plates + 1 + Math.floor(rand() * 2); i < n; i += 1) { const c = free(g, rand, (x, y) => x < ex - 1 && y < H - 2); if (c) g[c[1]][c[0]] = "o"; }
  for (let i = 0, n = 2 + Math.floor(rand() * 2); i < n; i += 1) { const c = free(g, rand, (x) => x < ex - 1); if (c) g[c[1]][c[0]] = "*"; }
  return { sides: [rows(g), null] };
}

/**
 * A cheap first look before the solver: from the ball, through anything but hardware (rocks, doors and board count as
 * passable; holes lead across), can the exit and every chip be reached at all? Most bad candidates end here.
 */
function reachable(spec) {
  const sides = spec.sides.map((r) => r && r.map((row) => row.split("")));
  let start = null;
  sides.forEach((g, s) => g && g.forEach((row, y) => row.forEach((c, x) => { if (c === "@") start = [s, x, y]; })));
  if (!start) return false;
  const seen = new Set([start.join(",")]);
  const stack = [start];
  while (stack.length) {
    const [s, x, y] = stack.pop();
    const here = sides[s][y][x];
    const next = [[s, x + 1, y], [s, x - 1, y], [s, x, y + 1], [s, x, y - 1]];
    if (here === "O" && sides[1 - s]) next.push([1 - s, x, y]);
    for (const [ns, nx, ny] of next) {
      const g = sides[ns];
      if (!g || ny < 0 || ny >= g.length || nx < 0 || nx >= g[0].length || g[ny][nx] === "#") continue;
      const k = ns + "," + nx + "," + ny;
      if (seen.has(k)) continue;
      seen.add(k);
      stack.push([ns, nx, ny]);
    }
  }
  let ok = true;
  sides.forEach((g, s) => g && g.forEach((row, y) => row.forEach((c, x) => { if ((c === "E" || c === "*") && !seen.has(s + "," + x + "," + y)) ok = false; })));
  return ok;
}

/** How many rock moves the solution makes (falls, rolls, pushes). */
function rockMoves(spec, path) {
  const b = core.createBoard(spec);
  let n = 0;
  for (const d of path) { core.move(b, d); n += b.moved.length; }
  return n;
}

const STAGES = [
  { make: stage0, title: "Плата", ok: (spec, path) => path.length >= 16 && rockMoves(spec, path) >= 2 },
  { make: stage1, title: "Изнанка", ok: (spec, path) => path.length >= 16 },
  { make: stage2, title: "Дверцы", ok: (spec, path) => path.length >= 16 },
];

const out = [];
const t0 = Date.now();
for (let stage = 0; stage < 3; stage += 1) {
  const S = STAGES[stage];
  let kept = 0, tried = 0;
  for (let k = 1; kept < PER && tried < 4000; k += 1) {
    tried += 1;
    const seed = MASTER * 1000 + stage * 100000 + k;
    const spec = S.make(seeded(seed));
    if (!spec || !reachable(spec)) continue;
    const r = solve(spec, LIMIT);
    if (!r.path || !S.ok(spec, r.path)) continue;
    const candidate={id:`g${stage+1}-${seed%100000}`,stage,title:`${S.title} №${kept+1}`,sides:spec.sides,solution:r.path};
    if([false,true].some(m=>[false,true].some(sw=>{
      if(sw&&!spec.sides[1])return false;
      const v=variant(candidate,m,sw),b=core.createBoard(v);
      for(const d of v.solution)core.move(b,d);
      return b.state!=="won";
    })))continue;
    kept += 1;
    out.push(candidate);
    console.log(`stage ${stage + 1}: kept ${kept}/${PER} (${tried} tried, ${r.path.length} moves, ${Math.round((Date.now() - t0) / 1000)} s)`);
    save();
  }
}

function save() {
const file = fileURLToPath(new URL("../../mini-sim/first-planet/src/game/supaflex/levels-generated.ts", import.meta.url));
const body = [
  "/* Generated by tools/supaflex/generate.mjs (owner 03.12.2026: \"нужно больше уровней … для проектирования случайного seed,",
  "   по возможности прохождения\"). Every board was won by the solver within its limit; its shortest solution is kept.",
  "   Do not edit by hand: run the generator again. */",
  'import type { Template } from "./levels";',
  "",
  "export const GENERATED: Template[] = " + JSON.stringify(out, null, 1) + ";",
  "",
].join("\n");
writeFileSync(file + ".tmp", body);
renameSync(file + ".tmp", file);
}
save();
console.log(`wrote ${out.length} boards in ${Math.round((Date.now() - t0) / 1000)} s`);
