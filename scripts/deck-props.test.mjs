import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB = path.join(ROOT, "mini-sim/first-planet/mesh/library/deck_props");

/** The limits of the task, as the owner wrote them on 13.12. */
const PORTABLE_TRIANGLES = 400;
const KIT_BYTES = 600 * 1024;

const manifest = JSON.parse(readFileSync(path.join(LIB, "manifest.json"), "utf8"));

function readGLB(file) {
  const data = readFileSync(file);
  assert.equal(data.toString("ascii", 0, 4), "glTF", `${file} is not a GLB`);
  assert.equal(data.readUInt32LE(4), 2, `${file} is not glTF 2.0`);
  const jsonLength = data.readUInt32LE(12);
  const jsonType = data.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, `${file} has no JSON chunk`);
  const doc = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
  let blob = Buffer.alloc(0);
  const binOffset = 20 + jsonLength;
  if (binOffset + 8 <= data.length) {
    const binLength = data.readUInt32LE(binOffset);
    const binType = data.readUInt32LE(binOffset + 4);
    if (binType === 0x004e4942) blob = data.subarray(binOffset + 8, binOffset + 8 + binLength);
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

function triangles(doc, blob) {
  const out = [];
  for (const node of doc.nodes) {
    const mesh = doc.meshes[node.mesh];
    for (const primitive of mesh.primitives) {
      assert.equal(primitive.mode, 4, `${node.name}: the kit is triangles only`);
      const P = readAccessor(doc, blob, primitive.attributes.POSITION);
      const N = readAccessor(doc, blob, primitive.attributes.NORMAL);
      const K = readAccessor(doc, blob, primitive.attributes.COLOR_0);
      const I = readAccessor(doc, blob, primitive.indices);
      const material = doc.materials[primitive.material];
      for (let i = 0; i + 2 < I.values.length; i += 3) {
        const tri = [I.values[i], I.values[i + 1], I.values[i + 2]];
        const points = tri.map((v) => [P.values[v * 3], P.values[v * 3 + 1], P.values[v * 3 + 2]]);
        const normals = tri.map((v) => [N.values[v * 3], N.values[v * 3 + 1], N.values[v * 3 + 2]]);
        const colors = tri.map((v) => [K.values[v * 4], K.values[v * 4 + 1], K.values[v * 4 + 2], K.values[v * 4 + 3]]);
        out.push({ node: node.name, points, normals, colors, material: material.name, materialSpec: material });
      }
    }
  }
  return out;
}

test("the kit holds 23 props, and every file of the manifest is on disk", () => {
  assert.equal(manifest.files.length, 23);
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    assert.ok(existsSync(file), `${entry.file} is missing`);
  }
});

test("every prop is a valid GLB with triangles, normals and vertex colours", () => {
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    const { doc, blob } = readGLB(file);
    assert.equal(doc.asset.version, "2.0");
    assert.ok(doc.meshes.length >= 1, `${entry.model} has no mesh`);
    for (const mesh of doc.meshes) {
      for (const primitive of mesh.primitives) {
        assert.ok(primitive.attributes.POSITION !== undefined, `${entry.model} has no positions`);
        assert.ok(primitive.attributes.NORMAL !== undefined, `${entry.model} has no normals`);
        assert.ok(primitive.attributes.COLOR_0 !== undefined, `${entry.model} has no vertex colours`);
        const indices = readAccessor(doc, blob, primitive.indices);
        assert.equal(indices.values.length % 3, 0, `${entry.model}: the index buffer is not triangles`);
        assert.ok(primitive.material !== undefined, `${entry.model} has no material`);
      }
    }
    /* no atlas, no texture: the paint lives in COLOR_0 */
    assert.equal(doc.textures, undefined, `${entry.model} must not carry a texture`);
    assert.equal(doc.images, undefined, `${entry.model} must not carry an image`);
    assert.equal(doc.samplers, undefined, `${entry.model} must not carry a sampler`);
  }
});

test("the triangle count of the manifest is the real one", () => {
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    const { doc, blob } = readGLB(file);
    const tris = triangles(doc, blob);
    assert.equal(tris.length, entry.triangles, `${entry.model}: ${tris.length} triangles, manifest says ${entry.triangles}`);
  }
});

test("a carryable prop stays under 400 triangles and fits into the arms of the Crew", () => {
  const portable = manifest.files.filter((entry) => entry.carryable);
  assert.equal(portable.length, 7, "the task asks for seven carryable props");
  for (const entry of portable) {
    assert.ok(entry.triangles <= PORTABLE_TRIANGLES,
      `${entry.model} has ${entry.triangles} triangles, a carryable prop may cost ${PORTABLE_TRIANGLES}`);
    const longest = Math.max(...entry.size);
    assert.ok(longest <= 1.05, `${entry.model} is ${longest.toFixed(2)} m long, too big to carry`);
    assert.ok(entry.size[1] <= 0.95, `${entry.model} is ${entry.size[1].toFixed(2)} m tall, too big to carry`);
  }
});

test("the whole kit stays under 600 KB", () => {
  let bytes = 0;
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    bytes += readFileSync(file).length;
  }
  assert.equal(bytes, manifest.totals.bytes);
  assert.ok(bytes <= KIT_BYTES, `the kit is ${bytes} B, the limit is ${KIT_BYTES} B`);
});

test("the pivot of every prop stands on the floor", () => {
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    const { doc, blob } = readGLB(file);
    const tris = triangles(doc, blob);
    let minY = Infinity, maxY = -Infinity;
    for (const tri of tris) for (const point of tri.points) {
      minY = Math.min(minY, point[1]);
      maxY = Math.max(maxY, point[1]);
    }
    assert.ok(minY >= -1e-6, `${entry.model} sinks to y = ${minY.toFixed(5)}`);
    assert.ok(minY <= 1e-6, `${entry.model} does not touch the floor (min y ${minY.toFixed(5)})`);
    assert.ok(maxY > 0.05, `${entry.model} is flat on the floor`);
    for (const node of doc.nodes) {
      assert.equal(node.translation, undefined, `${entry.model} must not move the node off the floor`);
      assert.equal(node.matrix, undefined, `${entry.model} must not rotate the node off the floor`);
    }
  }
});

test("no face is inside out and no number is broken", () => {
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    const { doc, blob } = readGLB(file);
    for (const tri of triangles(doc, blob)) {
      const [a, b, c] = tri.points;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const length = Math.hypot(...face);
      assert.ok(length > 1e-9, `${entry.model}: a face with no area`);
      const stored = tri.normals[0];
      const dot = (face[0] * stored[0] + face[1] * stored[1] + face[2] * stored[2]) / length;
      assert.ok(dot > 0.9, `${entry.model}: the normal does not follow the winding (${dot.toFixed(3)})`);
      for (const point of tri.points) for (const value of point) {
        assert.ok(Number.isFinite(value), `${entry.model}: a broken coordinate`);
      }
      for (const color of tri.colors) for (const value of color) {
        assert.ok(Number.isFinite(value) && value >= 0 && value <= 1, `${entry.model}: a broken colour`);
      }
    }
  }
});

test("the front of the props is +Z", () => {
  for (const entry of manifest.files) {
    assert.equal(entry.forward, "+Z", `${entry.model} has no forward`);
    assert.equal(entry.pivot, "floor", `${entry.model} has no floor pivot`);
  }
  /* the props with a readable front: the feature has to sit on the +Z side */
  const fronts = [
    ["helm_console", "cloth", -1],   /* the seat is behind the wheel */
    ["turret_post", "gunmetal", 1],  /* the barrels point forward */
    ["monitor_console", "glowTeal", 1],
    ["radar", "glowRed", 1],
    ["workbench", "steelDull", -1]   /* the tool board stands at the back */
  ];
  for (const [model, material, sign] of fronts) {
    const entry = manifest.files.find((f) => f.model === model);
    assert.ok(entry, `${model} is not in the kit`);
    const { doc, blob } = readGLB(path.join(LIB, path.basename(entry.file)));
    const tris = triangles(doc, blob).filter((t) => t.material === material);
    assert.ok(tris.length > 0, `${model} has no ${material} part`);
    const z = tris.flatMap((t) => t.points.map((p) => p[2]));
    const centre = z.reduce((s, v) => s + v, 0) / z.length;
    assert.ok(Math.sign(centre) === sign || Math.abs(centre) < 0.02,
      `${model}: the ${material} part sits at z = ${centre.toFixed(3)}`);
  }
});

test("the manifest and the files agree", () => {
  for (const entry of manifest.files) {
    const file = path.join(LIB, path.basename(entry.file));
    const bytes = readFileSync(file);
    assert.equal(bytes.length, entry.bytes, `${entry.model}: the size does not match`);
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), entry.sha256, `${entry.model}: the hash does not match`);
  }
});

test("the props are painted in the palette of the references", () => {
  const used = new Set();
  for (const entry of manifest.files) {
    const { doc, blob } = readGLB(path.join(LIB, path.basename(entry.file)));
    for (const tri of triangles(doc, blob)) used.add(tri.material);
  }
  for (const name of ["steel", "steelDull", "paint", "wood", "cloth", "leaf", "stone", "glowTeal", "glowOrange"])
    assert.ok(used.has(name), `the kit never uses ${name}`);
  const { doc } = readGLB(path.join(LIB, "reactor_crystal.glb"));
  const glow = doc.materials.find((m) => m.name === "glowOrange");
  assert.ok(glow.emissiveFactor[0] > 0.5, "the reactor crystal has to glow");
  const { doc: monitor } = readGLB(path.join(LIB, "monitor_console.glb"));
  const teal = monitor.materials.find((m) => m.name === "glowTeal");
  assert.ok(teal.emissiveFactor[2] > 0.5, "the instruments have to glow teal");
});
