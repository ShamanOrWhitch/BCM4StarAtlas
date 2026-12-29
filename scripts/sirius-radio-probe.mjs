#!/usr/bin/env node
// Probe (BUG-085): land on Sirius in the real flight on a PC and on a phone held either way. The radio line that tells the
// way to the lessons must stay up long enough to be read, fit the screen, and leave the button it names free.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/sirius-radio-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/sirius-radio", process.env.BCM_QA_TAG || "now");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { status: "FAIL", rows: [] };

async function land([width, height, touch]) {
  const row = { size: width + "x" + height, errors: [] };
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.on("pageerror", (e) => row.errors.push(e.message));
  try {
    await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
    const press = (q) => touch ? page.locator(q).first().tap({ timeout: 20000 }) : page.locator(q).first().click({ timeout: 20000 });
    await press(".bcm-mini-sim-start");
    await press("[data-crew-start]");
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace, null, { timeout: 60000 });
    await page.evaluate(() => window.BCMDeepSpaceWarpForceArrival({ x: -39, y: 34, name: "probe" }));
    await page.waitForFunction(() => !!window.BCMiniSimAPI.getRuntime().scene.getObjectByName("sector-landing-site"), null, { timeout: 60000 });
    await page.waitForTimeout(4000);
    await page.evaluate(() => {
      // How long the line stays, by the page's own clock.
      window.__radio = {};
      const watch = () => {
        const text = document.querySelector("[data-operator-message]") || [...document.querySelectorAll(".bcm-comic-dialog *")].find((n) => !n.childElementCount && /фиолетовую арку/.test(n.textContent));
        const on = text && /фиолетовую арку/.test(text.textContent) && text.getClientRects().length > 0;
        if (on) { window.__radio.from ??= performance.now(); window.__radio.to = performance.now(); window.__radio.text = text.textContent; window.__radio.node = text; }
        requestAnimationFrame(watch);
      };
      watch();
      const rt = window.BCMiniSimAPI.getRuntime(), pad = rt.scene.getObjectByName("sector-landing-site");
      const up = new window.THREE.Vector3(0, 1, 0).applyQuaternion(pad.quaternion);
      rt.ship.position.copy(pad.position).addScaledVector(up, 70);
      rt.ship.quaternion.setFromUnitVectors(new window.THREE.Vector3(0, 0, -1), up.clone().negate());
      rt.ship.velocity.copy(up).multiplyScalar(-18);
    });
    await page.waitForFunction(() => !!window.__radio.from, null, { timeout: 90000 });
    // The button comes when the ship has settled on its legs. The line must still be there to name it.
    row.together = await page.waitForFunction(() => { const b = document.querySelector("[data-ship-foot]"); return !!b && !b.hidden && window.__radio.node.getClientRects().length > 0; }, null, { timeout: 12000 }).then(() => true, () => false);
    row.look = await page.evaluate(() => {
      const box = (n) => { const r = n.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
      const n = window.__radio.node, dialog = n.closest(".bcm-comic-dialog") || n.parentElement, b = box(n);
      const button = document.querySelector("[data-ship-foot]:not([hidden])");
      const a = button && box(button);
      const free = !!a && [0.05, 0.5, 0.95].every((k) => document.elementFromPoint(a.x + (a.r - a.x) * k, (a.y + a.b) / 2) === button);
      return { text: b, dialog: box(dialog), button: a, font: getComputedStyle(n).fontSize, clipped: n.scrollHeight > n.clientHeight + 1,
        inside: b.x >= 0 && b.y >= 0 && b.r <= innerWidth && b.b <= innerHeight, free, over: !!a && dialog.getBoundingClientRect().left < a.r && a.x < dialog.getBoundingClientRect().right && dialog.getBoundingClientRect().top < a.b && a.y < dialog.getBoundingClientRect().bottom };
    });
    await page.screenshot({ path: resolve(out, row.size + ".png") });
    await page.waitForFunction(() => performance.now() - window.__radio.to > 1000, null, { timeout: 30000 });
    Object.assign(row, await page.evaluate(() => ({ text: window.__radio.text, shownMs: Math.round(window.__radio.to - window.__radio.from) })));
    // 20 signs a second is a fast reader.
    row.needMs = row.text.length * 50;
    row.pass = !row.errors.length && row.shownMs >= row.needMs && row.look.inside && !row.look.clipped && row.together && row.look.free && !row.look.over;
  } catch (e) { row.failure = String(e).slice(0, 400); await page.screenshot({ path: resolve(out, row.size + "-fail.png") }).catch(() => {}); }
  await context.close();
  return row;
}

try {
  report.rows = await Promise.all([[1280, 720, false], [812, 375, true], [375, 812, true]].map(land));
  if (report.rows.every((r) => r.pass)) report.status = "PASS";
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 1));
}
if (report.status !== "PASS") process.exitCode = 1;
