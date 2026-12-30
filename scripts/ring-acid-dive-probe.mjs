#!/usr/bin/env node
// IDEA-155: the toxic pig dives into its acid, swims under the floor as bubbles and leaps out of a pool that boils first.
// Run: MINISIM_QA_CHILD=scripts/ring-acid-dive-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { qaBrowser, openWarpNeighbours, enterRingFromAsteroid } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-acid-dive");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const began = Date.now();
const report = { errors: [], failedRequests: [], httpErrors: [], models: [], status: "FAIL" };
page.on("crash", () => { report.crashedAfter = Math.round((Date.now() - began) / 1000); });
page.on("pageerror", (error) => report.errors.push(error.message));
page.on("requestfailed", (request) => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText || "failed" }));
page.on("response", (response) => { if (response.status() >= 400) report.httpErrors.push({ status: response.status(), url: response.url() }); });
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 40000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press("V");
  await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({ state: "visible", timeout: 15000 });
  await openWarpNeighbours(page);
  const cells = page.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected");
  await cells.first().waitFor({ state: "visible", timeout: 15000 });
  const labels = await cells.evaluateAll((list) => list.map((el) => el.textContent.replace(/\s+/g, " ")));
  const pick = Math.max(0, labels.findIndex((text) => !/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(text)));
  await cells.nth(pick).click();
  await page.locator("[data-warp-start]").click();
  await page.locator("[data-tube-abort]").waitFor({ state: "visible", timeout: 90000 });
  await page.waitForTimeout(5000);
  await enterRingFromAsteroid(page);
  await page.waitForTimeout(1000);
  await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 30000 });
  await page.waitForTimeout(6000);
  const look = () => page.evaluate(() => {
    const seen = { toxic: [], bubbles: 0, pilot: window.__BCM_RING_BOSS_QA__.pilot().x };
    window.BCMiniSimAPI.getRuntime().scene.traverse((o) => {
      if (o.name === "ring-cell-mob" && (o.visible || /under|boil/.test(o.userData.bcmMobState)) && o.userData.bcmMobKind === "toxic") seen.toxic.push({ state: o.userData.bcmMobState, slime: !!o.userData.bcmSlime, x: o.position.x, y: o.position.y, shown: o.visible });
      if (o.name === "ring-acid-bubbles") { if (!o.userData.qa) { o.userData.qa = { drawn: 0 }; o.onBeforeRender = () => { o.userData.qa.drawn = o.count; }; } seen.bubbles = o.userData.qa.drawn; o.userData.qa.drawn = 0; }
    });
    return seen;
  });
  // The first cells with a toxic pig on the floor.
  report.cells = [];
  for (let n = 0; n < 40 && report.cells.filter((c) => c.done).length < 1; n += 1) {
    const cell = await page.evaluate((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
    if (!cell || cell.astral) continue;
    await page.waitForTimeout(250);
    const now = await look();
    if (!now.toxic.length) continue;
    const seen = { cell: n, slime: now.toxic[0].slime, states: {}, done: false };
    report.cells.push(seen);
    // One shot from the left wounds it; a wounded one dives.
    await page.evaluate((x) => window.__BCM_RING_BOSS_QA__.placePilot(x, 0), now.toxic[0].x - 2.2);
    await page.keyboard.down("ArrowRight"); await page.waitForTimeout(60); await page.keyboard.up("ArrowRight");
    await page.keyboard.press("q");
    // Every drawn frame is noted inside the page: a slow machine can show the whole swim between two looks from here.
    await page.evaluate(() => {
      const notes = window.__acidNotes = { states: {}, order: [], done: false };
      const scene = window.BCMiniSimAPI.getRuntime().scene;
      let pig = null, drawn = 0;
      scene.traverse((o) => {
        if (o.name === "ring-cell-mob" && o.userData.bcmMobKind === "toxic" && !pig && (o.visible || /under|boil/.test(o.userData.bcmMobState))) pig = o;
      });
      // Every bubble layer, also one made after this moment.
      const watched = new WeakSet();
      const watch = (o) => { if (o.name === "ring-acid-bubbles" && !watched.has(o)) { watched.add(o); o.onBeforeRender = () => { drawn = Math.max(drawn, o.count); }; } };
      const step = () => {
        if (window.__acidNotes !== notes || !pig) return;
        scene.traverse(watch);
        const state = pig.userData.bcmMobState;
        const entry = notes.states[state] = notes.states[state] || { frames: 0, bubbles: 0, y: pig.position.y };
        if (notes.order.at(-1) !== state) notes.order.push(state);
        entry.frames += 1; entry.shown = pig.visible; entry.bubbles = Math.max(entry.bubbles, drawn); entry.y = Math.min(entry.y, pig.position.y);
        drawn = 0;
        if (notes.states.boil && state === "walk") notes.done = true;
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const until = Date.now() + 40000;
    const shot = {};
    while (Date.now() < until && !seen.done) {
      Object.assign(seen, await page.evaluate(() => window.__acidNotes));
      const state = seen.order.at(-1);
      if (state && state !== "walk" && (shot[state] = (shot[state] || 0) + 1) <= 2) await page.screenshot({ path: resolve(out, n + "-" + state + "-" + shot[state] + ".png") });
      // The shot missed and the pig only walks: another room, not the whole 40 s here.
      if (seen.order.every((name) => name === "walk") && (seen.states.walk?.frames || 0) > 150 && Date.now() > until - 30000) break;
      await page.waitForTimeout(40);
    }
  }
  const ok = (c) => c.done && c.states.under && c.states.under.shown === false && c.states.under.bubbles > 0 && c.states.boil.bubbles > 0;
  report.status = !report.errors.length && report.cells.some(ok) ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error?.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(JSON.stringify({ status: report.status, failure: report.failure, errors: report.errors.slice(0, 3), cells: report.cells }, null, 1));
process.exitCode = report.status === "PASS" ? 0 : 1;
