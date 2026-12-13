import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Owner 13.12: paltformlava 1,4,5,7 are wide side strips, 2,3,12 are slabs seen from above.
const src = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
const start = src.indexOf("    function lavaFaces()");
let depth = 0, end = src.indexOf("{", start);
for (let i = end; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) { end = i + 1; break; } }
const files = readdirSync(new URL("../mini-sim/tower/assets/", import.meta.url)).filter((n) => /^paltformlava/i.test(n));
const lavaFaces = new Function("assetPool", src.slice(start, end) + "; return lavaFaces();");

test("lava platforms take the top from slabs and the sides from wide strips", () => {
  const set = lavaFaces(() => files.map((n) => "https://x/tower/assets/" + n + "?ver=1"));
  const names = (list) => list.map((u) => u.split("/").pop().split("?")[0]).sort();
  assert.deepEqual(names(set.top), ["paltformlava12.JPG", "paltformlava2.JPG", "paltformlava3.JPG"]);
  assert.deepEqual(names(set.side), ["paltformlava1.JPG", "paltformlava4.JPG", "paltformlava5.JPG", "paltformlava7.JPG"]);
});

test("the lava top is a real texture on the +Y face, not the procedural stone", () => {
  assert.match(src, /lavaTopUrl\s*\n?\s*\? assetTexture\(lavaTopUrl/);
  assert.doesNotMatch(src, /assetPool\("lavaPool"\)\.concat\(assetPool\("platformLavaPool"\)\)/);
});
