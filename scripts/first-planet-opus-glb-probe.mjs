#!/usr/bin/env node
// Actual WebGL Opus: held requests reproduce the primitive state, then release real Arena assets.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/first-planet-opus-glb");await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
const report={status:"FAIL",errors:[],requests:[]};
let release;
const gate=new Promise(ok=>{release=ok;});
async function mount(page){
  page.on("pageerror",e=>report.errors.push(e.message));
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;
    const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s);});
    const host=document.createElement("div");host.id="fp-opus-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"opus",planetSeed:7,raceSeed:5,mode:"single"});
  });
  await page.locator("#fp-opus-host button",{hasText:"Start"}).first().click({timeout:30000});
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.sim?.carpet);
}
try{
  const page=await browser.newPage({viewport:{width:960,height:720}});
  await page.route(/\/opus_loop\/[^/?]+\.glb(?:\?|$)/,async route=>{report.requests.push(route.request().url());await gate;await route.continue();});
  await mount(page);
  const stats=()=>page.evaluate(()=>window.__BCM_ISLAND_QA__.opusStats?.());
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__?.opusStats?.()?.assets.every(a=>a.status==="loading"));
  report.before=await stats();
  assert.equal(report.before.meshes,0);
  const expectGLB=s=>assert.ok(s.meshes>0,"Opus GLB mesh count is 0");
  assert.throws(()=>expectGLB(report.before),/mesh count is 0/);
  await page.screenshot({path:resolve(out,"before.png")});
  release();
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__?.opusStats?.()?.assets.every(a=>a.status!=="loading"),null,{timeout:45000});
  report.after=await stats();expectGLB(report.after);
  assert.deepEqual(report.requests.map(u=>new URL(u).pathname.split("/").pop()).sort(),["module.glb","spark.glb","store.glb","warden.glb"]);
  for(const a of report.after.assets){
    assert.equal(a.status,"loaded",a.kind);assert.ok(a.instances.every(v=>v.meshes>0&&v.model&&!v.fallback));
    assert.deepEqual(a.instances.map(v=>[v.position[0],v.position[2]]),report.before.assets.find(b=>b.kind===a.kind).instances.map(v=>[v.position[0],v.position[2]]));
  }
  assert.deepEqual(report.after.assets.map(a=>[a.kind,a.instances.length]),[["warden",3],["spark",18],["store",1],["module",3]]);
  report.render=await page.evaluate(()=>window.__BCM_ISLAND_QA__.opusCompare());
  assert.ok(report.render.before.calls>0);
  assert.ok(report.render.after.calls<=report.render.before.calls+12,"Opus GLBs add more than 12 draw calls");
  assert.ok(report.render.overview.after.calls<=report.render.overview.before.calls+12,"overview GLBs add more than 12 draw calls");
  await page.screenshot({path:resolve(out,"after.png")});
  await page.evaluate(()=>{const c=window.__BCM_ISLAND_QA__.sim.carpet;c.wardens[0].down=20;});
  await page.waitForFunction(()=>{const w=window.__BCM_ISLAND_QA__.opusStats().wardens[0];return w.down&&w.visible&&w.eyeOff&&w.tilt>.5;});
  report.down=(await stats()).wardens[0];
  await page.evaluate(()=>{const c=window.__BCM_ISLAND_QA__.sim.carpet;c.wardens[0].gone=true;c.nodes[0].owner="ship";c.nodes[0].bank=4;c.sparks[0].taken=true;});
  await page.waitForFunction(()=>{const s=window.__BCM_ISLAND_QA__.opusStats();return !s.wardens[0].visible&&s.assets.find(a=>a.kind==="module").instances[0].visible&&s.bank[0]===4&&!s.assets.find(a=>a.kind==="spark").instances[0].visible;});
  report.captured=await stats();
  await page.close();
  const broken=await browser.newPage({viewport:{width:960,height:720}});
  await broken.route(/\/opus_loop\/[^/?]+\.glb(?:\?|$)/,r=>r.fulfill({status:404,body:"missing"}));
  await mount(broken);
  await broken.waitForFunction(()=>window.__BCM_ISLAND_QA__?.opusStats?.()?.assets.every(a=>a.status==="fallback"),null,{timeout:45000});
  report.fallback=await broken.evaluate(()=>window.__BCM_ISLAND_QA__.opusStats());
  assert.equal(report.fallback.meshes,0);assert.ok(report.fallback.assets.every(a=>a.instances.every(v=>v.fallback&&!v.model)));
  assert.deepEqual(report.errors,[]);
  report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{release();await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
