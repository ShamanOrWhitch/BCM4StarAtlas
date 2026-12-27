/**
 * Gamepad reader for First Planet and Shoal Race (owner 24.11.2026: "в этом меню я gamepad ничего не
 * могу выбрать, и управление на планете gamepad отсутствует… гонка на джойстике не работает";
 * "управление должно быть прописано не для каждой планеты отдельно, а для разных игр в crew-core и
 * подгружено нужное по форме уровня").
 *
 * The mapping lives in crew-core.js (window.BCMCrewCore.padKeysFor(form, pad)), one scheme per kind of
 * game: "island" for walking and riding on any planet, "race" for Shoal Race. This file only reads the
 * pad each frame, hands the keys to input.ts (padKeysHeld) and drives menus marked [data-gamepad-menu]:
 * d-pad/stick move a visible focus, A presses, B or Start act as Escape. Start in play is Escape (pause).
 */
import { padKeysHeld, setDancePads } from "./input";

export const padHeld = padKeysHeld;

export type GameForm = "sector" | "battle" | "island" | "race" | "orbis";
type PadLike = { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] };
type Rect = { x: number; y: number; w: number; h: number };
export type Dir = "up" | "down" | "left" | "right";

export type FlightAxes = { thrust: number; strafe: number; yaw: number; lift: number };

type CrewCoreControls = {
  padKeysFor: (form: string, pad: PadLike) => Set<string>;
  padFlightAxes?: (pad: PadLike) => FlightAxes;
  padButtonDown: (pad: PadLike, i: number) => boolean;
  nextMenuFocus: (rects: Rect[], from: number, dir: Dir) => number;
};

function core(): CrewCoreControls | null {
  const c = (globalThis as unknown as { BCMCrewCore?: Partial<CrewCoreControls> }).BCMCrewCore;
  return c && typeof c.padKeysFor === "function" && typeof c.nextMenuFocus === "function" && typeof c.padButtonDown === "function"
    ? (c as CrewCoreControls) : null;
}

/** The keys this pad state presses in a game form (crew-core's scheme). Empty without crew-core. */
export function padKeys(pad: PadLike, form: GameForm = "island") {
  const c = core();
  if (!c) return new Set<string>();
  if (form === "race") {
    const keys = c.padKeysFor(form, pad);
    if (c.padButtonDown(pad, 11)) keys.add("KeyR"); // R3: return to the track
    return keys;
  }
  if (form !== "battle" && form !== "sector") return c.padKeysFor(form, pad);
  // Preserve the original flight buttons and add the vertical flight axis.
  const keys = c.padKeysFor("island", pad);
  const flight = c.padKeysFor("orbis", { axes: pad.axes, buttons: [] });
  if (flight.has("KeyR")) keys.add("KeyR");
  if (flight.has("KeyF")) keys.add("KeyF");
  if (form === "battle" && keys.has("KeyT")) keys.add("KeyG"); // R3, unused by the battle
  return keys;
}

/** The flight sticks with their strength; null when this crew-core has none. */
export function padFlightAxes(pad: PadLike): FlightAxes | null {
  return core()?.padFlightAxes?.(pad) ?? null;
}

/** Menu focus step (crew-core's rule). */
export function nextFocus(rects: Rect[], from: number, dir: Dir) {
  const c = core();
  return c ? c.nextMenuFocus(rects, from, dir) : from;
}

function visibleMenu(): HTMLElement | null {
  const menus = Array.from(document.querySelectorAll<HTMLElement>("[data-gamepad-menu]"));
  for (let i = menus.length - 1; i >= 0; i -= 1) {
    const m = menus[i];
    if (m.closest(".is-preloading, [hidden]")) continue;
    if (m.offsetParent !== null || m.getClientRects().length) return m;
  }
  return null;
}

function menuButtons(menu: HTMLElement) {
  return Array.from(menu.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"))
    .filter((b) => b.offsetParent !== null || b.getClientRects().length);
}

/** A game that reads the pad itself reports its own press, so the labels do not wait for the pad sampler. */
export function notePadAction(win: Window) {
  (win as Window & { BCMInputDevice?: { noteGamepadAction?: () => void } }).BCMInputDevice?.noteGamepadAction?.();
}
function pressKey(code: string) {
  for (const type of ["keydown", "keyup"]) {
    const event = new KeyboardEvent(type, { code, key: code });
    Object.defineProperty(event, "bcmInputSource", { value: "gamepad" });
    window.dispatchEvent(event);
  }
}

let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  const style = document.createElement("style");
  style.textContent = "[data-gamepad-menu] [data-gp-focus]{outline:3px solid #ffd23a!important;outline-offset:3px;box-shadow:0 0 0 6px rgba(255,210,58,.25)!important}";
  document.head.appendChild(style);
}

/** Read the first pad for movement/menus and the second separately for the hall. Returns the unbind. */
export function bindGamepad(win: Window, form: GameForm | (() => GameForm) = "island", danceRoomActive: () => boolean = () => false, cycleTrainingTrack?: () => void, requestTrainingLesson?: () => void) {
  if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return () => {};
  let frame = 0;
  let prev = new Set<string>();
  let prevStart = false;
  let navHold = 0;
  let focused: HTMLElement | null = null;
  let launchHeld = false;
  const loop = (now: number) => {
    frame = win.requestAnimationFrame(loop);
    const c = core();
    const pads = Array.from(navigator.getGamepads()).filter(Boolean);
    const p = pads[0] as PadLike | undefined;
    if (!p || !c) {
      launchHeld = false;
      padHeld.clear();
      setDancePads(false, null);
      prev.clear();
      prevStart = false;
      return;
    }
    const p2 = pads[1] as PadLike | undefined;
    const currentForm = typeof form === "function" ? form() : form;
    const keys = padKeys(p, currentForm);
    const start = c.padButtonDown(p, 9);
    const startEdge = start && !prevStart;
    const pressedA = c.padButtonDown(p, 0) && !prev.has("pad:A");
    const pressedB = c.padButtonDown(p, 1) && !prev.has("pad:B");
    const menu = visibleMenu();
    // A confirms entry. A held across the menu transition must not start a war.
    if (currentForm !== "battle" || !c.padButtonDown(p, 0)) launchHeld = false;
    else if (menu) launchHeld = true;
    if (launchHeld) keys.delete("Space");
    if (menu) {
      ensureStyle();
      padHeld.clear();
      setDancePads(true, p2 ? new Set<string>() : null);
      const buttons = menuButtons(menu);
      if (focused && !buttons.includes(focused)) focused = null;
      if (!focused && buttons.length) focused = buttons[0];
      // Orbis flight turns with the right stick and keeps the d-pad for spells; a menu over it moves as every menu does.
      const nav = currentForm === "orbis" ? c.padKeysFor("island", p) : keys;
      const dir: Dir | null = nav.has("KeyW") ? "up" : nav.has("KeyS") ? "down" : nav.has("KeyA") ? "left" : nav.has("KeyD") ? "right" : null;
      if (dir && focused && now > navHold) {
        notePadAction(win);
        const rects = buttons.map((b) => {
          const r = b.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height };
        });
        focused = buttons[c.nextMenuFocus(rects, buttons.indexOf(focused), dir)] || focused;
        navHold = now + 220;
      }
      if (!dir) navHold = 0;
      buttons.forEach((b) => (b === focused ? b.setAttribute("data-gp-focus", "") : b.removeAttribute("data-gp-focus")));
      if (focused && document.activeElement !== focused) focused.focus({ preventScroll: false });
      if (pressedA && focused) { notePadAction(win); focused.click(); }
      if (pressedB || startEdge) { notePadAction(win); pressKey("Escape"); }
    } else {
      if (focused) focused.removeAttribute("data-gp-focus");
      focused = null;
      padHeld.clear();
      keys.forEach((k) => padHeld.add(k));
      // Triggers zoom in the room, not the dancer. Flight/race mappings are unchanged.
      const dancePad = (pad: PadLike) => c.padKeysFor(currentForm, { axes: pad.axes,
        buttons: pad.buttons.map((b, i) => i === 6 || i === 7 ? { pressed: false, value: 0 } : b) });
      const inRoom = danceRoomActive();
      setDancePads(true, p2 ? (inRoom ? dancePad(p2) : c.padKeysFor(currentForm, p2)) : null, inRoom ? dancePad(p) : null);
      if (startEdge) { notePadAction(win); pressKey("Escape"); }
      // Hall-only callbacks: L3 is free, R3 has no action in dance.
      if (c.padButtonDown(p, 10) && !prev.has("pad:L3")) cycleTrainingTrack?.();
      if (inRoom && c.padButtonDown(p, 11) && !prev.has("pad:R3")) requestTrainingLesson?.();
    }
    prev = new Set(keys);
    if (c.padButtonDown(p, 10)) prev.add("pad:L3");
    if (c.padButtonDown(p, 11)) prev.add("pad:R3");
    if (c.padButtonDown(p, 0)) prev.add("pad:A");
    if (c.padButtonDown(p, 1)) prev.add("pad:B");
    prevStart = start;
  };
  frame = win.requestAnimationFrame(loop);
  return () => {
    win.cancelAnimationFrame(frame);
    padHeld.clear();
    setDancePads(false, null);
  };
}
