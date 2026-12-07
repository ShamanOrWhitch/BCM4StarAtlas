/*
 * BCMPlanetIds — which planet a name or a station stands for. Data only: no DOM, no landing behaviour.
 * The one table for the page scripts (Dr Fable's review of 07.12.2026: "выносить надо данные, а не модуль").
 * planet-landing.js (the landing), and in later steps sage-map-core.js, sector-look.js and the Warp mirror, read it.
 * The First Planet bundle keeps its own copy (first-planet/src/game/island/planet.ts, a separate build); every
 * copy is checked against this one in scripts/station-planet-alias-parity.test.mjs.
 *
 *   idFrom(name)  → "first" | "akenat" | "pearce" | "ioki" | "fable" | "opus" | "orbis" | "battle" | null
 *   ids           → the planet ids, once each
 *   aliases()     → a copy of the whole table
 */
(function (root) {
  "use strict";

  var ALIASES = {
    // Owner 30.11.2026: ONI CSS is ONI CSS (the station), its planet is Akenat; Fable is its own planet at [-39, 31].
    first: "first", desert: "first", twinsun: "first", akenat: "akenat", oni: "akenat",
    pearce: "pearce", mud: "pearce", earth: "pearce",
    ioki: "ioki", ustur: "ioki", mars: "ioki",
    fable: "fable",
    opus: "opus", focus: "opus",
    // 26.11.2026 (IDEA-033): Orbis, the sphere planet; First Planet shows the sphere level for it.
    orbis: "orbis", sphere: "orbis",
    // 29.11.2026 (IDEA-035): the faction battle at the centre of the map [0, 0].
    battle: "battle", centre: "battle", center: "battle"
  };

  function idFrom(value) {
    var key = String(value == null ? "" : value).trim().toLowerCase();
    return key && Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : null;
  }

  function aliases() {
    var out = {};
    Object.keys(ALIASES).forEach(function (k) { out[k] = ALIASES[k]; });
    return out;
  }

  var ids = [];
  Object.keys(ALIASES).forEach(function (k) { if (ids.indexOf(ALIASES[k]) < 0) ids.push(ALIASES[k]); });

  root.BCMPlanetIds = Object.freeze({ idFrom: idFrom, aliases: aliases, ids: Object.freeze(ids) });
})(typeof window !== "undefined" ? window : globalThis);
