#!/usr/bin/env node
// IDEA-159, N4: two players in one sector wake the same hidden Tufa and break the same rocks; the room server counts for both.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-tufa-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-tufa/", import.meta.url);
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

// A dust sector without pirates: two hidden Tufa and many small rocks.
const SECTOR = { id: "coord--36-31", x: -36, y: 31 };
const look = (page) => page.evaluate(() => {
  const now = window.BCMSectorSpace.current(), { scene, root } = window.BCMiniSimAPI.getRuntime();
  const rocks = [];
  scene.traverse((node) => { if (node.name === "sector-rock") rocks.push(node.position.toArray().map(Math.round).join()); });
  return now && { shared: now.sharedPirates, tufa: now.lurkers, broken: now.broken, rocks, hull: window.BCMShipDamage.effects().hull,
    said: [...window.bcmSaid], friend: root.querySelector(".bcm-net-friend span")?.textContent ?? null };
});
// Stand away metres from a place with a clear line to it, nose at it, and pull the trigger the way the pilot does.
const aimAt = (page, at, away, fire = true) => page.evaluate(([to, far, pull]) => {
  const { ship, THREE } = window.BCMiniSimAPI.getRuntime(), S = window.BCMSectorSpace;
  const place = new THREE.Vector3(...to), up = new THREE.Vector3(0, 1, 0);
  const rocks = S.layout(window.BCMSectorKinds.at(-36, 31)).rocks.map((r) => ({ x: r.x, y: r.y, z: r.z, r: r.size * 0.45 }))
    .filter((r) => Math.hypot(r.x - to[0], r.y - to[1], r.z - to[2]) > 1);
  const ways = [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0.7, 0.3, 0.7], [-0.7, 0.3, 0.7], [0.7, -0.3, -0.7], [0, 0.9, 0.4]];
  const eye = ways.map((way) => place.clone().add(new THREE.Vector3(...way).normalize().multiplyScalar(far)))
    .find((from) => !S.firstRockContact(from, place, rocks, 6, null));
  if (!eye) return false;
  window.BCMiniSimAPI.teleport(eye, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, place, up)));
  return new Promise((done) => setTimeout(() => {
    ship.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(ship.position, place, up));
    done(pull ? window.BCMiniSimPilotShot() : true);
  }, 350));
}, [at, away, fire]);
const tufaAt = async (page, i) => { const { x, y, z } = (await look(page)).tufa[i]; return [x, y, z]; };
// One shot, then its answer: a slow machine draws the hit late, and a second shot in the air broke the rock meant for the friend.
async function shootUntil(page, read, away, want) {
  await page.bringToFront();
  let seen;
  for (let n = 0; n < 10; n += 1) {
    await aimAt(page, await read(), away);
    seen = await eventually(page, look, want, 5000);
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
    await page.waitForFunction(() => window.BCMSectorSpace.current()?.lurkers.length === 2, null, { timeout: 30000, polling: 200 });
  }
  const ready = (seen) => seen?.shared && seen.tufa.every((t) => t.ready && t.state === "hidden") && seen.rocks.length > 60;
  const [seenA, seenB] = [await eventually(a, look, ready, 30000), await eventually(b, look, ready, 30000)];
  check("Both screens show the room's two Tufa asleep among the same rocks", ready(seenA) && ready(seenB), [seenA.tufa, seenB.tufa]);

  // A rock of two hits: one from each.
  const rock = await a.evaluate(() => {
    const S = window.BCMSectorSpace, plan = S.layout(window.BCMSectorKinds.at(-36, 31));
    const far = (r) => Math.min(...plan.lurkers.map((l) => Math.hypot(l.x - r.x, l.y - r.y, l.z - r.z)));
    const r = plan.rocks.filter((one) => S.rockBreaks(one) && S.rockHitsToBreak(one.size) === 2 && far(one) > 260)[0];
    return [r.x, r.y, r.z];
  });
  const key = rock.map(Math.round).join(), whole = (seen) => seen.rocks.includes(key);
  const chipped = await shootUntil(a, () => rock, 45, (seen) => seen.said.some((text) => text.includes("КАМНЮ · 1/2")));
  check("The first player's hit chips the rock and leaves it whole", whole(chipped) && chipped.said.some((text) => text.includes("КАМНЮ · 1/2")), chipped.said);
  await b.bringToFront();
  const gone = await shootUntil(b, () => rock, 45, (seen) => !whole(seen));
  await shot(b, "1-phone-breaks-the-rock");
  const goneA = await eventually(a, look, (seen) => !whole(seen));
  check("One hit of the second breaks it, and it is gone for both", !whole(gone) && gone.said.some((text) => text.includes("КАМЕНЬ РАЗБИТ")) &&
    !gone.said.some((text) => text.includes("КАМНЮ")) && !whole(goneA) && gone.broken === 1 && goneA.broken === 1, [gone.said, gone.broken, goneA.broken]);

  // The first comes near a Tufa; the second, far away, sees it wake too.
  await a.bringToFront();
  await aimAt(a, await tufaAt(a, 0), 110, false);
  const woken = await eventually(a, look, (seen) => seen.tufa[0].state !== "hidden");
  await a.waitForTimeout(900);
  await shot(a, "2-desktop-it-unfolds");
  const wokenB = await eventually(b, look, (seen) => seen.tufa[0].state === "awake");
  check("It wakes for the one who came near and unfolds on both screens", woken.tufa[0].state !== "hidden" && wokenB.tufa[0].state === "awake" && wokenB.tufa[1].state === "hidden", [woken.tufa, wokenB.tufa]);

  const hurt = await eventually(a, look, (seen) => seen.hull < woken.hull - 1, 30000);
  const calm = await look(b);
  check("It shoots the one it hunts, not the friend far away", hurt.hull < woken.hull - 1 && calm.hull === gone.hull, [woken.hull, hurt.hull, calm.hull]);

  const hit = await shootUntil(a, () => tufaAt(a, 0), 70, (seen) => seen.tufa[0].hp < 4);
  await shot(a, "3-desktop-hits-it");
  const told = await eventually(b, look, (seen) => seen.tufa[0].hp === hit.tufa[0].hp);
  check("The second sees the health the first left it", hit.tufa[0].hp < 4 && told.tufa[0].hp === hit.tufa[0].hp, [hit.tufa[0].hp, told.tufa[0].hp]);
  const down = await shootUntil(b, () => tufaAt(b, 0), 70, (seen) => seen.tufa[0].hp === 0);
  await shot(b, "4-phone-downs-it");
  const downA = await eventually(a, look, (seen) => seen.tufa[0].hp === 0);
  const both = (text) => text.includes("ВМЕСТЕ") && text.includes("+1 toolkit");
  check("The second finishes it; both are told so and get a toolkit", down.tufa[0].hp === 0 && downA.tufa[0].hp === 0 && down.said.some(both) && downA.said.some(both), [down.said, downA.said]);

  // The server is gone: the other Tufa still wakes, by this screen's own count.
  server.closeWebSockets();
  server.close();
  await eventually(a, look, (seen) => !seen.shared, 20000);
  await aimAt(a, await tufaAt(a, 1), 110, false);
  const alone = await eventually(a, look, (seen) => seen.tufa[1].t > 0.3);
  check("Without the server the game goes on alone", !alone.shared && alone.tufa[0].hp === 0 && alone.tufa[1].t > 0.3 && alone.broken === 1, alone.tufa);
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
  console.log("net-tufa", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
