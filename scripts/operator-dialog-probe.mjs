#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const target=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(target.hostname,"127.0.0.1");
const browser=await chromium.launch({...qaBrowser()});
const report={status:"FAIL",errors:[],checks:[]};
const check=(name,ok,actual)=>{report.checks.push({name,ok:!!ok,actual});assert.ok(ok,name+": "+JSON.stringify(actual));};

const out=new URL(".qa-artifacts/operator-dialog/",root);await mkdir(out,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:960,height:720}});
  page.on("pageerror",e=>report.errors.push(e.message));
  await page.goto(target.href,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMDialogue);
  // Use Playwright virtual time after load: no flaky 6.5-second wall-clock delay.
  // Production timer and actual visible DOM are tested, not a copied duration.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now()+1000));
  const visible=()=>page.evaluate(()=>!document.querySelector('[data-dialog-box="operator"]').hidden);
  await page.evaluate(()=>window.BCMDialogue.showOperator("ПАНДА","BUG-021a",null,"panda.mp4"));
  check("Panda visible at start",await visible());
  // IDEA-079-SPRING: the bubble starts 16px low and small, then the spring settles and clears inline styles.
  const pop=()=>page.evaluate(()=>{const el=document.querySelector('[data-dialog-box="operator"]');return {loaded:!!window.BCMSpringCore,translate:el.style.translate,scale:el.style.scale};});
  const popStart=await pop();
  check("spring pop starts low and small",popStart.loaded&&/16px/.test(popStart.translate)&&Number(popStart.scale)<0.95,popStart);
  await page.clock.fastForward(1500);
  const popRest=await pop();
  check("spring pop settles to rest",popRest.translate===""&&popRest.scale==="",popRest);
  await page.clock.fastForward(6499-1500);
  check("Panda still visible at 6499ms",await visible());
  await page.clock.fastForward(1);
  check("Panda hidden at 6500ms",!(await visible()));
  await page.evaluate(()=>window.BCMDialogue.showOperator("МЕДУЗА","Other speaker",null,"medusa.mp4"));
  await page.clock.fastForward(6500);
  check("Medusa default unchanged",await visible());
  await page.clock.fastForward(6500);
  check("Medusa hidden at 13000ms",!(await visible()));
  await page.evaluate(()=>window.BCMDialogue.showOperator("ПАНДА","Explicit",null,"panda.mp4",2000));
  await page.clock.fastForward(1999);check("explicit duration remains visible",await visible());
  await page.clock.fastForward(1);check("explicit duration honored",!(await visible()));
  await page.evaluate(()=>window.BCMDialogue.showOperator("ПАНДА","First",null,"panda.mp4"));
  await page.clock.fastForward(5000);
  await page.evaluate(()=>window.BCMDialogue.showOperator("ПАНДА","Second",null,"panda.mp4"));
  await page.clock.fastForward(1500);check("replacement cancels old timer",await visible());
  await page.clock.fastForward(5000);check("replacement expires independently",!(await visible()));
  await page.clock.resume();
  check("no page errors",report.errors.length===0,report.errors);
  report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
