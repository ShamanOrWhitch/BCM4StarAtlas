import {qaBrowser} from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
url.searchParams.set("bcm_qa_warp_nodamage","1");
const dir=".qa-artifacts/calico-ring";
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
  const ready=()=>page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>0);
  const balance=async()=>{
    await page.locator("[data-calico-living-menu]").click();
    const credits=page.locator("[data-voyage-stat=credits]");
    await credits.waitFor();
    const amount=Number(await credits.innerText());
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
  const stock=page.locator("[data-calico-living-stock]");
  assert.doesNotMatch(await stock.innerText(),/Кольцо/);
  await page.screenshot({path:dir+"/before.png"});
  const before=await balance();
  // Fixture at the Ring/Calico boundary. Never write to Calico storage or balances.
  await page.evaluate(()=>{
    window.BCMRingWeaponProgress={completedRuns:1};
    window.BCMCalicoVoyageCore.recordRingRuns(window.BCMRingWeaponProgress);
  });
  await page.reload({waitUntil:"domcontentloaded"});
  assert.equal(await page.evaluate(()=>window.BCMRingWeaponProgress?.completedRuns || 0),0);
  await enter();
  await page.screenshot({path:dir+"/after.png"});
  assert.match(await stock.innerText(),/Кольцо · \+2 кр/);
  assert.equal(await balance(),before+2);
  await enter();
  assert.equal(await balance(),before+2,"same Ring run paid twice");
  await page.reload({waitUntil:"domcontentloaded"});
  await enter();
  assert.equal(await balance(),before+2,"reload paid an old reward again");
  assert.deepEqual(errors,[]);
  console.log("Calico credits",before,before+2,"on re-entry",before+2);
} finally {await browser.close();}
