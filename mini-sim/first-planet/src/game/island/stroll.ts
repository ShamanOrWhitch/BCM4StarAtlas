// Owner 17.12 (Twinsun): "мир мёртвый: никто не двигается". Quest residents
// stroll a short loop around their post and walk back to it when the player
// comes near or a dialogue opens, so the talk circle (2.3 m around the post in
// sim.ts) always holds the visible resident. Pure: no THREE, no DOM.

export type StrollPost = { x: number; z: number; yaw: number };
export type StrollState = { x: number; z: number; yaw: number; leg: number; wait: number; moving: boolean; loop: ReadonlyArray<readonly [number, number]> };
/** True where a resident may stand (outside houses and other solid plots). */
export type StrollFree = (x: number, z: number) => boolean;

/** Farthest a resident wanders from its post, metres. */
export const STROLL_RADIUS = 1.6;
/** Player closer than this calls the resident home, metres. */
export const STROLL_CALL = 6;
const WALK = 0.55, HOME = 1.3, TURN = 3.2, PAUSE = 2.4, ARRIVE = 0.04;
// A small loop on both sides of the post (offsets in metres).
const LOOP: ReadonlyArray<readonly [number, number]> = [[1.3, 0.5], [0.4, 1.5], [-1.2, 0.7], [-0.6, -1.2], [0.9, -0.9]];

/** Loop points whose straight path from the post stays free; none free → the resident stays home. */
export function strollStart(post: StrollPost, seed = 0, free: StrollFree = () => true): StrollState {
  const loop = LOOP.filter(([ox, oz]) => [0.25, 0.5, 0.75, 1].every(k => free(post.x + ox * k, post.z + oz * k)));
  return { x: post.x, z: post.z, yaw: post.yaw, leg: loop.length ? Math.abs(Math.floor(seed)) % loop.length : 0, wait: PAUSE * (0.4 + (Math.abs(seed) % 3) * 0.3), moving: false, loop };
}

/** House plots grown by a margin, the shape scene.ts passes to strollStart. */
export function strollFreeOfPlots(plots: ReadonlyArray<{ x: number; z: number; w: number; d: number }>, margin = 0.8): StrollFree {
  return (x, z) => plots.every(h => Math.abs(x - h.x) > h.w / 2 + margin || Math.abs(z - h.z) > h.d / 2 + margin);
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const turnTo = (from: number, to: number, step: number) => {
  const d = wrap(to - from);
  return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
};

/** One fixed step. `playerDist` is measured to the post; `talking` pins the resident home. */
export function strollStep(s: StrollState, post: StrollPost, dt: number, playerDist: number, talking: boolean): StrollState {
  const home = talking || playerDist < STROLL_CALL || !s.loop.length;
  const [ox, oz] = s.loop[s.leg] ?? [0, 0];
  const tx = home ? post.x : post.x + ox, tz = home ? post.z : post.z + oz;
  const dx = tx - s.x, dz = tz - s.z, dist = Math.hypot(dx, dz);
  if (dist > ARRIVE) {
    const step = Math.min(dist, (home ? HOME : WALK) * dt);
    const yaw = turnTo(s.yaw, Math.atan2(dx, dz), TURN * dt);
    // Walk only once roughly facing the way: no sliding sideways.
    const facing = Math.cos(wrap(Math.atan2(dx, dz) - yaw)) > 0.5;
    return { ...s, x: facing ? s.x + dx / dist * step : s.x, z: facing ? s.z + dz / dist * step : s.z, yaw, moving: facing };
  }
  const settled = { ...s, x: tx, z: tz, moving: false };
  if (home) return { ...settled, yaw: turnTo(s.yaw, post.yaw, TURN * dt), wait: PAUSE };
  const wait = s.wait - dt;
  return wait > 0 ? { ...settled, wait } : { ...settled, leg: (s.leg + 1) % s.loop.length, wait: PAUSE };
}
