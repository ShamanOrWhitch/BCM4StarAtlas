#!/usr/bin/env node
// BUG-065 A3, component-level Chromium witness. The full flight/hold probe
// separately asserts the real Panda hint; this fixture only isolates the input module.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const source=fileURLToPath(new URL("../mini-sim/assets/js/input-device.js",import.meta.url));
const browser=await chromium.launch({...qaBrowser()});
try {
  for (const corrected of [false,true]) {
    const page=await browser.newPage({viewport:{width:1024,height:740}});
    try {
      await page.setContent('<html><button id="help" style="position:absolute;left:300px;top:100px">Help</button></html>');
      await page.evaluate(()=>{window.qaEvents=[];for(const type of ["keydown","mousedown","mousemove"])window.addEventListener(type,e=>window.qaEvents.push({type,trusted:e.isTrusted}));});
      await page.addScriptTag({path:source});
      const settle=()=>page.waitForTimeout(360);
      const signal=()=>page.evaluate(()=>{const {current,kind,seq}=window.BCMInputDevice;return {current,kind,seq};});
      if(corrected){await page.locator("#help").click();await settle();}
      await page.evaluate(()=>document.exitPointerLock?.());
      await page.waitForFunction(()=>!document.pointerLockElement);
      await page.mouse.move(50,50);await settle();
      await page.keyboard.press("j");await settle();
      if(!corrected){await page.locator("#help").click();await settle();}
      const before=await signal();
      await page.mouse.move(55,50);await settle();const small=await signal();
      await page.mouse.move(95,50);await settle();const intentional=await signal();
      const pass=before.current==="keyboard"&&small.current==="keyboard"&&small.seq===before.seq&&intentional.current==="mouse"&&intentional.seq===before.seq+1;
      assert.equal(pass,corrected,JSON.stringify({before,small,intentional}));
      const events=await page.evaluate(()=>window.qaEvents);
      assert.ok(events.length>=6&&events.every(e=>e.trusted),"real browser input required");
      if(!corrected)assert.equal(before.current,"mouse","old help click must invalidate keyboard baseline");
      console.log(JSON.stringify({chromium:browser.version(),sequence:corrected?"corrected":"old",pass,before,small,intentional,trusted:events.length}));
    } finally {await page.close();}
  }
} finally {await browser.close();}
