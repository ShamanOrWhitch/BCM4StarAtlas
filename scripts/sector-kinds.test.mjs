// Owner 29.11.2026: "проработай больше вариаций космических секторов с их seed, потому что gymmy asteroid —
// просто тестовая секция ближе к началу, их в дальнем космосе быть не должно, там свои текстуры и вообще".
// The kind of an open space sector comes from its coordinates (sector-kinds.js): the test asteroid only near
// the start, other kinds with their own look farther out, rougher towards the centre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
await import("../mini-sim/assets/js/sector-kinds.js");
const K = globalThis.BCMSectorKinds;

const every = () => {
  const out = [];
  for (let x = -50; x <= 50; x += 1) for (let y = -50; y <= 50; y += 1) out.push(K.at(x, y));
  return out;
};

test("the test asteroid is only near the start; far space is never it", () => {
  assert.equal(K.at(-40, 30).kind, "test-asteroid");
  assert.equal(K.at(-37, 33).kind, "test-asteroid", "3 sectors from the start is still the training ground");
  const far = every().filter((s) => Math.max(Math.abs(s.x + 40), Math.abs(s.y - 30)) > 3);
  const stray = far.filter((s) => s.maze || s.kind === "test-asteroid");
  assert.equal(stray.length, 0, `${stray.length} far sectors are the test asteroid, e.g. [${stray[0]?.x}, ${stray[0]?.y}]`);
});

test("far space has many kinds, in regions, each with its own sky and rocks", () => {
  const all = every().filter((s) => !s.maze);
  const kinds = new Set(all.map((s) => s.kind));
  assert.ok(kinds.size >= 8, `only ${kinds.size} kinds: ${[...kinds]}`);
  const skies = new Set([...kinds].map((k) => JSON.stringify(K.KINDS[k].palette)));
  assert.equal(skies.size, kinds.size, "two kinds share one sky");
  // Regions: a sector's right-hand neighbour is mostly the same kind.
  let same = 0, pairs = 0;
  for (let x = -50; x < 50; x += 1) for (let y = -50; y <= 50; y += 1) {
    const a = K.at(x, y), b = K.at(x + 1, y);
    if (a.maze || b.maze) continue;
    pairs += 1; if (a.kind === b.kind) same += 1;
  }
  assert.ok(same / pairs > 0.35, `neighbours share a kind only ${(100 * same / pairs).toFixed(0)}% of the time: noise, not regions`);
});

test("the same sector is always the same, and two sectors of a kind still differ by their seed", () => {
  assert.deepEqual(K.at(12, -7), K.at(12, -7));
  const ice = every().filter((s) => s.kind === "ice").slice(0, 6);
  const counts = new Set(ice.map((s) => s.rocks.map((r) => r.count).join(",") + "|" + s.twist.spin.toFixed(3)));
  assert.ok(counts.size >= 5, "ice fields are all laid out alike");
});

test("towards the centre: Tufa reefs, dead stations and pirates; the edge is quieter", () => {
  const all = every().filter((s) => !s.maze);
  const share = (list, kinds) => list.filter((s) => kinds.includes(s.kind)).length / Math.max(1, list.length);
  const centre = all.filter((s) => Math.hypot(s.x, s.y) < 15);
  const edge = all.filter((s) => Math.hypot(s.x, s.y) > 55);
  assert.ok(share(centre, ["tufa", "derelict", "graveyard"]) > share(edge, ["tufa", "derelict", "graveyard"]) * 2, "the centre is not rougher than the edge");
  assert.ok(K.at(0, 3).pirates > K.at(48, -48).pirates * 3, "pirates are not likelier at the centre");
});

test("every rock, crystal and hulk is a model of the repository", () => {
  const catalog = JSON.parse(readFileSync(new URL("mini-sim/assets/mesh/ships/catalog.json", ROOT), "utf8"));
  for (const set of Object.values(K.ROCKS)) for (const m of set) assert.ok(existsSync(new URL("mini-sim/assets/mesh/" + m, ROOT)), `${m} is missing`);
  for (const k of Object.values(K.KINDS)) {
    const hulk = k.features && k.features.hulk;
    if (hulk) assert.ok(catalog.families.find((f) => f.id === hulk.model)?.wreck, `${hulk.model} has no wreck to be a dead station`);
  }
});

test("from a sector its neighbours are seen in their direction, by the glow of their kind, without names", () => {
  const near = K.neighbours(10, 10, 2);
  assert.equal(near.length, 24);
  const east = near.find((n) => n.dx === 1 && n.dy === 0);
  const north = near.find((n) => n.dx === 0 && n.dy === 1);
  assert.ok(east.dir.x > 0.9 && Math.abs(east.dir.z) < 0.01, "east is not +x");
  assert.ok(north.dir.z < -0.9, "north is not -z (the Warp's sector-look convention)");
  assert.equal(east.glow, K.KINDS[K.kindAt(11, 10)].palette.nebula);
  assert.ok(near.every((n) => !("name" in n) && !("title" in n)), "a neighbour carries a name");
  const scene = readFileSync(new URL("mini-sim/first-planet/src/game/sector/sector-scene.ts", ROOT), "utf8");
  assert.match(scene, /neighbour_/, "the sector scene does not draw its neighbours");
});
