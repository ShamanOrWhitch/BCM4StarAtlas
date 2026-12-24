// Dr Arena's library kits T-03…T-28, planet props, Opus Loop and ship LODs (workspaces of 09.12.2026): not wired into a scene yet.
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
  ...PLANETS.map(id => ({ tool: "planet-props", label: `planet-props/${id}`, runs: [[id]], paths: [`${lib}/planet_${id}`] })),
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
  // Workspace of 09.12.2026 evening: T-20, T-22…T-28. Ship LODs (T-19 + T-21) are cut from the repository's own ship GLBs.
  { tool: "desert-settle", out: true, paths: [`${lib}/desert_settle`] },
  { tool: "landing-pad", out: true, paths: [`${lib}/landing_pad`] },
  { tool: "planet-sky-night", out: true, paths: [`${lib}/sky_night`] },
  { tool: "supply-drop", out: true, paths: [`${lib}/supply_drop`] },
  { tool: "story-box", out: true, paths: [`${lib}/story_box`] },
  { tool: "race-hazards", out: true, paths: [`${lib}/race_hazards`] },
  { tool: "race-landmark", out: true, paths: [`${lib}/race_landmark`] },
  { tool: "race-gates", out: true, paths: [`${lib}/race_gates`] },
  { tool: "ship-lod", out: true, sources: true, maxTriangles: 3000, paths: ["mini-sim/assets/mesh/ships/lod"], archivePaths: ["art/qa/station-lod/mik_emerald_off_rejected.glb"] },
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

const testName = kit => `Arena library kit ${kit.label || kit.tool}: rebuilds byte for byte and stays light`;
for (const kit of KITS) {
  test(testName(kit), () => {
    const gen = `tools/${kit.tool}/generate.mjs`;
    const tmp = mkdtempSync(join(tmpdir(), "arena-lib-"));
    try {
      mkdirSync(dirname(join(tmp, gen)), { recursive: true });
      copyFileSync(join(root, gen), join(tmp, gen));
      if (['planet-sky', 'planet-sky-night', 'hold-plates'].includes(kit.tool)) {
        const helper = 'tools/stock-textures/resize-png.mjs';
        mkdirSync(dirname(join(tmp, helper)), { recursive: true });
        copyFileSync(join(root, helper), join(tmp, helper));
      }
      if (kit.tool === "oni-asteroids") {
        const helper="tools/oni-asteroids/restore-t34.mjs",archive="art/T34-oni-crystal-crabs.zip";
        copyFileSync(join(root,helper),join(tmp,helper));
        mkdirSync(dirname(join(tmp,archive)),{recursive:true});
        copyFileSync(join(root,archive),join(tmp,archive));
      }
      if (kit.tool === "ship-lod") {
        for (const helper of ["mik-sweep.mjs","reference-render.mjs"]) {
          const f = `tools/ship-lod/${helper}`;
          copyFileSync(join(root,f),join(tmp,f));
        }
      }
      for (const args of kit.runs || [[tmp]]) {
        const started = Date.now();
        console.log(`[asset rebuild] start ${kit.label || kit.tool}`);
        execFileSync(process.execPath, [join(tmp, gen), ...args], { cwd: dirname(join(tmp, gen)), stdio: "pipe",
          env: kit.sources ? { ...process.env, SHIP_LOD_SOURCE_DIR: root } : process.env });
        console.log(`[asset rebuild] done ${kit.label || kit.tool}: ${Date.now()-started} ms`);
      }
      for (const p of [...kit.paths,...(kit.archivePaths||[])]) {
        const committed = walk(root, p).sort();
        const built = walk(tmp, p).sort();
        assert.ok(committed.length > 0, `${p} is committed`);
        assert.deepEqual(committed, built, `${p}: the generator builds the same file list`);
        for (const f of committed) {
          const buf = readFileSync(join(root, f));
          // Not deepEqual: its diff of two large buffers eats the memory of the CI runner and hides the file name.
          assert.ok(readFileSync(join(tmp, f)).equals(buf), `${f} matches its generator`);
          assert.ok(buf.length <= 300 * 1024, `${f}: ${buf.length} bytes`);
          if (f.endsWith(".png")) {
            const side = Math.max(buf.readUInt32BE(16), buf.readUInt32BE(20));
            assert.ok(side <= 1024, `${f}: ${side} px`);
          }
          if (f.endsWith(".glb")) {
            const t = glbTriangles(buf);
            assert.ok(t <= (kit.maxTriangles || 2500), `${f}: ${t} triangles`);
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
  const workflow = readFileSync(join(root,".github/workflows/minisim-regression.yml"),"utf8");
  const patterns = [...workflow.matchAll(/file: scripts\/arena-library-kits\.test\.mjs\s*\n\s*pattern: ("[^"\n]+")/g)].map(m=>new RegExp(JSON.parse(m[1])));
  for(const name of [...KITS.map(testName),"Arena library kits own every committed file under their folders"]){
    assert.equal(patterns.filter(p=>p.test(name)).length,1,`${name}: assigned to exactly one CI shard`);
  }
  assert.ok(owned.length >= 180, `${owned.length} files`);
  assert.ok(owned.every((f) => relative(root, join(root, f)).startsWith("mini-sim")), "assets live under mini-sim/");
});
