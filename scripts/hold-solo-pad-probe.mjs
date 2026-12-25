import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 480 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    const pad = { id: "QA pad", index: 0, connected: true, mapping: "standard", timestamp: 0,
      axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__holdPad = (x, y, button, pressed) => {
      pad.axes[0] = x;
      pad.axes[1] = y;
      if (Number.isInteger(button)) pad.buttons[button] = { pressed, touched: pressed, value: Number(pressed) };
      pad.timestamp++;
    };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator(".bcm-mini-sim-start").first().click();
  const start = page.locator("[data-crew-start]:visible").first();
  const running = () => window.BCMiniSimAPI?.getRuntime().running;
  await Promise.race([start.waitFor(), page.waitForFunction(running)]);
  if (!await page.evaluate(running)) await start.click();
  await page.waitForFunction(running);
  // The plain hold of the other ships; Calico has its own window (scripts/calico-entry-return-probe.mjs).
  await page.evaluate(() => { window.BCMCalicoCockpitHold = null; });
  await page.keyboard.press("KeyU");
  await page.locator("#bcm-hull-dive").waitFor();
  const initial = await page.evaluate(() => ({
    mode: window.BCMMiniSimSession.mode,
    crew: window.BCMHullDive.crew()
  }));
  assert.equal(initial.mode, "single");
  assert.equal(initial.crew.length, 2, "use a two-berth ship with a single local pilot");
  assert.equal(initial.crew[0].holds, "helm");
  await page.evaluate(() => window.__holdPad(0, -1));
  await page.waitForFunction(() => window.BCMHullHelmState?.thrust > 0.12, null, { timeout: 8000 }).catch(async () => {
    const actual = await page.evaluate(() => ({ crew: window.BCMHullDive.crew(), helm: window.BCMHullHelmState }));
    assert.fail("The single pilot's pad must still command thrust in the hold: " + JSON.stringify(actual));
  });
  await page.evaluate(() => window.__holdPad(0, 0, 2, true));
  await page.waitForFunction(() => !window.BCMHullDive.crew()[0].holds);
  await page.evaluate(() => window.__holdPad(1, 0, 2, false));
  await page.waitForFunction(x => window.BCMHullDive.crew()[0].x > x + 0.45, initial.crew[0].x);
  await page.evaluate(() => window.__holdPad(0, 0, 11, true));
  await page.locator("#bcm-hull-dive").waitFor({ state: "detached" });
  await page.evaluate(() => window.__holdPad(0, 0, 11, false));
  assert.deepEqual(errors, []);
  console.log("PASS solo pad commands the helm, releases it, walks, and closes Hull Dive");
} finally {
  await browser.close();
}
