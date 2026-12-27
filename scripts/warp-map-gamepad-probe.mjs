#!/usr/bin/env node
// BUG-039 / BUG-025 (owner 24.11, 26.11, 29.11.2026): "меню варп до сих пор не управляемо с gamepad, я не вижу, что
// там переключается". Played with a gamepad only, on the standalone build: a mock pad stands in for
// navigator.getGamepads(); its buttons are pressed and released by frames, as a hand would.
//   Y opens the Warp map → D-pad left picks the sector west of ONI CSS (Opus [-41, 30]) → D-pad up picks one to the
//   north → the picked sector is lit on the map and in view → A starts the Warp (the tube opens) → B closes a map.
// Red before the fix: the D-pad walked the panel's buttons one by one and picked no sector.
//   node scripts/minisim-standalone-qa.mjs  with MINISIM_QA_CHILD=scripts/warp-map-gamepad-probe.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const requireQa = createRequire(resolve(root, "tools/minisim-qa/package.json"));
const { chromium } = requireQa("playwright");
const urlIndex = process.argv.indexOf("--url");
const url = urlIndex >= 0 ? process.argv[urlIndex + 1] : "";
const out = resolve(root, ".qa-artifacts/warp-map-gamepad");
await mkdir(out, { recursive: true });
const report = { status: "RUNNING", checks: [], errors: [], steps: [] };
const check = (name, ok, actual) => {
  report.checks.push({ name, ok: !!ok, actual });
  if (!ok) throw new Error(name + "; actual=" + JSON.stringify(actual));
};

let browser;
try {
  browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.errors.push("page: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) report.errors.push("console: " + m.text()); });
  // A standard-mapping pad the test drives: 17 buttons, 4 axes.
  await page.addInitScript(() => {
    const pad = { id: "BCM QA pad (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", timestamp: 0,
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__qaPad = pad;
    window.__qaPadSet = (i, down) => { pad.buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 }; pad.timestamp += 1; };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpGetReturnSnapshot, null, { timeout: 40000 });
  await page.waitForTimeout(1200);

  /** Press and release one pad button over a few frames. */
  const tap = async (i) => {
    await page.evaluate((i) => window.__qaPadSet(i, true), i);
    await page.waitForTimeout(160);
    await page.evaluate((i) => window.__qaPadSet(i, false), i);
    await page.waitForTimeout(260);
  };
  const state = () => page.evaluate(() => {
    const route = window.BCMDeepSpaceWarpGetRouteState?.();
    const d = route?.destination;
    // What the player sees of the pick since BUG-111: its green dot on the big map and its name beside the start button.
    const inView = (n) => { const r = n?.getBoundingClientRect(); return !!r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
    const map = document.querySelector(".bcm-warp-overlay .bcm-warp-galaxy-panel canvas"), name = document.querySelector(".bcm-warp-overlay [data-warp-selected]");
    let dot = 0;
    if (map?.width) {
      const px = map.getContext("2d").getImageData(0, 0, map.width, map.height).data;
      for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 0x56) < 6 && Math.abs(px[i + 1] - 0xf0) < 6 && Math.abs(px[i + 2] - 0xd0) < 6) dot += 1;
    }
    return {
      open: !!document.querySelector(".bcm-warp-overlay:not([hidden]) .bcm-warp-map-view:not([hidden])"),
      tube: !!document.querySelector('.bcm-warp-overlay:not([hidden]) [data-warp-view="tube"]:not([hidden])'),
      dest: d ? { id: d.id, x: d.x, y: d.y } : null,
      current: window.BCMDeepSpaceWarpGetReturnSnapshot?.()?.current ?? null,
      lit: { name: name?.textContent || "", nameInView: inView(name), mapInView: inView(map), dot, startInView: inView(document.querySelector(".bcm-warp-overlay [data-warp-start]")) },
      hint: document.querySelector(".bcm-warp-overlay [data-warp-pad-hint]")?.textContent || "",
    };
  });

  await tap(3); // Y opens the map
  await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(500);
  let s = await state();
  report.steps.push({ opened: s });
  check("Y opens the Warp map", s.open, s);
  check("the map tells the gamepad keys", /A/.test(s.hint) && /B/.test(s.hint), s.hint);

  const seen = (s) => s.lit.nameInView && s.lit.mapInView && s.lit.startInView && s.lit.dot > 20 && s.lit.name.includes(s.dest.x + ", " + s.dest.y);
  await tap(14); // D-pad left: west
  s = await state();
  report.steps.push({ left: s });
  check("D-pad left picks the sector west of ONI CSS (Opus [-41, 30])", s.dest && s.dest.x === -41 && s.dest.y === 30, s.dest);
  check("the picked sector is lit on the map and named, the start is on screen", seen(s), s.lit);
  await page.screenshot({ path: resolve(out, "1-left.png") });

  const before = s.dest;
  await tap(12); // D-pad up: north
  s = await state();
  report.steps.push({ up: s });
  check("D-pad up picks a sector to the north", s.dest && s.dest.y > before.y, { before, after: s.dest });
  check("the new pick is lit on the map and named", seen(s), s.lit);
  await page.screenshot({ path: resolve(out, "2-up.png") });

  await tap(13); // back down to Opus
  await tap(0); // A starts the Warp
  await page.waitForTimeout(800);
  s = await state();
  report.steps.push({ start: s });
  check("A starts the Warp to the picked sector", s.tube, s);
  for (const [width,height] of [[1280,720],[812,375],[390,844]]) {
    await page.setViewportSize({width,height});
    const layout = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const picker = rect(".bcm-warp-tube-view [data-warp-tier-preview]");
      const exit = rect("[data-warp-close]");
      const hud = rect(".bcm-warp-tube-hud");
      const clear = b => b.width > 0 && b.height > 0 &&
        (b.right <= picker.left || picker.right <= b.left || b.bottom <= picker.top || picker.bottom <= b.top);
      return {
        exit:clear(exit), hud:clear(hud),
        inside:picker.width > 0 && picker.height > 0 && picker.left >= 0 &&
          picker.top >= 0 && picker.right <= innerWidth && picker.bottom <= innerHeight,
        mapHint:!!document.querySelector('[data-controls-level="warp"]')?.getClientRects().length
      };
    });
    check("Warp view picker clears exit and shields, map hint gone at " + width + "x" + height,
      layout.exit && layout.hud && layout.inside && !layout.mapHint, layout);
  }
  check("no page errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.status = "FAIL";
  report.failure = String(error?.message || error);
} finally {
  await browser?.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, failure: report.failure, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name) }, null, 2));
  process.exitCode = report.status === "PASS" ? 0 : 1;
}
