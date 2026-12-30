#!/usr/bin/env node
// Owner 09.12.2026: the on-screen ПРЫЖОК button in Tower is not needed when the player uses keyboard + mouse or a
// gamepad. Browser probe: a narrow desktop window (540 px, under the 900 px phone layout) played with the mouse shows
// no touch buttons; the first touch brings them back; a gamepad hides them again.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/tower-touch-buttons-probe.mjs \
//     node scripts/minisim-standalone-qa.mjs --transitions-only
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/tower-touch-buttons");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { checks: [], errors: [] };
const check = (name, ok, actual) => report.checks.push({ name, ok: !!ok, actual });

const jumpShown = (page) => page.evaluate(() => {
  const b = document.querySelector('.bcm-tower-mobile-p1 [data-tower-control="jump"]');
  if (!b) return { found: false };
  const r = b.getBoundingClientRect();
  return { found: true, visible: r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== "hidden",
    device: window.BCMInputDevice ? window.BCMInputDevice.current : null };
});

try {
  const page = await browser.newPage({ viewport: { width: 540, height: 727 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  await page.addInitScript(() => {
    // A pad the probe can plug in later; none at the start.
    window.__qaPad = null;
    const real = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
    navigator.getGamepads = () => (window.__qaPad ? [window.__qaPad] : real());
  });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.BCMTowerAPI && typeof window.BCMTowerAPI.enter === "function", null, { timeout: 60000 });
  await page.evaluate(() => window.BCMTowerAPI.enter());
  await page.locator('.bcm-tower [data-tower-mode="single"]').click();
  await page.mouse.move(200, 300);
  await page.mouse.move(320, 380, { steps: 8 });
  await page.waitForTimeout(600);
  const mouse = await jumpShown(page);
  check("narrow window with the mouse: no on-screen ПРЫЖОК", mouse.found && !mouse.visible, mouse);
  await page.screenshot({ path: resolve(out, "1-mouse.png") }).catch(() => {});

  // A real touch: the input-device tracker hears pointer events with pointerType "touch".
  await page.evaluate(() => {
    const el = document.querySelector(".bcm-tower canvas") || document.body;
    for (const type of ["pointerdown", "pointerup"]) {
      el.dispatchEvent(new PointerEvent(type, { pointerType: "touch", bubbles: true, clientX: 270, clientY: 400 }));
    }
  });
  await page.waitForFunction(() => window.BCMInputDevice && window.BCMInputDevice.current === "touch", null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const touch = await jumpShown(page);
  check("after a touch: ПРЫЖОК is on screen", touch.visible, touch);
  await page.screenshot({ path: resolve(out, "2-touch.png") }).catch(() => {});

  // Owner's phone may have no tilt sensor: a finger held on ▶ or ◀ turns the pilot, letting go stops, and nothing overlaps.
  const layout = await page.evaluate(() => [...document.querySelectorAll(".bcm-tower-mobile-p1 button")].map((b) => {
    const r = b.getBoundingClientRect();
    return { action: b.dataset.towerControl, left: r.left, right: r.right, width: r.width, inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
  }));
  check("◀ ▶ and ПРЫЖОК stand side by side inside the frame", layout.length === 3 &&
    layout.every((b, i) => b.inside && b.width >= 44 && (!i || b.left >= layout[i - 1].right)), layout);
  const cdp = await page.context().newCDPSession(page);
  const at = () => page.evaluate(() => { const p = window.BCMTowerAPI.getNetPresence().position; return Math.atan2(p[2], p[0]); });
  const moved = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const turn = async (press, letGo) => {
    const from = await at();
    await press();
    await page.waitForTimeout(500);
    await letGo();
    const to = await at();
    // The pilot coasts to a stop: 0.19 s in the air, 1 s on ice, in game time. Tower counts at most 34 ms per frame,
    // so on a slow runner 700 ms of the wall clock is only a few frames of it (CI on 0.17.923). Wait by game time.
    const waited = await page.evaluate(async () => {
      const from = performance.now();
      let last = from, game = 0, frames = 0;
      while (game < 1100) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        game += Math.min(34, now - last);
        last = now;
        frames += 1;
      }
      return { frames, wall: Math.round(last - from) };
    });
    // A bird's hit moves the pilot 0.28 of a sector in one frame; a turn that did not stop moves him frame after frame.
    const after = await page.evaluate(async () => {
      const angle = () => { const p = window.BCMTowerAPI.getNetPresence().position; return Math.atan2(p[2], p[0]); };
      const first = angle(), end = performance.now() + 400;
      let last = first, frames = 0, moving = 0;
      while (frames < 12 || performance.now() < end) {
        await new Promise(requestAnimationFrame);
        const now = angle();
        frames += 1;
        if (Math.abs(Math.atan2(Math.sin(now - last), Math.cos(now - last))) > 1e-4) moving += 1;
        last = now;
      }
      return { drift: Math.atan2(Math.sin(last - first), Math.cos(last - first)), frames, moving };
    });
    return { turned: +moved(from, to).toFixed(3), afterRelease: +after.drift.toFixed(3), frames: after.frames, moving: after.moving, waited };
  };
  const finger = (action) => turn(async () => {
    const b = await page.locator('.bcm-tower-mobile-p1 [data-tower-control="' + action + '"]').boundingBox();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  }, () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }));
  const right = await finger("right"), left = await finger("left");
  await page.screenshot({ path: resolve(out, "2b-turned.png") }).catch(() => {});
  const keyD = await turn(() => page.keyboard.down("d"), () => page.keyboard.up("d"));
  check("▶ turns the pilot the way D does, ◀ the other way", Math.abs(right.turned) > 0.03 &&
    Math.sign(right.turned) === Math.sign(keyD.turned) && Math.sign(left.turned) === -Math.sign(right.turned), { right, left, keyD });
  check("letting go of the button stops the turn", [right, left].every((t) => Math.abs(t.afterRelease) < 0.02 || t.moving <= 1), { right, left });

  // A pad button press moves the device to the gamepad.
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    window.__qaPad = { id: "qa pad", index: 0, connected: true, mapping: "standard", timestamp: performance.now(), axes: [0, 0, 0, 0], buttons };
    window.dispatchEvent(Object.assign(new Event("gamepadconnected"), { gamepad: window.__qaPad }));
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.__qaPad.buttons[0] = { pressed: true, touched: true, value: 1 }; window.__qaPad.timestamp = performance.now(); });
  await page.waitForFunction(() => window.BCMInputDevice && window.BCMInputDevice.current === "gamepad", null, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => { window.__qaPad.buttons[0] = { pressed: false, touched: false, value: 0 }; window.__qaPad.timestamp = performance.now(); });
  await page.waitForTimeout(400);
  const pad = await jumpShown(page);
  check("gamepad: no on-screen ПРЫЖОК", pad.found && !pad.visible, pad);
  await page.screenshot({ path: resolve(out, "3-pad.png") }).catch(() => {});
  await page.close();
} catch (error) {
  report.failure = String(error && error.message || error).split("\n")[0];
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify(report, null, 1));
if (report.failure || report.errors.length || report.checks.some((c) => !c.ok)) process.exitCode = 1;
