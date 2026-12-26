#!/usr/bin/env node
import { openWarpList } from "./warp-list-open.mjs";
import { qaBrowser } from "../tools/qa-browser.mjs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { createRequire } from "node:module";

const HANDLE_FILES={
 "bcm-mini-sim-js":"mini-sim/assets/js/mini-sim.js",
 "bcm-deep-space-warp-js":"mini-sim/assets/js/deep-space-warp.js",
 "bcm-warp-bridge-js":"mini-sim/assets/js/warp-bridge.js",
 "bcm-asteroid-maze-location-js":"mini-sim/assets/js/asteroid-maze-location.js",
 "bcm-crew-wallet-js":"mini-sim/assets/js/crew-wallet.js",
 "bcm-tower-js":"mini-sim/tower/assets/js/tower.js",
 "bcm-mini-sim-css":"mini-sim/assets/css/mini-sim.css",
 "bcm-tower-css":"mini-sim/tower/assets/css/tower.css"
};
function wordpressHandleMap(html,pageUrl){
 const map=new Map();
 for(const tag of html.match(/<(?:script|link)\b[^>]*>/gi)||[]){
  const id=(tag.match(/\bid=["']([^"']+)["']/i)||[])[1];
  const file=HANDLE_FILES[id];
  if(!file)continue;
  const ref=(tag.match(/\b(?:src|href)=["']([^"']+)["']/i)||[])[1];
  if(!ref)continue;
  try{map.set(new URL(ref.replace(/&amp;/g,"&"),pageUrl).href.split("#")[0],file);}catch(e){}
 }
 return map;
}
const root=process.cwd(),argv=process.argv.slice(2);
const requireQa=createRequire(resolve(root,"tools/minisim-qa/package.json"));
let chromium;
try { ({chromium}=requireQa("playwright")); }
catch(e) { console.error("Playwright is not installed in tools/minisim-qa. Run: cd tools/minisim-qa && npm install && npx playwright install chromium"); process.exit(2); }
const arg=k=>{const i=argv.indexOf(k);return i>=0?argv[i+1]:"";};
const url=arg("--url")||process.env.MINISIM_URL||"",full=argv.includes("--full-media"),headed=argv.includes("--headed");
const standalone=process.env.MINISIM_QA_TARGET_KIND==="standalone-repository-build";
const out=resolve(root,".qa-artifacts");
const report={targetUrl:url,mode:full?"full-media":"light-media",startedAt:new Date().toISOString(),overrides:[],pluginAssetRequests:[],blockedVideos:[],httpErrors:[],consoleErrors:[],pageErrors:[],failedRequests:[],checks:[],screenshots:[]};
const check=(ok,message)=>{report.checks.push({ok:!!ok,message});if(!ok)throw Error(message);};
const shot=async(page,name)=>{await page.screenshot({path:resolve(out,name),fullPage:false});report.screenshots.push(".qa-artifacts/"+name);};
const mime=p=>({".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".gif":"image/gif",".mp4":"video/mp4",".webm":"video/webm",".mp3":"audio/mpeg",".wav":"audio/wav",".m4a":"audio/mp4",".ogg":"audio/ogg",".glb":"model/gltf-binary"}[extname(p).toLowerCase()]||"application/octet-stream");
const isVideo=p=>/\.(mp4|webm|mov|m4v)(?:$|\?)/i.test(p);
if(!url){console.error('Usage: npm run qa:minisim -- --url "http://localhost/mini-sim-page/" [--headed] [--full-media]');process.exit(2);}
await mkdir(out,{recursive:true});
let handleMap=new Map();
try{
 const pre=await fetch(url,{redirect:"follow",signal:AbortSignal.timeout(60000)});
 report.preflightStatus=pre.status;
 if(pre.ok)handleMap=wordpressHandleMap(await pre.text(),pre.url||url);
}catch(e){report.preflightError=String(e&&e.message?e.message:e);}
report.handleAliases=[...handleMap.entries()].map(([requested,file])=>({requested,file}));
let browser,page;
try{
 // BCM_QA_BROWSER_CHANNEL=brave uses the installed Brave when Playwright's Chromium cannot be downloaded (local Windows).
 browser=await chromium.launch({headless:!headed,...qaBrowser()});
 const context=await browser.newContext({viewport:{width:1440,height:900},ignoreHTTPSErrors:true});
 await context.addInitScript(()=>{
   window.__BCM_QA_MEDIA=new Set();window.__BCM_QA_MEDIA_EVENTS=[];
   const create=Document.prototype.createElement;
   Document.prototype.createElement=function(name,options){const node=create.call(this,name,options);if(["audio","video"].includes(String(name).toLowerCase()))window.__BCM_QA_MEDIA.add(node);return node;};
   const play=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(){window.__BCM_QA_MEDIA.add(this);window.__BCM_QA_MEDIA_EVENTS.push({action:"play",tag:this.tagName,src:this.currentSrc||this.src||"",at:performance.now()});return play.apply(this,arguments);};
   const pause=HTMLMediaElement.prototype.pause;
   HTMLMediaElement.prototype.pause=function(){window.__BCM_QA_MEDIA.add(this);window.__BCM_QA_MEDIA_EVENTS.push({action:"pause",tag:this.tagName,src:this.currentSrc||this.src||"",at:performance.now()});return pause.apply(this,arguments);};
 });
 page=await context.newPage();
 page.setDefaultTimeout(20000);
 page.setDefaultNavigationTimeout(60000);
 page.on("request",r=>{if(r.url().includes("/wp-content/plugins/mini-sim/"))report.pluginAssetRequests.push(r.url());});
 page.on("console",m=>{if(m.type()==="error")report.consoleErrors.push(m.text());});
 page.on("pageerror",e=>report.pageErrors.push(String(e&&e.stack?e.stack:e)));
 page.on("response",r=>{if(r.status()>=400)report.httpErrors.push({url:r.url(),status:r.status()});});
 page.on("requestfailed",r=>{const e=r.failure()?.errorText||"";if(e.includes("ERR_ABORTED")||(!full&&isVideo(r.url())))return;report.failedRequests.push({url:r.url(),error:e});});
 await page.route("**/*",async route=>{
   const req=route.request().url();let path;
   const fulfillLocal=async(file)=>{
     const local=resolve(root,file);
     const info=await stat(local);
     if(!info.isFile())return false;
     const body=await readFile(local);
     report.overrides.push({requested:req,file,bytes:info.size});
     await route.fulfill({status:200,contentType:mime(local),body,headers:{"cache-control":"no-store"}});
     return true;
   };
   const alias=handleMap.get(req.split("#")[0]);
   if(alias){try{if(await fulfillLocal(alias))return;}catch(e){}}
   try{path=decodeURIComponent(new URL(req).pathname);}catch(e){return route.continue();}
   if(!full&&isVideo(path)){report.blockedVideos.push(req);return route.abort("blockedbyclient");}
   const marker="/wp-content/plugins/mini-sim/",i=path.indexOf(marker);
   if(i>=0){
     const rel=path.slice(i+marker.length).replace(/^\/+/,""),base=resolve(root,"mini-sim"),local=resolve(base,rel);
     if(local.startsWith(base+sep)){
       try{if(await fulfillLocal(local.slice(root.length+1).split(sep).join("/")))return;}catch(e){}
     }
   }
   return route.continue();
 });
 const response=await page.goto(url,{waitUntil:"domcontentloaded",timeout:60000});
 report.httpStatus=response?response.status():null;
 await page.locator(".bcm-mini-sim").first().waitFor({state:"attached",timeout:30000});
 await page.locator(".bcm-mini-sim-canvas").first().waitFor({state:"visible",timeout:30000});
 await page.waitForTimeout(900);await shot(page,"01-menu.png");
 const marqueeInfo = await page.evaluate(() => {
   const rail = document.querySelector(".bcm-mini-sim-attract-marquee");
   const track = rail?.querySelector(".bcm-mini-sim-attract-track");
   const motion = track ? getComputedStyle(track) : null;
   return {
     visible: !!rail && rail.getBoundingClientRect().width > 0,
     text: rail?.getAttribute("aria-label") || "",
     animationName: motion?.animationName || "",
     animationDuration: motion?.animationDuration || ""
   };
 });
 report.attractMode = marqueeInfo;
 check(marqueeInfo.visible && /INSPIRED BY STAR ATLAS/i.test(marqueeInfo.text) && /POWERED FOR ALL CREATURES/i.test(marqueeInfo.text),
   "DOS attract ticker is visible and carries the BCM4SA slogan");
 check(marqueeInfo.animationName === "bcm4sa-marquee-scroll" && marqueeInfo.animationDuration !== "0s",
   "DOS attract ticker runs a CSS marquee animation");
 check(!!response&&response.status()<400,standalone?"Standalone QA fixture responds successfully":"WordPress page responds successfully");
 check(await page.locator(".bcm-mini-sim").count()>0,standalone?"Mini-Sim fixture root is present":"Mini-Sim shortcode is present");
 check(report.overrides.some(item=>item.file==="mini-sim/assets/js/mini-sim.js"),"Main Mini-Sim JavaScript is served from this GitHub commit");
 check(report.overrides.some(item=>item.file==="mini-sim/assets/js/deep-space-warp.js"),"Warp JavaScript is served from this GitHub commit");
 check(report.overrides.some(item=>item.file==="mini-sim/assets/js/warp-bridge.js"),"Warp bridge is served from this GitHub commit");
 check(report.overrides.some(item=>item.file==="mini-sim/assets/js/asteroid-maze-location.js"),"Asteroid maze location is served from this GitHub commit");
 check(report.overrides.some(item=>item.file==="mini-sim/assets/css/mini-sim.css"),"Mini-Sim CSS is served from this GitHub commit");
 const modeMenu=page.locator(".bcm-mini-sim-mode-menu").first();
 if(standalone){
   const solo=modeMenu.locator(".bcm-mini-sim-start");
   const networkOption=modeMenu.locator(".bcm-mini-sim-network-option");
   const network=networkOption.locator("summary");
   const networkStatus=modeMenu.locator(".bcm-mini-sim-network-status");
   const languageRu=page.locator('[data-language-option="ru"]');
   const languageEn=page.locator('[data-language-option="en"]');
   const baselineLanguage=(await languageEn.getAttribute("aria-pressed"))==="true"?languageEn:languageRu;

   await languageRu.click();
   check(await solo.isVisible() && await network.isVisible() &&
     (await solo.textContent())==="ОДИНОЧНАЯ ИГРА" && (await network.textContent())==="СЕТЕВАЯ ИГРА",
   "Startup menu offers solo and network modes in Russian");
   check(await networkStatus.isHidden() && (await networkOption.getAttribute("open"))===null,
     "Network status starts collapsed");
   await network.press("Enter");
   check(await networkStatus.isVisible() && (await networkOption.getAttribute("open"))!==null &&
     /нужен сервер/i.test(await networkStatus.textContent()) &&
     await page.locator(".bcm-mini-sim-crew-preflight").first().isHidden(),
   "Keyboard activation opens network status without opening Crew preflight");
   await languageEn.click();
   check((await solo.textContent())==="SINGLE PLAYER" && (await network.textContent())==="ONLINE CO-OP" &&
     /server is required/i.test(await networkStatus.textContent()),
   "English selection updates both mode labels and the visible network status");
   await network.click();
   check(await networkStatus.isHidden() && (await networkOption.getAttribute("open"))===null,
     "Network button collapses its status");
   await baselineLanguage.click();
 }
 await page.locator(".bcm-mini-sim-start").first().click({timeout:12000});
 await page.locator(".bcm-mini-sim-crew-preflight:not([hidden])").first().waitFor({state:"visible",timeout:12000});
 if(standalone) check(await modeMenu.isHidden(),"Solo selection hides the startup menu and opens Crew preflight");
 const productCopy = (await page.locator("[data-product-note]").first().textContent()) || "";
 const preflightMotion = await page.locator(".bcm-mini-sim-crew-preflight-card").evaluate((element) => getComputedStyle(element).animationName);
 report.productCopy = productCopy;
 report.preflightAnimation = preflightMotion;
 check(/BCM4SA/.test(productCopy) && /public|публичн/i.test(productCopy) && /signature|подпис/i.test(productCopy),
   "Crew preflight explains the public-address read-only scanner");
 check(preflightMotion === "bcm4sa-preflight-enter",
   "Crew preflight card uses its terminal entrance animation");
 await shot(page,"02-crew-preflight.png");
 const start=page.locator("[data-crew-start]").first();await start.waitFor({state:"visible",timeout:10000});await start.click({timeout:12000});
 try{await page.waitForFunction(()=>{const r=document.querySelector(".bcm-mini-sim");return !!r&&r.classList.contains("game-active")&&!!window.BCMiniSimAPI;},null,{timeout:30000});}
 catch(e){const status=await page.locator(".bcm-mini-sim-crew-preflight-status").first().textContent().catch(()=>"");throw Error("Crew preflight did not start: "+(status||e.message));}
 check(true,"flight starts from Crew preflight");
 const before=await page.evaluate(()=>{const p=window.BCMiniSimAPI?.getRuntime?.()?.ship?.position;return p?[p.x,p.y,p.z]:null;});
 await page.keyboard.press("V");await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({state:"visible",timeout:10000});await page.waitForTimeout(250);await shot(page,"03-warp-map.png");
 const current=await page.locator("[data-warp-current]").first().textContent();
 check(/ONI CSS|NEUNO|-40|TEST/i.test(current||""),"WARP map shows its current start point");
 const activeAudio=async()=>page.evaluate(()=>{const all=new Set([...(window.__BCM_QA_MEDIA||[]),...document.querySelectorAll("audio")]);return [...all].filter(a=>a&&a.tagName==="AUDIO"&&!a.paused&&!a.ended&&!a.muted&&a.volume>0).map(a=>({src:a.currentSrc||a.src||"",time:a.currentTime}));});
 const mapAudio=await activeAudio();report.audioOnMap=mapAudio;
 check(mapAudio.length===1&&/warp\.mp3/i.test(mapAudio[0].src),"Warp OST is audible already on the map");
 const mapTrackTime=mapAudio[0]?.time||0;
 await openWarpList(page);
 const neighbor=page.locator('[data-warp-grid] .bcm-warp-grid-cell.is-connected').first();
 await neighbor.waitFor({state:"visible",timeout:15000});
 const selectedSectorId=await neighbor.getAttribute("data-sector-id");
 // CI-5: where the press and the click landed, if the selection does not take.
 await page.evaluate(()=>{window.__qaWarpPress=[];for(const type of ["pointerdown","pointerup","click"])document.addEventListener(type,e=>{
   const cell=[...document.querySelectorAll("[data-warp-grid] [data-sector-id]")][0]?.getBoundingClientRect();
   window.__qaWarpPress.push({type,x:e.clientX,y:e.clientY,target:e.target?.dataset?.sectorId||e.target?.className||e.target?.tagName,cellTop:cell?.top});},true);});
 await neighbor.click();
 const routeAfterSelection=await page.evaluate(()=>window.BCMDeepSpaceWarpGetRouteState?.()||null);
 report.warpRouteAfterSelection=routeAfterSelection;
 if(routeAfterSelection?.destination?.id!==selectedSectorId) console.error("[warp selection] "+JSON.stringify({selectedSectorId,route:routeAfterSelection,
   page:await page.evaluate(()=>({line:document.querySelector("[data-warp-selected]")?.textContent,mapHidden:document.querySelector(".bcm-warp-overlay")?.hidden,
     selected:[...document.querySelectorAll("[data-warp-grid] .is-selected")].map(e=>e.dataset.sectorId),focus:document.activeElement?.className,press:window.__qaWarpPress}))}));
 check(!!selectedSectorId&&routeAfterSelection?.destination?.id===selectedSectorId,
   "confirmed sector selection writes destination to Warp bridge");
 check(routeAfterSelection?.currentLocation==null,
   "selecting a sector does not mark it as an arrived location");
 await page.locator("[data-warp-start]").click();await page.locator('[data-warp-view="tube"]:not([hidden])').waitFor({state:"visible",timeout:8000});await page.waitForTimeout(700);await shot(page,"04-tube.png");
 check(true,"choosing a neighbour opens Tube");
 const during=await activeAudio();report.audioDuringTube=during;
 check(during.length===1&&/warp\.mp3/i.test(during[0].src),"Warp OST remains the only audible track in Tube");
 check(during[0].time>mapTrackTime,"Warp OST continues forward instead of resetting when Tube begins");
 await page.locator("[data-tube-abort]").waitFor({state:"visible",timeout:55000});
  check(true,"Tube reaches its result screen and exposes the explicit cancel action");
  // After a clean tube the game enters the sector by itself 0.7 s later, so the mouse presses cancel at once; a
  // screenshot first lost that race (CI on d6649209). After a disturbed tube the result waits for the pilot.
  const cleanTube=await page.evaluate(()=>{const b=document.querySelector("[data-tube-abort]").getBoundingClientRect();
    return document.querySelector("[data-tube-retry]").hidden?{x:b.x+b.width/2,y:b.y+b.height/2}:null;});
  report.tubeResult=cleanTube?"clean":"disturbed";
  if(cleanTube) await page.mouse.click(cleanTube.x,cleanTube.y);
  else {
    await shot(page,"04b-tube-result.png");
    await page.locator("[data-tube-abort]").click();
  }
  await page.waitForFunction(()=>!!document.querySelector(".bcm-warp-overlay[hidden]"),null,{timeout:8000});await page.waitForTimeout(350);
 const after=await page.evaluate(()=>{const p=window.BCMiniSimAPI?.getRuntime?.()?.ship?.position,all=new Set([...(window.__BCM_QA_MEDIA||[]),...document.querySelectorAll("audio")]);return{position:p?[p.x,p.y,p.z]:null,audio:[...all].filter(a=>a&&a.tagName==="AUDIO"&&!a.paused&&!a.ended&&!a.muted&&a.volume>0).map(a=>a.currentSrc||a.src||"")};});
 report.afterCancel=after;await shot(page,"05-after-cancel.png");
 check(!!before&&!!after.position&&after.position.every((v,i)=>Math.abs(v-before[i])<1),"cancel restores the ship position");
 check(after.audio.length===1&&!/warp\\.mp3/i.test(after.audio[0]),"cancel stops Warp OST and restores the normal flight OST");
 const routeAfterCancel=await page.evaluate(()=>window.BCMDeepSpaceWarpGetRouteState?.()||null);
 report.warpRouteAfterCancel=routeAfterCancel;
 check(routeAfterCancel?.destination==null&&routeAfterCancel?.currentLocation==null,
   "cancelling an unarrived Tube clears the pending destination without inventing a location");
 const asteroidEntered=await page.evaluate(()=>typeof window.BCMDeepSpaceWarpEnterAsteroid==="function"&&window.BCMDeepSpaceWarpEnterAsteroid()===true);
 check(asteroidEntered,"asteroid test entry uses the existing Mini-Sim runtime");
 const asteroidArrival=await page.evaluate(()=>({
   route:window.BCMDeepSpaceWarpGetRouteState?.()||null,
   place:window.BCMiniSimAPI?.getPlace?.()||null
 }));
 report.asteroidArrivalBridge=asteroidArrival;
 check(asteroidArrival.route?.currentLocation?.id==="asteroid"&&asteroidArrival.place?.id==="asteroid",
   "asteroid entry commits currentLocation through the existing BCMMiniSimAPI place contract");
 check(asteroidArrival.route?.currentLocation?.galaxyNode?.id==="asteroid-complex",
   "local asteroid location retains its separate two-dimensional sector anchor");
 await page.waitForFunction(()=>{
   const scene=window.BCMiniSimAPI?.getRuntime?.()?.scene;
   const decorations=scene?.getObjectByName("asteroid-wall-crystal-decorations");
   return !!decorations&&decorations.children.length>0;
 },null,{timeout:20000});
 const wallCrystalState=await page.evaluate(()=>{
   const scene=window.BCMiniSimAPI?.getRuntime?.()?.scene;
   const group=scene?.getObjectByName("asteroid-wall-crystal-decorations");
   const models=group?.children||[];
   let meshes=0,triangles=0;
   const parts=[];
   const colors=[];
   models.forEach(model=>{
     if(model.userData?.bcmWallColor)colors.push(model.userData.bcmWallColor);
     model.children.forEach(child=>{
       if(child.userData?.bcmDepositPart)parts.push(child.userData.bcmDepositPart);
     });
     model.traverse(node=>{
       if(!node?.isMesh||!node.geometry)return;
       meshes++;
       const index=node.geometry.index;
       const position=node.geometry.getAttribute("position");
       triangles+=index?index.count/3:(position?position.count/3:0);
     });
   });
   const runtime=window.BCMiniSimAPI?.getRuntime?.();
   const THREE=runtime?.THREE;
   const shipPosition=runtime?.ship?.position;
   const placements=models.map(model=>{
     const p=new THREE.Vector3();
     model.getWorldPosition(p);
     return {
       name:model.name,
       routeIndex:Number(model.userData?.bcmWallRouteIndex)||0,
       cell:model.userData?.bcmWallCell||null,
       position:{x:+p.x.toFixed(2),y:+p.y.toFixed(2),z:+p.z.toFixed(2)},
       scale:Number(model.userData?.bcmWallScale)||0,
       distanceToShip:shipPosition?+shipPosition.distanceTo(p).toFixed(2):null
     };
   });
   return {modelCount:models.length,meshCount:meshes,triangles,parts,colors,placements};
 });
 report.asteroidWallCrystals=wallCrystalState;
 check(wallCrystalState.modelCount>=10&&wallCrystalState.modelCount<=12&&wallCrystalState.meshCount>0&&wallCrystalState.triangles>0,"ten to twelve GLB mineral deposits load on asteroid wall panels");
 check(wallCrystalState.parts.length===wallCrystalState.modelCount*4&&["rock","crystal-main","crystal-side","crystal-small"].every(part=>wallCrystalState.parts.includes(part)),"each deposit keeps the rock and three crystals as separate child parts");
 check(new Set(wallCrystalState.colors).size===4,"all four authored crystal colours appear in the expanded deposit set");
 check(wallCrystalState.placements.length===wallCrystalState.modelCount&&wallCrystalState.placements.every(item=>item.scale>=0.60&&item.scale<=0.67),"every crystal deposit uses the larger readable planetary-mineral scale");
 await shot(page,"06-asteroid-ship-view.png");
 const crystalPreview=await page.evaluate(async()=>{
   const runtime=window.BCMiniSimAPI?.getRuntime?.();
   const scene=runtime?.scene,THREE=runtime?.THREE,renderer=runtime?.renderer;
   const group=scene?.getObjectByName("asteroid-wall-crystal-decorations");
   const model=group?.children?.[0];
   if(!runtime||!scene||!THREE||!renderer||!model)return null;

   // Stop the QA fixture's next frame after it has finished drawing the ship view.
   // Then render this same live scene once from a close inspection camera. This
   // changes neither ship position nor any maze/gameplay state.
   const schedule=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=()=>0;
   await new Promise(resolve=>schedule(()=>resolve()));

   const position=model.getWorldPosition(new THREE.Vector3());
   const quaternion=model.getWorldQuaternion(new THREE.Quaternion());
   const outward=new THREE.Vector3(0,0,1).applyQuaternion(quaternion).normalize();
   const tangent=new THREE.Vector3(1,0,0).applyQuaternion(quaternion).normalize();
   const canvas=renderer.domElement;
   const preview=new THREE.PerspectiveCamera(52,Math.max(1,canvas.clientWidth)/Math.max(1,canvas.clientHeight),0.05,400);
   preview.position.copy(position)
     .addScaledVector(outward,2.0)
     .addScaledVector(tangent,1.1)
     .add(new THREE.Vector3(0,0.55,0));
   preview.lookAt(position.clone().addScaledVector(outward,0.18).add(new THREE.Vector3(0,0.2,0)));
   preview.updateProjectionMatrix();
   renderer.render(scene,preview);
   return {
     color:model.userData?.bcmWallColor||"",
     axis:{x:+outward.x.toFixed(3),y:+outward.y.toFixed(3),z:+outward.z.toFixed(3)},
     wallPosition:{x:+position.x.toFixed(2),y:+position.y.toFixed(2),z:+position.z.toFixed(2)}
   };
 });
 report.asteroidWallCrystalPreview=crystalPreview;
 check(!!crystalPreview,"close-up inspection camera can render a mounted crystal without moving the ship");
 await shot(page,"07-asteroid-wall-crystal-closeup.png");
 await page.evaluate(()=>window.BCMDeepSpaceWarpToggle?.());
 await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({state:"visible",timeout:8000});
 const routeAfterMapReturn=await page.evaluate(()=>({
   route:window.BCMDeepSpaceWarpGetRouteState?.()||null,
   place:window.BCMiniSimAPI?.getPlace?.()||null
 }));
 report.warpRouteAfterMapReturn=routeAfterMapReturn;
 check(routeAfterMapReturn.route?.destination==null&&
   routeAfterMapReturn.route?.currentLocation?.id==="asteroid"&&
   routeAfterMapReturn.place?.id==="asteroid",
   "returning to the Warp map clears the next destination but preserves the current asteroid location");
 // Isolated scene adapter smoke with real r128 and repository models.
 const warpSectorSmoke = await page.evaluate(async () => {
   const THREE = window.BCMiniSimAPI?.getRuntime?.()?.THREE;
   const Scene = window.BCMWarpSectorScene;
   const Core = window.BCMWarpSectorCore;
   if (!THREE || !Scene || !Core) throw new Error("Warp grid runtime is unavailable");
   const scene = new THREE.Scene();
   const camera = new THREE.PerspectiveCamera(70, 1, 0.08, Core.DEFAULT_CAMERA_FAR);
   camera.position.set(1000, 1000, 1000);
   const ship = { position: camera.position.clone(), velocity: new THREE.Vector3(), maxSpeed: 18 };
   const manager = Scene.create({
     THREE, scene,
     assetBase: window.BCMMiniSimConfig?.warpSectorAssetBase || "",
     gltfLoaderUrl: window.BCMMiniSimConfig?.gltfLoaderUrl || ""
   });
   try {
     const frame = { active: true, paused: true, ship, camera, sectorId: "-40,30", sectorX: -40, sectorY: 30 };
     const deadline = Date.now() + 30000;
     let snapshot;
     do {
       manager.tick(frame);
       snapshot = manager.snapshot();
       if (snapshot.lastError) throw new Error(snapshot.lastError);
       if (Date.now() >= deadline) throw new Error("Timed out loading Warp rock models");
       if (!snapshot.ready) await new Promise((resolve) => setTimeout(resolve, 60));
     } while (!snapshot.ready);
     const templates = manager.getTemplates();
     const rootGroup = scene.getObjectByName("bcm-warp-sector-window");
     const meshes = rootGroup.children.filter((node) => node.isInstancedMesh);
     const expected = window.BCMSectorKinds.KINDS["test-asteroid"].warpRocks;
     const instanceCount = meshes.reduce((sum, mesh) => sum + mesh.count, 0);
     return {
       ok: templates.length === expected.models.length && meshes.length === 2 * templates.length &&
         new Set(meshes.map((mesh) => mesh.userData.sharedTemplate)).size === expected.models.length &&
         templates.every((template) => template.collisionSpheres.length > 0) &&
         snapshot.cells.every((cell) => cell.instanceCount === expected.count) &&
         instanceCount === snapshot.instanceCount && instanceCount > 0 && instanceCount <= Core.ROCK_BUDGET &&
         snapshot.fieldTriangles > 0 && snapshot.fieldTriangles <= 120000,
       templateCount: templates.length,
       loadedCells: snapshot.loadedCells,
       pendingCells: snapshot.pendingCells,
       instanceCount,
       instancedMeshCount: meshes.length
     };
   } finally {
     manager.destroy();
   }
 });
 report.warpSectorSmoke = warpSectorSmoke;
 check(warpSectorSmoke.ok, "Warp grid loads its sector models and batches loaded cells into one r128 mesh per model within budget");
 const benignConsole=text=>!full&&/ERR_BLOCKED_BY_CLIENT/.test(text);
 const benignPage=text=>{const m=String(text).match(/base64,([A-Za-z0-9+/=]+)/);if(!m)return false;try{return Buffer.from(m[1],"base64").toString("utf8").includes("wy-preloader");}catch(e){return false;}};
 report.seriousConsoleErrors=report.consoleErrors.filter(text=>!benignConsole(text));
 report.seriousPageErrors=report.pageErrors.filter(text=>!benignPage(text));
 report.pluginHttpErrors=report.httpErrors.filter(item=>item.url.includes("/wp-content/plugins/mini-sim/")&&(full||!isVideo(item.url)));
 report.status=report.checks.every(c=>c.ok)&&report.seriousPageErrors.length===0&&report.pluginHttpErrors.length===0?"PASS":"FAIL";
}catch(e){report.status="FAIL";report.error=String(e&&e.stack?e.stack:e);if(page){try{await shot(page,"failure.png");}catch(_){}}}
finally{
 report.finishedAt=new Date().toISOString();
 try{await writeFile(resolve(out,"minisim-qa-report.json"),JSON.stringify(report,null,2)+"\n","utf8");}catch(e){}
 if(browser)await browser.close().catch(()=>{});
}
console.log(JSON.stringify({status:report.status,url:report.targetUrl,checks:report.checks,asteroidWallCrystals:report.asteroidWallCrystals,asteroidWallCrystalPreview:report.asteroidWallCrystalPreview,localOverrides:report.overrides.length,overriddenFiles:[...new Set(report.overrides.map(item=>item.file))],pluginHttpErrors:report.pluginHttpErrors,httpErrors:report.httpErrors,blockedVideoRequests:report.blockedVideos.length,seriousConsoleErrors:report.seriousConsoleErrors,seriousPageErrors:report.seriousPageErrors,consoleErrors:report.consoleErrors,pageErrors:report.pageErrors,failedRequests:report.failedRequests,screenshots:report.screenshots,report:".qa-artifacts/minisim-qa-report.json",error:report.error},null,2));
if(report.status!=="PASS")process.exitCode=1;
