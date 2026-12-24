#!/usr/bin/env node
// Owner 19.12 (H4): a blueprint lacks scrap -> idle Crew works ore at the bench, then the rack is built;
// with nothing left to build, the spare ore is studied at the bench. No orders.
// BCM_QA_DEVICE=phone runs the same at 375x812.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const device=process.env.BCM_QA_DEVICE==="phone"?"phone":"desktop";
const out=".qa-artifacts/calico-machine-assist-"+device;await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
try{
  const context=await browser.newContext(device==="phone"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:800,height:500}}),errors=[];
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
  // Seed a built bench, ore and a rack blueprint without scrap in this isolated save; the work itself is the game's own.
  const seed=await page.evaluate(()=>{
    const q=window.BCMCalicoLivingQA(),B=window.BCMShipDeckBuilds,I=window.BCMShipDeckItems,D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems;
    const physical="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId)+":physical-deck-v1",data=JSON.parse(localStorage.getItem(physical));
    data.items=data.items.filter(i=>i.type!=="scrap"&&i.type!=="ore");
    const grid={cells:D.WALK_CELLS,sites:[],isBlocked:C.fixedBlocked};
    const taken=c=>q.actors.some(a=>a.cell.x===c.x&&a.cell.y===c.y);
    const put=type=>{for(const c of D.WALK_CELLS.filter(c=>c.room&&c.room!=="cargo"&&!c.door)){
      if(B.plan(grid,data.items,type,c).cells.some(taken))continue;
      const s=B.placeBlueprint(grid,data.items,type,c);if(s)return s;}throw Error("No free cell for "+type);};
    const bench=put("workbench");bench.status="built";bench.progress=B.CATALOG.workbench.seconds;
    const rack=put("rack");
    const cell=D.WALK_CELLS.find(c=>c.room==="cargo"&&!c.door&&!C.fixedBlocked(c)&&!taken(c)&&!data.items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y));
    data.items.push(I.createItem({id:"qa-ore",type:"ore",quantity:2,cell}));data.sites=[bench,rack];
    return {physical,data,hero:q.selected[0],rack:rack.id,bench:bench.id};
  });
  await context.addInitScript(({physical,data})=>{if(window===window.top)localStorage.setItem(physical,JSON.stringify(data));},seed);
  await open();
  // Every line the player reads names a person, never an internal id such as "weapons-1".
  await page.evaluate(()=>{const s=document.querySelector("[data-calico-living-panel] [role=status]"),seen=window.__statusLines=[s.textContent];
    new MutationObserver(()=>seen.push(s.textContent)).observe(s,{childList:true,characterData:true,subtree:true});});
  const worker=await page.waitForFunction(()=>window.BCMCalicoLivingQA().jobs.find(j=>j.phase)?.id).then(h=>h.jsonValue());
  assert.notEqual(worker,seed.hero,"another Crew takes the work, not the player's hero");
  await page.waitForFunction(id=>window.BCMCalicoLivingQA().sites.find(s=>s.id===id).harvestCount===1,seed.bench,{timeout:180000});
  mark("ore worked");
  await page.waitForFunction(id=>window.BCMCalicoLivingQA().sites.find(s=>s.id===id).status==="built",seed.rack,{timeout:180000});
  mark("rack built");
  await page.waitForFunction(id=>window.BCMCalicoLivingQA().sites.find(s=>s.id===id).study===1,seed.bench,{timeout:180000});
  assert.equal(await page.evaluate(id=>window.BCMCalicoLivingQA().sites.find(s=>s.id===id).harvestCount,seed.bench),1,"studying makes no scrap");
  mark("ore studied");
  await page.screenshot({path:out+"/done.png"});
  const {lines,ids}=await page.evaluate(()=>({lines:window.__statusLines,ids:window.BCMCalicoLivingQA().actors.map(a=>a.id)}));
  assert.ok(lines.some(l=>/груз доставлен/.test(l)),"a delivery is reported: "+lines.join(" | "));
  assert.ok(lines.some(l=>/исследует руду/.test(l)),"the study is reported: "+lines.join(" | "));
  assert.deepEqual(lines.filter(l=>ids.some(id=>l.startsWith(id+" "))),[],"status names the crew member");
  console.log(lines.join("\n"));
  assert.deepEqual(errors,[]);
  console.log("PASS machine assist",device,"helper",worker,"hero",seed.hero);
}finally{await browser.close();}
