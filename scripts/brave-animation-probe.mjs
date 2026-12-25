#!/usr/bin/env node
// BUG-020: diagnostic, not a regression gate. Only the local QA fixture is tested.
// Native Brave: BCM_QA_BRAVE_EXECUTABLE=/path/to/brave (or BCM_QA_BROWSER_CHANNEL).
// BCM_QA_BRAVE_MODES=baseline,privacy,readback-error (last mode is deliberate fault injection).
import {qaBrowser} from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const target=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(target.hostname,"127.0.0.1","local fixture only");
target.searchParams.set("bcm_qa_warp_nodamage","1");
const {executablePath,channel}=process.env.BCM_QA_BRAVE_EXECUTABLE?{executablePath:process.env.BCM_QA_BRAVE_EXECUTABLE}:qaBrowser();
const modes=(process.env.BCM_QA_BRAVE_MODES||"baseline,privacy").split(",");
assert.ok(modes.length&&modes.every(m=>["baseline","privacy","readback-error"].includes(m)));
const out=resolve(root,".qa-artifacts/brave-animation");mkdirSync(out,{recursive:true});
const report={status:"INCOMPLETE",source:process.env.GITHUB_SHA||null,executablePath:executablePath||null,channel:channel||"bundled Chromium",modes:{},notes:[
  "Chromium privacy emulation is NOT Brave Shields and does not reproduce its full fingerprinting implementation.",
  "Readback-error is deliberate fault injection, not evidence that Brave throws.",
  "rAF heartbeat is independent of app callbacks; draw frames are counted per rAF timestamp for the active canvas.",
  "Local fixture disables audio, no real site/WordPress plugin assertions."
]};
let browser,stage="startup";
function persist(){writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");}
function hard(reason){report.status="INCOMPLETE";report.failure=reason+" at "+stage;persist();console.error("[brave]",report.failure);process.exit(1);}
const watchdog=setTimeout(()=>hard("global 12 minute diagnostic watchdog"),720000);
process.once("SIGTERM",()=>hard("SIGTERM"));persist();
function install(mode){
  const nativeNow=performance.now.bind(performance),nativeRAF=window.requestAnimationFrame.bind(window);
  const errors=[],contextEvents=[],privacyEvents=[],visibilityEvents=[];
  let active=null,frameStamp=null,sequence=0;
  const stamp=()=>nativeNow();
  const event=(list,kind,detail={})=>{if(list.length<150)list.push({kind,at:stamp(),...detail});};
  const exception=(kind,e)=>event(errors,kind,{message:String(e?.message||e),stack:e?.stack||null});
  window.addEventListener("error",e=>{
    if(e instanceof ErrorEvent)event(errors,"window.error",{message:e.message,stack:e.error?.stack||null,file:e.filename||null,line:e.lineno||null,column:e.colno||null});
  });
  window.addEventListener("unhandledrejection",e=>exception("unhandledrejection",e.reason));
  document.addEventListener("visibilitychange",()=>event(visibilityEvents,"visibility",{state:document.visibilityState}));
  window.addEventListener("blur",()=>event(visibilityEvents,"blur"));
  window.addEventListener("focus",()=>event(visibilityEvents,"focus"));
  for(const type of ["webglcontextlost","webglcontextrestored","webglcontextcreationerror"])
    document.addEventListener(type,e=>event(contextEvents,type,{canvas:e.target?.id||e.target?.className||null,status:e.statusMessage||null}),true);
  function bucket(t){
    if(!active)return -1;
    const elapsed=t-active.start;
    return elapsed<0||elapsed>=10000?-1:elapsed<2000?0:elapsed<5000?1:2;
  }
  function beat(t){const k=bucket(stamp());if(k>=0){active.windows[k].heartbeat++;active.lastHeartbeat=stamp()-active.start;}nativeRAF(beat);}
  nativeRAF(beat);
  window.requestAnimationFrame=function(cb){
    if(typeof cb!=="function")return nativeRAF(cb);
    return nativeRAF(ts=>{
      const old=frameStamp;frameStamp=ts;
      const k=bucket(stamp());if(k>=0){active.windows[k].callbacks++;active.lastCallback=stamp()-active.start;}
      try{return cb(ts);}catch(e){exception("raf.callback",e);throw e;}finally{frameStamp=old;}
    });
  };
  const canvasIds=new WeakMap();
  function canvasId(canvas){if(!canvasIds.has(canvas))canvasIds.set(canvas,++sequence);return canvasIds.get(canvas);}
  function draw(gl){
    const t=stamp(),k=bucket(t);if(k<0||!active.select(gl.canvas))return;
    const w=active.windows[k];w.drawCalls++;
    const key=canvasId(gl.canvas)+":"+(frameStamp===null?"outside-"+Math.floor(t):frameStamp);
    if(w.lastKey!==key){w.lastKey=key;w.drawFrames++;active.lastDraw=t-active.start;}
  }
  for(const C of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
    if(!C)continue;
    for(const method of ["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"]){
      const original=C.prototype[method];
      if(typeof original!=="function"||original.__braveDiagnostic)continue;
      const wrapped=function(...args){const result=original.apply(this,args);draw(this);return result;};
      wrapped.__braveDiagnostic=true;C.prototype[method]=wrapped;
    }
    if(mode!=="baseline"){
      const original=C.prototype.getParameter;
      if(typeof original==="function"&&!original.__braveDiagnostic){
        const wrapped=function(p){
          if(p===37445||p===37446){
            event(privacyEvents,"debug-renderer-query",{parameter:p});
            // Restrict only debug identity, not limits required to initialize Three.
            return p===37445?"Generic WebGL vendor":"Generic WebGL renderer";
          }
          return original.call(this,p);
        };wrapped.__braveDiagnostic=true;C.prototype.getParameter=wrapped;
      }
    }
  }
  if(mode!=="baseline"){
    const original=CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData=function(...args){
      event(privacyEvents,"canvas-readback",{width:args[2],height:args[3]});
      if(mode==="readback-error"){
        const e=new DOMException("BUG-020 injected readback refusal","SecurityError");
        exception("injected.readback",e);throw e;
      }
      const data=original.apply(this,args);
      // Deterministic tiny perturbation; do not mutate the real canvas.
      if(data.data.length>=4)data.data[0]^=1;
      return data;
    };
    // Coarsen the API only; the measurement clock remains the captured native clock.
    performance.now=()=>Math.floor(nativeNow()/2)*2;
  }
  window.__bravePad={forward:0,yaw:0};
  Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{
    index:0,id:"BUG-020 diagnostic standard pad",connected:true,mapping:"standard",timestamp:stamp(),
    axes:[0,-window.__bravePad.forward,window.__bravePad.yaw,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))
  }]});
  function state(scene){
    if(scene==="first-planet"){
      const sim=window.__BCM_ISLAND_QA__?.sim;
      return sim?{seconds:sim.daySeconds,position:[sim.x,sim.y,sim.z],yaw:sim.yaw,mode:sim.mode}:null;
    }
    const rt=window.BCMiniSimAPI?.getRuntime?.();
    return rt?.ship?{position:rt.ship.position.toArray(),quaternion:rt.ship.quaternion.toArray(),
      velocity:rt.ship.velocity.toArray(),running:rt.running,mode:window.BCMiniSimAPI.getNetFlightMode(),
      status:document.querySelector(".bcm-mini-sim-status")?.textContent||""}:null;
  }
  function markState(){
    if(!active)return;
    const at=stamp()-active.start;
    const s=state(active.scene);
    active.states.push({at,state:s,visibility:document.visibilityState});
    if(s?.status?.startsWith("LOOP ERR")&&!active.loopError){
      active.loopError={at,message:s.status,location:"mini-sim/assets/js/mini-sim.js: render/updatePhysics catch (origin unknown)"};
    }
  }
  window.__braveDiagnostic={
    begin(scene){
      if(active)throw Error("sample already active");
      const rt=window.BCMiniSimAPI?.getRuntime?.();
      const select=scene==="first-planet"?c=>!!document.getElementById("bug020-island")?.contains(c):c=>c===rt?.renderer?.domElement;
      active={scene,start:stamp(),select,windows:[{from:0,to:2},{from:2,to:5},{from:5,to:10}].map(w=>({...w,heartbeat:0,callbacks:0,drawFrames:0,drawCalls:0})),states:[],lastHeartbeat:null,lastCallback:null,lastDraw:null};
      markState();active.timer=setInterval(markState,250);
    },
    finish(){
      if(!active)throw Error("no active sample");
      clearInterval(active.timer);markState();const a=active;active=null;
      return {scene:a.scene,start:a.start,elapsedMs:stamp()-a.start,windows:a.windows.map(({lastKey,...w})=>w),
        states:a.states,lastHeartbeat:a.lastHeartbeat,lastCallback:a.lastCallback,lastDraw:a.lastDraw,
        loopError:a.loopError||null,errors:errors.slice(),contextEvents:contextEvents.slice(),privacyEvents:privacyEvents.slice(),visibilityEvents:visibilityEvents.slice()};
    },
    snapshot(){return {errors:errors.slice(),contextEvents:contextEvents.slice(),privacyEvents:privacyEvents.slice(),visibilityEvents:visibilityEvents.slice(),userAgent:navigator.userAgent,braveAPI:!!navigator.brave,visibility:document.visibilityState};}
  };
}
function classify(sample){
  const checks=[];
  const check=(name,fn)=>{try{fn();checks.push({name,pass:true});}catch(e){checks.push({name,pass:false,assertion:e.message});}};
  for(const w of sample.windows)check("scene draw frames in "+w.from+"–"+w.to+"s",()=>assert.ok(w.drawFrames>0,"expected drawFrames > 0; actual "+w.drawFrames));
  const first=sample.states[0]?.state,last=sample.states.at(-1)?.state;
  if(sample.scene==="first-planet")check("island simulation clock advances",()=>assert.ok(last?.seconds>first?.seconds,"expected final daySeconds > initial; actual "+first?.seconds+" -> "+last?.seconds));
  else check("ship state changes during input",()=>assert.ok(first&&last&&JSON.stringify(first.quaternion)!==JSON.stringify(last.quaternion),"expected ship quaternion change during yaw input"));
  const [a,b,c]=sample.windows;
  // A slow runner with no initial frame is inconclusive, not a 2-second freeze.
  const lateFreeze=a.drawFrames>0&&b.drawFrames===0&&c.drawFrames===0;
  const status=lateFreeze?"STALL_OBSERVED":checks.every(c=>c.pass)?"NO_STALL_IN_SAMPLE":"INCONCLUSIVE_OR_OTHER_FAILURE";
  return {status,checks,heartbeatContinues:c.heartbeat>0,callbacksContinue:c.callbacks>0};
}
async function newPage(mode,record){
  const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
  const network=record.network=[];
  const add=(kind,data)=>{if(network.length<250)network.push({kind,stage,at:Date.now(),...data});};
  page.on("pageerror",e=>add("pageerror",{message:e.message,stack:e.stack||null}));
  page.on("console",msg=>{if(msg.type()==="error")add("console.error",{message:msg.text(),location:msg.location()});});
  page.on("crash",()=>add("crash",{}));
  page.on("requestfailed",req=>add("requestfailed",{url:req.url(),type:req.resourceType(),error:req.failure()?.errorText}));
  page.on("response",res=>{if(res.status()>=400)add("http-error",{url:res.url(),status:res.status(),type:res.request().resourceType()});});
  await page.addInitScript(install,mode);
  if(mode!=="baseline")await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(/^https?:$/.test(url.protocol)&&url.origin!==target.origin){
      add("privacy-block",{url:url.href,type:route.request().resourceType()});return route.abort("blockedbyclient");
    }
    return route.continue();
  });
  await page.goto(target.href,{waitUntil:"domcontentloaded",timeout:60000});
  record.environment=await page.evaluate(()=>window.__braveDiagnostic.snapshot());
  return page;
}
async function sample(page,scene,record,mode){
  stage=mode+":"+scene+":sample";persist();
  await page.evaluate(scene=>window.__braveDiagnostic.begin(scene),scene);
  await page.waitForTimeout(10000);
  const s=await page.evaluate(()=>window.__braveDiagnostic.finish());
  record.sample=s;record.result=classify(s);
  // First signals retained independently; intentional blocks/404s are not assumed causal.
  record.firstSignals={firstError:s.errors[0]||null,firstConsole:record.network.find(e=>e.kind==="console.error"||e.kind==="pageerror")||null,
    firstContext:s.contextEvents[0]||null,firstRequest:record.network.find(e=>e.kind==="requestfailed"||e.kind==="http-error")||null,
    firstLoopError:s.loopError||null};
  persist();console.log("[brave]",mode,scene,JSON.stringify({result:record.result,windows:s.windows,firstSignals:record.firstSignals,elapsedMs:s.elapsedMs}));
  await page.screenshot({path:resolve(out,mode+"-"+scene+".png"),timeout:15000}).catch(e=>{record.screenshotError=String(e);});
}
async function flight(mode,group){
  let page;
  const station=group.station={status:"INCOMPLETE"},open=group.space={status:"INCOMPLETE"};
  try{
    stage=mode+":station:startup";page=await newPage(mode,station);
    await page.locator(".bcm-mini-sim-start").first().click({timeout:30000});
    await page.locator("[data-crew-start]").first().click({timeout:30000});
    await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.running,null,{timeout:45000,polling:200});
    await page.evaluate(()=>{window.BCMDialogue?.hideOperator();window.__bravePad.yaw=.25;});
    await sample(page,"station",station,mode);
    await page.evaluate(()=>{window.__bravePad.yaw=0;});station.status="MEASURED";persist();
  }catch(e){station.failure=String(e.stack||e);if(page)station.final=await page.evaluate(()=>window.__braveDiagnostic.snapshot()).catch(()=>null);persist();}
  finally{await page?.close().catch(()=>{});}
  // Fresh straight flight; no prior yaw and no teleport. Do NOT wait for velocity
  // to settle (PERF-SPACE showed a timeout there).
  try{
    stage=mode+":space:departure";page=await newPage(mode,open);
    await page.locator(".bcm-mini-sim-start").first().click({timeout:30000});
    await page.locator("[data-crew-start]").first().click({timeout:30000});
    await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.running,null,{timeout:45000,polling:200});
    await page.evaluate(()=>{window.BCMDialogue?.hideOperator();window.__bravePad.forward=1;});
    await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().ship.position.z<-48,null,{timeout:150000,polling:200});
    open.room2=await page.evaluate(()=>window.BCMiniSimAPI.getRuntime().ship.position.toArray());persist();
    await page.waitForFunction(()=>window.BCMiniSimAPI.getNetFlightMode()==="exterior"&&window.BCMiniSimAPI.getRuntime().ship.position.z<-104,null,{timeout:150000,polling:200});
    await page.evaluate(()=>{window.__bravePad.forward=0;window.__bravePad.yaw=.25;});
    open.arrival=await page.evaluate(()=>({position:window.BCMiniSimAPI.getRuntime().ship.position.toArray(),mode:window.BCMiniSimAPI.getNetFlightMode()}));
    await sample(page,"space",open,mode);open.status="MEASURED";persist();
  }catch(e){open.failure=String(e.stack||e);if(page)open.final=await page.evaluate(()=>window.__braveDiagnostic.snapshot()).catch(()=>null);persist();}
  finally{await page?.close().catch(()=>{});}
}
async function island(mode,group){
  let page;const rec=group.island={status:"INCOMPLETE"};
  try{
    stage=mode+":first-planet:mount";page=await newPage(mode,rec);
    await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig,null,{timeout:15000,polling:200});
    const cfg=await page.evaluate(()=>({style:window.BCMFirstPlanetConfig.styleUrl,bundle:window.BCMFirstPlanetConfig.bundleUrl}));
    await page.addStyleTag({url:cfg.style});await page.addScriptTag({url:cfg.bundle,type:"module"});
    await page.waitForFunction(()=>typeof window.BCMFirstPlanet?.mount==="function",null,{timeout:15000,polling:200});
    await page.evaluate(async()=>{
      const host=document.createElement("div");host.id="bug020-island";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
      await window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:5,mode:"single"});
    });
    await page.locator("#bug020-island button",{hasText:"Start"}).first().click({timeout:30000});
    await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.sim,null,{timeout:45000,polling:200});
    await page.keyboard.down("KeyW");
    try{await sample(page,"first-planet",rec,mode);}finally{await page.keyboard.up("KeyW");}
    rec.status="MEASURED";persist();
  }catch(e){rec.failure=String(e.stack||e);if(page)rec.final=await page.evaluate(()=>window.__braveDiagnostic.snapshot()).catch(()=>null);persist();}
  finally{await page?.close().catch(()=>{});}
}
// Self-check the diagnostic decision, not the product: synthetic stopped draw
// stream must fail later-window assertions even when the independent RAF runs.
const synthetic={scene:"first-planet",windows:[{from:0,to:2,drawFrames:10,heartbeat:10,callbacks:10},{from:2,to:5,drawFrames:0,heartbeat:20,callbacks:0},{from:5,to:10,drawFrames:0,heartbeat:30,callbacks:0}],states:[{state:{seconds:0}},{state:{seconds:1}}]};
assert.equal(classify(synthetic).status,"STALL_OBSERVED");
const healthy=structuredClone(synthetic);healthy.windows[1].drawFrames=20;healthy.windows[2].drawFrames=30;assert.equal(classify(healthy).status,"NO_STALL_IN_SAMPLE");
report.detectorSelfCheck={stopped:classify(synthetic),healthy:classify(healthy)};persist();
try{
  for(const mode of modes){
    stage=mode+":launch";
    const group=report.modes[mode]={};
    // No Chromium flag is a faithful Brave Shields replacement. Disable only
    // an unrelated privacy-sandbox feature in emulation and report the args.
    const args=mode==="baseline"?[]:["--disable-features=PrivacySandboxAdsAPIs"];
    group.launchArgs=args;
    browser=await chromium.launch({executablePath,channel,args,timeout:30000,headless:process.env.BCM_QA_BRAVE_HEADFUL!=="1"});
    group.browserVersion=browser.version();persist();
    await flight(mode,group);await island(mode,group);
    await browser.close();browser=null;persist();
  }
  const results=Object.values(report.modes).flatMap(g=>[g.station,g.space,g.island]);
  report.status=results.every(s=>s?.status==="MEASURED")?"DIAGNOSTIC_COMPLETE":"INCOMPLETE";
  report.observed=results.filter(s=>s?.result?.status==="STALL_OBSERVED").length;
  report.inconclusive=results.filter(s=>s?.result?.status!=="NO_STALL_IN_SAMPLE"&&s?.result?.status!=="STALL_OBSERVED").length;
}catch(e){report.failure=String(e.stack||e);}
finally{persist();await browser?.close().catch(()=>{});clearTimeout(watchdog);console.log("[brave] "+JSON.stringify({status:report.status,observed:report.observed,inconclusive:report.inconclusive,failure:report.failure}));if(report.status!=="DIAGNOSTIC_COMPLETE")process.exitCode=1;}
