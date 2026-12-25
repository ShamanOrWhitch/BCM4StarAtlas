#!/usr/bin/env node
// BUG-057 + IDEA-069 (#248): fly out of the station, move 2 km sideways and return.
// Rocks within REACH must all return to the same world position within 1 mm.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/rock-field-return-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/rock-field-return");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
// A smaller page: CI draws in software at a few frames per second, and the game clamps its time step (#244).
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const report = { errors: [], status: "FAIL", checks: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
const check = (name, ok, actual) => {
  report.checks.push({ name, ok: !!ok, actual });
  if (!ok) throw new Error(name + "; actual=" + JSON.stringify(actual));
};
const TOLERANCE = 0.001;
const REACH = 250;
const AWAY = 2000;
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && window.BCMiniSimAPI?.getRuntime?.()?.camera, null, { timeout: 40000 });
  await page.waitForTimeout(1200);
  // Out of the station through its rear exit, as scripts/rock-laser-probe.mjs does.
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -78 }));
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => { const p = window.BCMiniSimAPI.getRuntime()?.ship?.position; return p && p.z < -100; }, null, { timeout: 120000, polling: 200 }).catch(() => {});
  await page.keyboard.up("KeyW");
  // On a timeout the report says why the grid was not ready (CI on 81e34375 timed out here with no detail).
  const settle = () => page.waitForFunction(() => window.BCMWarpSectorSceneManager?.snapshot?.()?.ready === true, null, { timeout: 60000, polling: 200 })
    .catch(async (e) => { throw new Error(e.message + " grid=" + JSON.stringify(await page.evaluate(() => { const s = window.BCMWarpSectorSceneManager?.snapshot?.() || {}; const rt = window.BCMiniSimAPI?.getRuntime?.() || {}; const p = rt.ship?.position;
      const space = window.BCMSectorSpace?.current?.();
      return { ready: s.ready, active: s.active, pending: s.pendingCells, loaded: s.loadedCells, err: s.lastError, sector: s.sectorId,
        running: rt.running, ship: p && [p.x, p.y, p.z].map(Math.round), openSector: !!(space && !space.near),
        rockSector: window.BCMDeepSpaceWarpGetRockSector?.(), status: document.querySelector(".bcm-mini-sim-status")?.textContent || "" }; }))); });
  await settle();
  await page.evaluate(() => { const s = window.BCMiniSimAPI.getRuntime().ship; if (s.velocity) s.velocity.set(0, 0, 0); });
  await page.waitForTimeout(800);

  // World position of every rock of the field (any group under the field's root), rounded to the millimetre.
  const rocks = () => page.evaluate(() => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    let field = null;
    rt.scene.traverse((o) => { if (o.name === "bcm-warp-sector-window") field = o; });
    const list = [];
    if (!field) return list;
    field.updateMatrixWorld(true);
    const m = new T.Matrix4(), p = new T.Vector3();
    field.traverse((o) => {
      if (!o.isInstancedMesh) return;
      for (let i = 0; i < o.count; i += 1) {
        o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); p.setFromMatrixPosition(m);
        list.push([p.x, p.y, p.z]);
      }
    });
    return list;
  });
  const pose = () => page.evaluate(() => {
    const s = window.BCMiniSimAPI.getRuntime().ship;
    return { p: [s.position.x, s.position.y, s.position.z], q: [s.quaternion.x, s.quaternion.y, s.quaternion.z, s.quaternion.w] };
  });
  const moveTo = (p, q) => page.evaluate(([p, q]) => {
    const T = window.THREE, s = window.BCMiniSimAPI.getRuntime().ship;
    window.BCMiniSimAPI.teleport({ x: p[0], y: p[1], z: p[2] }, new T.Quaternion(q[0], q[1], q[2], q[3]));
    if (s.velocity) s.velocity.set(0, 0, 0);
  }, [p, q]);
  const near = (list, c) => list.filter((r) => Math.hypot(r[0] - c[0], r[1] - c[1], r[2] - c[2]) < REACH);

  const spot = await pose();
  const before = near(await rocks(), spot.p);
  check("the field has rocks round the spot after flying out", before.length >= 10, { rocks: before.length, spot: spot.p.map(Math.round) });
  await page.screenshot({ path: resolve(out, "1-spot.png") });

  // Away: 2 km to the side, so the field round the spot is let go and another one is built where the ship is.
  await moveTo([spot.p[0] + AWAY, spot.p[1], spot.p[2]], spot.q);
  await page.waitForTimeout(1500);
  await settle();
  const awayRocks = await rocks();
  const stillAtSpot = near(awayRocks, spot.p).length;
  report.away = { rocks: awayRocks.length, stillAtSpot };
  check("2 km away the field round the spot is let go and a field stands round the ship", stillAtSpot === 0 && awayRocks.length > 0, report.away);

  // Back to the same spot, the same heading.
  await moveTo(spot.p, spot.q);
  await page.waitForTimeout(1500);
  await settle();
  const after = near(await rocks(), spot.p);
  let missing = 0, worst = 0;
  for (const r of before) {
    let best = Infinity;
    for (const a of after) best = Math.min(best, Math.hypot(r[0] - a[0], r[1] - a[1], r[2] - a[2]));
    if (best > TOLERANCE) missing += 1;
    if (Number.isFinite(best)) worst = Math.max(worst, best);
  }
  report.back = { before: before.length, after: after.length, missing, worst: Math.round(worst * 1000) / 1000 };
  await page.screenshot({ path: resolve(out, "2-back.png") });
  check("coming back, every rock round the spot stands where it stood", missing === 0 && after.length === before.length, report.back);

  check("no page errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.failure = error && error.message ? error.message : String(error);
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, away: report.away, back: report.back, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name), failure: report.failure }, null, 2));
  await browser.close();
  process.exitCode = report.status === "PASS" ? 0 : 1;
}
