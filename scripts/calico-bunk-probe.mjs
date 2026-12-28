#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url),{chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-bunk/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser(),args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let page;
try{
 for(const device of (process.env.BCM_QA_BUNK_DEVICE?[process.env.BCM_QA_BUNK_DEVICE]:["touch","gamepad"])){
  const partner=device==="partner",dual=partner||device==="pair";
  report.stage=device+":entry";
  page=await browser.newPage(device==="touch"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(45000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  if(device!=="touch")await page.addInitScript(pair=>{
   const p=window.__bunkPad={axes:[0,0,0,0],button:-1};const pads=window.__pads=pair?[p,{...p}]:[p];Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>pads.map((p,index)=>({index,id:"standard",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:i===p.button,value:Number(i===p.button)}))}))});
  },dual);
  const press=(n,slot=0)=>page.evaluate(async ([n,slot])=>{
   for(const button of [n,-1]){
    window.__pads[slot].button=button;
    for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
   }
  },[n,slot]);
  const open=async()=>{
   await page.goto(url.href,{waitUntil:"domcontentloaded"});const entry=page.locator('[data-calico-entry="start"]');
   if(dual){await page.evaluate(()=>{window.BCMMiniSimSession.mode="multi";});await entry.click();}
   else if(device==="touch")await entry.tap();else{
    await page.waitForFunction(()=>!!document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));
    for(let i=0;i<20&&!(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));i++)await press(13);
    assert.ok(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));await press(0);
   }
   await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  };
  await open();
  // Seed an existing built bunk and fatigue, in an isolated browser save;
  // all resting and recovery below are performed by actual game inputs.
  const seed=await page.evaluate(partner=>{
   const q=window.BCMCalicoLivingQA(),B=window.BCMShipDeckBuilds,D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems;
   const key="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId),physical=key+":physical-deck-v1";
   const data=JSON.parse(localStorage.getItem(physical)),trip=JSON.parse(localStorage.getItem(key)),hero=q.actors.find(a=>a.id===q.selected[0]);
   const grid={cells:D.WALK_CELLS,sites:[],isBlocked:C.fixedBlocked};
   const choices=D.WALK_CELLS.filter(c=>c.room===hero.cell.room&&B.plan(grid,data.items,"bunk",c).cells.some(p=>Math.abs(p.x-hero.cell.x)+Math.abs(p.y-hero.cell.y)===1)&&!B.plan(grid,data.items,"bunk",c).cells.some(p=>q.actors.some(a=>a.cell.x===p.x&&a.cell.y===p.y)));
   let site;for(const c of choices){site=B.placeBlueprint(grid,data.items,"bunk",c);if(site)break;}
   if(!site)throw Error("No adjacent built bunk fixture");
   site.status="built";site.progress=B.CATALOG.bunk.seconds;data.sites=[site];
   trip.ticks=trip.needsTicks=240;trip.workTicks={...trip.workTicks,[hero.id]:160};trip.waterTicks={...trip.waterTicks,[hero.id]:20};trip.foodTicks={...trip.foodTicks,[hero.id]:20};
   return {key,id:hero.id,site:site.id,physical,data,trip,primary:partner?q.actors.find(a=>a.id!==hero.id).id:q.selected[0],partner};
  },partner);
  // Seed after the outgoing page has flushed its own voyage on navigation.
  await page.addInitScript(({key,physical,data,trip,partner,primary})=>{
   if(window!==window.top)return;
   if(partner)localStorage.setItem(key+":local-crew-v1",JSON.stringify([primary,null]));
   localStorage.setItem(physical,JSON.stringify(data));
   localStorage.setItem(key,JSON.stringify(trip));
  },seed);
  await open();
  // The figure of the NFT, not the stand-in: which of the two came first used to decide the result.
  await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.crewFigures.find(f=>f.id===id)?.solid,seed.id,{timeout:90000})
   .catch(async e=>{throw Error("The figure of the sleeper was not built: "+JSON.stringify(await page.evaluate(()=>window.BCMCalicoLivingQA()?.crewFigures)),{cause:e});});
  await page.waitForTimeout(500);report.stage=device+":rest";
  const read=()=>page.evaluate(({key,id})=>{const q=window.BCMCalicoLivingQA(),s=JSON.parse(localStorage.getItem(key));return {actor:q.actors.find(a=>a.id===id),site:q.sites.find(s=>s.type==="bunk"),ticks:s.ticks,work:s.workTicks[id],water:s.waterTicks[id],food:s.foodTicks[id]};},seed);
  const before=await read();console.log("bunk before",device,JSON.stringify(before));assert.equal(before.actor.restingBunk,null);assert.ok(before.work>=150);
  if(device==="touch")await page.locator("[data-calico-hero-action]").tap();else await press(0,partner?1:0);
  if(partner)assert.deepEqual(await page.evaluate(()=>window.BCMCalicoLivingQA().selected),[seed.primary,seed.id],"First P2 A must claim a separate crew member");
  await page.waitForFunction(({id,site})=>window.BCMCalicoLivingQA()?.actors.find(a=>a.id===id)?.restingBunk===site,seed);
  await page.waitForFunction(({key,id,work})=>JSON.parse(localStorage.getItem(key)).workTicks[id]<=work-4,{...seed,work:before.work});
  const after=await read();assert.ok(after.site.occupied);
  const fit=after.actor.sleeperFit;
  assert.ok(fit && fit.length>.65 && fit.length<=1 && fit.offset<.08 && fit.base>.65 && fit.base<1.05,
    "Sleeper must fit the upper bunk: "+JSON.stringify(fit));
  assert.ok(after.work<before.work);assert.ok(after.water>before.water&&after.food>before.food);
  await page.screenshot({path:fileURLToPath(new URL(device+"-R3-bunk-rest.png",out))});
  if(device==="pair"){
    // X must work as P2's first action, without a stick movement to claim a role.
    const initial=await page.evaluate(()=>window.BCMCalicoLivingQA().selected);
    await press(2,1);
    const roles=await page.evaluate(()=>window.BCMCalicoLivingQA().selected);
    assert.equal(roles[0],seed.id);
    assert.ok(roles[1]&&roles[1]!==roles[0],"First P2 X assigns a distinct crew member: "+JSON.stringify({initial,roles}));
    if(initial[1])assert.equal(roles[1],initial[1]);
    const hold=page.locator("#bcm-hull-dive[data-calico-repair]");
    await hold.waitFor();
    assert.equal(await hold.getAttribute("data-calico-crew"),roles[1]);
    await page.waitForFunction(id=>{
      const names=window.BCMHullDive?.worldState?.()?.drawn;
      return names?.includes("hold-build:bunk")&&names.includes("hold-crew:"+id);
    },seed.id);
    const fit=await page.evaluate(id=>{
      const objects=document.querySelector("#bcm-hull-dive")._sideObjects;
      const box=name=>new window.THREE.Box3().setFromObject(objects.find(o=>o.name===name));
      const bed=box("hold-build:bunk"),body=box("hold-crew:"+id);
      return {length:(body.max.x-body.min.x)/(bed.max.x-bed.min.x),base:(body.min.y-bed.min.y)/(bed.max.y-bed.min.y)};
    },seed.id);
    assert.ok(fit.length>.65&&fit.length<=1&&fit.base>.65&&fit.base<1.05,"P1 must stay on the upper bunk in P2 hold: "+JSON.stringify(fit));
    console.log("P1 in hold",fit);
    await press(11,1);
    await hold.waitFor({state:"detached"});
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.transition===null);
    assert.deepEqual(await page.evaluate(()=>window.BCMCalicoLivingQA().selected),roles);
    assert.equal((await read()).actor.restingBunk,seed.site);
  }
  if(device==="touch")await page.locator("[data-calico-hero-action]").tap();else await press(0,partner?1:0);
  await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.actors.find(a=>a.id===id)?.restingBunk===null,seed.id);
  const stopped=await read();
  // In preflight the voyage clock runs, but idle crew do not incur work debt.
  await page.waitForFunction(({key,ticks})=>JSON.parse(localStorage.getItem(key)).ticks>=ticks+4,{key:seed.key,ticks:stopped.ticks});
  const later=await read();assert.ok(later.work>=stopped.work,"leaving bunk stops recovery");assert.equal(later.site.occupied,false,"Getting up frees the bunk");
  assert.equal(later.actor.sleeperFit,null);
  assert.ok(later.actor.frame.height>=before.actor.frame.height*.85,"Standing crew regain their displayed height: "+JSON.stringify({before:before.actor.frame,later:later.actor.frame,after:later.actor}).slice(0,700));
  assert.deepEqual(errors,[]);
  report.devices.push({device,before,after,stopped,later,errors});await page.close();page=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);if(page)await page.screenshot({path:fileURLToPath(new URL("failure.png",out))}).catch(()=>{});process.exitCode=1;}
finally{await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();}
