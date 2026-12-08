#!/usr/bin/env node
// BUG-057: fly out of the station, then cross the grid sideways. Track new instances
// and check that their spheres are outside the visible distance when their cells stream in.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/space-tube-birth-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/space-tube-birth");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
// A smaller page: CI draws in software at a few frames per second, and the game clamps its time step (#244).
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const report = { errors: [], status: "FAIL", births: [], snapshots: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
const check = (name, ok, actual) => {
  (report.checks = report.checks || []).push({ name, ok: !!ok, actual });
  if (!ok) throw new Error(name + "; actual=" + JSON.stringify(actual));
};
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && window.BCMiniSimAPI?.getRuntime?.()?.camera, null, { timeout: 40000 });
  // Track the preloaded instances across the exit and flag new ones during flight.
  await page.evaluate(() => {
    const T = window.THREE;
    let previous = new Set();
    const births = (window.__qaBirths = []);
    const frustum = new T.Frustum(), pm = new T.Matrix4(), m = new T.Matrix4(), eye = new T.Vector3(), sphere = new T.Sphere();
    const step = () => {
      const rt = window.BCMiniSimAPI.getRuntime();
      const cam = rt?.camera;
      const field = rt?.scene?.getObjectByName("bcm-warp-sector-window");
      const current = new Set();
      if (cam && field) {
        field.updateMatrixWorld(true);
        cam.updateMatrixWorld(true);
        pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        frustum.setFromProjectionMatrix(pm);
        cam.getWorldPosition(eye);
        for (const inst of field.children) {
          if (!inst.isInstancedMesh) continue;
          for (let i = 0; i < inst.count; i += 1) {
            const key = inst.userData.rockKeys[i];
            current.add(key);
            if (!window.__qaWatchStreaming || !field.visible || previous.has(key)) continue;
            inst.getMatrixAt(i, m);
            m.premultiply(inst.matrixWorld);
            sphere.copy(inst.geometry.boundingSphere).applyMatrix4(m);
            const distance = sphere.center.distanceTo(eye) - sphere.radius;
            // Allow a few frames between the admission tick and the observing callback.
            births.push({ key, distance, inView: distance < cam.far - 10 && frustum.intersectsSphere(sphere) });
          }
        }
      }
      previous = current;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const snap = (label) => page.evaluate((label) => {
    const s = window.BCMWarpSectorSceneManager?.snapshot?.();
    return { label, active: s?.active, ready: s?.ready, loadedCells: s?.loadedCells, rebuildCount: s?.rebuildCount };
  }, label);
  // Shortcut to the rear of Room 2. The grid is visible through the doors, with hull collision disabled.
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -78 }));
  await page.waitForFunction(() => {
    const s = window.BCMWarpSectorSceneManager?.snapshot?.();
    const field = window.BCMiniSimAPI.getRuntime()?.scene.getObjectByName("bcm-warp-sector-window");
    return s && !s.active && s.loadedCells > 0 && s.pendingCells === 0 && field?.visible;
  }, null, { timeout: 60000, polling: 200 });
  report.snapshots.push(await snap("warmed in station"));
  await page.evaluate(() => { window.__qaWatchStreaming = true; });
  await page.locator(".bcm-mini-sim-canvas").first().focus().catch(() => {});
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime()?.ship?.position?.z < -100, null, { timeout: 120000, polling: 200 });
  await page.keyboard.up("KeyW");
  await page.waitForFunction(() => window.BCMWarpSectorSceneManager?.snapshot?.()?.ready === true, null, { timeout: 60000, polling: 200 });
  report.snapshots.push(await snap("after flying out"));
  const firstBirths = await page.evaluate(() => window.__qaBirths.length);
  // Cross enough of the world grid to stream in at least eight additional cells.
  const rebuildsBefore = report.snapshots.at(-1).rebuildCount;
  await page.keyboard.down("KeyD");
  await page.keyboard.down("Space");
  await page.waitForFunction((n) => window.BCMWarpSectorSceneManager?.snapshot?.()?.rebuildCount >= n + 8, rebuildsBefore, { timeout: 240000, polling: 100 });
  await page.keyboard.up("Space");
  await page.keyboard.up("KeyD");
  await page.waitForTimeout(1000);
  report.snapshots.push(await snap("after drifting sideways"));
  await page.screenshot({ path: resolve(out, "after-drift.png") });
  const all = await page.evaluate(() => window.__qaBirths);
  report.births = all;
  const later = all.slice(firstBirths);
  report.laterBirths = later.length;
  check("the warmed grid is ready in first space", report.snapshots[0].active === false && report.snapshots[1].ready, report.snapshots);
  check("no rock is born inside the view on departure", all.slice(0, firstBirths).every((b) => !b.inView), all.slice(0, firstBirths).filter((b) => b.inView));
  check("flying sideways streams more cells", later.length >= 8, { firstBirths, later: later.length });
  check("no rock is born inside the view during streaming", later.every((b) => !b.inView), later.filter((b) => b.inView));
  check("no page errors", !report.errors.length, report.errors);
  report.status = "PASS";
} catch (e) {
  report.failure = String(e && e.message || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, failure: report.failure, snapshots: report.snapshots, births: report.births.length, checks: (report.checks || []).map((c) => (c.ok ? "ok " : "FAIL ") + c.name) }, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
