#!/usr/bin/env node
// IDEA-160, step D4: the aptitudes of the Crew NFT in the running hold: the trade over the name, the engineer at the pipe, the cook, the medic at the player.
// BCM_SKILLS_SHIP=calico (default) or plain.   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-skills-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const ship = process.env.BCM_SKILLS_SHIP === "plain" ? "plain" : "calico", url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/hold-skills/", root); await mkdir(out, { recursive: true });
const report = { ship, status: "FAIL", errors: [] }, browser = await chromium.launch({ ...qaBrowser() });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(30000); page.on("pageerror", (e) => report.errors.push(e.message));
const shot = (name) => page.screenshot({ path: fileURLToPath(new URL(ship + "-" + name + ".png", out)), timeout: 15000 }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0]));
await page.addInitScript(() => {
  // Everybody is fed and rested, a harvest waits for the cook, the bed grows.
  window.BCM_LIFE_SPEED = 0.02; const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { return get.call(this, k) ?? (String(k).startsWith("bcm-hold-life-1:") ? JSON.stringify({ meals: 4, raw: 1, garden: { stage: "growing" }, needs: Object.fromEntries(["navigator", "medical", "rig", "engineer", "gunner", "weapons"].map((id) => [id, { food: 95, toilet: 95, rest: 95 }])) }) : null); };
});
const life = () => page.evaluate(() => window.BCMHullDive.life()), until = (test, arg) => page.waitForFunction(test, arg, { polling: 50 }), speed = (n) => page.evaluate((v) => { window.BCM_LIFE_SPEED = v; }, n);
const doing = async (kind, name) => { await speed(3); await until((k) => window.BCMHullDive.life().people.some((p) => p.doing === k), kind); await speed(0.3); await page.waitForTimeout(500); const p = (await life()).people.find((q) => q.doing === kind); (report.seen ||= {})[kind] = p && { id: p.id, faster: p.faster, skills: p.skills }; await shot(name); return p; };
try {
  if (ship === "calico") {
    await page.goto(url.href, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => !!window.THREE?.GLTFLoader && !!window.BCMHoldLife);
    // The seats as the flight menu gives them: real Crew of the default roster, with the trades the hold needs.
    const rows = JSON.parse(await readFile(new URL("mini-sim/assets/crew-roster.json", root), "utf8")), major = (t) => rows.find((r) => r.characteristics.aptitudes[t] === 50);
    const seats = ["Flight", "Medical", "Engineering", "Hospitality", "Science", "Command", "Fitness"].map((t, shipSeat) => ({ ...major(t), shipSeat }));
    await page.evaluate((players) => { window.BCMMiniCrewSelection = { source: "default", shipId: "calico-evac", players, maxPlayers: players.length }; }, seats);
    await page.locator('[data-calico-entry="start"]').click(); await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2); await page.locator("[data-calico-hold-entry]").click();
  } else {
    await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
    await page.goto(url.href + (url.search ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded" });
    await page.locator(".bcm-mini-sim-start").first().click(); await page.locator("[data-crew-start]").first().click();
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive); await page.waitForTimeout(1500); await page.keyboard.press("u");
  }
  await until(() => window.BCMHullDive?.life?.()?.figures >= 1); await page.waitForTimeout(1500);
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (await wide.isVisible().catch(() => false)) await wide.click(); await page.waitForTimeout(700);
  const people = (await life()).people; report.people = people.map((p) => ({ id: p.id, doing: p.doing, skills: p.skills, ocean: p.ocean })); await shot("1-trades");
  assert.ok(people.some((p) => Object.keys(p.skills).length), "no Crew in the hold has a skill");
  const has = (trade) => people.some((p) => p.skills[trade]);
  if (has("Hospitality")) { const p = await doing("cook", "2-cook"); assert.ok(p?.faster > 1); }
  await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 20; p.breach = 0.4; }); await until(() => window.BCMHullDive.life().pipes.some((q) => q.broken !== null)); await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 100; p.breach = 0; });
  { const p = await doing("mend", "3-mend"); if (has("Engineering")) assert.ok(p?.faster > 1, JSON.stringify(p)); }
  // The played Crew is hurt; a medic comes by himself.
  report.hero = await page.evaluate(() => { const D = window.BCMShipDamage, ids = ["pilot", "copilot", "navigator", "medical", "rig", "engineer", "weapons", "gunner"].flatMap((k) => [k, k + "-1", k + "-2"]), id = ids.find((k) => D.isCrewSurvivalClaimed(k)); if (id) D.ship().crewSurvival[id] = { reserveMs: 60000, hpMilli: 40000 }; return id || null; });
  assert.ok(report.hero, "the played Crew has no health record");
  if (has("Medical") && report.hero) { await doing("heal", "4-heal"); await speed(2); await until((id) => window.BCMShipDamage.crewSurvival(id).health >= 65, report.hero); report.health = await page.evaluate((id) => window.BCMShipDamage.crewSurvival(id).health, report.hero); }
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e?.stack || e); report.life = await life().catch(() => null); await shot("failure"); process.exitCode = 1; }
finally { await browser.close(); await writeFile(new URL(ship + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); }
