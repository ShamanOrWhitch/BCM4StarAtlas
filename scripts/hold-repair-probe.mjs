#!/usr/bin/env node
// Probe (IDEA-045, owner 30.11.2026: a proper damage and repair mechanic inside the ship, with toolkits): the ship
// takes two hits on the nose (a breach in the low plate) and one in the middle; the hold opens; the first crew member
// leaves the helm (X) and holds repair (F) at the breach. The breach must close and the plate be welded, one toolkit
// per HP (a whole plate of a small ship is 30 HP); the plate be
// welded up; the nose must lose air while the breach is open; the page must load the ship core.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-repair-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-repair");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
const report = { errors: [], console: [], steps: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") report.console.push(m.text().slice(0, 200)); });
const state = () => page.evaluate(() => {
  const D = window.BCMShipDamage;
  const p = (id) => D.part(id);
  return {
    hull: Math.round(D.effects().hull),
    maxHp: D.maxHp(),
    hp: D.hp(),
    plates: D.ship().parts.filter(p=>p.kind==="plate").map(p=>({id:p.id,condition:p.condition,breach:p.breach})),
    progress: (()=>{const p=document.querySelector("[data-hull-repair-progress]");return p && !p.hidden ? {part:p.dataset.part,value:p.value} : null;})(),
    toolkits: D.cargo().toolkits,
    noseLow: { condition: Math.round(p("nose-low").condition), breach: +p("nose-low").breach.toFixed(2) },
    gun: Math.round(p("gun").condition),
    air: D.ship().rooms.map((r) => +r.air.toFixed(2)),
    status: document.querySelector("#bcm-hull-dive [data-hull-status]")?.textContent || "",
  };
});

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive && !!window.BCMiniSimAPI?.getRuntime()?.ship, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  report.coreLoaded = await page.evaluate(() => !!window.BCMShipDamage);
  if (!report.coreLoaded) throw new Error("the page does not load ship-damage-core.js");
  await page.evaluate(() => {
    const D = window.BCMShipDamage;
    D.reset();
    // 1 toolkit = 1 HP (owner 30.11.2026). The ship flown sets its class (Calico Evac by default); a whole plate is
    // a sixth of its HP. 100 toolkits are enough for one plate of any ship up to medium.
    D.cargo().toolkits = 100;
    D.setPartySource?.(null);
    D.hit({ z: -1, power: 50, side: "low" });
    D.hit({ z: -1, power: 50, side: "low" });
    D.hit({ z: 0, power: 30, side: "high" });
    window.__holdRepairFlightShip = window.BCMiniSimAPI.getRuntime().ship;
  });
  // A direct view open bypasses the Warp host's hullOpen flag; U then invokes entry, not exit.
  // Exercise the same public entry/exit as scripts/hold-toggle-probe.mjs, not a test-only view.
  const damaged = await state();
  const damagedHull = "HULL " + damaged.hull + "%";
  await page.waitForFunction(s => document.querySelector(".bcm-mini-sim-status")?.textContent.includes(s), damagedHull, {timeout:15000});
  await page.keyboard.press("u");
  await page.waitForFunction(() => !!document.getElementById("bcm-hull-dive") && document.querySelector(".bcm-mini-sim")?.classList.contains("bcm-hull-interior-active"));
  await page.waitForTimeout(1200);
  const panel = await page.locator("#bcm-hull-dive").boundingBox();
  report.panel = panel;
  report.cabinLayout = await page.evaluate(() => {
    const h = document.getElementById("bcm-hull-dive");
    const rect = n => n.getBoundingClientRect();
    const box = rect(h), header = rect(h.querySelector("[data-hull-header]")), footer = rect(h.querySelector("[data-hull-footer]"));
    const controls = h.querySelector("[data-hull-controls]");
    const panda = document.querySelector(".bcm-comic-dialog-operator:not([hidden])");
    const p = panda && rect(panda);
    return { kind: h.dataset.hullInput, controlsHidden: getComputedStyle(controls).display === "none",
      reserved: header.bottom - box.top + (footer.height ? box.bottom - footer.top : 0), height: box.height, readings: footer.height,
      pandaOverlaps: !!(p && p.left < box.right && p.right > box.left && p.top < box.bottom && p.bottom > box.top) };
  });
  if (!report.cabinLayout.controlsHidden || report.cabinLayout.pandaOverlaps ||
      report.cabinLayout.readings || report.cabinLayout.reserved >= report.cabinLayout.height * 0.35)
    throw new Error("Hull gameplay obstructed: " + JSON.stringify(report.cabinLayout));
  await page.waitForFunction(()=>{const s=window.BCMHullDive?.kit()?.sections;
    const plan=window.BCMCalicoDeckCore.holdPlan(window.BCMShipDamage.shipInfo()).flatMap(z=>z.rooms);   // each ship has its own rooms
    return plan.length>=3&&s?.length===plan.length&&s.every((r,i)=>r.room===plan[i]&&r.floorLoaded&&r.wallLoaded);});
  report.sections=await page.evaluate(()=>window.BCMHullDive.kit().sections);
  report.steps.push({ at: "open", ...(await state()) });
  await page.screenshot({ path: resolve(out, "01-breach.png") });
  await page.waitForTimeout(3000);
  report.steps.push({ at: "3 s, breach open", ...(await state()) });
  await page.keyboard.press("x");
  await page.waitForTimeout(400);
  await page.keyboard.down("f");
  await page.waitForFunction(()=>{
    const ring=document.querySelector('[data-hull-work="nose-low"]:not([hidden])');
    const p=window.BCMHullDive.partScreen("nose-low"),b=ring?.getBoundingClientRect();
    return b&&Math.hypot(b.left+b.width/2-p.x,b.top+b.height/2-p.y)<6;
  });
  await page.screenshot({path:resolve(out,"01b-work-ring.png")});
  let closedAt = 0, weldedAt = 0, sawProgress = false;
  for (let i = 1; i <= 120 && !weldedAt; i += 1) {
    await page.waitForTimeout(1000);
    const s = await state();
    if (s.progress?.part === "nose-low" && s.progress.value > 0) sawProgress = true;
    if (!closedAt && s.noseLow.breach === 0) {
      closedAt = i;
      report.steps.push({ at: "breach closed after " + i + " s", ...s });
      await page.screenshot({ path: resolve(out, "02-closing.png") });
    }
    if (s.plates.find(p => p.id === "nose-low").condition >= 100) weldedAt = i;
  }
  await page.keyboard.up("f");
  report.steps.push({ at: "plate welded after " + weldedAt + " s", ...(await state()) });
  await page.screenshot({ path: resolve(out, "03-welded.png") });
  // The readings are on the whole screen only (BUG-119); there they fold into lines and none runs off the right edge.
  await page.locator("[data-hull-size]").click(); await page.waitForTimeout(400);
  const footer = await page.evaluate(() => {
    const el = document.querySelector("#bcm-hull-dive [data-hull-footer]");
    return { over: el.scrollWidth - el.clientWidth, right: el.getBoundingClientRect().right,
      ends: [...el.children].filter((s) => s.getClientRects().length).map((s) => s.getBoundingClientRect().right) };
  });
  if (footer.over > 1 || footer.ends.some((x) => x > footer.right + 1)) throw new Error("the hold readings are cut off: " + JSON.stringify(footer));
  const [a, b] = report.steps;
  const z = report.steps[report.steps.length - 1];
  const markers = await page.evaluate(() => window.BCMShipDamage.ship().parts.filter(p => p.kind === "plate").map(p => ({ id:p.id, condition:p.condition, breach:p.breach, marker:window.BCMHullDive.partScreen?.(p.id) })));
  await page.keyboard.press("u");
  await page.waitForFunction(() => !document.getElementById("bcm-hull-dive") && !document.querySelector(".bcm-mini-sim")?.classList.contains("bcm-hull-interior-active"));
  const expectedHull = "HULL " + z.hull + "%";
  await page.waitForFunction(s => document.querySelector(".bcm-mini-sim-status")?.textContent.includes(s), expectedHull, {timeout:15000});
  const flightHud = await page.locator(".bcm-mini-sim-status").textContent();
  report.checks = {
    selectedPlateOnly: a.plates.filter(p=>p.breach>0).length===1 && a.plates.every(p=>p.id==="nose-low" || p.condition===z.plates.find(q=>q.id===p.id).condition),
    healthyMarkersHidden: markers.filter(p=>p.condition===100 && p.breach===0).length===5 && markers.filter(p=>p.condition===100 && p.breach===0).every(p=>p.marker && !p.marker.visible),
    damagedMarkerVisible: markers.some(p=>p.id==="hold-high" && p.condition===40 && p.marker?.visible),
    compactPanel: !!panel && panel.width<=722 && panel.height<=367 && panel.x>=0 && panel.y>=0 && panel.x+panel.width<=1280 && panel.y+panel.height<=720,
    visibleRepairProgress: sawProgress,
    flightHullRecovered: z.hp>a.hp && z.hull>damaged.hull && flightHud.includes(expectedHull),
    sameFlightShip: await page.evaluate(() => window.BCMiniSimAPI.getRuntime().ship===window.__holdRepairFlightShip),
    breachAtStart: a.noseLow.breach > 0,
    noseLosesAir: b.air[0] < a.air[0],
    closed: closedAt > 0,
    welded: weldedAt > 0,
    spentHpInToolkits: Math.abs((100 - z.toolkits) - z.maxHp / 6) <= 1.01, // a whole plate: a sixth of the ship's HP
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
