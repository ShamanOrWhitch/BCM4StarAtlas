import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readLiveRoom, pressObserved} from '../tools/planet-lab/supaflex-live-input.mjs';
test('live room crop retains occupied relay masks, local bomb and falling coordinates',()=>{
  const matrix = v => Array.from({length:3},()=>Array(8).fill(v));
  const makeSide=()=>({cells:matrix(' '),plates:matrix(false),doors:matrix(false),relayPlates:matrix(false),relayDoors:matrix(false)});
  const sides=[makeSide(),makeSide()]; sides[1].cells[1][5]='o';sides[1].relayPlates[1][5]=true;sides[0].cells[1][6]='Q';sides[0].relayDoors[1][6]=true;sides[0].cells[1][7]='G';
  const board={rooms:{order:[0,1],at:1,cols:2,rw:4,rh:3,got:[2,1],need:[2,3],roll:[false,true]},sides,player:{side:0,x:4,y:1},state:'play',ticks:12,falling:new Set(['1:5:1','0:0:1']),mobs:[],bombs:[{s:0,x:6,y:2,t:2}],phase:4};
  const actual=vm.runInNewContext('('+readLiveRoom.toString()+')()', {window:{__BCM_ORBIS_QA__:{game:{state:{hack:{board}}}}}});
  assert.equal(actual.k,2);assert.equal(actual.board.cores,1);assert.equal(actual.board.need,3);assert.equal(actual.board.player.x,0);
  assert.equal(actual.board.sides[1].relayPlates[1][1],true);assert.equal(actual.board.sides[1].cells[1][1],'o');assert.equal(actual.board.sides[0].relayDoors[1][2],true);assert.equal(actual.board.sides[0].cells[1][3],'E');
  assert.equal(actual.board.bombs[0].x,2);assert.equal(actual.board.falling.join(','),'1:1:1');
  actual.board.sides[1].relayPlates[1][1]=false;assert.equal(sides[1].relayPlates[1][5],true);
});
test('real key waits for observed board tick and releases on both success and timeout',async()=>{
  for(const fail of [false,true]){
    const events=[]; const page={async evaluate(){return {ticks:12,room:2};},keyboard:{async down(k){events.push('down:'+k)},async up(k){events.push('up:'+k)}},async waitForFunction(fn,args,options){events.push('observe');assert.deepEqual(args,{ticks:12,room:2});assert.equal(options.timeout,1000);const run=(ticks,at)=>vm.runInNewContext('('+fn.toString()+')({ticks:12,room:2})',{window:{__BCM_ORBIS_QA__:{game:{state:{hack:{board:{ticks,rooms:{at},state:'play'}}}}}}});assert.equal(run(12,1),false);assert.equal(run(13,1),true);assert.equal(run(12,2),true);if(fail)throw Error('timeout');}};
    const call=pressObserved(page,'ArrowRight',{k:2,board:{ticks:12}});if(fail)await assert.rejects(call,/timeout/);else await call;
    assert.deepEqual(events,['down:ArrowRight','observe','up:ArrowRight']);
  }
});

test('a changed board is replanned without sending a stale key',async()=>{
  const page={async evaluate(){return {ticks:13,room:2};},keyboard:{async down(){assert.fail('stale key');}}};
  assert.equal(await pressObserved(page,'ArrowRight',{k:2,board:{ticks:12}}),false);
});
