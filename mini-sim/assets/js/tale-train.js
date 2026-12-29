/* What happens in the carriage (the owner, 29.12.2026: "в вагоне должна быть игра в стиле хоррора… надо прятаться или показывать билет, смотря какая
 * ситуация… мы же едем с зайцами"). First the inspectors ask, and the ticket is shown. Then the lamps go out, and it is not people who walk the
 * aisle but big careful beasts: between the seats one is low and still, in the aisle one is seen in the light of their eyes. Nobody loses:
 * who is found begins again from the last seats. At the far wall the hare points at the sack, Ded Moroz dozes beside it and knows nothing.
 * The rules live without pictures and sound, so they can be tried by a test. root.BCMTaleTrain.build(kit) →
 * { enter, step(dt, x, z, speed), walls(x, z), goal, show, view, state, … }. kit: { car, say(name), hint(text), random, calm }. */
(function (root) {
  "use strict";
  var BAY = 2.4, BAYS = 10, HALF = 12, START = 10.6, AISLE = 0.5, DEEP = 1.18, GAP = 0.36, LAST = -10.8;
  // The seats look at one another over each window; between them is the place to hide.
  function bayOf(z) { return Math.max(0, Math.min(BAYS - 1, Math.floor((z + HALF) / BAY))); }
  function bayZ(i) { return (i + 0.5) * BAY - HALF; }
  function inGap(x) { return Math.abs(x) > AISLE + 0.1; }
  var ROUTES = [{ from: -8.4, to: 0.6, at: -4.0, way: -1 }, { from: -0.6, to: 9.0, at: 1.2, way: -1 }], WALK = 0.95, SEES = 6.2;
  function build(kit) {
    var car = kit.car || null, S = { act: "", t: 0, seen: 0, shown: false, danger: 0, low: 0, dim: 1, guards: [], beasts: [], safe: START, hush: 0, heart: 0 }, rides = null, last = { x: 0, z: START };
    function set(act) { S.act = act; S.t = 0; }
    function enter() { S.seen = 0; S.shown = false; S.danger = S.low = 0; S.dim = 1; S.safe = START; S.guards = [{ x: 0.24, z: -11.4 }, { x: -0.24, z: -13.2 }]; S.beasts = []; S.frost = -14; S.sat = false; set("papers"); people(); }
    // Out of the way of the seats: along the aisle, or between two of them, never through one.
    function walls(x, z, was) {
      z = Math.max(-HALF + 0.75, Math.min(HALF - 0.9, z)); var c = bayZ(bayOf(z)), side = Math.min(Math.abs(x), DEEP) * (x < 0 ? -1 : 1);
      if (Math.abs(x) <= AISLE) return { x: x, z: z }; if (Math.abs(z - c) <= GAP) return { x: side, z: z };
      if (was && Math.abs(was.x) > AISLE) return { x: side, z: c + Math.max(-GAP, Math.min(GAP, z - c)) }; return { x: AISLE * (x < 0 ? -1 : 1), z: z };
    }
    function goal() { return S.act === "beasts" ? { x: 0, z: LAST + 0.9 } : S.act === "hare" ? { x: 0.62, z: LAST } : null; }
    function show() { if (S.act !== "question" || S.shown || S.t < 0.8) return false; S.shown = true; S.t = 100; kit.say("smile"); return true; }
    function wake() { S.beasts = ROUTES.map(function (r) { return { z: r.at, way: r.way, rest: 0, look: 0, stride: 0 }; }); }
    function step(dt, x, z, speed) {
      var i; S.t += dt; S.heard = null;
      if (S.act === "papers") {
        if (S.t > 5) S.guards.forEach(function (g, k) { var to = z - 1.7 - k * 1.5; g.z += Math.min(1.45 * dt, Math.max(0, to - g.z)); g.walks = to - g.z > 0.02; });
        if (S.t > 5 && S.guards[0].z >= z - 1.75) { set("question"); S.shown = false; kit.say("question"); }
      } else if (S.act === "question") {
        S.guards.forEach(function (g) { g.walks = false; }); if (!S.shown && S.t > 9) show();
        if (S.shown && S.t > 103.2) { set("after"); }
      } else if (S.act === "after") {
        // He goes on; from the far door comes Ded Moroz with his sack and sits down.
        S.guards.forEach(function (g, k) { g.walks = true; g.x += ((k ? -0.40 : 0.40) - g.x) * Math.min(1, dt * 3); g.z += 1.5 * dt; }); S.frost = Math.min(LAST - 0.1, S.frost + 0.95 * dt); if (S.frost >= LAST - 0.15) S.sat = true;
        S.dim = S.t > 8.6 ? Math.max(0, 1 - (S.t - 8.6) / 1.2) * (Math.sin(S.t * 41) * Math.sin(S.t * 23) > -0.2 ? 1 : 0.25) : 1; if (S.t > 10.4) { S.sat = true; S.dim = 0; S.guards = []; wake(); set("beasts"); S.told = 0; kit.say("beasts"); people(); }
      } else if (S.act === "beasts") {
        S.dim = 0.055 + 0.05 * Math.max(0, Math.sin(S.t * 1.7) * Math.sin(S.t * 7.3)); if (!S.told && S.t > 15.4) { S.told = 1; kit.say("low"); }
        if (inGap(x) || z > 9.7) S.safe = inGap(x) ? bayZ(bayOf(z)) : START; var worst = 0, hit = false;
        for (i = 0; i < S.beasts.length; i += 1) {
          var b = S.beasts[i], r = ROUTES[i]; if (b.rest > 0) { b.rest -= dt; if (b.rest <= 0) b.way = -b.way; } else { b.z += b.way * WALK * dt; b.stride += dt; if (b.way > 0 && b.z >= r.to || b.way < 0 && b.z <= r.from) b.rest = 1.5; }
          var d = (z - b.z) * b.way, near = Math.abs(z - b.z), hidden = inGap(x), rate = -0.75;
          if (z <= 9.7) { if (!hidden && near < 0.95) hit = true; if (!hidden && d > 0 && d < SEES) rate = 0.45 + 1.7 * (1 - d / SEES); else if (hidden && near < 1.5 && speed > 0.55) rate = 1.0; else if (!hidden && near < 2.4 && speed > 1.9) rate = 0.7; }
          b.look = rate > 0 ? Math.min(1, b.look + rate * dt) : Math.max(0, b.look + rate * dt); worst = Math.max(worst, b.look); S.heart = Math.max(S.heart, near < 5 ? 1 - near / 5 : 0);
        }
        S.danger = worst; if (hit || worst >= 1) { S.seen += 1; S.danger = 0; S.hush = 1.6; wake(); var back = Math.min(START, S.safe + (Math.abs(z - S.safe) < 0.4 ? BAY : 0)); S.beasts.forEach(function (q, k) { if (Math.abs(q.z - back) < 5) { q.z = Math.abs(ROUTES[k].from - back) > Math.abs(ROUTES[k].to - back) ? ROUTES[k].from : ROUTES[k].to; q.way = q.z === ROUTES[k].from ? 1 : -1; } }); kit.say("seen"); return { back: { x: back > 9.7 ? 0 : AISLE + 0.35, z: back } }; }
        if (z < LAST + 1.5) { set("hare"); S.danger = 0; kit.say("hare"); people(); return { hare: true }; }
      } else if (S.act === "hare") { S.dim += (0.42 - S.dim) * Math.min(1, dt * 0.8); S.beasts.forEach(function (q, k) { q.z = Math.min(9.4 - k * 3, q.z + WALK * dt); q.way = 1; q.rest = 0; q.look = 0; q.stride += dt; }); if (S.t > 3 && Math.hypot(x - 0.62, z - LAST) < 0.62) { set("sack"); return { sack: true }; } }
      else if (S.act === "carried") { S.dim += (0.9 - S.dim) * Math.min(1, dt); }
      S.heart = Math.max(0, S.heart - dt * 0.6); S.hush = Math.max(0, S.hush - dt); S.low += (((S.act === "beasts" || S.act === "hare") && inGap(x) ? 1 : 0) - S.low) * Math.min(1, dt * 5); last.x = x; last.z = z; return null;
    }

    // ── Who is seen ───────────────────────────────────────────────────────────────────────────────────────────────────────────
    var GIRL = 7;   // the bay of the window where the girl sits
    function cast() {
      if (rides || !car || !car.state.ready) return; var g = bayZ(GIRL); rides = { all: [], sit: [] };
      function sit(o) { if (o) { rides.sit.push(o); rides.all.push(o); } return o; } function extra(o) { if (o) rides.all.push(o); return o; }
      rides.girl = sit(car.who("girl", -1.24, g - 0.40, 0.045, 0.12)); [["man", 1.16, g - 0.42, 0], ["lady", 1.16, g + 0.42, Math.PI], ["lady", -1.16, bayZ(5) - 0.42, 0], ["man", -1.16, bayZ(5) + 0.42, Math.PI], ["man", 1.16, bayZ(3) - 0.42, 0], ["lady", 1.16, bayZ(3) + 0.42, Math.PI]].forEach(function (p) { sit(car.who(p[0], p[1], p[2], -0.035, p[3])); });
      rides.guards = [extra(car.who("inspector", 0, -14, 0.02, 0)), extra(car.who("inspector", 0, -14, 0.02, 0))]; rides.beasts = [extra(car.who("beast", 0, -14, 0.02, 0)), extra(car.who("beast", 0, -14, 0.02, 0))]; rides.hare = extra(car.who("hare", -0.98, LAST + 0.02, 0.02, 1.15)); rides.frost = extra(car.who("frost", 0, -14, 0.02, 0)); rides.moroz = extra(car.who("moroz", 1.14, LAST - 0.42, -0.09, 0)); rides.sack = extra(car.who("sack", 0.92, LAST + 0.05, 0.02, -0.5));
      (kit.kids ? kit.kids() : []).forEach(function (k) { var at = { ryzhik: [-1.36, g - 1.50, 0.46, 0.18], dreda: [-0.86, g - 1.52, 0.34, 0.10], zara: [-1.40, g + 0.60, 0.40, 1.05], mishka: [-0.92, g + 0.68, 0.44, 1.35] }[k.spec.name]; if (at) { var o = sit(car.borrow(k.head, k.body, k.spec, at[0], at[1], at[2], at[3])); o.sings = true; } });
      var t = car.ticket(); if (t) { t.position.copy(car.place(-1.21, 0.885, g - 0.065)); t.quaternion.copy(car.turn(-1.21, g)).multiply(kit.spin(-0.35, 0.30, 0.03)); } people();
    }
    function people() {
      if (!rides) return; var dark = S.act === "beasts" || S.act === "hare" || S.act === "sack" || S.act === "carried"; rides.sit.forEach(function (o) { o.hold.visible = !dark; }); var t = car.ticket(); if (t) t.visible = !dark; rides.hare.hold.visible = dark; rides.beasts.forEach(function (o) { o.hold.visible = dark; }); rides.guards.forEach(function (o) { o.hold.visible = !dark; });
    }
    var clock = 0;
    function draw(dt, eye) {
      cast(); if (!rides) return; clock += dt; car.dim.value = S.dim; var t = clock, dark = S.act === "beasts" || S.act === "hare";
      rides.sit.forEach(function (o, i) { if (o.sings) { o.k.turnTo = 0.2 * Math.sin(t * 0.5 + i); o.k.step(dt, kit.loud ? kit.loud(t - i * 0.1) : 0.3 + 0.3 * Math.sin(t * 5 + i)); } else { o.k.joy = o === rides.girl ? 0.5 : 0.25; o.k.nodTo = 0.18; o.k.turnTo = 0.12 * Math.sin(t * 0.4 + i * 2); o.k.step(dt, 0); } });
      function walk(o, x, z, yaw, goes, tempo) { o.hold.visible = z > -HALF - 0.2 && z < HALF + 0.2; car.put(o, x, z, 0.02 + (goes ? Math.abs(Math.sin(t * tempo)) * 0.028 : 0), yaw + (goes ? Math.sin(t * tempo) * 0.05 : 0)); o.k.joy = goes ? 0.1 : 0.4; o.k.step(dt, 0); }
      if (!dark) rides.guards.forEach(function (o, i) { var g = S.guards[i]; if (!g) { o.hold.visible = false; return; } walk(o, g.x, g.z, 0, g.walks, 5.2); if (S.act === "question") o.k.nodTo = S.shown ? 0.25 : 0.10; });
      if (S.act === "after" && !S.sat) { walk(rides.frost, 0, S.frost, 0, true, 4.4); if (rides.frost.hold.visible) { rides.sack.hold.visible = true; car.put(rides.sack, 0.36, S.frost - 0.40, 0.62 + Math.abs(Math.sin(t * 4.4)) * 0.05, 0.4); } else rides.sack.hold.visible = false; } else if (S.act !== "carried") rides.frost.hold.visible = false;
      rides.moroz.hold.visible = S.sat && S.act !== "carried"; if (S.act !== "after" || S.sat) { rides.sack.hold.visible = S.act !== "carried" && (S.sat || S.act === "hare" || S.act === "sack"); if (rides.sack.hold.visible) car.put(rides.sack, 0.92, LAST + 0.05, 0.02, -0.5); } if (rides.moroz.hold.visible) { rides.moroz.k.joy = 0.35; rides.moroz.k.nodTo = 0.34; rides.moroz.k.uniforms.blink.value = 1; rides.moroz.k.next = 9; rides.moroz.k.step(dt, 0.05 + 0.05 * Math.sin(t * 1.3)); rides.moroz.k.uniforms.blink.value = 1; }
      if (rides.hare.hold.visible) { rides.hare.k.joy = 0.8; rides.hare.k.nodTo = S.act === "hare" ? 0.22 * Math.max(0, Math.sin(S.t * 3)) : 0; rides.hare.k.turnTo = S.act === "hare" ? (Math.sin(S.t * 1.1) > 0 ? 0.5 : -0.1) : 0.2; rides.hare.k.step(dt, 0); } rides.sack.k.joy = S.act === "sack" ? 1.5 : 0.1; rides.sack.k.step(dt, 0);
      var lit = null; rides.beasts.forEach(function (o, i) { var b = S.beasts[i]; if (!b || !dark) { o.hold.visible = false; return; } o.hold.visible = true; var turn = b.rest > 0 ? (1 - b.rest / 1.5) * Math.PI : 0, yaw = (b.way > 0 ? 0 : Math.PI) + turn, pace = Math.sin(b.stride * 4.2); car.put(o, 0, b.z, 0.02 + Math.abs(pace) * 0.030, yaw + pace * 0.035); o.k.joy = 0.12; o.k.nodTo = 0.10 + 0.10 * Math.sin(b.stride * 2.1) - 0.22 * b.look; o.k.turnTo = b.look > 0.05 ? Math.max(-0.5, Math.min(0.5, (last.x) * 0.6 * b.way)) : 0.42 * Math.sin(b.stride * 0.9); o.k.step(dt, 0); o.k.uniforms.glow.value = 0.2 + 1.8 * b.look; if (!lit || Math.abs(b.z - last.z) < Math.abs(lit.z - last.z)) lit = b; });
      // One light more: the ticket in the bright carriage, the eyes of the nearest beast in the dark one.
      if (lit) { car.page.value.set(1.0, 0.70, 0.22).multiplyScalar(1.5 + 1.6 * lit.look); car.pageAt.value.copy(car.world(0, 0.92, lit.z + lit.way * 1.75)); } else { car.page.value.set(1.0, 0.72, 0.28).multiplyScalar(1.7); car.pageAt.value.copy(car.world(-1.20, 0.90, bayZ(GIRL))); }
      if (S.act === "carried") { var k = Math.min(1, S.t / 8), z = LAST + 0.2 + k * 7.4; walk(rides.frost, 0, z, 0, true, 4.4); rides.sack.hold.visible = true; car.put(rides.sack, 0.40, z - 0.42, 0.66 + Math.abs(Math.sin(t * 4.4)) * 0.05, 0.4); }
      car.step(dt);
    }
    return { state: S, enter: enter, step: step, walls: walls, goal: goal, show: show, draw: draw, people: people, bayZ: bayZ, bayOf: bayOf, inGap: inGap, girlBay: GIRL, carried: function () { set("carried"); S.beasts = []; people(); }, START: START, LAST: LAST,
      // Where to hide now, for the hint and for the test: the nearest gap that no beast is about to reach.
      hide: function (z) { var i = bayOf(z); return { x: AISLE + 0.45, z: bayZ(i) }; },
      // Would somebody in the aisle at z be seen within the next seconds?
      watched: function (z, ahead) { return S.act === "beasts" && z <= 9.7 && S.beasts.some(function (b) { var way = b.rest > 0 ? -b.way : b.way, d = (z - b.z) * way; return Math.abs(z - b.z) < 1.6 + (ahead || 0) || d > 0 && d < SEES + 0.6 + (ahead || 0); }); } };
  }

  // ── What is heard: the train under the floor, a heart, heavy steps. Soft, made of noise and low tones, and silent with the music ─────────────
  function sounds() {
    var C = null, out = null, rail = null, low = null, S = { knock: 0, beat: 0, step: 0 };
    function start() { if (C) return C.state !== "closed"; var A = root.AudioContext || root.webkitAudioContext; if (!A) return false; try { C = new A(); out = C.createGain(); out.gain.value = 0; out.connect(C.destination); var n = C.sampleRate * 3, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0), x = 0; for (var i = 0; i < n; i += 1) { x = (x + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = x * 3.2 * Math.min(1, i / 4000, (n - i) / 4000); } rail = C.createBufferSource(); rail.buffer = b; rail.loop = true; low = C.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 170; rail.connect(low); low.connect(out); rail.start(); } catch (e) { C = null; return false; } return true; }
    function thud(freq, loud, long, bend) { if (!C) return; var o = C.createOscillator(), g = C.createGain(), t = C.currentTime; o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * bend), t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g); g.connect(out); o.start(t); o.stop(t + long + 0.05); }
    return {
      step: function (dt, on, heart, tread) {
        if (on && !start()) return; if (!C) return; var g = root.BCMGameAudio, quiet = g && g.isMuted && g.isMuted(null), v = g && g.volume ? Number(g.volume()) : 0.42; out.gain.value += ((on && !quiet ? Math.min(1, v * 1.5) : 0) - out.gain.value) * Math.min(1, dt * 3); if (!on || quiet) return; if (C.state === "suspended") C.resume().catch(function () { /* waits for a touch */ });
        S.knock += dt; if (S.knock > 1.36) { S.knock = 0; thud(74, 0.22, 0.16, 0.5); setTimeout(function () { thud(66, 0.18, 0.16, 0.5); }, 170); }
        if (heart > 0.03) { S.beat += dt * (0.9 + heart * 1.4); if (S.beat > 1) { S.beat = 0; thud(52, 0.20 + heart * 0.5, 0.20, 0.6); setTimeout(function () { thud(46, 0.12 + heart * 0.34, 0.22, 0.6); }, 190); } }
        if (tread > 0.02) { S.step += dt; if (S.step > 0.75) { S.step = 0; thud(38, 0.25 + tread * 0.7, 0.34, 0.55); } }
      },
      stop: function () { if (out) out.gain.value = 0; }, dispose: function () { if (C) { try { C.close(); } catch (e) { /* closed */ } C = null; } }
    };
  }
  root.BCMTaleTrain = { build: build, sounds: sounds, bayZ: bayZ, ROUTES: ROUTES };
})(typeof window !== "undefined" ? window : globalThis);
