#!/usr/bin/env node
// Owner 19.12 (H4): the rest of the crew takes work on its own. The hero leaves a fresh
// blueprint; an idle Crew must haul the scrap, build it and walk back without any order.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=".qa-artifacts/calico-crew-assist";await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(90000);
  await page.addInitScript(()=>{
    const pad={index:0,id:"Build resume standard gamepad",mapping:"standard",connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    navigator.getGamepads=()=>pad.connected?[pad]:[];
    window.__deckPad=(index,on)=>{pad.connected=true;pad.buttons[index]={pressed:on,value:Number(on)};};
    // Release in the page when the first edge starts, before a slow protocol
    // round trip can hold the stick through a second cell.
    window.__stepOnce=async direction=>{
      const q=window.BCMCalicoLivingQA(),h=q.actors.find(a=>a.id===q.selected[0]);
      const origin={x:h.cell.x,y:h.cell.y};
      window.__deckStick(...direction);
      try{
        for(let frame=0;frame<6;frame++){
          await new Promise(requestAnimationFrame);
          const state=window.BCMCalicoLivingQA(),actor=state.actors.find(a=>a.id===h.id);
          if(actor.moving||actor.cell.x!==origin.x||actor.cell.y!==origin.y)return true;
        }
        return false;
      }finally{window.__deckStick(0,0);}
    };
    window.__deckStick=(x,y)=>{pad.connected=true;pad.axes[0]=x;pad.axes[1]=y;};
  });
  await page.goto(url.href);
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  await page.locator("[data-calico-living-canvas]").click({position:{x:40,y:40}});
  const frames=n=>page.evaluate(n=>new Promise(r=>{let i=0;const t=()=>++i>=n?r():requestAnimationFrame(t);requestAnimationFrame(t);}),n);
  const tapPad=async b=>{await page.evaluate(b=>window.__deckPad(b,true),b);await frames(4);await page.evaluate(b=>window.__deckPad(b,false),b);await frames(4);};
  const qa=()=>page.evaluate(()=>{const q=window.BCMCalicoLivingQA();const hero=q.actors.find(a=>a.id===q.selected[0]);
    return {hero:{id:hero.id,cell:{x:hero.cell.x,y:hero.cell.y},moving:hero.moving,carrying:hero.carrying},job:q.jobs.find(j=>j.id===hero.id),
      plan:q.buildPlan,buildType:q.buildType,sites:q.sites.map(s=>({id:s.id,type:s.type,status:s.status,progress:s.progress,cells:s.cells})),diag:q.buildDiagnostics};});
  await page.evaluate(()=>window.__deckStick(0,0));await frames(6);
  // Hero mode (the mouse click into the deck switched to the cursor).
  if(!await page.evaluate(()=>window.BCMCalicoLivingQA().direct))await tapPad(11);
  assert.equal(await page.evaluate(()=>window.BCMCalicoLivingQA().direct),true,"hero mode");
  await page.screenshot({path:out+"/00-deck.png"});
  // Y → menu, down twice → rack (2 scrap, 4 s), A → blueprint in front of the hero.
  await tapPad(3);await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildMenuOpen);
  await tapPad(13);await tapPad(13);await tapPad(0);
  await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildType==="rack");
  // Turn the hero until the blueprint in front of him is valid.
  for(const [x,y] of [[0,0],[1,0],[0,1],[-1,0],[0,-1],[1,0],[0,1]]){
    if(x||y){
      await page.evaluate(d=>window.__stepOnce(d),[x,y]);
      await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return !q.actors.find(a=>a.id===q.selected[0]).moving;});
    }
    await frames(6);const s=await qa();if(s.plan?.valid&&!s.plan.missing)break;
  }
  let s=await qa();assert.ok(s.plan?.valid,"valid rack blueprint: "+JSON.stringify(s.plan));
  await page.waitForFunction(()=>window.BCMCalicoLivingQA().previewModel==="rack");
  assert.equal((await qa()).sites.length,0);
  await page.screenshot({path:out+"/00-rack-preview.png"});
  await tapPad(0);
  await page.waitForFunction(()=>window.BCMCalicoLivingQA().sites.length===1);
  // A step away drops the hero's own order; the blueprint stays on the deck.
  const heroId=(await qa()).hero.id;
  for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(!(await qa()).job?.phase)break;
    await page.evaluate(d=>window.__stepOnce(d),d);await frames(4);
  }
  s=await qa();assert.equal(s.job?.phase??null,null,"the hero's order is cancelled: "+JSON.stringify(s.job));
  assert.notEqual(s.sites[0].status,"built");
  await page.screenshot({path:out+"/01-abandoned.png"});
  const helper=await page.waitForFunction(()=>{
    const q=window.BCMCalicoLivingQA(),j=q.jobs.find(j=>j.phase);return j&&{id:j.id,status:[...document.querySelectorAll('[role="status"]')].map(e=>e.textContent).filter(Boolean)};
  },null,{timeout:60000}).then(h=>h.jsonValue());
  assert.notEqual(helper.id,heroId,"another Crew takes the work");
  await page.waitForFunction(()=>window.BCMCalicoLivingQA().sites[0].status==="building",null,{timeout:90000});
  await page.screenshot({path:out+"/02-helper-builds.png"});
  await page.waitForFunction(()=>window.BCMCalicoLivingQA().sites[0].status==="built",null,{timeout:90000});
  await page.screenshot({path:out+"/03-built.png"});
  assert.deepEqual(errors,[]);
  console.log("PASS crew assist:",JSON.stringify(helper),"hero",heroId);
}finally{await browser.close();}
