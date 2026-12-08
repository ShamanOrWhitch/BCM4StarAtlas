#!/usr/bin/env node
// IDEA-068 (owner 07–08.12.2026): "их можно разбить лазером … мелкие можно их будет взрывать лазером"; "Лазер разбивает".
// In first space the rocks are the Warp tube's (warp-sector-scene.js). The probe flies out of the station along the
// course, turns the ship's nose to the nearest small rock ahead (the ship is turned in place; the shot itself is the
// pilot's own, the T key) and checks: the rock is gone from the field — not drawn, no longer in the way — and the
// pilot is told.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/rock-laser-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/rock-laser");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
// A smaller page: CI draws in software at a few frames per second, and the game clamps its time step (#244).
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const report = { errors: [], status: "FAIL", checks: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
const check = (name, ok, actual) => {
  report.checks.push({ name, ok: !!ok, actual });
  if (!ok) throw new Error(name + "; actual=" + JSON.stringify(actual));
};
try {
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
  await page.waitForFunction(() => { const p = window.BCMiniSimAPI.getRuntime()?.ship?.position; return p && p.z < -100; }, null, { timeout: 120000, polling: 200 }).catch(() => {});
  await page.keyboard.up("KeyW");
  await page.waitForFunction(() => (window.BCMWarpSectorSceneManager?.snapshot?.()?.slots || []).filter((s) => s.status === "READY").length >= 6, null, { timeout: 60000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(800);

  // Every rock of the tube: [cell, index, x, y, z, radius, aim x, aim y, aim z, tube x, tube y, tube z] — world
  // position, size, the aim point (the centre of its biggest stone: a player aims at a stone, not at the gap between
  // them) and the position in the tube's own frame (set when the tube is built; since BUG-074 it no longer turns with the ship).
  const rocks = () => page.evaluate(() => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    let tube = null;
    rt.scene.traverse((o) => { if (o.name === "bcm-warp-sector-window") tube = o; });
    if (!tube) return [];
    tube.updateMatrixWorld(true);
    const m = new T.Matrix4(), local = new T.Matrix4(), p = new T.Vector3(), q = new T.Vector3(), a = new T.Vector3(), list = [];
    const templates = window.BCMWarpSectorSceneManager.getTemplates();
    for (const g of tube.children) {
      const inst = g.children.find((c) => c.isInstancedMesh);
      if (!inst) continue;
      if (!inst.geometry.boundingSphere) inst.geometry.computeBoundingSphere();
      for (let i = 0; i < inst.count; i += 1) {
        inst.getMatrixAt(i, local); q.setFromMatrixPosition(local);
        m.copy(local).premultiply(inst.matrixWorld); p.setFromMatrixPosition(m);
        const tpl = templates.find((t) => t.file === inst.userData.sharedTemplate);
        const stone = tpl && tpl.collisionSpheres.slice().sort((x, y) => y.radius - x.radius)[0];
        if (stone) a.set(stone.center.x, stone.center.y, stone.center.z).applyMatrix4(m); else a.copy(p);
        list.push([g.userData.sectorIndex, i, p.x, p.y, p.z, inst.geometry.boundingSphere.radius * Math.cbrt(Math.abs(m.determinant())), a.x, a.y, a.z, q.x, q.y, q.z]);
      }
    }
    return list;
  });
  const ship = () => page.evaluate(() => { const p = window.BCMiniSimAPI.getRuntime().ship.position; return [p.x, p.y, p.z]; });
  const dist = (a, b) => Math.hypot(a[2] - b[0], a[3] - b[1], a[4] - b[2]);
  const near = (list, target) => list.filter((r) => Math.hypot(r[2] - target[2], r[3] - target[3], r[4] - target[4]) < 0.5);

  const here = await ship();
  const all = await rocks();
  report.sizes = all.map((r) => Math.round(r[5])).sort((a, b) => a - b);
  // A rock 40–170 m away (the shot reaches 260 m): the nearest of the small ones, else the smallest (nothing else on
  // the line). A rock up to 3 m breaks at the first hit, a bigger one takes two or three (warp-sector-scene.js
  // rockHitsToBreak).
  // Nothing else of the tube near the line from the ship to it (another rock would take the shot first).
  const tubeClear = (r) => all.every((o) => {
    if (o === r) return true;
    const len = dist(r, here), d = [(r[6] - here[0]) / len, (r[7] - here[1]) / len, (r[8] - here[2]) / len];
    const v = [o[2] - here[0], o[3] - here[1], o[4] - here[2]];
    const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    return t < 0 || t > len + 5 || Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) > o[5] + 3;
  });
  // Not far above or below (within 25°): kept from before BUG-074, when the tube's cross-section turned with the ship's
  // up and a steep pitch moved the rock away from the sight; scripts/tube-world-anchor-probe.mjs now checks a turn
  // leaves every rock in place. Right after the station the cells ahead were born in view and
  // left those rocks out (D-186): the rocks in reach are to the sides and behind.
  const level = (r) => Math.abs(r[7] - here[1]) / dist(r, here) < Math.sin(0.44);
  const inReach = all.filter((r) => dist(r, here) > 40 && dist(r, here) < 170 && tubeClear(r) && level(r))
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
  const cellRocks = (list) => list.filter((r) => r[0] === target[0]).length;
  const before = await rocks();
  const brokenBefore = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().brokenCount || 0);
  await page.evaluate(() => {
    window.__qaNotices = [];
    window.addEventListener("bcm:pilot-notice", (e) => {
      const n = { text: e.detail && e.detail.text, at: performance.now(), lines: [] };
      window.__qaNotices.push(n);
      [50, 300, 1000].forEach((ms) => setTimeout(() => n.lines.push(ms + ": " + (document.querySelector(".bcm-mini-sim-status")?.textContent || "")), ms));
    });
  });
  // A hit counts when the tracer gets there (170 m/s of game time; a slow test browser runs game time slower): wait for
  // the word to the pilot after each shot, and read the status line then (the word stays on it for a moment).
  let status = "";
  for (let shot = 1; shot <= need; shot += 1) {
    await page.keyboard.press("KeyT");
    await page.waitForFunction((n) => window.__qaNotices.length >= n, shot, { timeout: 40000, polling: 50 }).catch(() => {});
    await page.waitForTimeout(120);
    status = await page.evaluate(() => document.querySelector(".bcm-mini-sim-status")?.textContent || "");
    const notices = await page.evaluate(() => window.__qaNotices.map((n) => n.text));
    if (shot < need) {
      check("hit " + shot + " of " + need + ": the pilot is told, the rock stays", notices[shot - 1] === "ПОПАДАНИЕ ПО КАМНЮ · " + shot + "/" + need &&
        status.startsWith(notices[shot - 1]) && near(await rocks(), target).length === 1, { notices, status });
      await page.waitForTimeout(400); // the gun's cooldown
    }
  }
  const after = await rocks();
  await page.screenshot({ path: resolve(out, "2-shot.png") });
  report.after = { status, notices: await page.evaluate(() => window.__qaNotices.map((n) => n.text)),
    broken: await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().brokenCount || 0) };
  check("the shot rock is gone from the field", near(after, target).length === 0, { target: report.target, offAim, still: near(after, target).length, notices: report.after.notices });
  check("only that rock is gone: one broken, its cell one rock fewer", report.after.broken === brokenBefore + 1 && cellRocks(after) === cellRocks(before) - 1,
    { broken: [brokenBefore, report.after.broken], cell: [cellRocks(before), cellRocks(after)] });
  check("the pilot is told the rock broke, on the status line", status.startsWith("КАМЕНЬ РАЗБИТ"), status);
  // The broken rock does not come back with its cell (review 08.12). A cell is laid out from its seed: when the ship
  // flies on and the cell drops out of the eight-cell window, then flies back, the cell is built again with the very
  // same rocks — the broken one included, unless the game remembers it. The ship jumps 1100 m ahead along the course
  // (the cell drops out; no sideways step, so the tube itself is not rebuilt) and back, facing along the course so the
  // spot is out of view when the cell is born again (a rock born in view is left out anyway, D-186 — that would hide a
  // returning rock). The check can fail: the cell's other rocks must come back at their places, and the broken one not.
  const near3 = (r, p, i) => Math.hypot(r[i] - p[0], r[i + 1] - p[1], r[i + 2] - p[2]) < 1;
  const spotLocal = target.slice(9, 12);
  const othersBefore = before.filter((r) => r[0] === target[0] && !near3(r, spotLocal, 9));
  const shipAt = await ship();
  const tubeBefore = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().odometer);
  const ax = [tubeBefore.axis.x, tubeBefore.axis.y, tubeBefore.axis.z];
  const cellIn = (cell) => page.evaluate((c) => window.BCMWarpSectorSceneManager.snapshot().slots.some((s) => s.sectorIndex === c && s.status === "READY"), cell);
  await page.evaluate(([p, ax]) => window.BCMiniSimAPI.teleport({ x: p[0] + ax[0] * 1100, y: p[1] + ax[1] * 1100, z: p[2] + ax[2] * 1100 }), [shipAt, ax]);
  await page.waitForFunction((c) => !window.BCMWarpSectorSceneManager.snapshot().slots.some((s) => s.sectorIndex === c), target[0], { timeout: 60000, polling: 100 }).catch(() => {});
  const leftWindow = !(await cellIn(target[0]));
  await page.evaluate((p) => window.BCMiniSimAPI.teleport({ x: p[0], y: p[1], z: p[2] }), shipAt);
  await page.waitForFunction((c) => window.BCMWarpSectorSceneManager.snapshot().slots.some((s) => s.sectorIndex === c && s.status === "READY"), target[0], { timeout: 60000, polling: 100 }).catch(() => {});
  await page.waitForTimeout(300);
  const tubeAfter = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().odometer);
  const back = (await rocks()).filter((r) => r[0] === target[0]);
  // Where the broken rock would stand now, and whether the camera sees that spot.
  const spotSeen = await page.evaluate(([l, r]) => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    let tube = null;
    rt.scene.traverse((o) => { if (o.name === "bcm-warp-sector-window") tube = o; });
    tube.updateMatrixWorld(true); rt.camera.updateMatrixWorld(true);
    const w = new T.Vector3(l[0], l[1], l[2]).applyMatrix4(tube.matrixWorld);
    const fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().copy(rt.camera.matrixWorld).invert().premultiply(rt.camera.projectionMatrix));
    return fr.intersectsSphere(new T.Sphere(w, r)) && w.distanceTo(rt.camera.getWorldPosition(new T.Vector3())) - r < rt.camera.far;
  }, [spotLocal, target[5]]);
  const othersBack = othersBefore.filter((o) => back.some((r) => near3(r, o.slice(9, 12), 9))).length;
  report.returned = { cell: target[0], leftWindow, sameTube: Math.hypot(tubeAfter.origin.x - tubeBefore.origin.x, tubeAfter.origin.y - tubeBefore.origin.y, tubeAfter.origin.z - tubeBefore.origin.z) < 0.01,
    others: [othersBack, othersBefore.length], spotSeen, atSpot: back.filter((r) => near3(r, spotLocal, 9)).length };
  check("the cell left the window and came back in the same tube, its other rocks at their places, the spot out of view",
    report.returned.leftWindow && report.returned.sameTube && othersBack === othersBefore.length && othersBefore.length > 0 && !spotSeen, report.returned);
  check("the broken rock does not come back with its cell", report.returned.atSpot === 0, report.returned);

  // Part 2: an open sector (sector-space.js), a far ice field reached by the Warp's own arrival: rocks 4–26 m. A small
  // one (up to 12 m) breaks after one to three hits by its size; a big one stops the shot and stays.
  await page.evaluate(() => window.BCMDeepSpaceWarpForceArrival({ x: -30, y: -14, name: "probe ice" }));
  await page.waitForFunction(() => (window.BCMSectorSpace.current()?.placed || 0) > 40, null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  // Rocks on screen: [uuid, x, y, z, size, breakable], and which of them nothing else hides from the ship's eye.
  const sectorRocks = () => page.evaluate(() => {
    const T = window.THREE, list = [];
    window.BCMiniSimAPI.getRuntime().scene.traverse((o) => {
      if (o.name !== "sector-rock" || !o.parent) return;
      const p = o.getWorldPosition(new T.Vector3());
      list.push([o.uuid, p.x, p.y, p.z, o.userData.rockSize, !!o.userData.breakable]);
    });
    return list;
  });
  const field = await sectorRocks();
  // The field starts ~250 m out (the arrival point is kept clear). The probe sets the ship 70 m from the rock it will
  // shoot, on the side away from the field's other rocks where it can (a test shortcut for flying there), and checks
  // nothing else is near the line.
  const blocks = (eye, r) => field.some((o) => {
    if (o === r) return false;
    const len = Math.hypot(r[1] - eye[0], r[2] - eye[1], r[3] - eye[2]);
    const d = [(r[1] - eye[0]) / len, (r[2] - eye[1]) / len, (r[3] - eye[2]) / len];
    const v = [o[1] - eye[0], o[2] - eye[1], o[3] - eye[2]];
    const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    if (t < -o[4] || t > len) return false;
    return Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) < o[4] * 0.45 + 6;
  });
  const standFor = (r) => {
    for (const dir of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      const eye = [r[1] + dir[0] * (70 + r[4] * 0.45), r[2] + dir[1] * (70 + r[4] * 0.45), r[3] + dir[2] * (70 + r[4] * 0.45)];
      const tooClose = field.some((o) => Math.hypot(o[1] - eye[0], o[2] - eye[1], o[3] - eye[2]) < o[4] * 0.45 + 12);
      if (!tooClose && !blocks(eye, r)) return eye;
    }
    return null;
  };
  const pick = (want) => field.filter((r) => r[5] === want && standFor(r)).sort((x, y) => x[4] - y[4])[0];
  const small = pick(true), big = field.filter((r) => !r[5] && r[4] > 12 && standFor(r)).sort((x, y) => y[4] - x[4])[0];
  check("the ice field has a small rock and a big one the ship can stand by with nothing in the line", small && big,
    { rocks: field.length, small: field.filter((r) => r[5]).length });
  const aimAt = (r, eye) => page.evaluate(([r, eye]) => {
    const T = window.THREE;
    const m = new T.Matrix4().lookAt(new T.Vector3(eye[0], eye[1], eye[2]), new T.Vector3(r[1], r[2], r[3]), new T.Vector3(0, 1, 0));
    window.BCMiniSimAPI.teleport({ x: eye[0], y: eye[1], z: eye[2] }, new T.Quaternion().setFromRotationMatrix(m));
    const ship = window.BCMiniSimAPI.getRuntime().ship;
    if (ship.velocity) ship.velocity.set(0, 0, 0);
  }, [r, eye]);
  const shootAndHear = async (n) => {
    await page.keyboard.press("KeyT");
    await page.waitForFunction((n) => window.__qaNotices.length >= n, n, { timeout: 40000, polling: 50 }).catch(() => {});
    await page.waitForTimeout(120);
    const line = await page.evaluate(() => document.querySelector(".bcm-mini-sim-status")?.textContent || "");
    await page.waitForTimeout(400); // the gun's cooldown
    return line;
  };
  const sectorNeed = small[4] <= 5 ? 1 : small[4] <= 9 ? 2 : 3;
  report.sector = { small: { size: Math.round(small[4] * 10) / 10, need: sectorNeed }, big: { size: Math.round(big[4]) } };
  await aimAt(small, standFor(small));
  await page.waitForTimeout(300);
  const brokenInSector = await page.evaluate(() => window.BCMSectorSpace.current().broken || 0);
  await page.evaluate(() => { window.__qaNotices = []; });
  let sectorLine = "";
  for (let shot = 1; shot <= sectorNeed; shot += 1) sectorLine = await shootAndHear(shot);
  await page.screenshot({ path: resolve(out, "3-sector-small.png") });
  const fieldAfter = await sectorRocks();
  report.sector.notices = await page.evaluate(() => window.__qaNotices.map((n) => n.text));
  check("open sector: the small rock breaks after its hits and leaves the field", !fieldAfter.some((r) => r[0] === small[0]) &&
    (await page.evaluate(() => window.BCMSectorSpace.current().broken || 0)) === brokenInSector + 1 && sectorLine.startsWith("КАМЕНЬ РАЗБИТ"),
    { notices: report.sector.notices, line: sectorLine, stillThere: fieldAfter.some((r) => r[0] === small[0]) });
  await aimAt(big, standFor(big));
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__qaNotices = []; });
  const bigLine = await shootAndHear(1);
  report.sector.bigLine = bigLine;
  check("open sector: a big rock stops the shot and stays", (await sectorRocks()).some((r) => r[0] === big[0]) && bigLine.startsWith("ГЛЫБА"), bigLine);

  // Part 3: the asteroid maze. A few passages are blocked by a heap of small rocks, one on the route to the gold ring.
  // The ship stands in the cell before the heap, nose to it: thrust does not take it through; two shots break the
  // heap; then thrust takes it into the next cell.
  const entered = await page.evaluate(() => typeof window.BCMDeepSpaceWarpEnterAsteroid === "function" && window.BCMDeepSpaceWarpEnterAsteroid() === true);
  check("the asteroid maze is entered", entered, entered);
  await page.waitForTimeout(2500);
  const plugs = await page.evaluate(() => {
    const list = [];
    window.BCMiniSimAPI.getRuntime().scene.traverse((o) => { if (/^asteroid-rock-plug-[0-9]+$/.test(o.name)) list.push({ name: o.name, ...o.userData.bcmRockPlug, rocks: o.children.length }); });
    return list;
  });
  report.maze = { plugs: plugs.map((p) => ({ name: p.name, route: p.route, rocks: p.rocks })) };
  check("the maze has rock heaps in its passages, one of them on the route to the ring", plugs.length >= 2 && plugs.filter((p) => p.route).length === 1, report.maze.plugs);
  const plug = plugs.find((p) => p.route);
  const along = () => page.evaluate((p) => {
    const s = window.BCMiniSimAPI.getRuntime().ship.position;
    const ax = [p.bAt.x - p.aAt.x, p.bAt.y - p.aAt.y, p.bAt.z - p.aAt.z], len = Math.hypot(...ax);
    return ((s.x - p.aAt.x) * ax[0] + (s.y - p.aAt.y) * ax[1] + (s.z - p.aAt.z) * ax[2]) / len; // 0 at a, 6.8 at b
  }, plug);
  // The ship in the cell before the heap, nose to it, `at` metres along the passage from that cell's centre.
  const standBefore = (at = 0) => page.evaluate(([p, at]) => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    const a = new T.Vector3(p.aAt.x, p.aAt.y, p.aAt.z), b = new T.Vector3(p.bAt.x, p.bAt.y, p.bAt.z);
    const from = a.clone().addScaledVector(b.clone().sub(a).normalize(), at);
    const m = new T.Matrix4().lookAt(from, b, new T.Vector3(0, 1, 0));
    if (Math.abs(p.bAt.y - p.aAt.y) > 1) m.lookAt(from, b, new T.Vector3(0, 0, 1));
    window.BCMiniSimAPI.teleport({ x: from.x, y: from.y, z: from.z }, new T.Quaternion().setFromRotationMatrix(m));
    rt.ship.velocity.set(0, 0, 0);
  }, [plug, at]);
  // How far the ship is along the passage, in the page (0 at the cell before the heap, 6.8 at the next one).
  const alongAtLeast = (d) => page.waitForFunction(([p, d]) => {
    const s = window.BCMiniSimAPI.getRuntime().ship.position;
    const ax = [p.bAt.x - p.aAt.x, p.bAt.y - p.aAt.y, p.bAt.z - p.aAt.z], len = Math.hypot(...ax);
    return ((s.x - p.aAt.x) * ax[0] + (s.y - p.aAt.y) * ax[1] + (s.z - p.aAt.z) * ax[2]) / len >= d;
  }, [plug, d], { timeout: 180000, polling: 100 }).then(() => true, () => false);
  // Blocked: from 0.6 m, thrust takes the ship to 1.4 m (the heap's face is 2.6 m out, minus the hull), then four times
  // as long again (3.2 m more at that pace, and it is still speeding up) does not take it past the heap's middle (3.4).
  await standBefore();
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(out, "4a-maze-heap-ahead.png") });
  await standBefore(0.6);
  await page.waitForTimeout(300);
  const t0 = Date.now();
  await page.keyboard.down("KeyW");
  const reached = await alongAtLeast(1.4);
  const toHeap = Date.now() - t0;
  await page.waitForTimeout(Math.max(3000, toHeap * 4));
  await page.keyboard.up("KeyW");
  const blocked = await along();
  report.maze.blockedAt = Math.round(blocked * 100) / 100;
  report.maze.toHeapMs = toHeap;
  await page.screenshot({ path: resolve(out, "4b-maze-against-heap.png") });
  check("the heap blocks the passage: thrust takes the ship to it, not past it", reached && blocked < 3.4, { reached, at: report.maze.blockedAt, toHeapMs: toHeap });
  await standBefore();
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__qaNotices = []; });
  // The gun has a cooldown (0.35 s of game time, slower in a test browser): press again until the hit is heard.
  for (let shot = 1; shot <= 2; shot += 1) {
    for (let press = 0; press < 12; press += 1) {
      await page.keyboard.press("KeyT");
      const heard = await page.waitForFunction((n) => window.__qaNotices.length >= n, shot, { timeout: 4000, polling: 50 }).then(() => true, () => false);
      if (heard) break;
    }
  }
  await page.waitForTimeout(150);
  report.maze.notices = await page.evaluate(() => window.__qaNotices.map((n) => n.text));
  // The status line 0.3 s after the last hit (the page is slow here: reading it later would read a later line).
  report.maze.line = await page.evaluate(() => { const n = window.__qaNotices[window.__qaNotices.length - 1]; return (n && n.lines.find((l) => l.startsWith("300: ")) || "").slice(5); });
  const heapLeft = await page.evaluate((name) => !!window.BCMiniSimAPI.getRuntime().scene.getObjectByName(name), plug.name);
  await page.screenshot({ path: resolve(out, "5-maze-open.png") });
  check("two shots break the heap: the pilot is told, the heap is gone",
    report.maze.notices.join(" | ") === "ЗАВАЛ · ПОПАДАНИЕ 1/2 | ЗАВАЛ РАЗБИТ · ПРОХОД ОТКРЫТ" && !heapLeft && report.maze.line.startsWith("ЗАВАЛ РАЗБИТ"),
    { notices: report.maze.notices, line: report.maze.line, heapLeft });
  await standBefore(1.0);
  await page.waitForTimeout(300);
  await page.keyboard.down("KeyW");
  const through = await alongAtLeast(4.6);
  await page.keyboard.up("KeyW");
  report.maze.throughAt = Math.round((await along()) * 100) / 100;
  check("the passage is open: thrust takes the ship into the next cell", through, report.maze.throughAt);
  check("no page errors", !report.errors.length, report.errors);
  report.status = "PASS";
} catch (e) {
  report.failure = String(e && e.message || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, failure: report.failure, target: report.target, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name) }, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
