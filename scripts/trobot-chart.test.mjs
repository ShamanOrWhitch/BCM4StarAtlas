// Owner 27.12.2026: the chart is moved by hand, has dates with years, frames from an hour to a month, and keeps what was drawn on it.
import test from "node:test";
import assert from "node:assert/strict";
import { barsOf, frameFor, FRAMES, heldBy, heldView, placeOf, startOf, ticksOf, timeOf } from "../src/lib/trobot/chart.ts";
import { readDrawn } from "../src/lib/trobot/chart-desk.ts";

const DAY = 864e5, points = []; for (let t = new Date(2024, 9, 1).getTime(), i = 0; t < new Date(2026, 2, 5).getTime(); t += 9e5, i += 1) points.push({ t, c: 80 + 10 * Math.sin(i / 300) });

test("candles of every frame follow one another, lose nothing and begin where the calendar says", () => {
  for (const { id } of FRAMES) {
    const bars = barsOf(points, id); assert.equal(bars[0].t, startOf(points[0].t, id));
    bars.forEach((b, i) => { assert.equal(b.t, startOf(b.t, id), id); assert.ok(b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c)); if (i) { assert.ok(b.t > bars[i - 1].t); assert.equal(b.o, bars[i - 1].c); } });
    assert.equal(Math.max(...bars.map((b) => b.h)), points.reduce((m, p) => Math.max(m, p.c), 0)); assert.equal(bars.at(-1).c, points.at(-1).c);
  }
  assert.equal(barsOf(points, "1M").length, 18); for (const b of barsOf(points, "1w")) assert.equal(new Date(b.t).getDay(), 1); for (const b of barsOf(points, "1M")) assert.equal(new Date(b.t).getDate(), 1);
});
test("the dates name the years, do not lie on one another and grow finer when it comes nearer", () => {
  const at = (id, width, n) => ticksOf(barsOf(points, id).slice(-n).map((b, i) => ({ ...b, x: i * width })));
  const far = at("1d", 3, 500); assert.ok(far.some((x) => x.text === "2025" && x.strong) && far.some((x) => x.text === "2026")); assert.ok(far.some((x) => /^[а-я]{3}$/.test(x.text)));
  const near = at("1h", 12, 60); assert.ok(near.some((x) => /^\d+ [а-я]{3}$/.test(x.text)) && near.some((x) => /:00$/.test(x.text)));
  for (const l of [far, near]) l.forEach((x, i) => assert.ok(!i || x.x - l[i - 1].x >= 66));
});
test("a moment has its place on the chart and the place its moment, before, between and after the candles", () => {
  const bars = barsOf(points, "1M"); for (const t of [bars[0].t - 9 * DAY, bars[4].t + 11 * DAY, bars.at(-1).t + 50 * DAY]) assert.ok(Math.abs(timeOf(bars, placeOf(bars, t, "1M"), "1M") - t) < 1000);
  assert.equal(frameFor(points.slice(-96 * 20), 700), "4h"); assert.equal(frameFor(points, 120), "1M"); assert.equal(heldView({ width: 900, back: -5000, cross: null }, 100, 600).width, 48); assert.ok(heldView({ width: 6, back: 99999, cross: null }, 100, 600).back <= 100);
});
test("a line is taken by its body, a stick also by its ends", () => {
  const plan = { right: 600, top: 0, bottom: 300, x: (t) => t, y: (v) => 300 - v, t: (x) => x, v: (y) => 300 - y }, drawn = [{ id: "l", a: { t: 0, v: 50 }, b: null }, { id: "s", a: { t: 100, v: 100 }, b: { t: 300, v: 200 } }];
  assert.deepEqual(heldBy(drawn, plan, 500, 252), { id: "l", part: "all" }); assert.deepEqual(heldBy(drawn, plan, 102, 199), { id: "s", part: "a" }); assert.deepEqual(heldBy(drawn, plan, 299, 101), { id: "s", part: "b" }); assert.deepEqual(heldBy(drawn, plan, 200, 150), { id: "s", part: "all" }); assert.equal(heldBy(drawn, plan, 200, 90), null);
});
test("what was kept comes back, and broken memory draws nothing", () => {
  const drawn = [{ id: "l", a: { t: 5, v: 50 }, b: null }]; assert.deepEqual(readDrawn(JSON.stringify({ frame: "1w", drawn })), { frame: "1w", drawn, volumes: true });
  for (const bad of [null, "", "{", "7", JSON.stringify({ frame: "9y", drawn: [{ id: 1 }, null, { id: "a", a: { t: 1, v: -2 }, b: null }] })]) assert.deepEqual(readDrawn(bad), { frame: null, drawn: [], volumes: true });
});
