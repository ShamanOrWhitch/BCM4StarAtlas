#!/usr/bin/env node
// Owner 09.12.2026 "Да, как в Star Atlas": crew seats follow Star Atlas crewSlots (catalog.json, checked in
// scripts/ship-crew-star-atlas.test.mjs). Browser probe of the flight menu: Calico Evac shows seven seat pickers with
// Star Atlas duties; Rainbow Phi (255 seats) shows twelve pickers and one line for the rest, and the page stays usable.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/ship-crew-seats-probe.mjs node scripts/minisim-standalone-qa.mjs --transitions-only
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ship-crew-seats");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { checks: [], errors: [] };
const check = (name, ok, actual) => report.checks.push({ name, ok: !!ok, actual });

const seats = (page) => page.evaluate(() => ({
  pickers: [...document.querySelectorAll("[data-crew-slot]")].map((s) => s.dataset.crewPost),
  rest: document.querySelector("[data-crew-seat-rest]")?.textContent || "",
  restCount: Number(document.querySelector("[data-crew-seat-rest]")?.dataset.crewSeatRest || 0),
  briefing: document.querySelector("[data-flight-crew-briefing]")?.textContent || "",
}));

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  const picker = page.locator('[data-flight-ships] select');
  await picker.waitFor({ timeout: 60000 });

  await picker.selectOption("calico-evac");
  const evac = await seats(page);
  check("Calico Evac: seven seats with Star Atlas duties", evac.pickers.length === 7 && evac.restCount === 0 &&
    JSON.stringify([...evac.pickers].sort()) === JSON.stringify(["medical", "medical", "navigator", "pilot", "rig", "weapons", "weapons"]) &&
    /7/.test(evac.briefing), evac);
  await page.screenshot({ path: resolve(out, "calico-evac.png") });

  const started = Date.now();
  await picker.selectOption("rainbow-phi");
  const phi = await seats(page);
  const ms = Date.now() - started;
  check("Rainbow Phi: twelve pickers, the other 243 seats summed up by duty", phi.pickers.length === 12 &&
    phi.restCount === 243 && /255/.test(phi.briefing) && /×/.test(phi.rest), { ...phi, ms });
  await page.screenshot({ path: resolve(out, "rainbow-phi.png") });

  await picker.selectOption("busan-pulse");
  const solo = await seats(page);
  check("Busan Pulse: one pilot seat, no summary line", solo.pickers.length === 1 && solo.restCount === 0, solo);
  check("no page errors", report.errors.length === 0, report.errors);
  await page.close();

  // Owner 09.12.2026: "следи чтобы меню с телефона было нормально доступно и с gamepad и легко запускалось".
  // Phone: the launch button is on screen without scrolling, even under 255 seats, and a tap starts the flight.
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  phone.on("pageerror", (e) => report.errors.push("phone: " + (e.stack || e.message).slice(0, 400)));
  await phone.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await phone.locator(".bcm-mini-sim-start").first().tap({ timeout: 60000 });
  const phonePicker = phone.locator("[data-flight-ships] select");
  await phonePicker.waitFor({ timeout: 60000 });
  const launchOnScreen = () => phone.evaluate(() => {
    const b = document.querySelector("[data-crew-start]");
    if (!b) return { found: false };
    const r = b.getBoundingClientRect();
    return { found: true, top: Math.round(r.top), bottom: Math.round(r.bottom), height: innerHeight, onScreen: r.top >= 0 && r.bottom <= innerHeight && r.height >= 40 };
  });
  for (const id of ["calico-evac", "rainbow-phi"]) {
    await phonePicker.selectOption(id);
    const at = await launchOnScreen();
    check(`phone 375x812, ${id}: ВЫЛЕТ on screen without scrolling, 40 px or taller`, at.onScreen, at);
  }
  await phone.screenshot({ path: resolve(out, "phone-rainbow-phi.png") });
  await phone.locator("[data-crew-start]").tap();
  const phoneFlies = await phone.waitForFunction(() => window.BCMiniSimAPI?.getRuntime()?.running, null, { timeout: 30000 }).then(() => true, () => false);
  check("phone: a tap on ВЫЛЕТ starts the flight with a 255-seat ship", phoneFlies, phoneFlies);
  await phone.close();

  // Gamepad: the menu opens on ВЫЛЕТ (A launches at once), left / right on the ship list change the ship, Start launches.
  const padPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  padPage.on("pageerror", (e) => report.errors.push("pad: " + e.message));
  await padPage.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    window.__qaPad = { id: "qa pad", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    window.__qaPress = (n, on) => { buttons[n].pressed = on; buttons[n].value = on ? 1 : 0; window.__qaPad.timestamp += 1; };
    navigator.getGamepads = () => [window.__qaPad];
  });
  await padPage.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await padPage.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  await padPage.locator("[data-flight-ships] select").waitFor({ timeout: 60000 });
  await padPage.waitForTimeout(500);
  const press = async (n) => { await padPage.evaluate((b) => window.__qaPress(b, true), n); await padPage.waitForTimeout(120); await padPage.evaluate((b) => window.__qaPress(b, false), n); await padPage.waitForTimeout(250); };
  const focused = () => padPage.evaluate(() => {
    const f = document.querySelector(".bcm-mini-sim-crew-preflight .bcm-gamepad-focused");
    return f ? (f.matches("[data-crew-start]") ? "launch" : f.closest("[data-flight-ships]") ? "ship" : f.tagName + (f.dataset.crewSlot ?? "")) : null;
  });
  report.padDebug = await padPage.evaluate(() => ({ marked: [...document.querySelectorAll(".bcm-gamepad-focused")].map((n) => n.tagName + "." + n.className.slice(0, 40) + (n.dataset.crewStart != null ? "[start]" : "")), active: document.activeElement?.tagName + (document.activeElement?.dataset?.crewAddress != null ? "[address]" : "") }));
  check("pad: the crew menu opens with ВЫЛЕТ in focus", (await focused()) === "launch", await focused());
  // Down from ВЫЛЕТ wraps to the top of the menu: the ship list is at most two presses away.
  let onShip = null, presses = 0;
  while (presses < 2 && onShip !== "ship") { await press(13); presses += 1; onShip = await focused(); }
  const before = await padPage.locator("[data-flight-ships] select").inputValue();
  await press(15);
  const after = await padPage.locator("[data-flight-ships] select").inputValue();
  check("pad: right on the ship list picks the next ship", onShip === "ship" && after !== before, { onShip, presses, before, after });
  await press(9);
  const padFlies = await padPage.waitForFunction(() => window.BCMiniSimAPI?.getRuntime()?.running, null, { timeout: 30000 }).then(() => true, () => false);
  check("pad: Start in the crew menu launches the flight", padFlies, padFlies);
  check("no page errors on phone and pad", report.errors.length === 0, report.errors);
} finally {
  await browser.close();
}
await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
for (const c of report.checks) console.log((c.ok ? "PASS " : "FAIL ") + c.name + " " + JSON.stringify(c.actual).slice(0, 300));
const failed = report.checks.filter((c) => !c.ok).length;
console.log(`# pass ${report.checks.length - failed} / # fail ${failed}`);
process.exit(failed ? 1 : 0);
