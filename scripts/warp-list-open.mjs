// BUG-111 folded the sector grid and list of the Warp menu under «Ещё». A probe that presses a grid cell or a list row
// opens the fold first, by the same click a player makes; an open fold is left alone.
export async function openWarpList(page) {
  const fold = page.locator(".bcm-warp-overlay:not([hidden]) .bcm-warp-more").first();
  await fold.waitFor({ state: "visible", timeout: 15000 });
  if (!await fold.evaluate((d) => d.open)) await fold.locator("[data-warp-more]").click();
}
