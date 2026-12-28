import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(url.hostname, "127.0.0.1");
const frameCount = Number(process.env.BCM_QA_SAMPLE_FRAMES || 45);
assert.ok(Number.isInteger(frameCount) && frameCount >= 10);
const deviceScaleFactor = Number(process.env.BCM_QA_PIXEL_RATIO || 1);
assert.ok(deviceScaleFactor >= 0.5 && deviceScaleFactor <= 1);
const browser = await chromium.launch({
  ...qaBrowser(),
  args: process.env.BCM_QA_WARP === "1" ? ["--use-gl=angle", "--use-angle=d3d11-warp-webgl"] : ["--enable-unsafe-swiftshader"],
});
try {
  for (const planet of (process.env.BCM_QA_PLANETS || "twinsun,fable").split(",")) {
    const page = await browser.newPage({ deviceScaleFactor, viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", msg => {
      if (msg.type() === "error" && /Shader Error|VALIDATE_STATUS|shader failed/i.test(msg.text())) errors.push(msg.text());
    });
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
    await page.waitForFunction(() => window.__BCM_ISLAND_QA__?.roomStats().islandFrames > 12, null, { timeout: 150000 });
    const renderer = await page.evaluate(() => {
      const canvas = document.querySelector("#island-profile canvas");
      const gl = canvas?.getContext("webgl2");
      const debug = gl?.getExtension("WEBGL_debug_renderer_info");
      return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : "unknown";
    });
    if (process.env.BCM_QA_WARP === "1") {
      await page.waitForFunction(() => {
        const stats = window.__BCM_ISLAND_QA__.dayNightStats();
        return stats.terrainShaderReady && stats.groundMaps.length === 4;
      });
    }
    const walking = process.env.BCM_QA_WALK === "1";
    if (walking) await page.keyboard.down("KeyW");
    const profile = await page.evaluate(async frameCount => {
      const qa = window.__BCM_ISLAND_QA__;
      const first = await new Promise(resolve => requestAnimationFrame(resolve));
      const start = qa.roomStats();
      const { x, z } = qa.sim;
      const samples = [];
      // The final camera pose can hide expensive parts of the route. Sample
      // renderer counters once per new island frame, independently of RAF jitter.
      const costs = [];
      let rendered = start.islandFrames;
      let prev = first;
      await new Promise(resolve => {
        const sample = now => {
          const frame = qa.roomStats();
          if (frame.islandFrames !== rendered) {
            costs.push({calls:frame.calls, triangles:frame.triangles,
              x:qa.sim.x, z:qa.sim.z, frame:frame.islandFrames});
            rendered = frame.islandFrames;
          }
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
      const distribution = key => {
        const values = costs.map(c=>c[key]).sort((a,b)=>a-b);
        return {min:values[0],median:values[Math.floor(values.length/2)],
          p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1)};
      };
      const sorted = [...samples].sort((a, b) => a - b);
      const canvas = document.querySelector("#island-profile canvas");
      return {
        buffer: [canvas.width, canvas.height],
        displacement: Math.hypot(qa.sim.x - x, qa.sim.z - z),
        mode: qa.sim.mode, framesRendered: end.islandFrames - start.islandFrames,
        fps: (end.islandFrames - start.islandFrames) * 1000 / samples.reduce((sum, n) => sum + n, 0),
        medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.ceil(sorted.length * .95) - 1],
        calls: end.calls, triangles: end.triangles,
        route:{sampledFrames:costs.length,calls:distribution("calls"),triangles:distribution("triangles"),
          peak:costs.reduce((peak,c)=>!peak||c.triangles>peak.triangles?c:peak,null)},
        landingPadMeshes: landingPad?.[1] ?? null,
        visibleGroups: visibleGroups.sort((a, b) => b[1] - a[1]).slice(0, 10),
      };
    }, frameCount);
    if (walking) await page.keyboard.up("KeyW");
    console.log(JSON.stringify({ planet, renderer, deviceScaleFactor, walking, ...profile, errors }));
    if (process.env.BCM_QA_WARP === "1") assert.match(renderer, /Microsoft Basic Render Driver|WARP/i, "Expected WARP renderer");
    if (/SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(renderer)) {
      const [width, height] = profile.buffer;
      assert.ok(width > 0 && height > 0 && width * height <= 832 * 468, "Software rendering pixel budget");
    }
    if (walking) assert.ok(profile.displacement > 0.1, "The pilot moved during the frame sample");
    assert.equal(profile.mode, "foot");
    assert.ok(profile.framesRendered > 0 && profile.calls > 0 && profile.triangles > 0);
    assert.ok(profile.route.sampledFrames>0 && profile.route.sampledFrames<=profile.framesRendered);
    assert.equal(profile.route.peak.triangles,profile.route.triangles.max);
    const budget = Number(process.env.BCM_QA_TRIANGLE_BUDGET || Infinity);
    assert.ok(profile.route.triangles.max<=budget,`${planet} peak ${profile.route.triangles.max} triangles exceeds ${budget}`);
    if (planet === "twinsun" || planet === "fable") {
      assert.equal(profile.landingPadMeshes, 9, "The textured landing pad uses nine material batches");
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
