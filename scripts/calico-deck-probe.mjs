#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const index = process.argv.indexOf("--url");
const url = new URL(index >= 0 ? process.argv[index + 1] : "http://127.0.0.1:8080/");
assert.equal(url.hostname, "127.0.0.1", "Run the probe against the standalone fixture");

const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(60_000);
  await page.addInitScript(() => {
    const key = "bcm-mini-sim-calico-deck-1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, "{}");
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    return request.resourceType() === "media" || new URL(request.url()).origin !== url.origin
      ? route.abort()
      : route.continue();
  });

  const go = async () => {
    await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.locator('[data-calico-entry="start"]').click();
    await page.locator("dialog[data-calico-deck]").waitFor();
    await page.locator("[data-calico-living-menu]").click();
    await page.locator('[data-calico-tab="fit"]').click();
  };
  const deck = page.locator("dialog[data-calico-deck]");
  const ready = deck.locator("[data-calico-ready]");
  const grid = deck.locator("[data-calico-grid]");
  const selectTool = (tool) => deck.locator(`[data-calico-tool="${tool}"]`).click();
  const unoccupied = () => deck.locator('[data-calico-cell][data-kind="bay"]:not([data-module="power"]):not([data-module="storage"])');

  await go();
  // Observe the animation at the end of the real click, not after an arbitrary delay.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    window.__calicoTabSamples = [];
    document.addEventListener("click", event => {
      if (!event.target.closest("[data-calico-tab]")) return;
      const fit = document.querySelector("[data-calico-fit-panel]");
      const voyage = document.querySelector("[data-calico-voyage-panel]");
      const panel = fit.hidden ? voyage : fit;
      const other = fit.hidden ? fit : voyage;
      const spring = panel.getAnimations().find(a => a.id === "bcm-calico-panel-spring");
      window.__calicoTabSamples.push({
        hidden: panel.hidden, otherHidden: other.hidden,
        otherRunning: other.getAnimations().some(a => a.id === "bcm-calico-panel-spring"),
        offsets: spring ? spring.effect.getKeyframes().map(f => new DOMMatrix(f.transform).m42) : [],
        duration: spring?.effect.getTiming().duration ?? 0
      });
    });
  });
  await deck.locator('[data-calico-tab="voyage"]').click();
  await deck.locator('[data-calico-tab="fit"]').click();
  const samples = await page.evaluate(() => window.__calicoTabSamples);
  assert.equal(samples.length, 2, "both real click transitions reached the observer");
  for (const sample of samples) {
    assert.equal(sample.hidden, false);
    assert.equal(sample.otherHidden, true);
    assert.equal(sample.otherRunning, false);
    assert.equal(sample.duration, 320, "IDEA-079: a real tab switch starts the bounded spring");
    assert.equal(sample.offsets.length, 21);
    assert.equal(sample.offsets[0], 0);
    assert.equal(sample.offsets.at(-1), 0);
    assert.ok(sample.offsets.some(y => y < 0) && sample.offsets.some(y => y > 0));
    assert.ok(sample.offsets.every(y => Math.abs(y) <= 4));
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await deck.locator('[data-calico-tab="voyage"]').click();
  await deck.locator('[data-calico-tab="fit"]').click();
  const reduced = await page.evaluate(() => window.__calicoTabSamples.slice(-2));
  assert.equal(reduced.length, 2);
  assert.ok(reduced.every(sample => sample.duration === 0 && sample.offsets.length === 0));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log("[calico] Install modules and assign crew");
  assert.equal(await ready.isDisabled(), true, "An empty deck cannot depart");
  await selectTool("power");
  await unoccupied().first().click();
  const power = deck.locator('[data-calico-cell][data-module="power"]');
  await power.waitFor();
  await selectTool("storage");
  await unoccupied().first().click();
  const storage = deck.locator('[data-calico-cell][data-module="storage"]');
  await storage.waitFor();
  assert.equal(await ready.isDisabled(), true, "The deck needs a staffed station");
  await selectTool("crew");
  await power.click();
  await power.and(deck.locator('[data-crewed="true"]')).waitFor();
  assert.equal(await ready.isEnabled(), true, "Power, storage and Crew unlock readiness");

  const initialRotation = Number(await grid.getAttribute("data-rotation"));
  console.log("[calico] Rotate and prepare");
  const rotate = deck.locator("[data-calico-rotate]");
  for (let step = 1; step <= 5; step += 1) {
    await rotate.click();
    assert.equal(Number(await grid.getAttribute("data-rotation")), (initialRotation + step) % 4);
  }
  assert.equal(await power.count(), 1);
  assert.equal(await storage.count(), 1);
  const finalRotation = Number(await grid.getAttribute("data-rotation"));
  await ready.click();
  await deck.and(page.locator('[data-prepared="true"]')).waitFor();

  await deck.locator("[data-calico-close]").click();
  await deck.waitFor({ state: "hidden" });
  console.log("[calico] Reload and reconfigure");
  await go();
  assert.equal(Number(await grid.getAttribute("data-rotation")), finalRotation, "The camera survives reload");
  await power.and(deck.locator('[data-crewed="true"]')).waitFor();
  await storage.waitFor();
  assert.equal(await deck.getAttribute("data-prepared"), "true", "Readiness survives reload");

  await selectTool("remove");
  await storage.click();
  assert.equal(await ready.isDisabled(), true, "Removing storage invalidates readiness");
  assert.notEqual(await deck.getAttribute("data-prepared"), "true");
  await selectTool("storage");
  await unoccupied().first().click();
  await ready.click();

  console.log("[calico] Launch and reopen in flight");
  await deck.locator("[data-calico-flight]").click();
  const launch = page.locator("[data-crew-start]").first();
  await launch.waitFor();
  await launch.click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running === true);
  await page.evaluate(() => window.BCMiniSimAPI.releaseFlightPointerLock());
  await page.waitForFunction(() => !document.pointerLockElement);

  await page.locator('[data-calico-entry="flight"]').click();
  await deck.waitFor();
  const position = () => page.evaluate(() => window.BCMiniSimAPI.getRuntime().ship.position.toArray());
  const pausedPosition = await position();
  await page.keyboard.down("w");
  await page.waitForTimeout(250);
  await page.keyboard.up("w");
  assert.deepEqual(await position(), pausedPosition, "Flight stays paused while editing the deck");
  await page.keyboard.press("v");
  assert.equal(await page.evaluate(() => document.querySelector(".bcm-warp-overlay").hidden), true);
  await page.keyboard.press("Escape");
  await deck.waitFor({ state: "hidden" });
  await page.keyboard.press("k");
  await deck.waitFor();
  await page.keyboard.press("Escape");
  await deck.waitFor({ state: "hidden" });

  console.log("[calico] Reopen from Warp");
  await page.keyboard.press("v");
  await page.locator(".bcm-warp-overlay:not([hidden])").waitFor();
  const beforeMap=await page.evaluate(()=>window.BCMDeepSpaceWarpState());
  await page.locator('[data-calico-entry="warp"]:visible').click();
  await deck.waitFor();
  assert.equal(await page.evaluate(()=>{const m=document.querySelector(".bcm-warp-overlay");return !m.hidden&&m.inert&&m.hasAttribute("data-bcm-deck-underlay");}),true,"map retained but its input and visual hidden");
  assert.deepEqual(await page.evaluate(()=>window.BCMDeepSpaceWarpState()),beforeMap);
  await deck.locator("[data-calico-close]").click();
  await deck.waitFor({ state: "hidden" });
  await page.waitForFunction(()=>{const m=document.querySelector(".bcm-warp-overlay");return !m.hidden&&!m.inert&&!m.hasAttribute("data-bcm-deck-underlay");});
  assert.deepEqual(await page.evaluate(()=>window.BCMDeepSpaceWarpState()),beforeMap,"return to same map rather than cockpit");
  assert.equal(await page.evaluate(() => window.BCMiniSimAPI.getRuntime().running), true);
  assert.deepEqual(errors, []);

  console.log("PASS Calico Evac: outfitting, Crew, readiness, four views, persistence, cockpit and Warp entry");
} finally {
  await browser.close();
}
