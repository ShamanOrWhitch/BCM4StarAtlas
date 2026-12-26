#!/usr/bin/env node
// IDEA-159, N4: two players in one sector fight the same pirates; the room server keeps their places and health.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-battle-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-battle/", import.meta.url);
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
    window.bcmSaid = [];
    window.addEventListener("bcm:pilot-notice", ({ detail }) => window.bcmSaid.push(detail.text));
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

const SECTOR = { id: "coord--36-29", x: -36, y: 29 };
const pirates = (page) => page.evaluate(() => {
  const { scene, root } = window.BCMiniSimAPI.getRuntime(), now = window.BCMSectorSpace.current();
  const at = [];
  scene.traverseVisible((node) => { if (node.name === "sector-pirate") at.push(node.position.toArray().map(Math.round)); });
  return now && { shared: now.sharedPirates, hp: now.pirateHp, at, hull: window.BCMShipDamage.effects().hull,
    said: [...window.bcmSaid],
    friend: root.querySelector(".bcm-net-friend span")?.textContent ?? null };
});
// Come within 90 m of the pirate, turn the nose to it and pull the trigger the way the pilot does.
const shoot = (page, index) => page.evaluate((i) => {
  const { ship, THREE } = window.BCMiniSimAPI.getRuntime();
  const target = window.BCMSectorSpace.tacticalSnapshot().objects.filter(({ kind }) => kind === "pirate")[i];
  if (!target) return false;
  const place = new THREE.Vector3(target.x, target.y, target.z), eye = place.clone().add(new THREE.Vector3(0, 0, 45));
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, place, new THREE.Vector3(0, 1, 0)));
  window.BCMiniSimAPI.teleport(eye, turn);
  return new Promise((done) => setTimeout(() => {
    const t = window.BCMSectorSpace.tacticalSnapshot().objects.filter(({ kind }) => kind === "pirate")[i];
    ship.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(ship.position, new THREE.Vector3(t.x, t.y, t.z), new THREE.Vector3(0, 1, 0)));
    done(window.BCMiniSimPilotShot());
  }, 350));
}, index);
async function hitOnce(page, index, want) {
  await page.bringToFront();
  let seen;
  for (let n = 0; n < 8; n += 1) {
    await shoot(page, index);
    await page.waitForTimeout(450);
    seen = await pirates(page);
    if (want(seen)) break;
  }
  return seen;
}

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const [a, b] = await Promise.all([open("pearce-x5", { width: 1280, height: 720 }), open("pearce-x5", { width: 812, height: 375, touch: true })]);
  for (const page of [a, b]) {
    await page.bringToFront();
    await page.evaluate((sector) => { window.BCMDeepSpaceWarpForceArrival(sector); }, SECTOR);
    await page.waitForFunction(() => window.BCMSectorSpace.current()?.pirateHp.length === 4, null, { timeout: 30000, polling: 200 });
  }
  const ready = (seen) => seen?.shared && seen.at.length === 4 && seen.at.every((p) => p.some(Boolean));
  const [seenA, seenB] = [await eventually(a, pirates, ready, 30000), await eventually(b, pirates, ready, 30000)];
  check("Both screens draw the room's four pirates", ready(seenA) && ready(seenB), [seenA, seenB]);
  // The page behind stands still, so compare each screen with the server's own latest word for it.
  const goals = async (page) => { await page.bringToFront(); await page.waitForTimeout(700); return (await pirates(page)).at; };
  const [atA, atB] = [await goals(a), await goals(b)];
  const apart = Math.max(...atA.map((p, i) => Math.hypot(...p.map((n, k) => n - atB[i][k]))));
  check("They are in the same places on both screens", apart < 110, { apart: Math.round(apart), atA, atB });

  const first = await hitOnce(a, 0, (seen) => seen.hp[0] < 3);
  const told = await eventually(b, pirates, (seen) => seen.hp[0] === first.hp[0]);
  check("A hit of the first player takes health from the pirate of the second", first.hp[0] < 3 && told.hp[0] === first.hp[0], [first.hp, told.hp]);
  await a.bringToFront();
  await shoot(a, 1);
  await a.waitForTimeout(250);
  await shot(a, "1-desktop-shoots");

  let down = await hitOnce(b, 0, (seen) => seen.hp[0] === 0);
  for (let n = 0; n < 3 && down.hp[0] > 0; n += 1) down = await hitOnce(b, 0, (seen) => seen.hp[0] === 0);
  await shot(b, "2-phone-downs-it");
  const other = await eventually(a, pirates, (seen) => seen.hp[0] === 0 && seen.at.length === 3);
  await shot(a, "3-desktop-three-left");
  check("The second finishes it, and it is gone for both", down.hp[0] === 0 && other.hp[0] === 0 && other.at.length === 3, [down, other]);
  const both = (text) => text.includes("ВМЕСТЕ") && text.includes("+1 toolkit");
  check("Both who hit it are told so and get a toolkit", down.said.some(both) && other.said.some(both), [down.said, other.said]);

  // Stand still and let them shoot: the hull suffers, and the friend sees how much is left.
  const before = other.hull;
  const hurt = await eventually(a, pirates, (seen) => seen.hull < before - 1, 40000);
  await shot(a, "4-desktop-under-fire");
  check("The room's pirates hurt the ship they shoot at", hurt.hull < before - 1, [before, hurt.hull]);
  const label = await eventually(b, pirates, (seen) => /корпус \d+%/.test(seen.friend || ""), 15000);
  await shot(b, "5-phone-sees-friend-hull");
  check("The friend's label shows the hull", /корпус \d+%/.test(label.friend || ""), label.friend);

  // The server is gone: the pirates left alive fly on by this screen's own count.
  server.closeWebSockets();
  server.close();
  const alone = await eventually(a, pirates, (seen) => !seen.shared, 20000);
  const was = alone.at;
  await a.waitForTimeout(1500);
  const after = await pirates(a);
  check("Without the server the fight goes on alone", !after.shared && after.hp[0] === 0 && JSON.stringify(after.at) !== JSON.stringify(was), [alone.hp, after.hp]);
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
  console.log("net-battle", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
