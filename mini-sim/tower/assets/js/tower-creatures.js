/*
 * BCMTowerCreatures — creatures on Tower platforms. Owner 16.12.2026: «существа, которые у нас в
 * суперфлексе и в ринге, могут использоваться и в тауэре тоже со своими механиками»; NOW.md Tower:
 * «на разных планетах разные существа, которые сбрасывают игрока с башни».
 *
 * No new creatures: the Ring pig mobs (assets/js/ring-mobs.js, BCMRingMobs) walk a Tower platform
 * exactly as they walk a Ring cell — the platform arc is the cell's offset axis — and keep their
 * own moves: the ice pig slides, the toxic one leaves puddles, the tank fires a shell along the
 * floor, the drill charges, the spider drops from above, the angel swoops, the spiky back can't be
 * stomped. In Tower a hit does not cost health: it throws the Crew off the platform's edge.
 * Landing on a pig from above (except the spiky one) knocks it down and bounces the Crew.
 *
 * Pure maths, no THREE: tower.js draws the sprites and applies the throw.
 *   BCMTowerCreatures.roster(planet)            -> { kinds: [...], name }
 *   BCMTowerCreatures.plan(cells, opts)         -> [{ level, sector, kind, offset, dir }]
 *   BCMTowerCreatures.contact(out, player)      -> null | { type: "stomp" | "knock", dir }
 *   BCMTowerCreatures.mayReturn(offset, players) -> false while a Crew stands where the pig comes back
 *   BCMTowerCreatures.label(kind)               -> Russian name for the status line
 */
(function (root) {
  "use strict";

  // Two or three kinds per planet, matched to the planet's shell (towerShell in tower.js).
  var ROSTER = {
    first: ["base", "amethyst", "toxic"],      // brick: ordinary pigs and the crystal ones
    pearce: ["toxic", "base", "tank"],         // beige rock: poison puddles, shells along the ledge
    ioki: ["spiky", "drill", "angel"],         // dark mountain: spikes, charges, swoops
    fable: ["spider", "angel", "spiky"],       // dark cave mountain: from the ceiling and the air
    opus: ["ice", "spider", "base"],           // ice mountain: sliders on the ice
    akenat: ["tank", "drill", "amethyst"]      // metal wall: armoured pigs
  };
  var NAMES = {
    base: "Свин", spiky: "Шипастый свин", ice: "Ледяной свин", toxic: "Ядовитый свин",
    drill: "Свин-бур", tank: "Свин-танк", spider: "Свин-паук", angel: "Свин-ангел", amethyst: "Аметистовый свин"
  };
  var SURFACES = { platform: true, ice: true, upper: true, rock: true };

  function roster(planet) {
    return { kinds: (ROSTER[planet] || ROSTER.first).slice() };
  }
  function label(kind) { return NAMES[kind] || NAMES.base; }

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // One creature every `gap` floors along the descent route, never on the start or the last floors,
  // never on a lift, a stair step, a door or a crate.
  function plan(cells, opts) {
    var o = opts || {};
    var levels = Number(o.levels) || 40;
    var gap = Math.max(2, Number(o.gap) || 4);
    var kinds = roster(o.planet).kinds;
    var rand = mulberry((Number(o.seed) || 1) ^ 0x9a6e11);
    var list = [];
    (cells || []).forEach(function (c) {
      if (!c || !c.route || c.object || c.stair || c.serviceRoute || !SURFACES[c.surface]) return;
      if (c.level < 3 || c.level > levels - 4) return;
      list.push(c);
    });
    list.sort(function (a, b) { return b.level - a.level || a.sector - b.sector; });
    var out = [], lastLevel = Infinity, n = 0;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (lastLevel - c.level < gap) continue;
      lastLevel = c.level;
      var kind = kinds[n % kinds.length];
      // An ice platform gets the ice pig where the planet has one.
      if (c.surface === "ice" && kinds.indexOf("ice") >= 0) kind = "ice";
      n++;
      out.push({ level: c.level, sector: c.sector, kind: kind, offset: (rand() - 0.5) * 0.8, dir: rand() < 0.5 ? -1 : 1 });
    }
    return out;
  }

  // player: { offset (m along the platform from its centre), y (feet, m above the platform floor), vy }
  function contact(out, player) {
    if (!out || !player) return null;
    var px = Number(player.offset) || 0, py = Number(player.y) || 0, vy = Number(player.vy) || 0;
    var crewTop = py + 1.6;
    var b = out.box;
    if (b && out.hp > 0) {
      var cx = (b.x0 + b.x1) / 2;
      var overlapX = px > b.x0 - 0.3 && px < b.x1 + 0.3;
      var overlapY = py < b.y1 && crewTop > b.y0;
      if (overlapX && overlapY) {
        if (vy < -1.5 && py > b.y1 - 0.4 && out.kind !== "spiky") return { type: "stomp", dir: px < cx ? -1 : 1 };
        if (out.hurts || out.kind === "spiky") return { type: "knock", dir: px < cx ? -1 : 1 };
      }
    }
    var hz = out.hazards || [];
    for (var i = 0; i < hz.length; i++) {
      var h = hz[i];
      if (px > h.x0 && px < h.x1 && py < h.y1 && crewTop > h.y0) {
        return { type: "knock", dir: h.dir ? (h.dir < 0 ? -1 : 1) : (px < (h.x0 + h.x1) / 2 ? -1 : 1) };
      }
    }
    return null;
  }

  // A knocked pig comes back at its own spot, but never on top of a Crew: it waits until the spot is clear.
  var RETURN_GAP = 2.2; // m along the platform: a step or two to react
  function mayReturn(offset, players) {
    var at = Number(offset) || 0;
    return !(players || []).some(function (p) {
      return p && Math.abs(p.offset - at) < RETURN_GAP && p.y > -1.6 && p.y < 3;
    });
  }

  var api = { ROSTER: ROSTER, NAMES: NAMES, roster: roster, label: label, plan: plan, contact: contact, mayReturn: mayReturn };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.BCMTowerCreatures = api;
})(typeof window !== "undefined" ? window : globalThis);
