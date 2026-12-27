#!/usr/bin/env node
// IDEA-157, step 5: the Crew nobody leads lives on the open deck of the Calico: table, toilet, sleep, a hatch to the garden under the floor.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/calico-deck-life-probe.mjs node scripts/minisim-standalone-qa.mjs   (BCM_LIFE_PHONE=1 for 375×812)
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const phone = process.env.BCM_LIFE_PHONE === "1", tag = phone ? "phone" : "pc", url = new URL(process.argv[process.argv.indexOf("--url") + 1]);
const out = new URL(".qa-artifacts/calico-deck-life/", root); await mkdir(out, { recursive: true });
const report = { tag, status: "FAIL", errors: [], seen: {} }, browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: phone ? { width: 375, height: 812 } : { width: 1280, height: 720 } }); page.setDefaultTimeout(60000); page.on("pageerror", (e) => report.errors.push(e.message));
const file = (name) => fileURLToPath(new URL(tag + "-" + name, out)), life = () => page.evaluate(() => window.BCMCalicoLivingQA()?.life);
const shot = async (name, at) => {
  await page.screenshot({ path: file(name + ".png"), timeout: 20000 }).catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0]));
  const size = page.viewportSize(); if (at) await page.screenshot({ path: file(name + "-near.png"), timeout: 20000, clip: { x: Math.max(0, Math.min(size.width - 300, at.x - 150)), y: Math.max(0, Math.min(size.height - 260, at.y - 150)), width: 300, height: 260 } }).catch(() => {});
};
// The same Crew every time: whoever is not led by the player gets the need in the save, the deck reads it when it opens.
const seen = async (name, ids, what) => {
  // The clock of the life stops while the picture is taken: a slow computer would show the next errand.
  await page.waitForFunction((k) => { const on = window.BCMCalicoLivingQA?.()?.life?.people.some((p) => k.includes(p.doing)); if (on) window.BCM_LIFE_SPEED = 1e-7; return on; }, what, { polling: 60 }); await page.waitForTimeout(700);
  const r = await page.evaluate((k) => { const q = window.BCMCalicoLivingQA(), p = q.life.people.find((p) => k.includes(p.doing)), a = q.actors.find((a) => a.id === p?.id); return p && { ...p, cell: a.cell, restingBunk: a.restingBunk, screen: a.screen, seat: q.life.seat, label: document.querySelector('.calico-crew-label[data-crew-id="' + p.id + '"]')?.dataset.doing }; }, what);
  assert.ok(r, name); report.seen[name] = r; await shot(name, r.screen); console.log(name, r.id, r.word); await page.evaluate(() => { window.BCM_LIFE_SPEED = 1; }); return r;
};
try {
  await page.addInitScript(() => {
    if (localStorage.getItem("probe-seeded")) return; localStorage.setItem("probe-seeded", "1");
    const set = Storage.prototype.getItem;   // whatever ids the roster has, the first look at the save finds these needs
    Storage.prototype.getItem = function (key) {
      const v = set.call(this, key); if (!/^bcm-hold-life-1:/.test(key) || v) return v;
      const ids = ["navigator", "medical", "rig", "weapons"].flatMap((p) => [p, p + "-1", p + "-2"]);
      return JSON.stringify({ meals: 5, garden: { stage: "ripe", t: 60 }, needs: Object.fromEntries(ids.map((id) => [id, /^medical/.test(id) ? { toilet: 5, food: 90, rest: 90 } : /^rig/.test(id) ? { toilet: 90, food: 5, rest: 90 } : /^weapons/.test(id) ? { toilet: 90, food: 90, rest: 5 } : { toilet: 90, food: 90, rest: 90 }])) });
    };
  });
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2 && window.BCMCalicoLivingQA().life);
  // IDEA-160, D4: nobody was chosen, so the default Crew is here by name and with its abilities.
  report.aboard = await page.evaluate(() => { const q = window.BCMCalicoLivingQA(), seats = window.BCMCalicoVoyageCore.rosterFor("calico-evac").map((m) => m.id); return { chosen: !!window.BCMMiniCrewSelection, people: q.actors.map((a) => { const p = window.BCMCrewCore.crewAboard("calico-evac").players.find((c) => c.shipSeat === seats.indexOf(a.id)); return { name: p.name, skills: window.BCMHoldLife.readCrew(p).skills, label: document.querySelector('.calico-crew-label[data-crew-id="' + a.id + '"]')?.textContent }; }) }; });
  for (const p of report.aboard.people) { assert.ok(p.label?.includes(p.name), JSON.stringify(p)); assert.ok(Object.values(p.skills).some((n) => n > 0), p.name); }
  report.start = await life(); assert.deepEqual(report.start.fixtures.map((f) => f.kind).sort(), ["table", "wc"]); await page.locator("[data-calico-direct-toggle]").click(); await page.waitForTimeout(900); await shot("start");
  const food = await seen("food", null, ["food"]); assert.equal(food.seat, true); assert.equal(food.shown, true); assert.ok(food.label);
  const wc = await seen("toilet", null, ["toilet"]).catch(async (e) => { report.stuck = await life(); throw e; }); assert.equal(wc.shown, false);
  const rest = await seen("rest", null, ["rest"]); assert.ok(rest.mat || rest.restingBunk); assert.equal(rest.shown, true);
  const below = await seen("below", null, ["harvest", "plant", "water", "clean"]); assert.equal(below.below, true); assert.equal(below.shown, false);
  // The hold takes the same life over, and the deck gets it back.
  await page.waitForTimeout(500); const before = await life(); await page.locator("[data-calico-hold-entry]").click(); await page.waitForFunction(() => window.BCMHullDive?.life?.()?.people?.length);
  const hold = await page.evaluate(() => { const l = window.BCMHullDive.life(); return { meals: l.meals, people: l.people.map((p) => ({ id: p.id, needs: p.needs })) }; }); report.hold = hold;
  let shared = 0; for (const p of hold.people) { const was = before.people.find((q) => q.id === p.id); if (!was) continue; shared += 1; assert.ok(Math.abs(was.needs.rest - p.needs.rest) < 12 || p.needs.rest > was.needs.rest, p.id + " came to the hold with other needs: " + was.needs.rest + " / " + p.needs.rest); } assert.ok(shared > 0); await shot("hold");
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e.stack || e); report.last = await life().catch(() => null); await shot("failure"); throw e; }
finally { await writeFile(file("report.json"), JSON.stringify(report, null, 1)); await browser.close(); }
console.log("PASS deck life", tag);
