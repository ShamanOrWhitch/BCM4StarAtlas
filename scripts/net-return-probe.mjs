#!/usr/bin/env node
// IDEA-159, N6: the internet blinks, then the light goes out. The pilot comes back to the same room, and no ghost stays there.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-return-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { connect, createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-return/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createNetworkLabServer({ publicRooms: true, allowedOrigins: [url.origin] });
server.listen(0, "127.0.0.1");
await once(server, "listening");
// The friend plays through this wire. When it is cut, the server hears nothing: no goodbye, only silence.
const lines = new Set();
const wire = createServer((near) => {
  const far = connect(server.address().port, "127.0.0.1"), pair = { near, far };
  lines.add(pair);
  near.pipe(far);
  far.pipe(near);
  for (const end of [near, far]) end.on("error", () => {});
});
wire.listen(0, "127.0.0.1");
await once(wire, "listening");
function cutTheWire() {
  for (const { near, far } of lines) {
    near.unpipe(far);
    far.unpipe(near);
    far.resume();
    near.destroy();
  }
}
const at = (port) => `ws://127.0.0.1:${port}`;
const report = { checks: [], errors: [], status: "FAIL" };
let browser;

function check(name, ok, actual) {
  report.checks.push({ name, ok: Boolean(ok), actual });
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(actual));
  assert.ok(ok, name);
}
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(name + ".png", output)) });
const ready = (page) => page.waitForFunction(() => !!window.BCMiniSimAPI?.getRuntime?.(), null, { timeout: 60000, polling: 100 });
const says = (page, text, timeout = 30000) => page.waitForFunction((value) =>
  document.querySelector(".bcm-mini-sim-network-status")?.textContent.includes(value), text, { timeout, polling: 100 });
const status = (page, value) => page.waitForFunction((want) =>
  document.querySelector("[data-bcm-net-status]")?.dataset.bcmNetStatus === want, value, { timeout: 30000, polling: 50 });
const reach = (page) => page.evaluate(() => [...document.querySelectorAll(
  ".bcm-mini-sim-start, .bcm-mini-sim-network, .bcm-net-lobby button, .bcm-net-lobby input, .bcm-net-lobby .bcm-mini-sim-network-status")].map((node) => {
  const r = node.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { text: node.textContent || node.placeholder, height: Math.round(r.height), top: Math.round(r.top),
    ok: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && (r.height >= 43 || node.matches(".bcm-mini-sim-network-status")) && node.contains(hit) };
}));

async function computer(options, address) {
  const context = await browser.newContext(options);
  await context.addInitScript((value) => {
    localStorage.setItem("bcm-mini-sim-safe-mode", "1");
    window.__notices = [];
    window.addEventListener("bcm:pilot-notice", (event) => window.__notices.push(event.detail.text));
    let config;
    Object.defineProperty(window, "BCMMiniSimConfig", { configurable: true, get: () => config,
      set: (next) => { config = { ...next, netServer: value }; } });
  }, address);
  await context.route("**/*", (route) => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  return context;
}
async function open(context, code) {
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  const target = new URL(url);
  if (code) target.searchParams.set("bcm_net", code);
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await ready(page);
  return page;
}

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const host = await open(await computer({ viewport: { width: 640, height: 360 } }, at(server.address().port)), "ABC234");
  const home = await computer({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }, at(wire.address().port));
  let friend = await open(home, "ABC234");
  await Promise.all([says(host, "игроков: 2"), says(friend, "игроков: 2")]);

  // 1. The internet blinks, the page stays open.
  await home.setOffline(true);
  await status(friend, "offline");
  // A goodbye that never left the phone: the server then learns it from its heartbeat, 20 to 40 seconds later.
  await Promise.all([says(friend, "Нет связи"), says(host, "Ждём друга", 60000)]);
  await home.setOffline(false);
  await status(friend, "connected");
  await Promise.all([says(host, "игроков: 2"), says(friend, "игроков: 2")]);
  const notices = await friend.evaluate(() => window.__notices);
  check("The internet blinked: the game says so and returns by itself",
    notices.some((text) => text.includes("Связь пропала") && text.includes("ABC234")) && notices.some((text) => text.includes("Связь вернулась")), notices);

  // 2. The light goes out: the server hears no goodbye. The game is opened anew without the code.
  cutTheWire();
  await friend.close();
  const cutAt = Date.now();
  await host.waitForTimeout(500);
  check("The server does not know yet that the friend is gone", (await host.locator(".bcm-mini-sim-network-status").textContent()).includes("игроков: 2"), "2");
  friend = await open(home);
  await friend.locator("[data-net-back]").waitFor({ timeout: 10000 });
  await shot(friend, "1-phone-way-back");
  let seen = await reach(friend);
  check("Phone upright: the way back is in reach", seen.length === 7 && seen.every(({ ok }) => ok) && seen.some(({ text }) => text.includes("ABC234")), seen);
  await friend.setViewportSize({ width: 812, height: 375 });
  await friend.waitForTimeout(400);
  await shot(friend, "2-phone-sideways-way-back");
  seen = await reach(friend);
  check("Phone sideways: the way back is in reach", seen.length === 7 && seen.every(({ ok }) => ok), seen);
  await Promise.all([friend.waitForURL(/bcm_net=ABC234/, { waitUntil: "commit" }), friend.locator("[data-net-back]").tap()]);
  await ready(friend);
  await status(friend, "connected");
  await Promise.all([says(host, "игроков: 2"), says(friend, "игроков: 2")]);
  const took = Date.now() - cutAt;
  await friend.waitForTimeout(6000);
  const counts = await Promise.all([host, friend].map((page) => page.locator(".bcm-mini-sim-network-status").textContent()));
  check("Back in the same room, and the ghost of the lost link is gone", counts.every((text) => text.includes("игроков: 2")), { counts, took });
  await shot(friend, "3-phone-room-again");

  // 3. Whoever leaves the room is not called back.
  await Promise.all([friend.waitForURL((next) => !next.search.includes("bcm_net"), { waitUntil: "commit" }), friend.locator("[data-net-leave]").tap()]);
  await ready(friend);
  check("After leaving the room there is no way back in the menu", await friend.locator("[data-net-back]").count() === 0, friend.url());
  check("No browser errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.failure = String(error?.stack || error);
  console.log(report.failure);
} finally {
  await browser?.close();
  for (const { near, far } of lines) { near.destroy(); far.destroy(); }
  wire.close();
  server.closeWebSockets();
  await new Promise((resolve) => server.close(resolve));
  await writeFile(new URL("report.json", output), JSON.stringify(report, null, 2));
  console.log("net-return", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
