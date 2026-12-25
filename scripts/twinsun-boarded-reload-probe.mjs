import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const browser = await chromium.launch({ ...qaBrowser() });
try {
 const page = await browser.newPage({viewport:{width:800,height:480},deviceScaleFactor:0.75});
 const errors=[]; page.on("pageerror",error=>errors.push(error.message));
 await page.goto(process.argv[process.argv.indexOf("--url")+1],{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
 await page.evaluate(()=>document.querySelector(".bcm-tower").dispatchEvent(new CustomEvent("bcm:tower:planet-ready",{detail:{planet:"first",planetSeed:7,mode:"single"}})));
 await page.waitForFunction(()=>window.__BCM_ISLAND_QA__?.sim);
 await page.locator("main[data-island-input]").getByRole("button",{name:"Start",exact:true}).evaluate(button=>button.click());
 await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.dayNightStats().showcaseJetjet?.y>8,null,{timeout:145000});
 await page.waitForTimeout(2500);
 const berth=await page.evaluate(()=>{
   const q=window.__BCM_ISLAND_QA__;
   const parked=q.dayNightStats().showcaseJetjet;
   Object.assign(q.sim,{x:parked.x,y:parked.y+0.6,z:parked.z,vx:0,vy:0,vz:0});
   const ok=q.sim.board();
   return {...parked,ok,mode:q.sim.mode,position:[q.sim.x,q.sim.y,q.sim.z]};
 });
 assert.equal(berth.ok,true,JSON.stringify(berth));
 await page.evaluate(()=>window.__BCM_ISLAND_QA__.reloadBaseShip());
 const proof=await page.evaluate(()=>{
   const q=window.__BCM_ISLAND_QA__,s=q.sim;
   const initialY=s.y,flightMode=s.flightMode;
   for(let n=0;n<30;n++)s.step(1/60);
   return {mode:s.mode,flightMode,initialY,y:s.y,vy:s.vy,...q.boardedShip()};
 });
 assert.equal(proof.mode,"bike","base ship reload took the player out of the boarded ship: "+JSON.stringify(proof));
 assert.equal(proof.flightMode,true,"airborne boarding did not start flight: "+JSON.stringify({berth,proof}));
 assert.ok(Math.abs(proof.y-proof.initialY)<0.2,"ship dropped without input: "+JSON.stringify(proof));
 assert.equal(proof.file,berth.parkedFile);
 assert.equal(proof.visibleHulls,1);
 assert.deepEqual(errors,[]);
 console.log("PASS elevated Twinsun boarding",JSON.stringify({berth,proof}));
} finally {await browser.close();}
