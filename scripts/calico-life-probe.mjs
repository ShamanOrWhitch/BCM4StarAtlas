#!/usr/bin/env node
// IDEA-037: ordered crew continues moving and charging while dialog is closed.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
url.searchParams.set("bcm_qa_warp_nodamage","1");
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
try{
 const page=await browser.newPage({viewport:{width:1280,height:820}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
 await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 await page.goto(url.href,{waitUntil:"domcontentloaded"});
 const deck=page.locator("dialog[data-calico-deck]");
 await page.locator('[data-calico-entry="start"]').click();
  await page.locator("[data-calico-living-menu]").click();
 await deck.locator('[data-voyage-action="helm"]').click();
 await page.locator("[data-crew-start]").first().click();
 await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running && window.BCMShipDamage?.shipInfo().id==="calico-evac");
 await page.keyboard.press("k");await page.locator("[data-calico-living-menu]").click();await deck.locator("[data-voyage-sector]").filter({hasText:/ONI CSS/}).waitFor();
 await deck.locator('[data-voyage-select="weapons-1"]').click();await deck.locator('[data-voyage-room="bridge"]').click();
 await deck.locator('[data-voyage-crew="weapons-1"][data-voyage-at="bridge"]').waitFor();
 await deck.locator('[data-voyage-room="turret"]').click();
 const key="bcm-calico-ship-1:calico-evac";
 const before=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 await deck.locator("[data-calico-close]").click();await deck.waitFor({state:"hidden"});
 await page.waitForFunction(k=>{const s=JSON.parse(localStorage.getItem(k));return s?.voyage.crew["weapons-1"].at==="turret"&&s.voyage.charge===3;},key);
 const after=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 assert.ok(after.ticks>before.ticks,"clock stopped with closed panel");assert.equal(after.voyage.hull,undefined);
 await page.keyboard.press("k");await page.locator("[data-calico-living-menu]").click();await deck.locator('[data-voyage-stat="charge"]').filter({hasText:"3 / 3"}).waitFor();
 const phase=deck.locator('[data-voyage-phase="voyage"]');
 await phase.waitFor();
 assert.ok(Number(await phase.getAttribute("data-active-seconds"))>=after.ticks*.85-1e-8);
 const needs=deck.locator('[data-voyage-needs="weapons-1"]');
 await needs.waitFor();
 for(const key of ["satiety","water","energy"])assert.ok(Number(await needs.getAttribute("data-"+key))>=0);
 assert.ok(after.needsTicks>before.needsTicks,"crew needs clock stopped while deck closed");
 assert.deepEqual(errors,[]);console.log("PASS Calico background clock",before.ticks,after.ticks);
 const suppliesBefore=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 assert.ok(suppliesBefore.supplies.food>0&&suppliesBefore.supplies.water>0);
 assert.equal(await deck.locator('[data-voyage-action="eat"]').isDisabled(),true,"full crew wasted ration");
 await deck.locator('[data-voyage-select="weapons-2"]').click();await deck.locator('[data-voyage-room="cargo"]').click();
 await deck.locator('[data-voyage-room="cargo"][data-staffed="true"]').waitFor();
 await deck.locator('[data-voyage-action="buyFood"]').click();
 const supplied=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 assert.equal(supplied.supplies.food,suppliesBefore.supplies.food+1);
 assert.equal(supplied.voyage.credits,suppliesBefore.voyage.credits-1);
 assert.deepEqual(errors,[]);console.log("PASS Calico provisions",supplied.supplies);
}finally{await browser.close();}
