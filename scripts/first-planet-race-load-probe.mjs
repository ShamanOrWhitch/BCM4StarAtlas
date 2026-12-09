#!/usr/bin/env node
// BUG-068 / CI-RACE-LOAD: test actual GLBs, first rendered frame, and the direct mount contract.
// The Node watchdog also bounds evaluate(), page/browser startup and teardown.
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/first-planet-race-load");
mkdirSync(out,{recursive:true});
const startedAt=Date.now();
const report={status:"FAIL",stage:"boot",errors:[],routeErrors:[],requested:0,stages:[]};
let browser, page, release, closing=false;
function persist(){
  report.elapsedMs=Date.now()-startedAt;
  writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");
}
function stage(name){
  report.stage=name;
  report.stages.push({name,elapsedMs:Date.now()-startedAt});
  persist();
  console.log("[race-load]",name,"at",report.elapsedMs+"ms","requests",report.requested);
}
function failHard(reason){
  report.status="FAIL";
  report.failure=reason+" at "+report.stage;
  persist(); // before close/IPC: preserve evidence even if the browser cannot respond
  console.error("[race-load]",report.failure);
  closing=true;release?.();
  process.exit(1);
}
const watchdog=setTimeout(()=>failHard("150s global watchdog"),150_000);
process.once("SIGTERM",()=>failHard("SIGTERM"));
process.once("SIGINT",()=>failHard("SIGINT"));
persist();
try{
  const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
  const url=process.argv[process.argv.indexOf("--url")+1];
  assert.ok(url,"standalone URL required");
  stage("launch");
  browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,timeout:20000});
  page=await browser.newPage({viewport:{width:800,height:450}});
  page.setDefaultTimeout(20000);
  page.on("pageerror",e=>{report.errors.push(e.message);persist();console.error("[race-load] pageerror",e.message);});
  page.on("crash",()=>{report.errors.push("page crashed");persist();});
  const blocked=new Promise(ok=>{release=ok;});
  await page.route(/\/ships\/.*\.glb(?:\?|$)/i,async route=>{
    report.requested++;
    await blocked;
    try { await route.continue(); }
    catch(error){if(!closing){report.routeErrors.push(String(error));persist();}}
  });
  stage("navigate");
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:25000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig,null,{timeout:15000});
  stage("load-bundle");
  const cfg=await page.evaluate(()=>({style:window.BCMFirstPlanetConfig.styleUrl,bundle:window.BCMFirstPlanetConfig.bundleUrl}));
  await page.addStyleTag({url:cfg.style});
  await page.addScriptTag({url:cfg.bundle,type:"module"});
  await page.waitForFunction(()=>typeof window.BCMFirstPlanet?.mount==="function",null,{timeout:15000});
  stage("mount-dispatched");
  // Never await mount in evaluate while requests are held. Observe its outcome separately.
  await page.evaluate(()=>{
    const host=document.createElement("div");
    host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";
    host.dataset.mountStatus="pending";document.body.appendChild(host);
    void window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"}).then(
      ()=>{host.dataset.mountStatus="ready";},
      error=>{host.dataset.mountStatus="error";host.dataset.mountError=String(error);}
    );
  });
  const host=page.locator("#fp-room-host");
  const start=host.locator("[data-race-start]");
  stage("loading-gate");
  await host.locator('[data-race-fleet="loading"]').waitFor({timeout:20000});
  await page.waitForFunction(()=>document.querySelector("#fp-room-host")?.dataset.mountStatus!=="pending",null,{timeout:15000});
  assert.equal(await host.getAttribute("data-mount-status"),"ready",await host.getAttribute("data-mount-error")||"direct mount did not resolve before GLBs");
  await page.waitForFunction(()=>!!window.__controlsTest?.getFleet()?.firstFrame,null,{timeout:15000});
  stage("sample-loading-frames");
  // Playwright bounds this poll itself; the global Node timer covers a wedged renderer.
  // Collect distinct world-render frame counters, not an unbounded page rAF promise.
  await page.evaluate(()=>{window.__bcmRaceLoadSamples=[];});
  await page.waitForFunction(()=>{
    const f=window.__controlsTest?.getFleet?.(), samples=window.__bcmRaceLoadSamples;
    if(f?.renderedFrames>0&&samples.at(-1)?.renderedFrames!==f.renderedFrames)samples.push(f);
    return samples.length>=12;
  },null,{polling:"raf",timeout:15000});
  report.loading=await page.evaluate(()=>window.__bcmRaceLoadSamples);
  report.firstFrame=report.loading[0].firstFrame;
  persist();
  assert.ok(report.requested>0,"no ship request was intercepted");
  assert.ok(await start.isDisabled(),"Start enabled before fleet is ready");
  for(const f of [report.firstFrame,...report.loading]){
    assert.equal(f.ready,false);
    assert.equal(f.visibleFallback,0,"stand-in kart rendered while GLB pending");
    assert.equal(f.visibleShips,0,"fleet appeared before held GLBs were released");
    assert.equal(f.time,0,"race clock ran during asset loading");
    assert.equal(f.go,report.firstFrame.go,"countdown ran during asset loading");
    assert.equal(f.phase,"gate");
  }
  stage("release-fleet");
  release();
  await page.waitForFunction(()=>window.__controlsTest?.getFleet?.()?.ready,null,{timeout:55000});
  report.ready=await page.evaluate(()=>window.__controlsTest.getFleet());
  persist();
  assert.equal(report.ready.visibleShips,4,"all four racers must use real ship meshes");
  assert.equal(report.ready.visibleFallback,0);
  assert.equal(report.ready.time,0);
  stage("start-race");
  await start.click({timeout:15000});
  await page.waitForFunction(()=>window.__controlsTest.getFleet().time>.1,null,{timeout:15000});
  report.started=await page.evaluate(()=>window.__controlsTest.getFleet());
  assert.equal(report.started.visibleShips,4);
  assert.equal(report.started.visibleFallback,0);
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.routeErrors,[]);
  report.status="PASS";
  stage("complete");
}catch(error){
  report.status="FAIL";
  report.failure=String(error.stack||error);
  persist();
  console.error("[race-load] failure at",report.stage,report.failure);
}finally{
  closing=true;release?.();
  persist(); // artifact exists before waiting on a potentially stuck browser
  let closeTimer;
  try{
    if(browser)await Promise.race([browser.close(),new Promise((_,bad)=>{closeTimer=setTimeout(()=>bad(Error("browser.close exceeded 5s")),5000);})]);
  }catch(error){
    report.status="FAIL";report.cleanupFailure=String(error);persist();
  }finally{clearTimeout(closeTimer);}
  clearTimeout(watchdog);
  persist();
  console.log(JSON.stringify(report,null,2));
  process.exit(report.status==="PASS"?0:1);
}
