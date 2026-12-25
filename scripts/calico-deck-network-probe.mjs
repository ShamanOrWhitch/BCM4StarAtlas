#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const index = process.argv.indexOf("--url");
assert.ok(index >= 0 && process.argv[index + 1], "Pass the standalone server URL with --url");
const url = new URL(process.argv[index + 1]);
assert.equal(url.protocol, "http:", "Use the loopback fixture over HTTP");
assert.equal(url.hostname, "127.0.0.1", "Run the probe against the loopback fixture");

const saveKey = "bcm-mini-sim-calico-deck-1";
const savedSoloDeck = {
  layout: { r1c1: "power", r1c2: "storage" },
  crewCell: "r1c1",
  rotation: 0,
  prepared: true
};

const browser = await chromium.launch({ ...qaBrowser() });
try {
  const errors = [];

  async function enterPilot(soloDeck) {
    const context = await browser.newContext({ viewport: { width: 1080, height: 760 } });
    if (soloDeck) {
      await context.addInitScript(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)),
        { key: saveKey, state: soloDeck });
    }
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const request = route.request();
      return request.resourceType() === "media" || new URL(request.url()).origin !== url.origin
        ? route.abort()
        : route.continue();
    });
    await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 60_000 });
    assert.equal(await page.evaluate(() => window.BCMMiniSimConfig?.calicoNetworkDeck), true,
      "The fixture must explicitly enable the network deck");
    await page.locator(".bcm-mini-sim-network").click();
    await page.locator('[data-calico-entry="online"]').click();
    const deck = page.locator("dialog[data-calico-deck]");
    await deck.locator('[data-calico-link][data-status="connected"]').waitFor();
    return { context, page, deck, prepare: deck.locator("[data-calico-ready]") };
  }

  function cell(pilot, id) {
    return pilot.deck.locator(`[data-calico-cell="${id}"]`);
  }

  async function useTool(pilot, tool, cellId) {
    await pilot.deck.locator(`[data-calico-tool="${tool}"]`).click();
    await cell(pilot, cellId).click();
    const result = tool === "crew" ? '[data-crewed="true"]' :
      tool === "remove" ? '[data-module=""]' : `[data-module="${tool}"]`;
    await cell(pilot, cellId).and(pilot.deck.locator(result)).waitFor();
  }

  function waitForPeers(pilot, count, preparedCount) {
    return pilot.deck.locator(
      `[data-calico-peers][data-count="${count}"][data-prepared-count="${preparedCount}"]`
    ).waitFor();
  }

  async function prepare(pilot) {
    await pilot.prepare.click();
    await pilot.deck.and(pilot.page.locator('[data-prepared="true"]')).waitFor();
  }

  console.log("[calico-network] A fits a remote cargo bay and restores its route with a relay");
  const a = await enterPilot();
  await waitForPeers(a, 0, 0);
  assert.equal(await cell(a, "r1c1").getAttribute("data-module"), "");
  assert.equal(await cell(a, "r3c1").getAttribute("data-module"), "");
  assert.ok(await a.prepare.isDisabled(), "An empty deck cannot prepare");
  await useTool(a, "power", "r1c1");
  await useTool(a, "storage", "r3c1");
  await useTool(a, "crew", "r1c1");
  assert.ok(await a.prepare.isDisabled(), "Unpowered cargo prevents departure");
  await useTool(a, "relay", "r2c1");
  await prepare(a);

  console.log("[calico-network] B starts independently and sees A's ready badge");
  const b = await enterPilot(savedSoloDeck);
  await waitForPeers(a, 1, 0);
  await waitForPeers(b, 1, 1);
  assert.equal(await a.deck.getAttribute("data-prepared"), "true");
  assert.equal(await cell(a, "r2c1").getAttribute("data-module"), "relay");
  assert.equal(await cell(b, "r1c1").getAttribute("data-module"), "");
  assert.equal(await cell(b, "r1c2").getAttribute("data-module"), "");
  assert.ok(await b.prepare.isDisabled(), "The second pilot starts with its own empty network deck");
  await useTool(b, "power", "r1c1");
  await useTool(b, "storage", "r1c2");
  await useTool(b, "crew", "r1c1");
  await prepare(b);
  await waitForPeers(a, 1, 1);
  await waitForPeers(b, 1, 1);

  console.log("[calico-network] Removing A's relay changes A's readiness and B's peer badge");
  await useTool(a, "remove", "r2c1");
  await waitForPeers(b, 1, 0);
  assert.equal(await a.deck.getAttribute("data-prepared"), "false");
  assert.ok(await a.prepare.isDisabled(), "A must reconnect the cargo bay");
  assert.equal(await cell(a, "r3c1").getAttribute("data-module"), "storage");
  assert.equal(await b.deck.getAttribute("data-prepared"), "true");
  assert.equal(await cell(b, "r1c2").getAttribute("data-module"), "storage");
  assert.equal(await cell(b, "r2c1").getAttribute("data-module"), "");
  assert.deepEqual(await b.page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey),
    savedSoloDeck, "Network actions leave the existing solo save intact");

  await a.context.close();
  await waitForPeers(b, 0, 0);
  assert.equal(await b.deck.getAttribute("data-prepared"), "true");
  assert.deepEqual(errors, []);
  console.log("PASS Calico network: late join, independent decks, power routing and peer readiness");
} finally {
  await browser.close();
}
