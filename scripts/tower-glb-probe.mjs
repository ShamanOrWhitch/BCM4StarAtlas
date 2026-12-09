#!/usr/bin/env node
// Actual Tower browser runtime: same seed, camera and renderer, before/after
// loading Arena kit, with a separate forced-404 session for the fallback.
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/tower-glb");mkdirSync(out,{recursive:true});
const report={status:"FAIL",stage:"boot",errors:[],requests:[],fallbackRequests:[]};
let browser,release;
const save=()=>writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2));
const watchdog=setTimeout(()=>{report.status="FAIL";report.error="210s watchdog at "+report.stage;save();release?.();process.exit(1);},210000);
const mark=stage=>{report.stage=stage;save();console.log("[tower-glb]",stage);};
const asset=/\/tower\/assets\/mesh\/(platforms|wall)\/[^?]+\.glb(?:\?|$)/i;
const url=process.argv[process.argv.indexOf("--url")+1];
const qaUrl=url+(url.includes("?")?"&":"?")+"bcm_qa_tower_glb=1";
async function enter(page){
  page.on("pageerror",e=>{report.errors.push(e.message);save();});
  page.setDefaultTimeout(20000);
  await page.goto(qaUrl,{waitUntil:"domcontentloaded",timeout:40000});
  await page.waitForFunction(()=>!!window.BCMTowerAPI?.glbEvidence,null,{timeout:40000});
  await page.evaluate(()=>{if(!window.BCMTowerAPI.beginAscent({seed:12345,mode:"single"}))throw Error("Tower ascent failed");});
  await page.waitForFunction(()=>window.BCMTowerAPI.glbEvidence().player.grounded,null,{timeout:15000});
}
async function snapshot(page,name){
  const v=await page.evaluate(()=>window.BCMTowerAPI.glbEvidence(true));
  const {png,...state}=v;
  if(png)writeFileSync(resolve(out,name+".png"),Buffer.from(png.split(",")[1],"base64"));
  report[name]=state;save();console.log("[tower-glb]",name,JSON.stringify(state));return state;
}
try{
  const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
  browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,timeout:20000});
  const page=await browser.newPage({viewport:{width:960,height:720}});
  const blocked=new Promise(ok=>{release=ok;});
  await page.route(asset,async route=>{report.requests.push(route.request().url());await blocked;await route.continue();});
  mark("baseline-boxes");
  await enter(page);
  await page.waitForFunction(()=>window.BCMTowerAPI.glbEvidence().boxes>0);
  const before=await snapshot(page,"before");
  const hasGLB=v=>assert.ok(v.models>0&&v.sample.every(m=>m.type!=="BoxGeometry"),"expected real GLB platform meshes; found "+v.models);
  assert.throws(()=>hasGLB(before),/found 0/,"RED must be actual original meshes before GLB release");
  console.log("[tower-glb] RED expected real GLB platform meshes; found",before.models);
  assert.equal(before.models,0);assert.ok(before.boxes>0);
  assert.ok(before.player.grounded);assert.equal(before.player.level,0);
  mark("release-kit");
  release();
  await page.waitForFunction(()=>window.BCMTowerAPI.glbEvidence().settled,null,{timeout:75000});
  const after=await snapshot(page,"after");
  hasGLB(after);assert.equal(after.templates,22,"all 18 platforms and four wall templates");
  assert.equal(after.boxes,0);assert.equal(after.models,before.boxes);
  assert.ok(after.batches>0);assert.equal(after.wallModules,46*3);assert.equal(after.atlas,1);
  assert.deepEqual(after.failures,{});
  assert.equal(after.player.level,before.player.level);assert.equal(after.player.sector,before.player.sector);
  assert.ok(after.player.grounded);
  assert.ok(Math.abs(after.player.y-before.player.y)<=.01,"standing height changed");
  assert.ok(after.sample.every(m=>Math.abs(m.top-.23)<=.01),"platform top changed");
  assert.ok(after.calls<=before.calls,"draw calls grew: "+before.calls+" -> "+after.calls);
  assert.equal(new Set(report.requests).size,22,"expected unique kit URLs");
  assert.equal(report.requests.length,22,"GLBs loaded more than once per session");
  console.log("[tower-glb] GREEN",after.models,"GLB platforms; calls",before.calls,"->",after.calls,"triangles",before.triangles,"->",after.triangles);
  mark("same-session-rebuild");
  await page.evaluate(()=>{if(!window.BCMTowerAPI.beginAscent({seed:12345,mode:"single"}))throw Error("Tower rebuild failed");});
  await page.waitForFunction(()=>window.BCMTowerAPI.glbEvidence().models===119,null,{timeout:15000});
  const rebuilt=await snapshot(page,"rebuilt");
  assert.equal(rebuilt.models,after.models);assert.equal(rebuilt.wallModules,after.wallModules);
  assert.equal(report.requests.length,22,"same-session rebuild reloaded GLBs");
  mark("release-resources");
  await page.evaluate(()=>{document.querySelector(".bcm-tower").hidden=true;});
  await page.waitForFunction(()=>{const s=window.BCMTowerAPI.glbEvidence();return s.templates===0&&s.atlas===0&&s.batches===0;},null,{polling:100,timeout:15000});
  const freed=await snapshot(page,"freed");
  assert.equal(freed.models,0);assert.equal(freed.boxes,before.boxes);assert.equal(freed.wallModules,0);
  await page.close();
  mark("broken-glb-fallback");
  const broken=await browser.newPage({viewport:{width:960,height:720}});
  await broken.route(asset,route=>{report.fallbackRequests.push(route.request().url());return route.fulfill({status:404,body:"missing"});});
  await enter(broken);
  await broken.waitForFunction(()=>window.BCMTowerAPI.glbEvidence().settled,null,{timeout:75000});
  const fallback=await snapshot(broken,"fallback");
  assert.ok(report.fallbackRequests.length>0);
  assert.equal(fallback.models,0);assert.equal(fallback.boxes,before.boxes);assert.equal(fallback.batches,0);
  assert.equal(Object.keys(fallback.failures).length,22);
  assert.ok(fallback.player.grounded);assert.ok(Math.abs(fallback.player.y-before.player.y)<=.01);
  assert.deepEqual(report.errors,[]);
  report.status="PASS";mark("complete");
}catch(error){report.error=String(error.stack||error);save();console.error(report.error);}
finally{release?.();save();let timer;try{if(browser)await Promise.race([browser.close(),new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error("close timeout")),5000);})]);}catch(error){report.status="FAIL";report.cleanup=String(error);save();}finally{clearTimeout(timer);}clearTimeout(watchdog);save();process.exit(report.status==="PASS"?0:1);}
