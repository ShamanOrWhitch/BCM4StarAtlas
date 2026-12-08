#!/usr/bin/env node
// BUG-057 reopened (owner 07.12.2026, live): "Я говорю о случайно появляющихся астероидах прям перед носом … В открытом
// космосе". In first space (and in planet and lore sectors) the rock field is the Warp's tube (warp-sector-scene.js):
// eight 180 m cells along the course, rocks 30–48 m round its axis. Once the ship drifts out of the tube it is rebuilt
// around the ship, and every cell is filled at once. The probe flies as a player does — out along the course, then
// sideways (D, strafe) until the tube is rebuilt — and on every frame notes each newly born cell: how many of its rocks
// are inside the camera's view at the moment they appear. A rock may enter the view (flying towards it, turning to it,
// over the far plane); it may not be born inside it.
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
  // A standard pad the probe turns with (the right stick), as a player turns away from the course.
  await page.addInitScript(() => {
    const pad = { id: "BCM QA pad (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", timestamp: 0,
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__qaPadAxes = (lx, ly, rx, ry) => { pad.axes = [lx, ly, rx, ry]; pad.timestamp += 1; };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && window.BCMiniSimAPI?.getRuntime?.()?.camera, null, { timeout: 40000 });
  // Watch every frame: a cell group that was not there last frame is a birth; count its rocks inside the view.
  await page.evaluate(() => {
    const T = window.THREE;
    const seen = new Set();
    const births = (window.__qaBirths = []);
    const frustum = new T.Frustum(), pm = new T.Matrix4(), m = new T.Matrix4(), p = new T.Vector3(), sphere = new T.Sphere();
    const step = () => {
      const rt = window.BCMiniSimAPI.getRuntime();
      const cam = rt && rt.camera;
      let tube = null;
      rt && rt.scene && rt.scene.traverse((o) => { if (o.name === "bcm-warp-sector-window") tube = o; });
      if (cam && tube) {
        tube.updateMatrixWorld(true);
        cam.updateMatrixWorld(true);
        pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        frustum.setFromProjectionMatrix(pm);
        const eye = cam.getWorldPosition(new T.Vector3());
        for (const g of tube.children) {
          if (seen.has(g.uuid)) continue;
          const inst = g.children.find((c) => c.isInstancedMesh);
          if (!inst || !inst.count) continue; // not built yet
          seen.add(g.uuid);
          if (!inst.geometry.boundingSphere) inst.geometry.computeBoundingSphere();
          let inView = 0, nearest = Infinity;
          for (let i = 0; i < inst.count; i += 1) {
            inst.getMatrixAt(i, m);
            m.premultiply(inst.matrixWorld);
            p.setFromMatrixPosition(m);
            const scale = Math.cbrt(Math.abs(m.determinant())) || 1;
            sphere.set(p, inst.geometry.boundingSphere.radius * scale);
            const d = p.distanceTo(eye);
            // Inside the frustum and more than FAR_EDGE metres nearer than the far plane counts as born in view.
            // Why a margin at all: the game tests a new cell when its template load resolves (between frames); this
            // watcher looks on its own animation frame. They see the camera up to a frame or two apart, and a rock
            // right at the far plane flips in and out (seen once: born at 402 m, far plane 400, D-188). Such a rock
            // comes in over the far plane — allowed. Why 10 m: one frame is at most 0.033 s (mini-sim.js clamps dt) at
            // 45 m/s (the fastest speed mode) = 1.5 m, so 10 m is six frames. The pops BUG-057 is about were 20–40 m
            // in front of the nose, 360 m inside this margin. Do not widen it to make a red run green: a rock born
            // in view nearer than the far plane minus a few frames of flight is the bug.
            const FAR_EDGE = 10;
            if (frustum.intersectsSphere(sphere) && d - sphere.radius < cam.far - FAR_EDGE) { inView += 1; nearest = Math.min(nearest, d); }
          }
          births.push({ t: Math.round(performance.now()), cell: g.userData.sectorIndex, rocks: inst.count, inView, nearest: Number.isFinite(nearest) ? Math.round(nearest) : null });
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const snap = (label) => page.evaluate((label) => {
    const s = window.BCMWarpSectorSceneManager?.snapshot?.();
    const rt = window.BCMiniSimAPI.getRuntime();
    return { label, active: s?.active ?? null, rebuildCount: s?.rebuildCount ?? null, ship: rt?.ship?.position ? [rt.ship.position.x, rt.ship.position.y, rt.ship.position.z].map(Math.round) : null };
  }, label);
  await page.waitForTimeout(1500);
  report.snapshots.push(await snap("start"));
  // Out of the station through its rear exit. The ship is set at the far end of Room 2 (a test shortcut past Room 1
  // and the black-hole volume: in CI the whole way takes minutes) and leaves by itself: crossing z = -84.5 is what
  // turns exterior flight on (mini-sim.js, Room 2's rear end), and with it the tube.
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -78 }));
  await page.waitForTimeout(500);
  await page.locator(".bcm-mini-sim-canvas").first().focus().catch(() => {});
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => { const p = window.BCMiniSimAPI.getRuntime()?.ship?.position; return p && p.z < -100; }, null, { timeout: 120000, polling: 200 }).catch(() => {});
  await page.keyboard.up("KeyW");
  await page.waitForFunction(() => (window.BCMWarpSectorSceneManager?.snapshot?.()?.slots || []).filter((s) => s.status === "READY").length >= 6, null, { timeout: 60000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(1500);
  report.snapshots.push(await snap("after flying out"));
  const firstBirths = await page.evaluate(() => window.__qaBirths.length);
  // Sideways and up until the ship leaves the tube (30–48 m round its axis) and it is rebuilt round the ship.
  const rebuildsBefore = (await snap("x")).rebuildCount || 0;
  await page.keyboard.down("KeyD");
  await page.keyboard.down("Space");
  await page.waitForFunction((n) => (window.BCMWarpSectorSceneManager?.snapshot?.()?.rebuildCount || 0) > n + 7, rebuildsBefore, { timeout: 240000, polling: 100 }).catch(() => {});
  await page.keyboard.up("Space");
  await page.keyboard.up("KeyD");
  await page.waitForTimeout(1500);
  report.snapshots.push(await snap("after leaving the tube sideways"));
  await page.screenshot({ path: resolve(out, "after-drift.png") });
  const all = await page.evaluate(() => window.__qaBirths);
  report.births = all;
  const later = all.slice(firstBirths);
  report.laterBirths = later.length;
  check("the tube field is on in first space", report.snapshots.some((s) => s.active), report.snapshots);
  check("no rock is born inside the camera's view when the ship flies out of the station", all.slice(0, firstBirths).every((b) => !b.inView), all.slice(0, firstBirths).filter((b) => b.inView));
  check("leaving the tube rebuilt it round the ship (a whole new window of cells)", later.length >= 6, { firstBirths, later: later.length });
  check("no rock is born inside the camera's view when the tube is rebuilt", later.every((b) => !b.inView), later.filter((b) => b.inView));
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
