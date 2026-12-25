#!/usr/bin/env node
// IDEA-059a: sample actual rendered island materials at three times, with the same geometry.
import { qaBrowser } from "../tools/qa-browser.mjs";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const {chromium}=createRequire(resolve(root,"tools/minisim-qa/package.json"))("playwright");
const url=process.argv[process.argv.indexOf("--url")+1];
const out=resolve(root,".qa-artifacts/island-day-night");await mkdir(out,{recursive:true});
const browser=await chromium.launch({...qaBrowser()});
const page=await browser.newPage({viewport:{width:800,height:450}});
const report={errors:[],status:"FAIL"};page.on("pageerror",e=>report.errors.push(e.message));
try{
  const maps=new Set(), pads=new Set(), groundMaps=new Set(), planetProps=new Set();
  let deadTreeResponse=false;
  page.on("response",r=>{if(r.ok()&&new URL(r.url()).pathname.endsWith("/desert_pack01/dead_desert_tree.glb"))deadTreeResponse=true;});
  page.on("response",r=>{const p=new URL(r.url()).pathname;const m=p.match(/\/(planet_[^/]+\/[^/]+\.glb)$/);if(r.ok()&&m)planetProps.add(m[1]);});
  page.on("console",m=>{if(m.type()==="error"&&/Shader Error|VALIDATE_STATUS|FRAGMENT|VERTEX/.test(m.text()))report.errors.push(m.text());});
  page.on("response",r=>{const p=new URL(r.url()).pathname;if(r.ok()&&p.includes("/ground/"))groundMaps.add("ground/"+p.split("/ground/")[1]);});
  page.on("response",r=>{const p=new URL(r.url()).pathname;const m=p.match(/\/(sky|sky_night)\/[^/]+\.png$/);if(r.ok()&&m)maps.add(m[0].slice(1));});
  page.on("response",r=>{const p=new URL(r.url()).pathname;if(r.ok()&&p.includes("/landing_pad/"))pads.add("landing_pad/"+p.split("/landing_pad/")[1]);});
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
    const host=document.createElement("div");host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"fable",planetSeed:7,raceSeed:5,mode:"single"});
  });
  await page.locator("#fp-room-host button",{hasText:"Start"}).first().click({timeout:30000});
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.sim);
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.dayNightStats);
  await page.waitForFunction(()=>{const s=window.__BCM_ISLAND_QA__.dayNightStats();return s.dayMap&&s.nightMap&&s.landingPad&&s.groundMaps.length===4&&s.terrainShaderReady;},null,{timeout:20000});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.dayNightStats().planetProps.length===6,null,{timeout:45000});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.dayNightStats().fableDeadTree,null,{timeout:45000});
  assert.ok(deadTreeResponse);
  const sample=async(seconds)=>{await page.evaluate(t=>{window.__BCM_ISLAND_QA__.sim.daySeconds=t;},seconds);await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));return page.evaluate(()=>window.__BCM_ISLAND_QA__.dayNightStats());};
  // Fable has its own clock (IDEA-059b). Sample twilight just before the sun drops below the horizon.
  const period=840, phase=.06, noon=(1-phase)*period;
  report.noon=await sample(noon);
  await page.screenshot({path:resolve(out,"01-fable-noon.png")});
  report.dusk=await sample(noon+period/4-3);
  report.midnight=await sample(noon+period/2);
  await page.screenshot({path:resolve(out,"02-fable-midnight.png")});
  report.nextNoon=await sample(noon+period);
  assert.ok(report.noon.sun>report.dusk.sun&&report.dusk.sun>report.midnight.sun,"sun unchanged through cycle");
  assert.notEqual(report.noon.sky,report.midnight.sky);assert.notEqual(report.noon.fog,report.midnight.fog);
  assert.ok(Math.abs(report.nextNoon.sun-report.noon.sun)<.01);assert.ok(report.midnight.sun<report.noon.sun*.1);
  assert.ok(maps.has("sky/fable.png")&&maps.has("sky_night/fable.png"));
  assert.ok(pads.has("landing_pad/fable/landing_pad.glb"));
  assert.equal(report.noon.groundMaps.length,4);assert.ok(report.noon.terrainShaderReady);
  for(const t of report.noon.groundMaps){assert.ok(groundMaps.has(t.name));assert.ok(t.width<=256&&t.height<=256);}
  assert.equal(groundMaps.size,4);
  const props=report.noon.planetProps;
  assert.equal(props.filter(p=>p.kind==="scatter").length,4);assert.equal(props.filter(p=>p.kind==="landmark").length,2);
  for(const p of props){assert.ok(planetProps.has(p.file));assert.ok(p.file.startsWith("planet_fable/"));assert.ok(p.count>0);assert.ok(p.triangles<=(p.kind==="scatter"?4500:1500));}
  assert.equal(report.noon.landingPad,"landing_pad/fable/landing_pad.glb");
  assert.equal(report.noon.landingPadFallback,false);
  assert.equal(report.noon.landingPadAt[0],.4);assert.equal(report.noon.landingPadAt[2],38);
  for(const s of [report.noon,report.dusk,report.midnight,report.nextNoon]){
    assert.equal(s.dayMap,"sky/fable.png");assert.equal(s.nightMap,"sky_night/fable.png");
  }
  assert.ok(report.noon.dayVisible&&!report.noon.nightVisible);
  assert.ok(report.dusk.dayVisible&&report.dusk.nightVisible);
  assert.ok(!report.midnight.dayVisible&&report.midnight.nightVisible);
  assert.ok(report.nextNoon.dayVisible&&!report.nextNoon.nightVisible);
  assert.ok(report.dusk.dayOpacity>.4&&report.dusk.dayOpacity<.45);
  assert.ok(report.dusk.nightOpacity>.48&&report.dusk.nightOpacity<.52);
  const desertResponses=new Set(),jetjetResponses=new Set(),berthResponses=new Set();
  page.on("response",r=>{const m=decodeURI(new URL(r.url()).pathname).match(/\/(ships\/(?:xxsmall|xsmall|small)\/[^/]+\/[^/]+\.glb)$/);if(r.ok()&&m)berthResponses.add(m[1]);});
  page.on("response",r=>{const m=new URL(r.url()).pathname.match(/\/(ships\/xsmall\/jetjet\/jetjet_[^/]+\.glb)$/);if(r.ok()&&m)jetjetResponses.add(m[1]);});
  page.on("response",r=>{const p=new URL(r.url()).pathname;const m=p.match(/\/(desert_(?:settle|details)\/[^/]+\.glb|desert_oasis_pack\/desert_oasis_pack\/[^/]+\.glb)$/);if(r.ok()&&m)desertResponses.add(m[1]);});
  // A new page lifecycle exercises actual planet selection, not a mutated Fable.
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const s=document.createElement("script");s.type="module";s.src=cfg.bundleUrl;s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
    const host=document.createElement("div");host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"first",planetSeed:7,raceSeed:5,mode:"single"});
  });
  await page.locator("#fp-room-host button",{hasText:"Start"}).first().click({timeout:30000});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__?.dayNightStats?.().planetProps.filter(p=>p.file.startsWith("desert_settle/")).length===5,null,{timeout:45000});
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__?.dayNightStats?.().planetProps.filter(p=>p.file.startsWith("desert_oasis_pack/")).length===4,null,{timeout:45000});
  report.twinsun=await page.evaluate(()=>window.__BCM_ISLAND_QA__.dayNightStats());
  assert.equal(report.twinsun.fableDeadTree,false);
  const oasis=report.twinsun.planetProps.filter(p=>p.file.startsWith("desert_oasis_pack/"));
  assert.deepEqual(oasis.map(p=>p.file).sort(),["desert_oasis_pack/desert_oasis_pack/orchid_pink.glb","desert_oasis_pack/desert_oasis_pack/orchid_purple.glb","desert_oasis_pack/desert_oasis_pack/orchid_white.glb","desert_oasis_pack/desert_oasis_pack/rare_turquoise_bloom.glb"].sort());
  for(const p of oasis){assert.ok(desertResponses.has(p.file));assert.equal(p.count,1);assert.ok(p.triangles<=500);}
  const settlement=report.twinsun.planetProps.filter(p=>p.file.startsWith("desert_settle/"));
  assert.equal(settlement.length,5);
  const roles=["tall","rock","small","shrub"];
  // Seed 7 selects its authored wide cairn and green shrub variants.
  const variants=["desert_details/cactus_cluster_spires.glb","desert_details/cairn_wide.glb","desert_details/cactus_barrel_round.glb","desert_details/shrub_green.glb"];
  for(const [i,file] of variants.entries()){
    const v=report.twinsun.planetProps.find(p=>p.file===file);
    const main=report.twinsun.planetProps.find(p=>p.file==="planet_first/"+roles[i]+".glb");
    assert.ok(v&&main,"missing Twinsun variant "+file);
    assert.ok(desertResponses.has(file));assert.equal(v.count,1);
    assert.equal(v.kind,"scatter");assert.ok(v.triangles+main.triangles<=4500);
  }
  for(const p of settlement){assert.ok(desertResponses.has(p.file));assert.equal(p.kind,"landmark");assert.ok(p.triangles<=1500);}
  const berth=report.twinsun.berthVariants;
  assert.ok(berth.length>0,"no variant berth rendered");
  const expected={"busan-pulse":[{"file":"ships/xxsmall/busan_pulse/busan_pulse_graphite_folded.glb","flightFile":"ships/xxsmall/busan_pulse/busan_pulse_graphite_flight.glb"},{"file":"ships/xxsmall/busan_pulse/busan_pulse_silver_folded.glb","flightFile":"ships/xxsmall/busan_pulse/busan_pulse_silver_flight.glb"}],"ruch":[{"file":"ships/xxsmall/ruch/ruch_white_off.glb","flightFile":"ships/xxsmall/ruch/ruch_white_flight.glb"}],"opal":[{"file":"ships/xxsmall/opal_jet/opal_jet_white_off.glb","flightFile":"ships/xxsmall/opal_jet/opal_jet_white_flight.glb"},{"file":"ships/xxsmall/opal_jet/opal_jet_yellow_off.glb","flightFile":"ships/xxsmall/opal_jet/opal_jet_yellow_flight.glb"}],"solos":[{"file":"ships/xxsmall/solos/solos_red_off.glb","flightFile":"ships/xxsmall/solos/solos_red_flight.glb"},{"file":"ships/xxsmall/solos/solos_silver_off.glb","flightFile":"ships/xxsmall/solos/solos_silver_flight.glb"}],"niruch":[{"file":"ships/xsmall/niruch/niruch_gold_off.glb","flightFile":"ships/xsmall/niruch/niruch_gold_flight.glb"},{"file":"ships/xsmall/niruch/niruch_silver_off.glb","flightFile":"ships/xsmall/niruch/niruch_silver_flight.glb"}]};
  Object.assign(expected,{
    "lowbie": [
      {
        "file": "ships/xsmall/Fimbul Lowbie/hovercar_red_off.glb",
        "flightFile": "ships/xsmall/Fimbul Lowbie/hovercar_red_orange.glb"
      }
    ],
    "pearce-x5": [
      {
        "file": "ships/xsmall/pearce_x5/x5_white_compact_off.glb",
        "flightFile": "ships/xsmall/pearce_x5/x5_white_compact_flight.glb"
      }
    ],
    "scud": [
      {
        "file": "ships/xsmall/scud/scud_teal_off.glb",
        "flightFile": "ships/xsmall/scud/scud_teal_flight.glb"
      }
    ],
    "shipit": [
      {
        "file": "ships/small/calico_shipit/shipit_white_off.glb",
        "flightFile": "ships/small/calico_shipit/shipit_white_flight.glb"
      }
    ],
    "earp": [
      {
        "file": "ships/small/earp/earp_white_off.glb",
        "flightFile": "ships/small/earp/earp_white_flight.glb"
      }
    ],
    "imp-tip": [
      {
        "file": "ships/small/imp_tip_wings/imp_white_mech.glb",
        "flightFile": "ships/small/imp_tip_wings/imp_white_flight.glb"
      }
    ]
  });
  for(const v of berth){
    assert.ok(expected[v.id]?.some(p=>p.file===v.parkedFile&&p.flightFile===v.flightFile),"unexpected Twinsun ship pair "+v.id);
    assert.ok(berthResponses.has(v.parkedFile));
  }
  const daylight=[];
  for(const t of [0,180,360,540,720,1440]){
    const s=await sample(t);
    assert.ok(s.dayVisible&&!s.nightVisible,"Twinsun enters night at "+t);
    assert.equal(s.nightOpacity,0);
    assert.equal(s.dayOpacity,.85);
    assert.equal(s.sun,report.twinsun.sun);
    daylight.push({seconds:s.seconds,sun:s.sun,nightOpacity:s.nightOpacity});
  }
  report.twinsunDaylight=daylight;
  const showroom=report.twinsun.showcaseJetjet;
  assert.ok(showroom);
  assert.equal(showroom.parkedFile,"ships/xsmall/jetjet/jetjet_blue_parked.glb");
  assert.ok(jetjetResponses.has(showroom.parkedFile));
  assert.equal(showroom.flightFile,"ships/xsmall/jetjet/jetjet_blue_flight.glb");
  assert.equal(await page.evaluate(({x,y,z})=>{const sim=window.__BCM_ISLAND_QA__.sim;sim.x=x;sim.y=y+.6;sim.z=z;return sim.board();},showroom),true);
  await page.waitForFunction(()=>window.__BCM_ISLAND_QA__.dayNightStats().showcaseJetjet?.flightReady,null,{timeout:20000});
  assert.ok(jetjetResponses.has(showroom.flightFile));
  report.showcase=await page.evaluate(()=>window.__BCM_ISLAND_QA__.dayNightStats().showcaseJetjet);
  // Fresh Pearce scene verifies actual sprite and directional light, not just the math.
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>!!window.BCMFirstPlanetConfig);
  await page.evaluate(async()=>{
    const cfg=window.BCMFirstPlanetConfig;const link=document.createElement("link");link.rel="stylesheet";link.href=cfg.styleUrl;document.head.appendChild(link);
    await new Promise((ok,bad)=>{const script=document.createElement("script");script.type="module";script.src=cfg.bundleUrl;script.onload=ok;script.onerror=bad;document.head.appendChild(script)});
    const host=document.createElement("div");host.id="fp-room-host";host.style.cssText="position:fixed;inset:0;z-index:99999;background:#000";document.body.appendChild(host);
    await window.BCMFirstPlanet.mount(host,{planet:"pearce",planetSeed:7,raceSeed:5,mode:"single"});
  });
  await page.locator("#fp-room-host button",{hasText:"Start"}).first().click({timeout:30000});
  await page.waitForFunction(()=>!!window.__BCM_ISLAND_QA__?.dayNightStats?.().solar,null,{timeout:30000});
  report.pearce={noon:await sample(0),afternoon:await sample(90),midnight:await sample(360),morning:await sample(630)};
  for(const state of Object.values(report.pearce)){
    assert.deepEqual(state.solar.disk,state.solar.light);
    assert.ok(Math.abs(Math.hypot(...state.solar.disk)-100)<.001);
  }
  assert.ok(report.pearce.noon.solar.visible&&report.pearce.noon.solar.up>.99);
  assert.ok(report.pearce.afternoon.solar.east<-.6&&report.pearce.afternoon.solar.visible);
  assert.ok(report.pearce.morning.solar.east>.6&&report.pearce.morning.solar.visible);
  assert.ok(!report.pearce.midnight.solar.visible&&report.pearce.midnight.sun===0);
  assert.deepEqual(report.errors,[]);report.status="PASS";
}catch(e){report.failure=String(e.stack||e);}
finally{await browser.close();await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;}
