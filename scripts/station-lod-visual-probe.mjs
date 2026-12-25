#!/usr/bin/env node
// Actual Chromium/Three renderer, exact loaded yard hulls. Capture the rejected
// Mik candidate for comparison only; the accepted sweep is the actual yard child.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { mkdir,writeFile,readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const root=new URL("../",import.meta.url);
const {chromium}=createRequire(new URL("tools/minisim-qa/package.json",root))("playwright");
const url=new URL(process.argv[process.argv.indexOf("--url")+1]);
assert.equal(url.hostname,"127.0.0.1");
const out=new URL(".qa-artifacts/station-lod/",root);
await mkdir(out,{recursive:true});
const testedSha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
if(process.env.GITHUB_SHA)assert.equal(testedSha,process.env.GITHUB_SHA);
const report={status:"FAIL",sourceCommit:testedSha,errors:[],screenshots:[],ships:[],checks:[],provenance:{}};
const prior=JSON.parse(await readFile(new URL("art/qa/station-lod/reference-report.json",root),"utf8"));
const sweepAudit=JSON.parse(await readFile(new URL("art/qa/station-lod/mik-sweep-report.json",root),"utf8"));
const prefix="/wp-content/plugins/mini-sim/assets/mesh/ships/";
const expected=new Map([
  [prefix+"xxsmall/unibomba/unibomba_blue_off.glb",prior.ships.unibomba.sourceBlob],
  [prefix+"lod/unibomba_blue_off_lod1.glb",prior.ships.unibomba.lodBlob],
  [prefix+"small/mik/mik_emerald_off.glb",sweepAudit.sourceBlob],
  [prefix+"lod/mik_emerald_off_rejected.glb",prior.ships.mik.lodBlob],
  [prefix+"lod/mik_emerald_off_sweep_candidate.glb",sweepAudit.candidateBlob]
]);
const received=new Map();
const gitBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
const browser=await chromium.launch({...qaBrowser()});
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
page.on("pageerror",e=>report.errors.push(e.message));
page.on("response",response=>{
  const u=new URL(response.url());
  if(u.origin!==url.origin||!expected.has(u.pathname)||!response.ok())return;
  const rows=received.get(u.pathname)||[];
  // Capture actual GLTFLoader HTTP responses, not an independent file read.
  rows.push(response.body().then(bytes=>({blob:gitBlob(bytes),bytes:bytes.length,status:response.status()}),
    e=>({error:String(e)})));
  received.set(u.pathname,rows);
});
try {
  const rejected=await readFile(new URL("art/qa/station-lod/mik_emerald_off_rejected.glb",root));
  await page.route("**/*",route=>{
    const request=new URL(route.request().url());
    if(request.origin!==url.origin||route.request().resourceType()==="media")return route.abort();
    if(request.pathname==="/wp-content/plugins/mini-sim/assets/mesh/ships/lod/mik_emerald_off_rejected.glb")
      return route.fulfill({body:rejected,contentType:"model/gltf-binary"});
    return route.continue();
  });
  await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:90000});
  await page.waitForFunction(()=>window.BCMiniSimAPI?.getRuntime()?.renderer);
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(()=>{
    const r=window.BCMiniSimAPI?.getRuntime();
    return r?.running&&r.yardLoad?.done&&r.scene.getObjectByName("docked-unibomba")&&r.scene.getObjectByName("docked-mik");
  },null,{timeout:150000,polling:250});
  const result=await page.evaluate(async()=>{
    const {renderer,scene,THREE,yardLoad}=window.BCMiniSimAPI.getRuntime();
    const unibomba=scene.getObjectByName("docked-unibomba"),mik=scene.getObjectByName("docked-mik");
    const a=unibomba.children[0],b=unibomba.children[1],c=mik.children[0];
    const sweep=mik.children[1];
    if(!a||!b||!c||!sweep||mik.children.length!==2)throw Error("expected both accepted actual yard LODs and original hulls");
    const loadCandidate=async file=>{
      const model=await new Promise((ok,bad)=>new THREE.GLTFLoader().load(
        "/wp-content/plugins/mini-sim/assets/mesh/ships/lod/"+file,
        g=>ok(g.scene||g.scenes[0]),undefined,bad));
      model.position.copy(c.position);model.quaternion.copy(c.quaternion);model.scale.copy(c.scale);
      return model;
    };
    const candidate=await loadCandidate("mik_emerald_off_rejected.glb");
     const W=640,H=480,rt=new THREE.WebGLRenderTarget(W,H,{depthBuffer:true});
    const studio=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,W/H,.1,1000);
    studio.add(new THREE.HemisphereLight(0xffffff,0x637588,1.15));
    const lamp=new THREE.DirectionalLight(0xffffff,1.1);lamp.position.set(-4,10,6);studio.add(lamp);
    const oldTarget=renderer.getRenderTarget(),oldColor=renderer.getClearColor(new THREE.Color()).clone(),oldAlpha=renderer.getClearAlpha();
    const oldViewport=renderer.getViewport(new THREE.Vector4()),oldScissor=renderer.getScissor(new THREE.Vector4()),oldScissorTest=renderer.getScissorTest();
    const oldAuto=renderer.autoClear;
    const frames=[],ships=[];
    const count=o=>{let n=0;o.traverse(x=>{if(x.isMesh&&x.geometry)n+=(x.geometry.index?.count??x.geometry.attributes.position.count)/3});return n};
    const draw=(model,center,direction,distance,key)=>{
      const clone=model.clone(true);clone.visible=true;studio.add(clone);
      camera.position.copy(center).addScaledVector(new THREE.Vector3(...direction).normalize(),distance);
      camera.lookAt(center);camera.updateMatrixWorld(true);
      renderer.setRenderTarget(rt);renderer.setViewport(0,0,W,H);renderer.setScissorTest(false);
      renderer.setClearColor(0x18202b,0);renderer.autoClear=true;renderer.render(studio,camera);
      const rgba=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,rgba);studio.remove(clone);
      const cvs=document.createElement("canvas");cvs.width=W;cvs.height=H;
      const ctx=cvs.getContext("2d"),data=ctx.createImageData(W,H);
      for(let y=0;y<H;y++)data.data.set(rgba.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);
      // Preserve alpha in PNG; a flat dark background makes the actual holes visible.
      const mask=new Uint8Array(W*H);for(let i=0;i<mask.length;i++)mask[i]=data.data[4*i+3]>127?1:0;
      ctx.putImageData(data,0,0);ctx.globalCompositeOperation="destination-over";ctx.fillStyle="#18202b";ctx.fillRect(0,0,W,H);
      frames.push({key,png:cvs.toDataURL("image/png").split(",")[1]});
      return {mask,rgba:data.data};
    };
    const compare=(a,b)=>{
      let inter=0,union=0,solid=0,holes=0,delta=0;
      for(let i=0;i<a.mask.length;i++){
        if(a.mask[i]||b.mask[i])union++;
        if(a.mask[i]&&b.mask[i]){inter++;for(let k=0;k<3;k++)delta+=Math.abs(a.rgba[4*i+k]-b.rgba[4*i+k])}
        if(!a.mask[i])continue;
        const x=i%W,y=Math.floor(i/W);if(x<2||y<2||x>=W-2||y>=H-2)continue;
        let yes=true;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(!a.mask[i+dy*W+dx])yes=false;
        if(yes){solid++;if(!b.mask[i])holes++}
      }
      return {iou:inter/Math.max(1,union),union,interiorMissing:holes/Math.max(1,solid),meanRGBError:delta/Math.max(1,inter*3)};
    };
    try{
      for(const [name,original,lod,active] of [["unibomba",a,b,true],["mik",c,candidate,false],["mik-sweep",c,sweep,true]]){
        const box=new THREE.Box3().setFromObject(original.clone(true)),center=box.getCenter(new THREE.Vector3());
        const rows=[];
        for(const [view,dir] of [["front",[1,.6,1]],["reverse",[-1,.35,1]],["top",[.12,1,.1]]]){
          for(const [label,distance] of [["near",22],["lod-distance",165]]){
            const base=draw(original,center,dir,distance,name+"-"+view+"-"+label+"-original");
            const low=draw(lod,center,dir,distance,name+"-"+view+"-"+label+"-"+(name==="mik-sweep"?"candidate":active?"lod1":"rejected"));
            rows.push({view,distance,label,...compare(base,low)});
          }
        }
        ships.push({name,active,originalTriangles:count(original),candidateTriangles:count(lod),rows});
      }
      return {yardLoad,frames,ships,activeMikChildren:mik.children.length};
    } finally {
      renderer.setRenderTarget(oldTarget);renderer.setViewport(oldViewport);renderer.setScissor(oldScissor);
      renderer.setScissorTest(oldScissorTest);renderer.setClearColor(oldColor,oldAlpha);renderer.autoClear=oldAuto;rt.dispose();
      const gs=new Set(),ms=new Set();for(const model of [candidate])model.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>ms.add(m))});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
    }
  });
  report.yard=result.yardLoad;report.ships=result.ships;
  for(const f of result.frames){const name=f.key+".png";await writeFile(new URL(name,out),Buffer.from(f.png,"base64"));report.screenshots.push(name)}
  const u=report.ships.find(s=>s.name==="unibomba"),m=report.ships.find(s=>s.name==="mik");
  const check=(label,ok,actual)=>report.checks.push({label,ok:!!ok,actual});
  for(const [path,blob] of expected){
    const responses=await Promise.all(received.get(path)||[]);
    report.provenance[path]={expected:blob,responses};
    check("actual browser GLB bytes match "+path,responses.length>0&&responses.every(r=>r.blob===blob),report.provenance[path]);
  }
  check("all catalogue hulls present",report.yard.done&&report.yard.loaded===report.yard.total&&!report.yard.failed.length,report.yard);
  check("actual Unibomba original and active LOD",u.originalTriangles===28874&&u.candidateTriangles===2165&&u.active,u);
  check("Mik rejected candidate excluded from active yard",result.activeMikChildren===2&&m.originalTriangles===27208&&m.candidateTriangles===2547&&!m.active,m);
  check("Unibomba distant silhouette and interior coverage",u.rows.filter(r=>r.label==="lod-distance").every(r=>r.union>=20&&r.iou>=.90&&r.interiorMissing<=.01&&r.meanRGBError<=35),u.rows);
  const s=report.ships.find(s=>s.name==="mik-sweep");
  check("actual accepted Mik sweep is attached to the real yard",s.active&&s.originalTriangles===27208&&s.candidateTriangles===2965&&result.activeMikChildren===2,s);
  check("Mik sweep distant visual quality",s.rows.filter(r=>r.label==="lod-distance").length===3&&s.rows.filter(r=>r.label==="lod-distance").every(r=>r.union>=20&&r.iou>=.94&&r.interiorMissing<=.01&&r.meanRGBError<=18),s.rows);
  check("all 24 original actual rendered PNGs captured",report.screenshots.filter(n=>!n.startsWith("mik-sweep-")).length===24,report.screenshots.length);
  check("12 additional real Mik sweep frames",report.screenshots.filter(n=>n.startsWith("mik-sweep-")).length===12&&report.screenshots.length===36,report.screenshots.length);
  check("no page errors",report.errors.length===0,report.errors);
  report.status=report.checks.every(x=>x.ok)?"PASS":"FAIL";
} catch(e){report.failure=String(e.stack||e)}
finally{
  await browser.close();await writeFile(new URL("report.json",out),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report,null,2));if(report.status!=="PASS")process.exitCode=1;
}
