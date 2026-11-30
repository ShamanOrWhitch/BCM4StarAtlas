// Owner 30.11.2026: "ещё я вижу чёрный квадрат, закрывающий экран, иногда это часть картинки с видео при перелёте с
// открытым трюмом — это баг". The square is a live video wall of the start room (room1-right-wall-live, found by a
// raycast from the camera, scripts/hold-black-box-probe.mjs). Flying away unloads its video (src removed) but the
// panel kept the video as its picture, so it drew black. Unloading must put the wall's own picture back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sim = readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");

test("an interior video panel that unloads its video shows its own picture again, not a black square", () => {
  const update = sim.slice(sim.indexOf("function updateLiveInterior()"), sim.indexOf("function warmInteriorVideo("));
  const unload = update.slice(update.indexOf("item.el.removeAttribute(\"src\")"));
  assert.match(unload, /item\.material\.map = item\.fallbackMap/, "the unloaded panel keeps the empty video as its picture");
  assert.match(sim, /fallbackMap: material\.map/, "the panel never remembers its own picture");
  const reveal = sim.slice(sim.indexOf("const reveal = () => {"), sim.indexOf("video.addEventListener(\"loadeddata\", reveal);"));
  assert.match(reveal, /if \(item\.ready \|\| item\.error\) return;/);
});

// The square the owner saw with the hold open was the hold's own WebGL canvas drawn a second time, flipped, at the
// top right of the screen (scripts/hold-black-box-probe.mjs: it is the hold window mirrored top to bottom; it goes
// when the hold canvas is hidden, not when its painting stops; an opaque second WebGL canvas over the game's
// canvas). With an alpha canvas the browser composes it in its place only.
test("the hold's canvas is composed with alpha, so it is never drawn a second time over the flight", () => {
  const hold = readFileSync(new URL("../mini-sim/assets/js/hull-dive.js", import.meta.url), "utf8");
  assert.match(hold, /new THREE\.WebGLRenderer\(\{ antialias: true, alpha: true \}\)/, "the hold renders on an opaque canvas again");
});
