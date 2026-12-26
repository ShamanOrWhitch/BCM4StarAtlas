/**
 * Small modelling kit for the Crew's figures: smooth solids (signed distance fields turned into a net of quads), round tubes
 * and ellipsoids. Pure Node.js. A mesh is { pos, nor, col, idx }: lists of triples, colours 0..1.
 */
// Plain sums and roots, not Math.hypot: every machine must build the same bytes.
const len = (a) => Math.sqrt(a.reduce((s, x) => s + x * x, 0)), sub = (a, b) => a.map((x, k) => x - b[k]), unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
export const shade = (c, k) => c.map((x) => Math.max(0, Math.min(1, x * k)));

// --- Distance fields: negative inside.
export const ball = (c, r) => (p) => { const d = sub(p, c), a = len(d.map((x, k) => x / r[k])), b = len(d.map((x, k) => x / r[k] ** 2)); return b ? a * (a - 1) / b : -Math.min(...r); };
export const rod = (a, b, ra, rb = ra) => { const ab = sub(b, a), l = ab.reduce((s, x) => s + x * x, 0); return (p) => { const ap = sub(p, a), t = Math.max(0, Math.min(1, ap.reduce((s, x, k) => s + x * ab[k], 0) / l)); return len(ap.map((x, k) => x - ab[k] * t)) - ra - (rb - ra) * t; }; };
export const join = (k, ...f) => (p) => f.reduce((d, g) => { const e = g(p), h = Math.max(k - Math.abs(d - e), 0) / k; return Math.min(d, e) - h * h * k / 4; }, 1e3);
export const cut = (k, f, g) => (p) => { const d = f(p), e = -g(p), h = Math.max(k - Math.abs(d - e), 0) / k; return Math.max(d, e) + h * h * k / 4; };
/** The front (or back) of a solid seen along z at x, y. */
export const surfaceZ = (f, x, y, from = .5, to = 0) => { const n = 600; for (let i = 0; i <= n; i++) { const z = from + (to - from) * i / n; if (f([x, y, z]) <= 0) return z; } return null; };

const slope = (f, p, h = 1e-4) => unit([0, 1, 2].map((k) => { const a = p.slice(), b = p.slice(); a[k] += h; b[k] -= h; return f(a) - f(b); }));
/** Surface nets: one vertex per cell the surface crosses, one quad per edge it crosses. */
export function solid(f, lo, hi, step, paint) {
  const n = lo.map((x, k) => Math.ceil((hi[k] - x) / step) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const v = new Float64Array(n[0] * n[1] * n[2]), P = (i, j, k) => [lo[0] + i * step, lo[1] + j * step, lo[2] + k * step];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = f(P(i, j, k));
  const m = { pos: [], nor: [], col: [], idx: [] }, cell = new Map();
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const s = [0, 0, 0]; let c = 0;
    for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) {
      if (a >> b & 1) continue;
      const e = a | 1 << b, A = [i + (a & 1), j + (a >> 1 & 1), k + (a >> 2)], B = [i + (e & 1), j + (e >> 1 & 1), k + (e >> 2)], x = v[at(...A)], y = v[at(...B)];
      if (x < 0 === y < 0) continue;
      const t = x / (x - y), q = mix(P(...A), P(...B), t); q.forEach((w, z) => { s[z] += w; }); c++;
    }
    if (!c) continue;
    let p = s.map((x) => x / c);
    const g = slope(f, p), d = f(p); if (Math.abs(d) < step) p = p.map((x, z) => x - g[z] * d);
    cell.set(at(i, j, k), m.pos.length); m.pos.push(p); m.nor.push(slope(f, p)); m.col.push(paint(p));
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const inside = v[at(i, j, k)] < 0;
    for (const [d, a, b] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) {
      if (inside === v[at(i + d[0], j + d[1], k + d[2])] < 0) continue;
      const c = (x, y) => cell.get(at(i - a[0] * x - b[0] * y, j - a[1] * x - b[1] * y, k - a[2] * x - b[2] * y));
      const q = [c(1, 1), c(0, 1), c(0, 0), c(1, 0)]; if (!inside) q.reverse();
      m.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  return m;
}

/** A tube through points { p, r: [side, front] }; round ends unless flat. `front` tells which way r[1] looks. */
export function tube(points, sides, color, { front = [0, 0, 1], flat = false, cap = 3 } = {}) {
  const rings = [], n = points.length, dir = points.map((_, i) => unit(sub(points[Math.min(n - 1, i + 1)].p, points[Math.max(0, i - 1)].p)));
  const end = (q, t, s) => { for (let i = 0; i < cap; i++) { const a = Math.PI / 2 * (1 - (s < 0 ? i : cap - 1 - i) / cap), c = Math.cos(a), h = Math.sin(a) * Math.min(...q.r) * s; rings.push({ p: q.p.map((x, k) => x + t[k] * h), r: q.r.map((x) => x * Math.max(c, .001)), t }); } };
  if (!flat) end(points[0], dir[0], -1);
  points.forEach((q, i) => rings.push({ ...q, t: dir[i] }));
  if (!flat) end(points[n - 1], dir[n - 1], 1);
  const m = { pos: [], nor: [], col: [], idx: [] };
  for (const { p, r, t } of rings) {
    const side = unit(cross(front, t)), fore = cross(t, side);
    for (let s = 0; s < sides; s++) { const a = s / sides * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); m.pos.push(p.map((w, k) => w + side[k] * x * r[0] + fore[k] * z * r[1])); m.col.push(typeof color === "function" ? color(m.pos.at(-1)) : color); }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; m.idx.push(a, a + sides, b, b, a + sides, b + sides); }
  if (flat) for (const e of [0, rings.length - 1]) { const o = m.pos.length; m.pos.push(rings[e].p); m.col.push(m.col[e * sides]); for (let s = 0; s < sides; s++) { const a = e * sides + s, b = e * sides + (s + 1) % sides; m.idx.push(...(e ? [o, b, a] : [o, a, b])); } }
  return smooth(outward(m));
}
/** An ellipsoid; `keep(direction)` leaves only a part of it (an eyelid). */
export function egg(c, r, color, across = 10, down = 6, keep = null) {
  const m = { pos: [], nor: [], col: [], idx: [] };
  for (let i = 0; i <= down; i++) for (let s = 0; s < across; s++) {
    const a = i / down * Math.PI, b = s / across * Math.PI * 2, d = [Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)];
    m.pos.push(c.map((x, k) => x + d[k] * r[k])); m.nor.push(unit(d.map((x, k) => x / r[k]))); m.col.push(color);
  }
  for (let i = 0; i < down; i++) for (let s = 0; s < across; s++) {
    const a = i * across + s, b = i * across + (s + 1) % across, q = [];
    if (i) q.push([a, a + across, b]); if (i < down - 1) q.push([b, a + across, b + across]);
    for (const t of q) if (!keep || keep(t.reduce((v, w) => v.map((x, k) => x + (m.pos[w][k] - c[k]) / r[k] / 3), [0, 0, 0]))) m.idx.push(...t);
  }
  return m;
}
function outward(m) {
  let volume = 0;
  for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => sub(m.pos[m.idx[i + k]], m.pos[0])); volume += a.reduce((s, x, k) => s + x * cross(b, c)[k], 0); }
  if (volume < 0) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]];
  return m;
}
export function smooth(m) {
  m.nor = m.pos.map(() => [0, 0, 0]);
  for (let i = 0; i < m.idx.length; i += 3) { const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], [a, b, c] = t.map((k) => m.pos[k]), n = cross(sub(b, a), sub(c, a)); t.forEach((k) => n.forEach((x, z) => { m.nor[k][z] += x; })); }
  m.nor = m.nor.map((n) => len(n) > 1e-12 ? unit(n) : [0, 1, 0]);
  return m;
}
/** Hard edges: every triangle gets its own corners. For boxes of gear. */
export function faceted(m) {
  const o = { pos: [], nor: [], col: [], idx: [] };
  m.idx.forEach((k, i) => { o.pos.push(m.pos[k]); o.col.push(m.col[k]); o.idx.push(i); });
  return smooth(o);
}
export function merge(...list) {
  const o = { pos: [], nor: [], col: [], idx: [] };
  for (const m of list) { const at = o.pos.length; o.pos.push(...m.pos); o.nor.push(...m.nor); o.col.push(...m.col); o.idx.push(...m.idx.map((i) => i + at)); }
  return o;
}
