#!/usr/bin/env node
// SupaFlex buff rooms (owner 04.12.2026: "бафы, например пилюлю … дискетки которые можно оставить чтобы они взрывались …
// больше уровней под новые механики"). A blind search over a whole room explodes once diskettes count down, so the
// rooms are built from rooms already proven:
//   пилюля — a mob room (levels-mobs.ts) is a mob-free room whose old way the mob cuts. A pill is laid on that old way a
//            few steps before the mob catches the ball: eaten, it lets the ball eat the mob, and the old way wins again.
//            Kept when the old way wins with the pill (and, by the mob room's making, not without it): the pill is the
//            short way, the room's own longer way round the mob still stands.
//   дискета — the exit (or one chip) sealed in fragile chips '%'; a diskette laid on the old way where the ball eats a
//            board tile anyway. The old way is played until the seal stops it; from there the solver finds the rest
//            (leave the diskette, step clear, go through the blast). No way in without a blast.
// The kept rooms, with their solutions, go to mini-sim/first-planet/src/game/supaflex/levels-buffs.ts (stage 3).
//   node tools/supaflex/buffs.mjs [perKind=10]
import "../../scripts/lib/first-planet-sim.mjs";
import { writeFileSync, renameSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { solve, clone } from "./solve.mjs";

const core = await import("../../mini-sim/first-planet/src/game/supaflex/core.ts");
const { HAND_AND_GENERATED } = await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");
const { MOB_ROOMS } = await import("../../mini-sim/first-planet/src/game/supaflex/levels-mobs.ts");
const PER = Number(process.argv[2] || 10);
const LIMIT = 300000;

const replay = (spec, path) => { const b = core.createBoard(spec); const at = []; for (const d of path) { at.push({ ...b.player }); core.move(b, d); if (b.state !== "play") break; } return { b, at }; };
const wins = (spec, path) => replay(spec, path).b.state === "won";
const put = (sides, s, x, y, ch) => sides.map((rows, si) => rows && rows.map((r, yy) => (si === s && yy === y ? r.slice(0, x) + ch + r.slice(x + 1) : r)));
const cellsOf = (t, test) => { const out = []; t.sides.forEach((rows, s) => rows && rows.forEach((r, y) => [...r].forEach((c, x) => { if (test(c, s, x, y)) out.push([s, x, y]); }))); return out; };
const byId = new Map(HAND_AND_GENERATED.map((t) => [t.id, t]));
const short = (t) => t.title.split(" · ")[0];

const out = [];
const t0 = Date.now();
const log = (m) => console.log(`${m} (${Math.round((Date.now() - t0) / 1000)} s)`);

// Pills.
let pills = 0;
for (const t of MOB_ROOMS) {
  if (pills >= PER) break;
  const base = byId.get(t.id.replace(/-[a-z]$/, ""));
  if (!base) continue;
  const spec = { sides: t.sides, need: t.need };
  const { b, at } = replay(spec, base.solution);
  if (b.state !== "crushed" || b.cause !== "mob") { log(`${t.id}: the old way does not end in the mob`); continue; }
  const caught = at.length - 1;
  let kept = false;
  // A pill on the old way, from 2 to 10 steps before the catch, on a board tile the ball eats there anyway.
  for (let j = Math.max(1, caught - 10); j <= caught - 1 && !kept; j += 1) {
    const p = at[j];
    const c = t.sides[p.side][p.y][p.x];
    if (c !== "." && c !== " ") continue;
    const sides = put(t.sides, p.side, p.x, p.y, "p");
    if (!wins({ sides, need: t.need }, base.solution)) continue;
    out.push({ id: `${t.id}-p`, stage: 3, title: `${short(t)} · пилюля`, sides, ...(t.need ? { need: t.need } : {}), solution: base.solution });
    pills += 1;
    kept = true;
    log(`${t.id}: pill at ${p.side}:${p.x},${p.y}, ${base.solution.length} moves (round the mob: ${t.solution.length})`);
  }
  if (!kept) log(`${t.id}: no pill kept`);
  save();
}

// Diskettes.
let disks = 0;
const sameBut = (a, b, skip) => a.player.x === b.player.x && a.player.y === b.player.y && a.player.side === b.player.side && a.sides.every((s, si) => s.cells.every((r, y) => r.every((c, x) => skip.has(si + ":" + x + ":" + y) || c === b.sides[si].cells[y][x])));
[...HAND_AND_GENERATED, ...MOB_ROOMS].forEach((t, i) => {
  if (disks >= PER) return;
  const targets = cellsOf(t, (c) => c === "E" || c === "*");
  const exit = targets.find(([s, x, y]) => t.sides[s][y][x] === "E");
  for (const target of [exit, ...targets.filter((q) => q !== exit)].slice(0, 3)) {
    let sides = t.sides;
    const [ts, tx, ty] = target;
    const skip = new Set();
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const c = sides[ts][ty + dy]?.[tx + dx];
      if (c == null || "#@O*E_DGo".includes(c)) continue;
      sides = put(sides, ts, tx + dx, ty + dy, "%");
      skip.add(ts + ":" + (tx + dx) + ":" + (ty + dy));
    }
    if (!skip.size) continue;
    // Sealed for real: no neighbour of the target is left open.
    const open = [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => { const c = sides[ts][ty + dy]?.[tx + dx]; return c != null && !"#%".includes(c); });
    if (open) continue;
    // The diskette on a board tile the old way eats, early on.
    const { at } = replay({ sides: t.sides, need: t.need }, t.solution);
    const spots = at.slice(1, Math.max(2, Math.floor(at.length / 2))).filter((p) => t.sides[p.side][p.y][p.x] === "." && !skip.has(p.side + ":" + p.x + ":" + p.y));
    let kept = false;
    for (const p of spots.slice(0, 3)) {
      const withDisk = put(sides, p.side, p.x, p.y, "f");
      const spec = { sides: withDisk, need: t.need };
      // Play the old way on both boards while they stay alike; search on from there.
      const a = core.createBoard({ sides: t.sides, need: t.need }), b = core.createBoard(spec);
      let k = 0;
      for (; k < t.solution.length; k += 1) {
        const a2 = core.move(clone(a), t.solution[k]), b2 = core.move(clone(b), t.solution[k]);
        if (!sameBut(a2, b2, new Set([...skip, p.side + ":" + p.x + ":" + p.y])) || b2.state !== "play") break;
        core.move(a, t.solution[k]); core.move(b, t.solution[k]);
      }
      const rest = solve(spec, LIMIT, b);
      if (!rest.path) continue;
      const path = t.solution.slice(0, k) + rest.path;
      if (!wins(spec, path) || wins({ sides, need: t.need }, path)) continue;
      out.push({ id: `${t.id}-f`, stage: 3, title: `${short(t)} · дискета`, sides: withDisk, ...(t.need ? { need: t.need } : {}), solution: path });
      disks += 1;
      kept = true;
      log(`${t.id}: diskette at ${p.side}:${p.x},${p.y}, ${skip.size} fragile round ${t.sides[ts][ty][tx]}, ${path.length} moves (${k} of the old way)`);
      break;
    }
    save();
    if (kept) return;
  }
  log(`${t.id}: no diskette kept`);
});

function save() {
  const file = fileURLToPath(new URL("../../mini-sim/first-planet/src/game/supaflex/levels-buffs.ts", import.meta.url));
  const body = [
    "/* Generated by tools/supaflex/buffs.mjs (owner 04.12.2026: \"бафы, например пилюлю … дискетки которые можно оставить,",
    "   чтобы они взрывались … больше уровней под новые механики\"). Proven rooms where the pill or the diskette is the way;",
    "   each solution is checked to win. Do not edit by hand: run the tool again. */",
    'import type { Template } from "./levels";',
    "",
    "export const BUFF_ROOMS: Template[] = " + JSON.stringify(out, null, 1) + ";",
    "",
  ].join("\n");
  writeFileSync(file + ".tmp", body);
  renameSync(file + ".tmp", file);
}
save();
log(`wrote ${out.length} buff rooms: ${pills} pills, ${disks} diskettes`);
