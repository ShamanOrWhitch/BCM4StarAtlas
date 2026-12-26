#!/usr/bin/env node
// C5/T4: real navigation, retained Warp target, tactical orders and same cockpit.
import { openWarpList } from "./warp-list-open.mjs";
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url),out=new URL(".qa-artifacts/calico-entry-return/",root);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser(),args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let page;
try{
 const device=process.env.BCM_QA_ENTRY_DEVICE||"mouse",phone=device==="touch",gamepad=device==="gamepad";
 const errors=[];page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
 page.setDefaultTimeout(90000);page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 if(gamepad)await page.addInitScript(()=>{
  const p=window.__entryPad={button:-1,axes:[0,0,0,0]};
  Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>p.offline?[]:[{index:0,id:p.foreign?"Visitor pad":"C5 standard gamepad",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:p.button===i,value:Number(p.button===i)}))}]});
 });
 // An actual browser frame (including both press and release) must sample each
 // input; wall-clock sleeps alone can miss edges on overloaded CI renderers.
 const padFrames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const press=async n=>{await page.evaluate(n=>window.__entryPad.button=n,n);await padFrames();await page.waitForTimeout(260);await page.evaluate(()=>window.__entryPad.button=-1);await padFrames();await page.waitForTimeout(240);};
 const tap=loc=>phone?loc.tap():loc.click();
 const shot=name=>page.screenshot({path:fileURLToPath(new URL(device+"-"+name+".png",out))});
 const ready=()=>page.waitForFunction(()=>document.querySelector("dialog[data-calico-deck][open]")?.classList.contains("bcm-calico-living-open")&&window.BCMCalicoLivingQA?.()?.actors?.length>=2);
 const leave=async()=>{
  if(gamepad)await press(8);else await tap(page.locator("[data-calico-close]"));
  await page.waitForFunction(()=>!document.querySelector("dialog[data-calico-deck][open]")&&!document.querySelector("[data-bcm-deck-underlay]"));
 };
 const warpState=()=>page.evaluate(()=>{const w=window.BCMDeepSpaceWarpState(),r=window.BCMiniSimAPI.getRuntime();return {mode:w.mode,current:w.navCurrent,target:w.target,overlayHidden:w.overlayHidden,position:r.ship.position.toArray(),clock:r.damageClockActive};});
 const strategyState=()=>page.evaluate(()=>{const s=window.BCMiniSimAPI.getTacticalState();return {active:s.active,selected:s.selected,target:s.target,orders:s.orders,route:s.route};});
 report.stage="flight";
 await page.goto(url.href,{waitUntil:"domcontentloaded"});
 const start=page.locator(".bcm-mini-sim-start").first();
 if(gamepad){
  await page.waitForFunction(()=>document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));
  for(let i=0;i<25&&!(await start.evaluate(n=>n.classList.contains("bcm-gamepad-focused")));i++)await press(13);
  assert.ok(await start.evaluate(n=>n.classList.contains("bcm-gamepad-focused")));await press(0);
  await page.waitForFunction(()=>!document.querySelector("[data-crew-start]")?.disabled&&document.querySelector("[data-crew-start]")?.classList.contains("bcm-gamepad-focused"));await press(0);
 }else{await tap(start);await tap(page.locator("[data-crew-start]").first());}
 await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running&&document.querySelector(".bcm-mini-sim.game-active"));
 await page.evaluate(()=>{const api=window.BCMiniSimAPI;api.releaseFlightPointerLock();window.__entryShip=api.getRuntime().ship;window.__entryDamage=window.BCMShipDamage.ship();});
 report.stage="warp";
 if(phone){
  const warp=page.locator(".bcm-warp-launch"),hold=page.locator(".bcm-warp-hull-enter");await warp.waitFor();await hold.waitFor();
  assert.equal(await page.locator(".bcm-mini-sim-landscape-warning:visible").count(),0,"portrait must not be blocked");
  for(const button of [warp,hold])assert.ok(await button.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),"portrait boarding control must accept a real tap");
  const w=await warp.boundingBox(),h=await hold.boundingBox();assert.ok(w.x+w.width<=h.x||h.x+h.width<=w.x||w.y+w.height<=h.y||h.y+h.height<=w.y,"Warp and Hold touch targets must not overlap");
  await shot("00-phone-flight-controls");
 }
 if(gamepad)await press(3);else if(phone)await tap(page.locator(".bcm-warp-launch"));else await page.keyboard.press("v");
 await page.locator('[data-calico-entry="warp"]:visible').waitFor();
 if(!gamepad)await openWarpList(page);
 if(gamepad)await press(12);else await tap(page.locator(".bcm-warp-sector[data-sector-id]:visible").first());
 await page.waitForFunction(()=>!!window.BCMDeepSpaceWarpState().target);
 const map=await warpState();assert.equal(map.mode,"map");assert.equal(map.clock,false);await shot("01-warp-target");
 if(gamepad)await press(2);else await tap(page.locator('[data-calico-entry="warp"]:visible'));
 await ready();assert.equal(await page.locator("#bcm-hull-dive").count(),0,"boarding X must not reopen Hold");await shot("02-deck-from-warp");
 assert.ok(await page.evaluate(()=>{const w=document.querySelector(".bcm-warp-overlay");return !w.hidden&&w.inert&&window.BCMiniSimAPI.getRuntime().ship===window.__entryShip&&window.BCMShipDamage.ship()===window.__entryDamage;}));
 assert.deepEqual(await warpState(),map);
 await page.evaluate(()=>{window.__boardingCanvas=document.querySelector("[data-calico-living-canvas]");});
 await leave();await page.locator('[data-calico-entry="warp"]:visible').waitFor();assert.deepEqual(await warpState(),map);await shot("03-warp-return");
 if(gamepad)await press(1);else await tap(page.locator("[data-warp-close]"));
 await page.waitForFunction(()=>window.BCMDeepSpaceWarpState().overlayHidden);
 assert.equal((await strategyState()).active,false,"Warp Back must not also enter strategy on the same gamepad edge");
 await shot("03b-flight-after-warp");
 report.stage="strategy";
 if(gamepad)await press(1);else if(phone)await tap(page.locator("[data-tactical-toggle]"));else await page.keyboard.press("m");
 await page.locator('[data-calico-entry="strategy"]').waitFor();
 const strategy=await strategyState();assert.ok(strategy.active&&strategy.selected);
 await shot("04-strategy");
 if(gamepad)await press(3);else await tap(page.locator('[data-calico-entry="strategy"]'));
 await ready();assert.equal(await page.evaluate(()=>window.BCMCalicoLivingQA().buildMenuOpen),false,"boarding Y must not open construction");await shot("05-deck-from-strategy");
 assert.ok(await page.evaluate(()=>window.__boardingCanvas?.isConnected&&window.__boardingCanvas===document.querySelector("[data-calico-living-canvas]")),"same ship must reuse the rendered deck across navigation views");assert.deepEqual(await strategyState(),strategy);
 await leave();await page.locator('[data-calico-entry="strategy"]').waitFor();assert.deepEqual(await strategyState(),strategy);await shot("06-strategy-return");
 if(gamepad)await press(1);else if(phone)await tap(page.locator("[data-tactical-toggle]"));else await page.keyboard.press("m");
 await page.waitForFunction(()=>!window.BCMiniSimAPI.getTacticalState().active);
 report.stage="cockpit-hold";
 const boardHold=async()=>{if(gamepad)await press(11);else if(phone)await tap(page.locator(".bcm-warp-hull-enter"));else await page.keyboard.press("u");};
 await boardHold();
 await page.locator("#bcm-hull-dive canvas").waitFor();await shot("07-hold-from-cockpit");
 assert.ok(await page.evaluate(()=>{const hold=document.querySelector("#bcm-hull-dive"),fs=document.fullscreenElement;return !fs||fs.contains(hold);}),"hold must share fullscreen input ownership");
 if(!gamepad)assert.ok(await page.locator("[data-hull-exit]").evaluate(b=>{const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return b.contains(hit);}),"visible hold exit must be hit-testable");
 assert.ok(await page.evaluate(()=>window.BCMiniSimAPI.getRuntime().ship===window.__entryShip&&window.BCMShipDamage.ship()===window.__entryDamage));
 const exitHold=async()=>{if(gamepad)await press(11);else await tap(page.locator("[data-hull-exit]"));};
 if(gamepad){
  await page.evaluate(()=>window.__entryPad.offline=true);await padFrames();
  await page.waitForFunction(()=>document.querySelector("[data-hull-status]")?.textContent.includes("P1 · "));
  await shot("07-pad-disconnected");
  await page.evaluate(()=>{window.__entryPad.offline=false;});await padFrames();
 }
 // One Calico, from the cockpit too: a free hero of this ship, the pilot stays at the helm, the window grows and shrinks.
 const inside=await page.evaluate(()=>({crew:window.BCMHullDive.crew(),ship:document.querySelector("#bcm-hull-dive").dataset.calicoShip,small:document.querySelector("#bcm-hull-dive").getBoundingClientRect().width,cargo:window.BCMHullDive.cargoState().length}));
 assert.equal(inside.crew.length,1);assert.equal(inside.crew[0].holds,null,"nobody is stuck to the helm");assert.notEqual(inside.crew[0].crewId,"pilot");
 assert.equal(inside.ship,"calico-evac");assert.ok(inside.cargo>0,"the hold has the ship's own cargo");
 if(!phone){assert.ok(inside.small<900,"opens small: "+inside.small);
  if(gamepad)await press(8);else await page.locator("[data-hull-size]").click();
  await page.waitForFunction(()=>document.querySelector("#bcm-hull-dive").getBoundingClientRect().width>=innerWidth-4);await shot("07c-hold-full");
  if(gamepad)await press(8);else await page.locator("[data-hull-size]").click();
  await page.waitForFunction(w=>Math.abs(document.querySelector("#bcm-hull-dive").getBoundingClientRect().width-w)<3,inside.small);}
 const startX=inside.crew[0].x;
 if(!phone){
  if(gamepad)await page.evaluate(()=>window.__entryPad.axes[0]=1);else await page.keyboard.down("d");
  await page.waitForFunction(x=>Math.abs(window.BCMHullDive.crew()[0].x-x)>.5,startX);
  if(gamepad)await page.evaluate(()=>window.__entryPad.axes[0]=0);else await page.keyboard.up("d");
  await padFrames();
 }
 const position=await page.evaluate(()=>window.BCMHullDive.crew()[0].x);
 await shot("07b-helm-free");
 await exitHold();
 await page.waitForFunction(()=>!document.querySelector("#bcm-hull-dive")&&window.BCMiniSimAPI.getRuntime().running);
 await shot("08-cockpit-return");assert.deepEqual(errors,[]);
 report.stage="hold-resume";
 if(gamepad)await page.waitForFunction(()=>!window.BCMHullDive.closedByPadRecently());
 await boardHold();await page.locator("#bcm-hull-dive canvas").waitFor();await padFrames();
 const returned=await page.evaluate(()=>window.BCMHullDive.crew()[0]);
 assert.equal(returned.holds,null);assert.ok(Math.abs(returned.x-position)<1,"crew returned to work position");
 await shot("09-hold-resume");await exitHold();
 await page.waitForFunction(()=>!document.querySelector("#bcm-hull-dive")&&window.BCMiniSimAPI.getRuntime().ship===window.__entryShip);
 assert.deepEqual(errors,[]);
 report.devices.push({device,map,strategy,errors});report.status="PASS";report.stage="complete";
}catch(error){report.failure=String(error.stack||error);if(page){report.diagnostics=await page.evaluate(()=>({warp:window.BCMDeepSpaceWarpState?.(),tactical:window.BCMiniSimAPI?.getTacticalState?.(),fullscreen:document.fullscreenElement?.className,holdParent:document.querySelector("#bcm-hull-dive")?.parentNode?.className})).catch(()=>null);await page.screenshot({path:fileURLToPath(new URL("failure.png",out))}).catch(()=>{});}}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
