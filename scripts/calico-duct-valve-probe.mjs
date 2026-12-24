#!/usr/bin/env node
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-ducts/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
const requested=process.env.BCM_QA_DUCT_DEVICE||"all";
const devices=["mouse","touch","gamepad"];
assert.ok(requested==="all"||devices.includes(requested),"invalid BCM_QA_DUCT_DEVICE");
const report={status:"FAIL",requested,devices:[],stage:"launch"};
let activePage=null,activeShip=null;
try{
 for(const device of requested==="all"?devices:[requested]){
  report.stage=device+":open";report.directProof=null;
  const page=await browser.newPage(device==="touch"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  activePage=page;
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(90000);
  if(device==="gamepad")await page.addInitScript(()=>{
   const p=window.__ductPad={connected:false,axes:[0,0,0,0],button:-1};
   Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>p.connected?[{index:0,id:"Calico duct QA",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:i===p.button,value:Number(i===p.button)}))}]:[]});
  });
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  const open=async()=>{
   await page.goto(url.href,{waitUntil:"domcontentloaded"});
   const entry=page.locator('[data-calico-entry="start"]');
   if(device==="touch")await entry.tap();
   else if(device==="gamepad"){
    await page.evaluate(()=>{window.__ductPad.connected=true;const e=new Event("gamepadconnected");Object.defineProperty(e,"gamepad",{value:navigator.getGamepads()[0]});window.dispatchEvent(e);});
    const press=async n=>{await page.evaluate(n=>window.__ductPad.button=n,n);await page.waitForTimeout(230);await page.evaluate(()=>window.__ductPad.button=-1);await page.waitForTimeout(230);};
    await page.waitForFunction(()=>!!document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));
    for(let n=0;n<20&&!(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));n++)await press(13);
    assert.equal(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")),true,"pad navigates to Calico entry");
    await press(0);
   }else await entry.click();
   // The FIRST screen is the living deck, not a menu that the probe opens
   // manually. Check both immediately and after WebGL is ready.
   const firstScreen=()=>page.evaluate(()=>{
    const d=document.querySelector("dialog[data-calico-deck]");
    return !!d?.open&&d.classList.contains("bcm-calico-living-open")&&
      !d.querySelector("[data-calico-living-panel]").hidden&&
      d.querySelector("[data-calico-voyage-panel]").hidden&&d.querySelector("[data-calico-fit-panel]").hidden;
   });
   assert.equal(await firstScreen(),true,"solo entry opens deck first, never the voyage menu");
   report.stage=device+":living-deck";
   await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors?.length>=2);
   await page.locator("[data-calico-living-canvas]").waitFor({state:"visible"});
   assert.equal(await firstScreen(),true,"real Crew canvas remains the first screen");
   await page.waitForFunction(()=>{const t=window.BCMCalicoLivingQA?.()?.roomTiles;return t&&Object.keys(t).length===7&&Object.values(t).every(r=>r.floorLoaded&&r.wallLoaded);});
   await page.screenshot({path:fileURLToPath(new URL(device+"-C1-entry.png",out))});
   if(!report.directProof){
    const initial=await page.evaluate(()=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,a=q.actors.find(a=>a.id===q.selected[0]),damage=window.BCMCalicoVoyageHost.damage(q.sessionShipId);
      const blocked=c=>C.fixedBlocked(c)||q.actors.some(b=>b.id!==a.id&&b.cell.x===c.x&&b.cell.y===c.y);
      const routes=D.WALK_CELLS.filter(c=>c.room&&c.room!==a.cell.room).map(c=>D.walkPath(a.cell,c,blocked,(x,y)=>D.passageOpen(x,y,damage))).filter(p=>p?.length);
      routes.sort((a,b)=>a.length-b.length);return {a,path:routes[0]||null,direct:q.direct};});
    assert.equal(initial.direct,true);assert.ok(initial.path?.length,"direct route to another room");
    let prev=initial.a.cell;
    const visited=[prev];
    for(let step=0;step<30&&(!prev.room||prev.room===initial.a.cell.room);step++){
      // A slow renderer can complete several held-input edges before the
      // protocol releases a key. Replan from the actual cell, asserting
      // that every traversed edge stays in the commanded cardinal lane.
      const c=await page.evaluate(({id,room})=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,a=q.actors.find(a=>a.id===id),damage=window.BCMCalicoVoyageHost.damage(q.sessionShipId);
        const blocked=c=>C.fixedBlocked(c)||q.actors.some(b=>b.id!==id&&b.cell.x===c.x&&b.cell.y===c.y);
        return D.WALK_CELLS.filter(c=>c.room&&c.room!==room).map(c=>D.walkPath(a.cell,c,blocked,(x,y)=>D.passageOpen(x,y,damage))).filter(p=>p?.length).sort((a,b)=>a.length-b.length)[0]?.[0];},{id:initial.a.id,room:initial.a.cell.room});
      assert.ok(c,"route from actual cell");
      const dx=c.x-prev.x,dy=c.y-prev.y,key=dx>0?"d":dx<0?"a":dy>0?"s":"w";
      if(device==="mouse")await page.keyboard.press(key);
      else if(device==="touch")await page.locator('[data-calico-hero-direction="'+dx+','+dy+'"]').tap();
      else if(step===0)await page.evaluate(b=>window.__ductPad.button=b,dx>0?15:dx<0?14:dy>0?13:12);
      else await page.evaluate(([x,y])=>window.__ductPad.axes=[x,y,0,0],[dx,dy]);
      try{await page.waitForFunction(({id,x,y})=>{const a=window.BCMCalicoLivingQA()?.actors.find(a=>a.id===id);const started=a&&(a.moving||a.cell.x!==x||a.cell.y!==y);
        // Release in the same browser frame, before a slow protocol round trip can repeat the step.
        if(started&&window.__ductPad){window.__ductPad.axes=[0,0,0,0];window.__ductPad.button=-1;}
        return !!started;},{id:initial.a.id,x:prev.x,y:prev.y},{polling:"raf",timeout:15000});}finally{

        if(device==="gamepad")await page.evaluate(()=>{window.__ductPad.axes=[0,0,0,0];window.__ductPad.button=-1;});
      }
      await page.waitForFunction(id=>!window.BCMCalicoLivingQA()?.actors.find(a=>a.id===id)?.moving,initial.a.id,{polling:"raf",timeout:15000});
      const next=await page.evaluate(id=>window.BCMCalicoLivingQA().actors.find(a=>a.id===id).cell,initial.a.id);
      const distance=(next.x-prev.x)*dx+(next.y-prev.y)*dy;
      assert.ok(distance>=1&&next.x===prev.x+dx*distance&&next.y===prev.y+dy*distance,"only commanded cardinal edges");
      assert.ok(await page.evaluate(({prev,next,dx,dy,distance})=>{const D=window.BCMCalicoDeckCore,q=window.BCMCalicoLivingQA(),damage=window.BCMCalicoVoyageHost.damage(q.sessionShipId);let from=prev;for(let i=1;i<=distance;i++){const to=D.walkCell(prev.x+dx*i,prev.y+dy*i);if(!to||window.BCMCalicoDeckItems.fixedBlocked(to)||!D.passageOpen(from,to,damage))return false;from=to;}return from.x===next.x&&from.y===next.y;},{prev,next,dx,dy,distance}),"every edge is a legal passable cell");
      if(device==="gamepad"&&step===0)await page.screenshot({path:fileURLToPath(new URL("gamepad-C1-dpad.png",out))});
      prev=next;visited.push(next);
    }
    await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return q?.following&&q.camera.zoom>1.2;});
    const after=await page.evaluate(id=>{const q=window.BCMCalicoLivingQA();return {actor:q.actors.find(a=>a.id===id),camera:q.camera,direct:q.direct};},initial.a.id);
    assert.ok(after.actor.cell.room,"arrived inside a room: "+JSON.stringify(visited));
    assert.notEqual(after.actor.cell.room,initial.a.cell.room,JSON.stringify(visited));assert.equal(after.direct,true);
    await page.screenshot({path:fileURLToPath(new URL((device==="mouse"?"keyboard":device)+"-C1-room.png",out))});report.directProof={from:initial.a.cell,to:after.actor.cell,camera:after.camera,visited};
   }
   report.stage=device+":bound-hull";
   await page.waitForFunction(()=>{
    const q=window.BCMCalicoLivingQA?.(),H=window.BCMCalicoVoyageHost;
    return q?.sessionShipId&&q.physicalShipId===q.sessionShipId&&H?.damage(q.sessionShipId)?.shipInfo().id===H.selectedShip().id&&!H.running();
   });
   report.stage=device+":visible-ducts";
   await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.ducts?.length===2);
  };
  await open();
  if(process.env.BCM_QA_DIRECT_ONLY==="1"){report.devices.push({device,directProof:report.directProof,errors});assert.deepEqual(errors,[]);await page.close();activePage=null;continue;}
  const ship=await page.evaluate(()=>{
   const D=window.BCMShipDamage,id=D.shipInfo().id;if(!id)throw Error("physical ship not selected");
   D.setEquipment("life",false);D.setEquipment("pump",false);
   for(let i=0;i<2;i++){D.setBulkhead(i,false);D.setDuct(i,false);}
   D.ship().rooms[1].air=.65;D.setRoomGas(0,"CO2",.015);D.save();return id;
  });
  activeShip=ship;report.stage=device+":restore";
  await open();
  const read=()=>page.evaluate(id=>{
   const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoVoyageHost.damage(id);if(!D)throw Error("lost shared ship");
   return {q,pressure:[0,1,2].map(i=>D.gasAt(i).pressureKPa),hatches:D.ship().bulkheads.map(d=>d.open),valves:D.ship().ducts.map(d=>d.open)};
  },ship);
  // C1 begins in hero follow; orders on distant valve markers require the colony overview.
  if(await page.evaluate(()=>window.BCMCalicoLivingQA()?.direct)){
   if(device==="gamepad"){
    await page.evaluate(()=>window.__ductPad.button=11);
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.direct===false);
    await page.evaluate(()=>window.__ductPad.button=-1);
   }else{const mode=page.locator("[data-calico-direct-toggle]");if(device==="touch")await mode.tap();else await mode.click();}
  }
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
  const before=await read();assert.equal(before.q.physicalShipId,ship);assert.equal(before.q.sessionShipId,ship);
  assert.deepEqual(before.hatches,[false,false]);assert.deepEqual(before.valves,[false,false]);assert.ok(before.pressure[0]-before.pressure[1]>20);
  const selection=await page.evaluate(id=>{
   const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,S=window.BCMCalicoVoyageHost.damage(id),choices=[];
   for(const v of q.ducts.filter(v=>v.index===0))for(const a of q.actors)for(const side of v.sides){
    const path=D.walkPath(a.cell,side,C.fixedBlocked,(x,y)=>D.passageOpen(x,y,S));if(path?.length>1)choices.push({actor:a.id,index:v.index,length:path.length});
   }return choices.sort((a,b)=>b.length-a.length)[0]||null;
  },ship);assert.ok(selection,"reachable valve with nontrivial crew walk");
  const tap=async(point)=>{
   if(device==="touch")return page.touchscreen.tap(point.x,point.y);
   if(device==="mouse")return page.mouse.click(point.x,point.y);
   await page.evaluate(p=>new Promise((resolve,reject)=>{
    const start=performance.now(),pad=window.__ductPad;
    function move(){
     const c=window.BCMCalicoLivingQA()?.cursor,r=document.querySelector("[data-calico-living-canvas]")?.getBoundingClientRect();
     if(!c||!r)return reject(Error("missing gamepad cursor"));
     const dx=p.x-c.x,dy=p.y-c.y;
     if(Math.hypot(dx,dy)<=3){pad.axes=[0,0,0,0];return resolve();}
     if(performance.now()-start>30000){pad.axes=[0,0,0,0];return reject(Error("stick did not reach marker "+JSON.stringify({p,c})));}
     const axis=(d,size)=>Math.abs(d)<=1.5?0:Math.sign(d)*(.18+.82*Math.min(1,Math.abs(d)/(size*.12)));
     pad.axes=[axis(dx,r.width),axis(dy,r.height),0,0];requestAnimationFrame(move);
    }requestAnimationFrame(move);
   }),point);
   const frames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await page.evaluate(()=>{window.__ductPad.button=0;});await frames();await page.waitForTimeout(180);await page.evaluate(()=>{window.__ductPad.button=-1;});await frames();await page.waitForTimeout(180);
  };
  report.stage=device+":select";
  await tap(before.q.actors.find(a=>a.id===selection.actor).screen);await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.selected.includes(id),selection.actor);
  const chosen=await read(),valve=chosen.q.ducts.find(d=>d.index===0);assert.equal(valve.color,0x9b7bd9);
  report.stage=device+":valve-walk";
  // Observe the pending command continuously before issuing the input.
  // A short successful walk can finish before the next protocol roundtrip.
  await page.evaluate(id=>{
   const trace=window.__ductWalkProof={pending:false,moving:false,done:false};
   const observe=()=>{
    const q=window.BCMCalicoLivingQA?.(),v=q?.ducts.find(d=>d.index===0),a=q?.actors.find(a=>a.id===id);
    if(q?.jobs.some(j=>j.id===id&&j.transport==="duct")&&v&&!v.open){trace.pending=true;if(a?.moving)trace.moving=true;}
    if(v?.open){trace.done=true;return;}requestAnimationFrame(observe);
   };requestAnimationFrame(observe);
  },selection.actor);
  await tap(valve.screen);
  await page.waitForFunction(()=>window.__ductWalkProof?.pending&&window.__ductWalkProof?.moving);
  await page.waitForFunction(id=>{const q=window.BCMCalicoLivingQA?.(),v=q?.ducts.find(d=>d.index===0),a=q?.actors.find(a=>a.id===id);return v?.open&&v.color===0x78e3a1&&!a?.moving&&v.sides.some(s=>s.x===a.cell.x&&s.y===a.cell.y);},selection.actor);
  report.stage=device+":gas-flow";
  await page.waitForFunction(({id,p})=>{const D=window.BCMCalicoVoyageHost.damage(id),v=window.BCMCalicoLivingQA?.()?.ducts.find(d=>d.index===0);return v?.flow>0&&D.gasAt(1).pressureKPa>p+1;},{id:ship,p:before.pressure[1]});
  const after=await read();assert.deepEqual(after.hatches,[false,false]);assert.deepEqual(after.valves,[true,false]);assert.deepEqual(after.q.stock,before.q.stock);assert.deepEqual(errors,[]);
  await page.screenshot({path:fileURLToPath(new URL(device+"-open.png",out))});
  report.stage=device+":filter-enable";
  await tap((await read()).q.ducts.find(d=>d.index===0).filterScreen);
  await page.waitForFunction(()=>{const d=window.BCMCalicoLivingQA?.()?.ducts.find(d=>d.index===0);return d?.filter?.enabled&&!d.filter.operating&&d.filter.load===0&&d.filterColor===0xe3ac58;});
  // Smoke incident upstream, after the passive-flow checks.
  await page.evaluate(()=>{window.BCMShipDamage.ship().rooms[0].smoke=.32;});
  const fanStates=[];
  for(const direction of [1,-1,0]){
   report.stage=device+":fan-"+direction;
   const current=await read();
   await tap(current.q.ducts.find(d=>d.index===0).fanScreen);
   await page.waitForFunction(mode=>{const d=window.BCMCalicoLivingQA?.()?.ducts.find(d=>d.index===0);return d?.fan===mode&&d.open&&d.fanColor===(mode===0?0x788490:0x59c7ee)&&d.power===(mode===0?0:1);},direction);
   if(direction!==0){
    report.stage=device+":actual-flow-"+direction;
    await page.waitForFunction(mode=>{const d=window.BCMCalicoLivingQA?.()?.ducts.find(d=>d.index===0);return d?.fan===mode&&d.power>0&&d.arrowVisible&&d.arrowDirection===mode&&d.flow*mode>.005;},direction);
   }
   if(direction===1)await page.waitForFunction(()=>{const d=window.BCMCalicoLivingQA?.()?.ducts.find(d=>d.index===0);return d?.filter?.operating&&d.filter.captured.CO2>0&&d.filterColor===0x7fd58a;});
   if(direction===1){
    await page.waitForFunction(()=>window.BCMCalicoLivingQA().ducts.some(d=>d.index===0&&d.gauge&&d.filter.soot>0));
    await page.screenshot({path:fileURLToPath(new URL(device+"-smoke-filter.png",out))});
   }
   const live=await read();assert.deepEqual(live.hatches,[false,false]);assert.deepEqual(live.valves,[true,false]);
   fanStates.push({direction,power:live.q.ducts[0].power,flow:live.q.ducts[0].flow,arrowDirection:live.q.ducts[0].arrowDirection});
   await page.screenshot({path:fileURLToPath(new URL(device+"-fan-"+direction+".png",out))});
  }
  report.stage=device+":close-valve";
  await tap((await read()).q.ducts.find(d=>d.index===0).screen);
  await page.waitForFunction(()=>{const d=window.BCMCalicoLivingQA?.()?.ducts.find(d=>d.index===0);return d&&!d.open&&d.color===0x9b7bd9&&d.flow===0&&!d.arrowVisible&&d.arrowDirection===0;});
  const sealed=await read();assert.deepEqual(sealed.hatches,[false,false]);assert.deepEqual(sealed.valves,[false,false]);assert.deepEqual(sealed.q.stock,before.q.stock);
  assert.deepEqual(errors,[]);
  // Reopen the same saved hull without starting flight or reseeding pressure.
  report.stage=device+":persist";
  await open();
  const reopened=await read();
  assert.equal(reopened.q.physicalShipId,ship);
  assert.deepEqual(reopened.hatches,[false,false]);assert.deepEqual(reopened.valves,[false,false]);
  assert.ok(Math.abs(reopened.pressure[1]-sealed.pressure[1])<1,"sealed gas state survives reload");
  assert.equal(reopened.q.ducts[0].fan,0);assert.equal(reopened.q.ducts[0].flow,0);
  assert.equal(reopened.q.ducts[0].filter.enabled,true);assert.ok(reopened.q.ducts[0].filter.captured.CO2>0);
  assert.equal(reopened.q.ducts[0].filter.load,sealed.q.ducts[0].filter.load);
  assert.ok(reopened.q.ducts[0].filter.soot>0);
  assert.equal(reopened.q.ducts[0].filter.soot,sealed.q.ducts[0].filter.soot);
  assert.deepEqual(reopened.q.stock,before.q.stock);assert.deepEqual(errors,[]);
  if(device==="mouse"){
    report.stage=device+":filter-service";
    if(reopened.q.direct)await page.locator("[data-calico-direct-toggle]").click();
    await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return !q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
    const restored=await read();
    if(restored.q.selected[0]!==selection.actor)await tap(restored.q.actors.find(a=>a.id===selection.actor).screen);
    await page.waitForFunction(id=>window.BCMCalicoLivingQA().selected[0]===id,selection.actor);
    await tap((await read()).q.ducts.find(d=>d.index===0).filterScreen);
    await page.waitForFunction(()=>window.BCMCalicoLivingQA().ducts.some(d=>d.index===0&&!d.filter.enabled&&d.filter.soot===0&&d.filterColor===0x59c7ee));
    const serviced=await read(),f=serviced.q.ducts[0].filter;
    assert.equal(f.load,reopened.q.ducts[0].filter.captured.CO2);
    assert.ok(f.load<reopened.q.ducts[0].filter.load);
    assert.deepEqual(serviced.valves,[false,false]);assert.deepEqual(serviced.hatches,[false,false]);
    await page.screenshot({path:fileURLToPath(new URL(device+"-purge.png",out))});
    report.stage=device+":gas-layers";
    await page.evaluate(()=>window.BCMShipDamage.setRoomGas(0,"CO2",.055,0));
    await page.waitForFunction(()=>document.querySelector("[data-duct-alarm]")?.textContent.includes("CO₂ ↓"));
    await page.screenshot({path:fileURLToPath(new URL(device+"-gas-floor.png",out))});
    await page.evaluate(()=>{const D=window.BCMShipDamage;D.setRoomGas(0,"CO2",.001);D.setRoomGas(0,"CO",.0009,1);});
    await page.waitForFunction(()=>document.querySelector("[data-duct-alarm]")?.textContent.includes("CO ↑"));
    await page.screenshot({path:fileURLToPath(new URL(device+"-gas-ceiling.png",out))});
    await page.evaluate(()=>window.BCMShipDamage.setRoomGas(0,"CO",0));
    await page.waitForFunction(()=>document.querySelector("[data-duct-alarm]")?.hidden);
    report.stage=device+":isolate-leak";
    await tap(serviced.q.ducts[0].screen);
    await page.waitForFunction(()=>window.BCMShipDamage.ship().ducts[0].open);
    await page.evaluate(()=>{
      const D=window.BCMShipDamage;D.setPartySource?.(null);
      D.ship().parts.find(p=>p.kind==="plate"&&p.room===0).breach=.4;
      D.ship().rooms[0].air=.18;
    });
    await page.waitForFunction(()=>window.BCMShipDamage.ship().ducts[0].tripped&&document.querySelector("[data-duct-alarm]")?.hidden===false);
    const isolated=await read();
    assert.deepEqual(isolated.valves,[false,false]);assert.equal(isolated.q.ducts[0].flow,0);
    await page.screenshot({path:fileURLToPath(new URL(device+"-isolation.png",out))});
    assert.deepEqual(errors,[]);
  }
  report.devices.push({device,directProof:report.directProof,actor:selection.actor,path:selection.length,pressureBefore:before.pressure,pressureAfter:after.pressure,flow:after.q.ducts[0].flow,fanStates,closed:true,reopened:true,errors});await page.close();activePage=null;activeShip=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){
 report.failure=String(e.stack||e);
 if(activePage){
  try{report.diagnostics=await activePage.evaluate(id=>{
   const q=window.BCMCalicoLivingQA?.(),D=window.BCMCalicoVoyageHost?.damage(id);
   const H=window.BCMCalicoVoyageHost,rt=window.BCMiniSimAPI?.getRuntime?.();
   return {actors:q?.actors,selected:q?.selected,ducts:q?.ducts,hatches:q?.hatches,jobs:q?.jobs,cursor:q?.cursor,walk:window.__ductWalkProof,
    sessionShipId:q?.sessionShipId,physicalShipId:window.BCMShipDamage?.shipInfo?.().id,selectedShipId:H?.selectedShip()?.id,
    running:rt?.running,damageClockActive:rt?.damageClockActive,
    status:[...document.querySelectorAll('[role="status"]')].map(x=>x.textContent),
    pressure:D?[0,1,2].map(i=>D.gasAt(i).pressureKPa):null};
  },activeShip);}catch(error){report.diagnosticsError=String(error);}
  try{await activePage.screenshot({path:fileURLToPath(new URL("failure.png",out)),timeout:10000});}catch(error){report.screenshotError=String(error);}
 }
}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
