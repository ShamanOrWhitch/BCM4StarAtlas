#!/usr/bin/env node
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url),{chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-helm/",root);await mkdir(out,{recursive:true});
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
   await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.props.some(p=>p.system==="helm"&&p.systemVisual));};
  await open();

  const read=()=>page.evaluate(()=>{const q=window.BCMCalicoLivingQA(),helm=q.props.find(p=>p.system==="helm"),pilot=q.actors.find(a=>a.id==="pilot"),key="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId),save=JSON.parse(localStorage.getItem(key));return {helm,pilot,selected:q.selected,ready:window.BCMCalicoVoyageHost.helmThrustAllowed("calico-evac"),saved:save?.helmCrew};});
  const ready=async on=>page.waitForFunction(on=>{const q=window.BCMCalicoLivingQA?.(),pilot=q?.actors.find(a=>a.id==="pilot");return pilot&&!pilot.moving&&q.props.find(p=>p.system==="helm")?.systemVisual?.on===on&&window.BCMCalicoVoyageHost.helmThrustAllowed("calico-evac")===on;},on);
  await ready(true);const initial=await read();assert.equal(initial.selected[0],"pilot");assert.equal(Math.abs(initial.pilot.cell.x-initial.helm.x)+Math.abs(initial.pilot.cell.y-initial.helm.y),1);
  const shot=name=>page.screenshot({path:fileURLToPath(new URL(device+"-"+name+".png",out))});
  assert.equal(initial.pilot.helmSeat?.bentLegs,4,"Pilot bends both hips and knees at helm");
  await shot("R6-helm-occupied");
  const dest=await page.evaluate(()=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,a=q.actors.find(a=>a.id==="pilot"),h=q.props.find(p=>p.system==="helm");return D.WALK_CELLS.find(c=>Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)===1&&Math.abs(c.x-h.x)+Math.abs(c.y-h.y)>1&&!C.fixedBlocked(c)&&!q.actors.some(o=>o.id!==a.id&&o.cell.x===c.x&&o.cell.y===c.y)&&!q.items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y));});
  assert.ok(dest);report.stage=device+":leave";
  const walk=async (from,to)=>{const x=to.x-from.x,y=to.y-from.y;assert.equal(Math.abs(x)+Math.abs(y),1);
   if(device==="touch")await page.locator('[data-calico-hero-direction="'+x+','+y+'"]').tap();else{await page.evaluate(({x,y})=>window.__sysPad.axes=[x,y,0,0],{x,y});await page.waitForFunction(from=>{
     const a=window.BCMCalicoLivingQA()?.actors.find(a=>a.id==="pilot");
     if(!a||(!a.moving&&a.cell.x===from.x&&a.cell.y===from.y))return false;
     window.__sysPad.axes=[0,0,0,0];return true;
   },from);}
   await page.waitForFunction(from=>{const a=window.BCMCalicoLivingQA()?.actors.find(a=>a.id==="pilot");return a&&!a.moving&&(a.cell.x!==from.x||a.cell.y!==from.y);},from);
   const p=(await read()).pilot.cell;assert.ok((p.x-from.x)*y===(p.y-from.y)*x&&(p.x-from.x)*x+(p.y-from.y)*y>0);if(device==="touch")assert.deepEqual(p,to);return p;};
  await walk(initial.pilot.cell,dest);await ready(false);const away=await read();assert.equal(away.saved,null);assert.equal(away.pilot.helmSeat,null);await shot("R6-helm-empty");
  // Reload and reopen via real controls; an empty helm must not be automatically reseated.
  report.stage=device+":reload";await open();await ready(false);assert.equal((await read()).saved,null);
  report.stage=device+":return";
  for(let i=0;i<30;i++){const state=await read();if(state.ready)break;
   const step=await page.evaluate(()=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,a=q.actors.find(a=>a.id==="pilot"),h=q.props.find(p=>p.system==="helm");const blocked=c=>C.fixedBlocked(c)||q.actors.some(o=>o.id!==a.id&&o.cell.x===c.x&&o.cell.y===c.y)||q.items.some(o=>o.cell?.x===c.x&&o.cell?.y===c.y);return D.WALK_CELLS.filter(c=>c.room==="bridge"&&Math.abs(c.x-h.x)+Math.abs(c.y-h.y)===1&&!blocked(c)).map(c=>D.walkPath(a.cell,c,blocked)).filter(p=>p?.length).sort((a,b)=>a.length-b.length)[0]?.[0];});assert.ok(step);await walk(state.pilot.cell,step);
  }
  await ready(true);const returned=await read();assert.equal(returned.saved,"pilot");assert.equal(returned.pilot.helmSeat?.bentLegs,4);await shot("R6-helm-restored");assert.deepEqual(errors,[]);report.devices.push({device,initial,away,returned,errors});await page.close();page=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);if(page){report.diagnostics=await page.evaluate(()=>window.BCMCalicoLivingQA?.()).catch(()=>null);await page.screenshot({path:fileURLToPath(new URL("failure.png",out))}).catch(()=>{});}process.exitCode=1;}
finally{await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,stage:report.stage,failure:report.failure},null,2));await browser.close();}
