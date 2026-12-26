#!/usr/bin/env node
// IDEA-157, step 5: the damage-control party of the Calico hold works with a tool in the hand: extinguisher, torch, wrench, hand pump.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-party-probe.mjs node scripts/minisim-standalone-qa.mjs   (BCM_PARTY_PHONE=1 for 812×375, BCM_PARTY_SHIP=plain for a ship without the open deck)
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const phone = process.env.BCM_PARTY_PHONE === "1", plain = process.env.BCM_PARTY_SHIP === "plain", tag = (plain ? "plain-" : "") + (phone ? "phone" : "pc"), url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/hold-party/", root); await mkdir(out, { recursive: true });
const report = { tag, status: "FAIL", errors: [], seen: {} }, browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: phone ? { width: 812, height: 375 } : { width: 1280, height: 720 } }); page.setDefaultTimeout(25000); page.on("pageerror", (e) => report.errors.push(e.message));
const shot = (name, clip) => page.screenshot({ path: fileURLToPath(new URL(tag + "-" + name + ".png", out)), timeout: 15000, ...(clip && { clip }) }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0]));
// One trouble at a time, held at the same strength until the picture is taken; everything else is whole.
const trouble = (which) => page.evaluate((w) => {
  clearInterval(window.__party); const D = window.BCMShipDamage;
  const set = () => {
    D.cargo().toolkits = 50; D.ship().rooms.forEach((r) => { r.fire = 0; r.water = 0; r.smoke = 0; r.air = 1; }); D.ship().parts.forEach((p) => { if (w?.part !== p.id) { p.condition = 100; p.breach = 0; p.patched = false; p.work = 0; } });
    if (w?.part) { const p = D.part(w.part); p.condition = 30; if (p.kind === "plate") { p.breach = 0.3; p.work = 0; } }
    if (w?.fire !== undefined) { D.ship().rooms[w.fire].fire = 0.5; D.ship().rooms[w.fire].suppressant = 1; }
    if (w?.water !== undefined) D.ship().rooms[w.water].water = 0.35;
  };
  set(); if (w) window.__party = setInterval(set, 60);
}, which);
const work = async (name, which, tool) => {
  await trouble(which); await page.waitForFunction((t) => window.BCMHullDive.life().works.some((w) => w.doing === "alarm" && w.tool === t && w.hand), tool, { polling: 50 });
  // A press on the alarm brings the camera to the stern.
  if (["stern-low", "life"].includes(which.part)) await page.keyboard.press("j"); await page.waitForTimeout(1300); const w = await page.evaluate((t) => window.BCMHullDive.life().works.find((q) => q.doing === "alarm" && q.tool === t), tool); assert.ok(w, name + ": the tool is gone"); report.seen[name] = w; console.log(name, Math.round(performance.now() / 1000) + " s");
  const at = await page.evaluate((x) => window.BCMHullDive.worldToScreen(x, -0.6), w.x), size = page.viewportSize();
  await shot(name); if (at) await shot(name + "-near", { x: Math.max(0, Math.min(size.width - 360, at.x - 180)), y: Math.max(0, Math.min(size.height - 340, at.y - 170)), width: 360, height: 340 });
};
try {
  if (plain) {
    await page.addInitScript(() => { window.GALIA_FLEET = { ships: [{ name: "Packlite", quantity: 1 }] }; });
    await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
    await page.goto(url.href + (url.search ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded" });
    await page.locator(".bcm-mini-sim-start").first().click(); await page.locator("[data-crew-start]").first().click();
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive && window.BCMiniSimAPI?.getRuntime().running && !!window.BCMShipDamage?.shipInfo().id); // a slow computer names the ship later than it opens the game
    // Before the hold is even opened: the ship's own clock sends them.
    report.ship = await page.evaluate(() => window.BCMShipDamage.shipInfo()); assert.equal(report.ship.id, "packlite");
    await trouble({ part: "stern-low" }); await page.waitForFunction(() => window.BCMShipDamage.partyState().some((w) => w.part === "stern-low")); report.flight = await page.evaluate(() => window.BCMShipDamage.partyState()); await shot("flight");
    await trouble(null); await page.keyboard.press("u");
  } else {
  await page.goto(url.href, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => !!window.THREE?.GLTFLoader && !!window.BCMHoldLife);
  const rows = JSON.parse(await readFile(new URL("mini-sim/assets/crew-roster.json", root), "utf8")), major = (t) => rows.find((r) => r.characteristics.aptitudes[t] === 50);
  const seats = ["Flight", "Medical", "Engineering", "Hospitality", "Science", "Command", "Fitness"].map((t, shipSeat) => ({ ...major(t), shipSeat }));
  await page.evaluate((players) => { window.BCMMiniCrewSelection = { source: "default", shipId: "calico-evac", players, maxPlayers: players.length }; }, seats);
  await page.locator('[data-calico-entry="start"]').click(); await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
  // BUG-125: every button of the deck is reachable with a finger, nothing lies over it.
  report.covered = await page.evaluate(() => [...document.querySelectorAll(".bcm-calico-living-open button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height && getComputedStyle(b).visibility !== "hidden" && !b.disabled; })
    .filter((b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return t && t !== b && t.tagName === "BUTTON"; }).map((b) => b.textContent.trim())); await shot("deck"); assert.deepEqual(report.covered, []);
  await page.locator("[data-calico-hold-entry]").click();
  }
  await page.waitForFunction((n) => window.BCMHullDive?.life?.()?.figures >= n, plain ? 1 : 2); await page.waitForTimeout(1200);
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (await wide.isVisible().catch(() => false)) await wide.click(); await page.waitForTimeout(500);
  await work("fire", { fire: 1 }, "extinguisher");
  await work("water", { water: 1 }, "pump");
  await work("high-plate", { part: "hold-high" }, "torch");
  await work("low-plate", { part: "stern-low" }, "torch");
  await work("system", { part: "life" }, "wrench");
  await trouble(null); await page.waitForFunction(() => window.BCMHullDive.life().works.every((w) => w.doing !== "alarm"));
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e?.stack || e); report.life = await page.evaluate(() => ({ life: window.BCMHullDive?.life?.(), party: window.BCMShipDamage?.partyState?.() })).catch(() => null); await shot("failure"); process.exitCode = 1; }
finally { await browser.close(); await writeFile(new URL(tag + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2).slice(0, 5000)); }
