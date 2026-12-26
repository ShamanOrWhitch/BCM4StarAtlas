#!/usr/bin/env node
// IDEA-153 И3. Two real Warp flights, no changes to the station clock or inventory.
import {qaBrowser,openWarpNeighbours} from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
url.searchParams.set("bcm_qa_warp_nodamage","1");
const dir=".qa-artifacts/calico-station";
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
try {
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  await page.route("**/*",r=>new URL(r.request().url()).origin===url.origin&&r.request().resourceType()!=="media"?r.continue():r.abort());
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("[data-calico-entry=start]").click();
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>0);
  const menu=page.locator("[data-calico-living-menu]");
  await menu.click();
  await page.locator("[data-voyage-action=helm]").click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime().running);
  const shift=page.locator("[data-oni-shift]");
  const show=async()=>{
    await page.keyboard.press("k");
    await menu.click();
    await shift.waitFor();
    await shift.scrollIntoViewIfNeeded();
    console.log(await shift.innerText());
  };
  const jump=async x=>{
    await openWarpNeighbours(page);
    const cells=page.locator("[data-warp-grid] .is-connected");
    const id=await cells.evaluateAll((list,x)=>list.find(n=>n.dataset.sectorId.endsWith("-"+x+"-30"))?.dataset.sectorId,x);
    assert.ok(id,"missing route to "+x);
    await page.locator('[data-warp-grid] [data-sector-id="'+id+'"]').click();
    await page.locator("[data-warp-start]").click();
    await page.locator('[data-warp-view="tube"]:visible').waitFor();
    await page.waitForFunction(x=>{
      const s=window.BCMDeepSpaceWarpGetReturnSnapshot();
      return s.current?.x===x&&s.current.y===30&&document.querySelector(".bcm-warp-overlay").hidden;
    },x,{timeout:180000});
    console.log("arrival",x);
  };
  await show();
  await page.screenshot({path:dir+"/before.png"});
  await page.locator("[data-voyage-action=warp]").click();
  await jump(-41);
  await page.keyboard.press("v");
  await jump(-40);
  await show();
  const take=page.locator("[data-oni-collect]");
  await take.waitFor();
  await page.screenshot({path:dir+"/after.png"});
  const amount=Number((await take.innerText()).split("×").at(-1));
  const scrap=async()=>Number((await page.locator('[data-voyage-stat="scrap"]').innerText()).split("/")[0]);
  const before=await scrap();
  await take.click();
  await take.waitFor({state:"hidden"});
  assert.ok(amount>0);
  assert.equal(await scrap(),before+amount);
  assert.deepEqual(errors,[]);
  console.log("PASS ONI → Opus → ONI",amount);
} finally { await browser.close(); }
