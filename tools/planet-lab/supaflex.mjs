#!/usr/bin/env node
// Planet Lab, SupaFlex (owner 03.12.2026): the terminal hack of an Orbis tower. Stand by a pirate tower, the prompt shows,
// H starts the hack; the ball moves by the real keys on board 1; each board is shot; the rest are played by their
// solutions (supaflex/levels.ts) through the game; the tower is captured (blue crown) and spills loot.
// Output: .qa-artifacts/planet-lab/supaflex/   (needs a fresh `npm run build:wordpress` in mini-sim/first-planet)
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/supaflex.mjs
import { qaBrowser } from "../qa-browser.mjs";
import "../../scripts/lib/first-planet-sim.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const { levelFor, TOWER_LEVELS } = await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");
const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/supaflex");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const report = { pageErrors: [], consoleErrors: [], checks: {} };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push(m.text()); });
  // The music: which tracks play (the SupaFlex track while the hack lasts, the planet's before and after).
  await page.addInitScript(() => {
    window.__music = [];
    const tracks = new Set();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { tracks.add(this); return play.call(this); };
    window.__playing = () => [...tracks].filter((a) => !a.paused).map((a) => decodeURIComponent(a.src.split("/").pop()));
    window.addEventListener("bcm:supaflex-music", (e) => window.__music.push(e.detail));
  });
  await page.goto(`${base}?planet=orbis&species=Human&planetAudio=/mini-sim/first-planet/audio/FP.mp3&supaflexAudio=/mini-sim/assets/supaflex.mp3`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 });
  const start = page.getByRole("button", { name: "Start" });
  if (await start.count()) await start.click().catch(() => {});
  await page.locator("[data-orbis-briefing]").waitFor({ timeout: 30000 });
  await page.locator('[data-orbis-ship="lancer"]').click();
  await page.waitForTimeout(800);
  // Low by tower 0.
  await page.evaluate(() => {
    const g = window.__BCM_ORBIS_QA__.game, s = g.state, t = s.towers[0];
    const l = Math.hypot(t.at.x, t.at.y, t.at.z), n = { x: t.at.x / l, y: t.at.y / l, z: t.at.z / l };
    const d = { x: n.x + 16.8 / l, y: n.y, z: n.z }, dl = Math.hypot(d.x, d.y, d.z);
    s.ship.hold = 3;
    s.ship.position = s.ground({ x: d.x / dl, y: d.y / dl, z: d.z / dl }, 3);
    s.ship.velocity = { x: 0, y: 0, z: 0 };
  });
  await page.waitForTimeout(800);
  report.checks.prompt = await page.locator("[data-supaflex-prompt]").count() > 0;
  await page.screenshot({ path: resolve(out, "01-by-tower.png") });
  // KeyX: what the pad's B gives in the island scheme (crew-core).
  await page.keyboard.press("KeyX");
  await page.waitForTimeout(600);
  report.checks.hackStarted = await page.evaluate(() => !!window.__BCM_ORBIS_QA__.game.state.hack);
  await page.waitForTimeout(1500);
  report.musicInHack = await page.evaluate(() => window.__playing());
  report.checks.hackMusic = report.musicInHack.includes("supaflex.mp3") && !report.musicInHack.includes("FP.mp3");
  // Board 1: a few real key presses.
  const seed = await page.evaluate(() => window.__BCM_ORBIS_QA__.game.state.hack.seed);
  const sol0 = levelFor(seed, 0).solution;
  const keyOf = { U: "ArrowUp", D: "ArrowDown", L: "ArrowLeft", R: "ArrowRight" };
  const p0 = await page.evaluate(() => ({ ...window.__BCM_ORBIS_QA__.game.state.hack.board.player }));
  for (const d of sol0.slice(0, 3)) { if (d === "W") { await page.waitForTimeout(200); continue; } await page.keyboard.down(keyOf[d]); await page.waitForTimeout(90); await page.keyboard.up(keyOf[d]); await page.waitForTimeout(220); }
  const p1 = await page.evaluate(() => ({ ...window.__BCM_ORBIS_QA__.game.state.hack.board.player }));
  report.checks.keysMoveTheBall = p0.x !== p1.x || p0.y !== p1.y;
  // The jaw chews as the ball rolls: a shot in the middle of a step (owner 04.12.2026: "движение нижней челюсти, типа жуёт").
  { const d = sol0.find((x) => x !== "W"); await page.keyboard.down(keyOf[d]); await page.waitForTimeout(70); await page.screenshot({ path: resolve(out, "02a-chew.png") }); await page.keyboard.up(keyOf[d]); await page.waitForTimeout(250); }
  await page.screenshot({ path: resolve(out, "02-board-1.png") });
  report.hud1 = await page.locator("[data-supaflex-hud]").innerText().catch(() => "");
  // The rest by the solutions, each board shot as it opens.
  for (let stage = 0; stage < TOWER_LEVELS; stage += 1) {
    const st = await page.evaluate(() => { const h = window.__BCM_ORBIS_QA__.game.state.hack; return h ? { stage: h.stage, id: h.id } : null; });
    if (!st) break;
    if (st.stage !== stage) continue;
    if (stage > 0) { await page.waitForTimeout(500); await page.screenshot({ path: resolve(out, `0${stage + 2}-board-${stage + 1}.png`) }); }
    // Restart the board, then play its whole solution (the keys above already moved board 1).
    await page.evaluate(({ seed, stage }) => {
      const g = window.__BCM_ORBIS_QA__.game;
      g.hackRestart();
      return seed + stage;
    }, { seed, stage });
    // A big board (25 rooms): room by room; on board 1 a look in room 7, the camera on the ball, won rooms dimmed.
    const lv = levelFor(seed, stage);
    const rooms = lv.rooms ? lv.rooms.solutions : [lv.solution];
    const roomHas = (k, ch) => {
      if (!lv.rooms) return false;
      const g = lv.rooms.order[k], x0 = (g % lv.rooms.cols) * lv.rooms.rw, y0 = Math.floor(g / lv.rooms.cols) * lv.rooms.rh;
      return lv.sides.some((rows) => rows && rows.slice(y0, y0 + lv.rooms.rh).some((r) => r.slice(x0, x0 + lv.rooms.rw).includes(ch)));
    };
    let shotDisk = false, shotPill = false;
    for (let k = 0; k < rooms.length; k += 1) {
      // Buff rooms (0.16.94): the diskette left and its blast, the pill's power, each shot once.
      if (!shotDisk && roomHas(k, "f")) {
        shotDisk = true;
        // One step after leaving it: the ball stepping clear, the diskette blinking (the page ticks on in real time).
        const cut = Math.min(rooms[k].length - 1, rooms[k].indexOf("B") + 1);
        report.diskette = await page.evaluate((moves) => { const g = window.__BCM_ORBIS_QA__.game; g.hackRestart(); for (const d of moves) g.hackMove(d); const b = g.state.hack.board; return { room: b.rooms.at + 1, bombs: b.bombs.length, disks: b.disks }; }, rooms[k].slice(0, cut + 1));
        await page.screenshot({ path: resolve(out, "02d-diskette.png") });
        await page.waitForTimeout(220);
        await page.screenshot({ path: resolve(out, "02e-blast.png") });
        report.checks.disketteLeft = report.diskette.bombs === 1;
      }
      if (!shotPill && roomHas(k, "p")) {
        shotPill = true;
        report.pill = await page.evaluate((moves) => { const g = window.__BCM_ORBIS_QA__.game; g.hackRestart(); for (const d of moves) { g.hackMove(d); if (g.state.hack.board.power > 0) break; } const b = g.state.hack.board; return { room: b.rooms.at + 1, power: b.power }; }, rooms[k]);
        await page.screenshot({ path: resolve(out, "02f-pill.png") });
        report.hudBuffs = await page.locator("[data-supaflex-buffs]").innerText().catch(() => "");
        report.checks.pillPower = report.pill.power > 0;
      }
      // Back to the room as it was entered (the page ticks gravity in real time between our calls), then its solution.
      await page.evaluate((moves) => { const g = window.__BCM_ORBIS_QA__.game; g.hackRestart(); for (const d of moves) g.hackMove(d); }, rooms[k]);
      if (stage === 0 && k === 5) {
        await page.waitForTimeout(900);
        report.room7 = await page.evaluate(() => { const b = window.__BCM_ORBIS_QA__.game.state.hack.board; return { at: b.rooms && b.rooms.at, w: b.w, h: b.h }; });
        report.checks.bigBoard = report.room7.at === 6 && report.room7.w * report.room7.h >= 25 * 91;
        report.hudRoom = await page.locator("[data-supaflex-room]").innerText().catch(() => "");
        await page.screenshot({ path: resolve(out, "02b-room-7.png") });
        // The reset button: the level from its very start, then the first six rooms again.
        await page.locator("[data-supaflex-reset-board]").click();
        await page.waitForTimeout(300);
        report.checks.resetButton = await page.evaluate(() => { const b = window.__BCM_ORBIS_QA__.game.state.hack.board; return b.rooms.at === 0 && b.cores === 0; });
        await page.screenshot({ path: resolve(out, "02c-reset.png") });
        for (let j = 0; j <= 5; j += 1) await page.evaluate((moves) => { const g = window.__BCM_ORBIS_QA__.game; g.hackRestart(); for (const d of moves) g.hackMove(d); }, rooms[j]);
      }
    }
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => { const s = window.__BCM_ORBIS_QA__.game.state; return { hack: !!s.hack, captured: !!s.towers[0].captured, drops: s.drops.length, note: s.note }; });
  report.after = after;
  report.checks.captured = !after.hack && after.captured && after.drops >= 6;
  report.musicAfter = await page.evaluate(() => window.__playing());
  report.checks.planetMusicBack = !report.musicAfter.includes("supaflex.mp3") && report.musicAfter.includes("FP.mp3");
  // Look at the captured tower.
  await page.screenshot({ path: resolve(out, "05-captured.png") });
  report.status = Object.values(report.checks).every(Boolean) && !report.pageErrors.length ? "PASS" : "FAIL";
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 1));
if (report.status !== "PASS") process.exitCode = 1;
