#!/usr/bin/env node
// Actual Tower browser runtime: same seed, camera and renderer, before/after
// loading Arena kit, with a separate forced-404 session for the fallback.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,".qa-artifacts/tower-glb");mkdirSync(out,{recursive:true});
const report={status:"FAIL",stage:"boot",errors:[],requests:[],atlasRequests:[],fallbackRequests:[],cycles:[]};
let browser,release;
const save=()=>writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2));
const watchdog=setTimeout(()=>{report.status="FAIL";report.error="210s watchdog at "+report.stage;save();release?.();process.exit(1);},210000);
const mark=stage=>{report.stage=stage;save();console.log("[tower-glb]",stage);};
const asset=/\/tower\/assets\/mesh\/(platforms|wall)\/[^?]+\.glb(?:\?|$)/i;
const url=process.argv[process.argv.indexOf("--url")+1];
const normalUrl=url+(url.includes("?")?"&":"?")+"bcm_qa_tower_glb=1";
const qaUrl=normalUrl+"&bcm_tower_kit_preview=1";
async function enter(page,targetUrl=qaUrl){
  page.on("pageerror",e=>{report.errors.push(e.message);save();});
  page.setDefaultTimeout(20000);
  await page.goto(targetUrl,{waitUntil:"domcontentloaded",timeout:40000});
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
  browser=await chromium.launch({...qaBrowser(),timeout:20000});
  // Owner acceptance: normal gameplay must retain original geometry and
  // distinct surface art. Preview tests below are diagnostic only.
  mark("default-owner-visual-baseline");
  const normal=await browser.newPage({viewport:{width:960,height:720}});
  const unexpected=[];
  normal.on("request",r=>{if(asset.test(r.url())||/tower-platforms-atlas\.webp/.test(r.url()))unexpected.push(r.url());});
  await enter(normal,normalUrl);
  const restored=await snapshot(normal,"owner-default");
  assert.equal(restored.kitPreview,false);
  assert.equal(restored.models,0);
  assert.equal(restored.wallModules,0);
  assert.ok(restored.boxes>0);
  assert.ok(restored.distinctTreads>0);
  assert.deepEqual(unexpected,[]);
  await normal.close();
  const page=await browser.newPage({viewport:{width:960,height:720}});
  page.on("request",request=>{if(/\/tower-platforms-atlas\.webp(?:\?|$)/i.test(request.url()))report.atlasRequests.push(request.url());});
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
  // Hold all GLB responses: verify the shared atlas before GLTFLoader can configure
  // any source material. Check the actual public Three.js constant, not only the helper.
  await page.waitForFunction(()=>!!window.BCMTowerAPI.glbEvidence().atlasFlags,null,{timeout:15000});
  const configured=await snapshot(page,"atlas-before-glb");
  const colorAPI=await page.evaluate(()=>({revision:THREE.REVISION,legacy:THREE.sRGBEncoding??null,modern:THREE.SRGBColorSpace??null}));
  report.colorAPI=colorAPI;save();
  function assertAtlas(flags,material=false){
    assert.equal(flags.flipY,false);
    assert.equal(flags.srgb,true,"atlas must use sRGB before GLB material creation and after reentry");
    if(colorAPI.modern!==null)assert.equal(flags.colorSpace,colorAPI.modern);
    else {assert.notEqual(colorAPI.legacy,null,"Three exposes no sRGB API");assert.equal(flags.encoding,colorAPI.legacy);}
    assert.equal(flags.sampler,true,"atlas sampler must match both generators");
    if(material)assert.equal(flags.materialShared,true,"kitMaterial must use the same atlas");
  }
  assert.equal(configured.templates,0);
  assertAtlas(configured.atlasFlags);
  mark("release-kit");
  release();
  await page.waitForFunction(()=>window.BCMTowerAPI.glbEvidence().settled,null,{timeout:75000});
  const after=await snapshot(page,"after");
  hasGLB(after);assert.equal(after.templates,22,"all 18 platforms and four wall templates");
  assert.equal(after.boxes,0);assert.equal(after.models,before.boxes);
  assert.ok(after.batches>0);assert.equal(after.wallModules,46*3);assert.equal(after.atlas,1);
  assert.deepEqual(after.failures,{});
  assertAtlas(after.atlasFlags,true);
  assert.equal(after.atlasSource.length,22);
  assert.ok(after.atlasSource.every(m=>m.mapped>0&&m.valid&&m.shared&&m.flipY&&m.srgb&&m.sampler&&m.uv),"source atlas flags differ: "+JSON.stringify(after.atlasSource.filter(m=>!m.valid)));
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
  await page.waitForFunction(count=>window.BCMTowerAPI.glbEvidence().models===count,after.models,{timeout:15000});
  const rebuilt=await snapshot(page,"rebuilt");
  assert.equal(rebuilt.models,after.models);assert.equal(rebuilt.wallModules,after.wallModules);
  assert.equal(report.requests.length,22,"same-session rebuild reloaded GLBs");
  // Same hidden transition the embedding loader uses, followed by the actual
  // public ascent entry point. Never clear HTTP cache between these cycles.
  async function hide(name){
    await page.evaluate(()=>{document.querySelector(".bcm-tower").hidden=true;});
    await page.waitForFunction(()=>{const s=window.BCMTowerAPI.glbEvidence();return s.models===0&&s.batches===0;},null,{polling:100,timeout:15000});
    return snapshot(page,name);
  }
  mark("release-resources");
  const freed=await hide("freed");
  assert.equal(freed.models,0);assert.equal(freed.boxes,before.boxes);assert.equal(freed.wallModules,0);
  const memory=s=>({geometries:s.geometryMemory,textures:s.textureMemory});
  const hiddenBaseline=memory(freed);
  report.hiddenBaseline=hiddenBaseline;
  const firstRequests=report.requests.length,firstAtlases=report.atlasRequests.length;
  assert.equal(firstRequests,22);assert.equal(firstAtlases,1);
  for(const [i,seed] of [12345,12346,12345].entries()){
    mark("reentry-"+i+"-seed-"+seed);
    await page.evaluate(seed=>{if(!window.BCMTowerAPI.beginAscent({seed,mode:"single"}))throw Error("Tower ascent failed");},seed);
    await page.waitForFunction(()=>{const s=window.BCMTowerAPI.glbEvidence();return s.settled&&s.models>0&&s.player.grounded;},null,{timeout:75000});
    const visible=await snapshot(page,"reentry-"+i);
    // This assertion is deliberately before new evidence fields: on the old
    // releaseTowerKit runtime the real repeated requests alone fail it.
    assert.equal(report.requests.length-firstRequests,0,"reentry requested new GLBs");
    assert.equal(report.atlasRequests.length-firstAtlases,0,"reentry requested a new atlas");
    assert.equal(visible.seed,seed);assert.equal(visible.templates,22);assert.equal(visible.boxes,0);
    assert.equal(visible.wallModules,46*3);assert.deepEqual(visible.failures,{});
    assert.ok(visible.staticCount>0&&visible.staticHidden&&visible.staticNoRaycast,"static proxies must be hidden, matrix frozen and non-pickable");
    assert.ok(visible.player.grounded);assert.equal(visible.player.level,0);
    assert.ok(Math.abs(visible.player.y-before.player.y)<=.01,"standing height changed after reentry");
    assert.ok(visible.sample.every(m=>Math.abs(m.top-.23)<=.01),"platform top changed");
    if(seed===12345){assert.equal(visible.models,after.models);assert.equal(visible.player.sector,after.player.sector);}
    assert.equal(visible.atlasFlags.flipY,false);assert.equal(visible.atlasFlags.srgb,true);
    assertAtlas(visible.atlasFlags,true);
    assert.ok(visible.atlasFlags.width>0&&visible.atlasFlags.height>0);
    assert.equal(visible.atlasSource.length,22);assert.ok(visible.atlasSource.every(m=>m.mapped>0&&m.valid),"source atlas UV/color/sampler flags differ");
    if(i===0){
      const sheet=await page.evaluate(async()=>{
        const s=window.BCMTowerAPI.glbContactSheet();
        const image=new Image();image.src=s.png;await image.decode();
        const cv=document.createElement("canvas");cv.width=image.width;cv.height=image.height;
        const ctx=cv.getContext("2d");ctx.drawImage(image,0,0);
        const pixels=ctx.getImageData(0,0,cv.width,cv.height).data;
        const tiles=s.paths.map((path,i)=>{
          let lit=0;const col=i%6,row=Math.floor(i/6);
          const x0=Math.floor((col+.12)*cv.width/6),x1=Math.floor((col+.88)*cv.width/6);
          const y0=Math.floor((row+.12)*cv.height/4),y1=Math.floor((row+.88)*cv.height/4);
          for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
            const k=(y*cv.width+x)*4;
            if(Math.max(pixels[k],pixels[k+1],pixels[k+2])>48&&pixels[k+3]>127)lit++;
          }
          return {path,lit};
        });
        return {...s,tiles};
      });
      writeFileSync(resolve(out,"atlas-contact-sheet.png"),Buffer.from(sheet.png.split(",")[1],"base64"));
      report.atlasTiles=sheet.tiles;save();
      assert.equal(sheet.tiles.length,22);assert.ok(sheet.tiles.every(t=>t.lit>15),"black/missing model in atlas sheet: "+JSON.stringify(sheet.tiles.filter(t=>t.lit<=15)));
    }
    const hidden=await hide("hidden-"+i);
    assert.equal(hidden.models,0);assert.equal(hidden.batches,0);assert.equal(hidden.wallModules,0);
    assert.equal(hidden.templates,22);assert.equal(hidden.atlas,1);
    assert.ok(hidden.kitSuspended&&hidden.restored,"fallback proxy state not restored");
    assert.deepEqual(memory(hidden),hiddenBaseline,"hidden GPU memory did not return to baseline, cycle "+i);
    report.cycles.push({seed,visible:memory(visible),hidden:memory(hidden),newGlbs:report.requests.length-firstRequests,newAtlases:report.atlasRequests.length-firstAtlases});save();
  }
  assert.ok(freed.textureMemory<=before.textureMemory,"hidden GPU textures exceed original baseline");
  assert.ok(freed.geometryMemory<=before.geometryMemory,"hidden GPU geometry exceeds original baseline");
  assert.ok(freed.templateBytes>0,"cached CPU templates missing");
  console.log("[tower-glb] FOLLOWUP GREEN",JSON.stringify({baseline:hiddenBaseline,cycles:report.cycles,templateBytes:freed.templateBytes,atlas:freed.atlasFlags}));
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
