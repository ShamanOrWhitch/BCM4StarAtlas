import { createSeededRandom } from "../seed";
import { dampedImpulse } from "../spring";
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

// T24: presentation only. Collection still clears the gameplay event and pays
// its reward exactly once. The spent crate briefly remains as visual feedback.
export type CargoVisual = { phase: "falling" | "closed" | "open"; x: number; y: number; z: number };
export function createCargoPresentation() {
  let previous: FallingCargo | null = null;
  let seenCollected = 0;
  let opened: CargoVisual | null = null;
  let openUntil = 0;
  return function present(active: FallingCargo | null, collected: number, now: number): CargoVisual | null {
    if (active) {
      previous = active;
      seenCollected = collected;
      opened = null;
      return { phase: now < active.lands ? "falling" : "closed", x: active.x, y: cargoHeight(active, now) - .6, z: active.z };
    }
    if (previous && collected > seenCollected) {
      opened = { phase: "open", x: previous.x, y: previous.ground, z: previous.z };
      openUntil = now + 2;
    }
    previous = null;
    seenCollected = collected;
    if (now >= openUntil) opened = null;
    return opened;
  };
}

/** Visual only: a landed crate rebounds, with no change to its pickup/collision anchor. */
export function cargoLandingBounce(event:FallingCargo|null,now:number):number {
  return event?Math.abs(dampedImpulse(now-event.lands,4.2,2.2,4.5,1.25)):0;
}

/** IDEA-079: reward feedback for the spent cargo anchor, never a second pickup. */
export function cargoPickupPose(age:number,hasOpenModel:boolean) {
  const t=Number.isFinite(age)?Math.max(0,age):2;
  const bounce=Math.abs(dampedImpulse(t,3,3.2,6,.55));
  if(hasOpenModel)return {visible:t<2,offset:bounce,scale:1};
  const progress=Math.min(1,t/.55);
  return {visible:progress<1,offset:.32*progress+bounce,scale:1-progress};
}
