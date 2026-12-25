#!/usr/bin/env node
// IDEA-075: Digit1 on hall floor, actual rendered scene, camera orbit and UIs, R returns to door.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/bboy-room");await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
const page=await browser.newPage({viewport:{width:800,height:450}});
const report={errors:[],status:"FAIL"};page.on("pageerror",e=>report.errors.push(e.message));
try{
  const retroResponses=new Set();
  page.on("response",r=>{const p=new URL(r.url()).pathname;if(r.ok()&&p.includes("/retro_props/"))retroResponses.add("retro_props/"+p.split("/retro_props/")[1]);});
  await page.addInitScript(()=>{
    const state={connected:false,button:-1};window.qaIslandPad=state;
    Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>state.connected?[{index:0,id:"island hint QA",connected:true,mapping:"standard",axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:i===state.button,value:Number(i===state.button)}))}]:[]});
  });
  await page.clock.install();
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
    const host=document.createElement("div");host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"fable",planetSeed:7,raceSeed:5,mode:"single"});
  });
  const gate=page.locator("#fp-room-host [data-island-control-hint]");
  await gate.waitFor({timeout:30000});
  assert.match(await gate.innerText(),/W A S D/);
  // A real controller connection establishes a neutral baseline before the
  // next physical button edge. Do not rely on a wall-clock delay during a
  // stalled software WebGL frame to establish that baseline.
  await page.evaluate(()=>{
    window.qaIslandPad.connected=true;
    const event=new Event("gamepadconnected");
    Object.defineProperty(event,"gamepad",{value:navigator.getGamepads()[0]});
    window.dispatchEvent(event);
  });
  assert.equal(await page.evaluate(()=>window.BCMInputDevice?.kind),"pointer","neutral connection must not switch input hints");
  await page.evaluate(()=>{window.qaIslandPad.button=16;});
  try{
    await page.waitForFunction(()=>document.querySelector("#fp-room-host [data-island-input]")?.getAttribute("data-island-input")==="pad",null,{timeout:10000});
  }catch(error){
    report.inputDiagnostic=await page.evaluate(()=>({focus:document.hasFocus(),visibility:document.visibilityState,device:window.BCMInputDevice?.current,kind:window.BCMInputDevice?.kind,seq:window.BCMInputDevice?.seq,pad:window.qaIslandPad,dom:document.querySelector("#fp-room-host [data-island-input]")?.getAttribute("data-island-input")}));
    throw error;
  }
  report.padHint=await gate.innerText();assert.match(report.padHint,/Y — сесть/);assert.doesNotMatch(report.padHint,/W A S D/);
  await page.evaluate(()=>{window.qaIslandPad.button=-1;window.qaIslandPad.connected=false;});
  await page.keyboard.press("j");
  await page.waitForFunction(()=>document.querySelector("#fp-room-host [data-island-input]")?.getAttribute("data-island-input")==="pointer",null,{timeout:10000});
  report.keyboardHint=await gate.innerText();assert.match(report.keyboardHint,/W A S D/);
  await page.locator("#fp-room-host button",{hasText:"Start"}).first().click({timeout:30000});
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.sim);
  await page.evaluate(()=>{const {sim,layout}=window.__BCM_ISLAND_QA__;const h=layout.houses.find(h=>h.id==="hall");sim.x=h.x;sim.z=h.z;sim.vx=sim.vz=sim.vy=0;});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.sim.onHallFloor());await page.waitForTimeout(1000);
  const stats=()=>page.evaluate(()=>window.__BCM_ISLAND_QA__.roomStats?.()??null);
  const hallButton=page.locator("#fp-room-host [data-bcm-hall-mode=solo]");
  await hallButton.waitFor({timeout:10000});assert.equal(await hallButton.innerText(),"Соло");
  report.before=await stats();
  // A complete trusted tap between simulation frames must not be lost.
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000));
  await page.keyboard.press("1");
  assert.equal(await page.evaluate(()=>window.__BCM_ISLAND_QA__.sim.dance?.mode),"solo","Digit1 edge was lost without a simulation frame");
  await page.clock.resume();
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__.sim.dance);await page.waitForTimeout(700);
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.roomStats().retroProps.length===5,null,{timeout:20000});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.roomStats().theme?.maps.length===4,null,{timeout:20000});
  report.enter=await stats();assert.ok(report.enter?.roomActive&&report.enter.pilotInRoom,"dance still renders the island");
  assert.equal(report.enter.theme.theme,"fable");assert.equal(report.enter.theme.authored,true);
  for(const map of report.enter.theme.maps){
    assert.deepEqual([map.width,map.height],map.name==="stickers"?[512,256]:[256,256]);
    if(map.name==="floor"||map.name==="wall")assert.equal(map.repeat,true);
    if(map.name==="stickers")assert.equal(map.alpha,true);
  }
  assert.equal(retroResponses.size,5);
  for(const prop of report.enter.retroProps){
    const {min,max}=prop.bounds;
    assert.ok(min.x> -5.84&&max.x<5.84&&min.z> -4.84&&max.z<4.84&&min.y>=-1e-5&&max.y<4.5,prop.file);
    assert.ok(max.x< -3||min.x>3,prop.file+" crosses the dance mat");
    assert.ok(max.z< -1.48||min.z>-.93,prop.file+" crosses a bench");
    assert.ok(retroResponses.has(prop.file));assert.equal(prop.meshes,1);assert.equal(Math.abs(prop.at[0]),5);
  }
  const c=await page.locator("#fp-room-host canvas").first().boundingBox();
  for(let i=0;i<12;i++){await page.mouse.move(c.x+c.width*.2,c.y+c.height*.65);await page.mouse.down();await page.mouse.move(c.x+c.width*.8,c.y+c.height*.65,{steps:3});await page.mouse.up();}
  await page.mouse.wheel(0,10000);await page.waitForTimeout(500);report.far=await stats();
  await page.mouse.wheel(0,-10000);await page.waitForTimeout(500);report.near=await stats();
  for(const s of [report.far,report.near]){
    const [x,y,z]=s.camera;assert.ok(Math.abs(x)<=5.7&&y>=.3&&y<=4.2&&Math.abs(z)<=4.7,"camera escaped room");
    assert.equal(s.islandFrames,report.enter.islandFrames,"island rendered during training");assert.equal(s.elapsed,report.enter.elapsed,"island clock advanced");
    assert.ok(s.calls<=160&&s.calls<report.before.calls,"room draw budget exceeded: "+s.calls+" / "+report.before.calls);
  }
  assert.equal(report.far.distance,9);assert.equal(report.near.distance,2);
  // R must return to the door even when no animation frame samples the tap.
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000));
  await page.keyboard.press("r");
  assert.equal(await page.evaluate(()=>window.__BCM_ISLAND_QA__.sim.dance),null,"KeyR edge was lost without a simulation frame");
  await page.clock.resume();
  await page.waitForFunction(()=>!window.__BCM_ISLAND_QA__.sim.dance);await page.waitForTimeout(400);
  report.exit=await stats();report.door=await page.evaluate(()=>{const {sim,layout}=window.__BCM_ISLAND_QA__;const h=layout.houses.find(h=>h.id==="hall");return Math.hypot(sim.x-(h.x+(h.door==="w"?-1:1)*(h.w/2+1.3)),sim.z-h.z);});
  assert.ok(report.door<.1,"pilot did not return to door");assert.ok(!report.exit.roomActive&&report.exit.islandFrames>report.enter.islandFrames,"island did not resume");assert.deepEqual(report.errors,[]);
  // A new battle exercises actual torso flex in both loaded Crew, not just a HUD label.
  await page.evaluate(()=>{const {sim,layout}=window.__BCM_ISLAND_QA__;const h=layout.houses.find(h=>h.id==="hall");sim.x=h.x;sim.z=h.z;sim.vx=sim.vz=sim.vy=0;});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.sim.onHallFloor()&&window.__BCM_ISLAND_QA__.roomStats().rivalReady,null,{timeout:20000});
  // Opening lasts 1.9 simulation seconds. Slow WebGL/CI can detach the
  // button while Playwright waits for actionability. Freeze only this timed
  // interaction, run actual animation frames, and send trusted pointer input.
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000));
  const frozenClick=async selector=>{
    const target=page.locator(selector);
    const box=await target.boundingBox();
    assert.ok(box&&box.width>0&&box.height>0,"missing visible target "+selector);
    const x=box.x+box.width/2,y=box.y+box.height/2;
    assert.ok(await page.evaluate(({selector,x,y})=>document.elementFromPoint(x,y)?.closest(selector)!==null&&document.elementFromPoint(x,y)?.closest(selector)!==undefined,{selector,x,y}),"target obscured "+selector);
    await page.mouse.click(x,y);
  };
  await frozenClick("[data-bcm-hall-mode=battle]");
  for(let i=0;i<15;i++){
    await page.clock.runFor(100);
    report.bow=await stats();
    if(report.bow.bow==="opening"&&report.bow.bowAngles.every(a=>a>.12))break;
  }
  assert.equal(report.bow.bow,"opening");
  assert.ok(report.bow.bowAngles.every(a=>a>.12),"both actual Crew must flex");
  assert.ok(report.bow.bowFacing[0]>1&&report.bow.bowFacing[1]<-1);
  report.bowBeforeSkip=await page.evaluate(()=>{
    const d=window.__BCM_ISLAND_QA__.sim.dance;
    return {bow:d.bow,elapsed:d.bowElapsed,timeLeft:d.timeLeft};
  });
  assert.equal(report.bowBeforeSkip.bow,"opening");
  assert.ok(report.bowBeforeSkip.elapsed>0&&report.bowBeforeSkip.elapsed<1.9);
  assert.equal(report.bowBeforeSkip.timeLeft,20);
  await page.evaluate(()=>{
    document.addEventListener("click",e=>{
      if(e.target.closest?.("[data-bcm-bow=opening] button")){
        const d=window.__BCM_ISLAND_QA__.sim.dance;
        window.__qaBowSkip={trusted:e.isTrusted,bow:d.bow,elapsed:d.bowElapsed};
      }
    },{capture:true,once:true});
  });
  await frozenClick("[data-bcm-bow=opening] button");
  report.skip=await page.evaluate(()=>{
    const d=window.__BCM_ISLAND_QA__.sim.dance;
    return {event:window.__qaBowSkip,bow:d.bow,timeLeft:d.timeLeft};
  });
  assert.deepEqual(report.skip.event,{trusted:true,bow:"opening",elapsed:report.bowBeforeSkip.elapsed});
  assert.equal(report.skip.bow,null,"trusted button must skip, not natural timeout");
  assert.equal(report.skip.timeLeft,20,"skip must not consume battle time");
  await page.clock.resume();
  assert.ok(await page.evaluate(()=>window.__BCM_ISLAND_QA__.sim.dance.timeLeft>19));
  assert.deepEqual(report.errors,[]);
  report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
