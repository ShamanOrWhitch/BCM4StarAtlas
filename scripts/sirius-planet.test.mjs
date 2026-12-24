// BUG-085 (owner 24.12.2026): the Warp to X -39, Y 34 «Сириус · Школа магов» ended in an empty sector: "ни хрена не
// увидел никакой планеты". The real arrival code runs here over the real three.js r128, no browser: the planet stands
// ahead of the ship, it is solid, and the map says before the jump that there is no landing yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../mini-sim/assets/js/" + f, import.meta.url), "utf8");
const warp = read("deep-space-warp.js");
const cut = (from, to) => { const a = warp.indexOf(from), b = warp.indexOf(to, a); assert.ok(a > 0 && b > a, from); return warp.slice(a, b); };

function page() {
  const g2d = new Proxy({}, { get: (t, k) => k === "createImageData" ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : t[k] ?? (() => {}), set: (t, k, v) => (t[k] = v, true) });
  const status = { textContent: "" }, radio = [];
  const w = vm.createContext({ console, setTimeout, performance, status, radio,
    // The 640 x 320 surface is painted by the same code as Opus and takes minutes inside a vm: left blank here.
    document: { createElement: () => ({ width: 0, height: 0, getContext() { return this.width === 640 ? null : g2d; } }), querySelector: () => null },
    localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, dispatchEvent() {}, CustomEvent: class {} });
  w.window = w; w.self = w;
  for (const f of ["three.min.js", "sage-map-data.js", "sage-map-core.js", "sector-kinds.js", "sector-look.js", "sector-space.js"]) {
    try { vm.runInContext(read(f), w, { filename: f }); } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
  const T = w.THREE;
  w.ship = { position: new T.Vector3(), velocity: new T.Vector3(), quaternion: new T.Quaternion(), maxSpeed: 22 };
  w.runtime = { THREE: T, scene: new T.Scene(), camera: new T.PerspectiveCamera(60, 16 / 9, 0.1, 400), ship: w.ship };
  vm.runInContext(`
    const state = { nav: null }; const root = { classList: { remove() {} }, querySelector: () => status };
    const api = () => ({ teleport: (p) => ship.position.set(p.x, p.y, p.z), getRuntime: () => runtime });
    const disposeMaze = () => {}, rememberPlace = () => {}, closeOverlay = () => {}, enterAsteroidMaze = () => { throw new Error("maze"); };
    const navigationAfterArrival = (s) => ({ current: { ...s } }), arrivalRadio = (kind) => radio.push(kind);
    const planetLandmarkFor = () => null, loreSectorFor = () => null;
    ${cut("    function restoreSectorDress(", "    // Small public bridge")}
    ${cut("    function storyLookFor(", "    // A named sector of the Star Atlas lore")}
    ${cut("    function enterOpenSector(", "    /* Owner 24.11.2026")}
    ${cut("    function dressSector(", "    // An asteroid sector is not ONI CSS")}
    window.enter = enterOpenSector; window.restore = restoreSectorDress;`, w);
  return w;
}

test("arriving at Sirius puts a planet in front of the ship, inside the picture", () => {
  const w = page();
  w.enter({ x: -39, y: 34 });
  assert.equal(w.BCMSectorLook.current(), "sirius");
  const planet = w.runtime.scene.getObjectByName("sector-planet-sirius");
  assert.ok(planet, "no planet in the sector");
  const cam = w.runtime.camera;
  cam.position.copy(w.ship.position); cam.updateMatrixWorld(true);
  const seen = planet.position.clone().project(cam);
  assert.ok(Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.9 && seen.z < 1, `the planet is outside the view: ${seen.x}, ${seen.y}`);
  const r = planet.geometry.parameters.radius, far = planet.position.distanceTo(w.ship.position);
  assert.ok(r / far > 0.15, "the planet is a dot");
  assert.ok(far - r > 100, "the ship arrives on top of the planet");
  assert.equal(w.runtime.scene.getObjectByName("sector-giant"), undefined);
  assert.match(w.status.textContent, /СИРИУС.*ПОСАДКИ ПОКА НЕТ/);
  assert.deepEqual([...w.radio], ["story"]);
  w.BCMSectorLook.update(1 / 60);
  assert.equal(w.BCMSectorLook.landingLabel(), "", "Sirius offers a landing it does not have");
});

test("the planet is solid: a ship flown straight at it stops at the surface", () => {
  const w = page();
  w.enter({ x: -39, y: 34 });
  const c = w.runtime.scene.getObjectByName("sector-planet-sirius").position, s = w.ship, r = 74;
  for (let i = 0; i < 1500; i += 1) {
    const before = s.position.clone();
    s.velocity.copy(c).sub(s.position).setLength(22);
    s.position.addScaledVector(s.velocity, 1 / 30);
    w.BCMSectorSpace.update(1 / 30, before);
    assert.ok(s.position.distanceTo(c) >= r, "the ship is inside the planet");
  }
  assert.ok(s.position.distanceTo(c) < r + 12, "the ship never reached the planet");
  const named = w.BCMSectorLook.tacticalObjects().filter((o) => o.kind === "planet");
  assert.equal(named.length, 1); assert.equal(named[0].name, "Сириус"); assert.equal(named[0].solid, true);
  assert.ok(!w.BCMSectorSpace.tacticalSnapshot().objects.some((o) => o.kind === "planet"), "the strategy view shows the planet twice");
});

test("a reloaded save keeps the planet; the next open sector has none and stays open space", () => {
  const w = page();
  assert.equal(w.restore({ x: -39, y: 34 }), "story");
  assert.ok(w.runtime.scene.getObjectByName("sector-planet-sirius"));
  w.enter({ x: -10, y: 12 });
  assert.equal(w.runtime.scene.getObjectByName("sector-planet-sirius"), undefined);
  assert.match(w.BCMSectorLook.current(), /^open-/);
});

test("the map says before the jump that Sirius has no landing, and marks no other place so", () => {
  const core = page().BCMSageMapCore;
  assert.match(core.sectorTitle(-39, 34), /Сириус.*посадки пока нет/);
  assert.equal(core.planetForSector(-39, 34), null);
  assert.doesNotMatch(core.sectorTitle(-39, 31), /посадки пока нет/);
  assert.match(warp, /посадка и школа ещё не готовы\.",status:"planned"/);
});
