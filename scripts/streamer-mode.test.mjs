// Owner 27.12.2026: "there is a mode without the tracks that would trouble a streamer". It is one for every mini-game, is remembered, and is told in words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (f) => readFileSync(new URL("../mini-sim/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n"), mini = read("assets/js/mini-sim.js"), php = read("bcm-mini-sim.php");
const cut = mini.slice(mini.indexOf("  const STREAM_KEY ="), mini.indexOf("  function syncMusicButton()")), end = mini.slice(mini.indexOf("  function setAudioMute(value)"), mini.lastIndexOf("  setAudioMute(cinema.mute);"));
function game(kept = {}) {
  const heard = [], ctx = vm.createContext({ console, decodeURIComponent, localStorage: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, cinema: { mute: false, zones: [{ el: { muted: false } }] }, gameOstTracks: new Map(), settings: { volume: 0.4 }, tapePlaybackFocused: false, syncMiniSimMusic() {}, syncMusicButton() {}, CustomEvent: class { constructor(t, o) { this.detail = o.detail; } } });
  ctx.window = ctx; ctx.dispatchEvent = (e) => heard.push(e.detail.muted); vm.runInContext(cut + end, ctx); return { A: ctx.BCMGameAudio, ctx, heard, kept };
}
const track = (src) => ({ src, dataset: {}, muted: false, play() { return this.muted ? "silent" : "heard"; }, pause() {} });
test("the streamer mode silences every track and film of every mini-game, and its end gives them back", () => {
  const g = game(), list = ["starbase ost.mp3", "warp.mp3", "ring.mp3", "tower.mp3", "FP.mp3", "desertrace.mp3", "supaflex.mp3"].map((f, i) => { const a = track("https://x/" + f); g.A.register(a, "c" + i); return a; });
  assert.ok(list.every((a) => !a.muted)); g.A.setStreamer(true); assert.ok(list.every((a) => a.muted)); assert.equal(g.ctx.cinema.zones[0].el.muted, true); assert.equal(g.A.isMuted(), true); assert.equal(g.heard.at(-1), true, "the planets hear of it");
  const later = track("https://x/ring.mp3"); assert.equal(g.A.playExclusive(later, "ring"), "silent"); g.A.setStreamer(false); assert.ok(list.slice(1).every((a) => !a.muted) && !later.muted);
});
test("it is remembered, and the music button does not undo it", () => {
  const g = game(); g.A.setStreamer(true); const next = game(g.kept); assert.equal(next.A.streamer(), true); const a = track("https://x/warp.mp3"); next.A.register(a, "warp"); next.A.setMuted(false); assert.equal(a.muted, true);
});
test("the settings say what it is for", () => { const at = php.indexOf('data-setting="streamer"'); assert.ok(at > 0); assert.match(php.slice(at, at + 900), /жалобу[\s\S]*звуки игры остаются/); assert.match(mini, /\["streamer", /); });
