#!/usr/bin/env node
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const server = createNetworkLabServer({ allowedOrigins: [url.origin] });
server.listen(0, "127.0.0.1");
await once(server, "listening");

const onlineUrl = new URL(url);
onlineUrl.searchParams.set("bcm_net", `ws://127.0.0.1:${server.address().port}`);
onlineUrl.searchParams.set("bcm_qa_warp_nodamage", "1");
const report = { checks: [], pages: {}, status: "FAIL" };
const pages = new Map();
let browser;

function stage(label) {
  report.stage = label;
  console.log(`[net-two-pilots] ${label}`);
}

function check(name, ok, actual) {
  report.checks.push({ name, ok: Boolean(ok), actual });
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(actual));
  assert.ok(ok, `${name}. Actual: ${JSON.stringify(actual)}`);
}

async function open(name, target) {
  const observed = report.pages[name] = { sockets: [], adapterRequests: [], errors: [] };
  const page = await browser.newPage({ viewport: orbisRoute ? { width: 800, height: 480 } : { width: 640, height: 360 } });
  pages.set(name, page);
  await page.bringToFront();
  await page.addInitScript(() => localStorage.setItem("bcm-mini-sim-safe-mode", "1"));
  // Keep the fixture independent of remote media and WordPress endpoints.
  await page.route("**/*", (route) => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  page.on("websocket", (socket) => {
    observed.sockets.push(socket.url());
    socket.on("framereceived", ({ payload }) => {
      const message = JSON.parse(payload);
      if (message.type === "welcome") observed.pilotId = message.pilotId;
      if (message.type === "snapshot") observed.wire = { room: message.locationId, ids: message.pilots.map(({ id }) => id) };
    });
  });
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/net-adapter.js")) observed.adapterRequests.push(request.url());
  });
  page.on("pageerror", (error) => observed.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") observed.errors.push(message.text());
  });
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => !!window.BCMiniSimAPI?.getRuntime?.(), null, {timeout:60000,polling:100});
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  const running = () => window.BCMiniSimAPI?.getRuntime()?.running === true;
  const start = page.locator("[data-crew-start]:visible").first();
  await Promise.race([start.waitFor({timeout:60000}), page.waitForFunction(running, null, {timeout:60000,polling:100})]);
  if (!await page.evaluate(running)) await start.click({timeout:60000});
  await page.waitForFunction(running, null, {timeout:60000,polling:100});
  return page;
}

async function limitDrawing(page) {
  await page.evaluate(() => {
    const { renderer } = window.BCMiniSimAPI.getRuntime();
    const draw = renderer.render;
    let lastDraw = -Infinity;
    // The two software renderers compete for CPU. Limit drawing only, and let every
    // game frame continue to update physics, input, Warp, and the local scene.
    renderer.setPixelRatio(0.5);
    renderer.render = function (...args) {
      const now = performance.now();
      if (now - lastDraw < (window.__qaPilotDrawInterval ?? 500)) return;
      lastDraw = now;
      return draw.apply(this, args);
    };
  });
}

async function focusPilot(active, parked) {
  await parked.evaluate(() => { window.__qaPilotDrawInterval = 500; });
  await active.evaluate(() => { window.__qaPilotDrawInterval = 100; });
  await active.bringToFront();
}

function snapshot() {
  const api = window.BCMiniSimAPI;
  const runtime = api?.getRuntime?.();
  const peers = [];
  runtime?.scene?.traverseVisible((object) => {
    if (object.userData.bcmNetPilot) peers.push({ id: object.userData.bcmNetPilot, at: object.position.toArray() });
  });
  const status = document.querySelector("[data-bcm-net-status]");
  const nav = window.BCMDeepSpaceWarpGetReturnSnapshot?.();
  const current = nav?.current;
  return { peers, status: status?.dataset.bcmNetStatus ?? null, text: status?.textContent ?? "",
    at: runtime?.ship?.position?.toArray() ?? null, speed: runtime?.ship?.velocity?.length() ?? null,
    flight: api?.getNetFlightMode?.() ?? null, warp: nav?.mode ?? null,
    sector: current ? [current.x, current.y] : null };
}

async function eventually(read, accept, timeout = 30000) {
  const until = Date.now() + timeout;
  let observed;
  do {
    observed = await read();
    if (accept(observed)) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  } while (Date.now() < until);
  return observed;
}

async function flyForwardTo(page, z, timeout) {
  await page.keyboard.down("KeyW");
  try {
    await page.waitForFunction((limit) => window.BCMiniSimAPI.getRuntime().ship.position.z <= limit,
      z, { timeout, polling: 250 });
  } finally {
    await page.keyboard.up("KeyW");
  }
}

const orbisRoute = process.env.BCM_NET_QA_ORBIS_ROUTE === "1";
const destination = orbisRoute ? { id: "coord--39-29", x: -39, y: 29 } : { id: "coord--41-30", x: -41, y: 30 };

async function jump(page) {
  await page.keyboard.press("KeyV");
  const map = page.locator(".bcm-warp-overlay:not([hidden])");
  const command = await map.locator(".bcm-warp-command").boundingBox();
  check("The START row leaves the Warp screen to the sectors", command.height < 170, Math.round(command.height));
  await openWarpNeighbours(page);
  await map.locator(`[data-warp-grid] .bcm-warp-grid-cell.is-connected[data-sector-id="${destination.id}"]`).click({ timeout: 45000 });
  await map.locator("[data-warp-start]").click({ timeout: 45000 });
  await page.locator('[data-warp-view="tube"]:not([hidden])').waitFor({ timeout: 45000 });
}

async function arrive(page) {
  try {
    await page.waitForFunction(({ x, y }) => {
      const { mode, current } = window.BCMDeepSpaceWarpGetReturnSnapshot();
      return mode === "closed" && current?.x === x && current.y === y;
    }, destination, { timeout: 210000, polling: 250 });
  } catch {
    const actual = await page.evaluate(() => ({
      nav: window.BCMDeepSpaceWarpGetReturnSnapshot(),
      tube: document.querySelector('[data-warp-view="tube"]')?.innerText.slice(0, 450),
      hud: document.querySelector(".bcm-mini-sim-status")?.textContent
    }));
    check("The real Warp run commits its destination", false, actual);
  }
}

async function approachOrbis(page) {
  const held = new Set();
  let range = Infinity;
  try {
    const deadline = Date.now() + 105000;
    while (Date.now() < deadline) {
      if (await page.evaluate(() => window.BCMNetPlanetPresence?.()?.room.startsWith("planet-orbis-"))) return;
      const current = await page.evaluate(() => {
        const runtime = window.BCMiniSimAPI.getRuntime();
        const gate = runtime.scene?.getObjectByName("space-video-zone-0");
        if (!gate) return null;
        const { ship } = runtime;
        const delta = gate.getWorldPosition(ship.position.clone()).sub(ship.position);
        const localRotation = ship.quaternion.clone().invert();
        const aim = delta.clone().multiplyScalar(0.6).clampLength(0, 13)
          .sub(ship.velocity).applyQuaternion(localRotation);
        return { range: delta.length(), aim: aim.toArray() };
      });
      range = current?.range ?? range;
      const keys = [];
      if (current) {
        const [x, y, z] = current.aim;
        if (Math.abs(x) > 1.2) keys.push(x < 0 ? "KeyA" : "KeyD");
        if (Math.abs(y) > 1.2) keys.push(y < 0 ? "KeyC" : "Space");
        if (Math.abs(z) > 1.2) keys.push(z < 0 ? "KeyW" : "KeyS");
      }
      for (const key of held) if (!keys.includes(key)) { await page.keyboard.up(key); held.delete(key); }
      for (const key of keys) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
      await page.waitForTimeout(200);
    }
    assert.fail("Orbis approach did not enter the planet; last gate range " + range.toFixed(1) + " m");
  } finally {
    for (const key of held) await page.keyboard.up(key);
  }
}

const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
try {
  browser = await chromium.launch({ ...qaBrowser() });
  stage("Offline startup");
  const offline = await open("offline", url);
  await offline.waitForTimeout(1200);
  const local = report.pages.offline;
  check("Unflagged game opens no WebSockets, fetches no adapter, and has no browser errors",
    !local.sockets.length && !local.adapterRequests.length && !local.errors.length, local);
  await offline.close();

  stage("Both pilots start on ONI CSS");
  const a = await open("A", onlineUrl);
  await limitDrawing(a);
  const b = await open("B", onlineUrl);
  await limitDrawing(b);
  const observe = async (page, name) => ({ ...await page.evaluate(snapshot), wire: report.pages[name].wire });
  const both = () => Promise.all([observe(a, "A"), observe(b, "B")]);
  const mutual = ([a, b]) => a.peers.length === 1 && b.peers.length === 1 && a.peers[0].id !== b.peers[0].id;
  const station = await eventually(both, mutual);
  check("Both pilots in the same station see one remote ship marker", mutual(station), station);
  const ping = await eventually(both, (pilots) => pilots.every((pilot) => pilot.status === "connected" && /\d+ ms/.test(pilot.text)));
  check("Both pilots show connected state and a measured RTT", ping.every((pilot) => pilot.status === "connected" && /\d+ ms/.test(pilot.text)), ping);

  stage("A departs ONI CSS");
  await focusPilot(a, b);
  await flyForwardTo(a, -87, 180000);
  const separated = ([a, b]) => !a.peers.length && !b.peers.length;
  const inside = "flight-station", outside = "flight--40-30", opus = "flight--41-30";
  const isolated = ([a, b], room) => a.wire?.room === room && b.wire?.room === inside &&
    a.wire.ids.every((id) => id === report.pages.A.pilotId) && b.wire.ids.join() === report.pages.B.pilotId;
  const separateRooms = (pilots, room) => separated(pilots) && isolated(pilots, room) &&
    distance(pilots[1].at, station[1].at) < 0.1;
  const exit = await eventually(both, (pilots) => separateRooms(pilots, outside));
  check("A leaving the station removes the markers on both sides while B stays inside", separateRooms(exit, outside), exit);
  if (orbisRoute) {
    stage("A jumps to Orbis");
    await jump(a);
    await arrive(a);
    stage("A pilots to the real Orbis landing gate");
    await approachOrbis(a);
    const parked = await observe(b, "B");
    check("B remained alone at the station while A landed on Orbis",
      parked.wire?.room === inside && parked.peers.length === 0, parked);

    stage("B flies independently from ONI CSS to the Orbis surface");
    await focusPilot(b, a);
    await flyForwardTo(b, -87, 180000);
    await jump(b);
    await arrive(b);
    await approachOrbis(b);
    const surface = () => {
      const current = window.BCMNetPlanetPresence?.();
      if (!current) return null;
      return { room: current.room, peers: current.scene.children
        .filter(node => node.name === "bcm-net-pilot")
        .map(node => node.userData.bcmNetPilot) };
    };
    const surfacePair = () => Promise.all([a.evaluate(surface), b.evaluate(surface)]);
    const shareSurface = ([first, second]) => first?.room === second?.room &&
      first?.peers.length === 1 && second?.peers.length === 1 && first.peers[0] !== second.peers[0];
    const arrived = await eventually(surfacePair, shareSurface);
    check("Both independently landed pilots see each other over Orbis", shareSurface(arrived), arrived);

    stage("A takes off while B remains on Orbis");
    await focusPilot(a, b);
    await a.locator("[data-orbis-takeoff]").click();
    await a.waitForFunction(() => !window.BCMNetPlanetPresence?.() &&
      !!window.BCMiniSimAPI?.getNetFlightMode?.(), null, { timeout: 60000 });
    const returned = await a.evaluate(() => window.BCMDeepSpaceWarpGetReturnSnapshot?.()?.current);
    check("A returns to the Orbis sector", returned?.x === destination.x && returned?.y === destination.y, returned);
    const returnMode = await a.evaluate(() => window.BCMiniSimAPI.getNetFlightMode());
    check("A resumes exterior flight after Orbis takeoff", returnMode === "exterior", returnMode);
    await a.waitForFunction(label => document.querySelector(".bcm-mini-sim-status")?.textContent.includes(label),
      `СЕКТОР (${destination.x}, ${destination.y})`, {timeout:20000, polling:100});
    const stayed = pilot => pilot?.room === arrived[1].room && pilot.peers.length === 0;
    const remained = await eventually(() => b.evaluate(surface), stayed);
    check("A taking off removes its marker without moving B off Orbis", stayed(remained), remained);
  } else {
    stage("A jumps to Opus");
    await jump(a);
    const transit = await eventually(both, (pilots) => separateRooms(pilots, "flight-idle"));
    check("A starting Warp leaves B in place without A's marker", separateRooms(transit, "flight-idle"), transit);
    await arrive(a);
    const different = await eventually(both, (pilots) => separateRooms(pilots, opus));
    check("A arriving in Opus still leaves B in the station without a remote marker", separateRooms(different, opus), different);

    stage("B departs ONI CSS");
    await focusPilot(b, a);
    await flyForwardTo(b, -87, 180000);
    stage("B jumps to Opus");
    await jump(b);
    await arrive(b);
    const arrived = await eventually(both, mutual);
    check("After B arrives in the same Warp sector both pilots see each other", mutual(arrived), arrived);

    stage("A flies forward in Opus");
    await focusPilot(a, b);
    await flyForwardTo(a, arrived[0].at[2] - 5, 60000);
    stage("B receives A's updated pose");
    const follows = ([a, b]) => a.peers.length === 1 && b.peers.length === 1 &&
      distance(a.at, arrived[0].at) >= 4 && distance(a.at, b.peers[0].at) < 3 &&
      distance(b.peers[0].at, arrived[1].peers[0].at) >= 4;
    const moved = await eventually(both, follows);
    check("B's remote ship marker follows A's real flight movement in 3D", follows(moved), moved);

    stage("A disconnects in Opus");
    await a.close();
    await b.bringToFront();
    const remained = (pilot) => !pilot.peers.length && pilot.status === "connected" && pilot.wire?.room === opus &&
      pilot.wire.ids.join() === report.pages.B.pilotId && pilot.sector?.join() === "-41,30";
    const stillHere = await eventually(() => observe(b, "B"), remained);
    check("Closing A removes its marker while B stays connected in Opus", remained(stillHere), stillHere);
    const errors = [...report.pages.A.errors, ...report.pages.B.errors];
    check("Flagged games have no browser errors", errors.length === 0, errors);
    stage("B reconnects after the relay drops");
    const pilotBeforeDrop = report.pages.B.pilotId;
    await b.evaluate(() => {
      const status = document.querySelector("[data-bcm-net-status]");
      const checkStatus = () => {
        if (status.dataset.bcmNetStatus === "reconnecting") window.__netSawReconnect = true;
      };
      new MutationObserver(checkStatus).observe(status, { attributes: true });
    });
    server.closeWebSockets();
    const sawReconnect = await eventually(() => b.evaluate(() => Boolean(window.__netSawReconnect)), Boolean, 5000);
    check("Dropping the relay shows reconnecting", sawReconnect, sawReconnect);
    const backOnline = (pilot) => pilot.status === "connected" && pilot.wire?.room === opus && /\d+ ms/.test(pilot.text) &&
      report.pages.B.pilotId !== pilotBeforeDrop && pilot.wire.ids.join() === report.pages.B.pilotId;
    const reconnected = await eventually(() => observe(b, "B"), backOnline);
    check("B reconnects and announces its current flight location", backOnline(reconnected), reconnected);
    await b.context().setOffline(true);
    const lost = await eventually(() => b.evaluate(snapshot), (pilot) => pilot.status === "offline", 5000);
    check("An offline browser shows offline without remote markers", lost.status === "offline" && !lost.peers.length, lost);
  }
  report.status = "PASS";
} catch (error) {
  report.failure = error.message;
  report.lastState = Object.fromEntries(await Promise.all([...pages].filter(([, page]) => !page.isClosed())
    .map(async ([name, page]) => [name, await page.evaluate(snapshot).catch(() => null)])));
} finally {
  await browser?.close();
  server.closeWebSockets();
  await new Promise((resolve) => server.close(resolve));
  const output = new URL("../.qa-artifacts/net-two-pilots/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL("report.json", output), JSON.stringify(report, null, 2));
  if (report.failure) console.log(`[${report.stage}] ${report.failure}`, JSON.stringify(report.lastState));
  const pass = report.checks.filter((result) => result.ok).length;
  console.log(`# pass ${pass} / # fail ${report.checks.length - pass || Number(report.status !== "PASS")}`);
  process.exitCode = Number(report.status !== "PASS");
}
