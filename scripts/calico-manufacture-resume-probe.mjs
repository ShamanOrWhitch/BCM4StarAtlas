#!/usr/bin/env node
// Actual living deck UI resumes a previously interrupted manufacture delivery.
// Seed a canonical saved physical deck, then use real mouse/touch orders only.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-manufacture/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let activePage=null;
try{
 for(const phone of [false,true]){
  const page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  activePage=page;const errors=[];page.on("pageerror",e=>{errors.push(e.message);if(errors.length===1)console.error("C2 pageerror:",e.stack);});page.setDefaultTimeout(60000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  const open=async()=>{
   await page.goto(url.href,{waitUntil:"domcontentloaded"});
   if(phone)await page.locator('[data-calico-entry="start"]').tap();else await page.locator('[data-calico-entry="start"]').click();
   await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  };
  await open();
  const saved=await page.evaluate(()=>{
   const keys=Object.keys(localStorage).filter(k=>k.startsWith("bcm-calico-ship-1:")&&k.endsWith(":physical-deck-v1"));
   if(keys.length!==1)throw Error("expected one physical ship save: "+keys.join(","));
   const key=keys[0],q=window.BCMCalicoLivingQA(),B=window.BCMShipDeckBuilds,C=window.BCMCalicoDeckItems,D=window.BCMCalicoDeckCore,I=window.BCMShipDeckItems;
   const state=JSON.parse(localStorage.getItem(key)),items=state.items;
   const grid={cells:D.WALK_CELLS,sites:[],isBlocked:C.fixedBlocked},def=B.CATALOG.workbench;
   const site=B.placeBlueprint(grid,items,"workbench",D.walkCell(7,D.deckRow(11)));
   if(!site)throw Error("workbench fixture cannot be restored");
   site.status="built";site.progress=def.seconds;site.harvestCount=1;
   const free=c=>c.room==="workshop"&&!c.door&&!C.fixedBlocked(c)&&!site.cells.some(p=>p.x===c.x&&p.y===c.y)&&!items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y)&&!q.actors.some(a=>a.cell.x===c.x&&a.cell.y===c.y);
   const cell=D.WALK_CELLS.find(free);if(!cell)throw Error("no physical interrupted delivery cell");
   const product=I.createItem({id:site.id+":product:1",type:"scrap",quantity:2,cell});
   // Keep one ore stack so the old bug could actually consume it again.
   if(!items.some(i=>i.type==="ore")){const oreCell=D.WALK_CELLS.find(c=>c.room==="cargo"&&!C.fixedBlocked(c)&&!items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y));items.push(I.createItem({id:"qa-remaining-ore",type:"ore",quantity:1,cell:oreCell}));}
   items.push(product);localStorage.setItem(key,JSON.stringify({rowScale:D.rowScale,items,sites:[site]}));
   return {key,site:site.id,product:product.id,cell:{x:cell.x,y:cell.y},stock:I.stockFromItems(items)};
  });
  // Navigating directly reloads the saved ship; no controller mutation after this.
  await open();
  const mode=page.locator("[data-calico-direct-toggle]");if(phone)await mode.tap();else await mode.click();
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
  const before=await page.evaluate(()=>window.BCMCalicoLivingQA());
  assert.deepEqual(before.stock,saved.stock);
  assert.deepEqual([...new Set(before.items.map(i=>i.visual))].sort(),["crate","jar","ore","ration","scrap","water"]);
  assert.equal(new Set(before.items.map(i=>i.model)).size,6);
  assert.ok(before.items.every(i=>i.modelSize>0&&i.frame.width>0&&i.frame.height>0));
  await page.screenshot({path:new URL((phone?"phone":"desktop")+"-C2-cargo.png",out).pathname});
  const site=before.sites.find(s=>s.id===saved.site),item=before.items.find(i=>i.id===saved.product),worker=before.actors[1];
  assert.ok(site&&item&&worker);assert.equal(site.status,"built");assert.equal(site.harvestCount,1);assert.deepEqual(item.cell,saved.cell);
  const tap=p=>phone?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
  await tap(worker.screen);await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.selected[0]===id,worker.id);
  await tap(site.screen);
  await page.waitForFunction(({id,worker})=>window.BCMCalicoLivingQA()?.items.some(i=>i.id===id&&i.carriedBy===worker&&i.attachedTo==="physical-cargo:"+worker),{id:saved.product,worker:worker.id});
  await page.screenshot({path:new URL((phone?"phone":"desktop")+"-carrying.png",out).pathname});
  await page.waitForFunction(({id,site})=>{const q=window.BCMCalicoLivingQA?.(),i=q?.items.find(i=>i.id===id);return i?.carriedBy===null&&q.cells.some(c=>c.room==="cargo"&&c.x===i.cell.x&&c.y===i.cell.y)&&q.sites.some(s=>s.id===site&&s.harvestCount===1)&&q.jobs.every(j=>!j.phase);},{id:saved.product,site:saved.site});
  const after=await page.evaluate(()=>window.BCMCalicoLivingQA());
  assert.equal(after.items.find(i=>i.id===saved.product).visual,"scrap");
  assert.equal(after.items.find(i=>i.id===saved.product).model,item.model);
  assert.equal(after.resources.glbLoads,before.resources.glbLoads);
  assert.deepEqual(after.stock,saved.stock);assert.equal(after.items.filter(i=>i.id.startsWith(saved.site+":product:")).length,1);
  assert.equal(after.sites.find(s=>s.id===saved.site).harvestCount,1);assert.deepEqual(errors,[]);
  await page.screenshot({path:new URL((phone?"phone":"desktop")+"-delivered.png",out).pathname});
  report.devices.push({phone,product:saved.product,worker:worker.id,stock:after.stock,cell:after.items.find(i=>i.id===saved.product).cell,errors});await page.close();activePage=null;
 }
 report.status="PASS";
}catch(e){report.failure=String(e.stack||e);if(activePage){try{report.diagnostics=await activePage.evaluate(()=>{const q=window.BCMCalicoLivingQA?.();return {actors:q?.actors,jobs:q?.jobs,sites:q?.sites,items:q?.items,selected:q?.selected,direct:q?.direct,status:document.querySelector("[data-calico-living-panel] [role=status]")?.textContent};});await activePage.screenshot({path:new URL("failure.png",out).pathname});}catch(error){report.diagnosticsError=String(error);}}}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
