#!/usr/bin/env node
// Probe (owner 29.11.2026: "Twinsun почему также выглядит как ONI CSS … сектора с планетами опять одинаковые"):
// arrive in every planet sector through the Warp's own arrival (BCMDeepSpaceWarpForceArrival → confirmTubeArrival,
// the same path the end of the tube takes), turn to the sector's planet and take a frame; record the look, the
// ONI station, the suns and a faction base.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/planet-sectors-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/planet-sectors");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], console: [], sectors: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") report.console.push(m.text().slice(0, 200)); });

const SECTORS = [
  ["oni-css", { x: -40, y: 30, name: "ONI Central Space Station" }, null],
  ["twinsun", { x: -40, y: 31, id: "twinsun", name: "Twinsun · пустыня, ушедшая с ONI" }, "first"],
  ["opus", { x: -41, y: 30, id: "opus", name: "Opus" }, "opus"],
  ["orbis", { x: -39, y: 29, id: "orbis", name: "Орбис" }, "orbis"],
];

const look = () => page.evaluate(() => {
  const runtime = window.BCMiniSimAPI.getRuntime();
  const o = { current: window.BCMSectorLook ? window.BCMSectorLook.current() : null, station: null, planet: null, suns: 0, base: false };
  runtime.scene.traverse((n) => {
    if (n.name === "space-satellite") o.station = n.visible;
    if (/^sector-planet-/.test(n.name)) o.planet = n.name;
    if (/^sector-sun-/.test(n.name)) o.suns += 1;
    if (n.name === "star-base") o.base = true;
  });
  return o;
});
const facePlanet = () => page.evaluate(() => {
  const runtime = window.BCMiniSimAPI.getRuntime();
  let planet = null;
  runtime.scene.traverse((n) => { if (/^sector-planet-/.test(n.name)) planet = n; });
  const T = runtime.THREE;
  const target = planet ? planet.getWorldPosition(new T.Vector3()) : new T.Vector3(0, 0, -400);
  const eye = new T.Vector3(0, 0, -200); // open space past the hangar and the landing gate
  const m = new T.Matrix4().lookAt(eye, target, new T.Vector3(0, 1, 0));
  window.BCMiniSimAPI.teleport({ x: eye.x, y: eye.y, z: eye.z }, new T.Quaternion().setFromRotationMatrix(m));
});

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI && !!window.BCMDeepSpaceWarpForceArrival, null, { timeout: 40000 });
  await page.waitForTimeout(3000);
  for (const [name, sector, want] of SECTORS) {
    const arrived = await page.evaluate((s) => window.BCMDeepSpaceWarpForceArrival(s), sector);
    await page.waitForTimeout(1500);
    await facePlanet();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: resolve(out, name + ".png") });
    // The way in (owner 29.11.2026, no ring): the hidden landing gate stands on the planet's surface facing the ship.
    const entry = await page.evaluate(() => {
      const runtime = window.BCMiniSimAPI.getRuntime();
      const T = runtime.THREE;
      let gate = null, planet = null;
      runtime.scene.traverse((n) => { if (n.userData && n.userData.facePlayer) gate = n; if (/^sector-planet-/.test(n.name)) planet = n; });
      if (!gate || !planet) return null;
      const g = gate.getWorldPosition(new T.Vector3()), c = planet.getWorldPosition(new T.Vector3());
      const r = planet.geometry.parameters.radius;
      const toShip = runtime.ship.position.clone().sub(c).normalize();
      return { aboveSurface: +(g.distanceTo(c) - r).toFixed(2), facing: +g.clone().sub(c).normalize().dot(toShip).toFixed(3) };
    });
    report.sectors.push({ name, want, arrived, entry, ...(await look()) });
    if (name === "twinsun") {
      // Turn to the north sun: the sun above, the planet's rim below it.
      await page.evaluate(() => {
        const runtime = window.BCMiniSimAPI.getRuntime();
        let sun = null;
        runtime.scene.traverse((n) => { if (n.name === "sector-sun-first-0") sun = n; });
        const T = runtime.THREE;
        const target = sun.getWorldPosition(new T.Vector3());
        const eye = new T.Vector3(0, 0, -200);
        const m = new T.Matrix4().lookAt(eye, target, new T.Vector3(0, 1, 0));
        window.BCMiniSimAPI.teleport({ x: eye.x, y: eye.y, z: eye.z }, new T.Quaternion().setFromRotationMatrix(m));
      });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: resolve(out, "twinsun-wide.png") });
      // Both suns and the planet between them, from the arrival point (0, 0, -140).
      await page.evaluate(() => {
        const runtime = window.BCMiniSimAPI.getRuntime();
        let planet = null;
        runtime.scene.traverse((n) => { if (n.name === "sector-planet-first") planet = n; });
        const T = runtime.THREE;
        const target = planet.getWorldPosition(new T.Vector3());
        const eye = new T.Vector3(0, 0, -140);
        const m = new T.Matrix4().lookAt(eye, target, new T.Vector3(0, 1, 0));
        window.BCMiniSimAPI.teleport({ x: eye.x, y: eye.y, z: eye.z }, new T.Quaternion().setFromRotationMatrix(m));
      });
      await page.waitForTimeout(800);
      await page.screenshot({ path: resolve(out, "twinsun-both.png") });
      // The far side: turn the planet half a turn and look at it again.
      await page.evaluate(() => {
        const runtime = window.BCMiniSimAPI.getRuntime();
        let planet = null;
        runtime.scene.traverse((n) => { if (n.name === "sector-planet-first") planet = n; });
        planet.rotation.y += Math.PI;
      });
      await facePlanet();
      await page.waitForTimeout(800);
      await page.screenshot({ path: resolve(out, "twinsun-far.png") });
    }
  }
  const by = Object.fromEntries(report.sectors.map((s) => [s.name, s]));
  report.status = by.twinsun.current === "first" && by.twinsun.suns === 2 && by.twinsun.station === false &&
    by.opus.current === "opus" && by.opus.station === false && by.orbis.current === "orbis" &&
    [by.twinsun, by.opus, by.orbis].every((x) => x.entry && Math.abs(x.entry.aboveSurface - 4) < 0.5 && x.entry.facing > 0.99) &&
    report.errors.length === 0 ? "PASS" : "FAIL";
} catch (error) {
  report.failure = String(error && error.message || error).split("\n")[0];
  await page.screenshot({ path: resolve(out, "failure.png") }).catch(() => {});
} finally {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  await browser.close();
  console.log(JSON.stringify(report));
  if (report.status !== "PASS") process.exitCode = 1;
}
