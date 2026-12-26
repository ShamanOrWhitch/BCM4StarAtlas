#!/usr/bin/env node
// IDEA-159, N2: from the menu one pilot creates a room, the friend types its code on a phone, both fly and meet.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-lobby-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-lobby/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createNetworkLabServer({ publicRooms: true, allowedOrigins: [url.origin] });
server.listen(0, "127.0.0.1");
await once(server, "listening");
const report = { checks: [], errors: [], status: "FAIL" };
let browser;

function check(name, ok, actual) {
  report.checks.push({ name, ok: Boolean(ok), actual });
  console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(actual));
  assert.ok(ok, name);
}
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(name + ".png", output)) });

async function menu({ width, height, touch = false, address = `ws://127.0.0.1:${server.address().port}`, pad = false }) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  await page.addInitScript(({ address, pad }) => {
    localStorage.setItem("bcm-mini-sim-safe-mode", "1");
    let config;
    Object.defineProperty(window, "BCMMiniSimConfig", { configurable: true, get: () => config,
      set: (next) => { config = { ...next, netServer: address }; } });
    if (!pad) return;
    window.__held = new Set();
    navigator.getGamepads = () => [{ connected: true, id: "QA pad", index: 0, mapping: "standard", axes: [0, 0, 0, 0], timestamp: performance.now(),
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.__held.has(i), touched: false, value: window.__held.has(i) ? 1 : 0 })) }];
  }, { address, pad });
  await page.route("**/*", (route) => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  page.on("pageerror", (error) => report.errors.push(error.message));
  await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await ready(page);
  return page;
}
const ready = (page) => page.waitForFunction(() => !!window.BCMiniSimAPI?.getRuntime?.(), null, { timeout: 60000, polling: 100 });
const line = (page) => page.locator(".bcm-mini-sim-network-status").textContent();
const says = (page, text) => page.waitForFunction((value) =>
  document.querySelector(".bcm-mini-sim-network-status")?.textContent.includes(value), text, { timeout: 20000, polling: 100 });
// Every control of the panel is on the screen, large enough for a finger, and nothing lies over it.
const reach = (page) => page.evaluate(() => [...document.querySelectorAll(
  ".bcm-mini-sim-start, .bcm-mini-sim-network, .bcm-net-lobby button, .bcm-net-lobby input")].map((node) => {
  const r = node.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { text: node.textContent || node.placeholder, height: Math.round(r.height), top: Math.round(r.top),
    ok: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && r.height >= 43 && node.contains(hit) };
}));
const tap = (page, selector, touch) => touch ? page.locator(selector).tap() : page.locator(selector).click();

async function fly(page, touch) {
  await tap(page, ".bcm-mini-sim-start", touch);
  const running = () => window.BCMiniSimAPI?.getRuntime()?.running === true;
  const start = page.locator("[data-crew-start]:visible").first();
  await start.waitFor({ timeout: 60000 });
  await start.click({ timeout: 60000 });
  await page.waitForFunction(running, null, { timeout: 60000, polling: 100 });
}
const meets = async (page) => {
  await page.bringToFront();
  return page.waitForFunction(() => {
    let peers = 0;
    window.BCMiniSimAPI.getRuntime().scene.traverseVisible((node) => { if (node.userData.bcmNetPilot) peers += 1; });
    return peers === 1;
  }, null, { timeout: 30000, polling: 200 }).then(() => true, () => false);
};

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const host = await menu({ width: 1280, height: 720 });
  await tap(host, ".bcm-mini-sim-network");
  await shot(host, "1-desktop-panel");
  let seen = await reach(host);
  check("Desktop: the panel is in reach", seen.length === 5 && seen.every(({ ok }) => ok), seen);
  await Promise.all([host.waitForURL(/bcm_net=/, { waitUntil: "commit" }), tap(host, "[data-net-create]")]);
  await ready(host);
  await says(host, "Ждём друга");
  const code = await host.locator(".bcm-net-code").textContent();
  check("Creating a room shows its code", /^[A-HJ-NP-Z2-9]{6}$/.test(code) && host.url().includes(code), code);
  await shot(host, "2-desktop-room");
  seen = await reach(host);
  check("Desktop: the room is in reach", seen.every(({ ok }) => ok), seen);

  const friend = await menu({ width: 375, height: 812, touch: true });
  await tap(friend, ".bcm-mini-sim-network", true);
  await shot(friend, "3-phone-panel");
  seen = await reach(friend);
  check("Phone upright: the panel is in reach", seen.length === 5 && seen.every(({ ok }) => ok), seen);
  await friend.locator("[data-net-code]").fill("AB1");
  await tap(friend, "[data-net-join]", true);
  check("A wrong code is explained, not followed", (await line(friend)).includes("6 знаков") && !friend.url().includes("bcm_net"), await line(friend));
  await friend.locator("[data-net-code]").fill("");
  // Lower case with a space, as people type; C, V and Enter are flight keys outside the field.
  await friend.locator("[data-net-code]").pressSequentially(`${code.slice(0, 3)} ${code.slice(3)}`.toLowerCase());
  await Promise.all([friend.waitForURL(new RegExp("bcm_net=" + code), { waitUntil: "commit" }), friend.keyboard.press("Enter")]);
  await ready(friend);
  await Promise.all([says(friend, "игроков: 2"), says(host, "игроков: 2")]);
  check("Both learn in the menu that the friend is here", true, await line(host));
  await shot(friend, "4-phone-room");
  seen = await reach(friend);
  check("Phone upright: the room is in reach", seen.every(({ ok }) => ok), seen);
  await friend.setViewportSize({ width: 812, height: 375 });
  await friend.waitForTimeout(500);
  await shot(friend, "5-phone-sideways-room");
  seen = await reach(friend);
  check("Phone sideways: the room is in reach", seen.every(({ ok }) => ok), seen);

  await host.bringToFront();
  await fly(host);
  await friend.bringToFront();
  await fly(friend, true);
  check("The friend sees the host in flight", await meets(friend), code);
  await shot(friend, "6-together");
  check("The host sees the friend in flight", await meets(host), code);
  await friend.context().close();
  await host.context().close();

  // The whole way with a gamepad: down to the network entry, A, down to the field, six signs, A joins.
  const pad = await menu({ width: 1280, height: 720, pad: true });
  const press = async (button) => {
    await pad.evaluate((b) => window.__held.add(b), button); await pad.waitForTimeout(110);
    await pad.evaluate((b) => window.__held.delete(b), button); await pad.waitForTimeout(200);
  };
  const focused = () => pad.evaluate(() => document.activeElement?.className + " " + [...document.activeElement?.attributes ?? []].map((a) => a.name).join(" "));
  await pad.waitForTimeout(500);
  await press(13); await press(0);
  assert.equal(await pad.locator(".bcm-net-lobby").isVisible(), true, await focused());
  await press(13); await press(13);
  assert.match(await focused(), /data-net-code/);
  for (const steps of [0, 1, 2, -1, 3, 0]) {
    await press(0);
    for (let i = 0; i < Math.abs(steps); i += 1) await press(steps > 0 ? 15 : 14);
  }
  const typed = await pad.locator("[data-net-code]").inputValue();
  check("The pad writes a code", typed === "ABC9DA", typed);
  await shot(pad, "7-pad-code");
  await press(0);
  await Promise.all([pad.waitForURL(/bcm_net=ABC9DA/, { waitUntil: "commit" }), press(0).catch(() => {})]);
  await ready(pad);
  await says(pad, "Ждём друга");
  check("The pad joins the room", true, await line(pad));
  await Promise.all([pad.waitForURL((next) => !next.search.includes("bcm_net"), { waitUntil: "commit" }), tap(pad, "[data-net-leave]")]);
  check("Leaving the room returns to the plain game", true, pad.url());
  await pad.context().close();

  const none = await menu({ width: 812, height: 375, touch: true, address: "" });
  await tap(none, ".bcm-mini-sim-network", true);
  check("Without a server the menu offers no room", await none.locator(".bcm-net-lobby").count() === 0 && (await line(none)).includes("нужен сервер"), await line(none));
  await none.context().close();
  const sideways = await menu({ width: 812, height: 375, touch: true });
  await tap(sideways, ".bcm-mini-sim-network", true);
  await shot(sideways, "8-phone-sideways-panel");
  seen = await reach(sideways);
  check("Phone sideways: the panel is in reach", seen.length === 5 && seen.every(({ ok }) => ok), seen);
  check("No browser errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.failure = String(error?.stack || error);
  console.log(report.failure);
} finally {
  await browser?.close();
  server.closeWebSockets();
  await new Promise((resolve) => server.close(resolve));
  await writeFile(new URL("report.json", output), JSON.stringify(report, null, 2));
  console.log("net-lobby", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
