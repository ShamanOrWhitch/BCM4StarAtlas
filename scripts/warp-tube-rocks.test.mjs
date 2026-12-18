import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB = path.join(ROOT, "mini-sim/assets/mesh/warp_tube_rocks");
const GENERATOR = path.join(ROOT, "tools/warp-tube-rocks/generate.mjs");

/** The limits of the task, as the owner wrote them. */
const TRIANGLES = 240;
const BYTES = 20 * 1024;
const SIZE_MIN = 0.4;
const SIZE_MAX = 2.5;

const manifest = JSON.parse(readFileSync(path.join(LIB, "manifest.json"), "utf8"));

function readGLB(file) {
  const data = readFileSync(file);
  assert.equal(data.toString("ascii", 0, 4), "glTF", `${file} is not a GLB`);
  assert.equal(data.readUInt32LE(4), 2, `${file} is not glTF 2.0`);
  const jsonLength = data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(16), 0x4e4f534a, `${file} has no JSON chunk`);
  const doc = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
  let blob = Buffer.alloc(0);
  const binOffset = 20 + jsonLength;
  if (binOffset + 8 <= data.length) {
    const binLength = data.readUInt32LE(binOffset);
    if (data.readUInt32LE(binOffset + 4) === 0x004e4942)
      blob = data.subarray(binOffset + 8, binOffset + 8 + binLength);
  }
  return { doc, blob, bytes: data.length };
}

const COMPONENTS = { 5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f" };
const COMPONENT_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function readAccessor(doc, blob, index) {
  const accessor = doc.accessors[index];
  const view = doc.bufferViews[accessor.bufferView];
  const fmt = COMPONENTS[accessor.componentType];
  const size = COMPONENT_SIZE[accessor.componentType];
  const count = accessor.count * TYPE_COUNT[accessor.type];
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const values = new Array(count);
  for (let i = 0; i < count; i++) {
    let value;
    if (accessor.componentType === 5126) value = blob.readFloatLE(start + i * 4);
    else if (accessor.componentType === 5123) value = blob.readUInt16LE(start + i * 2);
    else if (accessor.componentType === 5122) value = blob.readInt16LE(start + i * 2);
    else if (accessor.componentType === 5121) value = blob.readUInt8(start + i);
    else if (accessor.componentType === 5125) value = blob.readUInt32LE(start + i * 4);
    else value = blob.readInt8(start + i);
    if (accessor.normalized) {
      if (accessor.componentType === 5121) value /= 255;
      if (accessor.componentType === 5122) value /= 32767;
    }
    values[i] = value;
  }
  return { values, type: accessor.type, componentType: accessor.componentType };
}

/** Every triangle of a model: positions, colours and the material of the primitive. */
function triangles(doc, blob) {
  const out = [];
  for (const node of doc.nodes || []) {
    const mesh = doc.meshes[node.mesh];
    for (const prim of mesh.primitives) {
      const P = readAccessor(doc, blob, prim.attributes.POSITION).values;
      const K = readAccessor(doc, blob, prim.attributes.COLOR_0).values;
      const idx = readAccessor(doc, blob, prim.indices).values;
      for (let i = 0; i < idx.length; i += 3) {
        const v = [
          [0, 1, 2].map((k) => P[idx[i] * 3 + k]),
          [0, 1, 2].map((k) => P[idx[i + 1] * 3 + k]),
          [0, 1, 2].map((k) => P[idx[i + 2] * 3 + k])
        ];
        const c = [
          [0, 1, 2].map((k) => K[idx[i] * 4 + k]),
          [0, 1, 2].map((k) => K[idx[i + 1] * 4 + k]),
          [0, 1, 2].map((k) => K[idx[i + 2] * 4 + k])
        ];
        out.push({ v, c, material: doc.materials[prim.material].name });
      }
    }
  }
  return out;
}

const sha = (file) => crypto.createHash("sha256").update(readFileSync(file)).digest("hex");

test("the eight stones are there", () => {
  assert.equal(manifest.files.length, 8, "the owner asked for six broken pieces and two ice shards");
  const kinds = manifest.files.map((f) => f.kind);
  assert.equal(kinds.filter((k) => k === "ice").length, 2, "two ice shards");
  assert.equal(kinds.filter((k) => k !== "ice").length, 6, "six broken pieces");
  assert.ok(new Set(kinds).size >= 4, "the stones are of different kinds of shape");
});

test("every stone stays inside the limits of the task", () => {
  for (const entry of manifest.files) {
    const file = path.join(ROOT, "mini-sim/assets/mesh", entry.file);
    assert.ok(existsSync(file), `${entry.file} is missing`);
    assert.ok(entry.triangles <= TRIANGLES, `${entry.model}: ${entry.triangles} triangles`);
    assert.ok(entry.bytes <= BYTES, `${entry.model}: ${entry.bytes} B`);
    assert.ok(entry.longest >= SIZE_MIN && entry.longest <= SIZE_MAX,
      `${entry.model}: the longest side is ${entry.longest} m`);
    assert.equal(sha(file), entry.sha256, `${entry.model}: the file changed behind the manifest`);
  }
});

test("the middle of every stone is (0, 0, 0)", () => {
  for (const entry of manifest.files) {
    const file = path.join(ROOT, "mini-sim/assets/mesh", entry.file);
    const { doc, blob } = readGLB(file);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const t of triangles(doc, blob)) {
      for (const v of t.v) for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], v[k]);
        max[k] = Math.max(max[k], v[k]);
      }
    }
    for (let k = 0; k < 3; k++) {
      const centre = (min[k] + max[k]) / 2;
      assert.ok(Math.abs(centre) < 1e-6, `${entry.model}: the centre is ${centre} on axis ${k}`);
    }
  }
});

test("not one face is inside out", () => {
  for (const entry of manifest.files) {
    const file = path.join(ROOT, "mini-sim/assets/mesh", entry.file);
    const { doc, blob } = readGLB(file);
    let inverted = 0, degenerate = 0;
    for (const t of triangles(doc, blob)) {
      const [a, b, c] = t.v;
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(n[0], n[1], n[2]);
      if (l < 1e-9) { degenerate++; continue; }
      const centre = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
      if ((n[0] * centre[0] + n[1] * centre[1] + n[2] * centre[2]) / l < -1e-6) inverted++;
    }
    assert.equal(degenerate, 0, `${entry.model}: ${degenerate} faces without area`);
    assert.equal(inverted, 0, `${entry.model}: ${inverted} faces inside out`);
  }
});

test("the paint of the stones is the paint of the ONI asteroids", () => {
  /* the palette is read out of the accepted asteroids of the raw tree */
  const oni = path.join(ROOT, "mini-sim/assets/mesh/oni_asteroids");
  const palette = new Set();
  for (const name of readdirSync(oni)) {
    if (!name.endsWith(".glb")) continue;
    const { doc, blob } = readGLB(path.join(oni, name));
    for (const node of doc.nodes || []) {
      for (const prim of doc.meshes[node.mesh].primitives) {
        if (prim.attributes.COLOR_0 == null) continue; // the newer asteroids may paint from a map instead
        const K = readAccessor(doc, blob, prim.attributes.COLOR_0).values;
        for (let i = 0; i < K.length; i += 4)
          palette.add([K[i], K[i + 1], K[i + 2]].map((q) => Math.round(q * 255)).join(","));
      }
    }
  }
  assert.ok(palette.size > 8, "the asteroids carry a palette");
  for (const entry of manifest.files) {
    const file = path.join(ROOT, "mini-sim/assets/mesh", entry.file);
    const { doc, blob } = readGLB(file);
    for (const t of triangles(doc, blob)) {
      for (const c of t.c) {
        const key = c.map((q) => Math.round(Math.min(1, Math.max(0, q)) * 255)).join(",");
        assert.ok(palette.has(key), `${entry.model}: the colour ${key} is not in the ONI palette`);
      }
    }
  }
});

test("the ice shards carry a light emissive", () => {
  for (const entry of manifest.files) {
    if (entry.kind !== "ice") continue;
    const file = path.join(ROOT, "mini-sim/assets/mesh", entry.file);
    const { doc } = readGLB(file);
    const emissive = doc.materials.find((m) => m.emissiveFactor);
    assert.ok(emissive, `${entry.model}: no emissive`);
    assert.ok(emissive.emissiveFactor.some((q) => q > 0), `${entry.model}: the emissive is dark`);
    assert.ok(emissive.emissiveFactor.every((q) => q <= 0.5), `${entry.model}: the emissive is not light`);
  }
});

test("the stones are merged by material", () => {
  for (const entry of manifest.files) {
    const file = path.join(ROOT, "mini-sim/assets/mesh", entry.file);
    const { doc } = readGLB(file);
    const materials = new Set();
    for (const node of doc.nodes || [])
      for (const prim of doc.meshes[node.mesh].primitives) materials.add(doc.materials[prim.material].name);
    assert.equal(materials.size, 1, `${entry.model}: ${materials.size} materials`);
  }
});

test("the generator is deterministic", () => {
  const before = manifest.files.map((f) => sha(path.join(ROOT, "mini-sim/assets/mesh", f.file)));
  execFileSync(process.execPath, [GENERATOR], { cwd: ROOT, stdio: "ignore" });
  const after = manifest.files.map((f) => sha(path.join(ROOT, "mini-sim/assets/mesh", f.file)));
  assert.deepEqual(after, before, "the second run told another story than the first");
});
