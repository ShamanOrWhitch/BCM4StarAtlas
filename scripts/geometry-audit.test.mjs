import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {auditGLB} from "../tools/geometry-audit/glb.mjs";
function fixture(nodes){
  const bin=Buffer.alloc(36);[0,0,0,1,0,0,0,1,0].forEach((n,i)=>bin.writeFloatLE(n,i*4));
  const spec={asset:{version:"2.0"},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes:[{name:"panel",primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3"}]};
  let js=Buffer.from(JSON.stringify(spec));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);
  const out=Buffer.alloc(28+js.length+bin.length);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(js.length,12);out.writeUInt32LE(0x4e4f534a,16);js.copy(out,20);out.writeUInt32LE(bin.length,20+js.length);out.writeUInt32LE(0x004e4942,24+js.length);bin.copy(out,28+js.length);return out;
}
test("duplicate triangles across actual scene nodes are located; separated panels are not",()=>{
 const r=auditGLB(fixture([{name:"roof",mesh:0},{name:"roof-copy",mesh:0},{name:"raised",mesh:0,translation:[0,0,.02]}]));
 assert.equal(r.triangles,3);assert.equal(r.duplicates,1);assert.equal(r.findings[0].first.node,"roof");assert.equal(r.findings[0].second.node,"roof-copy");assert.deepEqual(r.findings[0].center,[1/3,1/3,0]);
});
test("real stock sample GLBs are readable with no unsupported primitives",()=>{
 for(const path of ["mini-sim/assets/mesh/ships/xxsmall/opal_jet/opal_jet_teal_flight.glb","mini-sim/assets/mesh/ships/small/calico_shipit/shipit_black_flight.glb","mini-sim/first-planet/mesh/library/desert_details/cairn_low.glb"]){
  const r=auditGLB(readFileSync(new URL("../"+path,import.meta.url)));
  assert.ok(r.triangles>0,path);assert.deepEqual(r.skipped,[],path);
 }
});
