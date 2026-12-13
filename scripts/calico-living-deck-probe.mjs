#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
try{
  for(const phone of [false,true]){
    const page=await browser.newPage(phone?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:820}});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
    await page.addInitScript(()=>{
      const pad={index:0,connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
      navigator.getGamepads=()=>pad.connected?[pad]:[];
      window.__deckPad=(index,on)=>{pad.connected=true;pad.buttons[index]={pressed:on,value:Number(on)};};
    });
    await page.goto(url.href);
    await page.locator('[data-calico-entry="start"]').click();
    await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
    const canvas=page.locator("[data-calico-living-canvas]");await canvas.waitFor();
    const before=await page.evaluate(()=>window.BCMCalicoLivingQA()),a=before.actors[0];
    const box=await canvas.boundingBox(),vp=page.viewportSize();
    assert.ok(box.width>=vp.width*.9&&box.height>=vp.height*.9,"canvas occupies viewport");
    assert.equal(await page.locator("dialog:modal").count(),0,"main deck is not modal");
    for(const crew of before.actors)assert.ok(crew.frame.height>=24,"crew height "+crew.frame.height);
    for(const room of ["bridge","medbay","turret","power","workshop","cargo"])assert.ok(before.props.some(p=>p.room===room&&p.file.endsWith(".glb")),"missing prop "+room);
    assert.equal(before.gridVisible,false,"grid hidden before orders");
    assert.ok(before.floorBrightness<.35,"dark metal floor "+before.floorBrightness);
    assert.ok(before.floorClipClearance>.05,"shell clipped below the walking surface");
    for(const room of before.rooms){
      const r=room.frame,h=before.bodyFrame;
      assert.ok(room.insideSection,"room outside actual hull section "+room.room);
      assert.ok(r.x>=h.x-.1&&r.y>=h.y-.1&&r.x+r.width<=h.x+h.width+.1&&r.y+r.height<=h.y+h.height+.1,"room outside projected hull "+room.room);
    }
    assert.equal(before.rooms.length,6);
    for(const p of before.props)assert.ok(p.frame.height>=20,"prop "+p.room+" "+p.file+" height "+p.frame.height);
    console.log("layout",phone?"phone":"desktop",box,before.actors.map(a=>a.frame.height),before.props.map(p=>p.frame.height),before.floorBrightness);
    await mkdir(".qa-artifacts/calico-living-deck",{recursive:true});
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+"-idle.png"});
    assert.ok(await page.evaluate(()=>!!window.BCMShipDeckItems&&!!window.BCMShipDeckBuilds),"both inventory and construction loaded");
    assert.ok(before.items.filter(i=>i.type==="crate").length>=2);
    for(const type of ["scrap","food","water"])assert.ok(before.items.some(i=>i.type===type&&i.carriedBy===null));
    const target=before.cells.find(c=>c.room==="cargo"&&c.x===5&&c.y===17);
    const tap=p=>phone?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
    await tap(a.screen);await page.waitForFunction(id=>window.BCMCalicoLivingQA()?.selected[0]===id,a.id);
    await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.gridVisible===true);
    await tap(target.screen);
    await page.waitForFunction(({id,x,y})=>window.BCMCalicoLivingQA()?.actors.some(a=>a.id===id&&a.cell.x===x&&a.cell.y===y&&!a.moving),{id:a.id,x:target.x,y:target.y},{timeout:30000});
    assert.deepEqual(errors,[]);
    const atCargo=await page.evaluate(()=>window.BCMCalicoLivingQA());
    const item=atCargo.items.find(i=>i.id==="crate-1");assert.ok(item&&item.carriedBy===null);
    await tap(item.screen);
    await page.waitForFunction(({id,crew})=>window.BCMCalicoLivingQA()?.items.some(i=>i.id===id&&i.carriedBy===crew&&i.cell===null&&i.attachedTo==="physical-cargo:"+crew),{id:item.id,crew:a.id});
    const carrying=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.deepEqual(carrying.stock,before.stock);
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+"-carrying.png"});
    const goal=carrying.cells.find(c=>c.room==="medbay"&&c.x===2&&c.y===6);
    await tap(goal.screen);
    await page.waitForFunction(({id,x,y})=>window.BCMCalicoLivingQA()?.items.some(i=>i.id===id&&i.carriedBy===null&&i.cell?.x===x&&i.cell?.y===y&&i.attachedTo===null),{id:item.id,x:goal.x,y:goal.y});
    const delivered=await page.evaluate(()=>window.BCMCalicoLivingQA());
    assert.deepEqual(delivered.stock,before.stock);
    assert.notDeepEqual(delivered.items.find(i=>i.id===item.id).cell,item.cell);
    assert.deepEqual(errors,[]);
    await mkdir(".qa-artifacts/calico-living-deck",{recursive:true});
    await page.screenshot({path:(process.env.CALICO_QA_PREVIEW||".qa-artifacts/calico-living-deck/deck")+"-"+(phone?"phone":"desktop")+".png"});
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
