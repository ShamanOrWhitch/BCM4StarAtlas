#!/usr/bin/env node
// BUG-124: on a phone held either way no button of the flight lies on another one; a finger put on it reaches it.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/flight-buttons-probe.mjs node scripts/minisim-standalone-qa.mjs
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";

const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const output = new URL("../.qa-artifacts/flight-buttons/", import.meta.url);
await mkdir(output, { recursive: true });
const report = { sizes: {}, errors: [], status: "FAIL" };
const browser = await chromium.launch({ ...qaBrowser() });
const NEEDED = ["warp", "strategy", "calico", "down", "up", "yawRight", "yawLeft", "tilt", "portal", "home", "thrust", "brake", "rollLeft", "rollRight"];

try {
  const context = await browser.newContext({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  // The game asks for the full screen on a phone; a full-screen window on Linux cannot be given the next size.
  await page.addInitScript(() => { localStorage.setItem("bcm-mini-sim-safe-mode", "1"); Element.prototype.requestFullscreen = async () => {}; });
  await page.route("**/*", (route) => new URL(route.request().url()).origin === url.origin
    ? route.continue() : route.fulfill({ status: 204 }));
  await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  // The test page alone forces 520 px of height; the game itself takes the height of the phone.
  await page.addStyleTag({ content: ".bcm-mini-sim.game-active{min-height:0!important}" });
  await page.waitForFunction(() => !!window.BCMiniSimAPI?.getRuntime?.(), null, { timeout: 60000, polling: 100 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 60000 });
  await page.locator("[data-crew-start]:visible").first().click({ timeout: 60000 });
  await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().running === true, null, { timeout: 60000, polling: 100 });
  await page.evaluate(() => { window.BCMDeepSpaceWarpForceArrival({ id: "coord--36-29", x: -36, y: 29 }); });
  await page.locator("[data-tactical-toggle]").waitFor({ state: "visible", timeout: 30000 });

  for (const [width, height] of [[812, 375], [667, 375], [375, 812]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(900);
    const seen = await page.evaluate(() => {
      const root = document.querySelector(".bcm-mini-sim");
      const name = (b) => b.dataset.control || (b.matches(".bcm-warp-launch") ? "warp" : b.matches("[data-tactical-toggle]") ? "strategy"
        : b.dataset.calicoEntry ? "calico" : b.className || b.textContent.trim());
      // The focus control is a clear patch in the middle of the screen, made to lie under everything.
      const all = [...root.querySelectorAll("button")].filter((b) => b.dataset.control !== "focus" && b.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
        .map((b) => ({ b, n: name(b), r: b.getBoundingClientRect() })).filter(({ r }) => r.width > 1);
      const over = [], outside = [], blocked = [];
      all.forEach(({ b, n, r }, i) => {
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) outside.push(n);
        for (const o of all.slice(i + 1)) if (r.left < o.r.right && o.r.left < r.right && r.top < o.r.bottom && o.r.top < r.bottom) over.push(n + " / " + o.n);
        for (const [x, y] of [[.5, .5], [.15, .5], [.85, .5], [.5, .15], [.5, .85]]) {
          const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
          if (!b.contains(hit)) { blocked.push(n + " under " + (hit?.className || hit?.tagName)); break; }
        }
      });
      return { names: all.map(({ n }) => n), over, outside, blocked };
    });
    report.sizes[width + "x" + height] = seen;
    await page.screenshot({ path: fileURLToPath(new URL(width + "x" + height + ".png", output)) });
  }
  for (const [size, seen] of Object.entries(report.sizes)) {
    assert.deepEqual(NEEDED.filter((n) => !seen.names.includes(n)), [], size + ": every button is on the screen");
    assert.deepEqual([seen.over, seen.outside, seen.blocked], [[], [], []], size + ": no button lies on another or leaves the screen");
  }
  assert.deepEqual(report.errors, []);
  report.status = "PASS";
} catch (error) {
  report.error = String(error?.stack || error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(new URL("report.json", output), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
