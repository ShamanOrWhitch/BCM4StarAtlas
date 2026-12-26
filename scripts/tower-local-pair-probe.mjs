import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
import assert from "node:assert/strict";
const out = fileURLToPath(new URL("../.qa-artifacts/tower-pair/", import.meta.url));
await mkdir(out, {recursive:true});
const browser = await chromium.launch({...qaBrowser()});
try {
  const page = await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
  const errors = [];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url,{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.BCMTowerAPI?.enter && window.BCMWorldMission);
  await page.evaluate(()=>{
    window.BCMWorldMission.towerMode="single";
    window.BCMTowerAPI.enter();
  });
  const join = page.locator(".bcm-tower-local-pair input");
  await join.tap({timeout:60000});
  const start = page.locator(".bcm-tower [data-tower-mode]:visible");
  assert.equal(await start.count(),1);
  assert.equal(await start.getAttribute("data-tower-mode"),"multi");
  await start.tap();
  await page.waitForFunction(()=>window.BCMTowerAPI.getNetPresence()?.position && window.BCMMiniSimSession.mode==="multi");
  const pad = page.locator(".bcm-tower-mobile.is-multi button:visible");
  await pad.first().waitFor();
  const rects = await pad.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  assert.equal(rects.length,6);
  for (const [i,a] of rects.entries()) {
    assert.ok(a.left>=0 && a.right<=375 && a.width>=40 && a.bottom<=812);
    for (const b of rects.slice(i+1)) assert.ok(a.right<=b.left || b.right<=a.left);
  }
  const cdp = await page.context().newCDPSession(page);
  const b = await page.locator('[data-tower-player="0"][data-tower-control="right"]').boundingBox();
  const yaw = () => page.evaluate(()=>window.BCMTowerAPI.getNetPresence().quaternion[1]);
  const before = await yaw();
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:0}]});
  await page.waitForFunction(value => Math.abs(window.BCMTowerAPI.getNetPresence().quaternion[1] - value) > .001, before, {timeout:10000});
  const after = await yaw();
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  assert.ok(Math.abs(after-before)>.001,"P1 did not turn");
  await page.screenshot({path:out+"pair.png"});
  assert.deepEqual(errors,[]);
  console.log({before,after,buttons:rects.length});
} finally { await browser.close(); }
