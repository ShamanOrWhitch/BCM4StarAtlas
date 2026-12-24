/** The click of a touch comes after pointerup, as a later event. */
const CLICK_WAIT_MS = 80;

/**
 * Holds a change of labels until the finger or button is let go. Labels of another device have another
 * width: changed under a finger, they move the buttons, and the tap lands beside the one it began on.
 */
export function holdDuringPress<T>(target: Window, apply: (value: T) => void) {
  const down = new Set<number>();
  let waiting: { value: T } | null = null;
  let timer: number | null = null;
  const stopTimer = () => { if (timer !== null) target.clearTimeout(timer); timer = null; };
  const flush = () => {
    stopTimer();
    if (!waiting) return;
    const { value } = waiting;
    waiting = null;
    apply(value);
  };
  const press = (event: Event) => { stopTimer(); down.add((event as PointerEvent).pointerId); };
  const release = (event: Event) => {
    down.delete((event as PointerEvent).pointerId);
    if (down.size) return;
    stopTimer();
    timer = target.setTimeout(flush, CLICK_WAIT_MS);
  };
  const drop = () => { down.clear(); flush(); };
  const options = { passive: true, capture: true };
  target.addEventListener("pointerdown", press, options);
  target.addEventListener("pointerup", release, options);
  target.addEventListener("pointercancel", release, options);
  target.addEventListener("blur", drop);
  return {
    set(value: T) {
      waiting = { value };
      if (!down.size && timer === null) flush();
    },
    dispose() {
      stopTimer();
      waiting = null;
      down.clear();
      target.removeEventListener("pointerdown", press, options);
      target.removeEventListener("pointerup", release, options);
      target.removeEventListener("pointercancel", release, options);
      target.removeEventListener("blur", drop);
    },
  };
}
