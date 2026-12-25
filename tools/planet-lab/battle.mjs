#!/usr/bin/env node
// Planet Lab, faction battle (IDEA-035/036): the centre of the map [0, 0] — the fight watched from outside,
// the launch, a shot at ONI and its answer. Output: .qa-artifacts/planet-lab/battle/
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/battle.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/battle");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary",
  ".mp4": "video/mp4", ".webp": "image/webp",
};

const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ ...qaBrowser() });
const report = { pageErrors: [], consoleErrors: [], shots: [] };
const shot = async (page, name) => { await page.screenshot({ path: resolve(out, name + ".png") }); report.shots.push(name); };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push(m.text()); });
  await page.goto(`${base}?planet=battle&species=Human`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 }).catch((e) => { report.readyTimeout = String(e).slice(0, 80); });
  if (report.readyTimeout) throw new Error("not ready: " + JSON.stringify(report.pageErrors.concat(report.consoleErrors)).slice(0, 900));
  report.labError = await page.evaluate(() => window.__planetLab.error || null);
  const start = page.getByRole("button", { name: "Start" });
  if (await start.count()) await start.click().catch(() => {});
  await page.locator("[data-battle-watch]").waitFor({ timeout: 30000 });
  await page.waitForTimeout(9000); // models load, the fight gets going
  await shot(page, "01-watch");
  report.beforeLaunch = await page.evaluate(() => { const s = window.__BCM_BATTLE_QA__.game.state; return { kills: s.kills, standing: s.standing }; });
  await page.locator("[data-battle-launch]").click();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(3500);
  await page.keyboard.up("KeyW");
  await shot(page, "02-launch");
  // QA: the player right behind an ONI fighter, nose on it; fire until ONI answers.
  await page.evaluate(() => {
    const g = window.__BCM_BATTLE_QA__.game, s = g.state;
    const v = s.ships.find((x) => x.faction === "oni" && x.hp > 0);
    const p = v.body.position, f = v.body.forward;
    s.player.position = { x: p.x - f.x * 26, y: p.y - f.y * 26 + 3, z: p.z - f.z * 26 };
    s.player.forward = { ...f };
    s.player.velocity = { ...v.body.velocity };
    window.__battleVictim = v.id;
  });
  for (let i = 0; i < 40; i++) {
    const st = await page.evaluate(() => window.__BCM_BATTLE_QA__.game.state.standing.oni);
    if (st !== "neutral") break;
    await page.evaluate(() => {
      const s = window.__BCM_BATTLE_QA__.game.state, v = s.ships[window.__battleVictim];
      if (v.hp <= 0) return;
      const p = v.body.position, f = v.body.forward;
      s.player.position = { x: p.x - f.x * 26, y: p.y - f.y * 26 + 3, z: p.z - f.z * 26 };
      s.player.forward = { ...f };
      s.player.velocity = { ...v.body.velocity };
    });
    await page.keyboard.down("Space");
    await page.waitForTimeout(150);
    await page.keyboard.up("Space");
  }
  await shot(page, "03-shot-oni");
  await page.waitForTimeout(6000);
  await shot(page, "04-oni-answers");
  // A kill up close: the flash and the sparks, then the torn hull drifting (owner 29.11.2026, D-129: no burning).
  const killId = await page.evaluate(() => {
    const s = window.__BCM_BATTLE_QA__.game.state;
    const v = s.ships.find((x) => x.faction === "mud" && x.hp > 0);
    v.hp = 1;
    window.__kill = v.id;
    return v.id;
  });
  for (let i = 0; i < 30; i++) {
    const dead = await page.evaluate(() => {
      const s = window.__BCM_BATTLE_QA__.game.state, v = s.ships[window.__kill];
      if (v.hp <= 0) return true;
      const p = v.body.position, f = v.body.forward;
      s.player.position = { x: p.x - f.x * 24, y: p.y - f.y * 24 + 4, z: p.z - f.z * 24 };
      s.player.forward = { ...f };
      s.player.velocity = { ...v.body.velocity };
      return false;
    });
    if (dead) break;
    await page.keyboard.down("Space");
    await page.waitForTimeout(80);
    await page.keyboard.up("Space");
  }
  await page.waitForTimeout(120);
  await shot(page, "05-kill-flash");
  await page.waitForTimeout(4000);
  await page.evaluate(() => {
    const s = window.__BCM_BATTLE_QA__.game.state;
    const w = s.wrecks[s.wrecks.length - 1];
    if (!w) return;
    const side = { x: 1, y: 0.35, z: 0.6 }, l = Math.hypot(side.x, side.y, side.z);
    s.player.position = { x: w.at.x + side.x / l * 26, y: w.at.y + side.y / l * 26, z: w.at.z + side.z / l * 26 };
    const to = { x: w.at.x - s.player.position.x, y: w.at.y - s.player.position.y, z: w.at.z - s.player.position.z };
    const tl = Math.hypot(to.x, to.y, to.z);
    s.player.forward = { x: to.x / tl, y: to.y / tl, z: to.z / tl };
    s.player.up = { x: 0, y: 1, z: 0 };
    s.player.velocity = { ...w.vel };
  });
  await page.waitForTimeout(300);
  await shot(page, "06-wreck");
  // Memory guard (owner 29.11.2026): pretend memory is short and watch the oldest wrecks fade one by one.
  report.guardOnPage = await page.evaluate(() => Boolean(window.BCMMemoryGuard));
  report.memory = await page.evaluate(() => {
    const g = window.BCMMemoryGuard, s = window.__BCM_BATTLE_QA__.game.state;
    // Five more wrecks to have something over budget.
    for (const v of s.ships.filter((x) => x.hp > 0).slice(0, 5)) { v.hp = 1; window.__BCM_BATTLE_QA__.game.state.bolts.push({ at: { ...v.body.position }, vel: { x: 0, y: 0, z: 0 }, life: 0.2, from: v.faction === "mud" ? "oni" : "mud" }); }
    return { reading: g.reading(), pressure: g.pressure(), budgetBefore: s.wreckBudget };
  });
  await page.waitForTimeout(1500);
  report.memory.wrecksBefore = await page.evaluate(() => window.__BCM_BATTLE_QA__.game.state.wrecks.length);
  await page.evaluate(() => { window.BCMMemoryGuard.keep = () => 2; window.BCMMemoryGuard.pressure = () => 0.9; });
  await page.waitForTimeout(1800);
  report.memory.fadingSoon = await page.evaluate(() => window.__BCM_BATTLE_QA__.game.state.wrecks.filter((w) => w.fade != null).length);
  await shot(page, "07-memory-fade");
  await page.waitForTimeout(9000);
  report.memory.after = await page.evaluate(() => { const s = window.__BCM_BATTLE_QA__.game.state; return { wrecks: s.wrecks.length, staying: s.wrecks.filter((w) => w.fade == null).length, budget: s.wreckBudget }; });
  // Salvage (owner 29.11.2026: "ещё вариант разбирать их"): keep pace with the newest wreck, hold G.
  await page.evaluate(() => { window.BCMMemoryGuard.keep = (n) => n; window.BCMMemoryGuard.pressure = () => 0; });
  report.salvageBefore = await page.evaluate(() => ({ ...window.__BCM_BATTLE_QA__.game.state.salvage, wrecks: window.__BCM_BATTLE_QA__.game.state.wrecks.length }));
  const keepBy = () => page.evaluate(() => {
    const s = window.__BCM_BATTLE_QA__.game.state;
    const w = s.wrecks.filter((x) => x.fade == null).slice(-1)[0];
    if (!w) return false;
    s.player.position = { x: w.at.x + 12, y: w.at.y + 4, z: w.at.z + 12 };
    const to = { x: -12, y: -4, z: -12 }, l = Math.hypot(to.x, to.y, to.z);
    s.player.forward = { x: to.x / l, y: to.y / l, z: to.z / l };
    s.player.up = { x: 0, y: 1, z: 0 };
    s.player.velocity = { ...w.vel };
    return true;
  });
  await page.keyboard.down("KeyG");
  for (let i = 0; i < 14; i++) { await keepBy(); await page.waitForTimeout(120); if (i === 8) await shot(page, "08-salvage"); }
  for (let i = 0; i < 20; i++) { await keepBy(); await page.waitForTimeout(150); }
  await page.keyboard.up("KeyG");
  report.salvageAfter = await page.evaluate(() => ({ ...window.__BCM_BATTLE_QA__.game.state.salvage, wrecks: window.__BCM_BATTLE_QA__.game.state.wrecks.length }));
  // The Titan (megalophobia): look at it from the edge of the battle.
  await page.evaluate(() => {
    const s = window.__BCM_BATTLE_QA__.game.state;
    s.player.position = { x: 0, y: 120, z: 380 };
    const t = { x: 900, y: 650, z: -2700 };
    const to = { x: t.x - 0, y: t.y - 120, z: t.z - 380 }, l = Math.hypot(to.x, to.y, to.z);
    s.player.forward = { x: to.x / l, y: to.y / l, z: to.z / l };
    s.player.up = { x: 0, y: 1, z: 0 };
    s.player.velocity = { x: 0, y: 0, z: 0 };
  });
  await page.waitForTimeout(2500);
  await shot(page, "09-titan");
  // Damage you can see (owner 29.11.2026): three hits in the tail of an Ustur fighter, then a look at it from the side.
  await page.evaluate(() => { const s = window.__BCM_BATTLE_QA__.game.state; const v = s.ships.find((x) => x.faction === "ustur" && x.hp > 0); v.hp = 4; window.__dentId = v.id; });
  for (let i = 0; i < 40; i++) {
    const n = await page.evaluate(() => {
      const s = window.__BCM_BATTLE_QA__.game.state, v = s.ships[window.__dentId];
      if (v.hp <= 1) return 99;
      const p = v.body.position, f = v.body.forward;
      s.player.position = { x: p.x - f.x * 14, y: p.y - f.y * 14, z: p.z - f.z * 14 };
      s.player.forward = { ...f }; s.player.up = { ...v.body.up };
      s.player.velocity = { ...v.body.velocity };
      return v.impacts.length;
    });
    if (n >= 3) break;
    await page.keyboard.down("Space"); await page.waitForTimeout(90); await page.keyboard.up("Space");
  }
  await page.evaluate(() => {
    const s = window.__BCM_BATTLE_QA__.game.state, v = s.ships[window.__dentId];
    const p = v.body.position, f = v.body.forward, u = v.body.up;
    const r = { x: f.y * u.z - f.z * u.y, y: f.z * u.x - f.x * u.z, z: f.x * u.y - f.y * u.x };
    // Beside and a little behind it, looking at it.
    const eye = { x: p.x + r.x * 16 - f.x * 10 + u.x * 4, y: p.y + r.y * 16 - f.y * 10 + u.y * 4, z: p.z + r.z * 16 - f.z * 10 + u.z * 4 };
    s.player.position = eye;
    const to = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }, l = Math.hypot(to.x, to.y, to.z);
    s.player.forward = { x: to.x / l, y: to.y / l, z: to.z / l };
    s.player.velocity = { ...v.body.velocity };
    window.__dentHits = v.impacts.length;
  });
  await page.waitForTimeout(400);
  await shot(page, "10-dented-fighter");
  report.dentHits = await page.evaluate(() => window.__dentHits);
  report.wrecks = await page.evaluate(() => window.__BCM_BATTLE_QA__.game.state.wrecks.map((w) => ({ model: w.model, age: +w.age.toFixed(1) })));
  report.killed = killId;
  report.after = await page.evaluate(() => { const s = window.__BCM_BATTLE_QA__.game.state; return { hp: s.hp, hpMax: s.hpMax, kills: s.kills, standing: s.standing, debt: s.debt }; });
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
