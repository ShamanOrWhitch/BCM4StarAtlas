// IDEA-160 D5: a 3D figure made from the picture of the NFT. A drawn stand-in card is enough to check the solids themselves;
// real pictures are looked at with tools/crew-lab/solid.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../mini-sim/assets/js/crew-solid.js";
const { BODIES, bodyFor, build } = globalThis.BCMCrewSolid;

const near = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
function card(kind, w = 384, h = 480) {
  const B = BODIES[kind], P = (p) => [p[0] / 100 * w, p[1] / 100 * h], k = h / 100, [rh, rc, ra, rl] = B.r, px = new Uint8ClampedArray(w * h * 4), rods = [[P(B.head), P(B.head), rh * k], [P([B.head[0], B.chin]), P([B.head[0], B.R.sh[1] + 4]), ra * k]];
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; rods.push([m(P(B.R.sh), P(B.L.sh)), m(P(B.R.hip), P(B.L.hip)), rc * k], [P(B.R.sh), P(B.L.sh), ra * k]);
  for (const s of [B.R, B.L]) rods.push([P(s.sh), P(s.el), ra * k], [P(s.el), P(s.wr), ra * .9 * k], [P(s.wr), P(s.tip), ra * .8 * k], [P(s.hip), P(s.kn), rl * k], [P(s.kn), P(s.an), rl * .8 * k], [P(s.an), P(s.toe), rl * .6 * k]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rods.some(([a, b, r]) => near(x, y, a, b) < r)) px.set([200 - y / h * 120, 90 + x / w * 80, 120, 255], (y * w + x) * 4);
  return [px, w, h];
}

test("every race and sex has its body", () => {
  assert.deepEqual(["Ustur/Body 2", "High Punaab/Female", "Profound Punaab/Male", "Sogmian/Male", "Mierese/Female", "Human/Male"].map((x) => bodyFor(...x.split("/"))),
    ["ustur 2", "high female", "profound male", "sogmian male", "mierese female", "human male"]);
});

for (const [kind, species, sex] of [["human male", "Human", "Male"], ["high female", "High Punaab", "Female"], ["ustur 1", "Ustur", "Body 1"]]) test(`${kind}: whole solids on the joints the walks use`, () => {
  const made = build(...card(kind), species, sex), names = made.parts.map((p) => p.name);
  assert.equal(made.kind, kind);
  for (const s of ["L", "R"]) for (const [a, b, c] of [["thigh", "shin", "foot"], ["upper_arm", "forearm", "hand"]]) {
    const of = (n) => made.parts.find((p) => p.name === n + "_" + s);
    assert.equal(of(b).parent, a + "_" + s); assert.equal(of(c).parent, b + "_" + s);
    assert.ok(of(a).pivot[1] > of(b).pivot[1] && of(b).pivot[1] > of(c).pivot[1], `${a} ${s} hangs down`);
    assert.ok(s === "L" ? of(a).pivot[0] > 0 : of(a).pivot[0] < 0, "the left hand is at +x");
  }
  assert.ok(names.includes("head") && names.includes("torso"));
  let low = 9, top = -9, all = 0;
  for (const p of made.parts) {
    assert.ok(p.index.length > 60, p.name + " is there");
    assert.ok([...p.position, ...p.normal, ...p.uv].every(Number.isFinite), p.name + " has only numbers");
    assert.ok(p.uv.every((v) => v >= 0 && v <= 1), p.name + " stays on the atlas");
    // No holes: every side of every triangle has its neighbour, running the other way.
    const spot = (i) => [0, 1, 2].map((c) => Math.round(p.position[i * 3 + c] * 1e6)).join(), sides = new Map();
    for (let i = 0; i < p.index.length; i += 3) { const t = [0, 1, 2].map((k) => spot(p.index[i + k])); if (new Set(t).size < 3) continue; t.forEach((a, k) => { const b = t[(k + 1) % 3]; sides.set(a + ">" + b, (sides.get(a + ">" + b) || 0) + 1); }); }
    const open = [...sides].filter(([key, n]) => { const [a, b] = key.split(">"); return (sides.get(b + ">" + a) || 0) !== n; }).length;
    assert.equal(open, 0, `${p.name} is closed`);
    for (let i = 1; i < p.position.length; i += 3) { low = Math.min(low, p.position[i] + p.pivot[1]); top = Math.max(top, p.position[i] + p.pivot[1]); }
    all += p.index.length / 3;
  }
  assert.ok(Math.abs(low) < .04 && Math.abs(top - 1.8) < .06, `from the floor to 1.8 m: ${low}…${top}`);
  const head = made.parts[0].index.length / 3;
  assert.ok(all < 30000 && head > all * .4, `the face gets the polygons: ${head} of ${all}`);
});

test("backs seen in the owner's videos: tails of two races, the stripes of the Ustur suit", () => {
  const punaab = build(...card("profound male"), "Profound Punaab", "Male"), tail = punaab.parts.find((p) => p.name === "tail");
  assert.equal(tail.parent, "torso");
  const z = tail.position.filter((_, i) => i % 3 === 2).map((v) => v + tail.pivot[2]), y = tail.position.filter((_, i) => i % 3 === 1).map((v) => v + tail.pivot[1]);
  assert.ok(Math.min(...z) < -.6 && Math.max(...z) < .1, "the tail goes back"); assert.ok(Math.min(...y) > 0 && Math.min(...y) < .15, "down to the floor, not through it");
  const mierese = build(...card("mierese male"), "Mierese", "Male");
  assert.deepEqual(mierese.parts.filter((p) => p.parent === "head").map((p) => p.name).sort(), ["headtail_L", "headtail_R"]);
  const plain = build(...card("ustur 1"), "Ustur", "Body 1"), piped = build(...card("ustur 1"), "Ustur", "Body 1", 1.8, "161"), { width, height } = plain.atlas;
  let front = 0, back = 0; for (let i = 0; i < plain.atlas.data.length; i++) if (plain.atlas.data[i] !== piped.atlas.data[i]) { const x = (i / 4 | 0) % width, y = i / 4 / width | 0, round = (x - width / 2) / (width / 2); y < height / 2 && x >= width / 2 && (round < .3 || round > .7) ? back++ : front++; } // the trunk is unrolled top right, its front in the middle
  assert.ok(back > 2000 && front === 0, `only the back is drawn: ${back}, ${front}`);
});

test("a pack and a hood stand out of the back, and only of the back", () => {
  const reach = (suit) => { const p = build(...card("sogmian male"), "Sogmian", "Male", 1.8, suit).parts.find((q) => q.name === "torso"), z = p.position.filter((_, i) => i % 3 === 2); return [Math.min(...z), Math.max(...z)]; };
  const plain = reach(""), pack = reach("635"), hood = reach("220");
  assert.ok(pack[0] < plain[0] - .05, `the pack: ${pack[0]} behind ${plain[0]}`); assert.ok(hood[0] < plain[0] - .01, "the hood");
  assert.ok(Math.abs(pack[1] - plain[1]) < 1e-9 && Math.abs(hood[1] - plain[1]) < 1e-9, "the chest is the same");
});

test("a head is deeper than it is wide, a chest is not a board (owner 26.12.2026: 'you flatten it')", () => {
  const span = (p, axis) => { const v = p.position.filter((_, i) => i % 3 === axis); return Math.max(...v) - Math.min(...v); };
  for (const [kind, species, sex, skull, chest] of [["human male", "Human", "Male", 1.05, .13], ["sogmian female", "Sogmian", "Female", 1.05, .13], ["mierese male", "Mierese", "Male", 1.05, .11], ["profound male", "Profound Punaab", "Male", .75, .2]]) {
    const made = build(...card(kind), species, sex), parts = made.parts, of = (n) => parts.find((p) => p.name === n);
    // Along the face, not along the card: the head is turned on it.
    const h = of("head"), along = h.position.map((_, i, p) => i % 3 === 0 ? p[i] * Math.cos(made.turn) - p[i + 2] * Math.sin(made.turn) : i % 3 === 1 ? p[i] : p[i - 2] * Math.sin(made.turn) + p[i] * Math.cos(made.turn)).filter((_, i, p) => p[i - i % 3 + 1] > .06);
    const head = span({ position: along }, 2) / span({ position: along }, 0), body = span(of("torso"), 2) / 1.8;
    assert.ok(head > skull && head < 1.9, `${kind}: the head, depth to width ${head.toFixed(2)}`); assert.ok(body > chest && body < .36, `${kind}: the trunk, depth to height ${body.toFixed(2)}`);
  }
});

test("a face is the same on both sides, and nothing hangs between the legs of a body without a cloth", () => {
  for (const [kind, species, sex] of [["ustur 1", "Ustur", "Body 1"], ["human male", "Human", "Male"]]) {
    const made = build(...card(kind), species, sex); assert.ok(Math.sign(made.turn) === (kind === "ustur 1" ? -1 : 1), kind + " looks the way it does on the card");
  }
  assert.ok(!build(...card("ustur 2"), "Ustur", "Body 2").parts.some((p) => p.name === "skirt"), "no cloth on the card, no cloth on the figure");
});

test("a skirt is one cloth round both legs; it goes with them and leaves trousers alone", () => {
  const [px, w, h] = card("sogmian female"), dressed = px.slice();
  for (let y = Math.round(h * .5); y < h * .76; y++) for (let x = Math.round(w * .38); x < w * .61; x++) dressed.set([40, 120, 130, 255], (y * w + x) * 4);
  assert.ok(!build(px, w, h, "Sogmian", "Female").parts.some((p) => p.name === "skirt"), "trousers stay trousers");
  const made = build(dressed, w, h, "Sogmian", "Female"), skirt = made.parts.find((p) => p.name === "skirt");
  assert.equal(skirt.parent, "torso");
  const spot = (i) => [0, 1, 2].map((c) => Math.round(skirt.position[i * 3 + c] * 1e6)).join(), sides = new Map();
  for (let i = 0; i < skirt.index.length; i += 3) { const q = [0, 1, 2].map((k) => spot(skirt.index[i + k])); if (new Set(q).size < 3) continue; q.forEach((a, k) => { const key = a + ">" + q[(k + 1) % 3]; sides.set(key, (sides.get(key) || 0) + 1); }); }
  assert.ok([...sides].every(([key, n]) => { const [a, b] = key.split(">"); return sides.get(b + ">" + a) === n; }), "the skirt is closed");
  const depth = (p) => { let lo = 9, hi = -9; for (let i = 0; i < p.length; i += 3) { lo = Math.min(lo, p[i + 2]); hi = Math.max(hi, p[i + 2]); } return [lo, hi]; };
  const rest = depth(BCMCrewSolid.drape(skirt, 0, 0)), step = depth(BCMCrewSolid.drape(skirt, .4, -.8)), still = depth(skirt.position);
  assert.ok(Math.abs(rest[0] - still[0]) < 1e-6 && Math.abs(rest[1] - still[1]) < 1e-6, "at rest it hangs as built");
  assert.ok(step[1] > still[1] + .1 && step[0] < still[0] - .03, `in a stride it opens both ways: ${step} from ${still}`);
});

test("a hand is as deep as a palm: the card shows it from its edge", () => {
  const made = build(...card("human male"), "Human", "Male");
  for (const s of ["L", "R"]) { const z = made.parts.find((p) => p.name === "hand_" + s).position.filter((_, i) => i % 3 === 2), deep = Math.max(...z) - Math.min(...z); assert.ok(deep > .055 && deep < .13, "hand " + s + " " + deep.toFixed(3)); }
});

test("a hand has a palm, four fingers and a thumb, on every body", () => {
  for (const [kind, species, sex] of [["human female", "Human", "Female"], ["ustur 2", "Ustur", "Body 2"], ["profound male", "Profound Punaab", "Male"], ["mierese male", "Mierese", "Male"]]) {
    const made = build(...card(kind), species, sex);
    for (const s of ["L", "R"]) {
      const p = made.parts.find((q) => q.name === "hand_" + s), up = Array.from({ length: p.position.length / 3 }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let i = 0; i < p.index.length; i += 3) { up[top(p.index[i])] = top(p.index[i + 1]); up[top(p.index[i + 1])] = top(p.index[i + 2]); }
      assert.equal(new Set(up.map((_, i) => top(i))).size, 6, `${kind} hand ${s}`);
      // The thumb is ahead: more of the hand lies before the wrist than behind it.
      const z = p.position.filter((_, i) => i % 3 === 2); assert.ok(Math.max(...z) > -Math.min(...z), kind + " the thumb looks forward");
    }
  }
});

test("the light figure for a crowd is the same person with far fewer triangles", () => {
  const count = (m) => m.parts.reduce((s, p) => s + p.index.length / 3, 0), args = card("high male"), full = build(...args, "High Punaab", "Male"), lite = build(...args, "High Punaab", "Male", 1.8, "", true);
  assert.deepEqual(lite.parts.map((p) => p.name), full.parts.map((p) => p.name)); assert.ok(count(lite) < 9000 && count(lite) < count(full) * .4, count(lite) + " of " + count(full));
  lite.parts.forEach((p, i) => p.pivot.forEach((v, c) => assert.ok(Math.abs(v - full.parts[i].pivot[c]) < 1e-9, p.name)));
});

test("a lock beside the cheek stays whole: no thin strip of it is left hanging in the air", () => {
  const [px, w, h] = card("human female"), B = BODIES["human female"], k = h / 100, r = B.r[0], hx = B.head[0] / 100 * w;
  // Its outer third lies beyond the line where the small things beside a head begin, 1.2 of the head's radius.
  const from = Math.round(hx - r * 1.32 * k), to = Math.round(hx - r * .7 * k);
  for (let y = Math.round((B.head[1] + r * .2) * k); y < (B.head[1] + r * .4) * k; y++) for (let x = from; x < to; x++) px.set([40, 120, 220, 255], (y * w + x) * 4);
  const { position: p, index } = build(px, w, h, "Human", "Female").parts.find((q) => q.name === "head"), up = new Map(), spot = (i) => [0, 1, 2].map((c) => Math.round(p[i * 3 + c] * 1e6)).join();
  const top = (a) => { while (up.get(a) !== a) a = up.get(a); return a; };
  for (let i = 0; i < index.length; i++) { const a = spot(index[i]); if (!up.has(a)) up.set(a, a); if (i % 3) up.set(top(a), top(spot(index[i - 1]))); }
  const pieces = new Map(); for (const a of up.keys()) { const x = Number(a.split(",")[0]) / 1e6, q = pieces.get(top(a)) || [9, -9]; pieces.set(top(a), [Math.min(q[0], x), Math.max(q[1], x)]); }
  const wide = [...pieces.values()].sort((a, b) => a[0] - b[0]);
  assert.ok(wide.length > 1, "the lock is there"); assert.ok(wide[0][1] - wide[0][0] > .03, `the outermost piece is ${(wide[0][1] - wide[0][0]).toFixed(3)} m wide`);
});
