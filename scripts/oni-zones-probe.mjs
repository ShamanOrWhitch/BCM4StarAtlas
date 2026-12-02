#!/usr/bin/env node
// Probe (owner 01.12.2026: "чем дальше от onicss, тем меньше медведей и звёзд … туманность … нужно больше
// разновидностей"). Through the Warp's own arrival: a sector next to ONI CSS shows ONI stencils on its rocks, a far one
// shows none; a crystal field grows crystal druses; every open sector has its nebula clouds. Frames for the eye.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/oni-zones-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/oni-zones");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], sectors: {}, status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));

const SECTORS = { near: [-36, 26], far: [-50, -48], crystal: [-50, -36] };
const count = () => page.evaluate(() => {
  const rt = window.BCMiniSimAPI.getRuntime();
  const n = { stencils: 0, growths: 0, clouds: 0, rocks: 0, graffiti: 0, growthBoulders: 0, bare: 0 };
  rt.scene.traverse((o) => {
    if (o.name === "sector-stencil") n.stencils += 1;
    else if (/^sector-growth-/.test(o.name)) n.growths += 1;
    else if (/^sector-cloud-/.test(o.name)) n.clouds += 1;
    else if (o.name === "sector-rock") {
      n.rocks += 1;
      if (o.userData.boulder === "graffiti") n.graffiti += 1;
      if (o.userData.boulder === "growth") n.growthBoulders += 1;
      if (o.userData.boulder === "bare") n.bare += 1;
    }
  });
  return n;
});
// Turn the nose to the nearest rock carrying a stencil (or growth) for the frame.
const faceDressed = (what) => page.evaluate((name) => {
  const rt = window.BCMiniSimAPI.getRuntime();
  const T = window.THREE;
  let best = null;
  rt.scene.traverse((o) => {
    if (!(o.name === name || (name === "growth" && /^sector-growth-/.test(o.name)) || (name === "graffiti" && o.userData && o.userData.boulder === "graffiti"))) return;
    const p = o.getWorldPosition(new T.Vector3());
    const d = p.distanceTo(rt.ship.position);
    if (!best || d < best.d) best = { p, d };
  });
  if (!best) return null;
  // Stand off two sizes of its rock, on the side it faces, looking at it.
  let rock = null;
  rt.scene.traverse((o) => { if (o.name === "sector-rock" && !rock) { let has = false; o.traverse((k) => { if (k.getWorldPosition(new T.Vector3()).distanceTo(best.p) < 0.01) has = true; }); if (has) rock = o; } });
  const size = rock ? new T.Box3().setFromObject(rock).getSize(new T.Vector3()).length() : 30;
  const centre = rock ? new T.Box3().setFromObject(rock).getCenter(new T.Vector3()) : best.p.clone();
  // A boulder: stand in front of its face (+z of the boulder).
  const out = rock && rock.userData.boulder ? new T.Vector3(0, 0, 1).applyQuaternion(rock.quaternion) : best.p.clone().sub(centre).normalize();
  const from = best.p.clone().addScaledVector(out, size * 1.4);
  rt.ship.position.copy(from);
  rt.ship.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(from, best.p, new T.Vector3(0, 1, 0)));
  return Math.round(best.d);
}, what);

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace && !!window.BCMOniZoneAtlas, null, { timeout: 40000 });
  await page.waitForTimeout(2000);
  for (const [key, [x, y]] of Object.entries(SECTORS)) {
    await page.evaluate((s) => window.BCMDeepSpaceWarpForceArrival({ x: s.x, y: s.y, name: "probe " + s.x + "," + s.y }), { x, y });
    await page.waitForFunction(() => { const c = window.BCMSectorSpace.current(); return c && c.placed >= c.rocks - 2; }, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(3000);
    const n = await count();
    const planned = await page.evaluate(() => { const c = window.BCMSectorSpace.current(); return { kind: c.kind }; });
    await page.screenshot({ path: resolve(out, key + "-sky.png") });
    const faced = await faceDressed(key === "crystal" ? "growth" : "sector-stencil");
    await page.waitForTimeout(1500);
    if (faced != null) await page.screenshot({ path: resolve(out, key + "-close.png") });
    if (key === "near") {
      await faceDressed("graffiti");
      await page.waitForTimeout(1500);
      await page.screenshot({ path: resolve(out, "near-boulder.png") });
    }
    report.sectors[key] = { x, y, ...planned, ...n, faced };
  }
  const S = report.sectors;
  report.checks = {
    nearHasStencils: S.near.stencils >= 4,
    nearHasGraffitiBoulders: S.near.graffiti >= 3,
    farHasNone: S.far.stencils === 0 && S.far.graffiti === 0 && S.far.rocks > 20,
    crystalFieldGrows: S.crystal.growths >= 6,
    cloudsEverywhere: Object.values(S).every((s) => s.clouds >= 3),
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, error: report.error, errors: report.errors, checks: report.checks, sectors: report.sectors }, null, 1));
  if (report.status !== "PASS") process.exitCode = 1;
}
