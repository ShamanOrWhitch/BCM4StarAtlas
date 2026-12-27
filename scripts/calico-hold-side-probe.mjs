#!/usr/bin/env node
import {fileURLToPath} from "node:url";
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url),{chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-hold-side/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser(),args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let page;
try{
 for(const device of ["touch","gamepad"]){
  report.stage=device+":entry";page=await browser.newPage(device==="touch"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(30000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  if(device==="gamepad")await page.addInitScript(()=>{const p=window.__sidePad={axes:[0,0,0,0],button:-1};Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{index:0,id:"standard",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:i===p.button,value:Number(i===p.button)}))}]});});
  const press=async n=>{await page.evaluate(n=>window.__sidePad.button=n,n);await page.waitForTimeout(240);await page.evaluate(()=>window.__sidePad.button=-1);await page.waitForTimeout(240);};
  await page.goto(url.href,{waitUntil:"domcontentloaded"});const entry=page.locator('[data-calico-entry="start"]');
  if(device==="touch")await entry.tap();else{await page.waitForFunction(()=>!!document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));for(let i=0;i<20&&!(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));i++)await press(13);assert.ok(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));await press(0);}
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  if(device==="touch")await page.locator("[data-calico-hold-entry]").tap();else await press(2);
  await page.waitForFunction(()=>window.BCMHullDive?.worldState?.()?.drawn.includes("hold-prop:shields")&&document.querySelector("[data-hull-side]"));
  const read=()=>page.evaluate(()=>{const b=document.querySelector("[data-hull-side]"),w=window.BCMHullDive.worldState();return {side:b.dataset.hullSide,label:b.getAttribute("aria-label"),text:b.textContent,colors:[...b.children].map(e=>getComputedStyle(e).backgroundColor),actual:w.side,visible:document.querySelector("#bcm-hull-dive")._sideObjects.filter(o=>o.visible).map(o=>o.name),crew:window.BCMHullDive.crew()[0]};});
  const port=await read();assert.equal(port.side,"port");assert.equal(port.actual,"port");assert.equal(port.text,"");assert.equal(port.colors[0],"rgb(111, 214, 255)");assert.ok(port.visible.includes("hold-prop:pump"));assert.ok(!port.visible.includes("hold-prop:shields"));
  await page.screenshot({path:fileURLToPath(new URL(device+"-R5-port.png",out))});
  report.stage=device+":hatch";const hatch=[-3.6,1.35,4.75][port.crew.room];let current=port.crew.x;
  if(Math.abs(current-hatch)>.15){
   const dir=Math.sign(hatch-current);
   if(device==="touch"){
    const button=page.locator('[data-hull-control="'+(dir>0?"right":"left")+'"]'),bounds=await button.boundingBox(),cdp=await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}]});
    try{await page.waitForFunction(x=>Math.abs(window.BCMHullDive.crew()[0].x-x)<.19,hatch);}finally{await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}
   }else{await page.evaluate(dir=>window.__sidePad.axes=[dir,0,0,0],dir);try{await page.waitForFunction(x=>Math.abs(window.BCMHullDive.crew()[0].x-x)<.19,hatch);}finally{await page.evaluate(()=>window.__sidePad.axes=[0,0,0,0]);}}
  }
  assert.ok(Math.abs((await read()).crew.x-hatch)<.3);
  if(device==="touch")await page.locator('[data-hull-control="helm"]').tap();else await press(4);
  await page.waitForFunction(()=>document.querySelector("[data-hull-side]")?.dataset.hullSide==="starboard"&&window.BCMHullDive.worldState().side==="starboard");
  const starboard=await read();assert.equal(starboard.text,"");assert.equal(starboard.colors[1],"rgb(255, 199, 106)");assert.ok(starboard.visible.includes("hold-prop:shields"));assert.ok(!starboard.visible.includes("hold-prop:pump"));assert.notEqual(starboard.label,port.label);
  await page.screenshot({path:fileURLToPath(new URL(device+"-R5-starboard.png",out))});assert.deepEqual(errors,[]);
  report.devices.push({device,port,starboard,errors});await page.close();page=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);if(page){report.crew=await page.evaluate(()=>window.BCMHullDive?.crew?.()).catch(()=>null);await page.screenshot({path:fileURLToPath(new URL("failure.png",out))}).catch(()=>{});}process.exitCode=1;}
finally{await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();}
