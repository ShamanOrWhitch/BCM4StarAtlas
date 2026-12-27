// 26.12.2026: on Opus the landing pad was half buried, its edge up to 1.8 m under the sand
// (Pearce 1.05 m, Twinsun 0.9 m, Akenat 0.56 m). The ground must stay under the slab everywhere.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const ISLAND = "../mini-sim/first-planet/src/game/island/";
const terrain = await import(ISLAND + "terrain.ts");
const { applyLayout } = await import(ISLAND + "layout.ts");
const { planetLook } = await import(ISLAND + "planet.ts");

for (const planet of ["first", "akenat", "fable", "opus", "pearce", "ioki"]) {
  test(`${planet}: no ground above the landing pad, and a walkable slope around it`, () => {
    terrain.setRelief(planetLook(planet).relief);
    applyLayout(planet);
    const { x, z } = terrain.PAD;
    const top = terrain.groundY(x, z) + 0.05;
    let steepest = 0;
    for (let i = 0; i < 72; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)];
      // surfaceY is the drawn triangle, not only the height formula.
      for (let r = 0; r <= 6.6; r += 0.6) {
        const y = terrain.surfaceY(x + c * r, z + s * r);
        assert.ok(y < top, `ground ${(y - top).toFixed(2)} m above the slab at ${r.toFixed(1)} m`);
        assert.ok(y > top - 0.3, `the slab hangs ${(top - y).toFixed(2)} m over the ground at ${r.toFixed(1)} m`);
      }
      for (let r = 7; r < 15; r += 0.5) {
        const rise = terrain.groundY(x + c * (r + 0.5), z + s * (r + 0.5)) - terrain.groundY(x + c * r, z + s * r);
        steepest = Math.max(steepest, Math.abs(rise) / 0.5);
      }
    }
    assert.ok(steepest < 1.2, `the apron is a wall: slope ${steepest.toFixed(2)}`);
  });
}

test("ground culling retains exact triangles on camera edges and restores the entire grid",async()=>{
  const THREE=await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
  const {groundWindow}=await import(ISLAND+"ground-window.ts");
  // A non-divisible grid checks the small patches on the last row and column.
  const n=19, geo=new THREE.PlaneGeometry(38,38,n,n);
  const original=geo.index.array.slice(), positions=geo.attributes.position;
  const update=groundWindow(geo,n);
  const view=new THREE.OrthographicCamera(-4,4,4,-4,.1,80);
  const frustum=new THREE.Frustum();
  const visible=(x,y,zoom)=>{
    view.position.set(x,y,25);
    view.zoom=zoom;
    view.updateProjectionMatrix();
    view.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse));
    update(frustum);
    const version=geo.index.version;
    update(frustum);
    assert.equal(geo.index.version,version,"stationary camera should not re-upload the index");
    return geo.index.array.slice(0,geo.drawRange.count);
  };
  const triangles=array=>{
    const set=new Set();
    for(let i=0;i<array.length;i+=3)set.add(array.slice(i,i+3).join(","));
    return set;
  };
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
  for(const [x,y] of [[-15,15],[0,0],[16,-16],[30,30]]){
    const shown=triangles(visible(x,y,1));
    assert.ok(shown.size<original.length/3);
    for(let i=0;i<original.length;i+=3){
      const corners=[a,b,c].map((v,j)=>v.fromBufferAttribute(positions,original[i+j]));
      if(frustum.intersectsBox(new THREE.Box3().setFromPoints(corners))){
        assert.ok(shown.has(original.slice(i,i+3).join(",")),"a visible triangle disappeared");
      }
    }
  }
  const all=visible(0,0,.1);
  assert.equal(all.length,original.length);
  assert.deepEqual(triangles(all),triangles(original));
  assert.equal(geo.attributes.position,positions);
});

test("a small orthographic view does not submit a whole 8x8 tile and uploads only drawn indices",async()=>{
  const THREE=await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
  const {groundWindow}=await import(ISLAND+"ground-window.ts");
  const geo=new THREE.PlaneGeometry(16,16,16,16);
  const submit=groundWindow(geo,16);
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,30);
  camera.position.set(-6,6,10);
  camera.updateMatrixWorld();
  submit(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)));
  assert.equal(geo.drawRange.count,4*4*6);
  assert.deepEqual(geo.index.updateRanges,[{start:0,count:geo.drawRange.count}]);
});
