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
