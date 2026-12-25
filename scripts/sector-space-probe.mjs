#!/usr/bin/env node
// Probe (BUG-054, owner 30.11.2026: "всегда одни и те же gummy asteroid … пиратских секторов я не обнаружил"): arrive
// through the Warp's own arrival in a far empty sector (open space of its kind, rocks placed, no maze), near ONI CSS
// (the test asteroid), and in a sector with pirates (they come, shoot, and the pilot's straight shot hits them).
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/sector-space-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/sector-space");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], status: "FAIL" };
// Read the exact renderer source served by the standalone fixture. No runtime test hooks.
const sectorSource = await readFile(resolve(root, "mini-sim/assets/js/sector-space.js"), "utf8");
const section = (a,b) => { const i=sectorSource.indexOf(a), j=sectorSource.indexOf(b,i+1); assert.ok(i>=0&&j>i,`missing source section ${a}`); return sectorSource.slice(i,j); };
const cloudSource = section("  function seeded(", "  /** Where everything") + section("  function cloudTexture(", "  function loadGlb(");
const oldCloudSource = await readFile(resolve(root,"scripts/fixtures/cloud-texture-pre-072.js"),"utf8");
const linearCloudSource = await readFile(resolve(root,"scripts/fixtures/cloud-texture-072-linear.js"),"utf8");
page.on("pageerror", (e) => report.errors.push(e.message));
const oniResponses=new Set(),warpPropResponses=new Set(),bodyResponses=new Set(),atmoResponses=new Set();
page.on("response",r=>{
  const p=new URL(r.url()).pathname;
  if(r.ok()&&p.includes("/oni_asteroids/"))oniResponses.add("oni_asteroids/"+p.split("/oni_asteroids/")[1]);
  if(r.ok()&&p.includes("/warp_props/"))warpPropResponses.add("warp_props/"+p.split("/warp_props/")[1]);
  if(r.ok()&&p.includes("/warp_bodies/"))bodyResponses.add("warp_bodies/"+p.split("/warp_bodies/")[1]);
  if(r.ok()&&p.includes("/warp_atmo/"))atmoResponses.add("textures/warp_atmo/"+p.split("/warp_atmo/")[1]);
});
const state = () => page.evaluate(() => ({
  space: window.BCMSectorSpace.current(),
  station: (() => { let v = false; window.BCMiniSimAPI.getRuntime().scene.traverse((n) => { if (n.name === "space-satellite" && n.visible) v = true; }); return v; })(),
  maze: document.querySelector(".bcm-mini-sim")?.classList.contains("bcm-warp-maze-active") || false,
  status: document.querySelector(".bcm-mini-sim-status")?.textContent || "",
}));
const arrive = async (x, y) => {
  await page.evaluate((s) => window.BCMDeepSpaceWarpForceArrival({ x: s.x, y: s.y, name: "probe " + s.x + "," + s.y }), { x, y });
  await page.waitForTimeout(5000);
};

// BUG-072: inspect the actual CanvasTexture of every sector-cloud-* sprite generated
// by buildClouds, including repeatable seed coverage and real far-sector layouts.
// Historical comparisons are frozen fixtures, never stripped out of production source.
async function cloudEdges() {
  const result = await page.evaluate(({source,oldSource,linearSource}) => {
    const T = window.THREE, S = window.BCMSectorSpace, K = window.BCMSectorKinds;
    const compile = (code,root=window) => new Function("root",code+"\nreturn buildClouds;")(root);
    const make = compile(source);
    const oldMake = compile(oldSource);
    const linearMake = compile(linearSource);
    const shapes = ["puff","veil","filament","knot","wisp"];
    const seeds = [1,7,42,26036];
    const matrix = shapes.flatMap(shape=>seeds.map(seed=>({
      shape,seed,color:"#c04ad8",accent:"#f0b8ff",size:520,opacity:.65,spin:.25,dir:[0,0,-1]
    })));
    const plans = [], seen = Object.fromEntries(shapes.map(shape=>[shape,new Set()]));
    const core = window.BCMSageMapCore;
    // Select actual far nebula sectors, enough distinct cloud seeds per shape.
    for(let x=-45;x<=45 && shapes.some(s=>seen[s].size<3);x++)for(let y=-45;y<=45 && shapes.some(s=>seen[s].size<3);y++){
      if(Math.hypot(x,y)<30 || core&&(core.cssAt(x,y)||core.landmarkAt(x,y)||(core.loreAt&&core.loreAt(x,y))))continue;
      const info=K.at(x,y);
      if(info.kind!=="nebula" || info.maze)continue;
      const clouds=S.layout(info).clouds;
      if(!clouds.some(c=>seen[c.shape]&&seen[c.shape].size<3&&!seen[c.shape].has(c.seed)))continue;
      plans.push({x,y,seed:info.seed,clouds});
      for(const c of clouds)seen[c.shape]?.add(c.seed);
    }
    const build = (fn, clouds) => {const mine={group:new T.Group(),plan:{clouds}};fn(T,mine);return mine;};
    // Bilinear radial samples, in pixel units, with zero beyond the image.
    // Raw cloud radii may be absent: filament and veil deliberately are not disks.
    const radial = (data,w,h) => {
      const at=(x,y)=>x<0||y<0||x>=w||y>=h?0:data[(y*w+x)*4+3];
      const sample=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
        return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));};
      const radii=[];let maxStep=0,maxRise=0;
      for(let dir=0;dir<8;dir++){
        const dx=Math.cos(dir*Math.PI/4),dy=Math.sin(dir*Math.PI/4);
        let radius=0,previous=sample((w-1)/2,(h-1)/2);
        for(let r=1;r<=Math.ceil(Math.hypot(w,h)/2)+1;r++){
          const a=sample((w-1)/2+dx*r,(h-1)/2+dy*r);
          if(a>=127.5)radius=r;
          maxStep=Math.max(maxStep,Math.abs(a-previous));maxRise=Math.max(maxRise,a-previous);previous=a;
        }
        radii.push(radius);
      }
      return {radii,ratio:Math.min(...radii)>0?Math.max(...radii)/Math.min(...radii):null,maxStep,maxRise};
    };
    const pixels = sprite => {
      const cv=sprite.material.map.image,w=cv.width,h=cv.height;
      const data=cv.getContext("2d").getImageData(0,0,w,h).data;
      let edgeAlpha=0,edgePixels=0,insideAlpha=0,insidePixels=0,light=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=(y*w+x)*4,a=data[i+3];
        light+=a*(data[i]+data[i+1]+data[i+2]);
        if(x<2||y<2||x>=w-2||y>=h-2){edgeAlpha=Math.max(edgeAlpha,a);if(a)edgePixels++;}
        else {insideAlpha=Math.max(insideAlpha,a);if(a)insidePixels++;}
      }
      const m=sprite.material,t=m.map;
      return {name:sprite.name,w,h,edgeAlpha,edgePixels,insideAlpha,insidePixels,light,radial:radial(data,w,h),
        flags:{depthWrite:m.depthWrite,premultiplyAlpha:t.premultiplyAlpha,
          clamp:t.wrapS===T.ClampToEdgeWrapping&&t.wrapT===T.ClampToEdgeWrapping,
          mipmaps:t.generateMipmaps&&t.minFilter===(T.LinearMipmapLinearFilter??T.LinearMipMapLinearFilter)}};
    };
    const dispose = mine => mine.sky.children.forEach(s=>{s.material.map.dispose();s.material.dispose();});
    // Exercise the actual generator on an opaque input to isolate the edge envelope,
    // without assuming the seeded, asymmetric cloud itself has a round silhouette.
    const opaqueMask=code=>{
      let first=true;
      const opaqueRoot={document:{createElement(tag){
        const cv=document.createElement(tag);
        if(first){first=false;const get=cv.getContext.bind(cv);
          cv.getContext=function(...args){const g=get(...args);cv.getContext=get;
            g.fillStyle="white";g.fillRect(0,0,cv.width,cv.height);g.fill=()=>{};return g;};}
        return cv;
      }}};
      const mine=build(compile(code,opaqueRoot),[matrix[0]]);
      const result=pixels(mine.sky.children[0]);dispose(mine);return result;
    };
    const masks={before:opaqueMask(linearSource),after:opaqueMask(source)};
    const checkPlan = (clouds, tag) => {
      const mine=build(make,clouds), before=build(oldMake,clouds), linear=build(linearMake,clouds);
      const rows=mine.sky.children.map((s,i)=>{
        const b=before.sky.children[i], next=pixels(s), prev=pixels(b), oldMasked=pixels(linear.sky.children[i]);
        return {tag,shape:clouds[i].shape,seed:clouds[i].seed,before:prev,linear:oldMasked,after:next,retention:next.light/prev.light,
          sameSprite:s.name===b.name && s.scale.equals(b.scale) && s.position.equals(b.position) &&
            s.material.opacity===b.material.opacity && s.material.rotation===b.material.rotation &&
            s.material.blending===T.AdditiveBlending};
      });
      dispose(mine);dispose(before);dispose(linear);return rows;
    };
    const rows=checkPlan(matrix,"fixed-shape-matrix");
    const real=plans.flatMap(plan=>checkPlan(plan.clouds,plan.x+","+plan.y));
    // Screenshot pair: a real planned nebula cloud, same camera, geometry, colour,
    // rotation and additive blending. A sky-only render isolates the reported seam.
    const worst=real.reduce((a,b)=>!a||b.before.edgeAlpha>a.before.edgeAlpha?b:a,null);
    if(!worst)throw Error("no far nebula plans selected");
    const plan=plans.find(p=>p.x+","+p.y===worst.tag);
    const c=plan.clouds.find(c=>c.seed===worst.seed&&c.shape===worst.shape);
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(960,720,false);
    const rt=window.BCMiniSimAPI.getRuntime();
    if(rt.renderer.outputEncoding!==undefined)renderer.outputEncoding=rt.renderer.outputEncoding;
    const camera=new T.PerspectiveCamera(75,960/720,.1,2500);
    camera.lookAt(new T.Vector3(...c.dir));
    const shot=fn=>{
      const mine=build(fn,[c]), scene=new T.Scene();
      scene.background=new T.Color(0x080610);scene.add(mine.group);
      renderer.render(scene,camera);
      const png=renderer.domElement.toDataURL("image/png").split(",")[1];
      dispose(mine);return png;
    };
    try{
      const baseline=renderer.info.memory.textures, cycles=[];
      for(let i=0;i<3;i++){
        const mine=build(make,[c]),scene=new T.Scene();scene.add(mine.group);
        renderer.render(scene,camera);
        const loaded=renderer.info.memory.textures;
        dispose(mine);scene.remove(mine.group);
        renderer.render(scene,camera);
        cycles.push({baseline,loaded,after:renderer.info.memory.textures});
      }
      return {rows,real,masks,cycles,coverage:Object.fromEntries(shapes.map(s=>[s,seen[s].size])),
        sectors:plans.map(p=>({x:p.x,y:p.y,seed:p.seed,clouds:p.clouds.length})),
        frame:{sector:worst.tag,shape:c.shape,seed:c.seed,before:shot(oldMake),after:shot(make)}};
    }finally{renderer.dispose();renderer.forceContextLoss();}
  },{source:cloudSource,oldSource:oldCloudSource,linearSource:linearCloudSource});
  const {before,after,...frame}=result.frame;
  await writeFile(resolve(out,"03-nebula-before.png"),Buffer.from(before,"base64"));
  await writeFile(resolve(out,"04-nebula-after.png"),Buffer.from(after,"base64"));
  report.cloudEdges={rows:result.rows,real:result.real,masks:result.masks,cycles:result.cycles,coverage:result.coverage,sectors:result.sectors,frame};
  await writeFile(resolve(out,"report.json"),JSON.stringify(report,null,2));
  assert.equal(result.rows.length,20,"five forms × four seeds");
  for(const [shape,count] of Object.entries(result.coverage))assert.ok(count>=3,shape+" needs three actual cloud seeds");
  // This is a genuine RED comparison: the old shape/seed fails the exact same
  // perimeter assertion; the post-fix sprite must pass it, not merely look nicer.
  const borderIsClear = (p,label) => assert.equal(p.edgeAlpha,0,label+": alpha on 2px perimeter = "+p.edgeAlpha+" (expected 0), nonzero pixels = "+p.edgePixels);
  const red=result.rows.find(r=>r.shape==="veil"&&r.seed===1);
  assert.throws(()=>borderIsClear(red.before,"RED sector-cloud-veil seed 1"),/alpha on 2px perimeter/,"baseline must reproduce the bug");
  console.log("[BUG-072] RED sector-cloud-veil seed 1: max perimeter alpha",red.before.edgeAlpha,"expected 0; pixels",red.before.edgePixels);
  for(const r of [...result.rows,...result.real]){
    const label=r.after.name+" seed "+r.seed+" ("+r.tag+")";
    borderIsClear(r.after,label);
    assert.equal(r.after.w,256);assert.equal(r.after.h,256);
    assert.ok(r.after.insideAlpha>0&&r.after.insidePixels>0,label+" interior erased");
    assert.ok(r.retention>=.75,label+" light retention "+r.retention+" < .75");
    assert.equal(r.after.flags.depthWrite,false,label+" depthWrite");
    assert.equal(r.after.flags.premultiplyAlpha,false,label+" premultiplyAlpha");
    assert.ok(r.after.flags.clamp&&r.after.flags.mipmaps,label+" texture sampling contract");
    assert.ok(r.sameSprite,label+" sprite plan changed");
  }
  const checkMask=(m,label)=>{
    borderIsClear(m,label);
    // A rounded envelope has a stricter target than the requested 1.6 upper bound.
    assert.ok(m.radial.ratio!==null&&m.radial.ratio<=1.25,label+" mask silhouette ratio "+m.radial.ratio+" > 1.25");
    assert.ok(m.radial.maxRise<=1,label+" non-monotone edge "+m.radial.maxRise);
    assert.ok(m.radial.maxStep<=9,label+" alpha scan step "+m.radial.maxStep+" > 9");
  };
  assert.throws(()=>checkMask(result.masks.before,"RED linear mask"),/mask silhouette ratio/);
  checkMask(result.masks.after,"GREEN rounded mask");
  for(const [i,cycle] of result.cycles.entries()){
    assert.ok(cycle.loaded>cycle.baseline,"cycle "+i+" did not upload a texture");
    assert.equal(cycle.after,cycle.baseline,"cycle "+i+" texture memory did not return to baseline");
  }
  const all=[...result.rows,...result.real];
  report.cloudEdges.minRetention=Object.fromEntries(Object.keys(result.coverage).map(shape=>[shape,Math.min(...all.filter(r=>r.shape===shape).map(r=>r.retention))]));
  // Do not silently declare the stricter raw-cloud contour criterion satisfied.
  report.cloudEdges.rawContourOutsideTarget=all.filter(r=>r.after.radial.ratio===null||r.after.radial.ratio>1.6).map(r=>({shape:r.shape,seed:r.seed,tag:r.tag,radial:r.after.radial}));
  console.log("[CRIT-072] rounded mask, full-image light and texture lifetime",result.masks,result.cycles,report.cloudEdges.minRetention);
  console.log("[CRIT-072] raw cloud contour outside 1.6 (shape design, not mask)",report.cloudEdges.rawContourOutsideTarget.length);
}

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  // Select a real armed hull through the preflight UI. A synthetic damage ID
  // is correctly replaced by bindVoyageDamage on the next flight frame.
  await page.locator("[data-flight-ships] select").selectOption("pearce-x5");
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace, null, { timeout: 40000 });
  await page.waitForTimeout(2000);
  await cloudEdges();
  // A far sector without pirates, and one with them.
  const picks = await page.evaluate(() => {
    const K = window.BCMSectorKinds, S = window.BCMSectorSpace, core = window.BCMSageMapCore;
    let calm = null, pirates = null;
    for (let x = -30; x <= 30 && !(calm && pirates); x += 1) for (let y = -30; y <= 30 && !(calm && pirates); y += 2) {
      if (core && (core.cssAt(x, y) || core.landmarkAt(x, y) || (core.loreAt && core.loreAt(x, y)))) continue;
      const info = K.at(x, y);
      if (info.maze) continue;
      const n = S.layout(info).pirates;
      if (!calm && !n && info.kind==="graveyard" && S.layout(info).features.some(f=>f.kind==="navigation")) calm = { x, y, kind: info.kind };
      if (!pirates && n) pirates = { x, y, kind: info.kind, n };
    }
    return { calm, pirates };
  });
  report.picks = picks;
  await arrive(picks.calm.x, picks.calm.y);
  // The rocks are GLBs: on a slow runner they are still loading after five seconds (CI 8e136246: placed 0).
  await page.waitForFunction(() => (window.BCMSectorSpace.current()?.placed || 0) > 0, null, { timeout: 90000 }).catch(() => {});
  await page.waitForFunction(()=>{
    const s=window.BCMSectorSpace.current();
    return s?.warpPropPlan.length===4&&s.warpProps.length===4&&s.skyBody?.attached&&s.atmosphere?.attached;
  },null,{timeout:90000});
  report.far = await state();
  assert.deepEqual(report.far.space.warpProps.map(p=>p.file).sort(),[...report.far.space.warpPropPlan].sort());
  assert.ok(report.far.space.warpProps.every(p=>warpPropResponses.has(p.file)));
  assert.ok(report.far.space.warpProps.some(p=>p.visible),"no visible warp props");
  assert.equal(report.far.space.skyBody.file,report.far.space.skyBodyPlan);
  assert.ok(bodyResponses.has(report.far.space.skyBody.file));
  assert.ok(Math.abs(Math.hypot(...report.far.space.skyBody.at)-860)<.1);
  assert.equal(report.far.space.atmosphere.file,report.far.space.atmospherePlan);
  assert.ok(atmoResponses.has(report.far.space.atmosphere.file));
  assert.equal(report.far.space.atmosphere.width,256);assert.equal(report.far.space.atmosphere.height,256);
  // Also check the actual mounted flight scene, not only the isolated QA builds.
  report.liveClouds = await page.evaluate(() => {
    const rows=[];
    window.BCMiniSimAPI.getRuntime().scene.traverse(n=>{
      if(!/^sector-cloud-(puff|veil|filament|knot|wisp)$/.test(n.name))return;
      const img=n.material.map.image,w=img.width,h=img.height;
      const cv=img.getContext?img:document.createElement('canvas');
      if(cv!==img){cv.width=w;cv.height=h;cv.getContext('2d').drawImage(img,0,0);}
      const a=cv.getContext('2d').getImageData(0,0,w,h).data;
      let edge=0,inside=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const v=a[(y*w+x)*4+3];
        if(x<2||y<2||x>=w-2||y>=h-2)edge=Math.max(edge,v);else inside=Math.max(inside,v);
      }
      rows.push({name:n.name,edge,inside,depthWrite:n.material.depthWrite,premultiplyAlpha:n.material.map.premultiplyAlpha});
    });return rows;
  });
  assert.ok(report.liveClouds.length>0,'mounted sector has no clouds');
  for(const c of report.liveClouds){assert.equal(c.edge,0,c.name+' live perimeter');assert.ok(c.inside>0,c.name+' live interior');assert.equal(c.depthWrite,false,c.name+' live depthWrite');assert.equal(c.premultiplyAlpha,false,c.name+' live premultiplyAlpha');}
  await page.screenshot({ path: resolve(out, "01-far-" + picks.calm.kind + ".png") });
  await arrive(-38, 28);
  await page.waitForFunction(()=>{
    const s=window.BCMSectorSpace.current();
    return s?.nearPlaced && s.oniPlanned.length===3 && s.oniModels.length===3;
  },null,{timeout:60000});
  report.near = await state();
  assert.deepEqual([...report.near.space.oniModels].sort(),[...report.near.space.oniPlanned].sort());
  assert.ok(report.near.space.oniModels.every(m=>oniResponses.has(m)),"near rock assets must really load");
  assert.equal(report.far.space.oniModels.length,0,"no T05 graffiti in far sectors");
  // Pirates: a weak armed ship so they attack.
  await arrive(picks.pirates.x, picks.pirates.y);
  report.pirateShip = await page.evaluate(() => window.BCMShipDamage.shipInfo());
  assert.equal(report.pirateShip.id, "pearce-x5", "Warp must retain the selected physical fighter");
  assert.ok(await page.evaluate(() => window.BCMSectorSpace.current().attack), "pirates must actually target the selected weak armed hull");
  const hullBefore = await page.evaluate(() => window.BCMShipDamage.effects().hull);
  // Headless frames are few: wait on the game's own frames (or the first hit), not on the clock.
  for (let i = 0; i < 90; i += 1) {
    await page.waitForTimeout(1000);
    const s = await page.evaluate((h0) => ({ f: window.BCMSectorSpace.current().frames, lost: h0 - window.BCMShipDamage.effects().hull }), hullBefore);
    if (s.lost > 0 || s.f > 900) break;
  }
  report.pirates = await state();
  report.hullLost = +(hullBefore - (await page.evaluate(() => window.BCMShipDamage.effects().hull))).toFixed(1);
  // Aim at the nearest pirate and fire the pilot's shot a few times.
  report.shots = await page.evaluate(async () => {
    const rt = window.BCMiniSimAPI.getRuntime();
    let hits = 0;
    for (let i = 0; i < 6; i += 1) {
      let best = null;
      rt.scene.traverse((n) => { if (n.name === "sector-pirate" && n.parent) { const d = n.position.distanceTo(rt.ship.position); if (!best || d < best.d) best = { n, d }; } });
      if (!best) break;
      // Turn the nose (-z) at the pirate: a look-at matrix points -z from the eye to the target.
      const m = new window.THREE.Matrix4().lookAt(rt.ship.position, best.n.position, new window.THREE.Vector3(0, 1, 0));
      rt.ship.quaternion.setFromRotationMatrix(m);
      const before = window.BCMSectorSpace.current().pirates;
      window.dispatchEvent(new CustomEvent("bcm:ship-gun", { detail: { power: 1, aim: { yaw: 0, pitch: 0 } } }));
      await new Promise((r) => setTimeout(r, 450));
      if (window.BCMSectorSpace.current().pirates < before) hits += 1;
    }
    return { hits, left: window.BCMSectorSpace.current().pirates };
  });
  await page.screenshot({ path: resolve(out, "02-pirates-" + picks.pirates.kind + ".png") });
  // BUG-085: Sirius from the arrival point, then the real flight loop brings the ship down the column of light.
  await arrive(-39, 34);
  await page.screenshot({ path: resolve(out, "03-sirius-arrival.png") });
  // BUG-107: the corner buttons of the flight must not lie on each other on a PC or on a phone held either way.
  await page.locator("[data-tactical-toggle]").waitFor({ state: "visible", timeout: 15000 }).catch((e) => { report.cornerWait = String(e); });
  report.corner = {};
  for (const [width, height] of [[812, 375], [375, 812], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    report.corner[width + "x" + height] = await page.evaluate(() => {
      const seen = [".bcm-warp-launch", "[data-tactical-toggle]", '[data-calico-entry="flight"]', ".bcm-warp-hull-enter", ".bcm-mini-sim-music"]
        .map((q) => ({ q, r: document.querySelector(q)?.getBoundingClientRect() })).filter((b) => b.r && b.r.width > 1);
      const over = [];
      for (let i = 0; i < seen.length; i += 1) for (let j = i + 1; j < seen.length; j += 1) {
        const a = seen[i].r, b = seen[j].r;
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) over.push(seen[i].q + " / " + seen[j].q);
      }
      return { seen: seen.map((b) => b.q), over };
    });
    if (width < 1280) await page.screenshot({ path: resolve(out, "03-corner-" + width + ".png") });
  }
  report.siriusPad = await page.evaluate(() => {
    const rt = window.BCMiniSimAPI.getRuntime(), pad = rt.scene.getObjectByName("sector-landing-site");
    if (!pad) return false;
    const up = new window.THREE.Vector3(0, 1, 0).applyQuaternion(pad.quaternion);
    rt.ship.position.copy(pad.position).addScaledVector(up, 70);
    rt.ship.quaternion.setFromUnitVectors(new window.THREE.Vector3(0, 0, -1), up.clone().negate());
    rt.ship.velocity.copy(up).multiplyScalar(-18);
    // IDEA-079: how deep the eye dips on the legs after the touch.
    window.__dip = 0;
    const watch = () => { window.__dip = Math.min(window.__dip, window.BCMSectorSpace.landingDip()?.eye ?? 0); requestAnimationFrame(watch); };
    watch();
    return true;
  });
  report.siriusLanded = await page.waitForFunction(() => window.BCMSectorSpace.current()?.landed === true, null, { timeout: 90000 }).then(() => true, () => false);
  await page.waitForTimeout(6000);
  report.sirius = await state();
  report.landingDip = await page.evaluate(() => window.__dip);
  report.schoolYard = await page.waitForFunction(() => !!window.BCMiniSimAPI.getRuntime().scene.getObjectByName("sector-school-yard"), null, { timeout: 60000 }).then(() => true, () => false);
  await page.screenshot({ path: resolve(out, "04-sirius-landed.png") });
  // BUG-085: out of the ship by the button on the screen, forwards with the real key, and back inside.
  // A headless frame moves the game by 33 ms at most, so the legs settle and the eye moves after frames, not seconds.
  await page.waitForFunction(() => { const b = document.querySelector("[data-ship-foot]"); return !!b && !b.hidden; }, null, { timeout: 90000 }).catch(() => {});
  report.walk = await page.evaluate(async () => {
    const S = window.BCMSectorSpace, rt = window.BCMiniSimAPI.getRuntime(), b = document.querySelector("[data-ship-foot]");
    if (!b || b.hidden) return { button: false, ready: S.footReady(), legs: S.landingDip() };
    const parked = rt.ship.position.clone(), frames = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); };
    b.click();
    await frames(4);
    return { button: true, out: S.onFoot(), label: b.textContent, eyeFromShip: rt.camera.position.distanceTo(parked), shipMoved: rt.ship.position.distanceTo(parked) };
  });
  await page.screenshot({ path: resolve(out, "05-sirius-on-foot.png") });
  if (report.walk.out) {
    // The children's shining buttons are to the left of a ship that came down the light.
    report.walk.plates = await page.evaluate(async () => {
      const S = window.BCMSectorSpace;
      for (let i = 0; i < 60; i += 1) S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, 0.9, 0);
      for (let n = 0; n < 4; n += 1) await new Promise((r) => requestAnimationFrame(r));
      return S.current().plates;
    });
    await page.screenshot({ path: resolve(out, "07-sirius-children-buttons.png") });
    Object.assign(report.walk, await page.evaluate(async () => {
      const S = window.BCMSectorSpace, rt = window.BCMiniSimAPI.getRuntime(), cam = rt.camera, frames = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); };
      // Look back at the ship; the pilot stands still.
      for (let i = 0; i < 60; i += 1) S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, Math.PI - 0.9, 0);
      await frames(4);
      const n = new window.THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      return { gear: rt.ship.visual?.getObjectByName("sector-landing-gear")?.children.length || 0, stand: S.current().stand, high: rt.ship.position.clone().sub(rt.scene.getObjectByName("sector-landing-site").position).dot(new window.THREE.Vector3(0, 1, 0).applyQuaternion(rt.scene.getObjectByName("sector-landing-site").quaternion)),
        // Along the ground: a big hull stands high over the pilot (BUG-108).
        facesShip: n.dot(rt.ship.position.clone().sub(cam.position).projectOnPlane(new window.THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)).normalize()) };
    }));
    await page.screenshot({ path: resolve(out, "06-sirius-ship-from-outside.png") });
    report.walk.back = await page.evaluate(async () => {
      document.querySelector("[data-ship-foot]")?.click();
      for (let n = 0; n < 4; n += 1) await new Promise((r) => requestAnimationFrame(r));
      const rt = window.BCMiniSimAPI.getRuntime();
      return !window.BCMSectorSpace.onFoot() && rt.camera.position.distanceTo(rt.ship.position) < 1;
    });
  }
  // TALE-008: out again, round the pedestal, through the arch into the room of the first lesson, and the light taken.
  if (report.walk.back) {
    report.lesson = await page.evaluate(async () => {
      const S = window.BCMSectorSpace, T = window.THREE, rt = window.BCMiniSimAPI.getRuntime(), cam = rt.camera, scene = rt.scene;
      const frames = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); };
      for (let i = 0; i < 60 && !S.footReady(); i += 1) await frames(1);
      document.querySelector("[data-ship-foot]")?.click();
      await frames(4);
      if (!S.onFoot()) return { out: false };
      const planet = scene.getObjectByName("sector-planet-sirius").getWorldPosition(new T.Vector3()), at = new T.Vector3();
      const place = (name, x, y, z) => { const o = scene.getObjectByName(name); o.updateWorldMatrix(true, false); return o.localToWorld(new T.Vector3(x, y, z)); };
      window.__qaWalk = (target, done) => {
        for (let i = 0; i < 60 * 30 && !done(); i += 1) {
          at.copy(target).sub(cam.position).projectOnPlane(cam.position.clone().sub(planet).normalize());
          if (at.length() < 0.2) break;
          at.normalize();
          const side = at.dot(new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion)), ahead = at.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
          S.walk(1 / 60, { ahead: ahead < 0.7 ? 0 : 1, side: 0, jump: false }, ahead < 0 ? 4 : -5 * side, 0); S.footView(cam);
        }
        return done();
      };
      const beside = place("sector-school-door", 5, 0, 1);
      window.__qaWalk(beside, () => cam.position.distanceTo(beside) < 3);
      window.__qaWalk(place("sector-school-door", 0, 0, 0), () => S.current().lesson.inside);
      await frames(6);
      return { out: true, ...S.current().lesson };
    });
    await page.screenshot({ path: resolve(out, "08-sirius-lesson.png") });
    if (report.lesson.inside) {
      report.lesson.key = await page.evaluate(async () => {
        const S = window.BCMSectorSpace, scene = window.BCMiniSimAPI.getRuntime().scene, room = scene.getObjectByName("sector-school-hall");
        room.updateWorldMatrix(true, false);
        window.__qaWalk(room.localToWorld(new window.THREE.Vector3(0, 74, 0)), () => S.current().lesson.hold >= 0);
        for (let n = 0; n < 30; n += 1) await new Promise((r) => requestAnimationFrame(r));
        return S.current().lesson;
      });
      await page.screenshot({ path: resolve(out, "09-sirius-lesson-key.png") });
      // The rest of the first lesson, then the second one: the light on its way, and the pilot's turn after it.
      report.lesson.second = await page.evaluate(async () => {
        const S = window.BCMSectorSpace, T = window.THREE, cam = window.BCMiniSimAPI.getRuntime().camera, scene = window.BCMiniSimAPI.getRuntime().scene;
        const frames = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); }, lesson = () => S.current().lesson;
        const room = scene.getObjectByName("sector-school-hall"), boxes = [];
        room.traverse((o) => { if (o.name === "sector-school-wardrobe") boxes.push(o); });
        const spot = (o, x, y, z) => { o.updateWorldMatrix(true, false); return o.localToWorld(new T.Vector3(x, y, z)); };
        const middle = spot(room, 0, 74, 0);
        for (let n = 0; n < 4 && lesson().inside; n += 1) {
          window.__qaWalk(middle, () => lesson().hold >= 0);
          const hold = lesson().hold, i = lesson().signs.findIndex((b) => b.kind === hold);
          window.__qaWalk(middle, () => cam.position.distanceTo(middle) < 2.2);
          window.__qaWalk(spot(boxes[i], 0, 0, 2.1), () => lesson().hold < 0);
        }
        const first = lesson(), door = scene.getObjectByName("sector-school-door");
        // Out of the arch and in again.
        const ahead = spot(door, 0, 0, 6);
        window.__qaWalk(ahead, () => false);
        const side = spot(door, 5, 0, 1);
        window.__qaWalk(side, () => cam.position.distanceTo(side) < 3);
        window.__qaWalk(spot(door, 0, 0, 0), () => lesson().inside);
        const middleAgain = spot(room, 0, 74, 0);
        window.__qaWalk(middleAgain, () => !!lesson().tour?.flying);
        // Eyes on the first wardrobe of the way.
        const path = lesson().tour?.path || [];
        if (path.length) for (let i = 0; i < 240; i += 1) {
          const to = spot(boxes[path[0]], 0, 1.5, 0).sub(cam.position).normalize(), right = to.dot(new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion)), front = to.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
          S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, front < 0 ? 4 : -5 * right, 0); S.footView(cam);
        }
        const light = room.getObjectByName("sector-school-key-light");
        let lit = false;
        for (let n = 0; n < 200 && !lit; n += 1) { await frames(1); lit = light.position.y > 77 && light.position.length() > 77.4; }
        return { done: first.done, tour: lesson().tour, inside: lesson().inside, lit };
      });
      await page.screenshot({ path: resolve(out, "10-sirius-second-lesson.png") });
      // The second lesson to its end, then the third: doors that turn their neighbours. Time is stepped here, not waited for.
      report.lesson.third = await page.evaluate(async () => {
        const S = window.BCMSectorSpace, T = window.THREE, rt = window.BCMiniSimAPI.getRuntime(), cam = rt.camera, scene = rt.scene;
        const lesson = () => S.current().lesson, room = scene.getObjectByName("sector-school-hall"), door = scene.getObjectByName("sector-school-door"), boxes = [];
        room.traverse((o) => { if (o.name === "sector-school-wardrobe") boxes.push(o); });
        const spot = (o, x, y, z) => { o.updateWorldMatrix(true, false); return o.localToWorld(new T.Vector3(x, y, z)); };
        const watch = () => { for (let i = 0; i < 1200 && lesson().tour?.flying; i += 1) S.update(1 / 60, rt.ship.position.clone()); };
        const middle = spot(room, 0, 74, 0), back = () => window.__qaWalk(middle, () => cam.position.distanceTo(middle) < 2.2);
        for (let round = 0; round < 3 && lesson().tour; round += 1) {
          if (lesson().tour.step < 0) window.__qaWalk(middle, () => !!lesson().tour?.flying);
          watch();
          for (const i of lesson().tour.path) {
            const was = JSON.stringify([lesson().tour, lesson().done]);
            back(); window.__qaWalk(spot(boxes[i], 0, 0, 2.1), () => JSON.stringify([lesson().tour, lesson().done]) !== was);
          }
        }
        const done = lesson().done;
        window.__qaWalk(spot(door, 0, 0, 6), () => false);
        const side = spot(door, 5, 0, 1);
        window.__qaWalk(side, () => cam.position.distanceTo(side) < 3);
        window.__qaWalk(spot(door, 0, 0, 0), () => lesson().inside);
        const before = lesson().signs.map((b) => b.open);
        back(); window.__qaWalk(spot(boxes[2], 0, 0, 2.1), () => lesson().echo?.at === 2);
        const after = lesson().signs.map((b) => b.open);
        // Back in the middle, eyes on the wardrobe that was turned.
        back();
        for (let i = 0; i < 240; i += 1) {
          const to = spot(boxes[2], 0, 1.5, 0).sub(cam.position).normalize(), right = to.dot(new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion)), front = to.dot(new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
          S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, front < 0 ? 4 : -5 * right, 0); S.footView(cam);
        }
        for (let n = 0; n < 40; n += 1) await new Promise((r) => requestAnimationFrame(r));
        return { done, inside: lesson().inside, echo: lesson().echo, before, after, island: !!scene.getObjectByName("sector-school-island") };
      });
      await page.screenshot({ path: resolve(out, "11-sirius-third-lesson.png") });
      // The third lesson to its end, then the arch from the yard with the island over it.
      report.lesson.thirdDone = await page.evaluate(async () => {
        const S = window.BCMSectorSpace, T = window.THREE, rt = window.BCMiniSimAPI.getRuntime(), cam = rt.camera, scene = rt.scene;
        const lesson = () => S.current().lesson, room = scene.getObjectByName("sector-school-hall"), boxes = [];
        room.traverse((o) => { if (o.name === "sector-school-wardrobe") boxes.push(o); });
        const spot = (o, x, y, z) => { o.updateWorldMatrix(true, false); return o.localToWorld(new T.Vector3(x, y, z)); };
        const middle = spot(room, 0, 74, 0), turned = (row, i) => row.map((open, k) => (Math.abs(k - i) <= 1 ? !open : open));
        for (let round = 0; round < 3 && lesson().inside; round += 1) {
          const row = lesson().signs.map((b) => b.open);
          let way = [];
          for (let m = 0; m < 64; m += 1) { const set = [0, 1, 2, 3, 4, 5].filter((i) => m & (1 << i)); if (set.reduce(turned, row).every(Boolean)) way = set; }
          for (const i of way) {
            window.__qaWalk(middle, () => cam.position.distanceTo(middle) < 2.2);
            window.__qaWalk(spot(boxes[i], 0, 0, 2.1), () => !lesson().inside || lesson().echo.at === i);
          }
          for (let i = 0; i < 300 && lesson().echo?.resting; i += 1) S.update(1 / 60, rt.ship.position.clone());
        }
        const door = scene.getObjectByName("sector-school-door"), far = spot(door, 0, 0, 14);
        window.__qaWalk(far, () => cam.position.distanceTo(far) < 2);
        for (let i = 0; i < 600 && !scene.getObjectByName("sector-school-island"); i += 1) await new Promise((r) => requestAnimationFrame(r));
        for (let i = 0; i < 240; i += 1) {
          const to = spot(door, 0, 12, -12).sub(cam.position).normalize(), axis = (x, y, z) => to.dot(new T.Vector3(x, y, z).applyQuaternion(cam.quaternion)), front = axis(0, 0, -1);
          S.walk(1 / 60, { ahead: 0, side: 0, jump: false }, front < 0 ? 4 : -5 * axis(1, 0, 0), front < 0 ? 0 : 3 * axis(0, 1, 0)); S.footView(cam);
        }
        for (let n = 0; n < 20; n += 1) await new Promise((r) => requestAnimationFrame(r));
        return { done: lesson().done, island: !!scene.getObjectByName("sector-school-island") };
      });
      await page.screenshot({ path: resolve(out, "12-sirius-arch-island.png") });
    }
    // The children's shy lights: the pilot goes round behind each one and drives it into the violet circle.
    report.herd = await page.evaluate(async () => {
      const S = window.BCMSectorSpace, T = window.THREE, rt = window.BCMiniSimAPI.getRuntime(), cam = rt.camera, lights = [];
      if (!S.onFoot() || S.current().lesson.inside) return { yard: false };
      const herd = () => S.current().herd, body = rt.scene.getObjectByName("sector-planet-sirius"), planet = body.getWorldPosition(new T.Vector3()), r = body.geometry.parameters.radius;
      rt.scene.traverse((n) => { if (n.name === "sector-school-herd-light") lights.push(n); });
      const home = rt.scene.getObjectByName("sector-school-herd-home"), way = (p) => p.clone().sub(planet).normalize(), far = (a, b) => Math.acos(Math.min(1, a.dot(b))) * r, goal = way(home.position);
      const look = (to, ahead) => {
        const d = to.clone().multiplyScalar(r).add(planet).sub(cam.position).projectOnPlane(way(cam.position)).normalize(), axis = (x, y, z) => d.dot(new T.Vector3(x, y, z).applyQuaternion(cam.quaternion));
        S.walk(1 / 60, { ahead, side: 0, jump: false }, axis(0, 0, -1) < 0 ? 4 : -5 * axis(1, 0, 0), 3 * axis(0, 1, 0)); S.footView(cam);
      };
      const drive = (k, stop) => {
        for (let i = 0; i < 60 * 240 && herd().got === k && !stop(); i += 1) {
          const n = way(lights[k].position), me = way(cam.position), away = n.clone().addScaledVector(goal, -n.dot(goal)).normalize(), behind = n.clone().addScaledVector(away, 4 / r).normalize();
          if (far(me, goal) < far(n, goal) + 1 && far(me, behind) > 3) {
            const side = new T.Vector3().crossVectors(n, away).normalize();
            behind.copy(n).addScaledVector(side, (me.dot(side) >= 0 ? 10 : -10) / r).addScaledVector(away, 5 / r).normalize();
          }
          look(behind, 1);
        }
      };
      drive(0, () => far(way(lights[0].position), goal) < 12 && far(way(cam.position), goal) > far(way(lights[0].position), goal) + 2);
      for (let i = 0; i < 60; i += 1) look(goal, 0);
      for (let n = 0; n < 4; n += 1) await new Promise((q) => requestAnimationFrame(q));
      window.__qaDrive = drive; window.__qaHerd = { home: goal, look, herd };
      return { yard: true, shown: home.visible && lights.every((l) => l.visible) };
    });
    await page.screenshot({ path: resolve(out, "13-sirius-shy-light.png") });
    if (report.herd.yard) {
      Object.assign(report.herd, await page.evaluate(async () => {
        const q = window.__qaHerd;
        for (let k = 0; k < 3; k += 1) window.__qaDrive(k, () => false);
        for (let i = 0; i < 90; i += 1) q.look(q.home, 0);
        const scene = window.BCMiniSimAPI.getRuntime().scene;
        for (let i = 0; i < 600 && !scene.getObjectByName("sector-school-thanks"); i += 1) await new Promise((r) => requestAnimationFrame(r));
        for (let n = 0; n < 4; n += 1) await new Promise((r) => requestAnimationFrame(r));
        return { ...q.herd(), thanks: !!scene.getObjectByName("sector-school-thanks"), phase: window.BCMPlanetPhases.read("sirius").phase };
      }));
      await page.screenshot({ path: resolve(out, "14-sirius-lights-home.png") });
    }
  }
  report.checks = {
    siriusLightsHome: report.herd?.shown === true && report.herd.got === 3 && report.herd.wins === 1 && report.herd.thanks && report.herd.phase === 2,
    siriusThirdLesson: report.lesson?.thirdDone?.done === 3 && report.lesson.thirdDone.island && report.lesson.third.done === 2 && report.lesson.third.inside === true && !!report.lesson.third.echo && report.lesson.third.after.every((open, i) => open === (i >= 1 && i <= 3 ? !report.lesson.third.before[i] : report.lesson.third.before[i])),
    siriusSecondLesson: report.lesson?.second?.done === 1 && report.lesson.second.inside === true && report.lesson.second.tour?.path.length === 3 && report.lesson.second.lit === true,
    siriusLesson: report.lesson?.inside === true && report.lesson.signs.every((b) => b.shown) && report.lesson.key?.hold >= 0 && report.lesson.key.signs.every((b) => !b.shown),
    siriusPlatesShine: report.walk.plates?.next >= 0,
    siriusWalk: report.walk.out === true && report.walk.eyeFromShip > 5 && report.walk.shipMoved < 0.01 && report.walk.facesShip > 0.8 && report.walk.back === true,
    cornerButtonsApart: Object.values(report.corner).every((c) => c.over.length === 0 && c.seen.includes("[data-tactical-toggle]") && c.seen.includes(".bcm-warp-launch")),
    siriusLanding: report.siriusPad && report.siriusLanded && report.sirius.space?.landed === true,
    siriusLegsGive: report.landingDip < -0.05,
    siriusShipOnLegs: report.walk.gear >= 6,
    siriusHullOverPad: report.walk.stand >= 3 && Math.abs(report.walk.high - report.walk.stand) < 0.05,
    siriusSchoolYard: report.schoolYard,
    siriusRingsSetOut: report.sirius.space?.rings?.next === 0,
    farIsOpenSpace: !!report.far.space && !report.far.maze && report.far.space.placed > 0,
    noOniStationFarAway: !report.far.station,
    // Since 0.16.86 the test asteroid has its near zone (graffiti boulders, owner 02.12.2026), not an open sector.
    nearIsTheTestAsteroid: report.near.maze && (!report.near.space || report.near.space.near === true),
    piratesCame: !!report.pirates.space && report.pirates.space.pirates > 0,
    piratesHurt: report.hullLost > 0,
    fighterRetained: await page.evaluate(() => window.BCMShipDamage.shipInfo().id === "pearce-x5"),
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
