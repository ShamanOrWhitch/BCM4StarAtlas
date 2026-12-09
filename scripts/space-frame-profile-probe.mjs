#!/usr/bin/env node
// PERF-SPACE: local fixture only. Actual portal and flight input, no teleport.
// Instrumentation is injected into the served test copy, not production runtime.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mkdir,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const target=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(target.hostname,"127.0.0.1","local fixture only");
target.searchParams.set("bcm_qa_warp_nodamage","1");
const out=new URL(".qa-artifacts/space-frame-profile/",root);
await mkdir(out,{recursive:true});
const report={status:"FAIL",mode:process.env.BCM_QA_SPACE_PROFILE_MODE||"diagnostic",viewport:[1280,720],errors:[],scenes:{},route:[]};
assert.ok(["diagnostic","gate"].includes(report.mode));
const threshold=Number(process.env.BCM_QA_SPACE_MIN_FPS||6);
assert.ok(Number.isFinite(threshold)&&threshold>0);
const baselineRef=process.env.BCM_QA_SPACE_BASELINE_SHA;
const getSource=file=>baselineRef?execFileSync("git",["show",baselineRef+":mini-sim/assets/js/"+file],{cwd:root,encoding:"utf8",maxBuffer:8*1024*1024}):readFileSync(new URL("mini-sim/assets/js/"+file,root),"utf8");
report.source=baselineRef||process.env.GITHUB_SHA||execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();

const helperSource="function(){\n  let active=null,frame=null,installed=false;\n  const wrappers=new WeakSet();\n  const telemetry={loopEntries:0,completedLoops:0,ordinaryDraws:0,lastDraw:null,lastEntry:null,lastExit:null,caught:[],skipped:{}};\n  function snapshot(){\n    return {...telemetry,skipped:{...telemetry.skipped},caught:telemetry.caught.slice(),\n      rendererFrame:renderer?.info?.render?.frame??null,\n      released:miniSimReleased,externalPause,transitionBusy,towerGateTriggered,\n      position:ship.position?.toArray(),velocity:ship.velocity?.toArray(),\n      location:window.BCMMiniSimSession?.currentLocation??null,\n      mode:window.BCMiniSimAPI?.getNetFlightMode?.()??null,\n      grid:window.BCMWarpSectorSceneManager?.snapshot()?.ready??false,\n      heartbeat:window.__qaSpaceHeartbeat?.ticks??null,\n      longTasks:window.__qaSpaceHeartbeat?.longTasks?.slice()??[],\n      errors:window.__qaSpaceHeartbeat?.errors?.slice()??[],\n      visibility:document.visibilityState};\n  }\n  function caught(label,error){\n    if(telemetry.caught.length<30)telemetry.caught.push({label,at:performance.now(),message:String(error?.message||error),stack:error?.stack||null});\n  }\n  function skip(reason){telemetry.skipped[reason]=(telemetry.skipped[reason]||0)+1;}\n  function wrap(name,fn){\n    if(typeof fn!==\"function\"||wrappers.has(fn))return fn;\n    const wrapped=function(...args){\n      if(!frame||!active?.timed)return fn.apply(this,args);\n      const parent=frame.node,node={child:0};frame.node=node;\n      const start=performance.now();\n      try{return fn.apply(this,args);}\n      finally{\n        const elapsed=performance.now()-start;\n        frame.times[name]=(frame.times[name]||0)+Math.max(0,elapsed-node.child);\n        frame.counts[name]=(frame.counts[name]||0)+1;\n        if(parent)parent.child+=elapsed;\n        frame.node=parent;\n      }\n    };\n    wrappers.add(wrapped);return wrapped;\n  }\n  function bind(){\n    if(!installed){installed=true;/*LOCAL_BINDINGS*/}\n    /*GLOBAL_BINDINGS*/\n    if(window.BCMSectorLook)window.BCMSectorLook.update=wrap(\"sectorLook\",window.BCMSectorLook.update);\n    if(window.BCMSectorSpace)window.BCMSectorSpace.update=wrap(\"sectorSpace\",window.BCMSectorSpace.update);\n  }\n  function begin(){\n    telemetry.loopEntries++;telemetry.lastEntry=performance.now();\n    if(!active)return;\n    bind();frame={start:performance.now(),times:{},counts:{},node:null};\n  }\n  function draw(){\n    const t=performance.now();\n    try{renderer.render(scene,camera);}catch(error){caught(\"renderer.render\",error);throw error;}\n    telemetry.ordinaryDraws++;telemetry.lastDraw=performance.now();\n    if(!frame)return;\n    frame.drawMs=performance.now()-t;\n    frame.calls=renderer.info.render.calls;frame.triangles=renderer.info.render.triangles;\n    frame.points=renderer.info.render.points;frame.lines=renderer.info.render.lines;\n  }\n  function end(){\n    telemetry.completedLoops++;telemetry.lastExit=performance.now();\n    if(!frame||!active)return;\n    const f=frame;frame=null;\n    if(!Number.isFinite(f.calls))return;\n    f.end=performance.now();f.jsMs=f.end-f.start;\n    delete f.node;active.frames.push(f);\n    if(active.frames.length>=active.minFrames&&f.end-active.frames[0].end>=active.minMs){\n      const job=active;active=null;clearTimeout(job.timer);job.resolve({frames:job.frames,before:job.before,after:snapshot()});\n    }\n  }\n  window.__BCMSpaceFrameProfile={\n    snapshot,\n    sample(timed,minFrames=12,minMs=2500){\n      if(active)throw Error(\"profile sample already active\");\n      const before=snapshot();\n      return new Promise((resolve,reject)=>{\n        active={timed,minFrames,minMs,frames:[],resolve,before};\n        active.timer=setTimeout(()=>{const job=active;active=null;frame=null;reject(Error(\"only \"+job.frames.length+\" rendered frames in 90s; before=\"+JSON.stringify(job.before)+\"; after=\"+JSON.stringify(snapshot())));},90000);\n      });\n    }\n  };\n  return {begin,draw,end,caught,skip};\n}";
const locals=["updateBacksideVisibility","updateBacksideCamouflage","pollGamepadMenu","updatePhysics","updateDoor","updateBacksideDoors","input","updateRoom0Labyrinth","updateRoom0Rivals","collide","updateSpaceSatelliteVisibility","updateSpaceTraffic","updateShipPosts","updateGaliaContracts","updateCollisionImpact","orbitFocusedScreen","updateTowerApproachPreload","updateCinemaZones","updateLiveWall","updateLiveInterior","updateCinemaFocus","portalCoverage","towerGateCoverage","nearestDock","setStatus","showMission","paintRainbow"];
const globals=["BCMWarpSectorSceneFrame","BCMDeepSpaceWarpFrame","BCMDeepSpaceWarpPoll","BCMDeepSpaceWarpRender"];
const inject=function(s){
  const anchor="  function render(now) {";
  if(s.split(anchor).length!==2)throw Error("render profile anchor changed");
  for(const name of locals)if(!s.includes("function "+name+"("))throw Error("profile function missing "+name);
  const bindings=locals.map(n=>n+"=wrap("+JSON.stringify(n)+","+n+");").join("\n");
  const outer=globals.map(n=>"window."+n+"=wrap("+JSON.stringify(n)+",window."+n+");").join("\n");
  const code="  const __profile = ("+helperSource.replace("/*LOCAL_BINDINGS*/",bindings).replace("/*GLOBAL_BINDINGS*/",outer)+")();\n";
  s=s.replace(anchor,code+anchor+"\n    __profile.begin();");
  const released="    if (miniSimReleased) return;";
  const renderAt=s.indexOf(anchor);
  const releaseAt=s.indexOf(released,renderAt);
  assert.ok(releaseAt>renderAt,"render release guard missing");
  s=s.slice(0,releaseAt)+s.slice(releaseAt).replace(released,'    if (miniSimReleased) { __profile.skip("released"); return; }');
  const physicsCatch='        setStatus("LOOP ERR " + (err && err.message ? err.message : "pad"));';
  assert.ok(s.includes(physicsCatch),"physics catch missing");
  s=s.replace(physicsCatch,'        __profile.caught("updatePhysics",err);\n'+physicsCatch);
  for(const label of ["WARP SECTOR STREAM ERROR","WARP MODULE ERROR","WARP INPUT ERROR","RING RENDER ERROR"]){
    const call='reportDeepSpaceCallbackError("'+label+'", err);';
    assert.ok(s.includes(call),"callback catch missing "+label);
    s=s.replace(call,'__profile.caught('+JSON.stringify(label)+',err); '+call);
  }
  const draw="      renderer.render(scene, camera);\n    }\n    requestAnimationFrame(render);";
  if(s.split(draw).length!==2)throw Error("ordinary scene render anchor changed");
  return s.replace(draw,"      __profile.draw();\n    } else { __profile.skip(deepSpaceCustomRendered ? 'custom-renderer' : 'underlying-hidden'); }\n    __profile.end();\n    requestAnimationFrame(render);");
};

const instrumented=inject(getSource("mini-sim.js"));
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
page.on("pageerror",e=>report.errors.push({message:e.message,stack:e.stack||null}));
const persist=()=>writeFile(new URL("report.json",out),JSON.stringify(report,null,2));
function assertOpen(state){
  assert.equal(state.mode,"exterior","sample must remain in first space, not a landing/paused scene");
  assert.equal(state.grid,true,"first-space rock grid must remain ready");
  assert.ok(state.position[2]<-94&&state.position[2]>-200,"first-space sample left safe flight corridor: "+JSON.stringify(state.position));
  assert.equal(state.telemetry?.released,false,"Mini-Sim renderer must not be released");
  assert.equal(state.telemetry?.towerGateTriggered,false,"Tower handoff must not start");
}

const checkpoint=async label=>{
  const state=await page.evaluate(()=>{
    const rt=window.BCMiniSimAPI.getRuntime(),gl=rt.renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
    return {position:rt.ship.position.toArray(),velocity:rt.ship.velocity.toArray(),
      mode:window.BCMiniSimAPI.getNetFlightMode(),grid:window.BCMWarpSectorSceneManager?.snapshot()?.ready??false,
      gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      pixelRatio:rt.renderer.getPixelRatio(),drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],shadowMap:rt.renderer.shadowMap.enabled,
      telemetry:window.__BCMSpaceFrameProfile.snapshot(),flight:window.__qaFlight,brakeAt:window.__qaBrakeAt??null};
  });
  report.route.push({label,...state});await persist();console.log("[space-profile]",label,JSON.stringify(state));return state;
};
const median=xs=>{const a=xs.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)]??0;};
const p95=xs=>{const a=xs.slice().sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.floor(a.length*.95))]??0;};
const round=x=>+x.toFixed(3);
async function sample(timed){
  const {frames,before,after}=await page.evaluate(timed=>window.__BCMSpaceFrameProfile.sample(timed),timed);
  const deltas={loopEntries:after.loopEntries-before.loopEntries,completedLoops:after.completedLoops-before.completedLoops,
    ordinaryDraws:after.ordinaryDraws-before.ordinaryDraws,
    heartbeat:after.heartbeat-before.heartbeat,rendererFrame:after.rendererFrame-before.rendererFrame};
  assert.ok(deltas.ordinaryDraws>=frames.length,"actual successful render count must cover sampled frames");
  assert.ok(deltas.rendererFrame>=frames.length,"Three render.frame must advance for every sampled frame");
  assert.ok(deltas.heartbeat>0&&deltas.loopEntries>=frames.length,"independent RAF and game loop must advance");
  assert.equal(after.caught.length,before.caught.length,"caught game frame exceptions during sample: "+JSON.stringify(after.caught));
  const names=[...new Set(frames.flatMap(f=>Object.keys(f.times)))];
  const intervals=frames.slice(1).map((f,i)=>f.end-frames[i].end);
  return {fps:round((frames.length-1)*1000/(frames.at(-1).end-frames[0].end)),frames:frames.length,telemetry:{before,after,deltas},
    frameMs:round(median(intervals)),p95FrameMs:round(p95(intervals)),jsMs:round(median(frames.map(f=>f.jsMs))),
    renderMs:round(median(frames.map(f=>f.drawMs))),calls:median(frames.map(f=>f.calls)),
    triangles:median(frames.map(f=>f.triangles)),maxTriangles:Math.max(...frames.map(f=>f.triangles)),
    points:median(frames.map(f=>f.points)),lines:median(frames.map(f=>f.lines)),
    subsystems:Object.fromEntries(names.map(n=>[n,{exclusiveMs:round(median(frames.map(f=>f.times[n]||0))),maxMs:round(Math.max(...frames.map(f=>f.times[n]||0))),calls:frames.reduce((a,f)=>a+(f.counts[n]||0),0)}]).sort((a,b)=>b[1].exclusiveMs-a[1].exclusiveMs))};
}
async function inventory(){
  return page.evaluate(()=>{
    const rt=window.BCMiniSimAPI.getRuntime(),groups=[];
    for(const top of rt.scene.children){
      let objects=0,visibleMeshes=0,transparent=0,instanced=0;
      top.traverse(()=>objects++);
      top.traverseVisible(o=>{if(!o.isMesh&&!o.isSprite&&!o.isPoints)return;visibleMeshes++;if(o.isInstancedMesh)instanced++;
        if((Array.isArray(o.material)?o.material:[o.material]).some(m=>m?.transparent))transparent++;});
      groups.push({name:top.name||top.type,objects,visibleMeshes,transparent,instanced,visible:top.visible});
    }
    return {groups:groups.sort((a,b)=>b.objects-a.objects),geometry:rt.renderer.info.memory.geometries,textures:rt.renderer.info.memory.textures,
      programs:rt.renderer.info.programs?.length??null,gridRebuilds:window.BCMWarpSectorSceneManager?.snapshot()?.rebuildCount??null};
  });
}
async function scene(label){
  const first=await checkpoint(label);
  if(label.startsWith("open"))assertOpen(first);
  report.scenes[label]={first};await persist();
  const plain=await sample(false);report.scenes[label].plain=plain;await persist();
  const timed=await sample(true);report.scenes[label].timed=timed;await persist();
  const details=await inventory(),last=await checkpoint(label+"-end");
  if(label.startsWith("open")){
    assertOpen(last);
    for(const measured of [plain,timed])for(const state of [measured.telemetry.before,measured.telemetry.after])
      assertOpen({...state,telemetry:state});
  }
  report.scenes[label]={first,plain,timed,details,last};
  console.log("[space-profile]",label,JSON.stringify({first,plain,timed,gridRebuilds:details.gridRebuilds}));
  await page.screenshot({path:fileURLToPath(new URL(label+".png",out))});
  await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));
}
try{
  await page.addInitScript(()=>{
    window.__qaFlight="idle";
    const hb=window.__qaSpaceHeartbeat={ticks:0,longTasks:[],errors:[]};
    const raf=window.requestAnimationFrame.bind(window);
    const beat=()=>{hb.ticks++;raf(beat);};raf(beat);
    window.addEventListener("error",e=>{if(e instanceof ErrorEvent&&hb.errors.length<30)hb.errors.push({message:e.message,file:e.filename,line:e.lineno,stack:e.error?.stack||null});});
    window.addEventListener("unhandledrejection",e=>{if(hb.errors.length<30)hb.errors.push({message:String(e.reason),stack:e.reason?.stack||null});});
    try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(hb.longTasks.length<60)hb.longTasks.push({start:e.startTime,duration:e.duration});}).observe({type:"longtask",buffered:true});}catch{}
    // Real flight controls, read once per input poll: switch to reverse thrust
    // as soon as the ship reaches open space, not after a delayed Node poll.
    // Neutral thrust is NOT braking (linearDrag=.1, stopping distance ~180).
    Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>{
      const rt=window.BCMiniSimAPI?.getRuntime?.();
      if(window.__qaFlight==="depart"&&window.BCMiniSimAPI?.getNetFlightMode?.()==="exterior"&&rt.ship.position.z<-104){
        window.__qaFlight="brake";window.__qaBrakeAt={position:rt.ship.position.toArray(),velocity:rt.ship.velocity.toArray()};
      }
      if(window.__qaFlight==="brake"&&rt.ship.velocity.z>=-.25)window.__qaFlight="parked";
      const forward=window.__qaFlight==="depart"?1:window.__qaFlight==="brake"?-1:0;
      return [{index:0,id:"QA standard pad",connected:true,mapping:"standard",timestamp:performance.now(),
        axes:[0,-forward,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}];
    }});
  });
  await page.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==target.origin)return route.abort();
    if(u.pathname.endsWith("/assets/js/mini-sim.js"))return route.fulfill({contentType:"text/javascript; charset=utf-8",body:instrumented});
    if(baselineRef && /\/assets\/js\/(sector-look|warp-sector-scene)\.js$/.test(u.pathname))
      return route.fulfill({contentType:"text/javascript; charset=utf-8",body:getSource(u.pathname.split("/").pop())});
    return route.continue();
  });
  await page.goto(target.href,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMiniSimAPI?.getRuntime()?.renderer&&!!window.__BCMSpaceFrameProfile);
  await page.locator(".bcm-mini-sim-start").first().click({timeout:20000});
  await page.locator("[data-crew-start]").first().click({timeout:20000});
  await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().running,null,{timeout:40000});
  await page.waitForTimeout(2000);
  await scene("station");
  assert.ok(report.scenes.station.first.position[2]>-24.5,"must start in Room 1");
  await page.evaluate(()=>{window.__qaFlight="depart";});
  await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().ship.position.z<-48,null,{timeout:180000,polling:200});
  await checkpoint("room2-after-portal");
  await page.waitForFunction(()=>window.__qaFlight==="parked",null,{timeout:180000,polling:200});
  await checkpoint("braked-in-space");
  await page.waitForFunction(()=>window.BCMWarpSectorSceneManager?.snapshot()?.ready===true,null,{timeout:90000,polling:250});
  await page.waitForFunction(()=>window.BCMiniSimAPI.getNetFlightMode()==="exterior"&&window.BCMiniSimAPI.getRuntime().ship.velocity.length()<.5,null,{timeout:90000,polling:250});
  await scene("open");
  assert.equal(report.scenes.open.first.mode,"exterior");
  assert.equal(report.scenes.open.first.grid,true);
  // Diagnostic fill-rate experiment, never a production quality change.
  const ratio=report.scenes.open.first.pixelRatio;
  try{
    await page.evaluate(r=>window.BCMiniSimAPI.getRuntime().renderer.setPixelRatio(r*.5),ratio);
    await page.waitForTimeout(500);
    await scene("open-half-resolution");
  }finally{await page.evaluate(r=>window.BCMiniSimAPI.getRuntime().renderer.setPixelRatio(r),ratio);}
  await scene("open-restored");
  assert.deepEqual(report.errors,[]);
  report.gate={threshold,actual:report.scenes.open.plain.fps,pass:report.scenes.open.plain.fps>=threshold};
  console.log("[space-profile] FPS gate",JSON.stringify(report.gate));
  if(report.mode==="gate")assert.ok(report.gate.pass,"first space FPS below threshold: "+report.gate.actual+" < "+threshold);
  report.status="PASS";
}catch(error){
  report.failure=String(error.stack||error);
  report.failureTelemetry=await page.evaluate(()=>window.__BCMSpaceFrameProfile?.snapshot()).catch(()=>null);
  console.error(report.failure,JSON.stringify(report.failureTelemetry));
}
finally{
  await persist();
  await browser.close();
  console.log(JSON.stringify({status:report.status,source:report.source,gate:report.gate,failure:report.failure}));
  if(report.status!=="PASS")process.exitCode=1;
}
