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

const helperSource="function(){\n  let active=null,frame=null,installed=false;\n  const wrappers=new WeakSet();\n  function wrap(name,fn){\n    if(typeof fn!==\"function\"||wrappers.has(fn))return fn;\n    const wrapped=function(...args){\n      if(!frame||!active?.timed)return fn.apply(this,args);\n      const parent=frame.node,node={child:0};frame.node=node;\n      const start=performance.now();\n      try{return fn.apply(this,args);}\n      finally{\n        const elapsed=performance.now()-start;\n        frame.times[name]=(frame.times[name]||0)+Math.max(0,elapsed-node.child);\n        frame.counts[name]=(frame.counts[name]||0)+1;\n        if(parent)parent.child+=elapsed;\n        frame.node=parent;\n      }\n    };\n    wrappers.add(wrapped);return wrapped;\n  }\n  function bind(){\n    if(!installed){installed=true;/*LOCAL_BINDINGS*/}\n    /*GLOBAL_BINDINGS*/\n    if(window.BCMSectorLook)window.BCMSectorLook.update=wrap(\"sectorLook\",window.BCMSectorLook.update);\n    if(window.BCMSectorSpace)window.BCMSectorSpace.update=wrap(\"sectorSpace\",window.BCMSectorSpace.update);\n  }\n  function begin(){\n    if(!active)return;\n    bind();frame={start:performance.now(),times:{},counts:{},node:null};\n  }\n  function draw(){\n    if(!frame){renderer.render(scene,camera);return;}\n    const t=performance.now();\n    renderer.render(scene,camera);\n    frame.drawMs=performance.now()-t;\n    frame.calls=renderer.info.render.calls;frame.triangles=renderer.info.render.triangles;\n    frame.points=renderer.info.render.points;frame.lines=renderer.info.render.lines;\n  }\n  function end(){\n    if(!frame||!active)return;\n    const f=frame;frame=null;\n    if(!Number.isFinite(f.calls))return;\n    f.end=performance.now();f.jsMs=f.end-f.start;\n    delete f.node;active.frames.push(f);\n    if(active.frames.length>=active.minFrames&&f.end-active.frames[0].end>=active.minMs){\n      const job=active;active=null;clearTimeout(job.timer);job.resolve(job.frames);\n    }\n  }\n  window.__BCMSpaceFrameProfile={\n    sample(timed,minFrames=12,minMs=2500){\n      if(active)throw Error(\"profile sample already active\");\n      return new Promise((resolve,reject)=>{\n        active={timed,minFrames,minMs,frames:[],resolve};\n        active.timer=setTimeout(()=>{const job=active;active=null;frame=null;reject(Error(\"only \"+job.frames.length+\" rendered frames in 90s\"));},90000);\n      });\n    }\n  };\n  return {begin,draw,end};\n}";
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
  const draw="      renderer.render(scene, camera);\n    }\n    requestAnimationFrame(render);";
  if(s.split(draw).length!==2)throw Error("ordinary scene render anchor changed");
  return s.replace(draw,"      __profile.draw();\n    }\n    __profile.end();\n    requestAnimationFrame(render);");
};

const instrumented=inject(getSource("mini-sim.js"));
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
page.on("pageerror",e=>report.errors.push(e.message));
const checkpoint=async label=>{
  const state=await page.evaluate(()=>{
    const rt=window.BCMiniSimAPI.getRuntime(),gl=rt.renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
    return {position:rt.ship.position.toArray(),velocity:rt.ship.velocity.toArray(),
      mode:window.BCMiniSimAPI.getNetFlightMode(),grid:window.BCMWarpSectorSceneManager?.snapshot()?.ready??false,
      gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      pixelRatio:rt.renderer.getPixelRatio(),drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],shadowMap:rt.renderer.shadowMap.enabled};
  });
  report.route.push({label,...state});console.log("[space-profile]",label,JSON.stringify(state));return state;
};
const median=xs=>{const a=xs.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)]??0;};
const p95=xs=>{const a=xs.slice().sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.floor(a.length*.95))]??0;};
const round=x=>+x.toFixed(3);
async function sample(timed){
  const frames=await page.evaluate(timed=>window.__BCMSpaceFrameProfile.sample(timed),timed);
  const names=[...new Set(frames.flatMap(f=>Object.keys(f.times)))];
  const intervals=frames.slice(1).map((f,i)=>f.end-frames[i].end);
  return {fps:round((frames.length-1)*1000/(frames.at(-1).end-frames[0].end)),frames:frames.length,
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
  const first=await checkpoint(label),plain=await sample(false),timed=await sample(true),details=await inventory();
  report.scenes[label]={first,plain,timed,details};
  console.log("[space-profile]",label,JSON.stringify({first,plain,timed,gridRebuilds:details.gridRebuilds}));
  await page.screenshot({path:fileURLToPath(new URL(label+".png",out))});
  await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));
}
try{
  await page.addInitScript(()=>{
    window.__qaForward=0;
    Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{
      index:0,id:"QA standard pad",connected:true,mapping:"standard",timestamp:performance.now(),
      axes:[0,-window.__qaForward,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))
    }]});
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
  await page.evaluate(()=>{window.__qaForward=1;});
  await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().ship.position.z<-48,null,{timeout:180000,polling:200});
  await checkpoint("room2-after-portal");
  await page.waitForFunction(()=>window.BCMiniSimAPI.getNetFlightMode()==="exterior"&&window.BCMiniSimAPI.getRuntime().ship.position.z<-104,null,{timeout:180000,polling:200});
  await page.evaluate(()=>{window.__qaForward=0;});
  await page.waitForFunction(()=>window.BCMWarpSectorSceneManager?.snapshot()?.ready===true,null,{timeout:90000,polling:250});
  await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().ship.velocity.length()<.5,null,{timeout:90000,polling:250});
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
}catch(error){report.failure=String(error.stack||error);console.error(report.failure);}
finally{
  await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));
  await browser.close();
  console.log(JSON.stringify({status:report.status,source:report.source,gate:report.gate,failure:report.failure}));
  if(report.status!=="PASS")process.exitCode=1;
}
