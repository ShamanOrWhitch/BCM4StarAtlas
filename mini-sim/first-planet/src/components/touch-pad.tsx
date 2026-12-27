/*
 * Touch controls for First Planet and Shoal Race (owner 23.11.2026: "у нас нет никакого
 * управления у телефонов ни у First Planet, ни у гонок").
 *
 * Shown by code on a touch device (not by a CSS class a WordPress theme can override): a
 * stick on the left that holds the movement keys, a few round action buttons on the right,
 * rare actions as small pills. Touch owns its own codes, merged at the input boundary.
 */
import { useEffect, useRef, useState } from "react";
import { pressTouch, releaseTouch, releaseTouchStick, setTouchStick } from "@/game/input";

export function isTouchDevice() {
  if (typeof window === "undefined") return false;
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0 || coarse;
}

export function useTouchDevice() {
  const [touch] = useState(isTouchDevice);
  return touch;
}

export type TouchButton = { code: string; label: string; primary?: boolean; onTap?: () => void };
export type TouchStick = { up?: string; down?: string; left: string; right: string };

const STICK_R = 56; // px, knob travel
const STICK_ON = 0.35; // share of the travel that presses a direction

function useHeldCodes() {
  // Codes this pad pressed, released on unmount so nothing stays stuck.
  const mine = useRef(new Set<string>());
  useEffect(() => () => { mine.current.forEach((code) => releaseTouch(code, mine.current)); mine.current.clear(); }, []);
  return {
    press(code: string) { pressTouch(code, mine.current); mine.current.add(code); },
    release(code: string) { releaseTouch(code, mine.current); mine.current.delete(code); },
  };
}

function Stick({ keys, analog }: { keys: TouchStick; analog: boolean }) {
  const { press, release } = useHeldCodes();
  const base = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef(new Set<string>());
  const owner = useRef({});
  useEffect(() => { const mine = owner.current; return () => releaseTouchStick(mine); }, []);

  const apply = (dx: number, dy: number) => {
    if (analog) { setTouchStick(dx, dy, owner.current); return; }
    const want = new Set<string>();
    if (dx < -STICK_ON) want.add(keys.left);
    if (dx > STICK_ON) want.add(keys.right);
    if (keys.up && dy < -STICK_ON) want.add(keys.up);
    if (keys.down && dy > STICK_ON) want.add(keys.down);
    active.current.forEach((code) => { if (!want.has(code)) { release(code); active.current.delete(code); } });
    want.forEach((code) => { if (!active.current.has(code)) { press(code); active.current.add(code); } });
  };

  const move = (clientX: number, clientY: number) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    let x = clientX - (rect.left + rect.width / 2);
    let y = clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(x, y);
    if (len > STICK_R) { x = (x / len) * STICK_R; y = (y / len) * STICK_R; }
    setKnob({ x, y });
    apply(x / STICK_R, y / STICK_R);
  };

  const end = () => { setKnob({ x: 0, y: 0 }); if (analog) releaseTouchStick(owner.current); else apply(0, 0); };

  return (
    <div
      ref={base}
      data-bcm-touch-stick=""
      className="pointer-events-auto relative rounded-full border border-line bg-surface/45 backdrop-blur-sm"
      style={{ width: 132, height: 132, touchAction: "none" }}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event.clientX, event.clientY); }}
      onPointerMove={(event) => { if (event.buttons || event.pointerType === "touch") move(event.clientX, event.clientY); }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div
        className="absolute rounded-full bg-primary/85 shadow-lg"
        style={{ width: 56, height: 56, left: 38 + knob.x, top: 38 + knob.y }}
      />
    </div>
  );
}

function RoundButton({ button, size }: { button: TouchButton; size: number | string }) {
  const { press, release } = useHeldCodes();
  return (
    <button
      type="button"
      data-bcm-touch-button={button.code}
      className={`pointer-events-auto rounded-full border border-line text-xs font-semibold shadow-lg backdrop-blur-sm ${button.primary ? "bg-primary text-bg" : "bg-surface/70 text-fg"}`}
      style={{ width: size, height: size, touchAction: "none" }}
      onClick={button.onTap}
      onPointerDown={(event) => { if (!button.onTap) { event.currentTarget.setPointerCapture(event.pointerId); press(button.code); } }}
      onPointerUp={() => release(button.code)}
      onPointerCancel={() => release(button.code)}
      onLostPointerCapture={() => release(button.code)}
    >
      {button.label}
    </button>
  );
}

export function TouchPad({
  stick,
  buttons,
  extras = [],
  tilt,
  tiltLabel,
  onTilt,
  lift = 0,
  row = false,
  spacedActions = false,
  inline = false,
  analog = false,
}: {
  stick: TouchStick;
  /** First is the big one (bottom right), the rest sit around it. */
  buttons: TouchButton[];
  extras?: TouchButton[];
  tilt?: boolean;
  /** What the tilt button says, when on/off is not enough (calibrating, no sensor). */
  tiltLabel?: string;
  onTilt?: () => void;
  /** Raise the pad (px) above a game's own bottom panels (the race speedometer and lap time). */
  lift?: number;
  /** Side buttons in a row left of the big one (lower pad, for the race HUD). */
  row?: boolean;
  /** Extra separation in the racing action row. Keep compact phone widths usable. */
  spacedActions?: boolean;
  /** In-flow control dock (SupaFlex), not an overlay on the board. */
  inline?: boolean;
  /** The stick gives its strength (input.ts readTouchStick) instead of pressing its keys. */
  analog?: boolean;
}) {
  const [main, ...rest] = buttons;
  const gap = row && spacedActions ? "clamp(8px, calc(4vw - 10px), 18px)" : undefined;
  const diameter = gap ? "clamp(54px, 8vw, 66px)" : 54;
  return (
    <div
      data-bcm-touch-pad=""
      className={inline?"pointer-events-none relative flex items-end justify-between gap-2":"pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-4"}
      style={{
        // A finger resting on a control is a hold, not a long press: a phone's menu or text selection would cancel the touch.
        userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none",
        ...(inline ? null : { paddingBottom: "calc(max(14px, env(safe-area-inset-bottom)) + " + lift + "px)" }),
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Stick keys={stick} analog={analog} />
      <div className="flex flex-col items-end gap-2">
        {extras.length || onTilt ? (
          <div className="flex flex-wrap justify-end gap-1.5">
            {extras.map((b) => (
              <ExtraPill key={b.code} button={b} />
            ))}
            {onTilt ? (
              <button
                type="button"
                data-bcm-touch-tilt=""
                aria-pressed={!!tilt}
                className="pointer-events-auto h-8 rounded-full border border-line bg-surface/70 px-3 text-xs font-medium"
                onClick={onTilt}
              >
                {tiltLabel ?? (tilt ? "TILT вкл" : "TILT")}
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="flex items-end gap-2" style={{ gap }}>
          <div className={row ? "flex flex-row items-end gap-2" : "flex flex-col gap-2"} style={{ gap }}>
            {rest.map((b) => (
              <RoundButton key={b.code} button={b} size={diameter} />
            ))}
          </div>
          {main ? <RoundButton button={main} size={78} /> : null}
        </div>
      </div>
    </div>
  );
}

function ExtraPill({ button }: { button: TouchButton }) {
  const { press, release } = useHeldCodes();
  return (
    <button
      type="button"
      data-bcm-touch-button={button.code}
      className="pointer-events-auto h-8 rounded-full border border-line bg-surface/70 px-3 text-xs font-medium"
      style={{ touchAction: "none" }}
      onClick={button.onTap}
      onPointerDown={(event) => { if (!button.onTap) { event.currentTarget.setPointerCapture(event.pointerId); press(button.code); } }}
      onPointerUp={() => release(button.code)}
      onPointerCancel={() => release(button.code)}
      onLostPointerCapture={() => release(button.code)}
    >
      {button.label}
    </button>
  );
}
