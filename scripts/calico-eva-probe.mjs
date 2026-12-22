#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const full=process.env.BCM_QA_EVA_FULL==="1";
const pad2=process.env.BCM_QA_EVA_DEVICE==="pad2";
const gamepad=pad2||process.env.BCM_QA_EVA_DEVICE==="gamepad";
const out=".qa-artifacts/calico-eva"+(pad2?"-pad2":gamepad?"-gamepad":"")+(full?"-full":"");await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",stages:[]};let page;
try{
 page=await browser.newPage(gamepad?{viewport:{width:1280,height:820}}:{viewport:{width:375,height:812},hasTouch:true,isMobile:true});page.setDefaultTimeout(90000);
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 if(gamepad)await page.addInitScript(pad2=>{
  const pads=Array.from({length:pad2?2:1},(_,index)=>({index,id:"EVA standard gamepad "+index,connected:true,mapping:"standard",button:-1,axes:[0,0,0,0]}));
  window.__evaPad=pads.at(-1);window.__evaOtherPad=pads[0];
  // Start with no saved P2 assignment. Start must claim a free crew member.
  Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>pads.map(p=>({...p,buttons:Array.from({length:17},(_,i)=>({pressed:p.button===i,value:Number(p.button===i)}))}))});
 },pad2);
 const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const press=async n=>{await page.evaluate(n=>window.__evaPad.button=n,n);await frames();await page.waitForTimeout(260);await page.evaluate(()=>window.__evaPad.button=-1);await frames();await page.waitForTimeout(240);};
 const tap=s=>pad2?page.locator(s).click():page.locator(s).tap();const shot=n=>page.screenshot({path:out+"/"+n+".png"});const q=()=>page.evaluate(()=>window.BCMCalicoLivingQA());
 // Simulate unavailable storage only during re-entry. Keep actual EVA and save logic.
 if(full||pad2)await page.addInitScript(()=>{
   let api;
   Object.defineProperty(window,"BCMCalicoDeckItems",{configurable:true,get:()=>api,set(original){
     api={...original,initialItems(stock){
       const items=original.initialItems(stock);
       window.__evaDeckItems=items;
       return items;
     },fixedBlocked(c){
       if(window.__noEvaStorage&&c.room==="cargo")return true;
       return original.fixedBlocked(c);
     }};
   }});
 });
 await page.goto(url.href,{waitUntil:"domcontentloaded"}); await page.waitForFunction(()=>!!window.BCMiniSimAPI?.getRuntime?.(),null,{polling:100}); if(gamepad&&!pad2){const start=page.locator(".bcm-mini-sim-start").first();await page.waitForFunction(()=>document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));for(let i=0;i<25&&!(await start.evaluate(n=>n.classList.contains("bcm-gamepad-focused")));i++)await press(13);assert.ok(await start.evaluate(n=>n.classList.contains("bcm-gamepad-focused")));await press(0);await page.waitForFunction(()=>document.querySelector("[data-crew-start]")?.classList.contains("bcm-gamepad-focused")&&!document.querySelector("[data-crew-start]").disabled);await press(0);}else{await tap(".bcm-mini-sim-start");await tap("[data-crew-start]");}
 await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running);
 // Start the acceptance from a legitimate restored adjacent open sector:
 // the 42-second Warp course is tested separately. All boarding/haul input is real.
 await page.evaluate(()=>{const api=window.BCMiniSimAPI;api.releaseFlightPointerLock();const s=window.BCMDeepSpaceWarpGetReturnSnapshot();if(!window.BCMDeepSpaceWarpRestoreReturnSnapshot({...s,currentSectorId:"eva-local--39-30",current:{id:"eva-local--39-30",name:"EVA local",x:-39,y:30},live:false,localPreview:true,sectorProgressed:true}))throw Error("restore sector");});
 if(pad2)await page.evaluate(()=>{window.BCMMiniSimSession.mode="multi";});
 if(gamepad&&!pad2){await press(1);await page.locator('[data-calico-entry="strategy"]').waitFor();await press(3);}else{await tap("[data-tactical-toggle]");await tap('[data-calico-entry="strategy"]');}
 await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length===7);
 if(!gamepad){const hint=page.locator(".calico-living-hint"),help=page.locator(".calico-help-toggle");assert.equal(await hint.isVisible(),false);
 await help.tap();assert.equal(await hint.isVisible(),true);await help.tap();assert.equal(await hint.isVisible(),false);}
 const hullShortcut=page.locator(".bcm-warp-hull-enter").first();
 await hullShortcut.waitFor({state:"attached"});
 assert.equal(await hullShortcut.isVisible(),false,"Flight shortcut must not cover Calico supplies");
 assert.equal(await page.locator(".calico-living-stock").first().isVisible(),true);
 const start=await q();
 if(pad2){
   const nav=start.actors.find(a=>a.id==="navigator"),radar=start.props.find(p=>p.system==="radar");
   assert.equal(nav.radarSeat?.bentLegs,4,"Navigator seated at radar before EVA");
   assert.equal(Math.abs(nav.cell.x-radar.x)+Math.abs(nav.cell.y-radar.y),1);
 }
 await shot("01-deck-entry");report.stages.push("deck entry");
 await page.locator("[data-calico-eva]").waitFor();if(gamepad){await press(9);if(!pad2)await press(9);assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute("data-calico-eva")),true,"The chosen controller focuses the airlock");await press(0);}else await tap("[data-calico-eva]");
 await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.eva?.y===0);
 const guidance=async arrow=>{
   await frames();
   assert.ok((await page.locator("[data-calico-eva]").textContent()).includes(arrow),"EVA guidance "+arrow);
 };
 await guidance("↓ 4");
 let pilotCrate;
 const entered=await q();assert.equal(entered.stock.scrap,start.stock.scrap);assert.equal(entered.eva.loot,false);await shot("02-airlock-exit");report.stages.push("airlock exit");
 if(pad2){
   assert.equal(entered.eva.crewId,"navigator");
   assert.equal(entered.actors.find(a=>a.id==="navigator").radarSeat,null);
   const pilot=q=>q.actors.find(a=>a.id==="pilot");
   const origin=pilot(entered);
   let moved=false;
   for(const axes of [[0,1],[1,0],[0,-1],[-1,0]]){
     await page.evaluate(axes=>window.__evaOtherPad.axes=[...axes,0,0],axes);
     await frames();
     const state=await q(),p=pilot(state);
     assert.equal(state.eva.y,0);
     assert.equal(state.eva.x,0);
     if(p.moving||p.x!==origin.x||p.y!==origin.y){moved=true;break;}
   }
   await page.evaluate(()=>window.__evaOtherPad.axes=[0,0,0,0]);
   assert.ok(moved,"P1 can walk on deck during P2 EVA");
   await page.evaluate(()=>{window.__evaOtherPad.axes=[0,1,0,0];});await page.waitForTimeout(550);await page.evaluate(()=>{window.__evaOtherPad.axes=[0,0,0,0];});assert.equal((await q()).eva.y,0,"P1 cannot walk for P2");
   await page.waitForFunction(()=>!window.BCMCalicoLivingQA().actors.find(a=>a.id==="pilot").moving);
   // Place one existing food crate at the pilot's feet, then use only P1 input.
   pilotCrate=await page.evaluate(()=>{
     const item=window.__evaDeckItems.find(i=>i.type==="food");
     item.cell={...window.BCMCalicoLivingQA().actors.find(a=>a.id==="pilot").cell};
     return item.id;
   });
   await frames();
   if(full)await page.keyboard.down("Space");else await page.evaluate(()=>window.__evaOtherPad.button=0);
   await frames();
   if(full)await page.keyboard.up("Space");else await page.evaluate(()=>window.__evaOtherPad.button=-1);
   await frames();
   const aboard=await q();
   assert.equal(pilot(aboard).carrying,pilotCrate,"P1 picks up food during P2 EVA");
   assert.equal(aboard.eva.crewId,"navigator","P1 cannot recall P2");
   report.stages.push("P1 pickup while P2 outside");
 }
 const travel=async (from,to)=>{const d=Math.sign(to-from);if(gamepad){await page.evaluate(d=>window.__evaPad.axes=[0,d,0,0],d);await page.waitForFunction(to=>window.BCMCalicoLivingQA()?.eva?.y===to,to);await page.evaluate(()=>window.__evaPad.axes=[0,0,0,0]);await frames();}else for(let y=from+d;d*(to-y)>=0;y+=d){await page.waitForTimeout(240);await tap('[data-calico-hero-direction="0,'+d+'"]');await page.waitForFunction(y=>window.BCMCalicoLivingQA()?.eva?.y===y,y);}};
 const act=()=>gamepad?press(0):tap("[data-calico-hero-action]");
 await travel(0,4);await guidance("· A");
 await act();await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.eva?.loot===true);
 await guidance("↑ 4");
 const collected=await q();assert.equal(collected.stock.scrap,start.stock.scrap);assert.ok(collected.eva.air<entered.eva.air);await shot("03-asteroid-scrap");report.stages.push("asteroid pickup");
 if(pad2){
   const labels=await page.locator(".calico-crew-label:visible").evaluateAll(nodes=>nodes.map(n=>{
     const {left,right,top,bottom}=n.getBoundingClientRect();
     return {id:n.dataset.crewId,left,right,top,bottom};
   }));
   assert.equal(labels.length,collected.actors.length);
   for(const [i,a] of labels.entries())for(const b of labels.slice(i+1)){
     assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
       "Overlapping crew labels: "+a.id+" / "+b.id);
   }
 }
 await travel(4,0);await guidance("· A");
 if(full)await page.evaluate(()=>window.__noEvaStorage=true);
 await act();await page.waitForFunction(()=>!window.BCMCalicoLivingQA().eva);
 if(full)await page.evaluate(()=>window.__noEvaStorage=false);
 if(!full)await page.waitForFunction(s=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.eva&&q.stock.scrap===s+1;},start.stock.scrap);
 const returned=await q();assert.equal(returned.stock.scrap,start.stock.scrap+(full?0:1));
 if(full){
   assert.ok(!returned.items.some(i=>i.id.startsWith("eva-scrap:")));
   assert.match(await page.locator("[data-calico-living-panel]>[role=status]").textContent(),/hold full|трюм полон/i);
 }else assert.ok(returned.items.some(i=>i.id.startsWith("eva-scrap:")&&i.quantity===1&&i.carriedBy===null&&i.cell));
 if(pad2){
   assert.deepEqual(returned.selected,["pilot","navigator"]);
   assert.equal(returned.actors.find(a=>a.id==="pilot").carrying,pilotCrate,"P1 keeps food after P2 returns");
 }
 if(!full)assert.equal(await page.locator("[data-calico-eva]").isVisible(),false,"same sector cannot yield twice");
 const save=await page.evaluate(id=>JSON.parse(localStorage.getItem("bcm-calico-ship-1:"+encodeURIComponent(id))),returned.sessionShipId);
 assert.equal(save.workshopStock.suitAir,full?3:2);if(full)assert.notEqual(save.workshopStock.salvaged,"-39,30");else assert.equal(save.workshopStock.salvaged,"-39,30");await shot(full?"04-full":"04-return-plus-scrap");
 if(pad2){
   await page.locator("dialog[data-calico-deck][open] [data-calico-close]").click();
   await hullShortcut.waitFor({state:"visible",timeout:10000});
 }
 assert.deepEqual(errors,[]);report.status="PASS";report.stages.push(full?"full hold return without credit":"return +1 scrap");report.before=start.stock;report.after=returned.stock;report.air=[entered.eva.air,collected.eva.air];report.suitAir=save.workshopStock.suitAir;
}catch(e){report.failure=String(e.stack||e);if(page){report.state=await page.evaluate(()=>({q:window.BCMCalicoLivingQA?.(),sector:window.BCMCalicoVoyageHost?.sector?.(),status:document.querySelector("[data-calico-living-panel]>[role=status]")?.textContent})).catch(()=>null);await page.screenshot({path:out+"/failure.png"}).catch(()=>{});}process.exitCode=1;}
finally{await writeFile(out+"/report.json",JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,stages:report.stages,failure:report.failure},null,2));await browser.close();}
