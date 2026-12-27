#!/usr/bin/env node
// IDEA-068: fire with the pilot's T key in the Warp grid, then leave and return to the broken rock's cell.
// Also check the existing open-sector and maze laser targets.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/rock-laser-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/rock-laser");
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
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && window.BCMiniSimAPI?.getRuntime?.()?.camera, null, { timeout: 40000 });
  await page.waitForTimeout(1200);
  // Out of the station through its rear exit. The ship is set at the far end of Room 2 (a test shortcut past Room 1
  // and the black-hole volume: in CI the whole way takes minutes) and leaves by itself: crossing z = -84.5 turns
  // exterior flight on (mini-sim.js), and with it the rock grid.
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -78 }));
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyW");
  await page.waitForFunction(() => { const p = window.BCMiniSimAPI.getRuntime()?.ship?.position; return p && p.z < -100; }, null, { timeout: 120000, polling: 200 }).catch(() => {});
  await page.keyboard.up("KeyW");
  // On a timeout the report says why the grid was not ready (CI on 81e34375 timed out here with no detail).
  await page.waitForFunction(() => window.BCMWarpSectorSceneManager?.snapshot?.()?.ready === true, null, { timeout: 60000, polling: 200 })
    .catch(async (e) => { throw new Error(e.message + " grid=" + JSON.stringify(await page.evaluate(() => { const s = window.BCMWarpSectorSceneManager?.snapshot?.() || {}; const rt = window.BCMiniSimAPI?.getRuntime?.() || {}; const p = rt.ship?.position;
      const space = window.BCMSectorSpace?.current?.();
      return { ready: s.ready, active: s.active, pending: s.pendingCells, loaded: s.loadedCells, err: s.lastError, sector: s.sectorId,
        running: rt.running, ship: p && [p.x, p.y, p.z].map(Math.round), openSector: !!(space && !space.near),
        rockSector: window.BCMDeepSpaceWarpGetRockSector?.(), status: document.querySelector(".bcm-mini-sim-status")?.textContent || "" }; }))); });
  await page.waitForTimeout(800);

  // The detached matrices give each rock's stable ID, world position and largest collision component.
  const rocks = () => page.evaluate(() => {
    const T = window.THREE, rt = window.BCMiniSimAPI.getRuntime();
    const field = rt.scene.getObjectByName("bcm-warp-sector-window");
    if (!field) return [];
    field.updateMatrixWorld(true);
    const m = new T.Matrix4(), p = new T.Vector3(), a = new T.Vector3(), list = [];
    const templates = new Map(window.BCMWarpSectorSceneManager.getTemplates().map((t) => [t.file, t]));
    for (const mesh of field.children) {
      if (!mesh.isInstancedMesh || !mesh.count) continue;
      const template = templates.get(mesh.userData.sharedTemplate);
      const stone = template.collisionSpheres.reduce((largest, sphere) => sphere.radius > largest.radius ? sphere : largest);
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, m); m.premultiply(mesh.matrixWorld);
        p.setFromMatrixPosition(m);
        a.set(stone.center.x, stone.center.y, stone.center.z).applyMatrix4(m);
        const key = mesh.userData.rockKeys[i];
        const scale = m.getMaxScaleOnAxis();
        list.push({ key, cell: key.split(":").slice(-4, -1).join(":"), position: p.toArray(), aim: a.toArray(),
          radius: template.geometry.boundingSphere.radius * scale, extent: template.extent * scale });
      }
    }
    return list;
  });
  const pose = () => page.evaluate(() => {
    const s = window.BCMiniSimAPI.getRuntime().ship;
    return { position: s.position.toArray(), quaternion: s.quaternion.toArray() };
  });
  const moveTo = (p, q) => page.evaluate(([p, q]) => {
    const T = window.THREE, ship = window.BCMiniSimAPI.getRuntime().ship;
    window.BCMiniSimAPI.teleport({ x: p[0], y: p[1], z: p[2] }, new T.Quaternion().fromArray(q));
    ship.velocity.set(0, 0, 0);
  }, [p, q]);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const here = (await pose()).position;
  const all = await rocks();
  const rayClear = (rock) => {
    const len = distance(rock.aim, here);
    const d = rock.aim.map((v, i) => (v - here[i]) / len);
    return all.every((other) => {
      if (other === rock) return true;
      const v = other.position.map((p, i) => p - here[i]);
      const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      return t < 0 || t > len + 5 || Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) > other.extent + 2;
    });
  };
  const inReach = all.filter((r) => distance(r.aim, here) > 40 && distance(r.aim, here) < 250 && rayClear(r))
    .sort((a, b) => a.radius - b.radius || distance(a.aim, here) - distance(b.aim, here));
  check("the Warp grid has an unobstructed rock within shot range", inReach.length > 0, { ship: here, rocks: all.length });
  const target = inReach[0];
  const need = target.radius <= 3 ? 1 : target.radius <= 4.5 ? 2 : 3;
  report.target = { key: target.key, cell: target.cell, at: target.position.map(Math.round), radius: target.radius, need };
  await page.evaluate((target) => {
    const T = window.THREE, s = window.BCMiniSimAPI.getRuntime().ship;
    const m = new T.Matrix4().lookAt(s.position, new T.Vector3().fromArray(target.aim), new T.Vector3(0, 1, 0));
    window.BCMiniSimAPI.teleport({ x: s.position.x, y: s.position.y, z: s.position.z }, new T.Quaternion().setFromRotationMatrix(m));
    s.velocity.set(0, 0, 0);
  }, target);
  await page.waitForTimeout(350);
  await page.screenshot({ path: resolve(out, "1-aimed.png") });
  const before = await rocks();
  const start = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot());
  await page.evaluate(() => {
    window.__qaNotices = [];
    window.addEventListener("bcm:pilot-notice", (e) => {
      const n = { text: e.detail && e.detail.text, at: performance.now(), lines: [] };
      window.__qaNotices.push(n);
      [50, 300, 1000].forEach((ms) => setTimeout(() => n.lines.push(ms + ": " + (document.querySelector(".bcm-mini-sim-status")?.textContent || "")), ms));
    });
  });
  let status = "";
  for (let shot = 1; shot <= need; shot += 1) {
    await page.keyboard.press("KeyT");
    await page.waitForFunction((n) => window.__qaNotices.length >= n, shot, { timeout: 40000, polling: 50 });
    status = await page.evaluate(() => document.querySelector(".bcm-mini-sim-status")?.textContent || "");
    if (shot < need) {
      const notice = await page.evaluate((i) => window.__qaNotices[i].text, shot - 1);
      check("partial hit keeps the rock and tells the pilot", notice === "ПОПАДАНИЕ ПО КАМНЮ · " + shot + "/" + need &&
        status.startsWith(notice) && (await rocks()).some((r) => r.key === target.key), { notice, status });
      await page.waitForTimeout(400);
    }
  }
  const after = await rocks();
  await page.screenshot({ path: resolve(out, "2-shot.png") });
  report.after = { status, notices: await page.evaluate(() => window.__qaNotices.map((n) => n.text)),
    broken: await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot().brokenCount) };
  const beforeCell = before.filter((r) => r.cell === target.cell);
  const afterCell = after.filter((r) => r.cell === target.cell);
  check("the shot removes one rock from its cell", !after.some((r) => r.key === target.key) &&
    report.after.broken === start.brokenCount + 1 && afterCell.length === beforeCell.length - 1, report.after);
  check("the pilot is told the rock broke, on the status line", status.startsWith("КАМЕНЬ РАЗБИТ"), status);

  // With one rock per ONI cell, use nearby intact rocks as controls for the return trip.
  const shipAt = await pose();
  const nearby = before.filter((r) => r.key !== target.key && distance(r.position, target.position) < 240 &&
    distance(r.position, shipAt.position) < 400);
  const cellIn = (expected) => page.waitForFunction(([key, loaded]) => {
    const s = window.BCMWarpSectorSceneManager.snapshot();
    return s.ready && s.cells.some((cell) => cell.key === key) === loaded;
  }, [target.cell, expected], { timeout: 60000, polling: 100 });
  await moveTo([shipAt.position[0] + 2000, shipAt.position[1], shipAt.position[2]], shipAt.quaternion);
  await cellIn(false);
  await moveTo(shipAt.position, shipAt.quaternion);
  await cellIn(true);
  const end = await page.evaluate(() => window.BCMWarpSectorSceneManager.snapshot());
  const back = new Map((await rocks()).map((r) => [r.key, r]));
  const returned = nearby.filter((r) => back.has(r.key) && distance(r.position, back.get(r.key).position) < 0.001);
  report.returned = { cell: target.cell, sector: end.sectorId, intact: [returned.length, nearby.length], broken: end.brokenCount };
  check("the cell streamed out and back in the same sector, with nearby rocks at their original positions",
    end.sectorId === start.sectorId && nearby.length > 0 && returned.length === nearby.length, report.returned);
  check("the broken rock does not come back with its cell",
    !back.has(target.key) && end.brokenCount === start.brokenCount + 1, report.returned);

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
    // The page samples its own status line 300 ms after the notice: a slow computer read it from here after the notice was gone.
    const sampled = (i) => window.__qaNotices[i]?.lines.find((l) => l.startsWith("300: "));
    await page.waitForFunction(sampled, n - 1, { timeout: 10000, polling: 50 }).catch(() => {});
    const line = ((await page.evaluate(sampled, n - 1)) || "").slice(5);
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
  // sectorNeed is the probe's estimate from the rock size; at a size boundary the game may break it one shot
  // earlier. Stop at the break notice so the status line is read while it still carries the word (CI run 48232573744).
  for (let shot = 1; shot <= sectorNeed; shot += 1) {
    sectorLine = await shootAndHear(shot);
    if (await page.evaluate(() => window.__qaNotices.some((n) => n.text === "КАМЕНЬ РАЗБИТ"))) break;
  }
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
  // A held key repeats, as on a real keyboard. The game drops held flight keys when the pointer lock or the focus is
  // lost: a pilot's next repeat brings the thrust back, one keydown would leave the ship to drift in the ring's pull.
  await page.evaluate(() => {
    window.__qaInputDrops = [];
    const note = (type) => window.__qaInputDrops.push({ type, at: Math.round(performance.now()) });
    document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement) note("pointer lock lost"); });
    window.addEventListener("blur", () => note("window blur"));
  });
  const holdForward = async () => {
    await page.keyboard.down("KeyW");
    let held = true;
    const repeating = (async () => {
      while (held) {
        await new Promise((r) => setTimeout(r, 250));
        if (held) await page.keyboard.down("KeyW");
      }
    })();
    repeating.catch(() => {});
    return async () => { held = false; await repeating; await page.keyboard.up("KeyW"); };
  };
  // Why the ship did not move: is the mouse held, is the thrust key accepted, does the engine work (BUG-104).
  const flightState = () => page.evaluate(() => {
    const api = window.BCMiniSimAPI, rt = api.getRuntime();
    return { pointer: api.getFlightPointerState(), focus: document.hasFocus(), running: rt.running, damageClock: rt.damageClockActive,
      damage: window.BCMShipDamage?.effects?.(), speed: rt.ship.velocity.length(),
      status: document.querySelector(".bcm-mini-sim-status")?.textContent || "" };
  });
  // Blocked: from 0.6 m, thrust takes the ship to 1.4 m (the heap's face is 2.6 m out, minus the hull), then four times
  // as long again (3.2 m more at that pace, and it is still speeding up) does not take it past the heap's middle (3.4).
  await standBefore();
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(out, "4a-maze-heap-ahead.png") });
  await standBefore(0.6);
  await page.waitForTimeout(300);
  const t0 = Date.now();
  const releaseAtHeap = await holdForward();
  const reached = await alongAtLeast(1.4);
  const toHeap = Date.now() - t0;
  report.maze.flight = await flightState();
  await page.waitForTimeout(Math.max(3000, toHeap * 4));
  await releaseAtHeap();
  const blocked = await along();
  report.maze.blockedAt = Math.round(blocked * 100) / 100;
  report.maze.toHeapMs = toHeap;
  report.maze.inputDrops = await page.evaluate(() => window.__qaInputDrops);
  await page.screenshot({ path: resolve(out, "4b-maze-against-heap.png") });
  check("the heap blocks the passage: thrust takes the ship to it, not past it", reached && blocked < 3.4, { reached, at: report.maze.blockedAt, toHeapMs: toHeap, inputDrops: report.maze.inputDrops, flight: report.maze.flight });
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
  // The status line is sampled 300 ms after the notice: wait for that sample before reading it.
  await page.waitForFunction(() => window.__qaNotices.at(-1)?.lines.some((l) => l.startsWith("300: ")), null, { timeout: 5000 }).catch(() => {});
  report.maze.line = await page.evaluate(() => { const n = window.__qaNotices[window.__qaNotices.length - 1]; return (n && n.lines.find((l) => l.startsWith("300: ")) || "").slice(5); });
  const heapLeft = await page.evaluate((name) => !!window.BCMiniSimAPI.getRuntime().scene.getObjectByName(name), plug.name);
  await page.screenshot({ path: resolve(out, "5-maze-open.png") });
  check("two shots break the heap: the pilot is told, the heap is gone",
    report.maze.notices.join(" | ") === "ЗАВАЛ · ПОПАДАНИЕ 1/2 | ЗАВАЛ РАЗБИТ · ПРОХОД ОТКРЫТ" && !heapLeft && report.maze.line.startsWith("ЗАВАЛ РАЗБИТ"),
    { notices: report.maze.notices, line: report.maze.line, heapLeft });
  await standBefore(1.0);
  await page.waitForTimeout(300);
  const releaseThrough = await holdForward();
  const through = await alongAtLeast(4.6);
  // Read with the key still held: CI on 6034bf64 left the ship at 1.0 m for 180 s and the log did not say why.
  report.maze.flightThrough = await flightState();
  await releaseThrough();
  report.maze.throughAt = Math.round((await along()) * 100) / 100;
  check("the passage is open: thrust takes the ship into the next cell", through, { at: report.maze.throughAt, inputDrops: await page.evaluate(() => window.__qaInputDrops), before: report.maze.flight, flight: report.maze.flightThrough });
  check("no page errors", !report.errors.length, report.errors);
  report.status = "PASS";
} catch (e) {
  report.failure = String(e && e.message || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, failure: report.failure, target: report.target, inputDrops: report.maze && report.maze.inputDrops, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name) }, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
