// Software rasterizers share CPU time with physics. Ignore isolated loading
// stalls, then hold the reduced budget until a sustained recovery.
export function islandBudget() {
  let slow = 0, fast = 0, reduced = false;
  return {
    pixels: () => reduced ? 640 * 360 : 832 * 468,
    sample(ms: number, playing: boolean) {
      if (!playing || !Number.isFinite(ms) || ms <= 0) {
        slow = fast = 0;
        return false;
      }
      slow = ms > 65 ? slow + 1 : 0;
      fast = ms < 30 ? fast + 1 : 0;
      if ((!reduced && slow >= 8) || (reduced && fast >= 90)) {
        reduced = !reduced;
        slow = fast = 0;
        return true;
      }
      return false;
    },
  };
}
