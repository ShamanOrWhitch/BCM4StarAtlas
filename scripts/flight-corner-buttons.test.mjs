// BUG-107: WARP, strategy and the Calico voyage share the upper right corner of the flight and must not cover each other.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../mini-sim/assets/" + p, import.meta.url), "utf8");
const css = read("css/mini-sim.css"), deck = read("css/calico-deck.css"), js = read("js/mini-sim.js");
const num = (text, re) => { const m = re.exec(text); assert.ok(m, String(re)); return Number(m[1]); };

test("the strategy button and panel take their place from the stylesheet", () => {
  for (const name of ["button", "panel"]) {
    const line = new RegExp(name + '\\.style\\.cssText="position:absolute;([^"]*)"').exec(js.slice(js.indexOf("function bindTactics()")));
    assert.ok(line, name);
    assert.doesNotMatch(line[1], /(^|;)(top|right):/, name + " has an inline place that beats the stylesheet");
  }
  assert.doesNotMatch(css, /\[data-tactical-toggle\]\{[^}]*!important/);
});

test("on a wide screen strategy stands left of WARP and above the voyage button", () => {
  const warp = /\.bcm-warp-launch \{ top: 64px;[^}]*\}/.exec(css)[0];
  const right = num(css, /\[data-tactical-toggle\] \{ top: 64px; right: (\d+)px/);
  assert.ok(right >= 16 + num(warp, / width: (\d+)px/), "strategy starts under WARP");
  assert.ok(num(deck, /\[data-calico-entry="flight"\] \{\s*display: none;\s*position: absolute;\s*right: 16px;\s*top: (\d+)px/) >= 64 + 44);
});

test("on a phone WARP stands clear below the music button and above the voyage button", () => {
  const music = /\n\.bcm-mini-sim-music\{([^}]*)\}/.exec(css)[1];
  const phone = css.slice(css.indexOf("@media (max-width: 760px) {\n  .bcm-mini-sim .bcm-warp-launch {"));
  const top = num(phone, /\.bcm-warp-launch \{\s*top: (\d+)px/);
  assert.ok(top >= num(music, /top:(\d+)px/) + num(music, /height:(\d+)px/) + 2, "WARP lies on the music button");
  assert.ok(top + 44 <= num(deck, /\[data-calico-entry="flight"\] \{ right: 8px; top: (\d+)px/), "WARP lies on the voyage button");
});

test("on a narrow phone strategy goes below the voyage button", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 480px) {\n  .bcm-mini-sim [data-tactical-toggle]"));
  const top = num(phone, /\[data-tactical-toggle\] \{ top: (\d+)px/);
  const voyage = num(deck, /\[data-calico-entry="flight"\] \{ right: 8px; top: (\d+)px/);
  assert.ok(top >= voyage + 44, "strategy lies on the voyage button");
  assert.ok(num(phone, /\[data-tactical-panel\] \{ top: (\d+)px/) >= top + 44, "the panel covers its own button");
});
