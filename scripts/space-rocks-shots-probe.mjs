#!/usr/bin/env node
// Probe (owner 01.12.2026, live: "Астероиды при смещении обзора исчезают и появляются … некоторые астероиды появляются
// прям перед носом … выстрелы отдельно от корабля происходят где-то вдалеке"). In an open sector reached by the Warp's
// own arrival:
//   - rocks: the camera sees 400 m and the field is ~1.5 km. A rock drawn up to the camera's far plane blinks as the
//     view turns (the far plane is flat: the corners of the view reach farther) and a big one jumps out whole. No rock
//     may be drawn (visible, opacity above 0.02) unless all of it is well inside the far plane; between, it fades;
//   - the pilot's shot: the camera sits in the cockpit (ship.position). A line from there straight ahead is a dot at the
//     crosshair. The shot must leave the ship's nose, below the eye, and read on screen as a streak moving away.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/space-rocks-shots-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/space-rocks-shots");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace, null, { timeout: 40000 });
  await page.waitForTimeout(2000);
  // A far ice field: many rocks of every size.
  await page.evaluate(() => window.BCMDeepSpaceWarpForceArrival({ x: -30, y: -14, name: "probe ice" }));
  await page.waitForFunction(() => (window.BCMSectorSpace.current()?.placed || 0) > 40, null, { timeout: 90000 });
  await page.waitForTimeout(3000);

  // Rocks, in eight directions: every drawn rock and how far its far side is, against the camera's far plane.
  report.turns = [];
  for (let k = 0; k < 8; k += 1) {
    await page.evaluate((yaw) => window.BCMiniSimAPI.getRuntime().ship.quaternion.setFromAxisAngle(new window.THREE.Vector3(0, 1, 0), yaw), (k * Math.PI) / 4);
    await page.waitForTimeout(500);
    report.turns.push(await page.evaluate(() => {
      const rt = window.BCMiniSimAPI.getRuntime();
      const T = window.THREE;
      const cam = rt.camera;
      const eye = cam.getWorldPosition(new T.Vector3());
      let drawn = 0, tooFar = 0, worst = 0, fading = 0;
      rt.scene.traverse((o) => {
        if (o.name !== "sector-rock") return;
        for (let p = o; p; p = p.parent) if (!p.visible) return;
        let opacity = 1;
        o.traverse((m) => { if (m.isMesh && m.material) opacity = Math.min(opacity, m.material.transparent ? m.material.opacity : 1); });
        if (opacity <= 0.02) return;
        const box = new T.Box3().setFromObject(o);
        const r = box.getSize(new T.Vector3()).length() / 2;
        const far = box.getCenter(new T.Vector3()).distanceTo(eye) + r;
        drawn += 1;
        if (opacity < 0.98) fading += 1;
        if (far > cam.far * 0.97) { tooFar += 1; worst = Math.max(worst, far); }
      });
      return { drawn, tooFar, fading, worst: Math.round(worst), camFar: cam.far };
    }));
  }
  await page.screenshot({ path: resolve(out, "01-rocks.png") });

  // The pilot's shot: where its streak is on screen now, and a moment later.
  await page.evaluate(() => window.BCMiniSimAPI.getRuntime().ship.quaternion.set(0, 0, 0, 1));
  await page.waitForTimeout(400);
  const shotOnScreen = () => page.evaluate(() => {
    const rt = window.BCMiniSimAPI.getRuntime();
    const T = window.THREE;
    let bolt = null;
    rt.scene.traverse((o) => { if (o.name === "ship-pilot-bolt") bolt = o; });
    if (!bolt) return null;
    const w = rt.renderer.domElement.clientWidth, h = rt.renderer.domElement.clientHeight;
    const pts = [];
    bolt.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(bolt);
    const c = box.getCenter(new T.Vector3());
    const pos = bolt.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const v = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(bolt.matrixWorld).project(rt.camera);
      if (v.z < 1) pts.push([(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]);
    }
    if (!pts.length) return { offscreen: true };
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { len: Math.round(Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))),
      lowY: Math.round(Math.max(...ys)), h, dist: +c.distanceTo(rt.camera.getWorldPosition(new T.Vector3())).toFixed(1) };
  });
  await page.evaluate(() => window.BCMiniSimPilotShot());
  report.shotAt0 = await shotOnScreen();
  await page.screenshot({ path: resolve(out, "02-shot.png") });
  await page.waitForTimeout(250);
  report.shotLater = await shotOnScreen();

  // Owner 01.12.2026: "при движении камеры вниз вверх некоторые (маленькие камни кучей) астероиды неестественно идут
  // вместе с камерой". The old Warp rock tube (warp-sector-scene.js: clusters in eight slots along the course) runs in
  // flight outside the station (exteriorFlight) or at the asteroid place, and rebuilds itself around the ship once the
  // ship leaves its 48 m tube — a climb drags the clusters along. An open sector has its own rocks: the tube is off.
  // setPlace("asteroid") stands for a player who flew out of the station (the same condition of the frame).
  await page.evaluate(() => window.BCMiniSimAPI.setPlace({ id: "asteroid", label: "probe" }));
  for (let i = 0; i < 6; i += 1) {
    await page.evaluate(() => window.BCMiniSimAPI.getRuntime().ship.velocity.set(0, 0, -30));
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => { const s = window.BCMiniSimAPI.getRuntime().ship; s.position.y += 60; s.velocity.set(0, 20, -10); });
  await page.waitForTimeout(2500);
  report.tube = await page.evaluate(() => {
    const m = window.BCMWarpSectorSceneManager;
    const snap = m && m.snapshot ? m.snapshot() : null;
    return { manager: !!m, active: !!(snap && snap.active), origin: snap && snap.odometer ? snap.odometer.origin : null };
  });
  await page.evaluate(() => window.BCMiniSimAPI.setPlace(null));

  const t = report.turns;
  report.checks = {
    noRockTubeInOpenSector: !report.tube.active,
    rocksDrawn: t.every((x) => x.drawn > 0),
    noRockAtTheFarPlane: t.every((x) => x.tooFar === 0),
    shotIsAStreak: !!report.shotAt0 && report.shotAt0.len >= 30,
    shotLeavesBelowTheEye: !!report.shotAt0 && report.shotAt0.lowY > report.shotAt0.h * 0.55,
    shotFlies: !!report.shotLater && !!report.shotAt0 && report.shotLater.dist > report.shotAt0.dist + 5,
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, error: report.error, errors: report.errors, checks: report.checks,
    turns: (report.turns || []).map((x) => `drawn ${x.drawn}, at the far plane ${x.tooFar} (worst ${x.worst} m of ${x.camFar}), fading ${x.fading}`),
    shotAt0: report.shotAt0, shotLater: report.shotLater }, null, 1));
  if (report.status !== "PASS") process.exitCode = 1;
}
