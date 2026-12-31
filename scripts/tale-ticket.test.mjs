// TALE-003/004 (owner 27.12.2026): the tale of the golden ticket is really in the game. The real arrival code, the real ground and
// the real tale run here over three.js r128 without a browser: Free Harbors is landed on, and the whole tale is walked by the
// same call the keyboard, the gamepad and the finger make (BCMSectorSpace.walk).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../mini-sim/assets/js/" + f, import.meta.url), "utf8");
const warp = read("deep-space-warp.js");
const cut = (from, to) => { const a = warp.indexOf(from), b = warp.indexOf(to, a); assert.ok(a > 0 && b > a, from); return warp.slice(a, b); };
const KEY = "bcm_ticket_tale_v1", HARBOUR = { x: -9, y: 24 };

function page(saved = {}) {
  const g2d = new Proxy({}, { get: (t, k) => k === "createImageData" ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : t[k] ?? (() => {}), set: (t, k, v) => (t[k] = v, true) });
  const status = { textContent: "" }, radio = [];
  const w = vm.createContext({ console, setTimeout, performance, status, radio, kits: 0,
    document: { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }), createElement: () => ({ width: 0, height: 0, getContext() { return this.width === 640 ? null : g2d; } }), querySelector: (q) => q === ".bcm-mini-sim-status" ? status : null },
    localStorage: { getItem: (k) => saved[k] ?? null, setItem(k, v) { saved[k] = v; } }, addEventListener() {}, dispatchEvent() {}, CustomEvent: class {} });
  w.window = w; w.self = w;
  // The same tale every time: the ray and the song of the snowmen come from this row (TALE_SEED for another one).
  let seed = Number(process.env.TALE_SEED) || 7; w.nextRandom = () => (seed = seed * 16807 % 2147483647) / 2147483647; vm.runInContext("Math.random = nextRandom", w);
  for (const f of ["three.min.js", "spring-core.js", "galia-lore.js", "sage-map-core.js", "sector-kinds.js", "star-base.js", "sector-look.js", "tale-paper.js", "tale-voice.js", "tale-kids.js", "tale-stand.js", "tale-car.js", "tale-train.js", "tale-ticket.js", "sector-space.js"]) vm.runInContext(read(f), w, { filename: f });
  const T = w.THREE;
  w.BCMShipDamage = { hit() {}, effects: () => ({ hull: 100 }), addToolkits(n) { w.kits += n; } };
  w.ship = { position: new T.Vector3(), velocity: new T.Vector3(), quaternion: new T.Quaternion(), maxSpeed: 22 };
  w.runtime = { THREE: T, scene: new T.Scene(), camera: new T.PerspectiveCamera(60, 16 / 9, 0.1, 400), ship: w.ship };
  vm.runInContext(`
    const state = { nav: null }; const root = { classList: { remove() {} }, querySelector: () => status };
    const api = () => ({ teleport: (p) => ship.position.set(p.x, p.y, p.z), getRuntime: () => runtime });
    const disposeMaze = () => {}, rememberPlace = () => {}, closeOverlay = () => {};
    const navigationAfterArrival = (s) => ({ current: { ...s } }), arrivalRadio = (kind) => radio.push(kind);
    const planetLandmarkFor = () => null, storyLookFor = () => null, loreSectorFor = (s) => window.BCMGaliaLore.at ? window.BCMGaliaLore.at(s.x, s.y) : null;
    ${cut("    function restoreSectorDress(", "    // Small public bridge")}
    ${cut("    // A named planet one can land on", "    function returnToOniCss(")}
    ${cut("    function dressSector(", "    // An asteroid sector is not ONI CSS")}
    window.arrive = arriveAtLoreSector; window.restore = restoreSectorDress;`, w);
  return w;
}
// Down the column of light, out of the ship.
function land(saved) {
  const w = page(saved); w.arrive(HARBOUR);
  const pad = w.runtime.scene.getObjectByName("sector-landing-site"), s = w.ship, S = w.BCMSectorSpace; assert.ok(pad, "no landing ground");
  s.quaternion.setFromUnitVectors(new w.THREE.Vector3(0, 0, -1), pad.position.clone().sub(s.position).normalize());
  for (let i = 0; i < 3000 && !S.current().landed; i += 1) {
    const before = s.position.clone();
    s.velocity.addScaledVector(pad.position.clone().sub(s.position).normalize(), 0.6).clampLength(0, 31); s.position.addScaledVector(s.velocity, 1 / 30); S.update(1 / 30, before);
  }
  assert.ok(S.current().landed, "the ship never lands"); for (let i = 0; i < 240; i += 1) S.update(1 / 30, s.position.clone());
  assert.ok(S.stepOut(), "nobody can step out"); return walker(w);
}
function walker(w) {
  const S = w.BCMSectorSpace, tale = w.BCMTales.ticket.live(), site = tale.site, D = 1 / 30, said = new Set();
  const tick = (want = {}, turn = 0) => { const p = w.ship.position.clone(); S.walk(D, want, turn, 0); S.update(D, p); S.footView(w.runtime.camera); if (tale.words.now) said.add(tale.words.now); assert.ok(Number.isFinite(w.runtime.camera.position.x), "the eye is lost"); };
  const run = (s, until = () => false) => { for (let i = 0; i < s * 30; i += 1) { if (until()) return true; tick(); } return until(); };
  // Straight to a place, as a person walks: turn to it, then ahead, round a thing in the way; hold: legs rest while this is true.
  const go = (target, near, s = 40, until = () => false, hold = () => false) => {
    let from = site.feet?.n.clone(), aside = 0, way = 1, tries = 0;
    for (let i = 1; i < s * 30; i += 1) {
      if (i % 15 === 0 && site.feet) { if (i > 15 && !hold() && aside <= 0 && site.feet.n.distanceTo(from) * 74 < 0.5) { aside = 18 * (tries += 1); way = -way; } from = site.feet.n.clone(); }
      const f = site.feet, n = typeof target === "function" ? target() : target; if (!f || until()) return true;
      const c = Math.min(1, f.n.dot(n)); if (Math.acos(c) * 74 < near) return true;
      const to = n.clone().addScaledVector(f.n, -c).normalize(), a = Math.atan2(new w.THREE.Vector3().crossVectors(f.face, to).dot(f.n), f.face.dot(to));
      if ((aside -= 1) > 0) { tick({ side: way }); continue; }
      tick({ ahead: !hold() && Math.abs(a) < 0.6 ? 1 : 0 }, Math.max(-6, Math.min(6, a * 10)));
    }
    return false;
  };
  return { w, S, tale, site, tick, run, go, said, state: tale.state, save: tale.save };
}
// Through the dark carriage as a careful person goes: along the aisle while nobody looks this way, else between the seats and still.
function sneak(g, seconds = 170) {
  const { tale, state, go, tick } = g, T = tale.train, on = () => state.act !== "beasts";
  for (let k = 0; k < seconds * 6 && !on(); k += 1) {
    const at = tale.inCar(), hidden = T.inGap(at.x), bay = T.bayOf(at.z), z = T.bayZ(bay);
    if (hidden && bay === T.SPOT) { tick(); continue; } if ((hidden || at.z > 9.8) && tale.watched(2.6)) { for (let i = 0; i < 6; i += 1) tick(); continue; }
    if (hidden) go(() => tale.carPoint(0, z), 0.3, 3, on);
    const next = at.z > 9.8 ? T.bayZ(8) : z - 2.4; go(() => tale.carPoint(0, next), 0.22, 4, on);
    if (!on()) { const here = T.hide(tale.inCar().z); go(() => tale.carPoint(0, here.z), 0.22, 3, on); go(() => tale.carPoint(here.x, here.z), 0.2, 3, on); }
  }
}
// The one who asks is shown the ticket.
const ask = (g, s) => g.run(s, () => { if (g.state.act === "question") g.tale.showTicket(); return g.state.act === "beasts"; });
// The whole way. stopAt: the step of the tale to stop at.
function play(g, stopAt = 7) {
  const { tale, state, save, run, go } = g, W = g.w.BCMTales.ticket.WORDS, steps = [];
  // Chapter zero goes by itself, in the seconds of the owner's record; nothing is asked of the pilot.
  assert.equal(state.act, "film", "the tale does not begin"); const from = state.time; assert.ok(run(60, () => save.step >= 1), "the first chapter has no end"); assert.ok(Math.abs(state.time - from - 43.5) < 1.5, "as long as the record: " + (state.time - from)); steps.push(1); if (stopAt === 1) return steps;
  assert.ok(run(30, () => state.act === "stands"), "the train never comes");
  go(() => tale.goal(), 1, 60, () => save.step === 2); run(14, () => save.step === 2); assert.equal(save.step, 2, "nobody gets into the carriage");   // the door waits for the carriage, twelve seconds at most if (stopAt === 2) return steps;
  assert.ok(g.S.canBoard() === false, "the ship can be boarded from the carriage");
  assert.ok(ask(g, 90), "the inspectors never come back as beasts");
  assert.ok(g.said.has(W.easy) && g.said.has(W.question) && g.said.has(W.smile), "the inspectors asked nothing");
  sneak(g); assert.equal(state.act, "hare", "the hare under the seat is never seen"); assert.equal(state.seen, 0, "hiding between the seats is not enough"); run(12, () => !state.shot && state.act === "hare"); run(20); go(() => tale.goal(), 0.3, 30, () => state.act === "tumble"); assert.equal(state.act, "tumble", "the sack is out of reach");
  assert.equal(save.step, 4); assert.ok(run(40, () => state.act === "song"), "the sack does not open"); if (stopAt === 4) return steps;
  for (let round = 0; round < 3; round += 1) {
    assert.ok(run(20, () => state.song.at === 0 && state.song.round === round), "the snowmen do not hum round " + round);
    for (const i of [...state.song.way]) { const before = state.song.at; assert.ok(go(() => tale.man(i), 0.1, 14, () => state.act !== "song" || state.song.at !== before), "a snowman is out of reach"); go(() => tale.middle(), 1, 8, () => state.act !== "song" || state.song.at < 0); }
  }
  assert.equal(save.step, 5); if (stopAt === 5) return steps;
  assert.ok(go(() => tale.goal(), 0.5, 120, () => state.act === "golden"), "the path of lights cannot be walked"); assert.equal(save.step, 6);
  assert.ok(go(() => tale.goal(), 0.5, 40, () => state.act === "ride"), "the golden train is out of reach");
  assert.ok(run(45, () => state.act !== "ride"), "the ride has no end"); assert.equal(save.step, 7);
  return steps;
}

test("Free Harbors can be landed on, its star base stays clear of the planet, and it comes back after a reload", () => {
  const w = page(); w.arrive(HARBOUR);
  const scene = w.runtime.scene, planet = scene.getObjectByName("sector-planet-free-harbors"), base = scene.getObjectByName("star-base"); assert.ok(planet && base);
  assert.match(w.status.textContent, /FREE HARBORS.*TOWER/); assert.deepEqual([...w.radio], ["planet"]);
  assert.ok(base.position.distanceTo(planet.position) > 74 + 60, "the star base stands in the planet: " + base.position.distanceTo(planet.position));
  assert.ok(planet.position.distanceTo(w.ship.position) - 74 > 100, "the ship arrives on top of the planet");
  assert.ok(scene.getObjectByName("tale-ticket")); assert.equal(scene.getObjectByName("sector-school-yard"), undefined, "the school of Sirius stands here");
  const again = page(); assert.equal(again.restore(HARBOUR), "lore"); assert.ok(again.runtime.scene.getObjectByName("sector-landing-site"), "after a reload there is nowhere to land");
});

test("the whole tale is walked from the newspaper to the golden train and round the planet; the gift comes once", () => {
  const saved = {}, g = land(saved); play(g);
  const W = g.w.BCMTales.ticket.WORDS; for (const k of ["lamp", "paper", "search", "ray1", "ray2", "flash", "inner", "ticket", "wagon", "contest", "torn", "ticket2", "perron", "papers", "question", "beasts", "low", "hare", "sack", "inside", "cold", "warm", "song", "crystal", "golden", "ride1", "ride2", "ride3"]) assert.ok(g.said.has(W[k]), "never said: " + k);
  assert.equal(g.w.kits, 2); assert.equal(JSON.parse(saved[KEY]).told, 1); assert.ok(g.w.BCMTales.ticket.live(), "the tale is gone");
  // The golden train stays: step away and into it once more, a round, no second gift.
  assert.ok(g.run(3, () => false) === false); g.go(() => g.tale.girl(), 6, 20); g.go(() => g.tale.door(), 0.5, 30, () => g.state.act === "ride"); assert.equal(g.state.act, "ride", "the golden train is only a picture");
  assert.ok(g.run(40, () => g.state.act !== "ride")); assert.equal(g.w.kits, 2, "gifts without end");
  assert.ok(g.go(() => g.tale.ship(), 12, 40)); assert.equal(g.S.canBoard(), true, "one cannot go back to the ship"); assert.ok(g.S.board());
});

test("who stands in the light of the eyes only begins again from the seats; a wrong snowman only makes them hum again", () => {
  const g = land({ [KEY]: JSON.stringify({ step: 2, told: 0 }) }), { state } = g;
  assert.ok(g.run(110, () => state.act === "stands")); g.go(() => g.tale.goal(), 1, 60, () => state.act === "papers"); assert.ok(ask(g, 90));
  g.go(() => g.tale.carPoint(0, 0), 0.3, 30, () => state.seen > 0); g.run(40, () => state.seen > 0); assert.equal(state.seen, 1); assert.equal(state.act, "beasts"); assert.ok(g.said.has(g.w.BCMTales.ticket.WORDS.seen) || g.run(1, () => g.said.has(g.w.BCMTales.ticket.WORDS.seen)));
  sneak(g); g.run(12, () => !state.shot && g.tale.train.state.t > 9); g.go(() => g.tale.goal(), 0.3, 30, () => state.act === "tumble"); g.run(40, () => state.act === "song"); g.run(20, () => state.song.at === 0);
  const wrong = [0, 1, 2, 3].find((i) => i !== state.song.way[0]); g.go(() => g.tale.man(wrong), 0.1, 14, () => state.song.at < 0); assert.ok(g.said.has(g.w.BCMTales.ticket.WORDS.again) || g.run(1, () => g.said.has(g.w.BCMTales.ticket.WORDS.again))); assert.equal(state.act, "song"); assert.equal(state.song.round, 0);
});

test("whoever left at the snowmen goes back to them through the sack by the platform", () => {
  const g = land({ [KEY]: JSON.stringify({ step: 5, told: 0 }) });
  g.go(() => g.tale.goal(), 0.5, 60, () => g.state.act === "tumble"); assert.equal(g.state.act, "tumble"); assert.ok(g.run(24, () => g.state.act === "path"), "the path is forgotten");
});

// Owner 29.12.2026: "в вагоне должна быть игра в стиле хоррора… надо прятаться или там показывать билет".
test("the carriage: three kinds of inspectors, hiding from the beasts, and the hare with the sack under the seat", () => {
  const w = { Math, console }; w.window = w; vm.runInContext(read("tale-train.js"), vm.createContext(w)); const said = [], beds = [], t = w.BCMTaleTrain.build({ say: (n) => said.push(n), bed: (n) => beds.push(n) }), S = t.state, D = 1 / 30;
  const run = (s, x, z, v = 0, until = () => false) => { for (let i = 0; i < s * 30; i += 1) { const d = t.step(D, x, z, v); if (d) return d; if (until()) return null; } return null; };
  // The first ride: one who does not care, then one who asks. Who shows nothing is put off.
  t.enter(); run(60, 0, 10.6, 0, () => S.act === "question"); assert.ok(said.includes("easy") && S.act === "question", said.join()); assert.equal(t.show(), false, "shown before it is asked"); assert.ok(run(30, 0, 10.6).off, "silence costs nothing");
  // The second ride: from the third kind one hides; the ticket does not help.
  t.enter(); assert.ok(run(60, 0, 10.6).off, "the third kind lets one ride on"); assert.ok(said.includes("hide") && said.includes("strict"));
  t.enter(); run(60, 0, 10.6, 0, () => S.act === "question"); run(1, 0, 10.6); assert.equal(t.show(), true); assert.equal(run(40, 0, 10.6, 0, () => S.act === "beasts"), null); assert.ok(S.dim < 0.2 && S.sat);
  t.enter(); assert.equal(run(90, 0.95, 10.8, 0, () => S.act === "beasts"), null); assert.equal(S.act, "beasts", "hiding from the third kind does not help"); assert.ok(said.includes("passed"));
  assert.equal(run(60, 0.95, 1.2), null, "found though hidden and still"); assert.ok(S.heart > 0, "nobody passed"); assert.ok(run(60, 0, 1.2).back, "the aisle is safe"); assert.ok(run(60, 0.95, 1.2, 3)?.back, "running beside a beast is not heard"); S.hole = null; S.air = 1; assert.equal(run(60, 0, 10.6), null, "the door is not safe");
  const z = t.bayZ(t.SPOT); assert.ok(run(60, -0.85, z).hare, "nothing under the seat"); assert.equal(run(2, 0.58, z - 0.45), null); assert.ok(run(3, 0.58, z - 0.45).sack);
  const p = t.walls(0.9, 2.4, { x: 0, z: 2.4 }); assert.ok(Math.abs(p.x) <= 0.5, "one walks through a seat"); assert.ok(t.walls(0.9, 1.2, { x: 0, z: 1.2 }).x > 0.8, "no way between the seats"); assert.ok(t.walls(0.9, z, { x: 0, z }).x < 0.65, "one sits down on Ded Moroz");
});

test("put off at the empty stop in space, one is taken by the next train", () => {
  const g = land({ [KEY]: JSON.stringify({ step: 2, told: 0 }) }), { state } = g; g.tale.board(); assert.ok(g.run(90, () => state.act === "stop"), "nobody is put off"); const stop = g.w.runtime.scene.getObjectByName("tale-stop-planks"); g.run(1); assert.ok(stop && stop.parent.visible, "there is no stop");
  for (let i = 0; i < 60; i += 1) g.tick({ ahead: 1 }); const at = g.tale.inCar(); assert.ok(Math.abs(at.x) < 3.2 && at.z > -1.5 && at.z < 1, "one walks off into space"); assert.ok(g.run(20, () => state.act === "papers"), "no train comes"); assert.equal(stop.parent.visible, false); assert.ok(g.said.has(g.w.BCMTales.ticket.WORDS.stop));
});

test("the narrator leads by the whole record: lines in their order need no jump, and while the player is late the music goes round", () => {
  const w = { Math, Number, isFinite, Date }; w.window = w; vm.runInContext(read("tale-voice.js"), vm.createContext(w)); const V = w.BCMTaleVoice, all = [], lines = { beasts: [20.4, 44.4], low: [44.4, 60.6], hare: [60.6, 79.7], sack: [79.7, 86.7], inside: [86.7, 118.9] }, beds = { calm: [168, 203.5], dark: [1.5, 20.4] };
  class Sound { constructor() { this.paused = true; this.currentTime = 0; this.jumps = 0; all.push(this); } play() { this.paused = false; this.jumps += 1; return Promise.resolve(); } pause() { this.paused = true; } }
  const n = V.narrator("x.mp3", lines, beds, () => new Sound()), run = (s) => { for (let i = 0; i < s * 10; i += 1) { for (const a of all) if (!a.paused) a.currentTime += 0.1; n.step(0.1); } };
  n.bed("calm"); run(60); assert.equal(n.state.bed, "calm"); const now = () => all.filter((a) => !a.paused && a.volume > 0.5); assert.equal(now().length, 1); assert.ok(now()[0].currentTime >= 167 && now()[0].currentTime < 204);
  n.say("beasts"); run(3); assert.ok(now()[0].currentTime > 20.4 && now()[0].currentTime < 24); run(20); const jumps = all[0].jumps + all[1].jumps; n.say("low"); assert.equal(n.line(), "low"); run(5); run(30); assert.equal(n.line(), null); assert.equal(n.state.bed, "dark"); assert.ok(now()[0].currentTime < 20.6);
  n.say("hare"); run(18.8); n.say("sack"); run(6.7); n.say("inside"); run(10); assert.ok(Math.abs(n.at() - 10) < 1.2, "the scene goes by another clock: " + n.at()); n.stop(); run(3); assert.equal(now().length, 0);
  // The voice alone: after a phrase it is still, and the music of the owner goes on under it, three layers of one length.
  all.length = 0; const m = V.narrator("y.mp3", V.RIDE.lines, V.RIDE.beds, () => new Sound()); for (const [k, [a, b]] of Object.entries(V.RIDE.lines)) { assert.ok(a >= 0 && b > a && b <= V.RIDE.to - V.RIDE.from, k); assert.ok(m.say(k)); for (let i = 0; i < (b - a + 2) * 10; i += 1) { for (const x of all) if (!x.paused) x.currentTime += 0.1; m.step(0.1); } assert.equal(m.line(), null, k + " has no end"); assert.equal(all.filter((x) => !x.paused).length, 0, "it goes on talking after " + k); }
  for (const [n, most] of [["-1", 13e5], ["-low", 3e5], ["-beat", 32e4], ["-air", 32e4]]) { const b = readFileSync(new URL("../mini-sim/assets/tale-ride" + n + ".mp3", import.meta.url)); assert.ok(b.length < most && b.length > 1e5 && b[0] === 0xff, n + " " + b.length); }
});

// Owner 27.12.2026: "через Тауэр пройти и спуститься, и там начнётся".
test("Tower knows that the ground of the tale lies below it, and only there; the pilot comes out of it on foot by the newspaper stand", () => {
  const w = page(); vm.runInContext(read("planet-ids.js"), w); vm.runInContext(read("planet-landing.js"), w); const P = w.BCMPlanetLanding;
  assert.equal(P.ground({ sector: HARBOUR }).id, "free-harbors"); for (const s of [{ x: -40, y: 30 }, { x: -39, y: 34 }, null]) assert.equal(P.ground({ sector: s }), null);
  const tower = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8"), sim = read("mini-sim.js");
  assert.match(tower, /BCMMiniSimSession\.surface = ground\.id/); assert.match(tower, /space-return", \{ detail: \{ from: "tower", surface: ground\.id \} \}/);
  assert.match(sim, /restoredLocalSession\.surface[\s\S]{0,80}touchDown/);
  assert.equal(w.restore(HARBOUR), "lore"); assert.equal(w.BCMSectorSpace.touchDown(), true); assert.equal(w.BCMSectorSpace.current().landed, true); assert.equal(w.BCMSectorSpace.touchDown(), false);
  const g = walker(w); g.run(1); assert.ok(w.BCMSectorSpace.onFoot() && w.BCMSectorSpace.current().landed, "the ship takes off by itself"); assert.equal(g.save.step, 0);
  assert.ok(g.go(() => g.tale.goal(), 1, 20, () => g.state.met), "the girl is out of reach");
});

test("the page loads the tale before the ground that carries it; every line has both languages", () => {
  const php = readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8"), shell = readFileSync(new URL("../tools/minisim-qa/standalone-shell.html", import.meta.url), "utf8");
  for (const page of [php, shell]) assert.ok(page.indexOf("tale-car.js") > 0 && page.indexOf("tale-car.js") < page.indexOf("tale-ticket.js") && page.indexOf("tale-train.js") > 0 && page.indexOf("tale-train.js") < page.indexOf("tale-ticket.js")); for (const page of [php, shell]) assert.ok(page.indexOf("tale-ticket.js") > 0 && page.indexOf("tale-ticket.js") < page.indexOf("sector-space.js") && page.indexOf("tale-voice.js") > 0 && page.indexOf("tale-voice.js") < page.indexOf("tale-stand.js") && page.indexOf("tale-kids.js") > 0 && page.indexOf("tale-kids.js") < page.indexOf("tale-stand.js") && page.indexOf("tale-paper.js") > 0 && page.indexOf("tale-paper.js") < page.indexOf("tale-stand.js") && page.indexOf("tale-stand.js") > 0 && page.indexOf("tale-stand.js") < page.indexOf("tale-ticket.js"));
  for (const [k, v] of Object.entries(page0())) { assert.equal(v.length, 4, k); assert.ok(v.every((s) => s && !/—/.test(s)), k); }
  function page0() { const w = {}; w.window = w; vm.runInContext(read("tale-ticket.js"), vm.createContext(w)); return w.BCMTales.ticket.WORDS; }
});

// The owner, 28.12.2026: the pages turn, the contest is on one side of the leaf and the ticket on the other, she looks to and fro and tears it out by hand.
test("the pages turn to and fro, the ticket leaves the leaf, goes into the pocket and is shown now and then", () => {
  const w = { performance, console, Math }; w.window = w; const c = vm.createContext(w); for (const f of ["three.min.js", "tale-paper.js"]) vm.runInContext(read(f), c); const T = w.THREE;
  const sheet = new T.PlaneGeometry(0.392, 0.27, 26, 16), uv = sheet.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i)); sheet.translate(0, 0.88, 0.32);
  const girl = new T.Group(), shader = (u, v, f, more) => new T.ShaderMaterial({ uniforms: u, vertexShader: v, fragmentShader: f, ...more }), tex = () => new T.Texture(), news = [tex(), tex(), tex()], beats = [];
  const p = w.BCMTalePaper.build(T, { girl, sheet, back: sheet.clone(), news, ticket: tex(), shader, halo: () => new T.Sprite(new T.SpriteMaterial()) }), part = (n) => girl.children.find((o) => o.name === "tale-paper-" + n), run = (s) => { for (let t = 0; t < s; t += 1 / 30) p.step(1 / 30); };
  const page = (n) => news.indexOf(part(n).material.uniforms.map.value), finite = () => girl.children.every((o) => !o.isMesh || o.geometry.attributes.position.array.every(Number.isFinite));
  assert.deepEqual([page("left"), page("right"), part("leaf").visible], [0, 0, false]); p.tear((b) => beats.push(b)); run(1); assert.ok(part("leaf").visible, "the first leaf does not turn");
  run(1.2); assert.equal(p.state.spread, 1, "the contest is not open"); assert.ok(p.gaze.turn > 0); run(2.6); assert.equal(p.state.spread, 2, "the back with the ticket is not open"); assert.ok(p.gaze.turn < 0); run(1.6); assert.equal(p.state.spread, 1, "she does not look at the other side again"); run(1.2); assert.equal(p.state.spread, 2);
  run(1.2); assert.ok(part("ticket").visible && part("left").material.uniforms.hole.value === 1, "the leaf stays whole"); assert.ok(p.hands[0].length() > 0.02, "the hand does nothing"); run(3); assert.ok(part("ticket").visible && finite()); run(4.6);
  assert.deepEqual(beats, ["contest", "ticket", "back", "tear", "mine", "kept"]); assert.equal(part("ticket").visible, false, "the ticket is not in the pocket"); assert.equal(p.state.spread, 0); assert.ok(p.hands[0].length() < 1e-6);
  let shown = 0; for (let t = 0; t < 90; t += 1 / 30) { p.step(1 / 30); if (part("ticket").visible) shown += 1 / 30; } assert.ok(shown > 3 && shown < 25, "shown for " + shown.toFixed(1) + " s of 90"); assert.ok(finite());
  p.reset(); assert.equal(p.state.gone, false); assert.equal(part("left").material.uniforms.hole.value, 0);
});

// The owner, 28.12.2026: the children who sing are to be seen. They come out of the papers of the stand, one after another, and stay with the girl.
test("four children come out of the shining papers, sing by the owner's own record and stay by the girl", async () => {
  const w = { performance, console, Math }; w.window = w; const c = vm.createContext(w); for (const f of ["three.min.js", "tale-kids.js"]) vm.runInContext(read(f), c); const T = w.THREE, K = w.BCMTaleKids;
  // The file itself: every child with a head and a body, rows of twenty bytes, a mouth that can shut, two eyes.
  const b = readFileSync(new URL("../mini-sim/assets/mesh/tale/kids.glb", import.meta.url)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), scene = new T.Group(); assert.ok(b.length < 5e6, "the children are too heavy: " + b.length);
  for (const node of j.nodes) { const a = j.meshes[node.mesh].primitives[0].attributes, x = j.accessors[a._MADE], from = 28 + n + j.bufferViews[x.bufferView].byteOffset, kinds = new Set(); let jaw = 0; for (let i = 0; i < x.count; i += 1) { kinds.add(b[from + i * 20 + 16]); if (b[from + i * 20 + 17] > 200) jaw += 1; } if (/head/.test(node.name)) { for (const k of [0, 7, 8, 9]) assert.ok(kinds.has(k), node.name + " has no " + ["skin", "", "", "", "", "", "", "eyes", "mouth", "teeth"][k]); assert.ok(jaw > 100, node.name + " cannot shut the mouth"); }
    const g = new T.BufferGeometry(); for (const [k, s] of [["position", 3], ["normal", 3], ["_tint", 4], ["_made", 4]]) g.setAttribute(k, new T.Float32BufferAttribute(new Float32Array(s * 3), s)); const m = new T.Mesh(g); m.name = node.name; m.userData = { ...node.extras }; scene.add(m); }
  assert.deepEqual([...new Set(j.nodes.map((x) => x.name.split("-")[0]))].sort(), [...K.NAMES].sort());
  const root = new T.Group(), group = new T.Group(); root.add(group); const s = K.choir(T, { group, bend: (x, h, z) => new T.Vector3(x, h, z), turn: () => new T.Quaternion(), load: async () => scene, papers: [[2.35, 1.55, -0.35], [2.62, 1.55, -1.42], [1.72, 1.55, -2.28], [0.62, 1.55, -2.05], [0.12, 1.55, -1.12]] });
  assert.equal(s.start(), false, "sings before it is loaded"); assert.equal(await s.load(), true); assert.equal(s.start(), true); const run = (t) => { for (let i = 0; i < t * 30; i += 1) s.step(1 / 30); }, seen = () => s.kids.filter((o) => o.hold.visible).length;
  run(0.5); assert.equal(seen(), 0); run(1.2); assert.equal(seen(), 1, "they do not come one by one"); assert.ok(s.kids.find((o) => o.hold.visible).pane.visible); run(7); assert.equal(seen(), 4); assert.ok(s.state.here && s.kids.every((o) => !o.pane.visible && o.k.uniforms.holo.value === 0));
  let most = 0, least = 1; for (let i = 0; i < 300; i += 1) { s.step(1 / 30); const o = s.kids[0].k.uniforms.open.value; most = Math.max(most, o); least = Math.min(least, o); } assert.ok(most > 0.6 && least < 0.25, "the mouth does not sing: " + least.toFixed(2) + "…" + most.toFixed(2));
  const at = s.kids.map((o) => o.hold.position); for (let a = 0; a < 4; a += 1) { assert.ok(at[a].length() > 0.6, "stands in the girl"); for (let q = 0; q < a; q += 1) assert.ok(at[a].distanceTo(at[q]) > 0.6, "two children in one place"); }
  s.present(false); assert.equal(seen(), 0); s.present(true); run(0.2); assert.equal(seen(), 4); assert.ok(/^[0-9a-z]{400}$/.test(K.SONG));
});

// The owner, 29.12.2026: "Вставить голос". The sound leads the picture; without the file the scene is silent and whole.
test("the voice leads, the music steps back, and nothing breaks when there is no record", () => {
  const w = { performance, console, Math }; w.window = w; const near = [], c = vm.createContext(w); w.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o.detail; } }; w.dispatchEvent = (e) => near.push(e.detail); vm.runInContext(read("tale-voice.js"), c); const V = w.BCMTaleVoice;
  const none = V.build(""); assert.equal(none.ready(), false); assert.equal(none.start(), false); none.step(1); assert.equal(none.time(), null); assert.deepEqual(near, []);
  const a = { currentTime: 0, volume: 1, paused: true, ended: false, play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } }, v = V.build("x/tale-choir.mp3", () => a); let muted = false; w.BCMGameAudio = { register() {}, isMuted: () => muted };
  const go = (s) => { for (let i = 0; i < s * 30; i += 1) { if (!a.paused) a.currentTime += 1 / 30; v.step(1 / 30); } };
  assert.equal(v.start(0.8), true); assert.equal(near.at(-1), 0.92, "the music does not step back"); go(5); assert.ok(Math.abs(v.time() - 5) < 0.1); v.stop(); go(0.3); assert.ok(a.volume < 0.8 && v.time() !== null, "breaks off"); go(1); assert.equal(v.time(), null); assert.equal(near.at(-1), 0, "the music does not come back");
  v.start(); go(V.LASTS + 1); assert.equal(v.time(), null); assert.equal(near.at(-1), 0); muted = true; v.start(); assert.equal(a.muted, true, "sounds in the streamer mode"); v.stop(); go(2);
  a.play = () => { a.paused = false; return Promise.resolve(); }; v.start(); for (let i = 0; i < 200; i += 1) v.step(1 / 30); assert.equal(near.at(-1), 0, "a dead record holds the music down");
  const t = read("tale-ticket.js"), shot = (n) => Number(new RegExp(n + ": \\[([\\d.]+),").exec(t)[1]); assert.ok(Math.abs(shot("choir") + shot("faces") - V.LASTS) < 0.5, "the scene and the song are not of one length");
});

test("on a slow computer the voice says how far the children have come, and the record of the owner lies in the game", async () => {
  const w = { performance, console, Math }; w.window = w; const c = vm.createContext(w); for (const f of ["three.min.js", "tale-kids.js"]) vm.runInContext(read(f), c); const T = w.THREE, scene = new T.Group(); let now = 0;
  for (const n of w.BCMTaleKids.NAMES) for (const p of ["head", "body"]) { const g = new T.BufferGeometry(); for (const [k, s] of [["position", 3], ["normal", 3], ["_tint", 4], ["_made", 4]]) g.setAttribute(k, new T.Float32BufferAttribute(new Float32Array(s * 3), s)); const m = new T.Mesh(g); m.name = n + "-" + p; scene.add(m); }
  const root = new T.Group(), group = new T.Group(); root.add(group); const s = w.BCMTaleKids.choir(T, { group, bend: (x, h, z) => new T.Vector3(x, h, z), turn: () => new T.Quaternion(), load: async () => scene, papers: [[2, 1, 0], [2, 1, -1], [1, 1, -2], [0, 1, -2], [0, 1, -1]], voice: { time: () => now, step() {}, start() {}, stop() {} } });
  await s.load(); s.start(); for (let i = 0; i < 20; i += 1) { now += 0.5; s.step(0.1); } assert.ok(s.state.here, "two pictures a second: the children lag behind their own song"); assert.ok(Math.abs(s.state.song - now) < 0.01);
  const b = readFileSync(new URL("../mini-sim/assets/tale-choir.mp3", import.meta.url)); assert.ok(b.length > 2e5 && b.length < 5e5, "the record is not a light copy: " + b.length); assert.equal(b[0], 0xff, "not an mp3");
});

// BUG-139, owner 30.12.2026: "First Planet is how everything lives on a planet, space is space".
test("out of space only the ball is seen, on the ground nothing of the port; up again one is in space at once, before the whole planet", () => {
  const g = land({}), group = g.w.runtime.scene.getObjectByName("tale-ticket"), pad = g.w.runtime.scene.getObjectByName("sector-landing-site"); assert.ok(group.visible && pad.visible); g.run(1); assert.ok(g.go(() => g.tale.ship(), 12, 90) || g.S.canBoard()); g.S.board();
  const s = g.w.ship; for (let i = 0; i < 200 && g.S.current().landed; i += 1) { const p = s.position.clone(); s.position.addScaledVector(g.tale.ship(), 0.4); g.S.update(1 / 30, p); } for (let i = 0; i < 3; i += 1) g.S.update(1 / 30, s.position.clone());
  assert.equal(g.S.current().landed, false); assert.equal(group.visible, false, "the ground hangs in space"); assert.equal(pad.visible, false); assert.deepEqual([...s.position.toArray()], [0, 0, -140]);
});
test("the first chapter may be passed with one press, and without a record it goes by the clock", () => {
  const g = land({}); g.run(3); assert.equal(g.save.step, 0); g.tick({ jump: true }); g.run(0.2); assert.equal(g.save.step, 1); assert.equal(g.state.film, null);
});
test("the ships of the port do not stand in one another", () => {
  const w = {}; w.window = w; vm.runInContext(read("star-base.js"), vm.createContext(w)); const L = [[104, 22, 60, 0, 0, -34, 0.5], [62, 16, 40, -10, -13, 8, 0.35], [46, 14, 20, 34, 12, 4, 1.2], [30, 9, 16, -46, -4, -8, 0.8], [18, 6, 10, 12, -6, 24, 0.5]].map(([a, b, c, x, y, z, turn]) => ({ x, y, z, turn, size: { x: a, y: b, z: c } }));
  w.BCMStarBase.apart(L); const was = JSON.stringify(L); w.BCMStarBase.apart(L); assert.equal(JSON.stringify(L), was, "they still push one another"); assert.deepEqual([L[0].x, L[0].z], [0, -34], "the biggest one moves");
});
// BUG-143, owner 31.12.2026: "this text is in the song already, let him sing… and let us sit in that seat after all, and not in the doorway".
test("the first ride goes by the owner's song: one inspector strolls by, the other asks, waits for the ticket and goes at his own words", () => {
  const w = { performance, console, Math }; w.window = w; const c = vm.createContext(w); for (const f of ["tale-voice.js", "tale-train.js"]) vm.runInContext(read(f), c); const V = w.BCMTaleVoice.CAR, said = []; let line = null, at = 0, quiet = false;
  const t = w.BCMTaleTrain.build({ calm: true, say: (n) => said.push(n), hint() {}, bed() {}, quiet: () => quiet, record: (n) => { line = n; at = 0; return true; }, recordAt: (n) => (line === n ? at : null), times: { ...V, papers: V.lines.papers[1] - 0.4 } });
  t.enter(); t.state.seated = true; const z = t.bayZ(t.girlBay), log = {}; for (let i = 0; i < 30 * 165; i += 1) { if (i === 60) quiet = true; if (line) { at += 1 / 30; if (at >= V.lines[line][1] - V.lines[line][0]) line = null; } t.step(1 / 30, 0.3, z, 0); const S = t.state; if (S.song?.part === "papers" && S.guard && !log.easy) log.easy = at; if (S.act === "question" && !log.ask) { log.ask = at; log.z = S.guard.z; } if (S.shown && !log.show) log.show = at; if (S.guard?.passed && S.guard.kind === "careful" && !log.go) log.go = at; if (S.act === "after" && !log.after) log.after = i / 30; if (S.act === "beasts") break; }
  assert.ok(log.easy > 15 && Math.abs(log.ask - V.ASK) < 0.5 && Math.abs(log.show - V.SHOW) < 0.5 && Math.abs(log.go - V.GO) < 0.5, JSON.stringify(log)); assert.ok(Math.abs(log.z - z) < 0.3, "he does not come up to the seat"); assert.ok(log.after > 100, "the lamps go out over the song"); assert.deepEqual(said, ["beasts"], "written words over the voice: " + said);
  const b = readFileSync(new URL("../mini-sim/assets/tale-car.mp3", import.meta.url)); assert.ok(b.length > 8e5 && b.length < 1.2e6, "the record is not a light copy");
});
test("one rides in the seat by the window; a step lifts one up between the seats, and in the dark she slides down by herself", () => {
  const g = land({}); play(g, 1); g.tale.board(); g.run(12, () => !g.state.shot); const T = g.tale.train; assert.equal(T.state.seated, true); g.run(2); assert.ok(Math.abs(g.tale.inCar().x + 1.02) < 0.05, "not in the seat"); g.tick({ ahead: 1 }); assert.equal(T.state.seated, false); g.run(0.3); assert.ok(T.inGap(g.tale.inCar().x), "stands in the way of the inspectors"); g.S.board(true);
});
test("one beast, one drop of acid: he goes off soon, the floor melts slowly, the gum lies near and holds, the panel gives air, a kick from behind stuns him", () => {
  const w = { Math, console }; w.window = w; vm.runInContext(read("tale-train.js"), vm.createContext(w)); const said = [], t = w.BCMTaleTrain.build({ say: (n) => said.push(n), bed() {}, random: () => 0.9 }), S = t.state, D = 1 / 30; t.enter(); S.kinds = []; S.wait = 0; S.song = null;
  for (let i = 0; i < 30 * 40 && S.act !== "beasts"; i += 1) t.step(D, 0, 10.6, 0); assert.equal(S.act, "beasts"); assert.equal(S.beasts.length, 1, "two are too many"); assert.ok(S.sweets.length > 8, "no trail to Ded Moroz");
  let i = 0; for (; i < 30 * 60 && !S.hole; i += 1) t.step(D, 0.95, 1.2, 0); assert.ok(S.hole, "no drop"); const b = S.beasts[0]; let away = 0; for (let k = 0; k < 30 * 20 && !away; k += 1) { t.step(D, 0.95, 1.2, 0); if (Math.abs(b.z - S.hole.z) > 4) away = k / 30; }
  assert.ok(away > 0 && away < 6, "he stands over the hole: " + away); assert.ok(S.air > 0.9 && S.hole.eaten < 0.6, "too fast: " + S.air + " " + S.hole.eaten);
  t.step(D, S.gum.x, S.gum.z, 1); assert.ok(S.gum.got && said.includes("gum")); for (let k = 0; k < 12; k += 1) t.step(D, S.hole.x, S.hole.z, 0); assert.ok(S.hole.shut === 0 && S.fix > 0.1, "it is not held but clicked"); for (let k = 0; k < 30; k += 1) t.step(D, S.hole.x, S.hole.z, 0); assert.ok(S.hole.shut > 0 && said.includes("mended"), "the gum does not hold"); const air = S.air; for (let k = 0; k < 30; k += 1) t.step(D, 0.95, 1.2, 0); assert.ok(S.air >= air && S.air > 0.99, "the air does not come back");
  S.hole.shut = 0; S.gum.used = false; S.airs = [0.4, 0.4, 0.4, 0.4, 0.4]; for (let k = 0; k < 3; k += 1) t.step(D, S.panel.x * 1.1, S.panel.z, 0); assert.ok(Math.max(...S.airs) > 0.7 && said.includes("vent") && S.panel.lit === 0, "the panel gives nothing"); b.z = 3; b.way = -1; b.look = 0; b.sniff = 0; assert.equal(t.kick(0, 4.2, -1), "back"); assert.ok(b.stun > 2);
});
test("under the seat one crawls from one end to the other; after the empty stop the ride goes on in the dark, without papers and song", () => {
  const w = { Math, console }; w.window = w; vm.runInContext(read("tale-train.js"), vm.createContext(w)); const t = w.BCMTaleTrain.build({ say() {}, bed() {}, random: () => 0.9 }), S = t.state, D = 1 / 30, came = t.bayZ(t.bayOf(6)); t.enter(); t.resume(); assert.equal(S.song, null); assert.ok(S.sweets.length > 8 && S.sat); let n = 0; for (; n < 30 * 12 && S.act !== "beasts"; n += 1) t.step(D, 0, 10.6, 0); assert.equal(S.act, "beasts"); assert.ok(n < 30 * 6, "too long: " + n / 30); assert.equal(S.air, 1); assert.equal(S.hole, null);
  for (let i = 0; i < 40; i += 1) t.step(D, 0.95, came + 0.5, 0); assert.ok(Math.abs(S.crawl - 0.5) < 1e-9, "she lies not where she crept in"); t.crawl(-0.2); assert.ok(Math.abs(S.crawl - 0.25) < 1e-9); for (let i = 0; i < 20; i += 1) t.crawl(-0.2); assert.ok(S.crawl >= -0.93, "through the wall"); for (let i = 0; i < 30; i += 1) t.step(D, 0, came - 0.3, 0); for (let i = 0; i < 40; i += 1) t.step(D, -0.95, came - 0.3, 0); assert.ok(Math.abs(S.crawl + 0.3) < 1e-9, "the next time she lies where she comes the next time");
});
test("the damage goes by stages, the air by sections, and who waits for the second safe window still mends it with five seconds to spare", async () => {
  const { play, limit } = await import("../tools/tale-bench/balance.mjs"), L = limit(); assert.ok(L.end > 45 && L.end < 100, "no danger or no chance: " + JSON.stringify(L)); assert.ok(L.air60 < L.air30 && L.air30 < L.end); for (const side of [-1, 1]) for (const bay of [3, 6]) { const p = play({ bay, side, window: 2 }); assert.equal(p.over, "mended", JSON.stringify(p)); assert.ok(L.end - p.done >= 5, "too short: " + JSON.stringify([p, L])); assert.ok(p.slit > 4, "the air goes before the slit is seen"); }
  const w = { Math, console }; w.window = w; vm.runInContext(read("tale-train.js"), vm.createContext(w)); const t = w.BCMTaleTrain.build({ say() {}, bed() {}, random: () => 0.9 }), S = t.state, D = 1 / 30; t.enter(); t.resume(); for (let i = 0; i < 400 && S.act !== "beasts"; i += 1) t.step(D, 0, 10.6, 0); for (let i = 0; i < 1800 && !S.hole; i += 1) t.step(D, 0.95, 1.2, 0); const seen = []; for (let i = 0; i < 30 * 30; i += 1) { S.beasts[0].z = 8.9; S.beasts[0].rest = 5; t.step(D, 0.95, 1.2, 0); if (seen.at(-1) !== S.hole.stage) { seen.push(S.hole.stage); if (S.hole.stage === "slit") assert.ok(Math.min(...S.airs) > 0.999, "it leaks before there is a slit"); } } assert.deepEqual(seen, ["spot", "soft", "slit", "hole"]);
  const bad = t.sectionOf(S.hole.z); assert.ok(S.airs[bad] < S.airs[(bad + 2) % 5] - 0.1, "one air for all: " + S.airs); S.hole.shut = 0.01; const order = []; for (let i = 0; i < 30 * 40; i += 1) { S.beasts[0].z = 8.9; t.step(D, 0.95, 1.2, 0); S.airs.forEach((a, k) => { if (a >= 1 && !order.includes(k)) order.push(k); }); } assert.ok(S.airs.every((a) => a > 0.99), "the vents do not fill it");
});
