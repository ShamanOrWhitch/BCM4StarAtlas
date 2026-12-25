import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const relay = createNetworkLabServer({ allowedOrigins: [url.origin] });
relay.listen(0, "127.0.0.1");
await once(relay, "listening");
url.searchParams.set("bcm_net", "ws://127.0.0.1:" + relay.address().port);

const surfaceOnly = process.env.BCM_NET_QA_SURFACE_ONLY === "1";
const planet = process.env.BCM_NET_QA_PLANET === "orbis" ? "orbis" : "first";
const finalDrop = !surfaceOnly && planet === "first";
if (finalDrop) {
  url.searchParams.set("bcm_qa_tower_final_drop", "1");
  url.searchParams.set("bcm_planet", "twinsun");
}
let browser;
const errors = [];
const read = () => {
  const presence = window.BCMNetPlanetPresence?.() || window.BCMTowerAPI?.getNetPresence?.();
  if (!presence) return null;
  const peers = presence.scene.children.filter(node => node.name === "bcm-net-pilot");
  return { room: presence.room, position: presence.position, peers: peers.map(node => node.position.toArray()) };
};

async function open() {
  const page = await browser.newPage({viewport:{width:800,height:480},deviceScaleFactor:0.75});
  page.setDefaultTimeout(60000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  await page.addInitScript(() => localStorage.setItem("bcm-mini-sim-safe-mode", "1"));
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.locator(".bcm-mini-sim-start").first().click();
  const crewStart = page.locator("[data-crew-start]:visible").first();
  const running = () => window.BCMiniSimAPI?.getRuntime().running;
  await Promise.race([crewStart.waitFor(), page.waitForFunction(running)]);
  if (!await page.evaluate(running)) await crewStart.click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running && window.BCMTowerAPI?.beginAscent);
  return page;
}

async function enter(page) {
  await page.bringToFront();
  if (finalDrop) {
    assert.equal(await page.evaluate(() => {
      window.BCMWorldMission.towerSeed = 12345;
      window.BCMiniSimAPI.releaseFlightPointerLock();
      window.__qaFinishDetails = [];
      document.querySelector(".bcm-tower").addEventListener("bcm:tower:planet-ready", event => {
        window.__qaFinishDetails.push(event.detail);
      });
      return window.BCMTowerAPI.enter({});
    }), true);
    await page.locator('.bcm-tower [data-tower-mode="single"]').click();
  } else {
    assert.equal(await page.evaluate(() => window.BCMTowerAPI.beginAscent({ seed: 12345, mode: "single" })), true);
  }
  await page.waitForFunction(read);
  console.log("[net-tower] pilot reached Tower");
}

async function land(page) {
  await page.bringToFront();
  if (finalDrop) {
    assert.equal(await page.evaluate(() => window.BCMTowerAPI.stageFinalDrop()), true);
    await page.waitForFunction(() => window.__qaFinishDetails.length === 1, null, { timeout: 20000 });
    const [detail] = await page.evaluate(() => window.__qaFinishDetails);
    assert.equal(detail.entryMode, "tower");
    assert.ok(detail.players[0].finished);
    console.log("[net-tower] floor collision emitted the live landing event");
  } else await page.evaluate((planet) => {
    // A real cockpit handoff releases its pointer lock with the flight renderer.
    window.BCMiniSimAPI.releaseFlightPointerLock();
    if (planet === "orbis" && !window.BCMWorldMission.originShipSnapshot) {
      // This fixture dispatches the landing event without the real atmosphere approach.
      // Carry the active cockpit pose that approach would have saved for takeoff.
      const ship = window.BCMiniSimAPI.getRuntime().ship;
      const current = window.BCMSageMapCore.landmarkAt(-39, 29);
      if (current?.id !== "orbis") throw new Error("Expected the Orbis landmark in the return fixture");
      if (!window.BCMDeepSpaceWarpRestoreReturnSnapshot({ current, localPreview: true })) {
        throw new Error("Could not place the pilot in the Orbis sector");
      }
      window.BCMWorldMission.originShipSnapshot = {
        ship: { position: ship.position.clone(), quaternion: { x: ship.quaternion.x, y: ship.quaternion.y, z: ship.quaternion.z, w: ship.quaternion.w } },
        navigation: window.BCMDeepSpaceWarpGetReturnSnapshot?.(),
      };
    }
    const tower = document.querySelector(".bcm-tower");
    tower.dispatchEvent(new CustomEvent("bcm:tower:planet-ready", {
      detail: { planet, planetSeed: 7, raceSeed: 5, mode: "single", entryMode: "tower" },
    }));
  }, planet);
  await page.waitForFunction(() => document.querySelector(".bcm-tower").hidden, null, { timeout: 145000 }).catch(async error => {
    console.error(await page.evaluate(() => Array.from(document.querySelectorAll("[class*=status]")).filter(el => !el.hidden && el.textContent).map(el => el.textContent).slice(0, 12)));
    throw error;
  });
  if (planet === "orbis") await page.locator("[data-orbis-ship]").first().click();
  else {
    const start = page.locator("main[data-island-input] [data-gamepad-menu] button").filter({ hasText: /^Start$/ });
    assert.equal(await start.count(), 0, "Tower arrival must hand over input without a second Start");
  }
  await page.waitForFunction(id => window.BCMNetPlanetPresence?.()?.room.startsWith("planet-" + id + "-"), planet, { timeout: 30000 }).catch(async error => {
    console.error(await page.evaluate(() => ({ provider: typeof window.BCMNetPlanetPresence, sector: window.BCMDeepSpaceWarpGetNetFlightSector?.(), gate: document.querySelector("main[data-island-input] [data-gamepad-menu]")?.innerText.slice(0, 90) })));
    throw error;
  });
}

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const a = await open(), b = await open();
  console.log("[net-tower] two independent flights");
  if (!surfaceOnly) {
    await enter(a);
    const alone = await a.evaluate(read);
    assert.deepEqual(alone.peers, []);
    await enter(b);
    console.log("[net-tower] matching Tower layouts");
    await a.waitForFunction(() => window.BCMTowerAPI.getNetPresence()?.scene.children.some(node => node.name === "bcm-net-pilot"));
    await b.waitForFunction(() => window.BCMTowerAPI.getNetPresence()?.scene.children.some(node => node.name === "bcm-net-pilot"));
    const before = await b.evaluate(read);
    assert.equal(before.room, alone.room);
    await a.bringToFront();
    await a.keyboard.down("Space");
    try {
      await a.waitForFunction((origin) => {
        const now = window.BCMTowerAPI.getNetPresence()?.position;
        return now && Math.hypot(...now.map((v, i) => v - origin[i])) > 0.25;
      }, alone.position);
      await b.waitForFunction((origin) => {
        const marker = window.BCMTowerAPI.getNetPresence()?.scene.children.find(node => node.name === "bcm-net-pilot");
        return marker && Math.hypot(...marker.position.toArray().map((v, i) => v - origin[i])) > 0.25;
      }, before.peers[0]);
    } finally {
      await a.keyboard.up("Space");
    }
  }
  console.log("[net-tower] enter " + planet + " on separate turns");
  await land(a);
  if (!surfaceOnly) await b.waitForFunction(() => {
    const tower = window.BCMTowerAPI.getNetPresence();
    return tower && !tower.scene.children.some(node => node.name === "bcm-net-pilot");
  });
  if (!surfaceOnly) assert.ok((await b.evaluate(read)).room.startsWith("tower-"));
  assert.deepEqual((await a.evaluate(read)).peers, []);
  await land(b);
  const hasPeer = () => window.BCMNetPlanetPresence()?.scene.children.some(node => node.name === "bcm-net-pilot");
  await a.waitForFunction(hasPeer);
  await b.waitForFunction(hasPeer);
  const landed = await b.evaluate(read);
  assert.equal((await a.evaluate(read)).room, landed.room);
  if (planet === "first") {
    const origin = (await a.evaluate(read)).position;
    const peerOrigin = landed.peers[0];
    await a.bringToFront();
    await a.keyboard.down("KeyW");
    try {
      await a.waitForFunction(origin => {
        const position = window.BCMNetPlanetPresence?.()?.position;
        return position && Math.hypot(...position.map((value, index) => value - origin[index])) > 0.25;
      }, origin, { timeout: 10000 });
      await b.waitForFunction(origin => {
        const marker = window.BCMNetPlanetPresence?.()?.scene.children.find(node => node.name === "bcm-net-pilot");
        return marker && Math.hypot(...marker.position.toArray().map((value, index) => value - origin[index])) > 0.25;
      }, peerOrigin, { timeout: 10000 });
    } finally {
      await a.keyboard.up("KeyW");
    }
  }
  if (planet === "orbis") {
    await a.bringToFront();
    await a.locator("[data-orbis-takeoff]").click();
    await a.waitForFunction(() => !window.BCMNetPlanetPresence?.() && !!window.BCMiniSimAPI?.getNetFlightMode?.());
    const returnedSector = await a.evaluate(() => window.BCMDeepSpaceWarpGetNetFlightSector?.());
    assert.deepEqual(returnedSector, { x: -39, y: 29 }, "Orbis takeoff restores its sector, avoiding the ONI CSS launch sector");
    await b.bringToFront();
    await b.waitForFunction(() => {
      const world = window.BCMNetPlanetPresence?.();
      return world && !world.scene.children.some(node => node.name === "bcm-net-pilot");
    });
    console.log("[net-orbis] takeoff restored flight; remaining pilot stays on Orbis");
  }
  await a.close();
  await b.bringToFront();
  await b.waitForFunction(() => {
    const world = window.BCMNetPlanetPresence();
    return world && !world.scene.children.some(node => node.name === "bcm-net-pilot");
  });
  assert.equal((await b.evaluate(read)).room, landed.room);
  assert.deepEqual(errors, []);
  console.log("PASS NET-2: independent arrivals to " + planet + ", remote markers and disconnect" + (surfaceOnly ? "" : ", Tower motion"));
} finally {
  await browser?.close();
  relay.closeWebSockets();
  await new Promise(resolve => relay.close(resolve));
}
