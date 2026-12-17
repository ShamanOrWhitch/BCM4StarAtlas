#!/usr/bin/env node
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const root=new URL("../",import.meta.url),{chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/calico-grid/",root);await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BCM_QA_CHROMIUM_EXECUTABLE||undefined,channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined,args:["--enable-unsafe-swiftshader"]});
const report={status:"FAIL"};let page;
try{
 page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true});const errors=[];page.on("pageerror",e=>errors.push(e.message));
 page.setDefaultTimeout(45000);await page.route("**/*",r=>new URL(r.request().url()).origin!==url.origin||r.request().resourceType()==="media"?r.abort():r.continue());
 const open=async()=>{await page.goto(url.href,{waitUntil:"domcontentloaded"});await page.locator('[data-calico-entry="start"]').tap();await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>=2);};
 await open();
 const old=await page.evaluate(()=>{
  const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,key="bcm-calico-ship-1:"+encodeURIComponent(q.sessionShipId)+":physical-deck-v1";
  const data=JSON.parse(localStorage.getItem(key)),items=data.items.map(i=>({...i,cell:i.cell&&{x:i.cell.x,y:i.cell.y/3}}));
  if(!items.every(i=>!i.cell||Number.isInteger(i.cell.y)))throw Error("initial stock not on stable legacy anchors");
  const s={id:"build:bunk:4,1",type:"bunk",cell:{x:4,y:1},cells:[{x:4,y:1},{x:4,y:2}],status:"built",progress:6,harvestCount:0,crop:null};
  const hydro={id:"build:hydro_bed:7,11",type:"hydro_bed",cell:{x:7,y:11},cells:[{x:7,y:11},{x:8,y:11},{x:7,y:12},{x:8,y:12}],status:"built",progress:8,harvestCount:3,crop:{seed:"test",watered:true,elapsed:5,carbon:.0001}};
  // Use the actual catalog build duration, not an invented completion time.
  hydro.progress=window.BCMShipDeckBuilds.CATALOG.hydro_bed.seconds;
  const legacy={items,sites:[s,hydro]};localStorage.setItem(key,JSON.stringify(legacy));return {key,legacy,stock:q.stock};
 });
 await open();
 const current=await page.evaluate(key=>{const q=window.BCMCalicoLivingQA(),D=window.BCMCalicoDeckCore,c=document.querySelector("[data-calico-living-canvas]");return {fit:JSON.parse(c.dataset.deckFit),q,saved:JSON.parse(localStorage.getItem(key)),paths:["bridge","medbay","turret","power","workshop","cargo"].map(r=>D.walkPath(D.roomCell("bridge"),D.roomCell(r))?.length??null)};},old.key);
 console.log("R1 measured grid",JSON.stringify(current.fit),current.q.cells.length);assert.equal(current.fit.rowScale,3);assert.ok(current.fit.cellX/current.fit.cellZ>.65&&current.fit.cellX/current.fit.cellZ<1.4,JSON.stringify(current.fit));assert.ok(current.q.cells.length>300);assert.ok(current.paths.every(n=>n!==null));
 assert.deepEqual(current.q.stock,old.stock);assert.equal(current.saved.rowScale,3);
 for(const item of old.legacy.items){const n=current.saved.items.find(i=>i.id===item.id);assert.ok(n);assert.equal(n.quantity,item.quantity);if(item.cell)assert.deepEqual(n.cell,{x:item.cell.x,y:item.cell.y*3});}
 for(const s of old.legacy.sites){const n=current.saved.sites.find(i=>i.type===s.type);assert.ok(n);assert.equal(n.status,s.status);assert.equal(n.progress,s.progress);assert.equal(n.harvestCount,s.harvestCount);assert.deepEqual(n.crop,s.crop);assert.equal(n.cell.y,s.cell.y*3);}
 await page.locator("[data-calico-direct-toggle]").tap();await page.waitForFunction(()=>{const q=window.BCMCalicoLivingQA?.();return q&&!q.direct&&Math.abs(q.camera.zoom-1.35)<1e-6;});
 const readCargoTarget=()=>page.evaluate(()=>{
  const deck=window.BCMCalicoLivingQA();
  const target=deck.cells.find(c=>c.room==="cargo"&&c.x===5&&c.y===17*deck.rowScale)?.screen;
  return {target,renderedWidth:document.querySelector("[data-calico-living-canvas]").width};
 });
 const {target:cargoTarget,renderedWidth:portraitWidth}=await readCargoTarget();
 assert.ok(cargoTarget&&cargoTarget.x>=0&&cargoTarget.x<375&&cargoTarget.y>=0&&cargoTarget.y<812,`Cargo target visible in portrait overview: ${JSON.stringify(cargoTarget)}`);
 await page.screenshot({path:fileURLToPath(new URL("R1-phone-square-deck.png",out))});
 const waitWidth=width=>page.waitForFunction(w=>document.querySelector("[data-calico-living-canvas]")?.width===w,width);
 await page.setViewportSize({width:812,height:375});
 await waitWidth(Math.round(portraitWidth*812/375));
 await page.setViewportSize({width:375,height:812});
 await waitWidth(portraitWidth);
 const {target:rotatedTarget}=await readCargoTarget();
 assert.ok(Math.hypot(rotatedTarget.x-cargoTarget.x,rotatedTarget.y-cargoTarget.y)<1,
  `Portrait framing survives a rotation: ${JSON.stringify({before:cargoTarget,after:rotatedTarget})}`);
 await open();const repeated=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),old.key);assert.equal(repeated.rowScale,current.saved.rowScale);assert.deepEqual(repeated.items,current.saved.items,"second load must not move stock");assert.equal(repeated.sites.length,current.saved.sites.length);
 for(const site of current.saved.sites){const again=repeated.sites.find(s=>s.id===site.id);assert.ok(again);const {crop:a,...rest}=again,{crop:b,...prior}=site;assert.deepEqual(rest,prior,"second load must not remigrate building");if(b){assert.equal(a.seed,b.seed);assert.equal(a.watered,b.watered);assert.ok(a.elapsed>=b.elapsed&&a.carbon>=b.carbon,"crop carries forward active growth");}else assert.equal(a,null);}
 assert.deepEqual(errors,[]);Object.assign(report,{status:"PASS",fit:current.fit,cells:current.q.cells.length,paths:current.paths,stock:current.q.stock,migrated:current.saved,errors});
}catch(e){report.failure=String(e.stack||e);if(page)await page.screenshot({path:new URL("failure.png",out).pathname}).catch(()=>{});process.exitCode=1;}
finally{await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await browser.close();}
