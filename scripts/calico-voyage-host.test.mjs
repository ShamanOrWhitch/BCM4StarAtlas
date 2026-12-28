import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../mini-sim/assets/js/calico-voyage-host.js", import.meta.url), "utf8");

function fixture() {
  const data = {
    running: true, mode: "closed", overlayHidden: true, browse: false,
    current: { x: -40, y: 30 }, warpOpens: 0, launches: 0,
    sectorProgressed: false, launchSectorProgressed: false, currentSectorId: null,
    startDisabled: false, noStart: false, forced: 0
  };
  const window = {
    BCMiniSimAPI: { getRuntime: () => ({
      running: data.running, root: { querySelector: () => data.browse ? {} : null }
    }) },
    BCMDeepSpaceWarpGetReturnSnapshot: () => ({ mode: data.mode, current: data.current,
      sectorProgressed: data.sectorProgressed, launchSectorProgressed: data.launchSectorProgressed,
      currentSectorId: data.currentSectorId }),
    BCMDeepSpaceWarpState: () => ({ mode: data.mode, overlayHidden: data.overlayHidden }),
    BCMDeepSpaceWarpForceArrival: () => data.forced++,
    BCMSectorKinds: { START: { x: -40, y: 30 } },
    BCMDeepSpaceWarpToggle: () => {
      data.warpOpens++;
      data.mode = "map";
      data.overlayHidden = false;
    },
    document: { querySelector: (selector) => {
      assert.equal(selector, ".bcm-mini-sim .bcm-mini-sim-start:not(.hidden)");
      return data.noStart ? null : { click: () => data.launches++, disabled: data.startDisabled };
    } }
  };
  runInNewContext(script, { window });
  return { data, api: window.BCMCalicoVoyageHost };
}

test("reads only the current sector from stable normal-flight or asteroid snapshots", () => {
  const { data, api } = fixture();
  assert.deepEqual({ ...api.sector() }, { x: -40, y: 30 });
  for (const state of ["map", "tube", "result"]) {
    data.mode = state;
    assert.equal(api.sector(), null);
  }
  data.mode = "closed";
  data.overlayHidden = false;
  assert.equal(api.sector(), null);
  data.overlayHidden = true;
  data.mode = "maze";
  data.current = { x: -39, y: 31 };
  assert.deepEqual({ ...api.sector() }, { x: -39, y: 31 });
  data.current = { x: null, y: 0 };
  assert.equal(api.sector(), null);
  data.current = { x: 0, y: 0 };
  data.running = false;
  assert.equal(api.sector(), null);
});

test("anchors the initial ONI spawn before navigation exists", () => {
  const { data, api } = fixture();
  data.current = null;
  assert.deepEqual({ ...api.sector() }, { x: -40, y: 30 });
  data.sectorProgressed = true;
  assert.equal(api.sector(), null);
  data.sectorProgressed = false;
  data.currentSectorId = "committed-location";
  assert.equal(api.sector(), null);
  data.currentSectorId = null;
  data.mode = "tube";
  assert.equal(api.sector(), null);
});

test("opens the real Warp map without mutating selected sectors or skipping travel", () => {
  const { data, api } = fixture();
  assert.equal(api.openWarp(), true);
  assert.equal(data.warpOpens, 1);
  assert.equal(api.openWarp(), true);
  assert.equal(data.warpOpens, 1);
  data.browse = true;
  assert.equal(api.openWarp(), false);
  assert.equal(data.warpOpens, 1);
  data.mode = "result";
  assert.equal(api.openWarp(), false);
  assert.equal(data.forced, 0);
});

test("takes the current helm or requests native preflight for a fresh session", () => {
  const { data, api } = fixture();
  assert.equal(api.takeHelm(), true);
  assert.equal(data.launches, 0);
  data.running = false;
  assert.equal(api.openWarp(), false);
  assert.equal(api.takeHelm(), true);
  assert.equal(data.launches, 1);
  data.startDisabled = true;
  assert.equal(api.takeHelm(), false);
  data.noStart = true;
  assert.equal(api.takeHelm(), false);
  assert.equal(data.launches, 1);
});

test("hold assets resolve from the plugin URL, not from an Autoptimize cache copy (owner 19.12 live 404)", async () => {
  const { readFileSync } = await import("node:fs");
  const voyage = readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js", import.meta.url), "utf8");
  assert.doesNotMatch(voyage, /voyageScriptURL/);
  assert.match(voyage, /const voyageBase = \(\) => \{\n\s+const g = window\.BCMMiniSimConfig && window\.BCMMiniSimConfig\.gltfLoaderUrl;/);
  const dive = readFileSync(new URL("../mini-sim/assets/js/hull-dive.js", import.meta.url), "utf8");
  assert.match(dive, /new URL\("hull-dive\.js",new URL\(g,location\.href\)\)/);
  const base = new URL("calico-voyage.js", "https://walkingyog.com/wp-content/plugins/mini-sim/assets/js/GLTFLoader.js?ver=1").href;
  assert.equal(new URL("../mesh/ships/medium/calico_evac_v1/calico_evac.glb", base).href,
    "https://walkingyog.com/wp-content/plugins/mini-sim/assets/mesh/ships/medium/calico_evac_v1/calico_evac.glb");
});

test("IDEA-160, D4: the speed of the ship answers to whoever sits at its helm, chosen or default Crew", () => {
  const posts = ["pilot", "navigator", "pilot"], flier = (level, shipSeat) => ({ shipSeat, aptitudes: { Flight: level } });
  let aboard = null, helm = "pilot-2";
  const window = {
    BCMMiniSimConfig: { shipCatalog: [{ id: "two-pilots", crewPosts: posts }, { id: "one-pilot", crewPosts: ["pilot"] }] },
    BCMCrewCore: { crewAboard: (id) => aboard && { shipId: id, players: aboard } }
  };
  for (const name of ["hold-life", "calico-voyage-core"]) runInNewContext(readFileSync(new URL("../mini-sim/assets/js/" + name + ".js", import.meta.url), "utf8"), { window });
  runInNewContext(script, { window });
  const H = window.BCMCalicoVoyageHost;
  assert.equal(H.helmSkill("one-pilot"), 0, "the default list is still on its way");
  aboard = [flier("minor", 0), flier("major", 2)];
  assert.equal(H.helmSkill("one-pilot"), 1);
  H.bindSession({ shipId: "two-pilots", helmCrewId: () => helm });
  assert.equal(H.helmSkill("two-pilots"), 2, "the second pilot is at the helm");
  helm = "pilot-1"; assert.equal(H.helmSkill("two-pilots"), 1);
  aboard = [flier("major", 2)]; assert.equal(H.helmSkill("two-pilots"), 0, "a seat left empty helps nobody");
  // The flight asks this one door, not the raw choice, which may belong to another ship.
  assert.match(readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8"), /const flier=hullHelm\?\.skill \?\? window\.BCMCalicoVoyageHost\?\.helmSkill\?\.\(chosenFlight\.id\)/);
});
