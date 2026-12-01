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
    if (f.giant) features.push({ kind: "giant", model: f.giant.model, size: f.giant.size, x: -420, y: 60, z: ARRIVAL.z - 900 });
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
    return { rocks: rocks, features: features, pirates: pirates, lurkers: lurkers };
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
  var cache = {};       // GLB url -> Promise<scene>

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
  function loadGlb(THREE, rel) {
    var url = assetUrl(rel);
    if (cache[url]) return cache[url];
    var Loader = THREE.GLTFLoader;
    cache[url] = new Promise(function (done) {
      if (!Loader) return done(null);
      new Loader().load(url, function (g) { done(g.scene); }, undefined, function () { done(null); });
    });
    return cache[url];
  }
  function fit(THREE, obj, size) {
    var box = new THREE.Box3().setFromObject(obj);
    var dims = box.getSize(new THREE.Vector3());
    var max = Math.max(dims.x, dims.y, dims.z) || 1;
    obj.scale.multiplyScalar(size / max);
  }
  function tinted(THREE, obj, hex) {
    var c = hex ? new THREE.Color(hex) : null;
    obj.traverse(function (m) {
      if (!m.isMesh || !m.material) return;
      // Its own copy: a rock fades on its own (owner 01.12.2026: "астероиды при смещении обзора исчезают и появляются").
      m.material = m.material.clone();
      m.userData.own = true;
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
      if (!m.isMesh || !m.material) return;
      m.material.transparent = !solid;
      m.material.opacity = solid ? 1 : value;
      m.material.depthWrite = solid;
    });
  }
  function addFade(THREE, obj) {
    if (!live) return;
    var box = new THREE.Box3().setFromObject(obj);
    var f = { obj: obj, r: box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length() / 2, age: 0, shown: -1, at: null };
    live.fades.push(f);
    setFade(f, 0);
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

  function clear() {
    if (!live) return;
    var scene = live.runtime && live.runtime.scene;
    if (scene) {
      scene.remove(live.group);
      if (live.prev) { scene.background = live.prev.background; scene.fog = live.prev.fog; }
    }
    var cam = live.runtime && live.runtime.camera;
    if (cam && live.prev && live.prev.far) { cam.far = live.prev.far; cam.updateProjectionMatrix(); }
    live.group.traverse(function (o) {
      if (o.geometry && o.userData.own) o.geometry.dispose();
      if (o.material && o.userData.own) o.material.dispose();
    });
    live = null;
  }

  function build(runtime, info) {
    clear();
    var THREE = runtime && runtime.THREE;
    if (!THREE || !runtime.scene || !info || info.maze) return null;
    var scene = runtime.scene;
    var plan = layout(info);
    var group = new THREE.Group();
    group.name = "sector-space";
    group.userData.kind = info.kind;
    scene.add(group);
    var cam = runtime.camera;
    live = { group: group, info: info, plan: plan, rocks: [], pirates: [], bolts: [], fades: [], lurkers: [], runtime: runtime,
      prev: { background: scene.background, fog: scene.fog, far: cam ? cam.far : 0 }, hitCd: 0 };
    if (cam && cam.far < VIEW_FAR) { cam.far = VIEW_FAR; cam.updateProjectionMatrix(); }
    var P = info.palette || {};
    if (P.sky) scene.background = skyTexture(THREE, P.sky[0], P.sky[1]);
    scene.fog = P.fog && P.fog[1] > 0 ? new THREE.Fog(P.nebula || "#000000", P.fog[0], P.fog[1]) : null;
    var light = new THREE.HemisphereLight(P.light || "#ffffff", P.nebula || "#202030", 0.75);
    group.add(light);
    var sun = new THREE.DirectionalLight(P.light || "#ffffff", 0.7);
    sun.position.set(300, 400, 200);
    group.add(sun);
    var mine = live;
    plan.rocks.forEach(function (r) {
      var slot = { x: r.x, y: r.y, z: r.z, r: r.size * 0.45, obj: null, spin: r.spin };
      mine.rocks.push(slot);
      loadGlb(THREE, r.model).then(function (src) {
        if (!src || live !== mine) return;
        var o = src.clone(true);
        fit(THREE, o, r.size);
        tinted(THREE, o, r.tint);
        o.position.set(r.x, r.y, r.z);
        o.rotation.set(r.rx, r.ry, r.rz);
        o.name = "sector-rock";
        group.add(o);
        slot.obj = o;
        addFade(THREE, o);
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
        loadGlb(THREE, model).then(function (src) {
          if (!src || live !== mine) return;
          var o = src.clone(true);
          fit(THREE, o, f.size);
          tinted(THREE, o, "#3a3634");
          holder.add(o);
          addFade(THREE, holder);
        });
        mine.rocks.push({ x: f.x, y: f.y, z: f.z, r: f.size * 0.35, obj: holder, spin: 0 });
        return;
      }
      loadGlb(THREE, f.model).then(function (src) {
        if (!src || live !== mine) return;
        var o = src.clone(true);
        fit(THREE, o, f.size);
        tinted(THREE, o, null);
        o.position.set(f.x, f.y, f.z);
        o.name = "sector-" + f.kind;
        group.add(o);
        addFade(THREE, o);
      });
      if (f.kind === "giant") mine.rocks.push({ x: f.x, y: f.y, z: f.z, r: f.size * 0.45, obj: null, spin: 0 });
    });
    buildLurkers(THREE, mine, group);
    // Pirates «Жанжак».
    for (var i = 0; i < plan.pirates; i += 1) {
      var a = i * 2.1;
      var pir = { x: Math.cos(a) * 340, y: 30 + i * 12, z: ARRIVAL.z - 300 + Math.sin(a) * 200, hp: 3, cd: 2 + i * 0.7, obj: null, phase: a };
      mine.pirates.push(pir);
      (function (p) {
        loadGlb(THREE, PIRATE_MODEL).then(function (src) {
          if (!src || live !== mine || p.hp <= 0) return;
          var o = src.clone(true);
          fit(THREE, o, 14);
          tinted(THREE, o, "#c8c0a8");
          o.name = "sector-pirate";
          group.add(o);
          p.obj = o;
        });
      })(pir);
    }
    return { kind: info.kind, rocks: plan.rocks.length, features: plan.features.length, pirates: plan.pirates };
  }

  // ---- Hidden Tufa (IDEA-049) ----------------------------------------------------------------------------------
  function buildLurkers(THREE, mine, group) {
    (mine.plan.lurkers || []).forEach(function (L) {
      var holder = new THREE.Group();
      holder.position.set(L.x, L.y, L.z);
      holder.rotation.set(L.rx, L.ry, L.rz);
      holder.name = "sector-lurker";
      group.add(holder);
      var lk = { x: L.x, y: L.y, z: L.z, size: L.size, state: "hidden", t: 0, hp: LURKER.hp, cd: 1.5, obj: holder, parts: [], morph: null,
        phase: Math.atan2(L.z - ARRIVAL.z, L.x - ARRIVAL.x), tmp: new THREE.Object3D(), ready: false };
      // While hidden it is a rock: the ship bumps off it.
      lk.slot = { x: L.x, y: L.y, z: L.z, r: L.size * 0.45, obj: null, spin: 0, lurker: true };
      mine.rocks.push(lk.slot);
      mine.lurkers.push(lk);
      Promise.all([loadGlb(THREE, LURKER_ROCK), loadGlb(THREE, PIRATE_MODEL)]).then(function (res) {
        if (!res[0] || !res[1] || live !== mine) return;
        dressLurker(THREE, lk, res[0], res[1], L);
      });
    });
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

  function updateLurkers(dt, THREE, ship, D) {
    live.lurkers.forEach(function (lk) {
      if (lk.hp <= 0) return;
      var d = Math.hypot(ship.position.x - lk.x, ship.position.y - lk.y, ship.position.z - lk.z);
      if (lk.state === "hidden") {
        if (lurkerWakes(d, false)) wakeLurker(lk);
        return;
      }
      // Turn its nose (+z) to the ship.
      lk.tmp.position.copy(lk.obj.position);
      lk.tmp.lookAt(ship.position);
      lk.obj.quaternion.slerp(lk.tmp.quaternion, Math.min(1, dt * (lk.state === "unfolding" ? 0.9 : 3)));
      if (lk.state === "unfolding") {
        lk.t += dt;
        poseLurker(lk, Math.min(lk.t, LURKER.unfold));
        if (lk.t >= LURKER.unfold) lk.state = "awake";
        return;
      }
      // Awake: it circles close to the ship and shoots.
      lk.phase += dt * 0.4;
      var tx = ship.position.x + Math.cos(lk.phase) * LURKER.orbit, ty = ship.position.y + 15, tz = ship.position.z + Math.sin(lk.phase) * LURKER.orbit;
      var k = Math.min(1, dt * 0.5);
      lk.x += (tx - lk.x) * k; lk.y += (ty - lk.y) * k; lk.z += (tz - lk.z) * k;
      lk.obj.position.set(lk.x, lk.y, lk.z);
      lk.slot.x = lk.x; lk.slot.y = lk.y; lk.slot.z = lk.z;
      lk.cd -= dt;
      if (lk.cd <= 0 && d < 260) {
        lk.cd = LURKER.fire + Math.random() * 0.6;
        bolt(THREE, lk.obj.position.clone(), ship.position.clone(), 0xb6ff5a);
        if (D && Math.random() < 0.5) {
          D.hit({ z: Math.random() < 0.5 ? -1 : 1, x: 0, power: 8 });
          say("TUFA СТРЕЛЯЕТ · корпус " + Math.round(D.effects().hull) + "%");
        }
      }
    });
  }

  function shipInfo() {
    var D = root.BCMShipDamage;
    return D && D.shipInfo ? D.shipInfo() : {};
  }
  function say(text) {
    var status = root.document && root.document.querySelector(".bcm-mini-sim-status");
    if (status) status.textContent = text;
  }

  function bolt(THREE, from, to, color) {
    if (!live) return;
    var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.9 }));
    line.userData.own = true;
    live.group.add(line);
    live.bolts.push({ line: line, life: 0.2 });
  }

  function update(dt) {
    if (!live || !live.runtime) return;
    live.frames = (live.frames || 0) + 1;
    var rt = live.runtime, THREE = rt.THREE, ship = rt.ship;
    if (!ship || !ship.position) return;
    var D = root.BCMShipDamage;
    live.hitCd = Math.max(0, live.hitCd - dt);
    // Distance and age fade (VIEW_FAR): measured from the camera, by the far side of each thing.
    var eye = rt.camera ? rt.camera.getWorldPosition(new THREE.Vector3()) : ship.position;
    live.fades.forEach(function (f) {
      f.age += dt;
      var p = f.obj.getWorldPosition(f.at || (f.at = new THREE.Vector3()));
      var far = p.distanceTo(eye) + f.r;
      setFade(f, (1 - smooth(FADE_FROM, FADE_TO, far)) * smooth(0, BIRTH, f.age));
    });
    // Rocks turn slowly; the ship bumps off them and the hit costs the ship (by speed).
    live.rocks.forEach(function (r) {
      if (r.obj && r.spin) r.obj.rotation.y += r.spin * dt;
      var dx = ship.position.x - r.x, dy = ship.position.y - r.y, dz = ship.position.z - r.z;
      var d = Math.hypot(dx, dy, dz);
      var reach = r.r + 3;
      if (d >= reach || d < 1e-3) return;
      ship.position.set(r.x + dx / d * reach, r.y + dy / d * reach, r.z + dz / d * reach);
      var speed = ship.velocity ? ship.velocity.length() : 0;
      if (ship.velocity) ship.velocity.multiplyScalar(-0.3);
      if (D && live.hitCd <= 0 && speed > 3) {
        live.hitCd = 0.8;
        D.hit({ z: -1, x: 0, power: Math.min(40, speed * 1.6) });
        say("УДАР О КАМЕНЬ · корпус " + Math.round(D.effects().hull) + "%");
      }
    });
    // Pirates: they circle; an armed ship weaker than them they close on and shoot.
    var alive = live.pirates.filter(function (p) { return p.hp > 0; });
    var attack = piratesAttack(shipInfo(), alive.length);
    alive.forEach(function (p) {
      p.phase += dt * 0.3;
      var tx, ty, tz;
      if (attack) {
        tx = ship.position.x + Math.cos(p.phase * 2) * 110; ty = ship.position.y + 20; tz = ship.position.z + Math.sin(p.phase * 2) * 110;
      } else {
        tx = Math.cos(p.phase) * 340; ty = 30; tz = ARRIVAL.z - 300 + Math.sin(p.phase) * 220;
      }
      var k = Math.min(1, dt * 0.6);
      p.x += (tx - p.x) * k; p.y += (ty - p.y) * k; p.z += (tz - p.z) * k;
      if (p.obj) { p.obj.position.set(p.x, p.y, p.z); p.obj.lookAt(attack ? ship.position : new THREE.Vector3(tx, ty, tz)); }
      if (!attack) return;
      p.cd -= dt;
      var dist = Math.hypot(ship.position.x - p.x, ship.position.y - p.y, ship.position.z - p.z);
      if (p.cd <= 0 && dist < 260) {
        p.cd = 1.6 + Math.random() * 0.8;
        bolt(THREE, new THREE.Vector3(p.x, p.y, p.z), ship.position.clone(), 0xff5a3a);
        if (D && Math.random() < 0.55) {
          D.hit({ z: Math.random() < 0.5 ? -1 : 1, x: 0, power: 9 });
          say("ЖАНЖАК СТРЕЛЯЕТ · корпус " + Math.round(D.effects().hull) + "%");
        }
      }
    });
    updateLurkers(dt, THREE, ship, D);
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
    live.pirates.forEach(function (p) {
      if (p.hp <= 0) return;
      var vx = p.x - d.from.x, vy = p.y - d.from.y, vz = p.z - d.from.z;
      var t = vx * d.dir.x + vy * d.dir.y + vz * d.dir.z;
      if (t < 0 || t > 260) return;
      var miss = Math.hypot(vx - d.dir.x * t, vy - d.dir.y * t, vz - d.dir.z * t);
      if (miss > 9) return;
      p.hp -= 1;
      if (p.hp > 0) { say("ПОПАДАНИЕ ПО ЖАНЖАК"); return; }
      if (p.obj) live.group.remove(p.obj);
      var D = root.BCMShipDamage;
      var kits = D && D.addToolkits ? D.addToolkits(1, "pirate") : null;
      say("ПИРАТ СБИТ" + (kits != null ? " · +1 toolkit (в грузе " + kits + ")" : ""));
    });
  }
  function onShotLurkers(event) {
    if (!live) return;
    var d = event && event.detail;
    if (!d || !d.from || !d.dir) return;
    live.lurkers.forEach(function (lk) {
      if (lk.hp <= 0) return;
      var vx = lk.x - d.from.x, vy = lk.y - d.from.y, vz = lk.z - d.from.z;
      var t = vx * d.dir.x + vy * d.dir.y + vz * d.dir.z;
      if (t < 0 || t > 400) return;
      if (Math.hypot(vx - d.dir.x * t, vy - d.dir.y * t, vz - d.dir.z * t) > lk.size * 0.5) return;
      if (lurkerWakes(Infinity, true)) wakeLurker(lk);
      lk.hp -= 1;
      if (lk.hp > 0) { say("ПОПАДАНИЕ ПО TUFA · " + lk.hp + "/" + LURKER.hp); return; }
      if (lk.obj.parent) lk.obj.parent.remove(lk.obj);
      lk.slot.r = 0;
      var D = root.BCMShipDamage;
      var kits = D && D.addToolkits ? D.addToolkits(1, "tufa") : null;
      say("TUFA СБИТ" + (kits != null ? " · +1 toolkit (в грузе " + kits + ")" : ""));
    });
  }
  if (root.addEventListener) root.addEventListener("bcm:ship-shot", onShot);
  if (root.addEventListener) root.addEventListener("bcm:ship-shot", onShotLurkers);

  root.BCMSectorSpace = {
    ARRIVAL: ARRIVAL,
    layout: layout,
    piratesAttack: piratesAttack,
    LURKER: LURKER,
    unfoldAt: unfoldAt,
    lurkerWakes: lurkerWakes,
    build: build,
    clear: clear,
    update: update,
    current: function () {
      if (!live) return null;
      var alive = live.pirates.filter(function (p) { return p.hp > 0; });
      var ship = live.runtime && live.runtime.ship;
      var near = ship && ship.position ? alive.reduce(function (m, p) { return Math.min(m, Math.hypot(ship.position.x - p.x, ship.position.y - p.y, ship.position.z - p.z)); }, Infinity) : null;
      return { kind: live.info.kind, rocks: live.rocks.length, placed: live.rocks.filter(function (r) { return r.obj; }).length, pirates: alive.length,
        frames: live.frames || 0, attack: piratesAttack(shipInfo(), alive.length), nearest: near === Infinity ? null : Math.round(near),
        lurkers: live.lurkers.map(function (lk) { return { state: lk.state, hp: lk.hp, t: +lk.t.toFixed(2), ready: lk.ready, x: Math.round(lk.x), y: Math.round(lk.y), z: Math.round(lk.z), size: Math.round(lk.size) }; }) };
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
