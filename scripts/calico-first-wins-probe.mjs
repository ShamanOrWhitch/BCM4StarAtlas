import {qaBrowser} from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
url.searchParams.set("bcm_qa_transition_cycle","1");
const dir=".qa-artifacts/calico-first-wins";
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
try {
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  await page.route("**/*",r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator("[data-calico-entry=start]").click();
  const ready=()=>page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>0);
  const amounts=[];
  const balance=async()=>{
    await page.locator("[data-calico-living-menu]").click();
    const credits=page.locator("[data-voyage-stat=credits]");
    await credits.waitFor();
    const amount=Number(await credits.innerText());
    const receipt=page.locator("[data-voyage-awards]");
    if (amounts.length) {
      await receipt.waitFor();
      assert.match(await receipt.innerText(),/Tower \+2/);
    }
    await page.screenshot({path:dir+"/"+amounts.length+".png"});
    amounts.push(amount);
    await page.locator("[data-calico-close]").click();
    await page.waitForFunction(()=>!document.querySelector("dialog[data-calico-deck][open]"));
    return amount;
  };
  const enter=async()=>{
    await page.locator("[data-calico-entry=start]").click();
    await ready();
    await page.waitForTimeout(1200);
  };
  await ready();
  await page.waitForTimeout(1500);
  const before=await balance();
  await page.reload({waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.BCMTowerAPI?.enter);
  assert.ok(await page.evaluate(()=>window.BCMTowerAPI.enter()));
  await page.locator('.bcm-tower [data-tower-mode="single"]').click();
  // Stop just above the last platform. Tower's normal physics decides the landing.
  await page.waitForFunction(()=>window.BCMTowerAPI.stageTransitionFinalDrop(0));
  await page.waitForFunction(()=>window.BCMTowerAPI.getTransitionState()?.handoff);
  const reopen=async()=>{
    await page.reload({waitUntil:"domcontentloaded"});
    await enter();
    return balance();
  };
  assert.equal(await reopen(),before+2);
  assert.equal(await reopen(),before+2,"reload duplicated the Tower reward");
  assert.deepEqual(errors,[]);
  console.log("Calico balances",amounts);
} finally {await browser.close();}
