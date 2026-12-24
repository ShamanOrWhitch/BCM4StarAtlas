import { padFlightAxes, padKeys } from "../gamepad";
import type { Intent } from "./orbis";

type Pad = Parameters<typeof padKeys>[0];
const STICK_DEAD = 0.16; // the pad's left stick (crew-core padFlightAxes)
const strength = (v: number) => (Math.abs(v) <= STICK_DEAD ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - STICK_DEAD) / (1 - STICK_DEAD)));
const unit = (v: number) => Math.max(-1, Math.min(1, v));

/** The two inversion boxes of the space flight's settings; a page without that flight gets their defaults. */
export type FlightInversion = { pitch: boolean; yaw: boolean };
export function spaceInversion(): FlightInversion {
  const api = (globalThis as { BCMiniSimAPI?: { getFlightInversion?: () => FlightInversion } }).BCMiniSimAPI;
  return api?.getFlightInversion?.() ?? { pitch: true, yaw: false };
}

/** Orbis flight from keys (keyboard, touch buttons: A/D slip as in space, Q/E and the arrows turn), the mouse, the pad, the phone's stick (thrust and turn) and its tilt (turn and nose). R/F and the buttons move straight up and down. The sticks keep their strength, as in space (O1). */
export function flightIntent(keys: ReadonlySet<string>, pad: Pad | null | undefined, padFire: boolean, touch?: { x: number; y: number } | null, tilt?: { yaw: number; pitch: number } | null, mouse?: { yaw: number; pitch: number; fire: boolean } | null, invert: FlightInversion = { pitch: true, yaw: false }): Intent {
  const nose = invert.pitch ? 1 : -1, side = invert.yaw ? -1 : 1; // as in space: the pad's right stick and the tilt, not the mouse
  const axes = pad ? padFlightAxes(pad) : null;
  // The pad's own buttons still press keys; its sticks do so only when an older crew-core has no axes to give.
  const padHeld = pad ? padKeys(axes ? { axes: [], buttons: pad.buttons } : pad, "orbis") : new Set<string>();
  const on = (...codes: string[]) => (codes.some((c) => keys.has(c) || padHeld.has(c)) ? 1 : 0);
  const key = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
  const old = (code: string) => (padHeld.has(code) ? 1 : 0); // that older crew-core turns with A/D and slips with Q/E
  const thrust = unit(on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") + (axes?.thrust ?? 0) - strength(touch?.y ?? 0));
  return {
    thrust: thrust < 0 ? thrust * 0.6 : thrust, // reverse is weaker than forward
    yaw: unit(key("KeyE", "ArrowRight") - key("KeyQ", "ArrowLeft") + old("KeyD") - old("KeyA") + side * ((axes?.yaw ?? 0) + (tilt?.yaw ?? 0)) + strength(touch?.x ?? 0) + (mouse?.yaw ?? 0)),
    lift: unit(on("KeyR") - on("KeyF")),
    // The right stick pulled back raises the nose: the space flight's own default (settings.invertPitch).
    pitch: unit(nose * ((tilt?.pitch ?? 0) - (axes?.lift ?? 0)) + (mouse?.pitch ?? 0)),
    strafe: unit(key("KeyD") - key("KeyA") + old("KeyE") - old("KeyQ") + (axes?.strafe ?? 0)),
    boost: on("ShiftLeft", "ShiftRight"),
    fire: keys.has("Space") || padFire || !!mouse?.fire,
  };
}
