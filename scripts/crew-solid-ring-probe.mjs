import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir,readFile} from "node:fs/promises";
import {qaBrowser} from "../tools/qa-browser.mjs";

const {chromium}=createRequire(new URL("../tools/minisim-qa/package.json",import.meta.url))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
url.searchParams.set("bcm_qa_ring_boss","1");
const out=".qa-artifacts/crew-solid-ring";
await mkdir(out,{recursive:true});
const roster=JSON.parse(await readFile("mini-sim/assets/crew-roster.json","utf8"));
const crew=[roster.find(p=>p.species==="Human"),roster.find(p=>p.species==="Profound Punaab")];
const browser=await chromium.launch(qaBrowser());
const page=await browser.newPage({viewport:{width:1120,height:680}});
page.setDefaultTimeout(80000);
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
page.on("console",m=>{if(m.text().includes("Ring Crew fallback"))console.log(m.text());if(m.type()==="error"&&/TypeError|ReferenceError|Shader Error/.test(m.text()))errors.push(m.text())});
await page.route("**/*",r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
const shot=name=>page.screenshot({path:out+"/"+name+".png"});
try{
  await page.goto(url.href,{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>!!window.BCMiniSimAPI?.getRuntime?.());
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.running);
  await page.evaluate(players=>{
    window.BCMMiniCrewSelection={...window.BCMMiniCrewSelection,players};
    window.BCMiniSimAPI.releaseFlightPointerLock();
    if(!window.BCMDeepSpaceWarpEnterAsteroid())throw Error("Asteroid entry");
  },crew);
  await page.waitForFunction(()=>!!window.BCMDeepSpaceWarpQAApproachRing());
  const skip=page.locator('#bcm-ring-transition button[aria-label="Start the Ring level"]');
  const multi=page.locator("#bcm-ring-platformer [data-ring-multi]");
  await skip.or(multi).first().waitFor({state:"visible"});
  if(await skip.isVisible())await skip.click();
  await multi.click();
  await page.waitForFunction(()=>window.__BCM_RING_BOSS_QA__?.splitSnapshot().players.length===2);
  console.log(await page.evaluate(()=>window.BCMMiniCrewSelection.players.slice(0,2).map(p=>window.BCMCrewCore.crewSolidSource(p))));
  await page.waitForFunction(()=> {
    const scene=window.BCMiniSimAPI.getRuntime().scene;
    return [1,2].every(i=>scene.getObjectByName("ring-crew-solid-"+i)?.visible);
  },null,{timeout:120000}).catch(()=>{});
  const inspect=()=>page.evaluate(()=>{
    const scene=window.BCMiniSimAPI.getRuntime().scene;
    return [1,2].map(i=>{
      const solid=scene.getObjectByName("ring-crew-solid-"+i);
      const sprite=scene.getObjectByName("ring-crew-sprite-"+i);
      return {visible:solid?.visible===true,flat:sprite?.visible,number:solid?.userData.card,
        knee:solid?.getObjectByName("shin_L")?.rotation.x,x:solid?.position.x,y:solid?.position.y,
        height:solid?.scale.y*1.8,parts:["torso","head","shin_L","shin_R","forearm_L","forearm_R"].filter(name=>solid?.getObjectByName(name)?.isMesh).length};
    });
  });

  const initial=await inspect();await shot("entry");console.log(initial,errors);
  assert.ok(initial.every(p=>p.visible&&!p.flat&&p.parts===6),"Both Ring pilots have visible 3D bodies without flat doubles");
  assert.deepEqual(initial.map(p=>p.number),crew.map(p=>p.image.match(/v1\/(\d+)/)[1]));
  assert.ok(initial[0].height>initial[1].height);
  await page.evaluate(()=>{
    const qa=window.__BCM_RING_BOSS_QA__;
    for(let i=0;i<20;i++){const c=qa.enterCell(i);if(c&&!c.astral&&qa.splitSnapshot().separateRooms)return;}
    throw Error("No separate normal gravity room");
  });
  await page.waitForFunction(()=>window.__BCM_RING_BOSS_QA__.splitSnapshot().split);
  // Observe actual draw submissions, not just the state after the two viewports have been restored.
  await page.evaluate(()=>{
    const scene=window.BCMiniSimAPI.getRuntime().scene;
    const seen=window.__ringDraws=[{},{}];
    const restore=[];
    for(const i of [1,2]){
      const body=scene.getObjectByName("ring-crew-solid-"+i);
      const gun=scene.getObjectByName("ring-held-weapon-"+i);
      for(const [kind,node] of [["body",body.getObjectByName("torso")],["gun",gun]]){
        const prior=node.onBeforeRender;
        node.onBeforeRender=function(renderer,scene,camera,...rest){
          const list=seen[i-1][kind]??=[];
          if(!list.includes(camera.uuid))list.push(camera.uuid);
          prior.call(this,renderer,scene,camera,...rest);
        };
        restore.push(()=>{node.onBeforeRender=prior;});
      }
    }
    window.__stopRingDraws=()=>restore.forEach(fn=>fn());
  });
  await page.waitForFunction(()=>window.__ringDraws.every(d=>d.body?.length&&d.gun?.length),null,{timeout:25000});
  await shot("split");
  const draws=await page.evaluate(()=>{window.__stopRingDraws();return window.__ringDraws;});
  assert.ok(await page.evaluate(()=>window.__BCM_RING_BOSS_QA__.splitSnapshot().separateRooms));
  for(const d of draws){
    assert.equal(d.body.length,1,"A pilot must not leak into the other room");
    assert.deepEqual(d.body,d.gun,"Weapon and body belong to the same camera");
  }
  assert.notEqual(draws[0].body[0],draws[1].body[0],"Separate rooms use distinct cameras");
  console.log("PASS separate room cameras, bodies and weapons");
  await page.keyboard.down("KeyQ");
  try{
    await page.waitForFunction(()=>{
      const scene=window.BCMiniSimAPI.getRuntime().scene;
      const m=scene.getObjectByName("ring-crew-solid-1"),gun=scene.getObjectByName("ring-held-weapon-1");
      if(!gun?.visible||Math.abs(gun.material.rotation)<.005)return false;
      return ["L","R"].some(side=>{
        const arm=m.getObjectByName("upper_arm_"+side),hand=m.getObjectByName("hand_"+side);
        const point=hand.getWorldPosition(gun.position.clone());
        return arm.rotation.x>-.999&&Math.hypot(point.x-gun.position.x,point.y-gun.position.y)<.001;
      });
    },null,{timeout:14000});
  }finally{await page.keyboard.up("KeyQ");}
  console.log("PASS recoiling gun stays at wrist");
  const start=(await inspect())[0];
  await page.keyboard.down("Space");
  try{
    await page.waitForFunction(y=>{
      const m=window.BCMiniSimAPI.getRuntime().scene.getObjectByName("ring-crew-solid-1");
      return m.position.y>y+.1&&m.getObjectByName("shin_L").rotation.x>.8;
    },start.y,{timeout:15000});
    await page.waitForFunction(y=>{
      const m=window.BCMiniSimAPI.getRuntime().scene.getObjectByName("ring-crew-solid-1");
      const knee=m.getObjectByName("shin_L").rotation.x;
      return m.position.y>y+.02&&knee>0&&knee<.7;
    },start.y,{timeout:15000});
  }finally{await page.keyboard.up("Space");}
  console.log("PASS jump and descent");
  await page.waitForTimeout(900);
  const beforeWalk=(await inspect())[0];
  await page.keyboard.down("KeyD");
  try{
    await page.waitForFunction(x=>{
      const m=window.BCMiniSimAPI.getRuntime().scene.getObjectByName("ring-crew-solid-1");
      return m.position.x>x+.05&&["L","R"].some(side=>Math.abs(m.getObjectByName("shin_"+side).rotation.x)>.01);
    },beforeWalk.x,{timeout:12000});
  }finally{await page.keyboard.up("KeyD");}
  await shot("walk");
  // Test hot-plug through the game loop and the real split-screen ammo HUD.
  await page.evaluate(()=>{
    const pads=[0,1].map(index=>({index,id:"QA pad "+index,connected:true,mapping:"standard",
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}));
    Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>window.__pads});
    window.__pads=[];
    window.__fire=(count,index)=>{
      window.__pads=pads.slice(0,count);
      pads[index].buttons[3]={pressed:true,value:1};
    };
    window.__ammo=()=>Array.from(document.querySelector("#bcm-ring-platformer [data-ring-ammo]").textContent
      .matchAll(/P[12] (?:AMMO )?(\d+)\//g),m=>Number(m[1]));
  });
  for(const [count,index,pilot] of [[1,0,1],[2,0,0],[2,1,1],[1,0,1]]){
    const before=await page.evaluate(([count,index])=>{
      const ammo=window.__ammo();
      window.__fire(count,index);
      return ammo;
    },[count,index]);
    assert.equal(before.length,2);
    await page.waitForFunction(before=>window.__ammo().some((n,i)=>n<before[i]),before,{timeout:12000});
    const after=await page.evaluate(async index=>{
      window.__pads[index].buttons[3]={pressed:false,value:0};
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      return window.__ammo();
    },index);
    console.log("pads",count,"Y",index,"ammo",before,after);
    assert.ok(after[pilot]<before[pilot]);
    assert.equal(after[1-pilot],before[1-pilot]);
    assert.deepEqual((await inspect()).map(p=>p.number),initial.map(p=>p.number));
    assert.ok(await page.evaluate(()=>window.__BCM_RING_BOSS_QA__.splitSnapshot().separateRooms));
  }
  await page.evaluate(()=>{delete navigator.getGamepads;});
  // Supply a known ledge contact to the real model independently of random room geometry.
  await page.evaluate(()=>{
    const core=window.BCMCrewCore;
    window.BCMCrewCore={...core,crewLedgeStep(a,...rest){
      if(a.bodyScale!==1)return core.crewLedgeStep(a,...rest);
      const d=core.crewBodyDimensions(a.bodyScale);
      const hang=window.__testLip={edgeX:a.x+d.hangOffset,top:2+d.hangDrop,dir:1};
      return {hang,x:a.x,y:2,vy:0,grounded:false};
    }};
  });
  await page.waitForFunction(()=>window.__testLip);
  const distances=await page.evaluate(()=>{
    const m=window.BCMiniSimAPI.getRuntime().scene.getObjectByName("ring-crew-solid-1");
    return ["L","R"].map(side=>{
      const wrist=m.getObjectByName("hand_"+side).getWorldPosition(m.position.clone());
      return Math.hypot(wrist.x-window.__testLip.edgeX,wrist.y-window.__testLip.top);
    });
  });
  console.log("Grip distances",distances);
  assert.ok(distances.every(d=>d<.03),"Both hands touch the supplied lip");
  assert.deepEqual(errors,[]);
  console.log("PASS two 3D pilots and moving knees");
} catch(error){console.error(errors);await shot("failure").catch(()=>{});throw error}
finally{await browser.close()}
