#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
try{
  for(const phone of [false,true]){
    const page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
    await page.goto(url.href);
    await page.locator('[data-calico-entry="start"]').click();
    await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
    const canvas=page.locator("[data-calico-living-canvas]");await canvas.waitFor();
    const before=await page.evaluate(()=>window.BCMCalicoLivingQA()),a=before.actors[0];
    const target=before.cells.find(c=>c.room==="cargo"&&c.x===5&&c.y===17);
    const tap=p=>phone?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
    await tap(a.screen);await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.selected[0]===id,a.id);
    await tap(target.screen);
    await page.waitForFunction(({id,x,y})=>window.BCMCalicoLivingQA()?.actors.some(a=>a.id===id&&a.cell.x===x&&a.cell.y===y&&!a.moving),{id:a.id,x:target.x,y:target.y},{timeout:30000});
    assert.deepEqual(errors,[]);
    if(process.env.CALICO_QA_PREVIEW)await page.screenshot({path:process.env.CALICO_QA_PREVIEW+"-"+(phone?"phone":"desktop")+".png"});
    console.log("PASS",phone?"375x812 tap":"mouse",await canvas.getAttribute("data-hull-file"),"Crew",await canvas.getAttribute("data-crew-models"));
    await page.close();
  }
}finally{await browser.close();}
