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
  var BAY = 2.4, BAYS = 10, HALF = 12, START = 10.6, AISLE = 0.5, DEEP = 1.18, GAP = 0.36, SPOT = 4;   // Ded Moroz sits three windows ahead of the girl (owner 31.12.2026: "he ought to sit somewhere near")
  // The seats look at one another over each window; between them is the place to hide.
  function bayOf(z) { return Math.max(0, Math.min(BAYS - 1, Math.floor((z + HALF) / BAY))); }
  function bayZ(i) { return (i + 0.5) * BAY - HALF; }
  function inGap(x) { return Math.abs(x) > AISLE + 0.1; }
  // One beast is enough (owner 31.12.2026: "there are two of them, I think one will do"); the whole aisle is his.
  var ROUTES = [{ from: -6.4, to: 9.0, at: -1.0, way: -1 }], WALK = 0.95, SEES = 6.2;
  // Whom one meets on which ride.
  var RIDES = [["easy", "careful"], ["strict"], ["careful"], ["easy", "strict"]], PACE = { easy: 1.7, careful: 1.35, strict: 1.15 };
  /* The acid (owner 31.12.2026: "a drop falls on the floor, burns it through… the air begins to leave, we have some amount of it… mend that hole while he does not see, with the
     gum that lies near"). AIR: how many seconds the air of the carriage lasts with an open hole; the panel under the window gives a part of it back. */
  // TONGUE: "we give it 5.5 per cent that he finds her under the seat, with the tongue" (owner, 31.12.2026).
  var LET = 1.35, FALL = 0.42, TONGUE = 0.055, AIR = 34, GIVE = 0.35, REST = 18, HOLD = 1.0, SLIT = 0.42, CHOKE = 4.5, SECTIONS = 5;   // AIR: seconds of one section with an open hole; a section is two windows
  function sectionOf(z) { return Math.floor(bayOf(z) / 2); }
  function build(kit) {
    var fx = null, ropes = [], strings = [], drool = null, car = kit.car || null, LAST = bayZ(SPOT), S = { act: "", t: 0, seen: 0, shown: false, danger: 0, low: 0, dim: 1, guard: null, kinds: [], beasts: [], safe: START, heart: 0, ride: 0, still: 0 }, rides = null, last = { x: 0, z: START };
    function set(act) { S.act = act; S.t = 0; }
    function enter() { S.shown = false; S.danger = S.low = S.heart = S.still = 0; S.dim = 1; S.safe = START; S.guard = null; S.kinds = RIDES[S.ride % RIDES.length].slice(); S.ride += 1; S.beasts = []; S.frost = -11.7; S.haul = { gait: 0.3, speed: 0, rest: 0, done: false }; S.sat = S.low1 = false; S.frost = 11.7; S.wait = 4; S.air = 1; S.airs = [1, 1, 1, 1, 1]; S.choke = 0; S.gone = null; S.use = false; S.fix = 0; S.told60 = S.told30 = false; S.hole = S.gum = S.panel = S.drip = S.hit = null; S.got = 0; S.spat = false; S.sweets = []; S.satAt = 0; S.done = false; set("papers"); kit.bed("calm"); S.song = S.ride === 1 && kit.record && kit.times ? { part: "wait", t: 0, easy: 0 } : null; people(); }
    function resume() { S.song = null; S.kinds = []; S.guard = null; S.frost = LAST; S.sat = true; set("after"); S.satAt = 2.2; S.sweets = []; for (var i = 0; i < 12; i += 1) S.sweets.push({ x: 0.26 * Math.sin(i * 2.4), z: 9.6 - i * 0.86, turn: i * 1.7, t: 2, taken: false }); people(); }
    // Out of the way of the seats: along the aisle, or between two of them, never through one. Ded Moroz sits on the right in his bay.
    function walls(x, z, was) {
      z = Math.max(-HALF + 0.75, Math.min(HALF - 0.9, z)); var i = bayOf(z), c = bayZ(i), side = Math.min(Math.abs(x), DEEP) * (x < 0 ? -1 : 1);
      if (i === SPOT && S.sat && x > AISLE) return { x: S.act === "hare" ? Math.min(x, 0.60) : AISLE, z: z };
      if (Math.abs(x) <= AISLE) return { x: x, z: z }; if (Math.abs(z - c) <= GAP) return { x: side, z: z };
      // Bent to the floor one gets under the seats too, on both sides of the gap.
      if (was && Math.abs(was.x) > AISLE) { if (Math.abs(was.z - c) > GAP + 0.02 && Math.abs(x) < Math.abs(was.x) - 0.004) z = was.z + (c - was.z > 0 ? 0.06 : -0.06);   // who wants out from under the seat is led to the gap
        var deep = S.led ? GAP : S.low > 0.6 && Math.abs(x) > 0.72 ? 0.92 : Math.abs(was.z - c) > GAP + 0.02 ? 0.92 : GAP; return { x: deep > GAP && Math.abs(z - c) > GAP ? Math.max(0.72, Math.abs(side)) * (x < 0 ? -1 : 1) : side, z: c + Math.max(-deep, Math.min(deep, z - c)) }; } return { x: AISLE * (x < 0 ? -1 : 1), z: z };
    }
    function goal() { return S.act === "beasts" ? { x: -0.85, z: LAST } : S.act === "hare" ? { x: 0.58, z: LAST - 0.45 } : null; }
    function show() { if (S.act !== "question" || S.shown || S.t < 0.8) return false; S.shown = true; if (S.song) return true; S.t = 100; kit.say("smile"); return true; }
    function wake() { S.beasts = ROUTES.map(function (r) { return { z: r.at, way: r.way, rest: 0, look: 0, stride: 0, sniff: 0, smelt: false, mood: "calm", pace: WALK, stun: 0 }; }); }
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
    /* Once, when a beast stands near the one who hides, a green drop falls from his tongue. It eats through the carpet before one's eyes; the gum lies in the gap across the
       aisle. Returns true when the air is gone. */
    function acid(dt, x, z) {
      var i, b, h = S.hole, c = bayZ(bayOf(z)), here = sectionOf(z);
      if (!S.spat && !S.drip) for (i = 0; i < S.beasts.length; i += 1) { b = S.beasts[i]; if (S.t > 5 && inGap(x) && z < 9.6 && b.mood !== "hurt" && Math.abs(b.z - z) < 1.5 && bayOf(z) !== SPOT) { S.drip = { x: 0.10, z: b.z + b.way * 0.98, t: 0, who: i }; b.sniff = Math.max(b.sniff, 2.6); b.smelt = true; b.finds = 0; break; } }
      // The drop gathers at the tip of the tongue (LET seconds), lets go, falls.
      if (S.drip) { S.drip.t += dt; if (S.drip.t > LET + FALL) { h = S.hole = { x: S.drip.x, z: S.drip.z, eaten: 0, shut: 0, held: 0, grow: 1 }; S.spat = true; b = S.beasts[S.drip.who]; b.sniff = Math.min(b.sniff, 0.7); b.finds = 0; b.leaves = 9; if (b.way < 0 ? b.z < -1 : b.z > 4) b.way = -b.way; S.drip = null; S.gum = { x: x < 0 ? 0.80 : -0.80, z: c + 0.12, got: false }; var k = Math.max(1, Math.min(BAYS - 2, bayOf(z) - 1)); if (k === SPOT) k += 2; S.panel = { x: x < 0 ? -1 : 1, z: bayZ(k), lit: 1, rest: 0 }; if (kit.sizzle) kit.sizzle(); kit.say("acid"); } }
      if (!h) return false;
      /* The stages (TALE_003_DIRECTION, "разрушение корпуса"): a wet spot, the metal goes soft, a slit, a hole that grows, and at last the floor holds nobody. The air goes only from the slit
         on, the more the wider. */
      h.eaten = Math.min(1, h.eaten + dt / 17); h.stage = h.shut > 0 ? "shut" : h.eaten < 0.16 ? "spot" : h.eaten < SLIT ? "soft" : h.eaten < 1 ? "slit" : h.grow < 2 ? "hole" : "end";
      if (h.eaten >= 1 && h.shut <= 0) { var was_ = h.grow; h.grow = Math.min(2.3, was_ + dt / 40); if (Math.floor(was_ * 5) !== Math.floor(h.grow * 5)) { if (kit.hit) kit.hit(1); if (kit.sizzle) kit.sizzle(0.7); if (h.grow > 1.35 && !h.told) { h.told = true; kit.say("tears"); } } }
      var A = S.airs, leaks = h.shut <= 0 && h.eaten > SLIT, bad = sectionOf(h.z), was = S.air;
      if (leaks) { A[bad] -= dt / AIR * Math.min(1, (h.eaten - SLIT) * 2.2) * (0.55 + 0.45 * h.grow); }
      // Through the open aisle a little comes from the neighbours; when it is mended the vents fill the sections one after another, from the hole outwards.
      for (i = 0; i < SECTIONS - 1; i += 1) { var flow = (A[i] - A[i + 1]) * 0.030 * dt; A[i] -= flow; A[i + 1] += flow; }
      if (h.shut > 0) { h.shut = Math.min(1, h.shut + dt * 2.2); for (i = 0; i < SECTIONS; i += 1) { var far = Math.abs(i - bad), ready = !far || A[bad + (far - 1) * (i < bad ? -1 : 1)] > 0.7; if (ready) A[i] += dt / 9; } }
      for (i = 0; i < SECTIONS; i += 1) A[i] = Math.max(0, Math.min(1, A[i])); S.air = A[here]; S.trend = S.air > was + 1e-5 ? 1 : S.air < was - 1e-5 ? -1 : 0;
      if (leaks && S.air < 0.6 && !S.told60) { S.told60 = true; kit.say("thin"); } if (leaks && S.air < 0.3 && !S.told30) { S.told30 = true; kit.say("gasp"); }
      if (S.gum && !S.gum.got && Math.hypot(x - S.gum.x, z - S.gum.z) < 0.42) { S.gum.got = true; kit.say("gum"); if (kit.pop) kit.pop(0); }
      // The patch is pressed and held; who steps away has the gum still in the hand.
      var by = Math.hypot(x - h.x, z - h.z) < 0.55 + 0.20 * h.grow; if (S.gum && S.gum.got && h.shut <= 0 && by && (S.use || S.still > 0.12)) { h.held += dt; if (h.held >= HOLD) mend(); } else if (!by) h.held = 0; else h.held = Math.max(0, h.held - dt * 1.5); S.fix = h.shut > 0 ? 0 : Math.min(1, h.held / HOLD);
      if (h.shut <= 0 && h.eaten > 0.8 && Math.abs(x) < 0.55 && Math.hypot(x - h.x, z - h.z) < 0.17 * h.grow && !(S.gum && S.gum.got)) { S.gone = "fell"; return true; }
      // The last stage: the floor of this section holds nobody any more.
      if (h.shut <= 0 && h.grow >= 2.3 && here === bad) { S.gone = "fell"; return true; }
      if (S.panel) { S.panel.rest = Math.max(0, S.panel.rest - dt); S.panel.lit = S.panel.rest > 0 ? 0 : 1; if (S.panel.lit && S.air < 0.9 && x * S.panel.x > 0.98 && Math.abs(z - S.panel.z) < 0.36) vent(); }
      // Nothing to breathe here: some seconds to get to another section or to the panel.
      S.choke = S.air < 0.004 ? S.choke + dt : Math.max(0, S.choke - dt * 2); if (S.choke < CHOKE) return false; S.gone = "air"; return true;
    }
    // Under the seat: from one end of the gap to the other, under the seat before one and the seat behind.
    function crawl(by) { S.crawl = Math.max(-0.92, Math.min(0.92, (S.crawl || 0) + by * 1.25)); S.crawled = 0.25; }
    function mend() { if (!S.hole || S.hole.shut > 0) return; S.hole.shut = 0.01; S.gum.used = true; S.gust = 4; kit.say("mended"); if (kit.pop) kit.pop(1); }
    function vent() { S.panel.rest = REST; var v = sectionOf(S.panel.z); S.airs = S.airs.map(function (a, i) { return Math.min(1, a + (i === v ? GIVE : Math.abs(i - v) === 1 ? GIVE * 0.5 : 0)); }); S.air = Math.min(1, S.air + GIVE); S.gust = 2.4; kit.say("vent"); if (kit.sizzle) kit.sizzle(0.5); }
    // The key of the hand: the ticket, the hole, the panel, whichever is near.
    function use(x, z) { if (S.act === "question") return show(); if (S.act === "hare") { if (S.t < 2 || Math.hypot(x - 0.58, z - (LAST - 0.45)) > 2.2) return false; set("sack"); return "sack"; } if (S.act !== "beasts") return false; if (S.gum && S.gum.got && S.hole && S.hole.shut <= 0 && Math.hypot(x - S.hole.x, z - S.hole.z) < 0.75 + 0.25 * (S.hole.grow || 1)) { S.use = true; return "hold"; } if (S.panel && S.panel.lit && Math.abs(x - S.panel.x * 1.1) < 0.6 && Math.abs(z - S.panel.z) < 0.6) { vent(); return true; } return false; }
    // A kick: from behind he yelps, sits down and forgets for a while; to his face it is a bad idea.
    function kick(x, z, way) { S.kick = 0.001; var got = null; if (S.act === "beasts") S.beasts.forEach(function (b) { var d = b.z - z; if (Math.abs(d) > 1.7 || d * way < -0.3) return; if (b.way * way > 0) { b.stun = 3.2; b.look = 0; b.rest = 0; got = "back"; if (kit.yelp) kit.yelp(); } else { b.look = Math.min(1, b.look + 0.5); got = "face"; } }); if (kit.hit) kit.hit(got ? 1 : 0.3); return got; }
    function step(dt, x, z, speed) {
      if (S.kick > 0) { S.kick += dt * 2.6; if (S.kick >= 1) S.kick = 0; } S.gust = Math.max(0, (S.gust || 0) - dt);
      S.sweets.forEach(function (o) { o.t += dt; if (!S.seated && !o.taken && o.t > 0.8 && Math.hypot(o.x - x, o.z - z) < 0.42) { o.taken = true; S.got += 1; if (kit.pop) kit.pop(2); if (S.got === 1) kit.say("sweet"); } });
      var i, g = S.guard, hidden = inGap(x); S.t += dt; S.still = speed < 0.3 ? S.still + dt : 0; S.crawled = Math.max(0, (S.crawled || 0) - dt); if (!(hidden && S.low > 0.6)) S.crawl = Math.max(-0.92, Math.min(0.92, z - bayZ(bayOf(z))));   // under the seat where she came to it, not at one place of it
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
        if (!S.sat) S.frost = -Math.min(-LAST, haul(dt, -S.frost, -8.2)); if (S.frost <= LAST + 0.05 && !S.sat) { S.sat = true; S.satAt = S.t; if (kit.hit) kit.hit(1); }
        // The sack has a hole: sweets fall out behind him, one by one, to the very place where he sits down.
        if (!S.sat && S.frost < 9.6 && (!S.sweets.length || S.sweets[S.sweets.length - 1].z - S.frost > 0.86)) S.sweets.push({ x: 0.26 * Math.sin(S.sweets.length * 2.4), z: S.frost + 0.45, turn: S.sweets.length * 1.7, t: 0, taken: false });
        var out = S.sat ? S.t - S.satAt - 1.2 : 0; S.dim = out > 1.5 ? Math.max(0, 1 - (out - 1.5) / 0.4) * (Math.sin(S.t * 41) * Math.sin(S.t * 23) > -0.2 ? 1 : 0.1) : 1; S.wave = out > 0 ? out / 1.9 : 0; if (out > 2) { S.sat = true; S.dim = 0; wake(); set("beasts"); kit.say("beasts"); people(); }
      } else if (S.act === "beasts") {
        // Now and then one lamp tries to come back.
        S.dim = 0.035 + (S.t % 11 < 0.5 && Math.sin(S.t * 60) > 0 ? 0.10 : 0); if (!S.low1 && (hidden && S.t > 12 || S.t > 24)) { S.low1 = true; S.lowAt = S.t; kit.say("low"); }
        if (hidden || z > 9.7) S.safe = hidden ? bayZ(bayOf(z)) : START; var worst = 0, hit = false, close = 99;
        for (i = 0; i < S.beasts.length; i += 1) {
          var b = S.beasts[i], q = ROUTES[i], near = Math.abs(z - b.z);
          // It stops beside the one who hides, and smells the air.
          if (hidden && near < 0.3 && !b.smelt && !(b.leaves > 0)) { b.smelt = true; b.sniff = 4.2; b.finds = S.t > 9 && kit.random && kit.random() < TONGUE ? 1 : 0; } if (near > 3) b.smelt = false;
          // Calm he strolls, near somebody he creeps, sure of it he runs, close by he strikes.
          if (b.stun > 0) { b.stun -= dt; b.mood = "hurt"; if (b.stun <= 0) b.mood = "calm"; continue; }
          b.mood = b.sniff > 0 ? "sniff" : !hidden && b.look > 0.55 && z <= 9.7 ? "run" : b.leaves > 0 ? "calm" : near < 3.6 && (z - b.z) * b.way > -0.4 || b.look > 0.1 ? "creep" : "calm"; var goes = b.mood === "run" ? 2.7 : b.leaves > 0 ? 2.1 : b.mood === "creep" ? 0.66 : WALK; b.leaves = Math.max(0, (b.leaves || 0) - dt); b.pace += (goes - b.pace) * Math.min(1, dt * 3);
          if (b.mood === "run") { b.rest = 0; b.way = z > b.z ? 1 : -1; if (near > 0.9) b.z += b.way * b.pace * dt; b.stride += dt * b.pace / WALK; }
          else if (b.sniff > 0) { b.sniff -= dt; if (b.finds && b.sniff < 0.9 && hidden) { b.finds = 0; hit = true; kit.say("tongue"); } } else if (b.rest > 0) { b.rest -= dt; if (b.rest <= 0) b.way = -b.way; } else { b.z += b.way * b.pace * dt; b.stride += dt * b.pace / WALK; if (b.way > 0 && b.z >= q.to || b.way < 0 && b.z <= q.from) b.rest = b.leaves > 0 ? 5 : 1.5; }
          var d = (z - b.z) * b.way, rate = -0.75;
          if (z <= 9.7) { if (!hidden && near < 0.95) hit = true; if (!hidden && d > 0 && d < SEES) rate = (0.35 + 1.35 * (1 - d / SEES)) * (S.creeps ? 0.6 : 1); else if (hidden && near < 1.5 && speed > 0.55 && !(S.under > 0.5)) rate = 1.0; else if (hidden && S.crawled > 0 && b.sniff > 0 && near < 1.1) rate = 0.9; else if (!hidden && near < 2.4 && speed > 2.1) rate = 0.7; }
          b.look = rate > 0 ? Math.min(1, b.look + rate * dt) : Math.max(0, b.look + rate * dt); worst = Math.max(worst, b.look); close = Math.min(close, near); S.heart = Math.max(S.heart, near < 5 ? 1 - near / 5 : 0);
        }
        S.tread = Math.max(0, 1 - close / 11); S.danger = worst;
        if (S.act === "beasts" && acid(dt, x, z)) return { gone: S.gone, air: true, back: { x: (AISLE + 0.35) * (x < 0 ? -1 : 1), z: bayZ(bayOf(z)) } };
        if (S.hit) S.hit.t += dt; else if (hit || worst >= 1) { var who = 0; S.beasts.forEach(function (o, k) { if (Math.abs(o.z - z) < Math.abs(S.beasts[who].z - z)) who = k; }); S.hit = { t: 0, who: who }; if (Math.abs(S.beasts[who].z - z) < 3 && kit.hit) kit.hit(1); }
        if (S.hit && S.hit.t > 0.45) {
          S.hit = null; S.seen += 1; S.danger = 0; wake(); var back = Math.min(START, S.safe + (Math.abs(z - S.safe) < 0.4 ? BAY : 0)); S.beasts.forEach(function (o, k) { if (Math.abs(o.z - back) < 5) { o.z = Math.abs(ROUTES[k].from - back) > Math.abs(ROUTES[k].to - back) ? ROUTES[k].from : ROUTES[k].to; o.way = o.z === ROUTES[k].from ? 1 : -1; } }); kit.say("seen"); var spot = bayOf(back) === SPOT;
          return { back: { x: back > 9.7 ? 0 : (AISLE + 0.35) * (spot ? -1 : 1), z: back } };
        }
        // Low by the floor, and nobody breathing beside: there they are.
        if (hidden && x < 0 && bayOf(z) === SPOT && S.still > 1.4 && S.low > 0.9 && close > 1.8 && S.low1 && S.t > S.lowAt + 5) { set("hare"); S.danger = 0; S.beasts.forEach(function (o) { o.sniff = o.rest = 0; }); kit.say("hare"); people(); return { hare: true }; }
      } else if (S.act === "hare") { S.dim = 0.012; S.tread = 0.15; S.beasts.forEach(function (o, k) { o.z = Math.min(9.4 - k * 3, o.z + WALK * 1.6 * dt); o.way = 1; o.look = 0; o.stride += dt; }); if (S.t > 3 && Math.hypot(x - 0.58, z - (LAST - 0.45)) < 0.80) { set("sack"); return { sack: true }; } }
      else if (S.act === "carried") { S.frost = Math.min(9, haul(dt, S.frost, 2.4)); S.dim += (0.9 - S.dim) * Math.min(1, dt); }
      if (S.act !== "beasts" && S.act !== "hare") S.tread = 0;
      S.heart = Math.max(0, S.heart - dt * 0.6); S.under = (S.under || 0) + ((hidden && Math.abs(z - bayZ(bayOf(z))) > GAP + 0.04 ? 1 : 0) - (S.under || 0)) * Math.min(1, dt * 6); S.low += (((S.act === "beasts" || g && g.kind === "strict") && hidden ? 1 : 0) - S.low) * Math.min(1, dt * 4); last.x = x; last.z = z; return null;
    }

    // ── Who is seen ───────────────────────────────────────────────────────────────────────────────────────────────────────────
    var GIRL = 7;   // the bay of the window where the girl sits
    function cast() {
      if (rides || !car || !car.state.ready) return; var g = bayZ(GIRL); rides = { all: [], sit: [] };
      function sit(o) { if (o) { rides.sit.push(o); rides.all.push(o); } return o; } function extra(o) { if (o) rides.all.push(o); return o; }
      rides.girl = sit(car.who("girl", -1.30, g - 0.80, 0.345, 0.10)); [["man", 1.335, g - 0.78, 0], ["lady", 1.335, g + 0.78, Math.PI], ["lady", -1.335, bayZ(5) - 0.78, 0], ["man", -1.335, bayZ(5) + 0.78, Math.PI], ["man", 1.335, bayZ(3) - 0.78, 0], ["lady", 0.845, bayZ(3) + 0.78, Math.PI]].forEach(function (p) { sit(car.who(p[0], p[1], p[2], 0.265, p[3])); });
      rides.guards = [extra(car.who("inspector", 0, -14, 0.02, 0))]; rides.beasts = [extra(car.who("beast", 0, -14, 0.02, 0))]; rides.feelers = [car.who("feeler", 0, -14, 0, 0)]; rides.feelers.forEach(function (o) { if (o) { o.k.group.scale.setScalar(1.25); extra(o); o.hold.visible = false; } }); rides.me = car.cast.walker ? extra(car.who("walker", 0, 0, 0.02, 0)) : null; if (rides.me) { rides.me.hold.visible = false; rides.me.k.group.traverse(function (o) { if (o.material && o.material.uniforms) { o.material.uniforms.page = own.page; o.material.uniforms.pageAt = own.at; } }); } if (root.BCMTaleCar && root.BCMTaleCar.effects && car.T) { fx = root.BCMTaleCar.effects(car.T, car); ropes = [fx.rope(0.052)]; drool = fx.rope(0.014, new car.T.Vector3(0.24, 0.74, 0.05)); strings = [0, 1, 2].map(function (i) { return fx.rope(0.0125 + 0.004 * (i % 2), new car.T.Vector3(0.22, 0.62, 0.05)); }); } rides.hare = extra(car.who("hare", 0.90, LAST - 0.93, 0.03, -Math.PI / 2)); rides.hare.k.group.rotation.x = 0.98; rides.hare.k.group.scale.setScalar(0.94); rides.hare.k.ground = -0.015; rides.frost = extra(car.who("frost", 0, -14, 0.02, 0)); rides.moroz = extra(car.who("moroz", 1.22, LAST - 0.74, 0.21, 0)); rides.sack = extra(car.who("sack", 0.98, LAST - 1.02, 0.02, 0));
      (kit.kids ? kit.kids() : []).forEach(function (k) { var at = { ryzhik: [-1.34, g - 1.54, 0.64, 0.18], dreda: [-0.86, g - 1.56, 0.60, 0.10], zara: [-1.12, g + 0.70, 0.735, 2.30], mishka: [-0.74, g + 0.80, 0.735, 2.62] }[k.spec.name]; if (at) { var o = sit(car.borrow(k.head, k.body, k.spec, at[0], at[1], at[2], at[3])); o.sings = true; } });
      var t = car.ticket(); if (t) { t.position.copy(car.place(-1.27, 1.185, g - 0.465)); t.quaternion.copy(car.turn(-1.31, g)).multiply(kit.spin(-0.35, 0.30, 0.03)); } people();
    }
    function people() {
      if (!rides) return; var dark = S.act === "beasts" || S.act === "hare" || S.act === "sack" || S.act === "carried"; rides.sit.forEach(function (o) { o.hold.visible = !dark && (o !== rides.girl || !rides.me || !!S.seated); }); var t = car.ticket(); if (t) t.visible = !dark && rides.girl.hold.visible; rides.hare.hold.visible = dark; rides.beasts.forEach(function (o) { o.hold.visible = dark; }); rides.guards.forEach(function (o) { o.hold.visible = !dark; });
    }
    // The sack stands on its own only on the shoulder of Ded Moroz; under the seat it lies on its side, half empty, with its mouth to us.
    function lie() { var g = rides.sack.k.group; g.rotation.x = Math.PI / 2; g.scale.set(0.80, 0.72, 0.68); rides.sack.k.ground = 0.250; }
    // The sack hangs by its neck from his hand over the shoulder, and swings behind him late, as a heavy thing does.
    var swing = { x: 0, z: 0, vx: 0, vz: 0, was: 0, foot: 1, up: 0 };
    function carry(dt, z) {
      var h = S.haul, m = rides.frost, b = rides.sack, g = b.k.group, r = Math.sin(h.gait), foot = r > 0 ? 1 : -1, s = 0.72, u = m.k.uniforms; m.hold.visible = z > -HALF - 0.2 && z < HALF - 0.3; dt = Math.min(0.05, dt);
      if (g.parent !== m.k.group) { m.k.group.add(g); g.scale.setScalar(s); swing.x = swing.z = swing.vx = swing.vz = 0; }
      var lift = h.rest > 0 ? Math.max(0, Math.sin((1.35 - h.rest) / 1.35 * Math.PI * 1.6 - 0.9)) : 0; if (swing.up > 0.5 && lift < 0.2) { swing.vx -= 1.5; hit(1); swing.up = 0; } if (lift > 0.5) swing.up = 1; if (foot !== swing.foot && !(h.rest > 0)) { swing.foot = foot; hit(0.6); swing.vz += foot * 0.5; }
      swing.vx += (-19 * swing.x - 2.0 * swing.vx - Math.max(-6, Math.min(6, (h.speed - swing.was) / Math.max(dt, 0.008))) * 0.75) * dt; swing.vz += (-15 * swing.z - 1.6 * swing.vz) * dt; swing.x = Math.max(-0.4, Math.min(0.4, swing.x + swing.vx * dt)); swing.z = Math.max(-0.3, Math.min(0.3, swing.z + swing.vz * dt)); swing.was = h.speed;
      u.gait.value = h.gait; u.amp.value += ((h.rest > 0 ? 0.12 : 1.15) - u.amp.value) * Math.min(1, dt * 6); m.k.ground = -0.012 - 0.030 * Math.pow(Math.abs(Math.cos(h.gait)), 3) + lift * 0.035; car.put(m, 0, z, 0.02, (S.act === "after" ? Math.PI : 0) + r * 0.05);
      m.k.group.rotation.x = 0.20 + 0.05 * Math.cos(h.gait * 2) - lift * 0.20 + swing.x * 0.12; m.k.group.rotation.z = -0.10 + r * 0.055 + swing.z * 0.15; m.k.joy = 0.05; m.k.nodTo = -0.06 + lift * 0.25; m.k.turnTo = 0.16; m.k.step(dt, h.rest > 0 ? 0.35 : 0.10 + 0.10 * Math.abs(r));
      g.rotation.set(1.02 + swing.x - lift * 0.35, 0.10, 0.10 + swing.z); var n = g.position.clone().set(0, 0.882 * s, 0).applyEuler(g.rotation); g.position.x = -0.150 - n.x; g.position.z = -0.125 - n.z; b.k.ground = 0.965 + lift * 0.055 - n.y; b.k.joy = 0.05; b.hold.visible = true; g.visible = true;
    }
    function hit(x) { S.thump = Math.max(S.thump || 0, x); if (kit.hit) kit.hit(x); }
    function ground() { var g = rides.sack.k.group; if (g.parent !== rides.sack.hold) { rides.sack.hold.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); } }
    // The mouth in the metres of the carriage: where the breath, the spit and the tongue come from.
    var worms = [{ k: 0 }, { k: 0 }], paws = [[], []];
    function breathe(dt, o, b, i, yaw, u) {
      var c = Math.cos(yaw), q = Math.sin(yaw), n = o.k.neck, size = o.k.group.scale.x, turn = n.rotation.y, tip = 0.34, w = worms[i], R = Math.random;
      function at(x, h, z) { return { x: (x * c + z * q) * size, h: h * size + 0.02, z: b.z + (z * c - x * q) * size }; }
      var mx = n.position.x + Math.sin(turn) * tip, mz = n.position.z + Math.cos(turn) * tip, mh = n.position.y + 0.02 - 0.30 * Math.sin(n.rotation.x), mouth = at(mx, mh, mz);
      // Breath: slow clouds, out and out again.
      w.puff = (w.puff || 0) + dt; if (w.puff > (b.mood === "run" ? 0.07 : 0.13) && Math.sin(S.t * (b.mood === "run" ? 5 : 1.9) + i) > 0.1) { w.puff = 0; fx.spawn({ x: mouth.x, h: mouth.h, z: mouth.z, vx: (R() - 0.5) * 0.12 + q * 0.42, vh: 0.10 + R() * 0.10, vz: (R() - 0.5) * 0.12 + c * 0.42, life: 1.5, size: 0.075, grow: 2.4, a: 0.08 + 0.10 * Math.min(1, u.soul.value), soft: true, c: [0.66, 0.72, 0.74] }); }
      // Spit, green and bright, on the claws' way; the great drop is of the rules (acid).
      strings.forEach(function (st_, m) {
        var side_ = [-0.105, 0.02, 0.115][m], T0 = S.t * (0.23 + 0.05 * m) + m * 0.37, k = T0 % 1, lp = new car.T.Vector3(side_, -0.145 - 0.03 * (1 - Math.abs(side_) * 6), tip - 0.02).applyEuler(n.rotation).add(n.position), lip = at(lp.x, lp.y, lp.z), long = 0.05 + 0.62 * k * k, sway = Math.sin(S.t * 3.1 + m * 2) * 0.05 * (0.4 + k); if (k < (st_.k || 0) && b.stun <= 0) { var e = st_.end; if (e) fx.spawn({ x: e.x, h: e.h, z: e.z, vx: 0, vh: -0.3, vz: 0, fall: 5.5, life: 1.2, size: 0.058, a: 1, c: [0.42, 0.95, 0.12], land: function (d) { for (var q2 = 0; q2 < 4; q2 += 1) fx.spawn({ x: d.x, h: 0.02, z: d.z, vx: (R() - 0.5) * 0.4, vh: 0.16 + R() * 0.2, vz: (R() - 0.5) * 0.4, life: 0.8, size: 0.045, grow: 1.6, a: 0.22, soft: true, c: [0.55, 0.85, 0.35] }); } }); } st_.k = k;
        var end = { x: lip.x + sway - q * 0.10 * k * (u.amp.value), h: Math.max(0.03, lip.h - long), z: lip.z - c * 0.12 * k * u.amp.value + sway * 0.4 }; st_.end = end; st_.m.visible = !(S.drip && S.drip.who === i); st_.P[0].copy(car.place(lip.x, lip.h, lip.z)); st_.P[1].copy(car.place(lip.x + sway * 0.2, lip.h - long * 0.30, lip.z)); st_.P[2].copy(car.place((lip.x + end.x) / 2 + sway * 0.5, lip.h - long * 0.68, (lip.z + end.z) / 2)); st_.P[3].copy(car.place(end.x, end.h, end.z)); st_.m.material.uniforms.fat.value = (0.0125 + 0.004 * (m % 2)) * (1.25 - 0.55 * k) * Math.min(1, k * 5);
      });
      // He stinks: a green haze crawls after him along the floor.
      w.reek = (w.reek || 0) + dt; if (w.reek > 0.16) { w.reek = 0; var tailAt = at((R() - 0.5) * 0.5, 0.25 + R() * 0.55, -0.9 + R() * 1.1); fx.spawn({ x: tailAt.x, h: tailAt.h, z: tailAt.z, vx: (R() - 0.5) * 0.25, vh: -0.05, vz: (R() - 0.5) * 0.2, life: 3.6, size: 0.17, grow: 2.2, a: 0.075, soft: true, c: [0.42, 0.72, 0.16] }); }
      // The drop of the rules: it gathers under the tip of the tongue, hangs on a thread, lets go.
      if (S.drip && S.drip.who === i && w.at) { var g = Math.min(1, S.drip.t / LET), tp = w.tip || w.at, tipH = tp.h, thread = drool; if (S.drip.t < LET) { thread.m.visible = true; thread.P[0].copy(car.place(tp.x, tipH + 0.05, tp.z)); thread.P[1].copy(car.place(tp.x, tipH - 0.05 * g, tp.z)); thread.P[2].copy(car.place(tp.x, tipH - 0.13 * g * g, tp.z)); thread.P[3].copy(car.place(tp.x + 0.006 * Math.sin(S.t * 9), tipH - 0.20 * g * g, tp.z)); thread.m.material.uniforms.fat.value = 0.0045 + 0.0035 * g; fx.spawn({ x: tp.x, h: tipH - 0.20 * g * g - 0.01, z: tp.z, vx: 0, vh: 0, vz: 0, life: 0.07, size: 0.03 + 0.055 * g, a: 1, c: [0.46, 1.0, 0.10] }); S.drip.h = tipH - 0.20; S.drip.fx = tp.x; S.drip.fz = tp.z; } else { thread.m.visible = false; var q0 = (S.drip.t - LET) / FALL; fx.spawn({ x: (S.drip.fx || 0) + (S.drip.x - (S.drip.fx || 0)) * q0, h: Math.max(0.03, (S.drip.h || 0.4) * (1 - q0 * q0)), z: S.drip.fz + (S.drip.z - S.drip.fz) * q0, vx: 0, vh: 0, vz: 0, life: 0.07, size: 0.075, a: 1, c: [0.46, 1.0, 0.10] }); } } else if (drool && !S.drip) drool.m.visible = false;
      // Sparks where the claws come down and scratch.
      [[-0.30, 0.42, 0], [0.30, 0.42, 3.1416], [-0.30, -0.65, 1.6], [0.30, -0.65, 4.7416]].forEach(function (p, k) { var a = Math.cos(u.gait.value + p[2]), was = paws[i][k]; paws[i][k] = a; if (!(was > 0 && a <= 0) || u.amp.value < 0.5) return; var f = at(p[0], 0, p[1]), many = b.mood === "run" ? 9 : b.mood === "creep" ? 2 : 5; for (var m = 0; m < many; m += 1) fx.spawn({ x: f.x + (R() - 0.5) * 0.16, h: 0.03, z: f.z, vx: (R() - 0.5) * 0.9, vh: 0.5 + R() * 1.3, vz: -b.way * (0.3 + R() * 1.5), fall: 6, life: 0.35 + R() * 0.35, size: 0.016 + R() * 0.014, a: 1, c: [1.0, 0.72 + R() * 0.2, 0.30] }); if (b.mood !== "creep") hit(0.12); });
      // The tongue with a face: it comes out when he smells somebody, looks along the shelf, at the side, under the seats, and goes back.
      var p = ropes[i], face = rides.feelers[i], stroll = (S.t + i * 3) % 8.5, out = b.stun > 0 || b.mood === "run" ? 0 : b.sniff > 0 ? Math.min(1, (4.2 - b.sniff) * 1.6, b.sniff * 1.4) : stroll < 5.6 ? Math.min(1, stroll * 1.6, (5.6 - stroll) * 1.6) : 0; w.k += (out - w.k) * Math.min(1, dt * 5); var back = at(n.position.x, mh - 0.07, n.position.z + 0.02), k = w.k, side = last.x < 0 ? -1 : 1;
      // Shelves, windows, the lamp, the floor under this seat and that one, behind his own back: a new place every eight tenths of a second, in no order.
      var drop = S.drip && S.drip.who === i ? S.drip : null; if (drop) w.k += (1 - w.k) * Math.min(1, dt * 7);
      var LOOK = [[-1.38, 2.06, 0.5], [1.05, 0.30, 0.2], [0.10, 2.30, 0.7], [-1.45, 1.35, -0.2], [-1.05, 0.28, 0.9], [1.40, 2.05, -0.3], [1.48, 1.30, 0.6], [-0.85, 0.75, -0.6], [0.95, 1.65, 1.1], [0.0, 0.12, 1.3]], tick = Math.floor(S.t / 0.8), next = b.finds && b.sniff > 0 && b.sniff < 1.4 ? [side * 1.0, 0.34, (last.z - b.z) * b.way] : LOOK[Math.floor(Math.abs(Math.sin(tick * 12.9898) * 43758.5) % 1 * LOOK.length)], rest_ = at(mx, mh - 0.10, mz + 0.05);
      if (!w.at) w.at = { x: rest_.x, h: rest_.h, z: rest_.z }; var to = k > 0.05 ? { x: next[0] + 0.10 * Math.sin(S.t * 2.7), h: next[1] + 0.05 * Math.sin(S.t * 3.4), z: b.z + b.way * (0.95 + next[2]) + 0.16 * Math.sin(S.t * 1.6) } : rest_; if (drop) to = { x: drop.x, h: 0.62 - 0.10 * Math.min(1, drop.t / LET) + (drop.t > LET ? 0.12 : 0), z: drop.z };
      ["x", "h", "z"].forEach(function (a) { w.at[a] += (to[a] - w.at[a]) * Math.min(1, dt * (k > 0.05 ? 3.2 : 14)); });
      p.m.visible = true; p.P[0].copy(car.place(back.x, back.h + 0.10, back.z)); p.P[1].copy(car.place(mouth.x, mouth.h + 0.03, mouth.z)); p.P[2].copy(car.place(mouth.x + (w.at.x - mouth.x) * 0.55, mouth.h - 0.10 + (w.at.h - mouth.h) * 0.25 + 0.12 * k * Math.sin(S.t * 2.2), mouth.z + (w.at.z - mouth.z) * 0.55 + b.way * 0.12)); p.P[3].copy(car.place(w.at.x, w.at.h, w.at.z));
      { var ax = (w.at.x - mouth.x) * 0.45, ah = 0.10 + (w.at.h - mouth.h) * 0.75, az = (w.at.z - mouth.z) * 0.45 - b.way * 0.12, al = 0.125 / Math.max(0.01, Math.hypot(ax, ah, az)); w.tip = { x: w.at.x + ax * al, h: Math.max(0.05, w.at.h + ah * al - 0.03), z: w.at.z + az * al }; }
      if (face) { var from = p.P[2].clone(), dir = p.P[3].clone().sub(from).normalize(); face.hold.visible = true; car.put(face, w.at.x, w.at.z, w.at.h, 0); face.hold.quaternion.setFromUnitVectors(from.set(0, 0, 1), dir); face.k.uniforms.soul.value = 0.5 + k; face.k.uniforms.slit.value = 0.6; face.k.step(dt, 0); face.k.group.position.set(0, 0, 0); }
    }
    // The girl one leads: she walks by her own metres, creeps, ducks and draws herself in under the seat.
    // In the dark the ticket in her palms warms her face: so one always finds her.
    var own = car && car.T ? { page: { value: new car.T.Vector3() }, at: { value: new car.T.Vector3() } } : { page: { value: null }, at: { value: null } };
    var step_ = { x: 0, z: 0, yaw: Math.PI, gait: 0, tuck: 0 };
    function lead(dt) {
      var me = rides.me, w = kit.me ? kit.me() : null; if (!me) return; me.hold.visible = !!w && !S.seated && S.act !== "sack" && S.act !== "carried" && S.act !== "off"; if (!me.hold.visible) { step_.fresh = true; return; }
      if (S.crawled > 0) step_.gait += dt * 5.5; if (step_.fresh) { step_.fresh = false; step_.x = w.x; step_.z = w.z; step_.yaw = w.yaw; } var far = Math.hypot(w.x - step_.x, w.z - step_.z), u = me.k.uniforms, dark = S.act === "beasts" || S.act === "hare", hid = inGap(w.x) && S.low > 0.5 && S.act === "beasts"; step_.x = w.x; step_.z = w.z; if (far < 0.6) step_.gait += far / 0.185; var goes = far / Math.max(dt, 0.004) > 0.15;
      var d = w.yaw - step_.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); step_.yaw += d * Math.min(1, dt * 11); step_.tuck += ((hid && S.still > 0.35 && S.act === "beasts" ? 1 : 0) - step_.tuck) * Math.min(1, dt * 4.5); var k = step_.tuck, side = w.x < 0 ? -1 : 1, c = bayZ(bayOf(w.z));
      u.gait.value = step_.gait; u.amp.value += ((goes ? 1.05 : S.crawled > 0 ? 0.55 : 0) - u.amp.value) * Math.min(1, dt * 8); u.low.value += ((k > 0.3 ? 1.15 : S.low > 0.5 ? 0.95 : S.creeps ? 0.6 : 0) - u.low.value) * Math.min(1, dt * 7); u.kick.value = S.kick > 0 ? Math.sin(S.kick * Math.PI) : 0;
      // Under the seat she lies curled with her face to the aisle; one sees her, he does not.
      var yaw = step_.yaw; if (k > 0.02) { var want = side < 0 ? Math.PI / 2 : -Math.PI / 2, e = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)); yaw += e * k; }
      car.put(me, w.x + (side * 1.42 - w.x) * k, w.z + (c + (S.crawl === undefined ? 0.80 : S.crawl) - w.z) * k, 0.02 + 0.10 * k + (goes ? 0.012 + 0.016 * Math.cos(step_.gait * 2) : 0) * (1 - k), yaw); me.k.group.rotation.x = 1.22 * k; me.k.joy = goes ? 0.1 : 0.35; me.k.nodTo = k > 0.3 ? -0.85 : dark ? 0.02 : 0.05; me.k.turnTo = k > 0.3 ? 0.35 * Math.sin(clock * 0.8) : 0; me.k.step(dt, 0);
      own.page.value.set(1.0, 0.70, 0.34).multiplyScalar(dark ? 1.15 + 0.5 * k : 0.25); own.at.value.copy(k > 0.3 ? car.world(side * 0.72, 0.42, c + 0.62) : car.world(w.x + Math.sin(yaw) * 0.45, 1.0 - 0.3 * S.low, w.z + Math.cos(yaw) * 0.45));
    }
    var clock = 0;
    function draw(dt, eye) {
      cast(); if (!rides) return; clock += dt;
      if (S.warm === undefined) { S.warm = 2; } if (S.warm > 0) { S.warm -= 1; rides.all.forEach(function (o) { o.hold.traverse(function (m) { m.frustumCulled = S.warm > 0 ? false : true; }); o.wasOn = o.hold.visible; o.hold.visible = true; }); car.step(dt); if (S.warm === 0) { rides.all.forEach(function (o) { o.hold.visible = false; }); people(); } return; } if (S.seated !== S.sawSeat) { S.sawSeat = S.seated; people(); } car.dim.value = S.dim; if (car.wave) { var W = S.act === "after" && S.wave > 0 ? S.wave : 0; car.wave(W ? function (z) { var on = Math.max(0, Math.min(1, ((z + HALF) / (2 * HALF) + 0.22 - W * 1.25) * 6)); return on * S.dim; } : null); } var t = clock, dark = S.act === "beasts" || S.act === "hare";
      rides.sit.forEach(function (o, i) { if (o.sings) { o.k.turnTo = 0.2 * Math.sin(t * 0.5 + i); o.k.step(dt, kit.loud ? kit.loud(t - i * 0.1) : 0.3 + 0.3 * Math.sin(t * 5 + i)); } else { o.k.joy = o === rides.girl ? 0.5 : 0.25; o.k.nodTo = 0.18; o.k.turnTo = 0.12 * Math.sin(t * 0.4 + i * 2); o.k.step(dt, 0); } });
      // The step goes by the metres really walked, so that no foot slides.
      function walk(o, x, z, yaw, goes) { var far = Math.abs(z - (o.wasZ === undefined ? z : o.wasZ)), u = o.k.uniforms; o.wasZ = z; if (far < 0.6) o.gait = (o.gait || 0) + far / 0.215; u.gait.value = o.gait || 0; u.amp.value += ((goes ? 1 : 0) - u.amp.value) * Math.min(1, dt * 5); o.hold.visible = z > -HALF - 0.2 && z < HALF + 0.2; car.put(o, x, z, 0.02 + u.amp.value * (0.012 + 0.018 * Math.cos(u.gait.value * 2)), yaw + Math.sin(u.gait.value) * 0.035 * u.amp.value); o.k.joy = goes ? 0.1 : 0.4; o.k.step(dt, 0); }
      var man = rides.guards[0], g = S.guard; if (!g || dark) man.hold.visible = false; else { man.turn = (man.turn || 0) + ((S.seated && S.act === "question" ? -1.45 : 0) - (man.turn || 0)) * Math.min(1, dt * 4); walk(man, g.x, g.z, man.turn, g.walks, g.kind === "strict" ? 3.6 : 5.2); man.k.nodTo = S.act === "question" ? (S.shown ? 0.25 : 0.10) : g.kind === "strict" ? -0.05 : 0.05; man.k.turnTo = g.kind === "easy" ? 0.5 * Math.sin(t * 0.7) : g.kind === "strict" ? 0.35 * Math.sin(t * 1.3) : 0; }
      S.thump = Math.max(0, (S.thump || 0) - dt * 4); if (S.act === "after" && !S.sat) carry(dt, S.frost); else if (S.act !== "carried") rides.frost.hold.visible = false;
      rides.moroz.hold.visible = S.sat && S.act !== "carried"; if (S.act !== "after" || S.sat) { rides.sack.hold.visible = S.act !== "carried" && (S.sat || S.act === "hare" || S.act === "sack"); if (rides.sack.hold.visible) { ground(); lie(); car.put(rides.sack, 0.98, LAST - 1.02, 0.02, 0); } } if (rides.moroz.hold.visible) { rides.moroz.k.joy = 0.35; rides.moroz.k.nodTo = 0.34; rides.moroz.k.uniforms.blink.value = 1; rides.moroz.k.next = 9; rides.moroz.k.step(dt, 0.05 + 0.05 * Math.sin(t * 1.3)); rides.moroz.k.uniforms.blink.value = 1; }
      if (rides.hare.hold.visible) { rides.hare.k.joy = 0.35; rides.hare.k.nodTo = -0.84 + (S.act === "hare" ? 0.22 * Math.max(0, Math.sin(S.t * 3)) : 0); rides.hare.k.turnTo = S.act === "hare" ? (S.t > 2.2 && Math.sin(S.t * 1.1) > 0 ? 0.35 : 0) : 0.1; rides.hare.k.step(dt, 0); } rides.sack.k.joy = S.act === "sack" ? 1.5 : 0.1; rides.sack.k.step(dt, 0);
      var lit = null; rides.beasts.forEach(function (o, i) { var b = S.beasts[i]; if (!b || !dark) { o.hold.visible = false; return; } o.hold.visible = true; var turn = b.rest > 0 && b.rest < 1.5 ? (1 - b.rest / 1.5) * Math.PI : 0, yaw = (b.way > 0 ? 0 : Math.PI) + turn, run = b.mood === "run", sniffs = b.sniff > 0, stands = sniffs || b.rest > 0 || b.stun > 0, u = o.k.uniforms, ease = function (v, to, k) { v.value += (to - v.value) * Math.min(1, dt * k); }, strikes = S.hit && S.hit.who === i ? Math.sin(Math.min(1, S.hit.t / 0.45) * Math.PI) : 0;
        u.gait.value = b.stride * WALK / (run ? 0.30 : 0.190); ease(u.amp, stands ? 0 : run ? 1.35 : 1, 4); ease(u.low, b.stun > 0 ? 1.15 : sniffs ? 0.95 : b.mood === "creep" ? 0.85 : run ? 0.30 : 0.05, 2.6); ease(u.gape, 0.13, 9); u.kick.value = strikes; ease(u.slit, 1, 9);
        car.put(o, 0, b.z + (strikes ? strikes * 0.35 * b.way : 0), 0.02, yaw + Math.sin(u.gait.value) * 0.030 * u.amp.value);
        // The lid is heavy while he is calm, and opens wide when he has understood.
        o.k.lid = b.stun > 0 ? 0.85 : 0.40 - 0.34 * Math.max(b.look, sniffs ? 0.5 : 0); u.soul.value = 0.55 + 1.5 * b.look + (sniffs ? 0.5 : 0);
        o.k.joy = 0.12; o.k.nodTo = strikes ? -0.25 : sniffs ? 0.30 + 0.08 * Math.sin(S.t * 7) : b.mood === "creep" ? 0.14 + 0.05 * Math.sin(b.stride * 2.1) : 0.06 + 0.06 * Math.sin(b.stride * 2.1) - 0.16 * b.look; o.k.turnTo = sniffs || b.look > 0.05 ? Math.max(-0.55, Math.min(0.55, last.x * 0.7 * b.way)) : 0.42 * Math.sin(b.stride * 0.9); o.k.step(dt, strikes || run ? 1 : sniffs ? 0.62 : 0.40 + 0.14 * Math.sin(S.t * 1.9 + i));
        if (fx) breathe(dt, o, b, i, yaw, u);
        if (!lit || Math.abs(b.z - last.z) < Math.abs(lit.z - last.z)) lit = b; });
      // One light more: the ticket in the bright carriage, the eyes of the nearest beast in the dark one.
      if (lit) { car.page.value.set(1.0, 0.70, 0.22).multiplyScalar(1.5 + 1.6 * lit.look); car.pageAt.value.copy(car.world(0, 0.92, lit.z + lit.way * 1.75)); if (S.act === "hare") { car.page.value.set(1.0, 0.70, 0.36).multiplyScalar(2.7 * Math.min(1, S.t * 1.6)); car.pageAt.value.copy(car.world(0.30, 0.52, LAST - 0.42)); } } else { car.page.value.set(1.0, 0.72, 0.28).multiplyScalar(1.7); car.pageAt.value.copy(car.world(-1.10, 1.20, bayZ(GIRL) - 0.38)); }
      if (S.act === "carried") carry(dt, S.frost); lead(dt);
      if (!dark) rides.feelers.forEach(function (o, i) { if (o) o.hold.visible = false; if (ropes[i]) ropes[i].m.visible = false; }); if (!dark) { strings.forEach(function (x) { x.m.visible = false; }); if (drool) drool.m.visible = false; }
      if (fx) {
        fx.sweets.forEach(function (o, i) { o.visible = !!(S.sweets[i] && !S.sweets[i].taken); }); S.sweets.forEach(function (o, i) { var m = fx.candy(i); if (o.taken) { m.visible = false; return; } m.visible = true; m.position.copy(car.place(o.x, 0.045 + Math.max(0, 0.75 - o.t * 1.9) + Math.max(0, 0.10 * Math.sin(Math.min(1, Math.max(0, o.t - 0.4) * 2.6) * Math.PI)), o.z)); m.quaternion.copy(car.turn(o.x, o.z)); m.rotateY(o.turn); m.rotateZ(Math.PI / 2); });
        var h = S.act === "beasts" || S.act === "hare" ? S.hole : null; fx.hole.visible = !!h; if (h) {
          if (h.at !== h.z) { h.at = h.z; fx.lay(fx.hole, h.x, 0.022, h.z); } fx.hole.material.uniforms.eaten.value = h.eaten; fx.hole.material.uniforms.open_.value = Math.max(0, Math.min(1, (h.eaten - SLIT) / 0.30)); fx.hole.material.uniforms.fix.value = S.fix; fx.hole.material.uniforms.shut.value = h.shut; var wide = h.grow || 1; fx.hole.scale.setScalar(wide); if (wide > 1.02 && h.shut <= 0) { fx.hole.position.copy(car.place(h.x + Math.sin(S.t * 47) * 0.003 * wide, 0.022, h.z)); if (Math.random() < 0.12 * wide) { var A = Math.random() * 6.283; fx.spawn({ x: h.x + Math.cos(A) * 0.36 * wide, h: 0.05, z: h.z + Math.sin(A) * 0.36 * wide, vx: 0, vh: 0.5, vz: 0, to: [h.x, h.z], pull: 9, life: 0.8, size: 0.05 + 0.03 * Math.random(), a: 1, c: Math.random() < 0.5 ? [0.20, 0.10, 0.05] : [0.04, 0.16, 0.11] }); } S.shake = Math.max(0, wide - 1.2); } else S.shake = 0;
          // The air goes: from all sides, faster and faster, down into the dark.
          S.wisp = (S.wisp || 0) + dt; if (h.shut <= 0 && h.eaten > SLIT && S.wisp > 0.035) { S.wisp = 0; var a = Math.random() * 6.283, l = 0.7 + Math.random() * 0.9; fx.spawn({ x: Math.max(-1.1, Math.min(1.1, h.x + Math.cos(a) * l)), h: 0.12 + Math.random() * 0.75, z: h.z + Math.sin(a) * l, vx: 0, vh: 0, vz: 0, to: [h.x, h.z], pull: 5.5, life: 0.95, size: 0.034, grow: 1.4, a: 0.42 * Math.min(1, (h.eaten - SLIT) * 3), soft: true, c: [0.72, 0.92, 1.0] }); if (h.eaten < 0.95 || Math.random() < 0.2) fx.spawn({ x: h.x + Math.cos(a) * 0.22 * h.eaten, h: 0.03, z: h.z + Math.sin(a) * 0.22 * h.eaten, vx: 0, vh: 0.28, vz: 0, life: 0.9, size: 0.026, grow: 1.8, a: 0.22, soft: true, c: [0.50, 0.90, 0.30] }); }
        }
        var gum = S.gum && !S.gum.used && S.act === "beasts" ? S.gum : null; fx.gum.visible = !!gum; if (gum) { if (gum.got) fx.gum.position.copy(car.place(last.x + 0.16, 0.62 - 0.30 * S.low, last.z)); else fx.gum.position.copy(car.place(gum.x, 0.042, gum.z)); }
        var pn = S.act === "beasts" ? S.panel : null; fx.panel.visible = !!pn; if (pn) { if (!pn.set) { pn.set = true; fx.lay(fx.panel, pn.x * 1.636, 0.52, pn.z, false); fx.panel.rotateY(-pn.x * Math.PI / 2); } fx.panel.material.uniforms.air.value = S.airs[sectionOf(pn.z)]; fx.panel.material.uniforms.lit.value = pn.lit; if (S.gust > 0) fx.spawn({ x: pn.x * (1.45 - Math.random() * 0.3), h: 1.86, z: pn.z + (Math.random() - 0.5) * 0.5, vx: -pn.x * 0.5, vh: -0.7, vz: (Math.random() - 0.5) * 0.4, life: 1.0, size: 0.10, grow: 2.2, a: 0.26, soft: true, c: [0.75, 0.95, 1.0] }); }
        fx.step(dt);
      }
      car.step(dt);
    }
    return { state: S, enter: enter, resume: resume, step: step, use: use, kick: kick, crawl: crawl, AIR: AIR, TONGUE: TONGUE, HOLD: HOLD, LET: LET, SLIT: SLIT, sectionOf: sectionOf, walls: walls, goal: goal, show: show, draw: draw, people: people, SPOT: SPOT, bayZ: bayZ, bayOf: bayOf, inGap: inGap, girlBay: GIRL, carried: function () { S.frost = LAST + 0.2; S.sat = false; S.haul = { gait: 0.3, speed: 0, rest: 0, done: false }; set("carried"); S.beasts = []; people(); }, START: START, LAST: LAST,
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
      // Acid on a carpet, gum that sticks, a beast that was kicked.
      sizzle: function (x) { breath(0.10 * (x || 1)); for (var i = 0; i < 9; i += 1) (function (k) { setTimeout(function () { thud(2600 + Math.random() * 1800, 0.020, 0.05, 0.6); }, k * 70 + Math.random() * 60); })(i); },
      pop: function (k) { thud(k === 2 ? 1250 : 420, 0.14, 0.09, k === 2 ? 1.5 : 2.2); }, yelp: function () { thud(620, 0.20, 0.22, 1.7); setTimeout(function () { thud(980, 0.16, 0.30, 0.5); }, 150); },
      // Ded Moroz snores, the nearer the louder; the air whistles away.
      snore: function (x) { breath(0.05 + x * 0.13); }, wind: function (x) { if (low) low.frequency.value += (170 + x * 900 - low.frequency.value) * 0.05; },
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
