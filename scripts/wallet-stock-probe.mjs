#!/usr/bin/env node
// IDEA-160, D3 in the running game: the wallet's tokens and the game's own stock are two lists in the menu and two counts in the hold.
// The wallet server is answered here, no real wallet is read. BCM_STOCK_VIEW=desktop (default) or phone.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/wallet-stock-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url), { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const phone = process.env.BCM_STOCK_VIEW === "phone", view = phone ? "phone" : "desktop", url = process.argv[process.argv.indexOf("--url") + 1];
const out = new URL(".qa-artifacts/wallet-stock/", root); await mkdir(out, { recursive: true });
const report = { view, status: "FAIL", errors: [] }, browser = await chromium.launch({ ...qaBrowser() });
const context = await browser.newContext(phone ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
const page = await context.newPage(); page.setDefaultTimeout(40000); page.on("pageerror", (e) => report.errors.push(e.message));
const shot = (name) => page.screenshot({ path: fileURLToPath(new URL(view + "-" + name + ".png", out)) });
const press = (loc) => (phone ? loc.tap() : loc.click());
const owner = "1".repeat(43), item = (mint, name, amount) => ({ mint, name, amount, kind: "resource" });
await page.route("**/api/wallet-scan", (route) => route.fulfill({ json: { owner, items: [
  item("foodQJAztMzX1DKpLaiounNe2BDMds5RNuPC6jsNrDG", "Food", 12500), item("fueL3hBZjLLLJHiFH9cqZoozTG3XQZ53diwFPwbzNim", "Fuel", 8400),
  item("ammoK8AkX2wnebQb35cDAZtTkvsXQbi82cGeTnUvvfK", "Ammunition", 730), item("tooLsNYLiVqzg8o4m3L2Uetbn62mvMWRqkog6PQeYKL", "Toolkit", 120)] } }));
await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded" });
  await press(page.locator(".bcm-mini-sim-start").first());
  assert.equal(await page.locator("[data-crew-stock]").isVisible(), false, "a wallet list before any wallet was read");
  await page.locator("[data-crew-address]").fill(owner); await press(page.locator("[data-crew-scan]"));
  await page.locator('[data-stock="wallet"]').waitFor(); await page.locator("[data-crew-stock]").scrollIntoViewIfNeeded();
  report.wallet = await page.locator('[data-stock="wallet"] b').allTextContents(); report.game = await page.locator('[data-stock="game"] b').allTextContents();
  assert.deepEqual(report.wallet.map((t) => Number(t.replace(/\D/g, ""))), [12500, 8400, 730, 120]); assert.deepEqual(report.game, ["3"]);
  const box = await page.locator("[data-crew-stock]").evaluate((e) => ({ wide: e.scrollWidth - e.clientWidth, launch: document.querySelector("[data-crew-start]").getBoundingClientRect().bottom - innerHeight }));
  assert.ok(box.wide <= 1 && box.launch <= 0, JSON.stringify(box)); await shot("1-menu");
  await press(page.locator("[data-crew-start]").first());
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive);
  await page.waitForTimeout(1500); await page.keyboard.press("u");
  await page.waitForFunction(() => window.BCMHullDive?.life?.()?.figures >= 1);
  const wide = page.getByText("НА ВЕСЬ ЭКРАН", { exact: false }).first(); if (await wide.isVisible().catch(() => false)) await press(wide);
  const read = () => page.evaluate(() => ({ hold: document.querySelector("[data-hull-weld]").textContent, wallet: document.querySelector("[data-hull-wallet]").textContent, status: document.querySelector("[data-hull-status]").textContent, cargo: { ...window.BCMShipDamage.cargo(), log: 0 } }));
  await page.waitForFunction(() => /120\/120/.test(document.querySelector("[data-hull-wallet]")?.textContent || "")); await page.waitForTimeout(1200);
  report.before = await read(); assert.match(report.before.hold, /В ТРЮМЕ: TOOLKITS 3/); assert.match(report.before.wallet, /КОШЕЛЁК/); assert.doesNotMatch(report.before.hold, /кошел/i); await shot("2-hold");
  const edge = await page.locator("[data-hull-wallet]").evaluate((e) => { const r = e.getBoundingClientRect(), p = document.querySelector("#bcm-hull-dive").getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1 && r.bottom <= p.bottom + 1; });
  assert.ok(edge, "the wallet's count is outside the hold window");
  // The hold runs out: the game counts on, the wallet's number of tokens stays.
  await page.evaluate(() => { const D = window.BCMShipDamage; D.setPartySource?.(null); D.cargo().toolkits = 0; D.part("nose-low").condition = 60; for (let i = 0; i < 12; i++) D.repair("nose-low", 0.1); });
  await page.waitForTimeout(400); report.after = await read(); await shot("3-counted");
  assert.equal(report.after.cargo.wallet, 120); assert.ok(report.after.cargo.walletSpent > 0); assert.match(report.after.wallet, new RegExp("TOOLKIT " + (120 - report.after.cargo.walletSpent) + "/120"));
  assert.deepEqual(report.errors, []); report.status = "PASS";
} catch (e) { report.failure = String(e.stack || e); await shot("failure").catch(() => {}); process.exitCode = 1; }
await writeFile(new URL(view + ".json", out), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); await browser.close();
