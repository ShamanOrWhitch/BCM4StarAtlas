/*
 * BCMSectorKinds — what an open space sector is (owner 29.11.2026: "проработай больше вариаций космических
 * секторов с их seed, потому что gymmy asteroid — просто тестовая секция ближе к началу, их в дальнем космосе
 * быть не должно, там свои текстуры и вообще").
 *
 * Until now every sector without a planet, a station or a lore place opened the same seeded asteroid maze
 * (deep-space-warp.js: else enterAsteroidMaze()). Now:
 *   - the test asteroid (the maze with the gold Ring) is only near the start, within 3 sectors of ONI CSS;
 *   - farther out a sector is one of several kinds, each with its own sky, light, rocks (repository GLBs),
 *     layout and features; kinds come in regions of about 3x3 sectors, so space has areas, not noise;
 *   - towards the centre of the map the kinds turn rougher (Tufa reefs, dead stations, ship graveyards) and
 *     pirates «Жанжак» (IDEA-040) get likelier.
 * Everything comes from the sector's coordinates: the same sector is always the same, with its own seed.
 *
 *   BCMSectorKinds.KINDS            the kinds (pure data)
 *   BCMSectorKinds.at(x, y)         the sector: { kind, title, seed, palette, rocks, layout, features, pirates }
 *   BCMSectorKinds.START            the start sector (ONI CSS), and TEST_RADIUS around it
 * Pure: no THREE, no DOM. Tested in node (scripts/sector-kinds.test.mjs).
 */
(function (root) {
  "use strict";

  var START = { x: -40, y: 30 };
  var TEST_RADIUS = 3;
  var MAP = 50;

  // Rock sets of the repository (mini-sim/assets/mesh/...).
  var ROCKS = {
    variety: ["asteroid_variety/large_01.glb", "asteroid_variety/large_02.glb", "asteroid_variety/medium_01.glb",
      "asteroid_variety/medium_02.glb", "asteroid_variety/medium_03.glb", "asteroid_variety/small_01.glb",
      "asteroid_variety/small_02.glb", "asteroid_variety/small_03.glb"],
    clusters: ["asteroid_clusters_v2/cluster_01.glb", "asteroid_clusters_v2/cluster_02.glb", "asteroid_clusters_v2/cluster_03.glb",
      "asteroid_clusters_v2/cluster_04.glb", "asteroid_clusters_v2/cluster_05.glb", "asteroid_clusters_v2/cluster_06.glb"],
    strange: ["asteroid_strange_shapes/bent.glb", "asteroid_strange_shapes/bilobed.glb", "asteroid_strange_shapes/crater.glb",
      "asteroid_strange_shapes/shard.glb"],
    strange2: ["asteroid_strange_shapes_2/bitten.glb", "asteroid_strange_shapes_2/broken_plate.glb",
      "asteroid_strange_shapes_2/crooked.glb", "asteroid_strange_shapes_2/pitted.glb", "asteroid_strange_shapes_2/saddle.glb"],
    giants: ["asteroid_giants/giant_01.glb", "asteroid_giants/giant_02.glb", "asteroid_giants/giant_03.glb", "asteroid_giants/giant_04.glb"],
    crystals: ["twinsun_pack01/twinsun_pack01/parts/crystal_main_cyan.glb", "twinsun_pack01/twinsun_pack01/parts/crystal_main_violet.glb",
      "twinsun_pack01/twinsun_pack01/parts/crystal_main_amber.glb", "twinsun_pack01/twinsun_pack01/parts/crystal_main_green.glb"]
  };

  /*
   * The kinds. palette: sky top/bottom, nebula tint, light, stars, fog (near, far, in metres; 0 = none).
   * rocks: [set, count range, size range in metres, tint] for the open-sector scene.
   * warpRocks: count per 180 m cell, radius range in metres and model paths for the Warp scene.
   * layout: how the open-sector rocks are laid out.
   * features: extra things of the kind (ship wrecks, crystals, Tufa guardians, one giant).
   */
  var KINDS = {
    "test-asteroid": {
      title: "Тестовый астероид", note: "Учебный астероид с лабиринтом и Ring — только рядом со стартом.",
      maze: true,
      palette: { sky: ["#0b1220", "#05070c"], nebula: "#3a4656", light: "#a9b8c8", stars: "#d6e2ee", fog: [0, 0] },
      rocks: [], layout: "maze", features: {},
      warpRocks: { count: 1, size: [2, 8], models: ROCKS.clusters.concat(ROCKS.variety[4], ROCKS.strange[1], ROCKS.strange2[0]) }
    },
    ice: {
      title: "Ледяное поле", note: "Светлые глыбы льда, иней на камне, холодный свет.",
      palette: { sky: ["#13243a", "#04080f"], nebula: "#2c5a86", light: "#d8ecff", stars: "#eaf4ff", fog: [0, 0] },
      rocks: [["variety", [70, 120], [4, 26], "#d4e8ff"]], layout: "cloud", features: {},
      warpRocks: { count: 2, size: [3, 10], models: ROCKS.variety }
    },
    dust: {
      title: "Пылевой пояс", note: "Плоский пояс бурых камней, пыльная полоса через всё небо.",
      palette: { sky: ["#241a12", "#08060a"], nebula: "#6a4a2c", light: "#ffd9a8", stars: "#f2e2cc", fog: [300, 2200] },
      rocks: [["clusters", [40, 70], [10, 36], "#a8865e"], ["variety", [60, 110], [2, 10], "#8c7258"]], layout: "belt", features: {},
      warpRocks: { count: 3, size: [2, 8], models: ROCKS.clusters.concat(ROCKS.variety) }
    },
    nebula: {
      title: "Туманность", note: "Цветной газ, видно на пару сотен метров. Камни выходят из тумана.",
      palette: { sky: ["#3a1450", "#0a0612"], nebula: "#c04ad8", light: "#f0b8ff", stars: "#ffd8ff", fog: [40, 380] },
      rocks: [["strange", [14, 26], [8, 30], "#b090c0"]], layout: "cloud", features: {},
      warpRocks: { count: 1, size: [4, 12], models: ROCKS.strange }
    },
    crystal: {
      title: "Кристаллический сад", note: "Изогнутые скалы, из них растут светящиеся кристаллы.",
      palette: { sky: ["#10202a", "#04060a"], nebula: "#2a8a8a", light: "#bff6ff", stars: "#d8ffff", fog: [0, 0] },
      rocks: [["strange", [18, 30], [12, 40], "#6c7480"]], layout: "cloud", features: { crystals: [24, 40] },
      warpRocks: { count: 2, size: [5, 13], models: ROCKS.strange.concat(ROCKS.strange2) }
    },
    graveyard: {
      title: "Кладбище кораблей", note: "Обломки кораблей висят среди камней: здесь когда-то был бой.",
      palette: { sky: ["#1a1c20", "#050506"], nebula: "#4a4c52", light: "#d0d4da", stars: "#c8ccd2", fog: [400, 2600] },
      rocks: [["variety", [20, 40], [3, 18], "#6a6660"]], layout: "cloud", features: { wrecks: [14, 26] },
      warpRocks: { count: 1, size: [2, 7], models: ROCKS.variety }
    },
    tufa: {
      title: "Риф Tufa", note: "Минерально-органические скалы-рифы — логово пиратов: среди камней прячутся их корабли Tufa (владелец 08.12.2026: «Tufa это корабли пиратов»).",
      palette: { sky: ["#0f2018", "#040806"], nebula: "#3f7a52", light: "#c8f0c0", stars: "#dcf6d4", fog: [500, 3200] },
      rocks: [["strange2", [26, 44], [14, 60], "#7c9a6c"], ["giants", [1, 3], [90, 160], "#6a8a5c"]], layout: "reef",
      features: { guardians: [3, 7] },
      warpRocks: { count: 3, size: [6, 18], models: ROCKS.strange2 }
    },
    void: {
      title: "Пустота", note: "Почти ничего. Одна гора-астероид размером с город.",
      palette: { sky: ["#030306", "#000000"], nebula: "#14141c", light: "#9aa0b4", stars: "#8890a8", fog: [0, 0] },
      rocks: [["variety", [3, 8], [2, 8], "#5a5a62"]], layout: "single",
      features: { giant: { set: "giants", size: [500, 900] } },
      warpRocks: { count: 1, size: [1, 4], models: ROCKS.variety.slice(-3) }
    },
    derelict: {
      title: "Мёртвая станция", note: "Огромный мёртвый корпус и обломки вокруг. Внутрь — позже (IDEA-035).",
      palette: { sky: ["#181420", "#040306"], nebula: "#5a3a6a", light: "#e0c8ff", stars: "#d8ccf0", fog: [900, 6000] },
      rocks: [["clusters", [10, 20], [10, 30], "#6a6270"]], layout: "cloud",
      features: { hulk: { model: "rainbow-phi", length: 1500 }, wrecks: [6, 12] },
      warpRocks: { count: 2, size: [3, 10], models: ROCKS.clusters.concat(ROCKS.strange2) }
    },
    "asteroid-field": {
      title: "Астероидное поле", note: "Густое поле камней разных размеров и форм.",
      palette: { sky: ["#24212a", "#08070d"], nebula: "#655164", light: "#d8c4bb", stars: "#e8d9d6", fog: [450, 2000] },
      rocks: [["clusters", [65, 100], [6, 22], "#9a8274"], ["variety", [80, 120], [2, 14], "#817480"],
        ["strange", [16, 25], [10, 26], "#918096"], ["strange2", [16, 25], [10, 26], "#94877e"]],
      layout: "cloud", features: {},
      warpRocks: { count: 9, size: [2, 13], models: ROCKS.clusters.concat(ROCKS.variety, ROCKS.strange, ROCKS.strange2) }
    }
  };

  // How likely each far kind is, by how close to the centre of the map the sector is.
  var WEIGHTS = {
    edge: { ice: 3, dust: 3, nebula: 2, void: 1.5, crystal: 1, graveyard: 0.5, tufa: 0.3, derelict: 0.2 },
    middle: { ice: 1, dust: 2, nebula: 2, void: 1, crystal: 2, graveyard: 2, tufa: 2, derelict: 1 },
    centre: { ice: 0.3, dust: 0.5, nebula: 1, void: 1, crystal: 1, graveyard: 3, tufa: 4, derelict: 3 }
  };

  function hash() {
    var h = 2166136261;
    for (var i = 0; i < arguments.length; i++) {
      var v = Math.floor(Number(arguments[i]) || 0) | 0;
      h = Math.imul(h ^ (v & 0xff), 16777619);
      h = Math.imul(h ^ ((v >>> 8) & 0xff), 16777619);
      h = Math.imul(h ^ ((v >>> 16) & 0xff), 16777619);
      h = Math.imul(h ^ (v >>> 24), 16777619);
    }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return h >>> 0;
  }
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

  /** 0 at the centre of the map, 1 at a corner. */
  function centreness(x, y) {
    return Math.min(1, Math.hypot(x, y) / (MAP * Math.SQRT2));
  }

  function pickWeighted(weights, r) {
    var total = 0, k;
    for (k in weights) total += weights[k];
    var at = r * total;
    for (k in weights) { at -= weights[k]; if (at <= 0) return k; }
    return Object.keys(weights)[0];
  }

  function blend(c) {
    // c: 0 centre … 1 corner. Mix the three weight tables.
    var out = {};
    var w = c < 0.5 ? [1 - c / 0.5, c / 0.5, 0] : [0, 1 - (c - 0.5) / 0.5, (c - 0.5) / 0.5];
    var tables = [WEIGHTS.centre, WEIGHTS.middle, WEIGHTS.edge];
    for (var i = 0; i < 3; i++) for (var k in tables[i]) out[k] = (out[k] || 0) + tables[i][k] * w[i];
    return out;
  }

  function range(rand, pair) { return pair[0] + Math.floor(rand() * (pair[1] - pair[0] + 1)); }

  /** The kind id of a sector: regions of about 3x3 sectors, a quarter of sectors differ from their region. */
  function kindAt(x, y) {
    if (Math.max(Math.abs(x - START.x), Math.abs(y - START.y)) <= TEST_RADIUS) return "test-asteroid";
    var weights = blend(centreness(x, y));
    var rx = Math.floor((x + 1000) / 3), ry = Math.floor((y + 1000) / 3);
    var region = seeded(hash(rx, ry, 7));
    var own = seeded(hash(x, y, 11));
    var kind = own() < 0.25 ? pickWeighted(weights, own()) : pickWeighted(weights, region());
    // Some dust regions are dense fields with the same distribution of neighbouring kinds.
    return kind === "dust" && seeded(hash(rx, ry, 31))() < 0.22 ? "asteroid-field" : kind;
  }

  function at(x, y) {
    var sx = Math.round(Number(x) || 0), sy = Math.round(Number(y) || 0);
    var kind = kindAt(sx, sy);
    var K = KINDS[kind];
    var seed = hash(sx, sy, 29);
    var rand = seeded(seed);
    var rocks = (K.rocks || []).map(function (r) {
      return { set: r[0], models: ROCKS[r[0]].slice(), count: range(rand, r[1]), size: r[2].slice(), tint: r[3] };
    });
    var features = {};
    var f = K.features || {};
    if (f.wrecks) features.wrecks = range(rand, f.wrecks);
    if (f.crystals) features.crystals = { count: range(rand, f.crystals), models: ROCKS.crystals.slice() };
    if (f.guardians) features.guardians = { count: range(rand, f.guardians), model: "feist" };
    if (f.giant) features.giant = { model: ROCKS[f.giant.set][Math.floor(rand() * ROCKS[f.giant.set].length)], size: f.giant.size[0] + rand() * (f.giant.size[1] - f.giant.size[0]) };
    if (f.hulk) features.hulk = { model: f.hulk.model, length: f.hulk.length };
    // Pirates «Жанжак» (IDEA-040): not at the start, likelier towards the centre.
    var c = centreness(sx, sy);
    var pirates = K.maze ? 0 : Math.max(0, Math.min(0.7, 0.05 + 0.55 * (1 - c) * (1 - c)));
    return {
      x: sx, y: sy, kind: kind, title: K.title, note: K.note, seed: seed, maze: !!K.maze,
      palette: JSON.parse(JSON.stringify(K.palette)), rocks: rocks, layout: K.layout, features: features,
      pirates: pirates,
      // Each sector turns its look a little: a hue shift of the nebula, a tilt of the belt, a rotation of the sky.
      twist: { hue: (rand() - 0.5) * 30, tilt: (rand() - 0.5) * 0.9, spin: rand() * Math.PI * 2 }
    };
  }

  /**
   * The neighbours seen from a sector (owner 29.11.2026: "учитываем видимость соседних секторов"): every sector
   * within `span` (2) on either axis, in its direction (east +x, north -z, a little up, as sector-look.js does
   * in the Warp), with the glow of its kind; a star, a station or a planet of the Galia map shines brighter.
   * No names: the owner asked for no labels on neighbours (26.11.2026).
   */
  function neighbours(x, y, span) {
    var n = typeof span === "number" ? span : 2;
    var core = root.BCMSageMapCore || null;
    var out = [];
    for (var dy = n; dy >= -n; dy -= 1) for (var dx = -n; dx <= n; dx += 1) {
      if (!dx && !dy) continue;
      var cx = x + dx, cy = y + dy;
      var ring = Math.max(Math.abs(dx), Math.abs(dy));
      var vx = dx, vz = -dy, vy = 0.12 + 0.06 * ring;
      var l = Math.hypot(vx, vy, vz) || 1;
      var kind = kindAt(cx, cy);
      var K = KINDS[kind];
      var bright = null;
      if (core) {
        if (core.cssAt && core.cssAt(cx, cy)) bright = "station";
        else if (core.landmarkAt && core.landmarkAt(cx, cy)) bright = "planet";
        else if (core.starAt && core.starAt(cx, cy)) bright = "star";
      }
      out.push({
        dx: dx, dy: dy, ring: ring, kind: kind, bright: bright,
        dir: { x: vx / l, y: vy / l, z: vz / l },
        glow: bright === "star" ? "#fff2cc" : bright ? K.palette.light : K.palette.nebula
      });
    }
    return out;
  }

  var api = { KINDS: KINDS, ROCKS: ROCKS, START: START, TEST_RADIUS: TEST_RADIUS, at: at, kindAt: kindAt, centreness: centreness, neighbours: neighbours };
  root.BCMSectorKinds = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
