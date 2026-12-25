#!/usr/bin/env node
// Probe (IDEA-049, owner 01.12.2026: "tufa корабли в спрятанной форме выглядят как астероиды, нужно научить их
// разворачиваться … некоторые астероиды должны быть скрытой угрозой"). In a Tufa sector reached by the Warp's own
// arrival: a hidden Tufa lies as a rock (no ship part shows); the ship comes within the wake range; the rock flows into
// the Feist's core and its parts come out in order; awake, it turns to the ship and shoots; shots bring it down (+1 toolkit).
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/tufa-unfold-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/tufa-unfold");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], frames: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));

// The lurker nearest the arrival: its state and how many of its ship parts are drawn.
const lurker = () => page.evaluate(() => {
  const cur = window.BCMSectorSpace.current();
  if (!cur || !cur.lurkers || !cur.lurkers.length) return null;
  const rt = window.BCMiniSimAPI.getRuntime();
  const holders = [];
  rt.scene.traverse((o) => { if (o.name === "sector-lurker") holders.push(o); });
  const L = cur.lurkers[window.__lurkerIndex || 0];
  const h = holders[window.__lurkerIndex || 0];
  let parts = 0;
  if (h) h.traverse((m) => { if (m.isMesh && m.visible && !/^rock_main/.test(m.name)) parts += 1; });
  return { ...L, parts, toolkits: window.BCMShipDamage && window.BCMShipDamage.cargo ? window.BCMShipDamage.cargo().toolkits : null };
});
// Put the ship d metres from the lurker, nose at it (the camera's -z looks at it).
const standOff = (d) => page.evaluate((dist) => {
  const cur = window.BCMSectorSpace.current();
  const L = cur.lurkers[window.__lurkerIndex || 0];
  const rt = window.BCMiniSimAPI.getRuntime();
  const T = window.THREE;
  const at = new T.Vector3(L.x, L.y, L.z);
  const from = at.clone().add(new T.Vector3(0.3, 0.15, 1).normalize().multiplyScalar(dist));
  rt.ship.position.copy(from);
  rt.ship.velocity.set(0, 0, 0);
  rt.ship.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(from, at, new T.Vector3(0, 1, 0)));
}, d);

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace, null, { timeout: 40000 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.BCMDeepSpaceWarpForceArrival({ x: -20, y: -19, name: "probe tufa" }));
  await page.waitForFunction(() => { const c = window.BCMSectorSpace.current(); return c && c.lurkers && c.lurkers.length && c.lurkers.every((l) => l.ready); }, null, { timeout: 90000 });
  // The nearest lurker to the arrival.
  await page.evaluate(() => {
    const c = window.BCMSectorSpace.current();
    let best = 0, bd = Infinity;
    c.lurkers.forEach((l, i) => { const d = Math.hypot(l.x, l.y, l.z + 140); if (d < bd) { bd = d; best = i; } });
    window.__lurkerIndex = best;
  });
  report.kind = await page.evaluate(() => window.BCMSectorSpace.current().kind);
  // Hidden, seen from 230 m: a rock among rocks.
  await standOff(230);
  await page.waitForTimeout(2500);
  report.hidden = await lurker();
  await page.screenshot({ path: resolve(out, "01-hidden.png") });
  // Close in: it wakes and unfolds. Keep the ship still at 110 m and watch, frame by frame.
  await standOff(110);
  for (let i = 0; i < 80; i += 1) {
    const s = await lurker();
    report.frames.push({ state: s.state, t: s.t, parts: s.parts });
    if (s.state === "unfolding" && s.t > 0.5 && !report.shot1) { report.shot1 = true; await page.screenshot({ path: resolve(out, "02-unfolding-early.png") }); }
    if (s.state === "unfolding" && s.t > 1.5 && !report.shot2) { report.shot2 = true; await page.screenshot({ path: resolve(out, "03-unfolding-late.png") }); }
    if (s.state === "awake") break;
    await page.waitForTimeout(250);
  }
  report.awake = await lurker();
  await standOff(110);
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(out, "04-awake.png") });
  // It shoots: wait for a hit on the hull (no-damage QA flag keeps the hull, so watch its bolts).
  const hull0 = await page.evaluate(() => window.BCMShipDamage.effects().hull);
  let fired = false;
  for (let i = 0; i < 40 && !fired; i += 1) {
    await page.waitForTimeout(500);
    fired = await page.evaluate(() => { let n = 0; window.BCMiniSimAPI.getRuntime().scene.traverse((o) => { if (o.isLine && o.material && o.material.color && o.material.color.getHex() === 0xb6ff5a) n += 1; }); return n > 0; });
  }
  report.fired = fired;
  report.hullLost = +(hull0 - (await page.evaluate(() => window.BCMShipDamage.effects().hull))).toFixed(1);
  // Shoot it down: aim the nose at it, the gunner fires.
  report.kills = await page.evaluate(async () => {
    const T = window.THREE;
    const rt = window.BCMiniSimAPI.getRuntime();
    for (let i = 0; i < 10; i += 1) {
      const L = window.BCMSectorSpace.current().lurkers[window.__lurkerIndex];
      if (L.hp <= 0) break;
      rt.ship.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(rt.ship.position, new T.Vector3(L.x, L.y, L.z), new T.Vector3(0, 1, 0)));
      window.dispatchEvent(new CustomEvent("bcm:ship-gun", { detail: { power: 1, aim: { yaw: 0, pitch: 0 } } }));
      await new Promise((r) => setTimeout(r, 300));
    }
    return window.BCMSectorSpace.current().lurkers[window.__lurkerIndex].hp;
  });
  report.after = await lurker();

  const seq = report.frames.map((f) => f.state);
  const unfolding = report.frames.filter((f) => f.state === "unfolding");
  report.checks = {
    hiddenIsARock: !!report.hidden && report.hidden.state === "hidden" && report.hidden.parts === 0,
    wakesWhenClose: seq.includes("unfolding"),
    partsComeOutInTime: unfolding.length >= 3 && unfolding[0].parts < (report.awake ? report.awake.parts : 0),
    awakeWithAllParts: !!report.awake && report.awake.state === "awake" && report.awake.parts >= 15,
    shoots: report.fired,
    shotDown: report.kills <= 0,
    toolkitForIt: !!report.after && report.hidden && report.after.toolkits != null && report.hidden.toolkits != null && report.after.toolkits > report.hidden.toolkits,
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, error: report.error, errors: report.errors, checks: report.checks, kind: report.kind,
    hidden: report.hidden, awake: report.awake, after: report.after, fired: report.fired, hullLost: report.hullLost,
    frames: report.frames.filter((f, i) => i % 3 === 0).map((f) => `${f.state} t=${f.t} parts=${f.parts}`) }, null, 1));
  if (report.status !== "PASS") process.exitCode = 1;
}
