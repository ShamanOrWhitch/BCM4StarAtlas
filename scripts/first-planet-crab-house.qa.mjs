#!/usr/bin/env node
/**
 * IDEA-006 browser QA: the crystal ridge of the island is the home of a crab.
 *
 * The script plays the real island in Chromium: it walks to the ridge, watches
 * the crab bolt, hides, comes up and waits to be caught, and it saves the
 * screenshots of every step. Console errors and failed requests fail the run.
 *
 * The island is stepped through its own fixed 1/60 s tick instead of waiting
 * on the wall clock: the software renderer of a headless browser runs at a few
 * frames per second, so the sim would need minutes of real time for one
 * crab cycle. Every step below is a real `sim.step(1/60)`, the same call the
 * render loop makes.
 *
 * Usage: node scripts/first-planet-crab-house.qa.mjs [--url http://localhost:8080/]
 */
import { qaBrowser } from "../tools/qa-browser.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const requireQa = createRequire(resolve(root, "tools/minisim-qa/package.json"));
const { chromium } = requireQa("playwright");

const argv = process.argv.slice(2);
const arg = (key) => {
  const i = argv.indexOf(key);
  return i >= 0 ? argv[i + 1] : "";
};
const url = arg("--url") || process.env.FIRST_PLANET_URL || "http://localhost:8080/";
const out = resolve(root, ".qa-artifacts/crab-house");
await mkdir(out, { recursive: true });

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const badResponses = [];
const checks = [];
const check = (ok, message) => {
  checks.push({ ok: Boolean(ok), message });
  if (!ok) throw new Error(message);
};

const browser = await chromium.launch({ headless: true, ...qaBrowser() });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.5 });
const page = await context.newPage();
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => pageErrors.push(String(error)));
page.on("requestfailed", (request) => {
  const reason = request.failure()?.errorText ?? "";
  // ERR_ABORTED is a cancellation, not a failure: the browser drops a long
  // music stream when the track changes, and the dev server drops a module
  // request when it re-bundles its dependencies. A real missing asset shows
  // up as a 4xx response below.
  if (reason.includes("ERR_ABORTED")) return;
  failedRequests.push(`${request.url()} ${reason}`);
});
page.on("response", (response) => {
  if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
});

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
if (process.env.MINISIM_QA_TARGET_KIND === "standalone-repository-build") {
  await page.waitForFunction(() => Boolean(window.BCMFirstPlanetConfig && document.querySelector(".bcm-tower")));
  await page.locator(".bcm-tower").evaluate((tower) => {
    tower.dispatchEvent(new CustomEvent("bcm:tower:planet-ready", {
      detail: { planet: "first", planetSeed: 7, raceSeed: 5, mode: "single" },
    }));
  });
}
await page.waitForFunction(() => Boolean(window.__BCM_ISLAND_QA__?.sim), null, { timeout: 90000 });
const start = page.locator("main[data-island-input]").getByRole("button", { name: "Start", exact: true });
// The standalone handoff starts under the fixture cockpit. Focus the menu button for keyboard activation.
if (process.env.MINISIM_QA_TARGET_KIND === "standalone-repository-build") await start.press("Enter");
else await start.click();
await page.waitForTimeout(1500);
// The island loads its props in the background; the crab houses come with them.
await page.waitForFunction(
  () => (window.__BCM_ISLAND_QA__?.crabStats?.()?.houses?.length ?? 0) === 3,
  null,
  { timeout: 145000 },
);

const shot = async (name, house = null) => {
  if (house !== null) {
    // The camera of the island follows the player with a smoothing, so a test
    // that puts the player next to a house would photograph the old view.
    await page.evaluate(([index]) => window.__BCM_ISLAND_QA__.crabView(index), [house]);
    await page.evaluate(() => new Promise((done) => {
      let left = 3;
      const tick = () => (left-- > 0 ? requestAnimationFrame(tick) : done());
      requestAnimationFrame(tick);
    }));
  }
  await page.screenshot({ path: resolve(out, `${name}.png`) });
  if (house !== null) await page.evaluate(() => window.__BCM_ISLAND_QA__.crabViewRelease());
  return `.qa-artifacts/crab-house/${name}.png`;
};

const read = () => page.evaluate(() => {
  const sim = window.__BCM_ISLAND_QA__.sim;
  const qa = window.__BCM_ISLAND_QA__;
  return {
    x: sim.x,
    z: sim.z,
    prompt: sim.prompt,
    crystals: sim.crystals.slice(),
    crabs: sim.herd.crabs.map((crab) => ({
      id: crab.id, phase: crab.phase, x: crab.x, z: crab.z, sink: crab.sink,
    })),
    houses: qa && qa.crabStats ? qa.crabStats().houses : [],
  };
});

/** Put the player where the test needs them. */
const place = async (x, z) => {
  await page.evaluate(([px, pz]) => {
    window.__BCM_ISLAND_QA__.sim.x = px;
    window.__BCM_ISLAND_QA__.sim.z = pz;
  }, [x, z]);
};

/**
 * Step the real island sim. The render loop of the browser keeps running, so
 * the scene still draws - but the time of the test is the time of the sim.
 */
const step = async (seconds) => {
  await page.evaluate((total) => {
    const sim = window.__BCM_ISLAND_QA__.sim;
    const ticks = Math.round(total * 60);
    for (let i = 0; i < ticks; i += 1) sim.step(1 / 60);
  }, seconds);
  // Let the renderer draw the new state before the next reading: the software
  // renderer of a headless browser is slow, so wait for real frames.
  await page.evaluate(() => new Promise((done) => {
    let left = 3;
    const tick = () => (left-- > 0 ? requestAnimationFrame(tick) : done());
    requestAnimationFrame(tick);
  }));
};

/** Run the island until the crab of the test reaches one of the phases. */
const untilPhase = async (index, phases, maxSeconds = 40) => {
  const wanted = Array.isArray(phases) ? phases : [phases];
  const reached = await page.evaluate(({ index, wanted, maxSeconds }) => {
    const sim = window.__BCM_ISLAND_QA__.sim;
    const crab = sim.herd.crabs[index];
    for (let tick = 0; tick < maxSeconds * 60 && !wanted.includes(crab.phase); tick += 1) {
      sim.step(1 / 60);
    }
    return wanted.includes(crab.phase);
  }, { index, wanted, maxSeconds });
  await step(0);
  const state = await read();
  if (reached) return state;
  throw new Error(`the crab ${index} never reached ${wanted.join("/")} - it is ${state.crabs[index].phase}`);
};

/**
 * Press a key the way a player does: the key is held while the island runs a
 * tick, so the sim sees the edge "pressed" and not a key that was already
 * released again.
 */
const tapKey = async (code) => {
  await page.keyboard.down(code);
  await step(0.05);
  await page.keyboard.up(code);
  await step(0.05);
};

const shots = [];

/* 0 - the player takes the collect quest, so the ridges are marked */
const collect = await page.evaluate(() => {
  const qa = window.__BCM_ISLAND_QA__;
  const giver = qa.sim.giverOf("collect") ?? "sera";
  return { giver, npc: qa.layout.npc[giver] };
});
await place(collect.npc.x, collect.npc.z);
await step(0.2);
for (let i = 0; i < 8; i += 1) {
  await tapKey("KeyE");
  const quest = await page.evaluate((id) => window.__BCM_ISLAND_QA__.sim.quests[id], collect.giver);
  if (quest === "go") break;
}
const questState = await page.evaluate((id) => window.__BCM_ISLAND_QA__.sim.quests[id], collect.giver);
check(questState === "go", `the collect quest of ${collect.giver} did not start (it is "${questState}")`);
shots.push(await shot("00-quest-started"));

/* 1 - the ridge with the crab under it, at its anchor */
const home = await page.evaluate(() => {
  const sim = window.__BCM_ISLAND_QA__.sim;
  const crab = sim.herd.crabs[0];
  return { x: crab.x, z: crab.z };
});
await place(home.x + 9, home.z + 9);
await step(0.2);
shots.push(await shot("01-ridge-with-crab", 0));

let state = await read();
check(state.crabs[0].phase === "home" || state.crabs[0].phase === "running", "the crab is not near its ridge");
check(state.crystals[0] === false, "the crab was collected without the player");
check(state.houses.length === 3, `the scene has ${state.houses.length} crab houses, not 3`);
check(state.houses.every((house) => house.triangles > 900), "a crab house has no crab geometry");
check(state.houses.every((house) => house.legs.length === 8), "a crab house has no eight legs");
check(state.houses.every((house) => house.legs.every((leg) => leg.knee !== null)), "a crab house has a leg without a knee");
check(state.houses.every((house) => house.eyes.length === 2), "a crab house has no two eyes");
check(state.houses.every((house) => house.claws.length === 2), "a crab house has no two pincers");
// the rig must be a real hierarchy: every joint sits on a finite place
check(
  state.houses.every((house) => house.pivot.every((v) => Number.isFinite(v))),
  "a crab house has no place on the ground",
);
check(
  state.houses.every((house) => Number.isFinite(house.depth) && house.depth > 0.5),
  "a crab house has no depth",
);
check(
  state.houses.every((house) => house.legs.every((leg) => Number.isFinite(leg.y) && Number.isFinite(leg.x))),
  "a crab house has a leg with no pose",
);
// the house stands on the sand of its own spot
check(
  state.houses.every((house) => Math.abs(house.pivot[1] - house.ground) < 0.05),
  "a crab house does not stand on the sand",
);

check(
  state.houses.some(house => house.groundUp && Math.hypot(house.groundUp[0], house.groundUp[2]) > 0.12),
  "crab houses stay vertical on sloped terrain",
);

/* 2 - the player comes close: the crab bolts */
await place(home.x + 10, home.z);
await step(0.2);
state = await read();
check(state.crabs[0].phase !== "home", "the crab did not notice the player");
shots.push(await shot("02-crab-runs", 0));

/* 3 - the crab hides */
state = await untilPhase(0, "buried");
check(state.crabs[0].sink > 0.9, "the buried crab is not under the sand");
const buriedHouse = state.houses[0];
check(buriedHouse.pivotVisible, "the hidden crab house disappeared instead of sinking");
// the house screwed itself into the sand: it sits a whole depth below the ground
check(
  buriedHouse.ground - buriedHouse.pivot[1] > buriedHouse.depth * 0.8,
  `the hidden crab house did not sink (it is at ${buriedHouse.pivot[1]}, the ground is at ${buriedHouse.ground})`,
);
shots.push(await shot("03-crab-under-the-sand", 0));

/* 4 - the crab comes up somewhere else and waits */
state = await untilPhase(0, "exposed");
check(state.crabs[0].sink < 0.01, "the surfaced crab is still under the sand");
const exposedHouse = state.houses[0];
check(exposedHouse.markerVisible, "the marker of a waiting crab is missing");
// it came up again: the house stands on the sand of its new place
check(
  Math.abs(exposedHouse.pivot[1] - exposedHouse.ground) < 0.05,
  `the surfaced crab house did not come up (it is at ${exposedHouse.pivot[1]}, the ground is at ${exposedHouse.ground})`,
);
shots.push(await shot("04-crab-above-the-sand", 0));

/* 5 - the player catches it */
await place(state.crabs[0].x, state.crabs[0].z);
await step(0.1);
state = await read();
check(state.prompt === "E — поймать краба", `the prompt is "${state.prompt}"`);
shots.push(await shot("05-catch-prompt", 0));
await tapKey("KeyE");
await step(0.2);
state = await read();
check(state.crystals[0] === true, "the crab was not caught");
check(state.crabs[0].phase === "caught", "the crab came back");
check(state.houses[0].markerVisible === false, "the marker of a caught crab is still there");
shots.push(await shot("06-caught", 0));

/* 6 - the save kept it */
const saved = await page.evaluate(() => {
  const { seed } = window.__BCM_ISLAND_QA__.sim;
  const key = seed ? "desert-island-v1-" + seed.toString(16) : "desert-island-v1";
  return localStorage.getItem(key);
});
check(saved && JSON.parse(saved).crystals[0] === true, "the save did not keep the caught crab");

/* 7 - the other two crabs are alive and walk */
state = await read();
check(state.crystals[1] === false && state.crystals[2] === false, "a crab was collected on its own");
check(state.crabs[1].phase !== "caught" && state.crabs[2].phase !== "caught", "a crab was caught on its own");

/* 8 - the rig of a running crab really moves */
const before = await read();
await place(before.crabs[1].x + 6, before.crabs[1].z);
await untilPhase(1, ["running", "burrowing", "buried", "surfacing", "exposed"]);
const after = await read();
const legsMoved = after.houses[1].legs.some(
  (leg, i) => Math.abs(leg.y - before.houses[1].legs[i].y) > 0.01 || Math.abs(leg.x - before.houses[1].legs[i].x) > 0.01,
);
check(legsMoved, "the legs of a walking crab do not move");
const kneesMoved = after.houses[1].legs.some(
  (leg, i) => Math.abs((leg.knee ?? 0) - (before.houses[1].legs[i].knee ?? 0)) > 0.005,
);
check(kneesMoved, "the knees of a walking crab do not bend");
const bodyMoved = Math.abs((after.houses[1].bodyY ?? 0) - (before.houses[1].bodyY ?? 0)) > 0.001;
check(bodyMoved, "the carapace of a walking crab does not bob");
shots.push(await shot("07-second-crab-walks", 1));

/* 9 - no errors */
check(pageErrors.length === 0, "page errors: " + pageErrors.join(" | "));
check(consoleErrors.length === 0, "console errors: " + consoleErrors.join(" | "));
check(failedRequests.length === 0, "failed requests: " + failedRequests.join(" | "));
check(badResponses.length === 0, "bad responses: " + badResponses.join(" | "));

await browser.close();
const report = { status: "PASS", url, checks, consoleErrors, pageErrors, failedRequests, badResponses, screenshots: shots };
await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log("CRAB HOUSE QA OK");
