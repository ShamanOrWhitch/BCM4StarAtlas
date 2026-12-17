#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url),{chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-systems/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let page;
try{
 for(const device of ["touch","gamepad"]){
  report.stage=device+":entry";
  page=await browser.newPage(device==="touch"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(45000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  if(device==="gamepad")await page.addInitScript(()=>{const p=window.__sysPad={axes:[0,0,0,0],button:-1};Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{index:0,id:"standard",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:i===p.button,value:Number(i===p.button)}))}]});});
  const press=async n=>{await page.evaluate(n=>window.__sysPad.button=n,n);await page.waitForTimeout(240);await page.evaluate(()=>window.__sysPad.button=-1);await page.waitForTimeout(240);};
  const open=async()=>{await page.goto(url.href,{waitUntil:"domcontentloaded"});const entry=page.locator('[data-calico-entry="start"]');
   if(device==="touch")await entry.tap();else{await page.waitForFunction(()=>!!document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));for(let i=0;i<20&&!(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));i++)await press(13);assert.ok(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));await press(0);}
   await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.props.some(p=>p.system==="pump"&&p.systemVisual)&&window.BCMCalicoLivingQA()?.props.some(p=>p.system==="shields"&&p.systemVisual));};
  await open();
  const seed=await page.evaluate(()=>{const q=window.BCMCalicoLivingQA(),id=q.selected[0],key="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId),save=JSON.parse(localStorage.getItem(key));save.voyage.crew[id]={at:"medbay",target:"medbay"};localStorage.setItem(key,JSON.stringify(save));return {id,key};});
  await open();
  const plan=await page.evaluate(id=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,a=q.actors.find(a=>a.id===id),pump=q.props.find(p=>p.system==="pump"),shield=q.props.find(p=>p.system==="shields");
   const blocked=c=>C.fixedBlocked(c)||q.actors.some(o=>o.id!==id&&o.cell.x===c.x&&o.cell.y===c.y)||q.items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y);
   const choices=D.WALK_CELLS.filter(c=>Math.abs(c.x-pump.x)+Math.abs(c.y-pump.y)===1&&!blocked(c)).map(c=>D.walkPath(a.cell,c,blocked)).filter(Boolean).sort((a,b)=>a.length-b.length);
   return {a,pump,shield,path:choices[0]??null};},seed.id);
  assert.ok(plan.path,JSON.stringify(plan));assert.match(plan.pump.file,/water_filter\.glb$/);assert.match(plan.shield.file,/radar\.glb$/);assert.equal(plan.pump.room,"medbay");assert.equal(plan.shield.room,"workshop");
  report.stage=device+":pump";let from=plan.a.cell;
  for(let step=0;step<plan.path.length;){const to=plan.path[step],x=to.x-from.x,y=to.y-from.y;
   if(device==="touch")await page.locator('[data-calico-hero-direction="'+x+','+y+'"]').tap();else{
    await page.evaluate(({x,y})=>window.__sysPad.axes=[x,y,0,0],{x,y});
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.actors.find(a=>a.id===id)?.moving,seed.id);
    await page.evaluate(()=>window.__sysPad.axes=[0,0,0,0]);}
   await page.waitForFunction(({id,from})=>{const a=window.BCMCalicoLivingQA()?.actors.find(a=>a.id===id);return a&&!a.moving&&(a.cell.x!==from.x||a.cell.y!==from.y);},{id:seed.id,from});
   const reached=await page.evaluate(id=>window.BCMCalicoLivingQA().actors.find(a=>a.id===id).cell,seed.id);
   const index=plan.path.findIndex(c=>c.x===reached.x&&c.y===reached.y);assert.ok(index>=step,"every movement stays on legal path");
   if(device==="touch")assert.equal(index,step);else assert.ok(plan.path.slice(step,index+1).every((c,i)=>c.x===from.x+x*(i+1)&&c.y===from.y+y*(i+1)),"continued pad motion follows only requested edges");
   from=reached;step=index+1;
  }
  const prior=await page.evaluate(()=>window.BCMShipDamage.ship().equipment.pump);
  if(device==="touch")await page.locator("[data-calico-hero-action]").tap();else await press(0);
  await page.waitForFunction(prior=>{const q=window.BCMCalicoLivingQA?.(),v=q?.props.find(p=>p.system==="pump")?.systemVisual;return v?.on===!prior&&window.BCMShipDamage.ship().equipment.pump===!prior;},prior);
  await page.screenshot({path:new URL(device+"-R4-pump-action.png",out).pathname});
  report.stage=device+":hold";
  if(device==="touch")await page.locator("[data-calico-hold-entry]").tap();else await press(2);
  await page.waitForFunction(()=>{const w=window.BCMHullDive?.worldState?.();return w?.drawn.includes("hold-prop:pump")&&w.drawn.includes("hold-prop:shields");});
  const hold=await page.evaluate(()=>{const w=window.BCMHullDive.worldState(),root=document.querySelector("#bcm-hull-dive");return {world:w,visible:root._sideObjects.filter(o=>o.visible).map(o=>o.name),pump:window.BCMShipDamage.ship().equipment.pump};});
  assert.equal(hold.pump,!prior);assert.equal(hold.world.side,"port");assert.ok(hold.visible.includes("hold-prop:pump"));assert.ok(!hold.visible.includes("hold-prop:shields"));
  await page.screenshot({path:new URL(device+"-R4-hold-pump.png",out).pathname});
  assert.deepEqual(errors,[]);report.devices.push({device,plan,prior,hold,errors});await page.close();page=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);if(page){report.diagnostics=await page.evaluate(()=>window.BCMCalicoLivingQA?.()).catch(()=>null);await page.screenshot({path:new URL("failure.png",out).pathname}).catch(()=>{});}process.exitCode=1;}
finally{await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,stage:report.stage,failure:report.failure},null,2));await browser.close();}
