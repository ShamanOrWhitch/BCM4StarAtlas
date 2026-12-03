#!/usr/bin/env node
// Write each template's shortest solution (tools/supaflex/solve.mjs) into levels.ts.
//   node tools/supaflex/fill.mjs
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { solve } from "./solve.mjs";
import { fileURLToPath } from "node:url";
const lvPath = fileURLToPath(new URL("../../mini-sim/first-planet/src/game/supaflex/levels.ts", import.meta.url));
const lv = await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");
let src = readFileSync(lvPath, "utf8");
for (const t of lv.TEMPLATES) {
  const r = solve({ sides: t.sides, need: t.need }, 1200000);
  if (!r.path) throw new Error(t.id + " has no solution");
  const at = src.indexOf(`id: "${t.id}"`);
  const s0 = src.indexOf("solution: ", at);
  const s1 = src.indexOf(",", s0);
  src = src.slice(0, s0) + "solution: " + JSON.stringify(r.path) + src.slice(s1);
  console.log(t.id, r.path.length, "moves");
}
writeFileSync(lvPath + ".tmp", src);
renameSync(lvPath + ".tmp", lvPath);
