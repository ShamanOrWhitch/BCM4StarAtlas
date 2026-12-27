// BUG-010: on a short screen the crew page is h-dvh and overflow hidden.
// The filter stack and the wallet ship list were shrink-0 with no scroller,
// so everything below them was clipped. The column must be height-bounded,
// the stack above the cards must scroll, and the card list must scroll.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bay = readFileSync(new URL("../src/components/crew/bay.tsx", import.meta.url), "utf8");

test("BUG-010: the crew column scrolls on a small screen instead of clipping the list", () => {
  const section = bay.slice(bay.indexOf("<section"), bay.indexOf("</section>"));
  // Owner 27.12.2026: two scrollers one inside the other are awkward on a phone. There the whole column scrolls as one; from md on, as before.
  assert.match(section, /<section className="[^"]*min-h-0[^"]*(?<!:)overflow-y-auto[^"]*md:overflow-hidden/, "on a phone the column itself scrolls, on a wide screen it is height-bounded");
  assert.match(section, /md:max-h-\[46%\][^"]*md:overflow-y-auto/, "the filter and wallet-ship stack cannot scroll, so the cards stay below the fold");
  assert.match(section, /md:min-h-0 md:flex-1 md:overflow-y-auto/, "the crew card list does not scroll");
});
