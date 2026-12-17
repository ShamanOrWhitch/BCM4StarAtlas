#!/usr/bin/env node
// tools/twinsun-elephant-resident/generate.mjs
//
// Слоноголовый житель Twinsun (вторая строка листа рас art/refs/twinsun-races-sheet@1024.webp).
// Строит elephant_resident.glb + превью elephant_resident.png + строку в manifest.json.
// Тот же мягкий «игрушечный» low-poly, что у spherical_robot/hooded_traveller:
// вершинные цвета (без UV и текстур), отдельные меши на узел, части пересекаются
// в местах соединения. Мир: Y-up, взгляд в +Z, ступни на y=0. Узлы рук/ног,
// ушей и хобота отделены и сидят на пивотах в суставах (extras.role/extras.joint),
// чтобы потом можно было анимировать.
//
// Рост: взрослый со строки листа = 108 px при человеке 88 px (1.23) x человек 1.70
// (characters 3d/human) = 2.09. Модель строится в пропорциях листа и в конце
// нормируется ровно до 2.09 по высоте.
//
// Чистый Node, без сети:  node generate.mjs [--views <path.png>]
//   --views  дополнительно рисует лист из 4 ракурсов (спереди/сзади/сбоку/3-4).

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { POPULATION, validateProfile, seededProfile } from "./profiles.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");
const OUT_DIR = join(REPO, "mini-sim", "assets", "mesh", "twinsun_characters_test");
const GLB_PATH = join(OUT_DIR, "elephant_resident.glb");
const PREVIEW_PATH = join(OUT_DIR, "elephant_resident.png");
const MANIFEST_PATH = join(OUT_DIR, "manifest.json");
const TARGET_H = 2.09; // рост взрослого по листу

// ---------------------------------------------------------------- палитра
// Цвета сняты с листа (строка 2) и осветлены под «игрушечный» стиль соседей.
const BASE_COL = {
  head:   [0x81, 0x99, 0x94], // серо-голубая голова и хобот
  headLo: [0x6d, 0x84, 0x80], // внешняя сторона уха
  earIn:  [0x9e, 0x87, 0x81], // розоватая внутренность уха
  eye:    [0x33, 0x2f, 0x2b],
  robe:   [0x66, 0x62, 0x84], // фиолетово-синий халат
  trim:   [0xb9, 0x8f, 0x52], // охряная орнаментальная оторочка
  leather:[0x7a, 0x56, 0x36], // кожаные ремни и наплечники
  buckle: [0xc9, 0x9c, 0x5a], // пряжки
  skin:   [0x6f, 0x7d, 0x79], // предплечья и кисти
  dark:   [0x4a, 0x53, 0x51], // ноги
  foot:   [0x53, 0x5d, 0x5b], // стопы
  nail:   [0xa5, 0x8a, 0x5e], // когти-ногти
};

// ---------------------------------------------------------------- части
class Part {
  constructor(name, extras, pivot, parent = null) {
    this.name = name;
    this.extras = extras;
    this.pivot = [...pivot]; // мировой пивот до нормировки
    this.parent = parent;    // имя родителя (узел дерева)
    this.pos = [];           // мировые координаты
    this.col = [];           // RGBA uint8
    this.idx = [];
  }
  vert(x, y, z, c) {
    this.pos.push(x, y, z);
    this.col.push(c[0], c[1], c[2], 255);
    return this.pos.length / 3 - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  get tris() { return this.idx.length / 3; }
}

// Вращение/перенос точки по ортонормированной тройке (u,v,n) и радиусам (a,b,c).
function framePoint(center, u, v, n, x, y, z) {
  return [
    center[0] + u[0] * x + v[0] * y + n[0] * z,
    center[1] + u[1] * x + v[1] * y + n[1] * z,
    center[2] + u[2] * x + v[2] * y + n[2] * z,
  ];
}
function norm3(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

// Эллипсоид в ортонормированной рамке (u — длина, v — высота, n — толщина).
// colorFn(lx, ly, lz) — цвет по локальным координатам (для внутр. уха, когтей).
function addEllipsoid(part, center, u, v, n, a, b, c, segU, segV, color, colorFn) {
  u = norm3(u);
  v = norm3(sub3(v, u.map((s, i) => s * dot3(u, v)))); // Грама-Шмидт по u
  n = norm3(sub3(sub3(n, u.map((s, i) => s * dot3(u, n))), v.map((s, i) => s * dot3(v, n))));
  const ring = [];
  for (let iv = 0; iv <= segV; iv++) {
    const th = -Math.PI / 2 + (Math.PI * iv) / segV;
    const ct = Math.cos(th), st = Math.sin(th);
    const row = [];
    if (iv === 0 || iv === segV) {
      const p = framePoint(center, u, v, n, 0, b * st, 0);
      row.push({ i: part.vert(p[0], p[1], p[2], colorFn ? colorFn(0, b * st, 0) : color), pole: true });
    } else {
      for (let iu = 0; iu < segU; iu++) {
        const ph = (2 * Math.PI * iu) / segU;
        const lx = a * ct * Math.cos(ph), ly = b * st, lz = c * ct * Math.sin(ph);
        const p = framePoint(center, u, v, n, lx, ly, lz);
        row.push({ i: part.vert(p[0], p[1], p[2], colorFn ? colorFn(lx, ly, lz) : color) });
      }
    }
    ring.push(row);
  }
  for (let iv = 0; iv < segV; iv++) {
    const r0 = ring[iv], r1 = ring[iv + 1];
    if (r0.length === 1 && r0[0].pole) {
      for (let i = 0; i < segU; i++) part.tri(r0[0].i, r1[i].i, r1[(i + 1) % segU].i);
    } else if (r1.length === 1 && r1[0].pole) {
      for (let i = 0; i < segU; i++) part.tri(r0[i].i, r1[0].i, r0[(i + 1) % segU].i);
    } else {
      for (let i = 0; i < segU; i++) {
        const i2 = (i + 1) % segU;
        part.quad(r0[i].i, r1[i].i, r1[i2].i, r0[i2].i); // CCW снаружи
      }
    }
  }
}

// Тело вращения: профиль [[rx, y], ...] вокруг оси Y, z сжат до zScale.
// quadCol(band, col) -> цвет четырёхугольника (band — между профилями j..j+1).
function addLathe(part, profile, segs, zScale, color, quadCol) {
  // вершины со сдвигом на полшага: колонка попадает ровно на фронт (phi=0)
  const rings = profile.map(([rx, y]) => {
    const row = [];
    for (let i = 0; i < segs; i++) {
      const ph = ((i + 0.5) * 2 * Math.PI) / segs;
      row.push(part.vert(rx * Math.sin(ph), y, rx * zScale * Math.cos(ph), color));
    }
    return row;
  });
  for (let j = 0; j < profile.length - 1; j++) {
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      const cc = quadCol ? quadCol(j, i) : color;
      const a = rings[j][i], b = rings[j][i2], c = rings[j + 1][i2], d = rings[j + 1][i];
      if (cc === color) part.quad(a, d, c, b); // CCW снаружи
      else { // перекрашиваем только этот четырёхугольник
        const ia = part.vert(...posOf(part, a), cc);
        const id = part.vert(...posOf(part, d), cc);
        const ic = part.vert(...posOf(part, c), cc);
        const ib = part.vert(...posOf(part, b), cc);
        part.quad(ia, id, ic, ib);
      }
    }
  }
  // плоская крышка сверху, если профиль не начинается с нуля
  if (profile[0][0] > 0) {
    const [rx, y] = profile[0];
    const ci = part.vert(0, y, 0, color);
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      part.tri(ci, rings[0][i], rings[0][i2]);
    }
  }
}
function posOf(part, vi) { return [part.pos[vi * 3], part.pos[vi * 3 + 1], part.pos[vi * 3 + 2]]; }

// Труба вдоль пути: path [[x,y,z],...], radii[], кольца цвета ringColors[band].
function addTube(part, path, radii, segs, color, ringColors, capStart, capEnd) {
  const frames = [];
  for (let i = 0; i < path.length; i++) {
    const t = norm3(sub3(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
    const ref = Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    const side = norm3(cross3(t, ref));
    const up = norm3(cross3(side, t));
    frames.push({ t, side, up });
  }
  const rings = path.map((p, i) => {
    const { side, up } = frames[i];
    const row = [];
    for (let k = 0; k < segs; k++) {
      const ph = (2 * Math.PI * k) / segs;
      const x = p[0] + radii[i] * (Math.cos(ph) * side[0] + Math.sin(ph) * up[0]);
      const y = p[1] + radii[i] * (Math.cos(ph) * side[1] + Math.sin(ph) * up[1]);
      const z = p[2] + radii[i] * (Math.cos(ph) * side[2] + Math.sin(ph) * up[2]);
      row.push(part.vert(x, y, z, color));
    }
    return row;
  });
  for (let j = 0; j < path.length - 1; j++) {
    const cc = ringColors && ringColors[j] ? ringColors[j] : color;
    for (let k = 0; k < segs; k++) {
      const k2 = (k + 1) % segs;
      if (cc === color) part.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]); // CCW снаружи
      else {
        const a = part.vert(...posOf(part, rings[j][k]), cc);
        const b = part.vert(...posOf(part, rings[j + 1][k]), cc);
        const c = part.vert(...posOf(part, rings[j + 1][k2]), cc);
        const d = part.vert(...posOf(part, rings[j][k2]), cc);
        part.quad(a, b, c, d);
      }
    }
  }
  const cap = (ring, p, flip) => {
    const ci = part.vert(p[0], p[1], p[2], color);
    for (let k = 0; k < segs; k++) {
      const k2 = (k + 1) % segs;
      if (flip) part.tri(ci, ring[k2], ring[k]);
      else part.tri(ci, ring[k], ring[k2]);
    }
  };
  if (capStart !== false) cap(rings[0], path[0], false); // на старте наружу = -t
  if (capEnd !== false) cap(rings[rings.length - 1], path[path.length - 1], true); // на конце = +t
}

function addBox(part, center, half, color) {
  const [cx, cy, cz] = center, [hx, hy, hz] = half;
  const v = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    v.push(part.vert(cx + sx * hx, cy + sy * hy, cz + sz * hz, color));
  }
  // порядок: (−−−),(−−+),(−+−),(−++),(+−−),(+−+),(++−),(++); CCW снаружи
  const q = (a, b, c, d) => part.quad(v[a], v[b], v[c], v[d]);
  q(0, 1, 3, 2); q(4, 6, 7, 5); q(0, 4, 5, 1);
  q(2, 3, 7, 6); q(0, 2, 6, 4); q(1, 5, 7, 3);
}

// Пояс-эллипс вокруг тела: кольцо с закруглением (края чуть внутрь, середина наружу).
function addEllipticalBand(part, y0, y1, rxEdge, rzRatio, bulge, segs, color) {
  const mk = (y, rx) => {
    const row = [];
    const rz = rx * rzRatio;
    for (let i = 0; i < segs; i++) {
      const ph = (2 * Math.PI * i) / segs;
      row.push(part.vert(rx * Math.sin(ph), y, rz * Math.cos(ph), color));
    }
    return row;
  };
  const r0 = mk(y0, rxEdge);
  const r1 = mk((y0 + y1) / 2, rxEdge + bulge);
  const r2 = mk(y1, rxEdge);
  for (const [a, b] of [[r0, r1], [r1, r2]]) {
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      part.quad(a[i], a[i2], b[i2], b[i]);
    }
  }
}

// Ремень-лента, лежащая на поверхности халата: pts [[x,y],...], zSign ±1 (перёд/спина).
const ROBE_PROFILE = [
  [0.30, 1.50], [0.43, 1.47], [0.47, 1.42], [0.51, 1.36], [0.54, 1.22],
  [0.555, 1.06], [0.565, 0.92], [0.57, 0.79], [0.57, 0.66], [0.565, 0.55],
  [0.575, 0.47], [0.575, 0.40], [0.55, 0.375], [0.30, 0.37], [0.0, 0.37],
];
const ROBE_ZSCALE = 0.8;
function robeRadii(y) {
  let rx = ROBE_PROFILE[0][0];
  for (let j = 0; j < ROBE_PROFILE.length - 1; j++) {
    const [r0, y0] = ROBE_PROFILE[j], [r1, y1] = ROBE_PROFILE[j + 1];
    if (y <= y0 && y >= y1) { rx = r0 + ((r1 - r0) * (y0 - y)) / (y0 - y1 || 1); break; }
    if (y > y0) rx = r0;
  }
  return [rx, rx * ROBE_ZSCALE];
}
function robeSurface(x, y, zSign, proud) {
  const [rx, rz] = robeRadii(y);
  const q = Math.max(0, 1 - (x / rx) ** 2);
  const z0 = rz * Math.sqrt(q);
  const z = zSign * (z0 + proud);
  const n = norm3([x / (rx * rx), 0, (zSign * z0) / (rz * rz)]);
  return { p: [x, y, z], n };
}
function addSurfaceRibbon(part, pts2, halfW, color, zSign) {
  // лента изрезана: между опорными точками вставляем шаги ~4 см, иначе прямой
  // отрезок уходит внутрь выпуклого халата и лента «рвётся»
  const fine = [];
  for (let i = 0; i < pts2.length - 1; i++) {
    const [x0, y0] = pts2[i], [x1, y1] = pts2[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.04));
    for (let k = 0; k < n; k++) fine.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  fine.push(pts2[pts2.length - 1]);
  const surf = fine.map(([x, y]) => robeSurface(x, y, zSign, 0.018));
  const left = [], right = [];
  for (let i = 0; i < surf.length; i++) {
    const prev = surf[Math.max(i - 1, 0)].p, next = surf[Math.min(i + 1, surf.length - 1)].p;
    const t = norm3(sub3(next, prev));
    const w = norm3(cross3(t, surf[i].n));
    const o = surf[i].n.map((s) => s * 0.004);
    const L = surf[i].p.map((s, k) => s + w[k] * halfW + o[k]);
    const R = surf[i].p.map((s, k) => s - w[k] * halfW + o[k]);
    left.push(part.vert(L[0], L[1], L[2], color));
    right.push(part.vert(R[0], R[1], R[2], color));
  }
  for (let i = 0; i < surf.length - 1; i++) part.quad(left[i], left[i + 1], right[i + 1], right[i]); // CCW снаружи
}

// ---------------------------------------------------------------- модель
function buildModel(profile = null) {
  const COL = profile ? {...BASE_COL, robe:profile.robe, trim:profile.trim, head:profile.headColor, headLo:profile.headColor.map(c=>Math.round(c*.76)), earIn:profile.earColor, skin:profile.headColor.map(c=>Math.round(c*.82)), foot:profile.headColor.map(c=>Math.round(c*.54))} : BASE_COL;
  const parts = [];
  const P = (name, extras, pivot, parent) => {
    const p = new Part(name, extras, pivot, parent);
    parts.push(p);
    return p;
  };

  // --- тело в халате (торс + юбка + орнамент вершинными цветами)
  const body = P("body", { role: "body", joint: "root", note: "stocky torso in the robe" }, [0, 0, 0], null);
  const SEGS = 20;
  addLathe(body, ROBE_PROFILE, SEGS, ROBE_ZSCALE, COL.robe, (j, i) => {
    if (j <= 1 || j >= 10) return COL.trim;          // воротник и подол с орнаментом
    if (i === SEGS - 1 && j >= 3 && j <= 9) return COL.trim; // планка спереди
    return COL.robe;
  });

  // --- пояс с пряжкой
  const belt = P("belt", { role: "outfit", joint: "belt", note: "wide belt with buckle" }, [0, 0.675, 0], "body");
  addEllipticalBand(belt, 0.57, 0.78, 0.565, ROBE_ZSCALE, 0.04, 18, COL.leather);
  addBox(belt, [0, 0.675, 0.475], [0.085, 0.08, 0.035], COL.buckle);

  // --- кожаные ремни крест-накрест: спереди и на спине халата
  const straps = P("straps", { role: "outfit", joint: "straps", note: "crosswise leather straps, front and back" }, [0, 1.4, 0], "body");
  const strapPath = [[0.30, 1.38], [0.17, 1.20], [0.03, 1.02], [-0.12, 0.87], [-0.26, 0.76]];
  const mirror = (path) => path.map(([x, y]) => [-x, y]);
  addSurfaceRibbon(straps, strapPath, 0.055, COL.leather, +1);
  if(profile?.outfit !== "single") addSurfaceRibbon(straps, mirror(strapPath), 0.055, COL.leather, +1);
  addSurfaceRibbon(straps, strapPath, 0.055, COL.leather, -1);
  if(profile?.outfit !== "single") addSurfaceRibbon(straps, mirror(strapPath), 0.055, COL.leather, -1);

  // --- голова: череп, уши, хобот, глаза
  const head = P("head", { role: "head", joint: "neck", note: "elephant skull" }, [0, 1.5, 0], "body");
  addEllipsoid(head, [0, 1.71, 0.02], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.38, 0.3, 0.34, 14, 7, COL.head);

  for (const side of [1, -1]) {
    const tag = side > 0 ? "L" : "R";
    const ear = P(`ear_${tag}`, { role: "ear", joint: "ear_base", note: "large floppy ear", side },
      [0.52 * side, 1.86, -0.01], "head");
    const n = norm3([0.45 * side, 0.1, 0.89]);           // нормаль плоскости уха
    const d = [0.912 * side, 0.324, -0.253];             // желаемое направление длины
    const u = norm3(sub3(d, n.map((s) => s * dot3(d, n)))); // длина ⊥ нормали
    const v = norm3(cross3(n, u));
    addEllipsoid(ear, [0.52 * side, 1.86, -0.01], u, v, n, 0.26, 0.24, 0.05, 10, 5,
      COL.headLo, (lx, ly, lz) => (lz > 0 ? COL.earIn : COL.headLo));

    const eye = P(`eye_${tag}`, { role: "eye", joint: "eye", side },
      [0.155 * side, 1.71, 0.315], "head");
    addEllipsoid(eye, [0.155 * side, 1.71, 0.315], [1, 0, 0], [0, 1, 0], [0, 0, 1],
      0.052, 0.055, 0.045, 8, 4, COL.eye);
  }
  const trunk = P("trunk", { role: "trunk", joint: "trunk_root", note: "hanging trunk" }, [0, 1.64, 0.3], "head");
  addTube(trunk,
    [[0, 1.64, 0.30], [0, 1.50, 0.385], [0, 1.33, 0.425], [0, 1.16, 0.435], [0, 1.03, 0.415]],
    [0.105, 0.098, 0.085, 0.07, 0.055], 8, COL.head);

  // --- руки: плечо (рукав) -> локоть (предплечье) -> кисть; наплечник на плече
  for (const side of [1, -1]) {
    const tag = side > 0 ? "L" : "R";
    const upper = P(`arm_${tag}_upper`, { role: "arm", joint: "shoulder", note: "sleeved upper arm", side },
      [0.44 * side, 1.42, 0], "body");
    addTube(upper,
      [[0.44 * side, 1.42, 0], [0.49 * side, 1.25, 0.015], [0.525 * side, 1.08, 0.03], [0.535 * side, 1.0, 0.035]],
      [0.155, 0.145, 0.13, 0.12], 8, COL.robe, [COL.robe, COL.robe, COL.trim]);

    const pad = P(`shoulder_pad_${tag}`, { role: "pad", joint: "shoulder", note: "leather shoulder pad", side },
      [0.44 * side, 1.42, 0], `arm_${tag}_upper`);
    addEllipsoid(pad, [0.45 * side, 1.43, 0],
      norm3([0.83 * side, -0.55, 0]), [0, 0, 1], norm3([0.55 * side, 0.83, 0]),
      0.21, 0.17, 0.06, 8, 4, COL.leather);
    addBox(pad, [0.47 * side, 1.45, 0.145], [0.05, 0.05, 0.025], COL.buckle);

    const lower = P(`arm_${tag}_lower`, { role: "arm", joint: "elbow", note: "bare forearm", side },
      [0.535 * side, 1.0, 0.035], `arm_${tag}_upper`);
    addTube(lower,
      [[0.535 * side, 1.02, 0.035], [0.55 * side, 0.84, 0.05], [0.558 * side, 0.66, 0.06]],
      [0.115, 0.1, 0.088], 8, COL.skin);

    const hand = P(`hand_${tag}`, { role: "hand", joint: "wrist", note: "thick hand", side },
      [0.558 * side, 0.66, 0.06], `arm_${tag}_lower`);
    addEllipsoid(hand, [0.562 * side, 0.565, 0.065], [1, 0, 0], [0, 1, 0], [0, 0, 1],
      0.085, 0.115, 0.075, 8, 4, COL.skin);
    addEllipsoid(hand, [0.495 * side, 0.585, 0.105], [1, 0, 0], [0, 1, 0], [0, 0, 1],
      0.04, 0.05, 0.045, 6, 3, COL.skin);
  }

  // --- ноги: бедро -> колено -> стопа с пальцами
  for (const side of [1, -1]) {
    const tag = side > 0 ? "L" : "R";
    const thigh = P(`leg_${tag}_upper`, { role: "leg", joint: "hip", note: "short thick thigh", side },
      [0.23 * side, 0.47, 0], "body");
    addTube(thigh,
      [[0.23 * side, 0.47, 0], [0.245 * side, 0.35, 0.005], [0.255 * side, 0.24, 0.01]],
      [0.15, 0.14, 0.13], 8, COL.dark);

    const shin = P(`leg_${tag}_lower`, { role: "leg", joint: "knee", note: "shin", side },
      [0.255 * side, 0.24, 0.01], `leg_${tag}_upper`);
    addTube(shin,
      [[0.255 * side, 0.25, 0.01], [0.26 * side, 0.17, 0.01], [0.262 * side, 0.115, 0.01]],
      [0.125, 0.11, 0.1], 8, COL.dark);

    const foot = P(`foot_${tag}`, { role: "foot", joint: "ankle", note: "wide foot with toes", side },
      [0.262 * side, 0.115, 0.01], `leg_${tag}_lower`);
    addBox(foot, [0.26 * side, 0.06, 0.05], [0.145, 0.06, 0.165], COL.foot);
    for (const dx of [-0.1, -0.033, 0.033, 0.1]) {
      addEllipsoid(foot, [0.26 * side + dx, 0.045, 0.205], [1, 0, 0], [0, 1, 0], [0, 0, 1],
        0.042, 0.042, 0.052, 6, 3, COL.foot,
        (lx, ly, lz) => (lz > 0.026 ? COL.nail : COL.foot));
    }
  }

  if (profile) deformResident(parts, profile);
  return parts;
}

// The global change moves connected vertices AND pivots through the same
// piecewise affine map. Local ear/trunk shape is relative to its existing root.
// This preserves hip/knee/ankle and arm joints, unlike scaling independent nodes.
function deformResident(parts, p) {
  const headNames = new Set(["head", "ear_L", "ear_R", "eye_L", "eye_R", "trunk"]);
  for(const part of parts) {
    const isHead=headNames.has(part.name), pivot=part.pivot.slice();
    const map=(x,y,z)=>{
      if(part.name.startsWith("ear_")) {
        x=pivot[0]+(x-pivot[0])*p.ear;
        y=pivot[1]+(y-pivot[1])*p.ear;
        z=pivot[2]+(z-pivot[2])*Math.sqrt(p.ear);
      }
      if(part.name==="trunk") {
        const down=Math.max(0,Math.min(1,(pivot[1]-y)/.61));
        y=pivot[1]+(y-pivot[1])*p.trunk;
        z=pivot[2]+(z-pivot[2])*p.trunk+p.curl*down*down;
        x+=p.curl*.22*down*down;
      }
      if(isHead){x*=p.head;y=1.5+(y-1.5)*p.head;z*=p.head;}
      const stretchedY=y<=.47?y*p.legs:y+.47*(p.legs-1);
      return [x*p.width,stretchedY,z*p.depth];
    };
    for(let i=0;i<part.pos.length;i+=3) {
      const point=map(...part.pos.slice(i,i+3));
      part.pos.splice(i,3,...point);
    }
    part.pivot=map(...pivot);
  }
}

// ---------------------------------------------------------------- нормировка
function normalize(parts, target = TARGET_H) {
  let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) {
    minX = Math.min(minX, p.pos[i]); maxX = Math.max(maxX, p.pos[i]);
    minY = Math.min(minY, p.pos[i + 1]); maxY = Math.max(maxY, p.pos[i + 1]);
    minZ = Math.min(minZ, p.pos[i + 2]); maxZ = Math.max(maxZ, p.pos[i + 2]);
  }
  const s = target / (maxY - minY);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const map = (v, k) => (v - (k === 1 ? minY : k === 0 ? cx : cz)) * s;
  for (const p of parts) {
    for (let i = 0; i < p.pos.length; i++) p.pos[i] = map(p.pos[i], i % 3);
    for (let k = 0; k < 3; k++) p.pivot[k] = map(p.pivot[k], k);
  }
  return { s, minY: 0, height: target };
}

// ---------------------------------------------------------------- GLB
function writeGLB(parts, filePath) {
  const bin = [];
  let len = 0;
  const push = (typed) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (len % 4)) % 4;
    if (pad) { bin.push(Buffer.alloc(pad)); len += pad; }
    const offset = len;
    bin.push(bytes); len += bytes.byteLength;
    return { offset, byteLength: bytes.byteLength };
  };

  const json = {
    asset: { version: "2.0", generator: "tools/twinsun-elephant-resident/generate.mjs" },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  };

  const byName = Object.fromEntries(parts.map((p) => [p.name, p]));
  parts.forEach((part, mi) => {
    const n = part.pos.length / 3;
    const local = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      local[i * 3] = part.pos[i * 3] - part.pivot[0];
      local[i * 3 + 1] = part.pos[i * 3 + 1] - part.pivot[1];
      local[i * 3 + 2] = part.pos[i * 3 + 2] - part.pivot[2];
    }
    const colors = new Uint8Array(part.col);
    const indices = new Uint32Array(part.idx);

    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const v = local[i * 3 + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
    const vPos = push(local), vCol = push(colors), vIdx = push(indices);
    const aPos = json.accessors.push({ bufferView: json.bufferViews.length, componentType: 5126, count: n, type: "VEC3", min, max }) - 1;
    json.bufferViews.push({ buffer: 0, byteOffset: vPos.offset, byteLength: vPos.byteLength, target: 34962 });
    const aCol = json.accessors.push({ bufferView: json.bufferViews.length, componentType: 5121, normalized: true, count: n, type: "VEC4" }) - 1;
    json.bufferViews.push({ buffer: 0, byteOffset: vCol.offset, byteLength: vCol.byteLength, target: 34962 });
    const aIdx = json.accessors.push({ bufferView: json.bufferViews.length, componentType: 5125, count: indices.length, type: "SCALAR" }) - 1;
    json.bufferViews.push({ buffer: 0, byteOffset: vIdx.offset, byteLength: vIdx.byteLength, target: 34963 });

    json.meshes.push({ name: part.name, primitives: [{ attributes: { POSITION: aPos, COLOR_0: aCol }, indices: aIdx }] });

    const parentIdx = part.parent == null ? -1 : json.nodes.findIndex((nd) => nd.name === part.parent);
    const pp = part.parent == null ? [0, 0, 0] : byName[part.parent].pivot;
    const node = {
      name: part.name,
      mesh: mi,
      translation: [part.pivot[0] - pp[0], part.pivot[1] - pp[1], part.pivot[2] - pp[2]],
      extras: part.extras,
    };
    const nodeIdx = json.nodes.push(node) - 1;
    if (parentIdx >= 0) (json.nodes[parentIdx].children ||= []).push(nodeIdx);
    else json.scenes[0].nodes.push(nodeIdx);
  });

  json.buffers[0].byteLength = len;
  const binBuf = Buffer.concat(bin, len);
  let jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  writeFileSync(filePath, Buffer.concat([head, jh, jsonBuf, bh, binBuf]));
}

// ---------------------------------------------------------------- рендер
// Ортогональная камера, алгоритм художника, плоское освещение, суперсэмплинг x2.
function renderParts(parts, { yaw, pitch, w, h, margin = 0.1, ss = 2, bg = [47, 53, 54] }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const dir = [sy * cp, sp, cy * cp];
  const f = [-dir[0], -dir[1], -dir[2]];
  const r = norm3([-f[2], 0, f[0]]);
  const u = norm3(cross3(r, f));
  const L = norm3([-0.35, 0.75, -0.55]);

  // центр кадра по проекции всех вершин
  const all = [];
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) all.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]);
  const proj = all.map((p) => [dot3(p, r), dot3(p, u), dot3(p, f)]);
  let nMinX = 1e9, nMaxX = -1e9, nMinY = 1e9, nMaxY = -1e9;
  for (const [x, y] of proj) {
    nMinX = Math.min(nMinX, x); nMaxX = Math.max(nMaxX, x);
    nMinY = Math.min(nMinY, y); nMaxY = Math.max(nMaxY, y);
  }
  const cxw = (nMinX + nMaxX) / 2, cyw = (nMinY + nMaxY) / 2;
  const extX = Math.max(nMaxX - nMinX, 0.001), extY = Math.max(nMaxY - nMinY, 0.001);
  const scale = Math.min((w * (1 - 2 * margin)) / extX, (h * (1 - 2 * margin)) / extY);
  const W = w * ss, H = h * ss;
  const buf = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { buf[i * 3] = bg[0]; buf[i * 3 + 1] = bg[1]; buf[i * 3 + 2] = bg[2]; }

  const tris = [];
  for (const p of parts) {
    for (let t = 0; t < p.idx.length; t += 3) {
      const vs = [p.idx[t], p.idx[t + 1], p.idx[t + 2]].map((vi) => {
        const wp = [p.pos[vi * 3], p.pos[vi * 3 + 1], p.pos[vi * 3 + 2]];
        const x = dot3(wp, r) - cxw, y = dot3(wp, u) - cyw, z = dot3(wp, f);
        return [W / 2 + x * scale * ss, H / 2 - y * scale * ss, z];
      });
      const e1 = sub3([p.pos[p.idx[t + 1] * 3], p.pos[p.idx[t + 1] * 3 + 1], p.pos[p.idx[t + 1] * 3 + 2]],
        [p.pos[p.idx[t] * 3], p.pos[p.idx[t] * 3 + 1], p.pos[p.idx[t] * 3 + 2]]);
      const e2 = sub3([p.pos[p.idx[t + 2] * 3], p.pos[p.idx[t + 2] * 3 + 1], p.pos[p.idx[t + 2] * 3 + 2]],
        [p.pos[p.idx[t] * 3], p.pos[p.idx[t] * 3 + 1], p.pos[p.idx[t] * 3 + 2]]);
      const n = norm3(cross3(e1, e2));
      if (dot3(n, f) >= 0) continue; // отсечение задних граней
      const nv = [dot3(n, r), dot3(n, u), dot3(n, f)];
      const shade = 0.5 + 0.5 * Math.max(0, dot3(nv, L));
      tris.push({ vs, z: (vs[0][2] + vs[1][2] + vs[2][2]) / 3, c: [p.col[p.idx[t] * 4], p.col[p.idx[t] * 4 + 1], p.col[p.idx[t] * 4 + 2]], shade });
    }
  }
  tris.sort((a, b) => b.z - a.z);
  for (const tri of tris) {
    const [a, b, c] = tri.vs;
    const col = tri.c.map((v) => Math.min(255, Math.round(v * tri.shade)));
    let minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    let maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = minY; y <= maxY; y++) {
      const xs = [];
      const pts = [a, b, c];
      for (let i = 0; i < 3; i++) {
        const p1 = pts[i], p2 = pts[(i + 1) % 3];
        if ((p1[1] <= y && p2[1] > y) || (p2[1] <= y && p1[1] > y)) {
          xs.push(p1[0] + ((y - p1[1]) / (p2[1] - p1[1])) * (p2[0] - p1[0]));
        }
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      const x0 = Math.max(0, Math.ceil(xs[0])), x1 = Math.min(W - 1, Math.floor(xs[xs.length - 1]));
      for (let x = x0; x <= x1; x++) {
        const o = (y * W + x) * 3;
        buf[o] = col[0]; buf[o + 1] = col[1]; buf[o + 2] = col[2];
      }
    }
  }
  // суперсэмплинг x2 -> целевой размер
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r0 = 0, g0 = 0, b0 = 0;
    for (let dy = 0; dy < ss; dy++) for (let dx = 0; dx < ss; dx++) {
      const o = ((y * ss + dy) * W + (x * ss + dx)) * 3;
      r0 += buf[o]; g0 += buf[o + 1]; b0 += buf[o + 2];
    }
    const o = (y * w + x) * 3, k = ss * ss;
    out[o] = Math.round(r0 / k); out[o + 1] = Math.round(g0 / k); out[o + 2] = Math.round(b0 / k);
  }
  return out;
}

// ---------------------------------------------------------------- PNG
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function writePNG(filePath, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(filePath, png);
}

// ---------------------------------------------------------------- шрифт 5x7
const FONT = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "3": [0x1f, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1f],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "А": [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  "Б": [0x1f, 0x10, 0x10, 0x1e, 0x11, 0x11, 0x1e],
  "Д": [0x0e, 0x0a, 0x0a, 0x0a, 0x0a, 0x0a, 0x1b],
  "Е": [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  "И": [0x11, 0x19, 0x19, 0x15, 0x13, 0x13, 0x11],
  "К": [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  "О": [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  "П": [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1f],
  "Р": [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  "С": [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  "У": [0x11, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  "З": [0x1e, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1e],
};
function drawText(buf, w, h, text, cx, y, scale, color) {
  const totalW = (text.length * 6 - 1) * scale;
  let x0 = Math.round(cx - totalW / 2);
  for (const ch of text) {
    const g = FONT[ch];
    if (g) {
      for (let ry = 0; ry < 7; ry++) for (let rx = 0; rx < 5; rx++) {
        if (!(g[ry] & (1 << (4 - rx)))) continue;
        for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
          const px = x0 + rx * scale + sx, py = y + ry * scale + sy;
          if (px < 0 || px >= w || py < 0 || py >= h) continue;
          const o = (py * w + px) * 3;
          buf[o] = color[0]; buf[o + 1] = color[1]; buf[o + 2] = color[2];
        }
      }
    }
    x0 += 6 * scale;
  }
}

// ---------------------------------------------------------------- main
function main() {
  const args = process.argv.slice(2);
  const requested = args.includes("--population") ? POPULATION : args.includes("--profile")
    ? [JSON.parse(readFileSync(resolve(args[args.indexOf("--profile")+1]),"utf8"))]
    : args.includes("--seed") ? [seededProfile(Number(args[args.indexOf("--seed")+1]),args.includes("--fable")?"fable":"first")] : null;
  if(requested) {
    const manifest=JSON.parse(readFileSync(MANIFEST_PATH,"utf8"));
    for(const p of requested) {
      validateProfile(p);
      const parts=buildModel(p);
      normalize(parts,p.height);
      const key="elephant_resident_"+p.id;
      writeGLB(parts,join(OUT_DIR,key+".glb"));
      const preview=renderParts(parts,{yaw:38*Math.PI/180,pitch:14*Math.PI/180,w:600,h:600,margin:.1});
      writePNG(join(OUT_DIR,key+".png"),600,600,preview);
      manifest[key]={triangles:parts.reduce((n,part)=>n+part.tris,0),parts:parts.length,height:p.height,planet:p.planet,slot:p.slot,profile:p.id};
      console.log(key,manifest[key]);
    }
    writeFileSync(MANIFEST_PATH,JSON.stringify(manifest,null,2));
    return;
  }
  let viewsPath = null;
  const vi = args.indexOf("--views");
  if (vi >= 0 && args[vi + 1]) viewsPath = resolve(args[vi + 1]);

  const parts = buildModel();
  normalize(parts);
  writeGLB(parts, GLB_PATH);

  // превью — как у соседей: три четверти, лёгкий вид сверху
  const preview = renderParts(parts, { yaw: (38 * Math.PI) / 180, pitch: (14 * Math.PI) / 180, w: 600, h: 600, margin: 0.1 });
  writePNG(PREVIEW_PATH, 600, 600, preview);

  // manifest.json
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const triangles = parts.reduce((s, p) => s + p.tris, 0);
  manifest.elephant_resident = { triangles, parts: parts.length };
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

  // лист из 4 ракурсов
  if (viewsPath) {
    const labels = ["СПЕРЕДИ", "СЗАДИ", "СБОКУ", "3/4"];
    const yaws = [0, Math.PI, Math.PI / 2, (38 * Math.PI) / 180];
    const pitches = [(6 * Math.PI) / 180, (6 * Math.PI) / 180, (6 * Math.PI) / 180, (14 * Math.PI) / 180];
    const PW = 320, PH = 440, LABEL = 40, GAP = 14, M = 18;
    const W = M * 2 + PW * 4 + GAP * 3, H = M * 2 + PH + LABEL;
    const sheet = Buffer.alloc(W * H * 3);
    const bg = [47, 53, 54];
    for (let i = 0; i < W * H; i++) { sheet[i * 3] = bg[0]; sheet[i * 3 + 1] = bg[1]; sheet[i * 3 + 2] = bg[2]; }
    for (let k = 0; k < 4; k++) {
      const view = renderParts(parts, { yaw: yaws[k], pitch: pitches[k], w: PW, h: PH, margin: 0.1 });
      const ox = M + k * (PW + GAP), oy = M;
      for (let y = 0; y < PH; y++) view.copy(sheet, ((oy + y) * W + ox) * 3, y * PW * 3, (y + 1) * PW * 3);
      drawText(sheet, W, H, labels[k], ox + PW / 2, oy + PH + 10, 3, [225, 225, 218]);
    }
    mkdirSync(dirname(viewsPath), { recursive: true });
    writePNG(viewsPath, W, H, sheet);
    console.log("views sheet:", viewsPath, `${W}x${H}`);
  }

  // отчёт
  let minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) {
    minX = Math.min(minX, p.pos[i]); maxX = Math.max(maxX, p.pos[i]);
    minY = Math.min(minY, p.pos[i + 1]); maxY = Math.max(maxY, p.pos[i + 1]);
    minZ = Math.min(minZ, p.pos[i + 2]); maxZ = Math.max(maxZ, p.pos[i + 2]);
  }
  console.log("elephant_resident.glb:", triangles, "tris,", parts.length, "parts");
  for (const p of parts) console.log("   ", p.name.padEnd(18), String(p.tris).padStart(4), "tris");
  console.log("bounds  x", [minX, maxX].map((v) => v.toFixed(3)).join(".."),
    " y", [minY, maxY].map((v) => v.toFixed(3)).join(".."),
    " z", [minZ, maxZ].map((v) => v.toFixed(3)).join(".."));
  console.log("height", (maxY - minY).toFixed(3), "width", (maxX - minX).toFixed(3), "depth", (maxZ - minZ).toFixed(3));
  console.log("wrote", GLB_PATH);
  console.log("wrote", PREVIEW_PATH);
  console.log("wrote", MANIFEST_PATH);
}

main();
