import assert from "node:assert/strict";
import test from "node:test";
import { CREW_HARD_CAP, CREW_WINDOW, crewHeldCount, decideAssetPage } from "./asset-pages.ts";

test("a full page does not stop when total is stuck at 96", () => {
  const decision = decideAssetPage({ pageLength: 100, collected: 100, reportedTotal: 96 });
  assert.equal(decision.stop, false);
  assert.equal(decision.reason, "more");
});

test("a short page is the end of an honest wallet", () => {
  const decision = decideAssetPage({ pageLength: 5, collected: 105, reportedTotal: 105 });
  assert.equal(decision.stop, true);
  assert.equal(decision.reason, "short");
  const count = crewHeldCount({
    loadedCrew: 105,
    collectedAssets: 105,
    crewInWindow: 105,
    reportedTotal: 105,
    stopped: "short",
  });
  assert.deepEqual(count, { held: 105, partial: false });
});

test("1_700_000 crew is the registry total, not a download", () => {
  const decision = decideAssetPage({ pageLength: 100, collected: CREW_WINDOW, reportedTotal: 1_700_000 });
  assert.equal(decision.stop, true);
  assert.equal(decision.reason, "window");
  const count = crewHeldCount({
    loadedCrew: CREW_WINDOW,
    collectedAssets: CREW_WINDOW,
    crewInWindow: CREW_WINDOW,
    reportedTotal: 1_700_000,
    stopped: "window",
  });
  assert.deepEqual(count, { held: 1_700_000, partial: true });
});

test("a mixed wallet does not borrow the asset total as a crew count", () => {
  const count = crewHeldCount({
    loadedCrew: 96,
    collectedAssets: CREW_WINDOW,
    crewInWindow: 96,
    reportedTotal: 1_700_000,
    stopped: "window",
  });
  assert.deepEqual(count, { held: 96, partial: true });
});

test("without a trustworthy total the walk stops at the hard cap", () => {
  const decision = decideAssetPage({ pageLength: 100, collected: CREW_HARD_CAP, reportedTotal: null });
  assert.equal(decision.stop, true);
  assert.equal(decision.reason, "hard");
});
