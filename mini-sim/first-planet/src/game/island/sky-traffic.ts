// Owner 17.12 (Twinsun): "мир мёртвый: никто не двигается". Sky traffic: now
// and then a small ship from the catalogue crosses the sky low, a stone's
// throw beside the player, a sign the sector is lived in. Which ship, its heading, height and
// where it is along the pass are a pure function of time and seed: nothing to
// drift or leak. The caller fixes the pass centre (the player's spot when the
// pass begins), so a ship never slides sideways when the player walks.
// Pure: no THREE, no DOM.

/** Seconds between the starts of two passes. */
export const TRAFFIC_PERIOD = 34;
/** Seconds a pass lasts, entry to exit. */
export const TRAFFIC_PASS = 13;
/** Time of the first pass start, so a new arrival sees one soon. */
export const TRAFFIC_FIRST = 6;
/** Distance from the pass centre to the entry and exit points, metres. */
export const TRAFFIC_HALF = 170;
/** Height of the flight above the pass centre, metres: low enough that a player looking ahead sees it (the third-person frame tops out ~11° over the horizon), above the 8.6 m lighthouse. */
export const TRAFFIC_ALT: readonly [number, number] = [16, 22];
/** Least height over the ground right under the ship (mesas, dunes), metres. */
export const TRAFFIC_CLEARANCE = 10;
/**
 * How far beside the pass centre the ship flies, metres (either side). Not
 * overhead: from beside, at this range, the whole pass stays under the top of
 * the third-person frame and crosses it sideways (Planet Lab 19.12: a ship
 * aimed at the player was a 15 px dot at the frame edge, then gone overhead).
 */
export const TRAFFIC_MISS: readonly [number, number] = [70, 120];

export type TrafficPass = {
  /** Pass number since the scene opened. */
  index: number;
  /** Progress along the pass, 0 at entry, 1 at exit. */
  u: number;
  /** Which of the loaded hulls flies this pass. */
  ship: number;
  /** Direction of travel on the ground (radians). */
  heading: number;
  altitude: number;
  /** Signed sideways miss of the centre. */
  miss: number;
};

export type TrafficPose = { x: number; y: number; z: number; yaw: number; bank: number };

function hash(seed: number, index: number, salt: number) {
  let h = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The pass flying at time t, or null between passes (and with no hulls). */
export function trafficPass(t: number, seed: number, ships: number): TrafficPass | null {
  if (ships < 1 || !(t >= TRAFFIC_FIRST)) return null;
  const since = t - TRAFFIC_FIRST;
  const index = Math.floor(since / TRAFFIC_PERIOD);
  const local = since - index * TRAFFIC_PERIOD;
  if (local >= TRAFFIC_PASS) return null;
  const s = seed >>> 0;
  return {
    index,
    u: local / TRAFFIC_PASS,
    ship: Math.min(ships - 1, Math.floor(hash(s, index, 1) * ships)),
    heading: hash(s, index, 2) * Math.PI * 2,
    altitude: TRAFFIC_ALT[0] + hash(s, index, 3) * (TRAFFIC_ALT[1] - TRAFFIC_ALT[0]),
    miss: (hash(s, index, 5) < 0.5 ? -1 : 1) * (TRAFFIC_MISS[0] + hash(s, index, 4) * (TRAFFIC_MISS[1] - TRAFFIC_MISS[0])),
  };
}

/**
 * Where the ship of a pass is, around the pass centre (cx, cy, cz).
 * yaw turns a hull whose nose is on local −Z to face its travel.
 */
export function trafficPose(pass: TrafficPass, cx: number, cy: number, cz: number): TrafficPose {
  const dx = Math.cos(pass.heading), dz = Math.sin(pass.heading);
  const along = (pass.u * 2 - 1) * TRAFFIC_HALF;
  // A gentle climb across the pass and a slow sway, so the flight is not a ruler line.
  const y = cy + pass.altitude + (pass.u - 0.5) * 8 + Math.sin(pass.u * Math.PI * 3 + pass.index) * 0.8;
  return {
    x: cx + dx * along - dz * pass.miss,
    y,
    z: cz + dz * along + dx * pass.miss,
    yaw: Math.atan2(-dx, -dz),
    bank: Math.sin(pass.u * Math.PI * 2 + pass.index) * 0.12,
  };
}
