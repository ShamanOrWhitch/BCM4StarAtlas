#!/usr/bin/env node
// Real mounted terminal. Use the game's seeded boards and legal replay to reach
// the exact known deadlock; only the final recovery is the actual input under test.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {boardRooms} from "../tools/supaflex/critic.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];assert.equal(new URL(url).hostname,"127.0.0.1");
const out=resolve(root,".qa-artifacts/supaflex-deadlock");await mkdir(out,{recursive:true});
let fixture;
for(let world=1;world<=200&&!fixture;world++){
  const seed=((world*2654435761)^40503)>>>0;
  const room=boardRooms(seed).find(r=>r.variant==="g3-26036");
  if(room)fixture={world,seed,k:room.k};
}
assert.ok(fixture,"no deterministic g3-26036 room");
const browser=await chromium.launch({channel:process.env.BCM_QA_BROWSER_CHANNEL||undefined});
const report={fixture,checks:[],errors:[]};
try{
 for(const method of ["tap","A","Start"]){
  const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:false});
  page.on("pageerror",e=>report.errors.push(e.message));
  await page.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
    window.__qaPress=(n,on)=>{buttons[n].pressed=on;buttons[n].value=on?1:0};
    navigator.getGamepads=()=>[{id:"qa pad",index:0,connected:true,mapping:"standard",axes:[0,0,0,0],buttons,timestamp:performance.now()}];
  });
  try{
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
    await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
    await page.evaluate(async world=>{
      const cfg=window.BCMFirstPlanetConfig,now=Date.now;Date.now=()=>world;
      try{
        const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
        await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
        const host=document.createElement("div");host.id="fp-deadlock-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
        await window.BCMFirstPlanet.mount(host,{planet:"orbis",planetSeed:7,raceSeed:5,mode:"single"});
        while(!window.__BCM_ORBIS_QA__?.game)await new Promise(r=>setTimeout(r,20));
      }finally{Date.now=now;}
    },fixture.world);
    await page.locator("[data-orbis-ship=lancer]").tap({timeout:30000});
    await page.waitForFunction(()=>window.__BCM_ORBIS_QA__?.game.state.ship);
    await page.evaluate(()=>{
      const g=window.__BCM_ORBIS_QA__.game,t=g.state.towers[0],s=g.state.ship;
      s.hold=3;s.position=g.state.ground(t.n,3);s.velocity={x:0,y:0,z:0};
    });
    await page.locator("[data-supaflex-start]").tap();
    await page.waitForFunction(()=>!!window.__BCM_ORBIS_QA__?.game.state.hack);
    const reached=await page.evaluate(f=>{
      const g=window.__BCM_ORBIS_QA__.game,h=g.state.hack;
      window.BCMFirstPlanet.setLive(document.getElementById("fp-deadlock-host"),false);
      g.hackResetBoard();
      for(let i=0;i<f.k-1;i++){for(const d of h.board.rooms.solutions[i])g.hackMove(d);if(h.wavePending)g.dismissHackWave();}
      const at=h.board.rooms.at,start=h.board.rooms.starts[at],cores=h.board.cores;
      for(const d of "DDRRRURUUR")g.hackMove(d);
      return {seed:h.seed,at,start,cores,state:h.board.state,phase:h.board.phase,position:h.board.player};
    },fixture);
    assert.equal(reached.seed,fixture.seed);assert.equal(reached.at,fixture.k-1);assert.equal(reached.state,"play");
    assert.notDeepEqual([reached.position.x,reached.position.y,reached.position.side],reached.start);
    const started=Date.now();
    await page.evaluate(()=>window.BCMFirstPlanet.setLive(document.getElementById("fp-deadlock-host"),true));
    const hint=page.locator("[data-supaflex-stuck]"),restart=page.locator("[data-supaflex-restart-room]");
    await hint.filter({hasText:"Тупик:"}).waitFor({timeout:65000});
    const ms=Date.now()-started;
    const box=await restart.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=375.5&&box.y+box.height<=812.5&&box.height>=40,JSON.stringify(box));
    await page.waitForFunction(()=>document.activeElement?.matches("[data-supaflex-restart-room]"));
    await page.screenshot({path:resolve(out,method+"-before.png")});
    if(method==="tap")await restart.tap();
    else {const n=method==="A"?0:9;await page.evaluate(n=>window.__qaPress(n,true),n);await page.waitForTimeout(180);await page.evaluate(n=>window.__qaPress(n,false),n);}
    await page.waitForFunction(phase=>window.__BCM_ORBIS_QA__.game.state.hack?.board.phase>phase,reached.phase);
    const after=await page.evaluate(()=>{const b=window.__BCM_ORBIS_QA__.game.state.hack.board;return {at:b.rooms.at,cores:b.cores,position:[b.player.x,b.player.y,b.player.side],state:b.state};});
    assert.equal(after.at,reached.at);assert.equal(after.cores,reached.cores);assert.deepEqual(after.position,reached.start);assert.equal(after.state,"play");
    await hint.waitFor({state:"detached"});
    await page.locator("[data-supaflex-leave]").waitFor();
    await page.screenshot({path:resolve(out,method+"-after.png")});
    report.checks.push({method,warningMs:ms,reached,after});
    console.log("[SUPAFLEX-DEADLOCK]",JSON.stringify(report.checks.at(-1)));
  }finally{await page.close()}
 }
 assert.deepEqual(report.errors,[]);
 assert.ok(report.checks.length===3&&report.checks.every(c=>c.warningMs<=20000),"PROVEN deadlock warning <=20000ms, actual "+JSON.stringify(report.checks.map(c=>({method:c.method,warningMs:c.warningMs}))));
}catch(e){report.failure=String(e.stack||e);process.exitCode=1;console.error(report.failure)}
finally{await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2))}
