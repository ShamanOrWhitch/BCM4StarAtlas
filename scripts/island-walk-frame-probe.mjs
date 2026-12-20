import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(url.hostname, "127.0.0.1");
const frameCount = Number(process.env.BCM_QA_SAMPLE_FRAMES || 45);
assert.ok(Number.isInteger(frameCount) && frameCount >= 10);
const browser = await chromium.launch({
  channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const planet of (process.env.BCM_QA_PLANETS || "twinsun,fable").split(",")) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => new URL(route.request().url()).origin !== url.origin || route.request().resourceType() === "media" ? route.abort() : route.continue());
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.BCMFirstPlanetConfig);
    await page.evaluate(async planet => {
      const config = window.BCMFirstPlanetConfig;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = config.styleUrl;
      document.head.append(link);
      await import(config.bundleUrl);
      const host = document.createElement("div");
      host.id = "island-profile";
      host.style.cssText = "position:fixed;inset:0;z-index:99999";
      document.body.append(host);
      await window.BCMFirstPlanet.mount(host, { planet, planetSeed: 7, raceSeed: 5, mode: "single" });
    }, planet);
    await page.locator("#island-profile button", { hasText: "Start" }).first().click({ timeout: 60000 });
    await page.waitForFunction(() => window.__BCM_ISLAND_QA__?.roomStats().islandFrames > 12);
    const profile = await page.evaluate(async frameCount => {
      const qa = window.__BCM_ISLAND_QA__;
      const start = qa.roomStats();
      const samples = [];
      let prev = performance.now();
      await new Promise(resolve => {
        const sample = now => {
          samples.push(now - prev);
          prev = now;
          if (samples.length < frameCount) requestAnimationFrame(sample);
          else resolve();
        };
        requestAnimationFrame(sample);
      });
      const end = qa.roomStats();
      const visibleGroups = Object.entries(qa.drawBreakdown());
      const landingPad = visibleGroups.find(([label]) => label.includes("landing_pad/"));
      const sorted = [...samples].sort((a, b) => a - b);
      return {
        mode: qa.sim.mode, framesRendered: end.islandFrames - start.islandFrames,
        fps: (end.islandFrames - start.islandFrames) * 1000 / samples.reduce((sum, n) => sum + n, 0),
        medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.ceil(sorted.length * .95) - 1],
        calls: end.calls, triangles: end.triangles,
        landingPadMeshes: landingPad?.[1] ?? null,
        visibleGroups: visibleGroups.sort((a, b) => b[1] - a[1]).slice(0, 10),
      };
    }, frameCount);
    console.log(JSON.stringify({ planet, ...profile, errors }));
    assert.equal(profile.mode, "foot");
    assert.ok(profile.framesRendered > 0 && profile.calls > 0 && profile.triangles > 0);
    if (planet === "twinsun" || planet === "fable") {
      assert.equal(profile.landingPadMeshes, 9, "The textured landing pad uses nine material batches");
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
