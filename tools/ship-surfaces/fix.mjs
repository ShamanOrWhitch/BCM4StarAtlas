// Owner 24.12.2026: "текстурки пересекаются … проверка на наличие пересечений и слегка подправить координаты" for every ship.
// Two surfaces of one ship that lie in one plane, look the same way and overlap flicker (z-fighting). The smaller patch is
// lifted along its normal, just enough to win; identical triangles of one colour are
// dropped to one. The model is rewritten in place.
//   node tools/ship-surfaces/fix.mjs [--write] <file.glb | folder> ...
// Plain GLB only (all the ships are): indexed float positions, no skins. Back-to-back faces are left alone: they are hidden.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a);
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => { const r = i % 4, c = i >> 2; return a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; });
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, tx, ty, tz, 1];
}
const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/** Area two triangles share in the plane with axes u, v (Sutherland–Hodgman). */
function shared(A, B, u, v) {
  const flat = (t) => { const q = t.map((p) => [dot(p, u), dot(p, v)]); return (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) < 0 ? q.reverse() : q; };
  let poly = flat(A); const clip = flat(B);
  for (let i = 0; i < 3 && poly.length; i++) {
    const a = clip[i], b = clip[(i + 1) % 3], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), out = [];
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length], s = side(p), t = side(q);
      if (s >= 0) out.push(p);
      if (s >= 0 !== t >= 0) out.push([p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]);
    });
    poly = out;
  }
  let area = 0; poly.forEach((p, k) => { const q = poly[(k + 1) % poly.length]; area += p[0] * q[1] - p[1] * q[0]; });
  return Math.abs(area) / 2;
}

export function open(bytes) {
  const n = bytes.readUInt32LE(12), json = JSON.parse(bytes.subarray(20, 20 + n)), bin = 28 + n;
  if (bytes.toString("ascii", 0, 4) !== "glTF" || json.extensionsRequired?.length) throw Error("not a plain GLB");
  const view = (i) => {
    const a = json.accessors[i], b = json.bufferViews[a.bufferView], c = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    if (a.sparse || !size) throw Error("unsupported accessor");
    const start = bin + (b.byteOffset ?? 0) + (a.byteOffset ?? 0), step = b.byteStride ?? c * size, off = (k, j) => start + k * step + j * size;
    const T = { 5121: ["readUInt8", "writeUInt8"], 5123: ["readUInt16LE", "writeUInt16LE"], 5125: ["readUInt32LE", "writeUInt32LE"], 5126: ["readFloatLE", "writeFloatLE"] }[a.componentType];
    return { a, count: a.count, c, get: (k) => Array.from({ length: c }, (_, j) => bytes[T[0]](off(k, j))), set: (k, v) => v.forEach((x, j) => bytes[T[1]](x, off(k, j))) };
  };
  const prims = [];
  const walk = (i, m, path) => {
    const node = json.nodes[i]; if (path.includes(i)) throw Error("node cycle");
    const w = mul(m, local(node));
    if (node.mesh !== undefined) json.meshes[node.mesh].primitives.forEach((p, k) => {
      if ((p.mode ?? 4) !== 4 || p.targets?.length || node.skin !== undefined) return;
      prims.push({ key: node.mesh + ":" + k, m: w, pos: view(p.attributes.POSITION), idx: view(p.indices), color: p.attributes.COLOR_0 === undefined ? null : view(p.attributes.COLOR_0), material: p.material ?? -1, name: node.name ?? "", node });
    });
    (node.children ?? []).forEach((c) => walk(c, w, [...path, i]));
  };
  for (const s of json.scenes?.[json.scene ?? 0]?.nodes ?? json.nodes.map((_, i) => i)) walk(s, ID, []);
  return { json, prims };
}

/** Every pair of same-facing overlapping patches that would flicker. tol: how near two planes must be to fight. */
export function survey(model) {
  const tris = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  model.prims.forEach((p, pi) => {
    for (let k = 0; k + 2 < p.idx.count; k += 3) {
      const ids = [0, 1, 2].map((o) => p.idx.get(k + o)[0]), P = ids.map((i) => at(p.m, p.pos.get(i)));
      P.forEach((q) => q.forEach((x, j) => { lo[j] = Math.min(lo[j], x); hi[j] = Math.max(hi[j], x); }));
      const n = cross(sub(P[1], P[0]), sub(P[2], P[0])), l = len(n); if (!(l > 1e-12)) continue;
      const look = p.material + "|" + (p.color ? ids.map((i) => p.color.get(i).slice(0, 3).map((x) => (x * (p.color.a.componentType === 5126 ? 32 : 1)) | 0).join()).join(";") : "");
      tris.push({ pi, k, ids, P, n: n.map((x) => x / l), area: l / 2, look });
    }
  });
  const size = Math.max(...sub(hi, lo)), tol = size * 4e-5, step = tol * 4, cells = new Map(), pairs = [], doubles = new Set();
  tris.forEach((t, i) => {
    t.d = dot(t.n, t.P[0]); t.lo = [0, 1, 2].map((j) => Math.min(...t.P.map((p) => p[j]))); t.hi = [0, 1, 2].map((j) => Math.max(...t.P.map((p) => p[j])));
    const base = [...t.n.map((x) => Math.round(x * 60)), Math.round(t.d / step)], seen = new Set();
    for (const o of [-1, 0, 1]) { const key = base.slice(0, 3).join() + "," + (base[3] + o); for (const j of cells.get(key) ?? []) if (!seen.has(j)) { seen.add(j); meet(t, i, tris[j], j); } }
    const key = base.join(); (cells.get(key) ?? cells.set(key, []).get(key)).push(i);
  });
  function meet(a, i, b, j) {
    if (dot(a.n, b.n) < .9999 || Math.max(...b.P.map((p) => Math.abs(dot(a.n, p) - a.d))) > tol) return;
    for (let k = 0; k < 3; k++) if (a.lo[k] > b.hi[k] + tol || b.lo[k] > a.hi[k] + tol) return;
    const u0 = sub(a.P[1], a.P[0]), u = u0.map((x) => x / len(u0)), area = shared(a.P, b.P, u, cross(a.n, u));
    if (area < Math.max(size * size * 1e-9, Math.min(a.area, b.area) * .01)) return;
    if (area > a.area * .999 && area > b.area * .999) if (a.look === b.look) { doubles.add(Math.max(i, j)); return; }
    if (a.look !== b.look) pairs.push({ i, j, area });
  }
  return { tris, size, tol, pairs, doubles, area: pairs.reduce((n, p) => n + p.area, 0) };
}

/** Whole parts that lie exactly on an earlier part (Rainbow Om: eight armour plates in one spot). Lifting cannot part them. */
export function copies(model, found) {
  const shapes = new Map(), out = [], parts = model.prims.map(() => []);
  const spot = (q) => q.map((x) => Math.round(x / found.tol)).join();
  for (const t of found.tris) { // the winding stays, only its start may differ
    const s = t.P.map(spot), k = s.indexOf([...s].sort()[0]); parts[t.pi].push([s[k], s[(k + 1) % 3], s[(k + 2) % 3]].join(" "));
  }
  model.prims.forEach((p, i) => {
    if (!parts[i].length) return;
    const shape = parts[i].sort().join("|");
    // The node lets go of its mesh, so the mesh must be that one part.
    if (!shapes.has(shape)) shapes.set(shape, i); else if (model.json.meshes[p.node.mesh].primitives.length === 1) out.push(p);
  });
  return out;
}

export function repair(bytes) {
  const model = open(bytes), found = survey(model), spare = copies(model, found); let moved = 0, dropped = 0;
  for (const p of spare) { delete p.node.mesh; dropped += p.idx.count / 3; }
  model.prims = model.prims.filter((p) => !spare.includes(p));
  const first = spare.length ? survey(model) : found; let now = first;
  const lift = first.size * 3.2e-4; // well over what a depth buffer needs at flight distance, too thin to see
  for (const i of first.doubles) { const t = first.tris[i], p = model.prims[t.pi]; const v = p.idx.get(t.k); p.idx.set(t.k + 1, v); p.idx.set(t.k + 2, v); dropped++; }
  for (let round = 0; round < 6; round++) {
    now = survey(model); if (!now.pairs.length) break;
    // Patches: triangles of one primitive that touch by a vertex position and lie in one plane.
    const group = new Map(), owner = now.tris.map((_, i) => i), find = (i) => { while (owner[i] !== i) i = owner[i] = owner[owner[i]]; return i; };
    now.tris.forEach((t, i) => t.P.forEach((q) => {
      const key = t.pi + "|" + t.look + "|" + t.n.map((x) => Math.round(x * 200)).join() + "|" + q.map((x) => Math.round(x / now.tol / 2)).join();
      if (group.has(key)) owner[find(i)] = find(group.get(key)); else group.set(key, i);
    }));
    const area = new Map(); now.tris.forEach((t, i) => area.set(find(i), (area.get(find(i)) ?? 0) + t.area));
    const raise = new Set(); now.pairs.forEach(({ i, j }) => { const a = find(i), b = find(j); if (a !== b && !raise.has(a) && !raise.has(b)) raise.add(Math.abs(area.get(a) - area.get(b)) < now.tol ? Math.max(a, b) : area.get(a) < area.get(b) ? a : b); });
    if (!raise.size) break;
    const shift = new Map();
    now.tris.forEach((t, i) => { if (raise.has(find(i))) t.ids.forEach((id, k) => {
      const key = model.prims[t.pi].key + "|" + id, s = shift.get(key) ?? { t, id, P: t.P[k], n: [] };
      if (!s.n.some((q) => dot(q, t.n) > .99)) s.n.push(t.n); shift.set(key, s);
    }); });
    for (const { t, id, P, n } of shift.values()) {
      const p = model.prims[t.pi], to = P.map((x, j) => x + n.reduce((q, v) => q + v[j], 0) * lift), m = p.m;
      // Back to the node's own space: solve the 3 x 3 part.
      const d = sub(to, P), c0 = [m[0], m[1], m[2]], c1 = [m[4], m[5], m[6]], c2 = [m[8], m[9], m[10]], det = dot(c0, cross(c1, c2)); if (!det) continue;
      const own = p.pos.get(id), move = [dot(d, cross(c1, c2)) / det, dot(d, cross(c2, c0)) / det, dot(d, cross(c0, c1)) / det];
      p.pos.set(id, own.map((x, j) => x + move[j])); moved++;
    }
  }
  now = survey(model);
  for (const p of model.prims) if (p.pos.a.min) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < p.pos.count; k++) p.pos.get(k).forEach((x, j) => { lo[j] = Math.min(lo[j], x); hi[j] = Math.max(hi[j], x); }); p.bounds = { lo, hi }; }
  return { model, before: found, spare: spare.map((p) => p.name), after: now, moved, dropped, lift };
}

/** The accessor bounds changed with the vertices: write them back, the JSON chunk may grow. */
export function pack(bytes, model) {
  const n = bytes.readUInt32LE(12), bin = bytes.subarray(20 + n);
  for (const p of model.prims) if (p.bounds) { p.pos.a.min = p.bounds.lo; p.pos.a.max = p.bounds.hi; }
  let text = Buffer.from(JSON.stringify(model.json)); if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - text.length % 4, 32)]);
  const head = Buffer.from(bytes.subarray(0, 20)); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(20 + text.length + bin.length, 8);
  return Buffer.concat([head, text, bin]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), write = args.includes("--write"), files = [];
  const add = (p) => { if (statSync(p).isDirectory()) for (const e of readdirSync(p)) add(join(p, e)); else if (p.endsWith(".glb")) files.push(p); };
  args.filter((a) => !a.startsWith("--")).forEach(add);
  let bad = 0, left = 0, alone = 0;
  for (const f of files) {
    try {
      const bytes = readFileSync(f), r = repair(bytes); if (!r.before.pairs.length && !r.before.doubles.size) continue;
      bad++; if (r.after.pairs.length) left++;
      console.log(f.replaceAll("\\", "/").split("/ships/").pop(), `tris ${r.before.tris.length} fights ${r.before.pairs.length} -> ${r.after.pairs.length} area ${(100 * r.before.area / r.before.size ** 2).toFixed(2)}% -> ${(100 * r.after.area / r.before.size ** 2).toFixed(3)}% twins ${r.dropped}${r.spare.length ? ` copies ${r.spare.join()}` : ""} moved ${r.moved}`);
      // A hull that would be moved nearly whole, or stays dirty, needs its own look: it is reported, never rewritten.
      const vertices = [...new Map(r.model.prims.map((p) => [p.key, p.pos.count])).values()].reduce((n, c) => n + c, 0);
      if (r.moved > vertices * .6 || r.after.area > r.before.area * .05) { console.log("  LEFT ALONE", f); alone++; continue; }
      if (write) writeFileSync(f, pack(bytes, r.model));
    } catch (e) { console.log("SKIP", f, e.message); }
  }
  console.log(`${files.length} models, ${bad} with fighting surfaces, ${left} not fully clean, ${alone} left alone${write ? ", written" : ""}`);
}
