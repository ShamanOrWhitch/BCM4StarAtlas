#!/usr/bin/env node
// IDEA-037: cockpit damage and repairs appear in the same Calico hull UI.
import { qaBrowser, openDeckFromFlight } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
url.searchParams.set("bcm_qa_warp_nodamage","1");
const browser=await chromium.launch({...qaBrowser()});
try{
 const page=await browser.newPage({viewport:{width:1280,height:820}});
 const errors=[];page.on("pageerror",e=>{errors.push(e.message);console.error("[calico-parity] pageerror",e.message);});page.setDefaultTimeout(60000);
 await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 await page.goto(url.href,{waitUntil:"domcontentloaded"});
 const deck=page.locator("dialog[data-calico-deck]");
 await page.locator('[data-calico-entry="start"]').click();
  await page.locator("[data-calico-living-menu]").click();
 await deck.locator('[data-voyage-action="helm"]').click();
 await page.locator("[data-crew-start]").first().click();
 await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running && window.BCMShipDamage?.shipInfo().id==="calico-evac");
 await openDeckFromFlight(page);await page.locator("[data-calico-living-menu]").click();await deck.locator("[data-voyage-sector]").filter({hasText:/ONI CSS/}).waitFor();
 const key="bcm-calico-ship-1:calico-evac";
 const snapshot=()=>page.evaluate(k=>{
   const d=document.querySelector("dialog[data-calico-deck]");
   const s=JSON.parse(localStorage.getItem(k));
   return {open:d?.open,clockActive:window.BCMiniSimAPI?.getRuntime().damageClockActive,
     ticks:s?.ticks,gunner:s?.voyage.crew["weapons-1"],credits:s?.voyage.credits,
     selected:d?.querySelector('[data-voyage-select="weapons-1"]')?.getAttribute("aria-pressed"),
     workshop:d?.querySelector('[data-voyage-room="workshop"]')?.dataset.staffed,
     hull:d?.querySelector('[data-voyage-stat="hull"]')?.textContent,
     repairDisabled:d?.querySelector('[data-voyage-action="repair"]')?.disabled};
 },key);
 try {
 // Real native dialog: close and reopen via the actual entry in the same task,
 // so the queued close event must not deactivate the newly opened view.
 await openDeckFromFlight(page,()=>page.evaluate(()=>{
   document.querySelector("dialog[data-calico-deck] [data-calico-close]").click();
   document.querySelector('[data-calico-entry="flight"]').click();
 }));
 await page.waitForFunction(()=>document.querySelector("dialog[data-calico-deck]")?.open);
 await page.locator("[data-calico-living-menu]").click();
 const reopen=await snapshot();
 await page.waitForFunction(({k,t})=>JSON.parse(localStorage.getItem(k))?.ticks>t,{k:key,t:reopen.ticks});
 const reopened=await snapshot();
 assert.equal(reopened.clockActive,false,"old close event unpaused reopened deck");
 console.log("[calico-parity] native close/reopen",reopened);
 const metric=deck.locator('[data-voyage-stat="hull"]');
 const hp=()=>page.evaluate(()=>({hp:Math.round(window.BCMShipDamage.hp()),max:window.BCMShipDamage.maxHp()}));
 await deck.locator("[data-calico-close]").click();await deck.waitFor({state:"hidden"});
 const before=await hp();
 await page.evaluate(()=>{window.BCMShipDamage.setPartySource?.(null);window.BCMShipDamage.hit({z:-1,power:40,side:"high"});});
 const damaged=await hp();assert.ok(damaged.hp<before.hp);
 await openDeckFromFlight(page);await page.locator("[data-calico-living-menu]").click();await metric.filter({hasText:damaged.hp+" / "+damaged.max}).waitFor();
 const gunner=deck.locator('[data-voyage-select="weapons-1"]');
 await gunner.click();assert.equal(await gunner.getAttribute("aria-pressed"),"true");
 // The clock is read before the order: on a slow computer the gunner is already there when the click returns.
 const asked=await snapshot();assert.notEqual(asked.gunner?.at,"workshop");
 await deck.locator('[data-voyage-room="workshop"]').click();
 const ordered=await snapshot();
 console.log("[calico-parity] order",ordered);
 assert.equal(ordered.gunner?.target,"workshop","workshop click did not reach the actual voyage state");
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.voyage.crew["weapons-1"].at==="workshop",key,{timeout:15000});
 await deck.locator('[data-voyage-room="workshop"][data-staffed="true"]').waitFor({timeout:15000});
 const staffed=await snapshot();
 assert.ok(staffed.ticks>asked.ticks,"voyage clock did not advance");
 assert.equal(staffed.gunner.at,"workshop");
 assert.equal(staffed.clockActive,false,"flight must remain paused while the deck is open");
 console.log("[calico-parity] staffed",staffed);
 await page.evaluate(()=>window.BCMShipDamage.cargo().toolkits=100);
 await deck.locator('[data-voyage-action="repair"]').click();
 assert.deepEqual(await hp(),damaged,"work must not complete on click");
 await page.waitForFunction(({key,credits})=>JSON.parse(localStorage.getItem(key))?.voyage.credits===credits-2,{key,credits:staffed.credits},{timeout:15000});
 const repaired=await hp();assert.ok(repaired.hp>damaged.hp,"workshop did not repair real hull");
 assert.equal((await snapshot()).credits,staffed.credits-2,"workshop credit charge must occur once");
 await metric.filter({hasText:repaired.hp+" / "+repaired.max}).waitFor();
 await deck.locator("[data-calico-close]").click();await deck.waitFor({state:"hidden"});
 assert.deepEqual(await hp(),repaired);assert.deepEqual(errors,[]);
 console.log("PASS Calico physical HP parity",before,damaged,repaired);
 } catch(error) { console.error("[calico-parity] failure snapshot",await snapshot(),"pageerrors",errors);throw error; }
}finally{await browser.close();}
