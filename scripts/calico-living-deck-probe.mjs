#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,args:["--enable-unsafe-swiftshader"]});
try{
  const device=process.env.BCM_QA_CALICO_DEVICE;
  for(const phone of device==="phone"?[true]:device==="desktop"?[false]:[false,true]){
    const page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
    const errors=[];let lastMetrics=null;page.on("pageerror",e=>errors.push(e.message));page.on("crash",()=>console.error("Calico renderer crashed",phone?"phone":"desktop",lastMetrics));page.setDefaultTimeout(60000);
    await page.addInitScript(()=>{
      const pad={index:0,connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
      navigator.getGamepads=()=>pad.connected?[pad]:[];
      window.__deckPad=(index,on)=>{pad.connected=true;pad.buttons[index]={pressed:on,value:Number(on)};};
    });
    await page.goto(url.href);
    const entry=page.locator('[data-calico-entry="start"]');
    // Desktop starts with an installed pantry rack in an isolated save.
    // Touch retains the empty-ship route, including floor delivery.
    if(!phone)await page.evaluate(()=>{
      const D=window.BCMCalicoDeckCore,B=window.BCMShipDeckBuilds;
      const ship=window.BCMCalicoVoyageHost?.selectedShip()?.id??"calico-evac";
      const key="bcm-calico-ship-1:"+encodeURIComponent(ship)+":physical-deck-v1";
      if(localStorage.getItem(key))throw Error("expected a fresh browser context");
      const items=window.BCMCalicoDeckItems.initialItems();
      const grid=window.BCMCalicoDeckBuildsLive.createGrid([]);
      const rack=B.placeBlueprint(grid,items,"rack",D.legacyCell({x:6,y:18}));
      if(!rack)throw Error("invalid pantry rack fixture");
      rack.status="built";rack.progress=B.CATALOG.rack.seconds;
      localStorage.setItem(key,JSON.stringify({items,sites:grid.sites,rowScale:D.rowScale}));
    });
    if(phone)await entry.tap();else await entry.click();
    await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
    const canvas=page.locator("[data-calico-living-canvas]");await canvas.waitFor();
    await page.waitForFunction(()=>Object.keys(window.BCMCalicoLivingQA?.()?.plates||{}).length===3);
    const before=await page.evaluate(()=>window.BCMCalicoLivingQA()),a=before.actors[0];
    const box=await canvas.boundingBox(),vp=page.viewportSize();
    assert.ok(box.width>=vp.width*.9&&box.height>=vp.height*.9,"canvas occupies viewport");
    assert.equal(await page.locator("dialog:modal").count(),0,"main deck is not modal");
    for(const crew of before.actors)assert.ok(crew.frame.height>=24,"crew height "+crew.frame.height);
    for(const room of ["bridge","medbay","turret","power","workshop","cargo"])assert.ok(before.props.some(p=>p.room===room&&p.file.endsWith(".glb")),"missing prop "+room);
    assert.equal(before.gridVisible,false,"grid hidden before orders");
    assert.ok(before.floorBrightness<.35,"dark metal floor "+before.floorBrightness);
    for(const role of ["floor","wall","trim"])assert.equal(before.plates[role],"hold-plate:"+before.plateKit+"/"+role);
    assert.ok(before.floorClipClearance>.05,"shell clipped below the walking surface");
    for(const room of before.rooms){
      const r=room.frame,h=before.bodyFrame;
      assert.ok(room.insideSection,"room outside actual hull section "+room.room);
      assert.ok(r.x>=h.x-.1&&r.y>=h.y-.1&&r.x+r.width<=h.x+h.width+.1&&r.y+r.height<=h.y+h.height+.1,"room outside projected hull "+room.room);
    }
    assert.equal(before.rooms.length,6);
    for(const a of before.actors){
      assert.ok(Number.isFinite(a.head.x)&&Number.isFinite(a.head.y));
      assert.ok(Math.abs(a.labelAnchor.x-a.head.x)<.01&&Math.abs(a.labelAnchor.y-(a.head.y-2))<.01,"label is anchored to its own head: "+a.id);
    }
    for(const p of before.props)assert.ok(p.frame.height>=20,"prop "+p.room+" "+p.file+" height "+p.frame.height);
    console.log("layout",phone?"phone":"desktop",box,before.actors.map(a=>a.frame.height),before.props.map(p=>p.frame.height),before.floorBrightness);
    await mkdir(".qa-artifacts/calico-living-deck",{recursive:true});
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+"-idle.png"});
    if(phone){
      const help=page.locator(".calico-help-toggle"),hint=page.locator(".calico-living-hint");
      assert.equal(await hint.isVisible(),false,"touch instructions must not cover the game by default");
      assert.ok((await help.boundingBox()).height>=44);
      await help.tap();assert.equal(await hint.isVisible(),true);assert.equal(await help.getAttribute("aria-expanded"),"true");
      await help.tap();assert.equal(await hint.isVisible(),false);assert.equal(await help.getAttribute("aria-expanded"),"false");
      await page.screenshot({path:".qa-artifacts/calico-living-deck/phone-help-closed.png"});
    }
    assert.ok(await page.evaluate(()=>!!window.BCMShipDeckItems&&!!window.BCMShipDeckBuilds),"both inventory and construction loaded");
    assert.ok(before.items.filter(i=>i.type==="crate").length>=2);
    for(const type of ["scrap","food","water"])assert.ok(before.items.some(i=>i.type===type&&i.carriedBy===null));
    // The hero-following entry is intentionally zoomed in. Use the actual
    // colony control, wait for its overview frame, then read fresh projected cells.
    const mode=page.locator("[data-calico-direct-toggle]");
    if(phone)await mode.tap();else await mode.click();
    await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
    const overview=await page.evaluate(()=>window.BCMCalicoLivingQA());
    const target=overview.cells.find(c=>c.room==="cargo"&&c.x===5&&c.y===17*overview.rowScale);
    const tap=p=>phone?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
    assert.ok(target.screen.x>=0&&target.screen.x<vp.width&&target.screen.y>=0&&target.screen.y<vp.height,`Cargo target visible in colony overview: ${JSON.stringify({target:target.screen,camera:overview.camera,viewport:vp})}`);
    await tap(overview.actors.find(p=>p.id===a.id).screen);await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.selected[0]===id,a.id);
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.gridVisible===true);
    const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.hasAttribute("data-calico-living-canvas"),target.screen);
    assert.ok(hit,`Cargo cell is directly touchable: ${JSON.stringify(target.screen)}`);
    await tap(target.screen);
    await page.waitForFunction(({id,x,y})=>window.BCMCalicoLivingQA()?.actors.some(a=>a.id===id&&a.cell.x===x&&a.cell.y===y&&!a.moving),{id:a.id,x:target.x,y:target.y},{timeout:60000}).catch(async error=>{
      const state=await page.evaluate(()=>window.BCMCalicoLivingQA());
      console.error("Cargo approach",JSON.stringify({target,crew:state.actors.find(actor=>actor.id===a.id),job:state.jobs.find(job=>job.id===a.id),selected:state.selected}));
      throw error;
    });
    assert.deepEqual(errors,[]);
    const atCargo=await page.evaluate(()=>window.BCMCalicoLivingQA());
    const item=atCargo.items.find(i=>i.id==="crate-1");assert.ok(item&&item.carriedBy===null);
    await tap(item.screen);
    await page.waitForFunction(({id,crew})=>window.BCMCalicoLivingQA()?.items.some(i=>i.id===id&&i.carriedBy===crew&&i.cell===null&&i.attachedTo==="physical-cargo:"+crew),{id:item.id,crew:a.id});
    const carrying=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.deepEqual(carrying.stock,before.stock);
    assert.equal(carrying.selected[0],a.id,"pickup must retain carrier selection");
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+"-carrying.png"});
    const goal=carrying.cells.find(c=>c.room==="medbay"&&c.x===2&&c.y===6*carrying.rowScale);
    // Preserve exact-cell delivery when free. If the original target is
    // occupied, independently compute the nearest free cell in that room.
    const same=(p,q)=>p&&q&&p.x===q.x&&p.y===q.y;
    const busy=c=>carrying.actors.some(p=>p.id!==a.id&&same(p.cell,c))||
      carrying.props.some(p=>same(p,c))||carrying.items.some(p=>p.carriedBy===null&&same(p.cell,c));
    const expected=carrying.cells.filter(c=>c.room===goal.room&&!c.door&&!busy(c))
      .sort((p,q)=>Math.abs(p.x-goal.x)+Math.abs(p.y-goal.y)-Math.abs(q.x-goal.x)-Math.abs(q.y-goal.y)||p.y-q.y||p.x-q.x)[0];
    assert.ok(expected,"medbay must have a free delivery cell");
    if(!busy(goal))assert.ok(same(expected,goal),"free requested cell must be used");
    await tap(goal.screen);
    await page.waitForFunction(({id,x,y})=>window.BCMCalicoLivingQA()?.items.some(i=>i.id===id&&i.carriedBy===null&&i.cell?.x===x&&i.cell?.y===y&&i.attachedTo===null),{id:item.id,x:expected.x,y:expected.y});
    const delivered=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.equal(delivered.selected[0],a.id,"delivery must retain carrier selection");
    console.log("delivery",phone?"phone":"desktop",goal.x,goal.y,"→",expected.x,expected.y);
    assert.deepEqual(delivered.stock,before.stock);
    assert.notDeepEqual(delivered.items.find(i=>i.id===item.id).cell,item.cell);
    assert.deepEqual(errors,[]);
    await mkdir(".qa-artifacts/calico-living-deck",{recursive:true});
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+".png"});
    // Physical construction and one complete crop cycle, after the existing
    // cargo acceptance. No QA state mutation and no clock acceleration.
    const buildButton=page.locator("[data-calico-build-toggle]");
    assert.ok((await buildButton.boundingBox()).height>=44,"build touch target");
    if(phone){await buildButton.tap();await page.locator('[data-calico-build-type="hydro_bed"]').tap();}
    else{
      await page.evaluate(()=>window.__deckPad(3,true));
      await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildMenuOpen);
      await page.evaluate(()=>{window.__deckPad(3,false);window.__deckPad(0,true);});
      await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildType==="hydro_bed");
      await page.evaluate(()=>window.__deckPad(0,false));
    }
    const place=delivered.cells.find(c=>c.x===7&&c.y===11*delivered.rowScale);
    await tap(place.screen);
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildPlan?.valid);
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.previewModel==="hydro_bed");
    const preview=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.equal(preview.buildPlan.cost,3);assert.equal(preview.buildPlan.requiresPower,true);
    assert.equal(preview.sites.length,delivered.sites.length);assert.deepEqual(preview.stock,delivered.stock);
    await page.screenshot({path:".qa-artifacts/calico-living-deck/C3-"+(phone?"phone":"desktop")+"-plan.png"});
    if(phone)await page.locator("[data-calico-build-confirm]").tap();
    else{await page.evaluate(()=>window.__deckPad(0,true));await page.waitForFunction(()=>!window.BCMCalicoLivingQA()?.buildPlan);await page.evaluate(()=>window.__deckPad(0,false));}
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.sites.some(s=>s.type==="hydro_bed"&&s.status==="blueprint"&&s.ghost));
    const site=(await page.evaluate(()=>window.BCMCalicoLivingQA())).sites.find(s=>s.type==="hydro_bed");
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.items.some(i=>i.type==="scrap"&&i.carriedBy&&i.attachedTo==="physical-cargo:"+i.carriedBy));
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.sites.some(s=>s.id===id&&s.status==="building"&&s.progress>0),site.id);
    const building=await page.evaluate(()=>window.BCMCalicoLivingQA());lastMetrics={resources:building.resources,simulationSeconds:building.simulationSeconds,build:building.buildDiagnostics,sites:building.sites};
    console.log("building diagnostics",phone?"phone":"desktop",JSON.stringify(lastMetrics));
    try {
      await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.sites.some(s=>s.id===id&&s.status==="built"&&!s.ghost),site.id);
    } catch(error) {
      // Diagnostic only: preserve the original timeout/error as a failure.
      if(!page.isClosed()&&error.name==="TimeoutError"){
        const stalled=await page.evaluate(()=>window.BCMCalicoLivingQA());
        console.error("build stalled",JSON.stringify({simulationSeconds:stalled?.simulationSeconds,build:stalled?.buildDiagnostics,sites:stalled?.sites,actors:stalled?.actors,stock:stalled?.stock,resources:stalled?.resources,errors}));
      }
      throw error;
    }
    const built=await page.evaluate(()=>window.BCMCalicoLivingQA());
    await page.screenshot({path:".qa-artifacts/calico-living-deck/C3-"+(phone?"phone":"desktop")+"-built.png"});
    assert.equal(built.stock.scrap,before.stock.scrap-3);
    assert.equal(built.stock.water,before.stock.water);assert.equal(built.stock.food,before.stock.food);
    // Charge a cartridge through real fan flow. The touch run still grows
    // on room gas alone. Both follow the normal crop clock and harvest cost.
    let reserve;
    if(!phone){
      const index=await page.evaluate(cell=>{
        const D=window.BCMShipDamage,G=window.BCMCalicoDeckCore;
        const i=Math.min(1,G.compartment(G.walkCell(cell.x,cell.y)));
        D.setRoomGas(i,"CO2",.015);D.setDuctFilter(i,true);D.setDuct(i,true);D.setDuctFan(i,1);return i;
      },site.cell);
      await page.waitForFunction(i=>window.BCMShipDamage.ductFilterStatus(i).captured.CO2>.00055,index);
      reserve=await page.evaluate(i=>{
        const D=window.BCMShipDamage;
        D.setDuctFan(i,0);D.setDuct(i,false);D.setDuctFilter(i,false);D.purgeDuctFilter(i);
        return {i,start:D.ductFilterStatus(i).captured.CO2};
      },index);
    }
    if(phone)await tap(built.sites.find(s=>s.id===site.id).screen);
    else{
      await mode.click();
      await page.waitForFunction(()=>window.BCMCalicoLivingQA().direct);
      await page.screenshot({path:".qa-artifacts/calico-living-deck/C4-00-hero.png"});
      await page.evaluate(()=>window.__deckPad(0,true));
    }
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.sites.some(s=>s.id===id&&s.crop&&!s.crop.watered&&s.crop.elapsed===0),site.id);
    if(!phone)await page.evaluate(()=>window.__deckPad(0,false));
    const cropPrefix=".qa-artifacts/calico-living-deck/C4-"+(phone?"phone":"desktop");
    await page.screenshot({path:cropPrefix+"-01-planted.png"});
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.items.some(i=>i.type==="water"&&i.carriedBy&&i.attachedTo==="physical-cargo:"+i.carriedBy));
    await page.screenshot({path:cropPrefix+"-02-water.png"});
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.sites.some(s=>s.id===id&&s.crop?.watered&&s.stage===1),site.id);
    // Reproduce a real electrical outage via the same ShipDamage engine part;
    // the crop continues only after restoring its condition. No clock acceleration.
    const priorEngine=await page.evaluate(()=>{const D=window.BCMShipDamage,p=(D.setPartySource?.(null),D.part("engine")),before=p.condition;p.condition=0;return before;});
    try{
      await page.waitForFunction(()=>window.BCMShipDamage.electricalPower()===0&&Array.from(document.querySelectorAll(".calico-site-label")).some(n=>n.dataset.siteWait==="missing-power"&&!n.hidden&&n.textContent.includes("⚡")));
      const stopped=await page.evaluate(id=>{const q=window.BCMCalicoLivingQA();return {crop:q.sites.find(s=>s.id===id).crop,stock:q.stock,time:q.simulationSeconds};},site.id);
      await page.screenshot({path:cropPrefix+"-02b-power-off.png"});
      await page.waitForFunction(t=>window.BCMCalicoLivingQA().simulationSeconds>=t+1,stopped.time);
      const paused=await page.evaluate(id=>{const q=window.BCMCalicoLivingQA();return {crop:q.sites.find(s=>s.id===id).crop,stock:q.stock};},site.id);
      assert.deepEqual(paused.crop,stopped.crop,"no crop growth during live ship outage");assert.deepEqual(paused.stock,stopped.stock);
    }finally{await page.evaluate(condition=>{window.BCMShipDamage.part("engine").condition=condition;},priorEngine);}
    if(reserve){
      await page.waitForFunction(({i,start})=>window.BCMShipDamage.ductFilterStatus(i).captured.CO2<start&&
        document.querySelector('.calico-site-label[data-duct-feed="true"]'),reserve);
      await page.screenshot({path:cropPrefix+"-02c-filter-feed.png"});
    }
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.sites.some(s=>s.id===id&&s.stage===2),site.id);
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.sites.some(s=>s.id===id&&s.stage===3),site.id);
    const ripe=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.ok(ripe.sites.find(s=>s.id===site.id).crop.nitrogen>0);
    await page.screenshot({path:cropPrefix+"-03b-nitrogen.png"});
    await page.screenshot({path:cropPrefix+"-03-growing.png"});lastMetrics=ripe.resources;console.log("ripe resources",phone?"phone":"desktop",lastMetrics);
    await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.items.some(i=>i.id.startsWith(id+":food:")&&i.carriedBy&&i.attachedTo==="physical-cargo:"+i.carriedBy),site.id);
    const harvest=await page.evaluate(()=>window.BCMCalicoLivingQA());
    await page.screenshot({path:cropPrefix+"-04-harvest.png"});lastMetrics=harvest.resources;console.log("harvest resources",phone?"phone":"desktop",lastMetrics);
    assert.equal(harvest.items.filter(i=>i.id.startsWith(site.id+":food:")).length,1);
    const biomass=harvest.items.find(i=>i.id.startsWith(site.id+":food:"));
    const vapor=await page.evaluate(()=>[0,1,2].reduce((n,i)=>n+window.BCMShipDamage.waterVapor(i),0));
    assert.ok(Math.abs(vapor-1)<1e-5,"one consumed water unit becomes recoverable ship humidity: "+vapor);
    assert.ok(Math.abs(biomass.nitrogen-.0001)<1e-9,"nitrogen transferred to physical harvest");
    assert.ok(biomass.carbon>0&&Math.abs(biomass.carbon-.0006)<1e-8,"harvested carbon from the actual atmosphere");
    assert.equal(harvest.resources.glbLoads,ripe.resources.glbLoads);
    assert.equal(harvest.resources.cargoViews.created,ripe.resources.cargoViews.created,"reuse the consumed scrap crate");
    assert.equal(harvest.resources.cargoViews.reused,ripe.resources.cargoViews.reused+1);
    assert.equal(harvest.resources.cargoViews.live,harvest.items.length);
    await page.waitForFunction(id=>{const s=window.BCMCalicoLivingQA?.();return s?.items.some(i=>i.id.startsWith(id+":food:")&&i.carriedBy===null&&s.cells.some(c=>c.room==="cargo"&&c.x===i.cell.x&&c.y===i.cell.y));},site.id);
    await page.screenshot({path:cropPrefix+"-05-storage.png"});
    const farm=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.deepEqual(farm.stock,{...before.stock,scrap:before.stock.scrap-3,water:before.stock.water-1,food:before.stock.food+1});
    assert.equal(farm.items.filter(i=>i.id.startsWith(site.id+":food:")).length,1);
    assert.equal(farm.sites.find(s=>s.id===site.id).harvestCount,1);
    if(!phone){
      const rack=farm.sites.find(s=>s.type==="rack"&&s.status==="built");
      assert.ok(rack&&same(rack.cell,farm.items.find(i=>i.id===biomass.id).cell),"physical harvest on pantry rack");
      await page.screenshot({path:cropPrefix+"-06-rack.png"});
    }
    assert.deepEqual(farm.resources,harvest.resources,"no new GLB, mesh or GPU resource during delivery");
    await page.evaluate(()=>new Promise(resolve=>{let frames=0;function tick(){if(++frames>=120)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick);}));
    const settled=await page.evaluate(()=>window.BCMCalicoLivingQA());lastMetrics=settled.resources;
    assert.deepEqual(settled.resources,farm.resources,"stable render resources after harvest");
    assert.equal(settled.items.filter(i=>i.id.startsWith(site.id+":food:")).length,1);
    assert.deepEqual(settled.stock,farm.stock);console.log("settled resources",phone?"phone":"desktop",lastMetrics);
    assert.deepEqual(errors,[]);
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+"-farm.png"});
    if(phone)await page.locator("[data-calico-living-menu]").tap();
    else {
      await page.evaluate(()=>window.__deckPad(9,true));
      await page.waitForFunction(()=>document.activeElement?.hasAttribute("data-calico-living-menu"));
      await page.evaluate(()=>{window.__deckPad(9,false);window.__deckPad(0,true);});
    }
    await page.locator("[data-calico-voyage-panel]").waitFor();
    assert.deepEqual(errors,[]);
    console.log("PASS",phone?"375x812 tap":"mouse and Start/A menu","Crew",before.actors.length);
    await page.close();
  }
}finally{await browser.close();}
