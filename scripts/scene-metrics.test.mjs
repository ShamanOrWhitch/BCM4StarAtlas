import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {checkpoints,installMeter,summarize,compare} from "./scene-metrics.mjs";

test("frame boundaries include every pass, instancing and strips, not line triangles",async()=>{
  const queue=[];
  class GL {
    drawElements(){return 17;}
    drawArrays(){}
    drawArraysInstanced(){}
    getExtension(){return ext;}
  }
  const ext={drawElementsInstancedANGLE(){}};
  class Canvas { fillRect(){} }
  const context={window:{CanvasRenderingContext2D:Canvas,WebGLRenderingContext:GL},document:{hidden:false},requestAnimationFrame:f=>queue.push(f)};
  vm.runInNewContext("("+installMeter+")()",context);
  const gl=new GL();
  gl.getExtension("ANGLE_instanced_arrays");
  gl.getExtension("ANGLE_instanced_arrays");
  gl.drawArrays(4,0,12);
  const result=context.window.measureScene(2);
  queue.shift()(100);
  assert.equal(gl.drawElements(4,6,0,0),17);
  gl.drawArrays(1,0,9);
  gl.drawArraysInstanced(5,0,5,3);
  ext.drawElementsInstancedANGLE(6,6,0,0,2);
  new Canvas().fillRect();
  queue.shift()(120);
  queue.shift()(150);
  const samples=JSON.parse(JSON.stringify(await result));
  assert.deepEqual(samples,[{ms:20,calls:4,triangles:19,canvasDraws:1},{ms:30,calls:0,triangles:0,canvasDraws:0}]);
  assert.deepEqual(summarize(samples),{frameMs:25,p95Ms:30,calls:2,triangles:9.5,canvasDraws:.5});
});
test("comparison keeps missing scenes distinct from zero work and rejects mixed settings",()=>{
  const entry=n=>({stats:summarize([{ms:n,calls:1,triangles:5,canvasDraws:0}])});
  const a={config:{frames:10},scenes:{tower:entry(12),ring:entry(2)}};
  const b={config:a.config,scenes:{tower:entry(9),deck:entry(5)}};
  const rows=compare(a,b);
  assert.equal(rows[0].delta.frameMs,-3);
  assert.equal(rows[0].delta.calls,0);
  assert.equal(rows[1].delta,null);
  assert.equal(rows[2].delta,null);
  assert.throws(()=>compare(a,{...b,config:{frames:11}}));
  assert.throws(()=>summarize([]));
});

test("full comparison requires all 27 checkpoints even if both samples omit one",()=>{
  const config={routes:Object.keys(checkpoints)};
  const all=compare({config,scenes:{}},{config,scenes:{}});
  assert.equal(all.length,27);
  assert.ok(all.every(row=>row.delta===null));
  const warp={config:{routes:["warp"]},scenes:{}};
  assert.deepEqual(compare(warp,warp).map(row=>row.scene),["warp-map","warp-tube","asteroid","ring"]);
});

test("comparison rejects different window counts even with equal frame counts per window",()=>{
  const run=windows=>({config:{frames:20,windows,routes:["opus"]},scenes:{}});
  assert.throws(()=>compare(run(1),run(3)),/different browser/);
});

test("comparison ranks repeatable savings against the larger range and retains stalls",()=>{
  const run=means=>({config:{frames:2,windows:means.length},scenes:{tower:{
    rows:means.flatMap(ms=>[ms-1,ms+1].map(ms=>({ms,calls:1,triangles:2,canvasDraws:0}))),
    stats:{frameMs:means.reduce((a,b)=>a+b)/means.length}
  }}});
  const timing=(a,b)=>compare(run(a),run(b))[0].timing;
  const a=[110,100,120,100], b=[80,81,79,78];
  assert.equal(timing(a,b).before.medianMs,105);
  assert.equal(timing(a,b).savedMs,25.5);
  assert.equal(timing(a,b).verdict,"faster");
  assert.equal(timing(b,a).verdict,"slower");
  assert.equal(timing(a,[85,85,85,85]).verdict,"noise");
  const stall=timing(a,[70,900,72,74]);
  assert.equal(stall.verdict,"noise");
  assert.deepEqual(stall.after.means,[70,900,72,74]);
  assert.equal(timing([100],[10]).verdict,"repeat");
  const short=run(b);
  short.scenes.tower.rows.pop();
  assert.throws(()=>compare(run(a),short),/incomplete timing/);
});

test("direct asteroid entry cannot replace any of the four required Warp samples",()=>{
  const data={config:{routes:["asteroid-entry","warp"]},scenes:{}};
  assert.deepEqual(compare(data,data).map(row=>row.scene),
    ["asteroid-entry","warp-map","warp-tube","asteroid","ring"]);
});

test("diagnostics retain RAF dispatch delay and only overlapping GL operations",async()=>{
  const {installDiagnostics,stalls}=await import("./scene-metrics.mjs");
  let time=85;
  class GL { compileShader(i){time+=10;return i;} }
  const w={WebGLRenderingContext:GL};
  vm.runInNewContext("("+installDiagnostics+")()",{window:w,performance:{now:()=>time}});
  const gl=new GL();
  assert.equal(gl.compileShader(1),1);
  assert.equal(w.sceneOperations.length,0);
  w.recordOperations=true;
  assert.equal(gl.compileShader(2),2);
  time=500;
  gl.compileShader(3);
  const slow=stalls([{ms:249,stamp:90,callback:91},{ms:300,stamp:400,callback:418}],w.sceneOperations);
  assert.equal(slow.length,1);
  assert.equal(slow[0].dispatchMs,18);
  assert.equal(slow[0].operations.length,1);
  assert.equal(slow[0].operations[0].start,95);
});
