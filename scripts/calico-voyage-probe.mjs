#!/usr/bin/env node
import { qaBrowser, openDeckFromFlight, openWarpNeighbours } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(url.hostname, "127.0.0.1");
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(60_000);
  await page.route("**/*", route => new URL(route.request().url()).origin !== url.origin ||
    route.request().resourceType() === "media" ? route.abort() : route.continue());
  // Exercise the real tube and arrival with the existing deterministic QA damage setting.
  url.searchParams.set("bcm_qa_warp_nodamage", "1");
  await page.addInitScript(() => {
    const pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0})) };
    navigator.getGamepads = () => [pad];
    window.setVoyagePadX = x => { pad.axes[0] = x; };
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { window.BCMMiniSimSession.mode = "multi"; });
  const deck = page.locator("dialog[data-calico-deck]");
  const action = key => deck.locator('[data-voyage-action="' + key + '"]');
  const metric = key => deck.locator('[data-voyage-stat="' + key + '"]');
  const entry = page.locator('[data-calico-entry="start"]');
  await entry.click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
  const initial = await page.evaluate(() => window.BCMCalicoLivingQA());
  const startRoles = initial.selected;
  assert.ok(startRoles[0]);
  assert.equal(startRoles[1], null);
  await page.evaluate(() => window.setVoyagePadX(1));
  await page.waitForFunction(before => {
    const deck = window.BCMCalicoLivingQA();
    const actor = deck.actors.find(actor => actor.id === deck.selected[1]);
    return actor && before.some(prior => prior.id === actor.id && (actor.cell.x !== prior.cell.x || actor.cell.y !== prior.cell.y));
  }, initial.actors, {polling: 100, timeout: 15000});
  await page.evaluate(() => window.setVoyagePadX(0));
  const localRoles = await page.evaluate(() => window.BCMCalicoLivingQA().selected);
  assert.equal(localRoles[0], startRoles[0]);
  assert.notEqual(localRoles[1], localRoles[0]);
  await page.locator("[data-calico-living-menu]").click();
  await deck.locator("[data-calico-voyage-panel]").waitFor();
  if (process.env.CALICO_QA_PREVIEW) await page.screenshot({ path: process.env.CALICO_QA_PREVIEW });

  console.log("[calico-voyage] Launch through the real Mini-Sim cockpit");
  await action("helm").click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running === true);
  await openDeckFromFlight(page);await page.locator("[data-calico-living-menu]").click();
  await deck.locator("[data-voyage-sector]").filter({ hasText: /ONI CSS/ }).waitFor();
  await page.evaluate(() => { window.__calicoQaShip = window.BCMiniSimAPI.getRuntime().ship; });
  const crewRows=deck.locator("[data-voyage-select]");
  assert.equal(await crewRows.count(),7,"Calico voyage needs seven movable crew");
  assert.deepEqual(await crewRows.evaluateAll(rows=>rows.map(r=>r.dataset.voyagePost)),["pilot","navigator","medical","medical","rig","weapons","weapons"]);
  assert.equal(await deck.locator("[data-voyage-crew]").count(),7);
  assert.equal(await deck.locator('[data-voyage-crew="rig"]').getAttribute("data-voyage-at"),"power");
  assert.equal(await deck.locator('[data-voyage-crew="medical-1"]').getAttribute("data-voyage-at"),"medbay");
  await deck.locator("canvas.calico-spatial-deck").waitFor();
  await deck.locator('[data-voyage-select="navigator"]').click();
  await deck.locator("[data-voyage-control]").click();
  await page.keyboard.press("s");
  await deck.locator('[data-voyage-crew="navigator"][data-voyage-at="spine"]').waitFor();
  await deck.locator("[data-voyage-control]").click();
  await deck.locator('[data-voyage-crew="navigator"][data-voyage-at="bridge"]').waitFor();
  // Actual cargo duty: navigator is reassigned from the bridge.
  await deck.locator('[data-voyage-select="navigator"]').click();
  await deck.locator('[data-voyage-room="cargo"]').click();
  await deck.locator('[data-voyage-crew="navigator"][data-voyage-at="cargo"]').waitFor();
  assert.equal(await metric("ore").textContent(), "0 / 4");
  const market = deck.locator("[data-voyage-market]");
  const dock = async () => Number((await market.textContent()).match(/ONI CSS:.*? (\d+) · \S+ \S+ (\d+)/)[2]);
  const fullDock = await dock();
  await action("buy").click();
  await action("buy").click();
  assert.ok(await dock() < fullDock, "the bought ore leaves the ONI store");
  if (process.env.CALICO_QA_MARKET) await page.screenshot({ path: process.env.CALICO_QA_MARKET + "-oni.png" });
  assert.equal(await metric("credits").textContent(), "6");
  assert.equal(await metric("ore").textContent(), "2 / 4");

  console.log("[calico-voyage] Send the gunner to a different deck room");
  // Empty the turret, then return one weapon operator through real corridors.
  for(const id of ["weapons-1","weapons-2"]){
    await deck.locator(`[data-voyage-select="${id}"]`).click();
    await deck.locator('[data-voyage-room="bridge"]').click();
  }
  await deck.locator('[data-voyage-crew="weapons-1"][data-voyage-at="bridge"]').waitFor();
  await deck.locator('[data-voyage-crew="weapons-2"][data-voyage-at="bridge"]').waitFor();
  assert.equal(await deck.locator('[data-voyage-room="turret"]').getAttribute("data-staffed"),"false");
  const gunner = deck.locator('[data-voyage-crew="weapons-1"]');
  const initialAt = await gunner.getAttribute("data-voyage-at");
  await deck.locator('[data-voyage-select="weapons-1"]').click();
  await deck.locator('[data-voyage-room="turret"]').click();
  await deck.locator('[data-voyage-room="turret"][data-staffed="true"]').waitFor();
  assert.notEqual(await gunner.getAttribute("data-voyage-at"),initialAt);
  await metric("charge").filter({ hasText: "3 / 3" }).waitFor();

  console.log("[calico-voyage] Use the normal Warp tube and arrive at Opus");
  await action("warp").click();
  const warp = page.locator(".bcm-warp-overlay:not([hidden])");
  await warp.waitFor();
  await openWarpNeighbours(page);
  await warp.locator('[data-warp-grid] [data-sector-id="coord--41-30"].is-connected').click();
  await warp.locator("[data-warp-start]").click();
  await warp.locator('[data-warp-view="tube"]:not([hidden])').waitFor();
  await page.waitForFunction(() => {
    const p = window.BCMDeepSpaceWarpGetReturnSnapshot?.()?.current;
    return p?.x === -41 && p?.y === 30 && document.querySelector(".bcm-warp-overlay")?.hidden;
  }, null, { timeout: 145_000 });
  await openDeckFromFlight(page);await page.locator("[data-calico-living-menu]").click();
  await deck.locator("[data-voyage-contact]").waitFor();
  assert.equal(await metric("ore").textContent(), "2 / 4");
  assert.ok(await action("sell").isDisabled());
  await action("fire").click();
  await metric("charge").filter({ hasText: "3 / 3" }).waitFor();
  await action("fire").click();
  await deck.locator("[data-voyage-contact]").waitFor({ state: "hidden" });
  // Opus uses up one ore every MARKET.useTicks: on a slow computer such a moment may fall between the two sales.
  const voyageTicks = () => page.evaluate(() => JSON.parse(localStorage.getItem("bcm-calico-ship-1:calico-evac")).ticks);
  const soldFrom = await voyageTicks();
  await action("sell").click();
  await action("sell").click();
  assert.equal(await metric("ore").textContent(), "0 / 4");
  assert.equal(await metric("credits").textContent(), "20");
  const [, opusPrice, opusStock] = (await market.textContent()).match(/Opus: \S+ (\d+) · \S+ \S+ (\d+)/).map(Number), soldTo = await voyageTicks();
  const { useTicks, usedAtMost } = await page.evaluate(([from, to]) => { const n = window.BCMCalicoVoyageCore.MARKET.useTicks; return { useTicks: n, usedAtMost: Math.floor((to + 1) / n) - Math.floor(from / n) }; }, [soldFrom, soldTo]);
  assert.ok(opusStock <= 2 && opusStock >= 2 - usedAtMost, "both deliveries are in the Opus store: " + JSON.stringify({ opusStock, soldFrom, soldTo, useTicks }));
  assert.equal(opusPrice, 7 - Math.floor(opusStock / 2), "two deliveries in the store take one credit off the Opus price");
  if (process.env.CALICO_QA_MARKET) await page.screenshot({ path: process.env.CALICO_QA_MARKET + "-opus.png" });

  console.log("[calico-voyage] Turn salvaged scrap into a filter through crew work");
  assert.match(await metric("scrap").textContent(), /^1\s*\//);
  const medic = deck.locator('[data-voyage-crew="medical-1"]');
  await deck.locator('[data-voyage-select="medical-1"]').click();
  assert.equal(await medic.getAttribute("data-voyage-at"), "medbay");
  await action("craftFilter").click();
  await deck.locator('[data-voyage-crew="medical-1"][data-voyage-at="cargo"]').waitFor();
  await metric("scrap").filter({ hasText: /^0\s*\// }).waitFor();
  await deck.locator('[data-voyage-crew="medical-1"][data-voyage-at="workshop"]').waitFor();
  await metric("filter").filter({ hasText: /^1\s*\// }).waitFor();
  await deck.locator('[data-voyage-crew="medical-1"][data-voyage-at="medbay"]').waitFor();

  console.log("[calico-voyage] Resume the same physical 3D ship and reopen the same voyage");
  await action("helm").click();
  await deck.waitFor({ state: "hidden" });
  assert.ok(await page.evaluate(() => window.BCMiniSimAPI.getRuntime().ship === window.__calicoQaShip));
  await openDeckFromFlight(page);
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
  assert.deepEqual(await page.evaluate(() => window.BCMCalicoLivingQA().selected), localRoles,
    "The same two independent crew assignments survive the real Warp and reboarding");
  await page.locator("[data-calico-living-menu]").click();
  await deck.locator("[data-voyage-sector]").filter({ hasText: /Opus/ }).waitFor();
  assert.equal(await metric("credits").textContent(), "20");
  assert.match(await metric("filter").textContent(), /^1\s*\//);
  assert.deepEqual(errors, []);
  console.log("PASS Calico voyage: crew movement, trade, real Warp, combat, workshop and cockpit continuity");
} finally {
  await browser.close();
}
