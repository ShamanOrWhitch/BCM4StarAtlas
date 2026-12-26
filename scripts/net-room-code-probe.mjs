#!/usr/bin/env node
// IDEA-159, N1: the real game joins a room by its code; another code in the same place sees nobody.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-room-code-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-room-code/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createNetworkLabServer({ publicRooms: true, allowedOrigins: [url.origin] });
server.listen(0, "127.0.0.1");
await once(server, "listening");
const netServer = `ws://127.0.0.1:${server.address().port}`;
const report = { checks: [], errors: [], status: "FAIL" };
let browser;

function check(name, ok, actual) {
  report.checks.push({ name, ok: Boolean(ok), actual });
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(actual));
  assert.ok(ok, name);
}

async function open(code, address) {
  const target = new URL(url);
  target.searchParams.set("bcm_net", code);
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  await page.addInitScript((value) => {
    localStorage.setItem("bcm-mini-sim-safe-mode", "1");
    let config;
    // The site prints this setting from wp-config.php; the fixture has none.
    Object.defineProperty(window, "BCMMiniSimConfig", { configurable: true, get: () => config,
      set: (next) => { config = { ...next, netServer: value }; } });
  }, address);
  await page.route("**/*", (route) => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  page.on("pageerror", (error) => report.errors.push(error.message));
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => !!window.BCMiniSimAPI?.getRuntime?.(), null, { timeout: 60000, polling: 100 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  const running = () => window.BCMiniSimAPI?.getRuntime()?.running === true;
  const start = page.locator("[data-crew-start]:visible").first();
  await Promise.race([start.waitFor({ timeout: 60000 }), page.waitForFunction(running, null, { timeout: 60000, polling: 100 })]);
  if (!await page.evaluate(running)) await start.click({ timeout: 60000 });
  await page.waitForFunction(running, null, { timeout: 60000, polling: 100 });
  return page;
}

const look = (page) => page.evaluate(() => {
  let peers = 0;
  window.BCMiniSimAPI.getRuntime().scene.traverseVisible((node) => { if (node.userData.bcmNetPilot) peers += 1; });
  const badge = document.querySelector("[data-bcm-net-status]");
  return { peers, status: badge?.dataset.bcmNetStatus ?? null, text: badge?.textContent ?? "" };
});

async function eventually(page, accept) {
  const deadline = Date.now() + 20000;
  let seen;
  do {
    seen = await look(page);
    if (accept(seen)) break;
    await page.waitForTimeout(200);
  } while (Date.now() < deadline);
  return seen;
}

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const a = await open("ABC234", netServer);
  const b = await open("abc234", netServer);
  const meet = (seen) => seen.peers === 1 && seen.status === "connected";
  const seenByB = await eventually(b, meet);
  await b.screenshot({ path: fileURLToPath(new URL("together.png", output)) });
  await a.bringToFront();
  const seenByA = await eventually(a, meet);
  check("Two games with one code see each other", meet(seenByA) && meet(seenByB), { seenByA, seenByB });
  check("The badge names the room", seenByA.text.includes("ABC234"), seenByA.text);
  await b.close();
  const alone = (seen) => seen.peers === 0 && seen.status === "connected";
  const left = await eventually(a, alone);
  check("The friend's marker goes when they leave", alone(left), left);

  const stranger = await open("XYZ789", netServer);
  await eventually(stranger, (seen) => seen.status === "connected");
  await stranger.waitForTimeout(2000);
  const apart = await look(stranger);
  const stillAlone = await look(a);
  check("Another code in the same place sees nobody", alone(apart) && alone(stillAlone), { apart, stillAlone });
  await stranger.close();
  await a.close();

  const unset = await open("ABC234", "");
  const none = await eventually(unset, (seen) => seen.status === "unavailable");
  check("Without a configured server the game runs and says so", none.status === "unavailable", none);
  check("No browser errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.failure = error.message;
  console.log(error.message);
} finally {
  await browser?.close();
  server.closeWebSockets();
  await new Promise((resolve) => server.close(resolve));
  await writeFile(new URL("report.json", output), JSON.stringify(report, null, 2));
  console.log("net-room-code", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
