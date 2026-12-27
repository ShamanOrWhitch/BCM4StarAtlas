#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import {fileURLToPath} from "node:url";
// T2: actual damage -> direct deck entry -> repair hold -> same deck.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-hold-repair/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser(),args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL",devices:[]};let page=null;
try{
 const requested=process.env.BCM_QA_REPAIR_DEVICE||"all";
 const fromVentedSave=process.env.BCM_QA_REPAIR_VENTED_SAVE==="1";
 for(const device of (requested==="all"?["mouse","touch","gamepad"]:[requested])){
  report.stage=device+":entry";
  // Keep desktop layout and hit testing at their original CSS dimensions while reducing raster work in software WebGL.
  page=await browser.newPage(device==="touch"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820},deviceScaleFactor:.5});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(90000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  if(fromVentedSave)await page.addInitScript(()=>{
   const crewSurvival=Object.fromEntries(["pilot","navigator","medical-1","medical-2","rig","weapons-1","weapons-2"].map(id=>[id,{reserveMs:0,hpMilli:0}]));
   const save={version:1,shipId:"calico-evac",rooms:["nose","hold","stern"].map(id=>({id,air:0})),crewSurvival};
   localStorage.setItem("bcm-ship-damage-v1:calico-evac",JSON.stringify(save));
  });
  if(device==="gamepad")await page.addInitScript(()=>{
   const p=window.__repairPad={connected:true,axes:[0,0,0,0],button:-1};Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[{index:0,id:"T2 standard gamepad",connected:true,mapping:"standard",axes:p.axes,buttons:Array.from({length:17},(_,i)=>({pressed:i===p.button,value:Number(i===p.button)}))}]});
  });
  const pad=async n=>page.evaluate(n=>window.__repairPad.button=n,n);
  const press=async n=>{await pad(n);await page.waitForTimeout(230);await pad(-1);await page.waitForTimeout(230);};
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const entry=page.locator('[data-calico-entry="start"]');
  if(device==="touch")await entry.tap();else if(device==="mouse")await entry.click();else{
   await page.waitForFunction(()=>!!document.querySelector(".bcm-mini-sim-mode-menu .bcm-gamepad-focused"));
   for(let i=0;i<20&&!(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));i++)await press(13);
   assert.ok(await entry.evaluate(e=>e.classList.contains("bcm-gamepad-focused")));await press(0);
  }
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  if(fromVentedSave){
   const recovery=await page.evaluate(()=>{
    const damage=window.BCMShipDamage,crew=window.BCMCalicoLivingQA().actors;
    return {ship:damage.shipInfo().id,crew:crew.map(a=>damage.crewSurvival(a.id).incapacitated),air:damage.ship().rooms.map(room=>room.air)};
   });
   assert.equal(recovery.ship,"calico-evac");
   assert.equal(recovery.crew.length,7);
   assert.ok(recovery.crew.every(down=>!down)&&recovery.air.every(air=>air>.9),"Vented save restores living crew and breathable compartments");
   report.ventedSaveRecovery=recovery;
  }
  await page.evaluate(()=>{
   window.__v1Canvas=document.querySelector("[data-calico-living-canvas]");
   window.__v1Turns=[];window.__v1Frames={};
   const viewport=document.querySelector(".calico-living-viewport");
   // Capture the real WebGL back buffer on the render stack, not a later asynchronous screenshot.
   viewport.addEventListener("bcm:calico-turn-frame",({detail:{direction,progress,canvas}})=>{
    if(progress!==.5)return;
    const prev=window.__v1Frames[direction];
    if(prev)return;
    window.__v1Frames[direction]={progress,width:canvas.width,height:canvas.height,png:canvas.toDataURL("image/png")};
   });
   new MutationObserver(records=>{for(const r of records){const value=r.target.dataset.calicoTransition;if(value&&!window.__v1Turns.includes(value))window.__v1Turns.push(value);}}).observe(viewport,{attributes:true,attributeFilter:["data-calico-transition"]});
  });
  const initial=await page.evaluate(()=>{
   const q=window.BCMCalicoLivingQA(),D=window.BCMShipDamage;
   D.setPartySource?.(null);D.cargo().toolkits=100;D.hit({z:-1,power:50,side:"low"});D.hit({z:-1,power:50,side:"low"});D.hit({z:-1,power:24,side:"high"});
   // These hits also light the nose. The fire dies only if the air leaves before the weld is done, so a quick repair
   // came back to a burning room and its marker (red on CI, 27.12.2026). Welding is checked without fire, the fire below.
   D.ship().rooms[0].fire=0;D.save();
   window.__repairShip=D.ship();
   return {ship:q.sessionShipId,id:q.selected[0],stock:q.stock,hp:D.hp(),breach:D.part("nose-low").breach};
  });
  assert.ok(initial.breach>0);
  const marker=page.locator('[data-calico-repair-room="0"]');await marker.waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector('[data-calico-repair-room="0"]')?.dataset.plateCount==="2");
  await page.screenshot({path:fileURLToPath(new URL(device+"-01-deck-breach.png",out))});
  report.stage=device+":hold";
  const captureTurn=async direction=>{
   await page.waitForFunction(d=>document.querySelector("[data-calico-transition]")?.dataset.calicoTransition===d,direction);
   await page.screenshot({path:fileURLToPath(new URL(device+"-V1-"+direction+".png",out))});
  };
  await Promise.all([captureTurn("deck-to-side"),device==="mouse"?marker.click():device==="touch"?marker.tap():press(2)]);
  await page.waitForFunction(()=>document.querySelector("#bcm-hull-dive[data-calico-repair]")?.dataset.calicoRepairRoom==="0"&&window.BCMHullDive?.crew?.()?.length===1);
  const hold=await page.evaluate(()=>({crew:window.BCMHullDive.crew()[0],shipsame:window.BCMShipDamage.ship()===window.__repairShip,ship:document.querySelector("#bcm-hull-dive").dataset.calicoShip}));
  assert.equal(hold.ship,initial.ship);assert.equal(hold.crew.crewId,initial.id);assert.equal(hold.crew.room,0);assert.equal(hold.crew.holds,null);assert.ok(hold.shipsame);
  await page.waitForFunction(()=>document.querySelector("#bcm-hull-dive canvas")?.width>0&&window.BCMHullDive.partScreen?.("nose-low")?.visible);
  await page.screenshot({path:fileURLToPath(new URL(device+"-02-hold-breach.png",out))});
  report.stage=device+":repair";
  let release;
  if(device==="mouse"){await page.keyboard.down("f");release=()=>page.keyboard.up("f");}
  else if(device==="gamepad"){await pad(0);release=()=>pad(-1);}
  else{
   const repair=page.locator('[data-hull-control="repair"]');await repair.waitFor({state:"visible"});
   const bounds=await repair.boundingBox();const cdp=await page.context().newCDPSession(page);
   await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}]});
   release=()=>cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  try{
   await page.waitForFunction(()=>{const p=document.querySelector("[data-hull-repair-progress]");return p&&!p.hidden&&p.dataset.part==="nose-low"&&p.value>0;});
   await page.screenshot({path:fileURLToPath(new URL(device+"-03-welding.png",out))});
   await page.waitForFunction(()=>{const p=window.BCMShipDamage.part("nose-low");return p.breach===0&&p.condition>=100;});
   await page.waitForFunction(()=>{const p=document.querySelector("[data-hull-repair-progress]");return p&&!p.hidden&&p.dataset.part==="nose-high"&&p.value>0;});
   await page.screenshot({path:fileURLToPath(new URL(device+"-03b-upper-plate.png",out))});
   await page.waitForFunction(()=>{const p=window.BCMShipDamage.part("nose-high");return p.condition===100&&!p.breach;});
  }finally{await release();}
  const repaired=await page.evaluate(()=>({hp:window.BCMShipDamage.hp(),kits:window.BCMShipDamage.cargo().toolkits,breach:window.BCMShipDamage.part("nose-low").breach}));
  assert.ok(repaired.hp>initial.hp&&repaired.kits<100);assert.equal(repaired.breach,0);
  report.stage=device+":return";
  await Promise.all([captureTurn("side-to-deck"),device==="gamepad"?press(11):device==="touch"?page.locator("[data-hull-exit]").tap():page.locator("[data-hull-exit]").click()]);
  await page.waitForFunction(()=>!document.querySelector("#bcm-hull-dive")&&!document.querySelector("[data-calico-transition]")&&window.BCMCalicoLivingQA?.()?.transition===null&&window.BCMCalicoLivingQA?.()?.actors?.length>=2);
  const v1=await page.evaluate(()=>({same:window.__v1Canvas===document.querySelector("[data-calico-living-canvas]"),turns:window.__v1Turns}));
  assert.equal(v1.same,true,"V1 retains the actual WebGL deck, no GLB reload");
  assert.deepEqual(v1.turns,["deck-to-side","side-to-deck"]);
  const frames=await page.evaluate(()=>window.__v1Frames);const intermediate={};
  for(const direction of v1.turns){
   const frame=frames[direction];assert.ok(frame,`actual intermediate frame missing: ${direction}`);assert.equal(frame.progress,.5,`exact painted midpoint: ${direction}`);
   const png=Buffer.from(frame.png.split(",")[1],"base64");assert.ok(png.length>1000&&png.readUInt32BE(0)===0x89504e47,"actual rendered PNG");
   await writeFile(new URL(device+"-V1-MID-"+direction+".png",out),png);
   intermediate[direction]={progress:frame.progress,width:frame.width,height:frame.height};
  }
  const after=await page.evaluate(()=>{const q=window.BCMCalicoLivingQA();return {same:window.BCMShipDamage.ship()===window.__repairShip,ship:q.sessionShipId,selected:q.selected[0],stock:q.stock,rooms:q.repairCompartments,hp:window.BCMShipDamage.hp()};});
  assert.ok(after.same);assert.equal(after.ship,initial.ship);assert.equal(after.selected,initial.id);assert.deepEqual(after.stock,initial.stock);assert.equal(after.hp,repaired.hp);
  assert.equal(after.rooms[0].integrity,100);assert.equal(after.rooms[0].breach,false);assert.equal(after.rooms[0].fire,0);assert.equal(after.rooms[0].markerVisible,false);assert.deepEqual(errors,[]);
  await page.screenshot({path:fileURLToPath(new URL(device+"-04-repaired-deck.png",out))});
  // A whole hull with a fire inside still calls for help on the deck, and the call ends with the fire.
  report.stage=device+":fire";
  await page.evaluate(()=>{window.BCMShipDamage.ship().rooms[0].fire=.5;});
  await page.waitForFunction(()=>{const m=document.querySelector('[data-calico-repair-room="0"]');return m&&!m.hidden&&m.textContent.startsWith("Пожар")&&m.dataset.plateCount==="0";});
  await page.screenshot({path:fileURLToPath(new URL(device+"-05-deck-fire.png",out))});
  await page.evaluate(()=>{window.BCMShipDamage.ship().rooms[0].fire=0;});
  await page.waitForFunction(()=>document.querySelector('[data-calico-repair-room="0"]')?.hidden===true);
  assert.deepEqual(errors,[]);
  report.devices.push({device,initial,hold,repaired,after,intermediate,errors});await page.close();page=null;
 }
 report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);if(page){try{report.diagnostics=await page.evaluate(()=>({hold:window.BCMHullDive?.crew?.(),q:window.BCMCalicoLivingQA?.(),part:window.BCMShipDamage?.part("nose-low"),kits:window.BCMShipDamage?.cargo()?.toolkits,crewSurvival:window.BCMShipDamage?.crewSurvival("pilot"),status:document.querySelector("[data-hull-status]")?.textContent}));await page.screenshot({path:fileURLToPath(new URL("failure.png",out))});}catch(error){report.diagnosticError=String(error);}}}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
