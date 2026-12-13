#!/usr/bin/env node
// SupaFlex solver (a design tool): breadth-first search over moves, the board's own rules (core.ts) after every move.
// It proves a level can be won and gives the shortest solution, which levels.ts keeps and the test replays.
//   node tools/supaflex/solve.mjs            every template of levels.ts
//   node tools/supaflex/solve.mjs s2a        one template
import "../../scripts/lib/first-planet-sim.mjs";

const core = await import("../../mini-sim/first-planet/src/game/supaflex/core.ts");
const lv = await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");

export const clone = (b) => ({
  ...b,
  sides: b.sides.map((s) => ({ cells: s.cells.map((r) => r.slice()), plates: s.plates, doors: s.doors, relayPlates: s.relayPlates, relayDoors: s.relayDoors })),
  player: { ...b.player },
  falling: new Set(b.falling),
  moved: [],
  mobs: b.mobs.map((m) => ({ ...m })),
  bombs: b.bombs.map((k) => ({ ...k })),
  blasts: [],
});
export const sig = (b) => b.player.x + "," + b.player.y + "," + b.player.side + "," + b.cores + "|" + [...b.falling].sort().join(";") + "|" + b.sides.map((s) => s.cells.map((r) => r.join("")).join("")).join("/") + "|" + b.mobs.map((m) => (m.alive ? [m.x, m.y, m.dir, m.mode, m.timer, m.rng, m.acc, m.calm].join(".") : "x")).join(";") + (b.ballMoved ? "!" : "") + "|" + ((b.ticks - (b.phase || 0)) % 2) + "|" + b.power + "," + b.disks + "," + b.bombs.map((k) => k.s + "." + k.x + "." + k.y + "." + k.t).join(";");

/** Shortest moves that win spec (or, given from, the position reached on its board). */
export function solve(spec, limit = 600000, from = null) {
  const start = from ? clone(from) : core.createBoard(spec);
  const seen = new Set([sig(start)]);
  let frontier = [{ b: start, path: "" }];
  let states = 0;
  while (frontier.length) {
    const next = [];
    for (const { b, path } of frontier) {
      for (const d of b.disks > 0 ? ["U", "D", "L", "R", "W", "B"] : ["U", "D", "L", "R", "W"]) {
        const n = core.move(clone(b), d);
        if (n.state === "won") return { path: path + d, states };
        if (n.state !== "play") continue;
        const k = sig(n);
        if (seen.has(k)) continue;
        seen.add(k);
        states += 1;
        if (states > limit) return { path: null, states };
        next.push({ b: n, path: path + d });
      }
    }
    frontier = next;
  }
  return { path: null, states };
}

if (process.argv[1] && process.argv[1].endsWith("solve.mjs")) {
  const want = process.argv[2];
  for (const t of lv.TEMPLATES) {
    if (want && t.id !== want) continue;
    const t0 = Date.now();
    const r = solve({ sides: t.sides, need: t.need });
    console.log(t.id, r.path ? `solved in ${r.path.length} moves` : "NO SOLUTION", `(${r.states} states, ${Date.now() - t0} ms)`);
    if (r.path) console.log("  " + JSON.stringify(r.path));
  }
}
