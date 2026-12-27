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

const out=new URL(".qa-artifacts/embedded-pointer/",root);await mkdir(out,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:1100,height:800}});
  page.on("pageerror",e=>report.errors.push(e.message));
  await page.addInitScript(()=>{
    window.__qaPointerErrors=0;window.__qaPointerRejects=0;window.__qaUnhandled=[];
    document.addEventListener("pointerlockerror",()=>window.__qaPointerErrors++);
    window.addEventListener("unhandledrejection",e=>window.__qaUnhandled.push(String(e.reason)));
    // Observe real sandbox rejection, not force denial. Re-throw on the returned
    // promise so production must handle the rejection itself.
    const original=Element.prototype.requestPointerLock;
    if(original)Element.prototype.requestPointerLock=function(...args){
      try{const result=original.apply(this,args);if(result?.then)return result.then(value=>value,error=>{window.__qaPointerRejects++;throw error;});return result;}
      catch(e){window.__qaPointerRejects++;throw e;}
    };
  });
  // Same local app, real sandbox without allow-pointer-lock.
  // Route only the harness document; the child loads the unmodified game.
  await page.route("**/__embedded-pointer-harness",route=>route.fulfill({contentType:"text/html",body:'<!doctype html><style>body{margin:0}iframe{width:100vw;height:100vh;border:0}</style><iframe sandbox="allow-scripts allow-same-origin" src="'+target.href.replaceAll("&","&amp;").replaceAll('"',"&quot;")+'"></iframe>'}));
  await page.goto(target.origin+"/__embedded-pointer-harness",{waitUntil:"domcontentloaded"});
  const frame=page.frameLocator("iframe");
  await frame.locator(".bcm-mini-sim-start").first().click({timeout:20000});
  await frame.locator("[data-crew-start]").first().click({timeout:20000});
  const child=page.frames().find(f=>f!==page.mainFrame()&&f.url().startsWith(target.origin));
  assert.ok(child);
  await child.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.running,null,{timeout:40000});
  await child.waitForFunction(()=>window.__qaPointerErrors+window.__qaPointerRejects>0,null,{timeout:15000});
  const denial=await child.evaluate(()=>({errors:window.__qaPointerErrors,rejects:window.__qaPointerRejects,locked:!!document.pointerLockElement}));
  check("real sandbox denied pointer lock",!denial.locked&&denial.errors+denial.rejects>0,denial);
  await child.evaluate(()=>window.BCMDialogue.hideOperator());
  // Dispatch a real DOM mousemove with no pressed button. Capture the actual
  // ship angular velocity synchronously, then confirm the camera turns in RAF.
  const impulse=async(target="canvas")=>child.evaluate(which=>{
    const {ship,camera}=window.BCMiniSimAPI.getRuntime();
    const before=ship.angularVelocity.clone(),q=camera.quaternion.toArray();
    const el=which==="canvas"?document.querySelector(".bcm-mini-sim-canvas"):document.body;
    el.dispatchEvent(new MouseEvent("mousemove",{bubbles:true,buttons:0,movementX:40,movementY:20}));
    return {delta:ship.angularVelocity.clone().sub(before).toArray(),q};
  },target);
  const first=await impulse();
  check("denied lock: button-free canvas movement steers both axes",Math.abs(first.delta[0])>.01&&Math.abs(first.delta[1])>.01,first);
  await child.waitForFunction(q=>{const c=window.BCMiniSimAPI.getRuntime().camera.quaternion;return Math.abs(c.x-q[0])+Math.abs(c.y-q[1])+Math.abs(c.z-q[2])>.001;},first.q,{timeout:15000});
  check("camera really turns",true);
  const outside=await impulse("body");check("outside canvas no steering",outside.delta.every(v=>v===0),outside);
  await child.evaluate(()=>window.dispatchEvent(new KeyboardEvent("keydown",{code:"Escape",bubbles:true})));
  const escaped=await impulse();check("Escape releases hover look",escaped.delta.every(v=>v===0),escaped);
  await frame.locator(".bcm-mini-sim-canvas").click({position:{x:200,y:160}});
  const rearmed=await impulse();check("canvas click rearms hover look",Math.abs(rearmed.delta[1])>.01,rearmed);
  await child.evaluate(()=>document.querySelector(".bcm-mini-sim-canvas").dispatchEvent(new MouseEvent("mousedown",{button:1,bubbles:true})));
  const middle=await impulse();check("middle button releases hover look",middle.delta.every(v=>v===0),middle);
  // Keep the key physically held across Escape. Only a new press may start thrust.
  const drift = await child.evaluate(async () => {
    const { ship } = window.BCMiniSimAPI.getRuntime();
    const origin = ship.position.clone();
    const down = (code, repeat = false) => window.dispatchEvent(new KeyboardEvent("keydown", {code,repeat,bubbles:true}));
    const up = code => window.dispatchEvent(new KeyboardEvent("keyup", {code,bubbles:true}));
    const frames = async () => {
      for (let i=0; i<8; i++) await new Promise(requestAnimationFrame);
    };
    down("KeyW");
    down("Escape"); up("Escape");
    down("KeyW",true);
    await frames();
    const afterRepeat = ship.position.clone();
    up("KeyW");
    down("KeyW");
    await frames();
    up("KeyW");
    return { repeat:origin.distanceTo(afterRepeat), fresh:afterRepeat.distanceTo(ship.position) };
  });
  check("Escape ignores repeated W until a fresh press",drift.repeat < .001 && drift.fresh > .01,drift);
  const errors=await child.evaluate(()=>window.__qaUnhandled);
  check("no unhandled pointer-lock rejection",errors.length===0,errors);
  check("no page errors",report.errors.length===0,report.errors);
  await page.screenshot({path:fileURLToPath(new URL("iframe.png",out))});
  report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
