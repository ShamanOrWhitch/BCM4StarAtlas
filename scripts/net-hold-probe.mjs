#!/usr/bin/env node
// IDEA-159, N5: a friend comes over to the hold of the other's ship, both see each other there, and the friend mends the breach.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/net-hold-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createNetworkLabServer } from "../tools/minisim-network/server.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/net-hold/", import.meta.url);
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
    await page.waitForTimeout(100);
  } while (Date.now() < deadline);
  return seen;
}

const look = (page) => page.evaluate(() => {
  const D = window.BCMShipDamage, H = window.BCMHullDive, plate = D.part("hold-low");
  return { open: !!document.getElementById("bcm-hull-dive"), ship: D.shipInfo().id, home: D.homeInfo().id, visiting: D.visiting(), breach: plate.breach, plate: plate.condition,
    kits: D.available(), life: (() => { const l = document.getElementById("bcm-hull-dive") && H.life?.(); return l ? { people: l.people.map((p) => [p.id, +p.x.toFixed(1), p.doing]), figures: l.figures, garden: l.garden.stage, live: H.friendLife?.()?.live ?? null } : null; })(), fire: D.ship().rooms[1].fire, visitors: H.visitors?.() ?? [], crew: H.crew?.() ?? [], button: document.querySelector("[data-hull-visit]:not([hidden])")?.textContent ?? null,
    exit: document.querySelector("[data-hull-exit]")?.textContent ?? null, title: document.querySelector("[data-hull-header] > div > div")?.textContent ?? null,
    status: document.querySelector("[data-hull-status]")?.textContent ?? null, said: [...window.bcmSaid],
    net: { mode: window.BCMMiniSimSession?.mode, friends: window.BCMNetHold?.friends(), flight: window.BCMiniSimAPI.getNetFlightMode(), label: document.querySelector(".bcm-net-friend span")?.textContent } };
});

try {
  browser = await chromium.launch({ ...qaBrowser() });
  const [a, b] = await Promise.all([open("packlite", { width: 1280, height: 720 }), open("pearce-x5", { width: 812, height: 375, touch: true })]);
  // Nobody of the ship's own party mends it before the friend does.
  await a.evaluate(() => { const D = window.BCMShipDamage; D.setPartySource(null); D.cargo().toolkits = 60; const p = D.part("hold-low"); p.condition = 20; p.breach = 0.4; });
  await a.bringToFront();
  await a.keyboard.press("u");
  await eventually(a, look, (seen) => seen.open);
  await b.bringToFront();
  await b.evaluate(() => window.BCMDeepSpaceWarpOpenHold());
  const offered = await eventually(b, look, (seen) => seen.button, 25000);
  await shot(b, "1-phone-own-hold-offers");
  check("The phone's own hold offers the friend's hold, its own ship is whole", offered.button && offered.ship === "pearce-x5" && offered.breach === 0, offered);
  check("The friend's ship is named as it is, though its folder has a space", offered.net.label?.includes("Packlite"), offered.net);
  await b.locator("[data-hull-visit]").tap();
  const aboard = await eventually(b, look, (seen) => seen.visiting && seen.open && seen.visitors.some((v) => v.drawn));
  await shot(b, "2-phone-in-the-friends-hold");
  check("A tap brings the friend into the hold of the other ship, with its breach and its toolkits",
    aboard.visiting && aboard.ship === "packlite" && aboard.home === "pearce-x5" && aboard.breach > 0 && aboard.kits === 60 && aboard.visitors[0]?.drawn, aboard);
  const seenA = await eventually(a, look, (seen) => seen.visitors[0]?.drawn);
  check("The owner sees the guest with a name", seenA.visitors[0]?.drawn && seenA.visitors[0].label.length > 1 && seenA.said.some((text) => text.includes("в твоём трюме")), [seenA.visitors, seenA.said]);

  // The day of the owner's Crew at the guest's screen, and the NFT of each at the screen of the other.
  const ownDay = await eventually(a, look, (seen) => seen.life?.people.length && seen.life.figures >= seen.life.people.length, 30000);
  const guestDay = await eventually(b, look, (seen) => seen.life?.people.length === ownDay.life.people.length && seen.life.figures >= seen.life.people.length && seen.visitors[0]?.card, 30000);
  await b.waitForTimeout(500);
  await shot(b, "2b-phone-sees-the-owners-crew");
  check("The guest sees the owner's free Crew, each cut out, and the garden", guestDay.life?.people.length > 0 && guestDay.life.figures >= guestDay.life.people.length && !!guestDay.life.garden, [ownDay.life, guestDay.life]);
  check("The guest sees the NFT of the owner", guestDay.visitors[0].card > 0, guestDay.visitors);
  const withFace = await eventually(a, look, (seen) => seen.visitors[0]?.card, 20000);
  await shot(a, "2c-owner-sees-the-guests-nft");
  check("The owner sees the NFT of the guest", withFace.visitors[0]?.card > 0, withFace.visitors);
  const saves = await b.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("bcm-hold-life-1:")));
  check("The friend's day is not written over the guest's own", !saves.some((key) => key.endsWith("packlite")), saves);

  // The guest walks to the plate and holds the repair button, as a finger does.
  await b.bringToFront();
  const hold = (name, down) => b.evaluate(([n, d]) => document.querySelector(`[data-hull-control="${n}"]`).dispatchEvent(new PointerEvent(d ? "pointerdown" : "pointerup", { bubbles: true, cancelable: true, pointerId: 5 })), [name, down]);
  // One step left: from the vent to the gun.
  await hold("left", true); await eventually(b, look, (seen) => seen.crew[0].station === "gun", 3000); await hold("left", false);
  await hold("helm", true); await hold("helm", false); await b.waitForTimeout(300);
  const posts = await look(b);
  check("The posts stay with the owner", posts.crew[0].station === "gun" && posts.crew[0].holds === null && posts.status.includes("у его хозяина"), [posts.crew, posts.status]);
  // The owner's page notes all it sees: only one of the two pages is in front and draws at a time.
  await a.evaluate(() => { window.bcmWorks = []; setInterval(() => { for (const p of window.BCMNetHold.people()) if (p.work && !window.bcmWorks.includes(p.work)) window.bcmWorks.push(p.work); }, 50); });
  await hold("repair", true);
  await b.waitForTimeout(1500);
  await shot(b, "3-phone-repairs");
  await shot(a, "4-owner-sees-the-work");
  const done = await eventually(b, look, (seen) => seen.breach === 0 && seen.plate > 45, 30000);
  await hold("repair", false);
  const mended = await eventually(a, look, (seen) => seen.breach === 0 && seen.plate > 45);
  check("The guest closes the breach on both screens for the owner's toolkits", done.breach === 0 && mended.breach === 0 && mended.plate > 45 && mended.kits < 60, [done.plate, mended.plate, mended.kits]);
  const works = await a.evaluate(() => window.bcmWorks);
  check("The owner saw the guest at work", works.includes("repair"), works);

  // The owner shuts the hold and flies on: the Crew does not freeze at the guest's screen.
  await a.bringToFront();
  await a.keyboard.press("u");
  await eventually(a, look, (seen) => !seen.open);
  const flown = await eventually(b, look, (seen) => seen.life?.live === false, 10000);
  const track = new Set();
  for (let i = 0; i < 24; i += 1) { track.add(JSON.stringify((await look(b)).life?.people)); await b.waitForTimeout(500); }
  await shot(b, "5-owner-flew-on");
  check("The Crew lives on when the owner shuts the hold", flown.life?.live === false && flown.visiting && track.size > 3, [flown.life, track.size]);

  await b.bringToFront();
  await b.locator("[data-hull-exit]").tap();
  const back = await eventually(b, look, (seen) => !seen.open && !seen.visiting);
  const alone = await eventually(a, look, (seen) => !seen.visitors.length);
  check("The way out leads to the guest's own ship, whole and with its own toolkits", !back.visiting && back.ship === "pearce-x5" && back.kits !== mended.kits && !alone.visitors.length, [back, alone.visitors]);

  // Again, and the link breaks: the guest is back on the own ship, nothing hangs.
  await b.evaluate(() => window.BCMDeepSpaceWarpOpenHold());
  await eventually(b, look, (seen) => seen.button, 20000);
  await b.locator("[data-hull-visit]").tap();
  await eventually(b, look, (seen) => seen.visiting && seen.open);
  server.closeWebSockets();
  server.close();
  const lost = await eventually(b, look, (seen) => !seen.visiting && !seen.open);
  check("Without the link the guest is back on the own ship", !lost.visiting && !lost.open && lost.ship === "pearce-x5" && lost.said.some((text) => text.includes("Связь")), lost);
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
  console.log("net-hold", report.status);
  process.exitCode = Number(report.status !== "PASS");
}
