// BUG-084 (owner 24.12.2026): with keyboard and mouse START WARP was gone and the map was awkward to steer.
import test from "node:test";
import assert from "node:assert/strict";
import { createHarness } from "./warp-harness.mjs";

const overlayOf = (h) => [...h.root.children].find((el) => String(el.className || "").includes("bcm-warp-overlay"));

const mode = (h) => h.sandbox.BCMDeepSpaceWarpState().mode;

test("Warp opened over the sector browser shows its start panel again", () => {
  const h = createHarness({ record: false });
  const overlay = overlayOf(h);
  assert.equal(h.sandbox.BCMDeepSpaceWarpShowMap(), true);
  assert.equal(overlay.classList.contains("is-map-only"), true);
  h.openMap();
  assert.equal(mode(h), "map");
  assert.equal(overlay.hidden, false);
  assert.equal(overlay.classList.contains("is-map-only"), false, "is-map-only hides START WARP");
});

test("an arrow picks the sector lying that way and Enter on it starts the jump", () => {
  const h = createHarness({ record: false });
  const start = h.ev.query("[data-warp-start]", overlayOf(h));
  h.openMap();
  assert.equal(h.key("ArrowRight"), true);
  assert.match(h.ev.query("[data-warp-selected]", null).textContent, /^DESTINATION · .*-39/, "one step east of ONI CSS (-40, 30)");
  assert.equal(start.disabled, false);
  assert.equal(mode(h), "map", "choosing does not launch");
  h.key("Enter", h.sandbox.document.body, { repeat: true });
  assert.equal(mode(h), "map", "a held key does not launch");
  h.key("Enter", h.sandbox.document.body);
  assert.equal(mode(h), "tube");
});

test("Enter without a chosen sector does not launch", () => {
  const h = createHarness({ record: false });
  h.openMap();
  h.key("Enter", h.sandbox.document.body);
  assert.equal(mode(h), "map");
});
