// Dr Arena's model kits (09.12.2026): the committed files must be exactly what their generators build.
// Each generator is copied into a temporary tree with the repository layout, so it writes there and not here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

function glbStats(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, "glTF magic");
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
  let triangles = 0;
  for (const mesh of json.meshes) for (const p of mesh.primitives) triangles += json.accessors[p.indices].count / 3;
  return { triangles, materials: (json.materials || []).length, json };
}

function rebuild(generators, args = []) {
  const tmp = mkdtempSync(join(tmpdir(), "arena-kit-"));
  for (const g of generators) {
    mkdirSync(dirname(join(tmp, g)), { recursive: true });
    copyFileSync(join(root, g), join(tmp, g));
  }
  for (const g of generators) execFileSync(process.execPath, [join(tmp, g), ...args], { cwd: tmp, stdio: "pipe" });
  return tmp;
}

function sameFiles(tmp, dir, filter) {
  const names = readdirSync(join(root, dir)).filter(filter);
  assert.ok(names.length > 0, `${dir} has files`);
  for (const name of names) {
    assert.deepEqual(readFileSync(join(tmp, dir, name)), readFileSync(join(root, dir, name)), `${dir}/${name} matches its generator`);
  }
  return names;
}

test("Tower platforms: 18 GLBs rebuild byte for byte, flat top at y = 0.23 and small", () => {
  const tmp = rebuild(["tools/tower-platforms/generate.mjs"]);
  try {
    const dir = "mini-sim/tower/assets/mesh/platforms";
    const names = sameFiles(tmp, dir, (n) => n.endsWith(".glb"));
    assert.equal(names.length, 18);
    for (const name of names) {
      const { triangles, json } = glbStats(readFileSync(join(root, dir, name)));
      assert.ok(triangles <= 500, `${name}: ${triangles} triangles`);
      let top = -Infinity;
      for (const mesh of json.meshes) for (const p of mesh.primitives) top = Math.max(top, json.accessors[p.attributes.POSITION].max[1]);
      assert.ok(Math.abs(top - 0.23) < 1e-4, `${name}: top ${top}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("Tower wall modules rebuild byte for byte and stay under 400 triangles", () => {
  const tmp = rebuild(["tools/tower-wall/generate.mjs"]);
  try {
    const dir = "mini-sim/tower/assets/mesh/wall";
    for (const name of sameFiles(tmp, dir, (n) => n.endsWith(".glb") || n === "manifest.json")) {
      if (name.endsWith(".glb")) assert.ok(glbStats(readFileSync(join(root, dir, name))).triangles <= 400, name);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("B-boy room and its planet themes rebuild byte for byte; the room fits the IDEA-075 budget", () => {
  const tmp = rebuild(["tools/bboy-hall/generate.mjs", "tools/bboy-hall/textures.mjs"]);
  try {
    const dir = "mini-sim/first-planet/mesh/library/bboy_hall";
    sameFiles(tmp, dir, (n) => n.endsWith(".glb"));
    sameFiles(tmp, `${dir}/themes`, (n) => n.endsWith(".json"));
    for (const theme of readdirSync(join(root, dir, "themes")).filter((n) => !n.includes("."))) sameFiles(tmp, `${dir}/themes/${theme}`, () => true);
    // island/bboy/room.ts drops the model above 15000 triangles or 8 materials.
    const { triangles, materials } = glbStats(readFileSync(join(root, dir, "bboy_room.glb")));
    assert.ok(triangles <= 15000 && materials <= 8, `room: ${triangles} triangles, ${materials} materials`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("SupaFlex v2 mobs and floor tiles rebuild byte for byte", () => {
  const tmp = rebuild(["tools/supaflex/generate-tiles.mjs"]);
  const out = mkdtempSync(join(tmpdir(), "supaflex-v2-"));
  try {
    sameFiles(tmp, "mini-sim/first-planet/mesh/library/supaflex/tiles", () => true);
    execFileSync(process.execPath, [join(root, "tools/supaflex/generate-mobs-v2.mjs"), out], { stdio: "pipe" });
    const dir = "mini-sim/first-planet/mesh/library/supaflex/mobs-v2";
    for (const name of readdirSync(join(root, dir))) {
      assert.deepEqual(readFileSync(join(out, name)), readFileSync(join(root, dir, name)), `${dir}/${name} matches its generator`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("SupaFlex uses all six 128px stock floor maps without new board meshes", async () => {
  const {inflateSync}=await import("node:zlib");
  const src=readFileSync(join(root,"mini-sim/first-planet/src/game/supaflex/view.ts"),"utf8");
  for(const name of ["grass","blue_glass","gray_masonry","ice_cracks","cracked_stone","riveted_metal"]){
    const b=readFileSync(join(root,"mini-sim/first-planet/mesh/library/supaflex/tiles/supaflex_tile_"+name+".png"));
    assert.equal(b.readUInt32BE(16),128); assert.equal(b.readUInt32BE(20),128);
    assert.ok(b.length<40*1024); assert.ok(src.includes('"'+name+'"'));
    const compressed=[];
    for(let offset=8;offset<b.length;){const n=b.readUInt32BE(offset);if(b.toString("ascii",offset+4,offset+8)==="IDAT")compressed.push(b.subarray(offset+8,offset+8+n));offset+=n+12;}
    const raw=inflateSync(Buffer.concat(compressed)),stride=513;
    assert.equal(raw.length,128*stride);
    for(let y=0;y<128;y++){assert.equal(raw[y*stride],0);assert.deepEqual(raw.subarray(y*stride+1,y*stride+5),raw.subarray(y*stride+509,y*stride+513));}
    assert.deepEqual(raw.subarray(1,stride),raw.subarray(127*stride+1,128*stride));
  }
  assert.match(src,/mat\.map = replacement/);assert.match(src,/mat\.emissiveMap = replacement/);
  assert.match(src,/g\.drawImage\(surface,0,0,64,64\)/);
});
