#!/usr/bin/env node
/**
 * T-37 - the stones of the Warp tube (IDEA-012).
 *
 * The owner wrote on 15.11.2026: «в варпе астероидов так и не появилось» - the
 * Warp tube is a separate Canvas corridor with its own twenty-four obstacles,
 * and the asteroid field of the sectors was never projected into it.  This
 * generator gives the tube real bodies: eight low-poly stones that fly through
 * the corridor.
 *
 * Six broken pieces of different shape - chipped, elongated, flat - from 0.4 m
 * to 2.5 m, and two ice shards with a light emissive.  The paint is the paint
 * of the accepted ONI asteroids: the colours are read out of the raw GLB files
 * of mini-sim/assets/mesh/oni_asteroids/ - the grey of the boulders, the shine
 * of the crystals, the warm accents of the mushrooms - so the stones carry
 * exactly the colours of the asteroids.
 *
 * These are flying bodies, not props: the centre of every stone sits in
 * (0, 0, 0), so the game can spin it around its own middle.  Y is up, one
 * unit is one metre.
 *
 * Acceptance of the task:
 *   - at most 240 triangles and at most 20 KB per stone;
 *   - the centre in (0, 0, 0);
 *   - no face inside out;
 *   - a contact sheet and a table of file, triangles, bytes and SHA-256.
 *
 * Pure Node.js built-ins; deterministic, no network, no packages.
 * Usage: node tools/warp-tube-rocks/generate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
/** Where the game will look for the stones. */
const OUT = path.join(ROOT, 'mini-sim/assets/mesh/warp_tube_rocks');
/** The raw asteroids that carry the palette of the stones. */
const ONI = path.join(ROOT, 'mini-sim/assets/mesh/oni_asteroids');

/* --------------------------------------------------------------- materials --
 * The paint sits in COLOR_0, so the material only carries the surface: stone
 * and the light ice of the shards.
 */
const MATS = {
  stone: { metallic: 0.0, roughness: 0.92 },
  ice: { metallic: 0.1, roughness: 0.28, emissive: [0.16, 0.28, 0.4] }
};

/* ------------------------------------------------------------------ maths -- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const TAU = Math.PI * 2;

/** A tiny deterministic generator, so every stone is the same every run. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ----------------------------------------------------------------- palette --
 * The colours of the stones come out of the raw asteroid GLB files.
 */
function parseGLB(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  let doc = null, bin = null, off = 12;
  while (off < buffer.length) {
    const len = buffer.readUInt32LE(off);
    const type = buffer.readUInt32LE(off + 4);
    const chunk = buffer.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) doc = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  return { doc, bin };
}

function accessorValues(doc, bin, index) {
  const a = doc.accessors[index];
  const v = doc.bufferViews[a.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const size = a.componentType === 5121 ? 1 : a.componentType === 5122 || a.componentType === 5123 ? 2 : 4;
  const start = (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Array(a.count * comps);
  for (let i = 0; i < out.length; i++) {
    const o = start + i * size;
    let x;
    if (a.componentType === 5121) x = bin.readUInt8(o);
    else if (a.componentType === 5123) x = bin.readUInt16LE(o);
    else if (a.componentType === 5122) x = bin.readInt16LE(o);
    else x = bin.readFloatLE(o);
    if (a.normalized) x = a.componentType === 5121 ? x / 255 : x / 32767;
    out[i] = x;
  }
  return out;
}

/** Every colour of every asteroid, grouped by the family of the file. */
function readAsteroidColours() {
  const groups = { boulder: new Map(), crystal: new Map(), mushroom: new Map() };
  if (!fs.existsSync(ONI)) return groups;
  for (const name of fs.readdirSync(ONI).sort()) {
    if (!name.endsWith('.glb')) continue;
    const family = name.startsWith('boulder') ? 'boulder'
      : name.startsWith('crystal') ? 'crystal' : 'mushroom';
    const map = groups[family];
    const g = parseGLB(fs.readFileSync(path.join(ONI, name)));
    for (const node of g.doc.nodes || []) {
      for (const prim of g.doc.meshes[node.mesh].primitives) {
        if (prim.attributes.COLOR_0 === undefined) continue;
        const K = accessorValues(g.doc, g.bin, prim.attributes.COLOR_0);
        for (let i = 0; i < K.length; i += 4) {
          const key = [0, 1, 2].map((k) => Math.round(K[i + k] * 255)).join(',');
          map.set(key, (map.get(key) || 0) + 1);
        }
      }
    }
  }
  return groups;
}

/** The palette of the stones, in the byte space of the asteroids. */
function loadPalette() {
  const groups = readAsteroidColours();
  const list = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k.split(',').map(Number));
  const spread = (c) => Math.max(...c) - Math.min(...c);
  const boulders = list(groups.boulder);
  const crystals = list(groups.crystal);
  const mushrooms = list(groups.mushroom);
  const grey = boulders.filter((c) => spread(c) <= 16);
  const warm = boulders.filter((c) => spread(c) > 40 && c[0] > c[2]);
  const cool = crystals.filter((c) => c[2] >= c[0] && c[0] < c[1]);
  const iceBase = crystals.filter((c) => spread(c) <= 16);
  if (!grey.length || !cool.length) {
    /* the raw asteroids are not here: the colours of the accepted asteroids
       as they were measured, so the stones still look the same */
    return {
      stone: [[32, 35, 34], [39, 43, 45], [102, 96, 87], [82, 75, 67], [59, 57, 54], [52, 56, 58]],
      bright: [[102, 96, 87], [82, 75, 67], [59, 57, 54]],
      warm: [[199, 72, 54], [214, 166, 62], [228, 213, 188]],
      ice: [[164, 255, 245], [168, 220, 255], [67, 131, 226], [74, 203, 201]],
      iceBase: [61, 57, 52],
      source: 'fallback'
    };
  }
  return {
    stone: grey.slice(0, 6),
    bright: grey.slice(0, 3),
    warm: (warm.length ? warm : mushrooms.filter((c) => c[0] > c[2])).slice(0, 3),
    ice: cool.slice(0, 4),
    iceBase: (iceBase[0] || grey[grey.length - 1]),
    source: 'mini-sim/assets/mesh/oni_asteroids/'
  };
}

const PAL = loadPalette();

/* ----------------------------------------------------------------- builder -- */
function model(name, meta) {
  return { name, meta: meta || {}, parts: [] };
}
function part(m, name) {
  const p = { name, faces: [] };
  m.parts.push(p);
  return p;
}

/**
 * One flat face.  A face with no area is an error and stops the build.
 */
function face(p, mat, col, verts) {
  const v = verts.map((q) => [q[0], q[1], q[2]]);
  const n = cross(sub(v[1], v[0]), sub(v[2], v[0]));
  if (len(n) < 1e-9) throw new Error(`${p.name}: degenerate face`);
  p.faces.push({ mat, col, verts: v });
}
function tri(p, mat, col, a, b, c) {
  face(p, mat, col, [a, b, c]);
}

/* ---------------------------------------------------------------- the rock --
 * The stone is built as a convex body and is only ever cut, never dented:
 * a knocked-off corner becomes a flat break, the way a real stone breaks.
 * A body that is cut but never dented keeps every face pointing outwards.
 */

/** The icosahedron, subdivided once: 42 points, 80 faces. */
function icosphere() {
  const golden = (1 + Math.sqrt(5)) / 2;
  const verts = [
    [-1, golden, 0], [1, golden, 0], [-1, -golden, 0], [1, -golden, 0],
    [0, -1, golden], [0, 1, golden], [0, -1, -golden], [0, 1, -golden],
    [golden, 0, -1], [golden, 0, 1], [-golden, 0, -1], [-golden, 0, 1]
  ].map(norm);
  const faces = [];
  const mid = new Map();
  const midpoint = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (mid.has(key)) return mid.get(key);
    const va = verts[a], vb = verts[b];
    verts.push(norm([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
    mid.set(key, verts.length - 1);
    return verts.length - 1;
  };
  const ico = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];
  for (const [a, b, c] of ico) {
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    faces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  return { verts, faces };
}

/**
 * Cut a corner off the body with a plane: everything beyond the plane goes,
 * the fresh break becomes a flat facet.  The result is closed and convex, so
 * no face of it can end up inside out.
 */
function clipByPlane(verts, faces, dir, dist) {
  const EPS = 1e-7;
  const keep = [];
  const seen = new Map();
  const addVertex = (p) => {
    const key = p.map((q) => q.toFixed(5)).join(',');
    if (seen.has(key)) return seen.get(key);
    verts.push(p);
    seen.set(key, verts.length - 1);
    return verts.length - 1;
  };
  for (const f of faces) {
    const poly = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      const va = verts[a], vb = verts[b];
      const ta = dot(va, dir) - dist, tb = dot(vb, dir) - dist;
      if (ta <= EPS) poly.push(a);
      if ((ta > EPS && tb < -EPS) || (ta < -EPS && tb > EPS)) {
        const t = ta / (ta - tb);
        poly.push(addVertex([
          va[0] + (vb[0] - va[0]) * t,
          va[1] + (vb[1] - va[1]) * t,
          va[2] + (vb[2] - va[2]) * t
        ]));
      }
    }
    if (poly.length >= 3) keep.push(poly);
  }
  /* the broken facet: the new points lie on the plane, they are ordered by
     the angle around their middle, and the facet looks out of the stone */
  const cap = [];
  for (const f of keep) {
    for (const i of f) {
      const v = verts[i];
      if (Math.abs(dot(v, dir) - dist) < 1e-5 && !cap.includes(i)) cap.push(i);
    }
  }
  if (cap.length >= 3) {
    const centre = [0, 1, 2].map((k) => cap.reduce((s, i) => s + verts[i][k], 0) / cap.length);
    const u = norm(Math.abs(dir[0]) < 0.8 ? cross(dir, [1, 0, 0]) : cross(dir, [0, 1, 0]));
    const v = cross(dir, u);
    cap.sort((a, b) => {
      const pa = sub(verts[a], centre), pb = sub(verts[b], centre);
      return Math.atan2(dot(pa, v), dot(pa, u)) - Math.atan2(dot(pb, v), dot(pb, u));
    });
    keep.push(cap);
  }
  return keep;
}

/**
 * The stone: an icosphere, a few corners knocked off it and a rough surface.
 * The roughness only pushes the points in and out along their own ray, so
 * the body stays closed and every face keeps pointing outwards.
 */
function stoneShape(seed, opts) {
  const rand = rng(seed);
  const { verts, faces } = icosphere();
  let polys = faces;
  for (const cut of opts.cuts || []) {
    const dir = norm(cut.dir);
    polys = clipByPlane(verts, polys, dir, cut.dist);
  }
  /* the rough surface: every point moves on its own ray */
  const rough = opts.rough ?? 0.26;
  for (const v of verts) {
    const k = 1 + (rand() - 0.5) * 2 * rough;
    v[0] *= k; v[1] *= k; v[2] *= k;
  }
  const scale = opts.scale || [1, 1, 1];
  for (const v of verts) { v[0] *= scale[0]; v[1] *= scale[1]; v[2] *= scale[2]; }
  /* the polygons become triangles; the breaks are marked */
  const tris = [];
  for (const poly of polys) {
    const isBreak = poly.length > 3 && poly.every((i) => {
      const v = verts[i];
      return (opts.cuts || []).some((cut) => Math.abs(dot(v, norm(cut.dir)) - cut.dist) < 1e-4);
    });
    for (let i = 1; i + 1 < poly.length; i++) tris.push({ a: poly[0], b: poly[i], c: poly[i + 1], isBreak });
  }
  return { verts, tris };
}

/** The colour of a face: the grey stone family with the odd warm accent. */
function stoneColour(rand, warmChance, isBreak) {
  /* a fresh break shows a lighter stone than the weathered surface */
  if (isBreak) {
    const bright = PAL.bright;
    return bright[Math.floor(rand() * bright.length)];
  }
  if (rand() < warmChance) return PAL.warm[Math.floor(rand() * PAL.warm.length)];
  return PAL.stone[Math.floor(rand() * PAL.stone.length)];
}

/** One stone into one part: flat faces, one paint per face. */
function stonePart(p, seed, opts) {
  const { verts, tris } = stoneShape(seed, opts);
  const rand = rng(seed + 7);
  const warm = opts.warm ?? 0.12;
  for (const t of tris) {
    tri(p, 'stone', stoneColour(rand, warm, t.isBreak), verts[t.a], verts[t.b], verts[t.c]);
  }
}

/** An ice shard: a faceted prism with a point. */
function iceShard(p, seed, opts) {
  const rand = rng(seed);
  const seg = 6;
  const r = opts.r, h = opts.h;
  const bottom = [], shoulder = [], tip = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU + (opts.turn || 0);
    const rr = r * (0.82 + rand() * 0.36);
    bottom.push([Math.cos(a) * rr, -h / 2, Math.sin(a) * rr]);
    shoulder.push([Math.cos(a) * rr * 0.82, h * 0.18, Math.sin(a) * rr * 0.82]);
    tip.push([Math.cos(a) * rr * 0.2, h / 2, Math.sin(a) * rr * 0.2]);
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    const am = ((i + 0.5) / seg) * TAU;
    const paint = PAL.ice[Math.floor(rand() * PAL.ice.length)];
    tri(p, 'ice', paint, bottom[i], bottom[j], shoulder[j]);
    tri(p, 'ice', paint, bottom[i], shoulder[j], shoulder[i]);
    tri(p, 'ice', PAL.ice[0], shoulder[i], shoulder[j], tip[j]);
    tri(p, 'ice', PAL.ice[0], shoulder[i], tip[j], tip[i]);
    tri(p, 'ice', PAL.iceBase, [0, -h / 2, 0], bottom[j], bottom[i]);
  }
}

/* ============================================================== the stones == */
function chippedA() {
  const m = model('rock_chip_a', { kind: 'chipped', size: 0.42 });
  const p = part(m, 'rock_chip_a');
  stonePart(p, 3701, {
    rough: 0.3, scale: [0.21, 0.18, 0.2], warm: 0.2,
    cuts: [
      { dir: [0.7, 0.5, 0.5], dist: 0.72 },
      { dir: [-0.6, 0.3, 0.7], dist: 0.74 },
      { dir: [0.1, -0.8, 0.5], dist: 0.78 }
    ]
  });
  return m;
}
function chippedB() {
  const m = model('rock_chip_b', { kind: 'chipped', size: 0.95 });
  const p = part(m, 'rock_chip_b');
  stonePart(p, 3702, {
    rough: 0.34, scale: [0.46, 0.37, 0.42], warm: 0.16,
    cuts: [
      { dir: [0.6, 0.6, 0.5], dist: 0.66 },
      { dir: [-0.7, 0.4, 0.6], dist: 0.7 },
      { dir: [0.2, -0.7, -0.6], dist: 0.74 },
      { dir: [-0.3, 0.9, -0.3], dist: 0.8 }
    ]
  });
  return m;
}
function elongated() {
  const m = model('rock_shard_long', { kind: 'elongated', size: 2.5 });
  const p = part(m, 'rock_shard_long');
  stonePart(p, 3703, {
    rough: 0.22, scale: [1.05, 0.3, 0.27], warm: 0.1,
    cuts: [
      { dir: [0.9, 0.3, 0.3], dist: 0.68 },
      { dir: [-0.8, 0.4, 0.4], dist: 0.72 },
      { dir: [0.2, -0.9, 0.3], dist: 0.8 }
    ]
  });
  return m;
}
function flatA() {
  const m = model('rock_slab_flat', { kind: 'flat', size: 1.6 });
  const p = part(m, 'rock_slab_flat');
  stonePart(p, 3704, {
    rough: 0.28, scale: [0.78, 0.15, 0.6], warm: 0.14,
    cuts: [
      { dir: [0.2, 1, 0.3], dist: 0.6 },
      { dir: [0.8, 0.2, 0.5], dist: 0.68 },
      { dir: [-0.7, 0.2, -0.6], dist: 0.72 }
    ]
  });
  return m;
}
function flatB() {
  const m = model('rock_slab_flat_b', { kind: 'flat', size: 1.1 });
  const p = part(m, 'rock_slab_flat_b');
  stonePart(p, 3705, {
    rough: 0.32, scale: [0.52, 0.12, 0.48], warm: 0.18,
    cuts: [
      { dir: [0.1, 1, -0.2], dist: 0.58 },
      { dir: [-0.6, 0.3, 0.7], dist: 0.66 },
      { dir: [0.7, -0.4, -0.5], dist: 0.74 }
    ]
  });
  return m;
}
function wedge() {
  const m = model('rock_wedge', { kind: 'wedge', size: 0.65 });
  const p = part(m, 'rock_wedge');
  stonePart(p, 3706, {
    rough: 0.18, scale: [0.33, 0.22, 0.29], warm: 0.22,
    cuts: [
      { dir: [0.92, 0.3, 0.25], dist: 0.52 },
      { dir: [-0.25, 1, 0.2], dist: 0.66 },
      { dir: [-0.75, 0.15, 0.65], dist: 0.68 }
    ]
  });
  return m;
}
function iceA() {
  const m = model('ice_shard_a', { kind: 'ice', size: 1.2 });
  const p = part(m, 'ice_shard_a');
  /* a cluster of points: the small ones stand out of the big one */
  iceShard(p, 3707, { r: 0.2, h: 0.98, turn: 0.2 });
  iceShard(p, 3709, { r: 0.075, h: 1.32, turn: 0.75 });
  iceShard(p, 3710, { r: 0.05, h: 1.56, turn: 1.4 });
  return m;
}
function iceB() {
  const m = model('ice_shard_b', { kind: 'ice', size: 0.75 });
  const p = part(m, 'ice_shard_b');
  iceShard(p, 3708, { r: 0.17, h: 0.52, turn: 1.1 });
  iceShard(p, 3711, { r: 0.06, h: 0.8, turn: 0.4 });
  return m;
}

/* ================================================================== export == */
/** The colour of the asteroids, straight into COLOR_0 (the bytes are linear). */
function colorOf(bytes) {
  return [bytes[0] / 255, bytes[1] / 255, bytes[2] / 255, 1];
}

/**
 * Write the model as GLB: one primitive per material, flat normals and the
 * paint in COLOR_0.  No texture, no atlas.
 */
function exportGLB(m) {
  const bin = [], views = [], accessors = [], meshes = [], nodes = [];
  let triangles = 0;
  const used = [];
  for (const p of m.parts) for (const f of p.faces) if (!used.includes(f.mat)) used.push(f.mat);

  function put(arr, type, component, target, min, max, normalized) {
    while (bin.reduce((s, b) => s + b.length, 0) % 4) bin.push(Buffer.from([0]));
    const off = bin.reduce((s, b) => s + b.length, 0);
    const size = component === 5121 ? 1 : component === 5122 || component === 5123 ? 2 : 4;
    const buf = Buffer.alloc(arr.length * size);
    arr.forEach((x, i) => {
      if (component === 5123) buf.writeUInt16LE(x, i * 2);
      else if (component === 5122) buf.writeInt16LE(x, i * 2);
      else if (component === 5121) buf.writeUInt8(x, i);
      else buf.writeFloatLE(x, i * 4);
    });
    bin.push(buf);
    views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, target });
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    accessors.push({
      bufferView: views.length - 1, componentType: component, count: arr.length / comps, type,
      ...(normalized ? { normalized: true } : {}),
      ...(min ? { min, max } : {})
    });
    return accessors.length - 1;
  }

  for (const p of m.parts) {
    const groups = new Map();
    for (const f of p.faces) {
      if (!groups.has(f.mat)) groups.set(f.mat, []);
      groups.get(f.mat).push(f);
    }
    const primitives = [];
    for (const [matName, faces] of groups) {
      const pos = [], nrm = [], col = [], idx = [];
      const dedup = new Map();
      for (const f of faces) {
        const c = colorOf(f.col);
        const n = norm(cross(sub(f.verts[1], f.verts[0]), sub(f.verts[2], f.verts[0])));
        if (!Number.isFinite(n[0])) throw new Error(`${m.name}: a face with no area`);
        const at = (v) => {
          const key = `${v.map((q) => q.toFixed(5)).join(',')}|${n.map((q) => q.toFixed(4)).join(',')}|${f.col.join(',')}`;
          let ix = dedup.get(key);
          if (ix === undefined) {
            ix = pos.length / 3;
            dedup.set(key, ix);
            pos.push(v[0], v[1], v[2]);
            nrm.push(n[0], n[1], n[2]);
            col.push(c[0], c[1], c[2], c[3]);
          }
          return ix;
        };
        idx.push(at(f.verts[0]), at(f.verts[1]), at(f.verts[2]));
      }
      const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k)));
      const max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
      const nrm16 = nrm.map((x) => Math.max(-32767, Math.min(32767, Math.round(x * 32767))));
      const col8 = col.map((x) => Math.max(0, Math.min(255, Math.round(x * 255))));
      primitives.push({
        attributes: {
          POSITION: put(pos, 'VEC3', 5126, 34962, min, max),
          NORMAL: put(nrm16, 'VEC3', 5122, 34962, null, null, true),
          COLOR_0: put(col8, 'VEC4', 5121, 34962, null, null, true)
        },
        indices: put(idx, 'SCALAR', idx.length > 65535 ? 5125 : 5123, 34963),
        material: used.indexOf(matName),
        mode: 4
      });
      triangles += idx.length / 3;
    }
    meshes.push({ name: p.name, primitives, extras: { triangleCount: triangles } });
    nodes.push({ name: p.name, mesh: meshes.length - 1 });
  }

  const materials = used.map((name) => {
    const spec = MATS[name];
    return {
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: spec.metallic,
        roughnessFactor: spec.roughness
      },
      ...(spec.emissive ? { emissiveFactor: spec.emissive } : {})
    };
  });

  const data = Buffer.concat(bin);
  const doc = {
    asset: { version: '2.0', generator: 'T-37 warp-tube-rocks (pure Node.js)' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: data.length }]
  };
  const jb = Buffer.from(JSON.stringify(doc));
  const jp = Buffer.alloc((jb.length + 3) & ~3, 32);
  const bp = Buffer.alloc((data.length + 3) & ~3);
  jb.copy(jp); data.copy(bp);
  const len = 12 + 8 + jp.length + 8 + bp.length;
  const out = Buffer.alloc(len);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(len, 8);
  out.writeUInt32LE(jp.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jp.copy(out, 20);
  const bo = 20 + jp.length;
  out.writeUInt32LE(bp.length, bo); out.writeUInt32LE(0x004e4942, bo + 4); bp.copy(out, bo + 8);
  return { bytes: out, triangles };
}

/* ==================================================================== main == */
const STONES = [chippedA, chippedB, elongated, flatA, flatB, wedge, iceA, iceB];

const TRIANGLE_LIMIT = 240;   /* one stone may not cost more */
const BYTE_LIMIT = 20 * 1024; /* one stone may not weigh more */

fs.mkdirSync(OUT, { recursive: true });
const files = [];
let totalBytes = 0, totalTriangles = 0;

for (const build of STONES) {
  const m = build();
  /* the centre of a flying body is its own middle */
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const p of m.parts) for (const f of p.faces) for (const v of f.verts) {
    for (let k = 0; k < 3; k++) {
      bounds.min[k] = Math.min(bounds.min[k], v[k]);
      bounds.max[k] = Math.max(bounds.max[k], v[k]);
    }
  }
  const shift = [0, 1, 2].map((k) => -(bounds.min[k] + bounds.max[k]) / 2);
  for (const p of m.parts) for (const f of p.faces) for (const v of f.verts) {
    v[0] += shift[0]; v[1] += shift[1]; v[2] += shift[2];
  }
  /* the last law: every face looks out of the middle of its stone */
  for (const p of m.parts) {
    for (const f of p.faces) {
      const n = norm(cross(sub(f.verts[1], f.verts[0]), sub(f.verts[2], f.verts[0])));
      const c = [0, 1, 2].map((k) => (f.verts[0][k] + f.verts[1][k] + f.verts[2][k]) / 3);
      if (dot(n, c) < 0) f.verts.reverse();
    }
  }
  const r = exportGLB(m);
  const size = [0, 1, 2].map((k) => Number((bounds.max[k] - bounds.min[k]).toFixed(4)));
  const materials = [];
  for (const p of m.parts) for (const f of p.faces) if (!materials.includes(f.mat)) materials.push(f.mat);
  if (r.triangles > TRIANGLE_LIMIT) throw new Error(`${m.name}: ${r.triangles} triangles, the limit is ${TRIANGLE_LIMIT}`);
  if (r.bytes.length > BYTE_LIMIT) throw new Error(`${m.name}: ${r.bytes.length} B, the limit is ${BYTE_LIMIT}`);
  fs.writeFileSync(path.join(OUT, `${m.name}.glb`), r.bytes);
  totalBytes += r.bytes.length;
  totalTriangles += r.triangles;
  files.push({
    file: `warp_tube_rocks/${m.name}.glb`,
    model: m.name,
    kind: m.meta.kind,
    triangles: r.triangles,
    bytes: r.bytes.length,
    sha256: crypto.createHash('sha256').update(r.bytes).digest('hex'),
    size,
    longest: Number(Math.max(...size).toFixed(4)),
    centre: [0, 0, 0],
    materials
  });
  console.log(`${m.name}.glb\t${r.triangles} tris\t${r.bytes.length} B\t${size.map((q) => q.toFixed(2)).join(' x ')} m`);
}

const manifest = {
  task: 'T-37-warp-tube-rocks',
  idea: 'IDEA-012 (owner 15.11.2026: «в варпе астероидов так и не появилось»)',
  source: 'tools/warp-tube-rocks/generate.mjs',
  palette: PAL.source,
  conventions: {
    up: '+Y', units: 'metres', centre: 'the middle of every stone is (0, 0, 0) - the tube spins it',
    paint: 'vertex colours in COLOR_0, the colours of mini-sim/assets/mesh/oni_asteroids/',
    merge: 'one primitive per material'
  },
  limits: { triangles: TRIANGLE_LIMIT, bytes: BYTE_LIMIT },
  totals: { files: files.length, triangles: totalTriangles, bytes: totalBytes },
  files
};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`\nwarp tube stones: ${files.length} stones, ${totalTriangles} triangles, ${totalBytes} B`);
