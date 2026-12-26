#!/usr/bin/env node
// Probe (IDEA-153 A1): the first five minutes of a newcomer, by ordinary input only: menu, crew screen, flight, first
// landing, first reward and next goal in the Tower. A computer (keyboard) and a phone 375x812 (touch) run one after the other, or one by
// name in FIRST_MINUTES=desktop|phone. It writes down where it got and where it stuck:
// .qa-artifacts/first-minutes/<name>.json and frames.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/first-minutes-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = fileURLToPath(new URL("../.qa-artifacts/first-minutes/", import.meta.url));
await mkdir(out, { recursive: true });
const SCREENS = { desktop: { viewport: { width: 960, height: 540 } }, phone: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } };
const FLIGHT_LIMIT = Number(process.env.FIRST_MINUTES_FLIGHT || 300) * 1000, TOWER_SECONDS = 25;

async function play(name) {
  const report = { name, steps: [], stuck: null, errors: [] }, began = Date.now();
  const browser = await chromium.launch({ ...qaBrowser() });
  const phone = name === "phone";
  const context = await browser.newContext(SCREENS[name]);
  const page = await context.newPage();
  const touch = phone ? await context.newCDPSession(page) : null;
  page.on("pageerror", (e) => report.errors.push(e.message));
  const step = async (what, facts = {}) => {
    report.steps.push({ what, at: +((Date.now() - began) / 1000).toFixed(1), ...facts });
    console.log(`[first-minutes] ${name}: ${what} ${JSON.stringify(facts)}`);
    await page.screenshot({ path: out + name + "-" + report.steps.length + ".png" });
  };
  const press = (l) => (phone ? l.tap({ timeout: 20000 }) : l.click({ timeout: 20000 }));
  // One held control: a key, or a finger on the on-screen button of the same meaning.
  let finger = null;
  const hold = async (key, selector) => {
    if (!phone) return page.keyboard.down(key);
    const b = await page.locator(selector).boundingBox();
    if (!b) throw new Error("no on-screen button " + selector);
    finger = { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 0 };
    return touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
  };
  const secondFinger = async (selector) => {
    const b = await page.locator(selector).boundingBox();
    if (!b || !finger) throw new Error("no on-screen button " + selector);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }] });
    await page.waitForTimeout(60);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [finger] });
  };
  const release = async (key) => {
    if (!phone) return page.keyboard.up(key);
    if (finger) { finger = null; await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
  };
  const goal = () => page.evaluate(() => {
    const n = document.querySelector(".bcm-flight-goal"), r = n?.querySelector("span").getBoundingClientRect();
    return r && r.width ? { text: n.innerText.replace(/\s+/g, " ").trim(), off: n.classList.contains("is-off"),
      inFrame: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight } : null;
  });
  const tower = () => page.evaluate(() => window.BCMTowerAPI?.getNetPresence?.()?.position?.[1] ?? null);
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator(".bcm-mini-sim-start").first().waitFor({ timeout: 30000 });
    await page.waitForFunction(() => /READY/.test(document.querySelector(".bcm-mini-sim-status").textContent), null, { timeout: 60000 });
    const pad = await page.locator('.bcm-mini-sim-mobile [data-control="thrust"]').isVisible();
    await step("menu", { padOverMenu: pad });
    if (pad) throw new Error("the flight pad lies over the menu");
    await press(page.locator(".bcm-mini-sim-start").first());
    await page.locator("[data-crew-start]").first().waitFor();
    await step("crew screen");
    await press(page.locator("[data-crew-start]").first());
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim").classList.contains("game-active"), null, { timeout: 40000 });
    await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running && document.querySelector(".bcm-flight-goal:not([hidden])"), null, { timeout: 20000 })
      .catch(() => { throw new Error("in flight, no visible goal"); });
    const first = await goal();
    const overlap = phone && await page.evaluate(() => {
      const dialog = document.querySelector('[data-controls-level="flight"]:not([hidden])');
      if (!dialog || !dialog.offsetWidth) throw new Error("missing first flight hint");
      const a = dialog.getBoundingClientRect();
      return [...document.querySelectorAll(".bcm-flight-goal span, .bcm-flight-goal-ring, .bcm-mini-sim-mobile [data-control]")]
        .some(el => {
          const b = el.getBoundingClientRect();
          return b.width && b.height && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        });
    });
    await step("flight", { goal: first, overlap });
    if (overlap) throw new Error("flight hint obscures the goal or a control");
    if (!first?.inFrame) throw new Error("the goal is not readable in the frame");
    await hold("w", '[data-control="thrust"]');
    const flown = Date.now();
    let half = false;
    let traceAt = flown;
    const mode = page.locator('.bcm-tower [data-tower-mode="single"]').first();
    while (!(await mode.isVisible())) {
      if (Date.now() - flown > FLIGHT_LIMIT) throw new Error("no landing in " + FLIGHT_LIMIT / 1000 + " s of flying straight");
      await page.waitForTimeout(400);
      const z = await page.evaluate(() => window.BCMiniSimAPI.getRuntime().ship.position.z);
      if (Date.now() - traceAt > 15000) { console.log("[first-minutes] flight z", z); traceAt = Date.now(); }
      if (!half && z < -120) { half = true; await step("half of the way", { goal: await goal() }); }
    }
    await release("w");
    if (await page.locator(".bcm-tower [data-tower-mode]:visible").count() !== 1 ||
        !(await mode.innerText()).includes("НАЧАТЬ СПУСК")) throw new Error("duplicate Tower mode selection");
    await step("Tower ready", { flightSeconds: Math.round((Date.now() - flown) / 1000) });
    await press(mode);
    for (let i = 0; i < 60 && await tower() === null; i += 1) await page.waitForTimeout(500);
    if (await tower() === null) throw new Error("the Tower does not start after SINGLE");
    await page.waitForTimeout(1500);
    const start = await tower();
    await step("landed in the Tower", { y: start });
    // The Tower: walk to one side and the other with jumps; a phone holds ◀ or ▶ and taps the jump with a second finger.
    let low = start, last = start, reward = null;
    for (let i = 0; i < TOWER_SECONDS; i += 1) {
      if (i % 5 === 0) { await release("d"); await hold(i % 10 ? "a" : "d", `[data-tower-player="0"][data-tower-control="${i % 10 ? "left" : "right"}"]`); }
      if (!phone) await page.keyboard.press("Space", { delay: 60 });
      else await secondFinger('[data-tower-player="0"][data-tower-control="jump"]');
      await page.waitForTimeout(900);
      last = await tower() ?? last;
      low = Math.min(low, last);
      if (!reward) {
        const earned = await page.evaluate(() => window.BCMTowerAPI.getFirstLanding());
        const next = page.locator(".bcm-tower .bcm-tower-mode").first();
        if (earned && await next.isVisible() && (await next.innerText()).includes("К ОСНОВАНИЮ")) {
          if (!(earned.depth > 0 && earned.charges > 0)) throw new Error("invalid first landing reward");
          reward = earned;
          await step("first safe landing", { ...reward, goal: await next.innerText() });
        }
      }
    }
    await release("d"); await release("a");
    await step("Tower after " + TOWER_SECONDS + " s", { from: start, lowest: low });
    if (!reward) throw new Error("Tower: no first reward or next goal");
    if (start - low < 1) throw new Error("Tower: not one landing down");
  } catch (error) {
    report.stuck = String(error.message).split("\n")[0];
    await step("STUCK", { why: report.stuck }).catch(() => {});
  }
  await browser.close();
  await writeFile(out + name + ".json", JSON.stringify(report, null, 1));
  return report;
}
const names = process.env.FIRST_MINUTES ? [process.env.FIRST_MINUTES] : Object.keys(SCREENS);
for (const name of names) {
  const r = await play(name);
  if (r.stuck || r.errors.length) { console.error(`[first-minutes] ${name}`, r.stuck, r.errors); process.exitCode = 1; }
}
