// Entering a flight room must not freeze the picture: the room is checked for a crossing while the
// pilot stands in the door. The work is counted, not timed, so a busy computer cannot fail the test.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
// In this context: the crossing search is some 30 times slower in a sandboxed one.
vm.runInThisContext(fs.readFileSync(new URL("../mini-sim/assets/js/ring-panels.js", import.meta.url), "utf8"));
const P = globalThis.BCMRingPanels;
const ENTRIES = [[0, 1], [1.1, 1], [2.2, -1], [3.3, -1]];

// Every moving gate and balloon position the search looks at costs one or two sines.
function sines(run) {
  const real = Math.sin;
  let n = 0;
  Math.sin = (a) => { n += 1; return real(a); };
  try { run(); } finally { Math.sin = real; }
  return n;
}

test("building flight rooms costs well under half of one wide search per entry moment", () => {
  let build = 0, wide = 0;
  for (let i = 0; i < 12; i += 1) {
    let panel;
    build += sines(() => { panel = P.buildFlightPanel(i + 1, { x: i % 5, y: 1, z: 3 }, { run: 1 }); });
    wide += sines(() => {
      for (const [t, direction] of ENTRIES)
        assert.ok(P.flightCrossable(panel, t, { direction }).ok, `room ${i} cannot be crossed at ${t}`);
    });
  }
  assert.ok(build < wide * 0.5, `built with ${build} sines, the wide search takes ${wide}`);
});

test("the narrow search never reports a crossing the wide one does not have", () => {
  for (let i = 0; i < 8; i += 1) {
    const panel = P.buildFlightPanel(i + 40, { x: 2, y: i % 3, z: 1 }, { run: 2 });
    for (const [t, direction] of ENTRIES) {
      if (P.flightCrossable(panel, t, { direction, beam: 30 }).ok) assert.ok(P.flightCrossable(panel, t, { direction }).ok);
      assert.equal(P.flightCrossable(panel, t, { direction, beam: 30, noJet: true }).ok, false, "crossed without the jet");
    }
  }
});
