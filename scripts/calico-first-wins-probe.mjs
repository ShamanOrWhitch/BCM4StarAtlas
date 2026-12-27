import {qaBrowser} from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
url.searchParams.set("bcm_qa_transition_cycle","1");
async function planet(page,id,startMode) {
  await page.waitForFunction(()=>window.BCMFirstPlanetConfig);
  await page.evaluate(async({id,startMode})=>{
    const cfg=window.BCMFirstPlanetConfig;
    const css=document.createElement("link");
    css.rel="stylesheet";css.href=cfg.styleUrl;document.head.append(css);
    await import(cfg.bundleUrl);
    const host=document.createElement("div");
    host.id="profile-planet";
    host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";
    document.body.append(host);
    await window.BCMFirstPlanet.mount(host,{planet:id,planetSeed:7,raceSeed:5,mode:"single",startMode});
  },{id,startMode});
}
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
    if (amounts.length >= 3) assert.match(await receipt.innerText(),/Shoal \+2/);
    if (amounts.length >= 5) assert.match(await receipt.innerText(),/Room 0 \+2/);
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
  await page.reload({waitUntil:"domcontentloaded"});
  await planet(page,"first","race");
  await page.locator("[data-race-start]").click();
  await page.waitForFunction(()=>window.__controlsTest?.getFleet()?.time>.1);
  // Supply the finish result only. The game's own render loop processes it.
  await page.evaluate(()=>{
    const race=window.__controlsTest.race;
    Object.assign(race.cars[0],{finished:true,place:1,finishTime:race.time});
  });
  await page.waitForFunction(()=>window.__controlsTest.getFleet().phase==="finish");
  assert.equal(await reopen(),before+4);
  assert.equal(await reopen(),before+4,"reload duplicated the Shoal reward");
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.running);
  await page.waitForTimeout(1500);
  await page.keyboard.down("KeyS");
  await page.waitForFunction(()=>/ROOM 0|ТРАССА|SLIPSTREAM/.test(document.querySelector(".bcm-mini-sim-status").textContent));
  await page.keyboard.up("KeyS");
  await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().scene.getObjectByName("room3-slipstream")?.visible);
  // The rocks of the sector stood in the course and threw the ship off it once they had loaded.
  assert.ok(!await page.evaluate(()=>window.BCMWarpSectorSceneManager?.snapshot().active),"rocks in the Room 0 course");
  // Cross every actual gate in order. Move the pilot, never write lap counters.
  const lap=()=>page.evaluate(async()=>{
    const rt=window.BCMiniSimAPI.getRuntime(), ship=rt.ship;
    const gates=rt.scene.getObjectByName("room3-slipstream").children.filter(o=>o.isGroup && o.children[0]?.position.y===-2.2);
    if (gates.length<3) throw Error("course missing");
    for(let i=1;i<=gates.length;i++) {
      const gate=gates[i%gates.length];
      const dir=new window.THREE.Vector3(0,0,1).applyQuaternion(gate.quaternion);
      for (const offset of [-1,1]) {
        ship.position.copy(gate.position).addScaledVector(dir,offset);
        ship.velocity.set(0,0,0);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      }
    }
  });
  await lap();
  assert.equal(await page.evaluate(()=>localStorage.getItem("bcm-calico-first-1:room0")),null);
  await lap();
  await page.waitForFunction(()=>localStorage.getItem("bcm-calico-first-1:room0")==="ready");
  assert.equal(await reopen(),before+6);
  assert.equal(await reopen(),before+6,"reload duplicated the Room 0 reward");
  assert.deepEqual(errors,[]);
  console.log("Calico balances",amounts);
} finally {await browser.close();}
