#!/usr/bin/env node
// IDEA-159, N3: the friend's own ship with a name and an arrow, and one Warp jump for two.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-ship-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { openWarpNeighbours, qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-ship/", import.meta.url);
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

async function open(shipId, { width, height, touch = false }) {
  const target = new URL(url);
  target.searchParams.set("bcm_net", "ABC234");
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  await page.addInitScript((address) => {
    localStorage.setItem("bcm-mini-sim-safe-mode", "1");
    let config;
    Object.defineProperty(window, "BCMMiniSimConfig", { configurable: true, get: () => config,
      set: (next) => { config = { ...next, netServer: address }; } });
  }, `ws://127.0.0.1:${server.address().port}`);
  await page.route("**/*", (route) => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  page.on("pageerror", (error) => report.errors.push(error.message));
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => !!window.BCMiniSimAPI?.getRuntime?.(), null, { timeout: 60000, polling: 100 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  const start = page.locator("[data-crew-start]:visible").first();
  await start.waitFor({ timeout: 60000 });
  await page.locator(`select:has(option[value="${shipId}"])`).first().selectOption(shipId);
  await start.click({ timeout: 60000 });
  await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().running === true, null, { timeout: 60000, polling: 100 });
  return page;
}

const friend = (page) => page.evaluate(() => {
  const { scene, ship, root } = window.BCMiniSimAPI.getRuntime();
  let seen = null;
  scene.traverseVisible((node) => {
    if (!node.userData.bcmNetPilot) return;
    const holder = node.children[0], hull = holder?.children[0];
    seen = { hull: hull?.name ?? null, cone: node.material.visible, id: window.BCMiniSimAPI.getVoyageShip().id,
      apart: holder ? Math.round(holder.getWorldPosition(ship.position.clone()).distanceTo(ship.position)) : 0 };
  });
  const label = root.querySelector(".bcm-net-friend"), words = label?.querySelector("span")?.getBoundingClientRect();
  return seen && { ...seen, text: label?.textContent ?? null, off: label?.classList.contains("is-off"),
    inside: !!words && words.left >= 0 && words.right <= innerWidth && words.top >= 0 && words.bottom <= innerHeight };
});
async function eventually(page, read, accept, timeout = 15000) {
  await page.bringToFront();
  const deadline = Date.now() + timeout;
  let seen;
  do {
    seen = await read(page);
    if (accept(seen)) break;
    await page.waitForTimeout(250);
  } while (Date.now() < deadline);
  return seen;
}

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const a = await open("opal", { width: 1280, height: 720 });
  const b = await open("solos", { width: 375, height: 812, touch: true });
  const dressed = (name) => (seen) => seen?.hull === name && !seen.cone && seen.apart > 8 && seen.text.includes(name) && seen.inside;
  const nameA = await a.evaluate(() => window.BCMMiniCrewSelection.players[0].name.split(" ")[0]);
  const onPhone = await eventually(b, friend, dressed("Opal Jet"));
  await b.waitForTimeout(800);
  await shot(b, "1-phone-sees-opal");
  check("The phone sees the friend's Opal Jet, not a cone", dressed("Opal Jet")(onPhone) && onPhone.text.includes(nameA), onPhone);
  const onDesktop = await eventually(a, friend, dressed("Solos"));
  await a.waitForTimeout(800);
  await shot(a, "2-desktop-sees-solos");
  check("The desktop sees the friend's Solos", dressed("Solos")(onDesktop), onDesktop);

  // The friend stays; turn round, and the arrow at the edge shows where they are.
  await a.evaluate(() => {
    const { ship, THREE } = window.BCMiniSimAPI.getRuntime();
    window.BCMiniSimAPI.teleport(ship.position.clone(), ship.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)));
  });
  const behind = await eventually(a, friend, (seen) => seen?.off && seen.inside, 8000);
  await shot(a, "3-arrow-to-friend");
  check("With the friend behind, an arrow waits at the edge", behind?.off && behind.inside, behind);

  await a.keyboard.press("KeyV");
  await openWarpNeighbours(a);
  await a.locator('[data-warp-grid] .bcm-warp-grid-cell.is-connected[data-sector-id="coord--41-30"]').click({ timeout: 45000 });
  await a.locator("[data-warp-start]").click({ timeout: 45000 });
  await a.locator('[data-warp-view="tube"]:not([hidden])').waitFor({ timeout: 45000 });
  await a.waitForTimeout(1500);
  const call = () => b.evaluate(() => {
    const node = document.querySelector(".bcm-net-warp"), r = node?.getBoundingClientRect();
    const hit = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return node && { text: node.textContent, height: Math.round(r.height), ok: r.height >= 44 && r.left >= 0 && r.right <= innerWidth && node.contains(hit) };
  });
  const called = await eventually(b, call, (seen) => seen?.ok, 15000);
  await shot(b, "4-phone-call-to-warp");
  check("The phone is told where the friend jumps", called?.ok && called.text.includes(nameA) && called.text.includes("X -41, Y 30. Нажми"), called);
  await b.locator(".bcm-net-warp").tap();
  await b.locator("[data-warp-start]").waitFor({ timeout: 20000 });
  const chosen = await b.evaluate(() => ({ target: window.BCMDeepSpaceWarpGetReturnSnapshot().targetSectorId,
    ready: !document.querySelector("[data-warp-start]").disabled }));
  await shot(b, "5-phone-map-with-target");
  check("One tap opens the map with that sector chosen", chosen.target === "coord--41-30" && chosen.ready, chosen);
  await b.locator("[data-warp-start]").tap();
  await b.locator('[data-warp-view="tube"]:not([hidden])').waitFor({ timeout: 45000 });

  // The runs themselves are the Warp game, flown for real in net-two-pilots-probe.mjs; here both arrive at once.
  for (const page of [a, b]) {
    await page.bringToFront();
    await page.evaluate(() => { window.BCMDeepSpaceWarpForceArrival({ id: "coord--41-30", x: -41, y: 30 }); });
    await page.waitForFunction(() => {
      const { mode, current } = window.BCMDeepSpaceWarpGetReturnSnapshot();
      return mode === "closed" && current?.x === -41 && current.y === 30;
    }, null, { timeout: 20000, polling: 250 });
  }
  const together = await eventually(b, friend, dressed("Opal Jet"));
  await b.waitForTimeout(800);
  await shot(b, "6-phone-together-in-opus");
  check("Both meet again in the new sector", dressed("Opal Jet")(together), together);
  // A step back: the friend's ship from behind, straight ahead, at its true place.
  for (const [page, name, file] of [[b, "Opal Jet", "7-phone-opal-from-behind"], [a, "Solos", "8-desktop-solos-from-behind"]]) {
    await page.bringToFront();
    await page.evaluate(() => {
      const { ship, THREE } = window.BCMiniSimAPI.getRuntime();
      const back = new THREE.Vector3(1, 2, 28).applyQuaternion(ship.quaternion);
      window.BCMiniSimAPI.teleport(ship.position.clone().add(back), ship.quaternion.clone());
    });
    const ahead = await eventually(page, friend, (seen) => dressed(name)(seen) && !seen.off && / \d+ м$/.test(seen.text) && Math.abs(seen.apart - 28) < 3);
    await page.waitForTimeout(700);
    await shot(page, file);
    check(name + " is straight ahead with its distance", !ahead.off && Math.abs(ahead.apart - 28) < 3, ahead);
    await page.evaluate(() => {
      const { ship, THREE } = window.BCMiniSimAPI.getRuntime();
      window.BCMiniSimAPI.teleport(ship.position.clone().add(new THREE.Vector3(-1, -2, -28).applyQuaternion(ship.quaternion)), ship.quaternion.clone());
    });
    await page.waitForTimeout(500);
  }
  const again = await call();
  check("The call is over on arrival", again.height === 0, again);
  await a.context().close();
  const gone = await eventually(b, () => b.evaluate(() => document.querySelectorAll(".bcm-net-friend").length), (n) => n === 0, 10000);
  check("The friend's words leave with the friend", gone === 0, gone);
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
  console.log("net-ship", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
