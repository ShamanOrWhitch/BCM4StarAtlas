import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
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
