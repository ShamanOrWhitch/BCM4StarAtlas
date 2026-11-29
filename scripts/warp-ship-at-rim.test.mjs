// Owner 29.11.2026: "самолётик надо сместить к краю цветного варпа, потому что по факту там фиксируется урон".
// An obstacle layer resolves (hit or pass) when it reaches distance 0, which obstacleDepth draws at depth 1, the
// outer rim of the coloured tube. The ship must be drawn there too, not deeper in the tube.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const warp = readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");

test("the ship rides the rim of the coloured tube, where hits are counted", () => {
  // Where obstacles are when they resolve: obstacleDepth at a distance just above 0 is clamped to 1.
  assert.match(warp, /return Math\.min\(1, 0\.055 \/ \(distance \+ 0\.05\)\);/);
  assert.match(warp, /if \(layer\.resolved \|\| distance > 0 \|\| distance < -0\.03\) return;/);
  const depth = Number((warp.match(/const nearDepth = ([0-9.]+);/) || [])[1]);
  assert.ok(depth >= 0.99, `the ship is drawn at depth ${depth}, the hits are counted at depth 1`);
  const inward = Number((warp.match(/let craftPoint = point\(nearDepth, playerAngle, -radiusX\(nearDepth\) \* ([0-9.]+)\);/) || [])[1]);
  assert.ok(inward <= 0.06, `the ship is pulled ${Math.round(inward * 100)}% of the radius in from the rim`);
});
