#!/usr/bin/env node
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
let browser;

function check(name, ok, actual) {
  report.checks.push({ name, ok: Boolean(ok), actual });
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(actual));
  assert.ok(ok, `${name}. Actual: ${JSON.stringify(actual)}`);
}

async function open(name, target) {
  const observed = report.pages[name] = { sockets: [], adapterRequests: [], errors: [] };
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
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
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 60000 });
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime()?.running, null, { timeout: 60000 });
  return page;
}

function snapshot() {
  const { ship, scene } = window.BCMiniSimAPI.getRuntime();
  const peers = [];
  scene.traverseVisible((object) => {
    if (object.userData.bcmNetPilot) peers.push({ id: object.userData.bcmNetPilot, at: object.position.toArray() });
  });
  const status = document.querySelector("[data-bcm-net-status]");
  const current = window.BCMDeepSpaceWarpGetReturnSnapshot?.()?.current;
  return { peers, status: status?.dataset.bcmNetStatus ?? null, text: status?.textContent ?? "",
    at: ship.position.toArray(), sector: current ? [current.x, current.y] : null };
}

async function eventually(read, accept, timeout = 18000) {
  const until = Date.now() + timeout;
  let observed;
  do {
    observed = await read();
    if (accept(observed)) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  } while (Date.now() < until);
  return observed;
}

async function depart(page) {
  await page.keyboard.down("KeyW");
  try {
    await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().ship.position.z < -87,
      null, { timeout: 180000, polling: 250 });
  } finally {
    await page.keyboard.up("KeyW");
  }
}

const destination = { id: "coord--41-30", x: -41, y: 30 };

async function jump(page) {
  await page.keyboard.press("KeyV");
  const map = page.locator(".bcm-warp-overlay:not([hidden])");
  await map.locator(`[data-warp-grid] .bcm-warp-grid-cell.is-connected[data-sector-id="${destination.id}"]`).click({ timeout: 45000 });
  await map.locator("[data-warp-start]").click({ timeout: 45000 });
  await page.locator('[data-warp-view="tube"]:not([hidden])').waitFor({ timeout: 45000 });
}

async function arrive(page) {
  try {
    await page.waitForFunction(({ x, y }) => {
      const { mode, current } = window.BCMDeepSpaceWarpGetReturnSnapshot();
      return mode === "closed" && current?.x === x && current.y === y;
    }, destination, { timeout: 150000, polling: 250 });
  } catch {
    const actual = await page.evaluate(() => ({
      nav: window.BCMDeepSpaceWarpGetReturnSnapshot(),
      tube: document.querySelector('[data-warp-view="tube"]')?.innerText.slice(0, 450),
      hud: document.querySelector(".bcm-mini-sim-status")?.textContent
    }));
    check("The real Warp run commits its Opus arrival", false, actual);
  }
}

const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
try {
  browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
  const offline = await open("offline", url);
  await offline.waitForTimeout(1200);
  const local = report.pages.offline;
  check("Unflagged game opens no WebSockets, fetches no adapter, and has no browser errors",
    !local.sockets.length && !local.adapterRequests.length && !local.errors.length, local);
  await offline.close();

  const a = await open("A", onlineUrl);
  const b = await open("B", onlineUrl);
  const observe = async (page, name) => ({ ...await page.evaluate(snapshot), wire: report.pages[name].wire });
  const both = () => Promise.all([observe(a, "A"), observe(b, "B")]);
  const mutual = ([a, b]) => a.peers.length === 1 && b.peers.length === 1 && a.peers[0].id !== b.peers[0].id;
  const station = await eventually(both, mutual);
  check("Both pilots in the same station see one remote ship marker", mutual(station), station);
  const ping = await eventually(both, (pilots) => pilots.every((pilot) => pilot.status === "connected" && /\d+ ms/.test(pilot.text)));
  check("Both pilots show connected state and a measured RTT", ping.every((pilot) => pilot.status === "connected" && /\d+ ms/.test(pilot.text)), ping);

  await depart(a);
  const separated = ([a, b]) => !a.peers.length && !b.peers.length;
  const inside = "flight-station", outside = "flight--40-30", opus = "flight--41-30";
  const isolated = ([a, b], room) => a.wire?.room === room && b.wire?.room === inside &&
    a.wire.ids.every((id) => id === report.pages.A.pilotId) && b.wire.ids.join() === report.pages.B.pilotId;
  const exit = await eventually(both, (pilots) => separated(pilots) && isolated(pilots, outside));
  check("A leaving the station removes the markers on both sides while B stays inside",
    separated(exit) && isolated(exit, outside) && distance(exit[1].at, station[1].at) < 0.1, exit);
  await jump(a);
  const transit = await eventually(both, (pilots) => isolated(pilots, "flight-idle"));
  check("A starting Warp leaves B in place without A's marker", separated(transit) && isolated(transit, "flight-idle") &&
    distance(transit[1].at, station[1].at) < 0.1, transit);
  await arrive(a);
  const different = await eventually(both, (pilots) => isolated(pilots, opus));
  check("A arriving in Opus still leaves B in the station without a remote marker",
    separated(different) && isolated(different, opus) && distance(different[1].at, station[1].at) < 0.1, different);

  await depart(b);
  await jump(b);
  await arrive(b);
  const arrived = await eventually(both, mutual);
  check("After B arrives in the same Warp sector both pilots see each other", mutual(arrived), arrived);

  await a.keyboard.down("KeyW");
  let moved;
  const follows = ([a, b]) => a.peers.length === 1 && b.peers.length === 1 &&
    distance(a.at, arrived[0].at) >= 4 && distance(a.at, b.peers[0].at) < 3 &&
    distance(b.peers[0].at, arrived[1].peers[0].at) >= 4;
  try { moved = await eventually(both, follows); }
  finally { await a.keyboard.up("KeyW"); }
  check("B's remote ship marker follows A's real flight movement in 3D", follows(moved), moved);

  await a.close();
  const stillHere = await eventually(() => b.evaluate(snapshot), (pilot) => pilot.peers.length === 0);
  check("Closing A removes its marker while B stays connected in Opus",
    stillHere.peers.length === 0 && stillHere.status === "connected" && stillHere.sector?.join() === "-41,30", stillHere);
  const errors = [...report.pages.A.errors, ...report.pages.B.errors];
  check("Flagged games have no browser errors", errors.length === 0, errors);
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
  report.status = "PASS";
} catch (error) {
  report.failure = error.message.split("\n")[0];
} finally {
  await browser?.close();
  server.closeWebSockets();
  await new Promise((resolve) => server.close(resolve));
  const output = new URL("../.qa-artifacts/net-two-pilots/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL("report.json", output), JSON.stringify(report, null, 2));
  if (report.failure) console.log(report.failure);
  const pass = report.checks.filter((result) => result.ok).length;
  console.log(`# pass ${pass} / # fail ${report.checks.length - pass || Number(report.status !== "PASS")}`);
  process.exitCode = Number(report.status !== "PASS");
}
