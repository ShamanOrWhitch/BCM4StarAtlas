/**
 * Ship damage you can see (owner 29.11.2026: "корабли-то должны ломаться так-то"). Pure maths on a mesh's position
 * (and colour) arrays, so the race world, the battle and later the Warp can share it, and node can test it.
 *
 *   dent(positions, at, radius, depth, centre, seed)  push the vertices near `at` in toward `centre`, most at `at`,
 *                                                     none beyond `radius`, with a little roughness; returns how
 *                                                     many moved
 *   tearOff(positions, colors, at, radius)            take the triangles whose middle is near `at` out of the hull
 *                                                     (collapsed to zero area there) and return them as a piece
 *
 * Positions are non-indexed triangles (three vertices each), as bake() makes them. No fire: in open space there is
 * nothing to burn (D-129); on a planet the race has none either yet.
 */
export type V3 = { x: number; y: number; z: number };

function hash(n: number) {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function dent(positions: Float32Array, at: V3, radius: number, depth: number, centre: V3, seed = 1) {
  let moved = 0;
  const r2 = radius * radius;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const dx = x - at.x, dy = y - at.y, dz = z - at.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r2) continue;
    const f = 1 - Math.sqrt(d2) / radius;
    // Roughness that depends on where the vertex is, so the same corner of a triangle moves the same way.
    const rough = 0.75 + 0.5 * hash(Math.round(x * 97) * 73856093 ^ Math.round(y * 97) * 19349663 ^ Math.round(z * 97) * 83492791 ^ seed);
    const push = depth * f * f * rough;
    const cx = centre.x - x, cy = centre.y - y, cz = centre.z - z;
    const l = Math.hypot(cx, cy, cz) || 1;
    positions[i] = x + (cx / l) * push;
    positions[i + 1] = y + (cy / l) * push;
    positions[i + 2] = z + (cz / l) * push;
    moved += 1;
  }
  return moved;
}

/**
 * Marks the paint around a hit (owner 30.11.2026: "поломки постепенной корабля визуально не вижу"): blackened toward
 * the middle of the hit, here and there scraped to bare grey metal. Returns how many vertices changed.
 */
export function scorch(colors: Float32Array, positions: Float32Array, at: V3, radius: number, seed = 1) {
  let marked = 0;
  const r2 = radius * radius;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const dx = x - at.x, dy = y - at.y, dz = z - at.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r2) continue;
    const f = 1 - Math.sqrt(d2) / radius;
    const h = hash(Math.round(x * 53) * 73856093 ^ Math.round(z * 53) * 19349663 ^ seed * 83492791);
    if (h < 0.22 * f) {
      // A scrape: the paint gone, bare metal.
      colors[i] = colors[i + 1] = colors[i + 2] = 0.55 + h * 0.3;
    } else {
      const k = 1 - Math.min(0.85, f * 1.1) * (0.7 + h * 0.3);
      colors[i] *= k; colors[i + 1] *= k; colors[i + 2] *= k;
    }
    marked += 1;
  }
  return marked;
}

export function tearOff(positions: Float32Array, colors: Float32Array | null, at: V3, radius: number) {
  const r2 = radius * radius;
  const out: number[] = [];
  const outCol: number[] = [];
  for (let t = 0; t + 8 < positions.length; t += 9) {
    const mx = (positions[t] + positions[t + 3] + positions[t + 6]) / 3;
    const my = (positions[t + 1] + positions[t + 4] + positions[t + 7]) / 3;
    const mz = (positions[t + 2] + positions[t + 5] + positions[t + 8]) / 3;
    const dx = mx - at.x, dy = my - at.y, dz = mz - at.z;
    if (dx * dx + dy * dy + dz * dz >= r2) continue;
    // Already torn (zero area): skip.
    if (positions[t] === positions[t + 3] && positions[t + 3] === positions[t + 6] &&
        positions[t + 1] === positions[t + 4] && positions[t + 2] === positions[t + 5]) continue;
    for (let k = 0; k < 9; k += 1) {
      out.push(positions[t + k]);
      if (colors) outCol.push(colors[t + k]);
    }
    for (let v = 0; v < 3; v += 1) {
      positions[t + v * 3] = mx;
      positions[t + v * 3 + 1] = my;
      positions[t + v * 3 + 2] = mz;
    }
  }
  return { positions: new Float32Array(out), colors: colors ? new Float32Array(outCol) : null };
}
