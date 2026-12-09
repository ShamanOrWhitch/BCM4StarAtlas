// Dr Arena's library kits T-03…T-18, planet props and Opus Loop (workspace of 09.12.2026): not wired into a scene yet.
// The committed files must be exactly what their generators build, and stay inside the light-asset budget.
// Each generator is copied into a temporary tree with the repository layout, so it writes there and not here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const lib = "mini-sim/first-planet/mesh/library";
const PLANETS = ["first", "akenat", "ioki", "pearce", "fable", "opus"];

// out: true passes the temporary root as the generator's output folder (argv[2]); planet props take the planet id instead.
const KITS = [
  { tool: "planet-props", runs: PLANETS.map((id) => [id]), paths: PLANETS.map((id) => `${lib}/planet_${id}`) },
  { tool: "opus-loop", runs: [[]], paths: [`${lib}/opus_loop`] },
  { tool: "hold-plates", out: true, paths: ["mini-sim/assets/hold-kits/plates"] },
  { tool: "oni-asteroids", out: true, paths: ["mini-sim/assets/mesh/oni_asteroids"] },
  { tool: "warp-gate", out: true, paths: ["mini-sim/assets/mesh/warp_gate"] },
  { tool: "retro-props", out: true, paths: [`${lib}/retro_props`] },
  { tool: "planet-ground", out: true, paths: [`${lib}/ground`] },
  { tool: "ship-decals", out: true, paths: ["mini-sim/assets/textures/ship-decals.png"] },
  { tool: "planet-sky", out: true, paths: [`${lib}/sky`] },
  { tool: "tower-city", out: true, paths: ["mini-sim/tower/assets/mesh/city"] },
  { tool: "race-deco", out: true, paths: [`${lib}/race_deco`] },
  { tool: "warp-props", out: true, paths: ["mini-sim/assets/mesh/warp_props"] },
  { tool: "warp-bodies", out: true, paths: ["mini-sim/assets/mesh/warp_bodies"] },
  { tool: "warp-atmo", out: true, paths: ["mini-sim/assets/textures/warp_atmo"] },
  { tool: "race-shore", out: true, paths: [`${lib}/race_shore`] },
];

const walk = (base, rel) => {
  const full = join(base, rel);
  if (!existsSync(full)) return [];
  if (statSync(full).isFile()) return [rel];
  return readdirSync(full).flatMap((n) => walk(base, `${rel}/${n}`));
};

function glbTriangles(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, "glTF magic");
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
  let triangles = 0;
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    triangles += (p.indices != null ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3;
  }
  return triangles;
}

for (const kit of KITS) {
  test(`Arena library kit ${kit.tool}: rebuilds byte for byte and stays light`, () => {
    const gen = `tools/${kit.tool}/generate.mjs`;
    const tmp = mkdtempSync(join(tmpdir(), "arena-lib-"));
    try {
      mkdirSync(dirname(join(tmp, gen)), { recursive: true });
      copyFileSync(join(root, gen), join(tmp, gen));
      for (const args of kit.runs || [[tmp]]) {
        execFileSync(process.execPath, [join(tmp, gen), ...args], { cwd: dirname(join(tmp, gen)), stdio: "pipe" });
      }
      for (const p of kit.paths) {
        const committed = walk(root, p).sort();
        const built = walk(tmp, p).sort();
        assert.ok(committed.length > 0, `${p} is committed`);
        assert.deepEqual(committed, built, `${p}: the generator builds the same file list`);
        for (const f of committed) {
          const buf = readFileSync(join(root, f));
          assert.deepEqual(readFileSync(join(tmp, f)), buf, `${f} matches its generator`);
          assert.ok(buf.length <= 300 * 1024, `${f}: ${buf.length} bytes`);
          if (f.endsWith(".png")) {
            const side = Math.max(buf.readUInt32BE(16), buf.readUInt32BE(20));
            assert.ok(side <= 1024, `${f}: ${side} px`);
          }
          if (f.endsWith(".glb")) {
            const t = glbTriangles(buf);
            assert.ok(t <= 2500, `${f}: ${t} triangles`);
          }
        }
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}

test("Arena library kits own every committed file under their folders", () => {
  const owned = KITS.flatMap((k) => k.paths.flatMap((p) => walk(root, p)));
  assert.equal(new Set(owned).size, owned.length, "no file belongs to two kits");
  assert.ok(owned.length >= 180, `${owned.length} files`);
  assert.ok(owned.every((f) => relative(root, join(root, f)).startsWith("mini-sim")), "assets live under mini-sim/");
});
