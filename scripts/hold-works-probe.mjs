#!/usr/bin/env node
// IDEA-157, step 5: the Crew of the hold sits at the table and eats, waters, plants, picks, washes the filter and mends with a tool in the hand.
// BCM_WORKS_SHIP=plain (default) or calico; BCM_WORKS_PHONE=1 for 812×375.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-works-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const ship = process.env.BCM_WORKS_SHIP === "calico" ? "calico" : "plain", phone = process.env.BCM_WORKS_PHONE === "1", tag = ship + (phone ? "-phone" : ""), url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/hold-works/", root); await mkdir(out, { recursive: true });
const report = { ship: tag, status: "FAIL", errors: [], seen: {} }, browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: phone ? { width: 812, height: 375 } : { width: 1280, height: 720 } }); page.setDefaultTimeout(30000); page.on("pageerror", (e) => report.errors.push(e.message));
const shot = (name) => page.screenshot({ path: fileURLToPath(new URL(tag + "-" + name + ".png", out)), timeout: 15000 }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0]));
const near = async (name, x) => { const at = await page.evaluate((v) => window.BCMHullDive.worldToScreen(v, -1.2), x); if (at) await page.screenshot({ path: fileURLToPath(new URL(tag + "-" + name + "-near.png", out)), clip: { x: Math.max(0, at.x - 130), y: Math.max(0, at.y - 130), width: 260, height: 220 } }).catch(() => {}); };
await page.addInitScript(() => {
  // One is hungry, one is tired, the bed is empty and the filter is nearly full: all of it begins at once.
  window.BCM_LIFE_SPEED = 0.02; const get = Storage.prototype.getItem, need = (food, rest) => ({ food, rest, toilet: 95 }), ids = ["navigator", "medical", "rig", "engineer", "gunner", "weapons"];
  Storage.prototype.getItem = function (k) { return get.call(this, k) ?? (String(k).startsWith("bcm-hold-life-1:") ? JSON.stringify({ meals: 6, garden: { stage: "empty" }, water: { dirty: 0, bed: 0, filter: 30 },
    needs: Object.fromEntries(ids.flatMap((id, i) => [id, id + "-1", id + "-2"].map((q) => [q, need(i % 2 ? 95 : 44, i % 2 ? 29 : 95)]))) }) : null); };
});
const life = () => page.evaluate(() => window.BCMHullDive.life()), speed = (n) => page.evaluate((v) => { window.BCM_LIFE_SPEED = v; }, n);
const work = async (kind) => {
  await speed(2.5); await page.waitForFunction((k) => window.BCMHullDive.life().works.some((w) => w.doing === k && w.tool && w.hand), kind, { polling: 30 });
  await speed(0.02); await page.waitForTimeout(700); const w = (await life()).works.find((q) => q.doing === kind); report.seen[kind] = w; await shot(kind); await near(kind, w.x); assert.ok(w?.tool && w.hand, kind + ": no tool in the hand"); return w;
};
try {
  if (ship === "calico") {
    await page.goto(url.href, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => !!window.THREE?.GLTFLoader && !!window.BCMHoldLife);
    // The seats as the flight menu gives them: the figures are the cut-out NFTs.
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
  await page.waitForFunction(() => window.BCMHullDive?.life?.()?.figures >= 2); await page.waitForTimeout(1500);
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (await wide.isVisible().catch(() => false)) await wide.click(); await page.waitForTimeout(500);
  const eats = await work("food"); assert.ok(eats.sit > 0.9, "eats standing");
  // Whoever is hungry, tired or at the filter first, the bed is sown, watered and picked in this order.
  await work("water");
  await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 20; p.breach = 0.4; }); await page.waitForFunction(() => window.BCMHullDive.life().pipes.some((q) => q.broken !== null)); await page.evaluate(() => { const p = window.BCMShipDamage.part("stern-low"); p.condition = 100; p.breach = 0; });
  await work("mend");
  // Nobody at work: no hand, no tool, nobody sits.
  await speed(2.5); await page.waitForFunction(() => window.BCMHullDive.life().works.some((w) => ["walk", "idle"].includes(w.doing) && !w.tool && !w.hand && !w.sit), null, { polling: 30 });
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e?.stack || e); report.life = await life().catch(() => null); await shot("failure"); process.exitCode = 1; }
finally { await browser.close(); await writeFile(new URL(tag + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); }
