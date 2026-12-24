/*
 * Orbis: fly with the mouse, as in space (O1, owner 24.12.2026: "Да, как в космосе"). The same
 * kick per pixel, drift and capture rules as the flight in assets/js/mini-sim.js;
 * scripts/orbis-mouse.test.mjs holds the two together. Moving sideways turns; the move that pitches
 * the space ship up climbs here, because a hovering ship has no pitch.
 */
const TURN_PER_PX = 0.0032; // rad/s
const CLIMB_PER_PX = 0.0036;
const DRAG = 0.55;
const HOVER_STEP = 80; // px, one event without the capture
const FULL = 1.5; // rad/s, the Orbis hull's own turn rate (ship-core.js)

const cap = (v: number) => Math.max(-FULL, Math.min(FULL, v));

export function createFlightMouse(canvas: HTMLCanvasElement, flying: () => boolean) {
  const doc = canvas.ownerDocument, win = doc.defaultView!;
  let turn = 0, climb = 0, firing = false, refused = false, armed = false;
  const locked = () => doc.pointerLockElement === canvas;
  const still = () => { turn = climb = 0; firing = false; };

  // A click on the planet captures the mouse; Esc or the middle button gives the cursor back.
  const click = (event: MouseEvent) => {
    if (!flying() || locked() || (event as PointerEvent).pointerType === "touch") return;
    armed = true;
    if (refused) return;
    const denied = () => { refused = true; };
    if (!canvas.requestPointerLock) { denied(); return; }
    try { (canvas.requestPointerLock() as Promise<void> | undefined)?.catch?.(denied); } catch { denied(); }
  };
  const move = (event: MouseEvent) => {
    if (!flying()) return;
    const held = locked(), hover = refused && armed;
    if (!held && !(event.target === canvas && (event.buttons & 1 || hover))) return;
    const px = (v: number) => (held ? v || 0 : Math.max(-HOVER_STEP, Math.min(HOVER_STEP, v || 0)));
    turn = cap(turn + px(event.movementX) * TURN_PER_PX);
    climb = cap(climb - px(event.movementY) * CLIMB_PER_PX);
  };
  const down = (event: MouseEvent) => {
    if (!locked()) return;
    if (event.button === 0) firing = flying();
    if (event.button === 1) { event.preventDefault(); doc.exitPointerLock(); }
  };
  const up = (event: MouseEvent) => { if (event.button === 0) firing = false; };
  const lockChange = () => { if (locked()) refused = false; else firing = false; };
  const blur = () => { armed = false; still(); };

  canvas.addEventListener("click", click);
  doc.addEventListener("mousemove", move);
  doc.addEventListener("mousedown", down);
  doc.addEventListener("mouseup", up);
  doc.addEventListener("pointerlockchange", lockChange);
  win.addEventListener("blur", blur);

  /** Not flying (menu, orbit, hack, leaving): stop, and give the cursor back. */
  const release = () => {
    still();
    armed = false;
    if (locked()) doc.exitPointerLock();
  };
  return {
    release,
    /** Turn (right +), climb (up +) and fire for this frame; the push then fades as the space ship's does. */
    read(dt: number): { yaw: number; lift: number; fire: boolean } {
      const now = { yaw: turn / FULL, lift: climb / FULL, fire: firing };
      const fade = Math.exp(-DRAG * dt);
      turn = Math.abs(turn) < 1e-3 ? 0 : turn * fade;
      climb = Math.abs(climb) < 1e-3 ? 0 : climb * fade;
      return now;
    },
    dispose() {
      release();
      canvas.removeEventListener("click", click);
      doc.removeEventListener("mousemove", move);
      doc.removeEventListener("mousedown", down);
      doc.removeEventListener("mouseup", up);
      doc.removeEventListener("pointerlockchange", lockChange);
      win.removeEventListener("blur", blur);
    },
  };
}
