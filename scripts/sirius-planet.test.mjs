// BUG-085 (owner 24.12.2026): the Warp to X -39, Y 34 «Сириус · Школа магов» ended in an empty sector: "ни хрена не
// увидел никакой планеты". The real arrival code runs here over the real three.js r128, no browser: the planet stands
// ahead of the ship, it is solid, the ship lands on its pad and lifts off, and the map shows before the jump how to reach the three playable lessons.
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
  // Owner 30.12.2026: no words that tell where to go.
  assert.match(w.status.textContent, /СИРИУС.*ПЛАНЕТА ПО КУРСУ/); assert.doesNotMatch(w.status.textContent, /САДИТЕСЬ/);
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
    assert.equal(w.BCMSectorSpace.landingPad().landed, false);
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

// BUG-085: the pilot leaves the landed ship. The frame of mini-sim.js calls walk() and then footView().
function landed(w) {
  w.enter({ x: -39, y: 34 });
  const { site } = flyToPad(w, 31), s = w.ship, S = w.BCMSectorSpace;
  assert.equal(S.stepOut(), false, "the pilot leaves a ship that still settles");
  for (let i = 0; i < 60 * 6; i += 1) S.update(1 / 60, s.position.clone());
  const planet = w.runtime.scene.getObjectByName("sector-planet-sirius").position, cam = w.runtime.camera;
  const go = (seconds, want = {}, turn = 0) => {
    const seen = [];
    for (let i = 0; i < seconds * 60; i += 1) { S.update(1 / 60, s.position.clone()); S.walk(1 / 60, { ahead: 0, side: 0, jump: false, ...want }, turn, 0); assert.equal(S.footView(cam), true); seen.push(cam.position.clone()); }
    return seen;
  };
  return { site, s, S, planet, cam, go };
}

test("the pilot steps out in front of the nose, walks over the round ground upright, and the ship stays", () => {
  const w = page(), { site, s, S, planet, cam, go } = landed(w), T = w.THREE, parked = s.position.clone(), way = new T.Vector3(0, 0, -1).applyQuaternion(s.quaternion);
  assert.equal(S.footReady(), true);
  assert.equal(S.footView(cam), false, "the eye leaves the ship before the pilot");
  assert.equal(S.stepOut(), true);
  assert.equal(S.footReady(), false); assert.equal(S.canBoard(), true);
  assert.equal(w.runtime.scene.getObjectByName("sector-landing-beam").visible, true, "no light to find the ship by");
  go(1);
  assert.ok(cam.position.clone().sub(parked).normalize().dot(way) > 0.9, "the pilot does not stand ahead of the nose");
  assert.ok(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).dot(way) > 0.95, "the pilot does not look where the ship looks");
  // Sideways: straight ahead of the pad stands the school.
  const from = cam.position.clone(), track = go(4, { side: 1 });
  assert.ok(from.distanceTo(cam.position) > 18 && from.distanceTo(cam.position) < 26, "walked " + from.distanceTo(cam.position));
  for (const p of track) { const h = p.distanceTo(planet) - 74; assert.ok(h > 1.6 && h < 3.3, "the eye is " + h + " m over the ground"); }
  const up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  assert.ok(up.dot(cam.position.clone().sub(planet).normalize()) > 0.999, "the pilot does not stand upright");
  assert.equal(S.canBoard(), false); assert.equal(S.board(), false, "boarded from afar");
  assert.ok(s.position.distanceTo(parked) < 1e-6, "the ship moved");
  // A turn to the left turns left.
  const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  go(0.5, {}, 1);
  assert.ok(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).dot(right) < -0.3);
  // Up and down again.
  const high = go(1.5, {}).at(-1).distanceTo(planet), jump = [...go(0.1, { jump: true }), ...go(2)].map((p) => p.distanceTo(planet) - high);
  assert.ok(Math.max(...jump) > 1 && Math.max(...jump) < 2.5, "the jump is " + Math.max(...jump)); assert.ok(Math.abs(jump.at(-1)) < 0.01, "the pilot does not come down");
});

test("on foot: the ship and the crystal towers are solid, the grounds have an end, and the pilot can board again", () => {
  const w = page(), { site, s, S, planet, cam, go } = landed(w), T = w.THREE;
  S.stepOut();
  // Round about, straight on for a long time: never through the ship or a tower, never lost behind the planet.
  const towers = S.tacticalSnapshot().objects.filter((o) => o.kind === "school").map((o) => new T.Vector3(o.x, o.y, o.z).sub(planet).normalize());
  assert.equal(towers.length, 4);
  const shipWay = s.position.clone().sub(planet).normalize(), arc = (a, b) => Math.acos(Math.min(1, a.dot(b))) * 74;
  // Turned aside first: straight ahead stands the arch of the school.
  go(1, {}, 0.8);
  let far = 0;
  for (let k = 0; k < 12; k += 1) for (const p of go(8, { ahead: 1 }, k % 3 ? 0.26 : 0)) {
    assert.equal(S.current().lesson.inside, false, "this walk leads into the school: choose another one");
    const d = p.clone().sub(planet).normalize();
    assert.ok([d.x, d.y, d.z].every(Number.isFinite));
    assert.ok(arc(d, shipWay) > 5.9, "through the ship");
    for (const t of towers) assert.ok(arc(d, t) > 3, "through a tower");
    far = Math.max(far, arc(d, site.position.clone().sub(planet).normalize()));
  }
  assert.ok(far > 40 && far < 70.5, "farthest " + far);
  // Straight at the ship from anywhere: turn to it and walk.
  for (let i = 0; i < 60 * 40 && !S.canBoard(); i += 1) {
    const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), to = s.position.clone().sub(cam.position).normalize();
    const ahead = to.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
    S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, ahead < 0 ? 3 : -3 * to.dot(right), 0); S.footView(cam);
  }
  assert.equal(S.canBoard(), true, "never got back to the ship");
  assert.equal(S.board(), true); assert.equal(S.onFoot(), false); assert.equal(S.footView(cam), false); assert.equal(S.footReady(), true);
  // The ship still lifts off, and a ship moved away takes the pilot with it.
  S.stepOut(); s.position.addScaledVector(shipWay, 60); S.update(1 / 60, s.position.clone());
  assert.equal(S.onFoot(), false); assert.equal(S.current().landed, false); assert.equal(S.footReady(), false);
  s.position.addScaledVector(shipWay, -60);
  flyToPad(w, 31); for (let i = 0; i < 400; i += 1) S.update(1 / 60, s.position.clone());
  assert.equal(S.stepOut(), true);
  w.enter({ x: -10, y: 12 });
  assert.equal(S.onFoot(), false, "the walk goes on in another sector");
});

// The real button of mini-sim.js: one press is one step out or in, on the pad and on the keyboard; it is not a shot.
test("A and Enter leave the ship and board it, once per press, and only when nothing else is open", () => {
  const w = page(), { S } = landed(w), main = read("mini-sim.js");
  const from = main.indexOf("const foot={button:null"), to = main.indexOf("let calicoHelmNote", from), shot = main.indexOf("function pilotShot()"), shotEnd = main.indexOf("window.BCMiniSimPilotShot", shot);
  assert.ok(from > 0 && to > from && shot > 0 && shotEnd > shot);
  const a = { pressed: false }, keys = [], shots = [];
  Object.assign(w, { a, shots, navigator: { getGamepads: () => [{ buttons: [a] }] }, addEventListener: (type, f) => { if (type === "keydown") keys.push(f); } });
  const plain = w.document.createElement;
  w.document.createElement = () => ({ dataset: {}, style: {}, addEventListener(t, f) { this[t] = f; }, blur() {} });
  vm.runInContext(`var running = true, settings = { open: false }, tactics = { active: false }, transitionBusy = false, externalPause = false, hold = null, tow = {}, pad = { index: 0 }, pilotShotCd = 0;
    ship.angularVelocity = new THREE.Vector3();
    (() => { const holdHasFlight = () => hold, root = { append() {}, classList: { contains: () => false } }, shipBolt = () => shots.push(1);
      ${main.slice(from, to)}
      ${main.slice(shot, shotEnd)}
      window.frameFoot = footButton; window.footBtn = foot; window.shoot = pilotShot; })();`, w);
  const press = () => { a.pressed = true; for (let i = 0; i < 20; i += 1) w.frameFoot(); a.pressed = false; w.frameFoot(); };
  w.frameFoot();
  assert.equal(w.footBtn.button.hidden, false); assert.match(w.footBtn.button.textContent, /ВЫЙТИ ИЗ КОРАБЛЯ/);
  press(); assert.equal(S.onFoot(), true, "A held for 20 frames went out and in again");
  assert.match(w.footBtn.button.textContent, /СЕСТЬ В КОРАБЛЬ/);
  w.shoot(); assert.equal(shots.length, 0, "the pilot on foot fires the ship's gun");
  press(); assert.equal(S.onFoot(), false);
  w.shoot(); assert.equal(shots.length, 0);
  const enter = () => { let used = 0; keys.forEach((f) => f({ code: "Enter", preventDefault() { used += 1; }, stopImmediatePropagation() {} })); return used; };
  assert.equal(enter(), 1); assert.equal(S.onFoot(), true);
  w.settings.open = true; assert.equal(enter(), 0, "Enter is taken from the settings"); w.frameFoot(); assert.equal(w.footBtn.button.hidden, true);
  w.settings.open = false; w.frameFoot(); w.footBtn.button.click(); assert.equal(S.onFoot(), false);
  w.document.createElement = plain;
  w.enter({ x: -10, y: 12 }); w.frameFoot();
  assert.equal(w.footBtn.button.hidden, true); w.shoot(); assert.equal(shots.length, 1, "the gun is dead in open space");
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

test("the map distinguishes the playable Sirius lessons from the planned story before jumping", () => {
  const core = page().BCMSageMapCore;
  assert.match(core.sectorTitle(-39, 34), /Сириус.*открыты три урока/);
  assert.equal(core.planetForSector(-39, 34), null);
  assert.doesNotMatch(core.sectorTitle(-39, 31), /ещё строится|открыты три урока/);
  const school = core.storyAt(-39,34).locations;
  assert.equal(school.find(s=>s.id==="sirius-school").status,"implemented");
  assert.equal(school.find(s=>s.id==="sirius-study").status,"planned");
  assert.match(warp, /id:"sirius-route"[^}]+площадку с фонариками[^}]+фиолетовую арку[^}]+status:"implemented"/);
  assert.doesNotMatch(warp, /школа ещё не готова/);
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

test("on foot: the children's shining buttons are a timed game that is won by walking, and is kept", () => {
  const saved = {}, w = page(saved), { S, cam } = landed(w), T = w.THREE;
  const hoops = []; w.runtime.scene.traverse((n) => { if (n.name === "sector-school-plate") hoops.push(n); });
  const sign = w.runtime.scene.getObjectByName("sector-school-plate-sign");
  assert.equal(sign.visible, false);
  let released = false;
  sign.material.map.addEventListener("dispose", () => { released = true; });
  assert.equal(hoops.length, 3); assert.ok(hoops.every((h) => !h.visible), "the circles shine for a ship in flight");
  S.stepOut();
  assert.ok(hoops.every((h) => h.visible)); assert.equal(S.current().plates.next, 0);
  const walkTo = (h, want = {}, seconds = 30) => {
    const step = S.current().plates.step;
    for (let i = 0; i < 60 * seconds; i += 1) {
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), to = h.position.clone().sub(cam.position).normalize();
      const ahead = to.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
      S.walk(1 / 60, { ahead: 1, side: 0, jump: false, ...want }, ahead < 0 ? 4 : -5 * to.dot(right), 0); S.footView(cam);
      if (S.current().plates.step !== step || S.current().plates.next < 0) return true;
    }
    return false;
  };
  S.footView(cam);
  assert.equal(S.plateGuide(), null, "no HUD on leaving the ship far from the game");
  assert.equal(sign.visible, true);
  const local = sign.position.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
  assert.ok(local.x < 0 && local.z < 0, "sign is to the left ahead of the pilot");
  // A dark button does nothing.
  const before = S.current().plates;
  walkTo(hoops[2], {}, 0.1); assert.equal(S.current().plates.step, before.step);
  let last = -1;
  for (let i = 0; i < 9; i += 1) {
    const { next } = S.current().plates;
    assert.notEqual(next, last, "the same button shines twice in a row"); last = next;
    assert.deepEqual(hoops.map((h) => h.children[1].visible), hoops.map((h, k) => k === next));
    assert.ok(walkTo(hoops[next]), "button " + i + " cannot be reached on foot");
    assert.equal(sign.visible, false);
    const guide = S.plateGuide();
    assert.equal(guide.step, i + 1);
    assert.equal(guide.total, 9);
    if (i < 8) {
      const nextWay = hoops[S.current().plates.next].position.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
      assert.ok(Math.abs(guide.angle - Math.atan2(nextWay.x, -nextWay.z)) < 0.001);
      assert.ok(guide.metres > 0);
    } else assert.equal(guide.finished, true);
  }
  assert.match(w.status.textContent, /ВСЕ ОГОНЬКИ ПОЙМАНЫ/);
  const won = S.current().plates;
  assert.equal(won.wins, 1); assert.ok(won.best > 3 && won.best < 60, "the time is " + won.best);
  assert.deepEqual(JSON.parse(saved.bcm_sirius_plates_v1), { wins: 1, best: won.best });
  // It is set out again after a rest, and again when left in the middle.
  for (let i = 0; i < 60 * 5; i += 1) S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0);
  assert.ok(S.current().plates.next >= 0, "one game only");
  if (!S.current().plates.step) assert.ok(walkTo(hoops[S.current().plates.next]));
  assert.ok(S.current().plates.step > 0);
  for (let i = 0; i < 60 * 45; i += 1) S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, 0, 0);
  assert.ok(S.current().plates.step <= 1, "an abandoned game goes on");
  // In the ship the circles are gone, and a new visit remembers the win.
  S.board(true); S.update(1 / 60, w.ship.position.clone());
  assert.ok(hoops.every((h) => !h.visible));
  w.enter({ x: -39, y: 34 }); assert.equal(S.current().plates.wins, 1); assert.equal(S.current().plates.best, won.best);
  assert.ok(released, "the sign releases its canvas texture on leaving");
});

test("on foot: fences, trees and lamps of the yard are solid, low things are jumped on, the buttons stay free", async () => {
  const w = page(); withModels(w);
  const { S, planet, cam } = landed(w), T = w.THREE;
  await schoolYard(w);
  S.stepOut(); S.footView(cam);
  const bodies = S.footBodies(), of = (name) => bodies.filter((b) => b.model.includes(name));
  assert.equal(of("wood_fence").length, 4); assert.equal(of("lamp_post").length, 2); assert.equal(of("tree_teal").length, 6, "the tree of the sky island blocks the ground, or a tree has no trunk");
  assert.equal(of("floor_button").length + of("floating_grass").length, 0, "a button or a sky island blocks the way");
  for (const b of bodies) assert.ok(b.x1 - b.x0 < 7 && b.z1 - b.z0 < 7 && b.top > 0.4, b.model);
  const p = new T.Vector3(), aim = new T.Vector3();
  const at = (b) => p.copy(cam.position).sub(planet).setLength(74).add(planet).applyMatrix4(b.back);
  const inside = (b) => { at(b); return p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1; };
  const feetHigh = () => cam.position.distanceTo(planet) - 74 - 1.7;
  const toward = (b, want, seconds, each) => {
    for (let i = 0; i < 60 * seconds; i += 1) {
      aim.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2).applyMatrix4(b.place).sub(cam.position).normalize();
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), ahead = aim.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
      S.walk(1 / 60, { ahead: 1, side: 0, jump: false, ...want }, ahead < 0 ? 4 : -5 * aim.dot(right), 0); S.footView(cam);
      assert.ok([cam.position.x, cam.position.y, cam.position.z].every(Number.isFinite));
      each?.();
    }
  };
  const tall = bodies.filter((b) => b.top === Infinity), low = bodies.filter((b) => b.top !== Infinity);
  let met = 0;
  for (const b of tall) for (const jump of [false, true]) {
    toward(b, { jump }, 14, () => { for (const t of tall) assert.ok(!inside(t), "through " + t.model); });
    at(b); if (p.x > b.x0 - 1 && p.x < b.x1 + 1 && p.z > b.z0 - 1 && p.z < b.z1 + 1) met += 1;
  }
  assert.ok(met >= tall.length, "the pilot reached only " + met + " of " + tall.length * 2);
  // A low thing stops a walk; a jump puts the pilot on top of it, walking off brings the feet back to the ground.
  assert.ok(low.length, "nothing to jump on");
  const b = low[0];
  toward(b, {}, 20, () => assert.ok(!inside(b), "walked through " + b.model));
  const idle = (seconds) => { for (let i = 0; i < 60 * seconds; i += 1) { S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0); S.footView(cam); } };
  // One jump at its side, the button let go in the air, the stick let go over the lid.
  toward(b, {}, 3);
  toward(b, { jump: true }, 0.1);
  for (let i = 0; i < 60 && !inside(b); i += 1) toward(b, {}, 1 / 60);
  idle(2);
  const top = feetHigh();
  assert.ok(Math.abs(top - b.top) < 0.05, "stands at " + top + " on a thing " + b.top + " high");
  for (let i = 0; i < 180; i += 1) { S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, 0, 0); S.footView(cam); }
  assert.ok(Math.abs(feetHigh()) < 0.05, "still in the air: " + feetHigh());
});

test("on foot: the bridge the children built is walked up, over and down, and its rails hold", async () => {
  const w = page({ bcm_sirius_rings_v1: JSON.stringify({ laps: 2, best: 20 }) }); withModels(w);
  const { S, planet, cam } = landed(w), T = w.THREE;
  await schoolYard(w);
  const parts = () => S.footBodies().filter((b) => b.model.includes("wood_bridge"));
  for (let i = 0; i < 200 && !parts().length; i += 1) await new Promise((r) => setTimeout(r, 25));
  const deck = parts().find((b) => b.deck), rails = parts().filter((b) => !b.deck);
  assert.ok(deck, "the bridge has no floor"); assert.equal(rails.length, 2);
  assert.ok(deck.x1 - deck.x0 > 6 && deck.z1 - deck.z0 > 1.8, "the way over the bridge is " + (deck.z1 - deck.z0) + " m wide");
  S.stepOut(); S.footView(cam);
  const p = new T.Vector3(), aim = new T.Vector3();
  const at = () => p.copy(cam.position).sub(planet).setLength(74).add(planet).applyMatrix4(deck.back);
  const high = () => cam.position.distanceTo(planet) - 74 - 1.7;
  const track = [];
  // Turns on the spot first, then walks.
  const step = (x, z, want = {}) => {
    aim.set(x, 0, z).applyMatrix4(deck.place).sub(cam.position);
    aim.projectOnPlane(cam.position.clone().sub(planet).normalize()).normalize();
    const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), ahead = aim.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
    S.walk(1 / 60, { ahead: ahead < 0.8 ? 0 : 1, side: 0, jump: false, ...want }, ahead < 0 ? 4 : -5 * aim.dot(right), 0); S.footView(cam);
    at(); track.push({ x: p.x, z: p.z, h: high() });
  };
  const walkTo = (x, z, want, seconds = 12) => {
    for (let i = 0; i < 60 * seconds; i += 1) { step(x, z, want); if (Math.hypot(p.x - x, p.z - z) < 0.4) return true; }
    return false;
  };
  // The pilot stands before the end nearer to the ship.
  at(); const near = Math.sign(p.x), mid = (deck.z0 + deck.z1) / 2, end = deck.x1 + 1.2;
  assert.ok(walkTo(near * end, mid), "cannot come to the bridge");
  for (const to of [-near, near]) {
    track.length = 0;
    assert.ok(walkTo(to * end, mid), "cannot walk over the bridge");
    const top = Math.max(...track.map((q) => q.h));
    assert.ok(top > 0.5 && top < 1.2, "the top of the bridge is " + top);
    const place = track.find((q) => Math.abs(q.x) < 0.1);
    assert.ok(place && Math.abs(place.h - top) < 0.1, "the highest place is not the middle");
    for (let i = 1; i < track.length; i += 1) assert.ok(Math.abs(track[i].h - track[i - 1].h) < 0.12, "a jerk of " + (track[i].h - track[i - 1].h) + " at " + track[i].x);
    assert.ok(Math.abs(high()) < 0.05, "still over the ground after the bridge");
  }
  // The feet stand on the planks that are drawn, not over or in them.
  const mesh = w.runtime.scene.getObjectByName("sector-space").children.filter((o) => o.name === "sector-school-growth");
  mesh.forEach((m) => m.updateMatrixWorld(true));
  assert.ok(walkTo(0, mid));
  for (let i = 0; i < 60; i += 1) { S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0); } S.footView(cam);
  const down = planet.clone().sub(cam.position).normalize(), hit = new T.Raycaster(cam.position.clone(), down, 0, 5).intersectObjects(mesh)[0];
  assert.ok(hit && Math.abs(hit.distance - 1.7) < 0.08, "the planks are " + hit?.distance + " m under the eye");
  // The rails hold from the inside, with a jump too, and from the outside.
  for (const sign of [-1, 1]) for (const jump of [false, true]) {
    assert.ok(walkTo(0, mid));
    for (let i = 0; i < 120; i += 1) { step(0, sign * 9, { jump }); assert.ok(p.z > deck.z0 && p.z < deck.z1, "through the rail at " + p.z); }
  }
  assert.ok(walkTo(near * end, mid)); assert.ok(walkTo(near * end, 2.6)); assert.ok(walkTo(0, 2.6));
  for (let i = 0; i < 180; i += 1) { step(0, mid); assert.ok(p.z > deck.z1, "through the rail from outside"); }
});

// BUG-085: on the CI frame the landed ship hung over the pad with nothing under it.
test("the landed ship stands on legs that reach from its own hull to the pad, and takes them back after lift-off", () => {
  const w = page(), T = w.THREE, S = w.BCMSectorSpace, s = w.ship;
  w.enter({ x: -39, y: 34 });
  const rig = new T.Group(), hull = new T.Mesh(new T.BoxGeometry(8, 1, 10), new T.MeshStandardMaterial());
  hull.position.set(0, -0.4, 3); rig.add(hull); s.visual = rig; w.runtime.scene.add(rig);
  const place = () => { rig.position.copy(s.position); rig.quaternion.copy(s.quaternion); const d = S.landingDip(); if (d) rig.position.addScaledVector(new T.Vector3(d.x, d.y, d.z), d.hull); rig.updateMatrixWorld(true); };
  place();
  const { site } = flyToPad(w, 31), up = new T.Vector3(0, 1, 0).applyQuaternion(site.quaternion);
  const height = (p) => p.clone().sub(site.position).dot(up);
  let dipped = 0;
  for (let i = 0; i < 60 * 6; i += 1) {
    S.update(1 / 60, s.position.clone()); place();
    if (i < 90) continue;
    const gear = rig.getObjectByName("sector-landing-gear");
    assert.equal(gear.children.length, 12, "four legs of three parts");
    if (S.landingDip()) dipped += 1;
    for (let n = 0; n < 12; n += 3) {
      const foot = new T.Box3().setFromObject(gear.children[n + 2]), sole = height(foot.getCenter(new T.Vector3())) - 0.06;
      assert.ok(Math.abs(sole - 0.25) < 0.05, "a foot is " + (sole - 0.25) + " m off the pad");
      const top = gear.children[n].position.y + gear.children[n].scale.y / 2;
      assert.ok(top > -0.9 && top < 0.1, "a leg does not reach the hull: " + top);
    }
  }
  assert.ok(dipped > 5, "the feet were never watched while the hull dips");
  // On foot the light stands over the ship, not round it, and comes back round the pad.
  const beam = w.runtime.scene.getObjectByName("sector-landing-beam"), foot = () => height(beam.getWorldPosition(new T.Vector3())) - 45;
  assert.equal(S.stepOut(), true);
  w.runtime.scene.updateMatrixWorld(true);
  const near = beam.getWorldPosition(new T.Vector3()).sub(s.position);
  assert.ok(near.addScaledVector(up, -near.dot(up)).length() < 0.01, "the light does not stand over the ship");
  assert.ok(foot() > height(s.position) + 1, "the light still covers the ship");
  assert.equal(S.board(), true);
  assert.ok(Math.abs(foot()) < 0.01 && beam.scale.x === 1);
  for (let i = 0; i < 60 * 4; i += 1) { const before = s.position.clone(); s.velocity.copy(up).multiplyScalar(15); s.position.addScaledVector(s.velocity, 1 / 60); S.update(1 / 60, before); place(); }
  assert.equal(S.current().landed, false);
  assert.equal(rig.getObjectByName("sector-landing-gear"), undefined, "the legs still hang under a flying ship");
});

// BUG-108: the eye of every ship stopped 3 m over the pad, and the belly of a big one was metres under the ground.
function hullOf(w, belly, long) {
  const T = w.THREE, rig = new T.Group(), hull = new T.Mesh(new T.BoxGeometry(long * 0.6, 4, long), new T.MeshStandardMaterial());
  hull.position.set(0, 2 - belly, long * 0.4); rig.add(hull);
  // A turned box, as in the real models: its outline hangs lower than the part itself.
  const ball = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshStandardMaterial());
  ball.position.set(0, 1 - belly, 0); ball.rotation.set(0.7, 0, 0.7); rig.add(ball);
  w.runtime.scene.add(rig);
  return rig;
}
function watchHull(w, rig) {
  const T = w.THREE, s = w.ship, site = w.runtime.scene.getObjectByName("sector-landing-site"), up = new T.Vector3(0, 1, 0).applyQuaternion(site.quaternion);
  const height = (p) => p.clone().sub(site.position).dot(up);
  const place = () => { rig.position.copy(s.position); rig.quaternion.copy(s.quaternion); rig.updateMatrixWorld(true); };
  return { up, height, place, belly: () => { place(); let low = Infinity; const v = new T.Vector3();
    rig.children.filter((o) => o.isMesh).forEach((o) => { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 1) low = Math.min(low, height(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld))); }); return low - 0.25; } };
}

test("a big ship lands with its belly over the pad, on legs, the pilot walks out under it, and it lifts off", () => {
  for (const [belly, long] of [[0.9, 6], [6.8, 24], [11.8, 40], [27, 90]]) {
    const w = page(), S = w.BCMSectorSpace, s = w.ship;
    w.enter({ x: -39, y: 34 });
    const rig = hullOf(w, belly, long), see = watchHull(w, rig);
    s.visual = rig; see.place();
    const { hits } = flyToPad(w, 31);
    assert.equal(S.current().landed, true, "never landed: belly " + belly);
    assert.deepEqual(hits, [], "the landing damaged the ship: belly " + belly);
    for (let i = 0; i < 60 * 8; i += 1) { see.place(); S.update(1 / 60, s.position.clone()); }
    assert.ok(see.belly() > 0.5 && see.belly() < 2.6, "belly " + belly + " is " + see.belly() + " m over the pad");
    assert.ok(rig.getObjectByName("sector-landing-gear").children.length >= 6, "no legs: belly " + belly);
    const parked = s.position.clone();
    assert.equal(S.stepOut(), true, "no way out: belly " + belly);
    for (let i = 0; i < 120; i += 1) { S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, 0, 0); S.update(1 / 60, s.position.clone()); }
    assert.ok(S.footView(w.runtime.camera) && see.height(w.runtime.camera.position) < 2.5, "the pilot is not on the ground");
    assert.equal(S.board(true), true);
    assert.ok(s.position.distanceTo(parked) < 0.01, "the parked ship moved");
    for (let i = 0; i < 120; i += 1) {
      const before = s.position.clone();
      s.velocity.addScaledVector(see.up, 18 / 30); s.position.addScaledVector(s.velocity, 1 / 30);
      see.place(); S.update(1 / 30, before);
    }
    assert.equal(S.current().landed, false, "cannot leave: belly " + belly);
    assert.ok(see.height(s.position) > see.height(parked) + 20);
  }
});

test("a ship that touches low is pushed up on its legs without a jump, also when its model comes after the landing", () => {
  for (const late of [false, true]) {
    const w = page(), S = w.BCMSectorSpace, s = w.ship;
    w.enter({ x: -39, y: 34 });
    const rig = hullOf(w, 11.8, 40), see = watchHull(w, rig);
    if (!late) s.visual = rig;
    const step = (dt) => { const before = s.position.clone(); s.position.addScaledVector(s.velocity, dt); see.place(); S.update(dt, before); return s.position.distanceTo(before); };
    if (late) flyToPad(w, 31);
    else {
      // From the side, under the height at which this hull stands.
      s.position.copy(w.runtime.scene.getObjectByName("sector-landing-site").position).addScaledVector(see.up, 6);
      s.velocity.copy(see.up).multiplyScalar(-2);
      for (let i = 0; i < 400 && !S.current().landed; i += 1) step(1 / 60);
    }
    assert.equal(S.current().landed, true);
    assert.ok(Math.abs(see.height(s.position) - 3) < 0.2, "not a low touch: " + see.height(s.position));
    s.visual = rig;
    let most = 0;
    for (let i = 0; i < 60 * 8; i += 1) most = Math.max(most, step(1 / 60));
    assert.ok(see.belly() > 0.5 && see.belly() < 2.6, "the belly is " + see.belly() + " m over the pad");
    assert.ok(most < 0.3, "the ship jumped by " + most + " m in a frame");
    assert.equal(S.current().landed, true);
    assert.equal(S.footReady(), true);
  }
});

// TALE-008: the owner's tale has a guide, wardrobes, keys and a room that dissolves.
test("on foot: the first lesson in the school is entered by the arch, won by memory, and the room melts into the yard", async () => {
  const saved = {}, w = page(saved); withModels(w);
  const { S, s, site, planet, cam, go } = landed(w), T = w.THREE, scene = w.runtime.scene;
  await schoolYard(w);
  const arch = scene.getObjectByName("sector-school-door"), room = scene.getObjectByName("sector-school-hall"), walls = scene.getObjectByName("sector-school-hall-walls");
  const key = scene.getObjectByName("sector-school-key"), boxes = []; room.traverse((n) => { if (n.name === "sector-school-wardrobe") boxes.push(n); });
  assert.equal(boxes.length, 6); assert.equal(room.visible, false, "the room is drawn for a ship in flight");
  S.stepOut(); S.footView(cam);
  const lesson = () => S.current().lesson, at = new T.Vector3();
  // Turns to a point and walks there until done() or the time is over.
  const walkTo = (target, done, seconds = 40) => {
    for (let i = 0; i < 60 * seconds; i += 1) {
      if (done()) return true;
      at.copy(target).sub(cam.position).projectOnPlane(cam.position.clone().sub(planet).normalize());
      if (at.length() < 0.2) return done();
      at.normalize();
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), ahead = at.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
      S.update(1 / 60, s.position.clone());
      S.walk(1 / 60, { ahead: ahead < 0.7 ? 0 : 1, side: 0, jump: false }, ahead < 0 ? 4 : -5 * at.dot(right), 0); S.footView(cam);
    }
    return done();
  };
  const place = (o, x = 0, y = 0, z = 0) => { scene.updateMatrixWorld(true); return o.localToWorld(new T.Vector3(x, y, z)); };
  // Round the pedestal, which stands before the arch, and in.
  const enter = () => { const side = place(arch, 5, 0, 1); return walkTo(side, () => cam.position.distanceTo(side) < 3) && walkTo(place(arch), () => lesson().inside); };
  assert.ok(enter(), "the arch cannot be reached on foot");
  assert.equal(room.visible, true); assert.equal(S.canBoard(), false);
  assert.deepEqual([...lesson().signs.map((b) => b.kind)].sort(), [0, 1, 2, 3, 4, 5]); assert.ok(lesson().signs.every((b) => b.shown));
  // The first look: a wall behind everything, wardrobes in the picture, upright, their doors towards the pilot.
  const middle = place(room, 0, 74, 0);
  cam.updateMatrixWorld(true); scene.updateMatrixWorld(true);
  const seen = boxes.map((b) => b.localToWorld(new T.Vector3(0, 1.5, 0.5))).map((p) => p.project(cam)).filter((p) => p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1);
  assert.ok(seen.length >= 2, "only " + seen.length + " wardrobes in the first picture");
  for (const b of boxes) {
    const foot = place(b), front = place(b, 0, 0, 1).sub(foot), up = place(b, 0, 1, 0).sub(foot);
    assert.ok(front.dot(middle.clone().sub(foot).normalize()) > 0.95, "a wardrobe stands with its back to the room");
    assert.ok(up.dot(foot.clone().sub(planet).normalize()) > 0.999); assert.ok(Math.abs(foot.distanceTo(planet) - 74) < 0.01);
  }
  for (let i = 0; i < 24; i += 1) for (const tilt of [0, 0.7]) {
    const dir = new T.Vector3(Math.sin(i / 24 * 6.283), tilt, Math.cos(i / 24 * 6.283)).normalize().applyQuaternion(room.quaternion);
    assert.ok(new T.Raycaster(cam.position.clone(), dir, 0, 30).intersectObject(walls).length, "a hole in the wall at " + i);
  }
  // The walls hold.
  for (let k = 0; k < 6; k += 1) for (const p of go(3, { ahead: 1, side: 0.3 }, 0.8)) if (lesson().inside) assert.ok(p.distanceTo(middle) < 9, "through the wall: " + p.distanceTo(middle));
  if (!lesson().inside) { go(1, { ahead: 1 }); assert.ok(enter()); }
  const spot = (i) => place(boxes[i], 0, 0, 2.1), take = () => walkTo(middle, () => lesson().hold >= 0);
  if (lesson().hold < 0) assert.ok(take(), "the light cannot be taken");
  assert.equal(key.visible, true); assert.ok(lesson().signs.every((b) => !b.shown), "the signs stay: nothing to remember");
  cam.updateMatrixWorld(true);
  const hand = key.position.clone().project(cam);
  assert.ok(Math.abs(hand.x) < 0.9 && Math.abs(hand.y) < 0.9 && hand.z < 1, "the key is outside the picture");
  // The way to a wardrobe goes through the middle, never past another one.
  const bring = (i) => { walkTo(middle, () => cam.position.distanceTo(middle) < 2.2, 10); return walkTo(spot(i), () => lesson().hold < 0, 12); };
  // The walk along the walls may have opened a wardrobe by luck.
  const had = lesson().got, wrong = lesson().signs.findIndex((b) => !b.open && b.kind !== lesson().hold);
  assert.ok(bring(wrong)); assert.equal(lesson().got, had); assert.ok(lesson().signs.every((b) => b.shown !== b.open), "the signs do not come back after a mistake");
  for (let n = had + 1; n <= 4; n += 1) {
    assert.ok(take()); const hold = lesson().hold;
    assert.ok(bring(lesson().signs.findIndex((b) => b.kind === hold)), "key " + n);
    if (n < 4) { assert.equal(lesson().got, n); assert.equal(lesson().signs.filter((b) => b.open).length, n); }
  }
  // The room dissolves round the pilot, who stands in the arch and looks at the ship.
  assert.equal(lesson().inside, false); assert.equal(lesson().done, 1); assert.match(w.status.textContent, /КОМНАТА РАСТВОРЯЕТСЯ/);
  assert.deepEqual(JSON.parse(saved.bcm_sirius_lesson_v1), { done: 1 });
  S.footView(cam); assert.equal(room.visible, true);
  assert.ok(place(walls).distanceTo(cam.position) < 3, "the walls that melt are elsewhere");
  assert.ok(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).dot(site.position.clone().sub(cam.position).normalize()) > 0.8, "the pilot does not look at the ship");
  go(1); const half = walls.material.opacity; assert.ok(half > 0.3 && half < 0.9, "the walls do not fade: " + half);
  go(3); assert.equal(room.visible, false); assert.equal(lesson().inside, false, "the arch takes the pilot in again at once");
  // It is played again, left by the circle, and a pilot taken into the ship leaves no room behind.
  go(1.5, { ahead: 1 });
  assert.ok(enter(), "one lesson only"); assert.equal(lesson().got, 0); assert.equal(walls.material.opacity, 1);
  assert.ok(walkTo(place(room, 0, 74 * Math.cos(6.3 / 74), 74 * Math.sin(6.3 / 74)), () => !lesson().inside), "no way out");
  assert.equal(room.visible && lesson().melt <= 0, false);
  go(1.5, { ahead: 1 }); assert.ok(enter());
  S.board(true); S.update(1 / 60, s.position.clone()); assert.equal(room.visible, false);
  w.enter({ x: -39, y: 34 }); assert.equal(S.current().lesson.done, 1);
});

// TALE-008, the second lesson: the light flies round the wardrobes, the pilot walks after it from memory.
test("on foot: the second lesson shows a way by the light, wants it in the same order, grows, and is kept", async () => {
  const saved = { bcm_sirius_lesson_v1: JSON.stringify({ done: 1 }) }, w = page(saved); withModels(w);
  for (const f of ["planet-ids.js", "planet-phases.js"]) vm.runInContext(read(f), w, { filename: f });
  w.BCMPlanetPhases.visit("sirius");
  const { S, s, planet, cam } = landed(w), T = w.THREE, scene = w.runtime.scene;
  await schoolYard(w);
  const arch = scene.getObjectByName("sector-school-door"), room = scene.getObjectByName("sector-school-hall"), light = scene.getObjectByName("sector-school-key-light");
  const boxes = []; room.traverse((n) => { if (n.name === "sector-school-wardrobe") boxes.push(n); });
  assert.ok(scene.getObjectByName("sector-school-lamps"), "the lamps of the first lesson are gone");
  assert.equal(scene.getObjectByName("sector-school-buds"), undefined, "the prize stands before the lesson");
  S.stepOut(); S.footView(cam);
  const lesson = () => S.current().lesson, at = new T.Vector3(), still = { ahead: 0, side: 0, jump: false };
  const step = (want, turn) => { S.update(1 / 60, s.position.clone()); S.walk(1 / 60, want, turn, 0); S.footView(cam); };
  const walkTo = (target, done, seconds = 40) => {
    for (let i = 0; i < 60 * seconds && !done(); i += 1) {
      at.copy(target).sub(cam.position).projectOnPlane(cam.position.clone().sub(planet).normalize());
      if (at.length() < 0.2) break;
      at.normalize();
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), ahead = at.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
      step({ ahead: ahead < 0.7 ? 0 : 1, side: 0, jump: false }, ahead < 0 ? 4 : -5 * at.dot(right));
    }
    return done();
  };
  const place = (o, x = 0, y = 0, z = 0) => { scene.updateMatrixWorld(true); return o.localToWorld(new T.Vector3(x, y, z)); };
  const enter = () => { const side = place(arch, 5, 0, 1); return walkTo(side, () => cam.position.distanceTo(side) < 3) && walkTo(place(arch), () => lesson().inside); };
  assert.ok(enter());
  const middle = place(room, 0, 74, 0), spot = (i) => place(boxes[i], 0, 0, 2.1);
  assert.equal(lesson().tour.path.length, 3); assert.equal(lesson().need, 3); assert.equal(light.visible, true);
  assert.ok(lesson().signs.every((b) => b.shown), "the signs are out: the way cannot be kept as a row of signs");
  // Before the light is met the wardrobes ask for nothing. The first of the row: the way to it does not cross the middle.
  walkTo(spot(0), () => false, 8); assert.equal(lesson().tour.step, -1); assert.equal(lesson().tour.flying, false);
  // Watches the light from the middle. Gives the wardrobes it stopped over, by where it really was.
  const watch = () => {
    assert.ok(walkTo(middle, () => lesson().tour.flying), "the light does not fly");
    const seen = []; let last = place(light);
    for (let i = 0; i < 60 * 20 && lesson().tour.flying; i += 1) {
      step(still, 0);
      if (!lesson().tour.flying) break;
      const now = place(light), near = boxes.findIndex((b) => now.distanceTo(place(b, 0, 3.5, 0)) < 0.4);
      assert.ok(now.distanceTo(last) < 0.6, "the light jumps " + now.distanceTo(last)); last = now;
      assert.ok(now.distanceTo(cam.position) > 0.3, "the light flies through the eye");
      if (near >= 0 && seen[seen.length - 1] !== near) seen.push(near);
    }
    assert.equal(lesson().tour.step, 0); assert.equal(light.visible, false);
    return seen;
  };
  const bring = (i) => { const was = JSON.stringify(lesson()); walkTo(middle, () => cam.position.distanceTo(middle) < 2.2, 10); return walkTo(spot(i), () => JSON.stringify(lesson()) !== was, 12); };
  let way = watch();
  assert.deepEqual(way, [...lesson().tour.path]); assert.equal(new Set(way).size, 3);
  // A mistake after a right one: everything closes and the same way is shown again.
  assert.ok(bring(way[0])); assert.equal(lesson().tour.step, 1); assert.equal(lesson().signs[way[0]].open, true);
  assert.ok(bring(way[2])); assert.equal(lesson().tour.step, -1); assert.ok(lesson().signs.every((b) => !b.open && b.shown)); assert.equal(light.visible, true);
  assert.deepEqual(watch(), way);
  for (let round = 1; round <= 3; round += 1) {
    if (round > 1) way = watch();
    assert.equal(way.length, round + 2);
    way.forEach((i, k) => { assert.ok(bring(i), "round " + round + ", wardrobe " + k); if (k < way.length - 1) assert.equal(lesson().tour.step, k + 1); });
    if (round < 3) assert.equal(lesson().got, round);
  }
  assert.equal(lesson().inside, false); assert.equal(lesson().done, 2); assert.deepEqual(JSON.parse(saved.bcm_sirius_lesson_v1), { done: 2 });
  assert.equal(w.BCMPlanetPhases.read("sirius").phase, 3, "the map does not hear of the lesson");
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(scene.getObjectByName("sector-school-buds"), "no flowers by the arch");
  // The third time it is another lesson.
  for (let i = 0; i < 240; i += 1) step({ ahead: 1, side: 0, jump: false }, 0);
  assert.ok(enter()); assert.equal(lesson().tour, null); assert.ok(lesson().echo); assert.equal(lesson().need, 3);
});

test("on foot: a pilot who followed the light and stands at a wardrobe when it ends is not judged for it", async () => {
  const w = page({ bcm_sirius_lesson_v1: JSON.stringify({ done: 1 }) }); withModels(w);
  const { S, s, planet, cam } = landed(w), T = w.THREE, scene = w.runtime.scene;
  await schoolYard(w);
  const arch = scene.getObjectByName("sector-school-door"), room = scene.getObjectByName("sector-school-hall"), boxes = [];
  room.traverse((n) => { if (n.name === "sector-school-wardrobe") boxes.push(n); });
  S.stepOut(); S.footView(cam);
  const lesson = () => S.current().lesson, at = new T.Vector3();
  const place = (o, x = 0, y = 0, z = 0) => { scene.updateMatrixWorld(true); return o.localToWorld(new T.Vector3(x, y, z)); };
  const walkTo = (target, done, seconds) => {
    for (let i = 0; i < 60 * seconds && !done(); i += 1) {
      at.copy(target).sub(cam.position).projectOnPlane(cam.position.clone().sub(planet).normalize());
      const near = at.length() < 0.2; at.normalize();
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), ahead = at.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
      S.update(1 / 60, s.position.clone()); S.walk(1 / 60, { ahead: near || ahead < 0.7 ? 0 : 1, side: 0, jump: false }, near ? 0 : ahead < 0 ? 4 : -5 * at.dot(right), 0); S.footView(cam);
    }
    return done();
  };
  const side = place(arch, 5, 0, 1); walkTo(side, () => cam.position.distanceTo(side) < 3, 40); assert.ok(walkTo(place(arch), () => lesson().inside, 40));
  const middle = place(room, 0, 74, 0), path = [...lesson().tour.path];
  assert.ok(walkTo(middle, () => lesson().tour.flying, 10));
  const last = place(boxes[path[2]], 0, 0, 2.1);
  assert.ok(walkTo(last, () => !lesson().tour.flying, 20)); walkTo(last, () => false, 1);
  assert.equal(lesson().tour.step, 0, "judged for standing still");
  walkTo(middle, () => cam.position.distanceTo(middle) < 2.2, 10);
  assert.ok(walkTo(place(boxes[path[0]], 0, 0, 2.1), () => lesson().tour.step === 1, 12));
});

// TALE-008, the third lesson: a wardrobe turns its own doors and the doors of its neighbours; all six have to stand open.
test("on foot: the third lesson turns the doors of neighbours, can always be solved, and is kept", async () => {
  const saved = { bcm_sirius_lesson_v1: JSON.stringify({ done: 2 }) }, w = page(saved); withModels(w);
  const { S, s, planet, cam } = landed(w), T = w.THREE, scene = w.runtime.scene;
  await schoolYard(w);
  const arch = scene.getObjectByName("sector-school-door"), room = scene.getObjectByName("sector-school-hall"), boxes = [];
  room.traverse((n) => { if (n.name === "sector-school-wardrobe") boxes.push(n); });
  assert.ok(scene.getObjectByName("sector-school-buds")); assert.equal(scene.getObjectByName("sector-school-island"), undefined, "the prize stands before the lesson");
  S.stepOut(); S.footView(cam);
  const lesson = () => S.current().lesson, at = new T.Vector3();
  const place = (o, x = 0, y = 0, z = 0) => { scene.updateMatrixWorld(true); return o.localToWorld(new T.Vector3(x, y, z)); };
  const walkTo = (target, done, seconds = 40) => {
    for (let i = 0; i < 60 * seconds && !done(); i += 1) {
      at.copy(target).sub(cam.position).projectOnPlane(cam.position.clone().sub(planet).normalize());
      const near = at.length() < 0.2; at.normalize();
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), ahead = at.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
      S.update(1 / 60, s.position.clone()); S.walk(1 / 60, { ahead: near || ahead < 0.7 ? 0 : 1, side: 0, jump: false }, near ? 0 : ahead < 0 ? 4 : -5 * at.dot(right), 0); S.footView(cam);
    }
    return done();
  };
  const enter = () => { const side = place(arch, 5, 0, 1); return walkTo(side, () => cam.position.distanceTo(side) < 3) && walkTo(place(arch), () => lesson().inside); };
  const doors = () => lesson().signs.map((b) => b.open);
  const turned = (row, i) => row.map((open, k) => (Math.abs(k - i) <= 1 ? !open : open));
  // Every set of wardrobes, tried on paper: which of them open all six.
  const ways = (row) => { const good = []; for (let m = 0; m < 64; m += 1) { const set = [0, 1, 2, 3, 4, 5].filter((i) => m & (1 << i)); if (set.reduce(turned, row).every(Boolean)) good.push(set); } return good; };
  assert.ok(enter());
  assert.equal(lesson().tour, null); assert.equal(scene.getObjectByName("sector-school-key-light").visible, false, "a light that does nothing hangs in the middle");
  const middle = place(room, 0, 74, 0);
  const visit = (i) => {
    assert.ok(walkTo(middle, () => cam.position.distanceTo(middle) < 2.2 && lesson().echo.at < 0, 12));
    const was = lesson().done; return walkTo(place(boxes[i], 0, 0, 2.1), () => lesson().done > was || lesson().echo.at === i, 12);
  };
  // One turn for one visit, however long the pilot stands there; a second visit undoes the first.
  let row = doors(), first = ways(row)[0], other = [0, 1, 2, 3, 4, 5].find((i) => !first.includes(i));
  assert.ok(visit(other)); assert.deepEqual(doors(), turned(row, other));
  walkTo(place(boxes[other], 0, 0, 2.1), () => false, 2); assert.deepEqual(doors(), turned(row, other), "the doors turn while the pilot stands");
  assert.ok(visit(other)); assert.deepEqual(doors(), row);
  for (let round = 1; round <= 3; round += 1) {
    row = doors(); const good = ways(row);
    assert.equal(good.length, 1); assert.equal(good[0].length, round + 1, "round " + round);
    lesson().signs.forEach((b) => assert.equal(b.shown, !b.open));
    good[0].forEach((i, k) => { assert.ok(visit(i), "round " + round + ", wardrobe " + i); if (k < good[0].length - 1) assert.deepEqual(doors(), row = turned(row, i)); });
    if (round === 3) break;
    assert.equal(lesson().got, round); assert.ok(doors().every(Boolean)); assert.equal(lesson().echo.resting, true);
    // The pilot waits at the wardrobe: the next round does not begin with a turn he did not ask for.
    const here = place(boxes[good[0].at(-1)], 0, 0, 2.1);
    assert.ok(walkTo(here, () => !lesson().echo.resting, 4)); row = doors(); assert.ok(row.some((open) => !open));
    walkTo(here, () => false, 1); assert.deepEqual(doors(), row);
  }
  assert.equal(lesson().inside, false); assert.equal(lesson().done, 3); assert.deepEqual(JSON.parse(saved.bcm_sirius_lesson_v1), { done: 3 });
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(scene.getObjectByName("sector-school-island"), "no island over the arch");
  // Then the keys again.
  for (let i = 0; i < 240; i += 1) { S.update(1 / 60, s.position.clone()); S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, 0, 0); S.footView(cam); }
  assert.ok(enter()); assert.equal(lesson().tour, null); assert.equal(lesson().echo, null); assert.equal(lesson().need, 4);
});

test("on foot: the children's shy lights are driven home by walking round behind them, the world comes into its phase of help, and it is kept", () => {
  const saved = {}, w = page(saved);
  vm.runInContext(read("planet-phases.js"), w);
  w.BCMPlanetPhases.visit("sirius");
  const said = [];
  w.BCMDialogue = { language: "ru", transit: (who, text) => said.push(String(text)) };
  const { S, cam, planet } = landed(w);
  const { lights, home, start } = bringLightsHome(w, S, cam, planet);
  assert.equal(w.BCMShipDamage.cargo().toolkits, start + 1);
  assert.equal(w.BCMShipDamage.cargo().log.filter(e => e.source === "sirius-herd").length, 1);
  assert.equal(S.yardGuide().kit, true);
  assert.match(w.status.textContent, /ВСЕ ОГОНЬКИ ДОМА/);
  assert.ok(said.some((t) => /разбежались/.test(t)) && said.some((t) => /Все дома/.test(t)), "the children say nothing");
  assert.equal(w.BCMPlanetPhases.read("sirius").phase, 2, "the map does not hear of the help");
  assert.deepEqual(JSON.parse(saved.bcm_sirius_herd_v1), { wins: 1 });
  // After a rest they run away again; in the ship they are out of sight; the win is remembered.
  for (let i = 0; i < 60 * 21; i += 1) S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0);
  assert.equal(S.current().herd.got, 0);
  S.board(true); S.update(1 / 60, w.ship.position.clone());
  assert.equal(S.yardGuide(), null);
  assert.ok(!home.visible && lights.every((l) => !l.visible));
  w.enter({ x: -39, y: 34 }); assert.equal(S.current().herd.wins, 1);
  const again = page(saved), next = landed(again);
  const replay = bringLightsHome(again, next.S, next.cam, next.planet);
  assert.equal(replay.start, start + 1, "kit survived reload");
  assert.equal(next.S.current().herd.wins, 2);
  assert.equal(next.S.yardGuide().kit, false);
  assert.equal(again.BCMShipDamage.cargo().toolkits, start + 1);
  assert.equal(again.BCMShipDamage.cargo().log.filter(e => e.source === "sirius-herd").length, 0);
});

function bringLightsHome(w, S, cam, planet) {
  const T = w.THREE, scene = w.runtime.scene;
  vm.runInContext(read("ship-damage-core.js"), w);
  const start = w.BCMShipDamage.cargo().toolkits;
  const lights = []; scene.traverse((n) => { if (n.name === "sector-school-herd-light") lights.push(n); });
  const home = scene.getObjectByName("sector-school-herd-home"), r = scene.getObjectByName("sector-planet-sirius").geometry.parameters.radius;
  assert.equal(lights.length, 3); assert.ok(lights.every((l) => !l.visible), "the lights show to a ship in flight");
  S.stepOut(); S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0); S.footView(cam);
  assert.ok(home.visible && lights.every((l) => l.visible));
  const way = (p) => p.clone().sub(planet).normalize(), far = (a, b) => Math.acos(Math.min(1, a.dot(b))) * r;
  // Nobody near: a light stays where it hides.
  const rest = way(lights[0].position);
  for (let i = 0; i < 120; i += 1) S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0);
  assert.ok(far(way(lights[0].position), rest) < 0.3, "a light runs from nobody");
  const step = (to) => {
    const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), dir = to.clone().multiplyScalar(r).add(planet).sub(cam.position).normalize();
    const front = dir.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
    S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, front < 0 ? 4 : -5 * dir.dot(right), 0); S.footView(cam);
  };
  assert.equal(S.yardGuide(), null);
  const seenHints = new Set();
  const goal = way(home.position);
  let ran = 0;
  for (let k = 0; k < 3; k += 1) {
    assert.equal(w.BCMShipDamage.cargo().toolkits, start, "no kit before all three arrive");
    let i = 0;
    for (; i < 60 * 240 && S.current().herd.got === k; i += 1) {
      const n = way(lights[k].position), me = way(cam.position), out = n.clone().addScaledVector(goal, -n.dot(goal)).normalize();
      const behind = n.clone().addScaledVector(out, 4 / r).normalize();
      const between = far(me, goal) < far(n, goal) + 1 && far(me, behind) > 3;
      if (between) {
        // Round the light at a distance, not through it.
        const side = new T.Vector3().crossVectors(n, out).normalize(), left = me.dot(side) >= 0 ? 1 : -1;
        behind.copy(n).addScaledVector(side, left * 10 / r).addScaledVector(out, 5 / r).normalize();
      }
      step(behind);
      const hint = S.yardGuide();
      if (hint?.herd && !seenHints.has(hint.herd)) {
        seenHints.add(hint.herd);
        assert.equal(hint.total, 3);
        assert.equal(hint.step, S.current().herd.got);
        if (hint.herd === "circle") {
          const local = home.position.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
          assert.ok(Math.abs(hint.angle - Math.atan2(local.x, -local.z)) < 0.001);
          assert.equal(hint.metres, Math.round(far(way(cam.position), goal)));
        }
      }
      ran = Math.max(ran, far(way(lights[k].position), rest));
    }
    assert.equal(S.current().herd.got, k + 1, "light " + k + " cannot be driven home");
  }
  assert.ok(ran > 5);
  assert.ok(seenHints.has("circle") && seenHints.has("stray"));
  assert.equal(S.yardGuide().herd, "home");
  assert.equal(S.yardGuide().step, 3);
  return { lights, home, start };
}

test("a damaged save of the children's lights breaks nothing, and a chased light never leaves the yard", () => {
  const w = page({ bcm_sirius_herd_v1: "null" }), { S, cam, planet } = landed(w), T = w.THREE;
  assert.equal(S.current().herd.wins, 0);
  S.stepOut(); S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0, 0); S.footView(cam);
  const light = w.runtime.scene.getObjectByName("sector-school-herd-light"), site = w.runtime.scene.getObjectByName("sector-landing-site");
  const r = w.runtime.scene.getObjectByName("sector-planet-sirius").geometry.parameters.radius, pad = site.position.clone().sub(planet).normalize();
  let last = light.position.clone();
  for (let i = 0; i < 60 * 90; i += 1) {
    const to = light.position.clone().sub(cam.position).normalize(), right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, to.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion)) < 0 ? 4 : -5 * to.dot(right), 0); S.footView(cam);
    const d = Math.acos(Math.min(1, light.position.clone().sub(planet).normalize().dot(pad))) * r;
    assert.ok(d > 15.9 && d < 46.1, "the light is " + d + " m from the pad");
    if (S.current().herd.got === 0) assert.ok(light.position.distanceTo(last) < 0.4, "the light jumps");
    last = light.position.clone();
  }
});

test("only a software renderer lights the ground of Sirius at its corners; a video card keeps its material", () => {
  const dress = (name) => {
    const w = page();
    if (name) w.runtime.renderer = { getContext: () => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => name }) };
    w.enter({ x: -39, y: 34 });
    const stone = [];
    w.runtime.scene.getObjectByName("sector-landing-site").traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) stone.push(o.material); });
    assert.ok(stone.length > 0);
    return { planet: w.runtime.scene.getObjectByName("sector-planet-sirius").material, stone };
  };
  const slow = dress("ANGLE (Google, Vulkan (SwiftShader Device))"), card = dress("ANGLE (NVIDIA GeForce GTX 1050)"), unknown = dress("");
  for (const m of [slow.planet, ...slow.stone]) assert.ok(m.isMeshLambertMaterial, "a software renderer still counts every pixel");
  for (const m of [card.planet, ...card.stone, unknown.planet, ...unknown.stone]) assert.ok(m.isMeshStandardMaterial, "a video card lost its material");
  assert.equal(slow.planet.color.getHex(), card.planet.color.getHex());
  assert.equal(slow.planet.emissive.getHex(), card.planet.emissive.getHex());
  assert.equal(slow.planet.emissiveIntensity, card.planet.emissiveIntensity);
  assert.equal(slow.stone[0].color.getHex(), card.stone[0].color.getHex());
  assert.equal(slow.stone[0].fog, false);
});

test("BUG-085: landing radio follows the saved lesson cycle and the current exit button", () => {
  for (const [done,kind,language,expected] of [
    [0,"pointer","ru",/Enter .*фиолетовую арку.*Урок 1\/3 · Ключ по знаку/],
    [1,"touch","ru",/Нажми «Выйти из корабля».*Урок 2\/3 · Путь света/],
    [2,"pad","ru",/A — выйти.*Урок 3\/3 · Открой все дверцы/],
    [3,"pad","en",/A to step out.*violet arch.*Replay 1\/3 · Find the key/]
  ]) {
    const w=page({bcm_sirius_lesson_v1:JSON.stringify({done})}), messages=[];
    w.BCMInputDevice={kind};
    w.BCMDialogue={language,transit:(_,line)=>messages.push(line)};
    w.enter({ x: -39, y: 34 });
    flyToPad(w, 31);
    assert.ok(!messages.some(m=>expected.test(m)),"the way out is told while the ship still settles");
    const S=w.BCMSectorSpace;
    for (let i=0;i<60*6;i+=1) S.update(1/60,w.ship.position.clone());
    assert.equal(S.footReady(),true);
    assert.equal(messages.filter(m=>expected.test(m)).length,1,messages.join(" | "));
  }
});

test("BUG-085: flight marker follows the visible Sirius pad through touchdown and sector exit", () => {
  const w = page(), pad = () => w.BCMSectorSpace.landingPad();
  assert.equal(pad(), null);
  w.enter({ x: -39, y: 34 });
  const start = pad();
  assert.equal(start.name, "Сириус");
  assert.equal(start.landed, false);
  const { site } = flyToPad(w, 31);
  assert.ok(site.position.distanceTo(start) < 0.01);
  assert.equal(pad().landed, true);
  w.BCMSectorSpace.clear();
  assert.equal(pad(), null);
});

test("Warp reads the school cycle outside Sirius without advancing or overwriting it", () => {
  const saved = {}, w = page(saved);
  for (const [raw, completed, name, replay] of [
    ["bad", 0, "Ключ по знаку", false], ['{"done":1}', 1, "Путь света", false],
    ['{"done":2}', 2, "Открой все дверцы", false], ['{"done":3}', 3, "Ключ по знаку", true],
    ['{"done":4}', 3, "Путь света", true]
  ]) {
    saved.bcm_sirius_lesson_v1 = raw;
    const lesson = w.BCMSectorSpace.schoolProgress();
    assert.equal(lesson.completed, completed);
    assert.equal(lesson.total, 3);
    assert.equal(lesson.name, name);
    assert.equal(lesson.replay, replay);
    assert.equal(saved.bcm_sirius_lesson_v1, raw);
  }
});

test("Б7: nine lights earn a single repair kit, even after a reload and another win", () => {
  const saved = {};
  let expected;
  for (let round = 0; round < 2; round++) {
    const w = page(saved);
    const { S, cam } = landed(w), T = w.THREE, cargo = () => w.BCMShipDamage.cargo();
    vm.runInContext(read("ship-damage-core.js"), w);
    const hoops = [];
    w.runtime.scene.traverse(o => { if (o.name === "sector-school-plate") hoops.push(o); });
    const start = cargo().toolkits;
    if (!round) expected = start + 1;
    if (round) assert.equal(start, expected, "kit survived reload");
    S.stepOut();
    S.footView(cam);
    for (let i = 0; i < 9; i++) {
      assert.equal(cargo().toolkits, start, "no kit before the finish");
      const target = hoops[S.current().plates.next];
      for (let frame = 0; frame < 1800 && S.current().plates.step === i; frame++) {
        const local = target.position.clone().sub(cam.position).normalize().applyQuaternion(cam.quaternion.clone().invert());
        S.walk(1 / 60, { ahead: 1, side: 0, jump: false }, local.z > 0 ? 4 : -5 * local.x, 0);
        S.footView(cam);
      }
      assert.equal(S.current().plates.step, i + 1);
    }
    assert.equal(cargo().toolkits, expected);
    assert.equal(cargo().log.filter(e => e.source === "sirius-plates").length, round ? 0 : 1);
    assert.equal(S.plateGuide().kit, !round);
  }
});
