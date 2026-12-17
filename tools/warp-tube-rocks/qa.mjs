#!/usr/bin/env node
/**
 * T-37 acceptance check for the stones of the Warp tube.
 *
 * Checks every stone in mini-sim/assets/mesh/warp_tube_rocks/ against the
 * terms of the task:
 *   - at most 240 triangles and at most 20 KiB per stone;
 *   - the centre of the stone in (0, 0, 0);
 *   - not one face inside out (the normal of every face points away from the
 *     middle of the stone);
 *   - the size of a stone between 0.4 m and 2.5 m;
 *   - the two ice shards carry a light emissive;
 *   - the stone is a single primitive per material.
 *
 * Pure Node.js built-ins; deterministic, no network, no packages.
 * Usage: node tools/warp-tube-rocks/qa.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'mini-sim/assets/mesh/warp_tube_rocks');

const TRIANGLE_LIMIT = 240;
const BYTE_LIMIT = 20 * 1024;
const SIZE_MIN = 0.4;
const SIZE_MAX = 2.5;

let failures = 0;
let checks = 0;
function check(ok, label, detail) {
  checks++;
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${detail ? '  -  ' + detail : ''}`);
}

/* --------------------------------------------------------------- the GLB -- */
function readGLB(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  const version = buf.readUInt32LE(4);
  const total = buf.readUInt32LE(8);
  if (total !== buf.length) throw new Error(`${file}: the header says ${total} B, the file is ${buf.length} B`);
  let off = 12, doc = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const chunk = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) doc = JSON.parse(chunk.toString('utf8'));
    if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  return { doc, bin, bytes: buf };
}

function accessorData(g, index) {
  const a = g.doc.accessors[index];
  const v = g.doc.bufferViews[a.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const size = a.componentType === 5121 ? 1 : a.componentType === 5122 || a.componentType === 5123 ? 2 : 4;
  const read = (buf, o) =>
    a.componentType === 5121 ? buf.readUInt8(o)
      : a.componentType === 5123 ? buf.readUInt16LE(o)
        : a.componentType === 5122 ? buf.readInt16LE(o)
          : buf.readFloatLE(o);
  const out = [];
  for (let i = 0; i < a.count * comps; i++) {
    const o = v.byteOffset + i * size;
    let x = read(g.bin, o);
    if (a.normalized) x = a.componentType === 5121 ? x / 255 : Math.max(x / 32767, -1);
    out.push(x);
  }
  return out;
}

/* ----------------------------------------------------------------- checks -- */
const manifestPath = path.join(OUT, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.log('FAIL  the manifest is missing - run node tools/warp-tube-rocks/generate.mjs first');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
check(manifest.files.length === 8, 'eight stones in the manifest', `${manifest.files.length}`);

const kinds = manifest.files.map((f) => f.kind);
const rocks = kinds.filter((k) => k !== 'ice');
const ice = kinds.filter((k) => k === 'ice');
check(rocks.length === 6, 'six broken pieces', `${rocks.length}`);
check(ice.length === 2, 'two ice shards', `${ice.length}`);
check(new Set(kinds).size >= 4, 'the stones have different kinds of shape', [...new Set(kinds)].join(', '));

const table = [];
for (const entry of manifest.files) {
  const file = path.join(ROOT, 'mini-sim/assets/mesh', entry.file);
  const name = path.basename(entry.file);
  if (!fs.existsSync(file)) { check(false, `${name}: the file is missing`); continue; }
  const g = readGLB(file);
  const sha = crypto.createHash('sha256').update(g.bytes).digest('hex');
  let tris = 0, inverted = 0, degenerate = 0, mats = new Set(), prims = 0;
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const positions = [];
  for (const mesh of g.doc.meshes) {
    for (const prim of mesh.primitives) {
      prims++;
      mats.add(g.doc.materials[prim.material].name);
      const pos = accessorData(g, prim.attributes.POSITION);
      const idx = accessorData(g, prim.indices);
      for (let i = 0; i < idx.length; i += 3) {
        const v = [0, 1, 2].map((k) => [pos[idx[i] * 3 + k], pos[idx[i + 1] * 3 + k], pos[idx[i + 2] * 3 + k]]);
        tris++;
        const e1 = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
        const e2 = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
        const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        if (l < 1e-9) { degenerate++; continue; }
        /* the outward direction is away from the middle of the stone */
        const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3);
        if ((n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) / l < -1e-6) inverted++;
      }
      for (let i = 0; i < pos.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], pos[i + k]);
          max[k] = Math.max(max[k], pos[i + k]);
        }
      }
      positions.push(pos);
    }
  }
  const centre = [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
  const size = [0, 1, 2].map((k) => max[k] - min[k]);
  const longest = Math.max(...size);
  const bytes = fs.statSync(file).size;

  check(tris === entry.triangles, `${name}: the triangle count matches the manifest`, `${tris}`);
  check(tris <= TRIANGLE_LIMIT, `${name}: at most ${TRIANGLE_LIMIT} triangles`, `${tris}`);
  check(bytes <= BYTE_LIMIT, `${name}: at most ${BYTE_LIMIT} B`, `${bytes}`);
  check(sha === entry.sha256, `${name}: the SHA-256 matches the manifest`);
  check(Math.abs(centre[0]) < 1e-6 && Math.abs(centre[1]) < 1e-6 && Math.abs(centre[2]) < 1e-6,
    `${name}: the centre is (0, 0, 0)`, centre.map((q) => q.toFixed(6)).join(', '));
  check(inverted === 0, `${name}: not one face inside out`, `${inverted} inverted`);
  check(degenerate === 0, `${name}: not one face without area`, `${degenerate} degenerate`);
  check(longest >= SIZE_MIN && longest <= SIZE_MAX,
    `${name}: the size is between ${SIZE_MIN} m and ${SIZE_MAX} m`, `${longest.toFixed(3)} m`);
  check(prims === mats.size, `${name}: the meshes are merged by material`, `${prims} primitive(s), ${mats.size} material(s)`);
  if (entry.kind === 'ice') {
    const emi = g.doc.materials.find((mm) => mm.emissiveFactor);
    check(!!emi, `${name}: the ice carries a light emissive`);
  }
  /* the paint must be in COLOR_0 */
  for (const mesh of g.doc.meshes) {
    for (const prim of mesh.primitives) {
      check(prim.attributes.COLOR_0 !== undefined, `${name}: the paint is in COLOR_0`);
      break;
    }
    break;
  }
  table.push({ name, tris, bytes, sha, size, longest, mats: [...mats].join('+') });
}

/* the manifest has to tell the same story as the files */
check(manifest.totals.files === manifest.files.length, 'the manifest counts its files');
check(manifest.totals.triangles === table.reduce((s, r) => s + r.tris, 0), 'the manifest counts its triangles');

/* ----------------------------------------------------------------- report -- */
console.log('\n| file | triangles | bytes | sha256 |');
console.log('| --- | ---: | ---: | --- |');
for (const r of table) console.log(`| ${r.name} | ${r.tris} | ${r.bytes} | ${r.sha} |`);

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log('T-37 acceptance passed');
