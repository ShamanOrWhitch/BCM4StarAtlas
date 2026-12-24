#!/usr/bin/env node
// Owner 24.12.2026: visible gases by height, the portable pump, the Crew that runs to the damage by itself. Keyboard play, frames kept.
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-emergency/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL"};let page;const errors=[];
const shot=name=>page.screenshot({path:fileURLToPath(new URL(name+".png",out))});
try{
 page=await browser.newPage({viewport:{width:1280,height:720}});page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(90000);
 await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 await page.goto(url.href,{waitUntil:"domcontentloaded"});await page.locator('[data-calico-entry="start"]').click();
 await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
 await shot("01-deck");
 report.stage="deck party";
 await page.evaluate(()=>{const D=window.BCMShipDamage;D.cargo().toolkits=100;D.hit({z:1,power:50,side:"low"});D.hit({z:1,power:50,side:"low"});});
 const worker=await page.waitForFunction(()=>window.BCMShipDamage.partyState().find(w=>w.part)?.id).then(h=>h.jsonValue());
 const from=await page.evaluate(id=>window.BCMCalicoLivingQA().actors.find(a=>a.id===id),worker);
 await shot("02-deck-party");
 await page.waitForFunction(()=>window.BCMShipDamage.ship().parts.every(p=>p.kind!=="plate"||p.breach===0));
 report.party={worker,from:from?.cell,to:await page.evaluate(id=>window.BCMCalicoLivingQA().actors.find(a=>a.id===id)?.cell,worker)};
 await shot("03-deck-breach-closed");
 report.stage="hold gases";
 await page.evaluate(()=>window.BCMShipDamage.setPartySource(null));
 await page.locator("[data-calico-living-canvas]").focus();await page.keyboard.press("KeyX");
 await page.waitForFunction(()=>window.BCMHullDive?.crew?.()?.length===1&&document.querySelector("#bcm-hull-dive canvas")?.width>0);
 await page.waitForTimeout(2500);await shot("04-hold");
 await page.evaluate(()=>{const D=window.BCMShipDamage;D.ship().rooms.forEach((r,i)=>D.setVent(i,false));
  for(let i=0;i<3;i++){D.setRoomGas(i,"H2",.16,1);D.setRoomGas(i,"Cl2",.02,0);D.setRoomGas(i,"CO2",.06,0);}});
 await page.waitForFunction(()=>[...document.querySelectorAll("[data-hull-gas]")].some(t=>!t.hidden&&t.textContent.includes("H₂")));
 await page.waitForTimeout(1500);report.advice=await page.locator("[data-hull-advice]").textContent();assert.match(report.advice,/хлор|водород/i);
 await shot("05-hold-gases");
 report.stage="pump";
 const where=()=>page.evaluate(()=>({me:window.BCMHullDive.crew()[0],box:window.BCMHullDive.cargoState().find(i=>i.type==="airpump")}));
 let at=await where();assert.ok(at.box,"no gas pump on this side of the hold: "+JSON.stringify(at));
 const key=at.box.x>at.me.x?"KeyD":"KeyA";await page.keyboard.down(key);
 await page.waitForFunction(x=>Math.abs(window.BCMHullDive.crew()[0].x-x)<.5,at.box.x).finally(()=>page.keyboard.up(key));
 await page.keyboard.press("KeyC");await page.keyboard.press("KeyQ");await page.waitForTimeout(300);
 const pump=await page.evaluate(()=>window.BCMShipDamage.gasPump());report.pump=pump;assert.equal(pump.high,true);assert.equal(pump.mode,"waste");assert.ok(pump.room>=0);
 await page.waitForTimeout(1500);await shot("06-pump-raised");
 await page.waitForFunction(r=>window.BCMShipDamage.ship().rooms[r].gasLayers[1].H2<.03,pump.room);
 await shot("07-hydrogen-gone");
 assert.deepEqual(errors,[]);report.status="PASS";report.stage="complete";
}catch(e){report.failure=String(e.stack||e);report.errors=errors;await shot("failure").catch(()=>{});}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
