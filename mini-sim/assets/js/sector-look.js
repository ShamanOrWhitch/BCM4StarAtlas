/*
 * BCMSectorLook — every planet sector has its own space (owner 24.11.2026: "неужели нельзя
 * сделать простой космический оригинальный сектор … все сектора с планетами одинаковые").
 *
 * The ship used to arrive in every planet sector at the same ONI CSS scene. Now the sector is
 * dressed for its planet: a large planet with its own procedural surface (bands, craters, dunes,
 * aurora), its own rings and moons, its own light and nebula tint. Outside ONI CSS the ONI station
 * sphere and the station traffic are hidden; the landing gate stays (it is how the ship goes down).
 *
 *   BCMSectorLook.LOOKS                 — the data of every look (pure; scripts/sector-look.test.mjs)
 *   BCMSectorLook.lookFor(planetId)     — the look of a planet, or null
 *   BCMSectorLook.apply(runtime, id)    — dress the live scene (id null = clear)
 *   BCMSectorLook.current()             — the id that is applied now
 *
 * Built from a few meshes and one canvas texture per planet: no model files, no second context.
 */
(function (root) {
  "use strict";

  var LOOKS = {
    // Owner 30.11.2026: ONI CSS is the station; under it Akenat, the Punaab homeworld, the violet world the owner
    // chose for the start ("у планеты фиолетовая атмосфера подходила"): violet air, green-violet aurora bands.
    akenat: {
      id: "akenat", title: "Akenat",
      planet: { radius: 50, at: [-70, 26, -330], tilt: 0.3, spin: 0.01 },
      surface: { kind: "aurora", base: "#2a1458", band: "#7a4ad8", accent: "#5affc8", bands: 9 },
      ring: null,
      moons: [{ radius: 4, orbit: 72, speed: 0.05, color: "#d9ccff" }],
      light: "#d8c8ff", nebula: "#2a1a4a", stars: "#efe6ff", keepStation: true, suns: 1
    },
    // Owner 29.11.2026 (his picture): Fable is a living world under thick weather — cyclone spirals, green and brown
    // land, turquoise shallows, a blue rim of air. 30.11.2026: its own sector [-39, 31], no station.
    fable: {
      id: "fable", title: "Fable",
      planet: { radius: 46, at: [-70, 26, -330], tilt: 0.35, spin: 0.012 },
      surface: { kind: "cyclones", base: "#163e7a", band: "#3fb8c0", accent: "#ffffff", bands: 0, sea: 0.16, cyclones: 3, size: [640, 320] },
      ring: null,
      moons: [{ radius: 4, orbit: 70, speed: 0.05, color: "#d9d4cc" }],
      light: "#cfe6ff", nebula: "#1a2a4a", stars: "#e8f0ff", keepStation: false, suns: 1, landing: true
    },

    // Owner 26.11.2026: "из asteroid секторов видно как будто мы рядом с oni css". An asteroid sector
    // has no planet and no station of its own: the ONI CSS landing screen and the station are hidden,
    // and no landing is offered. What stands around it are its neighbours (showNeighbors).
    asteroid: {
      id: "asteroid", title: "Астероидный сектор", planet: null, surface: null, ring: null, moons: [],
      light: "#a9b8c8", nebula: "#3a4656", stars: "#d6e2ee", keepStation: false, suns: 0
    },
    // Twinsun: an orange dune world under two suns, a dusty haze, no station nearby.
    // Owner 29.11.2026: "Twinsun почему также выглядит как ONI CSS". A big world between two suns, one over
    // each pole; an equatorial belt of cloud and mountains parts a dune north from a sea south. Genre nod to
    // LBA's Twinsun only: our own painting, no art taken.
    first: {
      id: "first", title: "Twinsun",
      // Owner 29.11.2026: "выстроить 2 солнца рядом, чтобы он крутился между ними ледником". The axis leans across
      // the view (north to the upper right), the suns stand close on it, the glacier ring turns between them.
      planet: { radius: 66, at: [30, 10, -400], tilt: -0.75, spin: 0.006 },
      // Owner 29.11.2026 (his screenshot): a deep blue ocean with green and ochre islands and swirling cloud, a
      // snowy mountain belt round the middle, and on the far side open sea with one temple in the middle.
      surface: { kind: "twinsun", base: "#1c3f8a", band: "#2f6fc0", accent: "#f2f6ff", bands: 0, sea: 0.2, size: [640, 320] },
      ring: null,
      moons: [],
      light: "#ffe0a0", nebula: "#1a2a4a", stars: "#ffeedd", keepStation: false, suns: "poles", landing: true
    },
    // Owner 29.11.2026 (his picture): Opus is a continent world — green and ochre land, snowy ranges, blue seas,
    // the lights of its towns on the night side, and a ringed planet beside it.
    opus: {
      id: "opus", title: "Opus",
      planet: { radius: 40, at: [-20, 40, -300], tilt: 0.42, spin: 0.006 },
      surface: { kind: "continents", base: "#12336e", band: "#3aa8b8", accent: "#f2f4ff", bands: 0, sea: 0.04, cityLights: true, size: [640, 320] },
      ring: null,
      moons: [],
      companion: { radius: 14, offset: [119, 42, -110], color: "#d8c49a", ring: { inner: 1.28, outer: 2.3, gap: [1.86, 2.01], color: "#ffe3ad", opacity: 0.86 } },
      light: "#fff1d6", nebula: "#2b3f63", stars: "#fff4e0", keepStation: false, suns: 1, landing: true
    },

    // Orbis (IDEA-033): a green hilled sphere with a pirate-red crown on its south pole; you fly
    // right round it. The landing beacon leads down to the sphere level.
    orbis: {
      id: "orbis", title: "Орбис",
      planet: { radius: 84, at: [-150, -90, -300], tilt: 0.3, spin: 0.01 },
      surface: { kind: "jungle", base: "#3f7a4a", band: "#6d8c45", accent: "#ff4a3a", bands: 8 },
      ring: null,
      moons: [{ radius: 3.5, orbit: 76, speed: 0.04, color: "#cfd8e6" }],
      light: "#cfe6ff", nebula: "#1b2440", stars: "#e6eeff", keepStation: false, suns: 1, landing: true
    },
    // Pearce (MUD CSS): a blue-green ocean world with white cloud swirls.
    pearce: {
      id: "pearce", title: "Pearce",
      planet: { radius: 58, at: [110, 46, -360], tilt: 0.25, spin: 0.01 },
      surface: { kind: "ocean", base: "#1d4f7a", band: "#3f8f6a", accent: "#eef6ff", bands: 10 },
      ring: null,
      moons: [{ radius: 6, orbit: 100, speed: 0.04, color: "#bfbfbf" }, { radius: 3.5, orbit: 128, speed: -0.025, color: "#d8cbb0" }],
      // Owner 29.11.2026: planets alike. MUD's own blocky base (star-base.js), not the ONI CSS sphere.
      light: "#cfe8ff", nebula: "#163a5a", stars: "#dfefff", keepStation: false, suns: 1,
      base: { faction: "MUD", x: 0, y: -39 }
    },
    // Ioki (Ustur CSS): a rust-red cratered world with two small moons.
    ioki: {
      id: "ioki", title: "Ioki",
      planet: { radius: 34, at: [-110, -30, -290], tilt: 0.18, spin: 0.009 },
      surface: { kind: "craters", base: "#8a3420", band: "#c25a32", accent: "#4a1a10", bands: 4 },
      ring: { inner: 1.3, outer: 1.8, color: "#c9a08a", opacity: 0.4 },
      moons: [{ radius: 3, orbit: 56, speed: 0.08, color: "#9a8070" }, { radius: 2.2, orbit: 72, speed: -0.06, color: "#7a6a60" }],
      // Owner 29.11.2026: planets alike. Ustur's own gold base (star-base.js), not the ONI CSS sphere.
      light: "#ffcab0", nebula: "#4a1a14", stars: "#ffe0d0", keepStation: false, suns: 1,
      base: { faction: "Ustur", x: 40, y: 30 }
    }
  };

  /*
   * Lore sectors (galia-lore.js, owner 24.11.2026 "прорабатывай сектора"): each its own sky drawn
   * from its lore line, and its own star base planned from the sector seed (star-base.js) in its
   * faction's style. Station sectors (CSS) keep the planet looks above.
   */
  var LORE_LOOKS = {
    "segal": { surface: { kind: "embers", base: "#5a1a10", band: "#ff7a3a", accent: "#ffd27a", bands: 7 },
      planet: { radius: 44, at: [70, 20, -340], tilt: 0.2, spin: 0.01 }, moons: [{ radius: 4, orbit: 74, speed: 0.05, color: "#c08070" }],
      light: "#ffb07a", nebula: "#4a1810", suns: 1 },
    "night-window": { surface: { kind: "night", base: "#05060c", band: "#1a1f3a", accent: "#5a7aff", bands: 5 },
      planet: { radius: 48, at: [-60, 10, -330], tilt: 0.3, spin: 0.004 }, moons: [],
      light: "#5a7aff", nebula: "#05060c", suns: 0, lightIntensity: 0.25 },
    "evernat": { surface: { kind: "shell", base: "#d8c8a8", band: "#f0e8d8", accent: "#8a7a5a", bands: 8 },
      planet: { radius: 46, at: [50, 30, -320], tilt: 0.15, spin: 0.008 }, moons: [{ radius: 5, orbit: 80, speed: 0.04, color: "#e8dcc8" }],
      light: "#fff0d8", nebula: "#3a3020", suns: 1 },
    "azum": { surface: { kind: "city", base: "#1a1410", band: "#ffd27a", accent: "#ff9a3a", bands: 0 },
      planet: { radius: 42, at: [-40, 20, -320], tilt: 0.1, spin: 0.012 }, moons: [],
      light: "#ffd27a", nebula: "#2a1a08", suns: 1 },
    "verzan": { surface: { kind: "city", base: "#2a2420", band: "#ff8a5a", accent: "#ffe0a0", bands: 0 },
      planet: { radius: 50, at: [60, -20, -350], tilt: 0.25, spin: 0.009 }, moons: [{ radius: 6, orbit: 90, speed: 0.03, color: "#f0f0ff" }],
      light: "#ffd8c0", nebula: "#3a2a24", suns: 1 },
    "amora": { surface: { kind: "craters", base: "#4a3a34", band: "#8a6a5a", accent: "#2a1a14", bands: 4 },
      planet: { radius: 44, at: [-70, 0, -330], tilt: 0.35, spin: 0.007 }, moons: [],
      light: "#ffc8b0", nebula: "#2a1a1a", suns: 1 },
    "old-grove": { surface: { kind: "jungle", base: "#142a12", band: "#3d6b2a", accent: "#9a3a5a", bands: 0 },
      planet: { radius: 48, at: [40, 30, -340], tilt: 0.2, spin: 0.01 }, moons: [{ radius: 3, orbit: 66, speed: 0.07, color: "#6a7a5a" }],
      light: "#d0ffb0", nebula: "#10200e", suns: 1 },
    "coral-nebula": { surface: { kind: "coral", base: "#2a1a3a", band: "#ff6a9a", accent: "#6affe0", bands: 0 },
      planet: { radius: 44, at: [-50, 30, -320], tilt: 0.3, spin: 0.01 }, moons: [],
      light: "#ffd0f0", nebula: "#5a1a4a", suns: 1 },
    "glowhaven": { surface: { kind: "night", base: "#0a1418", band: "#123038", accent: "#7affc8", bands: 9 },
      planet: { radius: 40, at: [70, -10, -330], tilt: 0.1, spin: 0.006 }, moons: [{ radius: 4, orbit: 70, speed: 0.05, color: "#7affc8" }],
      light: "#7affc8", nebula: "#0a2a24", suns: 1, lightIntensity: 0.5 },
    "summer-sea": { surface: { kind: "ocean", base: "#3a5a8a", band: "#fff0c0", accent: "#a8d0ff", bands: 6 },
      planet: { radius: 46, at: [-40, -20, -340], tilt: 0.2, spin: 0.01 }, moons: [],
      light: "#a8d0ff", nebula: "#1a3a6a", suns: 1, sunSize: 26 },
    "free-harbors": { surface: { kind: "craters", base: "#4a5058", band: "#7a8088", accent: "#2a2e34", bands: 4 },
      // Owner 27.12.2026: one lands here. The harbour of the tale of the golden ticket (tale-ticket.js, TALE-003): a pad, a railway round the planet.
      planet: { radius: 74, at: [-50, 6, -430], tilt: 0.2, spin: 0, site: 13, tale: "ticket" }, moons: [{ radius: 5, orbit: 118, speed: 0.03, color: "#9aa0a8" }],
      light: "#dfe8f0", nebula: "#1a2028", suns: 1, port: [64, -2, -282], solid: true },
    "everstorm": { surface: { kind: "storm", base: "#2a2f3a", band: "#5a6a8a", accent: "#e8f0ff", bands: 12 },
      planet: { radius: 52, at: [50, 10, -350], tilt: 0.3, spin: 0.02 }, moons: [],
      light: "#c8d8ff", nebula: "#1a2030", suns: 1, lightning: true }
  };

  /*
   * Story places (sage-map-core.js, mark.look): a planet of its own to see and fly round, never landing:true here
   * (that gate leads to Tower). planet.site: a pad the ship itself lands on (sector-space.js); such a planet does not turn. BUG-085, owner 24.12.2026: "ни хрена не увидел никакой планеты". Sirius (TALE-008): a world
   * of children and games, in places like Twinsun, with sky islands going round it.
   */
  var STORY_LOOKS = {
    sirius: {
      id: "sirius", title: "Сириус",
      planet: { radius: 74, at: [70, -10, -430], tilt: 0.22, spin: 0, site: 13 },
      surface: { kind: "continents", base: "#2a2f7e", band: "#6fd0c8", accent: "#f6f0ff", bands: 0, sea: -0.04, cityLights: true, size: [640, 320] },
      ring: null, atmosphere: "#be9cff",
      moons: [
        { radius: 8, orbit: 104, speed: 0.035, color: "#7fcf6a", island: "#8a6a4e" },
        { radius: 5.5, orbit: 122, speed: 0.028, color: "#f0c860", island: "#7a5a6e" },
        { radius: 6.5, orbit: 138, speed: -0.022, color: "#6fc9b8", island: "#6a5a7e" }
      ],
      light: "#e6ecff", nebula: "#2c2058", stars: "#f2ecff", keepStation: false, suns: 1, sunSize: 16, solid: true
    },
    // IDEA-161: its ground, sky and three suns are drawn by three-suns.js; this is only the plain ball under them.
    "three-suns": {
      id: "three-suns", title: "Планета трёх солнц",
      planet: { radius: 150, at: [-70, -40, -590], tilt: 0, spin: 0, site: 13, tale: "suns" },
      surface: { kind: "continents", base: "#2f7a34", band: "#c8a83a", accent: "#e8f0c8", bands: 0, sea: -0.6, size: [64, 32] },
      ring: null, atmosphere: "#ffe08a", moons: [],
      light: "#fff4dc", nebula: "#1e2a18", stars: "#fff6e0", keepStation: false, suns: 0, solid: true
    }
  };

  function loreLook(id) {
    var key = LORE_LOOKS[id];
    var lore = root.BCMGaliaLore && root.BCMGaliaLore.sectors.find(function (s) { return s.id === id; });
    if (!key || !lore) return null;
    if (!key.id) {
      key.id = id;
      key.title = lore.name;
      key.ring = null;
      key.keepStation = false;
      // No landing planet of its own: no gate (it would land on Fable). The planet of a tale has one: down through Tower, and the tale begins (owner 27.12.2026).
      key.landing = !!(key.planet && key.planet.tale);
      key.base = { faction: lore.faction, x: lore.x, y: lore.y };
    }
    return key;
  }

  function lookFor(id) {
    if (Object.prototype.hasOwnProperty.call(LOOKS, id)) return LOOKS[id];
    if (Object.prototype.hasOwnProperty.call(STORY_LOOKS, id)) return STORY_LOOKS[id];
    if (/^open-/.test(String(id))) return openLook(String(id).slice(5));
    return loreLook(id);
  }

  // An open sector (sector-space.js) wears its kind's own sky: the kind's nebula, light and stars from its palette
  // (sector-kinds.js), no planet, no station, no landing. The "asteroid" look's grey nebula used to cover every kind.
  var openLooks = {};
  function openLook(kind) {
    if (openLooks[kind]) return openLooks[kind];
    var kinds = root.BCMSectorKinds && root.BCMSectorKinds.KINDS;
    var k = kinds && Object.prototype.hasOwnProperty.call(kinds, kind) ? kinds[kind] : null;
    if (!k || k.maze || !k.palette) return null;
    var P = k.palette;
    openLooks[kind] = {
      id: "open-" + kind, title: k.title, planet: null, surface: null, ring: null, moons: [],
      light: P.light, nebula: P.nebula, stars: P.stars, keepStation: false, suns: 0
    };
    return openLooks[kind];
  }

  // Small seeded random so a planet's surface is the same on every visit.
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Smooth 3D value noise (-1..1) for the living worlds: sampled on the sphere, so no seam and no pinch at the poles.
  function noise3(seed) {
    var perm = [];
    var r = rng(seed);
    for (var q = 0; q < 512; q += 1) perm.push(r() * 2 - 1);
    function h(x, y, z) {
      var n = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)) >>> 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
      return perm[(n ^ (n >>> 16)) & 511];
    }
    function fade(t) { return t * t * (3 - 2 * t); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function one(x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      var xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
      return lerp(
        lerp(lerp(h(xi, yi, zi), h(xi + 1, yi, zi), xf), lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
        lerp(lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf),
        zf);
    }
    return function (x, y, z, octaves) {
      var sum = 0, amp = 0.5, f = 1, norm = 0;
      for (var o = 0; o < (octaves || 4); o += 1) { sum += one(x * f, y * f, z * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
      return sum / norm;
    };
  }

  var surfaceCache = {};
  var lightsCache = {};

  /**
   * A living world (owner 29.11.2026): land and sea from noise on the sphere, shallows, deserts and green, snowy
   * ranges and polar caps, clouds; cyclone spirals for Fable; the town lights go to a second canvas (lights).
   */
  function paintLiving(doc, look, canvas, ctx) {
    var s = look.surface;
    var W = canvas.width, H = canvas.height;
    var seed = look.id.length * 7919 + 17;
    var land = noise3(seed), wet = noise3(seed + 101), cloud = noise3(seed + 202);
    var img = ctx.createImageData(W, H);
    var lights = s.cityLights ? doc.createElement("canvas") : null;
    var lctx = null, ldata = null;
    if (lights) { lights.width = W; lights.height = H; lctx = lights.getContext("2d"); ldata = lctx.createImageData(W, H); }
    var r = rng(seed + 5);
    var mix = function (a, b, t) { return a + (b - a) * t; };
    for (var y = 0; y < H; y += 1) {
      var lat = (0.5 - (y + 0.5) / H) * Math.PI;
      var cl = Math.cos(lat), sl = Math.sin(lat);
      for (var x = 0; x < W; x += 1) {
        var lon = (x + 0.5) / W * Math.PI * 2;
        var px = cl * Math.cos(lon) * 1.7, py = sl * 1.7, pz = cl * Math.sin(lon) * 1.7;
        var h = land(px, py, pz, 5) - (s.sea || 0);
        var belt = false;
        if (s.kind === "twinsun") {
          // Owner 29.11.2026: "на ледник по экватору попасть только по воде можно"; the far side (his picture):
          // open deep sea with a ring-shaped island, a thin causeway from it to a small island. Our own painting.
          // Owner's third picture ("Twinsun с другой стороны"): a wide glacier, a dark rock cliff under its southern
          // edge, rugged ochre islands, a long sandy spit.
          var beltEdge = 0.12 + wet(px * 4, py * 4, pz * 4, 2) * 0.06;
          belt = Math.abs(lat) < beltEdge;
          var cliff = !belt && lat < 0 && lat > -beltEdge - 0.035;
          // Water all round the glacier: no land within a band of sea on both sides of it.
          if (Math.abs(lat) < beltEdge + 0.13) h = Math.min(h, -0.08);
          // The long sandy spit on the near side.
          var sx = (lon - Math.PI * 0.35) * cl, sy = lat + 0.62 + (lon - Math.PI * 0.35) * 0.18;
          if (lon < Math.PI && Math.abs(sy) < 0.022 && Math.abs(sx) < 0.32) h = 0.04;
          if (lon > Math.PI) {
            // Angular offsets on the far side, from the ring island's centre.
            var dl = (lon - Math.PI * 1.42) * cl, dp = lat + 0.42;
            var rad = Math.sqrt(dl * dl + dp * dp);
            var ringLand = Math.abs(rad - 0.11) < 0.035 + land(px * 5, py * 5, pz * 5, 2) * 0.012;
            // The causeway east to a small rough island.
            var ex = (lon - Math.PI * 1.62) * cl, ey = lat + 0.36;
            var small = Math.sqrt(ex * ex + ey * ey) < 0.05 + land(px * 6 + 3, py * 6, pz * 6, 2) * 0.03;
            var t = (lon - Math.PI * 1.42) / (Math.PI * 0.2);
            var causeway = t > 0.25 && t < 0.85 && Math.abs(lat - (-0.42 + t * 0.06)) < 0.008;
            h = ringLand || small ? 0.06 + Math.max(0, land(px * 3, py * 3, pz * 3, 2)) * 0.2 : causeway ? 0.05 : -0.3;
          }
        }
        var m = wet(px * 1.6 + 3, py * 1.6, pz * 1.6, 3);
        var polar = Math.abs(lat) > 1.22;
        var R0, G0, B0;
        if (h < -0.05) { var dd = Math.min(1, (-h - 0.05) * 5); R0 = mix(30, 14, dd); G0 = mix(86, 44, dd); B0 = mix(150, 104, dd); }
        else if (h < 0.03) { R0 = 58; G0 = 168; B0 = 178; }
        else {
          var hh = Math.min(1, (h - 0.03) * 3.2);
          if (m < -0.08) { R0 = mix(196, 150, hh); G0 = mix(160, 118, hh); B0 = mix(96, 80, hh); }
          else { R0 = mix(48, 104, hh); G0 = mix(122, 110, hh); B0 = mix(52, 70, hh); }
          if (h > 0.32) { var sn = Math.min(1, (h - 0.32) * 6); R0 = mix(R0, 236, sn); G0 = mix(G0, 240, sn); B0 = mix(B0, 246, sn); }
          if (ldata && m > -0.04 && h < 0.24 && r() < 0.012 + Math.max(0, m) * 0.05) {
            var li = (y * W + x) * 4;
            ldata.data[li] = 255; ldata.data[li + 1] = 210; ldata.data[li + 2] = 130; ldata.data[li + 3] = 255;
          }
        }
        if (polar) { var pc = Math.min(1, (Math.abs(lat) - 1.22) * 6); R0 = mix(R0, 238, pc); G0 = mix(G0, 244, pc); B0 = mix(B0, 250, pc); }
        if (s.kind === "twinsun" && cliff) {
          // The ice cliff's dark rock underside.
          var cr = 0.5 + 0.5 * land(px * 8, py * 8, pz * 8, 2);
          R0 = mix(40, 92, cr); G0 = mix(42, 80, cr); B0 = mix(52, 74, cr);
        }
        if (s.kind === "twinsun" && !belt && !cliff && h >= 0.03) {
          // Rugged ochre and grey-brown islands, a little green only in their hollows.
          var rg = Math.min(1, (h - 0.03) * 4);
          R0 = mix(206, 128, rg); G0 = mix(178, 104, rg); B0 = mix(122, 80, rg);
          if (m > 0.18 && h < 0.12) { R0 = 82; G0 = 128; B0 = 70; }
        }
        if (belt) {
          // Glacier: white ice with blue-grey cracks and shade, not rock.
          var ice = 0.5 + 0.5 * land(px * 7, py * 7, pz * 7, 3);
          R0 = mix(168, 246, ice); G0 = mix(196, 250, ice); B0 = mix(222, 255, ice);
        }
        var c = cloud(px * 2.2 + 9, py * 3.2, pz * 2.2, 4);
        var cover = s.kind === "cyclones" ? 0.02 : 0.14;
        if (c > cover) { var ca = Math.min(0.85, (c - cover) * 3.2); R0 = mix(R0, 248, ca); G0 = mix(G0, 250, ca); B0 = mix(B0, 255, ca); }
        var k = (y * W + x) * 4;
        img.data[k] = R0; img.data[k + 1] = G0; img.data[k + 2] = B0; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (s.kind === "twinsun") {
      // The temple in the middle of the far-side sea: a pale block and a gold roof.
      var tx = W * 0.71, ty = (0.5 + 0.42 / Math.PI) * H;
      ctx.fillStyle = "#f2e6c0";
      ctx.fillRect(tx - 5, ty - 6, 10, 7);
      ctx.fillStyle = "#e0b850";
      ctx.beginPath();
      ctx.moveTo(tx - 7, ty - 6); ctx.lineTo(tx, ty - 13); ctx.lineTo(tx + 7, ty - 6); ctx.closePath();
      ctx.fill();
    }
    if (s.kind === "cyclones") {
      // Cyclone spirals: white arms winding into an eye.
      for (var cyc = 0; cyc < (s.cyclones || 2); cyc += 1) {
        var cx = (0.15 + cyc * 0.31 + r() * 0.08) * W, cy = (cyc % 2 ? 0.66 : 0.32) * H + (r() - 0.5) * 30;
        var dir = cyc % 2 ? -1 : 1;
        for (var arm = 0; arm < 3; arm += 1) {
          ctx.beginPath();
          for (var arc = 0; arc < 1; arc += 0.02) {
            var a = dir * (arc * 9 + arm * 2.1);
            var rr = 3 + arc * 46;
            var xx = cx + Math.cos(a) * rr * 1.3, yy = cy + Math.sin(a) * rr;
            if (arc) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
          }
          ctx.globalAlpha = 0.75;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 5;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (lctx) { lctx.putImageData(ldata, 0, 0); lightsCache[look.id] = lights; }
    return canvas;
  }

  function paintSurface(doc, look) {
    if (surfaceCache[look.id]) return surfaceCache[look.id];
    var canvas = doc.createElement("canvas");
    var size = (look.surface && look.surface.size) || [512, 256];
    canvas.width = size[0];
    canvas.height = size[1];
    var ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    var s = look.surface;
    if (s.kind === "continents" || s.kind === "cyclones" || s.kind === "twinsun") return (surfaceCache[look.id] = paintLiving(doc, look, canvas, ctx));
    var rand = rng(look.id.length * 7919 + s.bands * 31);
    ctx.fillStyle = s.base;
    ctx.fillRect(0, 0, 512, 256);
    var i;
    if (s.kind === "aurora" || s.kind === "dunes" || s.kind === "terraces") {
      // Latitude bands, wavy for dunes, stepped for terraces.
      for (i = 0; i < s.bands; i += 1) {
        var y = (i + rand() * 0.6) * (256 / s.bands);
        ctx.globalAlpha = 0.25 + rand() * 0.35;
        ctx.fillStyle = i % 2 ? s.band : s.accent;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (var x = 0; x <= 512; x += 16) {
          var wave = s.kind === "dunes" ? Math.sin(x * 0.05 + i) * 6 : s.kind === "terraces" ? Math.round(Math.sin(x * 0.02 + i) * 2) * 4 : Math.sin(x * 0.03 + i * 2) * 3;
          ctx.lineTo(x, y + wave);
        }
        ctx.lineTo(512, y + 256 / s.bands * 0.6);
        ctx.lineTo(0, y + 256 / s.bands * 0.6);
        ctx.fill();
      }
    }
    if (s.kind === "aurora") {
      // Polar curtains of light.
      ctx.globalAlpha = 0.55;
      var g = ctx.createLinearGradient(0, 0, 0, 60);
      g.addColorStop(0, s.accent);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 60);
    }
    if (s.kind === "ocean") {
      // Continents and cloud swirls.
      for (i = 0; i < 9; i += 1) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = s.band;
        ctx.beginPath();
        ctx.ellipse(rand() * 512, 40 + rand() * 176, 20 + rand() * 50, 10 + rand() * 30, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = 4;
      for (i = 0; i < 14; i += 1) {
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(rand() * 512, rand() * 256, 10 + rand() * 30, rand() * 3, rand() * 3 + 2.5);
        ctx.stroke();
      }
    }
    if (s.kind === "embers" || s.kind === "storm") {
      // Embers: glowing seams; storm: wide cloud bands with bright cells.
      for (i = 0; i < 40; i += 1) {
        ctx.globalAlpha = s.kind === "storm" ? 0.35 : 0.55;
        ctx.strokeStyle = i % 3 ? s.band : s.accent;
        ctx.lineWidth = s.kind === "storm" ? 6 + rand() * 10 : 1 + rand() * 2;
        ctx.beginPath();
        var sy = rand() * 256;
        ctx.moveTo(0, sy);
        for (var sx = 0; sx <= 512; sx += 32) ctx.lineTo(sx, sy + Math.sin(sx * 0.02 + i) * (s.kind === "storm" ? 14 : 30));
        ctx.stroke();
      }
    }
    if (s.kind === "night" || s.kind === "city" || s.kind === "coral" || s.kind === "jungle" || s.kind === "shell") {
      // Night: faint bioluminescent dots; city: grids of lights; coral: prismatic blots;
      // jungle: dark green with mutant magenta; shell: cream plateau rims.
      var dots = s.kind === "city" ? 900 : s.kind === "night" ? 260 : 90;
      for (i = 0; i < dots; i += 1) {
        var px = rand() * 512, py = 16 + rand() * 224;
        ctx.globalAlpha = s.kind === "city" ? 0.9 : 0.7;
        ctx.fillStyle = i % 4 ? s.band : s.accent;
        if (s.kind === "city") ctx.fillRect(Math.round(px / 4) * 4, Math.round(py / 4) * 4, 2, 2);
        else if (s.kind === "night") ctx.fillRect(px, py, 1.5, 1.5);
        else {
          ctx.beginPath();
          ctx.ellipse(px, py, 4 + rand() * (s.kind === "shell" ? 26 : 14), 3 + rand() * 10, rand() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (s.kind === "craters" || s.kind === "terraces") {
      var count = s.kind === "craters" ? 60 : 12;
      for (i = 0; i < count; i += 1) {
        var r = 3 + rand() * (s.kind === "craters" ? 16 : 6);
        var cx = rand() * 512;
        var cy = 20 + rand() * 216;
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = s.accent;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = s.band;
        ctx.beginPath();
        ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  var HALO = 0.35;
  var state = { id: null, group: null, hidden: [], runtime: null, moons: [], planet: null, look: null, gate: null, beacon: null };

  function clear() {
    if (state.port) { state.port.stop(); state.port = null; }
    if (state.group && state.group.parent) state.group.parent.remove(state.group);
    if (state.group) {
      state.group.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
    }
    state.hidden.forEach(function (obj) { obj.visible = true; obj.userData.bcmSectorHidden = false; });
    state.hidden = [];
    state.shell = null;
    // The ONI landing screen goes back where it stood.
    if (state.gate) {
      state.gate.mesh.position.copy(state.gate.home);
      state.gate.mesh.visible = true;
      state.gate = null;
    }
    state.beacon = null;
    state.group = null;
    state.moons = [];
    state.planet = null;
    state.halo = null;
    state.id = null;
    state.look = null;
    state.lightning = null;
  }

  // A north-pole colony attached to the actual rotating planet.
  function attachOrbisColony(THREE,planet,radius) {
    var save=root.BCMMiniSimSession&&root.BCMMiniSimSession.orbisColony;
    if(!save||save.version!==1||!Number.isInteger(save.castle)||save.castle<1||save.castle>3)return;
    var base=new THREE.Group();
    base.name="orbis-owned-colony";
    base.position.y=radius*1.006;
    function block(x,y,z,w,h,d,color){
      var mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:color,emissive:color,emissiveIntensity:.24,roughness:.65,fog:false}));
      mesh.position.set(x,y+h/2,z);base.add(mesh);
    }
    block(0,0,0,6,.8,6,0x497e8e);
    for(var i=0;i<4;i++){
      var x=i%2?2.6:-2.6,z=i>1?2.6:-2.6;
      block(x,.8,z,1.1,save.castle>=2?3.2:1.2,1.1,0x8ce9ff);
    }
    block(0,.8,0,2.6,save.castle>=3?5:1.6,2.6,0x56a6c7);
    var ring=new THREE.Mesh(new THREE.RingGeometry(4,4.35,32),new THREE.MeshBasicMaterial({color:0x76ffc8,side:THREE.DoubleSide,transparent:true,opacity:.9,fog:false}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.5;base.add(ring);
    planet.add(base);
  }

  // The colony grows while the pilot is down on Orbis and this scene sleeps: rebuild it on takeoff.
  function refreshColony(THREE) {
    if (state.id !== "orbis" || !state.planet || !THREE) return;
    var old = state.planet.getObjectByName("orbis-owned-colony");
    if (old) {
      state.planet.remove(old);
      old.traverse(function (node) {
        if (node.geometry) node.geometry.dispose();
        if (node.material) node.material.dispose();
      });
    }
    attachOrbisColony(THREE, state.planet, lookFor("orbis").planet.radius);
  }

  /* The ground of a sector fills the whole screen once the ship is down. A software renderer (IDEA-153, B2) works out
     the light of every pixel on the processor, so there the same matte ground is lit at its corners: the colours stay,
     only the faint gloss goes. A real video card keeps the material it had. */
  function softwareRenderer(renderer) {
    try {
      var gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
      return !!info && /SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    } catch (e) { return false; }
  }
  function groundMaterial(runtime, options) {
    var THREE = runtime.THREE;
    if (!runtime.renderer || !softwareRenderer(runtime.renderer)) return new THREE.MeshStandardMaterial(options);
    var plain = Object.assign({}, options);
    delete plain.roughness;
    delete plain.metalness;
    return new THREE.MeshLambertMaterial(plain);
  }

  function apply(runtime, id) {
    if (state.id === id && state.group) return state.group;
    clear();
    var look = lookFor(id);
    if (!look || !runtime || !runtime.scene || !runtime.THREE) return null;
    var THREE = runtime.THREE;
    var doc = root.document;
    var group = new THREE.Group();
    group.name = "sector-look-" + id;
    group.userData.planet = id;

    var p = look.planet;
    if (p) {
    var map = doc ? new THREE.CanvasTexture(paintSurface(doc, look)) : null;
    var planet = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius, 48, 32),
      groundMaterial(runtime, { map: map, color: map ? 0xffffff : look.surface.base, roughness: 0.9, metalness: 0,
        emissive: new THREE.Color(look.surface.base), emissiveIntensity: 0.18, fog: false })
    );
    // Town lights (Opus): a second picture that glows, so the lights read on the dark side.
    if (look.surface.cityLights && map && lightsCache[look.id]) {
      planet.material.emissiveMap = new THREE.CanvasTexture(lightsCache[look.id]);
      planet.material.emissive = new THREE.Color("#ffd690");
      planet.material.emissiveIntensity = 0.9;
    }
    planet.name = "sector-planet-" + id;
    planet.position.set(p.at[0], p.at[1], p.at[2]);
    planet.rotation.z = p.tilt;
    group.add(planet);
    state.planet = planet;
    if(id==="orbis")attachOrbisColony(THREE,planet,p.radius);

    // A soft rim of the planet's own light (an atmosphere you can tell from far away).
    // Owner's pictures 29.11.2026: a thin blue rim of air. Additive, so it glows instead of darkening the edge.
    var halo = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius * 1.035, 32, 24),
      new THREE.MeshBasicMaterial({ color: look.atmosphere || "#5aa8ff", transparent: true, opacity: HALO, side: THREE.BackSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })
    );
    halo.name = "sector-halo-" + id;
    halo.position.copy(planet.position);
    group.add(halo);
    state.halo = halo;

    if (look.ring) {
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(p.radius * look.ring.inner, p.radius * look.ring.outer, 96),
        new THREE.MeshBasicMaterial({ color: look.ring.color, transparent: true, opacity: look.ring.opacity, side: THREE.DoubleSide, depthWrite: false, fog: false })
      );
      ring.name = "sector-ring-" + id;
      ring.position.copy(planet.position);
      ring.rotation.set(Math.PI / 2 - 0.25, 0, p.tilt);
      group.add(ring);
    }

    // A ringed planet beside it (Opus).
    if (look.companion) {
      var cp = look.companion;
      var comp = new THREE.Mesh(new THREE.SphereGeometry(cp.radius, 24, 16),
        new THREE.MeshStandardMaterial({ color: cp.color, emissive: "#603518", roughness: 1, fog: false }));
      comp.name = "sector-companion-" + id;
      comp.position.set(p.at[0] + cp.offset[0], p.at[1] + cp.offset[1], p.at[2] + cp.offset[2]);
      group.add(comp);
      if (cp.ring) {
        // Leave the division empty so the sky shows through on either approach.
        var belt = cp.ring;
        var bands = belt.gap ? [[belt.inner, belt.gap[0]], [belt.gap[1], belt.outer]] : [[belt.inner, belt.outer]];
        bands.forEach(function (band, index) {
          var cring = new THREE.Mesh(new THREE.RingGeometry(cp.radius * band[0], cp.radius * band[1], 64),
            new THREE.MeshBasicMaterial({ color: belt.color, transparent: true, opacity: belt.opacity * (index ? 0.65 : 1), side: THREE.DoubleSide, depthWrite: false, fog: false }));
          cring.position.copy(comp.position);
          cring.rotation.set(Math.PI / 2 - 0.35, 0, 0.3);
          group.add(cring);
        });
      }
    }
    state.moons = look.moons.map(function (m, index) {
      // A sky island is a flat top over a rock root; a moon is a ball.
      var moon = new THREE.Mesh(
        m.island ? new THREE.CylinderGeometry(m.radius, m.radius * 0.12, m.radius * 1.3, 9) : new THREE.SphereGeometry(m.radius, 20, 14),
        new THREE.MeshStandardMaterial({ color: m.island || m.color, roughness: 1, fog: false, flatShading: !!m.island })
      );
      if (m.island) {
        var top = new THREE.Mesh(new THREE.CylinderGeometry(m.radius * 1.06, m.radius, m.radius * 0.22, 9),
          new THREE.MeshStandardMaterial({ color: m.color, emissive: m.color, emissiveIntensity: 0.2, roughness: 1, fog: false, flatShading: true }));
        top.position.y = m.radius * 0.76;
        moon.add(top);
      }
      moon.name = "sector-moon-" + id + "-" + index;
      moon.userData.orbit = m;
      moon.userData.phase = index * 2.1;
      group.add(moon);
      return moon;
    });

    // The sector's own light, and a second sun for Twinsun.
    var light = new THREE.DirectionalLight(look.light, 0.9);
    light.position.set(p.at[0] + 200, p.at[1] + 120, p.at[2] + 260);
    light.target = planet;
    group.add(light);
    if (look.lightIntensity !== undefined) light.intensity = look.lightIntensity;
    if (look.suns === "poles") {
      // Twinsun: a warm sun over the north pole and a cool one under the south pole, along the planet's tilted
      // axis, each with a glow and its own light.
      var axis = new THREE.Vector3(-Math.sin(p.tilt), Math.cos(p.tilt), 0);
      [["#ffe08a", 1, 0.95], ["#cfe6ff", -1, 0.6]].forEach(function (sd, si) {
        var at = new THREE.Vector3(p.at[0], p.at[1], p.at[2]).addScaledVector(axis, sd[1] * p.radius * 2.05);
        var sunMesh = new THREE.Mesh(new THREE.SphereGeometry(p.radius * (si ? 0.24 : 0.32), 24, 16),
          new THREE.MeshBasicMaterial({ color: sd[0], fog: false }));
        sunMesh.name = "sector-sun-" + id + "-" + si;
        sunMesh.position.copy(at);
        group.add(sunMesh);
        // A soft glow: bright at the sun, fading out (a flat sphere read as a brown disc on black).
        var gc = root.document ? root.document.createElement("canvas") : null;
        if (gc) {
          gc.width = gc.height = 128;
          var gctx = gc.getContext("2d");
          var gr = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
          gr.addColorStop(0, "rgba(255,255,255,1)");
          gr.addColorStop(0.18, "rgba(255,255,255,0.75)");
          gr.addColorStop(0.45, "rgba(255,255,255,0.22)");
          gr.addColorStop(1, "rgba(255,255,255,0)");
          gctx.fillStyle = gr;
          gctx.fillRect(0, 0, 128, 128);
          var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), color: si ? "#cfe6ff" : "#ffcf70",
            transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
          glow.scale.set(p.radius * (si ? 2.4 : 3.2), p.radius * (si ? 2.4 : 3.2), 1);
          glow.position.copy(at);
          group.add(glow);
        }
        var sunLight = new THREE.DirectionalLight(sd[0], sd[2]);
        sunLight.position.copy(at);
        sunLight.target = planet;
        group.add(sunLight);
      });
    }
    for (var k = 0; k < (typeof look.suns === "number" ? look.suns : 0); k += 1) {
      var sun = new THREE.Mesh(
        new THREE.SphereGeometry(k ? 6 : (look.sunSize || 10), 16, 12),
        new THREE.MeshBasicMaterial({ color: k ? "#fff6e0" : look.light, fog: false })
      );
      sun.name = "sector-sun-" + id + "-" + k;
      sun.position.set(p.at[0] + 260 - k * 140, p.at[1] + 150 + k * 40, p.at[2] - 200);
      group.add(sun);
    }

    }

    // A tinted nebula shell far around the scene: each sector has its own sky colour.
    var shell = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 16),
      new THREE.MeshBasicMaterial({ color: look.nebula, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    shell.name = "sector-nebula-" + id;
    shell.renderOrder = -10;
    group.add(shell);
    // A sky, not a place: it rides with the camera (update), so the camera's far plane never cuts its edge. It shows
    // where the camera sees past 900 m (open sectors, sector-space.js); elsewhere it stays beyond the 400 m view.
    state.shell = shell;

    // The sector's own star base, planned from its seed in its faction's style (star-base.js).
    if (look.port && root.BCMStarBase && root.BCMStarBase.port) {
      state.port = root.BCMStarBase.port(THREE);
      state.port.group.position.set(look.port[0], look.port[1], look.port[2]);
      state.port.step(0);
      group.add(state.port.group);
    } else if (look.base && root.BCMStarBase) {
      var count = look.bases || 1;
      for (var bi = 0; bi < count; bi += 1) {
        var seed = root.BCMStarBase.seedFor(look.base.x + bi * 97, look.base.y);
        var base = root.BCMStarBase.build(THREE, root.BCMStarBase.plan(seed, look.base.faction));
        base.position.set(bi ? 70 : -36, bi ? -10 : 8, bi ? -230 : -205);
        base.rotation.y = (seed % 628) / 100;
        base.userData.seed = seed;
        group.add(base);
      }
    }
    if (look.lightning && p) state.lightning = { light: new THREE.PointLight("#e8f0ff", 0, 900), next: 1 };
    if (state.lightning && look.lightning) {
      state.lightning.light.position.set(p.at[0], p.at[1] + p.radius, p.at[2] + p.radius);
      group.add(state.lightning.light);
    }

    runtime.scene.add(group);
    state.group = group;
    state.id = id;
    state.look = look;
    state.runtime = runtime;

    // Owner 24.11.2026: "зачем ты планету onicss подставляешь в каждый сектор". The landing gate is the
    // ONI CSS video screen (the only mesh that turns to face the ship). Outside ONI CSS its picture is
    // hidden. A planet sector puts its own beacon on the gate's spot (the trigger stays there); a lore
    // sector with no landing planet moves the trigger far away, so nobody lands on Fable from there.
    if (!look.keepStation) {
      var gateMesh = null;
      runtime.scene.traverse(function (obj) { if (!gateMesh && obj.userData && obj.userData.facePlayer) gateMesh = obj; });
      if (gateMesh) {
        state.gate = { mesh: gateMesh, home: gateMesh.position.clone() };
        gateMesh.visible = false;
        state.hidden.push(gateMesh);
        if (look.landing && state.planet) {
          // Owner 29.11.2026: "вместо кольца для планеты сделать нормальный вход". No ring: the landing trigger
          // (the hidden gate) follows the planet's surface facing the ship (update), so flying into the
          // planet's air is the way down.
          state.entry = true;
        } else {
          gateMesh.position.set(state.gate.home.x, state.gate.home.y + 20000, state.gate.home.z);
        }
      }
    }
    // Outside ONI CSS the ONI station (satellite, its traffic, the station sphere) is not in this sky.
    if (!look.keepStation) {
      runtime.scene.traverse(function (obj) {
        // Hidden whatever it shows right now: just after a teleport the flight has not yet turned it on, and the
        // next frame would (owner 30.11.2026: "меня преследует деталь из старой локации").
        if ((obj.name === "onicss-companion-sphere" || obj.name === "space-satellite") && !obj.userData.bcmSectorHidden) {
          obj.visible = false;
          obj.userData.bcmSectorHidden = true;
          state.hidden.push(obj);
        }
      });
      hideOniHome(runtime.scene);
    }
    return group;
  }

  // BUG-055 (owner 30.11.2026: "есть визуальные баги в соседних системах"): ONI CSS's own place — the start rooms and
  // their doors, the station shell, the video panels, the parked yard (mini-sim.js marks them bcmOniHome) — stands
  // around the origin, where every Warp arrival puts the ship. Outside ONI CSS it is not in this sky. The parked yard
  // keeps loading after the arrival, so update() looks again now and then. The scene's roots and the children of an
  // unmarked root are enough: that is where the marks are.
  function hideOniHome(scene) {
    if (!scene) return;
    var hide = function (obj) {
      if (!obj.userData || !obj.userData.bcmOniHome || obj.userData.bcmSectorHidden) return;
      obj.visible = false;
      obj.userData.bcmSectorHidden = true;
      state.hidden.push(obj);
    };
    scene.children.forEach(function (root) {
      if (root.userData && root.userData.bcmOniHome) hide(root);
      else root.children.forEach(hide);
    });
  }

  /** Per frame: the planet turns, the moons orbit, hidden station parts stay hidden. */
  // ---------------------------------------------------------------------------------------------
  // Neighbours. Owner 26.11.2026: "перемещение в warp между секторами должно реально отображаться
  // соседние локации". Around every sector the sectors one and two Warp jumps away that hold
  // something (a station and its planet, a Mini-Sim planet, a lore star base, a SAGE star) stand in
  // their direction on the Warp map — east is +x, north is ahead (-z) — far off in the sky, smaller
  // and dimmer two jumps out, with no names on them (owner). The camera sees 400 m, so
  // the markers ride a sphere of NEIGHBOUR_DISTANCE around the camera, like a sky.
  var NEIGHBOUR_DISTANCE = 330;
  var NEIGHBOUR_SPAN = 2;
  /** Owner 26.11.2026 (IDEA-032): a crew member at the radar post sees a jump further (ship-damage-core postPower). An operator does it with a worse radar (IDEA-160, D4). */
  function radarSpan() {
    var D = root.BCMShipDamage;
    return D && typeof D.postPower === "function" && D.postPower("radar") >= [0.5, 0.35, 0.2][D.postSkill ? D.postSkill("radar") : 0] ? NEIGHBOUR_SPAN + 1 : NEIGHBOUR_SPAN;
  }
  /** The planet a station stands over, from planet-ids.js (window.BCMPlanetIds, D-185); null without the catalogue. */
  function stationPlanet(system) {
    var ids = root.BCMPlanetIds;
    return ids && typeof ids.idFrom === "function" ? ids.idFrom(system) : null;
  }

  /** What stands in the sectors around (x, y), from the Galia map (pure; scripts/warp-neighbours.test.mjs). */
  function neighboursOf(x, y) {
    var core = root.BCMSageMapCore;
    var out = [];
    if (!core || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return out;
    x = Number(x); y = Number(y);
    var span = radarSpan();
    for (var dy = span; dy >= -span; dy -= 1) {
      for (var dx = -span; dx <= span; dx += 1) {
        if (!dx && !dy) continue;
        var cx = x + dx, cy = y + dy;
        var ring = Math.max(Math.abs(dx), Math.abs(dy));
        var css = core.cssAt ? core.cssAt(cx, cy) : null;
        var mark = core.landmarkAt ? core.landmarkAt(cx, cy) : null;
        var lore = core.loreAt ? core.loreAt(cx, cy) : null;
        var star = core.starAt ? core.starAt(cx, cy) : null;
        var item = null;
        if (css) {
          var pl = lookFor(stationPlanet(css.system));
          item = { kind: "station", name: core.sectorTitle(cx, cy), color: pl && pl.surface ? pl.surface.base : "#8fd0ff", glow: pl ? pl.light : "#8fd0ff" };
        } else if (mark) {
          var ml = lookFor(mark.look || mark.planet);
          item = { kind: "planet", name: mark.name, color: ml && ml.surface ? ml.surface.base : mark.color, glow: mark.color || "#ffd28a" };
        } else if (lore) {
          item = { kind: "base", name: lore.name + (lore.place ? " · " + lore.place : ""), color: "#7fe7ff", glow: "#7fe7ff" };
        } else if (star) {
          var sc = core.starColor ? core.starColor(star) : "#e6c15a";
          item = { kind: "star", name: star.name, color: sc, glow: sc };
        }
        if (!item) continue;
        item.dx = dx; item.dy = dy; item.ring = ring; item.x = cx; item.y = cy;
        item.jumps = ring;
        out.push(item);
      }
    }
    return out;
  }

  /** The direction of a neighbour from the ship: east +x, north ahead (-z), a little above the horizon. */
  function neighbourDirection(dx, dy, ring) {
    var vx = dx, vz = -dy, vy = 0.12 + 0.06 * ring;
    var len = Math.hypot(vx, vy, vz) || 1;
    return { x: vx / len, y: vy / len, z: vz / len };
  }

  var neighbours = { group: null, runtime: null, at: null };

  function clearNeighbours() {
    if (neighbours.group && neighbours.group.parent) neighbours.group.parent.remove(neighbours.group);
    if (neighbours.group) {
      neighbours.group.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) { if (obj.material.map) obj.material.map.dispose(); obj.material.dispose(); }
      });
    }
    neighbours.group = null;
    neighbours.at = null;
  }

  /** Put the neighbours of sector (x, y) in the sky of the live scene. */
  function showNeighbours(runtime, x, y) {
    clearNeighbours();
    if (!runtime || !runtime.scene || !runtime.THREE) return null;
    var THREE = runtime.THREE;
    var list = neighboursOf(x, y);
    var group = new THREE.Group();
    group.name = "sector-neighbours";
    group.userData.at = [Number(x), Number(y)];
    list.forEach(function (n) {
      var dir = neighbourDirection(n.dx, n.dy, n.ring);
      var far = n.ring > 1;
      var marker = new THREE.Group();
      marker.name = "sector-neighbour-" + n.kind + "-" + n.x + "-" + n.y;
      marker.userData.neighbour = { kind: n.kind, name: n.name, jumps: n.jumps, dx: n.dx, dy: n.dy };
      marker.position.set(dir.x * NEIGHBOUR_DISTANCE, dir.y * NEIGHBOUR_DISTANCE, dir.z * NEIGHBOUR_DISTANCE);
      // Seen from 330 m: a planet one jump off is about 7 degrees across, two jumps off about 5.
      var size = (n.kind === "star" ? 9 : n.kind === "base" ? 8 : 20) * (far ? 0.65 : 1);
      if (n.kind === "star" || n.kind === "base") {
        var core = new THREE.Mesh(new THREE.SphereGeometry(size * 0.45, 12, 10),
          new THREE.MeshBasicMaterial({ color: n.color, fog: false }));
        marker.add(core);
      } else {
        var body = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16),
          new THREE.MeshBasicMaterial({ color: n.color, fog: false }));
        marker.add(body);
        if (n.kind === "station") {
          var st = new THREE.Mesh(new THREE.TorusGeometry(size * 1.5, size * 0.08, 6, 32),
            new THREE.MeshBasicMaterial({ color: "#cfe9ff", fog: false }));
          st.rotation.x = Math.PI / 2 - 0.35;
          marker.add(st);
        }
      }
      var glow = new THREE.Mesh(new THREE.SphereGeometry(size * (n.kind === "star" ? 1.9 : 1.25), 16, 12),
        new THREE.MeshBasicMaterial({ color: n.glow, transparent: true, opacity: far ? 0.14 : 0.24, depthWrite: false, side: THREE.BackSide, fog: false }));
      marker.add(glow);
      // Owner 26.11.2026: "только не надо нам подписи оставлять у планет" — no names in the sky.
      group.add(marker);
    });
    runtime.scene.add(group);
    neighbours.group = group;
    neighbours.runtime = runtime;
    neighbours.at = [Number(x), Number(y)];
    neighbours.span = radarSpan();
    followCamera();
    return group;
  }

  function followCamera() {
    var cam = neighbours.runtime && neighbours.runtime.camera;
    if (neighbours.group && cam && cam.getWorldPosition) {
      var THREE = neighbours.runtime.THREE;
      var v = new THREE.Vector3();
      cam.getWorldPosition(v);
      neighbours.group.position.copy(v);
    }
  }

  /** The point just above a planet's surface (4 m) on the line from its centre to the ship. Pure. */
  function entryPoint(centre, radius, ship) {
    var dx = ship.x - centre.x, dy = ship.y - centre.y, dz = ship.z - centre.z;
    var l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    var r = radius + 4;
    return { x: centre.x + dx / l * r, y: centre.y + dy / l * r, z: centre.z + dz / l * r };
  }

  /** The rim of air is a picture for the eye far away: close to the ground its thin shell cuts the view in a flat band
   *  (BUG-085, the yard on Sirius), so it fades out on the way down. d: eye to planet centre. Pure. */
  function haloOpacity(d, radius) {
    return HALO * Math.max(0, Math.min(1, (d / radius - 1.12) / 0.4));
  }

  function update(dt) {
    // The radar post was manned or left: the sky shows the new reach.
    if (neighbours.group && neighbours.at && neighbours.runtime && neighbours.span !== radarSpan()) showNeighbours(neighbours.runtime, neighbours.at[0], neighbours.at[1]);
    followCamera();
    if (!state.group || !state.look) return;
    if (state.shell && state.runtime && state.runtime.camera && state.runtime.THREE) {
      state.shell.position.copy(state.runtime.camera.getWorldPosition(state.shellAt || (state.shellAt = new state.runtime.THREE.Vector3())));
    }
    if (state.halo && state.runtime && state.runtime.camera) {
      var eye = state.runtime.camera.getWorldPosition(state.haloEye || (state.haloEye = new state.runtime.THREE.Vector3()));
      var rim = haloOpacity(eye.distanceTo(state.halo.getWorldPosition(state.haloAt || (state.haloAt = new state.runtime.THREE.Vector3()))), state.look.planet.radius);
      state.halo.material.opacity = rim;
      state.halo.visible = rim > 0;
    }
    if (state.planet) state.planet.rotation.y += state.look.planet.spin * dt;
    if (state.port) state.port.step(dt);
    state.moons.forEach(function (moon) {
      var o = moon.userData.orbit;
      moon.userData.phase += o.speed * dt;
      var c = state.planet.position;
      moon.position.set(c.x + Math.cos(moon.userData.phase) * o.orbit, c.y + Math.sin(moon.userData.phase) * o.orbit * 0.25, c.z + Math.sin(moon.userData.phase) * o.orbit);
    });
    // A safety net for anything marked after the arrival; the parked yard hides itself as it loads (adoptHome).
    if (!state.look.keepStation && state.runtime) hideOniHome(state.runtime.scene);
    state.hidden.forEach(function (obj) { if (obj.visible) obj.visible = false; });
    // The way in: the hidden landing gate stands just above the planet, on the line to the ship.
    if (state.entry && state.gate && state.planet && state.runtime && state.runtime.ship && state.runtime.ship.position) {
      var THREEu = state.runtime.THREE;
      var c = state.planet.getWorldPosition(new THREEu.Vector3());
      var sp = state.runtime.ship.position;
      var e = entryPoint(c, state.look.planet.radius, sp);
      var world = new THREEu.Vector3(e.x, e.y, e.z);
      var mesh = state.gate.mesh;
      if (mesh.parent) mesh.parent.updateMatrixWorld(true);
      mesh.position.copy(mesh.parent ? mesh.parent.worldToLocal(world) : world);
    }
    if (state.lightning && state.look.lightning) {
      var L = state.lightning;
      L.next -= dt;
      L.light.intensity = Math.max(0, L.light.intensity - dt * 9);
      if (L.next <= 0) { L.light.intensity = 3; L.next = 0.6 + Math.random() * 2.4; }
    }
  }

  /** On the ground of a tale: the port, the moons and the neighbours of the sector are not over one's head. */
  function ground(on) { if (!state || !state.group) return; state.group.children.forEach(function (o) { if (/^(sector-(companion|moon|neighbour|ring)|star-base)/.test(o.name)) o.visible = !on; }); }
  root.BCMSectorLook = {
    ground: ground,
    refreshColony: refreshColony,
    LOOKS: LOOKS,
    entryPoint: entryPoint,
    lookFor: lookFor,
    apply: apply,
    clear: clear,
    update: update,
    groundMaterial: groundMaterial,
    current: function () { return state.id; },
    // Positions of actual sector geometry, excluding the camera-relative neighbouring sky.
    tacticalObjects: function () {
      if(!state.group||!state.runtime||!state.look)return [];
      var THREE=state.runtime.THREE,out=[],v=new THREE.Vector3();
      function add(obj,kind,name,radius,extra){
        if(!obj||!obj.visible)return;
        var p=obj.getWorldPosition(v);
        out.push(Object.assign({id:obj.uuid,kind:kind,name:name,x:p.x,y:p.y,z:p.z,radius:radius},extra||{}));
      }
      if(state.planet&&state.look.planet){
        var entry=null;
        if(state.entry&&state.gate&&state.gate.mesh){
          var p=state.gate.mesh.getWorldPosition(v);entry={x:p.x,y:p.y,z:p.z};
        }
        add(state.planet,"planet",state.look.title,state.look.planet.radius,{approachable:!!entry,entry:entry,solid:!!state.look.solid});
        var colony=state.planet.getObjectByName("orbis-owned-colony");
        if(colony)add(colony,"colony","Орбис · наша база",4,{approachable:!!entry,entry:entry});
      }
      state.moons.forEach(function(m,i){add(m,"moon","Moon "+(i+1),m.userData.orbit.radius);});
      state.group.children.forEach(function(obj){
        if(obj.name==="star-base")add(obj,"station","Star base",16,{approachable:true});
      });
      return out;
    },
    /**
     * BUG-055: a piece of ONI CSS's home made after the arrival (a parked ship loads late) is hidden the moment it
     * appears when this sky is not ONI CSS's, and comes back with everything else at home.
     */
    adoptHome: function (obj) {
      if (!obj || !state.look || state.look.keepStation || obj.userData.bcmSectorHidden) return false;
      obj.visible = false;
      obj.userData.bcmSectorHidden = true;
      state.hidden.push(obj);
      return true;
    },
    neighboursOf: neighboursOf,
    neighbourDirection: neighbourDirection,
    showNeighbours: showNeighbours,
    clearNeighbours: clearNeighbours,
    neighboursAt: function () { return neighbours.at; },
    /** What the approach to the landing gate is called here: the planet, or ONI CSS at home. */
    landingLabel: function () {
      return state.look && state.look.landing ? String(state.look.title).split(" · ")[0].toUpperCase() : "";
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
