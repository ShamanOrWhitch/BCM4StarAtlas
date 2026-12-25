// Owner 19.12.2026 live test (queue O2): after Orbis takeoff the ship in space looked "broken".
// Full round trip in a real browser, no fixtures for the hand-offs themselves: a non-default hull flies into the
// Orbis sector, the gate's own atmosphere hand-off mounts Orbis with that arrivalShip, the pilot picks it on the
// pad, the takeoff button brings space back. Queue O1: by default the sleeping scene must wake with NO page reload and
// a second landing must work; BCM_QA_DEVICE=small-memory checks the old saved-reload road for weak machines. Accepts only if space comes back
// with the same hull GLB loaded and dressed, the Orbis sector restored, the flight running and no page errors.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/orbis-ship-return-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = fileURLToPath(new URL("../.qa-artifacts/orbis-ship-return/", import.meta.url));
const shot = (name) => ({ path: out + name });
await mkdir(out, { recursive: true });
const PHONE = process.env.BCM_QA_DEVICE === "phone"; // a touch screen: the stick on it flies, takeoff takes the reload road
const RELOAD = PHONE || process.env.BCM_QA_DEVICE === "small-memory";
const HULL = process.env.BCM_QA_ORBIS_HULL || "jetjet";
const browser = await chromium.launch({ ...qaBrowser() });
const errors = [];
let page;
try {
  page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 0.75, hasTouch: PHONE,
    // Chromium now asks before it gives the tilt sensor (DeviceOrientationEvent.requestPermission); this pilot agrees.
    permissions: PHONE ? ["accelerometer", "gyroscope", "magnetometer"] : [] });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((memory) => {
    Object.defineProperty(Navigator.prototype, "deviceMemory", { configurable: true, get: () => memory });
  }, RELOAD ? 4 : 8);
  await page.addInitScript((hull) => {
    // A pilot who chose this hull in the hangar; Mini-Sim reads the selection at boot.
    if (!sessionStorage.getItem("bcm-minisim-local-return-v1")) window.BCMMiniCrewSelection = { ...(window.BCMMiniCrewSelection || {}), shipId: hull };
    window.__qaArrival = [];
    const wrap = () => {
      const enter = window.BCMEnterPlanetDirect;
      if (typeof enter !== "function" || enter.__qa) return;
      const spy = (detail, takeover) => { window.__qaArrival.push(JSON.parse(JSON.stringify(detail))); return enter(detail, takeover); };
      spy.__qa = true;
      window.BCMEnterPlanetDirect = spy;
    };
    setInterval(wrap, 50);
  }, HULL);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMPrepareMiniSimReturn === "function" && !!window.BCMEnterPlanetDirect?.__qa, null, { timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime().running, null, { timeout: 90000 });
  await page.waitForFunction((hull) => window.BCMiniSimAPI.getRuntime().ship.visual?.userData.flightShipId === hull, HULL, { timeout: 90000 })
    .catch(async () => { throw new Error("chosen hull never dressed: " + await page.evaluate(() => window.BCMiniSimAPI.getVoyageShip().id)); });

  const screenOwner = () => page.evaluate(() => ({ fullscreen: document.fullscreenElement?.className ?? null, coarse: matchMedia("(pointer: coarse)").matches }));
  if (PHONE) console.log("[orbis-return] phone flight", JSON.stringify(await screenOwner()));
  // Fly into the Orbis sector the way a warp arrival does, then onto its landing gate.
  await page.evaluate(() => {
    window.BCMiniSimAPI.releaseFlightPointerLock();
    const current = window.BCMSageMapCore.landmarkAt(-39, 29);
    if (current?.id !== "orbis") throw new Error("Orbis landmark missing at (-39, 29)");
    if (!window.BCMDeepSpaceWarpRestoreReturnSnapshot({ current, localPreview: true })) throw new Error("Orbis sector not restored");
  });
  assert.equal(await page.evaluate(() => window.BCMPlanetLanding.planetId()), "orbis");
  await page.waitForTimeout(1500);
  await page.screenshot(shot("00-orbis-sector-before.png"));
  const gate = await page.evaluate(() => {
    const { scene, THREE } = window.BCMiniSimAPI.getRuntime();
    // The landing gate is the face-the-player video zone; its station sphere sits at +5.6, +1.4, +8 from it.
    let gate = null, sphere = null;
    scene.traverse((node) => {
      if (!gate && node.isMesh && node.userData.facePlayer && /^space-video-zone-/.test(node.name)) gate = node;
      if (!sphere && node.name === "onicss-companion-sphere") sphere = node;
    });
    if (gate) { const p = gate.getWorldPosition(new THREE.Vector3()); return { name: gate.name, x: p.x, y: p.y, z: p.z }; }
    if (!sphere) return null;
    const p = sphere.getWorldPosition(new THREE.Vector3());
    return { name: sphere.name, x: p.x - 5.6, y: p.y - 1.4, z: p.z - 8 };
  });
  // A pilot flying nose-first (-z) triggers the gate at 14 units; stop 12 short of it, as a real approach does.
  assert.ok(gate, "Orbis landing gate not found in the sector");
  for (const z of [gate.z + 12, gate.z + 6]) {
    if (await page.evaluate(() => window.__qaArrival.length)) break;
    await page.evaluate(([x, y, z]) => window.BCMiniSimAPI.teleport({ x, y, z }, null), [gate.x, gate.y, z]);
    await page.waitForFunction(() => window.__qaArrival.length > 0, null, { timeout: 4000 }).catch(() => {});
  }
  const [arrival] = await page.evaluate(() => window.__qaArrival);
  assert.ok(arrival, "the Orbis gate never started the atmosphere hand-off");
  assert.equal(arrival.entryMode, "atmosphere");
  assert.equal(arrival.planet, "orbis");
  assert.equal(arrival.arrivalShip.id, HULL, "Orbis must be entered in the hull that flew in");

  // An atmosphere arrival skips the hangar briefing: Orbis flies the arrival hull straight away.
  const takeoff = page.locator("[data-orbis-takeoff]");
  await takeoff.waitFor({ timeout: 120000 });
  assert.equal(await page.locator("[data-orbis-briefing]").count(), 0, "an arrival in its own hull must not ask for an Orbis ship");
  await page.waitForTimeout(1500);
  await page.screenshot(shot("01-orbis-flight.png"));

  if (PHONE) {
    // O1: a real finger on the stick; how far it is pushed must reach the ship, and lifting it must let go.
    await page.touchscreen.tap(480, 300);
    const stick = page.locator("[data-orbis-touch-flight] [data-bcm-touch-stick]");
    await stick.waitFor({ timeout: 30000 });
    await stick.scrollIntoViewIfNeeded();
    const box = await stick.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.evaluate(() => {
      const game = window.__BCM_ORBIS_QA__.game, step = game.step;
      game.step = (dt, next) => { window.__qaIntent = { ...next }; return step(dt, next); };
      window.__qaTouch = [];
      for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "lostpointercapture", "contextmenu"]) {
        window.addEventListener(type, (event) => {
          const at = event.target, on = at?.closest?.("[data-bcm-touch-stick]") ? "stick" : at?.nodeName + "." + (at?.className?.baseVal ?? at?.className ?? "");
          const row = { type, pointer: event.pointerType, x: Math.round(event.clientX), y: Math.round(event.clientY), on: String(on).slice(0, 80) };
          window.__qaTouch.push(row);
          setTimeout(() => { row.prevented = event.defaultPrevented; });
        }, true);
      }
    });
    const under = await page.evaluate(([px, py]) => {
      const at = document.elementFromPoint(px, py), stick = document.querySelector("[data-orbis-touch-flight] [data-bcm-touch-stick]");
      return { hit: !!at?.closest("[data-bcm-touch-stick]"), at: at?.outerHTML.slice(0, 120), pointerEvents: getComputedStyle(stick).pointerEvents };
    }, [x, y]);
    console.log("[orbis-return] phone on Orbis", JSON.stringify({ ...await screenOwner(), ...under }));
    const cdp = await page.context().newCDPSession(page);
    const finger = async (type, dx = 0, dy = 0) => {
      await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + dx, y: y + dy }] });
      await page.waitForTimeout(700);
      return page.evaluate(() => window.__qaIntent);
    };
    await finger("touchStart");
    const half = await finger("touchMove", 0, -32), full = await finger("touchMove", 0, -56), turn = await finger("touchMove", 56, 0);
    await page.screenshot(shot("01b-phone-stick.png"));
    const off = await finger("touchEnd");
    console.log("[orbis-return] phone stick", JSON.stringify({ half, full, turn, off }));
    const touches = await page.evaluate(() => window.__qaTouch);
    console.log("[orbis-return] phone touches", JSON.stringify({ x, y, touches }));
    assert.ok(under.hit, "a finger on the stick does not reach it");
    assert.ok(!touches.some((t) => t.type === "pointercancel"), "the browser took the finger away from the stick");
    assert.ok(half.thrust > 0.3 && half.thrust < 0.7, "half a push must give about half the thrust");
    assert.ok(full.thrust > 0.95, "a full push must give full thrust");
    assert.ok(turn.yaw > 0.95 && !turn.thrust, "stick right must turn");
    assert.ok(!off.thrust && !off.yaw, "the ship keeps flying after the finger is lifted");

    // O1: tilt, as in space. The browser has no sensor here, so the probe sends its events.
    const tiltButton = page.locator("[data-orbis-touch-flight] [data-bcm-touch-tilt]");
    await page.evaluate(() => {
      window.__qaPose = { beta: 20, gamma: -30 };
      window.__qaSensor = setInterval(() => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, ...window.__qaPose })), 16);
    });
    await tiltButton.tap();
    await page.waitForFunction(() => document.querySelector("[data-bcm-touch-tilt]")?.getAttribute("aria-pressed") === "true", null, { timeout: 30000 })
      .catch(async () => { throw new Error("tilt did not turn on, the button says: " + await tiltButton.textContent()); });
    const lean = async (beta, gamma) => {
      await page.evaluate((pose) => { window.__qaPose = pose; }, { beta, gamma });
      await page.waitForTimeout(2500);
      return page.evaluate(() => window.__qaIntent);
    };
    const level = await lean(20, -30), leant = await lean(50, 0);
    await page.screenshot(shot("01c-phone-tilt.png"));
    await tiltButton.tap();
    await page.waitForTimeout(700);
    const tiltOff = await page.evaluate(() => { clearInterval(window.__qaSensor); return window.__qaIntent; });
    console.log("[orbis-return] phone tilt", JSON.stringify({ level, leant, tiltOff }));
    assert.ok(!level.yaw && !level.pitch, "the pose the phone was levelled in must fly straight");
    assert.ok(Math.abs(leant.yaw) > 0.5 && Math.abs(leant.pitch) > 0.5 && !leant.thrust, "leaning the phone must turn and point the nose");
    assert.ok(!tiltOff.yaw && !tiltOff.pitch, "tilt keeps flying after it is turned off");
  }

  if (!PHONE) {
    // O1: mouse and keys as in space. A click captures the mouse, a move turns and climbs, the left button fires, D slips.
    await page.evaluate(() => {
      const game = window.__BCM_ORBIS_QA__.game, step = game.step;
      game.step = (dt, next) => { window.__qaIntent = { ...next }; return step(dt, next); };
    });
    const intent = async () => { await page.waitForTimeout(500); return page.evaluate(() => window.__qaIntent); };
    await page.mouse.move(480, 300);
    await page.mouse.click(480, 300);
    const captured = await page.waitForFunction(() => document.pointerLockElement?.closest('[data-bcm-planet="orbis"]'), null, { timeout: 10000 }).then(() => true, () => false);
    await page.mouse.move(680, 200, { steps: 8 });
    const looked = await intent();
    const nose = await page.evaluate(() => window.__BCM_ORBIS_QA__.game.state.ship.nose);
    assert.ok(nose > 0.05, "the hull did not raise its nose: " + nose);
    await page.mouse.down(); const shot1 = await intent();
    await page.mouse.up(); const ceased = await intent();
    await page.keyboard.down("KeyD"); const slip = await intent();
    await page.keyboard.up("KeyD");
    await page.screenshot(shot("01d-mouse-flight.png"));
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForFunction(() => !document.pointerLockElement);
    console.log("[orbis-return] mouse", JSON.stringify({ captured, looked, shot1, ceased, slip }));
    assert.ok(captured, "a click on the planet does not capture the mouse");
    assert.ok(looked.yaw > 0.05 && looked.pitch > 0.05 && !looked.fire, "mouse right and up must turn right and raise the nose");
    assert.ok(shot1.fire && !ceased.fire, "the left button must fire only while held");
    assert.equal(slip.strafe, 1, "D must slip right");
  }

  await page.evaluate(() => { window.__qaSamePage = true; });
  const hullGlb = !RELOAD ? null : page.waitForResponse((r) => decodeURI(new URL(r.url()).pathname).endsWith("/" + arrival.arrivalShip.file) && r.ok(), { timeout: 120000 });
  const reloaded = !RELOAD ? null : page.waitForEvent("load", { timeout: 120000 });
  await takeoff.click();
  await reloaded;
  await hullGlb;
  await page.waitForFunction((hull) => {
    const rt = window.BCMiniSimAPI?.getRuntime?.();
    return rt?.running && rt.ship.visual?.userData.flightShipId === hull;
  }, HULL, { timeout: 120000 }).catch(async () => {
    throw new Error("space did not come back in the arrival hull: " + JSON.stringify(await page.evaluate(() => ({
      running: window.BCMiniSimAPI?.getRuntime?.().running, visual: window.BCMiniSimAPI?.getRuntime?.().ship.visual?.userData.flightShipId,
      voyage: window.BCMiniSimAPI?.getVoyageShip?.(), status: document.querySelector(".bcm-mini-sim-status")?.textContent }))));
  });
  assert.equal(await page.evaluate(() => window.__qaSamePage === true), !RELOAD, RELOAD ? "a weak machine should reload" : "takeoff reloaded the page");
  await page.waitForTimeout(2500);
  const back = await page.evaluate(() => {
    const rt = window.BCMiniSimAPI.getRuntime();
    let meshes = 0, tris = 0, box = null;
    rt.ship.visual.traverse((n) => { if (n.isMesh && n.visible) { meshes++; const g = n.geometry; tris += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3; } });
    box = new rt.THREE.Box3().setFromObject(rt.ship.visual).getSize(new rt.THREE.Vector3());
    return {
      sector: window.BCMDeepSpaceWarpGetNetFlightSector?.() || null,
      place: window.BCMMiniSimSession?.currentLocation,
      voyage: window.BCMiniSimAPI.getVoyageShip(),
      shipFile: window.BCMMiniCrewSelection?.shipFile,
      meshes, tris: Math.round(tris), planet: (() => { let o = null; rt.scene.traverse((n) => { if (n.name === "sector-planet-orbis") o = n; }); return o && { at: o.getWorldPosition(new rt.THREE.Vector3()).toArray().map((v) => +v.toFixed(1)), r: o.geometry.parameters.radius }; })(),
      gate: (() => { let o = null; rt.scene.traverse((n) => { if (!o && n.isMesh && n.userData.facePlayer && /^space-video-zone-/.test(n.name)) o = n; }); return o && o.getWorldPosition(new rt.THREE.Vector3()).toArray().map((v) => +v.toFixed(1)); })(),
      forward: new rt.THREE.Vector3(0, 0, -1).applyQuaternion(rt.ship.quaternion).toArray().map((v) => +v.toFixed(2)),
      shipPos: rt.ship.position.toArray().map((v) => +v.toFixed(1)), camPos: rt.camera.position.toArray().map((v) => +v.toFixed(1)),
      near: (() => { const hits = []; rt.scene.traverse((n) => { if (n.isMesh && n.visible && n.geometry?.boundingSphere !== undefined) { const c = n.getWorldPosition(new rt.THREE.Vector3()); n.geometry.computeBoundingSphere?.(); const r = (n.geometry.boundingSphere?.radius || 0) * n.getWorldScale(new rt.THREE.Vector3()).x; const d = c.distanceTo(rt.camera.position) - r; if (r > 5 && d < 30) hits.push([n.name || n.type, +d.toFixed(1), +r.toFixed(1)]); } }); return hits.slice(0, 8); })(), size: [box.x, box.y, box.z].map((v) => +v.toFixed(1)),
      status: document.querySelector(".bcm-mini-sim-status")?.textContent || ""
    };
  });
  await page.screenshot(shot("02-space-after-takeoff.png"));
  console.log("[orbis-return]", JSON.stringify({ arrival: arrival.arrivalShip, gateBefore: gate, back }));
  assert.equal(back.voyage.id, HULL);
  assert.equal(back.shipFile, arrival.arrivalShip.file);
  assert.ok(back.meshes > 0 && back.tris > 100, "the returned hull must be a dressed model, not an empty rig");
  // The restored ship must clear Orbis' gate and the planet, not sit on its surface staring into it.
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  assert.ok(back.gate && dist(back.shipPos, back.gate) >= 40, "ship parked " + (back.gate && dist(back.shipPos, back.gate).toFixed(1)) + " m from the Orbis gate");
  assert.ok(back.planet && dist(back.shipPos, back.planet.at) - back.planet.r >= 30, "ship parked " + (back.planet && (dist(back.shipPos, back.planet.at) - back.planet.r).toFixed(1)) + " m off the Orbis surface");
  if (back.sector) assert.deepEqual(back.sector, { x: -39, y: 29 }, "takeoff restores the Orbis sector");
  if (!RELOAD) {
    // The woken flight is live: it draws frames, takes the stick, and Orbis opens a second time on the same page.
    const moved = await page.evaluate(async () => {
      const rt = window.BCMiniSimAPI.getRuntime(), from = rt.ship.position.clone(), frame = rt.renderer?.info?.render?.frame;
      dispatchEvent(new KeyboardEvent("keydown", { code: "KeyS", bubbles: true }));
      await new Promise((done) => setTimeout(done, 2500));
      dispatchEvent(new KeyboardEvent("keyup", { code: "KeyS", bubbles: true }));
      return { metres: rt.ship.position.distanceTo(from), frames: frame === undefined ? null : rt.renderer.info.render.frame - frame };
    });
    console.log("[orbis-return] woken flight", JSON.stringify(moved));
    assert.ok(moved.metres > 0.2, "the woken ship does not answer the controls");
    await page.waitForTimeout(8000); // the gate stays shut for 8 s after a return
    for (const z of [90, 12, 6]) {
      if (await page.evaluate(() => window.__qaArrival.length > 1)) break;
      await page.evaluate(([x, y, gz]) => window.BCMiniSimAPI.teleport({ x, y, z: gz }, null), [back.gate[0], back.gate[1], back.gate[2] + z]);
      await page.waitForFunction(() => window.__qaArrival.length > 1, null, { timeout: 4000 }).catch(() => {});
    }
    assert.equal(await page.evaluate(() => window.__qaArrival.length), 2, "Orbis did not open a second time");
    await takeoff.waitFor({ timeout: 120000 });
    await page.screenshot(shot("03-second-landing.png"));
    // O1 "the same controls": the pad flies Orbis as it flies space. The flight's own loop reads a pad, its intent is recorded.
    const flown = await page.evaluate(async () => {
      const game = window.__BCM_ORBIS_QA__.game, step = game.step, own = Object.hasOwn(navigator, "getGamepads");
      const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes = [0, 0, 0, 0];
      const pad = { id: "qa pad", index: 0, connected: true, mapping: "standard", axes, buttons, timestamp: 0 };
      Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
      let intent = null, bolts = 0;
      game.step = (dt, next) => { intent = next; const out = step(dt, next); bolts = Math.max(bolts, game.state.bolts.filter((b) => !b.enemy).length); return out; };
      const hold = async (on, off) => { on(); await new Promise((done) => setTimeout(done, 900)); const seen = { ...intent }; off(); await new Promise((done) => setTimeout(done, 400)); return seen; };
      const press = (i) => hold(() => { buttons[i].pressed = true; buttons[i].value = 1; }, () => { buttons[i].pressed = false; buttons[i].value = 0; });
      const push = (i, v) => hold(() => { axes[i] = v; }, () => { axes[i] = 0; });
      try {
        await push(1, 0);
        return { slip: await push(0, 1), half: await push(0, 0.58), turn: await push(2, 1), ahead: await push(1, -1), down: await press(6), fire: await press(7), bolts };
      } finally {
        game.step = step;
        if (!own) delete navigator.getGamepads;
      }
    });
    console.log("[orbis-return] pad flight", JSON.stringify(flown));
    assert.ok(flown.slip.strafe === 1 && !flown.slip.yaw, "left stick right must slip, not turn");
    assert.ok(Math.abs(flown.half.strafe - 0.5) < 0.01, "half a stick must slip at half strength");
    assert.ok(flown.turn.yaw === 1 && !flown.turn.strafe, "right stick right must turn");
    assert.equal(flown.ahead.thrust, 1);
    assert.ok(flown.down.lift === -1 && !flown.down.thrust, "LT must go down, not back");
    assert.ok(flown.fire.fire && !flown.fire.thrust, "RT must fire, not thrust");
    assert.ok(flown.bolts > 0, "RT fired no bolt");
    await page.screenshot(shot("03b-pad-flight.png"));
    await takeoff.click();
    await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().running, null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => window.__qaSamePage === true), true, "the second takeoff reloaded the page");
    await page.screenshot(shot("04-second-takeoff.png"));
  }
  assert.deepEqual(errors, []);
  console.log("PASS Orbis takeoff returns the arrival hull to space");
} catch (error) {
  if (page) await page.screenshot(shot("fail.png")).catch(() => {});
  if (errors.length) console.error("page errors:", errors);
  throw error;
} finally {
  await browser.close();
}
