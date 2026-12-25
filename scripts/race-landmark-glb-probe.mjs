#!/usr/bin/env node
// T27: exercise the actual old-lap race world, not an isolated model viewer.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/race-landmark");mkdirSync(out,{recursive:true});
const report={status:"FAIL",cases:[]};
const persist=()=>writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");
let browser;
try {
 const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
 const url=process.argv[process.argv.indexOf("--url")+1];assert.ok(url);
 browser=await chromium.launch({...qaBrowser()});
 for(const missing of [false,true]){
  const r={missing,requests:[],errors:[],decorRequests:[],shoreRequests:[]};report.cases.push(r);
  const page=await browser.newPage({viewport:{width:800,height:450}});
  let release;const held=new Promise(r=>release=r);
  page.on("pageerror",e=>r.errors.push(e.message));
  page.on("response",resp=>{const p=new URL(resp.url()).pathname;const m=p.match(/\/(race_deco\/[^/]+\/[^/]+\.glb)$/);if(resp.ok()&&m)r.decorRequests.push(m[1]);const s=p.match(/\/(race_shore\/[^/]+\/[^/]+\.glb)$/);if(resp.ok()&&s)r.shoreRequests.push(s[1]);});
  try{
   await page.route(/\/race_landmark\/island_keep\.glb(?:\?|$)/,async route=>{
    r.requests.push(new URL(route.request().url()).pathname.split("/").pop());
    await held;try{if(missing)await route.fulfill({status:404,body:"missing fixture"});else await route.continue()}catch{}
   });
   await page.goto(url,{waitUntil:"domcontentloaded",timeout:25000});
   await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
   const cfg=await page.evaluate(()=>({style:window.BCMFirstPlanetConfig.styleUrl,bundle:window.BCMFirstPlanetConfig.bundleUrl}));
   await page.addStyleTag({url:cfg.style});await page.addScriptTag({url:cfg.bundle,type:"module"});
   await page.evaluate(()=>{
    localStorage.setItem("galia-shoal-kind-v1",JSON.stringify({pearce:"laps"}));
    const host=document.createElement("div");host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    void window.BCMFirstPlanet.mount(host,{planet:"pearce",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"});
   });
   await page.waitForFunction(()=>window.__controlsTest?.getFleet()?.ready,null,{timeout:60000});
   await page.waitForTimeout(400);
   assert.deepEqual(r.requests,["island_keep.glb"],"T27 actual race landmark GLB request");
   const before=await page.evaluate(()=>window.__controlsTest.landmarkStatus());
   assert.equal(before.loaded,false);assert.equal(before.visible,true);assert.equal(before.fallback,true);
   release();
   await page.waitForFunction(()=>window.__controlsTest?.landmarkStatus?.().settled,null,{timeout:30000});
   const after=await page.evaluate(()=>window.__controlsTest.landmarkStatus());
   assert.equal(after.loaded,!missing);assert.equal(after.failed,missing);assert.equal(after.fallback,missing);assert.equal(after.visible,true);
   assert.deepEqual(after.anchor,before.anchor);
   r.before=before;r.after=after;
   await page.waitForFunction(()=>window.__controlsTest?.raceDecorStatus?.().models.length===4,null,{timeout:30000});
   r.decor=await page.evaluate(()=>window.__controlsTest.raceDecorStatus());
   assert.deepEqual(r.decor.models.map(m=>m.file).sort(),[...r.decor.planned].sort());
   for(const m of r.decor.models){assert.ok(r.decorRequests.includes(m.file));assert.ok(m.file.startsWith("race_deco/pearce/"));assert.ok(m.triangles<=800);}
   await page.waitForFunction(()=>window.__controlsTest?.raceShoreStatus?.().models.length===4,null,{timeout:30000});
   r.shore=await page.evaluate(()=>window.__controlsTest.raceShoreStatus());
   assert.deepEqual(r.shore.models.map(m=>m.file).sort(),[...r.shore.planned].sort());
   for(const m of r.shore.models){assert.ok(r.shoreRequests.includes(m.file));assert.ok(m.file.startsWith("race_shore/pearce/"));assert.ok(m.triangles<=1200);}
   for(const m of r.shore.models)assert.equal(m.at[1],/pier|boat/.test(m.file)?.2:1.05);


   if(!missing){
    const {before,after,...metrics}=await page.evaluate(()=>window.__controlsTest.auditLandmark());
    assert.ok(metrics.visible>0);assert.ok(metrics.afterCalls<=metrics.beforeCalls,"T27 draw calls grew");
    assert.ok(metrics.afterTriangles>0);assert.notEqual(before,after,"landmark frames identical");
    r.metrics=metrics;
    for(const [name,img] of [["before",before],["after",after]])writeFileSync(resolve(out,name+".png"),Buffer.from(img.split(",")[1],"base64"));
   }
   assert.deepEqual(r.errors,[]);console.log("[T27]",JSON.stringify(r));persist();
  }finally{release();await page.close();}
 }
 report.status="PASS";
}catch(e){report.error=String(e.stack||e);console.error(report.error);process.exitCode=1;}
finally{persist();await browser?.close();}
