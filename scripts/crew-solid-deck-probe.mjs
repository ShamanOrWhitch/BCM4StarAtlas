#!/usr/bin/env node
// IDEA-160 (owner 27.12.2026): on the deck of the Calico walk the player's own Crew, built from their NFT cards, whoever's wallet it is.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/crew-solid-deck-probe.mjs node scripts/minisim-standalone-qa.mjs
//   BCM_CREW_FILE=<json: [{ name, species, sex, image }]> takes other people than the first of the roster.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]), out = new URL(".qa-artifacts/crew-solid-deck/", root); await mkdir(out, { recursive: true });
const people = process.env.BCM_CREW_FILE ? JSON.parse(await readFile(process.env.BCM_CREW_FILE, "utf8")) : JSON.parse(await readFile(new URL("mini-sim/assets/crew-roster.json", root), "utf8")).slice(0, 5);
const report = { status: "FAIL", errors: [] }, browser = await chromium.launch({ ...qaBrowser() }), context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage(); page.setDefaultTimeout(30000); page.on("pageerror", (e) => report.errors.push(e.message));
const file = (name) => fileURLToPath(new URL(name, out));
const open = async () => {
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.BCMCrewCore?.crewSolid && window.BCMiniSimAPI?.getRuntime);
  await page.evaluate((list) => { const ship = window.BCMShipDamage?.shipInfo?.().id || window.BCMiniSimAPI.getRuntime().ship; window.BCMMiniCrewSelection = { shipId: ship, players: list.map((p, i) => ({ ...p, shipSeat: i })) }; }, people);
  console.log("page is ready");   await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.crewFigures?.length >= 2);
  console.log("deck is open"); const from = Date.now(); await page.waitForFunction(() => window.BCMCalicoLivingQA().crewFigures.every((f) => f.solid || f.error), null, { timeout: 90000, polling: 200 });
  return { ms: Date.now() - from, crew: await page.evaluate(() => window.BCMCalicoLivingQA().crewFigures) };
};
try {
  report.first = await open(); console.log("first", JSON.stringify(report.first));
  assert.ok(report.first.crew.every((f) => f.solid), "everybody is built from the card: " + JSON.stringify(report.first.crew));
  await page.waitForTimeout(800); await page.screenshot({ path: file("deck.png") });
  await page.mouse.move(640, 360); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(60); } await page.waitForTimeout(900); await page.screenshot({ path: file("near.png") });
  await page.waitForTimeout(1500);   // the browser keeps them
  report.second = await open(); console.log("second", report.second.ms, "ms");
  assert.ok(report.second.crew.every((f) => f.solid)); assert.ok(report.second.ms < Math.max(2500, report.first.ms * .7), "the second time they come from the browser's store");
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e.stack || e); await page.screenshot({ path: file("failure.png") }).catch(() => {}); throw e; }
finally { await writeFile(file("report.json"), JSON.stringify(report, null, 1)); await browser.close(); }
console.log("PASS crew on the deck");
