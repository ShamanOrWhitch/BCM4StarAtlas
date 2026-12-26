#!/usr/bin/env node
/**
 * BUG-117: every action of a crab, photographed in the real island.
 * The herd is held still in one moment of the catch window while the renderer
 * goes on, so the frame shows that action and not whatever the slow software
 * renderer happened to reach.
 *
 * Usage: node scripts/crab-acts-probe.mjs --url http://127.0.0.1:5310/ [--bundle old.js] [--name before]
 */
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const arg = (key, fallback) => { const i = process.argv.indexOf(key); return i > 0 ? process.argv[i + 1] : fallback; };
const url = arg("--url", "http://127.0.0.1:5310/"), bundle = arg("--bundle", ""), name = arg("--name", "after");
const out = resolve(root, ".qa-artifacts/crab-acts");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...qaBrowser() });
const failures = [];
const began = Date.now();
const check = (ok, text) => { console.log(ok ? "ok" : "NOT OK", text); if (!ok) failures.push(text); };
try {
  const page = await (await browser.newContext({ viewport: { width: 480, height: 320 } })).newPage();
  page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 300)); });
  page.on("pageerror", (error) => failures.push("page error: " + error));
  // The software renderer eats the whole load time: until the crabs are there, one frame a second is enough.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__crabLoading = true;
    window.requestAnimationFrame = (call) => window.__crabLoading ? setTimeout(() => raf(call), 1000) : raf(call);
  });
  if (bundle) await page.route(/first-planet\.js/, (route) => route.fulfill({ contentType: "text/javascript", body: readFileSync(bundle, "utf8") }));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.BCMFirstPlanetConfig && document.querySelector(".bcm-tower")));
  await page.locator(".bcm-tower").evaluate((tower) => tower.dispatchEvent(new CustomEvent("bcm:tower:planet-ready", {
    detail: { planet: "first", planetSeed: 7, raceSeed: 5, mode: "single" },
  })));
  await page.waitForFunction(() => Boolean(window.__BCM_ISLAND_QA__?.sim), null, { timeout: 90000 });
  await page.locator("main[data-island-input]").getByRole("button", { name: "Start", exact: true }).press("Enter");
  await page.waitForFunction(() => window.__BCM_ISLAND_QA__?.crabStats?.()?.houses?.length === 3, null, { timeout: 75000, polling: 500 }).catch(async (error) => {
    await page.screenshot({ path: resolve(out, `${name}-stuck.png`) });
    throw new Error(error.message + " " + await page.evaluate(() => JSON.stringify([Object.keys(window.__BCM_ISLAND_QA__ ?? {}).length, window.__BCM_ISLAND_QA__?.crabStats?.()?.houses?.length, performance.getEntriesByType("resource").length])));
  });
  await page.evaluate(() => {
    const sim = window.__BCM_ISLAND_QA__.sim, herd = sim.herd;
    window.__crabLoading = false;
    window.__herdStep = herd.step;
    window.__crabUntil = (phase) => {
      const crab = herd.crabs[0];
      herd.step = window.__herdStep;
      if (crab.phase === "home") { sim.x = crab.x + 9; sim.z = crab.z; }
      for (let i = 0; i < 3600 && crab.phase !== phase; i += 1) herd.step(1 / 60, sim.x, sim.z);
      herd.step = () => {};
      return crab.phase;
    };
  });
  console.log(`crabs are in the scene after ${Math.round((Date.now() - began) / 1000)} s`);
  const frames = (n) => page.evaluate((count) => new Promise((done) => {
    const tick = () => (count-- > 0 ? requestAnimationFrame(tick) : done()); requestAnimationFrame(tick);
  }), n);
  await page.addStyleTag({ content: "body * { visibility: hidden !important } canvas { visibility: visible !important }" });
  const seen = {};
  const moments = [
    ["1-burrow", "burrowing", 0.6, 0.45, 8], ["2-mound", "buried", 2, 1, 8], ["3-surface", "surfacing", 0.5, 0.5, 8],
    ["4-shake", "exposed", 6.3, 0, 8], ["5-threat", "exposed", 5, 0, 8], ["6-windup", "exposed", 5.1, 0, 2.4],
    ["7-strike", "exposed", 4.88, 0, 2.4], ["8-feed", "exposed", 5, 0, 20],
  ];
  for (const [label, phase, timer, sink, reach] of moments) {
    const got = await page.evaluate((want) => window.__crabUntil(want), phase);
    check(got === phase, `${label}: phase ${got}`);
    await page.evaluate(([timer, sink, reach]) => {
      const sim = window.__BCM_ISLAND_QA__.sim, crab = sim.herd.crabs[0];
      crab.timer = timer; crab.sink = sink;
      sim.x = crab.x + reach; sim.z = crab.z; crab.heading = Math.PI / 2;
    }, [timer, sink, reach]);
    await frames(5);
    await page.evaluate(() => window.__BCM_ISLAND_QA__.crabView(0, 2.7, 1.5, 0.55));
    await frames(1);
    seen[label] = await page.evaluate(() => window.__BCM_ISLAND_QA__.crabStats().houses[0]);
    await page.screenshot({ path: resolve(out, `${name}-${label}.png`) });
  }
  if (!bundle) {
    for (const [label, act] of [["4-shake", "shake"], ["5-threat", "threat"], ["6-windup", "strike"], ["7-strike", "strike"], ["8-feed", "feed"]]) {
      check(seen[label].act === act, `${label}: ${seen[label].act}`);
    }
    check(seen["1-burrow"].grains > 0 && seen["3-surface"].grains > 0, "the sand flies when it digs in and out");
    check(seen["2-mound"].moundVisible && !seen["5-threat"].moundVisible, "a mound travels over a hidden crab only");
    check(seen["5-threat"].arms[0] < -0.5, `raised pincers in a threat: ${seen["5-threat"].arms[0].toFixed(2)}`);
    check(seen["7-strike"].arms[0] > seen["6-windup"].arms[0] + 0.4, "the strike comes down from the windup");
  }
} catch (error) { failures.push(String(error)); } finally { await browser.close(); }
if (failures.length) { console.error("FAIL\n" + failures.join("\n")); process.exit(1); }
console.log("CRAB ACTS OK");
