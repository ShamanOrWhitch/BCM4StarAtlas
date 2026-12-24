#!/usr/bin/env node
// Owner 19.12 (H4): the rest of the crew keeps its posts too. The player walks a Crew out of their room, then takes
// another; the first returns to the post without an order. Crew already in their rooms stay where they stand.
// BCM_QA_POST_DEVICE=phone (default) or desktop.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const phone=(process.env.BCM_QA_POST_DEVICE||"phone")==="phone",out=".qa-artifacts/calico-post-return-"+(phone?"phone":"desktop");
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
let page;
try{
  page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
  await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  const press=l=>phone?l.tap():l.click(),at=p=>phone?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
  await press(page.locator('[data-calico-entry="start"]'));
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  await press(page.locator("[data-calico-direct-toggle]"));
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return !q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
  const read=()=>page.evaluate(()=>{const q=window.BCMCalicoLivingQA();return {selected:q.selected,actors:q.actors.map(a=>({id:a.id,x:a.cell.x,y:a.cell.y,room:a.cell.room,moving:a.moving,screen:a.screen}))};});
  const {width,height}=page.viewportSize(),visible=p=>p.x>4&&p.y>4&&p.x<width-4&&p.y<height-4;
  const take=async ids=>{for(const id of ids){
    const a=(await read()).actors.find(a=>a.id===id);if(!a||a.moving||!visible(a.screen))continue;
    await at(a.screen);if(await page.waitForFunction(id=>window.BCMCalicoLivingQA().selected[0]===id,id,{timeout:5000}).then(()=>true,()=>false))return id;
  }return null;};
  const start=await read(),posts=start.actors.filter(a=>/^(medical|rig|weapons)/.test(a.id));
  assert.ok(posts.length>=3,"crew with room posts");
  const led=await take(posts.map(a=>a.id));assert.ok(led,"a Crew with a room post is selected");
  const home=posts.find(a=>a.id===led).room;
  // An ordinary floor tap outside the room walks the selected Crew there.
  const floor=await page.evaluate(home=>{const q=window.BCMCalicoLivingQA(),canvas=document.querySelector("[data-calico-living-canvas]"),a=q.actors.find(a=>a.id===q.selected[0]);
    return q.cells.filter(c=>c.room!==home&&!c.door&&!window.BCMCalicoDeckItems.fixedBlocked(c)&&!q.items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y)&&
      q.actors.every(o=>Math.hypot(o.screen.x-c.screen.x,o.screen.y-c.screen.y)>60)&&document.elementFromPoint(c.screen.x,c.screen.y)===canvas)
      .sort((p,r)=>Math.abs(p.x-a.cell.x)+Math.abs(p.y-a.cell.y)-Math.abs(r.x-a.cell.x)-Math.abs(r.y-a.cell.y)).slice(0,12).map(c=>c.screen);},home);
  let away=false;
  for(const p of floor){await at(p);
    away=await page.waitForFunction(([id,home])=>{const a=window.BCMCalicoLivingQA().actors.find(a=>a.id===id);return !a.moving&&a.cell.room!==home;},[led,home],{timeout:8000}).then(()=>true,()=>false);
    if(away)break;}
  assert.ok(away,led+" walked out of "+home);
  const clock=await page.evaluate(()=>performance.now());await page.waitForFunction(t=>performance.now()-t>10000,clock);
  assert.notEqual((await read()).actors.find(a=>a.id===led).room,home,"a Crew led by the player is not sent back");
  await page.screenshot({path:out+"/01-away.png"});
  const before=await read(),other=await take(before.actors.filter(a=>a.id!==led).map(a=>a.id));assert.ok(other,"another Crew is selected");
  await page.waitForFunction(([id,home])=>{const a=window.BCMCalicoLivingQA().actors.find(a=>a.id===id);return !a.moving&&a.cell.room===home;},[led,home]);
  await page.screenshot({path:out+"/02-back.png"});
  const after=await read();
  for(const a of posts.filter(a=>a.id!==led&&a.id!==other)){const b=after.actors.find(b=>b.id===a.id);assert.deepEqual([b.x,b.y],[a.x,a.y],a.id+" was on post and stays");}
  assert.deepEqual(errors,[]);console.log("PASS post return",phone?"phone":"desktop",led,"back to",home,"player took",other);
}catch(e){await page?.screenshot({path:out+"/failure.png"}).catch(()=>{});throw e;}
finally{await browser.close();}
