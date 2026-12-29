#!/usr/bin/env node
// BUG-068 / CI-RACE-LOAD: test actual GLBs, first rendered frame, and the direct mount contract.
// The Node watchdog also bounds evaluate(), page/browser startup and teardown.
import { qaBrowser } from "../tools/qa-browser.mjs";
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
const watchdog=setTimeout(()=>failHard("420s global watchdog"),420_000);
process.once("SIGTERM",()=>failHard("SIGTERM"));
process.once("SIGINT",()=>failHard("SIGINT"));
persist();
try{
  const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
  const url=process.argv[process.argv.indexOf("--url")+1];
  assert.ok(url,"standalone URL required");
  stage("launch");
  browser=await chromium.launch({...qaBrowser(),timeout:20000});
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
    const started=performance.now();
    void window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"}).then(
      ()=>{host.dataset.mountMs=String(performance.now()-started);host.dataset.mountStatus="ready";},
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
  report.blockedMountMs=Number(await host.getAttribute("data-mount-ms"));
  assert.ok(report.blockedMountMs<=2000,`blocked fleet mount ${report.blockedMountMs}ms exceeds 2s`);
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
  assert.equal(report.ready.total,4,"only starting slots belong in the loading gate");
  assert.equal(report.ready.loaded,4,"the fleet must fill each starting slot");
  assert.equal(report.ready.visibleShips,4,"all four racers must use real ship meshes");
  assert.equal(report.ready.visibleFallback,0);
  assert.equal(report.ready.time,0);
  stage("start-race");
  await start.click({timeout:15000});
  const lapClock = host.getByText("Время круга",{exact:true}).locator("..");
  await lapClock.waitFor({state:"visible",timeout:5000});
  const [clock,panda] = await Promise.all([lapClock.boundingBox(),
    page.locator('[data-dialog-box="operator"][data-controls-level="race"]').boundingBox()]);
  assert.ok(clock && panda, "both Panda and lap clock must be visible on first start");
  assert.ok(clock.x >= panda.x+panda.width || panda.x >= clock.x+clock.width ||
    clock.y >= panda.y+panda.height || panda.y >= clock.y+clock.height,"Panda obscures the lap clock");
  await page.waitForFunction(()=>window.__controlsTest.getFleet().time>.1,null,{timeout:15000});
  report.started=await page.evaluate(()=>window.__controlsTest.getFleet());
  assert.equal(report.started.visibleShips,4);
  assert.equal(report.started.visibleFallback,0);
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.routeErrors,[]);
  stage("cleanup-and-runtime-error");
  report.cycles=[];
  // Hold the actual probe closure across unmount, so the measurement comes from the old renderer.
  await page.unroute(/\/ships\/.*\.glb(?:\?|$)/i);
  await page.evaluate(()=>{
    const host=document.querySelector("#fp-room-host");
    window.__raceEvents=[];
    host.addEventListener("bcm:planet:race-error",e=>{
      window.__raceEvents.push({detail:e.detail,attribute:host.dataset.raceRuntimeError,bubbles:e.bubbles});
    });
    window.__qaRacePad=0;
    Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{
      index:0,id:"QA pad",connected:true,mapping:"standard",axes:[0,0,0,0],timestamp:performance.now(),
      buttons:Array.from({length:17},(_,i)=>({pressed:window.__qaRacePad===i+1,value:window.__qaRacePad===i+1?1:0}))
    }]});
  });
  const mount=()=>page.evaluate(()=>window.BCMFirstPlanet.mount(document.querySelector("#fp-room-host"),{planet:"first",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"}));
  const settle=async()=>{
    await page.waitForFunction(()=>window.__controlsTest?.getFleet?.()?.ready,null,{timeout:55000});
    await page.waitForTimeout(2000);
  };
  const memory=()=>page.evaluate(()=>window.__controlsTest.getMemory());
  await settle();
  const steady=await memory();
  report.shared=await page.evaluate(()=>window.__controlsTest.auditSharedResources());
  assert.equal(report.shared.independentGeometry,true,"bake must allocate its own geometry");
  assert.ok(report.shared.lit>512,"shared resource pixel comparison cannot use a black frame");
  assert.ok(report.shared.difference<=.01,"shared URL consumer pixels differ by >1% after raw disposal");
  assert.ok(!report.shared.released.includes(report.shared.texture),"live shared texture UUID was disposed");
  assert.equal(steady.bakedMaterials,1,"all baked car meshes must share one material");
  report.programs=await page.evaluate(()=>window.__controlsTest.auditPrograms());
  assert.equal(report.programs.cars,8);
  assert.equal(report.programs.after,report.programs.before,"extra cars compiled new shader programs");
  report.rebuilds=[];
  for(let i=0;i<10;i++){
    await page.evaluate(()=>window.__controlsTest.rebuildForProbe());
    await page.waitForTimeout(150);
    const m=await memory();report.rebuilds.push(m);persist();
    assert.ok(m.retiredGenerations<=1,"more than one retired generation");
    assert.ok(m.bytes-steady.bytes<=5*1024*1024,"retained resource byte estimate grew >5 MiB");
    assert.equal(m.bakedMaterials,1);
  }
  await page.waitForTimeout(2000);
  report.rebuildFinal=await memory();
  assert.ok(report.rebuildFinal.bytes-steady.bytes<=5*1024*1024);
  assert.ok(report.rebuildFinal.current.geometries<=steady.current.geometries+2,"rebuilds retained GPU geometries");
  assert.ok(report.rebuildFinal.current.textures<=steady.current.textures,"rebuilds retained GPU textures");
  assert.ok(report.rebuildFinal.programs<=steady.programs,"program count grew after repeated rebuilds");
  const cleanup=async()=>page.evaluate(()=>{
    const host=document.querySelector("#fp-room-host");
    const probe=window.__controlsTest;
    const fleet=probe.getFleet(), before=probe.getMemory();
    window.BCMFirstPlanet.unmount(host);
    const after=probe.getMemory();
    return {fleet,before,after};
  });
  const checkCleanup=cycle=>{
    assert.equal(cycle.fleet.readyCalls,1,"onReady must fire once per mount");
    assert.ok(cycle.before.current.geometries>cycle.before.baseline.geometries || cycle.fleet.failed,"expected actual rendered geometry");
    assert.equal(cycle.after.disposed,true);
    for(const key of ["geometries","textures"])
      assert.ok(cycle.after.current[key]<=cycle.after.baseline[key],"after unmount "+key+" exceeds initial baseline");
    if(report.cycles.length>1)assert.deepEqual(cycle.after.current,report.cycles.at(-2).after.current,"unmounted GPU counts differ across cycles");
    assert.equal(cycle.after.bytes,0);
  };
  report.cycles.push(await cleanup());persist();checkCleanup(report.cycles.at(-1));
  for(let i=1;i<5;i++){
    stage("normal-cycle-"+i);
    await mount();await settle();
    const current=await memory();
    assert.equal(current.bakedMaterials,1);
    report.cycles.push(await cleanup());persist();checkCleanup(report.cycles.at(-1));
  }
  assert.equal(await page.evaluate(()=>window.__raceEvents.length),0,"normal unmount must emit no race-error");
  // Exercise idempotent world disposal with both flags and post-dispose status.
  for(const failed of [false,true]){
    await mount();await settle();
    const disposal=await page.evaluate(failed=>{
      const probe=window.__controlsTest;
      const first=probe.disposeForProbe(failed),memory=probe.getMemory();
      const second=probe.disposeForProbe(!failed);
      return {first,second,memory,after:probe.getMemory()};
    },failed);
    assert.equal(disposal.first.ready,false);assert.equal(disposal.first.failed,failed);
    assert.deepEqual(disposal.second,disposal.first);
    assert.deepEqual(disposal.after.current,disposal.memory.current);
    assert.equal(disposal.after.disposed,true);assert.equal(disposal.after.bytes,0);
    await page.evaluate(()=>window.BCMFirstPlanet.unmount(document.querySelector("#fp-room-host")));
  }
  // Inject at the second actual race frame, not into the error handler itself.
  await page.evaluate(()=>{
    const host=document.querySelector("#fp-room-host");
    const raf=window.requestAnimationFrame;
    window.__raceFaultAt=null;
    window.requestAnimationFrame=function(callback){return raf.call(window,now=>{
      const probe=window.__controlsTest;
      if(window.__raceFaultAt===null && probe?.getFleet?.().renderedFrames===1 && probe.race){
        const race=probe.race, descriptor=Object.getOwnPropertyDescriptor(race,"track");
        if(!descriptor?.configurable)throw Error("race.track is not configurable");
        Object.defineProperty(race,"track",{configurable:true,get(){
          Object.defineProperty(race,"track",descriptor);
          window.__raceFaultAt=performance.now();
          throw Error("QA injected second-frame race failure");
        }});
        window.requestAnimationFrame=raf;
      }
      callback(now);
    });};
    return window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"});
  });
  await host.locator("[data-race-runtime-error]").waitFor({timeout:1000});
  report.runtime=await page.evaluate(()=>({fleet:window.__controlsTest.getFleet(),elapsedMs:performance.now()-window.__raceFaultAt,hostError:document.querySelector("#fp-room-host").dataset.raceRuntimeError}));persist();
  assert.ok(report.runtime.elapsedMs<=1000,"runtime error not visible within 1s");
  assert.equal(report.runtime.fleet.failed,true);assert.equal(report.runtime.fleet.ready,false);
  assert.equal(report.runtime.fleet.renderedFrames,1);
  const checkEvent=async(expected)=>{
    const events=await page.evaluate(()=>window.__raceEvents);
    assert.equal(events.length,expected);
    const e=events.at(-1);assert.equal(e.bubbles,true);assert.equal(e.attribute,e.detail.message);
    assert.deepEqual(Object.keys(e.detail).sort(),["frame","message","phase"]);
    assert.ok(e.detail.message.length<=200&&!/QA injected|https?:|Error:/.test(e.detail.message));
    return e;
  };
  report.runtime.event=await checkEvent(1);assert.equal(report.runtime.event.detail.frame,1);
  const errorButton=host.locator("[data-race-runtime-error] button");
  await errorButton.waitFor();assert.equal(await errorButton.evaluate(el=>document.activeElement===el),true,"error action is not focused");
  await page.setViewportSize({width:375,height:812});
  const bounds=await errorButton.boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=375&&bounds.y+bounds.height<=812,"mobile error action outside viewport");
  assert.ok((await host.locator("[data-race-runtime-error] p").textContent()).length<=200);
  // A acts on the focused alert menu even though the race has stopped.
  await page.evaluate(()=>{window.__qaRacePad=1;});
  await host.locator("[data-race-runtime-error]").waitFor({state:"detached",timeout:10000});
  await page.evaluate(()=>{window.__qaRacePad=0;window.BCMFirstPlanet.unmount(document.querySelector("#fp-room-host"));});
  assert.equal(await page.evaluate(()=>window.__raceEvents.length),1);
  // First frame fault before drawing: mount rejects, ready=0.
  const firstFault=async(afterRender)=>page.evaluate(async after=>{
    const host=document.querySelector("#fp-room-host");
    const raf=window.requestAnimationFrame;
    let armed=false;const oldDraw=[];
    if(after){
      for(const C of [window.WebGLRenderingContext,window.WebGL2RenderingContext])if(C)
        for(const name of ["drawElements","drawArrays"]){
          const original=C.prototype[name];if(typeof original!=="function")continue;
          oldDraw.push([C.prototype,name,original]);
          C.prototype[name]=function(...args){
            const result=original.apply(this,args);
            const probe=window.__controlsTest;
            if(!armed&&probe?.race&&this.canvas===host.querySelector("canvas")){
              armed=true;const race=probe.race,d=Object.getOwnPropertyDescriptor(race,"time");
              Object.defineProperty(race,"time",{configurable:true,get(){Object.defineProperty(race,"time",d);throw Error("QA injected post-render first-frame fault https://private.invalid/");}});
            }
            return result;
          };
        }
    }else{
      window.requestAnimationFrame=function(cb){return raf.call(window,now=>{
        const probe=window.__controlsTest;
        if(!armed&&probe?.race){
          armed=true;const race=probe.race,d=Object.getOwnPropertyDescriptor(race,"track");
          Object.defineProperty(race,"track",{configurable:true,get(){Object.defineProperty(race,"track",d);throw Error("QA injected pre-render first-frame fault");}});
        }
        cb(now);
      });};
    }
    let resolved=false,rejected=false;
    try{await window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:11,mode:"single",startMode:"race"});resolved=true;}
    catch{rejected=true;}
    finally{window.requestAnimationFrame=raf;for(const [obj,name,fn] of oldDraw.reverse())obj[name]=fn;}
    return {armed,resolved,rejected};
  },afterRender);
  report.pre=await firstFault(false);
  await host.locator("[data-race-runtime-error]").waitFor({timeout:10000});
  assert.deepEqual(report.pre,{armed:true,resolved:false,rejected:true});
  report.pre.fleet=await page.evaluate(()=>window.__controlsTest.getFleet());assert.equal(report.pre.fleet.readyCalls,0);
  report.pre.event=await checkEvent(2);assert.equal(report.pre.event.detail.frame,0);
  // Mobile action is clickable without holding a mouse button.
  const tapBounds=await host.locator("[data-race-runtime-error] button").boundingBox();
  assert.ok(tapBounds);
  const touch=await page.context().newCDPSession(page);
  try{
    const point={x:tapBounds.x+tapBounds.width/2,y:tapBounds.y+tapBounds.height/2};
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }finally{await touch.detach();}
  await host.locator("[data-race-runtime-error]").waitFor({state:"detached",timeout:10000});
  await page.evaluate(()=>window.BCMFirstPlanet.unmount(document.querySelector("#fp-room-host")));
  report.post=await firstFault(true);
  await host.locator("[data-race-runtime-error]").waitFor({timeout:10000});
  assert.deepEqual(report.post,{armed:true,resolved:true,rejected:false});
  report.post.fleet=await page.evaluate(()=>window.__controlsTest.getFleet());assert.equal(report.post.fleet.readyCalls,1);
  report.post.event=await checkEvent(3);assert.equal(report.post.event.detail.frame,1);
  // Start maps to Escape in the existing race pad reader; the alert exits.
  await page.evaluate(()=>{window.__qaRacePad=10;});
  await host.locator("[data-race-runtime-error]").waitFor({state:"detached",timeout:10000});
  await page.evaluate(()=>{window.__qaRacePad=0;window.BCMFirstPlanet.unmount(document.querySelector("#fp-room-host"));});
  assert.equal(await page.evaluate(()=>window.__raceEvents.length),3);
  persist();
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.routeErrors,[]);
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
