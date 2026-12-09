/** One DAS page. Helius accepts 1000, the public path we use answers 100. */
export const ASSET_PAGE = 100;

/**
 * Cards kept for the desk (names, OCEAN, filters).
 * 1_700_000 portraits would freeze the browser; the count still comes from `total`.
 */
export const CREW_WINDOW = 400;

/** If `total` is missing or stuck below a full page, do not walk forever. */
export const CREW_HARD_CAP = 2_000;

export type AssetStop = "short" | "window" | "hard" | "more";

export function decideAssetPage(input: {
  pageLength: number;
  collected: number;
  reportedTotal: number | null;
}): { stop: boolean; reason: AssetStop } {
  if (input.pageLength < ASSET_PAGE) return { stop: true, reason: "short" };
  if (input.collected >= CREW_HARD_CAP) return { stop: true, reason: "hard" };
  const total = input.reportedTotal;
  // A full page whose `total` is already behind us is the old "stuck at 96" lie. Keep reading.
  if (total != null && total > input.collected && input.collected >= CREW_WINDOW) {
    return { stop: true, reason: "window" };
  }
  return { stop: false, reason: "more" };
}

/**
 * The number next to "с ключа".
 * A whale of 1_700_000 crew is the registry total, but only when the window we did read was entirely crew.
 * A mixed wallet must not be labelled with its ship-and-dust total.
 */
export function crewHeldCount(input: {
  loadedCrew: number;
  collectedAssets: number;
  crewInWindow: number;
  reportedTotal: number | null;
  stopped: AssetStop;
}): { held: number; partial: boolean } {
  const total = input.reportedTotal;
  const wholeWindowIsCrew = input.collectedAssets > 0 && input.crewInWindow === input.collectedAssets;
  if (input.stopped === "window" && wholeWindowIsCrew && total != null && total > input.loadedCrew) {
    return { held: total, partial: true };
  }
  const partial = input.stopped === "window" || input.stopped === "hard";
  return { held: input.loadedCrew, partial };
}
