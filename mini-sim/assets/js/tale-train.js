/* What happens in the carriage (the owner, 29.12.2026: "в вагоне должна быть игра в стиле хоррора… надо прятаться или показывать билет, смотря какая
 * ситуация… мы же едем с зайцами"). First the inspectors ask, and the ticket is shown. Then the lamps go out, and it is not people who walk the
 * aisle but big careful beasts: between the seats one is low and still, in the aisle one is seen in the light of their eyes. Nobody loses:
 * who is found begins again from the last seats. And there, bent down to the very floor, one suddenly sees under the seat across the aisle the hare,
 * who has been sitting there all the time, and the sack that lies beside him; Ded Moroz dozes above and knows nothing. ("Мешок должен валяться
 * под сиденьем… и она такая, хопа.") The inspectors are of three kinds: one does not care, one asks, and before the third it is better to hide:
 * he puts off the train at an empty stop in space.
 * The rules live without pictures and sound, so they can be tried by a test. root.BCMTaleTrain.build(kit) →
 * { enter, step(dt, x, z, speed), walls(x, z), goal, show, view, state, … }. kit: { car, say(name), hint(text), random, calm }. */
(function (root) {
  "use strict";
  var BAY = 2.4, BAYS = 10, HALF = 12, START = 10.6, AISLE = 0.5, DEEP = 1.18, GAP = 0.36, SPOT = 2;
  // The seats look at one another over each window; between them is the place to hide.
  function bayOf(z) { return Math.max(0, Math.min(BAYS - 1, Math.floor((z + HALF) / BAY))); }
  function bayZ(i) { return (i + 0.5) * BAY - HALF; }
  function inGap(x) { return Math.abs(x) > AISLE + 0.1; }
  var ROUTES = [{ from: -8.4, to: 0.6, at: -4.0, way: -1 }, { from: -0.6, to: 9.0, at: 1.2, way: -1 }], WALK = 0.95, SEES = 6.2;
  // Whom one meets on which ride.
  var RIDES = [["easy", "careful"], ["strict"], ["careful"], ["easy", "strict"]], PACE = { easy: 1.7, careful: 1.35, strict: 1.15 };
  function build(kit) {
    var car = kit.car || null, LAST = bayZ(SPOT), S = { act: "", t: 0, seen: 0, shown: false, danger: 0, low: 0, dim: 1, guard: null, kinds: [], beasts: [], safe: START, heart: 0, ride: 0, still: 0 }, rides = null, last = { x: 0, z: START };
    function set(act) { S.act = act; S.t = 0; }
    function enter() { S.shown = false; S.danger = S.low = S.heart = S.still = 0; S.dim = 1; S.safe = START; S.guard = null; S.kinds = RIDES[S.ride % RIDES.length].slice(); S.ride += 1; S.beasts = []; S.frost = -11.7; S.haul = { gait: 0.3, speed: 0, rest: 0, done: false }; S.sat = S.low1 = false; S.wait = 4; set("papers"); kit.bed("calm"); S.song = S.ride === 1 && kit.record && kit.times ? { part: "wait", t: 0, easy: 0 } : null; people(); }
    // Out of the way of the seats: along the aisle, or between two of them, never through one. Ded Moroz sits on the right in his bay.
    function walls(x, z, was) {
      z = Math.max(-HALF + 0.75, Math.min(HALF - 0.9, z)); var i = bayOf(z), c = bayZ(i), side = Math.min(Math.abs(x), DEEP) * (x < 0 ? -1 : 1);
      if (i === SPOT && S.sat && x > AISLE) return { x: S.act === "hare" ? Math.min(x, 0.60) : AISLE, z: z };
      if (Math.abs(x) <= AISLE) return { x: x, z: z }; if (Math.abs(z - c) <= GAP) return { x: side, z: z };
      // Bent to the floor one gets under the seats too, on both sides of the gap.
      if (was && Math.abs(was.x) > AISLE) { var deep = S.low > 0.6 && Math.abs(x) > 0.72 ? 0.92 : Math.abs(was.z - c) > GAP + 0.02 ? 0.92 : GAP; return { x: deep > GAP && Math.abs(z - c) > GAP ? Math.max(0.72, Math.abs(side)) * (x < 0 ? -1 : 1) : side, z: c + Math.max(-deep, Math.min(deep, z - c)) }; } return { x: AISLE * (x < 0 ? -1 : 1), z: z };
    }
    function goal() { return S.act === "beasts" ? { x: -0.85, z: LAST } : S.act === "hare" ? { x: 0.58, z: LAST - 0.45 } : null; }
    function show() { if (S.act !== "question" || S.shown || S.t < 0.8) return false; S.shown = true; if (S.song) return true; S.t = 100; kit.say("smile"); return true; }
    function wake() { S.beasts = ROUTES.map(function (r) { return { z: r.at, way: r.way, rest: 0, look: 0, stride: 0, sniff: 0, smelt: false }; }); }
    // Ded Moroz under a heavy sack: every step is a pull, then it lets go; once on the way he stops and throws the sack higher on his back.
    function haul(dt, z, stop) { var h = S.haul; if (h.rest > 0) { h.rest -= dt; h.speed = 0; return z; } if (!h.done && z > stop) { h.done = true; h.rest = 1.35; h.speed = 0; return z; } var p = Math.sin(h.gait); h.speed = 0.80 * (0.22 + 1.56 * p * p); h.gait += h.speed * dt / 0.235; return z + h.speed * dt; }
    function off() { set("off"); S.danger = 0; kit.bed("dark"); return { off: true }; }
    /* The first ride goes by the owner's song: first the people and their papers, meanwhile one inspector strolls by; then the other comes at his own words. at: seconds of the
       line; when the record breaks off, the rules without a song take over. */
    function sung(dt) {
      var G = S.song, C = kit.times; if (G.part === "wait") { if (kit.quiet && !kit.quiet()) return; if (kit.record("papers")) { G.part = "papers"; G.t = 0; } else S.song = null; return; }   // after what is told by the window
      var at = kit.recordAt ? kit.recordAt(G.part) : null, g = S.guard; G.t = at === null ? G.t + dt : at; S.dim += (1 - S.dim) * Math.min(1, dt * 2);
      if (G.part === "papers") {
        if (!G.easy && G.t > 16) { G.easy = 1; S.guard = g = { kind: "easy", x: 0.2, z: -11.2, walks: true, passed: false }; }
        if (g) { g.z += PACE.easy * dt; if (g.z > HALF + 1.2) S.guard = null; }
        if (at === null && G.t > 0.8 || G.t > C.papers) { if (at === null && G.t < C.papers - 1) { S.song = null; S.guard = null; S.wait = 3; return; } if (S.guard) return; if (!kit.record("guards")) { S.song = null; S.kinds = ["careful"]; S.wait = 1; return; } G.part = "guards"; G.t = 0; }
        return;
      }
      if (!g && G.t > C.WALK) S.guard = g = { kind: "careful", x: 0.2, z: -11.2, walks: true, passed: false }; if (!g) return;
      var stop = bayZ(7) - 0.12; if (!g.passed && g.z < stop) { g.z = Math.min(stop, g.z + (stop + 11.2) / (C.ASK - C.WALK) * dt); g.walks = g.z < stop; if (!g.walks) { set("question"); S.shown = false; } }
      if (S.act === "question") { if (!S.shown && G.t > C.SHOW) S.shown = true; if (G.t > C.GO) { g.passed = true; g.walks = true; set("papers"); } }
      if (g.passed) { g.z += PACE.careful * dt; if (g.z > HALF + 1.2) { S.guard = null; S.song = null; S.kinds = []; S.wait = 1.5; } }
    }
    function step(dt, x, z, speed) {
      var i, g = S.guard, hidden = inGap(x); S.t += dt; S.still = speed < 0.3 ? S.still + dt : 0;
      if (S.song) { sung(dt); last.x = x; last.z = z; return null; }
      if (S.act === "papers") {
        S.wait -= dt; S.dim += (1 - S.dim) * Math.min(1, dt * 2);
        if (!g) {
          if (S.wait > 0) return null; if (!S.kinds.length) { set("after"); return null; }
          S.guard = g = { kind: S.kinds.shift(), x: 0.2, z: -11.2, walks: true, passed: false }; if (g.kind === "strict") kit.say("hide");
        }
        // Before the third kind the lamps are afraid.
        if (g.kind === "strict") { S.dim = 0.45 + 0.30 * Math.sin(S.t * 13) * Math.sin(S.t * 5.1); S.heart = Math.max(S.heart, 1 - Math.min(1, Math.abs(z - g.z) / 9)); }
        g.z += PACE[g.kind] * dt; g.walks = true; if (g.passed) { g.x += ((g.z < z + 1 ? -0.42 * (x < 0 ? -1 : 1) : 0.2) - g.x) * Math.min(1, dt * 3); if (g.z > HALF + 1.2) { S.guard = null; S.wait = 2.5; } return null; }
        if (g.z >= z - (S.seated ? 0.12 : 1.75)) {   // to the one who sits he comes up to the very seat
          if (g.kind === "easy") { g.passed = true; if (!hidden) kit.say("easy"); }
          else if (g.kind === "careful") { set("question"); S.shown = false; g.walks = false; kit.say("question"); }
          else if (hidden && speed < 0.55) { g.passed = true; kit.say("passed"); }
          else { set("strict"); g.walks = false; kit.say("strict"); }
        }
      } else if (S.act === "question") { if (S.shown) { if (S.t > 103) { g.passed = true; set("papers"); } } else if (S.t > 10) { set("strict"); kit.say("strict"); } }
      else if (S.act === "strict") { S.dim = 0.5 + 0.2 * Math.sin(S.t * 17); if (S.t > 4.2) return off(); }
      else if (S.act === "after") {
        // From the far door comes Ded Moroz with his sack and sits down; then the lamps go out, one breath of light, and again.
        S.frost = Math.min(LAST, haul(dt, S.frost, -8.6)); if (S.frost >= LAST - 0.05 && !S.sat) { S.sat = true; if (kit.hit) kit.hit(1); }
        S.dim = S.t > 8.8 ? Math.max(0, 1 - (S.t - 8.8) / 1.4) * (Math.sin(S.t * 41) * Math.sin(S.t * 23) > -0.2 ? 1 : 0.1) : 1; if (S.t > 10.8) { S.sat = true; S.dim = 0; wake(); set("beasts"); kit.say("beasts"); people(); }
      } else if (S.act === "beasts") {
        // Now and then one lamp tries to come back.
        S.dim = 0.012 + (S.t % 11 < 0.5 && Math.sin(S.t * 60) > 0 ? 0.10 : 0); if (!S.low1 && (hidden && S.t > 12 || S.t > 24)) { S.low1 = true; kit.say("low"); }
        if (hidden || z > 9.7) S.safe = hidden ? bayZ(bayOf(z)) : START; var worst = 0, hit = false, close = 99;
        for (i = 0; i < S.beasts.length; i += 1) {
          var b = S.beasts[i], q = ROUTES[i], near = Math.abs(z - b.z);
          // It stops beside the one who hides, and smells the air.
          if (hidden && near < 0.3 && !b.smelt) { b.smelt = true; b.sniff = 1.9; } if (near > 3) b.smelt = false;
          if (b.sniff > 0) b.sniff -= dt; else if (b.rest > 0) { b.rest -= dt; if (b.rest <= 0) b.way = -b.way; } else { b.z += b.way * WALK * dt; b.stride += dt; if (b.way > 0 && b.z >= q.to || b.way < 0 && b.z <= q.from) b.rest = 1.5; }
          var d = (z - b.z) * b.way, rate = -0.75;
          if (z <= 9.7) { if (!hidden && near < 0.95) hit = true; if (!hidden && d > 0 && d < SEES) rate = 0.35 + 1.35 * (1 - d / SEES); else if (hidden && near < 1.5 && speed > 0.55 && !(S.under > 0.5)) rate = 1.0; else if (!hidden && near < 2.4 && speed > 2.1) rate = 0.7; }
          b.look = rate > 0 ? Math.min(1, b.look + rate * dt) : Math.max(0, b.look + rate * dt); worst = Math.max(worst, b.look); close = Math.min(close, near); S.heart = Math.max(S.heart, near < 5 ? 1 - near / 5 : 0);
        }
        S.tread = Math.max(0, 1 - close / 11); S.danger = worst;
        if (hit || worst >= 1) {
          S.seen += 1; S.danger = 0; wake(); var back = Math.min(START, S.safe + (Math.abs(z - S.safe) < 0.4 ? BAY : 0)); S.beasts.forEach(function (o, k) { if (Math.abs(o.z - back) < 5) { o.z = Math.abs(ROUTES[k].from - back) > Math.abs(ROUTES[k].to - back) ? ROUTES[k].from : ROUTES[k].to; o.way = o.z === ROUTES[k].from ? 1 : -1; } }); kit.say("seen"); var spot = bayOf(back) === SPOT;
          return { back: { x: back > 9.7 ? 0 : (AISLE + 0.35) * (spot ? -1 : 1), z: back } };
        }
        // Low by the floor, and nobody breathing beside: there they are.
        if (hidden && x < 0 && bayOf(z) === SPOT && S.still > 1.4 && S.low > 0.9 && close > 1.8) { set("hare"); S.danger = 0; S.beasts.forEach(function (o) { o.sniff = o.rest = 0; }); kit.say("hare"); people(); return { hare: true }; }
      } else if (S.act === "hare") { S.dim = 0.012; S.tread = 0.15; S.beasts.forEach(function (o, k) { o.z = Math.min(9.4 - k * 3, o.z + WALK * 1.6 * dt); o.way = 1; o.look = 0; o.stride += dt; }); if (S.t > 3 && Math.hypot(x - 0.58, z - (LAST - 0.45)) < 0.62) { set("sack"); return { sack: true }; } }
      else if (S.act === "carried") { S.frost = Math.min(4.2, haul(dt, S.frost, -2.4)); S.dim += (0.9 - S.dim) * Math.min(1, dt); }
      if (S.act !== "beasts" && S.act !== "hare") S.tread = 0;
      S.heart = Math.max(0, S.heart - dt * 0.6); S.under = (S.under || 0) + ((hidden && Math.abs(z - bayZ(bayOf(z))) > GAP + 0.04 ? 1 : 0) - (S.under || 0)) * Math.min(1, dt * 6); S.low += (((S.act === "beasts" || S.act === "hare" || g && g.kind === "strict") && hidden ? 1 : 0) - S.low) * Math.min(1, dt * 4); last.x = x; last.z = z; return null;
    }

    // ── Who is seen ───────────────────────────────────────────────────────────────────────────────────────────────────────────
    var GIRL = 7;   // the bay of the window where the girl sits
    function cast() {
      if (rides || !car || !car.state.ready) return; var g = bayZ(GIRL); rides = { all: [], sit: [] };
      function sit(o) { if (o) { rides.sit.push(o); rides.all.push(o); } return o; } function extra(o) { if (o) rides.all.push(o); return o; }
      rides.girl = sit(car.who("girl", -1.20, g - 0.80, 0.345, 0.10)); [["man", 1.16, g - 0.78, 0], ["lady", 1.16, g + 0.78, Math.PI], ["lady", -1.16, bayZ(5) - 0.78, 0], ["man", -1.16, bayZ(5) + 0.78, Math.PI], ["man", 1.16, bayZ(3) - 0.78, 0], ["lady", 1.16, bayZ(3) + 0.78, Math.PI]].forEach(function (p) { sit(car.who(p[0], p[1], p[2], 0.265, p[3])); });
      rides.guards = [extra(car.who("inspector", 0, -14, 0.02, 0))]; rides.beasts = [extra(car.who("beast", 0, -14, 0.02, 0)), extra(car.who("beast", 0, -14, 0.02, 0))]; rides.hare = extra(car.who("hare", 0.90, LAST - 0.93, 0.03, -Math.PI / 2)); rides.hare.k.group.rotation.x = 0.98; rides.hare.k.group.scale.setScalar(0.94); rides.hare.k.ground = -0.015; rides.frost = extra(car.who("frost", 0, -14, 0.02, 0)); rides.moroz = extra(car.who("moroz", 1.22, LAST - 0.74, 0.21, 0)); rides.sack = extra(car.who("sack", 0.98, LAST - 1.02, 0.02, 0));
      (kit.kids ? kit.kids() : []).forEach(function (k) { var at = { ryzhik: [-1.34, g - 1.54, 0.64, 0.18], dreda: [-0.86, g - 1.56, 0.60, 0.10], zara: [-1.12, g + 0.70, 0.735, 2.30], mishka: [-0.74, g + 0.80, 0.735, 2.62] }[k.spec.name]; if (at) { var o = sit(car.borrow(k.head, k.body, k.spec, at[0], at[1], at[2], at[3])); o.sings = true; } });
      var t = car.ticket(); if (t) { t.position.copy(car.place(-1.17, 1.185, g - 0.465)); t.quaternion.copy(car.turn(-1.21, g)).multiply(kit.spin(-0.35, 0.30, 0.03)); } people();
    }
    function people() {
      if (!rides) return; var dark = S.act === "beasts" || S.act === "hare" || S.act === "sack" || S.act === "carried"; rides.sit.forEach(function (o) { o.hold.visible = !dark && !(S.seated && o === rides.girl); }); var t = car.ticket(); if (t) t.visible = !dark && !S.seated; rides.hare.hold.visible = dark; rides.beasts.forEach(function (o) { o.hold.visible = dark; }); rides.guards.forEach(function (o) { o.hold.visible = !dark; });
    }
    // The sack stands on its own only on the shoulder of Ded Moroz; under the seat it lies on its side, half empty, with its mouth to us.
    function lie() { var g = rides.sack.k.group; g.rotation.x = Math.PI / 2; g.scale.set(0.80, 0.72, 0.68); rides.sack.k.ground = 0.250; }
    // The sack hangs by its neck from his hand over the shoulder, and swings behind him late, as a heavy thing does.
    var swing = { x: 0, z: 0, vx: 0, vz: 0, was: 0, foot: 1, up: 0 };
    function carry(dt, z) {
      var h = S.haul, m = rides.frost, b = rides.sack, g = b.k.group, r = Math.sin(h.gait), foot = r > 0 ? 1 : -1, s = 0.72, u = m.k.uniforms; m.hold.visible = z > -HALF - 0.2; dt = Math.min(0.05, dt);
      if (g.parent !== m.k.group) { m.k.group.add(g); g.scale.setScalar(s); swing.x = swing.z = swing.vx = swing.vz = 0; }
      var lift = h.rest > 0 ? Math.max(0, Math.sin((1.35 - h.rest) / 1.35 * Math.PI * 1.6 - 0.9)) : 0; if (swing.up > 0.5 && lift < 0.2) { swing.vx -= 1.5; hit(1); swing.up = 0; } if (lift > 0.5) swing.up = 1; if (foot !== swing.foot && !(h.rest > 0)) { swing.foot = foot; hit(0.6); swing.vz += foot * 0.5; }
      swing.vx += (-19 * swing.x - 2.0 * swing.vx - Math.max(-6, Math.min(6, (h.speed - swing.was) / Math.max(dt, 0.008))) * 0.75) * dt; swing.vz += (-15 * swing.z - 1.6 * swing.vz) * dt; swing.x = Math.max(-0.4, Math.min(0.4, swing.x + swing.vx * dt)); swing.z = Math.max(-0.3, Math.min(0.3, swing.z + swing.vz * dt)); swing.was = h.speed;
      u.gait.value = h.gait; u.amp.value += ((h.rest > 0 ? 0.12 : 1.15) - u.amp.value) * Math.min(1, dt * 6); m.k.ground = -0.012 - 0.030 * Math.pow(Math.abs(Math.cos(h.gait)), 3) + lift * 0.035; car.put(m, 0, z, 0.02, r * 0.05);
      m.k.group.rotation.x = 0.20 + 0.05 * Math.cos(h.gait * 2) - lift * 0.20 + swing.x * 0.12; m.k.group.rotation.z = -0.10 + r * 0.055 + swing.z * 0.15; m.k.joy = 0.05; m.k.nodTo = -0.06 + lift * 0.25; m.k.turnTo = 0.16; m.k.step(dt, h.rest > 0 ? 0.35 : 0.10 + 0.10 * Math.abs(r));
      g.rotation.set(1.02 + swing.x - lift * 0.35, 0.10, 0.10 + swing.z); var n = g.position.clone().set(0, 0.882 * s, 0).applyEuler(g.rotation); g.position.x = -0.150 - n.x; g.position.z = -0.125 - n.z; b.k.ground = 0.965 + lift * 0.055 - n.y; b.k.joy = 0.05; b.hold.visible = true; g.visible = true;
    }
    function hit(x) { S.thump = Math.max(S.thump || 0, x); if (kit.hit) kit.hit(x); }
    function ground() { var g = rides.sack.k.group; if (g.parent !== rides.sack.hold) { rides.sack.hold.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); } }
    var clock = 0;
    function draw(dt, eye) {
      cast(); if (!rides) return; clock += dt; if (S.seated !== S.sawSeat) { S.sawSeat = S.seated; people(); } car.dim.value = S.dim; var t = clock, dark = S.act === "beasts" || S.act === "hare";
      rides.sit.forEach(function (o, i) { if (o.sings) { o.k.turnTo = 0.2 * Math.sin(t * 0.5 + i); o.k.step(dt, kit.loud ? kit.loud(t - i * 0.1) : 0.3 + 0.3 * Math.sin(t * 5 + i)); } else { o.k.joy = o === rides.girl ? 0.5 : 0.25; o.k.nodTo = 0.18; o.k.turnTo = 0.12 * Math.sin(t * 0.4 + i * 2); o.k.step(dt, 0); } });
      // The step goes by the metres really walked, so that no foot slides.
      function walk(o, x, z, yaw, goes) { var far = Math.abs(z - (o.wasZ === undefined ? z : o.wasZ)), u = o.k.uniforms; o.wasZ = z; if (far < 0.6) o.gait = (o.gait || 0) + far / 0.215; u.gait.value = o.gait || 0; u.amp.value += ((goes ? 1 : 0) - u.amp.value) * Math.min(1, dt * 5); o.hold.visible = z > -HALF - 0.2 && z < HALF + 0.2; car.put(o, x, z, 0.02 + u.amp.value * (0.012 + 0.018 * Math.cos(u.gait.value * 2)), yaw + Math.sin(u.gait.value) * 0.035 * u.amp.value); o.k.joy = goes ? 0.1 : 0.4; o.k.step(dt, 0); }
      var man = rides.guards[0], g = S.guard; if (!g || dark) man.hold.visible = false; else { man.turn = (man.turn || 0) + ((S.seated && S.act === "question" ? -1.45 : 0) - (man.turn || 0)) * Math.min(1, dt * 4); walk(man, g.x, g.z, man.turn, g.walks, g.kind === "strict" ? 3.6 : 5.2); man.k.nodTo = S.act === "question" ? (S.shown ? 0.25 : 0.10) : g.kind === "strict" ? -0.05 : 0.05; man.k.turnTo = g.kind === "easy" ? 0.5 * Math.sin(t * 0.7) : g.kind === "strict" ? 0.35 * Math.sin(t * 1.3) : 0; }
      S.thump = Math.max(0, (S.thump || 0) - dt * 4); if (S.act === "after" && !S.sat) carry(dt, S.frost); else if (S.act !== "carried") rides.frost.hold.visible = false;
      rides.moroz.hold.visible = S.sat && S.act !== "carried"; if (S.act !== "after" || S.sat) { rides.sack.hold.visible = S.act !== "carried" && (S.sat || S.act === "hare" || S.act === "sack"); if (rides.sack.hold.visible) { ground(); lie(); car.put(rides.sack, 0.98, LAST - 1.02, 0.02, 0); } } if (rides.moroz.hold.visible) { rides.moroz.k.joy = 0.35; rides.moroz.k.nodTo = 0.34; rides.moroz.k.uniforms.blink.value = 1; rides.moroz.k.next = 9; rides.moroz.k.step(dt, 0.05 + 0.05 * Math.sin(t * 1.3)); rides.moroz.k.uniforms.blink.value = 1; }
      if (rides.hare.hold.visible) { rides.hare.k.joy = 0.35; rides.hare.k.nodTo = -0.84 + (S.act === "hare" ? 0.22 * Math.max(0, Math.sin(S.t * 3)) : 0); rides.hare.k.turnTo = S.act === "hare" ? (S.t > 2.2 && Math.sin(S.t * 1.1) > 0 ? 0.35 : 0) : 0.1; rides.hare.k.step(dt, 0); } rides.sack.k.joy = S.act === "sack" ? 1.5 : 0.1; rides.sack.k.step(dt, 0);
      var lit = null; rides.beasts.forEach(function (o, i) { var b = S.beasts[i]; if (!b || !dark) { o.hold.visible = false; return; } o.hold.visible = true; var turn = b.rest > 0 ? (1 - b.rest / 1.5) * Math.PI : 0, yaw = (b.way > 0 ? 0 : Math.PI) + turn, stands = b.sniff > 0 || b.rest > 0, u = o.k.uniforms; u.gait.value = b.stride * WALK / 0.175; u.amp.value += ((stands ? 0 : 1) - u.amp.value) * Math.min(1, dt * 4); car.put(o, 0, b.z, 0.02, yaw + Math.sin(u.gait.value) * 0.030 * u.amp.value); o.k.joy = 0.12; o.k.nodTo = b.sniff > 0 ? 0.42 + 0.10 * Math.sin(S.t * 9) : 0.10 + 0.10 * Math.sin(b.stride * 2.1) - 0.22 * b.look; o.k.turnTo = b.sniff > 0 || b.look > 0.05 ? Math.max(-0.5, Math.min(0.5, (last.x) * 0.6 * b.way)) : 0.42 * Math.sin(b.stride * 0.9); o.k.step(dt, 0); o.k.uniforms.glow.value = 0.2 + 1.8 * b.look; if (!lit || Math.abs(b.z - last.z) < Math.abs(lit.z - last.z)) lit = b; });
      // One light more: the ticket in the bright carriage, the eyes of the nearest beast in the dark one.
      if (lit) { car.page.value.set(1.0, 0.70, 0.22).multiplyScalar(1.5 + 1.6 * lit.look); car.pageAt.value.copy(car.world(0, 0.92, lit.z + lit.way * 1.75)); if (S.act === "hare") { car.page.value.set(1.0, 0.62, 0.28).multiplyScalar(1.5 * Math.min(1, S.t * 1.6)); car.pageAt.value.copy(car.world(0.40, 0.30, LAST - 0.50)); } } else { car.page.value.set(1.0, 0.72, 0.28).multiplyScalar(1.7); car.pageAt.value.copy(car.world(-1.10, 1.20, bayZ(GIRL) - 0.38)); }
      if (S.act === "carried") carry(dt, S.frost);
      car.step(dt);
    }
    return { state: S, enter: enter, step: step, walls: walls, goal: goal, show: show, draw: draw, people: people, SPOT: SPOT, bayZ: bayZ, bayOf: bayOf, inGap: inGap, girlBay: GIRL, carried: function () { S.frost = LAST + 0.2; S.haul = { gait: 0.3, speed: 0, rest: 0, done: false }; set("carried"); S.beasts = []; people(); }, START: START, LAST: LAST,
      // Where to hide now, for the hint and for the test: the nearest gap that no beast is about to reach.
      hide: function (z) { var i = bayOf(z); return { x: (AISLE + 0.45) * (i === SPOT ? -1 : 1), z: bayZ(i) }; },
      // Would somebody in the aisle at z be seen within the next seconds?
      watched: function (z, ahead) { return S.act === "beasts" && z <= 9.7 && S.beasts.some(function (b) { var way = b.rest > 0 ? -b.way : b.way, d = (z - b.z) * way; return Math.abs(z - b.z) < 1.6 + (ahead || 0) || d > 0 && d < SEES + 0.6 + (ahead || 0); }); } };
  }

  // ── What is heard: the train under the floor, a heart, heavy steps. Soft, made of noise and low tones, and silent with the music ─────────────
  function sounds() {
    var C = null, out = null, rail = null, low = null, S = { knock: 0, beat: 0, step: 0 }, band = null, FROM = 0.25, LONG = 28.236;
    // The owner's own music, three layers of one round of sixteen bars: the bass, the drums, the air of the flutes. What happens mixes them.
    var MIX = { calm: [0.75, 0.62, 0.70], ask: [0.80, 0.50, 0.15], fear: [0.85, 0.12, 0], dark: [0.62, 0, 0], near: [0.90, 0.34, 0], hopa: [0.50, 0, 0.85], bag: [0.70, 0.55, 0.80], space: [0.12, 0, 0.60], off: [0, 0, 0] };
    function load(urls) { band = []; urls.forEach(function (u, i) { if (!u || !root.fetch) return; root.fetch(u).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return C.decodeAudioData(b); }).then(function (b) { var g = C.createGain(), f = C.createBiquadFilter(); g.gain.value = 0; f.type = "lowpass"; f.frequency.value = 9000; f.connect(g); g.connect(out); band[i] = { b: b, g: g, f: f, n: null }; if (band.filter(Boolean).length === urls.filter(Boolean).length) { var at = C.currentTime + 0.08; band.forEach(function (l) { if (!l) return; l.n = C.createBufferSource(); l.n.buffer = l.b; l.n.loop = true; l.n.loopStart = FROM; l.n.loopEnd = FROM + LONG; l.n.connect(l.f); l.n.start(at, FROM); }); } }).catch(function () { /* the ride goes on without it */ }); }); }
    function start() { if (C) return C.state !== "closed"; var A = root.AudioContext || root.webkitAudioContext; if (!A) return false; try { C = new A(); out = C.createGain(); out.gain.value = 0; out.connect(C.destination); var n = C.sampleRate * 3, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0), x = 0; for (var i = 0; i < n; i += 1) { x = (x + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = x * 3.2 * Math.min(1, i / 4000, (n - i) / 4000); } rail = C.createBufferSource(); rail.buffer = b; rail.loop = true; low = C.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 170; rail.connect(low); low.connect(out); rail.start(); } catch (e) { C = null; return false; } return true; }
    function thud(freq, loud, long, bend) { if (!C) return; var o = C.createOscillator(), g = C.createGain(), t = C.currentTime; o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * bend), t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g); g.connect(out); o.start(t); o.stop(t + long + 0.05); }
    function breath(loud) { if (!C) return; var n = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), t = C.currentTime; n.buffer = rail.buffer; n.playbackRate.value = 2.4; f.type = "bandpass"; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(520, t + 0.7); f.frequency.linearRampToValueAtTime(200, t + 1.7); f.Q.value = 1.1; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud * 6, t + 0.6); g.gain.linearRampToValueAtTime(loud * 2, t + 0.9); g.gain.linearRampToValueAtTime(loud * 7, t + 1.2); g.gain.linearRampToValueAtTime(0.0001, t + 2.0); n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random()); n.stop(t + 2.1); }
    return {
      // A heavy foot, or a heavy sack on the floor.
      hit: function (x) { if (!C || !out) return; thud(56, 0.10 + x * 0.55, 0.26, 0.45); thud(140, x * 0.12, 0.07, 0.5); if (x > 0.8) setTimeout(function () { thud(310, 0.03, 0.16, 0.7); }, 90); },
      mixes: MIX, music: function () { return band; },
      step: function (dt, on, heart, tread, mood, voice, urls) {
        if (on && !start()) return; if (!C) return; var g = root.BCMGameAudio, quiet = g && g.isMuted && g.isMuted(null), v = g && g.volume ? Number(g.volume()) : 0.42; out.gain.value += ((on && !quiet ? Math.min(1, v * 1.5) : 0) - out.gain.value) * Math.min(1, dt * 3); if (!on || quiet) return; if (!band && urls) load(urls); if (band) band.forEach(function (l, i) { if (!l) return; var m = (MIX[mood] || MIX.off)[i] * (voice ? 0.62 : 1) * 0.55; l.g.gain.value += (m - l.g.gain.value) * Math.min(1, dt * 1.6); l.f.frequency.value += ((mood === "fear" || mood === "dark" || mood === "near" ? 420 : 9000) - l.f.frequency.value) * Math.min(1, dt * 1.8); });
        if (C.state === "suspended") C.resume().catch(function () { /* waits for a touch */ });
        S.knock += dt; if (S.knock > 1.36) { S.knock = 0; thud(74, 0.22, 0.16, 0.5); setTimeout(function () { thud(66, 0.18, 0.16, 0.5); }, 170); }
        if (heart > 0.03) { S.beat += dt * (0.9 + heart * 1.4); if (S.beat > 1) { S.beat = 0; thud(52, 0.20 + heart * 0.5, 0.20, 0.6); setTimeout(function () { thud(46, 0.12 + heart * 0.34, 0.22, 0.6); }, 190); } }
        if (tread > 0.02) { S.step += dt; if (S.step > 0.75) { S.step = 0; thud(38, 0.10 + tread * tread * 0.9, 0.34, 0.55); setTimeout(function () { thud(1500, 0.012 * tread, 0.05, 0.4); }, 60); } if (tread > 0.72) { S.breath = (S.breath || 0) + dt; if (S.breath > 2.3) { S.breath = 0; breath(0.10 + tread * 0.12); } } }
      },
      stop: function () { if (out) out.gain.value = 0; }, dispose: function () { if (C) { try { C.close(); } catch (e) { /* closed */ } C = null; } }
    };
  }
  root.BCMTaleTrain = { build: build, sounds: sounds, bayZ: bayZ, ROUTES: ROUTES };
})(typeof window !== "undefined" ? window : globalThis);
