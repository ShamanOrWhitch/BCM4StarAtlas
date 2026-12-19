// Owner 17.12 (Twinsun): "мир мёртвый" and "швы между текстурами … маскировать
// песком, пылью, движением поверх". Low drifting sand: grains skim the ground
// downwind in a square box that follows the player, so there is always motion
// over the seams in view. Positions are a pure function of time (no state to
// drift or leak): grain i starts at a seeded spot and moves at its own speed;
// it wraps across the box, so it never leaves the player's surroundings.
// Pure: no THREE, no DOM.

export type SandDrift = {
  count: number;
  /** Half side of the box around the player, metres. */
  half: number;
  /** Wind direction (unit vector on the ground). */
  wx: number;
  wz: number;
  /** Per grain: start offset in the box, speed (m/s), hop phase, hop height and lateral sway. */
  ox: Float32Array;
  oz: Float32Array;
  speed: Float32Array;
  phase: Float32Array;
  hop: Float32Array;
};

/** Lowest and highest grain height above the ground, metres. */
export const DRIFT_MIN_Y = 0.06;
export const DRIFT_MAX_Y = 0.9;
/** Grain speed range downwind, metres per second. */
export const DRIFT_SPEED: readonly [number, number] = [2.2, 5.2];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSandDrift(count: number, seed = 0, half = 22, windAngle = 0.6): SandDrift {
  const r = mulberry(seed ^ 0x5a17d);
  const d: SandDrift = {
    count, half, wx: Math.cos(windAngle), wz: Math.sin(windAngle),
    ox: new Float32Array(count), oz: new Float32Array(count), speed: new Float32Array(count),
    phase: new Float32Array(count), hop: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    d.ox[i] = (r() * 2 - 1) * half;
    d.oz[i] = (r() * 2 - 1) * half;
    d.speed[i] = DRIFT_SPEED[0] + r() * (DRIFT_SPEED[1] - DRIFT_SPEED[0]);
    d.phase[i] = r() * Math.PI * 2;
    // Most grains skim; a few are lifted higher by gusts.
    d.hop[i] = 0.08 + Math.pow(r(), 2.2) * (DRIFT_MAX_Y - DRIFT_MIN_Y - 0.12);
  }
  return d;
}

/** Wrap v into [-half, half). */
const wrap = (v: number, half: number) => {
  const side = half * 2;
  return ((((v + half) % side) + side) % side) - half;
};

/**
 * Fill out (xyz per grain) for time t around the centre (cx, cz).
 * ground(x, z) is the surface height; grains over water (ground < floor) sit on floor.
 */
export function sandDriftFill(d: SandDrift, t: number, cx: number, cz: number, ground: (x: number, z: number) => number, out: Float32Array, floor = 0) {
  // Box cells are world-anchored: a grain keeps its world path as the player
  // walks, instead of being dragged along with the camera.
  for (let i = 0; i < d.count; i++) {
    const along = d.speed[i] * t;
    const sway = Math.sin(t * 1.7 + d.phase[i]) * 0.35;
    const wx = d.ox[i] + d.wx * along - d.wz * sway;
    const wz = d.oz[i] + d.wz * along + d.wx * sway;
    const x = cx + wrap(wx - cx, d.half);
    const z = cz + wrap(wz - cz, d.half);
    // Hop: a quick rise and a longer fall, as a grain bounced off the dune.
    const beat = (t * d.speed[i] * 0.45 + d.phase[i]) % 1;
    const lift = DRIFT_MIN_Y + d.hop[i] * Math.sin(Math.PI * Math.pow(beat, 0.6));
    out[i * 3] = x;
    out[i * 3 + 1] = Math.max(floor, ground(x, z)) + lift;
    out[i * 3 + 2] = z;
  }
}
