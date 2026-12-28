// Sculpts smooth bodies from distance fields and writes them as OBJ, one object for each material. node sculpt.mjs [cell in metres]
import { writeFileSync } from "fs";
const H = +(process.argv[2] || 0.004);
const len = Math.hypot, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = len(x / r[0], y / r[1], z / r[2]), k1 = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const cone = (p, a, b, ra, rb) => { const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], pa = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2), 0, 1); return len(pa[0] - ba[0] * t, pa[1] - ba[1] * t, pa[2] - ba[2] * t) - mix(ra, rb, t); };
const path = (p, pts, k = 0.02) => { let d = 1e9; for (let i = 1; i < pts.length; i++) d = smin(d, cone(p, pts[i - 1], pts[i], pts[i - 1][3], pts[i][3]), k); return d; };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = mix; return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; };
const fbm = (x, y, z) => noise(x, y, z) * 0.6 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.12;
const lin = (table, y) => { if (y <= table[0][0]) return table[0][1]; for (let i = 1; i < table.length; i++) if (y <= table[i][0]) { const [a, b] = [table[i - 1], table[i]], t = (y - a[0]) / (b[0] - a[0]); return mix(a[1], b[1], t * t * (3 - 2 * t) * 0.5 + t * 0.5); } return table.at(-1)[1]; };

// ── The head has a frame of its own: the origin between the ears; NOD and TURN put it on the neck ──────────────────────
const NECK = [0, 0.955, 0.004], NOD = 0.24, TURN = -0.10, LEAN = 0.07;
const rot = (v, a, i, j) => { const c = Math.cos(a), s = Math.sin(a), x = v[i], y = v[j]; v[i] = c * x - s * y; v[j] = s * x + c * y; return v; };
export const toHead = (p) => { const v = [p[0] - NECK[0], p[1] - NECK[1], p[2] - NECK[2]]; rot(v, -TURN, 2, 0); rot(v, -NOD, 1, 2); rot(v, -LEAN, 0, 1); v[1] -= 0.118; return v; };
export const fromHead = (h) => { const v = [h[0], h[1] + 0.118, h[2]]; rot(v, LEAN, 0, 1); rot(v, NOD, 1, 2); rot(v, TURN, 2, 0); return [v[0] + NECK[0], v[1] + NECK[1], v[2] + NECK[2]]; };
const inHead = (f) => (p) => f(toHead(p)), EYE = [0.0475, 0.002, 0.0815], EYR = 0.0315;
const face = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]];
  let d = ell(p, [0, 0.022, -0.012], [0.121, 0.122, 0.124]);                       // skull
  d = smin(d, ell(p, [0, -0.048, 0.038], [0.083, 0.066, 0.072]), 0.05);            // jaw
  d = smin(d, ell(p, [0.056, -0.036, 0.066], [0.040, 0.037, 0.036]), 0.035);       // cheeks
  d = smin(d, ell(p, [0, -0.094, 0.079], [0.024, 0.018, 0.020]), 0.035);           // chin
  d = smax(d, -ell(p, [EYE[0], EYE[1], 0.121], [0.036, 0.026, 0.020]), 0.022);     // hollows of the eyes
  const nose = smin(cone(p, [0, 0.008, 0.101], [0, -0.028, 0.119], 0.007, 0.0105), smin(ell(p, [0, -0.031, 0.121], [0.0135, 0.0115, 0.0125]), ell(p, [0.0105, -0.035, 0.112], [0.0075, 0.0065, 0.008]), 0.008), 0.012); d = smin(d, nose, 0.014);
  d = smin(d, ell(p, [0, -0.066, 0.098], [0.026, 0.014, 0.012]), 0.016);           // round the mouth
  const curve = 14 * p[0] ** 2; const lipY = -0.0655 + curve * 0.55;
  d = smin(d, ell([p[0], p[1] - curve * 0.55, p[2]], [0.005, -0.0615, 0.1055], [0.0115, 0.0042, 0.0062]), 0.005); d = smin(d, ell([p[0], p[1] - curve * 0.4, p[2]], [0, -0.0712, 0.1045], [0.0135, 0.0052, 0.0068]), 0.005);
  d = smax(d, -(len((p[1] - lipY) * 1.0, Math.max(0, p[0] - 0.019)) - 0.0011 + Math.max(0, 0.094 - p[2])), 0.003);
  d = smax(d, -ell(p, [0, -0.047, 0.111], [0.0035, 0.007, 0.004]), 0.005);        // the groove over the lip
  // Lids: a shell over the ball of the eye, open between two arcs.
  const e = [p[0] - EYE[0], p[1] - EYE[1], p[2] - EYE[2]], r = len(...e), lid = Math.abs(r - EYR - 0.0012) - 0.0016, up = 0.0138 - 0.30 * (e[0] - 0.002) ** 2 / 0.02 - Math.max(0, -e[0]) * 0.18, low = -0.0142 + 0.32 * e[0] ** 2 / 0.02 - Math.max(0, -e[0]) * 0.05;
  const open = Math.max(e[1] - up, low - e[1], -e[2]); d = smin(d, smax(lid, -open, 0.0015), 0.007); d = smax(d, -Math.max(r - EYR - 0.0004, open - 0.0004), 0.0008);
  return smin(d, cone(q, [0, -0.07, -0.01], [0, -0.16, -0.015], 0.046, 0.05), 0.03);
};
const brow = (q) => { const p = [Math.abs(q[0]), q[1], q[2]]; return path(p, [[0.020, 0.0475, 0.1130, 0.0030], [0.037, 0.0570, 0.1085, 0.0043], [0.055, 0.0565, 0.0995, 0.0036], [0.071, 0.047, 0.085, 0.0016]], 0.004); };
const lash = (q) => { const p = [Math.abs(q[0]) - EYE[0], q[1] - EYE[1], q[2] - EYE[2]], x = clamp(p[0], -0.024, 0.0265), up = 0.0138 - 0.30 * (x - 0.002) ** 2 / 0.02 - Math.max(0, -x) * 0.18, z = Math.sqrt(Math.max(0, (EYR + 0.0028) ** 2 - x * x - up * up)); return len(p[0] - x, p[1] - up - 0.0006, p[2] - z) - 0.0012 - Math.max(0, x) * 0.03; };

// ── The hat: ribs run up to the pompom, the band is turned up ───────────────────────────────────────────────────────────
const rib = (p, n, y) => { const a = Math.atan2(p[0], p[2] + 0.012); return Math.abs(Math.cos(a * n / 2)) ** 0.7 * 0.0042 - 0.0022 + Math.sin(y * 420 + (Math.floor(a * n / Math.PI / 2) % 2) * 3) * 0.0006; };
const hat = (p) => {
  const slope = p[1] - 0.040 + (p[2] + 0.012) * -0.20 + 0.10 * Math.abs(p[0]) * 0.8, tall = step(0.04, 0.17, p[1]);
  let d = ell(p, [0, 0.040, -0.020], [0.139, 0.142 + 0.0, 0.142]) - rib(p, 46, p[1]) * (1 - tall * 0.5) + fbm(p[0] * 14, p[1] * 14, p[2] * 14) * 0.004;
  d = smax(d, -slope, 0.008); d = smax(d, -ell(p, [0, 0.022, -0.012], [0.125, 0.126, 0.127]), 0.004);
  const a = Math.atan2(p[0], p[2] + 0.012), R = 0.1375 + 0.004 * Math.sin(a * 3), rr = len(p[0] / 1.0, (p[2] + 0.014) / 1.03) - R, v = slope - 0.020; const band = len(Math.max(0, Math.abs(rr + v * 0.18) - 0.005), Math.max(0, Math.abs(v) - 0.017)) - 0.0075 - rib(p, 46, p[1] * 0.9) * 1.1; return smin(d, band, 0.006);
};
const POM = [0.0, 0.205, -0.040], pom = (p) => { const v = [p[0] - POM[0], p[1] - POM[1], p[2] - POM[2]], r = len(...v) || 1e-6, n = v.map((x) => x / r); return (r - 0.047 - Math.abs(noise(n[0] * 13, n[1] * 13, n[2] * 13)) * 0.012 - noise(n[0] * 31, n[1] * 31, n[2] * 31) * 0.007) * 0.6; };

// ── Hair: a fringe out of the hat, locks at the temples, two braids ─────────────────────────────────────────────────────
const strands = (d, p, k) => d + Math.sin(k + fbm(p[0] * 30, p[1] * 8, p[2] * 30) * 2.2) * 0.0011;
const LOCKS = [[-0.074, 0.074, 0.086, -0.096, 0.004, 0.072, 0.018], [-0.050, 0.079, 0.106, -0.074, 0.030, 0.099, 0.017], [-0.022, 0.082, 0.114, -0.044, 0.036, 0.1135, 0.017], [0.006, 0.083, 0.116, -0.012, 0.040, 0.1185, 0.017], [0.034, 0.081, 0.112, 0.022, 0.037, 0.1165, 0.016], [0.058, 0.077, 0.100, 0.058, 0.030, 0.106, 0.016], [0.078, 0.072, 0.082, 0.090, 0.012, 0.080, 0.016]];
const fringe = (p) => { let d = 1e9; for (const [x, y, z, X, Y, Z, r] of LOCKS) { const m = [(x + X) / 2, (y + Y) / 2 + 0.006, (z + Z) / 2 + 0.010]; d = smin(d, path(p, [[x, y, z, r * 0.55], [...m, r * 0.62], [X, Y, Z, 0.0022]], 0.01), 0.006); } for (const s of [-1, 1]) d = smin(d, path(p, [[s * 0.108, 0.06, 0.036, 0.017], [s * 0.120, 0.005, 0.040, 0.016], [s * 0.113, -0.045, 0.050, 0.012], [s * 0.104, -0.086, 0.062, 0.002]], 0.012), 0.008), d = smin(d, path(p, [[s * 0.110, 0.05, -0.010, 0.026], [s * 0.118, -0.01, -0.006, 0.027], [s * 0.108, -0.066, -0.018, 0.026]], 0.02), 0.012); return strands(d, p, p[0] * 900 + p[1] * 260); };
const braidLine = (s, t) => [s * (0.104 + 0.044 * Math.sin(t * 2.0)), 1.020 - 0.36 * t, -0.006 + 0.098 * Math.sin(t * 1.7)];
// Three strands that go over one another, as a braid is plaited.
const PLAIT = [-1, 1].map((s) => [0, 1, 2].map((k) => Array.from({ length: 57 }, (_, i) => { const t = i / 56, c = braidLine(s, t), w = 0.0168 * (1 - t * 0.34), a = t * 26 + k * 2.0944; return [c[0] + Math.sin(a) * w, c[1], c[2] + Math.sin(a * 2) * w * 0.62, w * 0.74]; })));
const braids = (p) => { const s = p[0] < 0 ? 0 : 1, sd = s ? 1 : -1, t0 = clamp((1.02 - p[1]) / 0.36, 0, 1), c = braidLine(sd, t0), near = len(p[0] - c[0], p[2] - c[2], Math.max(0, p[1] - 1.05, 0.63 - p[1])); if (near > 0.06) return near - 0.034; const m = Math.round(t0 * 56); let d = 1e9; for (const l of PLAIT[s]) { let e = 1e9, at = 0; for (let i = Math.max(1, m - 3); i <= Math.min(56, m + 4); i++) { const q = cone(p, l[i - 1], l[i], l[i - 1][3], l[i][3]); if (q < e) { e = q; at = i; } } const v = [p[0] - l[at][0], p[2] - l[at][2]]; e += Math.sin(Math.atan2(v[0], v[1]) * 9 + at * 0.7) * 0.0010; d = smin(d, e, 0.0022); } return d; };
const tuft = (p) => { const s = p[0] < 0 ? -1 : 1, a = braidLine(s, 1.02), b = braidLine(s, 1.2); return strands(path(p, [[...a, 0.009], [...a.map((x, i) => mix(x, b[i], 0.5)), 0.0165], [b[0], b[1] - 0.012, b[2], 0.002]], 0.01), p, p[0] * 1500); };
const bows = (p) => { const s = p[0] < 0 ? -1 : 1, c = braidLine(s, 1.0); let d = ell(p, c, [0.011, 0.009, 0.011]); for (const k of [-1, 1]) { const q = [(p[0] - c[0]) * k, p[1] - c[1], p[2] - c[2] - 0.006]; const loop = smax(ell(q, [0.021, 0.006, 0.002], [0.019, 0.0125, 0.008]), -ell(q, [0.024, 0.006, 0.004], [0.012, 0.0065, 0.016]), 0.003); d = smin(d, loop, 0.004); d = smin(d, path(q, [[0.003, -0.004, 0, 0.004], [0.012, -0.024, 0.002, 0.0045], [0.016, -0.040, 0.001, 0.0028]], 0.004), 0.004); } return d; };

// ── The coat ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const PROFILE = [[0.285, 0.243], [0.33, 0.236], [0.45, 0.200], [0.56, 0.158], [0.645, 0.132], [0.72, 0.134], [0.80, 0.138], [0.86, 0.122], [0.905, 0.082], [0.95, 0.055]];
const ARM = (s) => [[s * 0.108, 0.852, -0.004, 0.047], [s * 0.190, 0.735, 0.036, 0.045], [s * 0.194, 0.722, 0.062, 0.044], [s * 0.176, 0.776, 0.196, 0.040]];
const coat = (p) => {
  const a = Math.atan2(p[0], p[2]), y = p[1], down = step(0.66, 0.30, y), r = len(p[0] / 1.06, p[2] / 0.90), sway = Math.sin(a * 2 + 0.6) * 0.012 * down;
  const fold = (Math.sin(a * 8 + 0.5 + Math.sin(y * 9) * 0.5 + 0.8 * Math.sin(a * 2)) * 0.62 + Math.sin(a * 13 + 1.9 - y * 5) * 0.28 + fbm(p[0] * 9, y * 5, p[2] * 9) * 0.6) * (0.003 + 0.0175 * down ** 1.15), R = lin(PROFILE, y) + fold + sway + (y < 0.68 && y > 0.6 ? 0 : 0);
  let d = (r - R) * 0.80; const pinch = Math.exp(-(((y - 0.652) / 0.018) ** 2)); d += pinch * 0.006 + Math.exp(-(((y - 0.63) / 0.03) ** 2)) * fbm(a * 5, y * 40, 1) * 0.004;
  d = smax(d, 0.292 + Math.sin(a * 8 + 0.5) * 0.004 - y, 0.012); d = smax(d, y - 0.945, 0.01); d = smax(d, -(r - R + 0.016 + step(0.40, 0.62, y) * 0.3), 0.006);
  for (const s of [-1, 1]) { const l = ARM(s); let arm = path(p, l, 0.035); const along = (p[2] - 0.0) * 60 + p[1] * 26; arm -= (Math.sin(along + fbm(p[0] * 16, p[1] * 16, p[2] * 16) * 3.2) * 0.0026 + fbm(p[0] * 22, p[1] * 22, p[2] * 22) * 0.004) * step(0.86, 0.78, p[1]); d = smin(d, arm, 0.030); }
  // The front edge laps over, a seam under the arms, the wool itself.
  const lap = Math.exp(-(((p[0] - 0.030) / 0.0035) ** 2)) * (p[2] > 0 ? 1 : 0); d += lap * 0.0022; return d - fbm(p[0] * 60, p[1] * 60, p[2] * 60) * 0.0011;
};
const fluff = (p, k = 1) => (Math.abs(noise(p[0] * 95, p[1] * 95, p[2] * 95)) * 0.007 + noise(p[0] * 210, p[1] * 210, p[2] * 210) * 0.0035) * k;
const fur = (p) => {
  const a = Math.atan2(p[0], p[2]), r = len(p[0] / 1.06, p[2] / 0.90), R = lin(PROFILE, 0.30) + (Math.sin(a * 8 + 0.5 + Math.sin(0.3 * 9) * 0.5 + 0.8 * Math.sin(a * 2)) * 0.62 + Math.sin(a * 13 + 1.9 - 1.5) * 0.28) * 0.0195 + Math.sin(a * 2 + 0.6) * 0.012; let d = (len(r - R + 0.006, (p[1] - 0.300 - Math.sin(a * 8 + 0.5) * 0.004) * 0.72) - 0.019) * 0.8;
  for (const s of [-1, 1]) { const e = ARM(s), b = e[3], c = e[2], n = [b[0] - c[0], b[1] - c[1], b[2] - c[2]], L = len(...n), u = n.map((x) => x / L), v = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], h = v[0] * u[0] + v[1] * u[1] + v[2] * u[2], q = Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - h * h)); d = Math.min(d, len(q - 0.036, h * 0.75) - 0.016); }
  return (d - fluff(p)) * 0.7;
};
const buttons = (p) => { let d = 1e9; for (const y of [0.83, 0.755, 0.68, 0.585, 0.49]) { const z = lin(PROFILE, y) * 0.9 + (y < 0.6 ? 0.012 : 0.004); const q = [p[0] - 0.004, (p[1] - y) * 1, p[2] - z]; d = Math.min(d, smax(len(q[0], q[1]) - 0.0125, Math.abs(q[2]) - 0.004, 0.003) + (len(q[0], q[1]) < 0.007 ? 0.0014 : 0)); } return d; };
const scarfAt = (p) => { const a = Math.atan2(p[0], p[2]); let d = 1e9; for (const [y, R, r, ph, tilt] of [[0.913, 0.083, 0.0285, 0, 0.016], [0.945, 0.074, 0.027, 2.1, -0.014]]) { const q = [len(p[0] / 1.08, (p[2] - 0.006)) - R, p[1] - y - Math.cos(a + ph) * tilt]; d = smin(d, len(q[0] * 1.02, q[1]) - r - Math.sin(a * 3 + ph) * 0.003, 0.006); } const tail = (pts, w) => { let m = 1e9; for (let i = 1; i < pts.length; i++) { const [A, B] = [pts[i - 1], pts[i]], t = clamp(((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1]) + (p[2] - A[2]) * (B[2] - A[2])) / ((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2 + (B[2] - A[2]) ** 2), 0, 1); const x = Math.abs(p[0] - mix(A[0], B[0], t)) - w, y = p[1] - mix(A[1], B[1], t), z = p[2] - mix(A[2], B[2], t); m = smin(m, len(Math.max(0, x), y * 1, z * 1.6) - 0.0105, 0.01); } return m; }; d = smin(d, tail([[0.052, 0.915, 0.090], [0.062, 0.86, 0.134], [0.066, 0.78, 0.144], [0.070, 0.70, 0.142]], 0.024), 0.010); d = smin(d, ell(p, [0.050, 0.918, 0.088], [0.030, 0.026, 0.022]), 0.010); return d; };
const scarf = (p) => { const a = Math.atan2(p[0], p[2]), tail = step(0.90, 0.86, p[1]); return scarfAt(p) - (Math.sin(mix(a * 34 + p[1] * 60, p[1] * 330, tail)) * 0.0020 + Math.sin(mix(p[1] * 330, p[0] * 520, tail)) * 0.0010); };
const mitts = (p) => { const s = p[0] < 0 ? -1 : 1, q = [p[0] * s, p[1], p[2]]; let d = path(q, [[0.176, 0.780, 0.204, 0.026], [0.174, 0.792, 0.230, 0.031], [0.171, 0.806, 0.254, 0.0285]], 0.02); d = smin(d, ell(q, [0.168, 0.818, 0.270], [0.027, 0.029, 0.019]), 0.02); d = smin(d, path(q, [[0.160, 0.798, 0.234, 0.013], [0.146, 0.820, 0.246, 0.0125], [0.143, 0.833, 0.253, 0.011]], 0.01), 0.010); return d - Math.sin((p[1] * 0.6 + p[2]) * 420) * 0.0010 - Math.sin(p[0] * 420) * 0.0008; };
const legs = (p) => { const s = p[0] < 0 ? -1 : 1; return path([p[0] * s, p[1], p[2]], [[0.055, 0.56, 0, 0.066], [0.058, 0.32, 0.004, 0.049], [0.060, 0.16, 0, 0.044]], 0.03) - Math.sin(Math.atan2(p[0] - s * 0.057, p[2]) * 22) * 0.0009; };
const boots = (p) => { const s = p[0] < 0 ? -1 : 1, turn = 0.16, q0 = [p[0] * s - 0.064, p[1], p[2] - (s < 0 ? 0.018 : -0.012)], q = [q0[0] * Math.cos(turn) - q0[2] * Math.sin(turn), q0[1], q0[0] * Math.sin(turn) + q0[2] * Math.cos(turn)]; let d = path(q, [[0, 0.225, -0.004, 0.0585], [0, 0.10, -0.002, 0.053], [0, 0.055, 0.004, 0.052]], 0.03); d = smin(d, ell(q, [0, 0.040, 0.062], [0.049, 0.043, 0.075]), 0.045); d = smax(d, 0.010 - q[1], 0.012); d = smax(d, q[1] - 0.225 - q[2] * 0.12, 0.010); d = smax(d, -cone(q, [0, 0.21, -0.004], [0, 0.30, -0.004], 0.050, 0.052), 0.006); return d - fbm(p[0] * 26, p[1] * 26, p[2] * 26) * 0.0036 - Math.exp(-(((q[1] - 0.095) / 0.012) ** 2)) * Math.sin(q[2] * 90) * 0.002; };
const soles = (p) => { const s = p[0] < 0 ? -1 : 1, turn = 0.16, q0 = [p[0] * s - 0.064, p[1], p[2] - (s < 0 ? 0.018 : -0.012)], q = [q0[0] * Math.cos(turn) - q0[2] * Math.sin(turn), q0[1], q0[0] * Math.sin(turn) + q0[2] * Math.cos(turn)]; const f = Math.min(len(q[0] / 0.052, (q[2] - 0.066) / 0.079), len(q[0] / 0.054, (q[2] - 0.004) / 0.062)) - 1; return smax(f * 0.05, Math.abs(q[1] - 0.0095) - 0.0095, 0.006); };

// ── A net over the zero surface, one point in each cell it passes ───────────────────────────────────────────────────────
function mesh(f, lo, hi, h) {
  const n = lo.map((a, i) => Math.ceil((hi[i] - a) / h) + 1), [X, Y, Z] = n, at = (i, j, k) => i + X * (j + Y * k), V = new Float32Array(X * Y * Z), pos = [], quad = [], id = new Int32Array(X * Y * Z).fill(-1), C = 4;
  // First coarse: where the surface is far nothing is asked twice.
  for (let k0 = 0; k0 < Z; k0 += C) for (let j0 = 0; j0 < Y; j0 += C) for (let i0 = 0; i0 < X; i0 += C) { const c = f([lo[0] + (i0 + C / 2) * h, lo[1] + (j0 + C / 2) * h, lo[2] + (k0 + C / 2) * h]), far = Math.abs(c) > h * C * 2.2; for (let k = k0; k < Math.min(Z, k0 + C); k++) for (let j = j0; j < Math.min(Y, j0 + C); j++) for (let i = i0; i < Math.min(X, i0 + C); i++) V[at(i, j, k)] = far ? c : f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]); }
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) { const v = []; let neg = 0; for (let c = 0; c < 8; c++) { const x = V[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; v.push(x); if (x < 0) neg++; } if (!neg || neg === 8) continue; let s = [0, 0, 0], m = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let q = 0; q < 3; q++) { const A = a >> q & 1, B = b >> q & 1; s[q] += A + (B - A) * t; } m++; } id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + s[0] / m) * h, lo[1] + (j + s[1] / m) * h, lo[2] + (k + s[2] / m) * h); }
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const a = V[at(i, j, k)] < 0; for (let q = 0; q < 3; q++) { const b = V[at(i + (q === 0), j + (q === 1), k + (q === 2))] < 0; if (a === b) continue; const u = (q + 1) % 3, w = (q + 2) % 3, o = [i, j, k], g = (x, y) => { const c = [...o]; c[u] -= x; c[w] -= y; return id[at(...c)]; }, l = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)]; if (l.some((x) => x < 0)) continue; quad.push(a ? l : l.reverse()); } }
  return { pos, quad };
}
const HEAD = [[-0.24, 0.90, -0.24], [0.24, 1.36, 0.24]], out = ["# girl"], parts = { skin: [inHead(face), ...HEAD, 0.6], brow: [inHead((p) => Math.min(brow(p), lash(p))), ...HEAD, 0.35], hat: [inHead(hat), ...HEAD, 0.6], pom: [inHead(pom), [-0.16, 1.12, -0.24], [0.16, 1.40, 0.14], 0.6], hair: [(p) => Math.min(inHead(fringe)(p), braids(p), tuft(p)), [-0.24, 0.60, -0.20], [0.24, 1.26, 0.24], 0.5], bow: [bows, [-0.24, 0.58, -0.05], [0.24, 0.76, 0.16], 0.5], coat: [coat, [-0.34, 0.26, -0.30], [0.34, 0.97, 0.30], 0.9], fur: [fur, [-0.34, 0.24, -0.30], [0.34, 0.82, 0.30], 0.75], button: [buttons, [-0.03, 0.46, 0.08], [0.03, 0.86, 0.24], 0.4], scarf: [scarf, [-0.16, 0.66, -0.16], [0.16, 1.02, 0.20], 0.6], mitt: [mitts, [-0.23, 0.72, 0.16], [0.23, 0.87, 0.31], 0.5], legs: [legs, [-0.16, 0.12, -0.10], [0.16, 0.60, 0.10], 1], boot: [boots, [-0.20, -0.01, -0.12], [0.20, 0.26, 0.20], 0.75], sole: [soles, [-0.20, -0.01, -0.12], [0.20, 0.04, 0.20], 0.7] };
let base = 1, all = 0; const only = process.argv[3]?.split(",");
for (const [name, [f, lo, hi, k]] of Object.entries(parts)) { if (only && !only.includes(name)) continue; const t = Date.now(), m = mesh(f, lo, hi, H * k); out.push("o " + name); for (let i = 0; i < m.pos.length; i += 3) out.push(`v ${m.pos[i].toFixed(5)} ${m.pos[i + 1].toFixed(5)} ${m.pos[i + 2].toFixed(5)}`); out.push("s 1"); for (const q of m.quad) out.push("f " + q.map((x) => x + base).join(" ")); base += m.pos.length / 3; all += m.quad.length; console.log(name, m.quad.length, Date.now() - t + " ms"); }
{ const e = [-1, 1].map((s) => fromHead([s * EYE[0], EYE[1], EYE[2]])), look = fromHead([0, -0.05, 1]), o = fromHead([0, 0, 0]); writeFileSync("girl.json", JSON.stringify({ eyes: e, r: EYR, cheeks: [[-0.062, -0.030, 0.092], [0.062, -0.030, 0.092], [0, -0.030, 0.128], [0, -0.067, 0.106]].map(fromHead), look: look.map((x, i) => x - o[i]), hands: [[-0.1, 0.772, 0.256], [0.1, 0.772, 0.256]] })); }
writeFileSync("girl.obj", out.join("\n")); console.log("quads", all);
