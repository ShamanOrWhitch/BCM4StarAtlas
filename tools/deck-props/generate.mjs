#!/usr/bin/env node
/**
 * T-36 - the deck props of the Calico Evac (calico_evac_v1).
 *
 * The owner asked for the interior of the ship: the hull and the 3D Crew are
 * already on the deck, but there is not a single interior object yet - only
 * the 2D hold atlases (mini-sim/assets/hold-kits/).  This generator builds the
 * missing third dimension: 23 low-poly GLB props that fill the eleven live
 * compartments of the cutaway reference and match the fifteen isometric
 * objects of the prop reference.
 *
 * The style is taken from the two owner references (hold-ref-cutaway.webp,
 * hold-ref-props.webp): dark industrial steel, warm rust, wood crates, teal
 * instrument light and the orange glow of the reactor crystal.  No texture is
 * used - the paint lives in COLOR_0 (vertex colours), so there is no atlas to
 * keep under 512 px.  Each prop is a flat-shaded low-poly mesh.
 *
 * Conventions of the house (mini-sim/first-planet/src/game/island/rig.ts):
 *   - Y up, metres;
 *   - the pivot stands on the floor, so every vertex has y >= 0 and the node
 *     origin is (0, 0, 0);
 *   - +Z is the front of the prop, the side the Crew sees first;
 *   - the props are sized for a 1.8 m Crew: a carryable crate is a box a
 *     human can hold in both arms, a bunk is two sleeping places wide.
 *
 * Acceptance of the task:
 *   - every portable prop stays under 400 triangles, so the Crew can carry it;
 *   - the whole kit stays under 600 KB;
 *   - vertex colours only, no texture atlas;
 *   - pivot on the floor, +Z forward;
 *   - a top view contact list and a qa.md with triangles and weight.
 *
 * Pure Node.js built-ins; deterministic, no network, no packages.
 * Usage: node tools/deck-props/generate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
/** The library the game reads: libraryUrl("deck_props/<file>.glb"). */
const LIB = path.join(ROOT, 'mini-sim/first-planet/mesh/library/deck_props');
/** The staging tree that becomes the zip. */
const STAGE = path.join(ROOT, 'tools/deck-props/stage');

/* ------------------------------------------------------------------ paint --
 * The palette of the two references: cold gunmetal, warm rust, dry wood,
 * teal light and the orange of the reactor.  Values are sRGB hex; the
 * exporter converts them to linear for COLOR_0.
 */
const C = {
  steelDark: 0x33363b, steelMid: 0x4b4e55, steelLight: 0x6c7078, steelBlue: 0x3c454f,
  gunmetal: 0x272a30, black: 0x1b1d21,
  rust: 0x8a4a29, rustDark: 0x603220, rustBright: 0xa85f34,
  wood: 0x6b4a2c, woodDark: 0x463020, woodLight: 0x8b6738,
  paintOrange: 0xc0601d, paintTeal: 0x2c7f8c, paintCream: 0x9c9484,
  navy: 0x2b3a5e, leather: 0x4a3526,
  leaf: 0x4f9a3a, leafDark: 0x2e6a29, leafLight: 0x71bf4c,
  soil: 0x392b21, stone: 0x6b6862, stoneDark: 0x494742,
  water: 0x2d7fa0, brass: 0xb08a4a, bone: 0x8e8574,
  rubber: 0x222428, screenTeal: 0x2f9fc0, food: 0xa8352b, foodCream: 0xbfae8d,
  smoke: 0x70747a, smokeDark: 0x4b4e54,
  ember: 0xff7a1e, flame: 0xffb03a, coal: 0x2b2420, glowRed: 0xff2f22
};

/* --------------------------------------------------------------- materials --
 * The paint sits in COLOR_0, so the material only carries the surface family:
 * metal, paint, wood, cloth, leaf, glass, and the emissive families of the
 * reference (teal instruments, orange reactor, green and red buttons).
 */
const MATS = {
  steel: { metallic: 0.85, roughness: 0.42 },
  steelDull: { metallic: 0.7, roughness: 0.68 },
  gunmetal: { metallic: 0.95, roughness: 0.3 },
  paint: { metallic: 0.15, roughness: 0.72 },
  wood: { metallic: 0.0, roughness: 0.86 },
  cloth: { metallic: 0.0, roughness: 0.95 },
  leaf: { metallic: 0.0, roughness: 0.74 },
  stone: { metallic: 0.05, roughness: 0.9 },
  glass: { metallic: 0.25, roughness: 0.12 },
  water: { metallic: 0.3, roughness: 0.1 },
  glowTeal: { metallic: 0.0, roughness: 0.3, emissive: [0.12, 0.78, 0.92] },
  glowOrange: { metallic: 0.0, roughness: 0.35, emissive: [1.0, 0.44, 0.1] },
  glowYellow: { metallic: 0.0, roughness: 0.35, emissive: [1.0, 0.74, 0.26] },
  glowGreen: { metallic: 0.0, roughness: 0.35, emissive: [0.2, 0.95, 0.38] },
  glowRed: { metallic: 0.0, roughness: 0.35, emissive: [1.0, 0.16, 0.1] }
};

/* ------------------------------------------------------------------ maths -- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const TAU = Math.PI * 2;

/** A tiny deterministic generator, so the pile of scrap is the same every run. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** sRGB hex to linear RGB - COLOR_0 is linear in glTF. */
function linear(hex) {
  const out = [];
  for (let i = 2; i >= 0; i--) {
    const c = ((hex >> (i * 8)) & 0xff) / 255;
    out.push(c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  }
  return out;
}

/* ----------------------------------------------------------------- builder -- */
function model(name, meta) {
  return { name, meta: meta || {}, parts: [] };
}
function part(m, name, parent) {
  const p = { name, parent: parent || null, faces: [] };
  m.parts.push(p);
  return p;
}

/**
 * One flat face.  The winding is enforced against the outward direction, so
 * no face of the kit can come out inside out; a face with no area is an
 * error and stops the build.
 */
function face(p, mat, col, verts, outward) {
  const v = verts.map((q) => [q[0], q[1], q[2]]);
  const n = cross(sub(v[1], v[0]), sub(v[2], v[0]));
  if (len(n) < 1e-9) throw new Error(`${p.name}: degenerate face`);
  const unit = norm(n);
  if (outward && dot(unit, outward) < 0) v.reverse();
  p.faces.push({ mat, col, verts: v });
}
function quad(p, mat, col, a, b, c, d, outward) {
  face(p, mat, col, [a, b, c, d], outward);
}
function tri(p, mat, col, a, b, c, outward) {
  face(p, mat, col, [a, b, c], outward);
}

/** Rotate a point around a centre (XYZ euler, radians). */
function spin(p, c, rx, ry, rz) {
  let [x, y, z] = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  if (rx) { const t = Math.cos(rx) * y - Math.sin(rx) * z; z = Math.sin(rx) * y + Math.cos(rx) * z; y = t; }
  if (ry) { const t = Math.cos(ry) * x + Math.sin(ry) * z; z = -Math.sin(ry) * x + Math.cos(ry) * z; x = t; }
  if (rz) { const t = Math.cos(rz) * x - Math.sin(rz) * y; y = Math.sin(rz) * x + Math.cos(rz) * y; x = t; }
  return [x + c[0], y + c[1], z + c[2]];
}

/** A box that leans over - the diagonal braces of the wooden crate. */
function boxRot(p, mat, col, cx, cy, cz, w, h, d, rx, ry, rz) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const c = [cx, cy, cz];
  const v = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]
  ].map((q) => spin([q[0] + cx, q[1] + cy, q[2] + cz], c, rx, ry, rz));
  const faces = [
    [[4, 5, 6, 7], [0, 1, 0]], [[1, 0, 3, 2], [0, -1, 0]], [[0, 3, 7, 4], [-1, 0, 0]],
    [[3, 2, 6, 7], [1, 0, 0]], [[2, 1, 5, 6], [0, 0, 1]], [[5, 4, 7, 6], [0, 0, -1]]
  ];
  for (const [idx, n] of faces) quad(p, mat, col, v[idx[0]], v[idx[1]], v[idx[2]], v[idx[3]], n);
}

/** A plain box; the sides may take their own paint. */
function box(p, mat, col, cx, cy, cz, w, h, d, opts = {}) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  const side = opts.side ?? col, top = opts.top ?? col, bottom = opts.bottom ?? col;
  quad(p, mat, side, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  quad(p, mat, side, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  quad(p, mat, side, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
  quad(p, mat, side, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  quad(p, mat, top, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
  quad(p, mat, bottom, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
}

/** A box with cut corners - the chamfered look of the reference crates. */
function chamferBox(p, mat, col, cx, cy, cz, w, h, d, c, opts = {}) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const k = Math.min(c, hx * 0.85, hy * 0.85, hz * 0.85);
  const X = (sx, sy, sz) => [cx + sx * hx, cy + sy * (hy - k), cz + sz * (hz - k)];
  const Y = (sx, sy, sz) => [cx + sx * (hx - k), cy + sy * hy, cz + sz * (hz - k)];
  const Z = (sx, sy, sz) => [cx + sx * (hx - k), cy + sy * (hy - k), cz + sz * hz];
  const s = [-1, 1];
  const side = opts.side ?? col, top = opts.top ?? col, bottom = opts.bottom ?? col;
  const edge = opts.edge ?? col, corner = opts.corner ?? col;
  for (const sx of s) quad(p, mat, side, X(sx, -1, -1), X(sx, -1, 1), X(sx, 1, 1), X(sx, 1, -1), [sx, 0, 0]);
  for (const sy of s) quad(p, mat, sy > 0 ? top : bottom, Y(-1, sy, -1), Y(1, sy, -1), Y(1, sy, 1), Y(-1, sy, 1), [0, sy, 0]);
  for (const sz of s) quad(p, mat, side, Z(-1, -1, sz), Z(1, -1, sz), Z(1, 1, sz), Z(-1, 1, sz), [0, 0, sz]);
  for (const sx of s) for (const sy of s)
    quad(p, mat, edge, X(sx, sy, -1), X(sx, sy, 1), Y(sx, sy, 1), Y(sx, sy, -1), [sx, sy, 0]);
  for (const sx of s) for (const sz of s)
    quad(p, mat, edge, X(sx, -1, sz), X(sx, 1, sz), Z(sx, 1, sz), Z(sx, -1, sz), [sx, 0, sz]);
  for (const sy of s) for (const sz of s)
    quad(p, mat, edge, Y(-1, sy, sz), Y(1, sy, sz), Z(1, sy, sz), Z(-1, sy, sz), [0, sy, sz]);
  for (const sx of s) for (const sy of s) for (const sz of s)
    tri(p, mat, corner, X(sx, sy, sz), Y(sx, sy, sz), Z(sx, sy, sz), [sx, sy, sz]);
}

/** A cylinder standing on the floor; cy is the bottom. */
function cyl(p, mat, col, cx, cy, cz, rBot, rTop, h, seg, opts = {}) {
  const y0 = cy, y1 = cy + h;
  const capBot = opts.capBottom !== false, capTop = opts.capTop !== false;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU, am = (a0 + a1) / 2;
    const p0 = [cx + Math.cos(a0) * rBot, y0, cz + Math.sin(a0) * rBot];
    const p1 = [cx + Math.cos(a1) * rBot, y0, cz + Math.sin(a1) * rBot];
    const p2 = [cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop];
    const p3 = [cx + Math.cos(a0) * rTop, y1, cz + Math.sin(a0) * rTop];
    const out = [Math.cos(am), 0, Math.sin(am)];
    if (rTop <= 1e-6) tri(p, mat, col, p0, p1, p3, out);
    else quad(p, mat, col, p0, p1, p2, p3, out);
  }
  const capCol = opts.capColor ?? col;
  if (capBot && rBot > 1e-6) {
    const c0 = [cx, y0, cz];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
      tri(p, mat, capCol, c0, [cx + Math.cos(a1) * rBot, y0, cz + Math.sin(a1) * rBot],
        [cx + Math.cos(a0) * rBot, y0, cz + Math.sin(a0) * rBot], [0, -1, 0]);
    }
  }
  if (capTop && rTop > 1e-6) {
    const c1 = [cx, y1, cz];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) * TAU) / seg;
      tri(p, mat, capCol, c1, [cx + Math.cos(a0) * rTop, y1, cz + Math.sin(a0) * rTop],
        [cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop], [0, 1, 0]);
    }
  }
}

/** A cone standing on the floor. */
function cone(p, mat, col, cx, cy, cz, r, h, seg, opts = {}) {
  cyl(p, mat, col, cx, cy, cz, r, 0, h, seg, { capTop: false, capColor: opts.capColor });
}

/** A flat ring lying in the XZ plane. */
function annulus(p, mat, col, cx, cy, cz, rIn, rOut, seg, outward = [0, 1, 0]) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
    quad(p, mat, col,
      [cx + Math.cos(a0) * rIn, cy, cz + Math.sin(a0) * rIn],
      [cx + Math.cos(a1) * rIn, cy, cz + Math.sin(a1) * rIn],
      [cx + Math.cos(a1) * rOut, cy, cz + Math.sin(a1) * rOut],
      [cx + Math.cos(a0) * rOut, cy, cz + Math.sin(a0) * rOut], outward);
  }
}

/** A ring of square section - the wheel rim, the socket ring of the crystal. */
function ring(p, mat, col, cx, cy, cz, r, t, seg, opts = {}) {
  const rIn = r - t / 2, rOut = r + t / 2, y0 = cy - t / 2, y1 = cy + t / 2;
  const tilt = opts.tilt || 0;            /* lean the ring around X */
  const at = (a, rad, y) => {
    const q = [cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad];
    return tilt ? spin(q, [cx, cy, cz], tilt, 0, 0) : q;
  };
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU, am = (a0 + a1) / 2;
    const out = [Math.cos(am), 0, Math.sin(am)];
    const inw = [-Math.cos(am), 0, -Math.sin(am)];
    quad(p, mat, col, at(a0, rOut, y0), at(a1, rOut, y0), at(a1, rOut, y1), at(a0, rOut, y1), out);
    quad(p, mat, col, at(a1, rIn, y0), at(a0, rIn, y0), at(a0, rIn, y1), at(a1, rIn, y1), inw);
    quad(p, mat, col, at(a0, rIn, y1), at(a1, rIn, y1), at(a1, rOut, y1), at(a0, rOut, y1), [0, 1, 0]);
    quad(p, mat, col, at(a1, rIn, y0), at(a0, rIn, y0), at(a0, rOut, y0), at(a1, rOut, y0), [0, -1, 0]);
  }
}

/** A low-poly ball; used for the smoke and for the ore. */
function ball(p, mat, col, cx, cy, cz, r, seg, rings) {
  const y0 = cy - r, y1 = cy + r;
  const point = (i, j) => {
    const phi = (j / rings) * Math.PI, th = (i / seg) * TAU;
    return [cx + r * Math.sin(phi) * Math.cos(th), cy + r * Math.cos(phi), cz + r * Math.sin(phi) * Math.sin(th)];
  };
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
      const am = (i + 0.5) / seg * TAU, pm = ((j + 0.5) / rings) * Math.PI;
      const out = [Math.sin(pm) * Math.cos(am), Math.cos(pm), Math.sin(pm) * Math.sin(am)];
      if (j === 0) tri(p, mat, col, a, d, c, out);
      else if (j === rings - 1) tri(p, mat, col, a, d, b, out);
      else quad(p, mat, col, a, b, c, d, out);
    }
  }
  void y0; void y1;
}

/** A chunk of rock: a jittered octahedron, eight triangles. */
function rock(p, mat, col, cx, cy, cz, rx, ry, rz, rand) {
  const v = [
    [rx, 0, 0], [-rx, 0, 0], [0, ry, 0], [0, -ry, 0], [0, 0, rz], [0, 0, -rz]
  ].map((q) => {
    const j = 0.72 + rand() * 0.5;
    return [cx + q[0] * j, cy + q[1] * j, cz + q[2] * j];
  });
  const f = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
  for (const [a, b, c] of f) {
    const out = norm([v[a][0] - cx, v[a][1] - cy, v[a][2] - cz]);
    tri(p, mat, col, v[a], v[b], v[c], out);
  }
}

/** A tube between two points - the pipes of the reference and the barrels. */
function tube(p, mat, col, a, b, r, seg) {
  const dir = norm(sub(b, a));
  const up = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(dir, up)), v = cross(dir, u);
  const ringAt = (base, t) => {
    const c = [base[0] + dir[0] * t, base[1] + dir[1] * t, base[2] + dir[2] * t];
    const out = [];
    for (let i = 0; i < seg; i++) {
      const ang = (i / seg) * TAU;
      const cu = Math.cos(ang) * r, cv = Math.sin(ang) * r;
      out.push([c[0] + u[0] * cu + v[0] * cv, c[1] + u[1] * cu + v[1] * cv, c[2] + u[2] * cu + v[2] * cv]);
    }
    return out;
  };
  const r0 = ringAt(a, 0), r1 = ringAt(b, len(sub(b, a)));
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    const am = ((i + 0.5) / seg) * TAU;
    const out = norm([u[0] * Math.cos(am) + v[0] * Math.sin(am), u[1] * Math.cos(am) + v[1] * Math.sin(am), u[2] * Math.cos(am) + v[2] * Math.sin(am)]);
    quad(p, mat, col, r0[i], r0[j], r1[j], r1[i], out);
  }
}

/** A leaf blade: two crossed quads, the cheap way of a plant from above. */
function blade(p, mat, col, x, y, z, w, h, yaw, lean) {
  const cx = Math.cos(yaw), sz = Math.sin(yaw);
  const lx = -sz, lz = cx;
  const tipX = x + lx * lean * h * 0.5, tipZ = z + lz * lean * h * 0.5;
  quad(p, mat, col, [x - cx * w / 2, y, z - sz * w / 2], [x + cx * w / 2, y, z + sz * w / 2],
    [tipX + cx * w * 0.18, y + h, tipZ + sz * w * 0.18], [tipX - cx * w * 0.18, y + h, tipZ - sz * w * 0.18], null);
  quad(p, mat, col, [x - lx * w / 2, y, z - lz * w / 2], [x + lx * w / 2, y, z + lz * w / 2],
    [tipX + lx * w * 0.18, y + h, tipZ + lz * w * 0.18], [tipX - lx * w * 0.18, y + h, tipZ - lz * w * 0.18], null);
}

/* =========================================================== the 23 props == */

function crateRusted() {
  const m = model('crate_rusted', { category: 'portable', size: [0.8, 0.74, 0.8] });
  const p = part(m, 'crate_rusted');
  const w = 0.8, h = 0.68, d = 0.8;
  chamferBox(p, 'steelDull', C.rust, 0, h / 2, 0, w, h, d, 0.055, {
    top: C.rustDark, bottom: C.rustDark, edge: C.rustBright, corner: C.rustDark
  });
  /* the lid seam and a lid plate */
  box(p, 'steel', C.rustDark, 0, h - 0.03, 0, w + 0.02, 0.05, d + 0.02);
  box(p, 'steelDull', C.rust, 0, h + 0.015, 0, w - 0.12, 0.04, d - 0.12);
  /* corrugation ribs on the four sides */
  for (const sx of [-1, 1]) for (const k of [-1, 1])
    box(p, 'steelDull', C.rustDark, sx * (w / 2 + 0.005), h / 2, k * 0.18, 0.03, h - 0.12, 0.1);
  for (const sz of [-1, 1]) for (const k of [-1, 1])
    box(p, 'steelDull', C.rustDark, k * 0.18, h / 2, sz * (d / 2 + 0.005), 0.1, h - 0.12, 0.03);
  /* corner brackets and a latch */
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.05), h / 2, sz * (d / 2 - 0.05), 0.07, h - 0.06, 0.07);
  box(p, 'steel', C.steelLight, 0, h * 0.55, d / 2 + 0.02, 0.16, 0.1, 0.04);
  box(p, 'steel', C.steelLight, 0, h * 0.55, d / 2 + 0.045, 0.05, 0.14, 0.03);
  return m;
}

function crateSteel() {
  const m = model('crate_steel', { category: 'portable', size: [0.82, 0.6, 0.82] });
  const p = part(m, 'crate_steel');
  const w = 0.82, h = 0.52, d = 0.82;
  chamferBox(p, 'steel', C.steelDark, 0, h / 2, 0, w, h, d, 0.045, {
    top: C.steelMid, bottom: C.steelDark, edge: C.steelMid, corner: C.gunmetal
  });
  /* the diamond-plate lid of the reference, with two thin straps */
  box(p, 'steel', C.steelMid, 0, h + 0.025, 0, w - 0.06, 0.05, d - 0.06);
  box(p, 'steel', C.steelLight, 0, h + 0.055, 0, w - 0.24, 0.02, 0.045);
  box(p, 'steel', C.steelLight, 0, h + 0.055, 0, 0.045, 0.02, d - 0.24);
  /* the rivets along the straps */
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'steel', C.gunmetal, sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06), 0.08, h - 0.04, 0.08);
  /* a handle on the front */
  box(p, 'steel', C.steelLight, 0, h * 0.72, d / 2 + 0.02, 0.24, 0.05, 0.04);
  box(p, 'steel', C.steelLight, 0, h * 0.72, d / 2 + 0.055, 0.05, 0.11, 0.03);
  return m;
}

function crateWood() {
  const m = model('crate_wood', { category: 'portable', size: [0.84, 0.72, 0.84] });
  const p = part(m, 'crate_wood');
  const w = 0.84, h = 0.72, d = 0.84;
  /* four corner posts */
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'wood', C.woodDark, sx * (w / 2 - 0.05), h / 2, sz * (d / 2 - 0.05), 0.1, h, 0.1);
  /* three slats per side */
  for (const k of [-1, 0, 1]) {
    const y = 0.12 + (k + 1) * 0.2;
    for (const sz of [-1, 1]) box(p, 'wood', k === 0 ? C.wood : C.woodLight, 0, y, sz * (d / 2 - 0.02), w - 0.12, 0.17, 0.04);
    for (const sx of [-1, 1]) box(p, 'wood', k === 0 ? C.wood : C.woodLight, sx * (w / 2 - 0.02), y, 0, 0.04, 0.17, d - 0.12);
  }
  /* lid slats and two braces */
  for (const k of [-1, 0, 1]) box(p, 'wood', C.woodLight, 0, h + 0.02, k * 0.26, w - 0.1, 0.04, 0.22);
  for (const sz of [-1, 1]) {
    const len = Math.hypot(w - 0.2, h - 0.2);
    const ang = Math.atan2(h - 0.2, w - 0.2);
    for (const s of [-1, 1]) {
      boxRot(p, 'wood', C.woodDark, s * 0.0, h / 2, sz * (d / 2 + 0.01), len, 0.07, 0.03, 0, 0, s * ang);
    }
  }
  return m;
}

function barrelWater() {
  const m = model('barrel_water', { category: 'portable', size: [0.56, 0.88, 0.56] });
  const p = part(m, 'barrel_water');
  cyl(p, 'steel', C.steelBlue, 0, 0, 0, 0.26, 0.26, 0.82, 10, { capBottom: false });
  /* the belly of the drum */
  cyl(p, 'steel', C.steelBlue, 0, 0.28, 0, 0.28, 0.28, 0.26, 10, { capBottom: false, capTop: false });
  /* two hoops */
  ring(p, 'steel', C.steelDark, 0, 0.12, 0, 0.275, 0.035, 10);
  ring(p, 'steel', C.steelDark, 0, 0.62, 0, 0.275, 0.035, 10);
  /* the lid with the water rim and a spigot */
  cyl(p, 'steel', C.steelLight, 0, 0.82, 0, 0.25, 0.25, 0.05, 10, { capBottom: false });
  annulus(p, 'water', C.water, 0, 0.872, 0, 0.13, 0.2, 10);
  box(p, 'steel', C.steelLight, 0, 0.14, 0.27, 0.08, 0.08, 0.09);
  box(p, 'steel', C.brass, 0, 0.11, 0.33, 0.05, 0.05, 0.06);
  return m;
}

function barrelsFood() {
  const m = model('barrels_food', { category: 'portable', size: [0.78, 0.42, 0.78] });
  const p = part(m, 'barrels_food');
  const w = 0.78, d = 0.78;
  /* the tray of the reference */
  box(p, 'steel', C.steelDark, 0, 0.03, 0, w, 0.06, d);
  for (const sx of [-1, 1]) box(p, 'steel', C.steelMid, sx * (w / 2 - 0.02), 0.14, 0, 0.04, 0.22, d);
  for (const sz of [-1, 1]) box(p, 'steel', C.steelMid, 0, 0.14, sz * (d / 2 - 0.02), w, 0.22, 0.04);
  /* four canisters */
  const jars = [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]];
  for (const [jx, jz] of jars) {
    cyl(p, 'steelDull', C.foodCream, jx, 0.06, jz, 0.12, 0.12, 0.28, 8, { capBottom: false });
    cyl(p, 'paint', C.food, jx, 0.12, jz, 0.123, 0.123, 0.14, 8, { capBottom: false, capTop: false });
    cyl(p, 'steel', C.rustDark, jx, 0.34, jz, 0.125, 0.11, 0.04, 8, { capBottom: false });
  }
  return m;
}

function scrapPile() {
  const m = model('scrap_pile', { category: 'portable', size: [0.9, 0.6, 0.9] });
  const p = part(m, 'scrap_pile');
  const rand = rng(3601);
  const pieces = [
    [0.0, 0.09, 0.0, 0.56, 0.16, 0.2, 0.3, 0.1, C.rust],
    [0.16, 0.2, -0.1, 0.46, 0.12, 0.14, -0.2, 0.6, C.steelDark],
    [-0.14, 0.16, 0.09, 0.4, 0.12, 0.16, 0.15, -0.4, C.rustDark],
    [0.05, 0.3, 0.18, 0.34, 0.1, 0.12, 0.5, 0.25, C.steelMid],
    [-0.2, 0.24, -0.13, 0.28, 0.12, 0.1, 0.1, 0.9, C.rustBright],
    [0.21, 0.12, 0.14, 0.26, 0.14, 0.12, 0.8, -0.3, C.gunmetal],
    [-0.05, 0.26, -0.21, 0.24, 0.1, 0.1, 0.6, 1.2, C.rust]
  ];
  for (const [x, y, z, w, h, d, rx, ry, col] of pieces) {
    const c = [x, y, z];
    const v = [
      [-w / 2, -h / 2, -d / 2], [w / 2, -h / 2, -d / 2], [w / 2, -h / 2, d / 2], [-w / 2, -h / 2, d / 2],
      [-w / 2, h / 2, -d / 2], [w / 2, h / 2, -d / 2], [w / 2, h / 2, d / 2], [-w / 2, h / 2, d / 2]
    ].map((q) => spin([q[0] + x, q[1] + y, q[2] + z], c, rx, ry, 0));
    const faces = [
      [[4, 5, 6, 7], [0, 1, 0]], [[1, 0, 3, 2], [0, -1, 0]], [[0, 3, 7, 4], [-1, 0, 0]],
      [[3, 2, 6, 7], [1, 0, 0]], [[2, 1, 5, 6], [0, 0, 1]], [[5, 4, 7, 6], [0, 0, -1]]
    ];
    for (const [idx, n] of faces) quad(p, 'steelDull', col, v[idx[0]], v[idx[1]], v[idx[2]], v[idx[3]], n);
  }
  /* a bent pipe on top of the heap */
  tube(p, 'steel', C.steelMid, [0.09, 0.44, -0.09], [0.3, 0.5, 0.05], 0.035, 6);
  tube(p, 'steel', C.steelMid, [0.3, 0.5, 0.05], [0.37, 0.36, 0.18], 0.035, 6);
  /* a few shards */
  for (let i = 0; i < 4; i++) {
    const a = rand() * TAU, r = 0.16 + rand() * 0.18;
    box(p, 'steel', rand() > 0.5 ? C.rust : C.steelDark, Math.cos(a) * r, 0.04, Math.sin(a) * r,
      0.13 + rand() * 0.09, 0.05, 0.09 + rand() * 0.07);
  }
  return m;
}

function oreHeap() {
  const m = model('ore_heap', { category: 'portable', size: [0.84, 0.46, 0.84] });
  const p = part(m, 'ore_heap');
  const rand = rng(3602);
  /* the pan the ore sits in */
  box(p, 'steelDull', C.steelDark, 0, 0.04, 0, 0.84, 0.08, 0.84);
  for (const sx of [-1, 1]) box(p, 'steelDull', C.steelMid, sx * 0.41, 0.12, 0, 0.03, 0.1, 0.84);
  for (const sz of [-1, 1]) box(p, 'steelDull', C.steelMid, 0, 0.12, sz * 0.41, 0.84, 0.1, 0.03);
  /* the ore itself */
  const lumps = [
    [0.0, 0.2, 0.0, 0.19, 0.14, 0.17], [0.22, 0.15, 0.1, 0.14, 0.11, 0.12],
    [-0.18, 0.15, -0.13, 0.15, 0.1, 0.13], [0.06, 0.16, -0.24, 0.12, 0.09, 0.11],
    [-0.24, 0.13, 0.19, 0.12, 0.08, 0.11], [0.25, 0.12, -0.17, 0.11, 0.08, 0.1],
    [0.04, 0.3, 0.05, 0.12, 0.1, 0.11], [-0.1, 0.27, -0.06, 0.1, 0.08, 0.09]
  ];
  for (const [x, y, z, rx, ry, rz] of lumps)
    rock(p, 'stone', rand() > 0.45 ? C.stone : C.stoneDark, x, y, z, rx, ry, rz, rand);
  /* a few ore veins catching the light */
  for (let i = 0; i < 4; i++) {
    const a = rand() * TAU;
    rock(p, 'stone', i % 2 ? C.brass : C.rustBright, Math.cos(a) * 0.16, 0.24 + rand() * 0.1, Math.sin(a) * 0.16, 0.07, 0.05, 0.07, rand);
  }
  return m;
}

function shelfStorage() {
  const m = model('shelf_storage', { category: 'room', size: [1.7, 1.86, 0.56] });
  const p = part(m, 'shelf_storage');
  const w = 1.7, h = 1.86, d = 0.56;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.04), h / 2, sz * (d / 2 - 0.04), 0.08, h, 0.08);
  for (const k of [0, 1, 2]) {
    const y = 0.42 + k * 0.62;
    box(p, 'steel', C.steelMid, 0, y, 0, w, 0.05, d);
    box(p, 'steel', C.steelDark, 0, y - 0.06, 0, w - 0.06, 0.06, d - 0.1);
  }
  /* back braces */
  for (const sx of [-1, 1]) {
    const a = [sx * (w / 2 - 0.04), 0.1, -d / 2 + 0.04], b = [sx * (w / 2 - 0.04), h - 0.1, -d / 2 + 0.04];
    quad(p, 'steel', C.rust, [a[0] - 0.03, a[1], a[2]], [a[0] + 0.03, a[1], a[2]], [b[0] + 0.03, b[1], b[2]], [b[0] - 0.03, b[1], b[2]], [0, 0, -1]);
    quad(p, 'steel', C.rust, [a[0] - 0.03, a[1], a[2] - 0.02], [a[0] + 0.03, a[1], a[2] - 0.02], [b[0] + 0.03, b[1], b[2] - 0.02], [b[0] - 0.03, b[1], b[2] - 0.02], [0, 0, -1]);
  }
  /* cargo on the shelves */
  box(p, 'steelDull', C.rust, -0.45, 0.62, 0.02, 0.4, 0.34, 0.36);
  box(p, 'steelDull', C.rustDark, -0.45, 0.79, 0.02, 0.42, 0.03, 0.38);
  box(p, 'wood', C.wood, 0.35, 1.42, 0, 0.44, 0.32, 0.38);
  cyl(p, 'steelDull', C.steelBlue, 0.62, 1.04, 0.02, 0.13, 0.13, 0.3, 8, { capBottom: false });
  return m;
}

function hydroBed(stage) {
  const name = `hydro_bed_${stage}`;
  const m = model(name, { category: 'room', size: [1.56, 0.9, 0.74], stage });
  const p = part(m, name);
  const w = 1.56, d = 0.74, h = 0.52;
  chamferBox(p, 'steel', C.steelMid, 0, h / 2, 0, w, h, d, 0.04, {
    top: C.steelDark, bottom: C.steelDark, edge: C.steelLight, corner: C.steelDark
  });
  /* the soil bed */
  box(p, 'stone', C.soil, 0, h - 0.02, 0, w - 0.16, 0.06, d - 0.16);
  /* the teal grow strip of the reference */
  box(p, 'glowTeal', C.screenTeal, 0, h - 0.06, d / 2 + 0.005, w - 0.28, 0.035, 0.02);
  /* the legs */
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.1), 0.03, sz * (d / 2 - 0.1), 0.07, 0.06, 0.07);
  /* the plants - three stages of the same bed */
  const rand = rng(3610 + stage);
  const spots = [];
  for (let i = 0; i < 6; i++) {
    const x = -0.56 + (i % 3) * 0.56 + (rand() - 0.5) * 0.1;
    const z = (i < 3 ? -0.16 : 0.16) + (rand() - 0.5) * 0.08;
    spots.push([x, z]);
  }
  for (const [x, z] of spots) {
    if (stage === 1) {
      blade(p, 'leaf', C.leafLight, x, h, z, 0.07, 0.13, rand() * TAU, 0.5);
      blade(p, 'leaf', C.leaf, x, h, z, 0.06, 0.1, rand() * TAU, -0.4);
    } else if (stage === 2) {
      blade(p, 'leaf', C.leafDark, x, h, z, 0.1, 0.22, rand() * TAU, 0.55);
      blade(p, 'leaf', C.leaf, x, h, z, 0.09, 0.26, rand() * TAU, -0.35);
      blade(p, 'leaf', C.leafLight, x, h, z, 0.07, 0.18, rand() * TAU, 0.2);
    } else {
      blade(p, 'leaf', C.leafDark, x, h, z, 0.12, 0.3, rand() * TAU, 0.6);
      blade(p, 'leaf', C.leaf, x, h, z, 0.11, 0.36, rand() * TAU, -0.4);
      blade(p, 'leaf', C.leafLight, x, h, z, 0.09, 0.28, rand() * TAU, 0.15);
      blade(p, 'leaf', C.leaf, x, h + 0.1, z, 0.08, 0.22, rand() * TAU, 0.1);
    }
  }
  return m;
}

function waterFilter() {
  const m = model('water_filter', { category: 'room', size: [0.74, 1.62, 0.74] });
  const p = part(m, 'water_filter');
  /* the tank */
  cyl(p, 'steel', C.steelMid, 0, 0.14, 0, 0.32, 0.32, 0.1, 10, { capBottom: false });
  cyl(p, 'steel', C.steelLight, 0, 0.24, 0, 0.3, 0.3, 0.82, 10, { capBottom: false, capTop: false });
  cyl(p, 'steel', C.steelMid, 0, 1.06, 0, 0.3, 0.22, 0.14, 10, { capBottom: false });
  cyl(p, 'steel', C.steelDark, 0, 1.2, 0, 0.1, 0.1, 0.08, 8, { capBottom: false });
  /* the teal sight glass */
  box(p, 'glowTeal', C.screenTeal, 0, 0.62, 0.305, 0.06, 0.5, 0.02);
  box(p, 'steel', C.steelDark, 0, 0.62, 0.3, 0.1, 0.56, 0.02);
  /* the pipes */
  tube(p, 'steel', C.steelDark, [0.2, 0.16, 0], [0.42, 0.16, 0], 0.05, 6);
  tube(p, 'steel', C.steelDark, [0.42, 0.16, 0], [0.42, 0.16, 0.3], 0.05, 6);
  tube(p, 'steel', C.steelDark, [-0.2, 1.1, -0.1], [-0.2, 1.45, -0.1], 0.045, 6);
  tube(p, 'steel', C.steelDark, [-0.2, 1.45, -0.1], [-0.42, 1.45, -0.1], 0.045, 6);
  /* the valve wheel */
  ring(p, 'steel', C.brass, 0.2, 1.32, 0, 0.12, 0.03, 8);
  box(p, 'steel', C.brass, 0.2, 1.32, 0, 0.2, 0.02, 0.02);
  box(p, 'steel', C.brass, 0.2, 1.32, 0, 0.02, 0.2, 0.02);
  /* the gauge */
  cyl(p, 'steel', C.steelDark, 0, 1.24, 0.3, 0.09, 0.09, 0.05, 8, { capBottom: false });
  annulus(p, 'glowGreen', C.glowGreen, 0, 1.29, 0.3, 0.04, 0.07, 8);
  return m;
}

function workbench() {
  const m = model('workbench', { category: 'room', size: [1.62, 0.94, 0.74] });
  const p = part(m, 'workbench');
  const w = 1.62, d = 0.74;
  box(p, 'steel', C.steelMid, 0, 0.88, 0, w, 0.08, d);
  box(p, 'steel', C.steelDark, 0, 0.83, 0, w - 0.08, 0.03, d - 0.08);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.08), 0.42, sz * (d / 2 - 0.08), 0.09, 0.84, 0.09);
  box(p, 'steel', C.steelDark, 0, 0.28, 0, w - 0.22, 0.04, d - 0.22);
  /* the tool board at the back */
  box(p, 'steelDull', C.rustDark, 0, 1.12, -d / 2 + 0.03, w - 0.2, 0.4, 0.04);
  for (const sx of [-1, 1]) box(p, 'steel', C.steelDark, sx * (w / 2 - 0.14), 1.12, -d / 2 + 0.05, 0.05, 0.44, 0.05);
  /* the tools on the board */
  box(p, 'steel', C.steelLight, -0.42, 1.16, -d / 2 + 0.06, 0.06, 0.24, 0.03);
  box(p, 'steel', C.steelLight, -0.24, 1.12, -d / 2 + 0.06, 0.05, 0.14, 0.03);
  box(p, 'steel', C.brass, 0.32, 1.14, -d / 2 + 0.06, 0.22, 0.06, 0.03);
  box(p, 'steel', C.steelLight, 0.56, 1.2, -d / 2 + 0.06, 0.07, 0.18, 0.03);
  /* the vice and a toolbox on the bench */
  box(p, 'steel', C.gunmetal, -0.5, 0.97, 0.16, 0.24, 0.1, 0.16);
  box(p, 'steel', C.steelLight, -0.5, 1.02, 0.26, 0.2, 0.04, 0.06);
  box(p, 'steelDull', C.rust, 0.5, 0.99, -0.05, 0.3, 0.14, 0.2);
  box(p, 'steel', C.steelDark, 0.5, 1.06, -0.05, 0.32, 0.03, 0.22);
  /* a couple of loose parts */
  cyl(p, 'steel', C.brass, 0.08, 0.92, 0.1, 0.06, 0.06, 0.1, 6, { capBottom: false });
  box(p, 'steel', C.steelLight, -0.1, 0.94, -0.16, 0.2, 0.04, 0.1);
  return m;
}

function bunkBed() {
  const m = model('bunk_bed', { category: 'room', size: [2.0, 1.72, 0.86] });
  const p = part(m, 'bunk_bed');
  const w = 2.0, d = 0.86;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.05), 0.86, sz * (d / 2 - 0.05), 0.09, 1.72, 0.09);
  /* the two mattresses of the reference */
  chamferBox(p, 'cloth', C.navy, 0, 0.5, 0, w - 0.22, 0.2, d - 0.14, 0.05, {
    top: C.navy, bottom: C.leather, edge: C.leather, corner: C.leather
  });
  chamferBox(p, 'cloth', C.navy, 0, 1.26, 0, w - 0.22, 0.2, d - 0.14, 0.05, {
    top: C.navy, bottom: C.leather, edge: C.leather, corner: C.leather
  });
  /* the folded blankets */
  box(p, 'cloth', C.paintTeal, -0.45, 0.64, 0, 0.5, 0.08, d - 0.2);
  box(p, 'cloth', C.paintOrange, 0.4, 1.4, 0, 0.46, 0.08, d - 0.2);
  /* the pillows */
  chamferBox(p, 'cloth', C.paintCream, -0.76, 0.66, 0, 0.34, 0.12, 0.5, 0.04);
  chamferBox(p, 'cloth', C.paintCream, -0.76, 1.42, 0, 0.34, 0.12, 0.5, 0.04);
  /* the side rails and the ladder */
  for (const k of [0, 1]) {
    box(p, 'steel', C.steelMid, 0, 0.62 + k * 0.76, -d / 2 + 0.05, w - 0.2, 0.04, 0.04);
    box(p, 'steel', C.steelMid, 0, 0.74 + k * 0.76, -d / 2 + 0.05, w - 0.2, 0.04, 0.04);
  }
  for (const sx of [-1, 1]) box(p, 'steel', C.steelMid, sx * (w / 2 - 0.16), 0.9, d / 2 - 0.05, 0.05, 1.5, 0.05);
  for (let i = 0; i < 4; i++) box(p, 'steel', C.steelLight, w / 2 - 0.16, 0.35 + i * 0.36, d / 2 - 0.05, 0.42, 0.04, 0.04);
  /* a small lamp on the frame */
  box(p, 'glowYellow', C.flame, -0.86, 1.02, -d / 2 + 0.12, 0.1, 0.06, 0.08);
  return m;
}

function messTable() {
  const m = model('mess_table', { category: 'room', size: [2.1, 0.86, 1.06] });
  const p = part(m, 'mess_table');
  const w = 2.1, d = 0.98;
  box(p, 'wood', C.wood, 0, 0.76, 0, w, 0.06, d);
  box(p, 'wood', C.woodDark, 0, 0.71, 0, w - 0.1, 0.04, d - 0.1);
  for (const sx of [-1, 1]) {
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.18), 0.36, 0, 0.08, 0.72, d - 0.2);
    box(p, 'steel', C.steelDark, sx * (w / 2 - 0.18), 0.04, 0, 0.34, 0.05, d - 0.2);
  }
  /* the benches */
  for (const sz of [-1, 1]) {
    box(p, 'wood', C.woodLight, 0, 0.44, sz * (d / 2 + 0.14), w - 0.3, 0.05, 0.26);
    for (const sx of [-1, 1]) box(p, 'steel', C.steelDark, sx * (w / 2 - 0.3), 0.22, sz * (d / 2 + 0.14), 0.06, 0.44, 0.2);
  }
  /* the dishes of the reference */
  for (const [bx, bz] of [[-0.6, -0.2], [0.1, 0.22], [0.66, -0.16]]) {
    cyl(p, 'paint', C.paintCream, bx, 0.79, bz, 0.11, 0.13, 0.05, 8, { capBottom: false });
    annulus(p, 'paint', C.paintCream, bx, 0.84, bz, 0.05, 0.1, 8);
  }
  cyl(p, 'paint', C.steelLight, -0.1, 0.79, -0.28, 0.07, 0.06, 0.18, 8, { capBottom: false });
  cyl(p, 'paint', C.rustDark, 0.42, 0.79, 0.3, 0.06, 0.05, 0.15, 8, { capBottom: false });
  /* a lantern in the middle */
  box(p, 'glowYellow', C.flame, 0.0, 0.86, 0.0, 0.1, 0.08, 0.1);
  box(p, 'steel', C.steelDark, 0.0, 0.79, 0.0, 0.13, 0.04, 0.13);
  return m;
}

function weaponRack() {
  const m = model('weapon_rack', { category: 'room', size: [1.3, 1.82, 0.42] });
  const p = part(m, 'weapon_rack');
  const w = 1.3;
  for (const sx of [-1, 1]) box(p, 'steel', C.steelDark, sx * (w / 2 - 0.06), 0.91, 0, 0.1, 1.82, 0.34);
  box(p, 'steel', C.steelMid, 0, 1.76, 0, w, 0.08, 0.22);
  box(p, 'steel', C.steelMid, 0, 0.12, 0, w, 0.06, 0.36);
  /* four rifles standing in the rack */
  for (let i = 0; i < 4; i++) {
    const x = -0.45 + i * 0.3;
    box(p, 'gunmetal', C.steelMid, x, 1.08, 0.02, 0.1, 0.62, 0.07);      /* the receiver */
    cyl(p, 'gunmetal', C.gunmetal, x, 1.34, 0.02, 0.035, 0.035, 0.44, 6, { capBottom: false });
    box(p, 'gunmetal', C.gunmetal, x, 0.72, 0.02, 0.09, 0.5, 0.07);       /* the barrel shroud */
    box(p, 'wood', C.woodDark, x, 0.5, 0.02, 0.1, 0.34, 0.08);           /* the stock */
    box(p, 'gunmetal', C.gunmetal, x, 0.94, 0.06, 0.07, 0.2, 0.05);      /* the magazine */
    box(p, 'steel', C.steelLight, x, 1.3, 0.06, 0.04, 0.07, 0.03);      /* the sight */
    box(p, 'steel', C.brass, x, 1.52, 0.06, 0.1, 0.05, 0.05);            /* the clip */
  }
  /* the clips that hold them */
  box(p, 'steel', C.steelDark, 0, 1.56, 0.02, w - 0.2, 0.06, 0.1);
  return m;
}

function reactorCrystal() {
  const m = model('reactor_crystal', { category: 'room', size: [1.0, 1.42, 1.0] });
  const p = part(m, 'reactor_crystal');
  /* the pedestal */
  cyl(p, 'steelDull', C.steelDark, 0, 0, 0, 0.42, 0.42, 0.1, 10, { capBottom: false });
  cyl(p, 'steel', C.steelMid, 0, 0.1, 0, 0.36, 0.3, 0.5, 10, { capBottom: false, capTop: false });
  cyl(p, 'steelDull', C.steelDark, 0, 0.6, 0, 0.34, 0.34, 0.08, 10, { capBottom: false });
  /* the socket ring that holds the crystal */
  ring(p, 'steel', C.steelLight, 0, 0.72, 0, 0.3, 0.09, 8);
  /* four struts leaning in */
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    const bx = Math.cos(a) * 0.27, bz = Math.sin(a) * 0.27;
    const tx = Math.cos(a) * 0.19, tz = Math.sin(a) * 0.19;
    const px = -Math.sin(a) * 0.035, pz = Math.cos(a) * 0.035;
    const v = [
      [bx + px, 0.6, bz + pz], [bx - px, 0.6, bz - pz],
      [tx - px, 1.06, tz - pz], [tx + px, 1.06, tz + pz]
    ];
    quad(p, 'steel', C.steelMid, v[0], v[1], v[2], v[3], [Math.cos(a), 0.2, Math.sin(a)]);
    quad(p, 'steel', C.steelDark, v[3], v[2], v[1], v[0], [-Math.cos(a), -0.2, -Math.sin(a)]);
  }
  /* the crystal itself: a cluster of glowing shards */
  const shards = [
    [0.0, 0.66, 0.0, 0.17, 0.62, 5],
    [0.2, 0.66, 0.07, 0.1, 0.34, 5],
    [-0.16, 0.66, 0.13, 0.085, 0.26, 4],
    [0.05, 0.66, -0.17, 0.08, 0.3, 4]
  ];
  for (const [sx, sy, sz, r, hgt, seg] of shards) {
    const bottom = [], top = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU + 0.3;
      bottom.push([sx + Math.cos(a) * r, sy, sz + Math.sin(a) * r]);
      top.push([sx + Math.cos(a) * r * 0.45, sy + hgt, sz + Math.sin(a) * r * 0.45]);
    }
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg, am = ((i + 0.5) / seg) * TAU;
      quad(p, 'glowOrange', C.ember, bottom[i], bottom[j], top[j], top[i], [Math.cos(am), 0.15, Math.sin(am)]);
    }
    for (let i = 1; i < seg - 1; i++) tri(p, 'glowOrange', C.flame, top[0], top[i], top[i + 1], [0, 1, 0]);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      tri(p, 'glowOrange', C.ember, [sx, sy - 0.1, sz], bottom[j], bottom[i], [0, -1, 0]);
    }
  }
  /* the glow pool on the pedestal */
  annulus(p, 'glowOrange', C.ember, 0, 0.69, 0, 0.16, 0.3, 10);
  return m;
}

function monitorConsole() {
  const m = model('monitor_console', { category: 'room', size: [0.98, 1.28, 0.72] });
  const p = part(m, 'monitor_console');
  /* the base of the reference terminal */
  box(p, 'steel', C.steelDark, 0, 0.05, 0, 0.66, 0.1, 0.56);
  chamferBox(p, 'steel', C.steelMid, 0, 0.42, -0.04, 0.56, 0.64, 0.44, 0.04, {
    top: C.steelDark, bottom: C.steelDark, edge: C.steelLight, corner: C.steelDark
  });
  /* the screen, a teal glow */
  box(p, 'glowTeal', C.screenTeal, 0, 0.58, 0.19, 0.42, 0.3, 0.02);
  box(p, 'steel', C.black, 0, 0.58, 0.185, 0.46, 0.34, 0.02);
  /* the buttons of the reference console */
  const keys = [
    [-0.14, 0.86, 0.19, C.glowGreen], [0.02, 0.86, 0.19, C.glowRed], [0.18, 0.86, 0.19, C.glowOrange],
    [-0.14, 0.94, 0.19, C.glowGreen], [0.02, 0.94, 0.19, C.glowYellow], [0.18, 0.94, 0.19, C.glowRed]
  ];
  for (const [kx, ky, kz, col] of keys) {
    box(p, 'steel', C.steelDark, kx, ky - 0.01, kz, 0.1, 0.02, 0.08);
    box(p, 'glowGreen', col, kx, ky, kz + 0.02, 0.06, 0.03, 0.03);
  }
  /* the side vent and the antenna */
  box(p, 'steel', C.black, 0.29, 0.42, -0.04, 0.02, 0.4, 0.3);
  box(p, 'steel', C.steelLight, -0.2, 0.78, -0.1, 0.03, 0.14, 0.03);
  box(p, 'glowTeal', C.screenTeal, -0.2, 0.86, -0.1, 0.02, 0.02, 0.02);
  return m;
}

function helmConsole() {
  const m = model('helm_console', { category: 'workstation', size: [1.34, 1.36, 0.84] });
  const p = part(m, 'helm_console');
  /* the pedestal of the wheel */
  cyl(p, 'steel', C.steelDark, 0, 0, 0, 0.36, 0.32, 0.1, 10, { capBottom: false });
  cyl(p, 'steel', C.steelMid, 0, 0.1, 0, 0.14, 0.12, 0.74, 8, { capBottom: false, capTop: false });
  /* the wheel of the reference helm: a rim, eight spokes and a hub */
  const wheelZ = 0.24, wheelY = 1.0, wheelR = 0.3;
  ring(p, 'steel', C.steelLight, 0, wheelY, wheelZ, wheelR, 0.05, 12, { tilt: Math.PI / 2 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    tube(p, 'steel', C.steelMid, [0, wheelY, wheelZ],
      [Math.cos(a) * (wheelR - 0.02), wheelY + Math.sin(a) * (wheelR - 0.02), wheelZ], 0.022, 4);
  }
  tube(p, 'steel', C.steelLight, [0, wheelY, wheelZ - 0.06], [0, wheelY, wheelZ + 0.07], 0.07, 8);
  /* the console beside the wheel */
  chamferBox(p, 'steel', C.steelMid, 0.46, 0.52, -0.02, 0.46, 1.04, 0.52, 0.04, {
    top: C.steelDark, bottom: C.steelDark, edge: C.steelLight, corner: C.steelDark
  });
  box(p, 'glowTeal', C.screenTeal, 0.46, 0.78, 0.25, 0.34, 0.22, 0.02);
  box(p, 'steel', C.black, 0.46, 0.78, 0.245, 0.38, 0.26, 0.02);
  for (let i = 0; i < 4; i++)
    box(p, i % 2 ? 'glowGreen' : 'glowRed', i % 2 ? C.glowGreen : C.glowRed, 0.46, 0.5 - i * 0.06, 0.25, 0.08, 0.03, 0.02);
  box(p, 'steel', C.steelDark, 0.46, 0.04, -0.02, 0.52, 0.08, 0.58);
  /* the seat behind the wheel */
  box(p, 'cloth', C.navy, 0, 0.52, -0.42, 0.44, 0.1, 0.42);
  box(p, 'cloth', C.navy, 0, 0.86, -0.6, 0.44, 0.6, 0.08);
  cyl(p, 'steel', C.steelDark, 0, 0, -0.42, 0.22, 0.18, 0.44, 8, { capBottom: false });
  return m;
}

function radar() {
  const m = model('radar', { category: 'workstation', size: [1.1, 2.16, 1.1] });
  const p = part(m, 'radar');
  /* the base */
  cyl(p, 'steelDull', C.steelDark, 0, 0, 0, 0.42, 0.36, 0.12, 10, { capBottom: false });
  cyl(p, 'steel', C.steelMid, 0, 0.12, 0, 0.24, 0.18, 1.3, 8, { capBottom: false, capTop: false });
  /* the rotating head */
  cyl(p, 'steel', C.steelLight, 0, 1.42, 0, 0.22, 0.22, 0.18, 8, { capBottom: false });
  /* the dish, leaning forward */
  const dishY = 1.66, tilt = 0.5;
  const c = [0, dishY, 0];
  const ringPts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const q = spin([Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56], [0, 0, 0], tilt, 0, 0);
    ringPts.push([q[0] + c[0], q[1] + c[1], q[2] + c[2]]);
  }
  const hub = spin([0, 0.07, 0], [0, 0, 0], tilt, 0, 0);
  const centre = [hub[0] + c[0], hub[1] + c[1], hub[2] + c[2]];
  for (let i = 0; i < 12; i++) {
    const j = (i + 1) % 12;
    const am = ((i + 0.5) / 12) * TAU;
    const n = spin([Math.cos(am), 0.5, Math.sin(am)], [0, 0, 0], tilt, 0, 0);
    tri(p, 'steel', C.steelLight, centre, ringPts[j], ringPts[i], n);
  }
  /* the rim of the dish */
  for (let i = 0; i < 12; i++) {
    const j = (i + 1) % 12;
    const a = ringPts[i], b = ringPts[j];
    const a2 = [a[0], a[1] - 0.06, a[2]], b2 = [b[0], b[1] - 0.06, b[2]];
    quad(p, 'steel', C.steelDark, a, b, b2, a2, spin([0, 1, 0], [0, 0, 0], tilt, 0, 0));
    quad(p, 'steel', C.gunmetal, a2, b2, b, a, spin([0, -1, 0], [0, 0, 0], tilt, 0, 0));
  }
  box(p, 'steel', C.steelDark, 0, dishY + 0.1, 0.22, 0.16, 0.16, 0.14);
  box(p, 'glowRed', C.glowRed, 0, dishY + 0.19, 0.22, 0.06, 0.06, 0.06);
  /* the struts of the dish */
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    const q = spin([Math.cos(a) * 0.48, 0.08, Math.sin(a) * 0.48], [0, 0, 0], tilt, 0, 0);
    tube(p, 'steel', C.steelMid, [0, dishY - 0.06, 0], [q[0] + c[0], q[1] + c[1], q[2] + c[2]], 0.025, 4);
  }
  return m;
}

function turretPost() {
  const m = model('turret_post', { category: 'workstation', size: [1.14, 1.42, 1.14] });
  const p = part(m, 'turret_post');
  /* the post */
  cyl(p, 'steelDull', C.steelDark, 0, 0, 0, 0.46, 0.42, 0.14, 10, { capBottom: false });
  cyl(p, 'steel', C.steelMid, 0, 0.14, 0, 0.3, 0.28, 0.66, 10, { capBottom: false, capTop: false });
  ring(p, 'steel', C.steelDark, 0, 0.2, 0, 0.31, 0.04, 10);
  /* the head */
  cyl(p, 'steel', C.steelLight, 0, 0.8, 0, 0.32, 0.3, 0.08, 10, { capBottom: false });
  chamferBox(p, 'steel', C.steelMid, 0, 1.02, 0, 0.56, 0.36, 0.6, 0.05, {
    top: C.steelDark, bottom: C.steelDark, edge: C.steelLight, corner: C.steelDark
  });
  /* the shield plate in front */
  box(p, 'steel', C.steelLight, 0, 1.04, 0.32, 0.62, 0.42, 0.05);
  box(p, 'steel', C.steelDark, 0, 1.24, 0.3, 0.5, 0.06, 0.06);
  /* the twin barrels */
  for (const sx of [-1, 1]) {
    tube(p, 'gunmetal', C.gunmetal, [sx * 0.12, 1.0, 0.24], [sx * 0.12, 0.98, 0.76], 0.05, 6);
    box(p, 'gunmetal', C.black, sx * 0.12, 0.98, 0.78, 0.08, 0.08, 0.06);
  }
  /* the sight and the ammo box */
  box(p, 'steel', C.steelDark, 0.2, 1.22, 0.1, 0.12, 0.08, 0.14);
  box(p, 'glowRed', C.glowRed, 0.2, 1.27, 0.16, 0.05, 0.03, 0.03);
  box(p, 'steelDull', C.rustDark, -0.36, 0.4, -0.2, 0.22, 0.2, 0.24);
  return m;
}

function fireSmoke() {
  const m = model('fire_smoke', { category: 'effect', size: [1.0, 1.24, 1.0] });
  const p = part(m, 'fire_smoke');
  /* the coals */
  cyl(p, 'stone', C.coal, 0, 0, 0, 0.32, 0.28, 0.08, 8, { capBottom: false });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.5;
    rock(p, 'stone', C.coal, Math.cos(a) * 0.16, 0.08, Math.sin(a) * 0.16, 0.07, 0.05, 0.07, rng(3620 + i));
  }
  /* the flames: angular shards, not a smooth cone */
  cone(p, 'glowOrange', C.ember, 0, 0.04, 0, 0.22, 0.66, 5);
  cone(p, 'glowYellow', C.flame, 0.06, 0.06, -0.04, 0.12, 0.48, 5);
  cone(p, 'glowOrange', C.ember, -0.14, 0.04, 0.1, 0.11, 0.36, 4);
  cone(p, 'glowYellow', C.flame, 0.12, 0.04, 0.12, 0.09, 0.3, 4);
  /* the smoke */
  ball(p, 'cloth', C.smoke, 0.02, 0.82, 0.02, 0.26, 9, 5);
  ball(p, 'cloth', C.smokeDark, -0.18, 1.04, 0.1, 0.2, 8, 4);
  ball(p, 'cloth', C.smoke, 0.2, 1.12, -0.08, 0.15, 7, 4);
  /* the embers */
  const emberRand = rng(3630);
  for (let i = 0; i < 3; i++) {
    const a = emberRand() * TAU;
    box(p, 'glowOrange', C.flame, Math.cos(a) * 0.3, 0.06, Math.sin(a) * 0.3, 0.04, 0.04, 0.04);
  }
  return m;
}

function breachPatch() {
  const m = model('breach_patch', { category: 'effect', size: [1.1, 0.12, 1.1] });
  const p = part(m, 'breach_patch');
  const rand = rng(3630);
  const seg = 12, rOut = 0.5, rIn = 0.3;
  const outer = [], inner = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU;
    const ro = rOut * (0.82 + rand() * 0.36), ri = rIn * (0.8 + rand() * 0.4);
    outer.push([Math.cos(a) * ro, 0.04, Math.sin(a) * ro]);
    inner.push([Math.cos(a) * ri, 0.04, Math.sin(a) * ri]);
  }
  /* the torn plate */
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    quad(p, 'steelDull', C.rust, outer[i], outer[j], inner[j], inner[i], [0, 1, 0]);
    quad(p, 'steelDull', C.rustDark, outer[i], inner[i], inner[j], outer[j], [0, -1, 0]);
  }
  /* the hole, with the fire below it */
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    tri(p, 'stone', C.coal, [0, -0.03, 0], inner[j], inner[i], [0, 1, 0]);
  }
  annulus(p, 'glowOrange', C.ember, 0, -0.005, 0, 0.07, 0.17, seg);
  /* three bent flaps of hull around the hole */
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.7;
    const x = Math.cos(a) * 0.47, z = Math.sin(a) * 0.47;
    boxRot(p, 'steel', C.steelDark, x, 0.1, z, 0.3, 0.03, 0.22, 0.45, -a, 0);
  }
  return m;
}

/* ================================================================== export == */

/** sRGB hex to a linear RGB triple, for COLOR_0. */
function colorOf(hex) {
  const [r, g, b] = linear(hex);
  return [r, g, b, 1];
}

/**
 * Write the model as GLB: one node per part, one primitive per material,
 * flat normals and the paint in COLOR_0.  No texture, no atlas.
 */
function exportGLB(m) {
  const bin = [], views = [], accessors = [], meshes = [], nodes = [];
  let triangles = 0;
  /* only the materials this model really uses travel with it */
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
        if (!Number.isFinite(n[0]) || !Number.isFinite(n[1]) || !Number.isFinite(n[2]))
          throw new Error(`${m.name}: a face with no area (${f.verts.map((v) => v.join('/')).join(' ')})`);
        /* a face of four corners becomes two triangles of the glTF */
        const at = (v) => {
          const key = `${v.map((q) => q.toFixed(5)).join(',')}|${n.map((q) => q.toFixed(4)).join(',')}|${f.col}`;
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
        if (f.verts.length === 3) {
          idx.push(at(f.verts[0]), at(f.verts[1]), at(f.verts[2]));
        } else {
          const [a, b, c2, d] = f.verts;
          idx.push(at(a), at(b), at(c2));
          idx.push(at(a), at(c2), at(d));
        }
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
    meshes.push({ name: p.name, primitives, extras: { triangleCount: faces3(p) } });
    nodes.push({ name: p.name, mesh: meshes.length - 1 });
  }
  /* the parent links become the node tree */
  for (let i = 0; i < m.parts.length; i++) {
    const parent = m.parts[i].parent;
    if (!parent) continue;
    const pi = m.parts.findIndex((q) => q.name === parent);
    if (pi < 0) continue;
    nodes[pi].children = nodes[pi].children || [];
    nodes[pi].children.push(i);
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
    asset: { version: '2.0', generator: 'T-36 deck-props (pure Node.js)' },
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
  return { bytes: out, triangles, nodes: nodes.map((n) => n.name) };
}

function faces3(p) {
  return p.faces.reduce((s, f) => s + (f.verts.length === 3 ? 1 : 2), 0);
}

/** Lift the whole model so the lowest point of the kit stands on the floor. */
function groundModel(m) {
  let minY = Infinity;
  for (const p of m.parts) for (const f of p.faces) for (const v of f.verts) minY = Math.min(minY, v[1]);
  if (!Number.isFinite(minY)) return m;
  for (const p of m.parts) for (const f of p.faces) for (const v of f.verts) v[1] -= minY;
  return m;
}

/* ==================================================================== main == */

const PROPS = [
  crateRusted, crateSteel, crateWood, barrelWater, barrelsFood, scrapPile, oreHeap,
  shelfStorage, () => hydroBed(1), () => hydroBed(2), () => hydroBed(3), waterFilter,
  workbench, bunkBed, messTable, weaponRack, reactorCrystal, monitorConsole,
  helmConsole, radar, turretPost, fireSmoke, breachPatch
];

const PORTABLE_LIMIT = 400;      /* triangles a carryable prop may cost */
const KIT_LIMIT = 600 * 1024;    /* the whole kit stays under 600 KB */

fs.mkdirSync(LIB, { recursive: true });
const files = [];
let kitBytes = 0, kitTriangles = 0;

for (const build of PROPS) {
  const m = groundModel(build());
  const r = exportGLB(m);
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const p of m.parts) for (const f of p.faces) for (const v of f.verts) {
    for (let k = 0; k < 3; k++) {
      bounds.min[k] = Math.min(bounds.min[k], v[k]);
      bounds.max[k] = Math.max(bounds.max[k], v[k]);
    }
  }
  const size = [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]];
  const rel = `deck_props/${m.name}.glb`;
  const full = path.join(LIB, `${m.name}.glb`);
  fs.writeFileSync(full, r.bytes);
  const carryable = m.meta.category === 'portable';
  if (carryable && r.triangles > PORTABLE_LIMIT)
    throw new Error(`${m.name}: ${r.triangles} triangles, a carryable prop may cost ${PORTABLE_LIMIT}`);
  if (bounds.min[1] < -1e-6)
    throw new Error(`${m.name}: the pivot does not stand on the floor (min y ${bounds.min[1]})`);
  kitBytes += r.bytes.length;
  kitTriangles += r.triangles;
  files.push({
    file: rel,
    model: m.name,
    category: m.meta.category,
    stage: m.meta.stage ?? null,
    triangles: r.triangles,
    bytes: r.bytes.length,
    sha256: crypto.createHash('sha256').update(r.bytes).digest('hex'),
    size: size.map((q) => Number(q.toFixed(4))),
    pivot: 'floor',
    forward: '+Z',
    carryable,
    nodes: r.nodes
  });
  console.log(`${rel}\t${r.triangles} tris\t${r.bytes.length} B\t${m.meta.category}`);
}

if (kitBytes > KIT_LIMIT) throw new Error(`the kit is ${kitBytes} B, the limit is ${KIT_LIMIT} B`);

/* the manifest goes next to the models, the way the other libraries do it */
const manifest = {
  task: 'T-36-deck-props',
  source: 'tools/deck-props/generate.mjs',
  ship: 'calico_evac_v1',
  conventions: {
    up: '+Y', units: 'metres', pivot: 'floor (every vertex has y >= 0)', forward: '+Z',
    paint: 'vertex colours in COLOR_0 - no texture, no atlas',
    crew: 'sized for a 1.8 m Crew; a carryable prop fits into both arms'
  },
  limits: { portableTriangles: PORTABLE_LIMIT, kitBytes: KIT_LIMIT },
  totals: { files: files.length, triangles: kitTriangles, bytes: kitBytes },
  files
};
fs.writeFileSync(path.join(LIB, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

/* the staging tree becomes the zip */
const stage = path.join(STAGE, 'mini-sim/first-planet/mesh/library/deck_props');
fs.mkdirSync(stage, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(LIB, path.basename(f.file)), path.join(stage, path.basename(f.file)));
fs.copyFileSync(path.join(LIB, 'manifest.json'), path.join(stage, 'manifest.json'));
fs.writeFileSync(path.join(STAGE, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

console.log(`\nkit: ${files.length} props, ${kitTriangles} triangles, ${kitBytes} B`);
