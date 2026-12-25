#!/usr/bin/env node
// Run via minisim-standalone-qa.mjs with MINISIM_QA_CHILD=scripts/ring-comic-separation-probe.mjs.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/autopilot/ring-comic-separation");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], failedRequests: [], httpErrors: [], checks: {}, status: "FAIL" };
page.on("pageerror", (error) => report.errors.push(error.message));
page.on("requestfailed", (request) => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText || "failed" }));
page.on("response", (response) => { if (response.status() >= 400) report.httpErrors.push({ status: response.status(), url: response.url() }); });

  const comics = [];
page.on("console", message=>{if(message.type()==="error"&&message.text().includes("Ring entry"))report.entryError=message.text();});
  const pageErrors = report.errors;
  page.on("response", response => {
    if (/ring-maze\/ring-comic-\d\.webp/.test(response.url())) comics.push({url:response.url().split("/").at(-1), status:response.status()});
  });
try {
  if(process.env.RING_QA_FALLBACK==="1") await page.route("**/ring-maze/ring-comic-*.webp",route=>route.fulfill({status:404,body:""}));
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 40000 });
  await page.waitForTimeout(1000);

  await page.waitForFunction(()=>typeof window.BCMDeepSpaceWarpEnterAsteroid==="function");
  assert.equal(await page.evaluate(()=>window.BCMDeepSpaceWarpEnterAsteroid()),true);
  await page.waitForFunction(()=>window.BCMDeepSpaceWarpState().mazeActive);
  const fallback = process.env.RING_QA_FALLBACK === "1";
  if (!fallback) {
    const exterior = await page.evaluate(() => {
      const { scene } = window.BCMiniSimAPI.getRuntime();
      return Boolean(scene.getObjectByName("ring-exterior-comic"));
    });
    assert.equal(exterior, true, "The cockpit scene must contain the outer Ring comic");
    await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().scene.getObjectByName("ring-exterior-comic")?.material.map?.image?.width === 1024);
    report.exterior = await page.evaluate(() => {
      const { scene, camera, renderer } = window.BCMiniSimAPI.getRuntime();
      const art = scene.getObjectByName("ring-exterior-comic");
      const beacon = scene.getObjectByName("return-warp-beacon");
      const previousPosition = camera.position.clone(), previousRotation = camera.quaternion.clone();
      try {
        camera.position.copy(art.position);
        camera.position.z -= 13;
        camera.position.y -= 2;
        camera.lookAt(beacon.position);
        renderer.render(scene, camera);
        return {
          file: art.material.map.name, width: art.material.map.image.width, height: art.material.map.image.height,
          above: art.position.y - beacon.position.y, outside: beacon.position.z - art.position.z,
          parent: art.parent.name, triangles: art.geometry.index.count / 3,
          png: renderer.domElement.toDataURL("image/png")
        };
      } finally {
        camera.position.copy(previousPosition);
        camera.quaternion.copy(previousRotation);
      }
    });
    assert.equal(report.exterior.parent, "bcm-procedural-asteroid-maze");
    assert.equal(report.exterior.height, 580);
    assert.ok(report.exterior.above > 3.4 && report.exterior.outside > 3.4);
    assert.equal(report.exterior.triangles, 2);
    await writeFile(resolve(out, "exterior.png"), Buffer.from(report.exterior.png.split(",")[1], "base64"));
    delete report.exterior.png;
  }
  const beaconFound = await page.evaluate(()=>{
    const runtime=window.BCMiniSimAPI.getRuntime();
    const beacon=runtime.scene.getObjectByName("return-warp-beacon");
    if(!beacon)return false;
    const position=new runtime.ship.position.constructor();
    beacon.getWorldPosition(position);
    position.z-=7;
    runtime.ship.position.copy(position);
    runtime.ship.velocity?.set(0,0,0);
    return true;
  });
  assert.ok(beaconFound);
  report.warp=await page.evaluate(()=>window.BCMDeepSpaceWarpState());
  const enter=page.locator(".bcm-warp-ring-enter:visible");
  await enter.waitFor({timeout:12000});
  await enter.evaluate(button=>button.click());
  const ring=page.locator("#bcm-ring-platformer");
  const skip=page.locator("#bcm-ring-transition button");
  await Promise.race([ring.waitFor({timeout:20000}),skip.waitFor({timeout:20000})]);
  if(await skip.isVisible())await skip.evaluate(button=>button.click(),null,{timeout:3000}).catch(()=>{});

  await page.waitForFunction(() => !!document.getElementById("bcm-ring-platformer"), null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.locator("#bcm-ring-platformer [data-ring-single]").evaluate(button=>button.click(),null,{timeout:10000});
  await page.waitForFunction(()=>Array.from(document.images).filter(img=>img.src.includes("ring-maze/")).every(img=>img.complete));
  await page.waitForTimeout(2200);

  const sampled=await page.evaluate(()=>{
    const runtime=window.BCMiniSimAPI.getRuntime();
    const panels=[];
    runtime.scene.traverse(o=>{
      if(o.name.startsWith("ring-comic-zone-backdrop-")||o.name==="ring-cell-asteroid-face"){
        const texture=o.material.map;
        panels.push({name:o.name,file:texture?.name??null,width:texture?.image?.width??null,height:texture?.image?.height??null,visible:o.visible&&o.parent.visible});
      }
    });
    return {panels,calls:runtime.renderer.info.render.calls,textures:runtime.renderer.info.memory.textures};
  });
  report.sampled=sampled;
  report.comics=comics;
  assert.equal(sampled.panels.length,4);
  assert.equal(comics.length, 1);
  assert.ok(comics.every(r=>r.status===(fallback?404:200)),JSON.stringify(comics));
  const interior = sampled.panels.find(panel => panel.name === "ring-cell-asteroid-face");
  assert.equal(interior.visible, true);
  assert.doesNotMatch(interior.file ?? "", /ring-comic-/, "The enclosed cell must use its own wall texture");
  const arenaPanels = sampled.panels.filter(panel => panel !== interior);
  assert.ok(arenaPanels.every(panel => !/ring-comic-/.test(panel.file) && panel.width > 0), JSON.stringify(sampled));
  assert.deepEqual(pageErrors,[]);
  await page.screenshot({path:resolve(out,fallback?"fallback.png":"comic.png")});
  const before=await page.evaluate(()=>window.__BCM_RING_BOSS_QA__.pilot(false).x);
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(700);
  await page.keyboard.up("ArrowRight");
  const after=await page.evaluate(()=>window.__BCM_RING_BOSS_QA__.pilot(false).x);
  if(!fallback)assert.notEqual(before,after);
  report.move={before,after};
  if(!fallback){
    assert.ok(await page.evaluate(()=>window.__BCM_RING_BOSS_QA__.fightPig()));
    await page.waitForFunction(()=>{
      const world=window.BCMiniSimAPI.getRuntime().scene.getObjectByName("bcm-ring-frontier-side-scroll");
      return world?.visible && !!world.getObjectByName("ring-comic-zone-backdrop-1")?.material?.map;
    });
    await page.waitForTimeout(800);
    report.arena=await page.evaluate(()=>{
      const runtime=window.BCMiniSimAPI.getRuntime();
      const world=runtime.scene.getObjectByName("bcm-ring-frontier-side-scroll");
      const panels=[1,2,3].map(n=>world.getObjectByName("ring-comic-zone-backdrop-"+n));
      return {active:world.visible,textures:panels.map(p=>p.material.map.uuid),calls:runtime.renderer.info.render.calls,triangles:runtime.renderer.info.render.triangles};
    });
    assert.equal(report.arena.active,true);
    assert.equal(new Set(report.arena.textures).size,3);
    await page.screenshot({path:resolve(out,"arena.png")});
  }

  await page.locator("#bcm-ring-platformer [data-ring-exit]").evaluate(button=>button.click());
  await page.locator("#bcm-ring-platformer").waitFor({state:"detached"});
  const exteriorVisible = await page.evaluate(() => window.BCMiniSimAPI.getRuntime().scene.getObjectByName("ring-exterior-comic")?.visible);
  assert.equal(exteriorVisible, !fallback, "The exterior mural must disappear on an unavailable texture");
  report.status="PASS";
} catch(error){report.failure=error.message;throw error;}
finally {
 await writeFile(resolve(out,process.env.RING_QA_FALLBACK==="1"?"fallback.json":"comic.json"),JSON.stringify(report,null,2));
 await browser.close();
}
