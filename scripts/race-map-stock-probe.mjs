#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),".."),out=resolve(root,".qa-artifacts/race-map-stock");
mkdirSync(out,{recursive:true});
const report={status:"FAIL",cases:[]};
let browser;
try{
 const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
 const url=process.argv[process.argv.indexOf("--url")+1];assert.ok(url);
 browser=await chromium.launch({...qaBrowser()});
 for(const planet of ["fable","akenat","first","ioki","coast"]){
  const r={planet,errors:[],responses:[]};report.cases.push(r);
  const page=await browser.newPage({viewport:{width:800,height:450}});
  page.on("pageerror",e=>r.errors.push(e.message));
  page.on("response",resp=>{const m=new URL(resp.url()).pathname.match(/\/(race_(?:deco|shore)\/[^/]+\/[^/]+\.glb|coastal_(?:environment|pack02)\/[^/]+\/[^/]+\.glb|desert_(?:details|pack01|next_stage\/models)\/[^/]+\.glb)$/);if(resp.ok()&&m)r.responses.push(m[1]);});
  try{
   await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
   await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
   const cfg=await page.evaluate(()=>({style:window.BCMFirstPlanetConfig.styleUrl,bundle:window.BCMFirstPlanetConfig.bundleUrl}));
   await page.addStyleTag({url:cfg.style});await page.addScriptTag({url:cfg.bundle,type:"module"});
   await page.evaluate(planet=>{
    localStorage.setItem("galia-shoal-kind-v1",JSON.stringify({[planet]:"laps"}));
    const host=document.createElement("div");host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    void window.BCMFirstPlanet.mount(host,{planet,planetSeed:7,raceSeed:7,mode:"single",startMode:"race"});
   },planet);
   await page.waitForFunction(()=>window.__controlsTest?.getFleet()?.ready,null,{timeout:60000});
   if(planet==="first"){
    const expedition=page.locator('[data-twinsun-course="world"]');
    assert.equal(await expedition.getAttribute("aria-checked"),"true");
    const classic=page.locator('[data-twinsun-course="classic"]');
    await classic.click();
    assert.equal(await classic.getAttribute("aria-checked"),"true");
   }
   // The embed resolves missing planet IDs to Akenat. Exercise the game's
   // planetless Galia course explicitly to retain all six coastal checks.
   if(planet==="coast"){
    await page.evaluate(()=>{
     const q=window.__controlsTest;
     q.race.planet=undefined;
     q.race.reset("laps","classic");
     q.rebuildForProbe();
    });
    await page.waitForFunction(()=>{
     const q=window.__controlsTest,d=q.raceDecorStatus();
     return d.models.length===1 && d.variantPlanned.length===6 && q.raceShoreStatus().models.length===4;
    },null,{timeout:45000});
   }else await page.waitForFunction(()=>{
    const q=window.__controlsTest,decor=q?.raceDecorStatus?.();
    return decor && decor.models.length+Number(Boolean(decor.gateFallback))===4 && q?.raceShoreStatus?.().models.length===4;
   },null,{timeout:45000});
   const flat=planet==="first"||planet==="ioki"||planet==="coast";
   if(flat){
    r.plan=await page.evaluate(()=>window.__controlsTest.raceDecorStatus().variantPlanned);
    assert.equal(r.plan.length,planet==="first"?5:6,planet+" stock plan before async model attachment");
   }
   if(flat)await page.waitForFunction(()=>{const d=window.__controlsTest.raceDecorStatus();return d.variantPlanned.length>0&&d.variants.length===d.variantPlanned.length;},null,{timeout:45000});
   r.decor=await page.evaluate(()=>window.__controlsTest.raceDecorStatus());
   r.shore=await page.evaluate(()=>window.__controlsTest.raceShoreStatus());
   const fallback=r.decor.gateFallback;
   if(planet==="akenat"){
    assert.ok(fallback,"seed 7 must retain the procedural start arch on Akenat");
    assert.equal(fallback.file,"race_deco/akenat/lap_gate.glb");
    assert.ok(r.responses.includes(fallback.file));
    assert.ok(fallback.delta.some(height=>height < -8 || height > 2));
    assert.equal(fallback.visible,true);
    assert.equal(fallback.boxes.length,3);
    assert.ok(fallback.boxes.every(count=>count>0));
   }else assert.equal(fallback,null);
   for(const group of [r.decor,r.shore]){
    assert.deepEqual(group.models.map(m=>m.file).sort(),group.planned.filter(file=>file!==fallback?.file).sort());
    for(const m of group.models){
     if(planet==="coast")assert.match(m.file,/^coastal_(?:environment|pack02)\//);
     else assert.ok(m.file.includes("/"+planet+"/"));
     assert.ok(r.responses.includes(m.file));assert.ok(m.triangles<=1200);assert.ok(m.at.every(Number.isFinite));}
   }
   assert.deepEqual(r.decor.variants.map(m=>m.file).sort(),[...r.decor.variantPlanned].sort());
   if(flat){
    const expected=planet==="first"?["desert_details/cactus_barrel_tall.glb","desert_pack01/desert_pyramid.glb","desert_pack01/barrel_cactus_flower.glb","desert_pack01/stepped_desert_temple.glb","desert_pack01/sandstone_column.glb"]:planet==="ioki"?["desert_next_stage/models/red_rock_spires.glb", "desert_next_stage/models/ruined_watchtower.glb", "desert_pack01/sandstone_boulders.glb", "desert_pack01/sandstone_column.glb", "desert_details/rocks_sandstone.glb", "desert_details/rocks_gray.glb"]:["coastal_environment/coastal_environment/palm_tree.glb","coastal_environment/coastal_environment/navigation_buoy_red.glb","coastal_pack02/coastal_pack02/rock_cluster.glb","coastal_pack02/coastal_pack02/buoy_green.glb","coastal_pack02/coastal_pack02/buoy_yellow.glb","coastal_pack02/coastal_pack02/shore_rocks.glb"];
    assert.deepEqual(r.decor.variantPlanned.slice().sort(),expected.sort());
    for(const m of r.decor.variants){assert.ok(r.responses.includes(m.file));assert.ok(m.triangles<=800);assert.ok(m.at.every(Number.isFinite));}
   }else assert.equal(r.decor.variants.length,0);
   assert.deepEqual(r.errors,[]);
  }finally{await page.close();}
 }
 report.status="PASS";
}catch(e){report.error=String(e.stack||e);process.exitCode=1;}
finally{writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report));await browser?.close();}
