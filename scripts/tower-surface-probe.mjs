import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const target = new URL(process.argv[process.argv.indexOf("--url") + 1]);
target.searchParams.set("bcm_qa_tower_glb", "1");
const out = new URL("../.qa-artifacts/tower-surface/", import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(target.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMTowerAPI?.surfaceEvidence === "function");
  assert.equal(await page.evaluate(() => window.BCMTowerAPI.beginAscent({ seed: 12345, mode: "single" })), true);
  await page.waitForFunction(() => window.BCMTowerAPI.glbEvidence().player.grounded);
  const evidence = await page.evaluate(() => window.BCMTowerAPI.surfaceEvidence());
  const distinctTops = new Set(Object.values(evidence.surfaces).map(surface => surface.png));
  for (const [kind, surface] of Object.entries(evidence.surfaces)) {
    if (surface.png) await writeFile(new URL(kind + ".png", out), Buffer.from(surface.png.split(",")[1], "base64"));
    delete surface.png;
  }
  await writeFile(new URL("report.json", out), JSON.stringify({ ...evidence, errors }, null, 2));
  for (const kind of ["platform", "upper", "ice", "lava", "hot"]) {
    assert.match(evidence.surfaces[kind]?.name ?? "", /^tower-stone-/, kind + " top still uses industrial tread");
    assert.equal(evidence.surfaces[kind].width, 128);
  }
  assert.equal(distinctTops.size, Object.keys(evidence.surfaces).length);
  await page.screenshot({ path: fileURLToPath(new URL("tower.png", out)) });
  assert.equal(evidence.wall.caps, 2, "Twinsun retains both Tower caps");
  for (const planet of ["opus", "fable"]) {
    const mountain = await page.evaluate(planet => {
      window.BCMPlanetLanding.planetId = () => planet;
      window.BCMTowerAPI.beginAscent({ seed: 12345, mode: "single" });
      return window.BCMTowerAPI.surfaceEvidence();
    }, planet);
    assert.equal(mountain.surfaces.platform.side, mountain.surfaces.platform.name, planet + " ledges use stone on the sides");
    delete mountain.surfaces;
    await writeFile(new URL(planet + ".json", out), JSON.stringify(mountain, null, 2));
    assert.equal(mountain.wall.name, "tower-cliff-" + planet, planet + " still shows the ordinary cylindrical Tower");
    assert.ok(mountain.wall.maxRadius - mountain.wall.minRadius > 2, planet + " needs a varying cliff silhouette");
    assert.equal(mountain.wall.caps, 0);
    await page.screenshot({ path: fileURLToPath(new URL(planet + ".png", out)) });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
