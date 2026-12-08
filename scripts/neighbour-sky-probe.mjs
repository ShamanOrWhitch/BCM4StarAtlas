#!/usr/bin/env node
// Probe (BUG-055, owner 30.11.2026: "есть визуальные баги в соседних системах"). His frames: flat textured plates, a
// glittering panel and a row of ships hanging in open space, far from ONI CSS. They are ONI CSS's own home — the start
// rooms and their doors, the station's outer shell, the video panels and the parked-ship yard — which stand around the
// scene origin, where every Warp arrival puts the ship. The probe notes that home at ONI CSS (everything drawn near the
// ship but the ship, the stars and the sky), arrives through the Warp's own arrival in the sectors around ONI CSS and
// far away, and checks none of it is drawn there; back at ONI CSS the home is there again.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/neighbour-sky-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/neighbour-sky");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], sectors: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));

// In the page: the things of the home, as scene roots and the children of the world group, that draw a mesh.
await page.addInitScript(() => {
  window.__homeProbe = {
    // Roots (and world children) that belong to the flight itself or to the sky, not to the ONI CSS place.
    keep(n) {
      const rt = window.BCMiniSimAPI.getRuntime();
      if (n === rt.ship || n.isLight || n.isPoints) return true;
      // The Warp rock grid (bcm-warp-sector-window) is the flight's own: since #248 it is warmed at ONI CSS before
      // departure and then draws each sector's own rocks, so it is not part of the home.
      return /^(flight-hull|deep-space-starfield|sector-|bcm-procedural-asteroid-maze|warp-|bcm-warp-sector-window|space-satellite|onicss-companion-sphere)/.test(n.name || "");
    },
    drawn(n) {
      for (let p = n; p; p = p.parent) if (!p.visible) return false;
      let any = false;
      n.traverse((x) => { if (any || !(x.isMesh || x.isSprite)) return; for (let p = x; p && p !== n; p = p.parent) if (!p.visible) return; any = true; });
      return any;
    },
    roots() {
      const rt = window.BCMiniSimAPI.getRuntime();
      let world = null;
      rt.scene.traverse((n) => { if (n.name === "starbase-exterior-skeleton") world = n.parent; });
      const list = rt.scene.children.filter((n) => n !== world);
      if (world) list.push(...world.children);
      return list.filter((n) => !this.keep(n));
    },
    label(n) {
      const names = [];
      n.traverse((x) => { if (x.name && names.length < 2) names.push(x.name); });
      return names.join("/") || (n.parent && n.parent.name) || n.type;
    },
    // At ONI CSS: remember every home thing drawn now (the parked yard keeps loading: it is counted by name too).
    note() { this.home = new Set(this.roots().filter((n) => this.drawn(n)).map((n) => n.uuid)); return this.home.size; },
    isHome(n) { return this.home.has(n.uuid) || /^(docked-|space-video-zone-|room\d|live-wall-video|interior-video-panel)/.test(n.name || ""); },
    shown() { return this.roots().filter((n) => this.isHome(n) && this.drawn(n)).map((n) => this.label(n)); },
  };
});

const arrive = async (x, y) => {
  await page.evaluate((s) => window.BCMDeepSpaceWarpForceArrival({ x: s.x, y: s.y, name: "probe " + s.x + "," + s.y }), { x, y });
  // Frames, not the clock: wait for the arrival to settle and the parked yard to finish loading.
  await page.waitForTimeout(6000);
};
const look = (yaw) => page.evaluate((y) => {
  window.BCMiniSimAPI.getRuntime().ship.quaternion.setFromAxisAngle(new window.THREE.Vector3(0, 1, 0), y);
}, yaw);
const shoot = async (tag) => {
  for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) {
    await look(yaw);
    await page.waitForTimeout(600);
    await page.screenshot({ path: resolve(out, `${tag}-${i}.png`) });
  }
};

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival, null, { timeout: 40000 });
  // Leave at once, as a player may: the parked yard is still loading one ship after another (CI 6d4a69ab caught
  // two ships that loaded after the arrival). Each sector is watched for a while, not looked at once.
  await page.waitForTimeout(2000);
  const yardCount = () => page.evaluate(() => window.BCMiniSimAPI.getRuntime().scene.children.filter((c) => /^docked-/.test(c.name)).length);
  report.yardAtStart = await yardCount();
  report.homeNoted = await page.evaluate(() => window.__homeProbe.note());
  const sectors = (process.env.BCM_SECTORS || "-39,30;-41,31;-38,29;-30,-28").split(";").map((p) => p.split(",").map(Number));
  for (const [x, y] of sectors) {
    await arrive(x, y);
    const row = { x, y, status: await page.evaluate(() => document.querySelector(".bcm-mini-sim-status")?.textContent || ""),
      homeShown: [] };
    for (let k = 0; k < 6; k += 1) {
      for (const name of await page.evaluate(() => window.__homeProbe.shown())) if (!row.homeShown.includes(name)) row.homeShown.push(name);
      await page.waitForTimeout(1000);
    }
    await shoot(`s${x}_${y}`);
    report.sectors.push(row);
  }
  const yard = await yardCount();
  report.yard = yard;
  // Back home: the place is there again.
  await arrive(-40, 30);
  report.backHome = await page.evaluate(() => window.__homeProbe.shown().length);
  await shoot("s-40_30-back");
  report.checks = {
    homeNotedAtOni: report.homeNoted > 5 && yard > 0,
    noHomeInOtherSectors: report.sectors.every((s) => s.homeShown.length === 0),
    homeBackAtOni: report.backHome >= Math.min(report.homeNoted, 6),
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, error: report.error, errors: report.errors, checks: report.checks,
    homeNoted: report.homeNoted, yard: report.yard, backHome: report.backHome,
    sectors: report.sectors.map((s) => `[${s.x},${s.y}] ${s.status}: ${s.homeShown.length} home things shown${s.homeShown.length ? " (" + s.homeShown.slice(0, 6).join(", ") + ")" : ""}`) }, null, 1));
  if (report.status !== "PASS") process.exitCode = 1;
}
