#!/usr/bin/env node
// IDEA-155: the toxic pig rests when nobody is near, and lobs a glob of acid at a pilot within reach.
// Run: MINISIM_QA_CHILD=scripts/ring-acid-spit-probe.mjs BCM_QA_BROWSER_CHANNEL=brave node scripts/minisim-standalone-qa.mjs
import { qaBrowser, openWarpNeighbours, enterRingFromAsteroid } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/ring-acid-spit");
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
      if (o.name === "ring-cell-mob" && o.visible && o.userData.bcmMobKind === "toxic") seen.toxic.push({ state: o.userData.bcmMobState, slime: !!o.userData.bcmSlime, x: o.position.x, y: o.position.y, shown: o.visible });
      if (o.name === "ring-acid-bubbles") { if (!o.userData.qa) { o.userData.qa = { drawn: 0 }; o.onBeforeRender = () => { o.userData.qa.drawn = o.count; }; } seen.bubbles = o.userData.qa.drawn; o.userData.qa.drawn = 0; }
    });
    return seen;
  });
  // A room with a toxic pig: a far pilot first (it rests), then one within its reach (it lobs acid).
  report.cells = [];
  for (let n = 0; n < 60 && report.cells.length < 3 && !(report.cells.some((c) => c.rested) && report.cells.some((c) => c.done)); n += 1) {
    const cell = await page.evaluate((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
    if (!cell || cell.astral) continue;
    await page.waitForTimeout(250);
    const now = await look();
    if (!now.toxic.length) continue;
    const pig = now.toxic[0], gap = pig.x - now.pilot;
    const low = now.pilot, high = low + 13.5; // the pilot comes in at the left end
    const seen = { gap, cell: n, slime: pig.slime };
    report.cells.push(seen);
    await page.evaluate((x) => {
      const notes = window.__spitNotes = { states: {}, order: [], globs: 0, top: 0, shots: {} };
      const scene = window.BCMiniSimAPI.getRuntime().scene;
      const canvas = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      let mob = null;
      scene.traverse((o) => { if (o.name === "ring-cell-mob" && o.userData.bcmMobKind === "toxic" && o.visible && Math.abs(o.position.x - x) < 1.5) mob = o; });
      const step = () => {
        if (window.__spitNotes !== notes || !mob) return;
        const state = mob.userData.bcmMobState;
        notes.states[state] = (notes.states[state] || 0) + 1;
        if (notes.order.at(-1) !== state) notes.order.push(state);
        scene.traverse((o) => { if (o.name === "ring-mob-acid" && o.visible) { notes.flying = true; if (state !== "spit-tell") { notes.globs += 1; notes.top = Math.max(notes.top, o.position.y); } } });
        // The picture is taken in the frame that drew it: a look from outside comes too late.
        const name = notes.globs && state === "spit-rest" ? "flight" : state, list = notes.shots[name] = notes.shots[name] || [];
        if (name !== "walk" && list.length < 4 && notes.states[state] % 3 === 0) list.push(canvas.toDataURL("image/jpeg", .85));
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, pig.x);
    const reached = (state, ms) => page.waitForFunction((name) => (window.__spitNotes.states[name] || 0) >= 8, state, { timeout: ms }).then(() => true, () => false);
    // Far off first, so that it rests: the end of the room the pig is not at.
    const side = gap > 7 ? -1 : 1, place = (x) => page.evaluate((at) => window.__BCM_RING_BOSS_QA__.placePilot(at, 0), x);
    if (side > 0) await place(high);
    // Game time, not the clock on the wall: at 3 frames a second these 3.5 s last half a minute.
    seen.rested = report.cells.some((c) => c.rested) || await reached("idle", 60000);
    // A crate can stand between them, and it does not spit through crates: try other places within its reach.
    for (const away of [3.6, -3.6, 2.7, -2.7, 5]) {
      const at = (await look()).toxic[0]?.x + side * away;
      if (!(at >= low && at <= high)) continue;
      await place(at);
      if (await reached("spit-rest", 12000)) break;
    }
    await page.waitForTimeout(700);
    const { shots, ...notes } = await page.evaluate(() => window.__spitNotes);
    Object.assign(seen, notes);
    for (const [name, list] of Object.entries(shots)) for (const [i, data] of list.entries()) await writeFile(resolve(out, n + "-" + name + "-" + i + ".jpg"), Buffer.from(data.split(",")[1], "base64"));
    await page.screenshot({ path: resolve(out, n + "-after.png") });
    seen.done = !!seen.states["spit-tell"] && seen.globs > 0;
  }
  report.status = !report.errors.length && report.cells.some((c) => c.rested) && report.cells.some((c) => c.done && c.top > 0.8) ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error?.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(JSON.stringify({ status: report.status, failure: report.failure, errors: report.errors.slice(0, 3), cells: report.cells }, null, 1));
process.exitCode = report.status === "PASS" ? 0 : 1;
