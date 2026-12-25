#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const fixture = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(fixture.hostname, "127.0.0.1");
const title = "НЛО4-2";
const clip = new URL("https://walkingyog.com/wp-content/uploads/2026/01/НЛО4-2.mp4");
const sample = fileURLToPath(new URL("mini-sim/assets/Wall.mp4", root));
const out = new URL(".qa-artifacts/story-tape/", root);
await mkdir(out, { recursive: true });
const report = { status: "FAIL", checks: [], errors: [], videoRequests: 0 };
const browser = await chromium.launch({ ...qaBrowser(),
  args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
page.on("pageerror", (error) => report.errors.push(error.message));
const modelResponses = new Set();
page.on("response", response => {
  const path = new URL(response.url()).pathname;
  if (response.ok() && path.includes("/story_box/")) modelResponses.add(path.split("/story_box/")[1]);
});

function check(name, ok, actual) {
  report.checks.push({ name, ok: Boolean(ok), actual });
  assert.ok(ok, name + " " + JSON.stringify(actual));
}

// Start each interaction at its real layout point; the probe is about quest and TV input.
async function stand(x, z) {
  await page.evaluate(({ x, z }) => {
    Object.assign(window.__BCM_ISLAND_QA__.sim, { x, y: 0.58, z, vx: 0, vy: 0, vz: 0, mode: "foot" });
  }, { x, z });
}

async function interact() {
  await page.keyboard.down("KeyE");
  try {
    await page.waitForFunction(() => window.__BCM_ISLAND_QA__.sim.usePrev, null, { timeout: 12000 });
  } finally {
    await page.keyboard.up("KeyE");
  }
  await page.waitForFunction(() => !window.__BCM_ISLAND_QA__.sim.usePrev, null, { timeout: 12000 });
}

async function talk() {
  await interact();
  for (let i = 0; i < 8 && await page.evaluate(() => Boolean(window.__BCM_ISLAND_QA__.sim.dialogue)); i += 1) {
    await interact();
  }
}

const state = () => page.evaluate(() => {
  const sim = window.__BCM_ISLAND_QA__.sim;
  return { quest: sim.quests.orr, ready: sim.ready("orr"), tape: sim.tapePhase, tapes: sim.hud().tapes };
});

try {
  await page.addInitScript((target) => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      if (this.src === target) window.__questTapeVideo = this;
      return Reflect.apply(play, this, args);
    };
  }, clip.href);
  await page.route("**/*", (route) => {
    const source = new URL(route.request().url());
    if (source.href === clip.href) {
      report.videoRequests += 1;
      return route.fulfill({ path: sample, contentType: "video/mp4", headers: { "access-control-allow-origin": "*" } });
    }
    if (source.origin === fixture.origin) return route.continue();
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto(fixture.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.BCMFirstPlanetConfig));
  await page.evaluate(async () => {
    const config = window.BCMFirstPlanetConfig;
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = config.styleUrl;
    document.head.appendChild(style);
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = config.bundleUrl;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    const host = document.createElement("div");
    host.id = "fp-story-probe";
    host.style.cssText = "position:fixed;inset:0;z-index:99999;background:#000";
    document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host, { planet: "fable", planetSeed: 7, raceSeed: 5, mode: "single" });
  });
  const host = page.locator("#fp-story-probe");
  await host.getByRole("button", { name: /Start/ }).first().click({ timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__BCM_ISLAND_QA__?.sim), null, { timeout: 45000 });

  await page.waitForFunction(() => {
    const s = window.__BCM_ISLAND_QA__?.storyStats?.();
    return s?.terminal && s.cassette && s.screenBound;
  }, null, { timeout: 20000 });
  const models = await page.evaluate(() => window.__BCM_ISLAND_QA__.storyStats());
  check("Authored terminal and cassette are attached to the scene", models.terminal === "story_box/terminal.glb" &&
    models.cassette === "story_box/cassette.glb" && models.screenBound &&
    modelResponses.has("terminal.glb") && modelResponses.has("cassette.glb"), models);
  await stand(-6.4, -1.2);
  await talk();
  await stand(4.6, 9.4);
  await talk();
  const before = await state();
  check("Handing over Fable's map does not unlock the tape before reporting back", before.quest === "go" && before.ready &&
    !before.tapes.some((tape) => tape.title === title) && report.videoRequests === 0, before);
  await stand(-6.4, -1.2);
  await talk();
  const after = await state();
  check("Reporting back awards exactly one copy of the story", after.quest === "done" &&
    after.tapes.filter((tape) => tape.title === title).length === 1, after);

  await stand(13.05, 16.35);
  await host.getByRole("button", { name: title, exact: true }).click();
  await interact();
  await page.waitForFunction(() => window.__questTapeVideo?.currentTime > 0.12, null, { timeout: 25000 });
  const playback = await page.evaluate(() => ({ src: window.__questTapeVideo.currentSrc,
    time: window.__questTapeVideo.currentTime, phase: window.__BCM_ISLAND_QA__.sim.tapePhase }));
  check("The TV requests the selected story and plays it", playback.src === clip.href && playback.phase === "playing" &&
    report.videoRequests > 0, playback);
  const videoBinding = await page.evaluate(() => window.__BCM_ISLAND_QA__.storyStats());
  check("The authored screen uses the active video texture", videoBinding.videoBound, videoBinding);
  check("No page errors", report.errors.length === 0, report.errors);
  report.status = "PASS";
} catch (error) {
  report.failure = error.stack ?? String(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(new URL("report.json", out), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
