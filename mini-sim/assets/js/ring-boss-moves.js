/*
 * BCMRingBossMoves — the moves of the six Ring boss forms after the Pig
 * (owner 22.11.2026: "Бои с боссами Ring"; RING_BOSS_AND_MAZE_GAMEPLAY_SPEC.md).
 *
 * Pure maths, no THREE: ring-platformer.js draws the tells and hazards and
 * applies the damage. Every attack comes after a visible tell (>= 0.5 s), has a
 * bounded hitbox and leaves a window when the core is open.
 *
 *   const boss = BCMRingBossMoves.create(phase 1..6, { homeX, seed });
 *   const out = boss.step(dt, { targetX, targetY, hurt, rage });
 *   out = { form, state, x, y, facing, vulnerable, attacking, tell, hazards, cue }
 *     tell / hazard = { kind, x0, x1, y0, y1 } in world metres (y from the floor)
 *   boss.canBeHit(fromX) — the Brawler takes shots in the back at any time.
 *
 * Forms (stage 2..7 of the fight):
 *   roller  — wind-up, rolls across the floor, stuck at the wall: core open.
 *   walker  — walks, lifts a leg, stomps two ground waves, leg planted: open.
 *   orbiter — hovers with orbiting shards, marks the floor, drops an orb, opens.
 *   brawler — advances, winds up a fist zone, punches, fist stuck: open; back always.
 *   runner  — revs, dashes across leaving exhaust, overheats after two passes: open.
 *   stalker — marks a landing zone, leaps, lands in it, recovers: open.
 * A form down to half its health (ctx.hurt) changes its pattern: it strikes more times in a
 * row, each strike after its own tell, before the core opens (PATTERNS[form].hurt).
 * At its last third (ctx.rage) the number of strikes is drawn anew every time, never the same
 * twice running; after the longest series the core stays open longer (PATTERNS[form].rage).
 * Numbers are first-pass values for playtest, not final tuning.
 */
(function (root) {
  "use strict";

  var FORMS = ["roller", "walker", "orbiter", "brawler", "runner", "stalker"];
  var HALF_ARENA = 9;

  // One source of truth for the six boss forms. This describes the current fight; it does not tune it.
  // Durations are seconds. jitter:true preserves the original seeded ±8% variation at the same transition.
  // role/tell/hazard/cue are consumable phase metadata for QA, HUD and future tuning.
  var PATTERNS = {
    roller: { entry: "idle", entryJitter: false, strikes: 1, hurt: { again: "windup", strikes: 2, cue: "КАТОК РАЗОЗЛИЛСЯ · КАТИТСЯ ТУДА И ОБРАТНО" },
      rage: { strikes: [1, 2, 3], longWindow: 1.5, cue: "КАТОК В ЯРОСТИ · СЧИТАТЬ БЕСПОЛЕЗНО, СМОТРИ НА МЕТКИ" }, states: {
      idle: { duration: 0.6, jitter: true, role: "idle", cue: "КАТОК КРУТИТСЯ" },
      windup: { duration: 0.8, jitter: true, role: "telegraph", tell: "lane", cue: "КАТОК РАЗГОНЯЕТСЯ · ПРЫГАЙ ЧЕРЕЗ НЕГО" },
      roll: { duration: 9, role: "attack", hazard: "roll", cue: "КАТОК КАТИТСЯ" },
      stunned: { duration: 1.5, jitter: true, role: "vulnerable", cue: "КАТОК В СТЕНЕ · ЯДРО ОТКРЫТО" }
    } },
    walker: { entry: "walk", entryJitter: false, strikes: 1, hurt: { again: "lift", strikes: 2, cue: "ШАГОХОД РАЗОЗЛИЛСЯ · ТОПАЕТ ДВАЖДЫ" },
      rage: { strikes: [1, 2, 3], longWindow: 1.5, cue: "ШАГОХОД В ЯРОСТИ · ТОПАЕТ, СКОЛЬКО ЗАХОЧЕТ" }, states: {
      walk: { duration: 1.4, jitter: true, role: "move", cue: "ШАГОХОД ИДЁТ" },
      lift: { duration: 0.7, jitter: true, role: "telegraph", tell: "stomp", cue: "ШАГОХОД ПОДНЯЛ НОГУ · ГОТОВЬСЯ ПРЫГАТЬ" },
      stomp: { duration: 0.15, role: "attack", hazard: "wave", cue: "ТОПОТ · ПРЫГАЙ ЧЕРЕЗ ВОЛНУ" },
      planted: { duration: 1.1, jitter: true, role: "vulnerable", cue: "НОГА УВЯЗЛА · ЯДРО ОТКРЫТО" }
    } },
    orbiter: { entry: "orbit", entryJitter: false, strikes: 1, hurt: { again: "mark", strikes: 2, cue: "ОРБИТА РАЗОЗЛИЛАСЬ · ДВА СГУСТКА ПОДРЯД" },
      rage: { strikes: [1, 2, 3], longWindow: 1.5, cue: "ОРБИТА В ЯРОСТИ · СГУСТКИ БЕЗ СЧЁТА, СМОТРИ НА МЕТКИ" }, states: {
      orbit: { duration: 1.6, jitter: true, role: "move", hazard: "shard", cue: "ОРБИТА · ЛЕТИ: ПРЫЖОК = ИМПУЛЬС · ПОЛ УХОДИТ — ДЕРЖИСЬ В ВОЗДУХЕ ИЛИ НА УСТУПАХ" },
      mark: { duration: 0.8, jitter: true, role: "telegraph", tell: "drop", cue: "СВЕТЛЫЙ СТОЛБ · УЛЕТИ ИЗ НЕГО" },
      drop: { duration: 0.6, role: "attack", hazard: "orb", cue: "СГУСТОК ПАДАЕТ" },
      open: { duration: 1.4, jitter: true, role: "vulnerable", cue: "ОБЛОМКИ РАЗЛЕТЕЛИСЬ · ЯДРО ОТКРЫТО" }
    } },
    brawler: { entry: "advance", entryJitter: false, strikes: 1, hurt: { again: "windup", strikes: 2, cue: "БОЕЦ РАЗОЗЛИЛСЯ · БЬЁТ ДВАЖДЫ" },
      rage: { strikes: [1, 2, 3], longWindow: 1.5, cue: "БОЕЦ В ЯРОСТИ · БЬЁТ, СКОЛЬКО ЗАХОЧЕТ" }, states: {
      advance: { duration: 1.8, jitter: true, role: "move", cue: "БОЕЦ ИДЁТ · ЗАЙДИ СО СПИНЫ" },
      back: { duration: 3, role: "move", cue: "БОЕЦ ОТХОДИТ К СТЕНЕ" },
      charge: { duration: 1.6, role: "telegraph", tell: "aim", cue: "ПУШКА ЗАРЯЖАЕТСЯ · ЛИНИЯ НА ТВОЁМ ЯРУСЕ — ПРЫГАЙ НА ДРУГОЙ" },
      aim: { duration: 0.7, role: "telegraph", tell: "aim", cue: "ЦЕЛИТСЯ · СМЕНИ ЯРУС" },
      fire: { duration: 0.25, role: "attack", hazard: "plasma", cue: "ЗАЛП!" },
      recover: { duration: 0.6, role: "recovery", cue: "ОТДАЧА" },
      drink: { duration: 2.7, role: "guarded", shielded: true, cue: "ПЬЁТ ПОД ЩИТОМ · ЧИНИТСЯ — ЖДИ" },
      taunt: { duration: 2.1, role: "vulnerable", cue: "ХОХОЧЕТ · ЯДРО ОТКРЫТО — БЕЙ!" },
      windup: { duration: 0.9, jitter: true, role: "telegraph", tell: "fist", cue: "ЗАМАХ · УЙДИ ИЗ ЗОНЫ УДАРА" },
      punch: { duration: 0.25, role: "attack", hazard: "fist", cue: "УДАР" },
      stuck: { duration: 1.2, jitter: true, role: "vulnerable", cue: "КУЛАК ЗАСТРЯЛ · ЯДРО ОТКРЫТО" }
    } },
    runner: { entry: "rev", entryJitter: false, strikes: 2, hurt: { again: "turn", strikes: 3, cue: "ГОНЩИК РАЗОЗЛИЛСЯ · ТРИ ЗАЕЗДА ПОДРЯД" },
      rage: { strikes: [2, 3, 4], longWindow: 1.5, cue: "ГОНЩИК В ЯРОСТИ · ЗАЕЗДЫ БЕЗ СЧЁТА" }, states: {
      rev: { duration: 0.7, jitter: true, role: "telegraph", tell: "lane", cue: "ГОНЩИК РЕВЁТ · ПРЫГАЙ ЧЕРЕЗ НЕГО" },
      dash: { duration: 9, role: "attack", hazard: "chassis", cue: "ГОНЩИК ЛЕТИТ" },
      turn: { duration: 0.5, role: "move", cue: "РАЗВОРОТ" },
      overheat: { duration: 1.8, jitter: true, role: "vulnerable", cue: "ПЕРЕГРЕВ · ЯДРО ОТКРЫТО" }
    } },
    stalker: { entry: "stalk", entryJitter: false, strikes: 1, hurt: { again: "mark", strikes: 2, cue: "ТЕНЬ РАЗОЗЛИЛАСЬ · ДВА ПРЫЖКА ПОДРЯД" },
      rage: { strikes: [1, 2, 3], longWindow: 1.5, cue: "ТЕНЬ В ЯРОСТИ · ПРЫГАЕТ, СКОЛЬКО ЗАХОЧЕТ" }, states: {
      stalk: { duration: 1.2, jitter: true, role: "move", cue: "ТЕНЬ КРАДЁТСЯ" },
      mark: { duration: 0.9, jitter: true, role: "telegraph", tell: "landing", cue: "ТЕНЬ МЕТИТ МЕСТО · УЙДИ ИЗ МЕТКИ" },
      leap: { duration: 0.5, role: "attack", hazard: "leap", cue: "ТЕНЬ ПРЫГАЕТ" },
      land: { duration: 0.2, role: "attack", hazard: "landing", cue: "ПРИЗЕМЛЕНИЕ" },
      recover: { duration: 1.3, jitter: true, role: "vulnerable", cue: "ТЕНЬ ОШЕЛОМЛЕНА · ЯДРО ОТКРЫТО" }
    } }
  };

  // Keep configuration immutable: an accidental HUD mutation must not alter the fight.
  Object.keys(PATTERNS).forEach(function (form) {
    var states = PATTERNS[form].states;
    Object.keys(states).forEach(function (state) { Object.freeze(states[state]); });
    Object.freeze(states);
    Object.freeze(PATTERNS[form].hurt);
    Object.freeze(PATTERNS[form].rage.strikes);
    Object.freeze(PATTERNS[form].rage);
    Object.freeze(PATTERNS[form]);
  });
  Object.freeze(PATTERNS);

  function seeded(seed) {
    var s = (Number(seed) >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function box(kind, x0, x1, y0, y1) {
    return { kind: kind, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: y0, y1: y1 };
  }

  function create(phase, opts) {
    var o = opts || {};
    var form = FORMS[(Math.max(1, Number(phase) || 1) - 1) % FORMS.length];
    var pattern = PATTERNS[form];
    var homeX = Number(o.homeX) || 0;
    var minX = homeX - HALF_ARENA + 0.8;
    var maxX = homeX + HALF_ARENA - 0.8;
    var rand = seeded(((Number(o.seed) >>> 0) ^ Math.imul(Number(phase) || 1, 0x9e3779b1)) >>> 0);
    // The strike draw has its own stream: it must not move the ±8% of the phase times.
    var randStrikes = seeded(((Number(o.seed) >>> 0) ^ Math.imul(Number(phase) || 1, 0x85ebca6b)) >>> 0);
    var clampX = function (x) { return Math.max(minX, Math.min(maxX, x)); };
    var jitter = function (v) { return v * (0.92 + rand() * 0.16); };

    var s = {
      x: homeX, y: 0, facing: -1, state: "", t: 0, dur: 0, clock: 0,
      vulnerable: false, attacking: false, tell: null,
      dir: -1, strikes: 0, drawn: 0, lastDrawn: 0, waves: [], patches: [], lastPatchX: null,
      mark: null, fromX: 0, orbAngle: 0, orbRadius: 1.8, orbY: 0, cycle: 0, band: null, balls: [], shotsLeft: 0,
      sparks: [], bubbles: []
    };
    // Owner 22.11.2026 "Полёт в фазе Орбиты": the Orbiter is fought in Balloon flight.
    // Two electric clots cross the arena, a low one and a high one, in opposite
    // directions; air bubbles refill jet and breath and come back after a while.
    var flight = form === "orbiter";
    var CEILING = 8;
    var BUBBLE_RESPAWN = 6;
    // Owner 23.11.2026 "Пропасть в арене": the floor warns for FLOOR_WARN seconds,
    // then gives way; two ledges by the walls stay (the low bubble hangs over one).
    var FLOOR_WARN = 2.5;
    var PIT = { x0: homeX - 9.5, x1: homeX + 9.5 };
    var LEDGES = [{ x0: homeX - 8.6, x1: homeX - 5.6 }, { x0: homeX + 5.6, x1: homeX + 8.6 }];
    function pitOpen() { return flight && s.clock >= FLOOR_WARN; }
    if (flight) {
      s.sparks = [
        { x: minX + 1, y: 1.2, dir: 1, speed: 2.4, r: 0.38 },
        { x: maxX - 1, y: 5.0, dir: -1, speed: 3.0, r: 0.38 }
      ];
      s.bubbles = [
        { id: 0, x: homeX - 6.5, y: 1.3 },
        { id: 1, x: homeX - 2.5, y: 3.0 },
        { id: 2, x: homeX + 2.5, y: 6.4 },
        { id: 3, x: homeX + 6.5, y: 2.4 }
      ].map(function (b) { b.wait = 0; return b; });
    }
    function go(state, jitterOverride) {
      var spec = pattern.states[state];
      if (!spec) throw new Error("Undeclared Ring boss state: " + form + "." + state);
      s.state = state;
      s.t = 0;
      var useJitter = typeof jitterOverride === "boolean" ? jitterOverride : !!spec.jitter;
      s.dur = useJitter ? jitter(spec.duration) : spec.duration;
    }

    // The pilots fly and the floor is gone: the mark is the whole column the orb falls through.
    function dropColumn() { return box("drop", s.mark.x0, s.mark.x1, 0, s.y + 0.45); }
    function markFloor(targetX, half) { var x = clampX(targetX); s.mark = { x0: x - half, x1: x + half }; }
    // After a strike: the form tells and strikes again while its pattern asks for more, then the core opens.
    function strikeDone(open, targetX, c) {
      s.strikes += 1;
      if (c.rage && !s.drawn) {
        var choice = pattern.rage.strikes.filter(function (n) { return n !== s.lastDrawn; });
        s.drawn = s.lastDrawn = choice[Math.floor(randStrikes() * choice.length)];
      }
      var wanted = s.drawn || (c.hurt ? pattern.hurt.strikes : pattern.strikes);
      if (s.strikes < wanted) {
        if (form === "brawler") s.facing = targetX < s.x ? -1 : 1;
        if (form === "orbiter") markFloor(targetX, 0.8);
        if (form === "stalker") markFloor(targetX, 1.2);
        go(pattern.hurt.again);
        return;
      }
      var longest = s.drawn === Math.max.apply(null, pattern.rage.strikes);
      s.strikes = 0;
      s.drawn = 0;
      go(open);
      if (longest) s.dur *= pattern.rage.longWindow;
    }

    // Entry state is data-driven. A form starts at its exact base duration; only later loops apply jitter.
    if (form === "orbiter") s.y = 3.4;
    else if (form === "runner") { s.x = maxX; s.dir = -1; }
    go(pattern.entry, pattern.entryJitter);

    function towardTarget(targetX, speed, dt) {
      var dx = targetX - s.x;
      if (Math.abs(dx) > 0.05) s.facing = dx < 0 ? -1 : 1;
      s.x = clampX(s.x + Math.max(-speed * dt, Math.min(speed * dt, dx)));
    }

    function step(dt, ctx) {
      var c = ctx || {};
      var d = Math.min(0.1, Math.max(0, Number(dt) || 0));
      var targetX = Number(c.targetX);
      if (!Number.isFinite(targetX)) targetX = homeX;
      s.t += d;
      s.clock += d;
      s.tell = null;
      s.attacking = false;
      s.vulnerable = false;
      s.shielded = false;
      var hazards = [];
      var done = s.t >= s.dur;

      if (form === "roller") {
        if (s.state === "idle") {
          s.facing = targetX < s.x ? -1 : 1;
          if (done) {
            s.dir = targetX < s.x ? -1 : 1;
            // Roll toward the player, but never into a wall it already touches.
            if ((s.dir < 0 && s.x - minX < 2) || (s.dir > 0 && maxX - s.x < 2)) s.dir = -s.dir;
            go("windup");
          }
        } else if (s.state === "windup") {
          s.facing = s.dir;
          s.tell = box("lane", s.x, s.dir < 0 ? minX - 0.8 : maxX + 0.8, 0, 1.3);
          if (done) go("roll");
        } else if (s.state === "roll") {
          s.attacking = true;
          s.x = clampX(s.x + s.dir * 13 * d);
          hazards.push(box("roll", s.x - 0.8, s.x + 0.8, 0, 1.3));
          if (s.x <= minX + 1e-6 || s.x >= maxX - 1e-6) {
            s.dir = -s.dir;
            strikeDone("stunned", targetX, c);
          }
        } else if (s.state === "stunned") {
          s.vulnerable = true;
          if (done) go("idle");
        }
      } else if (form === "walker") {
        if (s.state === "walk") {
          towardTarget(targetX, 2.2, d);
          if (done) go("lift");
        } else if (s.state === "lift") {
          s.tell = box("stomp", s.x - 6, s.x + 6, 0, 0.7);
          if (done) {
            go("stomp");
            s.waves.push({ x: s.x - 0.6, dir: -1 }, { x: s.x + 0.6, dir: 1 });
          }
        } else if (s.state === "stomp") {
          s.attacking = true;
          if (done) strikeDone("planted", targetX, c);
        } else if (s.state === "planted") {
          s.vulnerable = true;
          if (done) go("walk");
        }
      } else if (form === "orbiter") {
        s.x = clampX(homeX + Math.sin(s.clock * 0.6) * 3);
        s.y = 3.4;
        s.orbAngle += d * 1.2;
        // The shards spread and gather in flight: a jump of 1.4 m in one frame hit without a sign.
        var spread = s.state === "open" ? 3.2 : 1.8;
        s.orbRadius += Math.max(-2.4 * d, Math.min(2.4 * d, spread - s.orbRadius));
        var radius = s.orbRadius;
        for (var k = 0; k < 3; k += 1) {
          var a = s.orbAngle + (k * Math.PI * 2) / 3;
          var sx = s.x + Math.cos(a) * radius;
          var sy = s.y + Math.sin(a) * radius;
          hazards.push(box("shard", sx - 0.25, sx + 0.25, sy - 0.25, sy + 0.25));
        }
        if (s.state === "orbit") {
          if (done) {
            markFloor(targetX, 0.8);
            go("mark");
          }
        } else if (s.state === "mark") {
          s.tell = dropColumn();
          if (done) { s.orbY = s.y; go("drop"); }
        } else if (s.state === "drop") {
          s.attacking = true;
          s.tell = dropColumn();
          s.orbY = Math.max(0.45, s.y - (s.t / 0.6) * s.y);
          var cx = (s.mark.x0 + s.mark.x1) / 2;
          hazards.push(box("orb", cx - 0.45, cx + 0.45, s.orbY - 0.45, s.orbY + 0.45));
          if (done) strikeDone("open", targetX, c);
        } else if (s.state === "open") {
          s.vulnerable = true;
          if (done) go("orbit");
        }
      } else if (form === "brawler") {
        // The Brawler is 2.2 times bigger (owner 23.11.2026): its fist reaches 1.6–5 m ahead and
        // up to 2.6 m — the low ledge (1.4 m) is in reach, the high one (2.8 m) is not, so a
        // pilot up there gets the cannon instead.
        var reach = function () { return box("fist", s.x + s.facing * 1.6, s.x + s.facing * 5.0, 0, 2.6); };
        // Owner 23.11.2026: the plasma cannon (owner video). It marks a band at the tier the
        // pilot stands on (floor 0, ledges 1.4 / 2.8 m) and fires across the arena: the
        // answer is to change tier. A pilot hiding up on a ledge always gets the cannon.
        var targetY = Number(c.targetY) || 0;
        // Owner 23.11.2026: "это сам свин боец должен так атаковать, он большой, а игрок между
        // платформами прыгает и убегает от выстрела". The cannon is a volley of three plasma
        // balls from the far wall; each is aimed at the tier the pilot is on when its aim
        // starts (floor 0, ledges 1.4 / 2.8 m) and flies across the arena at 11 m/s.
        var tierBand = function (y) {
          var tier = y < 0.7 ? 0 : y < 2.1 ? 1.4 : 2.8;
          return { y0: tier + 0.45, y1: tier + 1.25 };
        };
        var muzzleX = function () { return s.x + s.facing * 2.4; };
        var aimLine = function () {
          var mx = muzzleX();
          return box("aim", mx, s.facing < 0 ? minX - 1 : maxX + 1, s.band.y0, s.band.y1);
        };
        if (s.state === "advance") {
          towardTarget(targetX, 1.8, d);
          if (done || Math.abs(targetX - s.x) < 3) {
            s.cycle += 1;
            if (targetY > 1 || s.cycle % 2 === 0) {
              // Step back to the wall away from the pilot: the balls get the whole arena.
              s.backTo = targetX < homeX ? maxX : minX;
              go("back");
            } else go("windup");
          }
        } else if (s.state === "back") {
          s.facing = s.backTo > s.x ? 1 : -1;
          s.x = clampX(s.x + Math.max(-5 * d, Math.min(5 * d, s.backTo - s.x)));
          if (Math.abs(s.x - s.backTo) < 0.05 || done) {
            s.facing = targetX < s.x ? -1 : 1;
            s.band = tierBand(targetY);
            s.shotsLeft = 3;
            go("charge");
          }
        } else if (s.state === "charge" || s.state === "aim") {
          s.tell = aimLine();
          if (done) {
            s.balls.push({ x: muzzleX(), dir: s.facing, y0: s.band.y0, y1: s.band.y1 });
            s.shotsLeft -= 1;
            hazards.push(box("plasma", muzzleX() - 0.5, muzzleX() + 0.5, s.band.y0, s.band.y1));
            s.launched = true;
            go("fire");
            s.attacking = true;
          }
        } else if (s.state === "fire") {
          s.attacking = true;
          if (done) {
            if (s.shotsLeft > 0) {
              s.facing = targetX < s.x ? -1 : 1;
              s.band = tierBand(targetY);
              go("aim");
            } else go("recover");
          }
        } else if (s.state === "recover") {
          // Owner 23.11.2026: after the shot it sits down and drinks to recover; its shields
          // hold, shots are useless (even in the back) and it mends. Then it laughs, mouth
          // open — that is the window. Clip lengths: drink 2.7 s, laugh 2.1 s.
          if (done) { go("drink"); s.shielded = true; }
        } else if (s.state === "drink") {
          s.shielded = true;
          if (done) { go("taunt"); s.shielded = false; s.vulnerable = true; }
        } else if (s.state === "taunt") {
          s.vulnerable = true;
          if (done) { go("advance"); s.vulnerable = false; }
        } else if (s.state === "windup") {
          s.tell = reach();
          if (done) go("punch");
        } else if (s.state === "punch") {
          s.attacking = true;
          hazards.push(reach());
          if (done) strikeDone("stuck", targetX, c);
        } else if (s.state === "stuck") {
          s.vulnerable = true;
          if (done) go("advance");
        }
      } else if (form === "runner") {
        if (s.state === "rev") {
          s.facing = s.dir;
          s.tell = box("lane", minX - 0.8, maxX + 0.8, 0, 1.2);
          if (done) { s.lastPatchX = s.x; go("dash"); }
        } else if (s.state === "dash") {
          s.attacking = true;
          s.x = clampX(s.x + s.dir * 16 * d);
          hazards.push(box("chassis", s.x - 1, s.x + 1, 0, 1.2));
          if (Math.abs(s.x - s.lastPatchX) >= 1.2) {
            s.patches.push({ x: s.x, life: 1.0 });
            s.lastPatchX = s.x;
          }
          if (s.x <= minX + 1e-6 || s.x >= maxX - 1e-6) {
            s.dir = -s.dir;
            strikeDone("overheat", targetX, c);
          }
        } else if (s.state === "turn") {
          s.facing = s.dir;
          if (done) go("rev");
        } else if (s.state === "overheat") {
          s.vulnerable = true;
          if (done) go("rev");
        }
      } else {
        // stalker
        if (s.state === "stalk") {
          s.y = 0;
          towardTarget(targetX, 1.2, d);
          if (done) {
            markFloor(targetX, 1.2);
            go("mark");
          }
        } else if (s.state === "mark") {
          s.tell = box("landing", s.mark.x0, s.mark.x1, 0, 0.2);
          if (done) { s.fromX = s.x; go("leap"); }
        } else if (s.state === "leap") {
          s.attacking = true;
          // The mark stays until the landing: without it a pilot walked back under the leap.
          s.tell = box("landing", s.mark.x0, s.mark.x1, 0, 0.2);
          var k2 = Math.min(1, s.t / 0.5);
          var to = (s.mark.x0 + s.mark.x1) / 2;
          s.x = s.fromX + (to - s.fromX) * k2;
          s.facing = to < s.fromX ? -1 : 1;
          // Owner 24.11.2026 (BUG-028): it crept 2.6 m up in the air. It stalks on the floor
          // and leaves it only for the leap.
          s.y = Math.sin(k2 * Math.PI) * 2.4;
          if (done) { s.x = to; s.y = 0; go("land"); }
        } else if (s.state === "land") {
          s.attacking = true;
          hazards.push(box("landing", s.mark.x0, s.mark.x1, 0, 1.6));
          if (done) strikeDone("recover", targetX, c);
        } else if (s.state === "recover") {
          s.vulnerable = true;
          if (done) go("stalk");
        }
      }

      // Orbiter flight: clots bounce between the walls and bob a little.
      s.sparks.forEach(function (sp, index) {
        sp.x += sp.dir * sp.speed * d;
        if (sp.x < minX) { sp.x = minX; sp.dir = 1; }
        if (sp.x > maxX) { sp.x = maxX; sp.dir = -1; }
        var cy = sp.y + Math.sin(s.clock * 1.3 + index * 2) * 0.25;
        hazards.push(box("spark", sp.x - sp.r, sp.x + sp.r, cy - sp.r, cy + sp.r));
      });
      s.bubbles.forEach(function (b) { if (b.wait > 0) b.wait = Math.max(0, b.wait - d); });

      // Walker waves and Runner exhaust live on after their attack.
      var justLaunched = !!s.launched;
      s.launched = false;
      s.balls = s.balls.filter(function (b, index) {
        // A ball launched this frame is already in the hazards; it moves from the next frame.
        if (justLaunched && index === s.balls.length - 1) return true;
        b.x += b.dir * 11 * d;
        if (b.x < minX - 1 || b.x > maxX + 1) return false;
        hazards.push(box("plasma", b.x - 0.5, b.x + 0.5, b.y0, b.y1));
        return true;
      });
      s.waves = s.waves.filter(function (w) {
        w.x += w.dir * 9 * d;
        if (w.x < minX - 0.8 || w.x > maxX + 0.8) return false;
        hazards.push(box("wave", w.x - 0.4, w.x + 0.4, 0, 0.8));
        return true;
      });
      s.patches = s.patches.filter(function (p) {
        p.life -= d;
        if (p.life <= 0) return false;
        hazards.push(box("exhaust", p.x - 0.5, p.x + 0.5, 0, 0.45));
        return true;
      });

      return {
        form: form, state: s.state, x: s.x, y: s.y, facing: s.facing,
        vulnerable: s.vulnerable, attacking: s.attacking, tell: s.tell,
        hazards: hazards, stateRole: pattern.states[s.state].role, stateDuration: s.dur, cue: pattern.states[s.state].cue || "",
        shielded: !!s.shielded, healing: !!s.shielded,
        charge: s.state === "charge" ? Math.min(1, s.t / s.dur) : s.state === "aim" ? 0.5 + 0.5 * Math.min(1, s.t / s.dur) : 0,
        muzzle: form === "brawler" ? { x: s.x + s.facing * 2.4, y: s.band ? (s.band.y0 + s.band.y1) / 2 : 1.2 } : null,
        balls: s.balls.map(function (b) { return { x: b.x, y: (b.y0 + b.y1) / 2, dir: b.dir }; }),
        flight: flight, drift: flight ? 1.2 : 0, ceiling: flight ? CEILING : 0,
        floorWarn: flight && !pitOpen(),
        pit: pitOpen() ? { x0: PIT.x0, x1: PIT.x1 } : null,
        ledges: flight ? LEDGES.map(function (l) { return { x0: l.x0, x1: l.x1 }; }) : [],
        bubbles: s.bubbles.filter(function (b) { return b.wait <= 0; })
          .map(function (b) { return { id: b.id, x: b.x, y: b.y + Math.sin(s.clock * 1.6 + b.id) * 0.15 }; })
      };
    }

    function canBeHit(fromX) {
      if (s.shielded) return false;
      if (s.vulnerable) return true;
      if (form === "brawler") return (Number(fromX) - s.x) * s.facing < 0;
      return false;
    }

    // A pilot (centre of the body at x, y) takes a bubble it flies through.
    function collect(x, y) {
      for (var i = 0; i < s.bubbles.length; i += 1) {
        var b = s.bubbles[i];
        if (b.wait > 0) continue;
        if (Math.abs(Number(x) - b.x) < 0.75 && Math.abs(Number(y) - b.y) < 0.95) { b.wait = BUBBLE_RESPAWN; return true; }
      }
      return false;
    }

    // True where the floor is gone: in the open pit and off both ledges.
    function pitAt(x) {
      if (!pitOpen()) return false;
      var px = Number(x);
      if (px < PIT.x0 || px > PIT.x1) return false;
      return !LEDGES.some(function (l) { return px >= l.x0 && px <= l.x1; });
    }
    // Middle of the ledge closest to x: where a fallen pilot comes back.
    function nearestLedge(x) {
      var px = Number(x) || homeX;
      var best = LEDGES[0];
      LEDGES.forEach(function (l) { if (Math.abs((l.x0 + l.x1) / 2 - px) < Math.abs((best.x0 + best.x1) / 2 - px)) best = l; });
      return (best.x0 + best.x1) / 2;
    }

    return { form: form, step: step, canBeHit: canBeHit, collect: collect, pitAt: pitAt, nearestLedge: nearestLedge, homeX: homeX, flight: flight, ceiling: flight ? CEILING : 0 };
  }

  root.BCMRingBossMoves = { create: create, FORMS: FORMS, PATTERNS: PATTERNS };
})(typeof window !== "undefined" ? window : globalThis);
