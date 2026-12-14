import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readLiveRoom, installMoveObserver, pressObserved} from '../tools/planet-lab/supaflex-live-input.mjs';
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
function fixture(){
  const board={state:'play',ticks:12,rooms:{at:1}};
  const game={state:{hack:{board}},hackMove(dir,extra){assert.equal(this,game);if(dir==='error')throw Error('original');board.ticks++;return extra??dir;}};
  const scope={window:{__BCM_ORBIS_QA__:{game}}};
  const run=(fn,args)=>vm.runInNewContext('('+fn.toString()+')(args)',{...scope,args});
  run(installMoveObserver);return {board,game,run,scope};
}
test('observer preserves real move receiver, return, exceptions, and counts directions separately',()=>{
  const {game,board,run,scope}=fixture();const wrapped=game.hackMove;run(installMoveObserver);assert.equal(game.hackMove,wrapped);
  assert.equal(game.hackMove('R',42),42);assert.equal(game.hackMove('W'),'W');assert.throws(()=>game.hackMove('error'),/original/);
  assert.equal(board.ticks,14);assert.equal(scope.window.__BCM_QA_HACK_MOVES.counts.R,1);assert.equal(scope.window.__BCM_QA_HACK_MOVES.counts.W,1);
  game.state.hack.wavePaused=true;game.hackMove('R');assert.equal(scope.window.__BCM_QA_HACK_MOVES.counts.R,1);
});
test('gravity tick cannot acknowledge an arrow; real direction acknowledges and releases',async()=>{
  for(const fail of [false,true]){
    const {game,run}=fixture(),events=[];
    const page={evaluate:async(fn,arg)=>run(fn,arg),keyboard:{async down(k){events.push('down:'+k)},async up(k){events.push('up:'+k)}},async waitForFunction(fn,args,options){events.push('observe');assert.equal(options.timeout,1500);assert.equal(run(fn,args),false);game.hackMove('W');assert.equal(run(fn,args),false);if(fail)throw Error('timeout');game.hackMove('R');assert.equal(run(fn,args),true);}};
    const call=pressObserved(page,'ArrowRight',{k:2,board:{ticks:12}},'R');if(fail)await assert.rejects(call,/timeout/);else assert.equal(await call,true);
    assert.deepEqual(events,['down:ArrowRight','observe','up:ArrowRight']);
  }
});
test('stale snapshot sends no key; a room change without a requested move does not count',async()=>{
  const {board,run}=fixture(),events=[];
  const page={evaluate:async(fn,arg)=>run(fn,arg),keyboard:{async down(k){events.push(k)},async up(k){events.push('up:'+k)}},async waitForFunction(fn,args){board.rooms.at=2;assert.equal(run(fn,args),true);}};
  assert.equal(await pressObserved(page,'ArrowRight',{k:2,board:{ticks:11}},'R'),false);assert.deepEqual(events,[]);
  assert.equal(await pressObserved(page,'ArrowRight',{k:2,board:{ticks:12}},'R'),false);assert.deepEqual(events,['ArrowRight','up:ArrowRight']);
});
test('wait action requires actual idle step without keyboard input',async()=>{
  const {game,run}=fixture();const page={evaluate:async(fn,arg)=>run(fn,arg),keyboard:{async down(){assert.fail('no key')},async up(){assert.fail('no key')}},async waitForFunction(fn,args){assert.equal(run(fn,args),false);game.hackMove('W');assert.equal(run(fn,args),true);}};
  assert.equal(await pressObserved(page,null,{k:2,board:{ticks:12}},'W'),true);
});

test('visible proved deadlock interrupts a held move without falsely acknowledging it',async()=>{
  const {run,scope}=fixture(),events=[];
  let message='Нет прогресса. Можно начать комнату заново.',visible=true;
  scope.window.document={querySelector:()=>({textContent:message,getClientRects:()=>visible?[{}]:[]})};
  const page={evaluate:async(fn,arg)=>run(fn,arg),keyboard:{async down(k){events.push('down:'+k)},async up(k){events.push('up:'+k)}},async waitForFunction(fn,args){
    assert.equal(run(fn,args),false);message='Тупик: из этой позиции выхода нет.';visible=false;assert.equal(run(fn,args),false);visible=true;assert.equal(run(fn,args),true);
  }};
  assert.equal(await pressObserved(page,'ArrowRight',{k:2,board:{ticks:12}},'R'),false);
  assert.deepEqual(events,['down:ArrowRight','up:ArrowRight']);
});
