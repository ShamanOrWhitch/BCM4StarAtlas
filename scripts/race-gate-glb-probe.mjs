#!/usr/bin/env node
// T28: real slalom gate GLBs, unchanged gate transforms and render budget, missing assets fallback.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/race-gate-glb");
mkdirSync(out,{recursive:true});
const report={status:"FAIL",cases:[]};
let browser;
const persist=()=>writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");
const watchdog=setTimeout(()=>{report.error="T28 global watchdog";persist();process.exit(1)},170_000);
try {
  const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
  const url=process.argv[process.argv.indexOf("--url")+1];
  assert.ok(url,"standalone URL required");
  browser=await chromium.launch({...qaBrowser()});
  for(const missing of [false,true]) {
    const result={missing,requests:[],errors:[]};report.cases.push(result);persist();
    const page=await browser.newPage({viewport:{width:800,height:450}});
    page.on("pageerror",e=>result.errors.push(e.message));
    let release;const held=new Promise(r=>release=r);
    try {
      await page.route(/\/race_gates\/.*\.glb(?:\?|$)/i,async route=>{
        result.requests.push(new URL(route.request().url()).pathname.split("/").pop());
        await held;
        try {if(missing)await route.fulfill({status:404,body:"T28 missing fixture"});else await route.continue()} catch {}
      });
      await page.goto(url,{waitUntil:"domcontentloaded",timeout:25000});
      await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
      const cfg=await page.evaluate(()=>({style:window.BCMFirstPlanetConfig.styleUrl,bundle:window.BCMFirstPlanetConfig.bundleUrl}));
      await page.addStyleTag({url:cfg.style});
      await page.addScriptTag({url:cfg.bundle,type:"module"});
      await page.evaluate(()=>{
        localStorage.setItem("galia-shoal-kind-v1",JSON.stringify({fable:"slalom"}));
        const host=document.createElement("div");host.id="t28-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
        void window.BCMFirstPlanet.mount(host,{planet:"fable",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"}).catch(e=>host.dataset.error=String(e));
      });
      await page.waitForFunction(()=>window.__controlsTest?.getFleet()?.ready,null,{timeout:60000});
      await page.waitForTimeout(300);
      const sim=await page.evaluate(()=>window.__controlsTest.race.gates.map(g=>({s:g.s,lat:g.lat,half:g.half})));
      assert.ok(sim.length>=10,"real slalom has gates");
      result.sim=sim;persist();
      // The actual slalom is already rendered. RED requires the real requests, not a source regex.
      assert.deepEqual([...result.requests].sort(),["gate_beam.glb","gate_post.glb"],"T28 two real gate GLB requests");
      const before=await page.evaluate(()=>window.__controlsTest.gateStatus());
      assert.equal(before.loaded,0);assert.equal(before.poses.length,sim.length*3);
      assert.equal(before.poses.filter(p=>p.kind==="post").length,sim.length*2);
      assert.equal(before.poses.filter(p=>p.kind==="beam").length,sim.length);
      for(const p of before.poses)assert.equal(p.model,false);
      release();
      await page.waitForFunction(()=>window.__controlsTest?.gateStatus?.().settled===2,null,{timeout:30000});
      const after=await page.evaluate(()=>window.__controlsTest.gateStatus());
      result.before=before;result.after=after;
      assert.equal(after.loaded,missing?0:2);assert.equal(after.failed,missing?2:0);
      const pose=p=>({kind:p.kind,position:p.position,rotation:p.rotation,scale:p.scale});
      assert.deepEqual(after.poses.map(pose),before.poses.map(pose),"gate geometry must not move simulation anchors");
      assert.deepEqual(await page.evaluate(()=>window.__controlsTest.race.gates.map(g=>({s:g.s,lat:g.lat,half:g.half}))),sim);
      const beams=after.poses.filter(p=>p.kind==="beam");
      beams.forEach((p,i)=>assert.ok(Math.abs(p.size[0]-(2*sim[i].half+.5))<.0001,"exact gate span"));
      for(const p of after.poses) {
        assert.equal(p.model,!missing);
        if(p.kind==="post")assert.ok(Math.abs(p.size[1]-4.2)<.0001,"post height 4.2m");
      }
      if(!missing){
        const audit=await page.evaluate(()=>window.__controlsTest.auditGates());
        const {before,after,...numbers}=audit;result.frame=numbers;
        assert.ok(numbers.visible>=3,"real gate visible");
        assert.ok(numbers.afterCalls<=numbers.beforeCalls,"T28 draw calls grew");
        assert.ok(numbers.beforeTriangles>0&&numbers.afterTriangles>0);
        assert.notEqual(before,after,"visual comparison identical");
        for(const [name,img] of [["before",before],["after",after]])writeFileSync(resolve(out,name+".png"),Buffer.from(img.split(",")[1],"base64"));
      }
      assert.deepEqual(result.errors,[]);
      persist();
      console.log("[T28]",missing?"fallback":"GLB",JSON.stringify({requests:result.requests,gates:sim.length,loaded:after.loaded,failed:after.failed,poses:after.poses.length,frame:result.frame,errors:result.errors}));
    }finally{release();await page.close()}
  }
  report.status="PASS";
}catch(e){report.error=String(e.stack||e);console.error(report.error);process.exitCode=1}
finally{clearTimeout(watchdog);persist();await browser?.close()}
