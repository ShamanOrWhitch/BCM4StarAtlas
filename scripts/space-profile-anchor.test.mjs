import test from 'node:test';
import assert from 'node:assert/strict';
import {instrumentOrdinaryDraw} from './lib/space-profile-anchor.mjs';
const source = tactical => `function render(){
    if (!deepSpaceCustomRendered && showUnderlyingScene) {
${tactical ? '      if(tactics.active && tacticalAvailable()) tacticalRender();\n      else renderer.render(scene, camera);' : '      renderer.render(scene, camera);'}
    }
    requestAnimationFrame(render);
  }`;
function run(tactical, active, available, custom, underlying) {
  const calls=[];
  const profile={draw(){calls.push('draw')},skip(reason){calls.push(reason)},end(){calls.push('end')}};
  const render = new Function('__profile','tactics','tacticalAvailable','tacticalRender','deepSpaceCustomRendered','showUnderlyingScene','requestAnimationFrame',instrumentOrdinaryDraw(source(tactical))+'\nreturn render;')(profile,{active},()=>available,()=>calls.push('tactical'),custom,underlying,()=>calls.push('raf'));
  render();return calls;
}
test('legacy and current ordinary draw counted exactly once',()=>{
  assert.deepEqual(run(false,false,false,false,true),['draw','end','raf']);
  assert.deepEqual(run(true,false,true,false,true),['draw','end','raf']);
  assert.deepEqual(run(true,true,false,false,true),['draw','end','raf']);
});
test('tactical, custom and hidden frames are not counted as ordinary draws',()=>{
  assert.deepEqual(run(true,true,true,false,true),['tactical','tactical-renderer','end','raf']);
  assert.deepEqual(run(true,true,true,true,true),['custom-renderer','end','raf']);
  assert.deepEqual(run(true,true,true,false,false),['underlying-hidden','end','raf']);
});
test('unknown or duplicate anchors fail instead of silently dropping profiling',()=>{
  assert.throws(()=>instrumentOrdinaryDraw('broken'),/anchor changed/);
  assert.throws(()=>instrumentOrdinaryDraw(source(true)+source(true)),/anchor changed/);
});
