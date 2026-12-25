#!/usr/bin/env node
// IDEA-061a: trigger a timed supply drop through the real island sim, walk to it and collect.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/island-event");await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
const page=await browser.newPage({viewport:{width:800,height:450}});
const report={errors:[],status:"FAIL"};page.on("pageerror",e=>report.errors.push(e.message));
try{
  const models=new Set();
  page.on("response",r=>{const path=new URL(r.url()).pathname;if(r.ok()&&path.includes("/supply_drop/"))models.add(path.split("/supply_drop/")[1]);});
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
    const host=document.createElement("div");host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"fable",planetSeed:7,raceSeed:5,mode:"single"});
  });
  await page.locator("#fp-room-host button",{hasText:"Start"}).first().click({timeout:30000});
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.sim);
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.cargoStats);
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.cargoStats().loaded.length===3,null,{timeout:20000});
  report.before=await page.evaluate(()=>window.__BCM_ISLAND_QA__.cargoStats());
  await page.evaluate(()=>{const {sim}=window.__BCM_ISLAND_QA__;sim.daySeconds=sim.cargoEvent.nextAt;});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.cargoStats().visible&&!!window.__BCM_ISLAND_QA__.cargoStats().marker);
  report.drop=await page.evaluate(()=>window.__BCM_ISLAND_QA__.cargoStats());
  assert.equal(report.drop.phase,"falling");assert.equal(report.drop.model,"supply_drop/crate_falling.glb");
  await page.evaluate(()=>{const {sim}=window.__BCM_ISLAND_QA__;sim.daySeconds=sim.cargoEvent.active.lands+.1;});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.cargoStats().phase==="closed");
  report.landed=await page.evaluate(()=>window.__BCM_ISLAND_QA__.cargoStats());
  assert.equal(report.landed.model,"supply_drop/crate_closed.glb");
  assert.ok(report.landed.visualY>report.landed.active.ground,"landing rebound not rendered");
  await page.evaluate(()=>{const {sim}=window.__BCM_ISLAND_QA__;sim.daySeconds=sim.cargoEvent.active.lands+1.3;});
  await page.waitForFunction(()=>{const s=window.__BCM_ISLAND_QA__.cargoStats();return Math.abs(s.visualY-s.active.ground)<.001;});
  report.settled=await page.evaluate(()=>window.__BCM_ISLAND_QA__.cargoStats());
  await page.evaluate(()=>{const {sim}=window.__BCM_ISLAND_QA__;const a=sim.cargoEvent.active;sim.daySeconds=a.lands+.1;Object.assign(sim,{x:a.x,z:a.z+3,y:a.ground,yaw:0,vx:0,vy:0,vz:0,mode:"foot"});});
  await page.keyboard.down("w");try{await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.cargoStats().collected===1,{},{timeout:10000});}finally{await page.keyboard.up("w");}
  await page.waitForTimeout(500);report.after=await page.evaluate(()=>window.__BCM_ISLAND_QA__.cargoStats());
  assert.equal(report.after.coins,report.before.coins+5);assert.equal(report.after.active,null);assert.equal(report.after.marker,null);assert.equal(report.after.visible,false);
  assert.equal(report.after.phase,"open");assert.equal(report.after.model,"supply_drop/crate_open.glb");
  // The open crate lasts two simulation seconds, not two wall-clock seconds.
  // Preserve the real walking pickup above; advance only the already-tested game clock.
  const expiryStart=await page.evaluate(()=>window.__BCM_ISLAND_QA__.sim.daySeconds);
  await page.evaluate(()=>{window.__BCM_ISLAND_QA__.sim.daySeconds+=2.01;});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.cargoStats().phase===null,null,{timeout:8000});
  report.expired=await page.evaluate(()=>({time:window.__BCM_ISLAND_QA__.sim.daySeconds,...window.__BCM_ISLAND_QA__.cargoStats()}));
  assert.ok(report.expired.time>=expiryStart+2);
  assert.equal(report.expired.model,null);assert.equal(report.expired.coins,report.after.coins);
  assert.deepEqual([...models].sort(),["crate_closed.glb","crate_falling.glb","crate_open.glb"]);
  assert.deepEqual(report.errors,[]);report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
