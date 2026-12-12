import assert from "node:assert/strict";

// Execute the production course functions, not a duplicate mathematical model.
export function checkWarpCourse(source) {
  const start=source.indexOf("    function warpNormalizedTime(");
  const end=source.indexOf("    function tubeSectionBlend(",start);
  const angle=source.match(/function angleDifference\(a, b\) \{[\s\S]*?\n    \}/)?.[0];
  assert.ok(start>=0&&end>start&&angle,"production course functions");
  const duration=Number(source.match(/const WARP_DURATION = (\d+)/)?.[1]);
  assert.equal(duration,42);
  const f=new Function("WARP_DURATION",source.slice(start,end)+"\n"+angle+"\nreturn {warpSpeedMultiplier,warpCourseProgress,warpPilotSpeed,warpObstacleProgress,buildWarpCourse,warpLayerCrossing,angleDifference,warpLayerGeometry,warpHazardHit}")(duration);
  assert.equal(f.warpSpeedMultiplier(0),4);
  assert.equal(f.warpSpeedMultiplier(42),24);
  assert.equal(f.warpPilotSpeed(42,true,1),30);
  assert.equal(f.warpCourseProgress(0),0);
  assert.equal(f.warpObstacleProgress(42),1);
  for(let t=0;t<42;t++){
    assert.ok(f.warpSpeedMultiplier(t+1)>f.warpSpeedMultiplier(t));
    assert.ok(f.warpPilotSpeed(t,false,.68)>=4&&f.warpPilotSpeed(t,false,1.34)<=24);
    assert.ok(f.warpPilotSpeed(t,true,1.34)<=30);
  }
  const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let seed=1;seed<=32;seed++){
    const layers=f.buildWarpCourse(rng(seed));
    assert.equal(layers.length,24);
    assert.deepEqual(layers,f.buildWarpCourse(rng(seed)));
    assert.equal(new Set(layers.map(l=>l.type)).size,8);
    let prior={at:0,safeAngle:Math.PI/2,progress:0};
    for(const layer of layers){
      assert.ok(layer.at>prior.at&&layer.at<42&&layer.progress>prior.progress);
      assert.ok(Math.abs(f.angleDifference(layer.safeAngle,prior.safeAngle))<=2.2*(layer.at-prior.at),"reachable steering");
      if(layer.type==="sweeper"){
        const sweep=layer.sweepAngle+layer.at*layer.sweepSpeed;
        assert.ok(Math.min(Math.abs(f.angleDifference(layer.safeAngle,sweep)),Math.abs(f.angleDifference(layer.safeAngle,sweep+Math.PI)))>layer.obstacleWidth);
      }
      if(layer.type==="spikes"||layer.type==="driftSpikes")assert.ok(layer.blockedAngles.every(a=>Math.abs(f.angleDifference(a,layer.safeAngle))>layer.obstacleWidth));
      if(layer.type!=="boost"&&layer.type!=="launcher")for(let k=0;k<=8;k++){
        const t=layer.at-layer.halfWindow+2*layer.halfWindow*k/8;
        assert.equal(f.warpHazardHit(layer,layer.safeAngle,t),false,"reachable throughout obstacle depth");
      }
      if(layer.type==="splitGate")assert.equal(f.warpHazardHit(layer,layer.alternateAngle,layer.at),false);
      prior=layer;
    }
  }
  const layer={at:5,resolved:false};
  assert.equal(f.warpLayerCrossing(layer,4.9,4,0,1),null);
  assert.ok(Math.abs(f.warpLayerCrossing(layer,6,4,0,1)-.5)<1e-8);
  assert.ok(Math.abs(Math.abs(f.warpLayerCrossing(layer,6,4,Math.PI-.2,-Math.PI+.2))-Math.PI)<1e-8);
  assert.equal(f.warpLayerCrossing({...layer,resolved:true},6,4,0,1),null);
}
