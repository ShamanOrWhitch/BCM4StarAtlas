#!/usr/bin/env node
import {fileURLToPath} from "node:url";
// T3: same physical cargo across both real views; pump the shared damaged room.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url),out=new URL(".qa-artifacts/calico-hold-cargo/",root);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let page;
try{
 const chosen=process.env.BCM_QA_CARGO_DEVICE||"all";
 for(const device of chosen==="all"?["mouse","touch","gamepad"]:[chosen]){
  report.stage=device+":deck";
  page=await browser.newPage(device==="touch"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  page.setDefaultTimeout(90000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  if(device==="gamepad")await page.addInitScript(()=>{
   const p=window.__cargoPad={connected:true,axes:[0,0,0,0],button:-1};
   Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{index:0,id:"T3 standard pad",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:i===p.button,value:Number(i===p.button)}))}]});
  });
  const pad=async n=>page.evaluate(n=>window.__cargoPad.button=n,n);
  const press=async n=>{await pad(n);await page.waitForTimeout(300);await pad(-1);await page.waitForTimeout(220);};
  const tap=loc=>device==="touch"?loc.tap():loc.click();
  const snap=()=>page.evaluate(()=>window.BCMCalicoLivingQA());
  const hold=()=>page.evaluate(()=>({cargo:window.BCMHullDive.cargoState(),crew:window.BCMHullDive.crew()[0]}));
  const shot=name=>page.screenshot({path:fileURLToPath(new URL(device+"-"+name+".png",out))});
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const entry=page.locator('[data-calico-entry="start"]');
  if(device!=="gamepad")await tap(entry);else{
   await page.waitForFunction(()=>!!document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));
   for(let i=0;i<20&&!(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));i++)await press(13);
   assert.ok(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));await press(0);
  }
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  await page.evaluate(()=>{
   window.__v1Canvas=document.querySelector("[data-calico-living-canvas]");
   window.__v1Turns=[];
   const viewport=document.querySelector(".calico-living-viewport");
   new MutationObserver(records=>{for(const r of records){const value=r.target.dataset.calicoTransition;if(value&&!window.__v1Turns.includes(value))window.__v1Turns.push(value);}}).observe(viewport,{attributes:true,attributeFilter:["data-calico-transition"]});
  });
  const initial=await snap(),actor=initial.selected[0];
  // Stage cargo by the same colony order for all three devices. The gamepad
  // scenario exercises the pad from Hold entry through return to the deck.
  // Entry follows the hero. Project the cargo target only after the real
  // colony toggle restores the full deck; the hero camera can crop it out.
  await tap(page.locator("[data-calico-direct-toggle]"));
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
  const overview=await snap(),target=overview.cells.find(c=>c.x===5&&c.y===17*overview.rowScale&&c.room==="cargo"),vp=page.viewportSize();
  assert.ok(target,"cargo target exists on the deck");
  assert.ok(target.screen.x>=0&&target.screen.x<vp.width&&target.screen.y>=0&&target.screen.y<vp.height,"cargo target visible in colony overview");
  assert.equal(overview.selected[0],actor);
  await shot("00-colony-order");
  if(device==="touch")await page.touchscreen.tap(target.screen.x,target.screen.y);else await page.mouse.click(target.screen.x,target.screen.y);
  await page.waitForFunction(id=>{const a=window.BCMCalicoLivingQA?.()?.actors.find(a=>a.id===id);return a?.cell.room==="cargo"&&!a.moving;},actor);
  await shot("01-deck-cargo");
  if(device==="gamepad"){if(!(await snap()).direct)await press(11);await press(2);}
  else if(device==="mouse")await page.keyboard.press("x");
  else await tap(page.locator("[data-calico-hold-entry]"));
  await page.waitForFunction(()=>document.querySelector("#bcm-hull-dive")?.dataset.calicoRepairRoom==="1"&&window.BCMHullDive.cargoState?.().length>=6);
  const checkMap=async()=>{
    const view=await page.evaluate(()=>{
      const map=document.querySelector("[data-hold-room]"),deck=window.BCMCalicoDeckCore;
      const x=window.BCMHullDive.crew()[0].x,side=window.BCMHoldSide.side();
      const row=deck.HOLD_SIDES[side],seg=row.find(s=>x<deck.holdY(s.y1))||row.at(-1);
      return {expected:seg.room,actual:map?.dataset.holdRoom,side,shown:map?.dataset.holdMapSide,width:map?.getBoundingClientRect().width};
    });
    assert.equal(view.actual,view.expected);assert.equal(view.side,view.shown);assert.ok(view.width>=80);
  };
  await checkMap();
  await shot("02-hold-cargo");report.stage=device+":carry";
  let cdp=null;
  async function heldTouch(name){
   cdp ||= await page.context().newCDPSession(page);
   const b=await page.locator('[data-hull-control="'+name+'"]').boundingBox();
   await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
   return ()=>cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  async function holdInput(key,button,touch){
   if(device==="mouse"){await page.keyboard.down(key);return ()=>page.keyboard.up(key);}
   if(device==="gamepad"){await pad(button);return ()=>pad(-1);}
   return heldTouch(touch);
  }
  async function moveTo(x){
   for(let i=0;i<12;i++){
    const p=(await hold()).crew;if(Math.abs(p.x-x)<.16)return;
    const right=x>p.x,release=await holdInput(right?"d":"a",right?15:14,right?"right":"left");
    try{await page.waitForFunction(({x,right})=>{const p=window.BCMHullDive.crew()[0];return right?p.x>=x-.12:p.x<=x+.12;},{x,right},{timeout:15000});}
    finally{await release();}
    await page.waitForTimeout(100);
   }
   assert.fail("could not reach side-view cargo");
  }
  // H1 (owner 19.12): A takes and puts down cargo on the pad; RB stays as the dedicated cargo button.
  async function cargoAction(button=5){
   if(device==="mouse")await page.keyboard.press("g");
   else if(device==="gamepad")await press(button);
   else await tap(page.locator('[data-hull-control="cargo"]'));
  }
  // Test a physical stack of each type. Distinct floor cell after drop.
  const moved=[];
  for(const type of ["crate","scrap"]){report.stage=device+":"+type;
   const start=await hold(),item=start.cargo.find(i=>i.type===type&&!i.carried);
   assert.ok(item);
   if(device==="touch"){const point=await page.evaluate(id=>window.BCMHullDive.cargoScreen(id),item.id);await page.touchscreen.tap(point.x,point.y);}
   else {
    await moveTo(item.x);
    const target=page.locator("[data-cargo-target]");
    for(let i=0;i<start.cargo.length&&(await target.getAttribute("data-cargo-target"))!==item.id;i++){
     if(device==="gamepad")await press(4);
     else await page.keyboard.press("Shift+g");
     await page.waitForTimeout(200);
    }
    assert.equal(await target.getAttribute("data-cargo-target"),item.id,"the intended cargo is visibly selected");
    await cargoAction(type==="crate"?0:5);
   }
   await page.waitForFunction(id=>window.BCMHullDive.cargoState().some(i=>i.id===id&&i.carried),item.id);
   const picked=(await hold()).cargo.find(i=>i.carried);assert.equal(picked.type,type);
   await checkMap();await shot("03-carry-"+type);
   const goal=type==="crate"?-.35:.25;
   if(device==="touch"){const point=await page.evaluate(x=>window.BCMHullDive.cargoScreen(x),goal);await page.touchscreen.tap(point.x,point.y);}
   else {await moveTo(goal);await cargoAction(type==="crate"?0:5);}
   await page.waitForFunction(()=>!window.BCMHullDive.cargoState().some(i=>i.carried));
   const dropped=(await hold()).cargo.find(i=>i.id===picked.id);
   assert.notDeepEqual(dropped.cell,initial.items.find(i=>i.id===picked.id).cell);moved.push(dropped);
  }
  report.stage=device+":pump";
  const flood=await page.evaluate(()=>{const D=window.BCMShipDamage;D.setEquipment("pump",false);D.ship().rooms[1].water=.25;return D.ship().rooms[1].water;});
  const pump=page.locator('[data-hull-control="pump"]');
  await page.waitForFunction(()=>document.querySelector('[data-hull-control="pump"]').textContent.includes("%"));
  await shot("03b-flood");
  const release=await holdInput("e",1,"pump");
  try{await page.waitForFunction(()=>window.BCMShipDamage.ship().rooms[1].water<.10);await shot("04-pump");}
  finally{await release();}
  if(device==="gamepad"){
    await page.evaluate(async()=>{await new Promise(requestAnimationFrame);window.BCMShipDamage.ship().rooms[1].water=.25;});
    // Two distinct button edges sampled on the actual game frame.
    await page.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame);
      for(const button of [1,-1,1,-1]){window.__cargoPad.button=button;await frame();await frame();}
    });
    assert.equal(await pump.getAttribute("aria-pressed"),"true");
    await shot("03c-latched");
  }
  if(device==="gamepad"){
    await page.waitForFunction(()=>window.BCMShipDamage.ship().rooms[1].water<=.015);
    await page.waitForFunction(()=>document.querySelector('[data-hull-control="pump"]').getAttribute("aria-pressed")==="false");
    await press(11);
  }else await tap(page.locator("[data-hull-exit]"));
  await page.waitForFunction(()=>!document.querySelector("#bcm-hull-dive")&&!document.querySelector("[data-calico-transition]")&&window.BCMCalicoLivingQA?.()?.transition===null&&window.BCMCalicoLivingQA?.()?.actors.length>=2);
  const v1=await page.evaluate(()=>({same:window.__v1Canvas===document.querySelector("[data-calico-living-canvas]"),turns:window.__v1Turns}));
  assert.equal(v1.same,true,"V1 retains the actual WebGL deck, no GLB reload");
  assert.deepEqual(v1.turns,["deck-to-side","side-to-deck"]);
  const returned=await snap(),room=(await page.evaluate(()=>window.BCMShipDamage.ship().rooms[1].water));
  assert.equal(returned.selected[0],actor);assert.deepEqual(returned.stock,initial.stock);
  for(const i of moved)assert.deepEqual(returned.items.find(p=>p.id===i.id).cell,i.cell);
  const receipt=await page.locator("[data-hold-report]").getAttribute("data-hold-report");
  assert.match(receipt,/Грузов размещено: 2/);assert.match(receipt,/Вода .*% → .*%/);
  assert.ok(room<flood);assert.deepEqual(errors,[]);await shot("05-deck-return");
  report.devices.push({device,moved,stock:returned.stock,waterBefore:flood,waterAfter:room,errors});await page.close();page=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);if(page){try{report.diagnostics=await page.evaluate(()=>({deck:window.BCMCalicoLivingQA?.(),cargo:window.BCMHullDive?.cargoState?.(),crew:window.BCMHullDive?.crew?.(),room:window.BCMShipDamage?.ship()?.rooms}));await page.screenshot({path:fileURLToPath(new URL("failure.png",out))});}catch{}}}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
