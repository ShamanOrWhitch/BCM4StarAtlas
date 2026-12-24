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

test("BUG-100: Warp opened over the hold leaves the mouse free; closing the hold itself gives it back to the flight", () => {
  for (const viaMap of [true, false]) {
    const h = createHarness({ record: false }), api = h.sandbox.BCMiniSimAPI;
    let locks = 0, close = null; api.requestFlightPointerLock = () => { locks++; };
    h.sandbox.BCMHullDive = { open(cb) { close = cb; }, close() { const cb = close; close = null; cb?.(); return !!cb; } };
    const pad = { index: 0, id: "p", connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 11, value: 0 })) };
    h.sandbox.Event = Event; h.sandbox.dispatchEvent = () => true; h.sandbox.navigator.getGamepads = () => [pad];
    // The stand-in page has an element for every id; the real one has no hold, Ring or Tower open here.
    const byId = h.sandbox.document.getElementById, bySel = h.sandbox.document.querySelector;
    h.sandbox.document.getElementById = (id) => /^bcm-(hull|ring)/.test(id) ? null : byId(id);
    h.sandbox.document.querySelector = (sel) => /bcm-tower|calico-deck/.test(sel) ? null : bySel(sel);
    h.sandbox.BCMDeepSpaceWarpPoll();
    assert.ok(close, "R3 opens the hold");
    if (viaMap) { h.openMap(); assert.equal(mode(h), "map"); } else h.sandbox.BCMHullDive.close();
    assert.equal(close, null); assert.equal(locks, viaMap ? 0 : 1);
  }
});

test("Enter without a chosen sector does not launch", () => {
  const h = createHarness({ record: false });
  h.openMap();
  h.key("Enter", h.sandbox.document.body);
  assert.equal(mode(h), "map");
});
