/*
 * BCMSectorLook — every planet sector has its own space (owner 24.11.2026: "неужели нельзя
 * сделать простой космический оригинальный сектор … все сектора с планетами одинаковые").
 *
 * The ship used to arrive in every planet sector at the same ONI CSS scene. Now the sector is
 * dressed for its planet: a large planet with its own procedural surface (bands, craters, dunes,
 * aurora), its own rings and moons, its own light and nebula tint. Outside ONI CSS the ONI station
 * sphere and the station traffic are hidden; the landing gate stays (it is how the ship goes down).
 *
 *   BCMSectorLook.LOOKS                 — the data of every look (pure, tested in node)
 *   BCMSectorLook.lookFor(planetId)     — the look of a planet, or null
 *   BCMSectorLook.apply(runtime, id)    — dress the live scene (id null = clear)
 *   BCMSectorLook.current()             — the id that is applied now
 *
 * Built from a few meshes and one canvas texture per planet: no model files, no second context.
 */
(function (root) {
  "use strict";

  var LOOKS = {
    // Fable stands at ONI CSS: the purple world the owner asked for, with a green-violet aurora.
    fable: {
      id: "fable", title: "Fable",
      planet: { radius: 46, at: [-70, 26, -330], tilt: 0.35, spin: 0.012 },
      surface: { kind: "aurora", base: "#3a1f6e", band: "#7a4fd0", accent: "#58ffd0", bands: 9 },
      ring: null,
      moons: [{ radius: 4, orbit: 70, speed: 0.05, color: "#d9ccff" }],
      light: "#b48cff", nebula: "#5a2d9c", stars: "#e2d6ff", keepStation: true, suns: 1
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
      planet: { radius: 66, at: [30, 20, -400], tilt: 0.4, spin: 0.006 },
      surface: { kind: "twinsun", base: "#c9772e", band: "#2f7aa6", accent: "#f4f1e6", bands: 9 },
      ring: null,
      moons: [],
      light: "#ffd27a", nebula: "#7a3a1a", stars: "#ffe6c0", keepStation: false, suns: "poles", landing: true
    },
    // Opus: a pale amber limestone world with a thin white ring and one grey moon. Calm.
    opus: {
      id: "opus", title: "Opus",
      planet: { radius: 40, at: [-20, 40, -300], tilt: 0.42, spin: 0.006 },
      surface: { kind: "terraces", base: "#d9c09a", band: "#f4e3bd", accent: "#4a6a52", bands: 6 },
      ring: { inner: 1.35, outer: 1.95, color: "#fff4e0", opacity: 0.55 },
      moons: [{ radius: 5, orbit: 88, speed: 0.03, color: "#c9d6e3" }],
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
      planet: { radius: 30, at: [-80, 30, -360], tilt: 0.4, spin: 0.008 }, moons: [{ radius: 3, orbit: 52, speed: 0.06, color: "#9aa0a8" }],
      light: "#dfe8f0", nebula: "#1a2028", suns: 1, bases: 2 },
    "everstorm": { surface: { kind: "storm", base: "#2a2f3a", band: "#5a6a8a", accent: "#e8f0ff", bands: 12 },
      planet: { radius: 52, at: [50, 10, -350], tilt: 0.3, spin: 0.02 }, moons: [],
      light: "#c8d8ff", nebula: "#1a2030", suns: 1, lightning: true }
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
      key.landing = false; // no landing planet of its own yet: no gate (it would land on Fable)
      key.base = { faction: lore.faction, x: lore.x, y: lore.y };
    }
    return key;
  }

  function lookFor(id) {
    if (Object.prototype.hasOwnProperty.call(LOOKS, id)) return LOOKS[id];
    return loreLook(id);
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

  function paintSurface(doc, look) {
    var canvas = doc.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    var ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    var s = look.surface;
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
    if (s.kind === "twinsun") {
      // North: dunes in the warm sun. South: sea and islands in the cool one. Between: a white belt of cloud
      // over a dark mountain chain (the canvas top is the north pole).
      var north = ctx.createLinearGradient(0, 0, 0, 118);
      north.addColorStop(0, "#f0b45a");
      north.addColorStop(1, s.base);
      ctx.fillStyle = north;
      ctx.fillRect(0, 0, 512, 118);
      for (i = 0; i < 7; i += 1) {
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = "#8a4a1c";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var dx2 = 0; dx2 <= 512; dx2 += 16) ctx.lineTo(dx2, 14 + i * 14 + Math.sin(dx2 * 0.05 + i) * 4);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      var south = ctx.createLinearGradient(0, 138, 0, 256);
      south.addColorStop(0, s.band);
      south.addColorStop(1, "#123a5a");
      ctx.fillStyle = south;
      ctx.fillRect(0, 138, 512, 118);
      for (i = 0; i < 16; i += 1) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = i % 3 ? "#3f8f5a" : "#d8c48a";
        ctx.beginPath();
        ctx.ellipse(rand() * 512, 160 + rand() * 80, 4 + rand() * 18, 3 + rand() * 8, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#3a2a24";
      ctx.fillRect(0, 118, 512, 20);
      for (i = 0; i < 40; i += 1) {
        ctx.globalAlpha = 0.55 + rand() * 0.4;
        ctx.fillStyle = s.accent;
        ctx.beginPath();
        ctx.ellipse(rand() * 512, 122 + rand() * 12, 10 + rand() * 30, 3 + rand() * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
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

  var state = { id: null, group: null, hidden: [], runtime: null, moons: [], planet: null, look: null, gate: null, beacon: null };

  function clear() {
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
    state.id = null;
    state.look = null;
    state.lightning = null;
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
      new THREE.MeshStandardMaterial({ map: map, color: map ? 0xffffff : look.surface.base, roughness: 0.9, metalness: 0,
        emissive: new THREE.Color(look.surface.base), emissiveIntensity: 0.18, fog: false })
    );
    planet.name = "sector-planet-" + id;
    planet.position.set(p.at[0], p.at[1], p.at[2]);
    planet.rotation.z = p.tilt;
    group.add(planet);
    state.planet = planet;

    // A soft rim of the planet's own light (an atmosphere you can tell from far away).
    var halo = new THREE.Mesh(
      new THREE.SphereGeometry(p.radius * 1.06, 32, 24),
      new THREE.MeshBasicMaterial({ color: look.light, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    halo.position.copy(planet.position);
    group.add(halo);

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

    state.moons = look.moons.map(function (m, index) {
      var moon = new THREE.Mesh(
        new THREE.SphereGeometry(m.radius, 20, 14),
        new THREE.MeshStandardMaterial({ color: m.color, roughness: 1, fog: false })
      );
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
        var at = new THREE.Vector3(p.at[0], p.at[1], p.at[2]).addScaledVector(axis, sd[1] * p.radius * 3.1);
        var sunMesh = new THREE.Mesh(new THREE.SphereGeometry(p.radius * (si ? 0.24 : 0.32), 24, 16),
          new THREE.MeshBasicMaterial({ color: sd[0], fog: false }));
        sunMesh.name = "sector-sun-" + id + "-" + si;
        sunMesh.position.copy(at);
        group.add(sunMesh);
        var glow = new THREE.Mesh(new THREE.SphereGeometry(p.radius * (si ? 0.55 : 0.75), 24, 16),
          new THREE.MeshBasicMaterial({ color: sd[0], transparent: true, opacity: 0.18, depthWrite: false, fog: false }));
        glow.position.copy(at);
        group.add(glow);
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

    // The sector's own star base, planned from its seed in its faction's style (star-base.js).
    if (look.base && root.BCMStarBase) {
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
        if (look.landing) {
          var beacon = new THREE.Group();
          beacon.name = "sector-landing-beacon";
          var ringMesh = new THREE.Mesh(
            new THREE.TorusGeometry(6, 0.35, 8, 40),
            new THREE.MeshBasicMaterial({ color: look.light, fog: false })
          );
          var core = new THREE.Mesh(
            new THREE.SphereGeometry(1.4, 16, 12),
            new THREE.MeshBasicMaterial({ color: look.light, fog: false })
          );
          beacon.add(ringMesh, core);
          beacon.position.copy(state.gate.home);
          group.add(beacon);
          state.beacon = beacon;
        } else {
          gateMesh.position.set(state.gate.home.x, state.gate.home.y + 20000, state.gate.home.z);
        }
      }
    }
    // Outside ONI CSS the ONI station (satellite, its traffic, the station sphere) is not in this sky.
    if (!look.keepStation) {
      runtime.scene.traverse(function (obj) {
        if (obj.name === "onicss-companion-sphere" || obj.name === "space-satellite") {
          if (obj.visible) {
            obj.visible = false;
            obj.userData.bcmSectorHidden = true;
            state.hidden.push(obj);
          }
        }
      });
    }
    return group;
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
  var CSS_PLANET_LOOK = { oni: "fable", mud: "pearce", ustur: "ioki" };

  /** What stands in the sectors around (x, y), from the Galia map (pure; tested in node). */
  function neighboursOf(x, y) {
    var core = root.BCMSageMapCore;
    var out = [];
    if (!core || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return out;
    x = Number(x); y = Number(y);
    for (var dy = NEIGHBOUR_SPAN; dy >= -NEIGHBOUR_SPAN; dy -= 1) {
      for (var dx = -NEIGHBOUR_SPAN; dx <= NEIGHBOUR_SPAN; dx += 1) {
        if (!dx && !dy) continue;
        var cx = x + dx, cy = y + dy;
        var ring = Math.max(Math.abs(dx), Math.abs(dy));
        var css = core.cssAt ? core.cssAt(cx, cy) : null;
        var mark = core.landmarkAt ? core.landmarkAt(cx, cy) : null;
        var lore = core.loreAt ? core.loreAt(cx, cy) : null;
        var star = core.starAt ? core.starAt(cx, cy) : null;
        var item = null;
        if (css) {
          var pl = lookFor(CSS_PLANET_LOOK[css.system]);
          item = { kind: "station", name: core.sectorTitle(cx, cy), color: pl && pl.surface ? pl.surface.base : "#8fd0ff", glow: pl ? pl.light : "#8fd0ff" };
        } else if (mark) {
          var ml = lookFor(mark.planet);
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

  function update(dt) {
    followCamera();
    if (!state.group || !state.look) return;
    if (state.planet) state.planet.rotation.y += state.look.planet.spin * dt;
    state.moons.forEach(function (moon) {
      var o = moon.userData.orbit;
      moon.userData.phase += o.speed * dt;
      var c = state.planet.position;
      moon.position.set(c.x + Math.cos(moon.userData.phase) * o.orbit, c.y + Math.sin(moon.userData.phase) * o.orbit * 0.25, c.z + Math.sin(moon.userData.phase) * o.orbit);
    });
    state.hidden.forEach(function (obj) { if (obj.visible) obj.visible = false; });
    if (state.beacon) {
      state.beacon.rotation.y += dt * 0.8;
      state.beacon.children[0].rotation.x = Math.PI / 2 + Math.sin(state.beacon.rotation.y) * 0.3;
    }
    if (state.lightning && state.look.lightning) {
      var L = state.lightning;
      L.next -= dt;
      L.light.intensity = Math.max(0, L.light.intensity - dt * 9);
      if (L.next <= 0) { L.light.intensity = 3; L.next = 0.6 + Math.random() * 2.4; }
    }
  }

  root.BCMSectorLook = {
    LOOKS: LOOKS,
    lookFor: lookFor,
    apply: apply,
    clear: clear,
    update: update,
    current: function () { return state.id; },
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
