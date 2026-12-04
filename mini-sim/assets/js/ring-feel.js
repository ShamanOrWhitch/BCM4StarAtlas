/* Compatibility bridge only.
 * Character movement and parkour are implemented in Crew Core. This file
 * deliberately contains no physics and may only forward the shared API.
 */
(function (root) {
  "use strict";
  const shared = root.BCMCrewCore && root.BCMCrewCore.motion;
  if (!shared) {
    throw new Error("BCMCrewCore must load before the Ring compatibility bridge");
  }
  root.BCMRingFeel = shared;
  if (typeof module === "object" && module.exports) module.exports = shared;
})(typeof window !== "undefined" ? window : this);
