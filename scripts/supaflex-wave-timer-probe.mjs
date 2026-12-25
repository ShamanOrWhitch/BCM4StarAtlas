#!/usr/bin/env node
// IDEA-054a: actual Orbis source bundle, real terminal button, simulation dt, touch and gamepad result.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
assert.equal(new URL(url).hostname, "127.0.0.1");
const out = resolve(root, ".qa-artifacts/supaflex-wave");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { checks: [], errors: [] };
const inside = async loc => {
  const b = await loc.boundingBox();
  assert.ok(b && b.x >= 0 && b.y >= 0 && b.x + b.width <= 375.5 && b.y + b.height <= 812.5, JSON.stringify(b));
  return b;
};
let openPage = null;
async function run(method) {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: false });
  openPage = page;
  page.on("pageerror", e => report.errors.push(e.message));
  await page.addInitScript(() => {
    const buttons = Array.from({length:17}, () => ({pressed:false,value:0}));
    window.__qaPress = (n,on) => { buttons[n].pressed=on; buttons[n].value=on?1:0; };
    navigator.getGamepads = () => [{id:"qa pad",index:0,connected:true,mapping:"standard",axes:[0,0,0,0],buttons,timestamp:performance.now()}];
    window.__qaWaves = [];
    window.addEventListener("bcm:supaflex:wave-result", e => window.__qaWaves.push(e.detail));
  });
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async(mode)=>{
    const cfg=window.BCMFirstPlanetConfig;
    const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s);});
    const host=document.createElement("div");host.id="fp-wave-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"orbis",planetSeed:7,raceSeed:5,mode});
  }, method==="multi"?"multi":"single");
  await page.locator("[data-orbis-ship=lancer]").tap({timeout:30000});
  await page.waitForFunction(()=>window.__BCM_ORBIS_QA__?.game.state.ship);
  await page.evaluate(()=>{
    const game=window.__BCM_ORBIS_QA__.game,t=game.state.towers[0],s=game.state.ship;
    s.hold=3;s.position=game.state.ground(t.n,3);s.velocity={x:0,y:0,z:0};
  });
  const start=page.locator("[data-supaflex-start]");
  await start.waitFor();await inside(start);await start.tap();
  await page.waitForFunction(()=>!!window.__BCM_ORBIS_QA__?.game.state.hack);
  // Measure the start before responsive-layout exercises consume game time.
  const initial=await page.evaluate(()=>({remaining:window.__BCM_ORBIS_QA__.game.state.hack.waveTimer,
    text:document.querySelector("[data-supaflex-wave-timer]")?.textContent}));
  if(method!=="multi") {
    assert.ok(initial.remaining>595&&initial.remaining<=600,JSON.stringify(initial));
    assert.match(initial.text,/^9:5[5-9]$|^10:00$/);
  }
  // BUG-070b: real canvas and HUD must occupy disjoint rectangles, even with rules open.
  const assertDock = async () => {
    const hud = page.locator("[data-supaflex-hud]");
    await hud.waitFor();
    const canvas = page.locator('[data-bcm-planet="orbis"] > canvas');
    const host = page.locator('[data-bcm-planet="orbis"]');
    const [a,b,c] = await Promise.all([canvas.boundingBox(),hud.boundingBox(),host.boundingBox()]);
    assert.ok(a && b && c, "canvas, HUD and host must be visible");
    const overlap = Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x) > .5 &&
      Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y) > .5;
    assert.ok(!overlap, JSON.stringify({canvas:a,hud:b}));
    assert.ok(a.width*a.height >= c.width*c.height*.53, "board retains at least 53% of the host");
  };
  await assertDock();
  if (method === "tap") {
    const details = page.locator("[data-supaflex-hud] details");
    await details.locator("summary").tap();
    await assertDock();
    await page.setViewportSize({width:812,height:375});
    await assertDock();
    await page.setViewportSize({width:1280,height:720});
    await assertDock();
    await page.setViewportSize({width:375,height:812});
    await details.locator("summary").tap();
    await assertDock();
  }
  if(method==="multi") {
    const state=await page.evaluate(()=>{const g=window.__BCM_ORBIS_QA__.game;for(let i=0;i<5990;i++)g.step(.1,{});return {enabled:g.state.hack.waveEnabled,timer:g.state.hack.waveTimer,result:g.state.hack.waveResult,events:window.__qaWaves.length};});
    assert.deepEqual(state,{enabled:false,timer:0,result:null,events:0});
    assert.equal(await page.locator("[data-supaflex-wave-hud]").count(),0);
    report.checks.push({method,...state});await page.close();return;
  }
  const timer=page.locator("[data-supaflex-wave-timer]"), rooms=page.locator("[data-supaflex-wave-rooms]");
  await timer.waitFor();await inside(timer);await inside(rooms);
  const clock=await page.evaluate(()=>({remaining:window.__BCM_ORBIS_QA__.game.state.hack.waveTimer,
    text:document.querySelector("[data-supaflex-wave-timer]")?.textContent}));
  const [minutes,seconds]=clock.text.split(":").map(Number);
  assert.ok(Math.abs(minutes*60+seconds-clock.remaining)<=1.2,JSON.stringify(clock));
  assert.ok(clock.remaining<=initial.remaining&&clock.remaining>0);
  assert.match(await rooms.innerText(),/0\/3/);
  if(method==="tap") {
    await page.evaluate(()=>window.BCMFirstPlanet.setLive(document.getElementById("fp-wave-host"),false));
    await page.waitForTimeout(200);
    const before=await page.evaluate(()=>window.__BCM_ORBIS_QA__.game.state.hack.waveTimer);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>window.__BCM_ORBIS_QA__.game.state.hack.waveTimer),before,"menu must freeze clock");
    await page.evaluate(()=>window.BCMFirstPlanet.setLive(document.getElementById("fp-wave-host"),true));
  }
  await page.evaluate(()=>{const g=window.__BCM_ORBIS_QA__.game;for(let i=0;i<5990;i++)g.step(.1,{});});
  const result=page.locator("[data-supaflex-wave-result]"),next=page.locator("[data-supaflex-wave-continue]"),leave=page.locator("[data-supaflex-leave]");
  await result.waitFor();await inside(result);assert.ok((await inside(next)).height>=40);await inside(leave);
  await page.waitForFunction(()=>document.activeElement?.matches("[data-supaflex-wave-continue]"));
  assert.match(await result.innerText(),/Волна пришла/);
  await page.screenshot({path:resolve(out,method+".png")});
  if(method==="tap") await next.tap();
  else {const button=method==="A"?0:9;await page.evaluate(n=>window.__qaPress(n,true),button);await page.waitForTimeout(180);await page.evaluate(n=>window.__qaPress(n,false),button);}
  await result.waitFor({state:"detached"});
  const state=await page.evaluate(()=>({pending:window.__BCM_ORBIS_QA__.game.state.hack?.wavePending,result:window.__BCM_ORBIS_QA__.game.state.hack?.waveResult,events:window.__qaWaves}));
  assert.equal(state.pending,false);assert.equal(state.result,"arrived");assert.equal(state.events.length,1);
  if(method==="A") {
    await page.waitForFunction(()=>document.querySelector("[data-orbis-input]")?.dataset.orbisInput==="pad",null,{timeout:3000});
    // The labels of the pad must not change, and move the buttons, under a finger that is still down.
    const held=await page.evaluate(async()=>{
      const root=document.querySelector("[data-orbis-input]"),button=document.querySelector("[data-supaflex-leave]");
      const at=()=>{const r=button.getBoundingClientRect();return {kind:root.dataset.orbisInput,x:r.x,y:r.y,w:r.width};};
      const send=type=>button.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:77,pointerType:"touch",isPrimary:true}));
      const before=at();send("pointerdown");await new Promise(ok=>setTimeout(ok,400));const during=at();
      send("pointerup");await new Promise(ok=>setTimeout(ok,500));return {before,during,after:at()};
    });
    report.held=held;
    assert.equal(held.before.kind,"pad",JSON.stringify(held));
    assert.deepEqual(held.during,held.before,"labels moved under the finger");
    assert.equal(held.after.kind,"touch",JSON.stringify(held));
    // Back to the pad (Y restarts the room), so the real tap below starts from its labels too.
    await page.evaluate(()=>window.__qaPress(3,true));await page.waitForTimeout(400);
    await page.evaluate(()=>window.__qaPress(3,false));await page.waitForTimeout(300);
  }
  await leave.tap();await page.locator("[data-orbis-takeoff]").waitFor();
  report.checks.push({method,initial,clock,...state});await page.close();
}
try {for(const method of ["tap","A","Start","multi"]) await run(method);assert.deepEqual(report.errors,[]);}
catch(e){
  report.failure=String(e.stack||e);process.exitCode=1;
  report.state=await openPage?.evaluate(()=>{const s=window.__BCM_ORBIS_QA__?.game.state;return {phase:s?.phase,hack:!!s?.hack,wavePaused:s?.hack?.wavePaused,orbit:!!s?.orbit,ship:!!s?.ship,
    input:document.querySelector("[data-orbis-input]")?.dataset.orbisInput,focus:document.activeElement?.outerHTML?.slice(0,200)};}).catch(()=>null);
  await openPage?.screenshot({path:resolve(out,"failure.png")}).catch(()=>{});
}
finally {await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
