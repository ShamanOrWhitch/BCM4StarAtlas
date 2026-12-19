/**
 * Owner 17.12 (race): the Start button waited for 13 race ships loaded one file after another
 * (running, rest, wreck — 39 GLBs in a row), so a slow frame or network kept Start locked until
 * the 45 s deadline with only part of the fleet. Ships now load a few at a time; the result keeps
 * the catalogue order, so the seeded fleet shuffle stays the same as before.
 *
 * No THREE/DOM here: `load` does the work and may reject (that item is skipped).
 */
export const FLEET_CONCURRENCY = 4;

export type OrderedLoad<T> = {
  /** Finished items in catalogue order (failed or pending ones left out). */
  done(): T[];
  /** Resolves when every item has finished or failed, or `stop()` was called. */
  finished: Promise<void>;
  /** Stops starting new items (deadline or teardown); running ones still finish into done(). */
  stop(): void;
};

export function loadInOrder<I, T>(items: readonly I[], load: (item: I, index: number) => Promise<T>,
  opts: { concurrency?: number; onItem?: (done: T[]) => void } = {}): OrderedLoad<T> {
  const slots: Array<T | undefined> = new Array(items.length);
  let next = 0, stopped = false;
  const done = () => slots.filter((x): x is T => x !== undefined);
  const worker = async () => {
    while (!stopped && next < items.length) {
      const index = next++;
      try {
        slots[index] = await load(items[index], index);
        opts.onItem?.(done());
      } catch { /* the caller logs; a missing ship is skipped */ }
    }
  };
  const width = Math.max(1, Math.min(opts.concurrency ?? FLEET_CONCURRENCY, items.length || 1));
  const finished = Promise.all(Array.from({ length: width }, worker)).then(() => undefined);
  return { done, finished, stop() { stopped = true; } };
}
