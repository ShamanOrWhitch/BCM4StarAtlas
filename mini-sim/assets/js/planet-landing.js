/*
 * BCMPlanetLanding — which planet the ship lands on, and which clip the
 * Tower → planet bridge plays (owner 16.11.2026: landing clips per planet,
 * "по примеру посадки на OniCSS").
 *
 * Same order and the same names as First Planet (first-planet/src/game/island/
 * planet.ts resolvePlanetId): URL test switch ?bcm_planet=, session planet,
 * then the SAGE sector the Warp left the ship in. A test keeps the two in
 * step for every sector. Tower passes the result to First Planet, so the clip
 * and the island always show the same planet.
 *
 *   planetId(inputs?)          → "first" | "pearce" | "ioki" | "fable" | "akenat" | "opus" | "orbis" | "battle"
 *   clipFor(towerConfig, id)   → planetTransitions[id] || planetTransition
 */
(function (root) {
  "use strict";

  // The names → planet table is data, kept in planet-ids.js (window.BCMPlanetIds); WordPress loads it first
  // (bcm-planet-landing depends on bcm-planet-ids). Read when asked, so the order of the files cannot leave it undefined.
  var warned = false;
  function idFrom(value) {
    var ids = root.BCMPlanetIds;
    if (ids && typeof ids.idFrom === "function") return ids.idFrom(value);
    if (!warned) {
      warned = true;
      try { console.error("planet-landing: planet-ids.js is not on the page; landing falls back to Akenat"); } catch (e) { /* no console */ }
    }
    return null;
  }

  function pageInputs() {
    var sector = null;
    try {
      var snap = typeof root.BCMDeepSpaceWarpGetReturnSnapshot === "function" ? root.BCMDeepSpaceWarpGetReturnSnapshot() : null;
      sector = snap && snap.current ? snap.current : null;
    } catch (e) {
      sector = null;
    }
    return {
      search: root.location && typeof root.location.search === "string" ? root.location.search : "",
      sessionPlanet: root.BCMMiniSimSession ? root.BCMMiniSimSession.planetId : null,
      sector: sector,
      core: root.BCMSageMapCore || null
    };
  }

  function planetId(inputs) {
    var i = inputs || pageInputs();
    if (i.search) {
      try {
        var fromUrl = idFrom(new URLSearchParams(i.search).get("bcm_planet"));
        if (fromUrl) return fromUrl;
      } catch (e) { /* malformed query */ }
    }
    var fromSession = idFrom(i.sessionPlanet);
    if (fromSession) return fromSession;
    var s = i.sector;
    var core = i.core;
    var lookup = core && typeof core.planetForSector === "function" ? core.planetForSector
      : core && typeof core.systemForSector === "function" ? core.systemForSector : null;
    if (s && s.x != null && s.y != null && isFinite(Number(s.x)) && isFinite(Number(s.y)) && lookup) {
      var hit = lookup.call(core, Number(s.x), Number(s.y));
      var fromSector = idFrom(hit && hit.id);
      if (fromSector) return fromSector;
    }
    return "akenat"; // the start: ONI CSS, landing on Akenat (owner 30.11.2026)
  }

  // Owner 27.12.2026: "через Тауэр пройти и спуститься, и там начнётся". Below Tower lies the open ground of a tale's planet
  // (Free Harbors, tale-ticket.js), not a First Planet island: { id, title }, or null.
  function ground(inputs) {
    var s = (inputs || pageInputs()).sector, lore = s && root.BCMGaliaLore && root.BCMGaliaLore.at ? root.BCMGaliaLore.at(Number(s.x), Number(s.y)) : null;
    var look = lore && root.BCMSectorLook && root.BCMSectorLook.lookFor ? root.BCMSectorLook.lookFor(lore.id) : null;
    return look && look.landing && look.planet && look.planet.tale ? { id: lore.id, title: lore.name } : null;
  }

  function clipFor(config, id) {
    var c = config || {};
    var own = c.planetTransitions && id ? c.planetTransitions[id] : "";
    return String(own || c.planetTransition || "");
  }

  // Tower is a port route, not a mandatory atmospheric flight level.
  function entryMode(id) {
    return idFrom(id) === "orbis" ? "atmosphere" : "tower";
  }

  root.BCMPlanetLanding = { planetId: planetId, ground: ground, clipFor: clipFor, idFrom: idFrom, entryMode: entryMode };
})(typeof window !== "undefined" ? window : globalThis);
