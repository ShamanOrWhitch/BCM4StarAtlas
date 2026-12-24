#!/usr/bin/env node
// Colony view: a tap on any crew member's body selects that crew member, seated operators included.
// BCM_QA_TAP_DEVICE=phone (default) or desktop.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const phone=(process.env.BCM_QA_TAP_DEVICE||"phone")==="phone",out=".qa-artifacts/calico-crew-tap-"+(phone?"phone":"desktop");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
try{
  const page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const press=l=>phone?l.tap():l.click();
  await press(page.locator('[data-calico-entry="start"]'));
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  await page.screenshot({path:out+"/hero.png"});
  await press(page.locator("[data-calico-direct-toggle]"));
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return !q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
  const read=()=>page.evaluate(()=>{const q=window.BCMCalicoLivingQA();return {selected:q.selected[0],status:document.querySelector("[data-calico-living-panel] [role=status]")?.textContent,
    actors:q.actors.map(a=>({id:a.id,cell:[a.cell.x,a.cell.y],moving:a.moving,seated:!!(a.helmSeat||a.radarSeat),screen:a.screen,frame:a.frame}))};});
  await page.screenshot({path:out+"/colony.png"});
  const failed=[];
  for(const {id} of (await read()).actors){
    const before=await read(),a=before.actors.find(a=>a.id===id);
    if(before.selected===id||a.moving)continue;
    if(a.screen.x<0||a.screen.x>=page.viewportSize().width||a.screen.y<0||a.screen.y>=page.viewportSize().height)continue;
    await (phone?page.touchscreen.tap(a.screen.x,a.screen.y):page.mouse.click(a.screen.x,a.screen.y));
    await page.waitForFunction(id=>window.BCMCalicoLivingQA().selected[0]===id,id,{timeout:5000}).catch(()=>{});
    const after=await read();
    console.log(id,after.selected===id?"selected":"MISSED",JSON.stringify({seated:a.seated,cell:a.cell,screen:a.screen,from:before.selected,now:after.selected,status:after.status}));
    if(after.selected!==id)failed.push(id);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[],"crew that a tap on the body does not select");
  console.log("PASS crew tap",phone?"phone":"desktop");
}finally{await browser.close();}
