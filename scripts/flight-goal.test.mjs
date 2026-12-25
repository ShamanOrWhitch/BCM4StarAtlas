import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

// IDEA-153 A2: one visible next goal in flight.
const source = await readFile(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
const take = (name) => source.match(new RegExp(`  function ${name}\\([\\s\\S]*?\\n  }\\n`))[0];
const { goalMarkPlace, flightGoal } = new Function(take("goalMarkPlace") + take("flightGoal") + "return { goalMarkPlace, flightGoal };")();

test("a goal in the frame is marked where it stands", () => {
  assert.deepEqual(goalMarkPlace(0, 0, false, 1280, 720), { x: 640, y: 360, off: false, turn: 0 });
});

test("a goal off the frame waits inside the edge, the arrow turned to it", () => {
  for (const [w, h] of [[1280, 720], [375, 812], [812, 375]]) {
    for (const [x, y, behind, turn] of [[3, 0, false, 0], [-3, 0, false, 180], [0, 5, false, -90], [0, -5, false, 90],
      [0.2, 0, true, 180], [0, 0, true, 90]]) {
      const p = goalMarkPlace(x, y, behind, w, h);
      assert.equal(p.off, true);
      assert.equal(Math.round(p.turn), turn, `${x} ${y} ${behind}`);
      assert.ok(p.x > 40 && p.x < w - 40 && p.y > 40 && p.y < h - 40, JSON.stringify(p));
    }
  }
});

test("the goal follows the mission: landing, then Hydrogen, then home", () => {
  assert.deepEqual(flightGoal({}, true, "", false), { at: "landing", text: "ПОСАДКА: ONI CSS" });
  assert.equal(flightGoal({}, false, "OPUS", true).text, "LAND: OPUS");
  assert.deepEqual(flightGoal({ hydrogenUnlocked: true, hydrogenCount: 1 }, true, "", false), { at: "warp", text: "HYDROGEN 1/3 · WARP" });
  const done = { hydrogenUnlocked: true, medusaUnlocked: true, hydrogenCount: 3 };
  assert.equal(flightGoal(done, false, "OPUS", false).at, "warp");
  assert.equal(flightGoal(done, true, "", false).at, "landing");
});
