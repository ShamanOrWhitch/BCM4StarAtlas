#!/usr/bin/env node
// BUG-118 in the real games: the pilot is put beside the edge of a real slab, a real key is held, and the frames of
// the pull-up are taken from the game's own canvas. Look at .qa-artifacts/mantle-game/<game>.png.
// MANTLE_CREW=0 plays as a guest without a Crew.
//   MANTLE_GAME=tower|ring BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/mantle-game-probe.mjs node scripts/minisim-standalone-qa.mjs --transitions-only
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1], game = process.env.MANTLE_GAME === "ring" ? "ring" : "tower";
const out = resolve(root, ".qa-artifacts/mantle-game");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const report = { game, errors: [], frames: 0, climbed: false };
// The probe only reads the game's own objects: one line is added to the served script, not to the file.
const hooks = {
  tower: ["mini-sim/tower/assets/js/tower.js", "      const adapter = controls[index];\n", "window.__mantle={p,slabs:()=>towerLedgePlatforms(p),safe:towerLedgeSafe,tower,meshes:platformMeshes,r:playerWallRadius,canvas:renderer.domElement};"],
  ring: ["mini-sim/assets/js/ring-platformer.js", "            const valid = h => !!support(h)", "window.__mantle={p:player,platforms:worldState.platforms,path,clear,body,canvas:renderer.domElement};"]
};
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  const crew = process.env.MANTLE_CREW === "0" ? null : { id: "qa", name: "Moon Naima", species: "Human", sex: "Female", image: "https://cdn.staratlas.com/crew/v1/63545_full.jpeg" };
  await page.addInitScript((c) => { localStorage.setItem("bcm-mini-sim-safe-mode", "1"); window.__qaCrew = c; }, crew);
  const [file, anchor, line] = hooks[game];
  await page.route("**/" + file.split("/").pop() + "*", async (route) => {
    const source = (await readFile(resolve(root, file), "utf8")).replace(/\r\n/g, "\n");
    if (source.split(anchor).length < 2) throw new Error("hook not found in " + file);
    await route.fulfill({ contentType: "text/javascript; charset=utf-8", body: source.replace(anchor, () => game === "tower" ? anchor + line + "\n" : line + "\n" + anchor) });
  });
  await page.goto(url + "?bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  if (game === "tower") {
    await page.waitForFunction(() => typeof window.BCMTowerAPI?.enter === "function", null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { if (window.__qaCrew) window.BCMMiniCrewSelection = { ...window.BCMMiniCrewSelection, players: [window.__qaCrew] }; window.BCMTowerAPI.enter(); });
    // The landing film is not under test: on a busy computer it runs for most of a minute.
    await page.waitForFunction(() => {
      for (const v of document.querySelectorAll(".bcm-tower video")) if (v.duration > 1 && v.currentTime < v.duration - .3) v.currentTime = v.duration - .1;
      // With a chosen Crew Tower starts by itself, a guest is asked for the mode first.
      return document.querySelector('.bcm-tower [data-tower-mode="single"]')?.offsetParent || window.__mantle && (window.__qaCrew ? [...document.querySelectorAll(".bcm-tower video")].every((v) => !v.offsetParent) : false);
    }, null, { timeout: 45000, polling: 500 });
    const single = page.locator('.bcm-tower [data-tower-mode="single"]');
    if (await single.isVisible()) await single.click();
  } else {
    await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
    await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 40000 });
    await page.waitForTimeout(1000);
    await page.keyboard.press("V");
    await openWarpNeighbours(page);
    const cells = page.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected");
    const labels = await cells.evaluateAll((list) => list.map((el) => el.textContent));
    await cells.nth(Math.max(0, labels.findIndex((t) => !/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(t)))).click();
    await page.locator("[data-warp-start]").click();
    await page.locator("[data-tube-abort]").waitFor({ state: "visible", timeout: 60000 });
    await page.waitForTimeout(3000);
    await page.evaluate(() => { if (window.__qaCrew) window.BCMMiniCrewSelection = { ...window.BCMMiniCrewSelection, players: [window.__qaCrew] }; });
    await page.waitForFunction(() => !!window.BCMDeepSpaceWarpQAApproachRing?.(), null, { timeout: 30000 });
    await page.locator("#bcm-ring-platformer [data-ring-single]").click({ timeout: 60000 });
    await page.waitForTimeout(5000);
  }
  await page.waitForTimeout(4000);
  let placed = null;
  for (let n = 0; n < 24 && !placed; n++) {
    if (game === "ring") {
      const cell = await page.evaluate((k) => window.__BCM_RING_BOSS_QA__.enterCell(k), n);
      if (!cell || cell.astral) continue;
      await page.waitForTimeout(700);
    }
    placed = await page.evaluate((kind) => {
      const m = window.__mantle, core = window.BCMCrewCore;
      if (!m) return null;
      const p = m.p;
      if (kind === "tower") {
        const slab = m.slabs().filter((s) => m.safe(s.cell) && s.cell.surface === "platform");
        const all = [...m.tower.cells.values()].filter((c) => c.surface === "platform" && !c.object && m.safe(c) && !m.tower.cells.get(c.level + ":" + (c.sector - 1 + m.tower.sectors) % m.tower.sectors));
        const mesh = all.map((c) => m.meshes.find((q) => q.userData.cell === c)).find(Boolean);
        if (!mesh) return { none: slab.length, cells: all.length };
        const a = Math.atan2(mesh.position.x, mesh.position.z);
        Object.assign(p, { angle: a, y: mesh.position.y + .72, vy: 0 });
        const own = m.slabs().find((s) => s.cell === mesh.userData.cell);
        if (!own) return null;
        const d = core.crewBodyDimensions(2.15 / 1.8);
        p.angle = own.minX / m.r - .42 * d.scale / m.r; p.y = own.y - d.hangDrop + .25; p.vy = -1; p.grounded = false;
        return { key: "KeyD", y: p.y };
      }
      const d = m.body;
      for (const s of m.platforms) for (const dir of [1, -1]) {
        if (!s.cellPanel || s.gone || s.y < d.hangDrop + .3) continue;
        const edge = dir > 0 ? s.minX : s.maxX, x = edge - dir * .45 * d.scale, y = s.y - d.hangDrop + .1;
        const found = m.path.ledgeAt(x + dir * .5 * d.scale, y, dir, d.scale);
        if (!found || !m.clear(x, y) || !m.clear(edge + dir * d.standOffset, s.y)) continue;
        Object.assign(p, { worldX: x, worldY: y, vx: 0, vy: -.5, grounded: false, facing: dir, supportPlatform: null, ledgeRegrab: 0 });
        return { key: dir > 0 ? "KeyD" : "KeyA", y };
      }
      return null;
    }, game);
    if (game === "tower" && !placed?.key) { report.placed = placed; break; }
  }
  report.placed = placed;
  if (!placed?.key) throw new Error("no free edge found");
  await page.keyboard.down(placed.key);
  report.shots = await page.evaluate(async () => {
    const m = window.__mantle, sheet = document.createElement("canvas"), W = 300, H = 300;
    sheet.width = W * 4; sheet.height = H * 2;
    const ctx = sheet.getContext("2d"), seen = [], marks = [-1, .1, .3, .5, .7, .85, 2, 3];
    const from = performance.now();
    let hung = false, n = 0;
    await new Promise((done) => {
      const look = () => {
        const h = m.p.hang, t = h ? (h.pulling ? h.progress : 0) : hung ? 2 : -9;
        hung = hung || !!h;
        if (n < 8 && t >= (n === 0 ? 0 : marks[n]) || (n === 7 && t === 2 && performance.now() - from > 4000)) {
          const c = m.canvas, s = Math.min(c.width, c.height) * .62;
          ctx.drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, (n % 4) * W, Math.floor(n / 4) * H, W, H);
          seen.push(+t.toFixed(2)); n++;
        }
        if (n >= 8 || performance.now() - from > 16000) return done();
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    window.__sheet = sheet.toDataURL("image/png");
    return { seen, hung, grounded: m.p.grounded };
  });
  await page.keyboard.up(placed.key);
  report.climbed = report.shots.hung && report.shots.seen.includes(2);
  await writeFile(resolve(out, game + ".png"), Buffer.from((await page.evaluate(() => window.__sheet)).split(",")[1], "base64"));
  await page.screenshot({ path: resolve(out, game + "-end.png") });
} catch (error) {
  report.failure = String(error?.message || error).slice(0, 600);
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: resolve(out, game + "-failed.png") }).catch(() => {});
}
finally { await browser.close(); }
await writeFile(resolve(out, game + ".json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
if (!report.climbed || report.errors.length) process.exitCode = 1;
