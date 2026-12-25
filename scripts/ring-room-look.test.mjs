// BUG-105: what the pilot reads in a small Ring room: the caption, the pendulum blade, the jump button, the message.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../mini-sim/assets/" + p, import.meta.url), "utf8");
const ring = read("js/ring-platformer.js");
const cut = (from, to) => { const a = ring.indexOf(from), b = ring.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return ring.slice(a, b); };

test("a room caption always fits its box and uses the largest letters that do", () => {
  const fit = new Function(cut("function fitRingCaption(", "// Comic sound words") + "; return fitRingCaption;")();
  for (const wide of [0.45, 0.62, 0.8]) for (const text of ["МОСТ", "МЕЛЬНИЦА · РЕШЁТКА · ЯЩИКИ", "ПРОПАСТЬ · ТОЛЬКО ДЖЕТПАК"]) {
    const ctx = { font: "", measureText(t) { return { width: t.length * wide * Number(/(\d+)px/.exec(this.font)[1]) }; } };
    const size = fit(ctx, text, 464);
    assert.ok(ctx.measureText(text).width <= 464, text + " is cut at " + size);
    assert.ok(size === 44 || text.length * wide * (size + 2) > 464, text + " is smaller than it needs to be");
  }
  assert.match(cut("// Comic caption", "function fitRingCaption("), /fitRingCaption\(ctx, text, 464\)/);
});

test("the pendulum blade needs no lamp to be seen and its teeth end at the hit radius", () => {
  const look = cut("// Pendulum: a round blade", "// Gate: bars");
  assert.doesNotMatch(look, /jawMat/, "the pendulum still takes the jaws' lit metal");
  assert.equal((look.match(/new THREE\.MeshBasicMaterial/g) || []).length, 4);
  assert.match(look, /t\.radius \* \(i % 2 \? 0\.8 : 1\)/);
  for (const key of ["pendulumRodMat", "pendulumEdgeMat", "pendulumSteelMat", "pendulumWarnMat"])
    assert.match(ring, new RegExp('for\\(const key of \\[[^\\]]*"' + key + '"'), key + " is never disposed");
});

test("the asteroid's exit button is hidden while the Ring or its entry is on the screen", () => {
  const css = read("css/mini-sim.css");
  for (const id of ["platformer", "transition"])
    assert.match(css, new RegExp("body:has\\(#bcm-ring-" + id + "\\) \\.bcm-mini-sim \\.bcm-warp-exit[^{}]*\\{ display: none !important; \\}"));
});

test("the ship's gear, its panel and the crystal are hidden in the Ring and marked for it by the host", () => {
  const css = read("css/mini-sim.css");
  for (const id of ["platformer", "transition"])
    assert.match(css, new RegExp("body:has\\(#bcm-ring-" + id + "\\) :is\\(\\[data-ship-panel-toggle\\],\\[data-ship-panel\\],\\.bcm-mini-sim-crystal-main\\)[^{}]*\\{ display: none !important; \\}"));
  const host = read("js/mini-sim.js");
  assert.match(host, /toggle\.setAttribute\("data-ship-panel-toggle", ""\)/);
  assert.match(host, /element\.setAttribute\("data-ship-panel", ""\)/);
  assert.match(readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8"), /class="bcm-mini-sim-crystal bcm-mini-sim-crystal-main"/);
});

test("the jump button has a wider column than the arrows; a wide screen keeps the message off the room", () => {
  assert.match(ring, /grid-template-columns:46px 58px 46px/);
  assert.match(read("css/mini-sim.css"), /@media \(min-width:900px\)\{\s*body:has\(#bcm-ring-platformer\) \.bcm-comic-dialog-operator\{left:184px;right:322px/);
});
