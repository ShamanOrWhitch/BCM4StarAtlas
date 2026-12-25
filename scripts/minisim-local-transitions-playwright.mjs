#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const requireQa = createRequire(resolve(root, "tools/minisim-qa/package.json"));
const argv = process.argv.slice(2);
const arg = (name) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : "";
};
const targetUrl = arg("--url") || process.env.MINISIM_URL || "";
const outputDir = resolve(root, ".qa-artifacts");
const reportPath = resolve(outputDir, "minisim-transition-cycle-report.json");
const report = {
  targetUrl,
  targetType: "standalone repository build served from a loopback HTTP fixture",
  audioPolicy: "Audio URLs are empty; audio requests are blocked; HTML audio play() is suppressed; transition videos are forced muted.",
  status: "RUNNING",
  startedAt: new Date().toISOString(),
  checks: [],
  stages: [],
  screenshots: [],
  audioRequests: [],
  audioPlayAttempts: [],
  blockedExternalRequests: [],
  externalResponses: [],
  consoleErrors: [],
  pageErrors: [],
  simulationBoundaries: [
    "The actual Mini-Sim ONICSS proximity handoff and muted tower.mp4 playback are exercised.",
    "Tower descent is staged 0.68 m above final landing contact for each pilot. Real collision, two-player completion, Tower render stop and its own planet-ready event are exercised; earlier platforms are not played.",
    "The First Planet → Tower ascent state-transfer boundary is advanced by dispatching the actual bcm:planet:tower-enter event to the real loader; physical walking to the beacon and its HUD prompt are deliberately not tested here.",
    "The upper Tower exit is staged 0.68 m above the real landing contact for each pilot. Both collisions, the genuine space-return event and actual muted reverse ONICSS clip time progression are required; earlier ascent platforms are not played.",
    "The loader's real save-token, page-reload, Mini-Sim rebuild, Crew restore, mission restore, ship restore and Warp-navigation restore paths are exercised."
  ]
};
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok: !!ok, detail: detail || undefined });
  if (!ok) throw new Error(name + (detail ? ": " + detail : ""));
};
const screenshot = async (page, name) => {
  const path = resolve(outputDir, name);
  await page.screenshot({ path, fullPage: false });
  report.screenshots.push(".qa-artifacts/" + name);
};
let chromium;
try {
  ({ chromium } = requireQa("playwright"));
} catch {
  console.error("Playwright is not installed. Run the Mini-Sim standalone browser QA workflow.");
  process.exit(2);
}
if (!targetUrl) {
  console.error('Usage: node scripts/minisim-local-transitions-playwright.mjs --url "http://127.0.0.1:<port>/"');
  process.exit(2);
}
const target = new URL(targetUrl);
if (!["127.0.0.1", "localhost"].includes(target.hostname)) {
  console.error("Transition QA only accepts a local loopback URL; live/external targets are forbidden.");
  process.exit(2);
}

await mkdir(outputDir, { recursive: true });
let browser;
let page;
try {
  browser = await chromium.launch({ headless: !argv.includes("--headed"), ...qaBrowser() });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: false
  });
  await context.addInitScript(() => {
    try {
      window.__BCM_QA_INITIAL_RETURN = JSON.parse(
        sessionStorage.getItem("bcm-minisim-local-return-v1") || "null"
      );
    } catch {
      window.__BCM_QA_INITIAL_RETURN = null;
    }
    window.__BCM_QA_AUDIO_PLAY_ATTEMPTS = [];
    const nativePlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement) {
        window.__BCM_QA_AUDIO_PLAY_ATTEMPTS.push(this.currentSrc || this.src || "");
        this.pause();
        return Promise.resolve();
      }
      this.muted = true;
      this.defaultMuted = true;
      return nativePlay.apply(this, arguments);
    };
  });
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  page.on("console", (message) => {
    if (message.type() === "error") report.consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => report.pageErrors.push(String(error && error.stack ? error.stack : error)));
  page.on("request", (request) => {
    let requestUrl;
    try { requestUrl = new URL(request.url()); } catch { return; }
    if (/\.(mp3|wav|ogg|m4a|aac|flac)(?:$|\?)/i.test(requestUrl.pathname)) {
      report.audioRequests.push(request.url());
    }
    if (requestUrl.origin !== target.origin &&
        !["data:", "blob:"].includes(requestUrl.protocol)) {
      report.blockedExternalRequests.push(request.url());
    }
  });
  page.on("response", (response) => {
    let responseUrl;
    try { responseUrl = new URL(response.url()); } catch { return; }
    if (responseUrl.origin !== target.origin &&
        !["data:", "blob:"].includes(responseUrl.protocol)) {
      report.externalResponses.push(response.url());
    }
  });
  await page.route("**/*", async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== target.origin &&
        !["data:", "blob:"].includes(requestUrl.protocol)) {
      await route.abort("blockedbyclient");
      return;
    }
    if (/\.(mp3|wav|ogg|m4a|aac|flac)(?:$|\?)/i.test(requestUrl.pathname)) {
      await route.abort("blockedbyclient");
      return;
    }
    await route.continue();
  });

  const fixtureUrl = new URL(targetUrl);
  fixtureUrl.searchParams.set("bcm_qa_transition_cycle", "1");
  await page.goto(fixtureUrl.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").waitFor({ state: "visible", timeout: 30000 });
  check("local fixture has Mini-Sim start control", true);
  check("local fixture includes First Planet host and loader",
    await page.locator(".bcm-first-planet-host .bcm-first-planet-root").count() === 1 &&
    await page.locator("#bcm-first-planet-loader-js").count() === 1);
  check("test target is loopback-only", ["127.0.0.1", "localhost"].includes(target.hostname));
  await screenshot(page, "transition-01-local-menu.png");

  await page.locator(".bcm-mini-sim-start").click();
  await page.locator(".bcm-mini-sim-crew-preflight:not([hidden])").waitFor({ state: "visible", timeout: 15000 });
  await page.locator("[data-crew-start]").click();
  await page.waitForFunction(() => {
    const simRoot = document.querySelector(".bcm-mini-sim");
    const players = window.BCMMiniCrewSelection && window.BCMMiniCrewSelection.players;
    const runtime = window.BCMiniSimAPI?.getRuntime?.();
    return !!simRoot && simRoot.classList.contains("game-active") &&
      !!runtime?.running && Array.isArray(players) && players.length >= 2;
  }, null, { timeout: 30000 });

  const baseline = await page.evaluate(() => {
    const session = window.BCMMiniSimSession;
    const mission = window.BCMWorldMission;
    const crew = window.BCMMiniCrewSelection.players;
    const crewIds = crew.map((row, index) =>
      String(row.id || row.mint || row.name || ("crew-" + index))
    );
    if (!session || !mission || crewIds.length < 2) {
      throw new Error("Standalone flight did not produce a local session and two selected Crew.");
    }

    const towerSeed = 1296255059;
    session.mode = "multi";
    session.locationSeeds = session.locationSeeds || {};
    session.locationSeeds.tower = towerSeed;
    mission.towerSeed = towerSeed;
    mission.towerMode = "multi";
    mission.qaTransitionMarker = "bcm-transition-cycle-qa";
    mission.hydrogenUnlocked = true;
    mission.hydrogenCount = 2;
    mission.hydrogenCollected = false;
    mission.hydrogenCollectedIds = {
      "qa-hydrogen-a": true,
      "qa-hydrogen-b": true
    };
    mission.screenVisited = {
      "qa-screen-a": true,
      "qa-screen-b": false
    };
    mission.requiredScreens = {
      "qa-screen-a": true,
      "qa-screen-b": true
    };

    if (typeof window.BCMDeepSpaceWarpToggle !== "function" ||
        typeof window.BCMDeepSpaceWarpGetReturnSnapshot !== "function") {
      throw new Error("Warp return-snapshot API is unavailable.");
    }
    window.BCMDeepSpaceWarpToggle();
    const navigation = window.BCMDeepSpaceWarpGetReturnSnapshot();
    if (!navigation || !navigation.currentSectorId) {
      throw new Error("The local Warp map did not expose a current sector.");
    }
    return {
      sessionSeed: Number(session.sessionSeed) >>> 0,
      sessionId: String(session.sessionId || ""),
      locationSeeds: { ...session.locationSeeds },
      towerSeed,
      crewIds,
      navigationId: String(navigation.currentSectorId),
      navigationLabel: String(navigation.label || ""),
      missionMarker: mission.qaTransitionMarker,
      gatePosition: { x: 4, y: -2, z: -260 }
    };
  });
  report.expected = baseline;
  // BCM_QA_WARP_MAP=1: frames of the open Warp map (SAGE map from Galia, ONI CSS
  // system card) for visual acceptance. Off by default; CI unchanged.
  if (process.env.BCM_QA_WARP_MAP) {
    const overlay = page.locator(".bcm-warp-overlay:not([hidden])").first();
    if (await overlay.count()) {
      await page.waitForTimeout(600);
      await screenshot(page, "warp-map-overview.png");
      const zoomIn = page.locator("[data-warp-map-zoom-in]").first();
      for (let i = 0; i < 2; i += 1) if (await zoomIn.isEnabled().catch(() => false)) await zoomIn.click();
      await page.waitForTimeout(300);
      await screenshot(page, "warp-map-zoomed.png");
      const card = page.locator(".bcm-warp-system-card").first();
      if (await card.count()) {
        await card.scrollIntoViewIfNeeded();
        await screenshot(page, "warp-map-oni-card.png");
      }
    }
  }
  check("standalone Crew selection has at least two identities", baseline.crewIds.length >= 2, baseline.crewIds.join(", "));
  check("local Warp snapshot contains the ONI/NEUNO start sector",
    baseline.navigationId === "oni-css-neuno--40-30", baseline.navigationLabel);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => {
    const overlay = document.querySelector(".bcm-warp-overlay");
    return !!overlay && overlay.hidden;
  }, null, { timeout: 10000 });
  report.stages.push("Space Labyrinth flight, two Crew and local Warp sector snapshot prepared");
  await screenshot(page, "transition-02-flight-and-warp-snapshot.png");

  await page.evaluate((position) => {
    if (!window.BCMiniSimAPI.teleport(position)) throw new Error("Mini-Sim test teleport failed.");
  }, baseline.gatePosition);
  await page.waitForFunction(() =>
    !!window.BCMWorldMission?.originShipSnapshot?.ship?.position &&
    window.BCMMiniSimSession?.currentLocation === "tower",
  null, { timeout: 90000 });

  const arrival = await page.evaluate(() => {
    const snapshot = window.BCMWorldMission.originShipSnapshot;
    return {
      ship: snapshot.ship,
      navigation: snapshot.navigation,
      towerSeed: Number(window.BCMWorldMission.towerSeed) >>> 0,
      towerMode: window.BCMWorldMission.towerMode,
      crewIds: (snapshot.crew || []).map((row, index) =>
        String(row.id || row.mint || row.name || ("crew-" + index))
      )
    };
  });
  report.arrival = arrival;
  check("real ONICSS approach handoff captured ship pose and orientation",
    !!arrival.ship?.position && !!arrival.ship?.quaternion);
  check("arrival snapshot includes selected Crew identities",
    baseline.crewIds.every((id) => arrival.crewIds.includes(id)), arrival.crewIds.join(", "));
  check("arrival snapshot includes the pre-Tower Warp sector",
    arrival.navigation?.currentSectorId === baseline.navigationId);
  check("arrival snapshot carries requested Tower seed and MULTI mode",
    arrival.towerSeed === baseline.towerSeed && arrival.towerMode === "multi");
  await screenshot(page, "transition-03-tower-landing.png");

  await page.locator('.bcm-tower-menu [data-tower-mode="multi"]').waitFor({ state: "visible", timeout: 90000 });
  await page.locator('.bcm-tower-menu [data-tower-mode="multi"]').click();
  await page.waitForFunction((expectedSeed) =>
    window.BCMMiniSimSession?.mode === "multi" &&
    Number(window.BCMMiniSimSession?.locationSeeds?.tower) === expectedSeed &&
    Number(window.BCMWorldMission?.towerSeed) === expectedSeed &&
    window.BCMWorldMission?.towerMode === "multi",
  baseline.towerSeed, { timeout: 20000 });
  report.stages.push("Tower landing → MULTI selection → same seeded Tower build");

  await page.waitForFunction(() =>
    !!window.BCMFirstPlanet?.mount &&
    !!window.BCMFirstPlanetConfig?.bundleUrl,
  null, { timeout: 90000 });
  const planetContext = await page.evaluate(() => window.BCMTowerAPI.getPlanetHandoffDetail?.());
  check("actual Tower handoff context carries the original mode, seed, planet and Crew",
    planetContext?.planet === "akenat" && planetContext?.entryMode === "tower" &&
    planetContext.mode === "multi" && planetContext.seed === baseline.towerSeed &&
    baseline.crewIds.every(id => planetContext.crew.some(row => String(row.id || row.mint || row.name) === id)),
    JSON.stringify({planet:planetContext?.planet, mode:planetContext?.mode, seed:planetContext?.seed}));
  await page.evaluate(() => {
    const towerRoot = document.querySelector(".bcm-tower");
    window.__BCM_QA_TOWER_EVENTS = [];
    for (const type of ["bcm:tower:planet-preload","bcm:tower:planet-ready"]) {
      towerRoot.addEventListener(type, event => window.__BCM_QA_TOWER_EVENTS.push({
        type, detail: event.detail, state: window.BCMTowerAPI.getTransitionState()
      }));
    }
    if (!window.BCMTowerAPI.stageTransitionFinalDrop(0)) throw new Error("P1 final drop could not start");
  });
  await page.waitForFunction(() => {
    const state = window.BCMTowerAPI.getTransitionState();
    return state.finished[0] && !state.finished[1] && !state.handoff;
  }, null, {timeout: 20000});
  check("P1 physics finished alone; P2 is still required and Tower remains visible",
    await page.evaluate(() => !document.querySelector(".bcm-tower").hidden &&
      !window.__BCM_QA_TOWER_EVENTS.some(e => e.type === "bcm:tower:planet-ready")));
  await page.evaluate(() => {
    if (!window.BCMTowerAPI.stageTransitionFinalDrop(1)) throw new Error("P2 final drop could not start");
  });
  await page.waitForFunction(() => {
    const state = window.BCMTowerAPI.getTransitionState();
    return state.finished.every(Boolean) && state.handoff && !state.framePending &&
      window.__BCM_QA_TOWER_EVENTS.some(e => e.type === "bcm:tower:planet-ready");
  }, null, {timeout: 20000});
  const physicalHandoff = await page.evaluate(() => ({
    state: window.BCMTowerAPI.getTransitionState(),
    events: window.__BCM_QA_TOWER_EVENTS.filter(e => e.type === "bcm:tower:planet-ready")
  }));
  report.physicalHandoff = physicalHandoff;
  check("both actual landings stopped Tower frames and emitted one genuine ready checkpoint",
    physicalHandoff.events.length === 1 && physicalHandoff.state.finished.length === 2 &&
    physicalHandoff.state.finished.every(Boolean) && !physicalHandoff.state.framePending &&
    physicalHandoff.events[0].detail.players.every(p => p.finished) &&
    physicalHandoff.events[0].detail.seed === baseline.towerSeed);
  // A private steering probe is not the loader's readiness contract. Verify
  // the actual loader completed and the real island is rendered and playable.
  await page.waitForFunction(() => {
    const towerRoot = document.querySelector(".bcm-tower");
    const host = document.querySelector(".bcm-first-planet-host");
    const island = host?.querySelector('main[data-island-input][data-island-planet="akenat"][data-island-phase="play"][data-island-ready="true"]');
    const canvas = island?.querySelector("canvas");
    return !!host && !host.hidden && !!towerRoot?.hidden &&
      !host.classList.contains("is-preloading") &&
      window.BCMMiniSimSession?.currentLocation === "first-planet" &&
      !!island && !!canvas && canvas.width > 0 && canvas.height > 0;
  }, null, { timeout: 90000 });
  const host = page.locator(".bcm-first-planet-host");
  // Tower entry starts directly in play; a second Start click would be a regression.
  // Confirm that the actual gate is absent, including hidden duplicate
  // buttons: accessible names alone can also match unrelated HUD controls.
  // Read the actual gate and island from the same browser turn. A role locator
  // can stall during React's replacement of the preload tree even when the
  // gate is already absent; inspect all DOM buttons, including hidden ones.
  // A .479 failure report already showed ready/play and zero Start buttons:
  // poll DOM on a timer, not the overloaded software-renderer RAF clock.
  const startGateState = await page.waitForFunction(() => {
    const host = document.querySelector(".bcm-first-planet-host");
    const island = host?.querySelector('main[data-island-input][data-island-planet="akenat"][data-island-phase="play"][data-island-ready="true"]');
    if (!host || host.hidden || !island) return false;
    const starts = [...host.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]')].filter(b =>
      [b.textContent, b.getAttribute("aria-label"), b.value,
        (b.getAttribute("aria-labelledby") || "").split(/\s+/).map(id => document.getElementById(id)?.textContent || "").join(" ")]
        .some(name => String(name || "").trim() === "Start"));
    return starts.length === 0 ? { startCount: 0, phase: island.dataset.islandPhase } : false;
  }, null, { timeout: 20000, polling: 150 });
  const gateProof = await startGateState.jsonValue();
  await startGateState.dispose();
  check("no hidden Start gate survives the actual Tower handoff",
    gateProof.startCount === 0 && gateProof.phase === "play");
  check("no accessible Start button survives the actual Tower handoff",
    await host.getByRole("button", {name:"Start", exact:true}).count() === 0);
  await host.getByText(/Монеты \d+/).first().waitFor({state:"visible", timeout:20000});
  check("First Planet mounted using the local repository bundle and entered playable HUD directly from Tower", true);
  check("First Planet received original Tower seed and local MULTI mode",
    await page.evaluate(({seed,mode}) => window.BCMMiniSimSession?.mode === mode &&
      Number(window.BCMMiniSimSession?.locationSeeds?.tower) === seed,
    planetContext));
  report.stages.push("First Planet bundle mounted after the Tower-bottom checkpoint event");
  await screenshot(page, "transition-04-first-planet.png");

  await page.evaluate((detail) => {
    if (window.BCMMiniSimSession?.currentLocation !== "first-planet") {
      throw new Error("First Planet loader has not claimed the current location.");
    }
    if (typeof window.BCMFirstPlanet?.unmount !== "function") {
      throw new Error("The actual First Planet bundle API is not mounted.");
    }
    window.dispatchEvent(new CustomEvent("bcm:planet:tower-enter", { detail }));
  }, physicalHandoff.events[0].detail);
  await page.waitForFunction((expectedSeed) =>
    window.BCMMiniSimSession?.currentLocation === "tower-ascent" &&
    !document.querySelector(".bcm-tower")?.hidden &&
    document.querySelector(".bcm-first-planet-host")?.hidden &&
    Number(window.BCMMiniSimSession?.locationSeeds?.tower) === expectedSeed &&
    Number(window.BCMWorldMission?.towerSeed) === expectedSeed &&
    window.BCMMiniSimSession?.mode === "multi",
  baseline.towerSeed, { timeout: 30000 });
  report.stages.push("First Planet real loader event bcm:planet:tower-enter → beginAscent(same seed and mode)");
  const ascent = await page.evaluate(() => ({
    location: window.BCMMiniSimSession.currentLocation,
    mode: window.BCMMiniSimSession.mode,
    sessionSeed: Number(window.BCMMiniSimSession.sessionSeed) >>> 0,
    towerSeed: Number(window.BCMMiniSimSession.locationSeeds.tower) >>> 0,
    missionTowerSeed: Number(window.BCMWorldMission.towerSeed) >>> 0,
    towerState: window.BCMTowerAPI.getTransitionState(),
    planetChildren: document.querySelector(".bcm-first-planet-root")?.childElementCount,
    reverseClip: String(window.BCMTowerConfig?.planetTransition || ""),
    reverseVideoSource: document.querySelector(".bcm-tower-transition-video")?.getAttribute("src") || ""
  }));
  report.ascent = ascent;
  check("the real First Planet loader event starts Tower ascent",
    ascent.location === "tower-ascent" && ascent.towerState?.ascent === true &&
    ascent.towerState.seed === baseline.towerSeed && !ascent.towerState.handoff &&
    ascent.towerState.finished.length === 2 && ascent.towerState.finished.every(p => !p) &&
    ascent.planetChildren === 0);
  check("Tower ascent reuses exact seed, session and MULTI mode",
    ascent.mode === "multi" &&
    ascent.sessionSeed === baseline.sessionSeed &&
    ascent.towerSeed === baseline.towerSeed &&
    ascent.missionTowerSeed === baseline.towerSeed);
  // Owner 30.11.2026 (D-143): the start at ONI CSS lands on Akenat, not Fable, so the
  // ascent plays the ONI CSS clip (onicss.mp4); Fable's hurricane clip is for its own sector.
  check("the ascent from the start planet (Akenat, ONI CSS) plays the ONI CSS clip, not Fable's",
    /onicss\.mp4/i.test(ascent.reverseClip) &&
    /onicss\.mp4/i.test(ascent.reverseVideoSource),
    ascent.reverseClip + " | " + ascent.reverseVideoSource);
  report.stages.push("First Planet loader event bcm:planet:tower-enter → beginAscent(same seed and mode)");
  await screenshot(page, "transition-05-same-seed-tower-ascent.png");

  await page.evaluate(() => {
    const towerRoot = document.querySelector(".bcm-tower");
    const video = towerRoot?.querySelector(".bcm-tower-transition-video");
    if (!video) throw new Error("Tower reverse clip missing");
    sessionStorage.removeItem("bcm-qa-physical-return");
    const proof = {count:0, peak:0, rewind:0, src:"", muted:true, width:0};
    const sample = () => {
      const state = window.BCMTowerAPI.getTransitionState();
      if (state.handoff && video.readyState >= 2 && video.videoWidth > 0 &&
          video.style.opacity === "1" && /onicss\.mp4/i.test(video.currentSrc || video.src)) {
        const t = video.currentTime;
        proof.count++;
        proof.rewind = Math.max(proof.rewind, proof.peak - t);
        proof.peak = Math.max(proof.peak, t);
        proof.src = video.currentSrc || video.src;
        proof.muted = proof.muted && video.muted;
        proof.width = video.videoWidth;
      }
    };
    let sampling = true;
    const frame = () => { if (sampling) { sample(); requestAnimationFrame(frame); } };
    requestAnimationFrame(frame);
    video.addEventListener("seeked", sample);
    video.addEventListener("timeupdate", sample);
    towerRoot.addEventListener("bcm:tower:space-return", event => {
      sampling = false;
      video.removeEventListener("seeked",sample);
      video.removeEventListener("timeupdate",sample);
      sessionStorage.setItem("bcm-qa-physical-return", JSON.stringify({
        detail:event.detail, state:window.BCMTowerAPI.getTransitionState(), video:proof,
        audioAttempts:window.__BCM_QA_AUDIO_PLAY_ATTEMPTS || []
      }));
    }, {capture:true, once:true});
    if (!window.BCMTowerAPI.stageTransitionFinalDrop(0,true)) throw new Error("P1 upper exit could not start");
  });
  await page.waitForFunction(() => {
    const state = window.BCMTowerAPI.getTransitionState();
    return state.ascent && state.finished[0] && !state.finished[1] && !state.handoff;
  }, null, {timeout:20000});
  check("P1 reached the physical upper exit; P2 still prevents departure",
    await page.evaluate(() => {
      const state=window.BCMTowerAPI.getTransitionState();
      return state.exitLevels[0]===state.levels-1 && !sessionStorage.getItem("bcm-qa-physical-return");
    }));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60000 }),
    page.evaluate(() => {
      if (!window.BCMTowerAPI.stageTransitionFinalDrop(1,true)) throw new Error("P2 upper exit could not start");
    })
  ]);
  report.physicalReturn = await page.evaluate(() => {
    const proof=JSON.parse(sessionStorage.getItem("bcm-qa-physical-return") || "null");
    sessionStorage.removeItem("bcm-qa-physical-return");
    return proof;
  });
  const physicalReturn=report.physicalReturn;
  check("real upper collisions emitted the space-return event with both pilots and original seed",
    physicalReturn?.state.ascent && physicalReturn.state.handoff &&
    physicalReturn.state.finished.length===2 && physicalReturn.state.finished.every(Boolean) &&
    physicalReturn.state.exitLevels.every(level=>level===physicalReturn.state.levels-1) &&
    physicalReturn.detail.mode==="multi" && physicalReturn.detail.seed===baseline.towerSeed &&
    physicalReturn.detail.sessionSeed===baseline.sessionSeed, JSON.stringify(physicalReturn));
  check("actual ONICSS video decoded muted frames and moved backward in time",
    physicalReturn.video.muted && physicalReturn.video.width>0 && physicalReturn.video.count>=2 &&
    physicalReturn.video.rewind>.25 && /onicss\.mp4/i.test(physicalReturn.video.src),
    JSON.stringify(physicalReturn.video));
  report.audioPlayAttempts.push(...physicalReturn.audioAttempts);

  await page.waitForFunction((expectedSeed) => {
    const simRoot = document.querySelector(".bcm-mini-sim");
    const runtime = window.BCMiniSimAPI?.getRuntime?.();
    return !!simRoot?.classList.contains("game-active") &&
      !!runtime?.running &&
      window.BCMMiniSimSession?.currentLocation === "space-labyrinth" &&
      window.BCMWorldMission?.returnedToSpaceLabyrinth === true &&
      Number(window.BCMMiniSimSession?.sessionSeed) === expectedSeed &&
      !!window.__BCM_QA_INITIAL_RETURN?.mission?.originShipSnapshot;
  }, baseline.sessionSeed, { timeout: 90000 });

  const restored = await page.evaluate(() => {
    const mission = window.BCMWorldMission;
    const session = window.BCMMiniSimSession;
    const runtime = window.BCMiniSimAPI?.getRuntime?.();
    const currentShip = runtime?.ship;
    const savedPayload = window.__BCM_QA_INITIAL_RETURN;
    const savedSnapshot = savedPayload?.mission?.originShipSnapshot;
    const navigation = window.BCMDeepSpaceWarpGetReturnSnapshot?.();
    return {
      currentLocation: session?.currentLocation,
      sessionSeed: Number(session?.sessionSeed) >>> 0,
      sessionId: String(session?.sessionId || ""),
      mode: session?.mode,
      locationSeeds: session?.locationSeeds || {},
      missionMarker: mission?.qaTransitionMarker,
      hydrogenUnlocked: !!mission?.hydrogenUnlocked,
      hydrogenCount: Number(mission?.hydrogenCount),
      hydrogenCollectedIds: Object.keys(mission?.hydrogenCollectedIds || {}).sort(),
      returnedToSpaceLabyrinth: !!mission?.returnedToSpaceLabyrinth,
      returnShipAvailable: !!mission?.returnShipAvailable,
      crewIds: (window.BCMMiniCrewSelection?.players || []).map((row, index) =>
        String(row.id || row.mint || row.name || ("crew-" + index))
      ),
      savedCrewIds: (savedSnapshot?.crew || []).map((row, index) =>
        String(row.id || row.mint || row.name || ("crew-" + index))
      ),
      savedShip: savedSnapshot?.ship || null,
      currentShip: currentShip ? {
        position: {
          x: currentShip.position.x,
          y: currentShip.position.y,
          z: currentShip.position.z
        },
        quaternion: {
          x: currentShip.quaternion.x,
          y: currentShip.quaternion.y,
          z: currentShip.quaternion.z,
          w: currentShip.quaternion.w
        }
      } : null,
      savedNavigationId: savedSnapshot?.navigation?.currentSectorId || null,
      restoredNavigationId: navigation?.currentSectorId || null,
      returnTokenWasPresent: !!savedPayload,
      returnStorageConsumed: sessionStorage.getItem("bcm-minisim-local-return-v1") === null,
      audioAttempts: window.__BCM_QA_AUDIO_PLAY_ATTEMPTS || []
    };
  });
  report.restored = restored;
  report.audioPlayAttempts.push(...restored.audioAttempts);
  check("page reload restored the original local session ID, seed and MULTI mode",
    restored.sessionSeed === baseline.sessionSeed &&
    restored.sessionId === baseline.sessionId &&
    restored.mode === "multi");
  check("the original ship pose is restored (allowing the Tower-gate push-off)",
    !!restored.savedShip?.position && !!restored.currentShip?.position &&
    Math.hypot(
      restored.currentShip.position.x - restored.savedShip.position.x,
      restored.currentShip.position.y - restored.savedShip.position.y,
      restored.currentShip.position.z - restored.savedShip.position.z
    ) < 54 &&
    ["x", "y", "z", "w"].every((axis) =>
      Math.abs(restored.currentShip.quaternion[axis] - restored.savedShip.quaternion[axis]) < 0.002
    ));
  check("selected Crew identities survive save, reload and roster reconstruction",
    baseline.crewIds.every((id) => restored.crewIds.includes(id)) &&
    baseline.crewIds.every((id) => restored.savedCrewIds.includes(id)));
  check("Tower, Warp, asteroid, Ring, First Planet and Shoal Race seed context survives",
    ["warp", "asteroid", "ring", "tower", "firstPlanet", "shoalRace"].every((key) =>
      Number(restored.locationSeeds[key]) === Number(baseline.locationSeeds[key])
    ));
  check("mission marker and Hydrogen progress survive the return",
    restored.missionMarker === baseline.missionMarker &&
    restored.hydrogenUnlocked &&
    restored.hydrogenCount === 2 &&
    restored.hydrogenCollectedIds.includes("qa-hydrogen-a") &&
    restored.hydrogenCollectedIds.includes("qa-hydrogen-b") &&
    restored.returnedToSpaceLabyrinth &&
    !restored.returnShipAvailable);
  check("Warp current-sector navigation is restored after page reload",
    restored.savedNavigationId === baseline.navigationId &&
    restored.restoredNavigationId === baseline.navigationId,
    String(restored.restoredNavigationId || ""));
  check("return snapshot exists and is consumed after the rebuilt flight resumes",
    restored.returnTokenWasPresent && restored.returnStorageConsumed);
  check("no audio requests or HTML audio playback attempts occurred",
    report.audioRequests.length === 0 && report.audioPlayAttempts.length === 0,
    JSON.stringify({ requests: report.audioRequests, attempts: report.audioPlayAttempts }));
  check("external asset requests were blocked before any response was received",
    report.externalResponses.length === 0,
    JSON.stringify({ blocked: report.blockedExternalRequests, responses: report.externalResponses }));
  check("no uncaught JavaScript page errors occurred",
    report.pageErrors.length === 0,
    report.pageErrors.join("\n"));

  report.stages.push("Real upper exit and muted reverse clip + page reload + Space Labyrinth/Crew/mission/ship/Warp restoration");
  report.status = report.checks.every((item) => item.ok) ? "PASS" : "FAIL";
} catch (error) {
  report.status = "FAIL";
  report.error = String(error && error.stack ? error.stack : error);
  if (page) {
    try { await screenshot(page, "transition-cycle-failure.png"); } catch {}
    report.failureState = await page.evaluate(() => {
      const tower=document.querySelector(".bcm-tower"),host=document.querySelector(".bcm-first-planet-host");
      return {location:window.BCMMiniSimSession?.currentLocation,towerHidden:tower?.hidden,hostHidden:host?.hidden,preloading:host?.classList.contains("is-preloading"),status:host?.querySelector(".bcm-first-planet-load-status")?.textContent,towerStatus:tower?.querySelector(".bcm-tower-status")?.textContent,planet:host?.querySelector("[data-island-planet]")?.getAttribute("data-island-planet"),phase:host?.querySelector("[data-island-phase]")?.getAttribute("data-island-phase"),ready:host?.querySelector("[data-island-ready]")?.getAttribute("data-island-ready"),towerState:window.BCMTowerAPI?.getTransitionState?.(),events:window.__BCM_QA_TOWER_EVENTS,controls:typeof window.__controlsTest?.setKeys, islandRoots:[...(host?.querySelectorAll("main[data-island-planet]")||[])].map(e=>({planet:e.dataset.islandPlanet,phase:e.dataset.islandPhase,ready:e.dataset.islandReady,starts:[...e.querySelectorAll("button")].filter(b=>b.textContent.trim()==="Start").map(b=>({outer:b.outerHTML,visible:!!b.getClientRects().length}))})),startButtons:[...(host?.querySelectorAll("button")||[])].filter(b=>b.textContent.trim()==="Start"||b.getAttribute("aria-label")==="Start").map(b=>({outer:b.outerHTML,visible:!!b.getClientRects().length})),bundle:window.BCMFirstPlanetConfig?.bundleUrl};
    }).catch(()=>null);
  }
} finally {
  report.finishedAt = new Date().toISOString();
  try {
    await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  } catch (error) {
    console.error("Could not write transition-cycle report:", String(error));
  }
  if (browser) await browser.close().catch(() => {});
}
console.log(JSON.stringify({
  status: report.status,
  targetType: report.targetType,
  audioPolicy: report.audioPolicy,
  checks: report.checks,
  stages: report.stages,
  simulationBoundaries: report.simulationBoundaries,
  audioRequests: report.audioRequests,
  audioPlayAttempts: report.audioPlayAttempts,
  blockedExternalRequests: report.blockedExternalRequests,
  externalResponses: report.externalResponses,
  pageErrors: report.pageErrors,
  consoleErrors: report.consoleErrors,
  failureState: report.failureState,
  screenshots: report.screenshots,
  report: ".qa-artifacts/minisim-transition-cycle-report.json",
  error: report.error
}, null, 2));
if (report.status !== "PASS") process.exitCode = 1;
