#!/usr/bin/env node
// BUG-074: roll and turn the ship in place after exiting ONI CSS. Every common rock ID
// must keep its world position within 1 mm.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/tube-world-anchor-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/tube-world-anchor");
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
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && window.BCMiniSimAPI?.getRuntime?.()?.camera, null, { timeout: 40000 });
  await page.waitForTimeout(1200);
  // Out of the station through its rear exit, as scripts/rock-laser-probe.mjs does: set at the far end of Room 2 (a
  // test shortcut past Room 1), the ship leaves by itself; crossing z = -84.5 turns exterior flight on.
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -78 }));
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => { const p = window.BCMiniSimAPI.getRuntime()?.ship?.position; return p && p.z < -100; }, null, { timeout: 120000, polling: 200 }).catch(() => {});
  await page.keyboard.up("KeyW");
  await page.waitForFunction(() => window.BCMWarpSectorSceneManager?.snapshot?.()?.ready === true, null, { timeout: 60000, polling: 200 });
  // Hold the ship still so the resident grid stays centred at the same point.
  await page.evaluate(() => { const s = window.BCMiniSimAPI.getRuntime().ship; if (s.velocity) s.velocity.set(0, 0, 0); });
  await page.waitForTimeout(800);

  const field = () => page.evaluate(() => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    const root = rt.scene.getObjectByName("bcm-warp-sector-window");
    const snap = window.BCMWarpSectorSceneManager.snapshot();
    const rocks = {};
    if (root) {
      root.updateMatrixWorld(true);
      const m = new T.Matrix4(), p = new T.Vector3();
      for (const inst of root.children) {
        if (!inst.isInstancedMesh) continue;
        for (let i = 0; i < inst.count; i += 1) {
          inst.getMatrixAt(i, m); m.premultiply(inst.matrixWorld); p.setFromMatrixPosition(m);
          rocks[inst.userData.rockKeys[i]] = [p.x, p.y, p.z];
        }
      }
    }
    const s = rt.ship, up = new T.Vector3(0, 1, 0).applyQuaternion(s.quaternion);
    return { sectorId: snap.sectorId, rocks, ship: [s.position.x, s.position.y, s.position.z], up: [up.x, up.y, up.z] };
  });
  // Rocks present in both pictures, and the largest move among them.
  const compare = (a, b) => {
    const keys = Object.keys(a.rocks).filter((k) => b.rocks[k]);
    let worst = 0, worstKey = null;
    for (const k of keys) {
      const d = Math.hypot(a.rocks[k][0] - b.rocks[k][0], a.rocks[k][1] - b.rocks[k][1], a.rocks[k][2] - b.rocks[k][2]);
      if (d > worst) { worst = d; worstKey = k; }
    }
    return { common: keys.length, worst: Math.round(worst * 1000) / 1000, worstKey };
  };
  const upTurn = (a, b) => Math.round(Math.acos(Math.max(-1, Math.min(1, a.up[0] * b.up[0] + a.up[1] * b.up[1] + a.up[2] * b.up[2]))) * 180 / Math.PI);

  const start = await field();
  check("the grid has rocks round the ship after flying out", Object.keys(start.rocks).length >= 10, { rocks: Object.keys(start.rocks).length, ship: start.ship.map(Math.round) });
  await page.screenshot({ path: resolve(out, "1-start.png") });

  // (1) Roll, as a player does: hold E until the ship's up has turned by 40° or more.
  await page.keyboard.down("KeyE");
  await page.waitForFunction((u0) => {
    const T = window.THREE, s = window.BCMiniSimAPI.getRuntime().ship;
    const up = new T.Vector3(0, 1, 0).applyQuaternion(s.quaternion);
    return up.angleTo(new T.Vector3(u0[0], u0[1], u0[2])) > 0.7;
  }, start.up, { timeout: 120000, polling: 100 }).catch(() => {});
  await page.keyboard.up("KeyE");
  await page.evaluate(() => { const s = window.BCMiniSimAPI.getRuntime().ship; if (s.velocity) s.velocity.set(0, 0, 0); });
  await page.waitForTimeout(600);
  const rolled = await field();
  const rollMove = compare(start, rolled);
  report.roll = { upTurn: upTurn(start, rolled), sameSector: start.sectorId === rolled.sectorId, ...rollMove };
  check("the roll turned the ship (its up by 40° or more) and kept it in the same sector", report.roll.upTurn >= 40 && report.roll.sameSector && rollMove.common >= 10, report.roll);
  await page.screenshot({ path: resolve(out, "2-rolled.png") });
  check("rolling the ship leaves every resident rock where it stood in the world", rollMove.worst <= TOLERANCE, report.roll);

  // (2) The nose turned in place: yaw 50° and pitch 35° (a pilot looking round), the ship kept where it is.
  await page.evaluate(() => {
    const T = window.THREE, s = window.BCMiniSimAPI.getRuntime().ship;
    const q = s.quaternion.clone()
      .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.87))
      .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.61));
    window.BCMiniSimAPI.teleport({ x: s.position.x, y: s.position.y, z: s.position.z }, q);
    if (s.velocity) s.velocity.set(0, 0, 0);
  });
  await page.waitForTimeout(600);
  const turned = await field();
  const turnMove = compare(start, turned);
  report.turn = { upTurn: upTurn(start, turned), sameSector: start.sectorId === turned.sectorId, ...turnMove };
  check("the turn kept the ship in the same sector", report.turn.sameSector && turnMove.common >= 10, report.turn);
  await page.screenshot({ path: resolve(out, "3-turned.png") });
  check("turning the nose leaves every resident rock where it stood in the world", turnMove.worst <= TOLERANCE, report.turn);

  check("no page errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.failure = error && error.message ? error.message : String(error);
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, roll: report.roll, turn: report.turn, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name), failure: report.failure }, null, 2));
  await browser.close();
  process.exitCode = report.status === "PASS" ? 0 : 1;
}
