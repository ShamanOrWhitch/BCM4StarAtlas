#!/usr/bin/env node
// IDEA-037: cockpit damage and repairs appear in the same Calico hull UI.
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
 await deck.locator('[data-voyage-action="helm"]').click();
 await page.locator("[data-crew-start]").first().click();
 await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running && window.BCMShipDamage?.shipInfo().id==="calico-evac");
 await page.keyboard.press("k");await deck.locator("[data-voyage-sector]").filter({hasText:/ONI CSS/}).waitFor();
 const metric=deck.locator('[data-voyage-stat="hull"]');
 const hp=()=>page.evaluate(()=>({hp:Math.round(window.BCMShipDamage.hp()),max:window.BCMShipDamage.maxHp()}));
 await deck.locator("[data-calico-close]").click();await deck.waitFor({state:"hidden"});
 const before=await hp();
 await page.evaluate(()=>window.BCMShipDamage.hit({z:-1,power:40,side:"high"}));
 const damaged=await hp();assert.ok(damaged.hp<before.hp);
 await page.keyboard.press("k");await metric.filter({hasText:damaged.hp+" / "+damaged.max}).waitFor();
 await deck.locator('[data-voyage-select="gunner"]').click();await deck.locator('[data-voyage-room="workshop"]').click();
 await deck.locator('[data-voyage-room="workshop"][data-staffed="true"]').waitFor();
 await page.evaluate(()=>window.BCMShipDamage.cargo().toolkits=100);
 await deck.locator('[data-voyage-action="repair"]').click();
 const repaired=await hp();assert.ok(repaired.hp>damaged.hp,"workshop did not repair real hull");
 await metric.filter({hasText:repaired.hp+" / "+repaired.max}).waitFor();
 await deck.locator("[data-calico-close]").click();await deck.waitFor({state:"hidden"});
 assert.deepEqual(await hp(),repaired);assert.deepEqual(errors,[]);
 console.log("PASS Calico physical HP parity",before,damaged,repaired);
}finally{await browser.close();}
