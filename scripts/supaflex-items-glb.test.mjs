// SupaFlex item models from Dr Arena (rock, exit, chip, diskette, pill, button).
// The committed GLBs must be exactly what tools/supaflex/generate-items.mjs builds, and stay in budget.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const library = join(root, "mini-sim/first-planet/mesh/library/supaflex");
const names = ["rock", "exit", "chip", "diskette", "pill", "button"].map((n) => `supaflex_item_${n}.glb`);

function triangles(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, "glTF magic");
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
  let n = 0;
  for (const mesh of json.meshes) for (const p of mesh.primitives) n += json.accessors[p.indices].count / 3;
  return n;
}

test("the generator rebuilds the committed item GLBs byte for byte", () => {
  const out = mkdtempSync(join(tmpdir(), "supaflex-items-"));
  try {
    execFileSync(process.execPath, [join(root, "tools/supaflex/generate-items.mjs"), out], { stdio: "pipe" });
    for (const name of names) {
      assert.ok(readdirSync(out).includes(name), `${name} generated`);
      assert.deepEqual(readFileSync(join(out, name)), readFileSync(join(library, name)), `${name} matches the generator`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("each item stays within 1500 triangles and 100 KiB", () => {
  for (const name of names) {
    const buf = readFileSync(join(library, name));
    assert.ok(buf.length <= 100 * 1024, `${name}: ${buf.length} bytes`);
    assert.ok(triangles(buf) <= 1500, `${name}: ${triangles(buf)} triangles`);
  }
});

test("the six item GLBs are consumed by existing cell meshes and exit states remain separate", () => {
  const src = readFileSync(join(root, "mini-sim/first-planet/src/game/supaflex/view.ts"), "utf8");
  assert.match(src, /const ITEM_FILES = \["rock", "chip", "exit", "pill", "diskette", "button"\]/);
  assert.match(src, /libraryUrl\("supaflex\/supaflex_item_" \+ file \+ "\.glb"\)/);
  assert.match(src, /mesh\.geometry = item\.geometry/);
  assert.match(src, /itemExtraTriangles \+ extra <= ITEM_EXTRA_TRIANGLE_BUDGET/);
  assert.match(src, /hidden\.parent\.remove\(hidden\)/);
  const exit = readFileSync(join(library, "supaflex_item_exit.glb"));
  const json = JSON.parse(exit.toString("utf8", 20, 20 + exit.readUInt32LE(12)));
  assert.ok(json.nodes.some(n => n.name === "closed_state"));
  assert.ok(json.nodes.some(n => n.name === "open_state"));
  for (const name of names) {
    const bytes = readFileSync(join(library,name));
    const gltf = JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
    assert.equal(gltf.images?.length || 0, 0, name);
  }
  const selector = src.slice(src.indexOf("export function stockItemKey("),src.indexOf("const ITEM_WIDTH:"));
  const executable = selector.replace("export function","function").replace("cell: string, exitOpen: boolean): ItemKey | null","cell, exitOpen)");
  const pick = Function(executable + "; return stockItemKey")();
  for(const [cell, expected] of [["o","rock"],["*","chip"],["p","pill"],["f","diskette"],["_","button"]]) assert.equal(pick(cell,false),expected);
  assert.equal(pick("E",false),"exitShut"); assert.equal(pick("E",true),"exitOpen");
  for(const cell of ["G","D","O","#","."," "]) assert.equal(pick(cell,true),null);
});
