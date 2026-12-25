// BUG-085 (owner 24.12.2026): the Warp to X -39, Y 34 «Сириус · Школа магов» ended in an empty sector: "ни хрена не
// увидел никакой планеты". The real arrival code runs here over the real three.js r128, no browser: the planet stands
// ahead of the ship, it is solid, the ship lands on its pad and lifts off, and the map says before the jump that the school is not built yet.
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
    document: { createElement: () => ({ width: 0, height: 0, getContext() { return this.width === 640 ? null : g2d; } }), querySelector: (q) => q === ".bcm-mini-sim-status" ? status : null },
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
  assert.match(w.status.textContent, /СИРИУС.*САДИТЕСЬ НА СВЕТ/);
  assert.deepEqual([...w.radio], ["story"]);
  w.BCMSectorLook.update(1 / 60);
  assert.equal(w.BCMSectorLook.landingLabel(), "", "Sirius offers the Tower gate it does not have");
});

// Straight down the column of light at full speed, thrust held all the way.
function flyToPad(w, speed) {
  const site = w.runtime.scene.getObjectByName("sector-landing-site"), s = w.ship, hits = [];
  assert.ok(site, "no landing ground");
  w.BCMShipDamage = { hit: (h) => hits.push(h), effects: () => ({ hull: 100 }) };
  s.quaternion.setFromUnitVectors(new w.THREE.Vector3(0, 0, -1), site.position.clone().sub(s.position).normalize());
  for (let i = 0; i < 3000 && !w.BCMSectorSpace.current().landed; i += 1) {
    const before = s.position.clone(), aim = site.position.clone().sub(s.position).normalize();
    s.velocity.addScaledVector(aim, 18 / 30);
    if (s.velocity.length() > speed) s.velocity.setLength(speed);
    s.position.addScaledVector(s.velocity, 1 / 30);
    w.BCMSectorSpace.update(1 / 30, before);
  }
  return { site, hits };
}

test("the ship lands on the pad at every speed setting without damage, stands level and lifts off", () => {
  for (const speed of [18, 31, 45]) {
    const w = page();
    w.enter({ x: -39, y: 34 });
    const s = w.ship, { site, hits } = flyToPad(w, speed);
    assert.equal(w.BCMSectorSpace.current().landed, true, "never landed at " + speed);
    assert.deepEqual(hits, [], "the landing damaged the ship at " + speed);
    assert.match(w.status.textContent, /ПОСАДКА · СИРИУС/);
    for (let i = 0; i < 90; i += 1) w.BCMSectorSpace.update(1 / 30, s.position.clone());
    const up = new w.THREE.Vector3(0, 1, 0).applyQuaternion(s.quaternion), out = new w.THREE.Vector3(0, 1, 0).applyQuaternion(site.quaternion);
    assert.ok(up.dot(out) > 0.999, "the ship does not stand level: " + up.dot(out));
    assert.ok(s.position.distanceTo(site.position) < 13, "the ship slid off the pad");
    for (let i = 0; i < 60; i += 1) {
      const before = s.position.clone();
      s.velocity.addScaledVector(out, 18 / 30); s.position.addScaledVector(s.velocity, 1 / 30);
      w.BCMSectorSpace.update(1 / 30, before);
    }
    assert.equal(w.BCMSectorSpace.current().landed, false, "the ship cannot leave");
    assert.ok(s.position.distanceTo(site.position) > 20);
  }
});

test("the way down is open and the light is in the picture on arrival; beside the pad the planet still hurts", () => {
  const w = page();
  w.enter({ x: -39, y: 34 });
  const site = w.runtime.scene.getObjectByName("sector-landing-site"), cam = w.runtime.camera, hits = [];
  cam.position.copy(w.ship.position); cam.updateMatrixWorld(true);
  const seen = site.position.clone().project(cam);
  assert.ok(Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.9 && seen.z < 1, "the pad is outside the view");
  w.BCMShipDamage = { hit: (h) => hits.push(h), effects: () => ({ hull: 90 }) };
  const c = w.runtime.scene.getObjectByName("sector-planet-sirius").position, s = w.ship;
  s.position.copy(c).add(new w.THREE.Vector3(0, 100, 0)); s.velocity.set(0, -22, 0);
  for (let i = 0; i < 60 && !hits.length; i += 1) {
    const before = s.position.clone(); s.position.addScaledVector(s.velocity, 1 / 30); w.BCMSectorSpace.update(1 / 30, before);
  }
  assert.equal(hits.length, 1);
  assert.equal(w.BCMSectorSpace.current().landed, false);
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

test("the map says before the jump that the Sirius school is not built, and marks no other place so", () => {
  const core = page().BCMSageMapCore;
  assert.match(core.sectorTitle(-39, 34), /Сириус.*школа ещё строится/);
  assert.equal(core.planetForSector(-39, 34), null);
  assert.doesNotMatch(core.sectorTitle(-39, 31), /ещё строится/);
  assert.match(warp, /школа ещё не готова\.",status:"planned"/);
});
