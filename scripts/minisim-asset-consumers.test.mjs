import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {inspect,readManifest} from "./minisim-asset-consumers.mjs";
const root=resolve(fileURLToPath(new URL("..",import.meta.url)));
test("PROCESS-A1: actual Arena T27 asset is registered with a task or runtime consumer",()=>{
 const r=inspect(root,readManifest(root));
 const p="mini-sim/first-planet/mesh/library/race_landmark/island_keep.glb";
 const row=r.files.find(x=>x.path===p);
 assert.ok(row,"actual T27 file exists");
 assert.notEqual(row.status,"unregistered","T27 is in the repository but has no consumer or stock task");
 assert.ok(row.source||row.task);
});
test("PROCESS-A1: every actual asset has a consumer or exact stock task",()=>{
 const r=inspect(root,readManifest(root));
 assert.deepEqual(r.errors,[]);
 assert.equal(r.unresolved.length,0,"unregistered actual assets: "+r.unresolved.slice(0,12).join(", "));
 assert.ok(r.files.length>=1000);
 console.log("[ASSET-GATE]",JSON.stringify(r.counts));
 const t27=r.files.find(x=>x.path.endsWith("/race_landmark/island_keep.glb"));
 assert.ok(["stock","literal","consumer"].includes(t27.status));if(t27.status==="stock")assert.equal(t27.task,"T27");
 assert.equal(r.files.filter(x=>x.path.includes("/race_hazards/")&&["literal","consumer"].includes(x.status)).length,12);
});
test("PROCESS-A1: new file in existing stock folder is rejected, stale consumer is rejected",()=>{
 const dir=mkdtempSync(resolve(tmpdir(),"bcm-assets-"));
 const put=(p,s="")=>{mkdirSync(dirname(resolve(dir,p)),{recursive:true});writeFileSync(resolve(dir,p),s)};
 try{
  const a="mini-sim/first-planet/mesh/library/race_landmark/a.glb",b=a.replace("a.glb","b.glb"),source="mini-sim/first-planet/src/game/world.ts";
  put(a);put(source,'const mesh = load("race_landmark/a.glb");');
  const empty={schema:1,groups:[]};
  assert.deepEqual(inspect(dir,empty).unresolved,[]);
  put(b);assert.deepEqual(inspect(dir,empty).unresolved,[b]);
  const stock={schema:1,groups:[{id:"T27",reason:"await wiring",status:"stock",files:[b]}]};
  assert.deepEqual(inspect(dir,stock).unresolved,[]);
  put(b.replace("b.glb","new.glb"));
  assert.deepEqual(inspect(dir,stock).unresolved,[b.replace("b.glb","new.glb")]);
  const dynamic={schema:1,groups:[{id:"T27",reason:"loader",status:"consumer",files:[b],consumer:{source,anchors:["nonexistentLoader("]}}]};
  assert.match(inspect(dir,dynamic).errors[0],/consumer evidence missing/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});


test("Dec09 verified byte aliases remain stock and stale equivalence is rejected",()=>{
 const dir=mkdtempSync(resolve(tmpdir(),"bcm-alias-"));
 const put=(p,s)=>{mkdirSync(dirname(resolve(dir,p)),{recursive:true});writeFileSync(resolve(dir,p),s);};
 try{
  const a="mini-sim/assets/mesh/one.glb",b="mini-sim/assets/mesh/duplicate.glb",source="mini-sim/assets/js/loader.js";
  put(a,"same");put(b,"same");put(source,'const file = "mesh/one.glb";');
  const manifest={schema:1,groups:[{id:"LIVE",status:"consumer",reason:"loader",files:[a],consumer:{source,anchors:['"mesh/one.glb"']}},{id:"SOURCE",status:"stock",reason:"source copy",files:[b]}],aliases:[{path:b,canonical:a}]};
  const result=inspect(dir,manifest);assert.deepEqual(result.errors,[]);assert.equal(result.files.find(row=>row.path===b).status,"stock");assert.equal(result.files.find(row=>row.path===b).aliasOf,a);
  put(b,"changed");assert.match(inspect(dir,manifest).errors.join("\n"),/stock alias bytes changed/);
  manifest.aliases=[{path:a,canonical:b}];assert.match(inspect(dir,manifest).errors.join("\n"),/invalid stock alias/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});


test("Dec09 authoring preview is a separate disposition, never a fake consumer",()=>{
 const dir=mkdtempSync(resolve(tmpdir(),"bcm-reference-"));
 const put=(p,s)=>{mkdirSync(dirname(resolve(dir,p)),{recursive:true});writeFileSync(resolve(dir,p),s);};
 try{
  const p="mini-sim/assets/mesh/example/shape_depth.png",doc="mini-sim/assets/mesh/example/README.txt",src="mini-sim/assets/js/loader.js";
  put(p,"png");put(doc,"Offline authoring preview, not a texture.");put(src,"const live = 1;");
  const manifest={schema:1,groups:[{id:"REF",status:"reference",reason:"offline render",reference:{kind:"authoring-preview",source:doc,anchors:["Offline authoring preview"]},files:[p]}]};
  const r=inspect(dir,manifest);assert.deepEqual(r.errors,[]);assert.equal(r.counts.reference,1);assert.equal(r.counts.consumer,0);assert.equal(r.counts.stock,0);
  put(src,'const texture = load("mesh/example/shape_depth.png");');
  assert.match(inspect(dir,manifest).errors.join("\n"),/reference has runtime literal/);
  put(src,"const live = 1;");put(doc,"changed");
  assert.match(inspect(dir,manifest).errors.join("\n"),/reference evidence missing/);
  put(doc,"Offline authoring preview, not a texture.");
  const model=p.replace("shape_depth.png","shape.glb");put(model,"model");manifest.groups[0].files.push(model);
  assert.match(inspect(dir,manifest).errors.join("\n"),/invalid authoring preview/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test("Dec09 unique basename lookup never credits ambiguous filenames",()=>{
 const dir=mkdtempSync(resolve(tmpdir(),"bcm-names-"));
 const put=(p,s)=>{mkdirSync(dirname(resolve(dir,p)),{recursive:true});writeFileSync(resolve(dir,p),s);};
 try{
  const a="mini-sim/assets/mesh/a/shape.glb",b=a.replace("/a/","/b/"),src="mini-sim/assets/js/loader.js";
  put(a,"a");put(src,'const mesh=load("shape.glb");');
  assert.deepEqual(inspect(dir,{schema:1,groups:[]}).unresolved,[]);
  put(b,"b");assert.deepEqual(inspect(dir,{schema:1,groups:[]}).unresolved,[a,b]);
  put(src,'const mesh=load("mesh/b/shape.glb");');assert.deepEqual(inspect(dir,{schema:1,groups:[]}).unresolved,[a]);
 }finally{rmSync(dir,{recursive:true,force:true})}
});


test("station LOD asset dispositions match real runtime and off-scene QA",()=>{
 const m=readManifest(root),r=inspect(root,m);
 const live="mini-sim/assets/mesh/ships/lod/unibomba_blue_off_lod1.glb";
 const rejected="mini-sim/assets/mesh/ships/lod/mik_emerald_off_lod1.glb";
 const candidate="mini-sim/assets/mesh/ships/lod/mik_emerald_off_sweep_candidate.glb";
 const archive="art/qa/station-lod/mik_emerald_off_rejected.glb";
 assert.equal(r.files.find(x=>x.path===live)?.status,"consumer");
 assert.equal(r.files.find(x=>x.path===live)?.task,"STATION-UNIBOMBA-LOD1");
 const source=readFileSync(resolve(root,"mini-sim/assets/js/mini-sim.js"),"utf8");
 for(const id of ["STATION-UNIBOMBA-LOD1","STATION-MIK-SWEEP-LIVE"]){
   const group=m.groups.find(g=>g.id===id);assert.ok(group);
   for(const anchor of group.consumer.anchors)assert.ok(source.includes(anchor),id+" missing runtime evidence: "+anchor);
 }
 assert.equal(r.files.find(x=>x.path===candidate)?.status,"consumer");
 assert.equal(r.files.find(x=>x.path===candidate)?.task,"STATION-MIK-SWEEP-LIVE");
 assert.equal(existsSync(resolve(root,rejected)),false,"rejected geometry must not be shipped as a live asset");
 assert.ok(!r.files.some(x=>x.path===archive));
 assert.equal(readFileSync(resolve(root,archive)).length,37332);
 assert.ok(!r.unresolved.includes(live)&&!r.unresolved.includes(candidate));
});
