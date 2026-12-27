#!/usr/bin/env node
// Owner 27.12.2026: K in flight is the ship from above, nearer, and the turn into its section; K again turns back. The small hold over the flight grows with K.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/calico-unfold-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url") + 1]), out = new URL(".qa-artifacts/calico-unfold/", root); await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() }), page = await browser.newPage({ viewport: { width: 1000, height: 580 } }), errors = [], t0 = Date.now();
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + "s", ...a), shot = (n) => page.screenshot({ path: fileURLToPath(new URL(n + ".png", out)) });
page.setDefaultTimeout(45000); page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.route("**/*", (r) => new URL(r.request().url()).origin === url.origin && r.request().resourceType() !== "media" ? r.continue() : r.abort());
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await page.locator("[data-calico-entry=start]").click(); await page.locator("[data-calico-living-menu]").click(); await page.locator("[data-voyage-action=helm]").click(); await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running); say("flight");
  // The pictures of the turn come from the deck itself, so a slow machine misses none.
  await page.evaluate(() => { window.turns = []; document.addEventListener("bcm:calico-turn-frame", (e) => { const d = e.detail; if (!window.turns.some((t) => t.direction === d.direction && Math.abs(t.progress - d.progress) < .3)) { const c = document.createElement("canvas"); c.width = 640; c.height = 371; c.getContext("2d").drawImage(d.canvas, 0, 0, 640, 371); window.turns.push({ direction: d.direction, progress: d.progress, image: c.toDataURL("image/jpeg", .85) }); } }, true); });
  await page.keyboard.press("k");
  const hold = page.locator("#bcm-hull-dive"); await hold.waitFor(); say("section"); await page.waitForTimeout(1200); await shot("2-section");
  assert.ok(await hold.evaluate((n) => n.getBoundingClientRect().width) >= 1000, "the section fills the screen");
  await page.keyboard.press("k"); await hold.waitFor({ state: "detached" }); await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors?.length); await page.waitForTimeout(600); await shot("3-deck"); say("deck again");
  const turns = await page.evaluate(() => window.turns); for (const [i, t] of turns.entries()) await writeFile(new URL("1-turn-" + i + "-" + t.direction + ".jpg", out), Buffer.from(t.image.split(",")[1], "base64"));
  say(turns.map((t) => t.direction + " " + t.progress.toFixed(2)).join(", "));
  assert.ok(turns.some((t) => t.direction === "deck-to-side") && turns.some((t) => t.direction === "side-to-deck"), "both turns were painted");
  await page.waitForTimeout(1500); assert.equal(await hold.count(), 0, "it does not turn by itself again");
  await page.keyboard.press("Escape"); await page.locator("dialog[data-calico-deck][open]").waitFor({ state: "detached" });
  await page.keyboard.press("u"); await hold.waitFor(); const small = await hold.evaluate((n) => n.getBoundingClientRect().width); assert.ok(small < 800, "over the flight a small window: " + small);
  await page.keyboard.press("k"); await page.waitForFunction(() => document.getElementById("bcm-hull-dive")?.getBoundingClientRect().width > 990); await shot("4-grown"); say("small window grew");
  assert.deepEqual(errors, []); console.log("PASS the ship unfolds");
} catch (e) { await shot("failure").catch(() => {}); console.log("FAIL", String(e.stack || e).slice(0, 900), errors); process.exitCode = 1; }
finally { await browser.close(); }
