// BUG-085 (owner 24.12.2026): the Warp to X -39, Y 34 «Сириус · Школа магов» ended in an empty sector: "ни хрена не
// увидел никакой планеты". The real arrival code runs here over the real three.js r128, no browser: the planet stands
// ahead of the ship, it is solid, the ship lands on its pad and lifts off, and the map says before the jump that the school is not built yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../mini-sim/assets/js/" + f, import.meta.url), "utf8");
const warp = read("deep-space-warp.js");
const cut = (from, to) => { const a = warp.indexOf(from), b = warp.indexOf(to, a); assert.ok(a > 0 && b > a, from); return warp.slice(a, b); };

function page(saved = {}) {
  const g2d = new Proxy({}, { get: (t, k) => k === "createImageData" ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : t[k] ?? (() => {}), set: (t, k, v) => (t[k] = v, true) });
  const status = { textContent: "" }, radio = [];
  const w = vm.createContext({ console, setTimeout, performance, status, radio,
    // The 640 x 320 surface is painted by the same code as Opus and takes minutes inside a vm: left blank here.
    document: { createElement: () => ({ width: 0, height: 0, getContext() { return this.width === 640 ? null : g2d; } }), querySelector: (q) => q === ".bcm-mini-sim-status" ? status : null },
    localStorage: { getItem: (k) => saved[k] ?? null, setItem(k, v) { saved[k] = v; } }, addEventListener() {}, dispatchEvent() {}, CustomEvent: class {} });
  w.window = w; w.self = w;
  for (const f of ["three.min.js", "spring-core.js", "sage-map-data.js", "sage-map-core.js", "sector-kinds.js", "sector-look.js", "sector-space.js"]) {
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

// IDEA-079: the dip is only a picture. The lines of the real frame that move the eye and the hull run here too.
test("the ship gives on its legs at the touch, rises past level and comes to rest without moving the ship itself", () => {
  const w = page(), S = w.BCMSectorSpace;
  w.enter({ x: -39, y: 34 });
  assert.equal(S.landingDip(), null, "the legs move before any landing");
  const { site } = flyToPad(w, 31), s = w.ship, parked = s.position.clone();
  const up = new w.THREE.Vector3(0, 1, 0).applyQuaternion(site.quaternion);
  const main = read("mini-sim.js"), from = main.indexOf("const landingDip = "), to = main.indexOf("portal.coverage = portalCoverage()", from);
  assert.ok(from > 0 && to > from, "the frame no longer applies the dip");
  w.camera = w.runtime.camera; s.visual = new w.THREE.Object3D();
  const frame = vm.runInContext("(() => {" + main.slice(from, to) + "})", w);
  const hull = [], eye = [];
  for (let i = 0; i < 60 * 6; i += 1) {
    S.update(1 / 60, s.position.clone());
    w.camera.position.copy(s.position); s.visual.position.copy(s.position);
    frame();
    hull.push(s.visual.position.clone().sub(s.position).dot(up)); eye.push(w.camera.position.clone().sub(s.position).dot(up));
  }
  const low = Math.min(...hull), eyeLow = Math.min(...eye);
  assert.ok(low < -0.12 && low > -1, "the hull dips by " + low);
  assert.ok(eyeLow < -0.08 && eyeLow > -1.2, "the eye dips by " + eyeLow);
  assert.ok(Math.max(...hull) > 0.03, "no rebound");
  assert.ok(eye.indexOf(eyeLow) > hull.indexOf(low), "the head does not lag behind the hull");
  assert.equal(S.landingDip(), null, "the legs never come to rest");
  assert.ok(s.position.distanceTo(parked) < 1e-6, "the dip moved the ship");
});

test("reduced motion lands without the dip", () => {
  const w = page();
  w.matchMedia = () => ({ matches: true });
  w.enter({ x: -39, y: 34 });
  flyToPad(w, 31);
  assert.equal(w.BCMSectorSpace.current().landed, true);
  assert.equal(w.BCMSectorSpace.landingDip(), null);
});

// The real models through the real loader of the game; only the file reading is replaced.
function withModels(w) {
  w.TextDecoder = TextDecoder; w.URL = URL; w.Blob = Blob;
  vm.runInContext(read("GLTFLoader.js"), w);
  const asked = [];
  w.THREE.GLTFLoader.prototype.load = function (url, done, _progress, fail) {
    asked.push(url);
    let b;
    try { b = readFileSync(new URL("../mini-sim/" + url, import.meta.url)); } catch (e) { fail(e); return; }
    this.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "", done, fail);
  };
  return asked;
}
async function schoolYard(w) {
  for (let i = 0; i < 400; i += 1) {
    const yard = w.runtime.scene.getObjectByName("sector-school-yard");
    if (yard) return yard;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail("no school yard was built");
}

test("the building site of the school stands round the pad: one mesh, on the ground, clear of the way down, ahead of the landed ship", async () => {
  const w = page(), asked = withModels(w);
  w.enter({ x: -39, y: 34 });
  const yard = await schoolYard(w), T = w.THREE, site = w.runtime.scene.getObjectByName("sector-landing-site");
  const wanted = new Set(asked.filter((u) => /twinsun_pack/.test(u)));
  assert.equal(wanted.size, 17, "models asked for: " + [...wanted].join(", "));
  const planet = w.runtime.scene.getObjectByName("sector-planet-sirius").position, pos = yard.geometry.attributes.position;
  assert.ok(pos.count / 3 > 8000 && pos.count / 3 < 25000, "triangles: " + pos.count / 3);
  assert.ok([...yard.geometry.attributes.normal.array].every(Number.isFinite), "broken normals");
  const paint = [...yard.geometry.attributes.color.array];
  assert.ok(Math.max(...[0, 1, 2].map((k) => paint.reduce((m, v, i) => i % 3 === k ? Math.max(m, v) : m, 0))) <= 1, "colours out of range: the yard is plain white");
  if (process.env.SIRIUS_DUMP) writeFileSync(process.env.SIRIUS_DUMP, JSON.stringify({ p: [...pos.array], n: [...yard.geometry.attributes.normal.array], c: [...yard.geometry.attributes.color.array], site: site.position.toArray(), q: site.quaternion.toArray(), planet: planet.toArray() }));
  const up = new T.Vector3(0, 1, 0).applyQuaternion(site.quaternion), p = new T.Vector3();
  let low = Infinity, near = Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i);
    low = Math.min(low, p.distanceTo(planet) - 74);
    const o = p.clone().sub(site.position), h = o.dot(up);
    near = Math.min(near, o.addScaledVector(up, -h).length());
  }
  assert.ok(low > -1.5 && low < 0.2, "the yard hangs in the air or is buried: " + low);
  assert.ok(near > 13, "a model stands on the pad: " + near);
  // The towers are solid and in front of a ship that landed; straight ahead of it the way is free.
  const { hits } = flyToPad(w, 31), s = w.ship;
  for (let i = 0; i < 90; i += 1) w.BCMSectorSpace.update(1 / 30, s.position.clone());
  const towers = w.BCMSectorSpace.tacticalSnapshot().objects.filter((o) => o.kind === "school");
  assert.equal(towers.length, 4);
  const ahead = new T.Vector3(0, 0, -1).applyQuaternion(s.quaternion);
  for (const t of towers) assert.ok(new T.Vector3(t.x, t.y, t.z).sub(s.position).normalize().dot(ahead) > 0.8, "a tower is not ahead of the landed ship");
  for (let i = 0; i < 120; i += 1) {
    const before = s.position.clone();
    s.velocity.addScaledVector(ahead, 18 / 30); if (s.velocity.length() > 31) s.velocity.setLength(31);
    s.position.addScaledVector(s.velocity, 1 / 30); w.BCMSectorSpace.update(1 / 30, before);
  }
  assert.deepEqual(hits, [], "a ship that lifts off forwards hits the school");
  assert.equal(w.BCMSectorSpace.current().landed, false);
  // The next sector takes the yard away.
  let freed = 0; yard.geometry.addEventListener("dispose", () => { freed += 1; });
  w.enter({ x: -10, y: 12 });
  assert.equal(w.runtime.scene.getObjectByName("sector-school-yard"), undefined);
  assert.equal(freed, 1, "the yard stays in memory");
});

// The children's rings: only flying, in turn, from the pad and round the school.
const ringsOf = (w) => w.runtime.scene.getObjectByName("sector-space").children.filter((o) => o.name === "sector-school-ring");
function flyRings(w, hits) {
  const s = w.ship, T = w.THREE, seen = [];
  w.BCMShipDamage = { hit: (h) => hits.push(h), effects: () => ({ hull: 100 }) };
  for (let i = 0; i < 3000 && w.BCMSectorSpace.current().rings.next >= 0; i += 1) {
    const { next } = w.BCMSectorSpace.current().rings, ring = ringsOf(w)[next], before = s.position.clone();
    if (seen.at(-1) !== next) { seen.push(next); assert.equal(ring.visible, true); assert.equal(ringsOf(w).filter((r) => r.material === ring.material).length, 1, "more than one bright ring"); }
    // A pilot who aims at the middle of the ring and turns with some delay.
    s.velocity.lerp(ring.position.clone().sub(s.position).setLength(31), 0.12);
    s.position.addScaledVector(s.velocity, 1 / 30);
    w.BCMSectorSpace.update(1 / 30, before);
  }
  return seen;
}

test("the children's game: landing sets the rings out, a lap through them in turn builds the school and is remembered", async () => {
  const saved = {}, w = page(saved); withModels(w);
  w.enter({ x: -39, y: 34 });
  await schoolYard(w);
  const game = () => w.BCMSectorSpace.current().rings, growth = () => w.runtime.scene.getObjectByName("sector-space").children.filter((o) => o.name === "sector-school-growth");
  assert.equal(game().next, -1); assert.ok(ringsOf(w).every((r) => !r.visible), "rings hang in the way down");
  const { hits } = flyToPad(w, 31);
  assert.equal(game().next, 0);
  // Around the rings: past one on the outside, and through a later one, count for nothing.
  const T = w.THREE, first = ringsOf(w)[0], n = new T.Vector3(0, 0, 1).applyQuaternion(first.quaternion), side = new T.Vector3(1, 0, 0).applyQuaternion(first.quaternion);
  for (let i = 0; i < 90; i += 1) w.BCMSectorSpace.update(1 / 30, w.ship.position.clone());
  const cross = (ring, off) => { const m = new T.Vector3(0, 0, 1).applyQuaternion(ring.quaternion), a = ring.position.clone().addScaledVector(side, off); w.ship.velocity.set(0, 0, 0); w.ship.position.copy(a).addScaledVector(m, 0.5); w.BCMSectorSpace.update(1 / 30, a.addScaledVector(m, -0.5)); };
  // The first ring is ahead of the landed ship, in the picture.
  const ahead = new T.Vector3(0, 0, -1).applyQuaternion(w.ship.quaternion);
  assert.ok(first.position.clone().sub(w.ship.position).normalize().dot(ahead) > 0.95, "the first ring is not ahead");
  const stood = w.ship.position.clone();
  cross(first, 11); assert.equal(game().next, 0, "passed beside the ring");
  cross(ringsOf(w)[2], 0); assert.equal(game().next, 0, "a later ring counted");
  w.ship.position.copy(stood);
  for (let lap = 1; lap <= 4; lap += 1) {
    if (lap > 1) { w.ship.position.set(0, 0, -140); w.ship.velocity.set(0, 0, 0); flyToPad(w, 31); }
    assert.deepEqual(flyRings(w, hits), [0, 1, 2, 3, 4, 5]);
    assert.equal(game().laps, lap); assert.equal(game().next, -1);
    assert.match(w.status.textContent, /КРУГ ПРОЙДЕН · [\d.]+ с/);
    const want = Math.min(3, lap);
    for (let i = 0; i < 200 && growth().length < want; i += 1) await new Promise((r) => setTimeout(r, 25));
    assert.equal(growth().length, want, "parts of the school after lap " + lap);
  }
  assert.deepEqual(hits, [], "the course runs into something");
  assert.ok(game().best > 5 && game().best < 60, "lap time " + game().best);
  // What the children built stands on the ground, off the pad.
  const planet = w.runtime.scene.getObjectByName("sector-planet-sirius").position, site = w.runtime.scene.getObjectByName("sector-landing-site"), p = new T.Vector3();
  for (const m of growth()) { let low = Infinity; const a = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i += 1) { p.fromBufferAttribute(a, i); low = Math.min(low, p.distanceTo(planet) - 74); assert.ok(p.distanceTo(site.position) > 13, "on the pad"); }
    assert.ok(low > -1.5 && low < 0.2, "in the air or buried: " + low); }
  // The next visit finds the school as it was left.
  const again = page(saved); withModels(again); again.enter({ x: -39, y: 34 });
  assert.equal(again.BCMSectorSpace.current().rings.laps, 4);
  for (let i = 0; i < 200 && !again.runtime.scene.getObjectByName("sector-school-growth"); i += 1) await new Promise((r) => setTimeout(r, 25));
  assert.ok(again.runtime.scene.getObjectByName("sector-school-growth"));
});

test("a damaged ring save starts from nothing and breaks nothing", () => {
  for (const bad of ["{", "null", '{"laps":-5,"best":"x"}', '{"laps":1e999}']) {
    const w = page({ bcm_sirius_rings_v1: bad });
    w.enter({ x: -39, y: 34 });
    assert.equal(w.BCMSectorSpace.current().rings.laps, 0, bad); assert.equal(w.BCMSectorSpace.current().rings.best, 0, bad);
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

test("the rim of air shows from the arrival point and is gone over the yard of a landed ship", () => {
  const w = page();
  w.enter({ x: -39, y: 34 });
  const halo = w.runtime.scene.getObjectByName("sector-halo-sirius"), cam = w.runtime.camera, s = w.ship;
  const look = () => { cam.position.copy(s.position); cam.updateMatrixWorld(true); w.BCMSectorLook.update(1 / 60); };
  look();
  assert.ok(halo.visible && Math.abs(halo.material.opacity - 0.35) < 1e-6, "no rim from far away");
  flyToPad(w, 31);
  look();
  assert.equal(halo.visible, false, "the rim lies as a band across the yard");
  s.position.set(0, 0, 0);
  look();
  assert.equal(halo.visible, true, "the rim does not come back");
});
