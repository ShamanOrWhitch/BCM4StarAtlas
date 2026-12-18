#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=".qa-artifacts/calico-eva";await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",stages:[]};let page;
try{
 page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true});page.setDefaultTimeout(90000);
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 const tap=s=>page.locator(s).tap();const shot=n=>page.screenshot({path:out+"/"+n+".png"});const q=()=>page.evaluate(()=>window.BCMCalicoLivingQA());
 await page.goto(url.href,{waitUntil:"domcontentloaded"});await tap(".bcm-mini-sim-start");await tap("[data-crew-start]");
 await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running);
 // Start the acceptance from a legitimate restored adjacent open sector:
 // the 42-second Warp course is tested separately. All boarding/haul input is real.
 await page.evaluate(()=>{const api=window.BCMiniSimAPI;api.releaseFlightPointerLock();const s=window.BCMDeepSpaceWarpGetReturnSnapshot();if(!window.BCMDeepSpaceWarpRestoreReturnSnapshot({...s,currentSectorId:"eva-local--39-30",current:{id:"eva-local--39-30",name:"EVA local",x:-39,y:30},live:false,localPreview:true,sectorProgressed:true}))throw Error("restore sector");});
 await tap("[data-tactical-toggle]");await tap('[data-calico-entry="strategy"]');
 await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length===7);
 const hint=page.locator(".calico-living-hint"),help=page.locator(".calico-help-toggle");assert.equal(await hint.isVisible(),false);
 await help.tap();assert.equal(await hint.isVisible(),true);await help.tap();assert.equal(await hint.isVisible(),false);
 const start=await q();await shot("01-deck-entry");report.stages.push("deck entry");
 await page.locator("[data-calico-eva]").waitFor();await tap("[data-calico-eva]");
 await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.eva?.y===0);
 const entered=await q();assert.equal(entered.stock.scrap,start.stock.scrap);assert.equal(entered.eva.loot,false);await shot("02-airlock-exit");report.stages.push("airlock exit");
 for(let y=1;y<=4;y++){await page.waitForTimeout(240);await tap('[data-calico-hero-direction="0,1"]');await page.waitForFunction(y=>window.BCMCalicoLivingQA()?.eva?.y===y,y);}
 await tap("[data-calico-hero-action]");await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.eva?.loot===true);
 const collected=await q();assert.equal(collected.stock.scrap,start.stock.scrap);assert.ok(collected.eva.air<entered.eva.air);await shot("03-asteroid-scrap");report.stages.push("asteroid pickup");
 for(let y=3;y>=0;y--){await page.waitForTimeout(240);await tap('[data-calico-hero-direction="0,-1"]');await page.waitForFunction(y=>window.BCMCalicoLivingQA()?.eva?.y===y,y);}
 await tap("[data-calico-hero-action]");await page.waitForFunction(s=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.eva&&q.stock.scrap===s+1;},start.stock.scrap);
 const returned=await q();assert.ok(returned.items.some(i=>i.id.startsWith("eva-scrap:")&&i.quantity===1&&i.carriedBy===null&&i.cell));
 assert.equal(await page.locator("[data-calico-eva]").isVisible(),false,"same sector cannot yield twice");
 const save=await page.evaluate(id=>JSON.parse(localStorage.getItem("bcm-calico-ship-1:"+encodeURIComponent(id))),returned.sessionShipId);
 assert.equal(save.workshopStock.suitAir,2);assert.equal(save.workshopStock.salvaged,"-39,30");await shot("04-return-plus-scrap");
 assert.deepEqual(errors,[]);report.status="PASS";report.stages.push("return +1 scrap");report.before=start.stock;report.after=returned.stock;report.air=[entered.eva.air,collected.eva.air];report.suitAir=save.workshopStock.suitAir;
}catch(e){report.failure=String(e.stack||e);if(page){report.state=await page.evaluate(()=>({q:window.BCMCalicoLivingQA?.(),sector:window.BCMCalicoVoyageHost?.sector?.(),status:document.querySelector("[data-calico-living-panel]>[role=status]")?.textContent})).catch(()=>null);await page.screenshot({path:out+"/failure.png"}).catch(()=>{});}process.exitCode=1;}
finally{await writeFile(out+"/report.json",JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,stages:report.stages,failure:report.failure},null,2));await browser.close();}
