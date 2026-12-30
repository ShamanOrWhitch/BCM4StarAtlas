/*
 * BCMStarBase — a star base planned from the sector's seed (owner 24.11.2026: "сектора со звёздными
 * базами в стиле Descent ко всем системам … нужны сектора с разными звёздными базами"). Descent is a
 * genre reference only: no code, models or art from it. Our own modular bases from plain shapes, in
 * the style of the sector's faction, light enough for a weak PC (8–48 meshes, shared materials).
 *
 *   seedFor(x, y)            → the sector's seed (same cell, same base)
 *   plan(seed, faction)      → { parts: [{ shape, size, pos, rot, mat }], lights, radius } — pure
 *   build(THREE, plan)       → THREE.Group named "star-base"
 *
 * Styles:
 *   ONI   — rounded: a sphere core, tori, curved petals; violet and teal
 *   MUD   — blocky industry: a box hull, gantries, cargo pods, a red beacon; rust and steel
 *   Ustur — gold symmetry: an octahedral core, a star crown of rings and rays
 *   MRZ   — (no faction) patched: mixed salvaged modules, uneven, yellow hazard lights
 */
(function (root) {
  "use strict";

  function seedFor(x, y) {
    let h = 2166136261 >>> 0;
    const s = Number(x) + "," + Number(y);
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const PALETTE = {
    ONI: { hull: "#3a3f6e", trim: "#9a7cff", glow: "#58ffd0", dark: "#1a1d33" },
    MUD: { hull: "#6b5a4e", trim: "#a0a4a8", glow: "#ff4a3a", dark: "#2a2420" },
    Ustur: { hull: "#c9a24a", trim: "#f4e3bd", glow: "#7fc8ff", dark: "#4a3a1a" },
    MRZ: { hull: "#5a6068", trim: "#8a7a5a", glow: "#ffd23a", dark: "#22262a" }
  };

  function r1(v) { return Math.round(v * 100) / 100; }

  function plan(seed, faction) {
    const style = faction === "ONI" || faction === "MUD" || faction === "Ustur" ? faction : "MRZ";
    const rand = rng(seed);
    const pick = (a, b) => a + rand() * (b - a);
    const parts = [];
    let lights = 0;
    const add = (shape, size, pos, rot, mat) => {
      parts.push({ shape, size: size.map(r1), pos: pos.map(r1), rot: (rot || [0, 0, 0]).map(r1), mat });
      if (mat === "glow") lights += 1;
    };

    if (style === "ONI") {
      const core = pick(7, 11);
      add("sphere", [core], [0, 0, 0], null, "hull");
      const rings = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < rings; i += 1) {
        add("torus", [core * (1.5 + i * 0.6), pick(0.6, 1.2)], [0, pick(-2, 2), 0], [Math.PI / 2 + pick(-0.4, 0.4), 0, pick(-0.3, 0.3)], i % 2 ? "trim" : "hull");
      }
      const petals = 3 + Math.floor(rand() * 4);
      for (let i = 0; i < petals; i += 1) {
        const a = (i / petals) * Math.PI * 2;
        const d = core * pick(1.4, 2.2);
        add("sphere", [pick(1.6, 3)], [Math.cos(a) * d, pick(-3, 3), Math.sin(a) * d], null, "trim");
        add("sphere", [0.7], [Math.cos(a) * (d + 2.5), 0, Math.sin(a) * (d + 2.5)], null, "glow");
      }
      add("cylinder", [0.5, core * 2.6], [0, core * 1.4, 0], null, "trim");
      add("sphere", [1.1], [0, core * 2.7, 0], null, "glow");
    } else if (style === "MUD") {
      const len = pick(22, 34);
      add("box", [len, pick(6, 9), pick(8, 12)], [0, 0, 0], null, "hull");
      const decks = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < decks; i += 1) {
        add("box", [pick(6, 10), pick(3, 6), pick(5, 8)], [pick(-len / 3, len / 3), pick(5, 8), pick(-2, 2)], null, i % 2 ? "trim" : "hull");
      }
      const gantries = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < gantries; i += 1) {
        const x = -len / 2 + (i + 0.5) * (len / gantries);
        add("box", [1.2, 1.2, pick(14, 22)], [x, -2, 0], null, "trim");
        add("box", [pick(3, 4), pick(3, 4), pick(3, 5)], [x, -2, pick(8, 11) * (i % 2 ? 1 : -1)], null, "dark");
      }
      add("cylinder", [pick(2.5, 4), pick(8, 14)], [len / 2 + 3, 0, 0], [0, 0, Math.PI / 2], "dark");
      add("box", [0.8, 9, 0.8], [-len / 3, 9, 0], null, "trim");
      add("sphere", [0.9], [-len / 3, 14, 0], null, "glow");
      add("sphere", [0.7], [len / 2 + 9, 0, 0], null, "glow");
      add("sphere", [0.6], [0, -5, 6], null, "glow");
    } else if (style === "Ustur") {
      const core = pick(6, 9);
      add("octa", [core], [0, 0, 0], [0, pick(0, 1), 0], "hull");
      add("ring", [core * 1.7, core * 2.1], [0, 0, 0], [Math.PI / 2, 0, 0], "trim");
      add("ring", [core * 2.6, core * 2.8], [0, 0, 0], [Math.PI / 2, 0, 0], "hull");
      const rays = 5 + Math.floor(rand() * 4);
      for (let i = 0; i < rays; i += 1) {
        const a = (i / rays) * Math.PI * 2;
        add("box", [core * 1.4, 0.7, 0.7], [Math.cos(a) * core * 2.1, 0, Math.sin(a) * core * 2.1], [0, -a, 0], "trim");
        add("octa", [1.1], [Math.cos(a) * core * 3, 0, Math.sin(a) * core * 3], null, "glow");
      }
      add("octa", [core * 0.45], [0, core * 1.6, 0], null, "glow");
      add("octa", [core * 0.45], [0, -core * 1.6, 0], null, "trim");
    } else {
      // MRZ: whatever was salvaged — a cylinder spine with mismatched modules bolted on.
      const spine = pick(18, 30);
      add("cylinder", [pick(2.5, 4), spine], [0, 0, 0], [0, 0, Math.PI / 2], "hull");
      const mods = 4 + Math.floor(rand() * 5);
      for (let i = 0; i < mods; i += 1) {
        const x = pick(-spine / 2, spine / 2);
        const side = rand() < 0.5 ? -1 : 1;
        const kind = rand();
        if (kind < 0.4) add("box", [pick(3, 7), pick(3, 6), pick(3, 7)], [x, pick(-2, 4), side * pick(4, 7)], [0, pick(-0.5, 0.5), 0], rand() < 0.5 ? "hull" : "dark");
        else if (kind < 0.7) add("cylinder", [pick(1.5, 3), pick(4, 8)], [x, side * pick(4, 6), 0], null, "trim");
        else add("sphere", [pick(2, 3.5)], [x, pick(-3, 3), side * pick(4, 6)], null, "hull");
      }
      add("box", [pick(10, 16), 0.3, pick(5, 8)], [0, pick(6, 9), 0], [0, 0, pick(-0.2, 0.2)], "trim");
      add("sphere", [0.7], [spine / 2 + 1, 0, 0], null, "glow");
      add("sphere", [0.7], [-spine / 2 - 1, 0, 0], null, "glow");
      if (rand() < 0.7) add("sphere", [0.6], [0, 8, 0], null, "glow");
    }
    let radius = 0;
    parts.forEach((p) => { radius = Math.max(radius, Math.hypot(p.pos[0], p.pos[1], p.pos[2]) + Math.max.apply(null, p.size)); });
    return { style, seed: seed >>> 0, parts, lights, radius: r1(radius), palette: PALETTE[style] };
  }

  function build(THREE, plan) {
    const group = new THREE.Group();
    group.name = "star-base";
    group.userData.style = plan.style;
    const mats = {
      hull: new THREE.MeshStandardMaterial({ color: plan.palette.hull, roughness: 0.55, metalness: 0.6 }),
      trim: new THREE.MeshStandardMaterial({ color: plan.palette.trim, roughness: 0.45, metalness: 0.7 }),
      dark: new THREE.MeshStandardMaterial({ color: plan.palette.dark, roughness: 0.8, metalness: 0.4 }),
      glow: new THREE.MeshBasicMaterial({ color: plan.palette.glow })
    };
    const geo = (p) => {
      const s = p.size;
      if (p.shape === "sphere") return new THREE.SphereGeometry(s[0], 14, 10);
      if (p.shape === "torus") return new THREE.TorusGeometry(s[0], s[1], 8, 32);
      if (p.shape === "ring") return new THREE.RingGeometry(s[0], s[1], 40);
      if (p.shape === "cylinder") return new THREE.CylinderGeometry(s[0], s[0], s[1], 12);
      if (p.shape === "octa") return new THREE.OctahedronGeometry(s[0], 0);
      return new THREE.BoxGeometry(s[0], s[1], s[2]);
    };
    plan.parts.forEach((p) => {
      const mesh = new THREE.Mesh(geo(p), mats[p.mat] || mats.hull);
      if (p.shape === "ring") mesh.material = new THREE.MeshStandardMaterial({ color: plan.palette[p.mat] || plan.palette.trim, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
      mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
      mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      group.add(mesh);
    });
    return group;
  }

  /* A free port made of ships (owner 30.12.2026 on Free Harbors: "some rubbish instead of our ships… some roundels with propellers; nearer to the lore").
     A neutral haven of the years of war with no owner of its own: nobody built a station, the ships moored to one another and stayed. A titan is the
     mainland, two big ones lie along it, small ones hang on their sides like boats, strings of lamps go from mast to mast, and somebody is always
     coming or leaving. The open lore (lore.staratlas.com, Other Faction Alignments): Jorvik are outlaws and pirates of the medium and high risk zones who
     build their ships themselves, so the hulls here are mended with plates of other colours. Only the hulls of our own fleet; each is poured into one mesh, so the whole port costs about twenty draws.
     [file under mesh/ships/, length, x, y, z, turn] */
  const MOORED = [
    ["Titan/rainbow_phi_v1_2/rainbow_phi.glb", 104, 0, 0, -34, 0.5], ["Large/rainbow_arc_v1/rainbow_arc.glb", 62, -10, -13, 8, 0.35], ["Large/opal_bitboat/opal_bitboat.glb", 46, 34, 12, 4, 1.2],
    ["lod/armstrong_imp_lod1.glb", 30, -46, -4, -8, 0.8], ["lod/calico_evac_lod1.glb", 15, -20, 3, 16, 0.2], ["lod/calico_enforcer_lod1.glb", 18, 12, -6, 24, 0.5], ["lod/imp_tap_lod1.glb", 14, -36, -14, 18, -0.4], ["lod/calico_hero_lod1.glb", 12, 27, -3, 26, 0.9]
  ];
  // [file, length, half width of its road, height, seconds for a round, where on it at first]
  const TRAFFIC = [["lod/pearce_f4_lod1.glb", 8, 74, 16, 70, 0], ["lod/fimbul_mamba_lod1.glb", 7, 92, 26, 88, 0.35], ["lod/calico_evac_lod1.glb", 9, 60, -20, 96, 0.62], ["lod/calico_hero_lod1.glb", 7, 84, 8, 78, 0.8]];
  const LAMPS = [[[-46, 6, -8], [-14, 14, -4]], [[-14, 14, -4], [34, 24, 4]], [[34, 24, 4], [27, 1, 26]], [[-46, 6, -8], [-36, -8, 18]], [[-36, -8, 18], [-20, 8, 16]], [[-20, 8, 16], [12, 0, 24]], [[12, 0, 24], [27, 1, 26]]];
  const GARLAND = [[1, 0.78, 0.42], [1, 0.35, 0.3], [0.45, 1, 0.6], [0.5, 0.75, 1], [1, 0.9, 0.75]];

  /* What the parts are painted with, by the names in the files (their own colours there are plain white). Dark on purpose: the light of two suns falls on them. */
  const PAINT = [[/glass|window|cockpit/i, 0x1c4a63], [/glow|light|lamp|neon/i, 0xffd9a0, 1], [/thrust|engine|flame|exhaust/i, 0x6fc4ff, 1], [/dark|black|bay|interior/i, 0x15181e], [/red|orange/i, 0x6e1d18], [/blue|teal/i, 0x1d4256], [/green|emerald/i, 0x1f4a35], [/gold|yellow|brass/i, 0x5c4a22], [/panel|trim|plate|gray|grey|steel/i, 0x343b46], [/silver|white|hull/i, 0x59616d]], MENDED = [[0.30, 0.13, 0.08], [0.09, 0.22, 0.24], [0.27, 0.24, 0.18], [0.13, 0.15, 0.20]];
  function meshUrl(rel) {
    const config = root.BCMMiniSimConfig || {}, want = "mesh/ships/" + rel, hit = (Array.isArray(config.assets) ? config.assets : []).find((a) => a && a.url && String(a.name || "").replace(/\\/g, "/") === want);
    if (hit) return String(hit.url);
    const script = root.document && root.document.querySelector ? root.document.querySelector("script[src*='mini-sim/assets/js/']") : null;
    return script ? String(script.src).split("/assets/js/")[0] + "/assets/" + want : "";
  }

  /** Ships of real size may not stand in one another (owner 30.12.2026: "some ships stand one in the other"). list: { x, y, z, turn, size: {x, y, z} } from the
      biggest to the smallest; of two that meet the smaller one is moved, the shortest way out of the other, gap metres clear. Boxes, turned about the upright. */
  function apart(list, gap = 2.5) {
    const axes = (o) => [[Math.cos(o.turn), -Math.sin(o.turn)], [Math.sin(o.turn), Math.cos(o.turn)]], reach = (o, [x, z]) => { const [a, b] = axes(o); return Math.abs(a[0] * x + a[1] * z) * o.size.x / 2 + Math.abs(b[0] * x + b[1] * z) * o.size.z / 2; };
    const out = (a, b) => { const high = (a.size.y + b.size.y) / 2 + gap - Math.abs(a.y - b.y); if (high <= 0) return null; let best = [high * 1.6, 0, (b.y < a.y ? -1 : 1) * high, 0];   // above or below only when it is much nearer
      for (const [x, z] of [...axes(a), ...axes(b)]) { const d = (b.x - a.x) * x + (b.z - a.z) * z, deep = reach(a, [x, z]) + reach(b, [x, z]) + gap - Math.abs(d); if (deep <= 0) return null; const way = d < 0 ? -1 : 1; if (deep < best[0]) best = [deep, x * way * deep, 0, z * way * deep]; } return best; };
    for (let round = 0; round < 60; round += 1) { let met = false; for (let i = 1; i < list.length; i += 1) for (let j = 0; j < i; j += 1) { const m = out(list[j], list[i]); if (!m) continue; met = true; list[i].x += m[1] * 1.01; list[i].y += m[2] * 1.01; list[i].z += m[3] * 1.01; } if (!met) return list; }
    return list;
  }

  /** The whole hull in one mesh: the colours of its parts go into its points. A hull with pictures of its own keeps them. */
  function pour(THREE, scene, length) {
    const P = [], N = [], C = [], UV = [], a = new THREE.Vector3(), m3 = new THREE.Matrix3(), box = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()), cell = Math.max(box.x, box.y, box.z) / 16 || 1, mix = new THREE.Color(); let skin = null; scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, one = Array.isArray(o.material) ? o.material[0] : o.material, name = String(one && one.name || "") + " " + o.name, paint = PAINT.find((x) => x[0].test(name)) || PAINT[PAINT.length - 1], own = g.attributes.color, unit = own && own.normalized ? 1 / (own.array.BYTES_PER_ELEMENT === 1 ? 255 : 65535) : 1; mix.setHex(paint[1]); const c = { r: mix.r, g: mix.g, b: mix.b };
      if (!g.attributes.normal) g.computeVertexNormals(); if (one && one.map) skin = one; m3.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < g.attributes.position.count; i += 1) { a.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrixWorld); P.push(a.x, a.y, a.z); a.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(m3).normalize(); N.push(a.x, a.y, a.z); if (paint[2]) C.push(c.r, c.g, c.b); else { const t0 = P.length - 3 - (i % 3) * 3, h = Math.abs(Math.sin(Math.floor(P[t0] / cell) * 12.9898 + Math.floor(P[t0 + 1] / cell) * 78.233 + Math.floor(P[t0 + 2] / cell) * 37.719) * 43758.5453) % 1, k = own ? 0.38 : 0.85 + h * 0.3, r = own ? own.getX(i) * unit * k : c.r * k, q = own ? own.getY(i) * unit * k : c.g * k, b = own ? own.getZ(i) * unit * k : c.b * k, m = h > 0.86 ? MENDED[Math.floor(h * 1000) % MENDED.length] : null; C.push(m ? m[0] : r, m ? m[1] : q, m ? m[2] : b); } if (g.attributes.uv) UV.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i)); }
    });
    if (!P.length) return null; const g = new THREE.BufferGeometry(), pictured = !!skin && UV.length * 3 === P.length * 2; g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    if (pictured) g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); else g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeBoundingBox(); const d = g.boundingBox.getSize(new THREE.Vector3()), k = length / Math.max(d.x, d.y, d.z); g.boundingBox.getCenter(a); g.translate(-a.x, -a.y, -a.z); g.scale(k, k, k); if (d.z > d.x) g.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(g, pictured ? new THREE.MeshStandardMaterial({ map: skin.map, emissiveMap: skin.emissiveMap || null, color: 0x8a8f98, emissive: skin.emissiveMap ? 0xffffff : 0x10161f, roughness: 0.7, metalness: 0.1 }) : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x070a10 })); mesh.userData.size = { x: Math.max(d.x, d.z) * k, y: d.y * k, z: Math.min(d.x, d.z) * k }; return mesh;
  }

  /** Lamps as points of one cloud. list: [[x, y, z, r, g, b], …] */
  let round = null;
  function dot(THREE) { if (round || !root.document || !root.document.createElement) return round; const c = root.document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext && c.getContext("2d"); if (!x || !x.createRadialGradient) return null; const g = x.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); round = c; return round; }
  function lamps(THREE, list, size) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([].concat(...list.map((l) => l.slice(0, 3))), 3)); g.setAttribute("color", new THREE.Float32BufferAttribute([].concat(...list.map((l) => l.slice(3, 6))), 3)); const c = dot(THREE), look = { size: c ? size * 1.7 : size, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }; if (c) look.map = new THREE.CanvasTexture(c); return new THREE.Points(g, new THREE.PointsMaterial(look)); }

  function port(THREE, given) {
    const load = given || ((url) => new Promise((done) => { if (!url || !THREE.GLTFLoader) return done(null); try { new THREE.GLTFLoader().load(url, (g) => done(g && g.scene), undefined, () => done(null)); } catch (e) { done(null); } }));
    const group = new THREE.Group(), rand = rng(26), string = [], movers = []; group.name = "star-base"; group.userData.style = "port"; let t = 0, gone = false; group.userData.ships = 0;
    for (const [a, b] of LAMPS) { const n = Math.max(6, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1.9)); for (let i = 0; i <= n; i += 1) { const k = i / n, c = GARLAND[(string.length) % GARLAND.length]; string.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * n * 0.16, a[2] + (b[2] - a[2]) * k, c[0], c[1], c[2]]); } }
    const garland = [0, 1].map((k) => lamps(THREE, string.filter((_, i) => i % 2 === k), 1.15)); garland.forEach((x) => { x.name = "port-garland"; group.add(x); });
    const moor = (spec, mover) => Promise.resolve(load(meshUrl(spec[0]))).then((scene) => {
      const ship = scene && !gone ? pour(THREE, scene, spec[1]) : null; if (!ship) return; ship.name = "port-ship"; const s = ship.userData.size;
      // The windows: warm and cold lights where the plates of the hull look aside.
      const pos = ship.geometry.attributes.position, nor = ship.geometry.attributes.normal, w = []; for (let i = 0; i < 4000 && w.length < Math.min(70, 8 + s.x); i += 1) { const j = Math.floor(rand() * pos.count); if (Math.abs(nor.getY(j)) > 0.5) continue; const warm = rand() < 0.75; w.push([pos.getX(j) + nor.getX(j) * 0.12, pos.getY(j), pos.getZ(j) + nor.getZ(j) * 0.12, warm ? 1 : 0.6, warm ? 0.74 : 0.84, warm ? 0.42 : 1]); } if (w.length) ship.add(lamps(THREE, w, Math.max(0.35, Math.min(0.8, s.x / 90))));
      if (mover) { const fire = lamps(THREE, [[-s.x / 2, 0, s.z * 0.2, 0.55, 0.8, 1], [-s.x / 2, 0, -s.z * 0.2, 0.55, 0.8, 1]], 1.6); ship.add(fire); movers.push({ ship, spec }); } else { ship.position.set(spec[2], spec[3], spec[4]); ship.rotation.y = spec[5]; }
      group.add(ship); group.userData.ships += 1;
    }).catch(() => {});
    let wide = 0; const ready = Promise.all([...MOORED.map((x) => moor(x)), ...TRAFFIC.map((x) => moor(x, true))]).then(() => {
      const still = group.children.filter((o) => o.name === "port-ship" && !movers.some((m) => m.ship === o)).map((o) => ({ o, x: o.position.x, y: o.position.y, z: o.position.z, turn: o.rotation.y, size: o.userData.size })).sort((a, b) => b.size.x - a.size.x);
      apart(still); for (const p of still) { p.o.position.set(p.x, p.y, p.z); wide = Math.max(wide, Math.hypot(p.x, p.z) + p.size.x / 2); }
    });
    const place = (x, k) => { const a = k * Math.PI * 2; const far = Math.max(x[2], wide + 8 + (x[2] - 60) * 0.4); return [Math.cos(a) * far, x[3] + Math.sin(a * 2) * 5, Math.sin(a) * (wide ? far : far * 0.6) - 6]; };   // round all that is moored, not through it
    return { group, ready, step(dt) { t += dt; garland.forEach((x, i) => { x.material.opacity = 0.62 + 0.38 * Math.sin(t * 2.1 + i * Math.PI); }); for (const m of movers) { const k = t / m.spec[4] + m.spec[5], p = place(m.spec, k), q = place(m.spec, k + 0.004); m.ship.position.set(p[0], p[1], p[2]); m.ship.rotation.y = Math.atan2(-(q[2] - p[2]), q[0] - p[0]); } }, stop() { gone = true; } };
  }

  root.BCMStarBase = { seedFor, plan, build, port, apart };
})(typeof window !== "undefined" ? window : globalThis);
