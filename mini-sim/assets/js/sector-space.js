/*
 * BCMSectorSpace — an open space sector of its kind (BUG-054; owner 30.11.2026: "сколько бы я ни отлетал в сторону,
 * мне всегда даются одни и те же gummy asteroid seed-локации … они только вблизи ONI CSS должны встречаться …
 * пиратских секторов я не обнаружил"). The kinds and their seeds are sector-kinds.js (IDEA-043); this builds them in
 * the live scene: the sky and the light of the kind, rocks from the repository's GLBs laid out by its layout, its
 * features (wrecks, crystals, Tufa guardians, a giant, a dead station), collisions that cost the ship (ship core), and
 * pirates «Жанжак» (IDEA-040: Feist Tufa; they attack only an armed ship weaker than them) that shoot and can be shot.
 *
 *   BCMSectorSpace.layout(info)               pure: rocks and features with positions and sizes (node tests)
 *   BCMSectorSpace.piratesAttack(ship, n)     pure: do n pirates attack this ship (armed and weaker)
 *   BCMSectorSpace.build(runtime, info)       dress the scene; .clear() takes it all away; .update(dt) each frame
 */
(function (root) {
  "use strict";

  var ARRIVAL = { x: 0, y: 0, z: -140 };   // where the Warp puts the ship (deep-space-warp.js teleport)
  var CLEAR = 60;                           // nothing within this of the arrival point
  var PIRATE_MODEL = "ships/small/feist_darker_gray/feist_gray_flight.glb";

  // IDEA-049 (owner 01.12.2026): "tufa корабли в спрятанной форме выглядят как астероиды, нужно научить их
  // разворачиваться … некоторые астероиды должны быть скрытой угрозой". The rock form (feist_gray_asteroid.glb) and the
  // rock core of the flight form (rock_main) are one mesh — the same vertices and triangles, the core flattened — so the
  // rock flows into the core vertex by vertex; the rock wings and shields slide out of it, then the rest, the jets last.
  var LURKER_ROCK = "ships/small/feist_darker_gray/feist_gray_asteroid.glb";
  var LURKER = { wake: 150, unfold: 2.4, hp: 4, orbit: 95, fire: 1.8 };
  // IDEA-068: the ship's laser breaks a rock up to this size (metres); the shot reaches 260 m at 170 m/s (mini-sim.js).
  var SMALL_ROCK = 12;
  var SHOT_REACH = 260;
  var SHOT_SPEED = 170;
  var UNFOLD = [
    ["rock_main", 0.0, 0.9], ["wing_root", 0.35, 1.3], ["upper_shield", 0.45, 1.4], ["hull", 0.7, 1.6], ["cockpit", 0.9, 1.7],
    ["hinge", 1.1, 1.8], ["claw", 1.2, 1.95], ["gun", 1.5, 2.1], ["engine", 1.6, 2.2], ["nozzle", 1.7, 2.25], ["jet", 2.0, 2.4]
  ];
  /** How far a part of the Feist is out (0 hidden in the rock … 1 in place) at t seconds of the unfolding. Pure. */
  function unfoldAt(name, t) {
    var n = String(name || "");
    for (var i = 0; i < UNFOLD.length; i += 1) {
      if (n.indexOf(UNFOLD[i][0]) !== 0) continue;
      var a = UNFOLD[i][1], b = UNFOLD[i][2];
      return Math.max(0, Math.min(1, (t - a) / (b - a)));
    }
    // A part the plan does not name comes out whole halfway through.
    return t >= LURKER.unfold / 2 ? 1 : 0;
  }
  // Owner 01.12.2026: "туманность сама по себе интересная идея, что-то не хватает … нужно больше разновидностей …
  // art/oni-asteroids — чем дальше от onicss, тем меньше медведей и звёзд должно быть, но в целом тут много деталей
  // именно для построения тех зон". The owner's sheets, cut into oni-zone-atlas.js: ONI stencils on the big rocks (often
  // next to ONI CSS, fewer farther out, none far away), growths by the field's kind, and a nebula of clouds.
  /**
   * How likely a big rock of the sector at [x, y] carries the ONI bears and stars. Pure. Owner 02.12.2026: "астероиды с
   * медведями … подходят к ближайшим локациям … а вот в дальние локации это не к месту, скажем от 3 секций в любую
   * сторону уже нет таких астероидов": only within 3 sectors of ONI CSS (the test asteroids there), none beyond.
   */
  function stencilChance(x, y) {
    var K = root.BCMSectorKinds;
    var start = (K && K.START) || { x: -40, y: 30 };
    var d = Math.max(Math.abs(Number(x) - start.x), Math.abs(Number(y) - start.y));
    return d <= 3 ? 0.9 : 0;
  }
  var GROWTH_BY_KIND = {
    crystal: [["crystal", 0.55], ["moss", 0.1]], nebula: [["mushroom", 0.4], ["moss", 0.1]],
    tufa: [["mushroom", 0.3], ["moss", 0.25]], graveyard: [["moss", 0.2], ["mushroom", 0.05]],
    dust: [["moss", 0.12]], ice: [["crystal", 0.15]], void: [["crystal", 0.04]], derelict: [["moss", 0.15]]
  };
  var CLOUD_SHAPES = ["puff", "veil", "filament", "knot", "wisp"];
  var ONI_COLOURS = ["#d8342a", "#e8c22c", "#3c9a3a"];
  function hueShift(hex, deg) {
    var n = parseInt(String(hex || "#406080").slice(1), 16);
    var r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, sat = 0;
    if (mx !== mn) {
      var dd = mx - mn;
      sat = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
      h /= 6;
    }
    h = ((h + deg / 360) % 1 + 1) % 1;
    var q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, p = 2 * l - q;
    var f = function (t) { t = (t % 1 + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    var out = sat ? [f(h + 1 / 3), f(h), f(h - 1 / 3)] : [l, l, l];
    return "#" + out.map(function (v) { var x = Math.round(v * 255).toString(16); return x.length < 2 ? "0" + x : x; }).join("");
  }
  // Owner 02.12.2026: "Да, глыбы". The owner's painted boulders (oni-boulders-atlas.js: each cut with its outline, 64
  // radii in box half-sizes from the box centre, angle from +x counter-clockwise, y up) rise as 3D rocks: a sphere drawn
  // out to the outline, flattened in depth, the picture on its face (and, seen through, on its back).
  function outlineAt(outline, t) {
    var a = ((t / (Math.PI * 2)) % 1 + 1) % 1 * 64, i = Math.floor(a), f = a - i;
    return outline[i % 64] * (1 - f) + outline[(i + 1) % 64] * f;
  }
  /** A point of a boulder from a unit-sphere direction: image coords ix, iy (box half-sizes), depth z, and u, v. Pure. */
  function boulderPoint(item, px, py, pz) {
    var t = Math.atan2(py, px);
    var r = outlineAt(item.outline, t);
    var ix = px * r, iy = py * r;
    // The rim's pixels are the last of the picture: keep the colours a hair inside it.
    return { ix: ix, iy: iy, z: pz, u: 0.5 + ix * 0.48, v: 0.5 + iy * 0.48 };
  }
  var BOULDER_GROWTH_KINDS = { crystal: 0.16, nebula: 0.12, tufa: 0.1 };
  // T05: retain the owner's painted atlas in most slots.
  var ONI_MODELS = {
    graffiti: ["oni_asteroids/boulder_bear.glb", "oni_asteroids/boulder_bear2.glb",
      "oni_asteroids/boulder_star.glb", "oni_asteroids/boulder_stripes.glb"],
    growth: ["oni_asteroids/crystal_blue.glb", "oni_asteroids/crystal_teal.glb",
      "oni_asteroids/crystal_violet.glb", "oni_asteroids/glowing_mushroom_a.glb",
      "oni_asteroids/glowing_mushroom_b.glb"]
  };
  /**
   * The near locations (the test asteroids within 3 sectors of ONI CSS): graffiti boulders, and a few growth ones, around
   * the maze. Each: a direction from the maze's centre and how far, in the maze's half-diagonals (r). Pure.
   */
  function nearLayout(info) {
    var BA = root.BCMOniBoulderAtlas;
    if (!info || !BA || !BA.graffiti) return [];
    var rand = seeded((((info.seed || 1) ^ 0x7f4a7c15) >>> 0) || 1);
    var out = [], n = 10 + Math.floor(rand() * 5);
    for (var i = 0; i < n; i += 1) {
      var a = rand() * Math.PI * 2, el = (rand() - 0.5) * 1.2;
      var set = i < Math.ceil(n * 0.75) ? "graffiti" : "growth";
      var items = BA[set] ? BA[set].items.length : 0;
      if (!items) continue;
      out.push({ dir: [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], r: 1.2 + rand() * 0.9, size: 14 + rand() * 18,
        boulder: { set: set, i: Math.floor(rand() * items), seed: Math.floor(rand() * 1e9) }, rz: rand() * 6.28, spin: (rand() - 0.5) * 0.04 });
    }
    if (stencilChance(info.x, info.y) > 0) {
      var graffiti = out.filter(function (b) { return b.boulder.set === "graffiti"; });
      var growth = out.filter(function (b) { return b.boulder.set === "growth"; });
      [graffiti[0], graffiti[3], growth[0]].forEach(function (b) {
        if (!b) return;
        var models = ONI_MODELS[b.boulder.set];
        b.libraryModel = models[b.boulder.seed % models.length];
      });
    }
    return out;
  }

  /** The zone dressing of a planned sector: stencils and growths on its rocks, and its nebula clouds. Pure. */
  function dressPlan(info, rocks) {
    var r2 = seeded((((info && info.seed) || 1) ^ 0x5bd1e995) >>> 0);
    var chance = stencilChance(info.x, info.y);
    var atlas = root.BCMOniZoneAtlas;
    var nDec = atlas && atlas.decals ? atlas.decals.length : 0;
    var list = GROWTH_BY_KIND[info.kind] || [];
    rocks.forEach(function (r) {
      var paint = r2(), pick = r2();
      if (r.size >= 12 && paint < chance && nDec) r.paint = Math.floor(pick * nDec);
      var roll = r2(), extra = r2(), which = r2(), many = r2(), seed = r2();
      var g = null, acc = 0;
      for (var i = 0; i < list.length; i += 1) { acc += list[i][1]; if (roll < acc) { g = list[i][0]; break; } }
      // Next to ONI CSS the rocks grow a little more (the sheets' ONI rocks carry crystals and mushrooms).
      if (!g && extra < chance * 0.25) g = which < 0.5 ? "crystal" : "mushroom";
      if (g && r.size >= 5) r.growth = { kind: g, n: 1 + Math.floor(many * 3), seed: Math.floor(seed * 1e9) };
      // Boulders (02.12.2026) instead of a model: graffiti ones as the stencils thin out, growth ones by kind, bare anywhere.
      var b1 = r2(), b2 = r2(), b3 = r2(), bi = r2(), bs = r2();
      var BA = root.BCMOniBoulderAtlas;
      if (!BA || r.size < 10) return;
      var set = null;
      if (r.size >= 14 && b1 < chance * 0.45) set = "graffiti";
      else if (r.size >= 14 && b2 < (BOULDER_GROWTH_KINDS[info.kind] || 0) + chance * 0.12) set = "growth";
      // Far out the plain grey stone of the sheets (02.12.2026: "простая текстура камня серого … полно вариантов").
      else if (b3 < 0.31) set = b3 < 0.25 ? "stone" : "bare";
      if (!set || !BA[set] || !BA[set].items.length) return;
      r.boulder = { set: set, i: Math.floor(bi * BA[set].items.length), seed: Math.floor(bs * 1e9) };
      delete r.paint;
      delete r.growth;
    });
    var r3 = seeded((((info && info.seed) || 1) ^ 0x2c1b3c6d) >>> 0);
    var P = info.palette || {};
    var hue = (info.twist && info.twist.hue) || 0;
    var clouds = [];
    var nC = 3 + Math.floor(r3() * 5);
    for (var c = 0; c < nC; c += 1) {
      var a = r3() * Math.PI * 2, el = -0.35 + r3() * 0.95;
      var shape = CLOUD_SHAPES[Math.floor(r3() * CLOUD_SHAPES.length)];
      var color = hueShift(P.nebula || "#3a4656", hue + (r3() - 0.5) * 60);
      var accent = r3() < chance ? ONI_COLOURS[Math.floor(r3() * 3)] : hueShift(P.light || "#a9b8c8", (r3() - 0.5) * 80);
      clouds.push({ shape: shape, color: color, accent: accent, size: 520 + r3() * 640, opacity: 0.4 + r3() * 0.35,
        dir: [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], spin: r3() * 6.28, seed: Math.floor(r3() * 1e9) });
    }
    return clouds;
  }

  /** A hidden Tufa wakes when the ship comes close, or when it is shot. Pure. */
  function lurkerWakes(distance, shot) { return !!shot || distance < LURKER.wake; }
  function ease(k) { return k * k * (3 - 2 * k); }
  var CLASS_HP = { "xx-small": 60, "x-small": 100, small: 180, medium: 320, large: 560, capital: 1000, commander: 1800, titan: 3000 };

  function seeded(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Where everything of a sector stands: the same each visit (its seed). */
  // T15: independent seed; never consume the rock/pirate RNG.
  var NAV_MODELS = ["warp_props/navigation_beacon_01.glb", "warp_props/navigation_beacon_02.glb", "warp_props/navigation_beacon_03.glb"];
  var ABANDONED_RELAY = "warp_gate/warp_gate.glb";
  var WRECK_MODELS = ["warp_props/abandoned_satellite.glb", "warp_props/ship_debris_01.glb", "warp_props/ship_debris_02.glb"];
  // T16: background only, not a second landable planet or a collision slot.
  var SKY_BODY_MODELS = {
    ice:"warp_bodies/icy_planetoid.glb",dust:"warp_bodies/moon_cratered_01.glb",
    crystal:"warp_bodies/moon_cratered_02.glb",nebula:"warp_bodies/gas_giant_with_rings.glb",
    graveyard:"warp_bodies/moon_cratered_01.glb",derelict:"warp_bodies/moon_cratered_02.glb"
  };
  // T17: replace only one existing sky sprite; no extra draw or light.
  var ATMOSPHERE_MAPS={
    ice:"dust_plume_ice.png",dust:"dust_plume_rust.png",nebula:"nebula_ribbon.png",
    crystal:"ion_mist.png",graveyard:"debris_sparks.png",derelict:"debris_sparks.png",
    "asteroid-field":"star_glint.png"
  };
  function atmosphereMap(info){
    return !info.maze&&Object.prototype.hasOwnProperty.call(ATMOSPHERE_MAPS,info.kind)
      ? "textures/warp_atmo/"+ATMOSPHERE_MAPS[info.kind]:null;
  }
  function planSkyBody(info){
    if(info.maze||!Object.prototype.hasOwnProperty.call(SKY_BODY_MODELS,info.kind))return null;
    var rand=seeded((info.seed^0x5bcd8ee3)>>>0);
    var a=(rand()-.5)*1.2,el=.14+rand()*.2;
    return {model:SKY_BODY_MODELS[info.kind],size:120+rand()*60,
      dir:[Math.sin(a)*Math.cos(el),Math.sin(el),-Math.cos(a)*Math.cos(el)]};
  }
  function planNavigation(info, rocks, features, lurkers) {
    if (info.maze || info.kind === "void" || info.kind === "tufa") return null;
    var random = seeded((info.seed ^ 0x73a9f25d) >>> 0);
    var occupied = rocks.concat(features, lurkers);
    var model = NAV_MODELS[Math.floor(random() * NAV_MODELS.length)];
    for (var i = 0; i < 32; i++) {
      var a = random() * Math.PI * 2, d = 140 + 100 * random();
      var p = { kind: "navigation", model: model, size: 9, x: Math.cos(a)*d, y: (random()-.5)*55, z: ARRIVAL.z+Math.sin(a)*d };
      if (occupied.every(function(o){return Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z) > o.size*.5+18;})) {
        // A derelict relay is an inert landmark, not a planet entry or Warp trigger.
        if(info.kind==="derelict"&&(info.seed>>>0)%3===0)p.relayModel=ABANDONED_RELAY;
        return p;
      }
    }
    return null;
  }
  // Four authored stock silhouettes were missing from the old variety set.
  // A separate seed changes only the visual model, never the physical plan.
  var STOCK_ROCK_VARIANTS = [
    "asteroid_variety/large_03.glb", "asteroid_variety/large_04.glb",
    "asteroid_variety/medium_04.glb", "asteroid_variety/small_04.glb"
  ];
  function dressStockRocks(info, rocks) {
    if (info.maze || info.kind === "void") return;
    var random=seeded((info.seed ^ 0x7b5d0c2f)>>>0);
    var candidates=rocks.filter(function(r){return !r.boulder && /^asteroid_variety\//.test(r.model);});
    for(var i=0;i<2&&candidates.length;i++){
      var slot=candidates.splice(Math.floor(random()*candidates.length),1)[0];
      slot.stockModel=STOCK_ROCK_VARIANTS[Math.floor(random()*STOCK_ROCK_VARIANTS.length)];
    }
  }
  function layout(info) {
    var rand = seeded((info && info.seed) || 1);
    var tilt = (info && info.twist && info.twist.tilt) || 0;
    var rocks = [];
    var spot = function (spread, flat) {
      for (var k = 0; k < 20; k += 1) {
        var x, y, z;
        if (info.layout === "belt") {
          var a = rand() * Math.PI * 2, r = 220 + rand() * spread;
          x = Math.cos(a) * r; z = ARRIVAL.z + Math.sin(a) * r; y = (rand() - 0.5) * 40 + Math.sin(a) * r * tilt * 0.4;
        } else if (info.layout === "reef") {
          var c = Math.floor(rand() * 4), ca = c * 1.7 + 0.6;
          x = Math.cos(ca) * 380 + (rand() - 0.5) * spread * 0.5; z = ARRIVAL.z - 260 + Math.sin(ca) * 300 + (rand() - 0.5) * spread * 0.5;
          y = (rand() - 0.5) * 120;
        } else {
          x = (rand() - 0.5) * spread * 2; y = (rand() - 0.5) * spread * (flat ? 0.3 : 0.9); z = ARRIVAL.z + (rand() - 0.5) * spread * 2;
        }
        if (Math.hypot(x - ARRIVAL.x, y - ARRIVAL.y, z - ARRIVAL.z) > CLEAR + 40) return { x: x, y: y, z: z };
      }
      return { x: 300, y: 0, z: ARRIVAL.z - 300 };
    };
    (info.rocks || []).forEach(function (set) {
      for (var i = 0; i < set.count; i += 1) {
        var size = set.size[0] + rand() * (set.size[1] - set.size[0]);
        var p = spot(info.layout === "single" ? 300 : 700, info.layout === "belt");
        // Big ones further out, so the arrival point stays clear.
        var d = Math.hypot(p.x - ARRIVAL.x, p.y - ARRIVAL.y, p.z - ARRIVAL.z);
        if (d < size / 2 + CLEAR) { var k2 = (size / 2 + CLEAR + 10) / d; p = { x: ARRIVAL.x + (p.x - ARRIVAL.x) * k2, y: ARRIVAL.y + (p.y - ARRIVAL.y) * k2, z: ARRIVAL.z + (p.z - ARRIVAL.z) * k2 }; }
        rocks.push({ x: p.x, y: p.y, z: p.z, size: size, model: set.models[Math.floor(rand() * set.models.length)], tint: set.tint,
          rx: rand() * 6.28, ry: rand() * 6.28, rz: rand() * 6.28, spin: (rand() - 0.5) * 0.06 });
      }
    });
    var f = info.features || {};
    var features = [];
    // A story planet (info.planet) stands where the void's lone mountain would.
    if (f.giant && !info.planet) features.push({ kind: "giant", model: f.giant.model, size: f.giant.size, x: -420, y: 60, z: ARRIVAL.z - 900 });
    if (f.crystals) for (var c2 = 0; c2 < f.crystals.count; c2 += 1) { var pc = spot(500); features.push({ kind: "crystal", model: f.crystals.models[c2 % f.crystals.models.length], size: 6 + rand() * 14, x: pc.x, y: pc.y, z: pc.z }); }
    if (f.wrecks) for (var w = 0; w < f.wrecks; w += 1) { var pw = spot(600); features.push({ kind: "wreck", size: 20 + rand() * 40, x: pw.x, y: pw.y, z: pw.z, rx: rand() * 6.28, ry: rand() * 6.28 }); }
    if (f.hulk) features.push({ kind: "hulk", size: f.hulk.length, x: 600, y: -80, z: ARRIVAL.z - 1400 });
    var pirates = rand() < (info.pirates || 0) ? 2 + Math.floor(rand() * 3) : 0;
    // Hidden Tufa (IDEA-049): a Tufa sector's guardians lie as rocks; any other field hides one now and then.
    var lurkers = [];
    var nL = f.guardians ? f.guardians.count : (rand() < 0.3 ? 1 + (rand() < 0.25 ? 1 : 0) : 0);
    var tintL = (info.rocks && info.rocks[0] && info.rocks[0].tint) || null;
    for (var li = 0; li < nL; li += 1) {
      var pl = spot(600);
      lurkers.push({ x: pl.x, y: pl.y, z: pl.z, size: 26 + rand() * 14, tint: tintL, rx: rand() * 6.28, ry: rand() * 6.28, rz: rand() * 6.28 });
    }
    var clouds = dressPlan(info, rocks);
    dressStockRocks(info, rocks);
    // At most three old wrecks acquire the lightweight variants; the rest
    // keep the original wreck silhouettes and every old collision radius.
    features.filter(function(f){return f.kind==="wreck";}).slice(0,3).forEach(function(f,i){
      f.libraryModel=WRECK_MODELS[i];
    });
    var navigation=planNavigation(info,rocks,features,lurkers);
    if(navigation) features.push(navigation);
    return { rocks: rocks, features: features, pirates: pirates, lurkers: lurkers, clouds: clouds, skyBody: planSkyBody(info), atmosphere: atmosphereMap(info) };
  }

  /** IDEA-040: pirates attack only an armed ship weaker than them (unarmed haulers and rescuers they leave). */
  function piratesAttack(ship, count) {
    var c = String(ship && ship.category || "").toLowerCase();
    var armed = /fighter|bomber|combat|bounty|racer|multi/.test(c) && !/rescue|support|medic/.test(c);
    if (!armed || !count) return false;
    var size = String(ship && ship.size || "small").toLowerCase().replace(/^xxsmall$/, "xx-small").replace(/^xsmall$/, "x-small");
    var mine = CLASS_HP[size] || CLASS_HP.small;
    return mine < count * CLASS_HP.small;
  }

  // ---- The live scene --------------------------------------------------------------------------------------------
  var live = null;      // { group, info, plan, rocks, pirates, prev, runtime }
  // Each live sector owns its GLB source cache; no source survives a sector exit.

  function assetUrl(rel) {
    var cfg = root.BCMMiniSimConfig || {};
    var list = Array.isArray(cfg.assets) ? cfg.assets : [];
    var want = "mesh/" + rel;
    for (var i = 0; i < list.length; i += 1) {
      var a = list[i] || {};
      var name = String(a.name || "").replace(/\\/g, "/");
      if (name === want && a.url) return String(a.url);
    }
    var s = root.document && root.document.querySelector ? root.document.querySelector("script[src*='mini-sim/assets/js/']") : null;
    var src = s ? String(s.src) : "";
    var at = src.indexOf("mini-sim/assets/js/");
    return at >= 0 ? src.slice(0, at) + "mini-sim/assets/" + want : "assets/" + want;
  }
  function fileUrl(rel) {
    var cfg = root.BCMMiniSimConfig || {};
    var list = Array.isArray(cfg.assets) ? cfg.assets : [];
    for (var i = 0; i < list.length; i += 1) {
      var a = list[i] || {};
      var name = String(a.relative || a.name || "").replace(/\\/g, "/");
      if (name === rel && a.url) return String(a.url);
    }
    var sc = root.document && root.document.querySelector ? root.document.querySelector("script[src*='mini-sim/assets/js/']") : null;
    var src = sc ? String(sc.src) : "";
    var at = src.indexOf("mini-sim/assets/js/");
    return at >= 0 ? src.slice(0, at) + "mini-sim/assets/" + rel : "assets/" + rel;
  }
  // The atlas belongs to the live sector, just like its GLB source cache.
  // Rotated/growth texture copies are owned by their own sprite materials.
  function loadOniAtlas(THREE, file, anisotropy) {
    var mine = live;
    if (!mine || !file || !THREE.TextureLoader) return Promise.resolve(null);
    var cache = mine.oniAtlasCache || (mine.oniAtlasCache = Object.create(null));
    if (cache[file]) return cache[file];
    cache[file] = new Promise(function(done) {
      try {
        new THREE.TextureLoader().load(fileUrl("oni-asteroids/" + file), function(tex) {
          if (live !== mine) { tex.dispose(); return done(null); }
          if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
          if (anisotropy) tex.anisotropy = Math.min(anisotropy, mine.runtime?.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
          (mine.oniAtlasTextures || (mine.oniAtlasTextures = new Set())).add(tex);
          done(tex);
        }, undefined, function() { done(null); });
      } catch(e) { done(null); }
    });
    return cache[file];
  }
  function releaseOniAtlases(mine) {
    (mine.oniAtlasTextures || []).forEach(function(tex) { tex.dispose(); });
    mine.oniAtlasTextures = null;
    mine.oniAtlasCache = null;
  }
  function loadBoulderTex(THREE, set) {
    var A = root.BCMOniBoulderAtlas && root.BCMOniBoulderAtlas[set];
    return loadOniAtlas(THREE, A && A.file, 4);
  }
  /** A boulder mesh: an icosphere drawn to the picture's outline, flattened, roughened, smooth-shaded, the picture on it. */
  function boulderMesh(THREE, tex, atlasSet, item, r) {
    // A stone tile is a square: its boulder takes the shape of a bare one, the tile for its face.
    if (r.boulder.set === "stone") {
      var BA = root.BCMOniBoulderAtlas, bare = BA && BA.bare && BA.bare.items;
      if (bare && bare.length) {
        var shape = bare[(r.boulder.seed >>> 0) % bare.length];
        item = { rect: item.rect, w: shape.w, h: shape.h, outline: shape.outline };
      }
    }
    var g = new THREE.IcosahedronGeometry(1, 4);
    var pos = g.attributes.position, uv = g.attributes.uv;
    var aspect = item.w / item.h;
    var hw = aspect >= 1 ? 0.5 : 0.5 * aspect, hh = aspect >= 1 ? 0.5 / aspect : 0.5;
    var rand = seeded((r.boulder.seed >>> 0) || 1);
    var depth = 0.32 + rand() * 0.12;
    var k1 = rand() * 9, k2 = rand() * 9, k3 = rand() * 9;
    var rect = item.rect;
    var v = new THREE.Vector3();
    for (var i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).normalize();
      var p = boulderPoint(item, v.x, v.y, v.z);
      // Roughness from the direction (the same for the same point of every face: no cracks).
      var n = 1 + 0.07 * Math.sin(v.x * 7 + k1) * Math.sin(v.y * 6 + k2) * Math.sin(v.z * 8 + k3) + 0.04 * Math.sin((v.x + v.y + v.z) * 13 + k1);
      pos.setXYZ(i, p.ix * hw * 2 * n, p.iy * hh * 2 * n, p.z * depth * n);
      uv.setXY(i, rect[0] + p.u * (rect[2] - rect[0]), (1 - rect[3]) + p.v * (rect[3] - rect[1]));
    }
    // Smooth shading over the unindexed sphere: average the face normals of every corner at one point.
    g.computeVertexNormals();
    var nor = g.attributes.normal, acc = {};
    var key = function (j) { return Math.round(pos.getX(j) * 2000) + "," + Math.round(pos.getY(j) * 2000) + "," + Math.round(pos.getZ(j) * 2000); };
    for (var a = 0; a < pos.count; a += 1) { var kk = key(a); var s = acc[kk] || (acc[kk] = [0, 0, 0]); s[0] += nor.getX(a); s[1] += nor.getY(a); s[2] += nor.getZ(a); }
    for (var b = 0; b < pos.count; b += 1) { var q = acc[key(b)]; var l = Math.hypot(q[0], q[1], q[2]) || 1; nor.setXYZ(b, q[0] / l, q[1] / l, q[2] / l); }
    g.computeBoundingSphere();
    // The picture is already shaded by its painter: it glows a little on its own, so its face reads in a dark field.
    var mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45 }));
    mesh.userData.own = true;
    mesh.geometry.userData = { own: true };
    return mesh;
  }
  function buildBoulder(THREE, r, slot, group, mine) {
    var A = root.BCMOniBoulderAtlas && root.BCMOniBoulderAtlas[r.boulder.set];
    var item = A && A.items[r.boulder.i];
    if (!item) return;
    loadBoulderTex(THREE, r.boulder.set).then(function (tex) {
      if (!tex || live !== mine) return;
      var o = new THREE.Group();
      var mesh = boulderMesh(THREE, tex, A, item, r);
      mesh.userData.own = true;
      o.add(mesh);
      o.scale.setScalar(r.size);
      o.position.set(r.x, r.y, r.z);
      // Its face to the way the ship comes from, a little turned.
      o.lookAt(ARRIVAL.x, ARRIVAL.y, ARRIVAL.z);
      o.rotateZ((r.rz - 3.14) * 0.15);
      o.name = "sector-rock";
      o.userData.boulder = r.boulder.set;
      o.userData.rockSize = r.size;
      group.add(o);
      slot.obj = o;
      slot.spin = r.spin * 0.3;
      addFade(THREE, o);
    });
  }
  /** The near locations: a ring of graffiti boulders around the test asteroid's maze, once the maze stands. */
  function buildNearLibraryRock(THREE, r, slot, mine) {
    loadGlb(THREE, r.libraryModel).then(function (src) {
      if (live !== mine) return;
      if (!src) { buildBoulder(THREE, r, slot, mine.group, mine); return; }
      var model = src.clone(true);
      fit(THREE, model, r.size);
      var bounds = new THREE.Box3().setFromObject(model);
      if (bounds.isEmpty()) { buildBoulder(THREE, r, slot, mine.group, mine); return; }
      model.position.sub(bounds.getCenter(new THREE.Vector3()));
      model.traverse(function (m) {
        if (!m.isMesh || !m.material) return;
        // Geometry belongs to the loader cache, not to this fading instance.
        m.material = m.material.clone();
        m.userData.ownMaterial = true;
      });
      var o = new THREE.Group();
      o.add(model);
      o.position.set(r.x, r.y, r.z);
      o.lookAt(ARRIVAL.x, ARRIVAL.y, ARRIVAL.z);
      o.rotateZ((r.rz - 3.14) * 0.15);
      o.name = "sector-rock";
      o.userData.boulder = r.boulder.set;
      o.userData.rockSize = r.size;
      o.userData.oniLibraryModel = r.libraryModel;
      mine.group.add(o);
      slot.obj = o;
      slot.spin = r.spin * 0.3;
      addFade(THREE, o);
    });
  }
  function buildNear(runtime, info) {
    clear();
    var THREE = runtime && runtime.THREE;
    var scene = runtime && runtime.scene;
    if (!THREE || !scene || !info) return null;
    var group = new THREE.Group();
    group.name = "sector-near-zone";
    scene.add(group);
    live = { group: group, info: info, plan: { rocks: [], features: [], pirates: 0, lurkers: [], clouds: [] }, rocks: [], pirates: [], bolts: [],
      fades: [], lurkers: [], runtime: runtime, prev: null, hitCd: 0, near: nearLayout(info), nearPlaced: false, fadeFrom: 290, fadeTo: 385 };
    return live;
  }
  function placeNear(THREE) {
    var maze = null;
    live.runtime.scene.traverse(function (o) { if (o.name === "bcm-procedural-asteroid-maze") maze = o; });
    if (!maze) return;
    var box = new THREE.Box3().setFromObject(maze);
    if (box.isEmpty()) return;
    var c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).length() / 2;
    var mine = live;
    mine.nearPlaced = true;
    mine.near.forEach(function (b) {
      var r = { x: c.x + b.dir[0] * b.r * h, y: c.y + b.dir[1] * b.r * h, z: c.z + b.dir[2] * b.r * h, size: b.size, boulder: b.boulder, libraryModel: b.libraryModel, rz: b.rz, spin: b.spin };
      var slot = { x: r.x, y: r.y, z: r.z, r: r.size * 0.45, obj: null, spin: r.spin };
      mine.rocks.push(slot);
      if (r.libraryModel) buildNearLibraryRock(THREE, r, slot, mine);
      else buildBoulder(THREE, r, slot, mine.group, mine);
    });
  }
  function loadZoneAtlas(THREE) {
    var A = root.BCMOniZoneAtlas;
    return loadOniAtlas(THREE, A && A.file, 0);
  }
  /** Stencils and growths on a loaded rock: a ray from outside finds its surface. */
  function dressRock(THREE, o, r) {
    if (r.paint == null && !r.growth) return;
    var A = root.BCMOniZoneAtlas;
    var mine=live;
    loadZoneAtlas(THREE).then(function (tex) {
      if (!tex || !A || !o.parent || live!==mine) return;
      o.updateMatrixWorld(true);
      var meshes = [];
      o.traverse(function (m) { if (m.isMesh) meshes.push(m); });
      var box = new THREE.Box3().setFromObject(o);
      var centre = box.getCenter(new THREE.Vector3());
      var dims = box.getSize(new THREE.Vector3());
      var R = r.size;
      // A stencil fits the rock: no wider than its thinnest side (a long thin rock gets a small one).
      var fitH = Math.min(R * 0.42, Math.min(dims.x, dims.y, dims.z) * 0.6);
      var rand = seeded(((r.growth && r.growth.seed) || Math.floor(r.x * 13 + r.z * 7)) >>> 0 || 1);
      var surface = function (dir) {
        dir.normalize();
        var ray = new THREE.Raycaster(centre.clone().addScaledVector(dir, R * 1.6), dir.clone().negate());
        var hit = ray.intersectObjects(meshes, false)[0];
        if (!hit) return null;
        var n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone();
        if (n.dot(dir) < 0) n.negate();
        return { p: hit.point, n: n };
      };
      // The stencil faces the way the ship comes from (the arrival), a little off.
      if (r.paint != null && A.decals[r.paint]) {
        var it = A.decals[r.paint];
        var toward = new THREE.Vector3(ARRIVAL.x, ARRIVAL.y, ARRIVAL.z).sub(centre);
        toward.add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(toward.length() * 0.7));
        var hs = surface(toward);
        if (hs) {
          var h = fitH, w = h * (it[4] / it[5]);
          if (w > fitH * 1.3) { w = fitH * 1.3; h = w * (it[5] / it[4]); }
          var g = new THREE.PlaneGeometry(w, h);
          var uv = g.attributes.uv;
          for (var i = 0; i < uv.count; i += 1) uv.setXY(i, it[0] + uv.getX(i) * (it[2] - it[0]), (1 - it[3]) + uv.getY(i) * (it[3] - it[1]));
          var mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.15, depthWrite: false, side: THREE.DoubleSide,
            polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, color: 0xe6e0d8 });
          var decal = new THREE.Mesh(g, mat);
          decal.name = "sector-stencil";
          decal.userData.own = true;
          decal.position.copy(hs.p).addScaledVector(hs.n, R * 0.012);
          decal.lookAt(hs.p.clone().add(hs.n));
          decal.rotateZ((rand() - 0.5) * 0.9);
          o.attach(decal);
        }
      }
      // Growths: crystal druses, glowing mushrooms or moss of the field, on the upper side mostly.
      if (r.growth) {
        var pool = A.growths.map(function (gIt, k) { return { it: gIt, k: k }; }).filter(function (e) { return e.it[6] === r.growth.kind; });
        for (var n2 = 0; n2 < r.growth.n && pool.length; n2 += 1) {
          var pickG = pool[Math.floor(rand() * pool.length)].it;
          var hg = surface(new THREE.Vector3(rand() - 0.5, 0.3 + rand(), rand() - 0.5));
          if (!hg) continue;
          var t2 = tex.clone();
          t2.needsUpdate = true;
          t2.repeat.set(pickG[2] - pickG[0], pickG[3] - pickG[1]);
          t2.offset.set(pickG[0], 1 - pickG[3]);
          var sm = new THREE.SpriteMaterial({ map: t2, transparent: true, depthWrite: false, alphaTest: 0.1 });
          var sp = new THREE.Sprite(sm);
          var sh = R * (0.16 + rand() * 0.18);
          sp.scale.set(sh * (pickG[4] / pickG[5]), sh, 1);
          sp.position.copy(hg.p).addScaledVector(hg.n, sh * 0.4);
          sp.name = "sector-growth-" + r.growth.kind;
          sp.userData.own = true;
          o.attach(sp);
        }
      }
    });
  }
  /** One nebula cloud painted on a small canvas: soft blobs laid out by its shape. */
  function cloudTexture(THREE, c) {
    var cv = root.document.createElement("canvas");
    cv.width = 256; cv.height = 256;
    var g = cv.getContext("2d");
    var rand = seeded(c.seed || 1);
    // Additive clouds over a dark sky: a dark nebula colour adds nothing, so each is lifted towards white a little.
    var lift = function (hex, k) {
      var n = parseInt(String(hex).slice(1), 16);
      var ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { return Math.round(v + (255 - v) * k); });
      return "rgb(" + ch.join(",") + ")";
    };
    var base = lift(c.color, 0.28), hot = lift(c.accent, 0.12);
    var blob = function (x, y, rad, col, alpha) {
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = alpha; g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    };
    var n = { puff: 26, veil: 34, filament: 46, knot: 30, wisp: 14 }[c.shape] || 24;
    for (var i = 0; i < n; i += 1) {
      var t = i / n, x, y, rad;
      if (c.shape === "veil") { x = 20 + rand() * 216; y = 128 + Math.sin(x / 40 + c.seed) * 26 + (rand() - 0.5) * 40; rad = 26 + rand() * 40; }
      else if (c.shape === "filament") { x = 20 + t * 216; y = 128 + Math.sin(t * 7 + c.seed) * 60 + (rand() - 0.5) * 12; rad = 8 + rand() * 18; }
      else if (c.shape === "knot") { var a = rand() * 6.28, d = i < 8 ? rand() * 20 : 50 + rand() * 30; x = 128 + Math.cos(a) * d; y = 128 + Math.sin(a) * d; rad = i < 8 ? 40 + rand() * 20 : 14 + rand() * 18; }
      else if (c.shape === "wisp") { x = 30 + rand() * 196; y = 60 + rand() * 136; rad = 30 + rand() * 50; }
      else { var a2 = rand() * 6.28, d2 = Math.pow(rand(), 0.7) * 80; x = 128 + Math.cos(a2) * d2; y = 128 + Math.sin(a2) * d2 * 0.8; rad = 24 + rand() * 44; }
      // Keep seeded centres away from the outer fade, without changing the RNG sequence.
      x = Math.max(40, Math.min(216, x)); y = Math.max(40, Math.min(216, y));
      blob(x, y, rad, rand() < 0.25 ? hot : base, c.shape === "wisp" ? 0.5 : 0.75);
    }
    // CRIT-072: a cached rounded (fourth-power) radial envelope with a 48px
    // smoothstep ramp. Unlike multiplied linear ramps, its slope is continuous.
    // Keep the two-pixel transparent perimeter, including for mipmapped sampling.
    if (!cloudTexture.edgeMask) {
      var mask = root.document.createElement("canvas");
      mask.width = mask.height = 256;
      var mg = mask.getContext("2d"), pixels = mg.createImageData(256, 256);
      for (var my = 0; my < 256; my += 1) for (var mx = 0; mx < 256; mx += 1) {
        var dx = mx - 127.5, dy = my - 127.5;
        var r = Math.sqrt(Math.sqrt(dx * dx * dx * dx + dy * dy * dy * dy));
        var u = Math.max(0, Math.min(1, (125.5 - r) / 48));
        pixels.data[(my * 256 + mx) * 4 + 3] = Math.round(255 * u * u * (3 - 2 * u));
      }
      mg.putImageData(pixels, 0, 0);
      cloudTexture.edgeMask = mask;
    }
    g.save();
    g.globalAlpha = 1;
    g.globalCompositeOperation = "destination-in";
    g.drawImage(cloudTexture.edgeMask, 0, 0);
    g.restore();
    var tex = new THREE.CanvasTexture(cv);
    tex.premultiplyAlpha = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter !== undefined ? THREE.LinearMipmapLinearFilter : THREE.LinearMipMapLinearFilter;
    tex.generateMipmaps = true;
    if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  function buildClouds(THREE, mine) {
    var sky = new THREE.Group();
    sky.name = "sector-clouds";
    (mine.plan.clouds || []).forEach(function (c) {
      var m = new THREE.SpriteMaterial({ map: cloudTexture(THREE, c), transparent: true, depthWrite: false, fog: false,
        opacity: c.opacity, blending: THREE.AdditiveBlending, rotation: c.spin });
      var sp = new THREE.Sprite(m);
      var wide = c.shape === "veil" ? 2.2 : c.shape === "filament" ? 1.8 : 1;
      sp.scale.set(c.size * wide, c.size, 1);
      sp.position.set(c.dir[0] * 950, c.dir[1] * 950, c.dir[2] * 950);
      sp.renderOrder = -9;
      sp.name = "sector-cloud-" + c.shape;
      sp.userData.own = true;
      sky.add(sp);
    });
    mine.group.add(sky);
    mine.sky = sky;
    var body=mine.plan.skyBody;
    if(body) loadGlb(THREE,body.model).then(function(src){
      if(!src||live!==mine)return;
      var obj=src.clone(true);
      fit(THREE,obj,body.size);
      var center=new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
      obj.position.sub(center);
      var pivot=new THREE.Group();
      pivot.name="sector-distant-body";
      pivot.position.set(body.dir[0]*860,body.dir[1]*860,body.dir[2]*860);
      pivot.add(obj);
      obj.traverse(function(n){
        if(n.isLight){n.visible=false;return;}
        if(!n.isMesh||!n.material)return;
        n.material=n.material.clone();
        n.material.fog=false;
        n.userData.ownMaterial=true;
        n.castShadow=n.receiveShadow=false;
        n.renderOrder=-12;
      });
      sky.add(pivot);
      mine.skyBody={file:body.model,obj:pivot};
    });
  }

  function applyAtmosphere(THREE,mine){
    var rel=mine.plan.atmosphere;
    var sprite=mine.sky&&mine.sky.children.find(function(o){return o.isSprite;});
    if(!rel||!sprite||!THREE.TextureLoader)return;
    new THREE.TextureLoader().load(fileUrl(rel),function(tex){
      if(live!==mine||sprite.parent!==mine.sky||tex.image.width>256||tex.image.height>256){tex.dispose();return;}
      var old=sprite.material.map;
      tex.premultiplyAlpha=false;
      tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
      tex.minFilter=THREE.LinearMipmapLinearFilter!==undefined?THREE.LinearMipmapLinearFilter:THREE.LinearMipMapLinearFilter;
      tex.generateMipmaps=true;
      if(THREE.sRGBEncoding!==undefined)tex.encoding=THREE.sRGBEncoding;
      sprite.material.map=tex;
      sprite.material.needsUpdate=true;
      if(old)old.dispose();
      // Small glints and sparks must not span the entire sky like a nebula.
      if(/star_glint/.test(rel))sprite.scale.set(125,125,1);
      else if(/debris_sparks/.test(rel))sprite.scale.set(270,270,1);
      sprite.userData.atmosphereMap=rel;
      mine.atmosphere={file:rel,sprite:sprite};
    },undefined,function(){/* retain the original seamless procedural cloud */});
  }

  function releaseSectorTree(obj, source, seen) {
    if(!obj)return;
    seen=seen||{geos:new Set(),mats:new Set(),maps:new Set()};
    function release(set,resource){
      if(resource&&!set.has(resource)&&typeof resource.dispose==="function"){
        set.add(resource);resource.dispose();
      }
    }
    obj.traverse(function(o){
      var flags=o.userData||{};
      if(source||flags.own||flags.ownGeometry)release(seen.geos,o.geometry);
      if(!o.material||!(source||flags.own||flags.ownMaterial))return;
      (Array.isArray(o.material)?o.material:[o.material]).forEach(function(mat){
        if(source)Object.values(mat).forEach(function(v){if(v&&v.isTexture)release(seen.maps,v);});
        else if(o.isSprite)release(seen.maps,mat.map);
        release(seen.mats,mat);
      });
    });
    return seen;
  }
  function loadGlb(THREE, rel) {
    var mine=live;
    if(!mine)return Promise.resolve(null);
    var url=assetUrl(rel);
    if(!url)return Promise.resolve(null);
    var cache=mine.glbCache||(mine.glbCache=Object.create(null));
    if(cache[url])return cache[url];
    var Loader=THREE.GLTFLoader;
    cache[url]=new Promise(function(done){
      if(!Loader)return done(null);
      try {
        new Loader().load(url,function(g){
          var scene=g&&g.scene;
          if(!scene)return done(null);
          if(live!==mine){releaseSectorTree(scene,true);return done(null);}
          (mine.glbSources||(mine.glbSources=new Set())).add(scene);
          done(scene);
        },undefined,function(){done(null);});
      }catch(e){done(null);}
    });
    return cache[url];
  }
  function fit(THREE, obj, size) {
    var box = new THREE.Box3().setFromObject(obj);
    var dims = box.getSize(new THREE.Vector3());
    var max = Math.max(dims.x, dims.y, dims.z) || 1;
    obj.scale.multiplyScalar(size / max);
  }
  // T06: flatten the static authored relay's 18 primitives into one draw.
  // Material colour and emissive accents are baked into vertex colours;
  // there are no texture fetches, extra lights, or moving door mechanisms.
  function bakeAbandonedRelay(THREE, source) {
    var positions=[],normals=[],colors=[],triangles=0;
    var point=new THREE.Vector3(),normal=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
    var color=new THREE.Color();
    source.updateMatrixWorld(true);
    var valid=true;
    source.traverse(function(obj){
      if(!obj.isMesh||!valid)return;
      var g=obj.geometry,material=obj.material;
      if(!g||!material||Array.isArray(material)||!g.attributes.position){valid=false;return;}
      var pos=g.attributes.position,norm=g.attributes.normal,vc=g.attributes.color,index=g.index;
      var count=index?index.count:pos.count;
      // r128 hands back the raw bytes of a normalized colour: 0..255 or 0..65535, not 0..1.
      var unit=vc&&vc.normalized?1/(vc.array.BYTES_PER_ELEMENT===1?255:65535):1;
      if(count%3!==0||triangles+count/3>2048){valid=false;return;}
      triangles+=count/3;
      normalMatrix.getNormalMatrix(obj.matrixWorld);
      for(var i=0;i<count;i++){
        var n=index?index.getX(i):i;
        point.fromBufferAttribute(pos,n).applyMatrix4(obj.matrixWorld);
        if(norm)normal.fromBufferAttribute(norm,n).applyMatrix3(normalMatrix).normalize();
        color.copy(material.color||new THREE.Color(0xffffff));
        if(vc){color.r*=vc.getX(n)*unit;color.g*=vc.getY(n)*unit;color.b*=vc.getZ(n)*unit;}
        if(material.emissive){
          color.r=Math.min(1,color.r+material.emissive.r*.35);
          color.g=Math.min(1,color.g+material.emissive.g*.35);
          color.b=Math.min(1,color.b+material.emissive.b*.35);
        }
        positions.push(point.x,point.y,point.z);
        if(norm)normals.push(normal.x,normal.y,normal.z);
        else if(i%3===2){
          // A model without normals (the Twinsun packs) is flat-shaded: one normal for the whole triangle.
          var e=positions.length-9;
          normal.set(positions[e+3]-positions[e],positions[e+4]-positions[e+1],positions[e+5]-positions[e+2])
            .cross(new THREE.Vector3(positions[e+6]-positions[e],positions[e+7]-positions[e+1],positions[e+8]-positions[e+2])).normalize();
          for(var f=0;f<3;f++)normals.push(normal.x,normal.y,normal.z);
        }
        colors.push(color.r,color.g,color.b);
      }
    });
    if(!valid||!triangles)return null;
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    geo.computeBoundingSphere();
    var mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.2});
    var mesh=new THREE.Mesh(geo,mat);
    mesh.userData.own=true;
    mesh.name="abandoned-warp-relay";
    return mesh;
  }
  function tinted(THREE, obj, hex) {
    var c = hex ? new THREE.Color(hex) : null;
    obj.traverse(function (m) {
      if (!m.isMesh || !m.material) return;
      // Its own copy: a rock fades on its own (owner 01.12.2026: "астероиды при смещении обзора исчезают и появляются").
      m.material = m.material.clone();
      m.userData.ownMaterial = true;
      if (!c) return;
      // The kind's own colour (ice is pale, dust brown): mostly the tint, a little of the model's own shading.
      if (m.material.color) m.material.color.lerp(c, 0.75);
      if (m.material.emissive) { m.material.emissive.copy(c).multiplyScalar(0.12); }
    });
  }

  // Owner 01.12.2026 (live): "Астероиды при смещении обзора исчезают и появляются … некоторые астероиды появляются прям
  // перед носом". The flight camera sees 400 m and the field is ~1.5 km: a rock was cut by the flat far plane (the corners
  // of the view reach farther, so turning made it blink) and a big one jumped out whole; a loaded GLB appeared at once.
  // In an open sector the camera sees VIEW_FAR; a rock fades in between FADE_FROM and FADE_TO by the distance of its far
  // side, and over BIRTH seconds once loaded, so nothing ever meets the far plane or pops.
  var VIEW_FAR = 1100, FADE_FROM = 760, FADE_TO = 1040, BIRTH = 0.8;
  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function setFade(f, value) {
    if (Math.abs(value - f.shown) < 0.01 && !(value === 0 && f.shown !== 0) && !(value === 1 && f.shown !== 1)) return;
    f.shown = value;
    f.obj.visible = value > 0.01;
    var solid = value >= 0.995;
    f.obj.traverse(function (m) {
      if (!m.material) return;
      if (m.isSprite) { m.material.opacity = value; return; }
      if (!m.isMesh || m.name === "sector-stencil") return;
      m.material.transparent = !solid;
      m.material.opacity = solid ? 1 : value;
      m.material.depthWrite = solid;
    });
  }
  // The Feist rock, wing roots and shields share a subdivided icosphere.
  // Each four adjacent child faces encode one parent with the original UVs.
  // Reject any new export with different topology rather than guessing.
  function parentFaces(index) {
    if (!index || !index.length || index.length % 12) return null;
    var out = new Uint16Array(index.length / 4);
    for (var i=0,j=0; i<index.length; i+=12) {
      var ab=index[i+1], ca=index[i+2], bc=index[i+5];
      if (ab!==index[i+3] || ab!==index[i+9] || ca!==index[i+6] || ca!==index[i+11] ||
          bc!==index[i+7] || bc!==index[i+10]) return null;
      out[j++]=index[i]; out[j++]=index[i+4]; out[j++]=index[i+8];
    }
    return out;
  }

  function wreckDetail(holder, size, cache) {
    var parts=[];
    holder.traverse(function(m){
      var full=m.geometry;
      if (!m.isMesh || !full.index || full.index.count!==15360 ||
          full.attributes.position.count!==2562 || full.groups.length) return;
      if (!cache.has(full)) {
        var indices=parentFaces(parentFaces(full.index.array));
        cache.set(full,indices ? full.clone().setIndex(Array.from(indices)) : null);
      }
      var low=cache.get(full);
      if (low) parts.push({mesh:m,full:full,low:low});
    });
    if (!parts.length) return null;
    var distant=false;
    return function(distance){
      if (distant ? distance>=size*6 : distance<=size*8) return;
      distant=!distant;
      parts.forEach(function(p){p.mesh.geometry=distant?p.low:p.full;});
    };
  }

  function addFade(THREE, obj) {
    if (!live) return;
    var box = new THREE.Box3().setFromObject(obj);
    var f = { obj: obj, r: box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length() / 2, age: 0, shown: -1, at: null };
    live.fades.push(f);
    setFade(f, 0);
    return f;
  }
  function skyTexture(THREE, top, bottom) {
    var cv = root.document.createElement("canvas");
    cv.width = 4; cv.height = 256;
    var g = cv.getContext("2d");
    var grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top); grad.addColorStop(1, bottom);
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(cv);
  }

  // Wrecks contain one physically reachable salvage capsule each. Select
  // a free approach outside the wreck hull and other seeded obstacles.
  function planSalvage(info,plan,claimed) {
    var obstacles=plan.rocks.concat(plan.features,plan.lurkers||[]), result=[];
    plan.features.forEach(function(f,i){
      if(f.kind!=="wreck"&&f.kind!=="hulk")return;
      var id=String(info.seed>>>0)+":"+i;
      if(claimed[id]===true)return;
      var offset=f.size*.35+14;
      for(var axis of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
        var x=f.x+axis[0]*offset,y=f.y+axis[1]*offset,z=f.z+axis[2]*offset;
        if(obstacles.some(function(o){return Math.hypot(o.x-x,o.y-y,o.z-z)<o.size*.45+8;}))continue;
        if(result.some(function(o){return Math.hypot(o.x-x,o.y-y,o.z-z)<12;}))continue;
        result.push({id:id,x:x,y:y,z:z,quantity:f.kind==="hulk"?2:1,progress:0});
        break;
      }
    });
    return result;
  }
  function salvageStep(c,ship,dt) {
    var p=ship.position,v=ship.velocity;
    var distance=Math.hypot(c.x-p.x,c.y-p.y,c.z-p.z);
    var speed=v?Math.hypot(v.x,v.y,v.z):Infinity;
    if(distance>6||speed>4.5||!Number.isFinite(speed)||!Number.isFinite(dt)||dt<=0){
      c.progress=0;return false;
    }
    c.progress=Math.min(1.5,c.progress+Math.min(dt,.1));
    return c.progress>=1.5;
  }
  function buildSalvage(THREE,mine) {
    var session=root.BCMMiniSimSession;
    var claims=session?(session.sectorSalvage||(session.sectorSalvage={})):mine.salvageClaims||{};
    mine.salvageClaims=claims;
    mine.salvage=planSalvage(mine.info,mine.plan,claims);
    mine.salvage.forEach(function(c){
      var mesh=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.8,2.4),
        new THREE.MeshStandardMaterial({color:0x77e4d0,emissive:0x246e65,roughness:.45,metalness:.5}));
      mesh.userData.own=true;mesh.name="sector-salvage-capsule";mesh.position.set(c.x,c.y,c.z);
      mine.group.add(mesh);c.obj=mesh;
    });
  }
  function updateSalvage(dt,ship,D) {
    if(!live.salvage)return;
    live.salvage=live.salvage.filter(function(c){
      if(c.obj)c.obj.rotation.y+=dt*.8;
      var distance=Math.hypot(c.x-ship.position.x,c.y-ship.position.y,c.z-ship.position.z);
      var ready=salvageStep(c,ship,dt);
      if(distance<28&&!c.near){say("КАПСУЛА · ПОДОЙДИТЕ МЕДЛЕННО И УДЕРЖИВАЙТЕ ПОЗИЦИЮ");c.near=true;}
      if(distance>32)c.near=false;
      if(!ready||!D||typeof D.addToolkits!=="function")return true;
      if(live.salvageClaims[c.id]!==true){
        D.addToolkits(c.quantity,"wreck-salvage");
        live.salvageClaims[c.id]=true;
        say("ГРУЗ ПОДНЯТ · +"+c.quantity+" TOOLKIT");
      }
      if(c.obj){live.group.remove(c.obj);releaseSectorTree(c.obj,false);}
      return false;
    });
  }

  function clear() {
    onGround(false);
    if (!live) return;
    var scene = live.runtime && live.runtime.scene;
    if (live.site) dropGear(live.site);
    if (live.site && live.site.tale) live.site.tale.dispose();
    if (scene) {
      scene.remove(live.group);
      if (live.prev) { scene.background = live.prev.background; scene.fog = live.prev.fog; }
    }
    var cam = live.runtime && live.runtime.camera;
    if (cam && live.prev && live.prev.far && cam.far !== live.prev.far) { cam.far = live.prev.far; cam.updateProjectionMatrix(); }
    if (live.hitTimer != null) root.clearTimeout(live.hitTimer);
    live.hitBanner?.remove();
    var retiring=live;
    live=null;
    var seen=releaseSectorTree(retiring.group,false);
    if(retiring.wreckLevels)retiring.wreckLevels.forEach(function(low){if(low)low.dispose();});
    (retiring.glbSources||[]).forEach(function(source){releaseSectorTree(source,true,seen);});
    (retiring.debris||[]).forEach(disposeRockBurst);
    releaseOniAtlases(retiring);
    if(retiring.skyMap)retiring.skyMap.dispose();
    retiring.glbCache=null;retiring.glbSources=null;
  }

  function build(runtime, info) {
    clear();
    var THREE = runtime && runtime.THREE;
    if (!THREE || !runtime.scene || !info || info.maze) return null;
    var scene = runtime.scene;
    var plan = layout(info), shares = sharesSector(plan);
    // The room server names a rock by its place in the whole list.
    plan.rocks.forEach(function (r, i) { r.index = i; });
    var site = siteFor(info.planet);
    // Nothing floats in the way down to the pad.
    var clearOfSite = function (o) {
      var s = siteOffset(site, o), half = (o.size || 0) / 2;
      return s.up + half < 0 || s.up - half > SITE.reach || s.out - half > site.r * 1.5;
    };
    if (site) { plan.rocks = plan.rocks.filter(clearOfSite); plan.features = plan.features.filter(clearOfSite); }
    var group = new THREE.Group();
    group.name = "sector-space";
    group.userData.kind = info.kind;
    scene.add(group);
    var cam = runtime.camera;
    live = { group: group, info: info, plan: plan, rocks: [], bodies: [], pirates: [], bolts: [], fades: [], lurkers: [], runtime: runtime, shares: shares,
      prev: { background: scene.background, fog: scene.fog, far: cam ? cam.far : 0 }, hitCd: 0 };
    if (cam && cam.far < VIEW_FAR) { cam.far = VIEW_FAR; cam.updateProjectionMatrix(); }
    var P = info.palette || {};
    if (P.sky) scene.background = live.skyMap = skyTexture(THREE, P.sky[0], P.sky[1]);
    scene.fog = P.fog && P.fog[1] > 0 ? new THREE.Fog(P.nebula || "#000000", P.fog[0], P.fog[1]) : null;
    var light = new THREE.HemisphereLight(P.light || "#ffffff", P.nebula || "#202030", 0.75);
    group.add(light);
    var sun = new THREE.DirectionalLight(P.light || "#ffffff", 0.7);
    sun.position.set(300, 400, 200);
    group.add(sun);
    var mine = live;
    // The planet itself is drawn by sector-look.js; here it is solid (BUG-085).
    if (info.planet) mine.rocks.push({ kind: "planet", name: info.planet.name, x: info.planet.x, y: info.planet.y, z: info.planet.z, r: info.planet.r, obj: null, spin: 0 });
    if (site) { mine.site = site; buildSite(THREE, site, group); }
    // The ground of a tale (tale-ticket.js) or the yard of the School of magicians on Sirius.
    var told = site && info.planet.tale && root.BCMTales && root.BCMTales[info.planet.tale];
    if (told) site.tale = told.build(taleKit(THREE, site, info.planet, group, mine));
    else if (site) { buildSchoolYard(THREE, site, info.planet, group, mine, SCHOOL_YARD, "sector-school-yard"); buildRings(THREE, site, info.planet, group, mine); buildPlates(THREE, site, info.planet, group, mine); buildHerd(THREE, site, info.planet, group, mine); buildHall(THREE, site, info.planet, group, mine); }
    plan.rocks.forEach(function (r) {
      var slot = { x: r.x, y: r.y, z: r.z, r: r.size * 0.45, obj: null, spin: r.spin, size: r.size, tint: r.tint,
        breakable: rockBreaks(r), hits: 0, index: r.index };
      mine.rocks.push(slot);
      if (r.boulder) { buildBoulder(THREE, r, slot, group, mine); return; }
      var requested=r.stockModel||r.model;
      loadGlb(THREE, requested).then(function(src){
        if(live!==mine||slot.broken)return null;
        if(src)return src;
        return r.stockModel?loadGlb(THREE,r.model):null;
      }).then(function (src) {
        if (!src || live !== mine || slot.broken) return;
        var o = src.clone(true);
        fit(THREE, o, r.size);
        tinted(THREE, o, r.tint);
        o.position.set(r.x, r.y, r.z);
        o.rotation.set(r.rx, r.ry, r.rz);
        o.name = "sector-rock";
        o.userData.rockSize = r.size;
        o.userData.breakable = slot.breakable;
        group.add(o);
        slot.obj = o;
        addFade(THREE, o);
        dressRock(THREE, o, r);
      });
    });
    plan.features.forEach(function (f) {
      if (f.kind === "wreck" || f.kind === "hulk") {
        // A dark broken hull: a catalogue ship turned into a wreck (ship-wreck.js when present), else a rough block.
        var model = f.kind === "hulk" ? "ships/titan/rainbow_phi_v1_2/rainbow_phi.glb" : PIRATE_MODEL;
        var holder = new THREE.Group();
        holder.position.set(f.x, f.y, f.z);
        holder.rotation.set(f.rx || 0.3, f.ry || 0.8, 0.2);
        holder.name = "sector-" + f.kind;
        group.add(holder);
        var requested=f.libraryModel||model;
        loadGlb(THREE, requested).then(function(src){
          if(live!==mine) return null;
          if(src) return {src:src,requested:requested};
          return loadGlb(THREE,model).then(function(fallback){return fallback?{src:fallback,requested:model}:null;});
        }).then(function(loaded){
          if(!loaded||live!==mine)return;
          var o=loaded.src.clone(true);
          fit(THREE,o,f.size);
          if(f.libraryModel===loaded.requested){
            o.position.sub(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
            holder.userData.warpProp=loaded.requested;
          }
          tinted(THREE,o,f.libraryModel===loaded.requested?null:"#3a3634");
          holder.add(o);
          var fade=addFade(THREE,holder);
          if (loaded.requested===PIRATE_MODEL) {
            fade.wreckDetail=wreckDetail(holder,f.size,mine.wreckLevels||(mine.wreckLevels=new Map()));
          }
        });
        mine.rocks.push({ kind:f.kind, x: f.x, y: f.y, z: f.z, r: f.size * 0.35, obj: holder, spin: 0 });
        return;
      }
      var relay=f.kind==="navigation"&&f.relayModel;
      var featureSource=relay?loadGlb(THREE,relay).then(function(src){
        if(live!==mine)return null;
        var baked=null;
        try{if(src)baked=bakeAbandonedRelay(THREE,src);}catch(e){/* keep beacon */}
        if(baked)return {obj:baked,file:relay,baked:true};
        return loadGlb(THREE,f.model).then(function(fallback){return fallback?{obj:fallback,file:f.model}:null;});
      }):loadGlb(THREE,f.model).then(function(src){return src?{obj:src,file:f.model}:null;});
      featureSource.then(function (loaded) {
        if (!loaded) return;
        if(live!==mine){
          if(loaded.baked){loaded.obj.geometry.dispose();loaded.obj.material.dispose();}
          return;
        }
        var o = loaded.baked?loaded.obj:loaded.obj.clone(true);
        fit(THREE, o, f.size);
        if(!loaded.baked)tinted(THREE, o, null);
        if(f.kind==="navigation"){
          // No extra real-time lights: the beacon's emissive surfaces suffice.
          o.traverse(function(n){if(n.isLight)n.visible=false;});
          var centered=new THREE.Group();
          o.position.sub(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
          centered.add(o);o=centered;
          o.userData.warpProp=loaded.file;
          mine.rocks.push({kind:f.kind,x:f.x,y:f.y,z:f.z,r:f.size*.45,obj:o,spin:0});
        }
        o.position.set(f.x, f.y, f.z);
        o.name = "sector-" + f.kind;
        group.add(o);
        addFade(THREE, o);
      });
      if (f.kind === "giant") mine.rocks.push({ kind:f.kind, x: f.x, y: f.y, z: f.z, r: f.size * 0.45, obj: null, spin: 0 });
    });
    buildSalvage(THREE,mine);
    buildClouds(THREE, mine);
    applyAtmosphere(THREE,mine);
    buildLurkers(THREE, mine);
    // Pirates «Жанжак».
    for (var i = 0; i < plan.pirates; i += 1) {
      var pir = pirateStart(i);
      mine.pirates.push(pir);
      dressPirate(THREE, mine, pir);
    }
    return { kind: info.kind, rocks: plan.rocks.length, features: plan.features.length, pirates: plan.pirates };
  }

  function pirateStart(i) {
    var a = i * 2.1;
    return { x: Math.cos(a) * 340, y: 30 + i * 12, z: ARRIVAL.z - 300 + Math.sin(a) * 200, hp: 3, cd: 2 + i * 0.7, obj: null, phase: a };
  }
  function dressPirate(THREE, mine, p) {
    loadGlb(THREE, PIRATE_MODEL).then(function (src) {
      if (!src || live !== mine || p.hp <= 0 || p.obj) return;
      var o = src.clone(true);
      fit(THREE, o, 14);
      tinted(THREE, o, "#c8c0a8");
      o.name = "sector-pirate";
      mine.group.add(o);
      p.obj = o;
    });
  }
  function undressPirate(p) {
    if (p.obj) {live.group.remove(p.obj);releaseSectorTree(p.obj,false);p.obj=null;}
  }

  // ---- Hidden Tufa (IDEA-049) ----------------------------------------------------------------------------------
  /** A hidden Tufa of the plan before anybody woke it. Pure. */
  function lurkerStart(L) {
    return { x: L.x, y: L.y, z: L.z, size: L.size, state: "hidden", t: 0, hp: LURKER.hp, cd: 1.5, phase: Math.atan2(L.z - ARRIVAL.z, L.x - ARRIVAL.x) };
  }
  function buildLurkers(THREE, mine) {
    (mine.plan.lurkers || []).forEach(function (L) {
      var lk = lurkerStart(L);
      lk.plan = L;
      lk.tmp = new THREE.Object3D();
      // While hidden it is a rock: the ship bumps off it.
      lk.slot = { x: L.x, y: L.y, z: L.z, r: 0, obj: null, spin: 0, lurker: true };
      mine.rocks.push(lk.slot);
      mine.lurkers.push(lk);
      raiseLurker(THREE, mine, lk);
    });
  }
  function raiseLurker(THREE, mine, lk) {
    var L = lk.plan, holder = new THREE.Group();
    holder.name = "sector-lurker";
    mine.group.add(holder);
    lk.obj = holder;
    lk.parts = [];
    lk.morph = null;
    lk.ready = false;
    lk.slot.r = L.size * 0.45;
    hideLurker(lk);
    Promise.all([loadGlb(THREE, LURKER_ROCK), loadGlb(THREE, PIRATE_MODEL)]).then(function (res) {
      if (!res[0] || !res[1] || live !== mine || lk.hp <= 0 || lk.obj.parent !== mine.group || lk.obj !== holder) return;
      dressLurker(THREE, lk, res[0], res[1], L);
    });
  }
  /** Back to the rock it was. */
  function hideLurker(lk) {
    var L = lk.plan;
    lk.state = "hidden";
    lk.t = 0;
    lk.heading = lk.facing = null;
    lk.x = lk.slot.x = L.x; lk.y = lk.slot.y = L.y; lk.z = lk.slot.z = L.z;
    lk.obj.position.set(L.x, L.y, L.z);
    lk.obj.rotation.set(L.rx, L.ry, L.rz, "XYZ");
    poseLurker(lk, 0);
  }

  function dressLurker(THREE, lk, rockSrc, shipSrc, L) {
    var rockMesh = null;
    rockSrc.traverse(function (m) { if (m.isMesh && !rockMesh) rockMesh = m; });
    var dims = new THREE.Box3().setFromObject(rockSrc).getSize(new THREE.Vector3());
    var ship = shipSrc.clone(true);
    ship.scale.setScalar(L.size / (Math.max(dims.x, dims.y, dims.z) || 1));
    tinted(THREE, ship, null);
    ship.traverse(function (m) {
      if (!m.isMesh || !m.geometry) return;
      var name = m.name || "";
      if (/^rock_main/.test(name) && rockMesh) {
        var g = m.geometry.clone();
        var A = rockMesh.geometry.attributes.position.array, B = g.attributes.position.array;
        if (A.length === B.length) {
          // Hidden: the core wears the rock form's shape and the field's rock colour.
          lk.morph = { mesh: m, A: Float32Array.from(A), B: Float32Array.from(B), k: -1 };
          g.attributes.position.array.set(A);
          g.attributes.position.needsUpdate = true;
          g.computeVertexNormals();
          g.computeBoundingSphere();
        }
        m.geometry = g;
        m.material.dispose();
        m.material = rockMesh.material.clone();
        if (L.tint && m.material.color) m.material.color.lerp(new THREE.Color(L.tint), 0.75);
        m.userData.own = true;
        return;
      }
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      lk.parts.push({ mesh: m, name: name, c: m.geometry.boundingBox.getCenter(new THREE.Vector3()) });
      m.visible = false;
    });
    lk.obj.add(ship);
    lk.ready = true;
    addFade(THREE, lk.obj);
    poseLurker(lk, lk.state === "hidden" ? 0 : lk.t);
  }

  /** The Feist at t seconds of its unfolding: the rock flows into the core, the parts slide out of the rock. */
  function poseLurker(lk, t) {
    if (!lk.ready) return;
    var mk = ease(unfoldAt("rock_main", t));
    if (lk.morph && mk !== lk.morph.k) {
      var A = lk.morph.A, B = lk.morph.B, P = lk.morph.mesh.geometry.attributes.position;
      for (var i = 0; i < A.length; i += 1) P.array[i] = A[i] + (B[i] - A[i]) * mk;
      P.needsUpdate = true;
      lk.morph.mesh.geometry.computeVertexNormals();
      lk.morph.k = mk;
    }
    lk.parts.forEach(function (p) {
      var e = ease(unfoldAt(p.name, t));
      p.mesh.visible = e > 0.001;
      // From the rock's middle to its own place, growing as it goes (it scales about the model's origin).
      var sc = 0.25 + 0.75 * e;
      p.mesh.scale.setScalar(sc);
      p.mesh.position.set(p.c.x * (e - sc), p.c.y * (e - sc), p.c.z * (e - sc));
    });
  }

  function wakeLurker(lk) {
    if (lk.state !== "hidden") return;
    lk.state = "unfolding";
    lk.t = 0;
    say("КАМЕНЬ ОЖИЛ · ЗАСАДА TUFA");
  }

  /** One step of one Tufa: it sleeps, unfolds, then circles its prey and shoots; half of the shots hit. The room server
      flies the Tufa of a shared sector with this same function. */
  function lurkerStep(lk, dt, prey) {
    var d = prey ? Math.hypot(prey.x - lk.x, prey.y - lk.y, prey.z - lk.z) : Infinity;
    if (lk.state === "hidden") return lurkerWakes(d, false) ? { wake: true } : null;
    if (lk.state === "unfolding") {
      lk.t = Math.min(LURKER.unfold, lk.t + dt);
      if (lk.t >= LURKER.unfold) lk.state = "awake";
      return null;
    }
    if (!prey) return null;
    lk.phase += dt * 0.4;
    var k = Math.min(1, dt * 0.5);
    lk.x += (prey.x + Math.cos(lk.phase) * LURKER.orbit - lk.x) * k;
    lk.y += (prey.y + 15 - lk.y) * k;
    lk.z += (prey.z + Math.sin(lk.phase) * LURKER.orbit - lk.z) * k;
    lk.cd -= dt;
    if (lk.cd > 0 || d >= 260) return null;
    lk.cd = LURKER.fire + Math.random() * 0.6;
    return { fire: true, hit: Math.random() < 0.5 };
  }

  function updateLurkers(dt, THREE, ship, D, shared) {
    live.lurkers.forEach(function (lk) {
      if (lk.hp <= 0) return;
      const before={x:lk.x,y:lk.y,z:lk.z}, was = lk.state;
      var act = shared ? netLurkerGlide(lk, dt) : lurkerStep(lk, dt, ship.position);
      if (act && act.wake) wakeLurker(lk);
      if (was === "hidden") return;
      // During unfolding, turn toward the detected ship. Once airborne,
      // the hull follows the flight path and weapons may aim independently.
      if (was === "unfolding") {
        lk.tmp.position.copy(lk.obj.position);
        if (shared && lk.facing) lk.tmp.lookAt(lk.facing.x, lk.facing.y, lk.facing.z);
        else lk.tmp.lookAt(ship.position);
        lk.obj.quaternion.slerp(lk.tmp.quaternion, Math.min(1, dt * 0.9));
        poseLurker(lk, lk.t);
        return;
      }
      // Awake: it circles close to the ship and shoots.
      // Read the actual emergence attitude once: do not snap on the first flight frame.
      if(!lk.heading){
        const euler=new THREE.Euler().setFromQuaternion(lk.obj.quaternion,"YXZ");
        lk.heading={yaw:euler.y,pitch:euler.x};
      }
      lk.heading=pirateHeading(before,lk,lk.heading,dt);
      lk.obj.position.set(lk.x, lk.y, lk.z);
      if(lk.heading)lk.obj.rotation.set(lk.heading.pitch,lk.heading.yaw,0,"YXZ");
      lk.slot.x = lk.x; lk.slot.y = lk.y; lk.slot.z = lk.z;
      if (act && act.fire) {
        bolt(THREE, lk.obj.position.clone(), ship.position.clone(), 0xb6ff5a);
        if (act.hit) lurkerHurts(D);
      }
    });
  }
  function lurkerHurts(D) {
    if (!D) return;
    var impact = D.hit({ z: Math.random() < 0.5 ? -1 : 1, x: 0, power: 8 });
    reportHit("TUFA", impact, D);
  }
  function removeLurker(lk) {
    lk.hp = 0;
    if (lk.obj.parent) lk.obj.parent.remove(lk.obj);
    live.fades=live.fades.filter(function(f){return f.obj!==lk.obj;});
    releaseSectorTree(lk.obj,false);
    lk.slot.r = 0;
  }
  // Everyone who hit the Tufa gets a toolkit for it, as with the pirates.
  function lurkerDown(lk, mine, together) {
    removeLurker(lk);
    var D = root.BCMShipDamage;
    var kits = mine && D && D.addToolkits ? D.addToolkits(1, "tufa") : null;
    say((together ? "TUFA СБИТ ВМЕСТЕ" : mine ? "TUFA СБИТ" : "ДРУГ СБИЛ TUFA") + (kits != null ? " · +1 toolkit (в грузе " + kits + ")" : ""));
  }

  function shipInfo() {
    var D = root.BCMShipDamage;
    return D && D.shipInfo ? D.shipInfo() : {};
  }
  function hitNotice(attacker, impact, hull, kind, en) {
    var room = (en ? ["bow", "midship", "stern"] : ["нос", "центр", "корма"])[impact?.room];
    var side = /-high$/.test(impact?.plate) ? (en ? "top" : "верх") : (en ? "bottom" : "низ");
    var where = room ? " · " + room + ", " + side : "";
    var enter = kind === "touch" ? (en ? "Ship section" : "Разрез корабля") :
      (kind === "pad" ? "R3" : "U") + (en ? " hold" : " трюм");
    var fix = kind === "touch" ? "✚" : kind === "pad" ? "A" : "F";
    return attacker + (en ? " · Hull " : " · Корпус ") + Math.round(hull) + "%" + where +
      " · " + enter + " → " + fix + (en ? " repair" : " чинить");
  }
  function reportHit(attacker, impact, damage) {
    var text = hitNotice(attacker, impact, damage.effects().hull, root.BCMInputDevice?.kind, root.BCMDialogue?.language === "en");
    say(text);
    // The compact flight HUD can hide the entire status line.
    var host = root.document?.querySelector(".bcm-mini-sim");
    if (!host || !live) return;
    if (!live.hitBanner) {
      var note = live.hitBanner = root.document.createElement("div");
      note.setAttribute("role", "status");
      note.style.cssText = "position:absolute;z-index:16;top:12px;left:50%;transform:translateX(-50%);width:max-content;max-width:56%;padding:6px 10px;border:1px solid #f89b59;border-radius:8px;background:#201210ee;color:#ffdfac;font:600 14px/1.35 system-ui;text-align:center;pointer-events:none";
      host.appendChild(note);
    }
    var banner = live.hitBanner;
    banner.textContent = text;
    banner.hidden = false;
    if (live.hitTimer != null) root.clearTimeout(live.hitTimer);
    live.hitTimer = root.setTimeout(function () { banner.hidden = true; }, 4500);
  }
  function say(text) {
    // Held on the line by mini-sim.js (bcm:pilot-notice); written here too for a page without it.
    var status = root.document && root.document.querySelector(".bcm-mini-sim-status");
    if (status) status.textContent = text;
    if (typeof root.dispatchEvent === "function" && typeof root.CustomEvent === "function") {
      root.dispatchEvent(new root.CustomEvent("bcm:pilot-notice", { detail: { text: text, seconds: 2.5 } }));
    }
  }

  function bolt(THREE, from, to, color) {
    if (!live) return;
    var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.9 }));
    line.userData.own = true;
    live.group.add(line);
    live.bolts.push({ line: line, life: 0.2 });
  }

  // Continuous hull/rock contact: first entry along the actual movement segment, not an endpoint overlap.
  // Scalar broad phase avoids square roots for almost every distant rock; no Three.js dependency.
  function firstRockContact(from, to, rocks, hullRadius, velocity) {
    var mx = to.x - from.x, my = to.y - from.y, mz = to.z - from.z;
    var a = mx*mx + my*my + mz*mz, best = null;
    for (var i = 0; i < rocks.length; i++) {
      var r = rocks[i];
      if (r.broken || !(r.r > 0)) continue;
      var radius = r.r + hullRadius;
      var x = from.x-r.x, y = from.y-r.y, z = from.z-r.z;
      if (Math.abs(x) > radius + Math.abs(mx) || Math.abs(y) > radius + Math.abs(my) || Math.abs(z) > radius + Math.abs(mz)) continue;
      var c = x*x+y*y+z*z-radius*radius, b = x*mx+y*my+z*mz, time;
      if (c < 0) time = 0;
      else {
        if (a < 1e-12 || b >= 0) continue;
        var disc = b*b-a*c;
        if (disc < 0) continue;
        time = (-b-Math.sqrt(disc))/a;
        if (time < 0 || time > 1) continue;
      }
      if (best && time >= best.time) continue;
      var nx=x+mx*time, ny=y+my*time, nz=z+mz*time;
      var n=Math.hypot(nx,ny,nz);
      if (n < 1e-9) {
        nx=-(velocity ? velocity.x : mx); ny=-(velocity ? velocity.y : my); nz=-(velocity ? velocity.z : mz);
        n=Math.hypot(nx,ny,nz);
        if (n < 1e-9) { nx=1;ny=0;nz=0;n=1; }
      }
      nx/=n; ny/=n; nz/=n;
      best={time:time, rock:r, nx:nx, ny:ny, nz:nz,
        x:r.x+nx*(radius+0.001), y:r.y+ny*(radius+0.001), z:r.z+nz*(radius+0.001)};
    }
    return best;
  }

  // Only the inward normal component bounces; grazing contact retains tangential motion.
  function rockResponse(v, hit) {
    var inward = Math.min(0, v.x*hit.nx+v.y*hit.ny+v.z*hit.nz);
    return {x:v.x-1.3*inward*hit.nx, y:v.y-1.3*inward*hit.ny, z:v.z-1.3*inward*hit.nz, speed:-inward};
  }

  /* BUG-085: the landing ground of a story planet (info.planet.site = pad radius, m). It lies on the side the ship
     arrives from, under a column of light. Flying down the column the ship brakes by itself, so any device can land:
     no key, no exact speed. It stands level on the pad, and thrust lifts it off. Elsewhere the planet is hard rock. */
  var SITE = { reach: 90, touch: 3, slope: 0.5, soft: 9, stand: 3, leave: 4, level: 1.4 };
  // How high the landed ship's eye stands over the pad (BUG-108): see measureStand.
  function standOf(site) { return site.stand || SITE.stand; }
  function siteFor(planet) {
    if (!planet || !(planet.site > 0)) return null;
    var x = ARRIVAL.x - planet.x, y = ARRIVAL.y - planet.y, z = ARRIVAL.z - planet.z, n = Math.hypot(x, y, z);
    x /= n; y /= n; z /= n;
    return { nx: x, ny: y, nz: z, r: planet.site, x: planet.x + x * planet.r, y: planet.y + y * planet.r, z: planet.z + z * planet.r };
  }
  // Where a point is over the pad: up from the ground, and out from the middle of the column.
  function siteOffset(site, p) {
    var x = p.x - site.x, y = p.y - site.y, z = p.z - site.z;
    var up = x * site.nx + y * site.ny + z * site.nz;
    return { up: up, out: Math.hypot(x - site.nx * up, y - site.ny * up, z - site.nz * up) };
  }
  // The fastest descent allowed at this height over the pad, or Infinity outside the column.
  function siteDescent(site, p) {
    var o = siteOffset(site, p);
    if (o.out > site.r * 1.5 || o.up > SITE.reach || o.up < -site.r) return Infinity;
    return SITE.touch + Math.max(0, o.up - standOf(site)) * SITE.slope;
  }
  function brakeOverSite(site, ship) {
    var v = ship.velocity, limit = siteDescent(site, ship.position);
    if (!v || limit === Infinity) return;
    var over = -(v.x * site.nx + v.y * site.ny + v.z * site.nz) - limit;
    if (over > 0) { v.x += site.nx * over; v.y += site.ny * over; v.z += site.nz * over; }
  }
  // Matte ground, cheaper on a software renderer (sector-look.js, groundMaterial).
  function groundMaterial(THREE, options) {
    var look = root.BCMSectorLook;
    return look && look.groundMaterial && live && live.runtime ? look.groundMaterial(live.runtime, options) : new THREE.MeshStandardMaterial(options);
  }
  function buildSite(THREE, site, group) {
    var pad = new THREE.Group();
    pad.name = "sector-landing-site";
    pad.position.set(site.x, site.y, site.z);
    pad.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(site.nx, site.ny, site.nz));
    function part(geometry, material, x, y, z) {
      var m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.userData.own = true;
      pad.add(m);
      return m;
    }
    // Dark on purpose: two suns and two sky lights fall on it, a pale stone was plain white on the CI frame.
    var stone = groundMaterial(THREE, { color: "#5a5278", roughness: 0.9, fog: false });
    var lamp = new THREE.MeshBasicMaterial({ color: "#ffe08a", fog: false });
    // Sunk into the round ground, so its rim does not hang in the air.
    part(new THREE.CylinderGeometry(site.r, site.r * 1.06, 2.4, 36), stone, 0, -0.95, 0);
    part(new THREE.TorusGeometry(site.r * 0.62, 0.22, 6, 48), lamp, 0, 0.3, 0).rotation.x = Math.PI / 2;
    var post = new THREE.CylinderGeometry(0.12, 0.2, 1.6, 6), ball = new THREE.SphereGeometry(0.4, 10, 8);
    for (var i = 0; i < 8; i += 1) {
      var a = i / 8 * Math.PI * 2, x = Math.cos(a) * site.r * 0.93, z = Math.sin(a) * site.r * 0.93;
      part(post, stone, x, 0.9, z);
      part(ball, lamp, x, 1.9, z);
    }
    site.beam = part(new THREE.CylinderGeometry(site.r * 0.5, site.r * 0.35, SITE.reach, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffe08a", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }), 0, SITE.reach / 2, 0);   // no column of light over the pad: nobody is shown where to go (owner 30.12.2026)
    site.beam.name = "sector-landing-beam";
    group.add(pad);
  }
  /* BUG-085, TALE-008: the building site of the School of magicians round the pad. The owner: Sirius is a world of
     children and games, in places like Twinsun, with sky islands; so it is made of the Twinsun models of the repo.
     [model, bearing in degrees, metres from the middle of the pad along the ground, size, turn, height, solid].
     Bearing 0 is world up along the ground: a ship that came down the light looks there once it stands level. The way
     straight ahead has nothing solid in it, so a ship can lift off forwards. */
  var CRYSTAL = "twinsun_pack01/twinsun_pack01/assembled/crystal_rock_", T2 = "twinsun_pack02/", T3 = "twinsun_pack03/";
  var SCHOOL_YARD = [
    // Four crystal towers, one for each corner of the school; the ground between them is laid out and fenced.
    [CRYSTAL + "violet.glb", -27, 30, 11, 20, 0, 1], [CRYSTAL + "cyan.glb", 27, 30, 11, 0, 0, 1],
    [CRYSTAL + "amber.glb", -15, 45, 16, 10, 0, 1], [CRYSTAL + "green.glb", 15, 45, 16, 0, 0, 1],
    [T2 + "crystal_pedestal.glb", 0, 34, 5, 0, 0], [T2 + "rune_stone.glb", -9, 31, 4, 15, 0], [T2 + "rune_stone.glb", 9, 31, 4, -15, 0],
    [T3 + "wood_fence.glb", -14, 24, 4, -14, 0], [T3 + "wood_fence.glb", 14, 24, 4, 14, 0],
    [T3 + "wood_fence.glb", -24, 23, 4, -24, 0], [T3 + "wood_fence.glb", 24, 23, 4, 24, 0],
    [T3 + "lamp_post.glb", -7, 20, 4, 90, 0], [T3 + "lamp_post.glb", 7, 20, 4, -90, 0],
    // The children's games, on both sides.
    [T2 + "floor_button.glb", -52, 19, 2.4, 0, 0], [T2 + "floor_button.glb", -62, 21, 2.4, 0, 0], [T2 + "floor_button.glb", -57, 24, 2.4, 0, 0],
    [T3 + "fan_shell.glb", 55, 21, 3, 60, 0], [T3 + "orb_blue.glb", 64, 19, 2.6, 0, 0], [T3 + "bench_teal.glb", 72, 21, 2.8, 70, 0],
    [T2 + "treasure_chest.glb", -74, 21, 2.6, -70, 0], [T2 + "mushrooms_teal.glb", -90, 24, 6, 0, 0], [T2 + "mushrooms_violet.glb", 92, 24, 6, 40, 0],
    // Trees all round.
    [T3 + "tree_teal.glb", -44, 27, 8, 0, 0], [T3 + "tree_teal.glb", 45, 28, 8, 130, 0], [T3 + "tree_teal.glb", 118, 25, 7, 70, 0],
    [T3 + "tree_teal.glb", -122, 26, 8, 210, 0], [T3 + "tree_teal.glb", 160, 27, 7, 300, 0], [T3 + "tree_teal.glb", -165, 24, 6, 20, 0],
    // Sky islands; a tree stands on the big one.
    [T3 + "floating_grass_island.glb", -38, 40, 9, 0, 15], [T3 + "tree_teal.glb", -38, 40, 5, 50, 18.5],
    [T3 + "floating_grass_island.glb", 40, 44, 7, 80, 19]
  ];
  // Where a thing stands on the round ground: its foot, straight up from the planet, turned about that.
  function yardMatrix(THREE, site, planet, item) {
    var n = new THREE.Vector3(site.nx, site.ny, site.nz), ahead = new THREE.Vector3(0, 1, 0).addScaledVector(n, -site.ny).normalize();
    var dir = ahead.applyAxisAngle(n, -item[1] * Math.PI / 180), arc = item[2] / planet.r;
    var up = n.clone().multiplyScalar(Math.cos(arc)).addScaledVector(dir, Math.sin(arc));
    var back = n.multiplyScalar(-Math.sin(arc)).addScaledVector(dir, Math.cos(arc)).negate();
    var q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, back), up, back));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), item[4] * Math.PI / 180));
    var at = up.clone().multiplyScalar(planet.r - 0.15 + item[5]);
    return new THREE.Matrix4().compose(at.add(new THREE.Vector3(planet.x, planet.y, planet.z)), q, new THREE.Vector3(1, 1, 1));
  }
  /* What of a yard model stands in the way of a walking pilot (BUG-085): the box round the part of it between the knee
     and the head, in the model's own frame, so a tree is its trunk and a fence is a thin wall. top: how high a low thing
     is to stand on, Infinity for one too tall to jump on. null: nothing at that height. The buttons are stepped on, the
     bridge has its own bodies (bridgeBodies). The big crystals (solid) have their own round body. */
  var BODY = { low: 0.4, high: 1.7, jump: 1.75, step: 0.35, side: 0.5, free: /floor_button|wood_bridge/ };
  function footBody(p, k, item) {
    if (BODY.free.test(item[0])) return null;
    // The models stand 0.15 m deep in the ground (yardMatrix).
    var lift = item[5] - 0.15, low = (BODY.low - lift) / k, high = (BODY.high - lift) / k, top = -Infinity;
    var box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: 0 };
    function take(x, z) {
      box.x0 = Math.min(box.x0, x * k); box.x1 = Math.max(box.x1, x * k);
      box.z0 = Math.min(box.z0, z * k); box.z1 = Math.max(box.z1, z * k);
    }
    for (var i = 0; i < p.length; i += 9) {
      for (var j = 0; j < 3; j += 1) {
        var a = i + j * 3, b = i + (j + 1) % 3 * 3, ya = p[a + 1], yb = p[b + 1];
        top = Math.max(top, ya);
        if (ya >= low && ya <= high) take(p[a], p[a + 2]);
        // A long side may cross the whole height without a corner in it.
        [low, high].forEach(function (y) {
          if ((ya - y) * (yb - y) >= 0) return;
          var t = (y - ya) / (yb - ya);
          take(p[a] + (p[b] - p[a]) * t, p[a + 2] + (p[b + 2] - p[a + 2]) * t);
        });
      }
    }
    if (!(box.x1 >= box.x0)) return null;
    top = top * k + lift;
    box.top = top <= BODY.jump ? top : Infinity;
    return box;
  }
  /* The bridge to the school (BUG-085) is walked over: its two rails are walls, the floor between them is the top of its
     planks, read from the model along its middle line. deck: heights of the floor from one end (x0) to the other (x1). */
  var DECK = { cuts: 24, side: 0.3, ramp: 0.8, step: 0.3 };
  function bridgeBodies(p, k) {
    var deck = [], x0 = Infinity, x1 = -Infinity, i, j;
    for (i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); }
    for (j = 0; j <= DECK.cuts; j += 1) {
      // Not at the very ends: a cut on an edge would miss the plank.
      var x = x0 + (x1 - x0) * (0.01 + 0.98 * j / DECK.cuts), top = -Infinity;
      for (i = 0; i < p.length; i += 9) {
        var ax = p[i], az = p[i + 2], bx = p[i + 3], bz = p[i + 5], cx = p[i + 6], cz = p[i + 8];
        var area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-9) continue;
        var v = ((x - ax) * (cz - az) + (cx - ax) * az) / area, w = (-(bx - ax) * az - (x - ax) * (bz - az)) / area;
        if (v >= 0 && w >= 0 && v + w <= 1) top = Math.max(top, p[i + 1] + v * (p[i + 4] - p[i + 1]) + w * (p[i + 7] - p[i + 1]));
      }
      // Between two planks there is a slit: the floor goes on over it.
      deck.push(top > -Infinity ? top * k : j ? deck[j - 1] : 0);
    }
    var above = Math.max.apply(null, deck) + 0.1, walls = [-1, 1].map(function (sign) {
      var box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: Infinity, side: DECK.side };
      for (var n = 0; n < p.length; n += 3) {
        if (p[n + 1] * k < above || p[n + 2] * sign <= 0) continue;
        box.x0 = Math.min(box.x0, p[n] * k); box.x1 = Math.max(box.x1, p[n] * k);
        box.z0 = Math.min(box.z0, p[n + 2] * k); box.z1 = Math.max(box.z1, p[n + 2] * k);
      }
      return box;
    }).filter(function (box) { return box.x1 >= box.x0; });
    if (walls.length < 2) return walls;
    return walls.concat({ x0: x0 * k, x1: x1 * k, z0: walls[0].z1, z1: walls[1].z0, top: Math.max.apply(null, deck), deck: deck });
  }
  // How high over the ground the floor of a bridge is under a pilot at (x, z) of its frame; the ends slope to the ground.
  function deckHeight(THREE, b, x, z, planet) {
    var on = Math.max(b.x0, Math.min(b.x1, x)), t = (on - b.x0) / (b.x1 - b.x0) * (b.deck.length - 1), i = Math.min(b.deck.length - 2, Math.floor(t));
    var foot = new THREE.Vector3(on, b.deck[i] + (b.deck[i + 1] - b.deck[i]) * (t - i), z).applyMatrix4(b.place);
    return Math.max(0, foot.distanceTo(planet) - planet.r) * Math.max(0, 1 - Math.abs(x - on) / DECK.ramp);
  }
  // The whole yard is one mesh and one draw call: the models have vertex colours and no textures.
  function buildSchoolYard(THREE, site, planet, group, mine, items, name) {
    items.forEach(function (item) {
      if (!item[6]) return;
      var c = new THREE.Vector3(0, item[3] * 0.4, 0).applyMatrix4(yardMatrix(THREE, site, planet, item));
      mine.rocks.push({ kind: "school", name: "Школа магов", x: c.x, y: c.y, z: c.z, r: item[3] * 0.36, obj: null, spin: 0 });
    });
    return Promise.all(items.map(function (item) { return loadGlb(THREE, item[0]); })).then(function (sources) {
      if (live !== mine) return;
      var baked = Object.create(null), out = { position: [], normal: [], color: [] };
      items.forEach(function (item, i) {
        if (!sources[i]) return;
        var model = baked[item[0]] || (baked[item[0]] = bakeAbandonedRelay(THREE, sources[i]));
        if (!model) return;
        model.geometry.computeBoundingBox();
        var d = model.geometry.boundingBox.getSize(new THREE.Vector3()), k = item[3] / (Math.max(d.x, d.y, d.z) || 1);
        var place = yardMatrix(THREE, site, planet, item), p = model.geometry.attributes.position.array;
        var bodies = item[6] ? [] : /wood_bridge/.test(item[0]) ? bridgeBodies(p, k) : [footBody(p, k, item)];
        bodies.forEach(function (body) {
          if (body) { body.place = place.clone(); body.back = place.clone().invert(); body.model = item[0]; mine.bodies.push(body); }
        });
        var g = model.geometry.clone().applyMatrix4(place.scale(new THREE.Vector3(k, k, k)));
        Object.keys(out).forEach(function (name) {
          var from = g.attributes[name].array, to = out[name];
          for (var j = 0; j < from.length; j += 1) to.push(from[j]);
        });
      });
      Object.keys(baked).forEach(function (key) { if (baked[key]) { baked[key].geometry.dispose(); baked[key].material.dispose(); } });
      if (!out.position.length) return;
      var geo = new THREE.BufferGeometry();
      Object.keys(out).forEach(function (name) { geo.setAttribute(name, new THREE.Float32BufferAttribute(out[name], 3)); });
      geo.computeBoundingSphere();
      var yard = new THREE.Mesh(geo, groundMaterial(THREE, { vertexColors: true, roughness: 0.75, fog: false }));
      yard.name = name;
      yard.userData.own = true;
      group.add(yard);
    });
  }
  /* BUG-085, TALE-008: "children everywhere; through their own games they run the life of this world". Their first game:
     fly through the rings of light in turn, round the school and back to the pad. Only flying is needed, so it plays on
     every device. The next ring is bright. Landing sets the course out again. Each of the first laps adds a part to the
     school (the children help to build it), and the laps are kept on this device.
     [bearing in degrees, metres along the ground, height]: the first ring is straight ahead of a landed ship. */
  var RINGS = [[0, 48, 26], [12, 88, 32], [45, 108, 36], [80, 92, 36], [118, 66, 32], [165, 44, 30]];
  var RING = { r: 9, tube: 0.45, key: "bcm_sirius_rings_v1" };
  var SCHOOL_GROWTH = [
    // Lap 1: a garden and fires at the gate.
    [[T3 + "brazier_fire.glb", -11, 20, 3, 0, 0], [T3 + "brazier_fire.glb", 11, 20, 3, 0, 0], [T3 + "glowing_bud_plant.glb", -34, 24, 5, 0, 0],
      [T3 + "glowing_bud_plant.glb", 34, 24, 5, 90, 0], [T3 + "spiral_fern.glb", -40, 21, 4, 30, 0], [T3 + "spiral_fern.glb", 40, 21, 4, 210, 0]],
    // Lap 2: a bridge to the school and a blue coral on each side of it. Its posts stand in the ground, so that its ends
    // are low enough to walk up.
    [[T3 + "wood_bridge.glb", 0, 27, 7, 90, -0.55], [T3 + "coral_blue.glb", -10, 38, 6, 0, 0], [T3 + "coral_blue.glb", 10, 38, 6, 120, 0]],
    // Lap 3: the great crystal of the school, behind the four towers.
    [[CRYSTAL + "violet.glb", 0, 60, 22, 0, 0, 1]]
  ];
  function ringSave() {
    try {
      var v = JSON.parse(root.localStorage.getItem(RING.key)) || {};
      return { laps: Number.isFinite(v.laps) ? Math.max(0, Math.floor(v.laps)) : 0, best: Number.isFinite(v.best) && v.best > 0 ? v.best : 0 };
    } catch (_) { return { laps: 0, best: 0 }; }
  }
  function growSchool(THREE, site, planet, group, mine, from, to) {
    var items = [].concat.apply([], SCHOOL_GROWTH.slice(from, to));
    if (items.length) buildSchoolYard(THREE, site, planet, group, mine, items, "sector-school-growth");
  }
  function buildRings(THREE, site, planet, group, mine) {
    var save = ringSave(), geometry = new THREE.TorusGeometry(RING.r, RING.tube, 8, 40);
    var lit = new THREE.MeshBasicMaterial({ color: "#ffe08a", fog: false });
    var dim = new THREE.MeshBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0.35, depthWrite: false, fog: false });
    var at = RINGS.map(function (r) { return new THREE.Vector3().setFromMatrixPosition(yardMatrix(THREE, site, planet, [null, r[0], r[1], 0, 0, r[2]])); });
    var pad = new THREE.Vector3(site.x, site.y, site.z);
    var rings = at.map(function (p, i) {
      var m = new THREE.Mesh(geometry, dim);
      m.name = "sector-school-ring";
      m.userData.own = true;
      m.position.copy(p);
      // Turned along the way from the ring before to the ring after.
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), (at[i + 1] || pad).clone().sub(at[i - 1] || pad).normalize());
      m.visible = false;
      group.add(m);
      return m;
    });
    site.game = { rings: rings, lit: lit, dim: dim, next: -1, time: 0, laps: save.laps, best: save.best,
      grow: function (from, to) { growSchool(THREE, site, planet, group, mine, from, to); } };
    site.game.grow(0, save.laps);
  }
  // next: the ring to fly through now, or -1 when the course is not set out.
  function setRings(game, next) {
    game.next = next;
    game.rings.forEach(function (m, i) {
      m.visible = next >= 0 && i >= next;
      m.material = i === next ? game.lit : game.dim;
      m.scale.setScalar(1);
    });
  }
  function ringPassed(THREE, ring, from, to) {
    var n = new THREE.Vector3(0, 0, 1).applyQuaternion(ring.quaternion);
    var a = n.dot(new THREE.Vector3().subVectors(from, ring.position)), b = n.dot(new THREE.Vector3().subVectors(to, ring.position));
    if (a === b || a * b > 0) return false;
    return new THREE.Vector3().copy(from).lerp(to, a / (a - b)).distanceTo(ring.position) <= RING.r;
  }
  function updateRings(THREE, site, from, ship, dt) {
    var game = site.game;
    if (!game || game.next < 0 || site.landed) return;
    var en = root.BCMDialogue && root.BCMDialogue.language === "en";
    // The clock runs from the first ring.
    if (game.next > 0) game.time += dt;
    game.beat = (game.beat || 0) + dt;
    game.rings[game.next].scale.setScalar(1 + 0.05 * Math.sin(game.beat * 5));
    if (!from || !ringPassed(THREE, game.rings[game.next], from, ship.position)) return;
    if (game.next + 1 < game.rings.length) {
      if (!game.next) game.time = 0;
      setRings(game, game.next + 1);
      say((en ? "RING " : "КОЛЬЦО ") + game.next + "/" + game.rings.length);
      return;
    }
    setRings(game, -1);
    var time = Math.round(game.time * 10) / 10, record = !game.best || time < game.best;
    if (record) game.best = time;
    game.laps += 1;
    try { root.localStorage.setItem(RING.key, JSON.stringify({ laps: game.laps, best: game.best })); } catch (_) {}
    say(en ? "LAP DONE · " + time + " s" + (record ? " · BEST" : " · BEST " + game.best + " s")
      : "КРУГ ПРОЙДЕН · " + time + " с" + (record ? " · ЛУЧШИЙ" : " · ЛУЧШИЙ " + game.best + " с"));
    if (game.laps > SCHOOL_GROWTH.length) return;
    game.grow(game.laps - 1, game.laps);
    if (root.BCMDialogue && root.BCMDialogue.transit) {
      root.BCMDialogue.transit(en ? "CHILDREN OF SIRIUS" : "ДЕТИ СИРИУСА", (en
        ? ["You did it! We planted a garden and lit the fires at the gate.", "Again! Now there is a bridge to the school.", "Three laps! The great crystal of the school stands."]
        : ["Получилось! Мы посадили сад и зажгли огни у входа.", "Ещё раз! Теперь к школе ведёт мост.", "Три круга! Большой кристалл школы стоит."])[game.laps - 1]);
    }
  }
  /* BUG-085, TALE-008: a game for the pilot on foot, on the children's three buttons beside the pad. One of them shines:
     step on it and another one lights. Only walking is needed. The clock runs from the first step; the first game won
     brings lanterns to the playground. The best time is kept on this device. */
  var PLATES = { at: [[-52, 19], [-62, 21], [-57, 24]], r: 1.6, steps: 9, rest: 4, idle: 30, key: "bcm_sirius_plates_v1" };
  var PLATE_PRIZE = [[T3 + "orb_blue.glb", -46, 22, 2, 0, 2.2], [T3 + "orb_blue.glb", -68, 23, 2, 0, 2.2], [T3 + "glowing_bud_plant.glb", -57, 28, 5, 0, 0]];
  // A one-sided sign at the fork, facing the landing pad. The path stays open.
  function plateSign(THREE, site, planet, group) {
    var canvas = root.document?.createElement?.("canvas");
    if (!canvas) return;
    canvas.width = canvas.height = 256;
    var g = canvas.getContext("2d");
    if (!g) return;
    g.fillStyle = "#69473d";
    g.fillRect(122, 78, 16, 178);
    g.fillStyle = "#ffdf79";
    g.beginPath();
    g.moveTo(0, 46); g.lineTo(47, 4); g.lineTo(253, 4);
    g.lineTo(253, 88); g.lineTo(47, 88); g.closePath(); g.fill();
    g.fillStyle = "#142139";
    g.fillRect(48, 11, 198, 70);
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = "bold 38px sans-serif";
    g.fillStyle = "#ffedab";
    g.fillText(root.BCMDialogue?.language === "en" ? "LIGHTS" : "ОГОНЬКИ", 147, 48, 184);
    var map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    var sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({ map: map, alphaTest: 0.5, fog: false }));
    sign.visible = false;
    sign.name = "sector-school-plate-sign";
    sign.userData.own = true;
    sign.material.addEventListener("dispose", function () { map.dispose(); });
    yardMatrix(THREE, site, planet, [null, -16, 17, 0, 24, 1.28]).decompose(sign.position, sign.quaternion, sign.scale);
    group.add(sign);
    return sign;
  }
  function buildPlates(THREE, site, planet, group, mine) {
    var save = { wins: 0, best: 0 };
    try {
      var v = JSON.parse(root.localStorage.getItem(PLATES.key)) || {};
      if (v.wins > 0 && Number.isFinite(v.wins)) save.wins = Math.floor(v.wins);
      if (v.best > 0 && Number.isFinite(v.best)) save.best = v.best;
    } catch (_) {}
    var hoop = new THREE.TorusGeometry(PLATES.r, 0.09, 6, 32), shaft = new THREE.CylinderGeometry(PLATES.r, PLATES.r, 5, 24, 1, true);
    var lit = new THREE.MeshBasicMaterial({ color: "#ffe08a", fog: false });
    var dim = new THREE.MeshBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0.4, depthWrite: false, fog: false });
    var glow = new THREE.MeshBasicMaterial({ color: "#ffe08a", transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false });
    var game = { hoops: [], ways: [], lit: lit, dim: dim, next: -1, step: 0, time: 0, rest: 0, idle: 0, wins: save.wins, best: save.best,
      prize: function () { buildSchoolYard(THREE, site, planet, group, mine, PLATE_PRIZE, "sector-school-lanterns"); } };
    PLATES.at.forEach(function (p) {
      var stand = new THREE.Group(), ring = new THREE.Mesh(hoop, dim), light = new THREE.Mesh(shaft, glow);
      stand.name = "sector-school-plate";
      yardMatrix(THREE, site, planet, [null, p[0], p[1], 0, 0, 0.35]).decompose(stand.position, stand.quaternion, stand.scale);
      ring.rotation.x = Math.PI / 2;
      light.position.y = 2.5;
      ring.userData.own = light.userData.own = true;
      stand.add(ring, light);
      stand.visible = false;
      group.add(stand);
      game.hoops.push(stand);
      game.ways.push(new THREE.Vector3(stand.position.x - planet.x, stand.position.y - planet.y, stand.position.z - planet.z).normalize());
    });
    game.sign = plateSign(THREE, site, planet, group);
    site.plates = game;
    if (game.wins) game.prize();
  }
  // next: the button that shines, -1 when none does; shown: the three circles are on the ground.
  function setPlates(game, next, shown) {
    game.next = next;
    if (game.sign) game.sign.visible = shown && !game.step;
    game.hoops.forEach(function (h, i) {
      h.visible = shown;
      h.children[0].material = i === next ? game.lit : game.dim;
      h.children[1].visible = i === next;
    });
  }
  function startPlates(game) {
    game.step = game.time = game.rest = game.idle = 0;
    setPlates(game, 0, true);
  }
  // In the tangent plane of the yard, straight ahead is zero, right is positive.
  function plateGuide() {
    var site = live && live.site, feet = site && site.feet, game = site && site.plates;
    if (!feet || feet.hall || !game) return null;
    if (game.next < 0) return game.step === PLATES.steps && game.rest > 0
      ? { step: game.step, total: PLATES.steps, seconds: game.time.toFixed(1), finished: true, kit: !!game.kit } : null;
    var way = game.ways[game.next];
    var distance = Math.acos(Math.max(-1, Math.min(1, feet.n.dot(way)))) * live.info.planet.r;
    if (!game.step && distance > 12) return null;
    var right = feet.face.clone().cross(feet.n);
    return { step: game.step, total: PLATES.steps, metres: Math.round(distance),
      angle: Math.atan2(way.dot(right), way.dot(feet.face)) };
  }
  function updatePlates(site, planet, dt) {
    var game = site.plates, feet = site.feet;
    if (!game) return;
    if (game.next < 0) {
      game.rest -= dt;
      if (game.rest <= 0) startPlates(game);
      return;
    }
    if (game.step) {
      game.time += dt;
      game.idle += dt;
      // Walked away in the middle of a game: it is set out again.
      if (game.idle > PLATES.idle) { startPlates(game); return; }
    }
    if (feet.high > 0.3 || Math.acos(Math.min(1, feet.n.dot(game.ways[game.next]))) * planet.r > PLATES.r) return;
    var en = root.BCMDialogue && root.BCMDialogue.language === "en";
    game.step += 1;
    game.idle = 0;
    if (game.step < PLATES.steps) {
      setPlates(game, (game.next + (Math.random() < 0.5 ? 1 : 2)) % PLATES.at.length, true);
      say((en ? "LIGHT " : "ОГОНЁК ") + game.step + "/" + PLATES.steps);
      return;
    }
    setPlates(game, -1, true);
    game.rest = PLATES.rest;
    var time = Math.round(game.time * 10) / 10, record = !game.best || time < game.best;
    if (record) game.best = time;
    game.wins += 1;
    try { root.localStorage.setItem(PLATES.key, JSON.stringify({ wins: game.wins, best: game.best })); } catch (_) {}
    say(en ? "ALL LIGHTS CAUGHT · " + time + " s" + (record ? " · BEST" : " · BEST " + game.best + " s")
      : "ВСЕ ОГОНЬКИ ПОЙМАНЫ · " + time + " с" + (record ? " · ЛУЧШИЙ" : " · ЛУЧШИЙ " + game.best + " с"));
    game.kit = false;
    if (game.wins === 1 && root.BCMShipDamage?.addToolkits) {
      root.BCMShipDamage.addToolkits(1, "sirius-plates");
      game.kit = true;
    }
    if (game.wins > 1) return;
    game.prize();
    if (root.BCMDialogue && root.BCMDialogue.transit) {
      root.BCMDialogue.transit(en ? "CHILDREN OF SIRIUS" : "ДЕТИ СИРИУСА", en ? "You are quick! We hung lanterns over the playground for you." : "Вот это скорость! Мы повесили для тебя фонари над площадкой.");
    }
  }
  // What a tale needs of this place: the round ground, solid things, the pilot's feet, words of the status line, a gift.
  /* A slow computer gets a softer picture by itself, by the clock: two slow seconds running, a step down to a half of the sharpness; four smooth ones, a step back,
     twice at most. A long gap is a pause and is not counted. */
  function smoother(sharp) {
    var S = { from: 0, seen: 0, frames: 0, bad: 0, good: 0, back: 2, k: 1 };
    return function (now) {
      if (!now) return S.k; if (!S.from || now - S.seen > 700) { S.from = S.seen = now; S.frames = 0; return S.k; } S.seen = now; S.frames += 1; var span = now - S.from; if (span < 1000) return S.k; var fps = S.frames * 1000 / span; S.from = now; S.frames = 0;
      if (fps < 27) { S.good = 0; S.bad += 1; if (S.bad > 1 && S.k > 0.5) { S.k = Math.max(0.5, S.k - (fps < 15 ? 0.25 : 0.12)); sharp(S.k); } }
      else { S.bad = 0; S.good = fps > 48 ? S.good + 1 : 0; if (S.good > 3 && S.k < 1 && S.back > 0) { S.good = 0; S.back -= 1; S.k = Math.min(1, S.k + 0.25); sharp(S.k); } } return S.k;
    };
  }
  function taleKit(THREE, site, planet, group, mine) {
    var calm = false;
    try { calm = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (_) {}
    var drawer = mine.runtime && mine.runtime.renderer, full = 0, given = -1;
    function soften(share) { if (!drawer || !drawer.getPixelRatio) return; var now = drawer.getPixelRatio(); if (now !== given) full = now; given = full * share; if (given !== now) drawer.setPixelRatio(given); }
    return { smooth: smoother(soften), THREE: THREE, site: site, planet: planet, group: group, calm: calm,
      // A softer picture for a slow computer: a share of the usual sharpness, 1 gives it back.
      sharp: soften, random: Math.random, say: say,
      en: function () { return !!(root.BCMDialogue && root.BCMDialogue.language === "en"); },
      matrix: function (item) { return yardMatrix(THREE, site, planet, item); },
      material: function (options) { return groundMaterial(THREE, options); },
      body: function (b, place) { b.place = place.clone(); b.back = place.clone().invert(); mine.bodies.push(b); },
      feet: function (way, look) { putFeet(site, planet, way, look); }, load: function (rel) { return live === mine ? loadGlb(THREE, rel) : Promise.resolve(null); },
      reward: function () { var D = root.BCMShipDamage; if (D && D.addToolkits) D.addToolkits(2, "tale"); say(root.BCMDialogue && root.BCMDialogue.language === "en" ? "THE TALE IS TOLD · +2 TOOLKITS" : "СКАЗКА РАССКАЗАНА · +2 TOOLKITS"); } };
  }
  /* TALE-008, the phase "help the children": their little lights ran away round the yard and are shy of steps. A light
     flies straight away from the pilot, so he goes round behind it and drives it home, into the violet circle by the chest.
     Only walking is needed and nothing can be lost: a light is slower than the pilot, keeps between the pad and the edge of
     the yard, and stops when it is left alone. from: where the lights hide, home: the circle; bearing and metres from the
     pad. shy: metres at which a light takes fright. speed: one for each light, the pilot walks at 6. */
  var HERD = { from: [[105, 34], [150, 38], [-125, 36]], home: [-74, 26], r: 3, shy: 7, speed: [3.4, 4, 4.6], inner: 16, outer: 46, call: 13, rest: 20, key: "bcm_sirius_herd_v1" };
  var HERD_PRIZE = [[T3 + "lamp_post.glb", -84, 31, 4, 90, 0], [T3 + "lamp_post.glb", -64, 31, 4, -90, 0], [T3 + "spiral_fern.glb", -74, 33, 4, 60, 0],
    [T3 + "floating_grass_island.glb", -100, 40, 7, 20, 15], [T3 + "orb_blue.glb", -100, 40, 2.6, 0, 18]];
  function buildHerd(THREE, site, planet, group, mine) {
    var wins = 0;
    try { var v = JSON.parse(root.localStorage.getItem(HERD.key)); if (v && v.wins > 0 && Number.isFinite(v.wins)) wins = Math.floor(v.wins); } catch (_) {}
    function way(p) { return new THREE.Vector3().setFromMatrixPosition(yardMatrix(THREE, site, planet, [null, p[0], p[1], 0, 0, 0])).sub(planet).normalize(); }
    var core = new THREE.IcosahedronGeometry(0.32, 1), halo = new THREE.IcosahedronGeometry(0.62, 1), post = new THREE.CylinderGeometry(0.07, 0.07, 9, 6, 1, true);
    var bright = new THREE.MeshBasicMaterial({ color: "#ffd0f4", fog: false });
    var soft = new THREE.MeshBasicMaterial({ color: "#ff8ae0", transparent: true, opacity: 0.3, depthWrite: false, fog: false });
    var home = new THREE.Group(), hoop = new THREE.Mesh(new THREE.TorusGeometry(HERD.r, 0.12, 6, 40), new THREE.MeshBasicMaterial({ color: "#d79bff", fog: false }));
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(HERD.r, HERD.r, 6, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: "#d79bff", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    home.name = "sector-school-herd-home";
    yardMatrix(THREE, site, planet, [null, HERD.home[0], HERD.home[1], 0, 0, 0.35]).decompose(home.position, home.quaternion, home.scale);
    hoop.rotation.x = Math.PI / 2;
    shaft.position.y = 3;
    hoop.userData.own = shaft.userData.own = true;
    home.add(hoop, shaft);
    home.visible = false;
    group.add(home);
    var game = { home: home, goal: way(HERD.home), wins: wins, got: 0, rest: 0, time: 0, called: false,
      lights: HERD.from.map(function (p, i) {
        var light = new THREE.Group(), ball = new THREE.Mesh(core, bright), air = new THREE.Mesh(halo, soft), thread = new THREE.Mesh(post, soft);
        light.name = "sector-school-herd-light";
        ball.userData.own = air.userData.own = thread.userData.own = true;
        thread.position.y = 5;
        light.add(ball, air, thread);
        light.visible = false;
        group.add(light);
        return { mesh: light, start: way(p), n: way(p), v: new THREE.Vector3(), speed: HERD.speed[i], home: false };
      }),
      prize: function () { buildSchoolYard(THREE, site, planet, group, mine, HERD_PRIZE, "sector-school-thanks"); } };
    site.herd = game;
    if (game.wins) game.prize();
  }
  // A frightened light runs away from the pilot. Point at the corral while
  // driving, not at the light itself. Once safe, find the next stray.
  function yardGuide() {
    var plate = plateGuide();
    if (plate && plate.step) return plate;
    var site = live && live.site, feet = site && site.feet, game = site && site.herd;
    if (!feet || feet.hall || !game || !game.called) return plate;
    var total = game.lights.length;
    if (game.got === total) return game.rest > HERD.rest - 5
      ? { step: total, total: total, herd: "home", finished: true, kit: !!game.kit } : plate;
    var closest = null, dot = -Infinity;
    for (var light of game.lights) {
      if (light.home) continue;
      var d = feet.n.dot(light.n);
      if (d > dot) { dot = d; closest = light.n; }
    }
    if (!closest) return plate;
    var radius = live.info.planet.r;
    var driving = dot >= Math.cos(HERD.call / radius);
    if (!driving && (!game.got || plate)) return plate;
    var target = driving ? game.goal : closest;
    var metres = Math.acos(Math.max(-1, Math.min(1, feet.n.dot(target)))) * radius;
    var right = feet.face.clone().cross(feet.n);
    return { herd: driving ? "circle" : "stray", step: game.got, total: total,
      metres: Math.round(metres), angle: Math.atan2(target.dot(right), target.dot(feet.face)) };
  }
  function showHerd(game, shown) {
    game.home.visible = shown;
    game.lights.forEach(function (l) { l.mesh.visible = shown; });
  }
  function startHerd(game) {
    game.got = game.rest = 0;
    game.lights.forEach(function (l) { l.n.copy(l.start); l.v.set(0, 0, 0); l.home = false; });
  }
  function updateHerd(THREE, site, planet, dt) {
    var game = site.herd, feet = site.feet;
    if (!game) return;
    var pad = new THREE.Vector3(site.nx, site.ny, site.nz), up = new THREE.Vector3(0, 1, 0), inner = HERD.inner / planet.r, outer = HERD.outer / planet.r;
    function apart(a, b) { return Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) * planet.r; }
    if (!game.home.visible) showHerd(game, true);
    game.time += dt;
    if (game.rest > 0 && (game.rest -= dt) <= 0) startHerd(game);
    game.lights.forEach(function (l, i) {
      var high = 1.1 + 0.18 * Math.sin(game.time * 3 + i * 2);
      if (l.home) {
        // At home the lights dance in a ring over the circle.
        l.n.copy(game.goal).addScaledVector(flatten(new THREE.Vector3(Math.cos(game.time + i * 2.1), Math.sin(game.time + i * 2.1), 0.3), game.goal), 1.5 / planet.r).normalize();
        high += 1.2;
      } else {
        var near = apart(l.n, feet.n), go = new THREE.Vector3();
        if (near < HERD.shy) {
          if (!game.called) callHerd(game);
          // Right under the pilot there is no way away: it goes where he looks.
          go.copy(near > 0.05 ? l.n : feet.face).addScaledVector(feet.n, near > 0.05 ? -l.n.dot(feet.n) : 0);
          flatten(go, l.n).multiplyScalar(l.speed * Math.min(1, 2 * (1 - near / HERD.shy)));
        } else if (!game.called && near < HERD.call) callHerd(game);
        l.v.lerp(go, 1 - Math.exp(-6 * dt));
        l.n.addScaledVector(l.v, dt / planet.r).normalize();
        // It slides along the pad and along the edge of the yard.
        var c = Math.min(1, l.n.dot(pad)), arc = Math.acos(c), held = Math.max(inner, Math.min(outer, arc));
        if (held !== arc) l.n.addScaledVector(pad, -c).normalize().multiplyScalar(Math.sin(held)).addScaledVector(pad, Math.cos(held));
        keepLevel(l.v, l.n);
        if (apart(l.n, game.goal) <= HERD.r) {
          l.home = true;
          game.got += 1;
          if (game.got < game.lights.length) say((root.BCMDialogue && root.BCMDialogue.language === "en" ? "THE LIGHT IS HOME " : "ОГОНЁК ДОМА ") + game.got + "/" + game.lights.length);
          else winHerd(game);
        }
      }
      l.mesh.position.set(planet.x, planet.y, planet.z).addScaledVector(l.n, planet.r + high);
      l.mesh.quaternion.setFromUnitVectors(up, l.n);
      l.mesh.children[2].visible = !l.home;
    });
  }
  function childrenSay(ru, en) {
    var D = root.BCMDialogue, e = D && D.language === "en";
    if (D && D.transit) D.transit(e ? "CHILDREN OF SIRIUS" : "ДЕТИ СИРИУСА", e ? en : ru);
  }
  function callHerd(game) {
    game.called = true;
    if (game.wins) return;
    childrenSay("Помоги! Наши огоньки разбежались, они боятся шагов. Зайди огоньку за спину и гони его в лиловый круг у сундука.",
      "Help us! Our little lights ran away, they are shy of steps. Go round behind a light and drive it into the violet circle by the chest.");
  }
  function winHerd(game) {
    var en = root.BCMDialogue && root.BCMDialogue.language === "en";
    game.wins += 1;
    game.rest = HERD.rest;
    try { root.localStorage.setItem(HERD.key, JSON.stringify({ wins: game.wins })); } catch (_) {}
    say(en ? "ALL THE LIGHTS ARE HOME" : "ВСЕ ОГОНЬКИ ДОМА");
    game.kit = false;
    if (game.wins > 1) return;
    if (root.BCMShipDamage?.addToolkits) {
      game.kit = root.BCMShipDamage.addToolkits(1, "sirius-herd") > 0;
    }
    game.prize();
    childrenSay("Все дома! Спасибо! Теперь у сундука светло, а рядом в небе наш новый остров.", "All home! Thank you! Now it is light by the chest, and our new island floats near it.");
    // The world of Sirius comes into its phase of help (planet-phases.js): the map says so.
    if (root.BCMPlanetPhases) root.BCMPlanetPhases.signal("sirius", "help-children", "herd-1");
  }
  /* TALE-008, the first lesson in the School of magicians. The owner's tale: a guide makes wardrobes and keys appear, then
     the room dissolves. An arch behind the pedestal leads into the room, which stands out of sight on the same round
     ground, so the pilot walks there as in the yard. Every wardrobe carries a sign. The light in the middle turns into a
     key with one of these signs, and the signs on the wardrobes go out: the pilot has to remember where it was. A wrong
     wardrobe takes the key back and shows the signs again. Only walking is needed.
     at: the arch and the room, bearing and metres from the pad; the rest is measured from the middle of the room. */
  var HALL = { door: [0, 40], at: [180, 140], wall: 10.5, reach: 7.7, start: 3.4, exit: 6.3, stand: 6.7, box: 8.8, near: 1.4, grab: 1.1, need: 4, melt: 2.6,
    boxes: [-125, -75, -25, 25, 75, 125], colors: ["#ff7a6b", "#ffd45e", "#7be08a", "#6fc8ff", "#c79bff", "#ffffff"], key: "bcm_sirius_lesson_v1" };
  /* The second lesson, in the same room: the light flies from wardrobe to wardrobe, and the pilot walks round them in the
     same order. Three rounds, each one wardrobe longer; a mistake shows the same way again. The signs stay on, so the way
     can be kept as a row of signs. start: before the first flight, fly and stay: seconds for each wardrobe. */
  var TOUR = { rounds: [3, 4, 5], start: 0.5, fly: 0.9, stay: 0.7 };
  /* The third lesson, in the same room: the wardrobes are friends. Walk up to one and its door turns over, open or shut, and
     so do the doors of its neighbours in the row; the exit parts the first from the last. All six have to stand open.
     Nothing is lost by a wrong step. rounds: how many wardrobes the shortest way needs (six in a row always have exactly
     one such set); rest: seconds to look at the open doors before the next round. */
  var ECHO = { rounds: [2, 3, 4], rest: 1.6 };
  // What the children set up by the arch after each of the lessons.
  var HALL_PRIZE = [
    { name: "sector-school-lamps", items: [[T3 + "orb_blue.glb", -8, 41, 2, 0, 2.2], [T3 + "orb_blue.glb", 8, 41, 2, 0, 2.2]] },
    { name: "sector-school-buds", items: [[T3 + "glowing_bud_plant.glb", -20, 37, 5, 0, 0], [T3 + "glowing_bud_plant.glb", 20, 37, 5, 90, 0]] },
    { name: "sector-school-island", items: [[T3 + "floating_grass_island.glb", 0, 52, 8, 40, 14], [T3 + "tree_teal.glb", 0, 52, 5, 110, 17.1]] }
  ];
  // A direction from the middle of the planet: bearing a in degrees and d metres from the middle of the room.
  function hallWay(THREE, hall, planet, a, d) {
    var arc = d / planet.r, b = a * Math.PI / 180;
    return new THREE.Vector3(Math.sin(b) * Math.sin(arc), Math.cos(arc), -Math.cos(b) * Math.sin(arc)).applyQuaternion(hall.q);
  }
  // Circle, triangle, square, star, cross, ring: told apart by shape, not only by colour.
  function signShape(THREE, i) {
    if (i === 0) return new THREE.CircleGeometry(0.42, 24);
    if (i === 1) return new THREE.CircleGeometry(0.5, 3, Math.PI / 2);
    if (i === 2) return new THREE.PlaneGeometry(0.72, 0.72);
    if (i === 5) return new THREE.RingGeometry(0.26, 0.45, 24);
    var shape = new THREE.Shape(), points = [], n;
    if (i === 3) for (n = 0; n < 10; n += 1) points.push([Math.sin(n * Math.PI / 5) * (n % 2 ? 0.22 : 0.52), Math.cos(n * Math.PI / 5) * (n % 2 ? 0.22 : 0.52)]);
    else points = [[-0.15, 0.48], [0.15, 0.48], [0.15, 0.15], [0.48, 0.15], [0.48, -0.15], [0.15, -0.15], [0.15, -0.48], [-0.15, -0.48], [-0.15, -0.15], [-0.48, -0.15], [-0.48, 0.15], [-0.15, 0.15]];
    points.forEach(function (p, k) { if (k) shape.lineTo(p[0], p[1]); else shape.moveTo(p[0], p[1]); });
    return new THREE.ShapeGeometry(shape);
  }
  // One colour for each triangle: a tiled floor and a painted wall in one mesh without a texture.
  function paintFaces(THREE, geometry, colorAt) {
    var g = geometry.toNonIndexed(), p = g.attributes.position, colors = [], c = new THREE.Color(), m = new THREE.Vector3(), v = new THREE.Vector3();
    geometry.dispose();
    for (var i = 0; i < p.count; i += 3) {
      m.set(0, 0, 0);
      for (var j = 0; j < 3; j += 1) m.add(v.fromBufferAttribute(p, i + j));
      colorAt(c, m.multiplyScalar(1 / 3), i / 3);
      for (j = 0; j < 3; j += 1) colors.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  }
  function savedSchoolCount() {
    var done = 0;
    try { var v = JSON.parse(root.localStorage.getItem(HALL.key)) || {}; if (v.done > 0 && Number.isFinite(v.done)) done = Math.floor(v.done); } catch (_) {}
    return done;
  }
  function buildHall(THREE, site, planet, group, mine) {
    var done = savedSchoolCount();
    function own(mesh) { mesh.userData.own = true; return mesh; }
    var q = new THREE.Quaternion(), skip = new THREE.Vector3(), one = new THREE.Vector3();
    yardMatrix(THREE, site, planet, [null, HALL.at[0], HALL.at[1], 0, 0, 0]).decompose(skip, q, one);
    // The arch in the yard.
    var arch = new THREE.Group(), violet = new THREE.MeshBasicMaterial({ color: "#d9b8ff", fog: false });
    arch.name = "sector-school-door";
    yardMatrix(THREE, site, planet, [null, HALL.door[0], HALL.door[1], 0, 0, 0.15]).decompose(arch.position, arch.quaternion, arch.scale);
    var frame = own(new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 8, 36), violet));
    frame.position.y = 2;
    var veil = own(new THREE.Mesh(new THREE.CircleGeometry(2.05, 32), new THREE.MeshBasicMaterial({ color: "#a06bff", transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    veil.position.y = 2;
    // Tall enough to be seen from the ship over the pedestal.
    var light = own(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 14, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#d9b8ff", transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    light.position.y = 11;
    arch.add(frame, veil, light);
    group.add(arch);
    var up = new THREE.Vector3(0, 1, 0);
    // The room. Its group turns about the middle of the planet, so the same walls can stand round the arch when they melt.
    var room = new THREE.Group(), inside = new THREE.Group(), R = planet.r;
    room.name = "sector-school-hall";
    room.position.set(planet.x, planet.y, planet.z);
    room.quaternion.copy(q);
    room.visible = false;
    var low = new THREE.Color("#6a4bb8"), high = new THREE.Color("#1b1746");
    var walls = own(new THREE.Mesh(paintFaces(THREE, new THREE.SphereGeometry(HALL.wall, 30, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), function (c, m, i) {
      c.copy(low).lerp(high, Math.max(0, Math.min(1, m.y / HALL.wall))).multiplyScalar(i % 4 < 2 ? 1 : 0.9);
    }), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
    walls.name = "sector-school-hall-walls";
    walls.position.y = R;
    var floor = own(new THREE.Mesh(paintFaces(THREE, new THREE.SphereGeometry(R + 0.04, 24, 7, 0, Math.PI * 2, 0, HALL.wall / R), function (c, m) {
      var ring = Math.floor(Math.hypot(m.x, m.z) / HALL.wall * 7), part = Math.floor((Math.atan2(m.x, m.z) / Math.PI + 1) * 12);
      c.set((ring + part) % 2 ? "#8f7bd0" : "#6d5bb0");
    }), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    room.add(walls, inside);
    inside.add(floor);
    // A stand on the round floor that faces the middle of the room.
    function stand(a, d) {
      var g = new THREE.Group(), b = a * Math.PI / 180, arc = d / R;
      g.position.set(Math.sin(b) * Math.sin(arc) * R, Math.cos(arc) * R, -Math.cos(b) * Math.sin(arc) * R);
      g.quaternion.setFromAxisAngle(up, -b).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -arc));
      inside.add(g);
      return g;
    }
    function solid(color) { return new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.35, roughness: 0.7, fog: false }); }
    function box(parent, material, w, h, d, x, y, z) {
      var m = own(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    }
    var wood = solid("#8a5a3c"), door = solid("#a9714a"), gold = solid("#e8c060");
    var warm = new THREE.MeshBasicMaterial({ color: "#fff0b8", fog: false });
    var hoop = new THREE.TorusGeometry(HALL.near - 0.2, 0.06, 6, 32), dim = new THREE.MeshBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    var signs = HALL.colors.map(function (color, i) { return { geometry: signShape(THREE, i), material: new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide, fog: false }) }; });
    var hall = { q: q, n: up.clone().applyQuaternion(q), room: room, walls: walls, inside: inside, boxes: [], signs: signs, hold: -1, got: 0, order: [], melt: 0, armed: true, beat: 0, veil: veil, done: done,
      doorQ: arch.quaternion.clone(), doorWay: up.clone().applyQuaternion(arch.quaternion),
      tour: null, echo: null, home: new THREE.Vector3(0, R + 1.3, 0),
      // In the second lesson it hangs over the head of the pilot who meets it, so that it never flies through his eyes.
      high: new THREE.Vector3(0, R + 2.8, 0),
      prize: function (n) { if (HALL_PRIZE[n]) buildSchoolYard(THREE, site, planet, group, mine, HALL_PRIZE[n].items, HALL_PRIZE[n].name); } };
    HALL.boxes.forEach(function (a) {
      var g = stand(a, HALL.box);
      g.name = "sector-school-wardrobe";
      box(g, wood, 0.12, 2.7, 0.9, -1, 1.45, 0); box(g, wood, 0.12, 2.7, 0.9, 1, 1.45, 0);
      box(g, wood, 2.4, 0.18, 1.1, 0, 2.88, 0); box(g, wood, 2.2, 0.2, 1, 0, 0.1, 0);
      box(g, warm, 1.9, 2.6, 0.06, 0, 1.45, -0.4);
      var leaves = [-1, 1].map(function (side) {
        var hinge = new THREE.Group();
        hinge.position.set(side * 0.95, 1.48, 0.42);
        box(hinge, door, 0.93, 2.55, 0.08, -side * 0.475, 0, 0);
        box(hinge, gold, 0.07, 0.4, 0.1, -side * 0.85, -0.45, 0.07);
        g.add(hinge);
        return hinge;
      });
      var sign = own(new THREE.Mesh(signs[0].geometry, signs[0].material));
      sign.position.set(0, 1.95, 0.56);
      g.add(sign);
      var ring = own(new THREE.Mesh(hoop, dim));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.1, HALL.box - HALL.stand);
      g.add(ring);
      hall.boxes.push({ sign: sign, ring: ring, leaves: leaves, kind: 0, open: false, swing: 0, way: hallWay(THREE, hall, planet, a, HALL.stand),
        // Over the wardrobe, where the light of the second lesson stops: its sign stays in sight.
        top: g.position.clone().multiplyScalar((R + 3.5) / R) });
    });
    var out = stand(180, HALL.exit), outRing = own(new THREE.Mesh(hoop, violet)), outVeil = own(new THREE.Mesh(new THREE.PlaneGeometry(2, 3), veil.material));
    outRing.rotation.x = Math.PI / 2; outRing.position.y = 0.1;
    outVeil.position.set(0, 1.5, -1.6);
    out.add(outRing, outVeil);
    hall.exitWay = hallWay(THREE, hall, planet, 180, HALL.exit);
    // The key of the middle: a light until it is taken, then a key with its sign before the pilot.
    hall.orb = own(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), warm));
    hall.orb.name = "sector-school-key-light";
    hall.orb.position.copy(hall.home);
    inside.add(hall.orb);
    hall.key = new THREE.Group();
    hall.key.name = "sector-school-key";
    hall.key.visible = false;
    hall.keySign = own(new THREE.Mesh(signs[0].geometry, signs[0].material));
    hall.keySign.scale.setScalar(0.4);
    hall.keySign.position.y = 0.42;
    hall.key.add(hall.keySign);
    group.add(room, hall.key);
    // Asked for at the first lesson, not by every ship that flies by.
    hall.load = function () {
      hall.load = null;
      loadGlb(THREE, T3 + "key_gold_blue.glb").then(function (source) {
        var model = source && live === mine && bakeAbandonedRelay(THREE, source);
        if (!model) return;
        fit(THREE, model, 0.5);
        hall.key.add(model);
      });
    };
    site.hall = hall;
    for (var p = 0; p < Math.min(done, HALL_PRIZE.length); p += 1) hall.prize(p);
  }
  function shuffled(n) {
    var a = [], i;
    for (i = 0; i < n; i += 1) a.push(i);
    for (i = n - 1; i > 0; i -= 1) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function dressSign(hall, mesh, kind) { mesh.geometry = hall.signs[kind].geometry; mesh.material = hall.signs[kind].material; }
  // hold: the sign of the key in the pilot's hand, -1 while it is a light in the middle. The signs show only then.
  function holdKey(hall, hold) {
    hall.hold = hold;
    hall.orb.visible = hold < 0;
    hall.key.visible = hold >= 0;
    if (hold >= 0) dressSign(hall, hall.keySign, hold);
    hall.boxes.forEach(function (b) { b.sign.visible = hold < 0 && !b.open; b.ring.visible = !b.open; });
  }
  // The second lesson waits for the pilot in the middle. path: the numbers of the wardrobes in their order.
  function restTour(hall, path) {
    hall.tour = { path: path, time: -1, step: -1, free: false };
    hall.orb.position.copy(hall.high);
    hall.boxes.forEach(function (b) { b.open = b.lit = false; });
    holdKey(hall, -1);
    hall.boxes.forEach(function (b) { b.ring.visible = false; });
  }
  function newTour(hall) { restTour(hall, shuffled(hall.boxes.length).slice(0, TOUR.rounds[hall.got])); }
  // Turns over the doors of wardrobe i and of its neighbours in the row.
  function turnDoors(hall, i) {
    [i - 1, i, i + 1].forEach(function (k) {
      var b = hall.boxes[k];
      if (!b) return;
      b.open = !b.open;
      b.sign.visible = !b.open;
    });
  }
  // at: the wardrobe where the pilot stands, -1 for none; it answers again only after he has walked away.
  function newEcho(hall, at) {
    hall.echo = { at: at, rest: 0 };
    holdKey(hall, -1);
    hall.orb.visible = false;
    hall.boxes.forEach(function (b) { b.open = true; b.sign.visible = false; b.ring.visible = true; });
    shuffled(hall.boxes.length).slice(0, ECHO.rounds[hall.got]).forEach(function (i) { turnDoors(hall, i); });
  }
  function guide(ru, en) {
    var D = root.BCMDialogue, e = D && D.language === "en";
    if (D && D.transit) D.transit(e ? "GUIDE" : "ПРОВОДНИК", e ? en : ru);
  }
  function putFeet(site, planet, way, look) {
    var feet = site.feet;
    feet.n.copy(way);
    feet.face.copy(look).sub(way);
    flatten(feet.face, feet.n);
    feet.v.set(0, 0, 0);
    feet.high = feet.fall = feet.pitch = 0;
    feet.ground = groundAt(site, planet, feet.n);
  }
  function enterHall(site, planet) {
    var THREE = live.runtime.THREE, hall = site.hall, en = root.BCMDialogue && root.BCMDialogue.language === "en";
    shuffled(hall.boxes.length).forEach(function (kind, i) {
      var b = hall.boxes[i];
      b.kind = kind; b.open = b.lit = false; b.swing = 0;
      dressSign(hall, b.sign, kind);
    });
    hall.order = shuffled(hall.boxes.length);
    if (hall.load) hall.load();
    hall.got = hall.melt = 0;
    hall.room.quaternion.copy(hall.q);
    hall.room.visible = hall.inside.visible = true;
    hall.walls.material.transparent = false;
    hall.walls.material.opacity = 1;
    hall.walls.material.needsUpdate = true;
    hall.tour = hall.echo = null;
    hall.orb.position.copy(hall.home);
    holdKey(hall, -1);
    // The lessons take turns, so that each can be played again.
    if (hall.done % 3 === 1) newTour(hall);
    if (hall.done % 3 === 2) newEcho(hall, -1);
    site.feet.hall = true;
    if (site.plates) setPlates(site.plates, -1, false);
    putFeet(site, planet, hallWay(THREE, hall, planet, 180, HALL.start), hall.n);
    if (hall.tour) {
      say(en ? "SCHOOL OF MAGICIANS · STEP TO THE LIGHT, THEN WATCH WHERE IT FLIES" : "ШКОЛА МАГОВ · ПОДОЙДИ К СВЕТУ И СМОТРИ, КУДА ОН ПОЛЕТИТ");
      guide("Второй урок. Подойди к свету, и он облетит шкафы. Поворачивайся за ним и запоминай. Потом обойди те же шкафы в том же порядке. Светлый круг за спиной ведёт обратно во двор.",
        "The second lesson. Step to the light and it will fly round the wardrobes. Turn after it and remember. Then walk to the same wardrobes in the same order. The bright circle behind you leads back to the yard.");
      return;
    }
    if (hall.echo) {
      say(en ? "SCHOOL OF MAGICIANS · OPEN ALL SIX WARDROBES" : "ШКОЛА МАГОВ · ОТКРОЙ ВСЕ ШЕСТЬ ШКАФОВ");
      guide("Третий урок. Шкафы дружат. Подойди к одному, и вместе с ним повернутся двери его соседей: открытые закроются, закрытые откроются. Сделай так, чтобы открылись все шесть. Светлый круг за спиной ведёт обратно во двор.",
        "The third lesson. The wardrobes are friends. Walk up to one, and the doors of its neighbours turn with it: open ones shut, shut ones open. Make all six stand open. The bright circle behind you leads back to the yard.");
      return;
    }
    say(en ? "SCHOOL OF MAGICIANS · REMEMBER THE SIGNS, THEN TAKE THE LIGHT" : "ШКОЛА МАГОВ · ЗАПОМНИ ЗНАКИ И ВОЗЬМИ СВЕТ В СЕРЕДИНЕ");
    guide("Первый урок. У каждого шкафа свой знак, запомни их. Возьмёшь свет, он станет ключом, а знаки погаснут. Отнеси ключ к его шкафу. Светлый круг за спиной ведёт обратно во двор.",
      "The first lesson. Every wardrobe has its own sign: remember them. Take the light, it turns into a key and the signs go out. Bring the key to its wardrobe. The bright circle behind you leads back to the yard.");
  }
  // Back in the yard, in the arch, with the eyes on the ship. melted: the walls stand round the pilot and dissolve.
  function leaveHall(site, planet, melted) {
    var hall = site.hall, pad = live.runtime.THREE.Vector3;
    site.feet.hall = false;
    hall.armed = false;
    hall.orb.visible = hall.key.visible = false;
    hall.hold = -1;
    hall.inside.visible = false;
    hall.room.visible = !!melted;
    if (melted) {
      hall.melt = HALL.melt;
      hall.room.quaternion.copy(hall.doorQ);
      hall.walls.material.transparent = true;
      hall.walls.material.needsUpdate = true;
    }
    putFeet(site, planet, hall.doorWay, new pad(site.nx, site.ny, site.nz));
    if (site.plates) startPlates(site.plates);
  }
  function updateHall(site, planet) {
    var hall = site.hall, feet = site.feet, en = root.BCMDialogue && root.BCMDialogue.language === "en";
    if (!hall) return;
    function within(way, metres) { return Math.acos(Math.min(1, feet.n.dot(way))) * planet.r <= metres; }
    if (!feet.hall) {
      // The pilot who comes out of the arch stands in it: it works again after a few steps.
      if (!hall.armed) { hall.armed = !within(hall.doorWay, 3); return; }
      if (within(hall.doorWay, HALL.near)) enterHall(site, planet);
      return;
    }
    if (within(hall.exitWay, HALL.near)) {
      leaveHall(site, planet, false);
      say(en ? "SCHOOL YARD · THE TALL LIGHT IS THE SHIP" : "ДВОР ШКОЛЫ · ВЫСОКИЙ СТОЛБ — КОРАБЛЬ");
      return;
    }
    if (hall.tour) { updateTour(site, planet, within, en); return; }
    if (hall.echo) { updateEcho(site, planet, within, en); return; }
    if (hall.hold < 0) {
      if (!within(hall.n, HALL.grab)) return;
      holdKey(hall, hall.order[hall.got]);
      say((en ? "KEY " : "КЛЮЧ ") + (hall.got + 1) + "/" + HALL.need + (en ? " · WHERE WAS THIS SIGN?" : " · ГДЕ БЫЛ ЭТОТ ЗНАК?"));
      return;
    }
    var box = hall.boxes.find(function (b) { return !b.open && within(b.way, HALL.near); });
    if (!box) return;
    if (box.kind !== hall.hold) {
      holdKey(hall, -1);
      say(en ? "NOT THIS ONE · LOOK AT THE SIGNS AGAIN" : "НЕ ТОТ ШКАФ · ПОСМОТРИ НА ЗНАКИ ЕЩЁ РАЗ");
      return;
    }
    box.open = true;
    hall.got += 1;
    if (hall.got < HALL.need) {
      holdKey(hall, -1);
      say((en ? "OPEN " : "ОТКРЫТО ") + hall.got + "/" + HALL.need + (en ? " · TAKE THE NEXT KEY" : " · ВОЗЬМИ СЛЕДУЮЩИЙ КЛЮЧ"));
      return;
    }
    passHall(site, planet, "Все ключи нашли свои шкафы. Комната больше не нужна: смотри, стены тают.", "Every key has found its wardrobe. The room is not needed any more: look, the walls melt away.");
  }
  function updateTour(site, planet, within, en) {
    var hall = site.hall, tour = hall.tour;
    if (tour.step < 0) {
      // The light is on its way (stepHall), or waits in the middle.
      if (tour.time >= 0 || !within(hall.n, HALL.grab)) return;
      tour.time = 0;
      say((en ? "ROUND " : "КРУГ ") + (hall.got + 1) + "/" + TOUR.rounds.length + (en ? " · WATCH THE LIGHT" : " · СЛЕДИ ЗА СВЕТОМ"));
      return;
    }
    var i = hall.boxes.findIndex(function (b) { return !b.open && within(b.way, HALL.near); });
    // A pilot who followed the light may stand before a wardrobe already: it counts once he walks up to one.
    if (i < 0) { tour.free = true; return; }
    if (!tour.free) return;
    if (i !== tour.path[tour.step]) {
      restTour(hall, tour.path);
      say(en ? "NOT THIS ONE · THE LIGHT WILL SHOW THE WAY AGAIN" : "НЕ ТОТ ШКАФ · СВЕТ В СЕРЕДИНЕ ПОКАЖЕТ ПУТЬ ЕЩЁ РАЗ");
      return;
    }
    var box = hall.boxes[i];
    box.open = true;
    box.sign.visible = box.ring.visible = false;
    tour.step += 1;
    if (tour.step < tour.path.length) { say((en ? "RIGHT " : "ВЕРНО ") + tour.step + "/" + tour.path.length); return; }
    hall.got += 1;
    if (hall.got < TOUR.rounds.length) {
      newTour(hall);
      say((en ? "ROUND DONE " : "КРУГ ПРОЙДЕН ") + hall.got + "/" + TOUR.rounds.length + (en ? " · BACK TO THE LIGHT" : " · ВЕРНИСЬ К СВЕТУ"));
      return;
    }
    passHall(site, planet, "Ты прошёл весь путь света. Возле арки зацвели светлые цветы. Смотри, стены снова тают.", "You have walked the whole way of the light. Shining flowers have opened by the arch. Look, the walls melt again.");
  }
  function updateEcho(site, planet, within, en) {
    var hall = site.hall, echo = hall.echo, was = echo.at;
    echo.at = hall.boxes.findIndex(function (b) { return within(b.way, HALL.near); });
    if (echo.rest > 0 || echo.at < 0 || echo.at === was) return;
    turnDoors(hall, echo.at);
    var open = hall.boxes.filter(function (b) { return b.open; }).length;
    if (open < hall.boxes.length) { say((en ? "OPEN " : "ОТКРЫТО ") + open + "/" + hall.boxes.length); return; }
    hall.got += 1;
    if (hall.got < ECHO.rounds.length) {
      echo.rest = ECHO.rest;
      say((en ? "ALL OPEN · ROUND " : "ВСЕ ОТКРЫТЫ · КРУГ ") + hall.got + "/" + ECHO.rounds.length);
      return;
    }
    passHall(site, planet, "Все шкафы открыты, никто не остался один. Над аркой поднялся ещё один небесный остров. Смотри, стены тают.", "All the wardrobes stand open and nobody is left alone. One more sky island has risen over the arch. Look, the walls melt away.");
  }
  function passHall(site, planet, ru, english) {
    var hall = site.hall, en = root.BCMDialogue && root.BCMDialogue.language === "en";
    hall.done += 1;
    try { root.localStorage.setItem(HALL.key, JSON.stringify({ done: hall.done })); } catch (_) {}
    leaveHall(site, planet, true);
    say(en ? "LESSON LEARNED · THE ROOM DISSOLVES" : "УРОК ПРОЙДЕН · КОМНАТА РАСТВОРЯЕТСЯ");
    guide(ru, english);
    hall.prize(hall.done - 1);
    // The world of Sirius comes into its school phase (planet-phases.js): the map says so. Lessons played again do not count.
    if (root.BCMPlanetPhases && hall.done <= HALL_PRIZE.length) root.BCMPlanetPhases.signal("sirius", "school-lesson", "lesson-" + hall.done);
  }
  // The light of the second lesson flies over the pilot's head to one wardrobe after another; each opens while it is there.
  function flyTour(hall, dt) {
    var tour = hall.tour, leg = TOUR.fly + TOUR.stay;
    tour.time += dt;
    var t = tour.time - TOUR.start, i = Math.floor(t / leg);
    hall.boxes.forEach(function (b) { b.lit = false; });
    if (t < 0) return;
    if (i < tour.path.length) {
      var to = hall.boxes[tour.path[i]], from = i ? hall.boxes[tour.path[i - 1]].top : hall.high, k = Math.min(1, (t - i * leg) / TOUR.fly);
      hall.orb.position.copy(from).lerp(to.top, ease(k));
      hall.orb.position.y += Math.sin(k * Math.PI) * 0.8;
      to.lit = k >= 1;
      return;
    }
    tour.step = 0;
    hall.orb.visible = false;
    hall.boxes.forEach(function (b) { b.ring.visible = true; });
    say(root.BCMDialogue && root.BCMDialogue.language === "en" ? "NOW YOU · THE SAME WARDROBES IN THE SAME ORDER" : "ТЕПЕРЬ ТЫ · ТЕ ЖЕ ШКАФЫ В ТОМ ЖЕ ПОРЯДКЕ");
  }
  // The light, the wardrobe doors, the walls that melt.
  function stepHall(site, dt) {
    var hall = site.hall;
    if (!hall) return;
    hall.beat += dt;
    hall.veil.material.opacity = 0.45 + 0.12 * Math.sin(hall.beat * 2);
    if (hall.melt > 0) {
      hall.melt = site.feet ? Math.max(0, hall.melt - dt) : 0;
      hall.walls.material.opacity = hall.melt / HALL.melt;
      hall.room.visible = hall.melt > 0;
      return;
    }
    if (!site.feet || !site.feet.hall) { hall.room.visible = hall.key.visible = false; return; }
    hall.orb.scale.setScalar(1 + 0.15 * Math.sin(hall.beat * 4));
    if (hall.tour && hall.tour.time >= 0 && hall.tour.step < 0) flyTour(hall, dt);
    if (hall.echo && hall.echo.rest > 0 && (hall.echo.rest -= dt) <= 0) {
      newEcho(hall, hall.echo.at);
      say(root.BCMDialogue && root.BCMDialogue.language === "en" ? "THE DOORS HAVE TURNED · OPEN ALL SIX AGAIN" : "ДВЕРИ ПОВЕРНУЛИСЬ · ОТКРОЙ ВСЕ ШЕСТЬ СНОВА");
    }
    hall.boxes.forEach(function (b) {
      b.swing += ((b.open || b.lit ? 1 : 0) - b.swing) * (1 - Math.exp(-5 * dt));
      b.leaves[0].rotation.y = -1.9 * b.swing;
      b.leaves[1].rotation.y = 1.9 * b.swing;
    });
  }
  // Level on the pad: the nose, which came in pointing at the ground, rises to the horizon.
  function levelPose(THREE, site, q) {
    var up = new THREE.Vector3(site.nx, site.ny, site.nz);
    var ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    // Straight down the nose has no heading left, so the ship's own up gives it.
    var climb = ahead.dot(up);
    if (Math.abs(climb) > 0.7) ahead.set(0, 1, 0).applyQuaternion(q).multiplyScalar(climb > 0 ? -1 : 1);
    ahead.addScaledVector(up, -ahead.dot(up));
    if (ahead.lengthSq() < 1e-6) ahead.set(1, 0, 0).addScaledVector(up, -site.nx);
    ahead.normalize();
    var back = ahead.clone().negate(), right = new THREE.Vector3().crossVectors(up, back);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
  }
  /* IDEA-079: the legs take the weight. One push from the speed of the touch: the hull dips, rises a little too far and
     comes to rest, the pilot's head follows a moment later. Only the picture moves, never ship.position. */
  var LEGS = { hull: { stiffness: 60, damping: 5 }, head: { stiffness: 90, damping: 11 }, least: 2.5, most: 8 };
  function pressLegs(site, speed) {
    var S = root.BCMSpringCore;
    if (!S) return;
    try { if (root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
    site.legs = { hull: S.push(S.create(LEGS.hull), -Math.max(LEGS.least, Math.min(LEGS.most, speed))), head: S.create(LEGS.head) };
  }
  function stepLegs(site, dt) {
    var S = root.BCMSpringCore, legs = site.legs;
    if (!legs || !S) return;
    S.step(legs.hull, dt);
    S.follow(legs.head, legs.hull, dt);
    if (legs.hull.atRest && legs.head.atRest) site.legs = null;
  }
  /* BUG-085: seen from outside, the landed ship hung in the air. Legs come out of its belly while it levels and go back
     after lift-off. Ships differ, so each leg looks for the hull straight above its foot; a belly that lies on the pad
     gets none. The legs belong to the ship's picture (ship.visual); their feet stay on the pad when the hull dips. */
  var GEAR = { spread: [0.6, 0.4, 0.25, 0.1], half: 5, least: 0.3, into: 0.15, foot: 0.12, pad: 0.25 };
  // The solid parts of the ship's picture, without the legs themselves.
  function hullMeshes(visual) {
    var meshes = [];
    visual.traverseVisible(function (o) {
      if (!o.isMesh || o.userData.landingGear || !o.geometry || !o.geometry.attributes.position || [].concat(o.material).some(function (m) { return !m || m.transparent; })) return;
      meshes.push(o);
    });
    return meshes;
  }
  /* BUG-108: every ship used to stop with its eye 3 m over the pad, and the belly of a big one, 4-27 m under the eye,
     sank into the ground. The eye now stops as high as this hull needs. A hull that reaches over the walking pilot
     leaves room for his head. Measured again when another hull is flown or the model has only now arrived. */
  var HULL_GAP = { low: 0.6, walk: 2.2 };
  function measureStand(THREE, site, ship) {
    var visual = ship.visual;
    if (!visual) { site.hull = null; site.stand = SITE.stand; return; }
    // Every part counts here, seen or not: a blinking lamp or the camouflage is not another hull.
    var key = visual.uuid;
    visual.traverse(function (o) { if (o.isMesh && !o.userData.landingGear) key += "," + o.id; });
    if (site.hull === key) return;
    var meshes = hullMeshes(visual);
    if (!meshes.length) return;
    site.hull = key;
    if (site.gear) dropGear(site);
    visual.updateMatrixWorld(true);
    var back = visual.matrixWorld.clone().invert(), box = new THREE.Box3(), v = new THREE.Vector3(), low = Infinity;
    meshes.map(function (o) {
      var m = new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      var b = o.geometry.boundingBox.clone().applyMatrix4(m);
      box.union(b);
      return { at: o.geometry.attributes.position, m: m, low: b.min.y };
    }).sort(function (a, b) { return a.low - b.low; }).forEach(function (o) {
      // The box of a turned part hangs lower than the part: its points decide, and only where they can.
      if (o.low >= low) return;
      var a = o.at.array || o.at.data.array, unit = o.at.normalized ? 1 / (Math.pow(2, 8 * a.BYTES_PER_ELEMENT - (a instanceof Int8Array || a instanceof Int16Array ? 1 : 0)) - 1) : 1;
      for (var i = 0; i < o.at.count; i += 1) low = Math.min(low, v.set(o.at.getX(i), o.at.getY(i), o.at.getZ(i)).multiplyScalar(unit).applyMatrix4(o.m).y);
    });
    var wide = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) > WALK.ship;
    site.stand = Number.isFinite(low) ? Math.max(SITE.stand, GEAR.pad + (wide ? HULL_GAP.walk : HULL_GAP.low) - low) : SITE.stand;
    if (site.landed) liftHull(site, ship);
  }
  // Touched lower than the hull stands (from the side, or before its model came): it is pushed up on its legs.
  function liftHull(site, ship) {
    var left = standOf(site) - siteOffset(site, ship.position).up;
    site.lift = Math.abs(left) > 0.01 ? { left: left, time: SITE.level } : null;
  }
  // The way down ends on a flat floor over the pad, at the height this hull stands.
  function padContact(site, from, to, velocity) {
    var a = siteOffset(site, from), b = siteOffset(site, to), high = standOf(site);
    if (a.up < high - 0.01 || b.up >= high) return null;
    if (velocity && -(velocity.x * site.nx + velocity.y * site.ny + velocity.z * site.nz) > SITE.soft) return null;
    var t = Math.max(0, Math.min(1, (a.up - high) / (a.up - b.up)));
    var p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
    var at = siteOffset(site, p), up = high + 0.001 - at.up;
    if (at.out > site.r) return null;
    return { x: p.x + site.nx * up, y: p.y + site.ny * up, z: p.z + site.nz * up };
  }
  function buildGear(THREE, site, ship) {
    var visual = ship.visual, high = standOf(site) - GEAR.pad, box = new THREE.Box3();
    visual.updateMatrixWorld(true);
    var world = visual.matrixWorld, back = world.clone().invert(), meshes = hullMeshes(visual);
    meshes.forEach(function (o) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld)));
    });
    var gear = { visual: visual, group: new THREE.Group(), high: high, out: 0, legs: [] };
    gear.group.name = "sector-landing-gear";
    if (meshes.length) {
      var mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      var hx = Math.min(GEAR.half, size.x / 2), hz = Math.min(GEAR.half, size.z / 2), ray = new THREE.Raycaster();
      var up = new THREE.Vector3(0, 1, 0).transformDirection(world);
      var metal = new THREE.MeshStandardMaterial({ color: "#8d97a5", metalness: 0.35, roughness: 0.5, fog: false });
      var sleeve = new THREE.CylinderGeometry(0.17, 0.13, 1, 8), rod = new THREE.CylinderGeometry(0.075, 0.075, 1, 8), foot = new THREE.CylinderGeometry(0.3, 0.42, GEAR.foot, 10);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
        for (var i = 0; i < GEAR.spread.length; i += 1) {
          var x = mid.x + c[0] * hx * GEAR.spread[i], z = mid.z + c[1] * hz * GEAR.spread[i];
          // From below the lowest point of the hull, so a belly deeper than the pad is found too.
          var from = Math.min(-high, box.min.y) - 1;
          ray.set(new THREE.Vector3(x, from, z).applyMatrix4(world), up);
          var hit = ray.intersectObjects(meshes, false)[0];
          if (!hit) continue;
          var top = hit.point.clone().applyMatrix4(back).y;
          if (top + high < GEAR.least) return;
          var leg = { top: top, parts: [new THREE.Mesh(sleeve, metal), new THREE.Mesh(rod, metal), new THREE.Mesh(foot, metal)] };
          leg.parts.forEach(function (m) { m.userData.landingGear = true; m.position.set(x, 0, z); gear.group.add(m); });
          gear.legs.push(leg);
          return;
        }
      });
    }
    visual.add(gear.group);
    return gear;
  }
  function dropGear(site) {
    var gear = site.gear;
    site.gear = null;
    if (!gear) return;
    if (gear.group.parent) gear.group.parent.remove(gear.group);
    gear.group.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  function stepGear(THREE, site, ship, dt) {
    // Another ship was taken: its legs are its own.
    if (site.gear && site.gear.visual !== ship.visual) dropGear(site);
    if (!site.gear && site.landed && ship.visual) site.gear = buildGear(THREE, site, ship);
    var gear = site.gear;
    if (!gear) return;
    gear.out = Math.max(0, Math.min(1, gear.out + (site.landed ? dt : -dt) / SITE.level));
    if (!gear.out && !site.landed) { dropGear(site); return; }
    var high = Math.min(gear.high, siteOffset(site, ship.position).up - GEAR.pad) + (site.legs ? site.legs.hull.value : 0);
    gear.legs.forEach(function (leg) {
      var top = leg.top + GEAR.into, long = Math.max(0.1, (top + high) * gear.out), half = long * 0.55;
      leg.parts[0].scale.y = half; leg.parts[0].position.y = top - half / 2;
      leg.parts[1].scale.y = long - half; leg.parts[1].position.y = top - (half + long) / 2;
      leg.parts[2].position.y = top - long + GEAR.foot / 2;
    });
  }
  // The light a walking pilot finds the ship by stands over it: round it, it hid the ship behind a brown curtain.
  function placeBeam(THREE, site, ship) {
    var at = new THREE.Vector3(0, SITE.reach / 2, 0);
    if (ship) {
      at.set(ship.position.x - site.x, ship.position.y - site.y, ship.position.z - site.z)
        .applyQuaternion(site.beam.parent.quaternion.clone().invert());
      at.y += SITE.reach / 2 + 5;
    }
    site.beam.position.copy(at);
    site.beam.scale.set(ship ? 0.3 : 1, 1, ship ? 0.3 : 1);
  }
  // Metres along the pad's own up for the hull and for the eye, or null when nothing moves.
  function landingDip() {
    var site = live && live.site;
    return site && site.legs ? { x: site.nx, y: site.ny, z: site.nz, hull: site.legs.hull.value, eye: site.legs.head.value } : null;
  }
  function schoolLesson(done, en) {
    var names = en ? ["Find the key", "Follow the light", "Open all doors"]
      : ["Ключ по знаку", "Путь света", "Открой все дверцы"];
    var next = done % names.length;
    return { completed: Math.min(done, names.length), total: names.length, number: next + 1,
      name: names[next], replay: done >= names.length };
  }
  function schoolRadio(done, kind, en) {
    var lesson = schoolLesson(done, en);
    var press = kind === "touch" ? (en ? "Tap Leave the ship" : "Нажми «Выйти из корабля»")
      : (kind === "pad" ? "A" : "Enter") + (en ? " to step out" : " — выйти");
    var label = lesson.replay ? (en ? "Replay" : "Повтор") : (en ? "Lesson" : "Урок");
    return press + (en ? ". Walk through the violet arch. " : ". Пройди через фиолетовую арку. ") +
      label + " " + lesson.number + "/" + lesson.total + " · " + lesson.name +
      (en ? ". Lift off to fly through the rings." : ". Для игры с кольцами взлети.");
  }
  function touchSite(THREE, site, ship, quiet) {
    var v = ship.velocity, speed = v ? -(v.x * site.nx + v.y * site.ny + v.z * site.nz) : 0;
    if (v) v.set(0, 0, 0);
    if (site.landed) return;
    site.landed = true;
    liftHull(site, ship);
    pressLegs(site, speed);
    site.beam.visible = false;
    if (site.game) setRings(site.game, 0);
    if (ship.quaternion) { site.pose = levelPose(THREE, site, ship.quaternion); site.turn = SITE.level; }
    var en = root.BCMDialogue && root.BCMDialogue.language === "en", name = live.info.planet.name;
    say(en ? "LANDED · " + name.toUpperCase() + " · THRUST TO LIFT OFF" : "ПОСАДКА · " + name.toUpperCase() + " · ТЯГА — ВЗЛЁТ");
    site.radio = !quiet;
  }
  // BUG-085: the way out is told when the pilot can leave, not while the ship still settles and the button is not there.
  function siteRadio(site) {
    if (!site.radio || !footReady()) return;
    site.radio = false;
    var en = root.BCMDialogue && root.BCMDialogue.language === "en", name = live.info.planet.name;
    if (root.BCMDialogue && root.BCMDialogue.transit) {
      root.BCMDialogue.transit(en ? "RADIO" : "РАДИО", name + " · " + (site.tale && site.tale.radio ? site.tale.radio() : site.tale ? (en ? "The ship is down. Step out: a girl waits at the newspaper stand." : "Корабль стоит на площадке. Выходите: у газетного киоска ждёт девочка.")
        : schoolRadio(site.hall?.done ?? 0, root.BCMInputDevice?.kind, en)));
    }
  }
  /* BUG-085: the pilot leaves the landed ship and walks over the round ground of the school. The ship stays where it
     stands; only the eye walks. feet: n - straight up from the planet under the pilot, face - the way ahead along the ground. */
  var WALK = { speed: 6, eye: 1.7, out: 10, ship: 6, board: 13, reach: 70, jump: 6, gravity: 12, look: 1.3 };
  // How far the ground under this direction is from the middle of the planet: the pad stands a little proud of it.
  function groundAt(site, planet, n) {
    var c = n.x * site.nx + n.y * site.ny + n.z * site.nz, top = c > 0 ? (planet.r + 0.25) / c : 0;
    return c > 0 && top * Math.sqrt(Math.max(0, 1 - c * c)) <= site.r ? Math.max(planet.r, top) : planet.r;
  }
  function flatten(v, n) { return v.addScaledVector(n, -v.dot(n)).normalize(); }
  function footReady() {
    var site = live && live.site;
    return !!(site && site.landed && !site.feet && !(site.turn > 0) && !site.lift && !site.legs);
  }
  // Down through Tower: the ship already stands on the pad, nose to the yard, and the pilot is out of it.
  function touchDown() {
    var site = live && live.site, ship = live && live.runtime.ship;
    if (!site || site.landed || !ship || !ship.position) return false;
    var THREE = live.runtime.THREE, up = new THREE.Vector3(site.nx, site.ny, site.nz), ahead = new THREE.Vector3(0, 1, 0).addScaledVector(up, -site.ny).normalize();
    measureStand(THREE, site, ship);
    ship.position.set(site.x, site.y, site.z).addScaledVector(up, standOf(site));
    ship.velocity.set(0, 0, 0);
    ship.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), ahead);
    touchSite(THREE, site, ship, true);
    ship.quaternion.copy(levelPose(THREE, site, ship.quaternion));
    site.turn = 0; site.lift = site.legs = null;
    return stepOut();
  }
  function onFoot() { return !!(live && live.site && live.site.feet); }
  function shipDirection(THREE, ship, planet) {
    return new THREE.Vector3(ship.position.x - planet.x, ship.position.y - planet.y, ship.position.z - planet.z).normalize();
  }
  function stepOut() {
    if (!footReady()) return false;
    var THREE = live.runtime.THREE, ship = live.runtime.ship, site = live.site, planet = live.info.planet;
    var n = shipDirection(THREE, ship, planet), face = flatten(new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion), n);
    // Down in front of the nose, looking at the school as the ship does.
    var arc = WALK.out / planet.r, up = n.clone().multiplyScalar(Math.cos(arc)).addScaledVector(face, Math.sin(arc));
    site.feet = { n: up, face: flatten(face, up), pitch: 0, high: 0, fall: 0, v: new THREE.Vector3(), ground: groundAt(site, planet, up) };
    site.beam.visible = true;
    placeBeam(THREE, site, ship);
    if (site.plates) startPlates(site.plates);
    if (site.hall) site.hall.armed = true;
    if (site.tale) { site.tale.stepOut(); return true; }
    var en = root.BCMDialogue && root.BCMDialogue.language === "en";
    say(en ? "ON FOOT · SHINING CIRCLE: A GAME · PINK LIGHTS: HELP THE CHILDREN · VIOLET ARCH: THE SCHOOL · TALL LIGHT: THE SHIP" : "ПЕШКОМ · СВЕТЛЫЙ КРУГ — ИГРА · РОЗОВЫЕ ОГОНЬКИ — ПОМОЧЬ ДЕТЯМ · ЛИЛОВАЯ АРКА — ШКОЛА · ВЫСОКИЙ СТОЛБ — КОРАБЛЬ");
    return true;
  }
  function canBoard() {
    if (!onFoot()) return false;
    if (live.site.tale && live.site.tale.far()) return false;
    var planet = live.info.planet, d = shipDirection(live.runtime.THREE, live.runtime.ship, planet);
    return Math.acos(Math.min(1, d.dot(live.site.feet.n))) * planet.r <= WALK.board;
  }
  function board(anywhere) {
    if (!onFoot() || (!anywhere && !canBoard())) return false;
    if (live.site.tale) live.site.tale.leave();
    live.site.feet = null;
    live.site.beam.visible = !live.site.landed;
    placeBeam(live.runtime.THREE, live.site, null);
    return true;
  }
  // Keep the pilot out of a round thing that stands on the ground in direction d.
  function pushOut(THREE, feet, d, metres, planet) {
    var c = Math.min(1, feet.n.dot(d)), arc = metres / planet.r;
    if (Math.acos(c) >= arc) return;
    var away = feet.n.clone().addScaledVector(d, -c);
    if (away.lengthSq() < 1e-10) away.copy(feet.face).addScaledVector(d, -feet.face.dot(d));
    away.normalize();
    feet.n.copy(d).multiplyScalar(Math.cos(arc)).addScaledVector(away, Math.sin(arc));
  }
  // Fences, trees, lamps and the rest of the yard: out by the nearest side, or up on top of a low one. Gives the height
  // there is to stand on under the pilot.
  function meetBodies(THREE, feet, planet) {
    var stand = 0, at = new THREE.Vector3();
    live.bodies.forEach(function (b) {
      at.set(planet.x, planet.y, planet.z).addScaledVector(feet.n, planet.r).applyMatrix4(b.back);
      if (b.deck) {
        if (at.x > b.x0 - DECK.ramp && at.x < b.x1 + DECK.ramp && at.z > b.z0 && at.z < b.z1 && Math.abs(at.y) < 25) stand = Math.max(stand, deckHeight(THREE, b, at.x, at.z, planet));
        return;
      }
      var side = b.side || BODY.side, x0 = b.x0 - side, x1 = b.x1 + side, z0 = b.z0 - side, z1 = b.z1 + side;
      // The far side of the planet lies under the same box.
      if (at.x <= x0 || at.x >= x1 || at.z <= z0 || at.z >= z1 || Math.abs(at.y) > 25) return;
      if (feet.high >= b.top - BODY.step) { stand = Math.max(stand, b.top); return; }
      var out = [at.x - x0, x1 - at.x, at.z - z0, z1 - at.z], least = out.indexOf(Math.min.apply(null, out));
      if (least < 2) at.x = least ? x1 : x0; else at.z = least === 3 ? z1 : z0;
      at.applyMatrix4(b.place);
      feet.n.set(at.x - planet.x, at.y - planet.y, at.z - planet.z).normalize();
    });
    return stand;
  }
  // want: ahead, side -1..1, jump; turn, tilt: radians per second, left and up.
  function walk(dt, want, turn, tilt) {
    if (!onFoot()) return;
    var THREE = live.runtime.THREE, site = live.site, feet = site.feet, planet = live.info.planet;
    if (site.glance && dt > 0) { turn = (turn || 0) + site.glance.x / dt; tilt = (tilt || 0) + site.glance.y / dt; site.glance = null; }
    if (site.tale && site.tale.hold(dt, turn, tilt, want)) return;
    feet.face.applyAxisAngle(feet.n, (turn || 0) * dt);
    feet.pitch = Math.max(-WALK.look, Math.min(WALK.look, feet.pitch + (tilt || 0) * dt));
    var right = new THREE.Vector3().crossVectors(feet.face, feet.n);
    var go = new THREE.Vector3().addScaledVector(feet.face, want.ahead || 0).addScaledVector(right, want.side || 0);
    if (go.lengthSq() > 1) go.normalize();
    feet.v.lerp(go.multiplyScalar(WALK.speed), 1 - Math.exp(-10 * dt));
    feet.n.addScaledVector(feet.v, dt / planet.r).normalize();
    pushOut(THREE, feet, shipDirection(THREE, live.runtime.ship, planet), WALK.ship, planet);
    live.rocks.forEach(function (r) {
      if (r.kind === "school") pushOut(THREE, feet, new THREE.Vector3(r.x - planet.x, r.y - planet.y, r.z - planet.z).normalize(), r.r * 0.8 + 0.6, planet);
    });
    var stand = meetBodies(THREE, feet, planet);
    // The school grounds end here; the light must stay in sight. In the school the walls end the way.
    var pad = feet.hall ? site.hall.n.clone() : new THREE.Vector3(site.nx, site.ny, site.nz), c = Math.min(1, feet.n.dot(pad)), edge = (feet.hall ? HALL.reach : WALK.reach) / planet.r;
    if (!site.tale && Math.acos(c) > edge) {
      var out = feet.n.clone().addScaledVector(pad, -c).normalize();
      feet.n.copy(pad).multiplyScalar(Math.cos(edge)).addScaledVector(out, Math.sin(edge));
    }
    flatten(feet.face, feet.n);
    keepLevel(feet.v, feet.n);
    // Down a slope the feet stay on it instead of hopping.
    if (!feet.fall && feet.high - stand < DECK.step) feet.high = stand;
    if (want.jump && feet.high <= stand) feet.fall = WALK.jump;
    feet.high = Math.max(stand, feet.high + feet.fall * dt);
    feet.fall = feet.high > stand ? feet.fall - WALK.gravity * dt : 0;
    feet.ground += (groundAt(site, planet, feet.n) - feet.ground) * (1 - Math.exp(-14 * dt));
    if (site.tale) { site.tale.walk(dt); if (site.feet) { flatten(feet.face, feet.n); keepLevel(feet.v, feet.n); } return; }
    if (!feet.hall) { updatePlates(site, planet, dt); updateHerd(THREE, site, planet, dt); }
    updateHall(site, planet);
  }
  // The same as flatten, with the length kept.
  function keepLevel(v, n) { v.addScaledVector(n, -v.dot(n)); }
  /* BUG-143 (owner 31.12.2026: "the mouse lives apart from the whole story, it is very hard to set it"). On foot the hand turns the head itself; it does not
     push it as it pushes a ship. */
  function look(dx, dy) { if (!onFoot()) return false; var g = live.site.glance || (live.site.glance = { x: 0, y: 0 }); g.x -= dx * 0.0024; g.y -= dy * 0.0022; return true; }
  // The eye of the walking pilot into a camera; false when the pilot sits in the ship.
  function footView(camera) {
    if (!onFoot()) return false;
    var THREE = live.runtime.THREE, feet = live.site.feet, planet = live.info.planet;
    var right = new THREE.Vector3().crossVectors(feet.face, feet.n);
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, feet.n, feet.face.clone().negate()))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), feet.pitch));
    camera.position.set(planet.x, planet.y, planet.z).addScaledVector(feet.n, feet.ground + feet.high + WALK.eye);
    if (live.site.tale) { live.site.tale.view(camera); return true; }
    var hall = live.site.hall;
    if (hall && hall.key.visible) {
      // In the pilot's right hand, in every picture shape.
      hall.key.quaternion.copy(camera.quaternion);
      hall.key.position.set(0.28, -0.3, -1.3).applyQuaternion(camera.quaternion).add(camera.position);
    }
    return true;
  }
  /* BUG-139 (owner 30.12.2026: "First Planet is how everything lives on a planet, space is space… the ball loses half of itself on the way"). The ground of
     such a place is there only while the ship stands on it; what floats in orbit is not. */
  function apart(site) {
    var down = !!(site.landed || site.feet); if (site.down === down) return; site.down = down;
    live.group.children.forEach(function (o) { if (/^tale-/.test(o.name) || o.name === "sector-landing-site") o.visible = down; else if (!o.isLight) o.visible = !down; });
    if (root.BCMSectorLook && root.BCMSectorLook.ground) root.BCMSectorLook.ground(down);
  }
  // Up from the ground: a moment of dark, and the ship is in space as it came, the whole planet before it.
  function toSpace(site, ship) {
    ship.position.set(ARRIVAL.x, ARRIVAL.y, ARRIVAL.z); ship.quaternion.set(0, 0, 0, 1); ship.velocity.set(0, 0, 0); if (ship.angularVelocity) ship.angularVelocity.set(0, 0, 0); ship.teleports = (ship.teleports || 0) + 1;
    var d = root.document, host = d && d.querySelector && d.querySelector(".bcm-mini-sim"); if (!host || !host.appendChild || !d.createElement || !root.setTimeout) return;
    var v = d.createElement("div"); v.style.cssText = "position:absolute;inset:0;background:#02040a;z-index:54;pointer-events:none;transition:opacity .9s ease"; host.appendChild(v); root.setTimeout(function () { v.style.opacity = "0"; }, 120); root.setTimeout(function () { v.remove(); }, 1200);
  }
  /* Owner 31.12.2026: "take the needless interface off the screen: on a planet we have no deck and repair, no strategy, no warp". The buttons of the ship are there only for
     the one who sits in it. */
  var walking = false;
  function onGround(on) {
    if (on === walking) return; var d = root.document, b = d && d.body; if (!b || !b.classList || !b.classList.toggle) return; walking = on; b.classList.toggle("bcm-on-foot", on);
    if (!on || !d.head || !d.createElement || d.getElementById && d.getElementById("bcm-on-foot-style")) return; var st = d.createElement("style"); st.id = "bcm-on-foot-style"; st.textContent = "body.bcm-on-foot .bcm-warp-launch,body.bcm-on-foot .bcm-warp-hull-enter,body.bcm-on-foot [data-calico-entry],body.bcm-on-foot [data-tactical-toggle]{display:none!important}"; d.head.appendChild(st);
  }
  function updateSite(site, ship, dt) {
    onGround(!!site.feet);
    if (site.tale && site.tale.apart) apart(site);
    if (site.tale) { site.tale.step(dt); if (site.tale.look && live.runtime.camera) site.tale.look(live.runtime.camera); }
    stepLegs(site, dt);
    stepHall(site, dt);
    stepGear(live.runtime.THREE, site, ship, dt);
    // The circles lie on the ground only while somebody walks there.
    if (site.plates && !site.feet && site.plates.hoops[0].visible) setPlates(site.plates, -1, false);
    if (site.herd && site.herd.home.visible && (!site.feet || site.feet.hall)) showHerd(site.herd, false);
    if (!site.landed) return;
    // Flown up, or straight ahead along the ground: the planet curves away below, the height over the pad does not grow.
    var off = siteOffset(site, ship.position);
    if (off.up > standOf(site) + (site.lift ? Math.max(0, -site.lift.left) : 0) + SITE.leave || off.out > site.r * 1.5) {
      site.landed = false;
      if (site.tale) site.tale.leave();
      site.feet = null;
      placeBeam(live.runtime.THREE, site, null);
      site.turn = 0;
      site.lift = null;
      site.beam.visible = true;
      say(root.BCMDialogue && root.BCMDialogue.language === "en" ? (site.tale ? "LIFT-OFF" : "LIFT-OFF") : site.tale ? "ВЗЛЁТ" : "ВЗЛЁТ");
      if (site.tale && site.tale.apart) { toSpace(site, ship); apart(site); }
      return;
    }
    if (site.lift) {
      var rise = site.lift.left * Math.min(1, dt / site.lift.time);
      ship.position.x += site.nx * rise; ship.position.y += site.ny * rise; ship.position.z += site.nz * rise;
      site.lift.left -= rise;
      site.lift.time -= dt;
      if (!(site.lift.time > 0)) site.lift = null;
    }
    siteRadio(site);
    if (!(site.turn > 0) || !ship.quaternion) return;
    ship.quaternion.slerp(site.pose, Math.min(1, dt / site.turn));
    site.turn -= dt;
    if (ship.angularVelocity) ship.angularVelocity.set(0, 0, 0);
  }

  // Fixed-direction bolts, swept against both moving ship and solid cover.
  function createPirateShot(from,target){
    var dx=target.x-from.x,dy=target.y-from.y,dz=target.z-from.z,n=Math.hypot(dx,dy,dz);
    if(!Number.isFinite(n)||n<1e-6)return null;
    return {x:from.x,y:from.y,z:from.z,dx:dx/n,dy:dy/n,dz:dz/n,range:300};
  }
  function advancePirateShot(b,dt,shipFrom,shipTo,rocks){
    if(!Number.isFinite(dt)||dt<=0)return "flying";
    var distance=Math.min(b.range,dt*100),from={x:b.x,y:b.y,z:b.z};
    if(distance<=0)return "expired";
    var fraction=distance/(dt*100);
    var end={x:b.x+b.dx*distance,y:b.y+b.dy*distance,z:b.z+b.dz*distance};
    var target={x:shipFrom.x+(shipTo.x-shipFrom.x)*fraction,y:shipFrom.y+(shipTo.y-shipFrom.y)*fraction,z:shipFrom.z+(shipTo.z-shipFrom.z)*fraction};
    var relativeFrom={x:from.x-shipFrom.x,y:from.y-shipFrom.y,z:from.z-shipFrom.z};
    var relativeTo={x:end.x-target.x,y:end.y-target.y,z:end.z-target.z};
    var hull=firstRockContact(relativeFrom,relativeTo,[{x:0,y:0,z:0,r:3}],.35,null);
    var cover=firstRockContact(from,end,rocks,.35,null);
    if(cover&&(!hull||cover.time<=hull.time))return "cover";
    if(hull)return "hit";
    b.x=end.x;b.y=end.y;b.z=end.z;b.range-=distance;
    return b.range>1e-6?"flying":"expired";
  }
  // Pirates use the same solid asteroid envelope as other hulls. A bounded
  // steering look-ahead chooses a free bypass; final sweep prevents tunnelling.
  // Pirate models historically use +Z as their nose (Object3D.lookAt).
  // Aim the hull along the actual displacement; weapon aim stays independent.
  function pirateHeading(previous, next, heading, dt) {
    const dx=next.x-previous.x,dy=next.y-previous.y,dz=next.z-previous.z;
    const h=Math.hypot(dx,dz),d=Math.hypot(h,dy);
    if(d<1e-5)return heading||null;
    const yaw=h>1e-5?Math.atan2(dx,dz):(heading?.yaw||0);
    const pitch=-Math.atan2(dy,h);
    if(!heading)return {yaw,pitch};
    const max=3.4*Math.max(0,Math.min(.25,dt));
    const delta=Math.atan2(Math.sin(yaw-heading.yaw),Math.cos(yaw-heading.yaw));
    return {yaw:heading.yaw+Math.max(-max,Math.min(max,delta)),pitch:heading.pitch+Math.max(-max,Math.min(max,pitch-heading.pitch))};
  }
  function steerPirate(p,target,dt,rocks){
    const radius=7, speed=36, maxStep=speed*Math.max(0,Math.min(.25,dt));
    let dx=target.x-p.x,dy=target.y-p.y,dz=target.z-p.z,d=Math.hypot(dx,dy,dz);
    if(d<.01||!maxStep)return;
    const norm=(x,y,z)=>{const n=Math.hypot(x,y,z)||1;return {x:x/n,y:y/n,z:z/n};};
    let dir=norm(dx,dy,dz);
    const end=(v,l)=>({x:p.x+v.x*l,y:p.y+v.y*l,z:p.z+v.z*l});
    const look=Math.min(d,45);
    const obstacle=firstRockContact(p,end(dir,look),rocks,radius,null);
    if(obstacle){
      const radial=norm(p.x-obstacle.rock.x,p.y-obstacle.rock.y,p.z-obstacle.rock.z);
      const side=norm(-dir.z,0,dir.x);
      const candidates=[norm(dir.x+side.x*1.5,dir.y+.45,dir.z+side.z*1.5),
        norm(dir.x-side.x*1.5,dir.y+.45,dir.z-side.z*1.5),
        norm(dir.x,dir.y+1.7,dir.z),norm(dir.x,dir.y-1.7,dir.z),radial];
      let best=null,bestScore=-Infinity;
      for(const v of candidates){
        const h=firstRockContact(p,end(v,look),rocks,radius,null);
        const score=(h?h.time:1)*4+(v.x*dir.x+v.y*dir.y+v.z*dir.z)+(p.avoidDir?(p.avoidDir.x*v.x+p.avoidDir.y*v.y+p.avoidDir.z*v.z)*.6:0);
        if(score>bestScore){best=v;bestScore=score;}
      }
      dir=best||radial;p.avoidDir=dir;
    }else p.avoidDir=null;
    const next=end(dir,Math.min(maxStep,d)),hit=firstRockContact(p,next,rocks,radius,null);
    if(hit){p.x=hit.x;p.y=hit.y;p.z=hit.z;}
    else {p.x=next.x;p.y=next.y;p.z=next.z;}
  }
  // Treat active squadmates and the pilot as moving solid hulls. The
  // squad is small (at most four), so avoid allocating a full rock copy
  // unless a nearby hull actually needs to be considered.
  function steerPirateSquad(p,target,dt,rocks,squad,pilot){
    const nearby=[];
    for(const q of squad){
      if(q!==p&&q.hp>0&&Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<65)
        nearby.push({x:q.x,y:q.y,z:q.z,r:7});
    }
    if(pilot&&Math.hypot(pilot.x-p.x,pilot.y-p.y,pilot.z-p.z)<65)
      nearby.push({x:pilot.x,y:pilot.y,z:pilot.z,r:3});
    steerPirate(p,target,dt,nearby.length?rocks.concat(nearby):rocks);
  }
  // One step of one pirate: it circles, or closes on its prey, takes aim and shoots. The room server
  // (mini-sim/network/pirate-battle.mjs) flies the pirates of a shared sector with this same function.
  function pirateStep(p, dt, prey, rocks, squad, pilot) {
    p.phase += dt * 0.3;
    var goal = prey
      ? { x: prey.x + Math.cos(p.phase * 2) * 110, y: prey.y + 20, z: prey.z + Math.sin(p.phase * 2) * 110 }
      : { x: Math.cos(p.phase) * 340, y: 30, z: ARRIVAL.z - 300 + Math.sin(p.phase) * 220 };
    var before = { x: p.x, y: p.y, z: p.z };
    steerPirateSquad(p, goal, dt, rocks, squad, pilot);
    p.heading = pirateHeading(before, p, p.heading, dt);
    if (!prey) { p.aim = null; return null; }
    p.cd -= dt;
    if (p.aim) {
      p.aim.time -= dt;
      if (p.aim.time > 0) return null;
      var aim = p.aim;
      p.aim = null;
      p.cd = 2.1 + 0.25 * Math.abs(Math.sin(p.phase));
      return { fire: aim };
    }
    if (p.cd > 0 || Math.hypot(prey.x - p.x, prey.y - p.y, prey.z - p.z) >= 260 || firstRockContact(p, prey, rocks, 0, null)) return null;
    p.aim = { x: prey.x, y: prey.y, z: prey.z, time: 0.6 };
    return { aim: p.aim };
  }

  /* IDEA-159, N4: in a room the server keeps the pirates, the hidden Tufa and the broken rocks, the same for everybody. While its frames come, this screen
     only draws them and tells the server whom the pilot hit. When they stop (no connection), the pirates fly on here. */
  // Real time, not the flight's dt: a slow computer cuts dt short, and the pirates would fall seconds behind the server.
  var NET_SILENCE = 3000;
  function netClock() { return root.performance ? root.performance.now() : Date.now(); }
  function netPirates() { return !!(live && live.net && netClock() - live.net.heard < NET_SILENCE); }
  /** The sector the room may share, or null. */
  function netSector() {
    return live && live.shares ? { x: live.info.x, y: live.info.y } : null;
  }
  function netRows(rows, count, width) {
    return Array.isArray(rows) && rows.length === count &&
      rows.every(function (v) { return Array.isArray(v) && v.length === width && v.every(Number.isFinite); });
  }
  /** frame: { list, tufa, broken } of the server. onHit(what, i, from, dir): this pilot hit a "pirate", "tufa" or "rock". */
  function netFrame(frame, onHit) {
    if (!live || !live.shares || !frame || !netRows(frame.list, live.pirates.length, 6) ||
        !netRows(frame.tufa, live.lurkers.length, 5) || !Array.isArray(frame.broken)) return false;
    var list = frame.list;
    var first = !netPirates();
    live.net = { heard: netClock(), drawn: first ? netClock() : live.net.drawn, onHit: onHit };
    live.pirates.forEach(function (p, i) {
      var v = list[i], back = p.hp <= 0 && v[3] > 0;
      p.goal = { x: v[0], y: v[1], z: v[2], yaw: v[4], pitch: v[5] };
      p.hp = v[3];
      p.aim = null;
      if (first || back) { p.x = v[0]; p.y = v[1]; p.z = v[2]; p.heading = { yaw: v[4], pitch: v[5] }; }
      if (p.hp <= 0) undressPirate(p);
      else if (back) dressPirate(live.runtime.THREE, live, p);
    });
    live.lurkers.forEach(function (lk, i) { netLurker(lk, frame.tufa[i], first); });
    live.rocks.filter(function (r) { return frame.broken.indexOf(r.index) >= 0; }).forEach(removeRock);
    return true;
  }
  // v: place, health and seconds of unfolding (0: still a rock).
  function netLurker(lk, v, first) {
    var back = lk.hp <= 0 && v[3] > 0;
    if (v[3] <= 0) {
      // It fell before this screen came, or its last event was lost.
      if (lk.hp > 0) removeLurker(lk);
      return;
    }
    lk.hp = v[3];
    if (back) raiseLurker(live.runtime.THREE, live, lk);
    if (v[4] <= 0) { if (lk.state !== "hidden") hideLurker(lk); return; }
    lk.goal = { x: v[0], y: v[1], z: v[2] };
    if (lk.state === "hidden") wakeLurker(lk);
    if (Math.abs(lk.t - v[4]) > 0.4) lk.t = v[4];
    if (first) { lk.x = v[0]; lk.y = v[1]; lk.z = v[2]; }
  }
  function netLurkerGlide(lk, dt) {
    if (lk.state === "unfolding") return lurkerStep(lk, dt, null);
    if (lk.state === "hidden" || !lk.goal) return null;
    var k = 1 - Math.exp(-9 * dt);
    lk.x += (lk.goal.x - lk.x) * k; lk.y += (lk.goal.y - lk.y) * k; lk.z += (lk.goal.z - lk.z) * k;
    return null;
  }
  function netLurkerEvent(e, me) {
    var lk = live.lurkers[e.i], THREE = live.runtime.THREE;
    if (!lk || lk.hp <= 0) return;
    var by = Array.isArray(e.by) ? e.by : [];
    if (e.event === "wake") {
      if (netRows([e.at], 1, 3)) lk.facing = { x: e.at[0], y: e.at[1], z: e.at[2] };
      wakeLurker(lk);
    } else if (e.event === "fire" && netRows([e.to], 1, 3)) {
      bolt(THREE, lk.obj.position.clone(), new THREE.Vector3(e.to[0], e.to[1], e.to[2]), 0xb6ff5a);
      if (e.hit && e.id === me) lurkerHurts(root.BCMShipDamage);
    } else if (e.event === "hit") {
      lk.hp = e.hp;
      if (e.id === me) say("ПОПАДАНИЕ ПО TUFA · " + e.hp + "/" + LURKER.hp);
    } else if (e.event === "down") lurkerDown(lk, by.indexOf(me) >= 0, by.length > 1);
  }
  function netRockEvent(e, me) {
    var r = live.rocks.find(function (rock) { return rock.breakable && rock.index === e.i; });
    if (r) rockHit(r, e.hits, e.id === me);
  }
  function netGlide(p, dt) {
    var k = 1 - Math.exp(-9 * dt), g = p.goal;
    p.x += (g.x - p.x) * k; p.y += (g.y - p.y) * k; p.z += (g.z - p.z) * k;
    var turn = g.yaw - p.heading.yaw;
    p.heading = { yaw: p.heading.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * k, pitch: p.heading.pitch + (g.pitch - p.heading.pitch) * k };
  }
  /** What happened to pirate, Tufa or rock e.i: "aim", "wake", "fire", "hit" or "down". me: this pilot's id in the room. */
  function netEvent(e, me) {
    if (e.type !== "pirate") {
      if (netPirates()) (e.type === "tufa" ? netLurkerEvent : netRockEvent)(e, me);
      return;
    }
    var p = netPirates() && live.pirates[e.i];
    if (!p) return;
    var THREE = live.runtime.THREE;
    if (e.event === "aim" && e.id === me) pirateAims(THREE, p, live.runtime.ship);
    else if (e.event === "fire" && [e.from, e.to].every(function (v) { return Array.isArray(v) && v.length === 3 && v.every(Number.isFinite); })) {
      pirateFire(THREE, { x: e.from[0], y: e.from[1], z: e.from[2] }, { x: e.to[0], y: e.to[1], z: e.to[2] });
    } else if (e.event === "hit") {
      p.hp = e.hp;
      if (e.id === me) say("ПОПАДАНИЕ ПО ЖАНЖАК");
    } else if (e.event === "down") {
      p.hp = 0;
      pirateDown(p, Array.isArray(e.by) && e.by.indexOf(me) >= 0, Array.isArray(e.by) && e.by.length > 1);
    }
  }
  function pirateAims(THREE, p, ship) {
    bolt(THREE,new THREE.Vector3(p.x,p.y,p.z),ship.position.clone(),0xffb44e);
    say("ЖАНЖАК ЦЕЛИТСЯ · МАНЁВР!");
  }
  // Everyone who hit the pirate gets a toolkit for it.
  function pirateDown(p, mine, together) {
    undressPirate(p);
    var D = root.BCMShipDamage;
    var kits = mine && D && D.addToolkits ? D.addToolkits(1, "pirate") : null;
    say((together ? "ПИРАТ СБИТ ВМЕСТЕ" : mine ? "ПИРАТ СБИТ" : "ДРУГ СБИЛ ПИРАТА") + (kits != null ? " · +1 toolkit (в грузе " + kits + ")" : ""));
  }
  function pirateFire(THREE,from,target){
    var b=createPirateShot(from,target);
    if(!b)return;
    var shots=live.pirateShots||(live.pirateShots=[]);
    if(shots.length>=48)return;
    var geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(b.x,b.y,b.z),new THREE.Vector3(b.x,b.y,b.z)]);
    var line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xff5a3a}));
    line.frustumCulled=false;line.userData.own=true;line.name="sector-pirate-projectile";
    live.group.add(line);b.obj=line;shots.push(b);
  }
  function updatePirateShots(dt,THREE,ship,previous,D){
    if(!live.pirateShots)return;
    live.pirateShots=live.pirateShots.filter(function(b){
      var state=advancePirateShot(b,dt,previous||ship.position,ship.position,live.rocks);
      if(state==="flying"){
        var a=b.obj.geometry.attributes.position;
        a.setXYZ(0,b.x-b.dx*6,b.y-b.dy*6,b.z-b.dz*6);a.setXYZ(1,b.x,b.y,b.z);a.needsUpdate=true;
        return true;
      }
      live.group.remove(b.obj);releaseSectorTree(b.obj,false);
      if(state==="hit"&&D){
        var local=new THREE.Vector3(-b.dx,-b.dy,-b.dz);
        if(ship.quaternion)local.applyQuaternion(ship.quaternion.clone().invert());
        var impact = D.hit({z:local.z,x:local.x,side:local.y>0?"high":"low",power:9});
        root.BCMHullRepairState?.sync?.();
        reportHit(root.BCMDialogue?.language === "en" ? "JEAN-JACQUES" : "ЖАНЖАК", impact, D);
      }
      return false;
    });
  }
  function update(dt, previousPosition, onImpact) {
    if (!live || !live.runtime) return;
    live.frames = (live.frames || 0) + 1;
    var rt = live.runtime, THREE = rt.THREE, ship = rt.ship;
    if (!ship || !ship.position) return;
    var D = root.BCMShipDamage;
    live.hitCd = Math.max(0, live.hitCd - dt);
    if (live.near && !live.nearPlaced) placeNear(THREE);
    // Distance and age fade (VIEW_FAR): measured from the camera, by the far side of each thing.
    var eye = rt.camera ? rt.camera.getWorldPosition(live.eye || (live.eye = new THREE.Vector3())) : ship.position;
    if (live.sky) live.sky.position.copy(eye);
    live.fades.forEach(function (f) {
      f.age += dt;
      var p = f.obj.getWorldPosition(f.at || (f.at = new THREE.Vector3()));
      var distance = p.distanceTo(eye);
      if(f.wreckDetail)f.wreckDetail(distance);
      var far = distance + f.r;
      setFade(f, (1 - smooth(live.fadeFrom || FADE_FROM, live.fadeTo || FADE_TO, far)) * smooth(0, BIRTH, f.age));
    });
    // Rotation is cosmetic, but contact and damage remain active even when an object is invisible.
    for (var ri=0;ri<live.rocks.length;ri++) {
      var rock=live.rocks[ri];
      if (rock.obj && rock.spin) rock.obj.rotation.y += rock.spin * dt;
    }
    var pad = null;
    if (live.site) {
      if (siteDescent(live.site, ship.position) < Infinity) measureStand(THREE, live.site, ship);
      pad = padContact(live.site, previousPosition || ship.position, ship.position, ship.velocity);
    }
    var contact = pad ? null : firstRockContact(previousPosition || ship.position, ship.position, live.rocks, 3, ship.velocity);
    var over = contact && live.site && contact.rock.kind === "planet" ? siteOffset(live.site, contact) : null;
    if (pad) {
      ship.position.set(pad.x, pad.y, pad.z);
      touchSite(THREE, live.site, ship);
    } else if (over && over.out <= live.site.r && (!ship.velocity || rockResponse(ship.velocity, contact).speed <= SITE.soft)) {
      ship.position.set(contact.x, contact.y, contact.z);
      touchSite(THREE, live.site, ship);
    } else if (contact) {
      ship.position.set(contact.x, contact.y, contact.z);
      var response = ship.velocity ? rockResponse(ship.velocity, contact) : {speed:0};
      if (ship.velocity) ship.velocity.set(response.x, response.y, response.z);
      if (response.speed > 3 && live.hitCd <= 0) {
        live.hitCd = 0.8;
        if (typeof onImpact === "function") onImpact(Math.min(0.62,response.speed / Math.max(1,ship.maxSpeed || 22)));
        if (D) {
          var local = new THREE.Vector3(-contact.nx,-contact.ny,-contact.nz);
          if (ship.quaternion) local.applyQuaternion(ship.quaternion.clone().invert());
          D.hit({ z:local.z, x:local.x, side:local.y>0?"high":"low", power:Math.min(40,response.speed*1.6) });
          root.BCMHullRepairState?.sync?.();
          say((contact.rock.kind === "planet" ? (live.site ? "УДАР О ПЛАНЕТУ · садитесь на свет · корпус " : "УДАР О ПЛАНЕТУ · корпус ") : contact.rock.kind === "school" ? "УДАР О КРИСТАЛЛ ШКОЛЫ · корпус " : "УДАР О КАМЕНЬ · корпус ") + Math.round(D.effects().hull) + "%");
        }
      }
    }
    if (live.site) { updateSite(live.site, ship, dt); updateRings(THREE, live.site, previousPosition, ship, dt); brakeOverSite(live.site, ship); }
    updatePirateShots(dt,THREE,ship,previousPosition,D);
    // Pirates: they circle; an armed ship weaker than them they close on and shoot.
    var alive = live.pirates.filter(function (p) { return p.hp > 0; });
    var attack = piratesAttack(shipInfo(), alive.length);
    var shared = netPirates(), glide = 0;
    if (shared) { var clock = netClock(); glide = (clock - live.net.drawn) / 1000; live.net.drawn = clock; }
    alive.forEach(function (p) {
      var act = null;
      if (shared) netGlide(p, glide);
      else act = pirateStep(p, dt, attack ? ship.position : null, live.rocks, alive, ship.position);
      if (p.obj) { p.obj.position.set(p.x, p.y, p.z); if(p.heading)p.obj.rotation.set(p.heading.pitch,p.heading.yaw,0,"YXZ"); }
      if (act && act.fire) pirateFire(THREE, p, act.fire);
      if (act && act.aim) pirateAims(THREE, p, ship);
    });
    updateLurkers(shared ? glide : dt, THREE, ship, D, shared);
    updateRockShots(dt);
    updateSalvage(dt,ship,D);
    if (!live) return;
    for (var i = live.bolts.length - 1; i >= 0; i -= 1) {
      var b = live.bolts[i];
      b.life -= dt;
      if (b.life > 0) continue;
      live.group.remove(b.line);
      b.line.geometry.dispose(); b.line.material.dispose();
      live.bolts.splice(i, 1);
    }
  }

  // The ship's shots (pilot's straight shot, the gunner's aimed one): a pirate on the line takes a hit; three down it.
  function onShot(event) {
    if (!live) return;
    var d = event && event.detail;
    if (!d || !d.from || !d.dir) return;
    live.pirates.forEach(function (p, i) {
      if (p.hp <= 0) return;
      var vx = p.x - d.from.x, vy = p.y - d.from.y, vz = p.z - d.from.z;
      var t = vx * d.dir.x + vy * d.dir.y + vz * d.dir.z;
      if (t < 0 || t > 260) return;
      var miss = Math.hypot(vx - d.dir.x * t, vy - d.dir.y * t, vz - d.dir.z * t);
      if (miss > 9) return;
      var entry = Math.max(0,t-Math.sqrt(81-miss*miss));
      if (firstRockContact(d.from, {x:d.from.x+d.dir.x*entry,y:d.from.y+d.dir.y*entry,z:d.from.z+d.dir.z*entry}, live.rocks || [],0,null)) return;
      if (live.net && netPirates()) { live.net.onHit("pirate", i, d.from, d.dir); return; }
      p.hp -= 1;
      if (p.hp > 0) { say("ПОПАДАНИЕ ПО ЖАНЖАК"); return; }
      pirateDown(p, true, false);
    });
  }
  function onShotLurkers(event) {
    if (!live) return;
    var d = event && event.detail;
    if (!d || !d.from || !d.dir) return;
    live.lurkers.forEach(function (lk, i) {
      if (lk.hp <= 0) return;
      var vx = lk.x - d.from.x, vy = lk.y - d.from.y, vz = lk.z - d.from.z;
      var t = vx * d.dir.x + vy * d.dir.y + vz * d.dir.z;
      if (t < 0 || t > 400) return;
      if (Math.hypot(vx - d.dir.x * t, vy - d.dir.y * t, vz - d.dir.z * t) > lk.size * 0.5) return;
      if (netPirates()) { live.net.onHit("tufa", i, d.from, d.dir); return; }
      if (lurkerWakes(Infinity, true)) wakeLurker(lk);
      lk.hp -= 1;
      if (lk.hp > 0) { say("ПОПАДАНИЕ ПО TUFA · " + lk.hp + "/" + LURKER.hp); return; }
      lurkerDown(lk, true, false);
    });
  }
  /* IDEA-068 (owner 07–08.12.2026): "их можно разбить лазером … мелкие". The first rock on the shot's line takes the
     shot when the tracer gets there (170 m/s). A small one (up to SMALL_ROCK m) breaks after one to three hits by
     its size, and its pieces fly apart; a big one, a painted boulder, a wreck or a giant stops the shot and stays.
     Hidden Tufa keep their own rule (onShotLurkers), and so do pirates. A broken rock is back on the next visit (the
     sector is laid out from its seed). Checked in scripts/rock-laser-probe.mjs. */
  function rockBreaks(r) { return !r.boulder && r.size <= SMALL_ROCK; }
  /** Does a sector hold anything the players of a room share: pirates, hidden Tufa or rocks a laser breaks. Pure. */
  function sharesSector(plan) { return !!(plan.pirates || plan.lurkers.length || plan.rocks.some(rockBreaks)); }
  function rockHitsToBreak(size) { return size <= 5 ? 1 : size <= 9 ? 2 : 3; }
  function onShotRocks(event) {
    if (!live) return;
    var d = event && event.detail;
    if (!d || !d.from || !d.dir) return;
    var length = Math.hypot(d.dir.x,d.dir.y,d.dir.z);
    if (!Number.isFinite(length) || length < 1e-9) return;
    var end = {x:d.from.x+d.dir.x/length*SHOT_REACH,
      y:d.from.y+d.dir.y/length*SHOT_REACH,z:d.from.z+d.dir.z/length*SHOT_REACH};
    var hit = firstRockContact(d.from,end,live.rocks.filter(function(r){return !r.lurker;}),0,null);
    if (hit) (live.shots || (live.shots = [])).push({ rock: hit.rock, wait: hit.time*SHOT_REACH/SHOT_SPEED,
      from: { x: d.from.x, y: d.from.y, z: d.from.z }, dir: { x: d.dir.x/length, y: d.dir.y/length, z: d.dir.z/length } });
  }
  function strikeRock(r, shot) {
    if (!live || r.broken || live.rocks.indexOf(r) < 0) return;
    if (r.kind === "planet" || r.kind === "school") return;
    if (!r.breakable) { say("ГЛЫБА · ЛАЗЕРУ НЕ ПО СИЛАМ"); return; }
    if (netPirates()) { live.net.onHit("rock", r.index, shot.from, shot.dir); return; }
    rockHit(r, r.hits + 1, true);
  }
  function rockHit(r, hits, mine) {
    var need = rockHitsToBreak(r.size), THREE = live.runtime && live.runtime.THREE;
    r.hits = hits;
    if (hits < need) {
      if (THREE) rockBurst(THREE, r, r.size * 0.3, 3);
      if (mine) say("ПОПАДАНИЕ ПО КАМНЮ · " + hits + "/" + need);
      return;
    }
    removeRock(r);
    if (THREE) rockBurst(THREE, r, r.size, 9);
    if (mine) say("КАМЕНЬ РАЗБИТ");
  }
  function removeRock(r) {
    r.broken = true;
    live.rocks.splice(live.rocks.indexOf(r), 1);
    if (r.obj) {
      var obj = r.obj;
      if (obj.parent) obj.parent.remove(obj);
      live.fades = live.fades.filter(function (f) { return f.obj !== obj; });
      releaseSectorTree(obj,false);
    }
    live.broken = (live.broken || 0) + 1;
  }
  // One dynamic instance batch per burst: preserve lit 3D fragments, avoid one draw per shard.
  function createRockBurst(THREE, r, size, pieces) {
    var geometry = new THREE.IcosahedronGeometry(1, 0);
    geometry.computeBoundingSphere();
    // r128 tests the geometry sphere: bound all instance translations over their whole lifetime.
    geometry.boundingSphere.radius = size * 0.6 + 26;
    var material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88,
      metalness: 0, flatShading: true, emissive: 0xff8635, emissiveIntensity: 0.35 });
    var mesh = new THREE.InstancedMesh(geometry, material, pieces);
    mesh.name = "sector-rock-debris";
    mesh.position.set(r.x,r.y,r.z);
    mesh.frustumCulled = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    var burst = { mesh: mesh, geometry: geometry, material: material, life: 1.6, total: 1.6,
      pieces: [], scratch: new THREE.Object3D() };
    var rockColor = new THREE.Color(r.tint || "#6e655b");
    for (var i = 0; i < pieces; i += 1) {
      var away = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      if (away.lengthSq() < 1e-8) away.set(1,0,0);
      away.normalize();
      var scale = size * (0.08 + Math.random() * 0.16);
      burst.pieces.push({ pos: away.clone().multiplyScalar(size * 0.25), scale: scale,
        vel: away.multiplyScalar(5 + Math.random() * 10),
        angle: [Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI],
        spin: [Math.random()*4-2,Math.random()*4-2,Math.random()*4-2],
        stretch: 0.65+Math.random()*0.65 });
      mesh.setColorAt(i,rockColor.clone().multiplyScalar(0.72+Math.random()*0.5));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    updateDebrisBurst(burst, 0);
    return burst;
  }
  function updateDebrisBurst(b, dt) {
    b.life -= dt;
    if (b.life <= 0) return false;
    var k = Math.min(1, b.life / (b.total * 0.5));
    b.material.emissiveIntensity = 0.35 * Math.pow(b.life/b.total,4);
    for (var i=0;i<b.pieces.length;i++) {
      var p=b.pieces[i], o=b.scratch;
      p.pos.addScaledVector(p.vel,dt);
      p.angle[0]+=p.spin[0]*dt;p.angle[1]+=p.spin[1]*dt;p.angle[2]+=p.spin[2]*dt;
      o.position.copy(p.pos);
      o.rotation.set(p.angle[0],p.angle[1],p.angle[2]);
      o.scale.set(p.scale*k,p.scale*k*p.stretch,p.scale*k);
      o.updateMatrix();
      b.mesh.setMatrixAt(i,o.matrix);
    }
    b.mesh.instanceMatrix.needsUpdate=true;
    return true;
  }
  function disposeRockBurst(b) {
    if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    b.mesh.dispose(); // releases the instance matrix/colour buffers in r128
    b.geometry.dispose();
    b.material.dispose();
  }
  function rockBurst(THREE,r,size,pieces) {
    var burst=createRockBurst(THREE,r,size,pieces);
    live.group.add(burst.mesh);
    (live.debris || (live.debris=[])).push(burst);
  }
  function updateRockShots(dt) {
    var shots = live.shots || [];
    for (var i = shots.length - 1; i >= 0; i -= 1) {
      shots[i].wait -= dt;
      if (shots[i].wait > 0) continue;
      var shot = shots[i];
      shots.splice(i, 1);
      strikeRock(shot.rock, shot);
      if (!live) return;
    }
    var bursts = live.debris || [];
    for (var j = bursts.length - 1; j >= 0; j -= 1) {
      var b = bursts[j];
      if (!updateDebrisBurst(b,dt)) {
        disposeRockBurst(b);
        bursts.splice(j,1);
      }
    }
  }
  if (root.addEventListener) root.addEventListener("bcm:ship-shot", onShot);
  if (root.addEventListener) root.addEventListener("bcm:ship-shot", onShotRocks);
  if (root.addEventListener) root.addEventListener("bcm:ship-shot", onShotLurkers);

  // Read-only tactical view of the actual simulation, not a second sector.
  var tacticalIds = new WeakMap(), tacticalNextId = 0;
  function tacticalId(entity, kind) {
    if (!tacticalIds.has(entity)) tacticalIds.set(entity, kind + ":" + (++tacticalNextId));
    return tacticalIds.get(entity);
  }
  function tacticalSnapshot() {
    if (!live) return null;
    var objects = [], ship = live.runtime && live.runtime.ship;
    function add(entity, kind, position, radius, hp, solid) {
      if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) return;
      objects.push({ id: tacticalId(entity, kind), kind: kind, x: position.x, y: position.y,
        z: position.z, radius: radius || 0, hp: hp == null ? null : hp, solid: !!solid });
    }
    if (ship) add(ship, "player", ship.position, 3, null);
    (live.salvage||[]).forEach(function(c){add(c,"salvage",c,2,null,false);});
    live.rocks.forEach(function (r) {
      // sector-look.js reports the planet by its name already.
      if (r.kind !== "planet" && !r.broken && r.r > 0) add(r, r.kind || "obstacle", r, r.r, null, true);
    });
    live.pirates.forEach(function (p) { if (p.hp > 0) add(p, "pirate", p, 9, p.hp); });
    (live.lurkers || []).forEach(function (p) {
      if (p.hp > 0 && p.state === "awake") add(p, "tufa", p, p.size * 0.5, p.hp);
    });
    return { id: tacticalId(live, "sector"), kind: live.info.kind, objects: objects };
  }

  root.BCMSectorSpace = {
    tacticalSnapshot: tacticalSnapshot,
    ARRIVAL: ARRIVAL,
    layout: layout,
    piratesAttack: piratesAttack,
    LURKER: LURKER,
    stencilChance: stencilChance,
    boulderPoint: boulderPoint,
    nearLayout: nearLayout,
    buildNear: buildNear,
    unfoldAt: unfoldAt,
    lurkerWakes: lurkerWakes,
    lurkerStart: lurkerStart,
    lurkerStep: lurkerStep,
    rockBreaks: rockBreaks,
    sharesSector: sharesSector,
    rockHitsToBreak: rockHitsToBreak,
    createPirateShot: createPirateShot,
    steerPirate: steerPirate,
    steerPirateSquad: steerPirateSquad,
    pirateStart: pirateStart,
    pirateStep: pirateStep,
    netSector: netSector,
    netFrame: netFrame,
    netEvent: netEvent,
    pirateHeading: pirateHeading,
    hitNotice: hitNotice,
    advancePirateShot: advancePirateShot,
    planSalvage: planSalvage,
    salvageStep: salvageStep,
    firstRockContact: firstRockContact,
    rockResponse: rockResponse,
    SMALL_ROCK: SMALL_ROCK,
    build: build,
    clear: clear,
    update: update,
    landingDip: landingDip,
    // Flight HUD only. Physical pads do not use the Tower entrance gate.
    landingPad: function () {
      var site = live && live.site;
      return site ? { x: site.x, y: site.y, z: site.z, landed: !!site.landed, name: live.info.planet.name } : null;
    },
    schoolProgress: function () { return schoolLesson(savedSchoolCount(), false); },
    plateGuide: plateGuide, yardGuide: yardGuide,
    footReady: footReady,
    onFoot: onFoot,
    stepOut: stepOut,
    canBoard: canBoard,
    board: board,
    walk: walk,
    footBodies: function () { return live ? live.bodies.slice() : []; },
    footView: footView, look: look, touchDown: touchDown,
    current: function () {
      if (!live) return null;
      var alive = live.pirates.filter(function (p) { return p.hp > 0; });
      var ship = live.runtime && live.runtime.ship;
      var near = ship && ship.position ? alive.reduce(function (m, p) { return Math.min(m, Math.hypot(ship.position.x - p.x, ship.position.y - p.y, ship.position.z - p.z)); }, Infinity) : null;
      return { kind: live.info.kind, rocks: live.rocks.length, placed: live.rocks.filter(function (r) { return r.obj; }).length, pirates: alive.length,
        frames: live.frames || 0, attack: piratesAttack(shipInfo(), alive.length), nearest: near === Infinity ? null : Math.round(near),
        landed: !!(live.site && live.site.landed),
        stand: live.site ? standOf(live.site) : null,
        plates: live.site && live.site.plates ? { next: live.site.plates.next, step: live.site.plates.step, total: PLATES.steps, wins: live.site.plates.wins, best: live.site.plates.best } : null,
        herd: live.site && live.site.herd ? { got: live.site.herd.got, total: HERD.from.length, wins: live.site.herd.wins, called: live.site.herd.called } : null,
        lesson: live.site && live.site.hall ? { inside: !!(live.site.feet && live.site.feet.hall), hold: live.site.hall.hold, got: live.site.hall.got, need: live.site.hall.tour ? TOUR.rounds.length : live.site.hall.echo ? ECHO.rounds.length : HALL.need,
          echo: live.site.hall.echo ? { at: live.site.hall.echo.at, resting: live.site.hall.echo.rest > 0 } : null,
          tour: live.site.hall.tour ? { path: live.site.hall.tour.path.slice(), step: live.site.hall.tour.step, flying: live.site.hall.tour.time >= 0 && live.site.hall.tour.step < 0 } : null, done: live.site.hall.done,
          signs: live.site.hall.boxes.map(function (b) { return { kind: b.kind, open: b.open, shown: b.sign.visible }; }), melt: live.site.hall.melt } : null,
        rings: live.site && live.site.game ? { next: live.site.game.next, total: RINGS.length, laps: live.site.game.laps, best: live.site.game.best } : null,
        near: !!live.near, nearPlaced: !!live.nearPlaced, broken: live.broken || 0,
        sharedPirates: netPirates(), pirateHp: live.pirates.map(function (p) { return p.hp; }),
        pirateProjectiles:(live.pirateShots||[]).length,
        salvage:(live.salvage||[]).map(function(c){return {id:c.id,x:c.x,y:c.y,z:c.z,progress:c.progress,quantity:c.quantity};}),
        oniPlanned: (live.near || []).map(function (b) { return b.libraryModel; }).filter(Boolean),
        oniModels: live.rocks.map(function (r) { return r.obj && r.obj.userData.oniLibraryModel; }).filter(Boolean),
        atmospherePlan: live.plan?.atmosphere || null,
        atmosphere: live.atmosphere ? {file:live.atmosphere.file,attached:live.atmosphere.sprite.parent===live.sky,width:live.atmosphere.sprite.material.map.image.width,height:live.atmosphere.sprite.material.map.image.height} : null,
        skyBodyPlan: live.plan?.skyBody?.model || null,
        skyBody: live.skyBody ? {file:live.skyBody.file,attached:live.skyBody.obj.parent===live.sky,at:live.skyBody.obj.position.toArray()} : null,
        warpPropPlan: live.plan ? live.plan.features.map(function(f){return f.libraryModel || (f.kind==="navigation"?(f.relayModel||f.model):null);}).filter(Boolean) : [],
        warpProps: live.group.children.filter(function(o){return o.userData.warpProp;}).map(function(o){return {file:o.userData.warpProp,visible:o.visible,at:o.position.toArray()};}),
        lurkers: live.lurkers.map(function (lk) { return { state: lk.state, hp: lk.hp, t: +lk.t.toFixed(2), ready: lk.ready, x: Math.round(lk.x), y: Math.round(lk.y), z: Math.round(lk.z), size: Math.round(lk.size) }; }) };
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
