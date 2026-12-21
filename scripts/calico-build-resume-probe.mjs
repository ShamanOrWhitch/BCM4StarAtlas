#!/usr/bin/env node
// Owner 19.12 (H3): «строит бесконечно, никогда не построит». On a pad the
// stick drives the hero, and any stick touch cancels the hero's build order;
// the blueprint then waited forever. The hero who comes back to the blueprint
// must go on building by himself (scrap already there) or on A.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=".qa-artifacts/calico-build-resume";await mkdir(out,{recursive:true});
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
  assert.equal(await page.evaluate(()=>window.BCMCalicoLivingQA().previewModel),null);
  // As soon as the scrap lies on the blueprint and the hero works, push the
  // stick away from it (in the same frame poll, the rack takes only 4 s).
  const cut=await page.waitForFunction(()=>{
    const q=window.BCMCalicoLivingQA(),d=q.buildDiagnostics[0],site=q.sites[0],h=q.actors.find(a=>a.id===q.selected[0]);
    if(site.visualProgress<.35||!d||d.delivered<2||!q.jobs.some(j=>j.id===h.id&&j.phase==="build")||h.moving)return false;
    const at=h.cell,away=site.cells.some(c=>c.x>at.x)?[-1,0]:site.cells.some(c=>c.x<at.x)?[1,0]:site.cells.some(c=>c.y>at.y)?[0,-1]:[0,1];
    window.__firstStep=window.__stepOnce(away);return {away,assembly:site.assembly,at:{x:at.x,y:at.y},progress:site.progress,status:site.status};
  },null,{polling:"raf"}).then(h=>h.jsonValue());
  assert.ok(cut.status!=="built","interrupted before the end: "+JSON.stringify(cut));
  assert.ok(cut.assembly?.scaleY===1 && cut.assembly.fraction>=.35 && cut.assembly.fraction<1, "Rack must assemble at full scale below the blueprint: "+JSON.stringify(cut));
  const stopped=cut.progress;let away=null;
  if(await page.evaluate(()=>window.__firstStep))away=cut.away;
  for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(away)break;
    if(d[0]*cut.away[0]+d[1]*cut.away[1]!==0)continue;
    if(await page.evaluate(d=>window.__stepOnce(d),d))away=d;
  }
  await page.evaluate(()=>window.__deckStick(0,0));assert.ok(away,"the hero walks off the blueprint: "+JSON.stringify(await page.evaluate(()=>{const q=window.BCMCalicoLivingQA();return {direct:q.direct,bt:q.buildType,menu:q.buildMenuOpen,hero:q.actors.find(a=>a.id===q.selected[0]),jobs:q.jobs,cut:null,st:[...document.querySelectorAll("[role=status]")].map(e=>e.textContent)};})));
  await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA();return !q.actors.find(a=>a.id===q.selected[0]).moving;});
  s=await qa();assert.equal(s.job?.phase??null,null,"stick cancels the build: "+JSON.stringify(s.job));
  await page.screenshot({path:out+"/01-interrupted.png"});
  if(process.env.BCM_QA_HOLD_ASSEMBLY==="1"){
    const progress=await page.evaluate(()=>window.BCMCalicoLivingQA().sites[0].visualProgress);
    assert.ok(progress>0 && progress<1);
    await tapPad(2);
    await page.waitForFunction(()=>document.querySelector("#bcm-hull-dive")?._sideObjects?.some(o=>o.name==="hold-build:rack"));
    const parts=await page.evaluate(()=>{
      const rack=document.querySelector("#bcm-hull-dive")._sideObjects.find(o=>o.name==="hold-build:rack");
      const box=new window.THREE.Box3().setFromObject(rack),parts=[];
      rack.traverse(o=>{
        if(!o.isMesh)return;
        const plane=o.material.clippingPlanes?.[0];
        if(plane)parts.push({direction:plane.normal.y,cut:(-plane.constant/plane.normal.y-box.min.y)/(box.max.y-box.min.y)});
      });
      return parts;
    });
    for(const sign of [-1,1])assert.ok(parts.some(p=>p.direction===sign&&Math.abs(p.cut-progress)<.001),"Hold must preserve the deck assembly cut: "+JSON.stringify({progress,parts:parts.slice(0,2)}));
    await page.screenshot({path:out+"/01-hold-assembly.png"});
    assert.deepEqual(errors,[]);
    console.log("PASS hold assembly",progress,parts.length);
  }else{
  // Come back next to the blueprint and let go of the stick.
  assert.equal(Math.abs(s.hero.cell.x-cut.at.x)+Math.abs(s.hero.cell.y-cut.at.y),1,"Exactly one cell away");
  assert.ok(await page.evaluate(d=>window.__stepOnce(d),[-away[0],-away[1]]),"Return step started");
  await page.waitForFunction(at=>{
    const q=window.BCMCalicoLivingQA(),hero=q.actors.find(a=>a.id===q.selected[0]);
    return !hero.moving&&hero.cell.x===at.x&&hero.cell.y===at.y;
  },cut.at,{timeout:15000});
  await page.waitForFunction(()=>window.BCMCalicoLivingQA().sites[0].status==="built",null,{timeout:30000}).catch(()=>{});
  s=await qa();
  assert.equal(s.sites[0].status,"built","the hero back at the blueprint finishes it without a new order: "+JSON.stringify({stopped,site:s.sites[0],job:s.job,hero:s.hero,diag:s.diag}));
  await page.screenshot({path:out+"/02-built.png"});
  // C2: restore an existing jar on the rack we just built, then use only
  // the physical controls. No changes to live actors, quantities or jobs.
  const fixture=await page.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>k.endsWith(":physical-deck-v1")&&JSON.parse(localStorage[k]).sites?.some(s=>s.type==="rack"&&s.status==="built"));
    if(!key)throw Error("built rack was not saved");
    const ship=JSON.parse(localStorage[key]),rack=ship.sites.find(s=>s.type==="rack");
    const jar=ship.items.find(i=>i.id==="food-jar-1")||ship.items.find(i=>i.type==="crate");
    // Building takes two units out of three. Exchange the leftover stack
    // and the jar, never seed two objects into a single storage slot.
    const onShelf=i=>i.cell?.x===rack.cell.x&&i.cell?.y===rack.cell.y;
    const rest=ship.items.filter(onShelf);
    if(rest.length>1)throw Error("multiple stacks on newly built rack");
    if(rest.length)rest[0].cell={...jar.cell};
    jar.cell={x:rack.cell.x,y:rack.cell.y};
    if(ship.items.filter(onShelf).length!==1)throw Error("rack must hold one stack");
    return {key,ship,jarId:jar.id};
  });
  const {jarId}=fixture;
  await page.addInitScript(({key,ship})=>localStorage.setItem(key,JSON.stringify(ship)),fixture);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.sites.some(s=>s.type==="rack"&&s.status==="built"));
  await page.evaluate(()=>window.__deckStick(0,0));await frames(6);
  const route=await page.evaluate(()=>{
    const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,a=q.actors.find(a=>a.id===q.selected[0]);
    const rack=q.sites.find(s=>s.type==="rack").cell,same=(a,b)=>a.x===b.x&&a.y===b.y;
    const blocked=c=>window.BCMCalicoDeckItems.fixedBlocked(c)||same(c,rack)||q.actors.some(b=>b.id!==a.id&&same(b.cell,c));
    const open=(a,b)=>D.passageOpen(a,b,window.BCMCalicoVoyageHost.damage(q.sessionShipId));
    const path=D.WALK_CELLS.filter(c=>!c.door&&Math.abs(c.x-rack.x)+Math.abs(c.y-rack.y)===1&&open(c,rack))
      .map(c=>D.walkPath(a.cell,c,blocked,open)).filter(Boolean).sort((a,b)=>a.length-b.length)[0];
    return {path,rack,stock:q.stock};
  });
  assert.ok(route.path,"accessible rack");
  const readRack=()=>page.evaluate(id=>{
    const q=window.BCMCalicoLivingQA(),hero=q.actors.find(a=>a.id===q.selected[0]);
    return {hero,item:q.items.find(i=>i.id===id),site:q.sites[0],job:q.jobs.find(j=>j.id===hero.id),direct:q.direct,
      status:[...document.querySelectorAll('[role="status"]')].map(el=>el.textContent),focus:document.activeElement?.tagName};
  },jarId);
  const initialRack=await readRack();
  assert.ok(initialRack.direct&&initialRack.item.cell?.x===route.rack.x&&initialRack.item.cell?.y===route.rack.y,JSON.stringify(initialRack));
  for(const cell of [...route.path,route.rack]){
    const h=(await qa()).hero.cell,dx=cell.x-h.x,dy=cell.y-h.y;
    assert.equal(Math.abs(dx)+Math.abs(dy),1);
    const button=dx>0?15:dx<0?14:dy>0?13:12;
    if(cell===route.rack)await tapPad(button);
    else await page.evaluate(async b=>{window.__deckPad(b,true);await new Promise(requestAnimationFrame);window.__deckPad(b,false);},button);
    await frames(2);
    if(cell!==route.rack)await page.waitForFunction(c=>{const q=window.BCMCalicoLivingQA(),a=q.actors.find(a=>a.id===q.selected[0]);return !a.moving&&a.cell.x===c.x&&a.cell.y===c.y;},cell,{timeout:10000});
  }
  const ready=await readRack();
  assert.ok(ready.hero.cell.x+ready.hero.face[0]===route.rack.x&&ready.hero.cell.y+ready.hero.face[1]===route.rack.y,JSON.stringify(ready));
  assert.equal(ready.site.rackFull,true);
  await page.screenshot({path:out+"/03-rack-entry.png"});
  await tapPad(0);
  await page.waitForFunction(id=>{const q=window.BCMCalicoLivingQA();return q.actors.some(a=>a.id===q.selected[0]&&a.carrying===id);},jarId,{timeout:10000}).catch(async e=>{throw Error(e.message+JSON.stringify({errors,state:await readRack()}));});
  assert.equal((await readRack()).site.rackFull,false);
  await page.screenshot({path:out+"/04-rack-in-hands.png"});
  await tapPad(0);
  await page.waitForFunction(({id,rack})=>window.BCMCalicoLivingQA().items.some(i=>i.id===id&&i.carriedBy===null&&i.cell?.x===rack.x&&i.cell?.y===rack.y),{id:jarId,rack:route.rack},{timeout:10000});
  assert.deepEqual(await page.evaluate(()=>window.BCMCalicoLivingQA().stock),route.stock);
  assert.equal((await readRack()).site.rackFull,true);
  await page.screenshot({path:out+"/05-rack-restored.png"});
  assert.deepEqual(errors,[]);
  console.log("PASS build resume: interrupted at",stopped.toFixed(2),"s, finished after the hero came back");
  }
}finally{await browser.close();}
