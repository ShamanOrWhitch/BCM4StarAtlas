// Sculpts smooth bodies from distance fields and writes them as OBJ, one object for each material. node sculpt.mjs [cell in metres]
import { writeFileSync } from "fs";

const len = Math.hypot, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = len(x / r[0], y / r[1], z / r[2]), k1 = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const cone = (p, a, b, ra, rb) => { const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], pa = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2), 0, 1); return len(pa[0] - ba[0] * t, pa[1] - ba[1] * t, pa[2] - ba[2] * t) - mix(ra, rb, t); };
const path = (p, pts, k = 0.02) => { let d = 1e9; for (let i = 1; i < pts.length; i++) d = smin(d, cone(p, pts[i - 1], pts[i], pts[i - 1][3], pts[i][3]), k); return d; };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = mix; return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; };
const fbm = (x, y, z) => noise(x, y, z) * 0.6 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.12;
const lin = (table, y) => { if (y <= table[0][0]) return table[0][1]; for (let i = 1; i < table.length; i++) if (y <= table[i][0]) { const [a, b] = [table[i - 1], table[i]], t = (y - a[0]) / (b[0] - a[0]); return mix(a[1], b[1], t * t * (3 - 2 * t) * 0.5 + t * 0.5); } return table.at(-1)[1]; };

function mesh(f, lo, hi, h) {
  const n = lo.map((a, i) => Math.ceil((hi[i] - a) / h) + 1), [X, Y, Z] = n, at = (i, j, k) => i + X * (j + Y * k), V = new Float32Array(X * Y * Z), pos = [], quad = [], id = new Int32Array(X * Y * Z).fill(-1), C = 4;
  // First coarse: where the surface is far nothing is asked twice.
  for (let k0 = 0; k0 < Z; k0 += C) for (let j0 = 0; j0 < Y; j0 += C) for (let i0 = 0; i0 < X; i0 += C) { const c = f([lo[0] + (i0 + C / 2) * h, lo[1] + (j0 + C / 2) * h, lo[2] + (k0 + C / 2) * h]), far = Math.abs(c) > h * C * 2.2; for (let k = k0; k < Math.min(Z, k0 + C); k++) for (let j = j0; j < Math.min(Y, j0 + C); j++) for (let i = i0; i < Math.min(X, i0 + C); i++) V[at(i, j, k)] = far ? c : f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]); }
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) { const v = []; let neg = 0; for (let c = 0; c < 8; c++) { const x = V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; v.push(x); if (x < 0) neg++; } if (!neg || neg === 8) continue; let s = [0, 0, 0], m = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let q = 0; q < 3; q++) { const A = a >> q & 1, B = b >> q & 1; s[q] += A + (B - A) * t; } m++; } id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + s[0] / m) * h, lo[1] + (j + s[1] / m) * h, lo[2] + (k + s[2] / m) * h); }
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const a = V[at(i, j, k)] < 0; for (let q = 0; q < 3; q++) { const b = V[at(i + (q === 0), j + (q === 1), k + (q === 2))] < 0; if (a === b) continue; const u = (q + 1) % 3, w = (q + 2) % 3, o = [i, j, k], g = (x, y) => { const c = [...o]; c[u] -= x; c[w] -= y; return id[at(...c)]; }, l = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)]; if (l.some((x) => x < 0)) continue; quad.push(a ? l : l.reverse()); } }
  return { pos, quad };
}

export { len, clamp, mix, step, smin, smax, ell, cone, path, lin, fbm, noise, mesh };
