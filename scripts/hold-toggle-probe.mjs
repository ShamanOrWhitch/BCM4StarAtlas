#!/usr/bin/env node
// Owner 07.12.2026: "Из игры в трюме на джойстике не выйти, она должна закрываться на ту же кнопку, как и открываться".
// The hold opens on U / R3 in flight; the same U / R3 must close it. Played with the keyboard and a mock pad.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-toggle-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-toggle");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], checks: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
const check = (name, ok, actual) => {
  report.checks.push({ name, ok: !!ok, actual });
  if (!ok) throw new Error(name + "; actual=" + JSON.stringify(actual));
};
const holdOpen = () => page.evaluate(() => !!document.getElementById("bcm-hull-dive"));
try {
  await page.addInitScript(() => {
    const pad = { id: "BCM QA pad (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", timestamp: 0,
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__qaPadSet = (i, down) => { pad.buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 }; pad.timestamp += 1; };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  const tapPad = async (i, hold = 200) => {
    await page.evaluate((i) => window.__qaPadSet(i, true), i);
    await page.waitForTimeout(hold);
    await page.evaluate((i) => window.__qaPadSet(i, false), i);
    await page.waitForTimeout(700);
  };

  const opened = () => page.waitForFunction(() => !!document.getElementById("bcm-hull-dive"), null, { timeout: 60000 }); // the Calico hold loads its ship first
  await page.keyboard.press("u"); await page.keyboard.press("u"); await page.waitForTimeout(6000);
  check("U again while it loads cancels the opening", !(await holdOpen()), null);
  await page.keyboard.press("u");
  await opened(); await page.waitForTimeout(500);
  check("U opens the hold", await holdOpen(), null);
  await page.keyboard.press("u");
  await page.waitForTimeout(900);
  check("U closes the hold", !(await holdOpen()), null);

  await page.waitForTimeout(600);
  await page.evaluate(() => window.__qaPadSet(11, true)); await opened(); await page.waitForTimeout(400); // held a while: the opening press must not close it again
  await page.evaluate(() => window.__qaPadSet(11, false)); await page.waitForTimeout(700);
  check("R3 opens the hold and holding it does not close it", await holdOpen(), null);
  // The picture is evidence, not a check: on CI run 48196446443 it timed out after 30 s
  // while the hold logic had passed, and failed the whole probe.
  await page.screenshot({ path: resolve(out, "01-open.png"), timeout: 10000 })
    .catch((e) => console.log("screenshot skipped:", String(e.message).split("\n")[0]));
  await tapPad(11);
  check("R3 again closes the hold", !(await holdOpen()), null);
  await page.waitForTimeout(500);
  check("closing with R3 does not reopen the hold", !(await holdOpen()), null);
  check("no page errors", !report.errors.length, report.errors);
  report.status = "PASS";
} catch (e) {
  report.failure = String(e && e.message || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, failure: report.failure, checks: report.checks.map((c) => (c.ok ? "ok " : "FAIL ") + c.name) }, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
