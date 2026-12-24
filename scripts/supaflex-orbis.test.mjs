// SupaFlex on Orbis (owner 03.12.2026): "мини-игра для взломов терминалов для захвата вышек в magic carpet … надо построить
// 3 уровня, пройдя которые происходит захват вышки, и вылетают из неё ресурсы, которые надо собирать, с них улучшение
// башни". Flown through orbis.ts: low by a pirate tower the hack starts; the flight waits while it lasts; three boards
// won capture the tower (it stops firing, it no longer holds the fortress shield, it spills loot); loot brought to an
// own tower raises its level, and a raised tower yields loot by itself.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

await import("../mini-sim/assets/js/ship-core.js");
const { createOrbis, ORBIS } = await import("../mini-sim/first-planet/src/game/sphere/orbis.ts");
const { levelFor, TOWER_LEVELS } = await import("../mini-sim/first-planet/src/game/supaflex/levels.ts");
const { readFileSync } = await import("node:fs");

const moveThroughResult = (game, d) => { if (game.state.hack?.wavePending) game.dismissHackWave(); game.hackMove(d); };
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
/** Put the ship low by tower i (a few metres off it, over the ground). */
function byTower(game, i, off = 9) {
  const t = game.state.towers[i];
  const n = norm(t.at);
  const side = norm({ x: n.y, y: -n.x + 0.3, z: n.z * 0.2 + 0.5 });
  const dir = norm({ x: n.x + side.x * (off / ORBIS.radius), y: n.y + side.y * (off / ORBIS.radius), z: n.z + side.z * (off / ORBIS.radius) });
  game.state.ship.hold = 3;
  game.state.ship.position = game.state.ground(dir, 3);
  game.state.ship.velocity = { x: 0, y: 0, z: 0 };
}

test("low by a pirate tower the terminal hack starts; the flight waits while it lasts", () => {
  const game = createOrbis(7);
  game.takeShip("lancer");
  assert.equal(typeof game.startHack, "function", "a tower cannot be hacked: it can only be shot");
  byTower(game, 0, 60);
  assert.equal(game.hackable(), null, "a tower far away can be hacked");
  byTower(game, 0);
  const i = game.hackable();
  assert.equal(i, 0, "the tower next to the ship cannot be hacked");
  assert.ok(game.startHack(), "the hack does not start");
  assert.ok(game.state.hack && game.state.hack.board, "no board to hack");
  assert.equal(game.state.hack.stage, 0);
  const pos = { ...game.state.ship.position };
  const hp = game.state.hp;
  for (let k = 0; k < 600; k += 1) game.step(1 / 60, { thrust: 1, yaw: 1 });
  assert.deepEqual(game.state.ship.position, pos, "the ship flies off while its pilot hacks");
  assert.equal(game.state.hp, hp, "the towers shoot the ship while it hacks");
});

test("three boards won capture the tower: it stops firing, drops the shield, spills loot", () => {
  const game = createOrbis(7);
  game.takeShip("lancer");
  byTower(game, 2);
  game.startHack();
  const seed = game.state.hack.seed;
  for (let stage = 0; stage < TOWER_LEVELS; stage += 1) {
    assert.equal(game.state.hack.stage, stage, `the hack is not at board ${stage + 1}`);
    for (const d of levelFor(seed, stage).solution) moveThroughResult(game, d);
  }
  assert.equal(game.state.hack, null, "the hack does not end after three boards");
  const t = game.state.towers[2];
  assert.equal(t.captured, true, "the tower is not captured");
  assert.ok(game.state.drops.length >= 6, "the captured tower spills no loot");
  // It no longer fires at the ship.
  const before = game.state.bolts.filter((b) => b.enemy).length;
  for (let k = 0; k < 300; k += 1) game.step(1 / 60, {});
  const fired = game.state.bolts.filter((b) => b.enemy).length;
  assert.ok(fired <= before, "the captured tower still fires at the ship");
  // Captured towers do not hold the fortress shield.
  for (const other of game.state.towers) if (other !== t) other.hp = 0;
  assert.equal(game.shieldUp(), false, "a captured tower still holds the fortress shield");
});

test("a crushed ball restarts the board; leaving the hack keeps the tower as it was", () => {
  const game = createOrbis(9);
  game.takeShip("barge");
  byTower(game, 1);
  game.startHack();
  game.state.hack.board.state = "crushed";
  game.hackRestart();
  assert.equal(game.state.hack.board.state, "play", "a crushed board does not restart");
  game.leaveHack();
  assert.equal(game.state.hack, null);
  assert.ok(!game.state.towers[1].captured && game.state.towers[1].hp > 0);
});

test("loot brought to an own tower raises its level; a raised tower yields loot by itself", () => {
  const game = createOrbis(11);
  game.takeShip("barge");
  byTower(game, 3);
  game.startHack();
  const seed = game.state.hack.seed;
  for (let stage = 0; stage < TOWER_LEVELS; stage += 1) for (const d of levelFor(seed, stage).solution) moveThroughResult(game, d);
  const t = game.state.towers[3];
  assert.equal(t.level, 1);
  game.state.drops = [];
  game.state.hold = ["board", "crate", "barrel"];
  byTower(game, 3, 4);
  game.step(1 / 60, {});
  assert.equal(t.level, 2, "loot brought to the own tower does not raise it");
  assert.equal(game.state.hold.length, 0, "the loot is not spent on the tower");
  const drops = game.state.drops.length;
  for (let k = 0; k < 60 * 70; k += 1) game.step(1 / 60, {});
  assert.ok(game.state.drops.length > drops, "a raised tower yields nothing by itself");
});

// DR GPT's review of 0.16.87 (passed on by the owner 03.12.2026): E already slides the ship sideways, so the hack starts
// on H only; the shot's aim no longer lays itself on a tower that is ours.
test("the hack starts on H only (E slides the ship); the aim does not pick an own tower", async () => {
  const { readFileSync } = await import("node:fs");
  const ui = readFileSync(new URL("../mini-sim/first-planet/src/components/sphere-world.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(ui, /pressed\("KeyH", "KeyE"\)/, "E (sideways) still starts the hack");
  assert.match(ui, /\(physical\.back \|\| pressed\("KeyH", "KeyX"\)\) && game\.hackable\(\) != null\) game\.startHack\(\)/, "H does not start the hack");
  assert.doesNotMatch(ui, /pressed\([^)]*"KeyE"[^)]*\) && game\.hackable/, "E (sideways) still starts the hack");
  const game = createOrbis(13);
  game.takeShip("lancer");
  byTower(game, 4, 30);
  const t = game.state.towers[4];
  t.captured = true;
  // Nose straight at the own tower: the bolt must fly along the nose, not be laid on the tower.
  const ship = game.state.ship;
  const to = { x: t.at.x - ship.position.x, y: t.at.y - ship.position.y, z: t.at.z - ship.position.z };
  const up = ship.up, h = to.x * up.x + to.y * up.y + to.z * up.z;
  ship.forward = norm({ x: to.x - up.x * h, y: to.y - up.y * h, z: to.z - up.z * h });
  game.step(1 / 60, { fire: true });
  const bolt = game.state.bolts.find((b) => !b.enemy);
  assert.ok(bolt, "no shot");
  const v = norm(bolt.vel), f = ship.forward;
  assert.ok(v.x * f.x + v.y * f.y + v.z * f.z > 0.9999, "the aim lays the shot on an own tower");
});

// Owner 03.12.2026: "кнопка сброса уровня текущего к началу важно".
test("the board can be reset to its very start; R restarts only the room", () => {
  const game = createOrbis(13);
  game.takeShip("lancer");
  byTower(game, 0);
  game.startHack();
  const lv = levelFor(game.state.hack.seed, 0);
  for (const d of lv.rooms.solutions[0]) game.hackMove(d);
  assert.equal(game.state.hack.board.rooms.at, 1, "the first room's gate does not lead on");
  game.hackRestart();
  assert.equal(game.state.hack.board.rooms.at, 1, "R throws away the won room");
  assert.equal(typeof game.hackResetBoard, "function", "there is no reset of the board to its start");
  game.hackResetBoard();
  const b = game.state.hack.board;
  assert.equal(b.rooms.at, 0, "the reset does not go back to the first room");
  assert.equal(b.cores, 0, "the reset keeps the chips taken");
  assert.equal(game.state.hack.stage, 0);
});

// Owner 03.12.2026: "уровней слишком много, я прошёл даже, но не вышел, за это башня прям наша становиться должна".
test("the one board won captures the tower and ends the hack", () => {
  const game = createOrbis(21);
  game.takeShip("lancer");
  byTower(game, 1);
  game.startHack();
  for (const d of levelFor(game.state.hack.seed, 0).solution) moveThroughResult(game, d);
  assert.equal(game.state.hack, null, "the hack goes on after the tower's board is won");
  assert.equal(game.state.towers[1].captured, true, "the won board does not make the tower ours");
});

// Owner 03.12.2026: "с джойстика в башню получается не зайти, чтобы взламывать". The island pad scheme (crew-core)
// gives B as KeyX, which Orbis flight does not use: B starts the hack; Y restarts the room, Back resets the level.
// LB (KeyQ) strafes in flight and must not throw the pilot out of the hack.
test("a gamepad can start the hack and work it: B starts, Y room again, Back the level again, LB does not leave", async () => {
  globalThis.window ??= globalThis;
  await import("../mini-sim/assets/js/crew-core.js");
  const cc = globalThis.BCMCrewCore;
  const pad = (i) => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: k === i, value: k === i ? 1 : 0 })) });
  const keyOf = (i) => [...cc.padKeysFor("island", pad(i))];
  const src = readFileSync(new URL("../mini-sim/first-planet/src/components/sphere-world.tsx", import.meta.url), "utf8");
  assert.match(src,/physical\.back \|\| pressed\("KeyH", "KeyX"\)/);
  const {hackPadEdges}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const none=Array(17).fill(false);
  for(const [i,key] of [[0,"confirm"],[1,"back"],[3,"restart"],[5,"disk"],[8,"reset"],[9,"start"],[11,"rules"]]){
    const a=hackPadEdges(pad(i),none,true);assert.equal(a[key],true);
    assert.equal(hackPadEdges(pad(i),a.down,true)[key],false);
    assert.equal(hackPadEdges(pad(i),none,false)[key],false);
  }
  for(const i of [4,6,7,10,12,13,14,15]){
    const a=hackPadEdges(pad(i),none,true);
    assert.ok(Object.entries(a).filter(([k])=>k!=="down").every(([,v])=>!v));
  }
  assert.match(src,/if \(hackStartEdge \|\| pressed\("Escape"\)\) game\.leaveHack\(\)/);
  assert.match(src,/physical\.restart \|\| pressed\("KeyR"\)/);
  assert.match(src,/physical\.reset \|\| pressed\("Backspace"\)/);
  assert.match(src,/activeKeys\(false\)/);
  assert.deepEqual([...cc.padKeysFor("orbis",pad(0))],["Space"],"A fires without lift in flight");
  assert.deepEqual([...cc.padKeysFor("orbis",pad(1))],keyOf(1),"B still starts the hack");
});

// Owner 03.12.2026: "убери Maxhog с крыши башни — это грузовой транспорт, по планете грузы возить".
test("no Maxhog on the towers' roofs", () => {
  const scene = readFileSync(new URL("../mini-sim/first-planet/src/game/sphere/sphere-scene.ts", import.meta.url), "utf8");
  assert.doesNotMatch(scene, /shipModel\(PIRATE_MODEL/, "the tower still carries the Maxhog on its roof");
});

// Owner 03.12.2026: "я добавил музыку для SupaFlex" → "Yes, connect it" (AUDIO FREEZE lifted for this track).
// The track (mini-sim/assets/supaflex.mp3) goes the way FP.mp3 goes: Tower config → loader → embed; it plays while the
// hack lasts, the planet's music before and after.
test("SupaFlex music: configured, handed to the planet, played while the hack lasts", () => {
  const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  assert.match(read("mini-sim/tower/bcm-tower.php"), /'supaflexAudioUrl' =>[^\n]*supaflex\.mp3/, "the Tower config has no SupaFlex music");
  for (const l of ["mini-sim/first-planet/loader.js", "mini-sim/assets/loader.js"]) assert.match(read(l), /supaflexAudioUrl: config\.supaflexAudioUrl/, l + " does not hand the SupaFlex music to the planet");
  const embed = read("mini-sim/first-planet/src/first-planet-embed.tsx");
  assert.match(embed, /makeAudio\(context\.supaflexAudioUrl\)/, "the planet makes no SupaFlex track");
  assert.match(embed, /onHackAudio=\{/, "the planet does not hear when the hack starts and ends");
  const world = read("mini-sim/first-planet/src/components/sphere-world.tsx");
  assert.match(world, /(onHackAudio|hackAudioRef\.current)\?\.\(hacking\)/,"the sphere world does not say when the hack starts and ends");
});

// Owner 04.12.2026: "стены сейчас на кассеты похожи (хочется их видеть больше похожими на чипы), и надо колобку анимацию
// при движении — движение нижней челюсти, типа жуёт".
test("SupaFlex look: walls are chips with pins, the ball chews as it moves; a diskette is left with Space or RB", async () => {
  const { readFileSync } = await import("node:fs");
  const view = readFileSync(new URL("../mini-sim/first-planet/src/game/supaflex/view.ts", import.meta.url), "utf8");
  assert.doesNotMatch(view, /hazard stripes at its rim/, "the walls still wear the cassette's hazard stripes");
  assert.match(view, /function chipPackage\(/, "the walls are not drawn as chips");
  assert.match(view, /pins:/, "the chip walls have no pins");
  assert.match(view, /const jaw = /, "the ball has no lower jaw");
  assert.match(view, /jaw\.rotation\.x = .*chew/, "the jaw does not move as the ball moves");
  assert.match(view, /case "p":/, "the pill is not drawn");
  assert.match(view, /case "f":/, "the diskette is not drawn");
  assert.match(view, /case "%":/, "the fragile chip wall is not drawn");
  const world = readFileSync(new URL("../mini-sim/first-planet/src/components/sphere-world.tsx", import.meta.url), "utf8");
  assert.match(world, /hack\.board\.state === "play" && hack\.board\.disks>0 && \(physical\.disk \|\| touchDiskEdge \|\| pressed\("Space"\)\)/, "Space or RB must leave a diskette");
  assert.match(world, /data-supaflex-buffs/, "the HUD does not show the diskettes and the pill");
});


// IDEA-054a (#273): terminal session clock is simulation time, not Date or room ticks.
test("IDEA-054a: terminal starts at 599 active seconds and counts simulation time", () => {
  const game = createOrbis(7);
  game.takeShip("lancer");
  byTower(game, 0);
  assert.equal(game.hackable(), 0);
  assert.equal(game.startHack(), true);
  const h = game.state.hack;
  assert.equal(h.waveTimer, 599, "IDEA-054a: terminal session starts with 599 seconds");
  assert.equal(h.waveTarget, 3);
  for (let i = 0; i < 60; i++) game.step(1 / 60, {});
  assert.ok(Math.abs(h.waveTimer - 598) < 1e-8, "one active simulation second must elapse");
  game.setHackPaused(true);
  for (let i = 0; i < 120; i++) game.step(1 / 60, {});
  assert.ok(Math.abs(h.waveTimer - 598) < 1e-8, "pause must freeze simulation time");
  game.setHackPaused(false);
  game.step(0.1, {});
  assert.ok(Math.abs(h.waveTimer - 597.9) < 1e-8);
  game.leaveHack();
  assert.equal(game.startHack(), true);
  assert.equal(game.state.hack.waveTimer, 599);
});

test("IDEA-054a: quotas 3/4/5 cleared rooms, one result and independent tower capture", () => {
  for (const [difficulty, target] of [["easy", 3], ["medium", 4], ["hard", 5]]) {
    const game = createOrbis(7);
    game.takeShip("lancer");
    byTower(game, 0);
    game.state.towers[0].terminalDifficulty = difficulty;
    assert.equal(game.startHack(), true);
    const h = game.state.hack;
    assert.equal(h.waveTarget, target);
    const level = levelFor(h.seed, 0);
    for (let room = 0; room < target; room++) {
      for (const d of level.rooms.solutions[room]) game.hackMove(d);
      assert.equal(h.waveRooms, room + 1);
      assert.equal(h.waveResult, room + 1 === target ? "success" : null);
    }
    assert.equal(h.wavePending, true);
    assert.equal(game.state.towers[0].captured, undefined);
    const pos = {...h.board.player};
    game.hackMove("R");
    assert.deepEqual(h.board.player, pos);
    game.step(0.1, {});
    assert.equal(h.waveTimer, 599);
    game.dismissHackWave();
    assert.equal(h.wavePending, false);
    assert.equal(h.waveResult, "success");
    for (let room = target; room < level.rooms.order.length; room++) {
      for (const d of level.rooms.solutions[room]) game.hackMove(d);
    }
    assert.equal(game.state.hack, null);
    assert.equal(game.state.towers[0].captured, true);
  }
});

test("IDEA-054a: expiry once; resets cannot farm rooms or refill time", () => {
  const game = createOrbis(7);
  game.takeShip("lancer");
  byTower(game, 0);
  game.startHack();
  const h = game.state.hack;
  const level = levelFor(h.seed, 0);
  for (const d of level.rooms.solutions[0]) game.hackMove(d);
  assert.equal(h.waveRooms, 1);
  game.step(0.1, {});
  const before = h.waveTimer;
  game.hackResetBoard();
  assert.equal(h.waveTimer, before);
  for (const d of level.rooms.solutions[0]) game.hackMove(d);
  assert.equal(h.waveRooms, 1);
  for (let i = 0; i < 5990; i++) game.step(0.1, {});
  assert.equal(h.waveTimer, 0);
  assert.equal(h.waveResult, "arrived");
  assert.equal(h.wavePending, true);
  game.dismissHackWave();
  for (let room = 1; room < 3; room++) for (const d of level.rooms.solutions[room]) game.hackMove(d);
  assert.equal(h.waveResult, "arrived");
  assert.equal(h.wavePending, false);
  assert.equal(game.state.towers[0].captured, undefined);
});

test("IDEA-054a: multiplayer terminal keeps the legacy board without a wave", () => {
  const game = createOrbis(7, "multi");
  game.takeShip("lancer");
  byTower(game, 0);
  assert.equal(game.startHack(), true);
  const h = game.state.hack;
  assert.equal(h.waveEnabled, false);
  assert.equal(h.waveTimer, 0);
  for (let i = 0; i < 6000; i++) game.step(0.1, {});
  assert.equal(h.waveTimer, 0);
  assert.equal(h.waveResult, null);
  assert.equal(h.wavePending, false);
  for (const d of levelFor(h.seed, 0).solution) game.hackMove(d);
  assert.equal(game.state.hack, null);
  assert.equal(game.state.towers[0].captured, true);
});


test("BUG-065 Orbis hints distinguish actual input and do not invent touch steering",async()=>{
 const {orbisHints,hintSuffix}=await import("../mini-sim/first-planet/src/game/sphere/control-hints.ts");
 const pad=orbisHints("pad"),key=orbisHints("pointer"),touch=orbisHints("touch");
 assert.match(pad.flight,/A — огонь/);assert.match(pad.flight,/B — взлом/);assert.doesNotMatch(pad.flight,/W\/S|Пробел/);
 assert.match(key.flight,/Пробел — огонь/);assert.equal(key.hack,"H");assert.equal(pad.disk,"RB");assert.equal(pad.leave,"Start");assert.equal(touch.hack,"");assert.equal(hintSuffix(touch.hack),"");
 assert.match(touch.flight,/Стик — тяга\/поворот/);assert.match(touch.flight,/Огонь/);assert.equal(touch.disk,"Дискета");
 assert.doesNotMatch(touch.flight,/нужен геймпад или клавиатура|W\/S|Пробел/);
 const src=readFileSync(new URL("../mini-sim/first-planet/src/components/sphere-world.tsx",import.meta.url),"utf8");
 assert.match(src,/data-orbis-touch-flight[\s\S]*?<TouchPad inline stick=\{\{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"\}\}/);
 assert.match(src,/code:"Space",label:"Огонь"/);assert.match(src,/code:"KeyR",label:"Вверх"/);assert.match(src,/code:"KeyF",label:"Вниз"/);
 assert.match(src,/code:"Space",label:"Дискета",primary:true,onTap:\(\)=>\{touchDiskPending\.current=true;\}/);
});


test("SupaFlex board and controls have disjoint docked areas, one shared renderer",()=>{
 const src=readFileSync(new URL("../mini-sim/first-planet/src/components/sphere-world.tsx",import.meta.url),"utf8");
 assert.match(src,/h-\[60%\] w-full sm:h-full sm:w-\[64%\]/);assert.match(src,/h-\[40%\][^\n]*sm:left-\[64%\]/);
 assert.match(src,/createSupaflexView\(view.renderer\)/);
});


test("colony survives leaving to space: construction, loot and physical hauler reservations",()=>{
 const g=createOrbis(42);g.takeShip("lancer");
 const s=g.state;
 byTower(g,0,60);
 Object.assign(s.materials,{board:4,crate:2});
 s.towers[0].captured=true;s.towers[0].level=2;s.towers[0].yieldCool=20;
 s.towers[1].hp=0;s.hold=["backpack"];s.villages[0].rewarded=true;
 g.step(1/60,{});
 assert.equal(s.castle,1);assert.equal(s.haulers.filter(h=>!h.pirate).length,2);
 assert.equal(s.materials.board,0);assert.equal(s.materials.crate,0);
 const drop={kind:"barrel",at:s.ground(s.towers[0].n,.4),taken:false,ours:true};
 s.drops.push(drop);
 const hauler=s.haulers[0];hauler.task="out";hauler.target=drop;
 const loaded=s.haulers[2];loaded.task="back";loaded.cargo="crate";
 const saved=g.exportColony();
 const fresh=createOrbis(42);assert.ok(fresh.importColony(saved));
 assert.equal(fresh.state.castle,1);assert.equal(fresh.state.towers[0].captured,true);
 assert.equal(fresh.state.towers[1].hp,0);assert.equal(fresh.state.villages[0].rewarded,true);
 assert.equal(fresh.state.haulers[0].target,fresh.state.drops[0]);
 assert.equal(fresh.state.haulers[2].cargo,"crate");
 assert.deepEqual(fresh.state.hold,["backpack"]);
 assert.deepEqual(fresh.exportColony(),saved);
 fresh.takeShip("lancer");assert.deepEqual(fresh.state.hold,["backpack"]);
 assert.equal(createOrbis(43).importColony(saved),false);
 assert.equal(createOrbis(42).importColony({...saved,castle:99}),false);
});

test("SupaFlex RB disk and Orbis B hack are distinct physical edges, never inherited across contexts",async()=>{
 const {hackPadEdges}=await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
 const pad=(...held)=>({buttons:Array.from({length:17},(_,i)=>({pressed:held.includes(i),value:held.includes(i)?1:0}))});
 let f=hackPadEdges(pad(1,5),[],false);assert.equal(f.back,false);assert.equal(f.disk,false);
 f=hackPadEdges(pad(1,5),f.down,true);assert.equal(f.back,false);assert.equal(f.disk,false);
 f=hackPadEdges(pad(),f.down,true);
 f=hackPadEdges(pad(1),f.down,true);assert.equal(f.back,true);assert.equal(f.disk,false);
 f=hackPadEdges(pad(5),f.down,true);assert.equal(f.disk,true);assert.equal(f.back,false);assert.equal(f.start,false);
 f=hackPadEdges(pad(5,7),f.down,true);assert.equal(f.disk,false);assert.equal(f.start,false);
 f=hackPadEdges(pad(9),f.down,true);assert.equal(f.start,true);assert.equal(f.disk,false);
});
