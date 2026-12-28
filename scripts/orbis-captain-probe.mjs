#!/usr/bin/env node
// IDEA-160 D5: the captain of Orbis is a person from a Crew NFT card, in sight beside the briefing on a wide screen and on a phone.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1], before = process.env.BCM_CAPTAIN_BEFORE === "1";
const out = ".qa-artifacts/orbis-captain"; mkdirSync(out, { recursive: true });
const browser = await chromium.launch(qaBrowser());
try {
  await Promise.all([["wide", 1280, 720], ["phone", 375, 812], ["phone-lying", 812, 375]].map(async ([name, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } }), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => !!window.BCMFirstPlanetConfig);
    await page.evaluate(() => document.querySelector(".bcm-tower").dispatchEvent(new CustomEvent("bcm:tower:planet-ready", { detail: { planet: "orbis", planetSeed: 7, raceSeed: 5, mode: "single" } })));
    const panel = page.locator("[data-orbis-briefing]"); await panel.waitFor({ timeout: 60000 });
    if (before) { await page.waitForTimeout(15000); await page.screenshot({ path: `${out}/${name}-before.png` }); await page.close(); return; }
    await page.waitForFunction(() => window.__BCM_ORBIS_QA__?.captain?.()?.solid, null, { timeout: 150000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/${name}.png` });
    const seen = await page.evaluate(() => window.__BCM_ORBIS_QA__.captain()), box = await panel.boundingBox();
    console.log(name, JSON.stringify(seen), JSON.stringify(box), errors);
    assert.deepEqual(errors, []);
    const face = { x: (seen.face.x + 1) / 2 * width, y: (1 - seen.face.y) / 2 * height };
    assert.ok(face.x > 0 && face.x < width && face.y > 0 && face.y < height, name + ": the face is on the screen");
    assert.ok(!(face.x > box.x && face.x < box.x + box.width && face.y > box.y && face.y < box.y + box.height), name + ": the panel does not cover the face");
    // Her order still gives a ship, and the flight camera takes over.
    await page.locator('[data-orbis-ship="skiff"]').click();
    await page.waitForFunction(() => window.__BCM_ORBIS_QA__.game.state.phase === "fly");
    await page.close();
  }));
  console.log("PASS orbis-captain");
} finally { await browser.close(); }
