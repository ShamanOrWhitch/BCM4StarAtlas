#!/usr/bin/env node
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(url.hostname, "127.0.0.1");
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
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
    const pads = [0,1].map(index => ({index, connected:false, axes:[0,0,0,0], buttons:Array.from({length:17},()=>({pressed:false,value:0}))}));
    navigator.getGamepads = () => pads.map(pad => pad.connected ? pad : null);
    window.__voyagePad = (index, connected, x=0, y=0) => Object.assign(pads[index], {connected, axes:[x,y,0,0]});
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  const deck = page.locator("dialog[data-calico-deck]");
  const action = key => deck.locator('[data-voyage-action="' + key + '"]');
  const metric = key => deck.locator('[data-voyage-stat="' + key + '"]');
  const entry = page.locator('[data-calico-entry="start"]');
  await entry.click();
  await deck.locator("[data-calico-voyage-panel]").waitFor();
  if (process.env.CALICO_QA_PREVIEW) await page.screenshot({ path: process.env.CALICO_QA_PREVIEW });

  console.log("[calico-voyage] Launch through the real Mini-Sim cockpit");
  await action("helm").click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running === true);
  await page.keyboard.press("k");
  await deck.locator("[data-voyage-sector]").filter({ hasText: /ONI CSS/ }).waitFor();
  await page.evaluate(() => { window.__calicoQaShip = window.BCMiniSimAPI.getRuntime().ship; });
  const select = id => deck.locator('[data-voyage-select="' + id + '"]');
  const actor = id => deck.locator('[data-voyage-crew="' + id + '"]');
  const at = (id, node) => deck.locator('[data-voyage-crew="' + id + '"][data-voyage-at="' + node + '"]');

  await select("navigator").click();
  await page.evaluate(() => window.__voyagePad(0, true, 0, 1));
  await at("navigator", "spine").waitFor({timeout:12000});
  assert.equal(await actor("navigator").getAttribute("data-local-pilot"), "P1");
  await page.evaluate(() => window.__voyagePad(0, false));
  await at("navigator", "bridge").waitFor({timeout:12000});

  await deck.locator("[data-voyage-local-mode]").click();
  assert.equal(await deck.locator("[data-voyage-local-mode]").getAttribute("aria-pressed"), "true");
  await select("navigator").click();
  await deck.locator("[data-voyage-control]").click();
  await page.keyboard.press("KeyS");
  await page.evaluate(() => window.__voyagePad(0, true, 0, 1));
  await at("pilot", "spine").waitFor({timeout:12000});
  await at("navigator", "spine").waitFor({timeout:12000});
  assert.equal(await actor("navigator").getAttribute("data-local-pilot"), "P1");
  assert.equal(await actor("pilot").getAttribute("data-local-pilot"), "P2");
  await page.evaluate(() => window.__voyagePad(0, false));
  await at("pilot", "bridge").waitFor({timeout:12000});
  assert.equal(await actor("navigator").getAttribute("data-local-pilot"), "P1");
  await deck.locator("[data-voyage-local-mode]").click();
  await at("navigator", "bridge").waitFor({timeout:12000});
  await deck.locator("[data-voyage-local-mode]").click();
  await page.evaluate(() => {
    window.__voyagePad(0, true, 0, 1);
    window.__voyagePad(1, true, 0, 1);
  });
  await at("pilot", "spine").waitFor({timeout:12000});
  await at("navigator", "spine").waitFor({timeout:12000});
  assert.equal(await actor("navigator").getAttribute("data-local-pilot"), "P1");
  assert.equal(await actor("pilot").getAttribute("data-local-pilot"), "P2");
  await page.evaluate(() => window.__voyagePad(1, false));
  await at("pilot", "bridge").waitFor({timeout:12000});
  assert.equal(await actor("navigator").getAttribute("data-local-pilot"), "P1");
  assert.deepEqual(errors, []);
  console.log("PASS Calico local input: solo gamepad, P1 keyboard and P2 controller at the same time, independent release");
} finally {
  await browser.close();
}
