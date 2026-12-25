#!/usr/bin/env node
// D-185 stage 2: planet-ids.js reaches the page before the scripts that will read it, and the page still plays.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/planet-ids-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/planet-ids");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { errors: [], status: "FAIL" };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && /planet-ids|planet-landing/.test(m.text())) report.errors.push(m.text()); });
  // Record what the page has at the moment sector-look.js and sage-map-core.js start.
  await page.addInitScript(() => {
    window.__qaSeen = {};
    new MutationObserver(() => {
      for (const s of document.scripts) {
        const m = /(sector-look|sage-map-core)\.js/.exec(s.src || "");
        if (m && !s.__qa) { s.__qa = 1; window.__qaSeen[m[1]] = !!window.BCMPlanetIds; }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => window.BCMSageMapCore && window.BCMSectorLook, null, { timeout: 40000 });
  report.page = await page.evaluate(() => ({
    ids: window.BCMPlanetIds ? [...window.BCMPlanetIds.ids] : null,
    oni: window.BCMPlanetIds ? window.BCMPlanetIds.idFrom("oni") : null,
    landingOni: window.BCMPlanetLanding ? window.BCMPlanetLanding.idFrom("oni") : null,
    seenAtStart: window.__qaSeen,
    order: [...document.scripts].map((s) => (s.src.match(/\/([\w-]+)\.js/) || [])[1]).filter((n) => /planet-ids|sector-look|sage-map-core|planet-landing/.test(n || ""))
  }));
  const p = report.page;
  const ok = p.ids && p.ids.length === 8 && p.oni === "akenat" && p.landingOni === "akenat"
    && p.order.indexOf("planet-ids") === 0 && p.seenAtStart["sector-look"] === true && p.seenAtStart["sage-map-core"] === true && !report.errors.length;
  report.status = ok ? "PASS" : "FAIL";
} catch (e) {
  report.failure = String(e && e.message || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
