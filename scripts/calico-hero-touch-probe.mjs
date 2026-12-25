import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(url.hostname, "127.0.0.1");
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  const manual = process.env.BCM_QA_HERO_MENU === "1";
  if (!manual) {
    await page.addInitScript(() => { window.GALIA_FLEET = { ships: [{ name: "Calico Hero", quantity: 1 }] }; });
  }
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  const hull = page.waitForResponse(response => response.ok() && new URL(response.url()).pathname.endsWith("/calico_hero.glb"), { timeout: 120000 });
  if (manual) {
    await page.locator(".bcm-mini-sim-start").first().tap();
    await page.locator("[data-flight-ships] select").selectOption("calico-hero");
    await page.locator("[data-crew-start]").first().tap();
    await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running);
    await page.locator(".bcm-warp-launch").tap();
  }
  const entry = page.locator(manual ? '[data-calico-entry="warp"]:visible' : '[data-calico-entry="start"]');
  await entry.waitFor();
  assert.equal(await page.evaluate(() => window.BCMiniSimAPI.getVoyageShip().id), "calico-hero");

  await entry.tap();
  await hull;
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length > 1, null, { timeout: 90000 });
  const deck = await page.evaluate(() => window.BCMCalicoLivingQA());
  assert.equal(deck.sessionShipId, "calico-hero");
  assert.equal(deck.rooms.length, 6);
  for (const room of deck.rooms) assert.ok(room.insideSection, room.room + " must fit the selected hull");
  assert.deepEqual(errors, []);
  console.log("PASS", deck.sessionShipId, deck.rooms.length, "rooms", deck.cells.length, "cells", deck.actors.length, "crew");
} finally {
  await browser.close();
}
