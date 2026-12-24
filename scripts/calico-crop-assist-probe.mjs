#!/usr/bin/env node
// Owner 19.12 (H4): idle Crew tends the hydroponic bed without orders.
// BCM_QA_CROP_PART=sow (default): empty bed, food short -> sown, watered, helper leaves it to grow.
// BCM_QA_CROP_PART=harvest: nearly ripe bed -> harvested and stored in the hold.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const part=process.env.BCM_QA_CROP_PART||"sow";assert.ok(["sow","harvest"].includes(part));
const out=".qa-artifacts/calico-crop-assist-"+part;await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
try{
  const context=await browser.newContext({viewport:{width:800,height:500}}),errors=[];
  context.setDefaultTimeout(60000);
  await context.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  const started=Date.now(),mark=name=>console.log(name,((Date.now()-started)/1000).toFixed(1)+"s",errors.join(" | "));
  // A fresh page per visit: a software-rendered deck can hold up its own navigation for a minute.
  let page=null;
  const open=async()=>{
    await page?.close();
    page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url.href,{waitUntil:"domcontentloaded"});
    await page.locator('[data-calico-entry="start"]').click();
    await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2).catch(e=>{mark("deck did not open");throw e;});
    mark("deck open");
  };
  await open();
  // Seed a built bed and a short larder in this isolated browser save; the work itself is the game's own.
  const seed=await page.evaluate(part=>{
    const q=window.BCMCalicoLivingQA(),B=window.BCMShipDeckBuilds,D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems;
    const physical="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId)+":physical-deck-v1",data=JSON.parse(localStorage.getItem(physical));
    const grid={cells:D.WALK_CELLS,sites:[],isBlocked:C.fixedBlocked};
    const taken=c=>q.actors.some(a=>a.cell.x===c.x&&a.cell.y===c.y);
    let site=null;
    for(const c of D.WALK_CELLS.filter(c=>c.room&&c.room!=="cargo"&&!c.door)){
      if(B.plan(grid,data.items,"hydro_bed",c).cells.some(taken))continue;
      site=B.placeBlueprint(grid,data.items,"hydro_bed",c);if(site)break;
    }
    if(!site)throw Error("No free cell for a bed");
    site.status="built";site.progress=B.CATALOG.hydro_bed.seconds;
    if(part==="harvest")site.crop={seed:"greens",watered:true,elapsed:B.CATALOG.hydro_bed.growSeconds-2};
    data.sites=[site];
    const food=data.items.filter(i=>i.type==="food");food[0].quantity=1;
    data.items=data.items.filter(i=>i.type!=="food"||i===food[0]);
    return {physical,data,hero:q.selected[0],site:site.id};
  },part);
  await context.addInitScript(({physical,data})=>{if(window===window.top)localStorage.setItem(physical,JSON.stringify(data));},seed);
  await open();
  const worker=await page.waitForFunction(()=>window.BCMCalicoLivingQA().jobs.find(j=>j.phase)?.id).then(h=>h.jsonValue());
  assert.notEqual(worker,seed.hero,"another Crew takes the work, not the player's hero");
  await page.screenshot({path:out+"/01-helper.png"});
  const bed=()=>page.evaluate(()=>{const s=window.BCMCalicoLivingQA().sites.find(s=>s.type==="hydro_bed");return {crop:s.crop,harvestCount:s.harvestCount};});
  if(part==="sow"){
    await page.waitForFunction(()=>window.BCMCalicoLivingQA().sites.find(s=>s.type==="hydro_bed").crop?.watered);
    await page.waitForFunction(id=>!window.BCMCalicoLivingQA().jobs.find(j=>j.id===id)?.phase,worker);
    const s=await bed();assert.ok(s.crop?.watered&&s.crop.elapsed<30,"left while still growing: "+JSON.stringify(s));
  }else{
    await page.waitForFunction(()=>window.BCMCalicoLivingQA().sites.find(s=>s.type==="hydro_bed").harvestCount===1);
    await page.waitForFunction(({physical,site})=>{
      const food=JSON.parse(localStorage.getItem(physical)).items.find(i=>i.id.startsWith(site+":food:"));
      return food&&food.carriedBy===null&&window.BCMCalicoDeckCore.walkCell(food.cell.x,food.cell.y)?.room==="cargo";
    },seed,{timeout:40000}).catch(async e=>{
      console.log("not stored:",JSON.stringify(await page.evaluate(({physical,site})=>{const q=window.BCMCalicoLivingQA(),items=JSON.parse(localStorage.getItem(physical)).items;
        return {jobs:q.jobs.filter(j=>j.phase||j.transport),diag:q.buildDiagnostics,items:items.filter(i=>["food","water"].includes(i.type)),site,
          actors:q.actors.map(a=>({id:a.id,cell:[a.cell.x,a.cell.y],moving:a.moving,carrying:a.carrying})),bed:q.sites.map(s=>[s.crop,s.harvestCount]),status:document.querySelector('.calico-living-stock')?.textContent};},seed)));
      await page.screenshot({path:out+"/fail.png"});throw e;
    });
  }
  await page.screenshot({path:out+"/02-done.png"});
  assert.deepEqual(errors,[]);
  console.log("PASS crop assist",part,"helper",worker,"hero",seed.hero,JSON.stringify(await bed()));
}finally{await browser.close();}
