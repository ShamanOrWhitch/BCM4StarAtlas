/**
 * A map of a planet for its races (owner 30.11.2026: "трасса должна простраиваться по реальной планете … разные трассы
 * на разных частях планеты, как Need for Speed … трасса должна быть случайной … я не чувствую себя маленьким в большом
 * мире, весь мир — это 4 домика"). Need for Speed is a genre reference only.
 *
 *   createPlanetMap(planet, seed)  kilometres of the planet's own land and sea, towns, a road network with loops and
 *                                  houses off the roads; the same planet and seed always give the same map
 *   pickRoute(map, seed, level)    a random circuit over the roads through several towns, 1.5 km and more
 *
 * Pure maths: no THREE, no DOM. Heights in metres above the sea (the sea is 0). Tested in scripts/planet-map-race.test.mjs.
 */
export type MapPoint = { x: number; z: number };
export type MapHouse = { x: number; z: number; yaw: number; r: number; model: string };
/** A town: its own grid of streets turned by `angle`, four gates at the ends of its two avenues (+u, +v, -u, -v). */
export type Town = { id: number; name: string; x: number; z: number; r: number; angle: number; spacing: number; houses: MapHouse[] };
/** A road between two towns, gate to gate; a street has a = b = its town and no gates (-1). */
export type Road = { a: number; b: number; gateA: number; gateB: number; points: MapPoint[]; length: number };
export type PlanetMap = {
  planet: string;
  seed: number;
  size: number;
  sea: number;
  roadHalf: number;
  height: (x: number, z: number) => number;
  /** The road's own height: the land, or a causeway just over the sea. */
  roadHeight: (x: number, z: number) => number;
  /** The colour of the land at a point, 0..1 RGB, in the planet's look. */
  color: (x: number, z: number) => [number, number, number];
  towns: Town[];
  roads: Road[];
  /** Every town's own streets. */
  streets: Road[];
  /** The planet's sky over the race: gradient, haze, light, sea. */
  sky: MapSky;
};
export type MapSky = { top: number; mid: number; low: number; fog: number; hemi: number; ground: number; sun: number; sea: number; seaGlow: number };
export type Route = { towns: number[]; points: MapPoint[]; length: number };

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise2(seed: number) {
  const perm: number[] = [];
  const r = seeded(seed);
  for (let i = 0; i < 512; i += 1) perm.push(r() * 2 - 1);
  const h = (x: number, y: number) => {
    let n = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    return perm[(n ^ (n >>> 16)) & 511];
  };
  const fade = (t: number) => t * t * (3 - 2 * t);
  const one = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = fade(x - xi), yf = fade(y - yi);
    const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * xf;
    const b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * xf;
    return a + (b - a) * yf;
  };
  return (x: number, y: number, octaves = 4) => {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < octaves; o += 1) { sum += one(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  };
}

/** Town names and house models per planet (models: the repository's mesh library). */
const LOOKS: Record<string, { names: string[]; houses: Array<{ model: string; r: number }>; palette: Record<string, [number, number, number]>; sky: MapSky }> = {
  first: {
    names:["Цитадель","Оазис двух солнц","Красные Мезы","Порт Дюн","Караванная гавань","Песчаный перевал","Рынок обелисков","Плато Пирамид","Солнечная верфь","Золотой каньон","Медный берег","Ветровая станция"],
    houses:[
      {model:"desert_next_stage/models/desert_dome_house.glb",r:4.1},
      {model:"desert_pack01/desert_market_awning.glb",r:3.1},
      {model:"desert_next_stage/models/ruined_watchtower.glb",r:3.4},
      {model:"desert_pack01/stepped_desert_temple.glb",r:5.2},
    ],
    palette:{
      deep:[.10,.25,.35],shallow:[.31,.55,.54],sand:[.89,.68,.38],grass:[.76,.51,.28],
      forest:[.58,.34,.19],rock:[.55,.27,.16],snow:[.87,.63,.40],
    },
    sky:{top:0x436b9c,mid:0xc89f7e,low:0xf5d1a4,fog:0xc7a084,hemi:0xffe4bc,ground:0x8b4928,sun:0xffe4ab,sea:0x416f75,seaGlow:0x153b49},
  },
  fable: {
    names: ["Буревая Гавань", "Синие Отмели", "Око Циклона", "Перевал Ветров", "Лагуна Мира", "Тёплый Мыс", "Зелёный Склон", "Каменный Брод", "Дождевой Порт", "Башни Штиля", "Полынья", "Старый Маяк"],
    houses: [
      { model: "desert_next_stage/models/desert_dome_house.glb", r: 4.2 },
      { model: "desert_pack01/desert_market_awning.glb", r: 3.2 },
      { model: "desert_next_stage/models/ruined_watchtower.glb", r: 2.8 },
      { model: "desert_next_stage/models/desert_dome_house.glb", r: 3.4 },
    ],
    palette: {
      deep: [0.07, 0.2, 0.42], shallow: [0.22, 0.66, 0.7], sand: [0.82, 0.76, 0.56], grass: [0.27, 0.55, 0.28],
      forest: [0.16, 0.38, 0.2], rock: [0.45, 0.4, 0.34], snow: [0.93, 0.95, 0.98],
    },
    sky: { top: 0x5b8fd6, mid: 0x9cc4ee, low: 0xdbe9f4, fog: 0xb2c6d6, hemi: 0xd8e8ff, ground: 0x4a6a3a, sun: 0xfff2dc, sea: 0x2a64a0, seaGlow: 0x0c2a48 },
  },
  // Akenat, under ONI CSS (owner 30.11.2026): the Punaab homeworld, the violet evening the owner chose for the
  // start. Teal moss and violet rock, a glowing sea; Punaab towns on the plateaus.
  akenat: {
    names: ["Раковинный Порт", "Плато Эвер", "Нижний Акенат", "Лунная Чаша", "Перламутровый Брод", "Сад Сияния", "Мшистый Посад", "Тихая Отмель", "Верхние Раковины", "Причал ONI", "Огни Над Мхом", "Кольцевой Холм"],
    houses: [
      { model: "desert_next_stage/models/desert_dome_house.glb", r: 3.4 },
      { model: "desert_pack01/desert_market_awning.glb", r: 3.0 },
      { model: "desert_next_stage/models/ruined_watchtower.glb", r: 2.8 },
      { model: "desert_next_stage/models/desert_dome_house.glb", r: 2.6 },
    ],
    palette: {
      deep: [0.05, 0.1, 0.3], shallow: [0.15, 0.5, 0.55], sand: [0.42, 0.45, 0.55], grass: [0.2, 0.55, 0.47],
      forest: [0.12, 0.36, 0.34], rock: [0.3, 0.24, 0.46], snow: [0.85, 0.82, 0.98],
    },
    sky: { top: 0x140a33, mid: 0x5a3a9a, low: 0x2fb7a6, fog: 0x4a3f8e, hemi: 0x9fb4ff, ground: 0x1f4a48, sun: 0xcfd6ff, sea: 0x123a66, seaGlow: 0x0f6f8f },
  },
};

const MAPS = new Map<string, PlanetMap>();

export function createPlanetMap(planet: string, seed = 1): PlanetMap {
  const key = planet + ":" + seed;
  const cached = MAPS.get(key);
  if (cached) return cached;
  const look = LOOKS[planet] || LOOKS.fable;
  // Each planet its own land (Fable keeps the map the owner has seen; Akenat gets its own country).
  const land = planet === "fable" ? seed : seed + (planet==="first"?1729:7919);
  const size = 3200;
  const half = size / 2;
  const roadHalf = 9;
  const cont = noise2(land * 31 + 1);
  const hills = noise2(land * 31 + 2);
  const ridge = noise2(land * 31 + 3);
  const wet = noise2(land * 31 + 4);

  // The land: a broad continent in the middle broken by bays, hills on it, mountain ridges here and there.
  const height = (x: number, z: number) => {
    const d = Math.hypot(x, z) / half;
    const base = cont(x / 1100, z / 1100, 4) * 1.4 + 0.46 - d * d * 0.75;
    let h = base * 46;
    if (h > 0) {
      h += (hills(x / 320, z / 320, 3) * 0.5 + 0.5) * 16 * Math.min(1, h / 8);
      const rg = 1 - Math.abs(ridge(x / 700, z / 700, 3)) * 3;
      if (rg > 0) h += rg * rg * 48 * Math.min(1, h / 20);
    }
    if(planet==="first"&&h>0){
      // Dune ridges and rounded mesa plateaus at country scale.
      const dune=.5+.5*Math.sin(x*.011+z*.006+hills(x/500,z/500,2)*2.8);
      const mesa=Math.max(0,Math.min(1,(ridge(x/400,z/400,2)-.05)*3.8));
      h+=Math.min(1,h/12)*(dune*dune*5+mesa*mesa*(3-2*mesa)*18);
    }
    return Math.max(-18, h);
  };
  const roadHeight = (x: number, z: number) => Math.max(height(x, z), 1.2);
  const P = look.palette;
  const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const color = (x: number, z: number): [number, number, number] => {
    const h = height(x, z);
    if (h < -4) return mix(P.shallow, P.deep, Math.min(1, (-h - 4) / 10));
    if (h < 0.6) return P.shallow;
    if (h < 2.2) return P.sand;
    if (h > 78) return mix(P.rock, P.snow, Math.min(1, (h - 78) / 12));
    if (h > 46) return mix(P.forest, P.rock, Math.min(1, (h - 46) / 24));
    return mix(P.grass, P.forest, Math.max(0, Math.min(1, wet(x / 260, z / 260, 2) * 2 + 0.3)));
  };

  // Towns on dry land, well apart.
  const rand = seeded(land * 977 + 13);
  const towns: Town[] = [];
  for (let tries = 0; tries < 4000 && towns.length < 11; tries += 1) {
    const x = (rand() * 2 - 1) * (half - 450);
    const z = (rand() * 2 - 1) * (half - 450);
    const h = height(x, z);
    if (h < 4 || h > 40) continue;
    if (towns.some((t) => Math.hypot(t.x - x, t.z - z) < 520)) continue;
    towns.push({ id: towns.length, name: look.names[towns.length % look.names.length], x, z, r: 95 + rand() * 45, angle: rand() * Math.PI, spacing: 40 + rand() * 8, houses: [] });
  }

  // Roads: a tree joining every town (shortest links first), plus the shortest links that close loops.
  const pairs: Array<[number, number, number]> = [];
  for (let i = 0; i < towns.length; i += 1) for (let j = i + 1; j < towns.length; j += 1) pairs.push([i, j, Math.hypot(towns[i].x - towns[j].x, towns[i].z - towns[j].z)]);
  pairs.sort((a, b) => a[2] - b[2]);
  const group = towns.map((t) => t.id);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  const links: Array<[number, number]> = [];
  const extra: Array<[number, number]> = [];
  for (const [i, j, d] of pairs) {
    if (root(i) !== root(j)) { group[root(i)] = root(j); links.push([i, j]); }
    else if (extra.length < 9 && d < 2000) extra.push([i, j]);
  }
  // Gates: each road comes into a town at its own gate, the one facing the other town best. A town has four.
  const gatesUsed = towns.map(() => new Set<number>());
  const pickGate = (t: Town, toX: number, toZ: number) => {
    const want = Math.atan2(toZ - t.z, toX - t.x);
    let best = -1, bestD = Infinity;
    for (let g = 0; g < 4; g += 1) {
      if (gatesUsed[t.id].has(g)) continue;
      let d = Math.abs(want - (t.angle + (g * Math.PI) / 2)) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < bestD) { bestD = d; best = g; }
    }
    return best;
  };
  const roads: Road[] = [];
  [...links, ...extra].forEach(([a, b], k) => {
    const A = towns[a], B = towns[b];
    const ga = pickGate(A, B.x, B.z), gb = pickGate(B, A.x, A.z);
    if (ga < 0 || gb < 0) return; // a town full of roads takes no more
    gatesUsed[a].add(ga);
    gatesUsed[b].add(gb);
    const GA = gatePoint(A, ga), GB = gatePoint(B, gb);
    // Out of the gate along the avenue and round in one smooth sweep (a cubic curve, so a gate facing away still gives
    // a wide bend, not a hairpin), with a bend and a wiggle across the country, and in at the other gate the same way.
    const len = Math.hypot(GB.x - GA.x, GB.z - GA.z) || 1;
    const L = Math.max(90, len * 0.38);
    const C1 = { x: GA.x + GA.dx * L, z: GA.z + GA.dz * L }, C2 = { x: GB.x + GB.dx * L, z: GB.z + GB.dz * L };
    const steps = Math.max(16, Math.round((len * 1.3) / 6));
    const nx = -(GB.z - GA.z) / len, nz = (GB.x - GA.x) / len;
    const bend = (rand() - 0.5) * len * 0.25;
    const wiggle = noise2(land * 131 + k);
    const mid: MapPoint[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps, q = 1 - t;
      const w0 = q * q * q, w1 = 3 * q * q * t, w2 = 3 * q * t * t, w3 = t * t * t;
      const fade = Math.pow(Math.sin(t * Math.PI), 2);
      const off = fade * (bend + wiggle((t * len) / 180, k * 7.3, 2) * 50);
      mid.push({ x: GA.x * w0 + C1.x * w1 + C2.x * w2 + GB.x * w3 + nx * off, z: GA.z * w0 + C1.z * w1 + C2.z * w2 + GB.z * w3 + nz * off });
    }
    const points = smooth(resample(mid, 8), 3, false);
    roads.push({ a, b, gateA: ga, gateB: gb, points, length: lineLength(points) });
  });

  // Streets: each town's grid, two avenues from gate to gate and side streets every block.
  const streets: Road[] = [];
  for (const town of towns) {
    const E = blockEdge(town);
    for (let k = -Math.round(E / town.spacing); k <= Math.round(E / town.spacing); k += 1) {
      const c = k * town.spacing;
      const ext = k === 0 ? town.r : E;
      for (const along of [0, 1]) {
        const ends = along === 0 ? [[-ext, c], [ext, c]] : [[c, -ext], [c, ext]];
        const pts = resample(ends.map(([u, v]) => toWorld(town, u, v)), 8);
        streets.push({ a: town.id, b: town.id, gateA: -1, gateB: -1, points: pts, length: lineLength(pts) });
      }
    }
  }

  // Houses: along the town's streets on both sides, facing the street; never on a road or a street, never on one
  // another, not in the sea.
  const allLines = [...roads, ...streets];
  const clearOfRoads = (x: number, z: number, r: number) => {
    for (const road of allLines) {
      const pts = road.points;
      for (let i = 0; i + 1 < pts.length; i += 1) {
        const a = pts[i], b = pts[i + 1];
        if (Math.abs(a.x - x) > 60 && Math.abs(b.x - x) > 60) continue;
        const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / l2));
        if (Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t)) <= roadHalf + r + 4) return false;
      }
    }
    return true;
  };
  for (const town of towns) {
    const own = streets.filter((st) => st.a === town.id);
    for (const st of own) {
      const p = st.points;
      for (let i = 1; i + 1 < p.length; i += 1) {
        if (rand() < 0.35) continue;
        const kind = look.houses[Math.floor(rand() * look.houses.length)];
        const tx = p[i + 1].x - p[i - 1].x, tz = p[i + 1].z - p[i - 1].z, l = Math.hypot(tx, tz) || 1;
        for (const side of [1, -1]) {
          const nx = (-tz / l) * side, nz = (tx / l) * side;
          const off = roadHalf + kind.r + 5 + rand() * 3;
          const x = p[i].x + nx * off, z = p[i].z + nz * off;
          if (Math.hypot(x - town.x, z - town.z) > town.r + 10) continue;
          if (height(x, z) < 1.5) continue;
          if (town.houses.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + kind.r + 2)) continue;
          if (!clearOfRoads(x, z, kind.r)) continue;
          // Facing the street.
          town.houses.push({ x, z, yaw: Math.atan2(-nx, -nz), r: kind.r, model: kind.model });
        }
      }
    }
  }

  const map: PlanetMap = { planet, seed, size, sea: 0, roadHalf, height, roadHeight, color, towns, roads, streets, sky: look.sky };
  MAPS.set(key, map);
  return map;
}

/** A random circuit over the roads through three towns or more, as long as the level asks, as one closed line. */
export function pickRoute(map: PlanetMap, seed: number, level = 1): Route {
  const rand = seeded(seed * 7919 + level * 104729 + 5);
  const minLen = 1500 + (level - 1) * 400;
  const adj = new Map<number, Array<{ to: number; road: Road }>>();
  for (const road of map.roads) {
    if (!adj.has(road.a)) adj.set(road.a, []);
    if (!adj.has(road.b)) adj.set(road.b, []);
    adj.get(road.a)!.push({ to: road.b, road });
    adj.get(road.b)!.push({ to: road.a, road });
  }
  // Every simple cycle (the network is small), each found once.
  const cycles: Array<{ nodes: number[]; roads: Road[]; length: number }> = [];
  const seen = new Set<string>();
  const walk = (start: number, at: number, nodes: number[], roads: Road[], length: number) => {
    for (const { to, road } of adj.get(at) || []) {
      if (roads.includes(road)) continue;
      if (to === start && nodes.length >= 3) {
        const key = [...roads,road].map(r=>Math.min(r.a,r.b)+":"+Math.max(r.a,r.b)).sort().join("|");
        if (!seen.has(key)) { seen.add(key); cycles.push({ nodes: [...nodes], roads: [...roads, road], length: length + road.length }); }
        continue;
      }
      if (nodes.includes(to) || nodes.length > 8) continue;
      walk(start, to, [...nodes, to], [...roads, road], length + road.length);
    }
  };
  for (const t of map.towns) walk(t.id, t.id, [t.id], [], 0);
  const maxLen = 3200 + level * 800;
  const long = cycles.filter((c) => c.length >= minLen && c.length <= maxLen);
  const pool = long.length ? long : [...cycles].sort((a, b) => b.length - a.length).slice(0, 1);
  if (!pool.length) throw new Error("the road network has no loop");
  const chosen = pool[Math.floor(rand() * pool.length)];
  // Any town of the loop can be the start, and either way round: another race on the same roads.
  const shift = Math.floor(rand() * chosen.nodes.length);
  const reverse = rand() < 0.5;
  let nodes = [...chosen.nodes.slice(shift), ...chosen.nodes.slice(0, shift)];
  let roadsInOrder = [...chosen.roads.slice(shift), ...chosen.roads.slice(0, shift)];
  if (reverse) {
    // Going the other way: from the start back along the last road first.
    nodes = [nodes[0], ...nodes.slice(1).reverse()];
    roadsInOrder = [...roadsInOrder].reverse();
  }
  // Join the roads into one line, each the right way round; in each town the race crosses it by its streets, from the
  // gate it came in by to the gate it leaves by, turning at street corners (a random way through the blocks).
  const corners: MapPoint[] = [];
  const n = nodes.length;
  for (let i = 0; i < n; i += 1) {
    const road = roadsInOrder[i];
    const from = nodes[i];
    const pts = road.a === from ? road.points : [...road.points].reverse();
    corners.push(...pts.slice(1, -1));
    // Arriving at the next town: its streets from this gate to the gate of the next road.
    const to = nodes[(i + 1) % n];
    const inGate = road.a === to ? road.gateA : road.gateB;
    const next = roadsInOrder[(i + 1) % n];
    const outGate = next.a === to ? next.gateA : next.gateB;
    corners.push(...townPath(map.towns[to], inGate, outGate, rand));
  }
  // Even spacing, then the corners rounded so a street corner is a bend a car can take.
  const line = smooth(resample(corners, 5, true), 6, true);
  const length = lineLength(line) + Math.hypot(line[0].x - line[line.length - 1].x, line[0].z - line[line.length - 1].z);
  return { towns: nodes, points: line, length };
}

function toWorld(t: Town, u: number, v: number): MapPoint {
  const c = Math.cos(t.angle), s = Math.sin(t.angle);
  return { x: t.x + u * c - v * s, z: t.z + u * s + v * c };
}

/** The last side street from the middle (the avenues run on to the gates at r). */
function blockEdge(t: Town) {
  return Math.floor((t.r - 24) / t.spacing) * t.spacing;
}

/** Gate g of a town: 0 = +u, 1 = +v, 2 = -u, 3 = -v; with the outward direction. */
function gatePoint(t: Town, g: number) {
  const u = g === 0 ? t.r : g === 2 ? -t.r : 0;
  const v = g === 1 ? t.r : g === 3 ? -t.r : 0;
  const p = toWorld(t, u, v);
  const a = t.angle + (g * Math.PI) / 2;
  return { x: p.x, z: p.z, dx: Math.cos(a), dz: Math.sin(a) };
}

/** A way through the town's streets from one gate to another, as corner points (gate to gate). */
function townPath(t: Town, inGate: number, outGate: number, rand: () => number): MapPoint[] {
  const E = blockEdge(t);
  const S = t.spacing;
  const lines: number[] = [];
  for (let k = -Math.round(E / S); k <= Math.round(E / S); k += 1) lines.push(k * S);
  const at = (g: number): [number, number] => [g === 0 ? t.r : g === 2 ? -t.r : 0, g === 1 ? t.r : g === 3 ? -t.r : 0];
  // Work with the in-gate on the u axis; swap back at the end.
  const swap = inGate % 2 === 1;
  const sw = ([u, v]: [number, number]): [number, number] => (swap ? [v, u] : [u, v]);
  const [us, vs] = sw(at(inGate));
  const [ue, ve] = sw(at(outGate));
  const between = (x: number, a: number, b: number) => x >= Math.min(a, b) - 0.1 && x <= Math.max(a, b) + 0.1;
  const pickOf = (xs: number[]) => xs[Math.floor(rand() * xs.length)] ?? 0;
  let path: Array<[number, number]>;
  if (Math.abs(ve) > 1) {
    // To a side gate: along the first street, a block across, along, then out by the avenue to the gate.
    const a = pickOf(lines.filter((x) => between(x, 0, us)));
    const b = pickOf(lines.filter((x) => between(x, 0, ve)));
    path = [[us, vs], [a, vs], [a, b], [ue, b], [ue, ve]];
  } else if (Math.sign(ue) !== Math.sign(us)) {
    // Across to the far gate: straight down the avenue, or a jog through the blocks.
    if (rand() < 0.25) path = [[us, vs], [ue, ve]];
    else {
      const a = pickOf(lines.filter((x) => between(x, 0, us)));
      const c = pickOf(lines.filter((x) => between(x, 0, ue) && Math.abs(x - a) > 1));
      const side = lines.filter((x) => Math.abs(x) > 1);
      const b = pickOf(side.length ? side : lines);
      path = [[us, vs], [a, vs], [a, b], [c, b], [c, 0], [ue, ve]];
    }
  } else {
    // Back out by the same gate (only when a town is full of roads): round one block.
    const a = lines.filter((x) => between(x, 0, us) && Math.abs(x) > 1)[0] ?? 0;
    const b = lines.find((x) => x > 1) ?? S;
    path = [[us, vs], [a, vs], [a, b], [us * 0.85, b], [us, ve]];
  }
  return path.map((p) => sw(p)).map(([u, v]) => toWorld(t, u, v));
}

function lineLength(p: MapPoint[]) {
  let l = 0;
  for (let i = 1; i < p.length; i += 1) l += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
  return l;
}

/** Points every `step` metres along a polyline (closed: back to the first point too). */
function resample(p: MapPoint[], step: number, closed = false): MapPoint[] {
  const src = closed ? [...p, p[0]] : p;
  const out: MapPoint[] = [{ ...src[0] }];
  let carry = 0;
  for (let i = 1; i < src.length; i += 1) {
    const a = src[i - 1], b = src[i];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l < 1e-6) continue;
    let d = step - carry;
    while (d <= l) { out.push({ x: a.x + ((b.x - a.x) * d) / l, z: a.z + ((b.z - a.z) * d) / l }); d += step; }
    carry = l - (d - step);
  }
  const last = src[src.length - 1];
  if (closed) {
    if (Math.hypot(out[out.length - 1].x - out[0].x, out[out.length - 1].z - out[0].z) < step * 0.5) out.pop();
  } else if (Math.hypot(out[out.length - 1].x - last.x, out[out.length - 1].z - last.z) > 0.5) out.push({ ...last });
  return out;
}

/** Rounds corners: a few passes of a short moving average (the ends of an open line stay put). */
function smooth(p: MapPoint[], passes: number, closed: boolean): MapPoint[] {
  let line = p;
  const n = line.length;
  for (let k = 0; k < passes; k += 1) {
    const next: MapPoint[] = [];
    for (let i = 0; i < n; i += 1) {
      if (!closed && (i < 2 || i > n - 3)) { next.push(line[i]); continue; }
      let x = 0, z = 0;
      for (let j = -2; j <= 2; j += 1) { const q = line[(i + j + n) % n]; x += q.x; z += q.z; }
      next.push({ x: x / 5, z: z / 5 });
    }
    line = next;
  }
  return line;
}
