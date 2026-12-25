#!/usr/bin/env node
// PLANET-CORE-1 — real loader arrival, touch/keyboard/gamepad orbit and landed coordinates.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/orbis-orbit");mkdirSync(out,{recursive:true});
const report={status:"FAIL",cases:[]};let browser;
const persist=()=>writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");
const watchdog=setTimeout(()=>{report.failure="watchdog";persist();process.exit(1)},220000);
try{
 const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
 const url=process.argv[process.argv.indexOf("--url")+1];assert.ok(url);
 browser=await chromium.launch({...qaBrowser()});
 for(const method of ["touch","mouse","A","Start"]){
  const phone=method==="touch";
  const page=await browser.newPage({viewport:phone?{width:375,height:812}:{width:960,height:720},hasTouch:phone,isMobile:phone});
  const result={method,errors:[]};report.cases.push(result);persist();
  page.on("pageerror",e=>result.errors.push(e.message));
  await page.addInitScript(()=>{
   const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
   const axes=[0,0,0,0];let connected=false;
   window.__qaOrbitPad=(n,on)=>{connected=true;buttons[n].pressed=on;buttons[n].value=on?1:0;};
   window.__qaOrbitAxis=(x,y)=>{connected=true;axes[0]=x;axes[1]=y;};
   navigator.getGamepads=()=>connected?[{id:"qa pad",index:0,connected:true,mapping:"standard",axes,buttons,timestamp:performance.now()}]:[];
   const original=HTMLCanvasElement.prototype.getContext;
   const canvases=new Set();
   window.__qaWebGL=canvases;
   HTMLCanvasElement.prototype.getContext=function(type,...args){const c=original.call(this,type,...args);if(c&&/^webgl/.test(type))canvases.add(this);return c;};
  });
  try{
   await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
   await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
   // The exact event produced by Tower's normal planet handoff; real loader mounts Orbis.
   await page.evaluate(()=>document.querySelector(".bcm-tower").dispatchEvent(new CustomEvent("bcm:tower:planet-ready",{detail:{planet:"orbis",planetSeed:7,raceSeed:5,mode:"single"}})));
   const briefing=page.locator("[data-orbis-briefing]");await briefing.waitFor({timeout:45000});
   const baseline=await page.evaluate(()=>({phase:window.__BCM_ORBIS_QA__.game.state.phase,orbit:window.__BCM_ORBIS_QA__.game.state.orbit??null,render:window.__BCM_ORBIS_QA__.orbitStats?.(),webgl:window.__qaWebGL.size}));
   assert.equal(baseline.phase,"briefing");
   // RED by real mounted state, before interacting with an absent control.
   assert.equal(await page.evaluate(()=>Object.hasOwn(window.__BCM_ORBIS_QA__.game.state,"orbit")),true,"Orbis arrival lacks orbital selection state");
   const enter=page.locator("[data-orbis-open-orbit]");
   const inside=async loc=>{const b=await loc.boundingBox(),v=page.viewportSize();assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=v.width+.5&&b.y+b.height<=v.height+.5,JSON.stringify(b));assert.ok(b.height>=40);return b;};
   await inside(enter);
   if(phone)await enter.tap();else await enter.click();
   await page.waitForFunction(()=>window.__BCM_ORBIS_QA__.game.state.orbit?.stage==="select");
   const land=page.locator("[data-orbis-land]"),back=page.locator("[data-orbis-orbit-back]");
   await land.waitFor();await inside(land);await inside(back);
   const initial=await page.evaluate(()=>window.__BCM_ORBIS_QA__.game.state.orbit.candidate.n);
   const canvas=page.locator("[data-bcm-planet=orbis] canvas");const box=await canvas.boundingBox();
   assert.ok(box);
   const press=async n=>{await page.evaluate(n=>window.__qaOrbitPad(n,true),n);await page.waitForTimeout(180);await page.evaluate(n=>window.__qaOrbitPad(n,false),n);await page.waitForTimeout(180);};
   if(method==="A"||method==="Start"){
    await page.evaluate(()=>window.__qaOrbitAxis(.65,0));await page.waitForTimeout(450);await page.evaluate(()=>window.__qaOrbitAxis(0,0));
    await page.waitForFunction(initial=>{const n=window.__BCM_ORBIS_QA__.game.state.orbit.candidate.n;return Math.hypot(n.x-initial.x,n.y-initial.y,n.z-initial.z)>.02},initial);
    await press(1);await briefing.waitFor();assert.equal(await page.evaluate(()=>window.__BCM_ORBIS_QA__.game.state.ship),null);
    await enter.click();await land.waitFor();
   }else{
    const pos={x:box.x+box.width*.54,y:box.y+box.height*.50};
    if(phone)await page.touchscreen.tap(pos.x,pos.y);else await page.mouse.click(pos.x,pos.y);
    await page.waitForFunction(initial=>{const n=window.__BCM_ORBIS_QA__.game.state.orbit.candidate.n;return Math.hypot(n.x-initial.x,n.y-initial.y,n.z-initial.z)>.015},initial);
   }
   const before=await page.evaluate(()=>{const q=window.__BCM_ORBIS_QA__;return {orbit:q.game.state.orbit,landing:q.game.state.landing,ship:q.game.state.ship,render:q.orbitStats(),webgl:window.__qaWebGL.size};});
   assert.equal(before.ship,null);assert.equal(before.landing,null);
   assert.equal(before.orbit.candidate.safe,true,"candidate not safe");
   assert.equal(before.webgl,baseline.webgl,"orbit created another WebGL canvas");
   assert.equal(before.render.contexts,1);assert.ok(before.render.maxTextureSide<=1024);assert.ok(before.render.calls>0&&before.render.calls<=3,"orbit is limited to globe and two marker draws");assert.ok(before.render.calls<=baseline.render.calls);
   if(method==="A"||method==="Start")await page.waitForFunction(()=>document.activeElement?.matches("[data-orbis-land]"));
   await page.screenshot({path:resolve(out,method+"-orbit.png")});
   if(phone)await land.tap();else if(method==="A"||method==="Start")await press(method==="A"?0:9);else await land.click();
   await page.waitForFunction(()=>window.__BCM_ORBIS_QA__.game.state.orbit?.stage==="descent");
   await page.waitForFunction(()=>window.__BCM_ORBIS_QA__.game.state.phase==="fly"&&!window.__BCM_ORBIS_QA__.game.state.orbit,{},{timeout:15000});
   const after=await page.evaluate(()=>{const q=window.__BCM_ORBIS_QA__,s=q.game.state;return {landing:s.landing,position:s.ship.position,target:s.ground(s.landing.n,3.2),render:q.orbitStats(),webgl:window.__qaWebGL.size};});
   const error=Math.hypot(after.position.x-after.target.x,after.position.y-after.target.y,after.position.z-after.target.z);
   assert.ok(error<.2,"landed coordinate error "+error);
   assert.deepEqual(after.landing.n,before.orbit.candidate.n);
   assert.equal(after.webgl,baseline.webgl,"landing created another context");
   await page.locator("[data-orbis-takeoff]").waitFor();
   await page.screenshot({path:resolve(out,method+"-landed.png")});
   result.baseline=baseline.render;result.before=before.render;result.after=after.render;result.errorMetres=error;result.target=after.target;result.position=after.position;
   assert.deepEqual(result.errors,[]);
   console.log("[ORBIT]",JSON.stringify(result));persist();
  }finally{await page.close()}
 }
 report.status="PASS";
}catch(e){report.failure=String(e.stack||e);console.error(report.failure);process.exitCode=1}
finally{clearTimeout(watchdog);persist();await browser?.close()}
