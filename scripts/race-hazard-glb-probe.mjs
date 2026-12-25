#!/usr/bin/env node
// ARENA-WIRE-2 T26: actual source build, same-scene before/after render and missing-GLB fallback.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/race-hazard-glb");
mkdirSync(out,{recursive:true});
const report={status:"FAIL",cases:[]};
let browser;
const persist=()=>writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");
const watchdog=setTimeout(()=>{report.error="global watchdog";persist();process.exit(1)},330_000);
try {
  const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
  const url=process.argv[process.argv.indexOf("--url")+1];
  assert.ok(url,"standalone URL required");
  browser=await chromium.launch({...qaBrowser()});
  for(const [planet,family,missing] of [["first","first",false],["opus","opus",false],["fable","fable_akenat",false],["pearce","other",false],["first","first",true]]) {
    const result={planet,family,missing,requests:[],errors:[]};
    report.cases.push(result);persist();
    const page=await browser.newPage({viewport:{width:800,height:450}});
    page.on("pageerror",e=>result.errors.push(e.message));
    let release;const held=new Promise(r=>release=r);
    try {
      await page.route(/\/race_hazards\/.*\.glb(?:\?|$)/i,async route=>{
        result.requests.push(new URL(route.request().url()).pathname.split("/").slice(-2).join("/"));
        await held;
        try{if(missing)await route.fulfill({status:404,body:"T26 missing fixture"});else await route.continue()}catch{}
      });
      await page.goto(url,{waitUntil:"domcontentloaded",timeout:25000});
      await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
      const cfg=await page.evaluate(()=>({style:window.BCMFirstPlanetConfig.styleUrl,bundle:window.BCMFirstPlanetConfig.bundleUrl}));
      await page.addStyleTag({url:cfg.style});
      await page.addScriptTag({url:cfg.bundle,type:"module"});
      await page.evaluate(planet=>{
        localStorage.setItem("galia-shoal-kind-v1",JSON.stringify({[planet]:"laps"}));
        const host=document.createElement("div");host.id="t26-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
        void window.BCMFirstPlanet.mount(host,{planet,planetSeed:7,raceSeed:11,mode:"single",startMode:"race"}).catch(e=>{host.dataset.error=String(e)});
      },planet);
      await page.waitForFunction(()=>window.__controlsTest?.getFleet()?.ready,null,{timeout:60000});
      await page.waitForTimeout(300);
      persist();
      // RED before adding any QA hook: actual mounted race requests zero of the three assets.
      assert.deepEqual([...result.requests].sort(),["boost_box","hazard_mob","hazard_trap"].map(n=>family+"/"+n+".glb"),"T26 three real GLB requests for "+planet);
      const pending=await page.evaluate(()=>window.__controlsTest.hazardStatus());
      assert.equal(pending.loaded,0);assert.ok(pending.counts.every(n=>n>0),"all three actual hazard categories present");
      release();
      await page.waitForFunction(()=>window.__controlsTest?.hazardStatus?.().settled===3,null,{timeout:30000});
      result.state=await page.evaluate(()=>window.__controlsTest.hazardStatus());
      assert.equal(result.state.loaded,missing?0:3);
      assert.equal(result.state.failed,missing?3:0);
      assert.equal(result.state.family,family);
      if(!missing){
        const audit=await page.evaluate(()=>window.__controlsTest.auditHazards());
        result.frames=audit.map(({before,after,...x})=>x);
        for(const item of audit){
          assert.ok(item.visible>0,"actual hazard meshes visible");
          assert.ok(item.afterCalls<=item.beforeCalls,"draw calls increased for "+item.kind);
          assert.ok(item.afterTriangles>0 && item.beforeTriangles>0);
          assert.notEqual(item.before,item.after,"identical visual frame "+item.kind);
          for(const label of ["before","after"])writeFileSync(resolve(out,planet+"-"+item.kind+"-"+label+".png"),Buffer.from(item[label].split(",")[1],"base64"));
        }
        assert.equal(audit.length,3);
      }
      assert.deepEqual(result.errors,[]);
      persist();
      console.log("[T26]",planet,missing?"fallback":"GLB",JSON.stringify(result));
    } finally {release();await page.close()}
  }
  report.status="PASS";
} catch(e){report.error=String(e.stack||e);console.error(report.error);process.exitCode=1}
finally{clearTimeout(watchdog);persist();await browser?.close()}
