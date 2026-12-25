import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 480 }, deviceScaleFactor: 0.75 });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(process.argv[process.argv.indexOf("--url") + 1], { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMPrepareMiniSimReturn === "function");
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running);
  await page.evaluate(() => {
    const ship = window.BCMiniSimAPI.getRuntime().ship;
    // This fixture skips the atmosphere approach. Keep the same return pose a landing captures.
    window.BCMWorldMission.originShipSnapshot = {
      ship: {
        position: { x: ship.position.x, y: ship.position.y, z: ship.position.z },
        quaternion: { x: ship.quaternion.x, y: ship.quaternion.y, z: ship.quaternion.z, w: ship.quaternion.w }
      },
      navigation: window.BCMDeepSpaceWarpGetReturnSnapshot?.()
    };
    window.BCMiniSimAPI.releaseFlightPointerLock();
    document.querySelector(".bcm-tower").dispatchEvent(new CustomEvent("bcm:tower:planet-ready", {
      detail: { planet: "first", planetSeed: 7, mode: "single", entryMode: "tower" }
    }));
  });
  await page.waitForFunction(() => window.__BCM_ISLAND_QA__?.dayNightStats().showcaseJetjet?.y > 8, null, { timeout: 145000 });
  await page.waitForFunction(() => document.querySelector(".bcm-tower").hidden, null, { timeout: 145000 });
  const result = await page.evaluate(() => {
    const qa = window.__BCM_ISLAND_QA__;
    const berth = qa.dayNightStats().showcaseJetjet;
    window.BCMMiniCrewSelection = { ...window.BCMMiniCrewSelection, shipId: "calico-evac" };
    Object.assign(qa.sim, { x: berth.x, y: berth.y + 0.6, z: berth.z, vx: 0, vy: 0, vz: 0 });
    const boarded = qa.sim.board();
    const saved = window.BCMPrepareMiniSimReturn();
    const payload = JSON.parse(sessionStorage.getItem("bcm-minisim-local-return-v1"));
    return { berth, boarded, saved, shipId: payload?.crewSelection?.shipId, shipFile: payload?.crewSelection?.shipFile };
  });
  assert.equal(result.boarded, true);
  assert.equal(result.saved, true);
  assert.equal(result.shipId, "jetjet", "the return snapshot must remember the boarded Jetjet");
  assert.equal(result.shipFile, "mesh/" + result.berth.flightFile);
  const modelLoaded = page.waitForResponse(response => decodeURI(new URL(response.url()).pathname).endsWith("/" + result.shipFile) && response.ok(), { timeout: 90000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await modelLoaded;
  await page.waitForFunction(() => window.BCMMiniCrewSelection?.shipId === "jetjet" && window.BCMiniSimAPI?.getRuntime().ship.visual?.userData.flightShipId === "jetjet", null, { timeout: 90000 });
  assert.equal(await page.evaluate(() => window.BCMMiniCrewSelection.shipFile), result.shipFile);
  assert.deepEqual(errors, []);
  console.log("PASS Twinsun boarded ship survives space return", JSON.stringify(result));
} finally {
  await browser.close();
}
