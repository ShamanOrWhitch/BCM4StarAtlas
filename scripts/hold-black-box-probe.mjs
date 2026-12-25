#!/usr/bin/env node
// Probe (owner 30.11.2026: "ещё я вижу чёрный квадрат, закрывающий экран, иногда это часть картинки с видео при
// перелёте с открытым трюмом — это баг"). With the hold open, what covers the top right of the screen; and every
// visible video/canvas/iframe on the page with its box, so the black square can be named.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-black-box-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-black-box");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
const report = { errors: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
const survey = () => page.evaluate(() => {
  const describe = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { tag: el.tagName, id: el.id, cls: String(el.className || "").slice(0, 80), box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], z: cs.zIndex, bg: cs.backgroundColor, display: cs.display, vis: cs.visibility, op: cs.opacity, src: (el.currentSrc || el.src || "").split("/").pop() };
  };
  const at = document.elementsFromPoint(1040, 150).slice(0, 6).map(describe);
  const media = [...document.querySelectorAll("video, canvas, iframe, img")].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 120 && r.height > 80 && getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none";
  }).map(describe);
  return { at, media };
});

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  const wall = () => page.evaluate(() => { const rt = window.BCMiniSimAPI.getRuntime(); const m = rt.scene.getObjectByName("room1-right-wall-live"); if (!m) return null; const map = m.material.map; const v = map && map.image && map.image.tagName === "VIDEO" ? map.image : null; return { map: map && map.image ? map.image.tagName : null, video: v ? { src: (v.currentSrc || "").split("/").pop(), ready: v.readyState, paused: v.paused, w: v.videoWidth } : null, dist: +m.getWorldPosition(new window.THREE.Vector3()).distanceTo(rt.ship.position).toFixed(1) }; });
  report.closed = await survey();
  report.wallClosed = await wall();
  await page.screenshot({ path: resolve(out, "00-hold-closed.png") });
  await page.keyboard.press("u");
  await page.waitForTimeout(1500);
  report.open = await survey();
  report.wallOpen = await wall();
  // Fly far from the start room with the hold open (the owner's case) and back.
  await page.evaluate(() => { const rt = window.BCMiniSimAPI.getRuntime(); window.BCMiniSimAPI.teleport({ x: rt.ship.position.x, y: rt.ship.position.y, z: rt.ship.position.z - 400 }); });
  await page.waitForTimeout(1500);
  report.wallFar = await wall();
  // Any element (pointer-events none too) whose box covers the square at the top right.
  report.covering = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((el) => { const r = el.getBoundingClientRect(); return r.x > 780 && r.x < 860 && r.y < 60 && r.width > 300 && r.height > 200; }).map((el) => { const cs = getComputedStyle(el); return { tag: el.tagName, id: el.id, cls: String(el.className || "").slice(0, 90), box: [Math.round(el.getBoundingClientRect().x), Math.round(el.getBoundingClientRect().y), Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)], bg: cs.backgroundColor, bgImg: cs.backgroundImage.slice(0, 80), op: cs.opacity, vis: cs.visibility, disp: cs.display, pe: cs.pointerEvents, z: cs.zIndex }; }));
  report.holdOpen = await page.evaluate(() => !!document.getElementById("bcm-hull-dive"));
  // Meshes in front of the camera that cover the top right: video textures and big planes.
  report.meshes = await page.evaluate(() => {
    const rt = window.BCMiniSimAPI.getRuntime();
    const T = window.THREE; const cam = rt.camera; const out = [];
    const ndc = new T.Vector2((1040 / 1280) * 2 - 1, -(150 / 720) * 2 + 1);
    const ray = new T.Raycaster(); ray.setFromCamera(ndc, cam);
    ray.intersectObjects(rt.scene.children, true).slice(0, 8).forEach((h) => {
      const o = h.object; const m = o.material || {};
      let p = o; const chain = []; while (p) { chain.push(p.name || p.type); p = p.parent; }
      out.push({ name: o.name, type: o.type, dist: +h.distance.toFixed(1), visible: o.visible, video: !!(m.map && m.map.image && m.map.image.tagName === "VIDEO"), mapTag: m.map && m.map.image ? m.map.image.tagName : null, color: m.color ? m.color.getHexString() : null, chain: chain.slice(0, 5).join(" < ") });
    });
    return out;
  });
  await page.screenshot({ path: resolve(out, "01-hold-open.png") });
  await page.evaluate(() => { document.getElementById("bcm-hull-dive").style.visibility = "hidden"; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(out, "02-hold-hidden.png") });
  await page.evaluate(() => { document.getElementById("bcm-hull-dive").style.visibility = ""; document.querySelector(".bcm-mini-sim-canvas").style.visibility = "hidden"; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(out, "03-main-hidden.png") });
  await page.evaluate(() => { document.querySelector(".bcm-mini-sim-canvas").style.visibility = ""; document.querySelector("#bcm-hull-dive canvas").style.visibility = "hidden"; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(out, "04-hold-canvas-hidden.png") });
  await page.evaluate(() => { document.querySelector("#bcm-hull-dive canvas").style.visibility = ""; const root = document.getElementById("bcm-hull-dive"); root._paint = () => {}; });
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(out, "05-hold-paint-stopped.png") });
  report.holdCanvases = await page.evaluate(() => [...document.querySelectorAll("#bcm-hull-dive canvas")].map((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, box: (() => { const r = c.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() })));
  report.status = "DONE";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
