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

test("CI-5: a press on a cell counts when the cells move from under a still mouse before the release", () => {
  const press = (moved, target) => {
    const h = createHarness({ record: false });
    h.openMap();
    const map = h.ev.query('[data-warp-view="map"]', overlayOf(h));
    const cell = h.targetButtons().find((b) => b.dataset?.sectorId);
    const send = (type, event) => (map._listeners[type] || []).forEach((fn) => fn({ button: 0, detail: 1, clientX: 300, ...event }));
    send("pointerdown", { clientY: 400, target: { closest: () => cell } });
    send("click", { clientY: 400 + moved, target: { closest: () => target } });
    return { id: cell.dataset.sectorId, got: h.sandbox.BCMDeepSpaceWarpGetRouteState().destination?.id ?? null };
  };
  const still = press(0, null);
  assert.equal(still.got, still.id);
  assert.equal(press(40, null).got, null, "a drag is not a choice");
  assert.equal(press(0, {}).got, null, "a click on a button is left to that button");
});

test("BUG-102: the list above the cells does not shrink when a preview ends, so the cells stay under the mouse", () => {
  const h = createHarness({ record: false });
  const list = h.ev.query("[data-warp-local-locations]", overlayOf(h));
  list.style.minHeight = "700px";
  h.openMap();
  assert.notEqual(list.style.minHeight, "700px", "a map just opened forgets the height of the last one");
  list.style.minHeight = "";
  const sectors = h.ev.query("[data-warp-sectors]", overlayOf(h));
  const send = (type, event = {}) => (sectors._listeners[type] || []).forEach((fn) => fn(event));
  const ids = h.targetButtons().map((b) => b.dataset?.sectorId).filter(Boolean);
  list.offsetHeight = 90;
  send("pointerover", { target: { closest: () => ({ dataset: { sectorId: ids[1] } }) } });
  list.offsetHeight = 150;
  send("pointerleave");
  assert.equal(list.style.minHeight, "150px");
  list.offsetHeight = 60;
  send("pointerover", { target: { closest: () => ({ dataset: { sectorId: ids[2] } }) } });
  assert.equal(list.style.minHeight, "150px");
});

test("BUG-084: changing charge on the open map keeps the target and updates START both ways", () => {
  const h = createHarness({ record: false }), w = h.sandbox;
  h.openMap();
  const start = h.ev.query("[data-warp-start]", overlayOf(h));
  const selected = h.ev.query("[data-warp-selected]", null);
  w.BCMDeepSpaceWarpSetFuel(2);
  assert.equal(start.disabled, true);
  h.key("ArrowRight");
  assert.equal(start.disabled, true);
  w.BCMDeepSpaceWarpRefuel(65);
  assert.equal(start.disabled, false);
  assert.match(selected.textContent, /-39.*67%/);
  w.BCMDeepSpaceWarpSetFuel(9);
  assert.equal(start.disabled, true);
  assert.match(selected.textContent, /-39.*9%/);
  h.key("Enter", w.document.body);
  assert.equal(mode(h), "map");
  w.BCMDeepSpaceWarpRefuel(1);
  assert.equal(start.disabled, false);
  h.key("Enter", w.document.body);
  assert.equal(mode(h), "tube");
});

test("landscape shortcuts use reachable neighbours and the same selection as the pad", () => {
  const h = createHarness({ record: false });
  h.openMap();
  const near = h.ev.query(".bcm-warp-near", overlayOf(h));
  const buttons = [...near.children];
  assert.equal(buttons.length, 8);
  assert.equal(new Set(buttons.map(b => b.dataset.sectorId)).size, 8);
  const east = buttons.find(b => b.textContent.startsWith("→"));
  east.click();
  assert.match(h.ev.query("[data-warp-selected]", null).textContent, /X -39 . Y 30/);
  assert.equal(mode(h), "map");
  const next = h.sandbox.BCMDeepSpaceWarpPadStep(0,1);
  assert.equal(next, buttons.find(b => b.textContent.startsWith("↗")).dataset.sectorId);
  assert.equal(mode(h), "map");
});

test("BUG-084: a new Warp visit starts at the chart, not the previous manual-entry fields", () => {
  const h = createHarness({ record: false });
  h.openMap();
  const get = selector => h.ev.query(selector, overlayOf(h));
  const view = get('[data-warp-view="map"]'), card = get(".bcm-warp-card");
  view.scrollTop = 2011;
  card.scrollTop = 630;
  h.key("ArrowRight");
  assert.equal(view.scrollTop, 2011, "do not reset the reader on a redraw");
  get("[data-warp-cancel]").click();
  assert.equal(mode(h), "closed");
  h.openMap();
  assert.equal(view.scrollTop, 0);
  assert.equal(card.scrollTop, 0);
  assert.equal(get("[data-warp-start]").disabled, true);
});

test("A8: stick and arrows keep a visible landscape shortcut in focus without unfolding the list", () => {
  const h = createHarness({ record: false }), w = h.sandbox;
  h.openMap();
  const get = s => h.ev.query(s, overlayOf(h));
  const near = get(".bcm-warp-near"), view = get('[data-warp-view="map"]');
  const details = { open: false };
  get("[data-warp-sectors]").closest = () => details;
  const choices = [...near.children];
  near.offsetParent = view;
  let focused = null;
  for (const button of choices) {
    button.offsetWidth = 279;
    button.focus = () => { focused = button; };
  }
  view.scrollTop = 995;
  const fable = w.BCMDeepSpaceWarpPadStep(1,1);
  assert.equal(focused?.dataset.sectorId, fable);
  assert.equal(details.open, false);
  assert.equal(view.scrollTop, 0);
  assert.equal(mode(h), "map");
  w.BCMDeepSpaceWarpPadStep(0,1);
  assert.equal(details.open, true, "second ring still reveals the full list");
  view.scrollTop = 995;
  focused = null;
  h.key("ArrowDown");
  assert.equal(focused?.dataset.sectorId, fable);
  assert.equal(view.scrollTop, 0);
  h.key("Enter", focused);
  assert.equal(mode(h), "tube");
});

test("landscape arrows rotate one shape toward the actual sector", () => {
  const h = createHarness({ record: false });
  h.openMap();
  const near = h.ev.query(".bcm-warp-near", overlayOf(h));
  const vectors = [...near.children].map(button => {
    const [icon, caption] = button.children;
    const angle = Number(icon.style.transform.match(/^rotate\((.+)rad\)$/)[1]);
    const [, x, y] = caption.textContent.match(/(-?\d+), (-?\d+)$/);
    assert.equal(Math.round(Math.cos(angle)) + 0, Number(x) + 40);
    assert.equal(Math.round(-Math.sin(angle)) + 0, Number(y) - 30);
    return angle;
  });
  assert.equal(new Set(vectors).size, 8);
});
