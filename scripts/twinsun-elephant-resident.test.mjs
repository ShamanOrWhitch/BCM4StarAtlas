// Imported Arena asset: validate the actual exported GLB, not just its manifest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const assets = new URL('../mini-sim/assets/mesh/twinsun_characters_test/', import.meta.url);
const glb = readFileSync(new URL('elephant_resident.glb', assets));
const manifest = JSON.parse(readFileSync(new URL('manifest.json', assets), 'utf8'));
const jsonLength = glb.readUInt32LE(12);
const doc = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
const sha256 = b => createHash('sha256').update(b).digest('hex');

test('Arena Ganesha export is lossless and lightweight', () => {
  assert.equal(glb.toString('ascii',0,4),'glTF');
  assert.equal(glb.readUInt32LE(4),2);
  assert.equal(glb.readUInt32LE(8),glb.length);
  assert.equal(sha256(glb),'8f70768dc05a248c9581024aabc58f860dcd0262e55257364910d611fbf78945');
  assert.equal(sha256(readFileSync(new URL('elephant_resident.png',assets))),'bb3516f90a4320ac6658a80a9130eeb781559e84032c957aaf7a68b93ba3ffa7');
  const tris=doc.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+doc.accessors[p.indices].count/3,0);
  assert.equal(tris,2248);
  assert.equal(doc.nodes.length,23);
  assert.deepEqual(manifest.elephant_resident,{triangles:tris,parts:doc.nodes.length});
});

test('Ganesha is grounded, articulated and has a vertex-color-only material budget', () => {
  const names=new Map(doc.nodes.map((n,i)=>[n.name,{...n,i}]));
  for(const [parent,children] of Object.entries({
    head:['ear_L','ear_R','trunk'],
    arm_L_upper:['arm_L_lower'],arm_R_upper:['arm_R_lower'],
    arm_L_lower:['hand_L'],arm_R_lower:['hand_R'],
    leg_L_upper:['leg_L_lower'],leg_R_upper:['leg_R_lower'],
    leg_L_lower:['foot_L'],leg_R_lower:['foot_R']
  })) {
    assert.ok(names.has(parent),parent);
    for(const c of children) {
      assert.ok(names.has(c),c);
      assert.ok(names.get(parent).children.includes(names.get(c).i),parent+' -> '+c);
      assert.ok(names.get(c).extras.joint,c+' needs joint metadata');
    }
  }
  let minY=Infinity,maxY=-Infinity;
  const visit=(i,parentY=0)=>{
    const n=doc.nodes[i];
    const y=parentY+(n.translation?.[1]??0);
    for(const p of doc.meshes[n.mesh]?.primitives??[]) {
      const pos=doc.accessors[p.attributes.POSITION];
      minY=Math.min(minY,y+pos.min[1]);maxY=Math.max(maxY,y+pos.max[1]);
      assert.ok(p.attributes.COLOR_0!==undefined);
      assert.equal(p.attributes.TEXCOORD_0,undefined);
    }
    for(const c of n.children??[])visit(c,y);
  };
  for(const n of doc.scenes[doc.scene??0].nodes)visit(n);
  assert.ok(Math.abs(minY)<1e-5);
  assert.ok(Math.abs(maxY-2.09)<1e-5);
  assert.equal(doc.images,undefined);
});
