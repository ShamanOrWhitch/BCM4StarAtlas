#!/usr/bin/env node
// Standalone checkout only. No production requests, no audio changes.
import { openWarpList } from "./warp-list-open.mjs";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve(import.meta.dirname, '..');
const { chromium } = createRequire(resolve(root, 'tools/minisim-qa/package.json'))('playwright');
const url = new URL(process.argv[process.argv.indexOf('--url') + 1]);
assert.equal(url.hostname, '127.0.0.1', 'standalone loopback only');
url.searchParams.set('bcm_qa_warp_nodamage', '1');
url.searchParams.set('bcm_qa_ring_boss', '1');
const out = resolve(root, '.qa-artifacts/ring-warp-course');
await mkdir(out, { recursive: true });
const report = { status: 'FAIL', checks: [], errors: [], warpDamageDisabled: true, ringSetup: 'existing boss fixture; P1 relocated, P2 remains in the start cell' };
let browser, page;
function check(name, ok, actual) {
  report.checks.push({ name, ok: !!ok, actual });
  assert.ok(ok, name + ': ' + JSON.stringify(actual));
}
try {
  browser = await chromium.launch({ ...qaBrowser() });
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /Error/i.test(message.text())) report.errors.push(message.text().slice(0, 500)); });
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('.bcm-mini-sim-start').first().click({ timeout: 20000 });
  await page.locator('[data-crew-start]').first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('.bcm-mini-sim')?.classList.contains('game-active') && !!window.BCMiniSimAPI, null, { timeout: 40000 });
  await page.keyboard.press('V');
  await openWarpList(page);
  const cells = page.locator('[data-warp-grid] .bcm-warp-grid-cell.is-connected');
  await cells.first().waitFor({ state: 'visible', timeout: 15000 });
  const labels = await cells.allTextContents();
  const pick = Math.max(0, labels.findIndex(text => !/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(text)));
  await cells.nth(pick).click({ force: true });
  const launch = page.locator('[data-warp-start]');
  const launchRect = await launch.boundingBox();
  check('launch is enabled in a fixed command row outside the scrollable map',
    await launch.isEnabled() && !!launchRect &&
    await launch.evaluate(node => node.closest('.bcm-warp-command')?.parentElement === node.closest('[data-warp-view="map"]') && !node.closest('.bcm-warp-card')), launchRect);
  const card = page.locator('.bcm-warp-map-view > .bcm-warp-card');
  await card.evaluate(node => { node.scrollTop = node.scrollHeight; });
  const bottomRect = await launch.boundingBox();
  check('launch remains at the same screen coordinate while map details scroll',
    !!bottomRect && Math.abs(bottomRect.x-launchRect.x)<1 && Math.abs(bottomRect.y-launchRect.y)<1, {launchRect,bottomRect});
  await launch.click();
  await page.locator('[data-warp-view="tube"]:not([hidden])').waitFor({ state: 'visible', timeout: 15000 });
  report.courseStart = await page.evaluate(() => window.BCMDeepSpaceWarpCourseStats());
  check('24 ordered layers, actual seeded runtime course', report.courseStart.layers.length === 24 && report.courseStart.layers.every((layer, i, list) => Number.isFinite(layer.at) && layer.at >= 2.9 && layer.at <= 39.1 && (!i || layer.at > list[i-1].at)), report.courseStart);
  await page.screenshot({ path: resolve(out, 'warp-tube.png') });
  const result = await page.waitForFunction(() => {
    const s = window.BCMDeepSpaceWarpCourseStats();
    return s.mode === 'result' ? s : null;
  }, null, { timeout: 120000 });
  report.courseEnd = await result.jsonValue();
  check('actual 42-second clock resolves all 24 layers before success', report.courseEnd.success && report.courseEnd.elapsed >= 42 && report.courseEnd.layers.length === 24 && report.courseEnd.layers.every(layer => layer.resolved), report.courseEnd);
  check('Warp draw error absent', !report.courseEnd.drawError, report.courseEnd.drawError);
  await page.waitForFunction(() => window.BCMDeepSpaceWarpState()?.overlayHidden, null, { timeout: 30000 });
  check('asteroid entrance available', await page.evaluate(() => window.BCMDeepSpaceWarpEnterAsteroid()));
  const placement = await page.evaluate(() => window.BCMDeepSpaceWarpQAApproachRing?.());
  check('fixture relocates to the actual beacon with a fresh swept segment', placement?.armed && placement.distance < 0.01, placement);
  await page.waitForFunction(() => {
    const s = window.BCMDeepSpaceWarpState();
    return s.ringTransitionActive || s.ringPlatformer || s.ringEntryFailed;
  }, null, { timeout: 15000 });
  report.ringEntry = await page.evaluate(() => window.BCMDeepSpaceWarpState());
  check('normal maze frame detects Ring entry without failure', !report.ringEntry.ringEntryFailed && (report.ringEntry.ringTransitionActive || report.ringEntry.ringPlatformer), report.ringEntry);
  // The owner-facing transition button is the supported way to proceed early;
  // this composition probe need not wait for the unrelated full intro video.
  const skip = page.locator('#bcm-ring-transition button[aria-label="Start the Ring level"]');
  const multi = page.locator('#bcm-ring-platformer [data-ring-multi]');
  await skip.or(multi).first().waitFor({ state: 'visible', timeout: 30000 });
  if (await skip.isVisible()) {
    try { await skip.click({ timeout: 5000 }); }
    catch (error) { if (!(await multi.isVisible())) throw error; }
  }
  await multi.click({ timeout: 30000 });
  await page.waitForFunction(() => window.__BCM_RING_BOSS_QA__?.splitSnapshot()?.players.length === 2);
  check('existing boss setup separates P1 from P2', !!await page.evaluate(() => window.__BCM_RING_BOSS_QA__.fightPig()));
  // Observe actual draw calls and shader input textures. Do not replace the
  // renderer, force splitActive, or fabricate a camera/viewport.
  await page.evaluate(() => {
    const original = window.BCMDeepSpaceWarpRender;
    window.BCMDeepSpaceWarpRender = function(frame) {
      const renderer = frame.renderer;
      const render = renderer.render;
      const passes = [];
      const before = window.__BCM_RING_BOSS_QA__.splitSnapshot();
      let composite = null;
      renderer.render = function(scene, camera) {
        const target = renderer.getRenderTarget();
        const uniforms = scene.children.find(child => child.material?.uniforms?.upperMap)?.material.uniforms;
        const value = render.apply(this, arguments);
        if (target) passes.push({ texture: target.texture, x: camera.position.x, width: target.width, height: target.height });
        if (uniforms) {
          const upper = passes.find(pass => pass.texture === uniforms.upperMap.value);
          const lower = passes.find(pass => pass.texture === uniforms.lowerMap.value);
          if (upper && lower) composite = { distinct: upper.texture !== lower.texture, upper: { x: upper.x, w: upper.width, h: upper.height }, lower: { x: lower.x, w: lower.width, h: lower.height }, canvas: [renderer.domElement.clientWidth, renderer.domElement.clientHeight], center: uniforms.center.value, slope: uniforms.slope.value, before };
        }
        return value;
      };
      try {
        const result = original.apply(this, arguments);
        if (composite) window.__BCM_QA_COMIC_PASS__ = composite;
        return result;
      } finally { renderer.render = render; }
    };
  });
  for (const [width, height] of [[1280, 720], [960, 540]]) {
    await page.setViewportSize({ width, height });
    const handle = await page.waitForFunction(({ width, height }) => {
      const s = window.__BCM_QA_COMIC_PASS__;
      return s && s.canvas[0] === width && s.canvas[1] === height && s.before.split ? s : null;
    }, { width, height }, { timeout: 20000 });
    const s = await handle.jsonValue();
    const [p1, p2] = s.before.players;
    check("Ring " + width + "x" + height + ": separate targets with P1 upper and P2 lower", s.distinct && Math.abs(p1.cameraX - p2.cameraX) > 4 && Math.abs(s.upper.x - p1.cameraX) < 0.01 && Math.abs(s.lower.x - p2.cameraX) < 0.01 && s.upper.h > 0 && s.lower.h > 0 && s.center > 0 && s.center < 1 && s.slope > 0, s);
    await page.screenshot({ path: resolve(out, "ring-" + width + "x" + height + ".png") });
  }
  check('no page or caught renderer errors', report.errors.length === 0, report.errors);
  report.status = 'PASS';
} catch (error) {
  report.failure = String(error.stack || error);
  report.finalWarpState = await page?.evaluate(() => window.BCMDeepSpaceWarpState?.()).catch(() => null);
  await page?.screenshot({ path: resolve(out, 'failure.png') }).catch(() => {});
} finally {
  await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  await browser?.close();
  process.exitCode = report.status === 'PASS' ? 0 : 1;
}
