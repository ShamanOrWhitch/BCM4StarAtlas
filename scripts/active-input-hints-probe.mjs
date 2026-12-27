#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const address = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(address.hostname, "127.0.0.1");
address.searchParams.set("bcm_qa_warp_nodamage", "1");
const browser = await chromium.launch({ ...qaBrowser() });
const results = [];
const settle = () => delay(360);

function check(id, description, passed, actual) {
  const status = passed ? "PASS" : "FAIL";
  results.push(status);
  console.log(status, id, description, JSON.stringify(actual));
}

async function newPage({ allowMedia = false, held = false, hasTouch = false, isMobile = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 740 }, hasTouch, isMobile });
  // The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
  await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
  page.setDefaultTimeout(40000);
  await page.route("**/*", (route) => new URL(route.request().url()).origin !== address.origin ||
    (!allowMedia && route.request().resourceType() === "media") ? route.abort() : route.continue());
  await page.addInitScript((held) => {
    localStorage.setItem("bcm-mini-sim-language", "en");
    const state = { connected: held, button: held ? 16 : -1, axis: 0, reads: 0 };
    window.qaPad = state;
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => {
        state.reads++;
        return state.connected ? [{
          index: 0, id: "QA pad", connected: true, mapping: "standard",
          axes: [state.axis, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, index) => ({
            pressed: index === state.button, value: Number(index === state.button)
          }))
        }] : [];
      }
    });
    window.qaDeviceEvents = [];
    window.addEventListener("bcm:input-device", (event) => window.qaDeviceEvents.push(event.detail));
    window.qaPrevented = 0;
    const prevent = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function () {
      if (new Error().stack.includes("/input-device.js")) window.qaPrevented++;
      prevent.call(this);
    };
    window.qaIntervals = new Set();
    const set = window.setInterval.bind(window);
    const clear = window.clearInterval.bind(window);
    window.setInterval = (...args) => {
      const id = set(...args);
      if (args[1] === 100) window.qaIntervals.add(id);
      return id;
    };
    window.clearInterval = (id) => {
      window.qaIntervals.delete(id);
      return clear(id);
    };
  }, held);
  await page.goto(address.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime()?.scene);
  return page;
}

const pad = (page, values) => page.evaluate((values) => Object.assign(window.qaPad, values), values);
const key = (page, code = "KeyJ") => page.evaluate((code) => {
  window.dispatchEvent(new KeyboardEvent("keydown", { code, key: code.slice(3).toLowerCase(), bubbles: true }));
}, code);
const autoHelp = (page, scene) => page.evaluate((scene) => window.BCMDialogue.showControls(scene), scene);
async function help(page, scene) {
  // Manual help is the real Settings action; auto Panda remains once per mechanic.
  await page.keyboard.press("Enter");
  const settings = page.locator(".bcm-mini-sim-settings");
  await settings.waitFor({state:"visible"});
  await settings.locator('[data-setting="controlLevel"]').selectOption(scene);
  await settings.locator('[data-setting="showControlHint"]').click();
  await settings.waitFor({state:"hidden"});
}
const touch = (page) => page.evaluate(() => {
  window.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, cancelable: true }));
});
const signal = (page) => page.evaluate(() => {
  const device = window.BCMInputDevice;
  return { current: device.current, kind: device.kind, seq: device.seq, changedAt: device.changedAt };
});

// Read a deliberate axis state through the public 10 Hz gate even when WebGL
// stalls the event loop. The optional key follows that sample in the same task.
const sampleAxis = (page, axis, withKey = false) => page.evaluate(({ axis, withKey }) => new Promise((resolve, reject) => {
  const state = window.qaPad;
  const deadline = performance.now() + 10000;
  function attempt() {
    const previous = state.axis;
    const reads = state.reads;
    state.axis = axis;
    // Every rendered frame reads the pad too. On a slow runner those reads kept winning the gate for the whole
    // 10 s, so hold this task until the gate opens again: nothing else can sample in between.
    const from = performance.now();
    let start = from;
    window.BCMInputDevice.now();
    while (state.reads === reads && performance.now() - from < 150) {
      start = performance.now();
      window.BCMInputDevice.now();
    }
    if (state.reads !== reads) {
      if (withKey) window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyJ", key: "j", bubbles: true }));
      resolve(Math.round(performance.now() - start));
    } else {
      state.axis = previous;
      if (start >= deadline) reject(new Error("No gamepad sample through BCMInputDevice.now()"));
      else setTimeout(attempt, 17);
    }
  }
  attempt();
}), { axis, withKey });

async function hint(page) {
  const message = page.locator("[data-dialog-message]").first();
  return await message.isVisible() ? (await message.innerText()).trim() : null;
}

// The hint repaints on its own tick, a beat after the device edge: wait for the copy, then read it.
async function hintMatching(page, re, ms = 4000) {
  const end = Date.now() + ms;
  let text = await hint(page);
  while (!re.test(text || "") && Date.now() < end) {
    await delay(120);
    text = await hint(page);
  }
  return text;
}

async function launch(page) {
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-slot] option:checked").first().waitFor({ state: "attached" });
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().running);
}

async function redCases(page) {
  const initial = await page.evaluate(() => window.BCMInputDevice?.kind ?? null);
  check("R1", "desktop startup exposes the pointer kind", initial === "pointer", initial);
  await launch(page);
  await page.keyboard.press("u");
  const hold = page.locator("#bcm-hull-dive");
  await hold.waitFor();
  await settle();
  const beforeHold = await hintMatching(page, /A\/D walk, F repairs/);
  await pad(page, { connected: true });
  await settle();
  const connected = await hint(page);
  await pad(page, { axis: 0.6 });
  await settle();
  const afterHold = await hintMatching(page, /X takes or leaves a post; A repairs/);
  const holdButton = (await hold.locator("[data-hull-exit]").innerText()).trim();
  check("R2", "open Hull Dive changes from F to gamepad and labels the R3 exit",
    /A\/D walk, F repairs/.test(beforeHold) && beforeHold === connected && /X takes or leaves a post; A repairs/.test(afterHold) && /· R3$/.test(holdButton),
    { before: beforeHold, connected, after: afterHold, exit: holdButton });

  await pad(page, { axis: 0 });
  await page.keyboard.press("u");
  await hold.waitFor({ state: "detached" });
  check("R2b", "closing Hold dismisses only its own Panda hint", !/Hold:/.test(await hint(page) || ""), await hint(page));
  await key(page);
  await settle();
  check("R3a", "automatic flight introduction does not repeat", await autoHelp(page, "flight") === false, await hint(page));
  await help(page, "flight");
  const first = await hint(page);
  await pad(page, { axis: 0.6 });
  await settle();
  const second = await hint(page);
  await key(page);
  await settle();
  const third = await hint(page);
  check("R3", "the same open flight hint changes keyboard → gamepad → keyboard",
    /WASD/.test(first) && /^Gamepad:/.test(second) && /WASD/.test(third),
    { first, second, third });
}

async function planetHintChecks(id) {
  const page = await newPage();
  try {
    await page.setViewportSize({width:812,height:375});
    const island = id === "twinsun";
    await page.waitForFunction(() => !!window.BCMFirstPlanetConfig);
    await page.evaluate(async planet => {
      const cfg = window.BCMFirstPlanetConfig;
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = cfg.styleUrl;
      document.head.append(css);
      await import(cfg.bundleUrl);
      const host = document.createElement("div");
      host.style.cssText = "position:fixed;inset:0;z-index:99999;background:#000";
      document.body.append(host);
      await window.BCMFirstPlanet.mount(host, {planet, planetSeed:7, raceSeed:5, mode:"single"});
    }, id);
    const hint = island ? "[data-island-control-hint]" : "[data-orbis-briefing]";
    const attr = island ? "data-island-input" : "data-orbis-input";
    const read = async kind => {
      const line = page.locator("[" + attr + "='" + kind + "'] " + hint);
      await line.waitFor({state:"visible"});
      await line.scrollIntoViewIfNeeded();
      return line.innerText();
    };
    const initial = await read("pointer");
    // A neutral connection is a baseline, not the first button edge.
    await page.evaluate(() => {
      window.qaPad.connected = true;
      window.dispatchEvent(Object.assign(new Event("gamepadconnected"), {gamepad:navigator.getGamepads()[0]}));
    });
    await settle();
    // Button 16 is sampled by the tracker but does not start the island or choose a ship.
    await pad(page, {button:16});
    const stick = await read("pad");
    await pad(page, {button:-1});
    await page.keyboard.press("j");
    const keys = await read("pointer");
    const keyboard = island ? "W A S D" : "Клик — мышь";
    const gamepad = island ? "R3" : "RT или A";
    check("A8 " + id, "open hints switch both ways without changing screens",
      initial.includes(keyboard) && !initial.includes(gamepad) &&
      stick.includes(gamepad) && !stick.includes(keyboard) && keys === initial,
      {initial,stick,keys});
  } finally {
    await page.close();
  }
}

async function towerChecks() {
  const page = await newPage({allowMedia:true});
  try {
    await page.waitForFunction(() => !!window.BCMTowerAPI?.enter);
    await page.evaluate(() => window.BCMTowerAPI.enter());
    await page.locator('.bcm-tower [data-tower-mode="multi"]').click({timeout:90000});
    const readHelp = async kind => {
      const line = page.locator('.bcm-tower[data-tower-hint-kind="' + kind + '"] .bcm-tower-help:visible');
      await line.waitFor({state:"visible"});
      return line.evaluate(el => {
        const crew = window.BCMCrewCore.createCrewControls();
        crew.gamepad(navigator.getGamepads()[0]);
        return { text:el.innerText, opacity:Number(getComputedStyle(el).opacity), crew:crew.intent().hintKind };
      });
    };
    await pad(page, {connected:true});
    await settle();
    const initial = await readHelp("pointer");
    await pad(page, {axis:0.65});
    const stick = await readHelp("pad");
    await pad(page, {axis:0});
    await page.keyboard.press("a");
    const keys = await readHelp("pointer");
    check("R4", "Tower MULTI shows keyboard → assigned pad → keyboard while still connected",
      /Right Ctrl/.test(initial.text) && /P2 \(геймпад\)/.test(stick.text) &&
      /левый стик/.test(stick.text) && /Right Ctrl/.test(keys.text) && /Right Shift/.test(keys.text) &&
      [initial,stick,keys].every(x => x.opacity > 0), {initial,stick,keys});
    check("A8 Tower/Crew", "Crew control intent follows the visible Tower layout",
      initial.crew === "pointer" && stick.crew === "pad" && keys.crew === "pointer", {initial,stick,keys});
  } finally {
    await page.close();
  }
}

async function desktopChecks(page) {
  const hold = page.locator("#bcm-hull-dive");
  const button = hold.locator("[data-hull-exit]");
  await pad(page, { axis: 0 });
  await settle();
  const initial = await signal(page);
  await pad(page, { axis: 0.2 });
  await settle();
  const drift = await signal(page);
  await pad(page, { axis: 0.5 });
  await settle();
  // At CI tempo the 100 ms poll plus the 150 ms quiet window can land after the fixed settle
  // (run 48192618366: the event arrived, the snapshot was taken first). Wait for it, then assert exactly one edge.
  await page.waitForFunction((seq) => window.BCMInputDevice.seq > seq, initial.seq, { timeout: 4000 }).catch(() => {});
  const threshold = await signal(page);
  const edgeEvent = await page.evaluate(() => window.qaDeviceEvents.at(-1));
  check("A1", "axis 0.2 is silent, 0.5 emits exactly one pad edge",
    drift.seq === initial.seq && threshold.seq === initial.seq + 1 && threshold.changedAt > initial.changedAt &&
    edgeEvent.current === "gamepad" && edgeEvent.kind === "pad" && edgeEvent.seq === threshold.seq,
    { before: initial, drift, threshold, event: edgeEvent });

  await pad(page, { axis: 0 });
  // Settings help itself uses a real mouse click, which selects mouse.
  // Open it before establishing the keyboard baseline for the movement test.
  await help(page, "flight");
  await page.evaluate(() => document.exitPointerLock?.());
  await page.waitForFunction(() => !document.pointerLockElement);
  await page.mouse.move(50, 50);
  await settle();
  await page.keyboard.press("j");
  await settle();
  const beforeMouse = await signal(page);
  await page.mouse.move(55, 50);
  await settle();
  const small = await signal(page);
  await page.mouse.move(95, 50);
  await settle();
  await page.waitForFunction(() => window.BCMInputDevice.current === "mouse", null, { timeout: 4000 }).catch(() => {});
  const intentional = await signal(page);
  check("A3", "5 px is silent, 40 px selects mouse and keeps the keyboard/mouse hint",
    beforeMouse.current === "keyboard" && small.current === "keyboard" && small.seq === beforeMouse.seq && intentional.current === "mouse" &&
    intentional.seq === beforeMouse.seq + 1 && /WASD/.test(await hint(page)),
    { before: beforeMouse, small, intentional });

  const beforeRace = await signal(page);
  const gap = await sampleAxis(page, 0.7, true);
  await settle();
  const race = await signal(page);
  check("A4", "pad and key within 100 ms give one change and keyboard wins",
    gap <= 100 && race.current === "keyboard" && race.seq === beforeRace.seq + 1,
    { gapMs: gap, before: beforeRace, after: race });
  await pad(page, { axis: 0 });
  await settle();

  const intervals = () => page.evaluate(() => window.qaIntervals.size);
  await page.evaluate(() => window.BCMDialogue.hideOperator());
  const idle = await intervals();
  await help(page, "flight");
  const flight = await intervals();
  await page.keyboard.press("u");
  await hold.waitFor();
  await settle();
  const overlap = await intervals();
  await page.evaluate(() => window.BCMDialogue.hideOperator());
  const holdOnly = await intervals();
  await page.keyboard.press("u");
  await hold.waitFor({ state: "detached" });
  await settle();
  const afterClose = await intervals();
  check("A6", "flight and hold share one 10 Hz timer and release it after exit",
    idle === 0 && flight === 1 && overlap === 1 && holdOnly === 1 && afterClose === 0,
    { idle, flight, overlap, holdOnly, afterClose });

  const pressUntil = async (button, check) => {
    await pad(page, { button });
    try {
      await settle();
      return await check().then(() => true, () => false);
    } finally {
      await pad(page, { button: -1 });
      await settle();
    }
  };
  const stateTimeout = { timeout: 10000 };
  const r3Opened = await pressUntil(11, () => hold.waitFor(stateTimeout));
  const r3Closed = await pressUntil(11, () => hold.waitFor({ ...stateTimeout, state: "detached" }));
  const settings = page.locator(".bcm-mini-sim-settings");
  const startOpened = await pressUntil(9, () => settings.waitFor(stateTimeout));
  if (startOpened) {
    await settings.locator('[data-setting="close"]').click();
    await settings.waitFor({ state: "hidden" });
  }
  const warp = page.locator(".bcm-warp-overlay");
  const yOpened = await pressUntil(3, () => warp.waitFor(stateTimeout));
  if (yOpened) {
    await warp.locator("[data-warp-close]").click();
    await warp.waitFor({ state: "hidden" });
  }
  await page.evaluate(() => {
    window.qaShots = 0;
    window.addEventListener("bcm:ship-shot", () => window.qaShots++);
  });
  const rtFired = await pressUntil(7, () => page.waitForFunction(() => window.qaShots > 0, null, stateTimeout));
  const { shots, prevented } = await page.evaluate(() => ({ shots: window.qaShots, prevented: window.qaPrevented }));
  check("A7", "Y, Start, U/R3 and RT keep their game actions and input observer stays passive",
    idle === 0 && overlap === 1 && afterClose === 0 && r3Opened && r3Closed && startOpened && yOpened && rtFired && prevented === 0,
    { uRoundTrip: overlap === 1 && afterClose === 0, r3Opened, r3Closed, startOpened, yOpened, shots, prevented });

  await help(page, "hull");
  await page.keyboard.press("u");
  await hold.waitFor();
  await settle();
  await pad(page, { axis: 0.6 });
  await settle();
  const padText = await hintMatching(page, /X takes or leaves a post; A repairs/);
  const padExit = await button.innerText();
  await page.keyboard.press("a");
  await settle();
  const keyText = await hintMatching(page, /A\/D walk, F repairs/);
  const keyExit = await button.innerText();
  check("A8", "the live hold changes its Panda hint and exit label back on a real movement key",
    /X takes or leaves a post; A repairs/.test(padText) && /· R3$/.test(padExit) && /A\/D walk, F repairs/.test(keyText) && /· U$/.test(keyExit),
    { padText, padExit, keyText, keyExit });
  await pad(page, { axis: 0 });
  await settle();
  const beforeFocus = await signal(page);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
    window.qaPad.axis = 0.7;
  });
  await settle();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await settle();
  const heldThroughFocus = await signal(page);
  await sampleAxis(page, 0);
  await settle();
  await sampleAxis(page, 0.7);
  await settle();
  await page.waitForFunction(() => window.BCMInputDevice.current === "gamepad", null, stateTimeout);
  const nextEdge = await signal(page);
  check("A9", "blur/focus baselines the held axis; a fresh edge still switches",
    beforeFocus.seq === heldThroughFocus.seq && heldThroughFocus.current === "keyboard" &&
    nextEdge.current === "gamepad" && nextEdge.seq === beforeFocus.seq + 1,
    { before: beforeFocus, held: heldThroughFocus, nextEdge });
}

async function startupAndTouchChecks() {
  const held = await newPage({ held: true });
  try {
    await autoHelp(held, "flight");
    await settle();
    const initial = await signal(held);
    const count = await held.evaluate(() => window.qaDeviceEvents.length);
    await held.evaluate(() => {
      Object.defineProperty(navigator, "getGamepads", {
        value: () => { throw new DOMException("QA blocked gamepad", "SecurityError"); }
      });
    });
    await settle();
    const blocked = await signal(held);
    check("A2", "a pad held at startup sets the initial kind without a change event",
      initial.current === "gamepad" && initial.seq === 0 && count === 0 && blocked.seq === initial.seq,
      { initial, eventCount: count, blocked });
  } finally {
    await held.close();
  }

  const mobile = await newPage({ hasTouch: true, isMobile: true });
  try {
    await key(mobile);
    await settle();
    await autoHelp(mobile, "flight");
    const first = await hint(mobile);
    await touch(mobile);
    await settle();
    const touched = await signal(mobile);
    const touchText = await hint(mobile);
    await key(mobile);
    await settle();
    const keyboard = await signal(mobile);
    const keyboardText = await hint(mobile);
    await settle();
    const retained = await signal(mobile);
    await launch(mobile);
    await mobile.keyboard.press("u");
    const hull = mobile.locator("#bcm-hull-dive");
    await hull.waitFor();
    await settle();
    await hull.locator('[data-hull-control="left"]').evaluate((button) => {
      for (const type of ["pointerdown", "pointerup"]) {
        button.dispatchEvent(new PointerEvent(type, { pointerType: "touch", bubbles: true, cancelable: true }));
      }
    });
    await settle();
    const hullTouch = await signal(mobile);
    const hullExit = await hull.locator("[data-hull-exit]").innerText();
    check("A5", "on a coarse pointer, touch and keyboard update the visible hint without auto-return",
      /WASD/.test(first) && touched.current === "touch" && /Phone: tilt/.test(touchText) &&
      keyboard.current === "keyboard" && /WASD/.test(keyboardText) && keyboard.seq === retained.seq &&
      hullTouch.current === "touch" && hullExit === "BACK TO FLIGHT",
      { first, touched, touchText, keyboard, keyboardText, retained, hullTouch, hullExit });
  } finally {
    await mobile.close();
  }
}

try {
  const page = await newPage();
  const hasDevice = await page.evaluate(() => !!window.BCMInputDevice);
  try {
    await redCases(page);
    if (hasDevice) await desktopChecks(page);
  } finally {
    await page.close();
  }
  if (hasDevice) await towerChecks();
  if (hasDevice) await startupAndTouchChecks();
  if (hasDevice) {
    await planetHintChecks("orbis");
    await planetHintChecks("twinsun");
  }
} finally {
  await browser.close();
}

const count = (status) => results.filter((value) => value === status).length;
console.log(`# pass ${count("PASS")} / # fail ${count("FAIL")} / # skip ${count("SKIP")}`);
if (count("FAIL")) process.exitCode = 1;
