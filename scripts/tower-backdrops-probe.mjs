#!/usr/bin/env node
// Owner 07.12.2026: "у ONI CSS должен быть другой задник… задний фон на Fable должен быть тот, который сейчас в ONI CSS…
// все должны быть разные". Tower is entered on each planet; the backdrop it shows must be that planet's own picture,
// and no two planets share one. Pictures land in .qa-artifacts/tower-backdrops/.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/tower-backdrops-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/tower-backdrops");
await mkdir(out, { recursive: true });
const expected = { akenat: "tower-bg-akenat", fable: "tower-bg-fable", opus: "tower-bg-opus", first: "tower-bg-twinsun", pearce: "tower-bg-pearce", ioki: "tower-bg-ioki" };
const browser = await chromium.launch({ ...qaBrowser() });
const report = { errors: [], planets: {}, status: "FAIL" };
try {
  for (const planet of Object.keys(expected)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on("pageerror", (e) => report.errors.push(planet + ": " + e.message));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.BCMTowerAPI && typeof window.BCMTowerAPI.enter === "function" && window.BCMPlanetLanding, null, { timeout: 40000 });
    const seen = await page.evaluate(async (planet) => {
      window.BCMPlanetLanding.planetId = () => planet;
      window.BCMTowerAPI.enter({});
      await new Promise((r) => setTimeout(r, 1200));
      const tower = document.querySelector(".bcm-tower");
      const image = tower ? getComputedStyle(tower).getPropertyValue("--bcm-tower-background-image") : "";
      // Does the picture itself load?
      const src = (image.match(/url\("?([^")]+)"?\)/) || [])[1] || "";
      const ok = src ? await new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = src; }) : 0;
      return { image: src, width: ok, planetAttr: tower && tower.dataset.bcmTowerPlanet };
    }, planet);
    report.planets[planet] = seen;
    // For the picture only: hide the film layer so the Tower over its backdrop is seen (the check above is done).
    await page.evaluate(() => {
      document.querySelectorAll(".bcm-tower-transition").forEach((n) => { n.hidden = true; n.style.display = "none"; });
      const canvas = document.querySelector(".bcm-tower canvas");
      if (canvas) canvas.style.visibility = "";
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: resolve(out, planet + ".png") });
    await page.close();
  }
  const bad = Object.entries(expected).filter(([planet, file]) => !report.planets[planet].image.includes(file) || !report.planets[planet].width);
  const files = Object.values(report.planets).map((p) => p.image);
  report.status = !bad.length && new Set(files).size === files.length && !report.errors.length ? "PASS" : "FAIL";
  if (bad.length) report.failure = "wrong or missing backdrop: " + bad.map(([p]) => p + " → " + report.planets[p].image).join(", ");
} catch (e) {
  report.failure = String(e && e.message || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
