import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import { checkpoints, isolated, installDiagnostics, stalls, installMeter, summarize } from "./scene-metrics.mjs";
import assert from "node:assert/strict";
const {chromium} = createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url = new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
url.search = "?seed=12345&bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1";
const frames = Number(process.env.SCENE_FRAMES || 30);
assert.ok(Number.isInteger(frames) && frames>=10 && frames<=600);
const windows = Number(process.env.SCENE_WINDOWS || 1);
assert.ok(Number.isInteger(windows) && windows >= 1 && windows <= 8);
const out = process.env.SCENE_OUT || ".qa-artifacts/scene-profile";
await mkdir(out,{recursive:true});
const browser = await chromium.launch(qaBrowser());
const viewport = {width:960,height:540};
const report = {sha:process.env.SCENE_SHA,config:{viewport,frames,windows,browser:browser.version(),seed:12345},scenes:{},errors:[]};
const diagnose=process.env.SCENE_DIAGNOSTICS==="1";
if (diagnose) report.config.diagnostics=true;
const save = ()=>writeFile(out+"/frames.json",JSON.stringify(report,null,2));
const routes = {};
async function flight(page) {
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.running && document.querySelector(".bcm-mini-sim.game-active"));
  await page.waitForTimeout(1400);
}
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
routes.deck = async(p,sample)=>{
  await p.locator("[data-calico-entry=start]").click();
  await p.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>0);
  await sample("calico");
};
routes.tower = async(p,sample)=>{
  await p.waitForFunction(()=>window.BCMTowerAPI?.beginAscent);
  assert.ok(await p.evaluate(()=>window.BCMTowerAPI.beginAscent({seed:12345,mode:"single"})));
  await p.waitForFunction(()=>window.BCMTowerAPI.getNetPresence()?.position);
  await sample("tower");
};
routes.orbis = async(p,sample)=>{
  await planet(p,"orbis");
  await p.locator("[data-orbis-open-orbit]").click();
  await p.locator("[data-orbis-land]").waitFor();
  await sample("orbit");
  await p.locator("[data-orbis-orbit-back]").click();
  await p.locator("[data-orbis-ship=lancer]").click();
  await p.waitForFunction(()=>window.__BCM_ORBIS_QA__?.game.state.ship);
  await sample("orbis");
  await p.evaluate(()=>{
    const s=window.__BCM_ORBIS_QA__.game.state;
    s.ship.hold=3;s.ship.position=s.ground(s.towers[0].n,3);s.ship.velocity={x:0,y:0,z:0};
  });
  await p.locator("[data-supaflex-start]").click();
  await p.waitForFunction(()=>window.__BCM_ORBIS_QA__.game.state.hack);
  await sample("supaflex",false);
};
routes.race = async(p,sample)=>{
  await planet(p,"first","race");
  await p.locator("[data-race-start]").click();
  await p.waitForFunction(()=>window.__controlsTest?.getFleet()?.time>.1);
  await sample("shoal");
};
for (const id of ["akenat","twinsun","fable","opus","pearce","ioki"]) routes[id]=async(p,sample)=>{
  await planet(p,id);
  await p.locator('[data-bcm-planet="'+(id==="twinsun"?"first":id)+'"]').waitFor();
  await p.locator("#profile-planet button",{hasText:"Start"}).first().click();
  await p.waitForFunction(()=>window.__BCM_ISLAND_QA__?.roomStats().islandFrames>12,null,{timeout:150000});
  await sample(id);
  if(id!=="fable")return;
  await p.evaluate(()=>{
    const {sim,layout}=window.__BCM_ISLAND_QA__, h=layout.houses.find(h=>h.id==="hall");
    sim.x=h.x;sim.z=h.z;sim.vx=sim.vy=sim.vz=0;
  });
  await p.locator("[data-bcm-hall-mode=solo]").waitFor();
  await p.keyboard.press("1");
  await p.waitForFunction(()=>window.__BCM_ISLAND_QA__.sim.dance?.mode==="solo");
  await sample("bboy");
};
routes.flight = async(p,sample)=>{
  await flight(p);
  await sample("labyrinth");
  await p.keyboard.press("m");
  await p.waitForFunction(()=>window.BCMiniSimAPI.getTacticalState().active);
  await sample("strategy",false);
  await p.keyboard.press("Escape");
  await p.waitForFunction(()=>!window.BCMiniSimAPI.getTacticalState().active);
  await p.keyboard.press("u");
  await p.locator("#bcm-hull-dive canvas").first().waitFor();
  await sample("hold",false);
};
routes.room0 = async(p,sample)=>{
  await flight(p);
  await p.keyboard.down("s");
  await p.waitForFunction(()=>/ROOM 0|ТРАССА|SLIPSTREAM/.test(document.querySelector(".bcm-mini-sim-status").textContent));
  await p.keyboard.up("s");
  await p.waitForFunction(()=>{
    let cars=0;
    window.BCMiniSimAPI.getRuntime().scene.traverse(o=>{if(o.name==="room0-rival"&&o.userData.racerModel)cars++;});
    return cars>0;
  });
  await sample("room0");
};
routes.sectors = async(p,sample)=>{
  await flight(p);
  await p.waitForFunction(()=>window.BCMDeepSpaceWarpForceArrival && window.BCMSectorSpace);
  for (const [name,x,y] of [["oni",-40,30],["space",-30,-12],["sirius",-39,34]]) {
    await p.evaluate(({x,y})=>window.BCMDeepSpaceWarpForceArrival({x,y,name:"probe "+x+","+y}),{x,y});
    await p.waitForTimeout(3500);
    await p.waitForFunction(({x,y})=>{
      const sector=window.BCMDeepSpaceWarpGetReturnSnapshot()?.current;
      return sector?.x===x && sector?.y===y;
    },{x,y});
    if(name==="space")await p.waitForFunction(()=>window.BCMSectorSpace.current()?.placed>0);
    await sample(name);
    if(name==="sirius"){
      await p.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().scene.getObjectByName("sector-landing-site"));
      await p.evaluate(()=>{
        const rt=window.BCMiniSimAPI.getRuntime(), pad=rt.scene.getObjectByName("sector-landing-site");
        const up=new window.THREE.Vector3(0,1,0).applyQuaternion(pad.quaternion);
        rt.ship.position.copy(pad.position).addScaledVector(up,70);
        rt.ship.quaternion.setFromUnitVectors(new window.THREE.Vector3(0,0,-1),up.clone().negate());
        rt.ship.velocity.copy(up).multiplyScalar(-18);
      });
      await p.waitForFunction(()=>window.BCMSectorSpace.current()?.landed &&
        window.BCMiniSimAPI.getRuntime().scene.getObjectByName("sector-school-yard"),null,{timeout:90000});
      await sample("sirius-school");
    }
  }
};
routes.warp = async(p,sample)=>{
  await flight(p);
  await p.keyboard.press("v");
  await p.locator(".bcm-warp-overlay:not([hidden])").first().waitFor();
  await openWarpNeighbours(p);
  const cells=p.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected");
  await cells.first().waitFor();
  await sample("warp-map",false);
  const labels=await cells.allTextContents();
  const pick=labels.findIndex(text=>!/Fable|Opus|Twinsun|ONI|Pearce|Ioki/i.test(text));
  assert.ok(pick>=0,"missing asteroid route");
  await cells.nth(pick).click();
  await p.locator("[data-warp-start]").click();
  await p.locator('[data-warp-view="tube"]:not([hidden])').waitFor();
  await sample("warp-tube",false);
  await p.waitForFunction(()=>window.BCMDeepSpaceWarpCourseStats?.()?.mode==="result",null,{timeout:180000});
  await p.waitForFunction(()=>window.BCMDeepSpaceWarpState()?.overlayHidden);
  assert.ok(await p.evaluate(()=>window.BCMDeepSpaceWarpEnterAsteroid()));
  await sample("asteroid");
  await p.waitForFunction(()=>!!window.BCMDeepSpaceWarpQAApproachRing?.(),null,{polling:500});
  const skip=p.locator('#bcm-ring-transition button[aria-label="Start the Ring level"]');
  const single=p.locator("#bcm-ring-platformer [data-ring-single]");
  await skip.or(single).first().waitFor();
  if(await skip.isVisible())await skip.click({timeout:5000}).catch(async e=>{if(!await single.isVisible())throw e;});
  await single.click();
  await p.waitForFunction(()=>window.__BCM_RING_BOSS_QA__?.splitSnapshot()?.players.length===1);
  await p.waitForTimeout(2500);
  await sample("ring");
};
routes.battle=async(p,sample)=>{
  await planet(p,"battle");
  await p.locator("[data-battle-launch]").click();
  await sample("battle");
};
routes.sector=async(p,sample)=>{
  await planet(p,"sector");
  await p.locator("[data-bcm-planet=sector] canvas").waitFor();
  await sample("sector");
};
const requested = process.env.SCENE_ROUTES?.split(",") || Object.keys(routes);
assert.deepEqual(Object.keys(routes).sort(),Object.keys(checkpoints).sort());
// Keep the normal Warp route and its four required checkpoints intact.
routes["asteroid-entry"] = async(p,sample)=>{
  await flight(p);
  await p.waitForFunction(()=>typeof window.BCMDeepSpaceWarpEnterAsteroid==="function");
  assert.ok(await p.evaluate(()=>window.BCMDeepSpaceWarpEnterAsteroid()));
  await p.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().scene
    .getObjectByName("bcm-procedural-asteroid-maze")?.children
    .some(o=>o.name.startsWith("asteroid-maze-wall-panels-")));
  await p.waitForTimeout(5000);
  await sample("asteroid-entry");
};
assert.deepEqual(Object.keys(routes).sort(),Object.keys({...checkpoints,...isolated}).sort());
report.config.routes = requested;
try {
  for (const name of requested) {
    assert.ok(Object.hasOwn(routes,name),"unknown route "+name);
    console.log("Entering",name);
    const page=await browser.newPage({viewport});
    page.setDefaultTimeout(60000);
    // A blocked page.evaluate (renderer/native load) has no Playwright timeout.
    const watchdog = setTimeout(()=>void page.close().catch(()=>{}),300000);
    page.on("pageerror",e=>report.errors.push(name+": "+e.message));
    try {
      await page.addInitScript(installMeter);
      if (diagnose) await page.addInitScript(installDiagnostics);
      await page.route("**/*",r=>new URL(r.request().url()).origin===url.origin &&
        r.request().resourceType()!=="media"?r.continue():r.abort());
      await page.goto(url.href,{waitUntil:"domcontentloaded"});
      await routes[name](page,async(scene,webgl=true)=>{
        await page.waitForTimeout(1200);
        if (diagnose) await page.evaluate(()=>{
          window.sceneOperations.length=0;
          window.recordOperations=true;
        });
        const samples=[];
        for(let i=0;i<windows;i++){
          const rows=await page.evaluate(n=>window.measureScene(n),frames);
          const stats=summarize(rows);
          if(webgl)assert.ok(stats.calls>0 && stats.triangles>0,scene+" not rendering");
          if(scene==="warp-tube")assert.ok(stats.canvasDraws>0,"Warp canvas did not draw");
          samples.push(rows);
          if(windows>1)console.log(scene,"window",i+1,JSON.stringify(stats));
        }
        const rows=samples.flat(), stats=summarize(rows);
        report.scenes[scene]={stats,rows};
        if (diagnose) {
          const operations=await page.evaluate(()=>{
            window.recordOperations=false;
            return window.sceneOperations;
          });
          const slow=stalls(rows,operations);
          report.scenes[scene].diagnostics={operations,slow};
          console.log(scene,"frames >=250 ms",slow.length,"GL operations",operations.length);
        }
        console.log(scene,JSON.stringify(stats));
        await save();
      });
    } catch(e) {
      console.error(name,e.message.slice(0,350));
      report.errors.push(name+": "+e.message);
      await page.screenshot({path:out+"/"+name+"-error.png",timeout:5000}).catch(()=>{});
    } finally {clearTimeout(watchdog);await page.close();await save();}
  }
} finally {await browser.close();}
if(report.errors.length)process.exitCode=1;
