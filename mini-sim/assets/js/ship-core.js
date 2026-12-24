/*
 * BCMShipCore — one flight model for every ship in BCM4SA (owner 26.11.2026, IDEA-031: "давай сведём
 * управление кораблями в единый файл, как системный, чтобы не изобретать велосипед в каждой игре").
 *
 * Ship flight used to live in four places: open space and Warp (mini-sim.js), the seeded asteroid
 * (deep-space-warp.js / asteroid-maze-location.js), the ships and the carpet over a planet
 * (island/sim.ts, carpet.ts), and the races (game/sim.ts). This is the one model they move to; the
 * sphere planet Orbis (IDEA-033) flies on it first. Profiles differ by numbers only.
 *
 * Pure maths: no THREE, no DOM. Loaded as a page script (window.BCMShipCore) and imported by the
 * First Planet bundle; tested in scripts/ship-core.test.mjs.
 *
 *   const ship = BCMShipCore.create("hover", { position, forward });
 *   BCMShipCore.step(ship, intent, dt, world);
 *     intent = { thrust, strafe, lift, yaw, pitch, boost }   (each -1..1, boost 0/1)
 *     world  = openWorld() | flatWorld({ ground }) | sphereWorld({ radius, height })
 *   ship = { position, velocity, forward, up, yawRate, pitchRate, bank, hold, speed, nose }
 *     A hover ship made with { nose: true } also points its nose up and down (intent.pitch) and flies where the
 *     nose points: "forward" stays the heading along the ground, "nose" is the angle over it (rad, up is +).
 *     { ceiling } raises the height such a ship may reach.
 *
 * Profiles:
 *   space    — six degrees of freedom, keeps its drift, no gravity.
 *   asteroid — the seeded asteroid: the stick answers sooner, more drag (owner asked for it).
 *   hover    — a ship or a carpet over the ground: holds a height over the surface, nose along it.
 *   race     — fast over the ground, firm grip.
 */
(function (root) {
  "use strict";

  var PROFILES = {
    space: { maxSpeed: 40, accel: 14, drag: 0.05, turnRate: 1.6, turnLag: 3, strafe: 0.6, hover: false, pitch: true, boost: 1.6 },
    asteroid: { maxSpeed: 30, accel: 22, drag: 0.6, turnRate: 2.2, turnLag: 9, strafe: 0.8, hover: false, pitch: true, boost: 1.4 },
    hover: {
      maxSpeed: 16, accel: 11, drag: 1.6, turnRate: 1.5, turnLag: 4.5, strafe: 0.5, hover: true, pitch: false, boost: 1.5,
      hold: 3.2, minClear: 1.4, maxClear: 16, climbRate: 5, liftLag: 7, sinkLag: 2.4, bankMax: 0.55
    },
    // Assisted atmospheric transit, not the low hover/ground profile.
    atmosphere: {
      maxSpeed: 30, accel: 16, drag: 0.65, turnRate: 1.5, turnLag: 4.5, strafe: 0.5, hover: true, pitch: false, boost: 1.8,
      hold: 60, minClear: 1.4, maxClear: 120, climbRate: 18, liftLag: 5, sinkLag: 3, bankMax: 0.55
    },
    race: {
      maxSpeed: 34, accel: 18, drag: 0.9, turnRate: 2.0, turnLag: 6, strafe: 0.3, hover: true, pitch: false, boost: 1.3,
      hold: 1.2, minClear: 0.8, maxClear: 2.5, climbRate: 2, liftLag: 10, sinkLag: 6, bankMax: 0.4
    }
  };

  function v(x, y, z) { return { x: x, y: y, z: z }; }
  function add(a, b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
  function scale(a, k) { return v(a.x * k, a.y * k, a.z * k); }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function len(a) { return Math.hypot(a.x, a.y, a.z); }
  function norm(a, fallback) { var l = len(a); return l > 1e-9 ? scale(a, 1 / l) : (fallback || v(0, 1, 0)); }
  /** Rotate a about the unit axis k by angle t (Rodrigues). */
  function rotate(a, k, t) {
    var c = Math.cos(t), s = Math.sin(t);
    return add(add(scale(a, c), scale(cross(k, a), s)), scale(k, dot(k, a) * (1 - c)));
  }
  /** The part of a along the plane whose normal is n. */
  function tangent(a, n) { return add(a, scale(n, -dot(a, n))); }

  /** Open space: no ground, no gravity; "up" is the ship's own. */
  function openWorld() {
    return { kind: "open", up: null, surface: null };
  }
  /** A flat world: up is +y, the ground is ground(x, z). */
  function flatWorld(o) {
    var ground = (o && o.ground) || function () { return 0; };
    return {
      kind: "flat",
      up: function () { return v(0, 1, 0); },
      surface: function (p) { return ground(p.x, p.z); },
      ground: ground
    };
  }
  /**
   * A sphere planet centred on the origin: up points away from the centre, the ground stands at
   * radius + height(n), n the unit direction from the centre.
   */
  function sphereWorld(o) {
    var radius = Number(o && o.radius) || 100;
    var height = (o && o.height) || function () { return 0; };
    return {
      kind: "sphere",
      radius: radius,
      height: height,
      up: function (p) { return norm(p); },
      /** Distance from the centre of the ground under p. */
      surface: function (p) { return radius + height(norm(p)); }
    };
  }

  // Dimensionless BCM balancing coefficients, NOT official SAGE data.
  // Each ship has an independent operating state. Neutral inputs preserve legacy behavior.
  var OPERATING_MATRIX = Object.freeze({
    cargoAcceleration: 0.55, cargoTurn: 0.35, cargoFuel: 0.40,
    engineSpeed: 0.65, engineFuel: 0.60, hullDrag: 0.25,
    densityDrag: 0.45, densityFuel: 0.20, crewTurn: 0.25
  });
  function operatingFactors(input) {
    var o = input || {}, m = OPERATING_MATRIX;
    function ratio(k, fallback, max) {
      var n = o[k];
      return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : fallback;
    }
    var cargo = ratio("cargoLoad",0,2), engine = ratio("engineHealth",1,1);
    var hull = ratio("hullHealth",1,1), density = ratio("atmosphereDensity",0,3);
    var crew = ratio("crewEfficiency",1,1), fuel = ratio("fuelFraction",1,1);
    var supplied = fuel > 0 ? 1 : 0;
    return {
      acceleration: supplied * engine / (1 + cargo*m.cargoAcceleration),
      speed: supplied * (1 - (1-engine)*m.engineSpeed),
      turn: (1 - (1-crew)*m.crewTurn) / (1 + cargo*m.cargoTurn),
      drag: 1 + (1-hull)*m.hullDrag + density*m.densityDrag,
      fuelMultiplier: 1 + cargo*m.cargoFuel + (1-engine)*m.engineFuel + density*m.densityFuel
    };
  }

  function create(profile, opts) {
    var o = opts || {};
    var P = PROFILES[profile] || PROFILES.space;
    var position = o.position ? v(o.position.x, o.position.y, o.position.z) : v(0, 0, 0);
    var forward = norm(o.forward || v(0, 0, -1), v(0, 0, -1));
    var up = norm(o.up || v(0, 1, 0));
    return {
      profile: PROFILES[profile] ? profile : "space",
      position: position,
      velocity: v(0, 0, 0),
      forward: forward,
      up: up,
      yawRate: 0,
      pitchRate: 0,
      bank: 0,
      hold: P.hold || 0,
      speed: 0,
      // A ship of its own make within the profile: tune.speed scales the top speed and the push.
      tune: { speed: Number(o.tune && o.tune.speed) || 1 },
      operating: o.operating ? Object.assign({}, o.operating) : null,
      nosed: !!o.nose,
      nose: 0,
      ceiling: Number(o.ceiling) || P.maxClear || 0
    };
  }

  var NOSE_MAX = 1.05; // rad: steep climbs and dives, never over the top

  /** Height of the ship over the ground in this world (Infinity in open space). */
  function clearance(ship, world) {
    if (!world || !world.surface) return Infinity;
    if (world.kind === "sphere") return len(ship.position) - world.surface(ship.position);
    return ship.position.y - world.surface(ship.position);
  }

  /**
   * One step of flight. Order: turn, push, drag and limit, move — then, over ground, settle on the
   * height over the ground at the NEW point (a fast ship otherwise sinks into a hill) and carry the
   * heading and the velocity into the new tangent plane.
   */
  function step(ship, intent, dt, world) {
    var P = PROFILES[ship.profile] || PROFILES.space;
    var i = intent || {};
    var d = Math.max(0, Math.min(0.1, Number(dt) || 0));
    var w = world || openWorld();
    var factors = operatingFactors(ship.operating);
    var turnRate = P.turnRate * factors.turn;
    var accel = P.accel * factors.acceleration;
    var clampIn = function (x) { return Math.max(-1, Math.min(1, Number(x) || 0)); };

    // "Up" is the world's over ground, the ship's own in open space.
    var up = w.up ? w.up(ship.position) : ship.up;
    if (P.hover && w.up) ship.up = up;

    // Turn: the rate eases towards the stick (turnLag), then the heading turns about "up".
    var lag = 1 - Math.exp(-P.turnLag * d);
    ship.yawRate += (clampIn(i.yaw) * turnRate - ship.yawRate) * lag;
    ship.forward = norm(rotate(ship.forward, norm(ship.up), -ship.yawRate * d));
    if (P.pitch) {
      ship.pitchRate += (clampIn(i.pitch) * turnRate - ship.pitchRate) * lag;
      var right = norm(cross(ship.forward, ship.up));
      ship.forward = norm(rotate(ship.forward, right, ship.pitchRate * d));
      ship.up = norm(rotate(ship.up, right, ship.pitchRate * d));
    }
    if (P.hover && w.up) {
      // An arrival hull may point exactly along the planet normal. Choose a
      // stable tangent instead of keeping a radial nose and zero thrust.
      var heading = tangent(ship.forward, up);
      var reference = Math.abs(up.z) < 0.9 ? v(0, 0, -1) : v(1, 0, 0);
      ship.forward = norm(heading, norm(tangent(reference, up)));
    }

    // The nose over the horizon. At the ground and at the ceiling it comes back level by itself.
    var nosed = P.hover && ship.nosed && !!w.surface;
    if (nosed) {
      ship.pitchRate += (clampIn(i.pitch) * turnRate - ship.pitchRate) * lag;
      ship.nose = Math.max(-NOSE_MAX, Math.min(NOSE_MAX, ship.nose + ship.pitchRate * d));
      if ((ship.hold <= P.minClear && ship.nose < 0) || (ship.hold >= ship.ceiling && ship.nose > 0)) ship.nose *= Math.exp(-5 * d);
    }

    // Push: thrust along the nose, strafe to the side; lift moves the held height over ground.
    var boost = (i.boost ? P.boost : 1) * ((ship.tune && ship.tune.speed) || 1);
    var side = norm(cross(ship.forward, ship.up));
    var push = add(scale(ship.forward, clampIn(i.thrust) * accel * boost), scale(side, clampIn(i.strafe) * accel * P.strafe));
    if (!P.hover && P.pitch) push = add(push, scale(ship.up, clampIn(i.lift) * accel * P.strafe));
    ship.velocity = add(ship.velocity, scale(push, d));
    if (P.hover && w.surface) ship.hold = Math.max(P.minClear, Math.min(ship.ceiling || P.maxClear, ship.hold + clampIn(i.lift) * P.climbRate * d));

    // Drag: always a little; much more when the stick is let go (a hover ship stops, space drifts).
    var idle = !i.thrust && !i.strafe;
    var drag = P.drag * factors.drag * (idle ? 1 : 0.25);
    ship.velocity = scale(ship.velocity, Math.exp(-drag * d));
    // An empty tank cannot accelerate, but must not magically stop a drifting ship.
    var top = P.maxSpeed * boost * (factors.speed > 0 ? factors.speed : 1);
    var speed = len(ship.velocity);
    if (speed > top) ship.velocity = scale(ship.velocity, top / speed);

    // Over ground the ship moves in the tangent plane; its height is set below.
    if (P.hover && w.up) ship.velocity = tangent(ship.velocity, up);
    if (nosed) {
      // "velocity" is the airspeed; a raised nose spends part of it on height, the rest goes along the ground.
      var ahead = dot(ship.velocity, ship.forward);
      ship.position = add(ship.position, scale(add(ship.velocity, scale(ship.forward, ahead * (Math.cos(ship.nose) - 1))), d));
      ship.hold = Math.max(P.minClear, Math.min(ship.ceiling, ship.hold + ahead * Math.sin(ship.nose) * d));
    } else ship.position = add(ship.position, scale(ship.velocity, d));

    if (P.hover && w.surface) {
      var nUp = w.up(ship.position);
      var want = ship.hold;
      var now = clearance(ship, w);
      var k = 1 - Math.exp(-(now < want ? P.liftLag : P.sinkLag) * d);
      var next = Math.max(P.minClear * 0.6, now + (want - now) * k);
      if (w.kind === "sphere") ship.position = scale(nUp, w.surface(ship.position) + next);
      else ship.position = v(ship.position.x, w.surface(ship.position) + next, ship.position.z);
      // Carry the heading and the speed into the new tangent plane.
      var sp = len(ship.velocity);
      ship.velocity = scale(norm(tangent(ship.velocity, nUp), ship.forward), sp);
      ship.forward = norm(tangent(ship.forward, nUp), ship.forward);
      ship.up = nUp;
    }

    ship.speed = len(ship.velocity);
    var bankMax = P.bankMax || 0.6;
    ship.bank += (-ship.yawRate / Math.max(0.01, P.turnRate) * bankMax - ship.bank) * (1 - Math.exp(-4.5 * d));
    return ship;
  }

  /** Where the nose of the ship points, with its angle over the horizon. */
  function noseDir(ship) {
    var a = Number(ship.nose) || 0;
    return a ? norm(add(scale(ship.forward, Math.cos(a)), scale(ship.up, Math.sin(a)))) : v(ship.forward.x, ship.forward.y, ship.forward.z);
  }

  var api = {
    PROFILES: PROFILES,
    OPERATING_MATRIX: OPERATING_MATRIX,
    operatingFactors: operatingFactors,
    setOperating: function(ship, state) { ship.operating = Object.assign({}, ship.operating || {}, state || {}); return operatingFactors(ship.operating); },
    create: create,
    step: step,
    clearance: clearance,
    noseDir: noseDir,
    openWorld: openWorld,
    flatWorld: flatWorld,
    sphereWorld: sphereWorld,
    vec: { v: v, add: add, scale: scale, dot: dot, cross: cross, len: len, norm: norm, rotate: rotate, tangent: tangent }
  };
  root.BCMShipCore = api;
})(typeof window !== "undefined" ? window : globalThis);
