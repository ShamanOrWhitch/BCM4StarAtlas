#!/usr/bin/env node
// BUG-076: use a standard synthetic gamepad, hold RT and break an actual tube rock; never send T.
// Run with MINISIM_QA_CHILD=scripts/gamepad-fire-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/gamepad-fire");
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
try {
  await page.addInitScript(() => {
    window.__qaRT = false;
    window.__qaPadActive = false;
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => window.__qaPadActive ? [{
      index: 0, id: "QA standard pad", connected: true, mapping: "standard", timestamp: performance.now(),
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7 && window.__qaRT, value: i === 7 && window.__qaRT ? 1 : 0 }))
    }] : [] });
  });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && window.BCMiniSimAPI?.getRuntime?.()?.camera, null, { timeout: 40000 });
  await page.waitForTimeout(1200);
  // Out of the station through its rear exit. The ship is set at the far end of Room 2 (a test shortcut past Room 1
  // and the black-hole volume: in CI the whole way takes minutes) and leaves by itself: crossing z = -84.5 turns
  // exterior flight on (mini-sim.js), and with it the tube.
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -78 }));
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => { const p = window.BCMiniSimAPI.getRuntime()?.ship?.position; return p && p.z < -100; }, null, { timeout: 120000, polling: 200 });
  await page.keyboard.up("KeyW");
  await page.waitForFunction(() => window.BCMWarpSectorSceneManager?.snapshot().ready, null, { timeout: 60000, polling: 200 });
  await page.waitForTimeout(800);

  // Every drawn rock: [cell, key, x, y, z, radius, aim x, aim y, aim z]. Use the biggest stone's center to aim.
  const rocks = () => page.evaluate(() => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    const field = rt.scene.getObjectByName("bcm-warp-sector-window");
    if (!field) return [];
    field.updateMatrixWorld(true);
    const m = new T.Matrix4(), p = new T.Vector3(), a = new T.Vector3(), list = [];
    const templates = new Map(window.BCMWarpSectorSceneManager.getTemplates().map((t) => [t.file, t]));
    for (const inst of field.children) {
      if (!inst.isInstancedMesh || !inst.count) continue;
      const tpl = templates.get(inst.userData.sharedTemplate);
      const stone = tpl.collisionSpheres.reduce((largest, sphere) => sphere.radius > largest.radius ? sphere : largest);
      for (let i = 0; i < inst.count; i += 1) {
        inst.getMatrixAt(i, m); m.premultiply(inst.matrixWorld); p.setFromMatrixPosition(m);
        a.set(stone.center.x, stone.center.y, stone.center.z).applyMatrix4(m);
        const key = inst.userData.rockKeys[i];
        const cell = key.split(":").slice(-4, -1).join(":");
        list.push([cell, key, p.x, p.y, p.z, tpl.geometry.boundingSphere.radius * m.getMaxScaleOnAxis(), a.x, a.y, a.z]);
      }
    }
    return list;
  });
  const ship = () => page.evaluate(() => { const p = window.BCMiniSimAPI.getRuntime().ship.position; return [p.x, p.y, p.z]; });
  const dist = (a, b) => Math.hypot(a[2] - b[0], a[3] - b[1], a[4] - b[2]);

  const here = await ship();
  const all = await rocks();
  report.sizes = all.map((r) => Math.round(r[5])).sort((a, b) => a - b);
  // A rock 40–225 m away (the shot reaches 260 m): the nearest of the small ones, else the smallest (nothing else on
  // the line). A rock up to 3 m breaks at the first hit, a bigger one takes two or three (warp-sector-scene.js
  // rockHitsToBreak).
  // Nothing else of the tube near the line from the ship to it (another rock would take the shot first).
  const tubeClear = (r) => all.every((o) => {
    if (o === r) return true;
    const ray = [r[6] - here[0], r[7] - here[1], r[8] - here[2]];
    const len = Math.hypot(...ray), d = ray.map((v) => v / len);
    const v = [o[2] - here[0], o[3] - here[1], o[4] - here[2]];
    const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    return t < 0 || t > len + 5 || Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) > o[5] + 3;
  });
  const inReach = all.filter((r) => dist(r, here) > 40 && dist(r, here) < 225 && tubeClear(r))
    .sort((a, b) => (a[5] <= 3) !== (b[5] <= 3) ? (a[5] <= 3 ? -1 : 1) : a[5] <= 3 ? dist(a, here) - dist(b, here) : a[5] - b[5]);
  check("the tube has rocks within the shot's reach after flying out", inReach.length > 0, { ship: here, rocks: all.length, sizes: report.sizes });
  let target = inReach[0];
  const need = target[5] <= 3 ? 1 : target[5] <= 4.5 ? 2 : 3;
  report.target = { cell: target[0], at: target.slice(2, 5).map(Math.round), radius: Math.round(target[5] * 10) / 10, need, distance: Math.round(dist(target, here)) };

  // Nose to the rock, in place, then aim again at where it now is until the sight settles, as a pilot corrects the aim
  // (before BUG-074 the tube's field rolled with the ship and the rock moved; now one pass settles it).
  let offAim = Infinity;
  for (let k = 0; k < 6 && offAim > 0.002; k += 1) {
    offAim = await page.evaluate((t) => {
      const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime(), s = rt.ship;
      const aim = new T.Vector3(t[6], t[7], t[8]);
      const fwd = new T.Vector3(0, 0, -1).applyQuaternion(s.quaternion);
      const off = fwd.angleTo(aim.clone().sub(s.position));
      const m = new T.Matrix4().lookAt(s.position, aim, new T.Vector3(0, 1, 0));
      window.BCMiniSimAPI.teleport({ x: s.position.x, y: s.position.y, z: s.position.z }, new T.Quaternion().setFromRotationMatrix(m));
      if (s.velocity) s.velocity.set(0, 0, 0);
      return off;
    }, target);
    await page.waitForTimeout(200);
    const again = (await rocks()).find((r) => r[0] === target[0] && r[1] === target[1]);
    if (again) target = again;
  }
  report.offAim = offAim;
  await page.screenshot({ path: resolve(out, "1-aimed.png") });
  const brokenBefore = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().brokenCount || 0);
  await page.evaluate(() => {
    window.__qaNotices = [];
    window.addEventListener("bcm:pilot-notice", (e) => {
      const n = { text: e.detail && e.detail.text, at: performance.now(), lines: [] };
      window.__qaNotices.push(n);
      [50, 300, 1000].forEach((ms) => setTimeout(() => n.lines.push(ms + ": " + (document.querySelector(".bcm-mini-sim-status")?.textContent || "")), ms));
    });
  });
  await page.evaluate(() => {
    window.__qaShots = 0;
    window.addEventListener("bcm:ship-shot", () => window.__qaShots++);
    window.__qaPadActive = true;
    window.__qaRT = true;
  });
  try {
    await page.waitForFunction(n => (window.BCMWarpSectorSceneManager.snapshot().brokenCount || 0) > n, brokenBefore, { timeout: 40000, polling: 50 });
  } catch {}
  finally { await page.evaluate(() => { window.__qaRT = false; }); }
  const after = await rocks();
  const shots = await page.evaluate(() => window.__qaShots);
  check("holding RT fires through the pilot gun", shots > 0, shots);
  const brokenAfter = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().brokenCount);
  check("RT breaks the aimed tube rock", brokenAfter > brokenBefore && !after.some((rock) => rock[1] === target[1]),
    { target: report.target, shots, brokenBefore, brokenAfter, notices: await page.evaluate(() => window.__qaNotices) });
  await page.waitForTimeout(1500);
  check("released RT stops firing", await page.evaluate(() => window.__qaShots) === shots, shots);
  await page.screenshot({ path: resolve(out, "2-rt-shot.png") });
  // BUG-128: two presses inside one frame are two shots, by T and by the left button with the cursor captured.
  for (const how of ["T", "mouse"]) {
    const before = await page.evaluate((how) => {
      window.__qaPadActive = false;
      const was = window.__qaShots, canvas = document.querySelector(".bcm-mini-sim canvas");
      if (how === "mouse") Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => canvas });
      for (let i = 0; i < 2; i += 1) {
        if (how === "mouse") canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true }));
        else for (const type of ["keydown", "keyup"]) canvas.dispatchEvent(new KeyboardEvent(type, { code: "KeyT", key: "t", bubbles: true }));
      }
      if (how === "mouse") delete document.pointerLockElement;
      return { was, atOnce: window.__qaShots - was };
    }, how);
    await page.waitForFunction((n) => window.__qaShots >= n, before.was + 2, { timeout: 15000, polling: 50 }).catch(() => {});
    await page.waitForTimeout(1500);
    const total = await page.evaluate((n) => window.__qaShots - n, before.was);
    check(how + ": a second press while the gun rests is not lost", before.atOnce === 1 && total === 2, { atOnce: before.atOnce, total });
  }
  check("no uncaught browser errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
