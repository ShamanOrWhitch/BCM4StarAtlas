import assert from "node:assert/strict";

// Execute the production course functions, not a duplicate mathematical model.
export function checkWarpCourse(source) {
  const start=source.indexOf("    function warpNormalizedTime(");
  const end=source.indexOf("    function tubeSectionBlend(",start);
  const angle=source.match(/function angleDifference\(a, b\) \{[\s\S]*?\n    \}/)?.[0];
  assert.ok(start>=0&&end>start&&angle,"production course functions");
  const duration=Number(source.match(/const WARP_DURATION = (\d+)/)?.[1]);
  assert.equal(duration,42);
  const f=new Function("WARP_DURATION",source.slice(start,end)+"\n"+angle+"\nreturn {warpSpeedMultiplier,warpCourseProgress,warpPilotSpeed,warpObstacleProgress,buildWarpCourse,warpLayerCrossing,angleDifference,warpLayerGeometry,warpHazardHit,warpBlockedSpans,warpSteerStep,advanceWarpLayer}")(duration);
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
      const geometry=f.warpLayerGeometry(layer,layer.at);
      if(geometry.gaps){
        const spans=f.warpBlockedSpans(geometry.gaps);
        assert.ok(spans.reduce((n,[lo,hi])=>n+Math.ceil((hi-lo)*32/(Math.PI*2)),0)<=34);
        for(let a=.009;a<Math.PI*2;a+=.031){
          const blocked=spans.some(([lo,hi])=>a>lo&&a<hi);
          assert.equal(blocked,f.warpHazardHit(layer,a,layer.at,0),"drawn and physical gate share the same opening");
        }
      }
      prior=layer;
    }
  }
  const layer={at:5,resolved:false};
  assert.equal(f.warpLayerCrossing(layer,4.9,4,0,1),null);
  assert.ok(Math.abs(f.warpLayerCrossing(layer,6,4,0,1)-.5)<1e-8);
  assert.ok(Math.abs(Math.abs(f.warpLayerCrossing(layer,6,4,Math.PI-.2,-Math.PI+.2))-Math.PI)<1e-8);
  assert.equal(f.warpLayerCrossing({...layer,resolved:true},6,4,0,1),null);
  const gate={type:"gate",at:10,safeAngle:0,gapHalf:.8,halfWindow:.12,resolved:false};
  assert.equal(f.advanceWarpLayer(gate,9.7,10.3,1.2,0,t=>t<9.94?1.2:0).hit,true);
  assert.equal(f.advanceWarpLayer(gate,10.3,10.4,0,0),null);
  const step=f.warpSteerStep(0,0,-1,1);
  for(const hz of [60,30,10]){
    let pose={angle:0,velocity:0};
    for(let i=0;i<hz;i++)pose=f.warpSteerStep(pose.angle,pose.velocity,-1,1/hz);
    assert.ok(Math.abs(f.angleDifference(pose.angle,step.angle))<1e-8);
  }
}
