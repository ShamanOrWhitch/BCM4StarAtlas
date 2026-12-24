import { padFlightAxes, padKeys } from "../gamepad";
import type { Intent } from "./orbis";

type Pad = Parameters<typeof padKeys>[0];
const STICK_DEAD = 0.16; // the pad's left stick (crew-core padFlightAxes)
const strength = (v: number) => (Math.abs(v) <= STICK_DEAD ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - STICK_DEAD) / (1 - STICK_DEAD)));
const unit = (v: number) => Math.max(-1, Math.min(1, v));

/** Orbis flight from keys (keyboard, touch buttons), the pad, the phone's stick (thrust and turn) and its tilt (turn and climb). The sticks keep their strength, as in space (O1). */
export function flightIntent(keys: ReadonlySet<string>, pad: Pad | null | undefined, padFire: boolean, touch?: { x: number; y: number } | null, tilt?: { yaw: number; lift: number } | null): Intent {
  const axes = pad ? padFlightAxes(pad) : null;
  // The pad's own buttons still press keys; its sticks do so only when an older crew-core has no axes to give.
  const padHeld = pad ? padKeys(axes ? { axes: [], buttons: pad.buttons } : pad, "orbis") : new Set<string>();
  const on = (...codes: string[]) => (codes.some((c) => keys.has(c) || padHeld.has(c)) ? 1 : 0);
  const thrust = unit(on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") + (axes?.thrust ?? 0) - strength(touch?.y ?? 0));
  return {
    thrust: thrust < 0 ? thrust * 0.6 : thrust, // reverse is weaker than forward
    yaw: unit(on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") + (axes?.yaw ?? 0) + strength(touch?.x ?? 0) + (tilt?.yaw ?? 0)),
    lift: unit(on("KeyR") - on("KeyF") + (axes?.lift ?? 0) + (tilt?.lift ?? 0)),
    strafe: unit(on("KeyE") - on("KeyQ") + (axes?.strafe ?? 0)),
    boost: on("ShiftLeft", "ShiftRight"),
    fire: keys.has("Space") || padFire,
  };
}
