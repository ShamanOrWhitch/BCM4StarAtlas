#!/usr/bin/env node
// BUG-120. Use the deck fitted to the loaded hull, including its refined rows.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {qaBrowser} from "../tools/qa-browser.mjs";

const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
const dir=".qa-artifacts/calico-stuck";
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({...qaBrowser(),args:["--enable-unsafe-swiftshader"]});
try {
  const page=await browser.newPage({viewport:{width:1280,height:820}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(()=>window.BCMCalicoLivingQA?.()?.actors.length>0,null,{timeout:90000});
  if(!await page.evaluate(()=>window.BCMCalicoLivingQA().direct))
    await page.locator("[data-calico-direct-toggle]").click();
  await page.waitForFunction(()=>window.BCMCalicoLivingQA().direct);
  const report=await page.evaluate(()=>{
    const D=window.BCMCalicoDeckCore,I=window.BCMCalicoDeckItems;
    const q=window.BCMCalicoLivingQA(),damage=window.BCMCalicoVoyageHost.damage(q.sessionShipId);
    const blocked=c=>I.fixedBlocked(c)||q.sites.some(s=>s.cells.some(v=>v.x===c.x&&v.y===c.y));
    const result={scene:"Calico",ship:q.sessionShipId,cells:0,edges:0,walls:0,failures:[]};
    // Isolate each edge from idle crew. Occupied cells are a legitimate stop.
    for(const cell of D.WALK_CELLS){
      if(blocked(cell))continue;
      result.cells++;
      const fail=(why,dx,dy)=>result.failures.push({why,x:cell.x,y:cell.y,room:cell.room,dx,dy});
      let exits=0;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const next=D.walkCell(cell.x+dx,cell.y+dy);
        const open=next&&!blocked(next)&&D.passageOpen(cell,next,damage);
        const actor={id:"probe",cell,x:cell.x,y:cell.y,path:[],moving:false};
        const walk=I.createTransport([actor],[],()=>{},{blocked,damage:()=>damage});
        if(open){exits++;result.edges++;}else result.walls++;
        for(let frame=0;frame<180;frame++){
          walk.manualStep(actor,dx,dy);
          walk.tick(actor,1/60);
          if(actor.cell!==cell)break;
        }
        if(open && actor.cell!==next)fail("no progress in 3s",dx,dy);
        if(!open && (actor.x!==cell.x||actor.y!==cell.y))fail("entered a wall",dx,dy);
      }
      if(!exits)fail("isolated floor",0,0);
    }
    return result;
  });
  console.log(JSON.stringify(report));
  await writeFile(dir+"/report.json",JSON.stringify(report,null,2));
  assert.ok(report.edges>100 && report.walls>0);
  assert.deepEqual(report.failures,[]);
  const position=()=>page.evaluate(()=>{
    const q=window.BCMCalicoLivingQA(),a=q.actors.find(v=>v.id===q.selected[0]);
    return {id:a.id,x:a.cell.x,y:a.cell.y,room:a.cell.room};
  });
  await page.screenshot({path:dir+"/before.png"});
  const start=await position();
  let end=start;
  for(const key of ["w","d","s","a"]){
    await page.keyboard.down(key);
    await page.waitForTimeout(3000);
    await page.keyboard.up(key);
    await page.waitForTimeout(400);
    end=await position();
    assert.equal(end.id,start.id);
    if(end.x!==start.x||end.y!==start.y)break;
  }
  await page.screenshot({path:dir+"/after.png"});
  assert.notDeepEqual(end,start,"Calico stuck at "+JSON.stringify(start));
  assert.deepEqual(errors,[]);
  console.log("PASS Calico",start,end);
} finally {await browser.close();}
