#!/usr/bin/env node
// Owner 19.12 (H4): the larder is empty, the hold has food -> an idle Crew cooks it into a ration. No orders, phone 375x812.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=".qa-artifacts/calico-cook-assist";await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
try{
  const context=await browser.newContext({viewport:{width:375,height:812},hasTouch:true,isMobile:true}),errors=[];
  context.setDefaultTimeout(60000);
  await context.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  const started=Date.now(),mark=name=>console.log(name,((Date.now()-started)/1000).toFixed(1)+"s",errors.join(" | "));
  // A fresh page per visit: a software-rendered deck can hold up its own navigation for a minute.
  let page=null;
  const open=async()=>{
    await page?.close();
    page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url.href,{waitUntil:"domcontentloaded"});
    await page.locator('[data-calico-entry="start"]').tap();
    await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2).catch(e=>{mark("deck did not open");throw e;});
    mark("deck open");
  };
  await open();
  // Empty the larder in this isolated browser save; the cooking itself is the game's own.
  const seed=await page.evaluate(()=>{
    const q=window.BCMCalicoLivingQA(),ship="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId),physical=ship+":physical-deck-v1";
    const data=JSON.parse(localStorage.getItem(ship)),deck=JSON.parse(localStorage.getItem(physical));data.supplies.food=0;
    return {ship,physical,data,deck,hero:q.selected[0],food:deck.items.filter(i=>i.type==="food").reduce((n,i)=>n+i.quantity,0)};
  });
  assert.ok(seed.food>0,"the hold has food");
  await context.addInitScript(({ship,physical,data,deck})=>{if(window===window.top){localStorage.setItem(ship,JSON.stringify(data));localStorage.setItem(physical,JSON.stringify(deck));}},seed);
  await open();
  await page.evaluate(()=>{window.__lines=[];setInterval(()=>{for(const e of document.querySelectorAll('[role="status"]')){const t=e.textContent;if(t&&!window.__lines.includes(t))window.__lines.push(t);}},50);});
  const worker=await page.waitForFunction(()=>window.BCMCalicoLivingQA().jobs.find(j=>j.phase==="cook")?.id,null,{timeout:120000}).then(h=>h.jsonValue());
  mark("cooking");assert.notEqual(worker,seed.hero,"another Crew cooks, not the player's hero");
  await page.screenshot({path:out+"/01-cook.png"});
  // Hungry crew may eat the ration at once, so the finished meal is read from the physical stock and the status line.
  await page.waitForFunction(({physical,food})=>JSON.parse(localStorage.getItem(physical)).items.filter(i=>i.type==="food").reduce((n,i)=>n+i.quantity,0)<food,seed,{timeout:120000});
  await page.waitForFunction(()=>window.__lines.some(l=>/порция готова/.test(l)));
  mark("meal ready");
  await page.screenshot({path:out+"/02-done.png"});
  assert.deepEqual(errors,[]);
  console.log("PASS cook assist",worker,"hero",seed.hero,"\n"+(await page.evaluate(()=>window.__lines)).join("\n"));
}finally{await browser.close();}
