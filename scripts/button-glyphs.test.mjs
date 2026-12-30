// BUG-085, the owner's phone: ◀ ▶ ↗ have an emoji form, so a phone paints them as orange squares beside plain ▲ ▼.
// Buttons use ◄ ► →, which have no emoji form. Comments may still name the old signs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const files = ["assets/js/deep-space-warp.js", "assets/js/hull-dive.js", "assets/js/ring-platformer.js", "assets/js/mini-sim.js",
  "bcm-mini-sim.php", "tower/bcm-tower.php", "tower/assets/js/tower.js"].map((f) => "mini-sim/" + f);
files.push("tools/minisim-qa/standalone-shell.html");

for (const file of files) test(file + ": no arrow on a button turns into an emoji", () => {
  const text = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const bad = [...text.matchAll(/<(button|span)\b[^>]*>[^<]*[◀▶↔↕↖↗↘↙][^<]*<\/\1>/gu)].map((m) => m[0]);
  const hints = text.split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && /[◀▶]/u.test(line));
  assert.deepEqual(bad.concat(hints), []);
});

test("the left and right buttons still carry a sign", () => {
  const shell = readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8");
  assert.match(shell, /data-control="yawLeft"[^>]*>◄</);
  assert.match(shell, /data-control="yawRight"[^>]*>►</);
});
