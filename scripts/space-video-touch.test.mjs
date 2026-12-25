// IDEA-151: the owner tuned the finger control of the ONI CSS video screens by hand, screen by screen. This probe runs
// that game code on the real r128 THREE with the screens from the plugin config, so a later change cannot break it unseen.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (name) => readFileSync(new URL("../mini-sim/" + name, import.meta.url), "utf8").replace(/\r/g, "");
const source = read("assets/js/mini-sim.js"), php = read("bcm-mini-sim.php");
const between = (from, to) => {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, "not found in mini-sim.js: " + from);
  return source.slice(start, end + to.length);
};
const fn = (name) => between("  function " + name + "(", "\n  }\n");
const CODE = [
  "mobileLandscape", "zoneIsOnScreen", "updateCinemaZones", "getNearestVideoTarget", "focusVideoTarget", "toggleCinemaFocus",
  "orbitFocusedScreenByDrag", "orbitFocusedScreen", "findVideoTargetAtPoint", "updateCinemaFocus"
].map(fn).join("\n") + "\n" + between("    let dragPointerId = null;", 'canvas.addEventListener("pointercancel", endDrag);') +
  "\n" + between('    root.querySelectorAll(".bcm-mini-sim-mobile button").forEach((btn) => {', "\n    });\n");

const block = php.slice(php.indexOf("'spaceVideoZones'"), php.indexOf("'capdoorVideo'"));
const number = (text, key) => Number((text.match(new RegExp("'" + key + "' => (-?[\\d.]+)")) || [])[1]);
const SCREENS = [...block.matchAll(/array\('url' => .*?'maxHeight' => [\d.]+\)/g)].map(([text]) =>
  Object.fromEntries(["x", "y", "z", "radius", "maxWidth", "maxHeight"].map((key) => [key, number(text, key)])));

const W = 844, H = 390;
function phone({ landscape = true } = {}) {
  const listeners = {}, buttons = {};
  const listen = (map) => (type, handler) => { (map[type] = map[type] || []).push(handler); };
  const button = (id) => { const map = buttons[id] = {}; return { dataset: { control: id }, addEventListener: listen(map) }; };
  const box = vm.createContext({ console, Math, Number, Map, Set, Float32Array, Uint16Array, Uint32Array });
  box.window = box; box.self = box;
  vm.runInContext(read("assets/js/three.min.js"), box);
  const T = box.THREE;
  Object.assign(box, {
    matchMedia: () => ({ matches: landscape }),
    canvas: { addEventListener: listen(listeners), setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) },
    root: { querySelectorAll: () => ["focus", "yawLeft", "yawRight"].map(button) },
    camera: new T.PerspectiveCamera(70, W / H, 0.05, 900), scene: new T.Scene(),
    ship: { position: new T.Vector3(), velocity: new T.Vector3(), angularVelocity: new T.Vector3(), quaternion: new T.Quaternion() },
    portal: { mesh: null, z: -24 }, spacePlanet: {}, liveInterior: [], liveWall: {}, interaction: null, touch: {},
    settings: { open: false, volume: 1 }, tactics: { active: false }, running: true, transitionBusy: false,
    tapePlaybackFocused: false, cinemaMusicGain: 1, status: "", collide() {}, syncMiniSimMusic() {},
    enableTilt() {}, tryPortal() {}, returnToStart() {},
    cinema: { zones: [], nearest: null, focus: null, mute: false, portalSafeRadius: 16 }
  });
  box.setStatus = (text) => { box.status = text; };
  SCREENS.forEach((screen, index) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(screen.maxWidth, screen.maxHeight), new T.MeshBasicMaterial({ side: T.DoubleSide }));
    mesh.position.set(screen.x, screen.y, screen.z);
    box.scene.add(mesh);
    box.cinema.zones.push({ mesh, index, url: "clip-" + index, radius: screen.radius, preloadRadius: 0, distance: 99,
      active: false, visible: false, loaded: false,
      el: { muted: true, volume: 0, playing: false, load() {}, removeAttribute() {}, play() { this.playing = true; }, pause() { this.playing = false; } } });
  });
  vm.runInContext(CODE, box);
  const game = {
    box, T,
    frame(dt = 1 / 60) {
      box.orbitFocusedScreen(dt);
      box.camera.position.copy(box.ship.position); box.camera.quaternion.copy(box.ship.quaternion);
      box.updateCinemaZones(); box.updateCinemaFocus();
      box.camera.updateMatrixWorld(true); box.scene.updateMatrixWorld(true);
    },
    /** Stand in front of a screen, a little to the side of its middle. */
    goTo(zone, distance = 7) {
      const p = zone.mesh.position;
      box.ship.position.set(p.x + 1, p.y, p.z + distance);
      box.ship.quaternion.identity();
      game.frame(); game.frame();
    },
    pointOf(zone) {
      const p = zone.mesh.position.clone().project(box.camera);
      return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H];
    },
    send(type, x, y, pointerId = 1) {
      (listeners[type] || []).forEach((handler) => handler({ clientX: x, clientY: y, pointerId, pointerType: "touch" }));
    },
    tap([x, y]) { game.send("pointerdown", x, y); game.send("pointermove", x + 3, y + 2); game.send("pointerup", x + 3, y + 2); },
    press(id, type) { buttons[id][type].forEach((handler) => handler({ preventDefault() {} })); },
    distance: (zone) => box.ship.position.distanceTo(zone.mesh.position),
    angle: (zone) => Math.atan2(box.ship.position.x - zone.mesh.position.x, box.ship.position.z - zone.mesh.position.z),
    /** How far the ship looks away from the middle of the screen, radians. */
    off(zone) {
      const ahead = new T.Vector3(0, 0, -1).applyQuaternion(box.ship.quaternion);
      return ahead.angleTo(zone.mesh.position.clone().sub(box.ship.position));
    }
  };
  return game;
}

test("the plugin gives four clips besides the planet gate", () => assert.equal(SCREENS.length, 4));

SCREENS.forEach((screen, index) => {
  const setup = (options) => { const game = phone(options), zone = game.box.cinema.zones[index]; game.goTo(zone); return { game, zone }; };

  test("screen " + (index + 1) + ": a tap holds it, a second tap lets it go", () => {
    const { game, zone } = setup();
    assert.ok(zone.el.playing, "the near clip does not play");
    game.tap(game.pointOf(zone));
    assert.equal(game.box.cinema.focus, zone);
    game.frame();
    assert.ok(game.off(zone) < 1e-3, "the ship does not look at the held screen");
    game.tap(game.pointOf(zone));
    assert.equal(game.box.cinema.focus, null);
  });

  test("screen " + (index + 1) + ": a finger carries the ship around it at the same distance", () => {
    const { game, zone } = setup();
    game.tap(game.pointOf(zone)); game.frame();
    const far = game.distance(zone), from = game.angle(zone);
    game.send("pointerdown", 400, 200);
    for (let x = 400; x >= 200; x -= 10) { game.send("pointermove", x, 200); game.frame(); }
    game.send("pointerup", 200, 200);
    assert.ok(Math.abs(game.angle(zone) - from - 200 * 0.006) < 0.02, "the turn does not follow the finger");
    assert.ok(Math.abs(game.distance(zone) - far) < 1e-6);
    assert.ok(game.off(zone) < 1e-3);
    assert.equal(game.box.cinema.focus, zone, "the end of a drag must not let the screen go");
    // Up and down stops before the pole, so the picture never turns over.
    game.send("pointerdown", 400, 0);
    for (let y = 0; y <= 1200; y += 20) { game.send("pointermove", 400, y); game.frame(); }
    game.send("pointerup", 400, 1200);
    const lift = Math.asin((game.box.ship.position.y - zone.mesh.position.y) / game.distance(zone));
    assert.ok(Math.abs(lift - 0.9) < 1e-6);
    assert.equal(game.box.cinema.focus, zone);
  });

  test("screen " + (index + 1) + ": the focus button holds it, the arrows carry the ship around", () => {
    const { game, zone } = setup();
    game.press("focus", "pointerdown"); game.frame();
    assert.equal(game.box.cinema.focus, zone);
    for (const [id, sign] of [["yawRight", 1], ["yawLeft", -1]]) {
      const from = game.angle(zone), far = game.distance(zone);
      game.press(id, "pointerdown");
      for (let i = 0; i < 30; i += 1) game.frame();
      game.press(id, "pointerup");
      const turned = game.angle(zone) - from;
      assert.ok(Math.abs(turned - sign * 1.65 * 0.5) < 0.02, id + " turned " + turned);
      assert.ok(Math.abs(game.distance(zone) - far) < 1e-6);
      const still = game.angle(zone); game.frame();
      assert.equal(game.angle(zone), still, "the ship goes on after the button is up");
    }
    game.press("focus", "pointerdown");
    assert.equal(game.box.cinema.focus, null);
  });
});

test("without a held screen a finger turns the ship and a tap past the screen does nothing", () => {
  const game = phone(), zone = game.box.cinema.zones[1];
  game.goTo(zone);
  game.tap([4, 4]);
  assert.equal(game.box.cinema.focus, null);
  const at = game.box.ship.position.clone();
  game.send("pointerdown", 400, 200); game.send("pointermove", 460, 200); game.send("pointerup", 460, 200);
  assert.ok(game.box.ship.angularVelocity.y < 0);
  assert.ok(game.box.ship.position.equals(at));
  assert.equal(game.box.cinema.focus, null, "a drag over the screen is not a tap");
});

test("a second finger that is not the dragging one does not move the ship", () => {
  const game = phone(), zone = game.box.cinema.zones[1];
  game.goTo(zone); game.tap(game.pointOf(zone)); game.frame();
  game.send("pointerdown", 400, 200, 1);
  const at = game.box.ship.position.clone();
  game.send("pointermove", 100, 100, 2);
  assert.ok(game.box.ship.position.equals(at));
});

test("a held screen is let go when the ship leaves its radius", () => {
  const game = phone(), zone = game.box.cinema.zones[1];
  game.goTo(zone); game.tap(game.pointOf(zone)); game.frame();
  game.box.ship.position.z += zone.radius + 5;
  game.frame();
  assert.equal(game.box.cinema.focus, null);
});

test("the canvas leaves the finger to the game", () => {
  const css = read("assets/css/mini-sim.css");
  const rule = css.slice(css.indexOf(".bcm-mini-sim-canvas{"));
  assert.match(rule.slice(0, rule.indexOf("}")), /touch-action:none/);
});
