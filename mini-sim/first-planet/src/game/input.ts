export const held = new Set<string>();

// Touch release must not release a physical key or another simultaneous touch.
const touchOwners = new Map<string, Set<object>>();
export function pressTouch(code: string, owner: object) {
  let owners = touchOwners.get(code);
  if (!owners) { owners = new Set<object>(); touchOwners.set(code, owners); }
  owners.add(owner);
}
export function releaseTouch(code: string, owner: object) {
  const owners = touchOwners.get(code);
  if (!owners) return;
  owners.delete(owner);
  if (!owners.size) touchOwners.delete(code);
}
// An analog touch stick (Orbis flight) gives its strength instead of pressing keys. x right, y down, -1..1.
let touchStick: { x: number; y: number; owner: object } | null = null;
export function setTouchStick(x: number, y: number, owner: object) { touchStick = { x, y, owner }; }
export function releaseTouchStick(owner: object) { if (touchStick?.owner === owner) touchStick = null; }
export function readTouchStick(): { x: number; y: number } | null { return forced ? null : touchStick; }
export function clearTouchInput() { touchOwners.clear(); touchStick = null; }
function humanKeys() {
  if (!touchOwners.size) return held;
  return new Set([...held, ...touchOwners.keys()]);
}

let forced: Set<string> | null = null;

/** Keys pressed on the gamepad (gamepad.ts); they add to the keyboard. */
export const padKeysHeld = new Set<string>();

// Only the hall is turn-based. Island/race movement still uses activeKeys().
let dancePad1 = false;
let dancePad2: Set<string> | null = null;
let dancePad1Keys: Set<string> | null = null;
export function setDancePads(first: boolean, second: Set<string> | null, firstKeys: Set<string> | null = null) {
  dancePad1 = first;
  dancePad2 = second;
  dancePad1Keys = firstKeys;
}
export function danceControlSource(player: number): "pad1" | "pad2" | "keyboard" {
  return player === 0 ? (dancePad1 || padKeysHeld.size > 0 ? "pad1" : "keyboard") : dancePad2 ? "pad2" : "keyboard";
}
export function danceKeys(player: number): Set<string> {
  if (forced) return forced;
  const source = danceControlSource(player);
  return source === "pad1" ? (dancePad1Keys ?? padKeysHeld) : source === "pad2" ? dancePad2! : humanKeys();
}

export function activeKeys(includePad = true) {
  if (forced) return forced;
  const human = humanKeys();
  if (!includePad || !padKeysHeld.size) return human;
  const both = new Set(human);
  padKeysHeld.forEach((k) => both.add(k));
  return both;
}

export function setForced(codes: string[] | null) {
  forced = codes && codes.length ? new Set(codes) : null;
}

// Owner 17.12: «на джойстике слишком высокая чувствительность». The stick used to arrive as a held key, so any
// deflection was full lock. Now the stick is analog with a dead zone and a soft curve, and full lock is reached
// over a short ramp instead of in one frame. Forced input (tests, bots) stays exact.
let steerNow = 0, steerAt = 0;
function padSteer(): number | null {
  const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads || []) {
    if (!pad || !pad.connected) continue;
    const x = Number(pad.axes?.[0]) || 0, dz = 0.14;
    if (Math.abs(x) < dz) continue;
    const m = (Math.abs(x) - dz) / (1 - dz);
    return -Math.sign(x) * Math.pow(m, 1.7);
  }
  return null;
}
export function readDrive() {
  const keys = activeKeys();
  let steer = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) steer += 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) steer -= 1;
  if (!forced) {
    const human = humanKeys();
    const analog = padSteer();
    if (analog !== null) {
      // The stick's own key copy must not add full lock on top of the analog value.
      steer = (human.has("KeyA") || human.has("ArrowLeft") ? 1 : 0) - (human.has("KeyD") || human.has("ArrowRight") ? 1 : 0);
      steer = steer || analog;
    }
    const now = typeof performance !== "undefined" ? performance.now() : 0, dt = Math.min(0.1, Math.max(0, (now - steerAt) / 1000));
    steerAt = now;
    const goal = Math.max(-1, Math.min(1, steer)), rate = Math.abs(goal) < Math.abs(steerNow) ? 9 : 4.5;
    steerNow += Math.max(-rate * dt, Math.min(rate * dt, goal - steerNow));
    steer = steerNow;
  }
  steer = Math.max(-1, Math.min(1, steer - readTilt()));
  const throttle = keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0;
  const brake = keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0;
  const drift = keys.has("ShiftLeft") || keys.has("ShiftRight") || keys.has("Space");
  const handbrake = keys.has("KeyZ");
  const use = keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyE");
  const cam = keys.has("KeyV");
  return { throttle, brake, steer, drift, handbrake, use, cam };
}

let tiltOn = false;
let tiltNeutral = 0;
let tiltValue = 0;

function screenTilt(beta: number, gamma: number) {
  const angleRaw = screen.orientation && typeof screen.orientation.angle === "number"
    ? screen.orientation.angle
    : typeof window.orientation === "number"
      ? window.orientation
      : 90;
  const angle = ((angleRaw % 360) + 360) % 360;
  if (angle === 90) return -beta;
  if (angle === 270) return beta;
  if (angle === 180) return -gamma;
  return gamma;
}

if (typeof window !== "undefined") {
  window.addEventListener("deviceorientation", (event) => {
    if (!tiltOn) return;
    const horizontal = screenTilt(event.beta ?? 0, event.gamma ?? 0);
    tiltValue = Math.max(-1, Math.min(1, (horizontal - tiltNeutral) / 26));
  });
}

/** Same idea as the space TILT button: lean the phone to steer. */
export async function toggleTilt() {
  tiltOn = !tiltOn;
  tiltValue = 0;
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  if (tiltOn && ask) {
    try {
      await ask.call(DeviceOrientationEvent);
    } catch {
      tiltOn = false;
    }
  }
  if (tiltOn) tiltNeutral = 0;
  return tiltOn;
}

export function tiltEnabled() {
  return tiltOn;
}

export function readTilt() {
  return tiltOn ? tiltValue : 0;
}

export function bindKeyboard(target: Window) {
  const block = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
  const down = (event: KeyboardEvent) => {
    held.add(event.code);
    if (block.has(event.code)) event.preventDefault();
  };
  const up = (event: KeyboardEvent) => {
    held.delete(event.code);
  };
  const blur = () => { held.clear(); clearTouchInput(); };
  target.addEventListener("keydown", down);
  target.addEventListener("keyup", up);
  target.addEventListener("blur", blur);
  const vis = () => {
    if (document.visibilityState !== "visible") blur();
  };
  document.addEventListener("visibilitychange", vis);
  return () => {
    target.removeEventListener("keydown", down);
    target.removeEventListener("keyup", up);
    target.removeEventListener("blur", blur);
    document.removeEventListener("visibilitychange", vis);
  };
}
