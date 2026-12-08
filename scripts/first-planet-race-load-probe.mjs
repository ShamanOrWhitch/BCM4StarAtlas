#!/usr/bin/env node
// BUG-068: delay actual GLBs, verify first rendered frames and start gate, then release them.
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/first-planet-race-load");await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
const page=await browser.newPage({viewport:{width:800,height:450}});
const report={errors:[],status:"FAIL"};page.on("pageerror",e=>report.errors.push(e.message));
let release; const blocked = new Promise(ok=>{release=ok;});
let requested=0;
await page.route(/\/ships\/.*\.glb(?:\?|$)/i,async route=>{requested++;await blocked;await route.continue();});
try{
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
    const host=document.createElement("div");host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"});
  });
  await page.waitForFunction(()=>!!window.__controlsTest?.getFleet);
  const start=page.locator("#fp-room-host [data-race-start]");
  await page.locator('[data-race-fleet="loading"]').waitFor();
  await page.waitForTimeout(1000);
  report.loading=await page.evaluate(()=>new Promise(ok=>{
    const frames=[];function sample(){frames.push(window.__controlsTest.getFleet());if(frames.length===12)ok(frames);else requestAnimationFrame(sample);}sample();
  }));
  assert.ok(requested>0,"no ship request was intercepted");
  assert.ok(await start.isDisabled(),"Start enabled before fleet is ready");
  for(const f of report.loading){
    assert.equal(f.ready,false);assert.equal(f.visibleFallback,0,"stand-in kart rendered while GLB pending");
    assert.equal(f.time,0,"race clock ran during asset loading");assert.equal(f.phase,"gate");
  }
  release();
  await page.waitForFunction(()=>window.__controlsTest.getFleet().ready,null,{timeout:60000});
  report.ready=await page.evaluate(()=>window.__controlsTest.getFleet());
  assert.equal(report.ready.visibleShips,4,"all four racers must use real ship meshes");
  assert.equal(report.ready.visibleFallback,0);assert.equal(report.ready.time,0);
  await start.click();await page.waitForFunction(()=>window.__controlsTest.getFleet().time>.1);
  report.started=await page.evaluate(()=>window.__controlsTest.getFleet());
  assert.equal(report.started.visibleShips,4);assert.equal(report.started.visibleFallback,0);assert.deepEqual(report.errors,[]);
  report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{release();await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
