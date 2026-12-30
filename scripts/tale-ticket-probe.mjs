#!/usr/bin/env node
// TALE-003/004: the tale of the golden ticket in the real game, on foot with the key W, a picture of every scene.
// BCM_QA_TALE=begin|stand|choir|car|snow|train  a third of the way each, so three can run side by side:
//   BCM_QA_TALE=begin BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/tale-ticket-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), part = process.env.BCM_QA_TALE || "begin", phone = process.env.BCM_QA_TALE_PHONE === "1";
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1], out = resolve(root, ".qa-artifacts/tale-ticket");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const view = phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, page = await browser.newPage({ viewport: view }), report = { part, errors: [], seen: [], frames: {}, status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
let shot = 0;
const picture = async (name) => { await page.screenshot({ path: resolve(out, `${part}${phone ? "-phone" : ""}-${String(shot += 1).padStart(2, "0")}-${name}.png`) }); report.seen.push(name); };
const tale = (code, arg) => page.evaluate(([c, a]) => { const t = window.BCMTales.ticket.live(); return new Function("t", "a", "return " + c)(t, a); }, [code, arg]);
const until = (code, s) => page.waitForFunction((c) => { const t = window.BCMTales.ticket.live(); return !!new Function("t", "return " + c)(t); }, code, { timeout: s * 5000, polling: 60 });
// The face is turned by the probe, the legs go by the key: round the kiosk by way of a side step.
async function go(where, done, s = 40) {
  await page.evaluate(([w, d]) => {
    const t = window.BCMTales.ticket.live(), aim = new Function("t", "return " + w), end = new Function("t", "return " + d); let from = null, left = 0, was = 0; clearInterval(window.__steer);
    window.__walkEnd = false; window.__steer = setInterval(() => {
      const f = t.site.feet; if (!f || end(t)) { clearInterval(window.__steer); window.__walkEnd = true; return; } const n = aim(t); if (!n) return;
      const to = n.clone().addScaledVector(f.n, -f.n.dot(n)).normalize(); 
      // A slow browser draws two frames a second: only a whole second without a step means a wall.
      const now = performance.now(); if (!from || f.n.distanceTo(from) * 74 > 0.3) { from = f.n.clone(); was = now; } else if (now - was > 1200 && !t.watched()) { left = 45; was = now + 2700; } if ((left -= 1) > 0) to.applyAxisAngle(f.n, 1.5); f.face.copy(to);
    }, 60);
  }, [where, done]);
  await page.keyboard.down("KeyW");
  if (/tumble/.test(done)) for (let i = 0; i < 2000 && !(await page.evaluate(() => window.__walkEnd)); i += 1) { await (await tale("t.watched()") ? page.keyboard.up("KeyW") : page.keyboard.down("KeyW")); await page.waitForTimeout(40); }
  await page.waitForFunction(() => window.__walkEnd, null, { timeout: s * 5000 }).finally(() => page.keyboard.up("KeyW"));
}
// To the ray by way of a ring round the kiosk, as one walks: never through the corner between the girl and the counter.
const round = `(() => { const ring = Array.from({ length: 16 }, (_, i) => t.quay(1.35 + Math.cos(i * Math.PI / 8) * 2.4, -1.05 + Math.sin(i * Math.PI / 8) * 2.4)), near = (n) => ring.reduce((b, x, i) => x.dot(n) > ring[b].dot(n) ? i : b, 0), a = near(t.site.feet.n), b = near(t.ray()), d = (b - a + 24) % 16 - 8; return d ? ring[(a + Math.sign(d) + 16) % 16] : t.ray(); })()`;
const look = (where) => page.evaluate((w) => { const t = window.BCMTales.ticket.live(), f = t.site.feet, n = new Function("t", "return " + w)(t); f.face.copy(n).addScaledVector(f.n, -f.n.dot(n)).normalize(); f.pitch = 0; }, where);
const cost = async (name) => { report.frames[name] = await page.evaluate(() => new Promise((ok) => { let n = 0, a = performance.now(); const r = window.BCMiniSimAPI.getRuntime(), step = () => { n += 1; const d = performance.now() - a; if (d > 1500) ok({ fps: Math.round(n / d * 1000), calls: r.renderer?.info.render.calls, triangles: r.renderer?.info.render.triangles }); else requestAnimationFrame(step); }; requestAnimationFrame(step); })); };
try {
  const step = { begin: 0, stand: 0, choir: 0, car: 2, snow: 2, train: 5 }[part];
  await page.addInitScript((s) => { if (s) localStorage.setItem("bcm_ticket_tale_v1", JSON.stringify({ step: s, told: 0 })); }, step);
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1&bcm_qa_tower_final_drop=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.waitForFunction(() => { const b = document.querySelector("[data-crew-start]"); return b && !b.disabled && b.getBoundingClientRect().width > 0; }, null, { timeout: 30000 }); await page.locator("[data-crew-start]").first().click({ timeout: 30000, force: true });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.BCMDeepSpaceWarpForceArrival({ x: -9, y: 24 }));
  await page.waitForTimeout(2500); if (part === "begin") await picture("arrival");
  if (part === "begin") {
    // The way the owner named: into the planet's air, down through Tower, and there it begins. The last metres of Tower are staged.
    await page.evaluate(() => { const r = window.BCMiniSimAPI.getRuntime(), T = r.THREE, pad = r.scene.getObjectByName("sector-landing-site"), up = new T.Vector3(0, 1, 0).applyQuaternion(pad.quaternion), eye = pad.position.clone().addScaledVector(up, 40);
      window.BCMiniSimAPI.teleport({ x: eye.x, y: eye.y, z: eye.z }, new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), up.clone().negate())); });
    await page.keyboard.down("KeyW"); await page.waitForFunction(() => window.BCMMiniSimSession?.currentLocation === "tower", null, { timeout: 30000 }).finally(() => page.keyboard.up("KeyW"));
    await page.locator('.bcm-tower-menu [data-tower-mode="single"]').click({ timeout: 60000 }); await page.waitForTimeout(2500); await picture("tower");
    await page.waitForFunction(() => window.BCMTowerAPI?.stageFinalDrop?.() === true, null, { timeout: 30000, polling: 300 });
    await page.waitForFunction(() => window.BCMSectorSpace?.onFoot?.(), null, { timeout: 60000, polling: 200 });
  } else await page.waitForFunction(() => window.BCMSectorSpace.touchDown(), null, { timeout: 15000, polling: 300 });
  await page.waitForTimeout(700); report.strip = await page.evaluate(() => [...new Set([40, 85, 100].flatMap((y) => document.elementsFromPoint(640, y).slice(0, 4).map((e) => y + " " + e.tagName + "." + String(e.className).slice(0, 60) + " " + getComputedStyle(e).backgroundColor)))]); await picture("harbour"); await cost("harbour");
  // The song alone: the voice goes in real time, so it is followed inside the page, four times a second, and the pictures are taken as they come.
  if (part === "choir") {
    await page.waitForFunction(() => { const s = window.BCMTales.ticket.live().stand; return s.ready() && s.choir.state.ready; }, null, { timeout: 60000 });
    await page.evaluate(() => { const t = window.BCMTales.ticket.live(), c = t.stand.choir, l = window.__song = []; window.addEventListener("bcm:tape-near", (e) => l.push({ music: e.detail })); t.sing(); const from = performance.now(); window.__songOf = setInterval(() => l.push({ s: +((performance.now() - from) / 1000).toFixed(1), heard: c.voice.time(), song: +c.state.song.toFixed(1), shot: t.state.shot && t.state.shot.name, at: t.state.shot && +t.state.shot.t.toFixed(1), here: c.state.here, mouth: +c.kids[0].k.uniforms.open.value.toFixed(2) }), 250); });
    for (const at of [3, 8, 13, 19, 24]) { await page.waitForFunction((x) => { const l = window.__song.at(-1); return (l.heard || 0) > x || (l.s || 0) > x + 25; }, at, { timeout: 60000, polling: 100 }); await picture("song-" + at); }
    await page.waitForFunction(() => !window.BCMTales.ticket.live().state.shot, null, { timeout: 90000 }); await page.waitForTimeout(1000); const l = await page.evaluate(() => { clearInterval(window.__songOf); return window.__song; }), h = l.filter((x) => x.heard), lag = Math.max(...h.map((x) => Math.abs(x.song - x.heard))), m = h.map((x) => x.mouth);
    report.song = { heardTo: Math.max(0, ...h.map((x) => x.heard)), lag: +lag.toFixed(2), mouth: [Math.min(...m), Math.max(...m)], music: l.filter((x) => "music" in x).map((x) => x.music), childrenHereAt: h.find((x) => x.here)?.heard, faces: h.find((x) => x.shot === "faces")?.heard, act: await tale("t.state.act") };
    if (report.song.heardTo < 26) throw Error("the voice is not heard to the end: " + report.song.heardTo);
  }
  // The carriage alone: the hours between the scenes are counted without pictures, each scene is looked at in the real game.
  if (part === "car") {
    await page.evaluate(() => { const t = window.BCMTales.ticket.live(); t.carriage.load(); }); await page.waitForFunction(() => window.BCMTales.ticket.live().carriage.state.ready, null, { timeout: 60000 });
    const skip = (until, x, z) => page.evaluate(([u, x, z]) => { const t = window.BCMTales.ticket.live().train, end = new Function("s", "return " + u); for (let i = 0; i < 6000 && !end(t.state); i += 1) t.step(1 / 30, x, z, 0); return end(t.state); }, [until, x, z]);
    const stand = (x, z, tx, tz) => page.evaluate(([x, z, tx, tz]) => { const t = window.BCMTales.ticket.live(), f = t.site.feet, n = t.carPoint(tx, tz); f.n.copy(t.carPoint(x, z)); f.v.set(0, 0, 0); f.face.copy(n).addScaledVector(f.n, -f.n.dot(n)).normalize(); f.pitch = -0.05; t.state.wasAt = { x, z }; }, [x, z, tx, tz]);
    const shut = () => page.evaluate(() => { const s = window.BCMTales.ticket.live().state; if (s.shot) s.shot.t = 99; });
    const pose = (code) => page.evaluate((c) => { const t = window.BCMTales.ticket.live(); new Function("t", "s", c)(t.train, t.train.state); }, code);
    await page.evaluate(() => window.BCMTales.ticket.live().board()); await page.waitForTimeout(2500); await picture("car-window"); await shut(); await until("!t.state.shot", 9); await stand(0, 9.6, 0, 0); await page.waitForTimeout(700); await cost("carriage");
    report.steps = {}; report.steps.question = await skip("s.act==='question'", 0, 9.6); await page.waitForTimeout(900); await picture("car-inspector"); report.steps.shown = await page.evaluate(() => { const t = window.BCMTales.ticket.live().train; for (let i = 0; i < 30; i += 1) t.step(1 / 30, 0, 9.6, 0); return t.show(); });
    await stand(0, 10.4, 0, 0); report.steps.beasts = await skip("s.act==='beasts'&&s.t>2&&s.beasts[1].z>4&&s.beasts[1].way>0", 0, 10.6); await page.waitForTimeout(500); await picture("car-dark"); await cost("dark");
    await stand(-0.95, 1.2, 0.4, 1.0); report.steps.hidden = await skip("s.low1&&Math.abs(s.beasts[1].z-1.2)<0.5", -0.95, 1.2); await pose("s.low=1"); await page.waitForTimeout(500); await picture("car-hiding");
    await stand(-0.85, -6, 0.6, -6.6); report.steps.found = await skip("Math.min(...s.beasts.map(b=>Math.abs(b.z+6)))>4", 0, 10.6); await pose("s.low=1;s.still=9"); await until("t.state.act==='hare'", 9); await page.evaluate(() => { const s = window.BCMTales.ticket.live().state.shot; if (s) s.t = 4; }); await page.waitForTimeout(1200); await picture("car-hare"); await shut(); await until("!t.state.shot", 9);
    await pose("s.t=5"); await stand(0.58, -6.4, 0.9, -6.9); await until("t.state.act==='tumble'", 20); report.steps.voice = await tale("t.story&&t.story.line()"); await until("t.state.wait>9.5", 40); await picture("car-carried");
    await page.evaluate(() => { const t = window.BCMTales.ticket.live(); t.leave(); t.board(); }); await shut(); await until("!t.state.shot", 9); report.steps.off = await skip("s.act==='strict'", 0, 10.6); await until("t.state.act==='stop'&&t.state.wait>2.4", 40); await picture("stop"); await until("t.state.act==='papers'", 60); report.steps.again = await tale("t.state.act");
  }
  if (part === "begin" || part === "stand") {
    await page.waitForFunction(() => window.BCMTales.ticket.live().stand.ready(), null, { timeout: 40000 }); await until("t.state.shot&&t.state.shot.t>5", 20); await picture("wide"); await until("!t.state.shot", 20); await page.waitForTimeout(700); await picture("way"); await cost("way");
    await go("t.girl()", "t.state.met"); await until("t.state.shot&&t.state.shot.t>3.4", 20); await picture("close"); await until("!t.state.shot", 20); await page.waitForTimeout(900); await look("t.quay(0,0)"); await page.waitForTimeout(500); await picture("newspaper"); await cost("stand");
    await page.setViewportSize({ width: 640, height: 360 }); await go(round, "t.save.step===1", 90); await page.setViewportSize(view); for (const [at, name] of [[2.4, "contest"], [5, "back"], [9, "tears"], [12.3, "ticket"]]) { await until("t.state.shot&&t.state.shot.t>" + at, 30); await picture(name); } for (const [shot, at, name] of [["choir", 3, "window"], ["choir", 8.4, "children"], ["faces", 1.5, "sing-1"], ["faces", 6.5, "sing-2"], ["faces", 12.4, "sing-3"]]) { await until(`!t.state.shot||t.state.shot.name==='${shot}'&&t.state.shot.t>${at}||'${shot}'==='choir'&&t.state.shot.name==='faces'`, 60); await picture(name); if (name === "children") await cost("children"); const v = await page.evaluate(() => { const c = window.BCMTales.ticket.live().stand.choir; return { heard: c.voice ? c.voice.time() : null, song: +c.state.song.toFixed(2), mouths: c.kids.map((o) => +o.k.uniforms.open.value.toFixed(2)) }; }); (report.voice ||= []).push({ name, ...v }); } await until("!t.state.shot", 40); await page.waitForTimeout(1500); await picture("kept");
  }
  if (part === "begin" || part === "snow") {
    await until("t.state.act==='stands'", 25); await go("t.goal()", "Math.acos(Math.min(1,t.site.feet.n.dot(t.door())))*74<9||t.state.act==='papers'"); await picture("platform"); await go("t.goal()", "t.state.act==='papers'"); await page.waitForTimeout(900); await picture("carriage"); await cost("carriage");
  }
  if (part === "snow") {
    await until("t.state.act==='question'", 25); await page.waitForTimeout(500); await picture("question"); await until("t.state.act==='beasts'", 25); await page.waitForTimeout(1700); await until("t.watched()", 6); await page.waitForTimeout(900); await picture("beasts");
    await go("t.goal()", "t.state.act==='tumble'"); await page.waitForTimeout(3000); await picture("tumble"); await until("t.state.act==='song'", 20); await page.waitForTimeout(600); await picture("snowmen"); await cost("snow");
    for (let k = 0; k < 3; k += 1) { await until(`t.state.song.at===0&&t.state.song.round===${k}`, 25); if (!k) await picture("hum"); for (let i = 0, n = await tale("t.state.song.way.length"); i < n; i += 1) { await go(`t.man(t.state.song.way[${i}])`, `t.state.act!=='song'||t.state.song.at!==${i}`, 15); await go("t.middle()", "t.state.act!=='song'||t.state.song.at<0||Math.acos(Math.min(1,t.site.feet.n.dot(t.middle())))*74<1.5", 10); } }
    await until("t.save.step===5", 5); await picture("crystal");
  }
  if (part === "train") {
    await go("t.goal()", "t.state.act==='tumble'"); await until("t.state.act==='path'", 20); await look("t.goal()"); await page.waitForTimeout(400); await picture("path"); await go("t.goal()", "t.state.act==='golden'", 60); await look("t.goal()"); await page.waitForTimeout(500); await picture("golden"); await go("t.goal()", "t.state.act==='ride'");
    await page.waitForTimeout(6000); await picture("ride-snow"); await page.waitForTimeout(8000); await picture("ride"); await cost("ride"); await until("t.state.act!=='ride'", 45); await page.waitForTimeout(1500); await picture("told"); await go("t.girl()", "Math.acos(Math.min(1,t.site.feet.n.dot(t.girl())))*74<7"); await look("t.door()"); await page.waitForTimeout(600); await picture("station");
  }
  report.save = await tale("t.save"); report.status = report.errors.length ? "FAIL" : "PASS";
} catch (error) { report.failure = String(error?.message || error).split("\n")[0]; report.state = await tale("({act:t.state.act,save:t.save,met:t.state.met})").catch(() => null); await picture("failure").catch(() => {}); }
finally { await writeFile(resolve(out, `report-${part}${phone ? "-phone" : ""}.json`), JSON.stringify(report, null, 2)); await browser.close(); }
console.log(JSON.stringify(report)); process.exitCode = report.status === "PASS" ? 0 : 1;
