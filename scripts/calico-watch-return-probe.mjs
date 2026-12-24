#!/usr/bin/env node
// Owner 19.12 (H4): someone keeps the helm. The player walks the pilot off the console and takes
// another Crew; the pilot returns to the helm without an order and thrust is allowed again.
// BCM_QA_WATCH_DEVICE=phone (default) or desktop.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const phone=(process.env.BCM_QA_WATCH_DEVICE||"phone")==="phone",out=".qa-artifacts/calico-watch-return-"+(phone?"phone":"desktop");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
let page;
try{
  page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const press=l=>phone?l.tap():l.click(),helm=()=>page.evaluate(()=>window.BCMCalicoVoyageHost.helmThrustAllowed("calico-evac"));
  await press(page.locator('[data-calico-entry="start"]'));
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.props.some(p=>p.system==="helm"&&p.systemVisual?.on));
  const step=await page.evaluate(()=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,C=window.BCMCalicoDeckItems,a=q.actors.find(a=>a.id==="pilot"),h=q.props.find(p=>p.system==="helm");
    const c=D.WALK_CELLS.find(c=>Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)===1&&Math.abs(c.x-h.x)+Math.abs(c.y-h.y)>1&&!C.fixedBlocked(c)&&!q.actors.some(o=>o!==a&&o.cell.x===c.x&&o.cell.y===c.y)&&!q.items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y));
    return c&&[c.x-a.cell.x,c.y-a.cell.y];});
  assert.ok(step);
  if(phone)await page.locator('[data-calico-hero-direction="'+step+'"]').tap();
  else{const key={"1,0":"d","-1,0":"a","0,1":"s","0,-1":"w"}[String(step)];await page.locator("[data-calico-living-canvas]").focus();await page.keyboard.press(key,{delay:150});}
  await page.waitForFunction(()=>!window.BCMCalicoVoyageHost.helmThrustAllowed("calico-evac")&&!window.BCMCalicoLivingQA().actors.find(a=>a.id==="pilot").moving);
  const clock=await page.evaluate(()=>performance.now());
  await page.waitForFunction(t=>performance.now()-t>12000,clock);
  assert.equal(await helm(),false,"a pilot led by the player is not sent back");
  await page.screenshot({path:out+"/01-helm-empty.png"});
  await press(page.locator("[data-calico-direct-toggle]"));
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return !q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
  const others=await page.evaluate(()=>window.BCMCalicoLivingQA().actors.filter(a=>a.id!=="pilot"&&!a.moving).map(a=>({id:a.id,screen:a.screen})));
  let taken=null;
  for(const o of others){
    if(o.screen.x<0||o.screen.y<0||o.screen.x>=page.viewportSize().width||o.screen.y>=page.viewportSize().height)continue;
    await (phone?page.touchscreen.tap(o.screen.x,o.screen.y):page.mouse.click(o.screen.x,o.screen.y));
    if(await page.waitForFunction(()=>!window.BCMCalicoLivingQA().selected.includes("pilot"),null,{timeout:5000}).then(()=>true,()=>false)){taken=o.id;break;}
  }
  assert.ok(taken,"another Crew is selected");
  await page.waitForFunction(()=>[...document.querySelectorAll('[role="status"]')].some(e=>e.textContent.includes("к штурвалу")));
  await page.waitForFunction(()=>window.BCMCalicoVoyageHost.helmThrustAllowed("calico-evac")&&window.BCMCalicoLivingQA().actors.find(a=>a.id==="pilot").helmSeat);
  await page.screenshot({path:out+"/02-pilot-back.png"});
  assert.deepEqual(errors,[]);console.log("PASS watch return",phone?"phone":"desktop","player took",taken);
}catch(e){await page?.screenshot({path:out+"/failure.png"}).catch(()=>{});console.log(JSON.stringify(await page?.evaluate(()=>{const q=window.BCMCalicoLivingQA?.();return q&&{selected:q.selected,pilot:q.actors.find(a=>a.id==="pilot")};}).catch(()=>null)));throw e;}
finally{await browser.close();}
