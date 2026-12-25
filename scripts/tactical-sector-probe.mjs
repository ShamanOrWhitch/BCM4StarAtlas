#!/usr/bin/env node
// Play the actual ONI CSS scene with keyboard, pointer and standard gamepad input.
// Fixture positioning is the only teleport; the order itself must use real flight physics.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/tactical-sector");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
const page=await browser.newPage({viewport:{width:1280,height:720}});
// The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
const report={errors:[],checks:[],status:"FAIL"};
page.on("pageerror",e=>report.errors.push(e.message));
await page.addInitScript(()=>{
  const buttons=Array.from({length:17},()=>({pressed:false,value:0,touched:false}));
  const gp={id:"Standard QA controller",index:0,connected:true,mapping:"standard",axes:[0,0,0,0],buttons,timestamp:0};
  Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[gp,null,null,null]});
  window.qaPadButton=(index,down)=>{buttons[index].pressed=down;buttons[index].value=down?1:0;};
});
const state=()=>page.evaluate(()=>{
  const api=window.BCMiniSimAPI,r=api.getRuntime(),s=api.getTacticalState();
  return {active:s.active,selected:s.selected,target:s.target,state:s.state,
    station:s.objects.find(o=>o.kind==="station"&&o.name==="ONI CSS"),
    pos:r.ship.position.toArray(),speed:r.ship.velocity.length(),nose:[-2*(r.ship.quaternion.x*r.ship.quaternion.z+r.ship.quaternion.w*r.ship.quaternion.y),-(1-2*(r.ship.quaternion.x**2+r.ship.quaternion.y**2))],ship:api.getVoyageShip().id,
    sameRenderer:r.renderer===window.qaTactical.renderer,sameScene:r.scene===window.qaTactical.scene,
    sameCamera:r.camera===window.qaTactical.camera,sameShip:r.ship===window.qaTactical.ship,
    renderCamera:window.qaTactical.renderCamera};
});
async function check(name,fn){
  const value=await state();assert.ok(fn(value),name+" "+JSON.stringify(value));report.checks.push({name,value});
}
async function pad(index){
  await page.evaluate(n=>window.qaPadButton(n,true),index);
  await page.waitForTimeout(180);
  await page.evaluate(n=>window.qaPadButton(n,false),index);
  await page.waitForTimeout(180);
}
try{
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.locator(".bcm-mini-sim-start").first().click({timeout:30000});
  await page.locator("[data-crew-start]").first().click({timeout:30000});
  await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime?.().running&&document.querySelector(".bcm-mini-sim")?.classList.contains("game-active"),null,{timeout:45000});
  await page.evaluate(()=>{
    const api=window.BCMiniSimAPI,r=api.getRuntime();
    const original=r.renderer.render;
    window.qaTactical={renderer:r.renderer,scene:r.scene,camera:r.camera,ship:r.ship,renderCamera:""};
    r.renderer.render=function(scene,camera){
      if(scene===r.scene)window.qaTactical.renderCamera=camera.isOrthographicCamera?"orthographic":"pilot";
      return original.call(this,scene,camera);
    };
  });
  await page.keyboard.press("M");
  await page.waitForFunction(()=>window.BCMiniSimAPI.getTacticalState().objects.some(o=>o.kind==="station"&&o.name==="ONI CSS")&&window.qaTactical.renderCamera==="orthographic");
  await check("ONI CSS is visible in strategy from the initial flight zone",s=>s.active&&s.station&&s.sameShip);
  await page.screenshot({path:resolve(out,"00-oni-home.png")});
  await page.keyboard.press("Escape");
  await page.evaluate(()=>window.BCMiniSimAPI.teleport({x:70,y:25,z:-155}));
  await page.waitForTimeout(500);
  await page.keyboard.press("M");
  await page.waitForFunction(()=>window.BCMiniSimAPI.getTacticalState().active&&window.qaTactical.renderCamera==="orthographic",null,{timeout:10000});
  await check("ONI CSS uses actual scene/ship and a separate render camera",s=>s.active&&s.station&&s.sameRenderer&&s.sameScene&&s.sameCamera&&s.sameShip);
  await page.screenshot({path:resolve(out,"01-oni-tactical.png")});
  for(let i=0;i<3;i++)await page.locator("[data-tactical-panel] button").filter({hasText:/^\+$/}).click();
  const before=await state(),canvas=page.locator(".bcm-mini-sim-canvas"),box=await canvas.boundingBox();
  assert.ok(box&&box.height>100,"flight canvas visible");
  // Issue a real point order after zooming in from the initial station overview.
  await canvas.click({button:"right",position:{x:box.width/2+box.height*.3,y:box.height/2}});
  await page.waitForFunction(()=>!!window.BCMiniSimAPI.getTacticalState().target,null,{timeout:5000});
  const issued=await state();assert.ok(Math.abs(issued.target.x-before.pos[0])>20,"order must target real space");
  await page.waitForFunction(()=>window.BCMiniSimAPI.getTacticalState().state==="Прибыл",null,{timeout:25000});
  await check("physical order reaches destination and brakes",s=>Math.hypot(s.pos[0]-issued.target.x,s.pos[1]-issued.target.y,s.pos[2]-issued.target.z)<2&&s.speed<.8&&s.ship===before.ship);
  await check("the hull turned its nose to the ordered course (BUG-090)",s=>{
    const dx=issued.target.x-before.pos[0],dz=issued.target.z-before.pos[2],d=Math.hypot(dx,dz);
    return (s.nose[0]*dx+s.nose[1]*dz)/d>.9;
  });
  await page.screenshot({path:resolve(out,"02-arrival.png")});
  await page.keyboard.press("Escape");
  await page.waitForFunction(()=>!window.BCMiniSimAPI.getTacticalState().active&&window.qaTactical.renderCamera==="pilot");
  await check("return to same cockpit preserves arrival pose",s=>!s.active&&s.sameRenderer&&s.sameScene&&s.sameCamera&&s.sameShip&&Math.hypot(s.pos[0]-issued.target.x,s.pos[1]-issued.target.y,s.pos[2]-issued.target.z)<3);
  await pad(1);await page.waitForFunction(()=>window.BCMiniSimAPI.getTacticalState().active);
  await pad(1);await page.waitForFunction(()=>!window.BCMiniSimAPI.getTacticalState().active);
  await check("B toggles strategy and does not open the hold",s=>!s.active);
  assert.equal(await page.locator("#bcm-hull-dive").count(),0);
  await pad(11);
  await page.locator("#bcm-hull-dive").waitFor({state:"visible",timeout:15000});
  assert.equal((await state()).active,false,"R3 still belongs to the hold");
  report.checks.push({name:"R3 opens the existing hold"});
  await page.screenshot({path:resolve(out,"03-hold.png")});
  assert.deepEqual(report.errors,[]);
  report.status="PASS";
}finally{
  await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));
  await browser.close();
}
