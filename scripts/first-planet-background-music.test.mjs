import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// BUG-038: the Tower preloads First Planet with live=false; gamepad A must not start its soundtrack there.
const embed = readFileSync(new URL("../mini-sim/first-planet/src/first-planet-embed.tsx", import.meta.url), "utf8");

test("a First Planet preloaded in the background never starts its music", () => {
  const play = embed.match(/const playTrack = \(audio[^]*?audio\.play\(\)/);
  assert.ok(play, "playTrack exists");
  assert.match(play[0], /if \(!audio \|\| !liveRef\.current/);
  assert.match(embed, /liveRef\.current = live;/);
});

test("going to the background pauses every planet track", () => {
  assert.match(embed, /if \(live\) return;\s*\[planetMusicRef\.current, raceMusicRef\.current, hackMusicRef\.current\]\.forEach\(\(audio\) => audio\?\.pause\(\)\)/);
});
