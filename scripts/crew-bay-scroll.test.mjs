// BUG-010: on a short screen the crew list was clipped below the filters. Owner 27.12.2026: two scrollers one inside the other are awkward
// on a phone; 28.12.2026: "у нас получилось отдельно несколько скроллов, и вот они как раз рядом". A page of the desk has one scroller, and on
// the site none at all: the page of the theme scrolls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const bay = read("src/components/crew/bay.tsx"), css = read("src/styles.css"), chrome = read("src/components/app-chrome.tsx");
const page = bay.slice(bay.indexOf("export function CrewBay"), bay.indexOf("{filtersOpen ? (\n        <div className=\"fixed"));

test("the crew page has one scroller for the filters, the cards and the card at the side", () => {
  assert.equal(page.split("desk-scroll").length - 1, 1); assert.doesNotMatch(page, /overflow-y-auto|max-h-\[|overflow-hidden/, "a second scroller inside the first");
  assert.doesNotMatch(page, /<aside/, "the filters take a column of their own again"); assert.match(page, /<SideStick>/);
});
test("on the site only the page itself scrolls; the map alone keeps the height of the screen", () => {
  assert.match(css, /\.desk-scroll \{ height: 100%; overflow-y: auto; \}/); assert.match(css, /\.desk-in-page \.desk-scroll \{ height: auto; overflow: visible; \}/);
  assert.match(chrome, /inPage = site && current !== "map"/); assert.match(chrome, /inPage \? "desk-in-page min-h-dvh" : "h-dvh"/);
  for (const f of ["src/routes/market.tsx", "src/routes/wallet.tsx"]) { const s = read(f); assert.match(s, /className="desk-scroll"/, f); assert.doesNotMatch(s, /overflow-y-auto/, f); }
});
test("every one of the five traits has two handles, on a wide screen and on a phone", () => {
  assert.equal(bay.split("TRAITS.map(").length - 1, 2); const q = read("src/lib/crew-query.ts"); for (const id of ["o", "c", "e", "a", "n"]) assert.match(q, new RegExp(`id: "${id}", name:`));
  assert.match(q, /TRAITS\.some\(\(\{ id \}\) => c\[id\] < query\.traits\[id\]\[0\] \|\| c\[id\] > query\.traits\[id\]\[1\]\)/);
});
