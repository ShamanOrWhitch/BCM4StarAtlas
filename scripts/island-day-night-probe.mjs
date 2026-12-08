#!/usr/bin/env node
// IDEA-059a: sample actual rendered island materials at three times, with the same geometry.
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/island-day-night");await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
const page=await browser.newPage({viewport:{width:800,height:450}});
const report={errors:[],status:"FAIL"};page.on("pageerror",e=>report.errors.push(e.message));
try{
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
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.dayNightStats);
  const sample=async(seconds)=>{await page.evaluate(t=>{window.__BCM_ISLAND_QA__.sim.daySeconds=t;},seconds);await page.waitForTimeout(150);return page.evaluate(()=>window.__BCM_ISLAND_QA__.dayNightStats());};
  report.noon=await sample(0);report.dusk=await sample(180);report.midnight=await sample(360);report.nextNoon=await sample(720);
  assert.ok(report.noon.sun>report.dusk.sun&&report.dusk.sun>report.midnight.sun,"sun unchanged through cycle");
  assert.notEqual(report.noon.sky,report.midnight.sky);assert.notEqual(report.noon.fog,report.midnight.fog);
  assert.ok(Math.abs(report.nextNoon.sun-report.noon.sun)<.01);assert.ok(report.midnight.sun<report.noon.sun*.1);
  assert.deepEqual(report.errors,[]);report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
