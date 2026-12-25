import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = new URL("../.qa-artifacts/tower-preload/", import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 480 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMTowerAPI?.enter === "function");
  await page.evaluate(() => {
    window.BCMPlanetLanding.planetId = () => "first";
    window.BCMTowerAPI.enter();
  });
  await page.locator('.bcm-tower [data-tower-mode="single"]').click({ timeout: 60000 });
  const data = await page.evaluate(async () => {
    const samples = [];
    const host = document.querySelector(".bcm-first-planet-host");
    await new Promise(resolve => {
      const deadline = performance.now() + 6000;
      let previous = performance.now();
      function observe(now) {
        samples.push(now - previous);
        previous = now;
        if (now < deadline) requestAnimationFrame(observe);
        else resolve();
      }
      requestAnimationFrame(observe);
    });
    samples.sort((a, b) => a - b);
    return {
      bundle: typeof window.BCMFirstPlanet?.mount === "function",
      planetCanvas: Boolean(host.querySelector("canvas")),
      planetHostHidden: host.hidden,
      frames: samples.length,
      medianMs: samples[Math.floor(samples.length * 0.5)],
      p95Ms: samples[Math.floor(samples.length * 0.95)],
      maxMs: samples.at(-1)
    };
  });
  await writeFile(new URL(process.env.QA_REPORT ?? "report.json", out), JSON.stringify({ ...data, errors }, null, 2));
  assert.equal(data.bundle, true, "First Planet bundle must be loaded during descent");
  assert.equal(data.planetCanvas, false, "First Planet must not create a second WebGL scene during descent");
  assert.equal(data.planetHostHidden, true);
  await page.evaluate(() => {
    const root = document.querySelector(".bcm-tower");
    const detail = { planet: "first", planetSeed: 7, entryMode: "tower", mode: "single" };
    root.dispatchEvent(new CustomEvent("bcm:tower:planet-preload", { detail }));
    root.dispatchEvent(new CustomEvent("bcm:tower:planet-ready", { detail }));
  });
  await page.waitForFunction(() => document.querySelector(".bcm-tower").hidden && !document.querySelector(".bcm-first-planet-host").hidden, null, { timeout: 145000 }).catch(async error => {
    console.error(await page.evaluate(() => ({
      tower: document.querySelector(".bcm-tower-status")?.textContent,
      planet: document.querySelector(".bcm-first-planet-load-status")?.textContent
    })));
    throw error;
  });
  assert.equal(await page.locator("main[data-island-input] canvas").count() > 0, true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
