// Owner 16.12.2026: «как сделать тауры разными? Да оболочку поменять и башни … не обязательно кирпичная
// кладка … приземляемся сверху на гору и по ней спускаемся». Each planet's Tower wears its own shell.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const target = new URL(process.argv[process.argv.indexOf("--url") + 1]);
target.searchParams.set("bcm_qa_tower_glb", "1");
const out = new URL("../.qa-artifacts/tower-shell/", import.meta.url);
await mkdir(out, { recursive: true });
const expected = {
  first: { shell: "brick", mountain: false },
  pearce: { shell: "rockBeige", mountain: true, map: /shell-rock-beige/ },
  ioki: { shell: "rockDark", mountain: true, map: /shell-rock-dark/ },
  fable: { shell: "rockDark", mountain: true, map: /shell-rock-dark/ },
  opus: { shell: "ice", mountain: true, map: /shell-ice/ },
  akenat: { shell: "metal", mountain: false, map: /shell-metal/ }
};
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(target.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMTowerAPI?.surfaceEvidence === "function");
  const report = {};
  for (const [planet, want] of Object.entries(expected)) {
    const wall = await page.evaluate(planet => {
      window.BCMPlanetLanding.planetId = () => planet;
      window.BCMTowerAPI.beginAscent({ seed: 12345, mode: "single" });
      return window.BCMTowerAPI.surfaceEvidence().wall;
    }, planet);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: fileURLToPath(new URL(planet + ".png", out)) });
    report[planet] = wall;
    assert.equal(wall.shell, want.shell, planet + " wears the wrong Tower shell");
    assert.equal(wall.name.startsWith("tower-cliff-"), want.mountain, planet + " mountain/tower shape is wrong");
    if (want.map) assert.match(wall.map, want.map, planet + " shell does not use its art tile");
    if (want.mountain) assert.ok(wall.maxRadius - wall.minRadius > 2, planet + " cliff silhouette is flat");
  }
  await writeFile(new URL("report.json", out), JSON.stringify({ report, errors }, null, 2));
  assert.deepEqual(errors, []);
  console.log("tower shells: 6/6 planets OK");
} finally {
  await browser.close();
}
