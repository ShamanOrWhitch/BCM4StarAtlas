// Dr Arena's crew joint split (09.12.2026): each race's base figure gets knee and elbow chains.
// The committed *_jointed.glb files must be exactly what tools/crew/joint-split.mjs builds from the repository's own
// figures, and every chain must be there: thigh → shin → foot and upper_arm → forearm → hand on both sides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const chars = join(root, "mini-sim/assets/mesh/characters 3d");
const tool = join(root, "tools/crew/joint-split.mjs");
// The figures characterPath() in mini-sim/first-planet/src/game/ships.ts gives each race.
const FIGURES = ["human/hahnemann_prototype", "human/ja_victorn_prototype", "high/high_prototype", "mierese/mierese_prototype",
  "profound/profound_prototype", "sogmian/trandor_prototype", "ustur/ustur_prototype"];

const gltf = (buf) => JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));

for (const fig of FIGURES) {
  test(`crew joints ${fig}: rebuilds byte for byte with knee and elbow chains`, () => {
    const committed = readFileSync(join(chars, `${fig}_jointed.glb`));
    const tmp = mkdtempSync(join(tmpdir(), "crew-joints-"));
    try {
      // The tool reads the race from the folder name.
      mkdirSync(join(tmp, fig.split("/")[0]));
      copyFileSync(join(chars, `${fig}.glb`), join(tmp, `${fig}.glb`));
      execFileSync(process.execPath, [tool, join(tmp, `${fig}.glb`)], { stdio: "pipe" });
      assert.deepEqual(readFileSync(join(tmp, `${fig}_jointed.glb`)), committed, `${fig}_jointed.glb matches its generator`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    const j = gltf(committed);
    const named = (n) => j.nodes.find((x) => x.name === n);
    const childNames = (n) => (named(n)?.children || []).map((c) => j.nodes[c].name);
    for (const s of ["L", "R"]) {
      for (const [a, b, c] of [["thigh", "shin", "foot"], ["upper_arm", "forearm", "hand"]]) {
        assert.ok(named(`${a}_${s}`), `${fig}: ${a}_${s} exists`);
        assert.ok(childNames(`${a}_${s}`).includes(`${b}_${s}`), `${fig}: ${b}_${s} hangs from ${a}_${s}`);
        assert.ok(childNames(`${b}_${s}`).includes(`${c}_${s}`), `${fig}: ${c}_${s} hangs from ${b}_${s}`);
      }
      // The knee sits below the hip and the elbow below the shoulder.
      assert.ok(named(`shin_${s}`).translation[1] < 0, `${fig}: knee ${s} below the hip`);
      assert.ok(named(`forearm_${s}`).translation[1] < 0, `${fig}: elbow ${s} below the shoulder`);
    }
  });
}
