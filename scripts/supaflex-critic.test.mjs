// SupaFlex critic bot (tools/supaflex/critic.mjs): the rooms it plays are the tower board's own, it plays by the board's
// rules and wins a plain room, and it tells a dead end (the room can no longer be won) from a room it did not understand.
import test from "node:test";
import assert from "node:assert/strict";
import { boardRooms, playRoom, PROFILES, rng } from "../tools/supaflex/critic.mjs";

const core = await import("../mini-sim/first-planet/src/game/supaflex/core.ts");

test("the critic cuts a tower board into its 25 rooms, each named and won by its own solution", () => {
  for (const seed of [1, 2, 3]) {
    const rooms = boardRooms(seed);
    assert.equal(rooms.length, 25);
    for (const r of rooms) {
      assert.notEqual(r.id, "?", `seed ${seed} room ${r.k} is not a known template`);
      let b = core.createBoard(r);
      for (const d of r.solution) b = core.move(b, d);
      assert.equal(b.state, "won", `seed ${seed} room ${r.k} (${r.id}) is not won by its own solution`);
    }
  }
});

test("the medium player wins the first plain room of a tower board by play, not by its solution", () => {
  const room = boardRooms(1).find((r) => r.stage === 0 && !/[bdskrw]/.test(r.sides.join("").replace(/[#.o*E@ _O]/g, "")));
  assert.ok(room, "a plain board room");
  const res = playRoom(room, PROFILES.medium, rng(1));
  assert.equal(res.won, true, JSON.stringify(res));
  assert.ok(res.moves > 0);
});

test("a room that can no longer be won is a dead end; the bot gives up", () => {
  // The chip is behind a rock that cannot be pushed (a chip, not an empty cell, is beyond it).
  const res = playRoom({ sides: [["#######", "#@ o*E#", "#######"], null], solution: [] }, PROFILES.medium, rng(2));
  assert.equal(res.won, false);
  assert.equal(res.gaveUp, true);
  assert.ok(res.deadEnds >= 1, JSON.stringify(res));
});

const { createProgressHint } = await import("../mini-sim/first-planet/src/game/supaflex/input.ts");

test("first two rooms are mob-free for all ten critic seeds", () => {
  for (let seed = 1; seed <= 10; seed++) for (const room of boardRooms(seed).slice(0, 2)) {
    const b = core.createBoard(room);
    assert.equal(b.mobs.length, 0, `seed ${seed}, room ${room.k}`);
    for (const d of room.solution) core.move(b, d);
    assert.equal(b.state, "won");
  }
});

test("stuck hint uses useful progress, not movement; resets on restart and exit", () => {
  const b = core.createBoard({sides: [["#######", "#@ * E#", "#######"], null]});
  const hint = createProgressHint();
  assert.equal(hint(b, 0), false);
  core.move(b, "R"); core.move(b, "L");
  assert.equal(hint(b, 19999), false);
  assert.equal(hint(b, 20000), true);
  core.move(b, "R"); core.move(b, "R");
  assert.equal(hint(b, 21000), false);
  assert.equal(hint(b, 41000), true);
  b.phase = b.ticks;
  assert.equal(hint(b, 41001), false);
  assert.equal(hint(null, 60000), false);
});


// BUG-070: g3-26036 is initially solvable, but legal play can reach a true deadlock.
test("BUG-070 g3-26036: a reachable proven deadlock has a restart signal", async () => {
  const {GENERATED}=await import("../mini-sim/first-planet/src/game/supaflex/levels-generated.ts");
  const {solve}=await import("../tools/supaflex/solve.mjs");
  const room=GENERATED.find(r=>r.id==="g3-26036");
  assert.ok(room);
  const original=core.createBoard(room);
  for(const d of room.solution)core.move(original,d);
  assert.equal(original.state,"won","the original start is NOT an impossible level");
  const b=core.createBoard(room);
  for(const d of "DDRRRURUUR")core.move(b,d);
  assert.equal(b.state,"play","legal route, neither caught nor won");
  const proof=solve(null,30000,b);
  assert.equal(proof.path,null,"the reached position is insoluble");
  assert.ok(proof.states<=30000,"search must exhaust, not hit its cap");
  const hint=createProgressHint();
  hint(b,0);
  assert.equal(hint(b,20000),true,"the restart hint must appear after no progress");
  const scan=core.createDeadlockScan?.(b,30000);
  const verdict=scan?.advance(30000);
  assert.equal(verdict?.status ?? "unreported","deadlock","proof exhausted "+proof.states+" states, game still reports "+b.state);
  assert.ok(verdict.states < proof.states, "runtime search must not explore redundant time/motion variants: "+verdict.states+" vs "+proof.states);
  console.log("[SUPAFLEX-PROOF-STATES]",JSON.stringify({room:room.id,independent:proof.states,runtime:verdict.states}));
});
test("BUG-070 critic reports wins, not rooms abandoned",async()=>{
  const {critique}=await import("../tools/supaflex/critic.mjs");
  const rooms=boardRooms(1);
  const runs=rooms.map((r,i)=>({profile:"medium",seed:1,...r,won:i<22,gaveUp:i>=22,firstTry:i<22,tries:1,catches:{rock:0,mob:0,blast:0},mobs:{},stuck:0,deadEnds:0,unknownEnds:0,winMoves:r.solution.length}));
  const md=critique(runs,[1]);
  assert.match(md,/\| средний \| 0 из 1 \| 22\.0 \|/);
  assert.match(md,/\| плата \| 1–6 \| 100% \|/);
});


test("BUG-070: all mob, mirrored and swapped room certificates replay with the actual rules", async()=>{
  const {TEMPLATES,variant}=await import("../mini-sim/first-planet/src/game/supaflex/levels.ts");
  let checked=0;
  for(const t of TEMPLATES)for(const m of [false,true])for(const sw of [false,true]){
    if(sw&&!t.sides[1])continue;
    const v=variant(t,m,sw),b=core.createBoard(v);
    for(const d of v.solution)core.move(b,d);
    assert.equal(b.state,"won",v.id);checked++;
  }
  assert.ok(checked>=234);
  for(let seed=1;seed<=10;seed++)for(const room of boardRooms(seed).slice(0,2))assert.ok(room.solution.length<=20,room.id);
});
test("BUG-070: exact room scan is bounded, read-only, and restart clears a proven warning",async()=>{
  const {GENERATED}=await import("../mini-sim/first-planet/src/game/supaflex/levels-generated.ts");
  const {createDeadlockMonitor}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const {compose,variant}=await import("../mini-sim/first-planet/src/game/supaflex/levels.ts");
  const t=GENERATED.find(r=>r.id==="g3-26036"),v=variant(t,false,false);
  const level=compose(Array.from({length:25},()=>v),"test","test");
  const b=core.createBoard(level);
  // Win the first room, then use the same proven bad route in the next.
  for(const d of v.solution)core.move(b,d);
  assert.equal(b.rooms.at,1);
  const initial=JSON.stringify(b);
  for(const d of "DDRRRURUUR")core.move(b,d);
  assert.equal(b.state,"play");
  const after=JSON.stringify(b);
  assert.equal(core.createDeadlockScan(b,1).advance(100).status,"unknown");
  const monitor=createDeadlockMonitor();
  assert.deepEqual(monitor(b,0),{warning:false,deadlock:false});
  let verdict=monitor(b,3000,64);
  assert.equal(verdict.deadlock,false);
  for(let i=1;i<=500&&!verdict.deadlock;i++)verdict=monitor(b,3000+i*17,64);
  assert.deepEqual(verdict,{warning:true,deadlock:true});
  assert.equal(JSON.stringify(b),after,"analysis must not mutate actual board");
  assert.equal(core.restartRoom(b),true);
  assert.equal(b.rooms.at,1);
  assert.deepEqual(monitor(b,15000),{warning:false,deadlock:false});
  assert.equal(b.cores,JSON.parse(initial).cores);
  for(const d of v.solution)core.move(b,d);
  assert.equal(b.rooms.at,2);
});
test("BUG-070: virtual real-input clock uses actual 480ms idle and single press",async()=>{
  const {timedChoice}=await import("../tools/supaflex/critic.mjs");
  const {createStepper}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const b=core.createBoard({sides:[["#########","#@  *  E#","#########"],null]});
  const clock={now:0,stepper:createStepper()};
  timedChoice(b,"R",clock,250);
  assert.equal(b.player.x,2);assert.equal(b.ticks,1);
  timedChoice(b,"W",clock,200);
  assert.equal(b.ticks,1);
  timedChoice(b,"W",clock,100);
  assert.equal(b.ticks,2);
});


test("BUG-070: time-sliced proof cannot consume a zero frame budget or mutate the board",async()=>{
  const {GENERATED}=await import("../mini-sim/first-planet/src/game/supaflex/levels-generated.ts");
  const room=GENERATED.find(r=>r.id==="g3-26036");
  const b=core.createBoard(room);
  for(const d of "DDRRRURUUR")core.move(b,d);
  const original=JSON.stringify(b);
  const scan=core.createDeadlockScan(b,30000);
  assert.deepEqual(scan.advance(256,0),{status:"searching",states:0});
  const a=scan.advance(256,8);
  assert.ok(a.states<=256*6,"bounded successor work");
  const verdict=scan.advance(30000);
  assert.equal(verdict.status,"deadlock");
  assert.equal(JSON.stringify(b),original);
});


test("BUG-070 live medium: actual door rooms must count legal plate progress without collecting a chip",async()=>{
 const {browserProgress,features}=await import("../tools/supaflex/critic.mjs");
 const fixtures=[[2654463878,13,"g3-26036m"],[1013869909,13,"g3-26041m"],[3668374308,14,"g3-26036-wm"]];
 for(const [seed,k,id] of fixtures){
   const room=boardRooms(seed)[k-1];
   assert.equal(room.variant,id);
   const b=core.createBoard(room);
   let plateOnly=0,unrecognized=0;
   // Certificate is used ONLY in this offline integration test, never in
   // browser decisions. Compare the actual board before and after a move.
   for(const d of room.solution){
     const f=features(b),cores=b.cores,disks=b.disks,prior=browserProgress(b);
     core.move(b,d);
     const after=features(b);
     if(b.state==="play"&&after.platesOn>f.platesOn&&b.cores===cores&&b.disks===disks){
       plateOnly++;if(browserProgress(b)<=prior)unrecognized++;
     }
   }
   assert.equal(b.state,"won",id+" is initially solvable with actual rules");
   assert.ok(plateOnly>0,id+" has real plate-only progress");
   assert.equal(unrecognized,0,id+" plate-only progress wrongly consumes live bot patience");
 }
});


test("BUG-070 search keeps slime phase and next move's biter reaction while dropping old ballMoved",async()=>{
 const {solve}=await import("../tools/supaflex/solve.mjs");
 const fixtures=[{sides:[["########","#@  * E#","#  s   #","########"],null]},{sides:[["########","#@  * E#","#  k   #","########"],null]}];
 for(const f of fixtures)for(const parity of [0,1]){
   const b=core.createBoard(f);b.ticks=parity;
   const expected=solve(null,30000,b);assert.ok(expected.path!==null,"fixture must be solvable");
   const a=core.createDeadlockScan(b,30000).advance(30000);
   b.ballMoved=!b.ballMoved;
   const other=core.createDeadlockScan(b,30000).advance(30000);
   assert.equal(a.status,"winnable");assert.deepEqual(other,a);
 }
});


test("SupaFlex disk and context rebase provide a full idle interval without swallowing new directions",async()=>{
  const {createStepper,rebaseStepper,step}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const st=createStepper();
  rebaseStepper(st,1000);
  assert.equal(step(st,"W",1479),false);
  assert.equal(step(st,"W",1480),true);
  rebaseStepper(st,2000,"R");
  assert.equal(step(st,"R",2001),false);
  assert.equal(step(st,"R",2170),true);
  assert.equal(step(st,"L",2171),true);
  rebaseStepper(st,4000);
  assert.equal(step(st,"W",4001),false);
  assert.equal(step(st,"U",4002),true);
});
test("a disk edge gets a complete fuse interval even if the idle tick was about to fire",async()=>{
  const {timedChoice}=await import("../tools/supaflex/critic.mjs");
  const {createStepper}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const b=core.createBoard({sides:[["#########","#@f  % E#","#########"],null]});
  core.move(b,"R");
  const clock={now:479,stepper:createStepper()};
  clock.stepper.last=0;
  timedChoice(b,"B",clock,250);
  assert.equal(b.bombs.length,1);
  assert.equal(b.bombs[0].t,2,"no extra idle tick after disk input");
});
test("critic clone preserves hidden door circuit and real blast progress",async()=>{
  const {clone}=await import("../tools/supaflex/solve.mjs");
  const {browserProgress}=await import("../tools/supaflex/critic.mjs");
  const b=core.createBoard({sides:[["###########","#@ o_     #","#.###.#####","#..o D   E#","###########"],null]});
  for(const d of "RRLLDDRRR")core.move(b,d);
  const copied=clone(b);core.move(copied,"R");
  assert.equal(copied.sides[0].cells[3][5],"D");
  assert.equal(b.sides[0].cells[3][5],"o");
  const c=core.createBoard({sides:[["#########","#@f %  E#","#########"],null]});
  const prior=browserProgress(c);
  c.sides[0].cells[1][4]=" ";
  assert.ok(browserProgress(c)>prior);
});

test("the independent solver can power both cross-face relay rooms", async () => {
  const { solve } = await import("../tools/supaflex/solve.mjs");
  const rooms = boardRooms(1);
  for (const id of ["relay-reciprocal", "relay-gravity"]) {
    const room = rooms.find(room => room.id === id);
    assert.ok(room, id);
    const { path } = solve(room, 60_001);
    assert.ok(path, id + " has no route in the solver");
    const board = core.createBoard(room);
    for (const direction of path) core.move(board, direction);
    assert.equal(board.state, "won", id);
  }
});

test("the medium critic powers both cross-face relay rooms by play", () => {
  const rooms = boardRooms(1);
  for (const id of ["relay-reciprocal", "relay-gravity"]) {
    const room = rooms.find(room => room.id === id);
    assert.ok(room, id);
    const result = playRoom(room, PROFILES.medium, rng(7919 + 104729));
    assert.equal(result.won, true, id);
    assert.equal(result.silentDeadEnds, 0, id);
  }
});
test("live progress recognizes a useful push but not walking in an unchanged puzzle",async()=>{
  const {browserProgress}=await import("../tools/supaflex/critic.mjs");
  const b=core.createBoard({sides:[["###########","#@ o  _ E #","###########"],null]});
  const before=browserProgress(b);
  core.move(b,"R");assert.equal(browserProgress(b),before);
  core.move(b,"R");assert.ok(browserProgress(b)>before,"rock moved toward the plate before powering it");
});

test("critic distinguishes permanently jammed plate rocks from movable rocks",async()=>{
  const {circuitReserve,circuitPenalty}=await import("../tools/supaflex/circuit-reserve.mjs");
  const make=(rows,filled=[],extra={})=>{
    const h=rows.length,w=rows[0].length;
    assert.ok(rows.every(row=>row.length===w));
    const cells=rows.map(row=>[...row]);
    const plates=cells.map(row=>row.map(c=>c==='_'));
    for(const [x,y] of filled)plates[y][x]=true;
    const walls=Array.from({length:h},()=>Array(w).fill('#'));
    const falseMask=walls.map(row=>row.map(()=>false));
    return [{sides:[{cells,plates},{cells:walls,plates:falseMask}],disks:0,bombs:[],...extra},[0,0,w-1,h-1]];
  };
  const jam=make(['#########','#@ D E  #','# oo _  #','#########']);
  const free=make(['#########','#@ D E  #','# o  _o #','#########']);
  assert.deepEqual(circuitReserve(...jam),{shortage:1,locked:2});
  assert.deepEqual(circuitReserve(...free),{shortage:0,locked:0});
  assert.ok(circuitPenalty(...jam)-circuitPenalty(...free)>1000);
  const pair=make(['#############','#ED   #     #','###@        #','##   # ##   #','##   #  #   #','##oo_  oo.. #','#############'],[[7,5]]);
  assert.deepEqual(circuitReserve(...pair),{shortage:1,locked:3});
  pair[0].sides[0].cells[5][8]=' ';pair[0].sides[0].cells[5][10]='o';
  assert.equal(circuitReserve(...pair).shortage,0);
  const falling=make(['#########','# oo _ E#','#       #','#########']);
  assert.deepEqual(circuitReserve(...falling),{shortage:0,locked:0});
  const complete=make(['#########','#@ D E  #','# oo    #','#########'],[[2,2],[3,2]]);
  assert.deepEqual(circuitReserve(...complete),{shortage:0,locked:0});
  const disk=make(['#########','#@ D E f#','# oo _  #','#########']);
  assert.equal(circuitPenalty(...disk),0);
  disk[0].sides[0].cells[1][7]=' ';disk[0].disks=1;
  assert.equal(circuitPenalty(...disk),0);
  const wall=make(['#########','#@ D E  #','#o   _  #','#########']);
  const side=wall[0].sides[0];side.relayPlates=side.plates;side.plates=side.plates.map(row=>row.map(()=>false));
  assert.deepEqual(circuitReserve(...wall),{shortage:1,locked:1});
});
test("medium lookahead scores safe plate supply above a trapped extra chip",async()=>{
  const {score}=await import("../tools/supaflex/critic.mjs");
  const safe=core.createBoard({sides:[["#########","#@ *D E #","# o  _o #","#########"],null]});
  const jam=core.createBoard({sides:[["#########","#@  D E #","# oo _  #","#########"],null],need:1});
  jam.cores=1;
  const base={at:0,fragile:0},mem=new Map();
  assert.ok(score(safe,base,mem)>score(jam,base,mem),"collecting a chip must not outweigh losing the remaining rock supply");
});

test("circuit estimate reserves distinct movable rocks and rejects lower or jammed supply",async()=>{
  const {circuitAssignmentCost}=await import("../tools/supaflex/circuit-reserve.mjs");
  const make=rows=>core.createBoard({sides:[rows,null]});
  const b=make(["#############","#@     D E  #","# o  _  _   #","#############"]);
  assert.equal(circuitAssignmentCost(b,core.roomRect(b),999),103,"one rock cannot supply two plates");
  const two=make(["#############","#@     D E  #","# o  _  _ o #","#############"]);
  assert.equal(circuitAssignmentCost(two,core.roomRect(two),999),5);
  const jam=make(["#############","#@     D E  #","# oo _  _   #","#############"]);
  assert.equal(circuitAssignmentCost(jam,core.roomRect(jam),999),200,"paired rocks on solid floor cannot supply plates");
  const low=make(["#############","#@  _ D E   #","# o         #","#############"]);
  assert.equal(circuitAssignmentCost(low,core.roomRect(low),999),100,"a rock cannot climb up to its plate");
  two.disks=1;
  assert.equal(circuitAssignmentCost(two,core.roomRect(two),999),999,"explosives keep conservative old estimate");
});
test("world seed 1 room 13 medium player powers both plates without a replay at virtual real-input pace",async()=>{
  const {choose,timedChoice,features,browserProgress}=await import("../tools/supaflex/critic.mjs");
  const {createStepper}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const seed=2654463878,room=boardRooms(seed)[12];
  assert.equal(room.variant,"g3-26036m");
  const {sides,need,rollRight}=room;
  const board=core.createBoard({sides,need,rollRight});
  const rand=rng(seed),prof={...PROFILES.medium,hesitate:0};
  const mem={visits:new Map(),fragile:features(board).fragile},clock={now:0,stepper:createStepper()};
  let best=browserProgress(board),since=0,moves=0;
  for(;moves<60&&board.state==="play";moves++){
    const c=choose(board,prof,mem,rand),p=board.player,k=p.side+":"+p.x+":"+p.y;
    timedChoice(board,c.dir,clock,250);
    mem.visits.set(k,(mem.visits.get(k)||0)+1);
    const pr=browserProgress(board);
    if(pr>best){best=pr;since=0;mem.visits.clear();}
    else if(++since>60)break;
  }
  assert.equal(board.state,"won",JSON.stringify({moves,player:board.player,features:features(board)}));
  assert.equal(features(board).platesOn,2);
  assert.ok(moves>0&&moves<60);
});

test("world seed 3: medium critic resolves room 14 circuit without stagnating at equal lookahead",async()=>{
  const {choose,timedChoice,features,browserProgress}=await import("../tools/supaflex/critic.mjs");
  const {createStepper}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const seed=3668374308,rooms=boardRooms(seed),rand=rng(seed);
  assert.equal(rooms[13].variant,"g3-26036-wm");
  // Actual sequential local-room rules and medium profile, including its
  // hesitation and slips. Do not give choose the certificates, skip rooms,
  // increase depth, or count a retry of room 14 as a first-attempt pass.
  const results=[];
  for(let k=0;k<15;k++){
    const {sides,need,rollRight}=rooms[k];
    const b=core.createBoard({sides,need,rollRight});
    const clock={now:0,stepper:createStepper()};
    const mem={visits:new Map(),fragile:features(b).fragile};
    let best=browserProgress(b),since=0,moves=0;
    for(;moves<300&&b.state==="play";moves++){
      const p=b.player,key=p.side+":"+p.x+":"+p.y;
      const c=choose(b,PROFILES.medium,mem,rand);
      timedChoice(b,c.dir,clock,250);
      mem.visits.set(key,(mem.visits.get(key)||0)+1);
      const pr=browserProgress(b);
      if(pr>best){best=pr;since=0;mem.visits.clear();}
      else if(++since>60)break;
    }
    results.push({room:k+1,moves,state:b.state,plates:features(b).platesOn});
    assert.equal(b.state,"won",JSON.stringify(results));
    if(k===13){assert.equal(features(b).platesOn,2);assert.ok(moves<=60,JSON.stringify(results));}
  }
});

test("medium can change plate order after sealing its own pushing square in world 3", async () => {
  const {choose,timedChoice,features,browserProgress,stalledPlate}=await import("../tools/supaflex/critic.mjs");
  const {createStepper}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const {solve}=await import("../tools/supaflex/solve.mjs");
  const {sides,need,rollRight}=boardRooms(3668374308)[13];
  const attempt = defer => {
    const b=core.createBoard({sides,need,rollRight});
    const clock={now:0,stepper:createStepper()}, rand=rng(1);
    const mem={visits:new Map(),fragile:features(b).fragile,defer};
    let best=browserProgress(b),since=0;
    for(let i=0;i<150 && b.state==="play";i++){
      const p=b.player,key=p.side+":"+p.x+":"+p.y;
      timedChoice(b,choose(b,PROFILES.medium,mem,rand).dir,clock,250);
      mem.visits.set(key,(mem.visits.get(key)||0)+1);
      const pr=browserProgress(b);
      if(pr>best){best=pr;since=0;mem.visits.clear();}
      else if(++since>60)break;
    }
    return b;
  };
  const trapped=attempt(null);
  assert.equal(trapped.state,"play");
  const exhausted=solve(null,10000,trapped);
  assert.equal(exhausted.path,null);
  assert.ok(exhausted.states<10000,"search exhausted, not cut off by budget");
  const defer=stalledPlate(trapped);
  assert.deepEqual(defer,{s:0,x:7,y:5});
  const retry=attempt(defer);
  assert.equal(retry.state,"won");
  assert.equal(features(retry).platesOn,2);
  assert.equal(stalledPlate(retry),null);
});
