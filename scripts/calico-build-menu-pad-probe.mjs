#!/usr/bin/env node
// Owner 19.12 (H2): the deck "what to build" menu must be driven by the pad
// like a game menu: the D-pad moves a visible selection across the 2-column
// grid, A builds the selected item, B cancels. Runs after a mouse click into
// the deck, so a :focus-visible-only highlight does not count as visible.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=".qa-artifacts/calico-build-menu-pad";await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser(),args:["--enable-unsafe-swiftshader"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:820}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
  const pair=process.env.BCM_QA_BUILD_PAIR==="1";
  await page.addInitScript(pair=>{
    const pad={index:0,connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    const first={...pad,index:0,connected:true,buttons:pad.buttons.map(b=>({...b}))};
    if(pair)pad.index=1;
    navigator.getGamepads=()=>pad.connected?(pair?[first,pad]:[pad]):[];
    window.__firstConnected=on=>{first.connected=on;};
    window.__deckPad=(index,on)=>{pad.connected=true;pad.buttons[index]={pressed:on,value:Number(on)};};
  },pair);
  await page.goto(url.href);
  if(pair)await page.evaluate(()=>{window.BCMMiniSimSession.mode="multi";});
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);
  await page.locator("[data-calico-living-canvas]").click({position:{x:40,y:40}});
  const frames=n=>page.evaluate(n=>new Promise(r=>{let i=0;const t=()=>++i>=n?r():requestAnimationFrame(t);requestAnimationFrame(t);}),n);
  const tapPad=async b=>{await page.evaluate(b=>window.__deckPad(b,true),b);await frames(4);await page.evaluate(b=>window.__deckPad(b,false),b);await frames(4);};
  const menuState=()=>page.evaluate(()=>{
    const buttons=[...document.querySelectorAll(".calico-build-menu [data-calico-build-type]")];
    const shown=buttons.filter(b=>{const s=getComputedStyle(b);return (parseFloat(s.outlineWidth)>0&&s.outlineStyle!=="none")||b.getAttribute("aria-selected")==="true";});
    const rect=b=>{const r=b.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y)};};
    return {open:window.BCMCalicoLivingQA().buildMenuOpen,buildType:window.BCMCalicoLivingQA().buildType,
      types:buttons.map(b=>b.dataset.calicoBuildType),rects:buttons.map(rect),
      focused:document.activeElement?.dataset?.calicoBuildType||null,shown:shown.map(b=>b.dataset.calicoBuildType),
      hint:document.querySelector(".calico-build-menu [data-calico-build-hint]")?.textContent||""};
  });
  await page.evaluate(()=>window.__deckPad(0,false));await frames(6);
  const before=await page.evaluate(()=>window.BCMCalicoLivingQA().selected);
  if(pair){
    await page.evaluate(()=>window.__deckPad(3,true));await frames(4);
    assert.ok((await menuState()).open,"P2 opens build menu");
    const selected=await page.evaluate(()=>window.BCMCalicoLivingQA().selected);
    for(const connected of [false,true]){
      await page.evaluate(on=>window.__firstConnected(on),connected);await frames(4);
      assert.ok((await menuState()).open,"Held P2 Y must not toggle construction again when P1 "+(connected?"returns":"disconnects"));
      assert.deepEqual(await page.evaluate(()=>window.BCMCalicoLivingQA().selected),selected);
    }
    await page.evaluate(()=>window.__deckPad(3,false));await frames(4);
  }else await tapPad(3);
  if(pair){
    const roles=await page.evaluate(()=>window.BCMCalicoLivingQA().selected);
    assert.equal(roles[0],before[0]);
    assert.ok(roles[1]&&roles[0]!==roles[1],"First P2 Y assigns a builder: "+JSON.stringify(roles));
  }
  await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildMenuOpen);
  let s=await menuState();
  assert.equal(s.types.length,6);
  assert.deepEqual(s.shown,[s.types[0]],"exactly the first option visibly selected after Y: "+JSON.stringify(s.shown));
  assert.match(s.hint,/A/);assert.match(s.hint,/B/);
  await page.screenshot({path:out+"/00-entry.png"});
  await page.keyboard.press("Tab");s=await menuState();
  assert.equal(s.focused,s.types[1]);assert.deepEqual(s.shown,[s.focused]);
  await page.keyboard.press("ArrowDown");s=await menuState();
  assert.equal(s.focused,s.types[3]);assert.deepEqual(s.shown,[s.focused]);
  await page.keyboard.press("ArrowUp");await page.keyboard.press("ArrowLeft");s=await menuState();
  assert.equal(s.focused,s.types[0]);assert.deepEqual(s.shown,[s.focused]);
  // D-pad down moves to the option drawn below, not sideways.
  await tapPad(13);s=await menuState();
  const below=s.rects.findIndex((r,i)=>i>0&&Math.abs(r.x-s.rects[0].x)<4&&r.y>s.rects[0].y);
  assert.ok(below>0,"grid has a second row");
  assert.deepEqual(s.shown,[s.types[below]],"down selects the option below: "+JSON.stringify(s));
  await tapPad(15);s=await menuState();
  const right=s.rects.findIndex((r,i)=>Math.abs(r.y-s.rects[below].y)<4&&r.x>s.rects[below].x);
  assert.deepEqual(s.shown,[s.types[right]],"right selects the neighbour: "+JSON.stringify(s));
  await page.screenshot({path:out+"/01-selected.png"});
  // B closes without choosing anything.
  if(pair){
    const state=()=>page.evaluate(()=>{const {direct,selected}=window.BCMCalicoLivingQA();return {direct,selected};});
    const roles=await state();
    await page.evaluate(()=>window.__deckPad(1,true));await frames(4);
    assert.equal((await menuState()).open,false);
    for(const connected of [false,true]){
      await page.evaluate(on=>window.__firstConnected(on),connected);await frames(4);
      assert.deepEqual(await state(),roles,"Held P2 B must not change deck mode or drop crew after P1 hot-plug");
    }
    await page.evaluate(()=>window.__deckPad(1,false));await frames(4);
  }else await tapPad(1);
  s=await menuState();
  assert.equal(s.open,false,"B closes the menu");assert.equal(s.buildType,null,"B chooses nothing");
  if(pair){
    // Aim P2 away from P1 in colony mode, then drop the first controller.
    if(await page.evaluate(()=>window.BCMCalicoLivingQA().direct))await page.locator("[data-calico-direct-toggle]").click();
    const cursors=()=>page.evaluate(()=>{
      const {cursor,partnerCursor}=window.BCMCalicoLivingQA();
      return [cursor,partnerCursor];
    });
    await page.evaluate(()=>{navigator.getGamepads()[1].axes=[1,-1,0,0];});
    await page.waitForFunction(()=>{
      const {cursor,partnerCursor}=window.BCMCalicoLivingQA();
      return partnerCursor?.x>cursor.x+20&&partnerCursor.y<cursor.y-20;
    });
    await page.evaluate(()=>{navigator.getGamepads()[1].axes=[0,0,0,0];});await frames(3);
    const [pilot,builder]=await cursors();
    await page.evaluate(()=>window.__firstConnected(false));await frames(4);
    assert.deepEqual(await cursors(),[builder,null],"P2 keeps the build target when P1 disconnects");
    await page.evaluate(()=>window.__firstConnected(true));await frames(4);
    assert.deepEqual(await cursors(),[pilot,builder],"Each player recovers their own aim");
  }
  // Re-open, move up from the first row wraps to the last row, A chooses it.
  await tapPad(3);await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildMenuOpen);
  await tapPad(12);s=await menuState();
  const pick=s.shown[0];assert.ok(pick&&pick!==s.types[0]&&s.rects[s.types.indexOf(pick)].y>s.rects[0].y,"up wraps to the last row: "+JSON.stringify(s));
  await tapPad(0);
  await page.waitForFunction(t=>window.BCMCalicoLivingQA()?.buildType===t,pick);
  s=await menuState();assert.equal(s.open,false,"A closes the menu after choosing");
  await page.screenshot({path:out+"/02-chosen.png"});
  // B also cancels the chosen blueprint.
  await tapPad(1);
  await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildType===null&&!window.BCMCalicoLivingQA()?.buildPlan);
  assert.deepEqual(errors,[]);
  console.log("PASS build menu pad: D-pad grid, A builds",pick,", B cancels");
}finally{await browser.close();}
