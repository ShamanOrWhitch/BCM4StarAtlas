#!/usr/bin/env node
/**
 * IDEA-006 - the crystal ridge is the home of a crab.
 *
 * The game loads three real props, `mesh/crystal_amber.glb`,
 * `mesh/crystal_cyan.glb` and `mesh/crystal_violet.glb`: a grey rock ridge with
 * coloured crystal shards.  Those files are the accepted look of the island, so
 * this script never rebuilds them.  It keeps their vertex data, their vertex
 * colours and their node matrices byte for byte and only
 *
 *   1. lifts the ridge, so the rock stands on the back of the crab instead of
 *      on the sand, and
 *   2. adds the crab under it as a named, jointed rig the game can animate.
 *
 * The rig is a real skeleton, not a set of rigid props.  Every joint is a
 * glTF node whose origin sits on the joint it turns around, so the game can
 * rotate a hip, a knee, a shoulder, an elbow or an eye stalk without baking
 * anything:
 *
 *   Crab_house            the rock carrier - the rock swings on it
 *     Crystal_small ...   the stock rock, node for node the stock rock
 *   Crab_root             the crab on the sand
 *     Crab_body           the carapace
 *       Crab_eye_L/R      the eye stalks, each on its own base
 *       Crab_arm_L/R      the upper arms, on the shoulders
 *         Crab_pincer_L/R the pincers, on the elbows
 *       Crab_leg_1..4_L/R the upper legs, on the hips
 *         ..._lower       the lower legs, on the knees
 *
 * The crab is a hermit crab that carries the ridge: it walks with the rock on
 * its back, the legs splay out around the rock and the eye stalks and the
 * pincers reach out in front of it, so the player can read who is carrying
 * the crystal.
 *
 * Pure Node.js built-ins; deterministic, no network, no packages.
 * Usage: node tools/crab-crystal/generate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const MESH = path.join(ROOT, 'mini-sim/first-planet/mesh');
/* the pristine props live next to the tool, so the build is reproducible:
   the generator never reads back its own output */
const SOURCE = path.join(HERE, 'source');
const SOURCES = ['crystal_amber.glb', 'crystal_cyan.glb', 'crystal_violet.glb'];

/** The knob that sizes the whole crab; the proportions are the design. */
const CRAB_SCALE = 1.24;
/** Clear air between the crown of the carapace and the rock the crab carries. */
const CRAB_CLEARANCE = 0.02;
/**
 * How far in front of the rock the crab walks, so its head stays in the open.
 * The shell has to stay seated on the carapace: too much and the rock hangs
 * in the air behind the crab, too little and the rim of the shell swallows
 * the eyes.
 */
const CRAB_LEAD = 0.42;
/** The height of the centre of the carapace above the sand. */
const CAR_CENTRE_Y = 0.36;
/** The shape of the carapace: wide and flat, so the crab shows around the rock. */
const CAR = { rx: 0.94, ry: 0.30, rz: 0.78 };

/* the palette of the crab, carried by the vertex colours: the island bakes
   every prop into one shared vertex-colour material */
const CHITIN = [0x4b / 255, 0x3a / 255, 0x2f / 255];
const CHITIN_DARK = [0x31 / 255, 0x26 / 255, 0x20 / 255];
const CHITIN_WARM = [0x6d / 255, 0x51 / 255, 0x3c / 255];
const LEG = [0x5b / 255, 0x46 / 255, 0x36 / 255];
const CLAW = [0x6d / 255, 0x53 / 255, 0x40 / 255];
const CLAW_TIP = [0xc9 / 255, 0xa8 / 255, 0x7c / 255];
const EYE = [0x7f / 255, 0xf0 / 255, 0xd8 / 255];
const PUPIL = [0x18 / 255, 0x12 / 255, 0x10 / 255];

const TAU = Math.PI * 2;
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/* ---- geometry --------------------------------------------------------------
   One part holds the triangles of one joint.  The vertices are written in the
   design space of the whole crab; the export moves them onto the origin of
   their own joint, so every node pivots around the joint it names.

   The normal follows the winding, so a face wound counter-clockwise seen from
   outside gets an outward normal.  Every part carries a vertex colour,
   because the island bakes props into one shared vertex-colour material. */
class Part {
  constructor(name = "part") {
    this.name = name;
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
  }
  get count() { return this.pos.length / 3; }
  get triangles() { return this.idx.length / 3; }
  tri(a, b, c, color, na, nb, nc) {
    const j = this.count;
    for (const p of [a, b, c]) this.pos.push(p[0], p[1], p[2]);
    for (const n of [na, nb, nc]) this.nor.push(n[0], n[1], n[2]);
    for (let i = 0; i < 3; i += 1) this.col.push(color[0], color[1], color[2], 1);
    this.idx.push(j, j + 1, j + 2);
  }
  /** A triangle with its own normals (smooth shading). */
  triN(a, b, c, color, na, nb, nc) { this.tri(a, b, c, color, na, nb, nc); }
  /** A triangle with the normal of its own face. */
  triF(a, b, c, color) {
    const n = norm3(cross3(sub3(b, a), sub3(c, a)));
    this.tri(a, b, c, color, n, n, n);
  }
  /** A quad, wound so that its normal points along `dir`. */
  quad(p0, p1, p2, p3, dir, color) {
    const n = cross3(sub3(p1, p0), sub3(p2, p0));
    if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] >= 0) {
      this.triF(p0, p1, p2, color);
      this.triF(p0, p2, p3, color);
    } else {
      this.triF(p0, p3, p2, color);
      this.triF(p0, p2, p1, color);
    }
  }
  /** A closed ellipsoid: a fan at each pole and rings between them. */
  ellipsoid(cx, cy, cz, rx, ry, rz, color, seg = 8, rows = 5) {
    const bottom = [cx, cy - ry, cz], top = [cx, cy + ry, cz];
    const rings = [];
    for (let j = 1; j < rows; j += 1) {
      const th = -Math.PI / 2 + (Math.PI * j) / rows;
      const row = [];
      for (let i = 0; i < seg; i += 1) {
        const ph = (TAU * i) / seg;
        row.push([cx + rx * Math.cos(th) * Math.cos(ph), cy + ry * Math.sin(th), cz + rz * Math.cos(th) * Math.sin(ph)]);
      }
      rings.push(row);
    }
    const nrm = (q) => norm3([(q[0] - cx) / (rx * rx), (q[1] - cy) / (ry * ry), (q[2] - cz) / (rz * rz)]);
    for (let i = 0; i < seg; i += 1) {
      const n = (i + 1) % seg;
      this.triN(bottom, rings[0][i], rings[0][n], color, nrm(bottom), nrm(rings[0][i]), nrm(rings[0][n]));
      const last = rings[rings.length - 1];
      this.triN(top, last[n], last[i], color, nrm(top), nrm(last[n]), nrm(last[i]));
    }
    for (let j = 0; j < rings.length - 1; j += 1) {
      for (let i = 0; i < seg; i += 1) {
        const n = (i + 1) % seg;
        const a = rings[j][i], b = rings[j + 1][i], c = rings[j + 1][n], d = rings[j][n];
        this.triN(a, b, c, color, nrm(a), nrm(b), nrm(c));
        this.triN(a, c, d, color, nrm(a), nrm(c), nrm(d));
      }
    }
  }
  /**
   * A tube between two points.  `caps` picks which end is closed; the joint
   * ends stay open where a neighbour covers them.
   */
  tube(a, b, r1, r2, color, seg = 6, caps = "both", roll = 0) {
    const d = norm3(sub3(b, a));
    const h = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = norm3(cross3(d, h)), v = cross3(d, u);
    if (roll) {
      const c = Math.cos(roll), s = Math.sin(roll);
      const u2 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
      const v2 = [v[0] * c - u[0] * s, v[1] * c - u[0] * s, v[2] * c - u[1] * s];
      u = u2; v = v2;
    }
    const lo = [], hi = [];
    for (let k = 0; k < seg; k += 1) {
      const t = (TAU * k) / seg;
      const off = u.map((x, i) => r1 * (x * Math.cos(t) + v[i] * Math.sin(t)));
      const off2 = u.map((x, i) => r2 * (x * Math.cos(t) + v[i] * Math.sin(t)));
      lo.push(a.map((x, i) => x + off[i]));
      hi.push(b.map((x, i) => x + off2[i]));
    }
    for (let k = 0; k < seg; k += 1) {
      const n = (k + 1) % seg;
      const nLo = norm3(sub3(lo[k], a)), nLoN = norm3(sub3(lo[n], a));
      const nHi = norm3(sub3(hi[k], b)), nHiN = norm3(sub3(hi[n], b));
      this.triN(lo[k], hi[n], hi[k], color, nLo, nHiN, nHi);
      this.triN(lo[k], lo[n], hi[n], color, nLo, nLoN, nHiN);
      if (caps === "both" || caps === "a") {
        this.tri(a, lo[n], lo[k], color, norm3(sub3(lo[k], a)), norm3(sub3(lo[n], a)), norm3(sub3(lo[k], a)));
      }
      if (caps === "both" || caps === "b") {
        this.tri(b, hi[k], hi[n], color, norm3(sub3(hi[k], b)), norm3(sub3(hi[n], b)), norm3(sub3(hi[k], b)));
      }
    }
  }
  /** A cone: a round base and one point. */
  cone(apex, centre, radius, color, seg = 4, cap = false) {
    const axis = norm3(sub3(apex, centre));
    const h = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm3(cross3(axis, h)), v = cross3(axis, u);
    const ring = [];
    for (let k = 0; k < seg; k += 1) {
      const t = (TAU * k) / seg;
      ring.push(add3(centre, add3(scale3(u, radius * Math.cos(t)), scale3(v, radius * Math.sin(t)))));
    }
    for (let k = 0; k < seg; k += 1) {
      const n = (k + 1) % seg;
      this.triF(ring[k], ring[n], apex, color);
      if (cap) this.triF(centre, ring[n], ring[k], color);
    }
  }
  /** A tapered box between two points: the shafts and the claw fingers. */
  shaft(a, b, w0, h0, w1, h1, color, up = [0, 1, 0]) {
    const d = norm3(sub3(b, a));
    let side = cross3(d, up);
    if (Math.hypot(...side) < 1e-4) side = cross3(d, [1, 0, 0]);
    side = norm3(side);
    const up2 = norm3(cross3(side, d));
    const at = (p, w, h) => [
      add3(p, add3(scale3(side, w), scale3(up2, h))),
      add3(p, add3(scale3(side, -w), scale3(up2, h))),
      add3(p, add3(scale3(side, -w), scale3(up2, -h))),
      add3(p, add3(scale3(side, w), scale3(up2, -h))),
    ];
    const A = at(a, w0, h0), B = at(b, w1, h1);
    this.quad(A[0], A[1], B[1], B[0], up2, color);
    this.quad(A[2], A[3], B[3], B[2], scale3(up2, -1), color);
    this.quad(A[0], B[0], B[3], A[3], side, color);
    this.quad(A[1], A[2], B[2], B[1], scale3(side, -1), color);
    this.quad(A[3], A[2], A[1], A[0], scale3(d, -1), color);
    this.quad(B[0], B[1], B[2], B[3], d, color);
  }
  /**
   * The carapace: a lofted dome.  The profile lists the rings from the lip to
   * the crown as [radius, height] shares of the dome.  The lip is scalloped,
   * the crown is a small flat plateau the rock can rest on.
   */
  dome(cx, cy, cz, rx, ry, rz, color, seg, profile, bellyColor) {
    const rings = profile.map(([rs, hs], j) => {
      const row = [];
      for (let i = 0; i < seg; i += 1) {
        const a = (TAU * i) / seg;
        /* every other segment of the lip stands out: a scalloped edge */
        const scallop = j === 0 ? (i % 2 ? 1.05 : 0.95) : 1;
        row.push([
          cx + rx * rs * scallop * Math.cos(a),
          cy - ry + 2 * ry * hs,
          cz + rz * rs * scallop * Math.sin(a),
        ]);
      }
      return row;
    });
    for (let j = 0; j < rings.length - 1; j += 1) {
      const a = rings[j], b = rings[j + 1];
      for (let i = 0; i < seg; i += 1) {
        const n = (i + 1) % seg;
        const radial = norm3([
          (a[i][0] + b[i][0]) / 2 - cx,
          (a[i][1] + b[i][1]) / 2 - cy,
          (a[i][2] + b[i][2]) / 2 - cz,
        ]);
        this.quad(a[n], a[i], b[i], b[n], radial, color);
      }
    }
    /* the crown: a flat plateau */
    const top = rings[rings.length - 1];
    const crown = [cx, cy + ry, cz];
    for (let i = 0; i < seg; i += 1) {
      const n = (i + 1) % seg;
      this.triF(crown, top[n], top[i], color);
    }
    /* the belly: a flat disc under the shell */
    const bottom = rings[0];
    const centre = [cx, cy - ry, cz];
    for (let i = 0; i < seg; i += 1) {
      const n = (i + 1) % seg;
      this.triF(centre, bottom[i], bottom[n], bellyColor ?? CHITIN_DARK);
    }
    this.smooth();
  }
  /** Recompute the vertex normals from the faces: a smooth shell. */
  smooth() {
    const n = new Float64Array(this.pos.length);
    for (let i = 0; i < this.idx.length; i += 3) {
      const a = this.idx[i] * 3, b = this.idx[i + 1] * 3, c = this.idx[i + 2] * 3;
      const fn = cross3(
        [this.pos[b] - this.pos[a], this.pos[b + 1] - this.pos[a + 1], this.pos[b + 2] - this.pos[a + 2]],
        [this.pos[c] - this.pos[a], this.pos[c + 1] - this.pos[a + 1], this.pos[c + 2] - this.pos[a + 2]],
      );
      for (const v of [a, b, c]) { n[v] += fn[0]; n[v + 1] += fn[1]; n[v + 2] += fn[2]; }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      this.nor[i] = n[i] / l; this.nor[i + 1] = n[i + 1] / l; this.nor[i + 2] = n[i + 2] / l;
    }
  }
  /** Paint the upper part of the shell with a warmer colour. */
  tintAbove(y, color) {
    for (let i = 0; i < this.count; i += 1) {
      if (this.pos[i * 3 + 1] < y) continue;
      this.col[i * 4] = color[0]; this.col[i * 4 + 1] = color[1]; this.col[i * 4 + 2] = color[2];
    }
  }
  /** The lowest and the highest point of the part. */
  bounds() {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i += 3) {
      for (let k = 0; k < 3; k += 1) {
        if (this.pos[i + k] < lo[k]) lo[k] = this.pos[i + k];
        if (this.pos[i + k] > hi[k]) hi[k] = this.pos[i + k];
      }
    }
    return { lo, hi };
  }
}

/* ---- the rig ---------------------------------------------------------------
   A joint is a glTF node: a name, the role the game looks for, the joint it
   turns around and the point in the design space where that joint sits.  The
   geometry of a joint is written around its own origin, so the export only
   has to move the vertices onto the pivot. */
class Joint {
  constructor(name, role, joint, parent, origin, note) {
    this.name = name;
    this.role = role;
    this.joint = joint;
    this.parent = parent;
    this.origin = origin;
    this.note = note;
    this.part = new Part(name);
  }
  get triangles() { return this.part.triangles; }
}

/** The four leg rows, from the front to the back. */
const LEG_ROWS = [
  { hip: [0.54, 0.30, 0.30], knee: [0.92, 0.58, 0.38], foot: [1.40, 0.02, 0.46] },
  { hip: [0.56, 0.30, 0.08], knee: [0.96, 0.58, 0.14], foot: [1.44, 0.02, 0.20] },
  { hip: [0.56, 0.30, -0.14], knee: [0.96, 0.56, -0.18], foot: [1.44, 0.02, -0.24] },
  { hip: [0.54, 0.29, -0.32], knee: [0.90, 0.52, -0.40], foot: [1.38, 0.02, -0.48] },
];

/**
 * The crab.  The right side is built and the left side is its mirror, so the
 * two sides can never drift apart.
 */
function buildCrab() {
  const joints = [];
  const add = (joint) => { joints.push(joint); return joint; };

  const root = add(new Joint("Crab_root", "root", "", null, [0, 0, 0], "the crab on the sand"));
  const body = add(new Joint("Crab_body", "carapace", "", root, [0, CAR_CENTRE_Y, 0], "the centre of the carapace"));

  /* the carapace: a wide low dome with a scalloped lip and a flat crown */
  body.part.dome(0, CAR_CENTRE_Y, 0, CAR.rx, CAR.ry, CAR.rz, CHITIN, 12, [
    [1.00, 0.00], [0.92, 0.34], [0.62, 0.70], [0.30, 0.93], [0.22, 1.00],
  ], CHITIN_DARK);
  body.part.tintAbove(CAR_CENTRE_Y + 0.08, CHITIN_WARM);

  /* the telson: the small tail fan under the back of the shell */
  const tailZ = -CAR.rz * 0.80;
  body.part.tube([0, CAR_CENTRE_Y - 0.16, tailZ], [0, CAR_CENTRE_Y - 0.19, tailZ - 0.10], 0.10, 0.13, CHITIN_DARK, 5, "a");
  body.part.cone([0, CAR_CENTRE_Y - 0.21, tailZ - 0.20], [0, CAR_CENTRE_Y - 0.19, tailZ - 0.10], 0.13, CHITIN_DARK, 5);
  /* the mouth: the two little mandibles under the front of the shell */
  for (const side of [1, -1]) {
    body.part.cone(
      [side * 0.09, CAR_CENTRE_Y - 0.20, CAR.rz * 0.92],
      [side * 0.07, CAR_CENTRE_Y - 0.14, CAR.rz * 0.80],
      0.035,
      CHITIN_DARK,
      4,
    );
  }

  /* the eyes: a stalk that leans forward, and a bright ball on top */
  for (const side of [1, -1]) {
    const tag = side > 0 ? "L" : "R";
    const base = [side * 0.22, 0.46, 0.34];
    const tip = [side * 0.27, 0.98, 0.80];
    const eye = add(new Joint(`Crab_eye_${tag}`, "eye", "eye", body, base, "the base of the eye stalk"));
    eye.part.tube(base, tip, 0.048, 0.034, CHITIN, 5, "b");
    eye.part.ellipsoid(tip[0], tip[1], tip[2], 0.085, 0.085, 0.085, EYE, 6, 3);
    /* the pupil: a small dark cone on the front of the ball */
    const forward = norm3([side * 0.18, 0.18, 1]);
    eye.part.cone(add3(tip, scale3(forward, 0.085)), add3(tip, scale3(forward, 0.05)), 0.045, PUPIL, 4);
  }

  /* the arms and the pincers: a shoulder, an elbow and a pincer */
  for (const side of [1, -1]) {
    const tag = side > 0 ? "L" : "R";
    const shoulder = [side * 0.52, 0.30, 0.34];
    const elbow = [side * 0.82, 0.30, 0.60];
    const palm = [side * 0.88, 0.26, 0.90];
    const arm = add(new Joint(`Crab_arm_${tag}`, "arm", "shoulder", body, shoulder, "the shoulder under the shell"));
    arm.part.tube(shoulder, elbow, 0.105, 0.078, CLAW, 5, "b");
    arm.part.cone(add3(elbow, scale3(norm3(sub3(elbow, shoulder)), 0.07)), elbow, 0.082, CLAW, 5);
    const claw = add(new Joint(`Crab_pincer_${tag}`, "claw", "elbow", arm, elbow, "the elbow of the arm"));
    claw.part.shaft(elbow, palm, 0.095, 0.070, 0.120, 0.085, CLAW);
    /* the two fingers of the pincer */
    const inner = [side * 0.78, 0.24, 1.16];
    const outer = [side * 0.99, 0.24, 1.13];
    claw.part.shaft(palm, inner, 0.052, 0.050, 0.016, 0.016, CLAW_TIP);
    claw.part.shaft(palm, outer, 0.052, 0.050, 0.016, 0.016, CLAW_TIP);
  }

  /* the legs: a hip on the carapace and a knee above the foot */
  LEG_ROWS.forEach((row, index) => {
    for (const side of [1, -1]) {
      const tag = side > 0 ? "L" : "R";
      const hip = [side * row.hip[0], row.hip[1], row.hip[2]];
      const knee = [side * row.knee[0], row.knee[1], row.knee[2]];
      const foot = [side * row.foot[0], row.foot[1], row.foot[2]];
      const upper = add(new Joint(`Crab_leg_${index + 1}_${tag}`, "leg", "hip", body, hip, "the hip on the carapace"));
      upper.part.tube(hip, knee, 0.110, 0.072, LEG, 4, "b");
      const lower = add(new Joint(`Crab_leg_${index + 1}_${tag}_lower`, "leg", "knee", upper, knee, "the knee of the leg"));
      lower.part.tube(knee, foot, 0.072, 0.035, LEG, 4, "both");
      /* the toe: a small spike that touches the sand */
      lower.part.cone([foot[0], 0, foot[2]], [foot[0], 0.045, foot[2]], 0.035, CLAW_TIP, 4);
      /* the knee spike: the little horn every crab wears */
      lower.part.cone([knee[0] + 0.02 * side, knee[1] + 0.10, knee[2] - 0.03], knee, 0.032, CLAW_TIP, 4);
    }
  });

  return { joints, root, body };
}

/* ---- the glb reader and writer --------------------------------------------- */
function readGlb(file) {
  const b = fs.readFileSync(file);
  const jsonLen = b.readUInt32LE(12);
  const doc = JSON.parse(b.toString('utf8', 20, 20 + jsonLen));
  const binHeader = 20 + jsonLen;
  const binLen = b.readUInt32LE(binHeader);
  return { doc, bin: b.subarray(binHeader + 8, binHeader + 8 + binLen) };
}

function writeGlb(doc, bin) {
  const json = Buffer.from(JSON.stringify(doc));
  const jsonPad = Buffer.alloc((json.length + 3) & ~3, 0x20);
  json.copy(jsonPad);
  const binPad = Buffer.alloc((bin.length + 3) & ~3);
  bin.copy(binPad);
  const len = 12 + 8 + jsonPad.length + 8 + binPad.length;
  const out = Buffer.alloc(len);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(len, 8);
  out.writeUInt32LE(jsonPad.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonPad.copy(out, 20);
  const binHeader = 20 + jsonPad.length;
  out.writeUInt32LE(binPad.length, binHeader);
  out.writeUInt32LE(0x004e4942, binHeader + 4);
  binPad.copy(out, binHeader + 8);
  return out;
}

/* the node matrix of the source: the raw model is Z up, this turns it into
   the Y up frame the island works in */
function nodeMatrix(nd) {
  if (nd.matrix) {
    const m = nd.matrix;
    /* glTF stores the matrix column major */
    return [
      [m[0], m[4], m[8], m[12]],
      [m[1], m[5], m[9], m[13]],
      [m[2], m[6], m[10], m[14]],
      [m[3], m[7], m[11], m[15]],
    ];
  }
  const t = nd.translation || [0, 0, 0];
  const q = nd.rotation || [0, 0, 0, 1];
  const s = nd.scale || [1, 1, 1];
  const [x, y, z, w] = q;
  const rot = [
    [1 - 2 * y * y - 2 * z * z, 2 * x * y - 2 * w * z, 2 * x * z + 2 * w * y],
    [2 * x * y + 2 * w * z, 1 - 2 * x * x - 2 * z * z, 2 * y * z - 2 * w * x],
    [2 * x * z - 2 * w * y, 2 * y * z + 2 * w * x, 1 - 2 * x * x - 2 * y * y],
  ];
  return [
    [rot[0][0] * s[0], rot[0][1] * s[1], rot[0][2] * s[2], t[0]],
    [rot[1][0] * s[0], rot[1][1] * s[1], rot[1][2] * s[2], t[1]],
    [rot[2][0] * s[0], rot[2][1] * s[1], rot[2][2] * s[2], t[2]],
    [0, 0, 0, 1],
  ];
}

function applyMatrix(m, p) {
  return [
    m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2] + m[0][3],
    m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2] + m[1][3],
    m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2] + m[2][3],
  ];
}

/* the accessor reader of the source glb, with the node matrices applied */
function readAccessor(doc, bin, index) {
  const a = doc.accessors[index];
  const v = doc.bufferViews[a.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  const fmt = { 5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f' }[a.componentType];
  const base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const stride = v.byteStride || comps * size;
  const out = [];
  for (let i = 0; i < a.count; i += 1) {
    const row = [];
    for (let k = 0; k < comps; k += 1) {
      const at = base + i * stride + k * size;
      let value;
      if (fmt === 'f') value = bin.readFloatLE(at);
      else if (fmt === 'B') value = bin.readUInt8(at);
      else if (fmt === 'b') value = bin.readInt8(at);
      else if (fmt === 'H') value = bin.readUInt16LE(at);
      else if (fmt === 'h') value = bin.readInt16LE(at);
      else value = bin.readUInt32LE(at);
      row.push(value);
    }
    out.push(row);
  }
  return out;
}

/* the world bounds of the shell, with the node matrices applied */
function shellBounds(doc, bin) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const nd of doc.nodes) {
    if (!('mesh' in nd)) continue;
    const m = nodeMatrix(nd);
    for (const pr of doc.meshes[nd.mesh].primitives) {
      const P = readAccessor(doc, bin, pr.attributes.POSITION);
      const idx = 'indices' in pr ? readAccessor(doc, bin, pr.indices).map((r) => r[0]) : P.map((_, i) => i);
      for (const i of idx) {
        const p = applyMatrix(m, P[i]);
        for (let k = 0; k < 3; k += 1) {
          if (p[k] < lo[k]) lo[k] = p[k];
          if (p[k] > hi[k]) hi[k] = p[k];
        }
      }
    }
  }
  return { lo, hi };
}

/* ---- the run ---------------------------------------------------------------- */
const report = [];
for (const file of SOURCES) {
  const full = path.join(MESH, file);
  const { doc, bin } = readGlb(path.join(SOURCE, file));
  const before = shellBounds(doc, bin);
  const shellNodes = doc.nodes.length;

  /* the crab, in the island frame: the feet on y = 0 */
  const { joints, root } = buildCrab();

  /* the crab stands on the sand and in front of the rock */
  let lowest = Infinity;
  for (const joint of joints) {
    const b = joint.part.bounds();
    lowest = Math.min(lowest, b.lo[1]);
  }
  const rockCx = (before.lo[0] + before.hi[0]) / 2;
  const rockCz = (before.lo[2] + before.hi[2]) / 2;
  /* The crab is scaled, so the offset that puts its feet on the sand and the
     crown that carries the rock have to be scaled with it. */
  const offset = [rockCx, -lowest * CRAB_SCALE, rockCz + CRAB_LEAD];
  /* the rock rides on the crown of the carapace */
  const carTop = (CAR_CENTRE_Y + CAR.ry - lowest) * CRAB_SCALE;
  const lift = +((carTop + CRAB_CLEARANCE) - before.lo[1]).toFixed(6);
  /* the carrier of the rock turns around the point where the rock rests */
  const houseOrigin = [rockCx, before.lo[1] + lift, rockCz];

  /* The rock keeps its data and its matrix; it only gets the lift.
     The lift goes into the matrix itself: the glTF loader ignores
     node.translation when node.matrix is present, so a translation would
     silently do nothing in the game. */
  for (const nd of doc.nodes) {
    if (!('mesh' in nd)) continue;
    const m = nd.matrix;
    const t = [m[12], m[13], m[14]];
    nd.matrix = [...m.slice(0, 12), t[0] - houseOrigin[0], t[1] + lift - houseOrigin[1], t[2] - houseOrigin[2], 1];
    nd.extras = { ...(nd.extras || {}), crabHouse: true, lift };
  }

  /* the crab is appended to the binary chunk */
  const chunks = [bin];
  let chunkOffset = bin.length;
  const views = doc.bufferViews.slice();
  const accessors = doc.accessors.slice();
  const meshes = doc.meshes.slice();
  const nodes = doc.nodes.slice();

  function pushView(buffer, target) {
    const pad = (4 - (buffer.length % 4)) % 4;
    const padded = pad ? Buffer.concat([buffer, Buffer.alloc(pad)]) : buffer;
    chunks.push(padded);
    const view = { buffer: 0, byteOffset: chunkOffset, byteLength: buffer.length };
    if (target) view.target = target;
    views.push(view);
    chunkOffset += padded.length;
    return views.length - 1;
  }
  function pushFloat(values, target) {
    const buffer = Buffer.alloc(values.length * 4);
    values.forEach((v, i) => buffer.writeFloatLE(v, i * 4));
    const view = pushView(buffer, target);
    accessors.push({ bufferView: view, componentType: 5126, count: values.length / 3, type: 'VEC3' });
    return accessors.length - 1;
  }
  function pushColor(values) {
    const buffer = Buffer.alloc(values.length);
    values.forEach((v, i) => buffer.writeUInt8(Math.max(0, Math.min(255, Math.round(v * 255))), i));
    const view = pushView(buffer, 34962);
    accessors.push({ bufferView: view, componentType: 5121, normalized: true, count: values.length / 4, type: 'VEC4' });
    return accessors.length - 1;
  }
  function pushIndex(values) {
    const buffer = Buffer.alloc(values.length * 2);
    values.forEach((v, i) => buffer.writeUInt16LE(v, i * 2));
    const view = pushView(buffer, 34963);
    accessors.push({ bufferView: view, componentType: 5123, count: values.length, type: 'SCALAR' });
    return accessors.length - 1;
  }

  /* the carrier of the rock: the node the rock swings on */
  const houseIndex = nodes.length;
  nodes.push({
    name: "Crab_house",
    children: nodes.slice(0, shellNodes).map((_, i) => i),
    translation: houseOrigin,
    // NOTE: the key is "note", not "pivot": three.js reads `userData.pivot`
    // as a three-number container offset and turns anything else into NaN.
    extras: { role: "house", note: "the place where the rock rests on the crab" },
  });

  /* every joint of the crab becomes a node of its own */
  const indexOf = new Map();
  for (const joint of joints) {
    const parent = joint.parent;
    const parentOrigin = parent ? parent.origin : [0, 0, 0];
    const local = [
      (joint.origin[0] - parentOrigin[0]) * CRAB_SCALE,
      (joint.origin[1] - parentOrigin[1]) * CRAB_SCALE,
      (joint.origin[2] - parentOrigin[2]) * CRAB_SCALE,
    ];
    if (!parent) {
      local[0] += offset[0];
      local[1] += offset[1];
      local[2] += offset[2];
    }
    /* the geometry of the joint is written around its own origin */
    const pos = [];
    for (let i = 0; i < joint.part.pos.length; i += 3) {
      pos.push(
        (joint.part.pos[i] - joint.origin[0]) * CRAB_SCALE,
        (joint.part.pos[i + 1] - joint.origin[1]) * CRAB_SCALE,
        (joint.part.pos[i + 2] - joint.origin[2]) * CRAB_SCALE,
      );
    }
    const part = joint.part;
    indexOf.set(joint, nodes.length);
    const node = {
      name: joint.name,
      translation: local.map((v) => +v.toFixed(6)),
      extras: { role: joint.role, ...(joint.joint ? { joint: joint.joint } : {}), note: joint.note },
    };
    /* a joint without geometry - the root of the crab - stays a pure node:
       an empty mesh would be a draw call with nothing in it */
    if (part.triangles > 0) {
      meshes.push({
        name: joint.name,
        primitives: [{
          attributes: {
            POSITION: pushFloat(pos, 34962),
            NORMAL: pushFloat(part.nor, 34962),
            COLOR_0: pushColor(part.col),
          },
          indices: pushIndex(part.idx),
          mode: 4,
        }],
      });
      node.mesh = meshes.length - 1;
    }
    nodes.push(node);
  }
  /* the hierarchy: every joint points at its parent */
  for (const joint of joints) {
    if (!joint.parent) continue;
    const parentNode = nodes[indexOf.get(joint.parent)];
    parentNode.children = parentNode.children || [];
    parentNode.children.push(indexOf.get(joint));
  }
  const rootNode = nodes[indexOf.get(root)];
  rootNode.children = rootNode.children || [];

  const out = {
    asset: { ...doc.asset, generator: 'trimesh + BCM IDEA-006 crab house' },
    scene: doc.scene ?? 0,
    scenes: [{ nodes: [houseIndex, indexOf.get(root)] }],
    nodes,
    meshes,
    materials: doc.materials || [],
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: 0 }],
  };
  const data = Buffer.concat(chunks);
  out.buffers = [{ byteLength: data.length }];
  const bytes = writeGlb(out, data);
  fs.writeFileSync(full, bytes);

  const after = shellBounds(out, data);
  const crabTris = joints.reduce((sum, j) => sum + j.triangles, 0);
  const shellTris = doc.meshes.slice(0, shellNodes).reduce((sum, m) =>
    sum + m.primitives.reduce((a, pr) => a + (doc.accessors[pr.indices]?.count ?? 0) / 3, 0), 0);
  report.push({
    file,
    bytes: bytes.length,
    lift,
    shellTriangles: shellTris,
    crabTriangles: crabTris,
    triangles: shellTris + crabTris,
    joints: joints.length,
    meshes: out.meshes.length,
    primitives: out.meshes.reduce((n, m) => n + m.primitives.length, 0),
    nodes: nodes.map((n) => n.name),
    shellBounds: { min: before.lo.map((v) => +v.toFixed(4)), max: before.hi.map((v) => +v.toFixed(4)) },
    liftedBounds: { min: after.lo.map((v) => +v.toFixed(4)), max: after.hi.map((v) => +v.toFixed(4)) },
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  });
}

console.log('IDEA-006 crab houses:');
for (const row of report) {
  console.log(`${row.file}\t${row.triangles} tris\t${row.bytes} B\t${row.joints} joints\t${row.primitives} primitives\tlift ${row.lift}\tsha ${row.sha256.slice(0, 12)}`);
}
console.log('joints:', report[0].nodes.join(' '));
