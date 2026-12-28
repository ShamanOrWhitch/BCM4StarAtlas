#!/usr/bin/env node
// Planet Lab, SupaFlex tester (owner 08.12.2026: «пусть он и тестеры попробуют пройти supaflex»): the critic's medium
// player (tools/supaflex/critic.mjs) plays the real tower hack in the browser by real keys — arrows, Space for a
// diskette, R for the room again — at the game's own pace (no key held: the board ticks on, as for a person who thinks).
// Reads the board after each real keyboard input; never replays a stored solution. Stops at the time limit, capture, or exhausted attempts. Output: .qa-artifacts/planet-lab/supaflex-bot/ (report.json, a shot per room reached, catches)
// (needs a fresh `npm run build:wordpress` in mini-sim/first-planet)
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/supaflex-bot.mjs [--minutes 10] [--profile medium]
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import {readLiveRoom,installMoveObserver,pressObserved} from "./supaflex-live-input.mjs";
import { PROFILES, choose, rng, features, stalledPlate, browserProgress } from "../supaflex/critic.mjs";

const arg = (name, dflt) => { const i = process.argv.indexOf("--" + name); return i >= 0 ? process.argv[i + 1] : dflt; };
const minutes = Number(arg("minutes", 10));
const prof = { ...PROFILES[arg("profile", "medium")], hesitate: 0 }; // the real clock gives the hesitations
/** A move every pace ms (a person at about four moves a second); the board ticks on its own between them. */
const pace = Number(arg("pace", 250));
const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const { chromium } = createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const worldSeed=Number(arg("world-seed",1));
const strict=process.argv.includes("--strict");
assert.ok(Number.isInteger(worldSeed)&&worldSeed>0&&worldSeed<=1000000,"world-seed must be a positive integer");
const out = resolve(root, ".qa-artifacts/planet-lab/supaflex-bot-"+worldSeed);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const KEY = { U: "ArrowUp", D: "ArrowDown", L: "ArrowLeft", R: "ArrowRight", B: "Space" };
const browser = await chromium.launch({ ...qaBrowser() });
const report = { profile: prof.name, minutes, worldSeed, paceMs:pace, input:"real keyboard and visible buttons", noPeek:true, pageErrors: [], rooms: [], captured: false, inputEvents:0, replans:0, elapsedMs:0, completed:[] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  // Explicit planet seed; never freeze the browser clock.
  await page.goto(`${base}?planet=orbis&species=Human&planetSeed=${worldSeed}`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 });
  await page.waitForFunction(()=>!!window.__BCM_ORBIS_QA__?.game,{},{timeout:30000});
  const start = page.getByRole("button", { name: "Start" });
  if (await start.count()) await start.click().catch(() => {});
  await page.locator("[data-orbis-briefing]").waitFor({ timeout: 30000 });
  await page.locator('[data-orbis-ship="lancer"]').click();
  await page.waitForTimeout(800);
  // Low by tower 0, as tools/planet-lab/supaflex.mjs does; X (the pad's B) starts the hack.
  await page.evaluate(() => {
    const g = window.__BCM_ORBIS_QA__.game, s = g.state, t = s.towers[0];
    const l = Math.hypot(t.at.x, t.at.y, t.at.z), n = { x: t.at.x / l, y: t.at.y / l, z: t.at.z / l };
    const d = { x: n.x + 16.8 / l, y: n.y, z: n.z }, dl = Math.hypot(d.x, d.y, d.z);
    s.ship.hold = 3;
    s.ship.position = s.ground({ x: d.x / dl, y: d.y / dl, z: d.z / dl }, 3);
    s.ship.velocity = { x: 0, y: 0, z: 0 };
  });
  await page.waitForTimeout(800);
  await page.locator("[data-supaflex-start]").click({timeout:10000});
  await page.waitForFunction(() => !!window.__BCM_ORBIS_QA__.game.state.hack, null, { timeout: 10000 });
  report.seed = await page.evaluate(() => window.__BCM_ORBIS_QA__.game.state.hack.seed);
  assert.equal(report.seed,((worldSeed*2654435761)^40503)>>>0,"actual board seed must match fixture");
  // The ball's room as a one-room board (only that room lives on the big board): its gate is the exit, its chips the
  // need. The bot thinks on it as a person looks at the room, fast enough to keep the game's pace.
  await page.evaluate(installMoveObserver);
  const read = () => page.evaluate(readLiveRoom);
  const press = async (d, snapshot) => {
    const key=d==="W"?null:KEY[d];assert.ok(d==="W"||key);
    if (!await pressObserved(page,key,snapshot,d)) { report.replans++; await wait(Math.min(pace,60)); return false; }
    if (key) { report.inputEvents++; await wait(60); }
    return true;
  };
  const rand = rng(report.seed >>> 0 || 1);
  const t0 = Date.now();
  let room = null, mem = null, best = -Infinity, since = 0;
  const progress = browserProgress;
  const enter = async (k, b) => {
    room = { k, tries: 1, catches: { rock: 0, mob: 0, blast: 0 }, stuck: 0, moves: 0, t0: Date.now() };
    report.rooms.push(room);
    mem = { visits: new Map(), fragile: features(b).fragile };
    best = progress(b); since = 0;
    await page.screenshot({ path: resolve(out, `room-${String(room.k).padStart(2, "0")}.png`) });
  };
  const again = async () => { await page.locator("[data-supaflex-restart-room]").click(); report.inputEvents++; await wait(200); room.tries += 1; mem.visits = new Map(); best=-Infinity;since = 0; };
  const recordStall = (b, reason) => {
    mem.defer = stalledPlate(b);
    (room.stalls ??= []).push({
      try:room.tries, reason, ...features(b), defer:mem.defer, player:b.player,
      // Only the same cropped, visible board used by choose. No level data.
      board:b.sides.map(side=>side.cells.map(row=>row.join("")))
    });
  };
  while (Date.now() - t0 < minutes * 60000) {
    const tMove = Date.now();
    const v = await read();
    if (!v) { report.captured = await page.evaluate(() => !!window.__BCM_ORBIS_QA__.game.state.towers[0].captured); if(report.captured&&room)report.completed.push(room.k);break; }
    if(v.wavePending){await page.locator("[data-supaflex-wave-continue]").click();report.inputEvents++;continue;}
    if(v.wavePaused){await page.locator("[data-supaflex-wave-pause]").click();report.inputEvents++;continue;}
    const b = v.board;
    b.falling = new Set(b.falling);
    if (!room || room.k !== v.k) { if (room) {assert.equal(v.k,room.k+1,"only sequential actual room wins count");room.seconds = Math.round((Date.now() - room.t0) / 1000);report.completed.push(room.k);} await enter(v.k, b); }
    const stuck=page.locator("[data-supaflex-stuck]");
    if(await stuck.count()&&await stuck.isVisible()&&(await stuck.innerText()).includes("Тупик:")){
      recordStall(b,"monitor");
      room.stuck++;if(room.tries>=prof.tries){report.stopReason="proved deadlock, exhausted attempts";break;}await again();continue;
    }
    if (b.state === "crushed") {
      room.catches[b.cause] += 1;
      if (room.catches.rock + room.catches.mob + room.catches.blast <= 2) await page.screenshot({ path: resolve(out, `room-${String(room.k).padStart(2, "0")}-caught-${room.tries}.png`) });
      if (room.tries >= prof.tries) { report.stopReason="caught, exhausted attempts";break; } else await again();
      continue;
    }
    const pr = progress(b);
    if (pr > best) { best = pr; since = 0; mem.visits.clear(); } else if (since > 60) {
      recordStall(b,"no-progress");
      room.stuck += 1;
      if (room.tries >= prof.tries || room.stuck >= 3) { report.stopReason="stuck, exhausted attempts";break; } else await again();
      continue;
    }
    const c = choose(b, prof, mem, rand);
    const thinkMs=Date.now()-tMove;
    if (!await press(c.dir, v)) continue;
    room.moves += 1; since++;
    const k = b.player.side + ":" + b.player.x + ":" + b.player.y;
    mem.visits.set(k, (mem.visits.get(k) || 0) + 1);
    room.thinkMs = (room.thinkMs || 0) + thinkMs;
    const left = pace - (Date.now() - tMove);
    if (left > 0) await wait(left);
  }
  report.elapsedMs=Date.now()-t0;
  if (room && room.seconds == null) room.seconds = Math.round((Date.now() - room.t0) / 1000);
  await page.screenshot({ path: resolve(out, "end.png") });
} catch (e) {
  report.failure = String(e && e.message || e).split("\n")[0];
} finally {
  await browser.close().catch(() => {});
  server.close();
}
const own = [...new Set(report.completed)];
report.summary = {
  roomsReached: report.rooms.length,
  ownWins: own.length,
  peeked: [],
  catches: report.rooms.reduce((a, r) => a + r.catches.rock + r.catches.mob + r.catches.blast, 0),
};
report.status = !report.failure && report.pageErrors.length === 0 && (!strict || (own.length>=15 && report.inputEvents>0 && report.noPeek)) ? "PASS" : "FAIL";
await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 1) + "\n");
const {auditReport}=await import("../../scripts/minisim-bot-findings.mjs");
auditReport("browser-bot",report,resolve(out,"findings.json"));
console.log(JSON.stringify({ status: report.status, captured: report.captured, seed: report.seed, ...report.summary, failure: report.failure, pageErrors: report.pageErrors }, null, 1));
if (report.status !== "PASS" || (strict && (report.summary.ownWins<15 || report.inputEvents<1 || !report.noPeek))) process.exitCode = 1;
console.log("[SUPAFLEX-LIVE]",JSON.stringify({worldSeed,boardSeed:report.seed,ownWins:report.summary.ownWins,elapsedMs:report.elapsedMs,inputEvents:report.inputEvents,stopReason:report.stopReason,errors:report.pageErrors}));
