// Owner 17.12 (Twinsun slow, worst in Brave): parked ships draw as one mesh per material.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const THREE = await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
const { buildHullProxy, proxyGeometries, syncHullProxy } = await import("../mini-sim/first-planet/src/game/island/hull-proxy.ts");

function hull(parts, materials) {
  const root = new THREE.Group();
  for (let i = 0; i < parts; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), materials[i % materials.length]);
    mesh.position.set(i * 2, 0, 0);
    root.add(mesh);
  }
  return root;
}
const meshes = root => { let n = 0; root.traverse(o => { if (o.isMesh) n++; }); return n; };
const box = root => new THREE.Box3().setFromObject(root);

test("a 24-part hull with 3 materials becomes 3 meshes with the same bounds and materials", () => {
  const mats = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial()];
  const pivot = new THREE.Group();
  pivot.position.set(30, 14, -50);
  pivot.rotation.y = 0.4;
  const h = hull(24, mats);
  h.scale.setScalar(0.5);
  pivot.add(h);
  assert.equal(meshes(h), 24);
  const proxy = buildHullProxy(h, pivot);
  assert.ok(proxy);
  assert.equal(proxy.children.length, 3);
  assert.deepEqual(new Set(proxy.children.map(m => m.material)), new Set(mats), "same material objects, no copies");
  pivot.add(proxy);
  pivot.updateMatrixWorld(true);
  const a = box(h), b = box(proxy);
  for (const k of ["min", "max"]) for (const axis of ["x", "y", "z"]) assert.ok(Math.abs(a[k][axis] - b[k][axis]) < 1e-4, `${k}.${axis}`);
  const verts = proxy.children.reduce((s, m) => s + m.geometry.getAttribute("position").count, 0);
  assert.equal(verts, 24 * 24);
  assert.equal(proxyGeometries(proxy).length, 3);
});

test("a mirrored part keeps its outward faces", () => {
  const pivot = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.scale.x = -1;
  const h = new THREE.Group(); h.add(mesh); pivot.add(h);
  const proxy = buildHullProxy(h, pivot);
  const g = proxy.children[0].geometry, pos = g.getAttribute("position"), idx = g.index;
  const v = i => new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i));
  for (let t = 0; t < idx.count; t += 3) {
    const [p0, p1, p2] = [v(t), v(t + 1), v(t + 2)];
    const n = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0));
    const c = p0.clone().add(p1).add(p2).divideScalar(3);
    assert.ok(n.dot(c) > 0, `triangle ${t / 3} faces inward`);
  }
});

test("skinned hulls are left alone", () => {
  const pivot = new THREE.Group(), h = new THREE.Group();
  const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  h.add(skinned); pivot.add(h);
  assert.equal(buildHullProxy(h, pivot), null);
});

test("the proxy stands in while parked and hides once the hull is boarded", () => {
  const pivot = new THREE.Group(), bike = new THREE.Group();
  const h = hull(5, [new THREE.MeshStandardMaterial()]);
  pivot.add(h);
  const proxy = buildHullProxy(h, pivot); pivot.add(proxy);
  const entry = { pivot, hull: h, proxy };
  syncHullProxy(entry);
  assert.equal(h.visible, false); assert.equal(proxy.visible, true);
  pivot.remove(h); h.visible = true; bike.add(h);
  syncHullProxy(entry);
  assert.equal(h.visible, true, "boarded hull stays visible"); assert.equal(proxy.visible, false);
});

test("the island wires proxies into every parked ship except Max Hog and syncs each frame", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  assert.equal(src.match(/standIn\(parked\[parked\.length - 1\]\)/g)?.length, 2, "pads and showcase");
  assert.match(src, /if \(entry\.driveController\) return;/);
  assert.match(src, /forEach\(syncHullProxy\)/);
});

test("distant parked hull reduces triangles without replacing boarding geometry or flickering",async()=>{
  const {parkedDetail}=await import("../mini-sim/first-planet/src/game/island/parked-detail.ts");
  const pivot=new THREE.Group(), hull=new THREE.Group();
  const original=new THREE.SphereGeometry(2,96,48);
  const count=original.index.count;
  hull.add(new THREE.Mesh(original,new THREE.MeshStandardMaterial()));
  pivot.add(hull);
  pivot.position.set(100,0,0);
  const proxy=buildHullProxy(hull,pivot);
  pivot.add(proxy);
  assert.deepEqual(await parkedDetail(proxy,()=>false),[]);
  const updates=await parkedDetail(proxy,()=>true);
  assert.equal(updates.length,1);
  const g=proxy.children[0].geometry;
  const eye=x=>updates[0](new THREE.Vector3(x,0,0));
  eye(100);
  assert.equal(g.drawRange.count,count);
  eye(130);
  const distant=g.drawRange.count;
  assert.ok(distant>0 && distant<count*.85);
  assert.equal(g.drawRange.start,count);
  eye(118);
  assert.equal(g.drawRange.count,distant);
  eye(110);
  assert.equal(g.drawRange.start,0);
  assert.equal(g.drawRange.count,count);
  eye(118);
  assert.equal(g.drawRange.count,count);
  assert.equal(original.index.count,count);
  assert.equal(original.drawRange.count,Infinity);
});
