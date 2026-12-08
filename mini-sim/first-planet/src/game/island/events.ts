import { createSeededRandom } from "../seed";
export type FallingCargo = { x: number; z: number; ground: number; born: number; lands: number; expires: number };
export const CARGO_REWARD = 5;
export function createCargoEvents(seed: number, planet: string) {
  const random = createSeededRandom(seed, "island-cargo:" + planet);
  let nextAt = 150 + random() * 90;
  let active: FallingCargo | null = null;
  let collected = 0;
  function step(now: number, pilot: { x: number; y: number; z: number; mode: string }, findGround: (x: number, z: number) => number | null): number {
    if (active && now >= active.expires) active = null;
    if (!active && now >= nextAt) {
      for (let i = 0; i < 64; i++) {
        const a = random() * Math.PI * 2, r = 8 + random() * 32;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const ground = findGround(x, z);
        if (ground === null) continue;
        active = { x, z, ground, born: now, lands: now + 5, expires: now + 140 };
        break;
      }
      nextAt = now + (active ? 150 + random() * 90 : 15);
    }
    if (active && now >= active.lands && pilot.mode === "foot" && Math.abs(pilot.y - active.ground) < 1.8 && Math.hypot(pilot.x - active.x, pilot.z - active.z) < 1.6) {
      active = null; collected++; return CARGO_REWARD;
    }
    return 0;
  }
  return { step, get active() { return active; }, get nextAt() { return nextAt; }, get collected() { return collected; } };
}
export function cargoHeight(event: FallingCargo, now: number): number {
  return event.ground + .6 + 30 * Math.pow(Math.max(0, Math.min(1, (event.lands - now) / (event.lands - event.born))), 1.5);
}
