/* Hold kits: which picture of the owner's sheets stands for each post and system in a ship's hold (owner 30.11.2026:
   "ставь нормальные текстуры, а не подсветки, вот листы с дополнительными текстурками для оформления трюмов разных
   кораблей"). The atlases are cut by tools/hold-kits/cut.mjs (hold-kits-atlas.js, mini-sim/assets/hold-kits/*.webp);
   the item numbers below are the numbers on .qa-artifacts/hold-kits/<kit>-index.png.

     BCMHoldKits.kitFor(ship)      the kit of a ship: its own holdKit, else by its catalogue category
     BCMHoldKits.pick(kit, role)   { kit, i } — the picture for a role, from this kit or the general one
     BCMHoldKits.url(kit)          the atlas image of a kit
     BCMHoldKits.atlas             the cut atlases (rects as fractions, y down) */
(function (root) {
  "use strict";
  var script = root.document && root.document.currentScript && root.document.currentScript.src;
  var BASE = script && /js\/hold-kits\.js/.test(String(script)) ? String(script).replace(/js\/hold-kits\.js.*$/, "hold-kits/") : "";

  /**
   * Where a kit's atlas is (owner 30.11.2026 on the live page: "не вижу текстур в корабле"). First the plugin's own
   * list of its assets (BCMMiniSimConfig.assets, the same list the game finds every picture by), then the folder
   * of this script, then any Mini-Sim script on the page (a page that bundles or moves scripts).
   */
  function atlasUrl(file) {
    var cfg = root.BCMMiniSimConfig || {};
    var list = Array.isArray(cfg.assets) ? cfg.assets : [];
    for (var i = 0; i < list.length; i += 1) {
      var a = list[i] || {};
      var key = String(a.relative || a.name || a.url || "").replace(/\\/g, "/");
      if (/hold-kits\//.test(key) && key.split("/").pop().split("?")[0] === file && a.url) return String(a.url);
    }
    if (BASE) return BASE + file;
    var doc = root.document;
    var scripts = doc && doc.querySelectorAll ? doc.querySelectorAll("script[src*='mini-sim/assets/js/']") : [];
    for (var k = 0; k < scripts.length; k += 1) {
      var src = String(scripts[k].src || "");
      var at = src.indexOf("mini-sim/assets/js/");
      if (at >= 0) return src.slice(0, at) + "mini-sim/assets/hold-kits/" + file;
    }
    return "assets/hold-kits/" + file;
  }

  // Roles: the posts (helm, radar, gun, shields), the systems (engine, life support, pump), and dressing.
  // A number is an item of the same kit; { kit, i } borrows one from another kit.
  var ROLES = {
    general: {
      helm: 0, seat: 1, radar: 2, engine: 3, shields: 5, gun: 6, life: 12, pump: 21,
      crates: [13, 14], lamps: [8, 10], pipes: [15, 19], dressing: [4, 7, 11]
    },
    fighter: {
      helm: 2, seat: 3, radar: 11, gun: 15, shields: 12, engine: 9, life: 4, pump: 8,
      crates: [16, 17], lamps: [1, 5], pipes: [19], dressing: [7, 13, 20]
    },
    cargo: {
      helm: 0, seat: 1, radar: 6, gun: 3, shields: 4, engine: 5, life: { kit: "general", i: 12 }, pump: { kit: "general", i: 21 },
      crates: [2, 11], lamps: [8, 9], pipes: [7, 12], dressing: [10]
    },
    science: {
      helm: 6, seat: 21, radar: 2, gun: { kit: "general", i: 6 }, shields: 3, engine: 0, life: 4, pump: 16,
      crates: [8, 19], lamps: [26, 28], pipes: [], dressing: [1, 7, 17]
    },
    alien: {
      helm: 52, radar: 55, gun: 15, shields: 54, engine: 53, life: 59, pump: 32,
      crates: [57, 58], lamps: [45, 46, 47], pipes: [40, 42], dressing: [10, 12]
    },
    stealth: {
      helm: 0, seat: 5, radar: 3, gun: 6, shields: 2, engine: 8, life: 7, pump: 13,
      crates: [20, 21], lamps: [], pipes: [9, 12], dressing: [1, 4]
    }
  };

  // The ship's category (mini-sim/assets/mesh/ships/catalog.json) chooses its hold.
  function kitFor(ship) {
    var own = ship && String(ship.holdKit || "").toLowerCase();
    if (own && ROLES[own]) return own;
    var c = String(ship && ship.category || "").toLowerCase();
    if (/bounty/.test(c)) return "stealth";
    if (/fighter|bomber|combat/.test(c) && !/cargo/.test(c)) return "fighter";
    if (/cargo|freight|mining|haul/.test(c)) return "cargo";
    if (/rescue|support|medic|science|multi/.test(c)) return "science";
    return "general";
  }

  function pick(kit, role) {
    var roles = ROLES[kit] || ROLES.general;
    var v = roles[role];
    if (v === undefined || v === null) v = ROLES.general[role];
    if (v === undefined || v === null) return null;
    return typeof v === "object" && !Array.isArray(v) ? { kit: v.kit, i: v.i } : { kit: kit in ROLES ? kit : "general", i: v };
  }

  root.BCMHoldKits = {
    ROLES: ROLES,
    kitFor: kitFor,
    pick: pick,
    list: function (kit, role) { var r = (ROLES[kit] || ROLES.general)[role]; return Array.isArray(r) ? r.slice() : []; },
    url: function (kit) { var a = (root.BCMHoldKitAtlas || {})[kit]; return a ? atlasUrl(a.file) : ""; },
    get atlas() { return root.BCMHoldKitAtlas || {}; }
  };
})(typeof window !== "undefined" ? window : globalThis);
