import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");

function functionSource(name) {
  const start = source.indexOf("function " + name + "(");
  assert.notEqual(start, -1, name + " must exist");
  const next = source.indexOf("\n      function ", start + 1);
  return source.slice(start, next < 0 ? source.length : next);
}

test("Ring exposes a separate melee button without repurposing the door action", () => {
  assert.match(source, /data-ring-action="melee"/);
  assert.match(source, /function resolveCrewMeleeHitbox\(/);
  assert.match(source, /crewStepCombat\(combat/);
  assert.doesNotMatch(source, /function performMeleeAttack\(/);
  assert.doesNotMatch(functionSource("triggerAction"), /action === "melee"/);
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  assert.match(source, /extraActions:\s*\{[\s\S]{0,180}melee:/);
  assert.match(source, /keys:\s*\[playerIndex === 0 \? "KeyF" : "KeyH"\]/);
  assert.match(source, /buttons:\s*\[7\]/);
  assert.match(source, /touch:\s*\["melee"\]/);
  assert.match(functionSource("updatePlayers"), /playerInput\.meleeEdge/);
  assert.doesNotMatch(functionSource("keyboardMove"), /KeyF|KeyH/);
  assert.doesNotMatch(functionSource("pollGamepads"), /buttons\[7\]/);
  assert.match(core, /extraActions/);
  assert.match(source, /if \(action === "activate"\)/);
});

test("Ring beam rendering consumes Crew Core shot events and does not own cadence or ammo", () => {
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  assert.match(source, /function renderCrewBeamShot\(player, shot, now\)/);
  assert.match(source, /events\.filter\(event=>event\.type\s*===\s*"beam-fired"\)\s*\.forEach\(event=>renderCrewBeamShot\(player,event,now\)\)/);
  assert.match(source, /crewStepCombat\(combat/);
  assert.match(source, /crewBeamWeaponState\(player\.combat\)/);
  assert.match(source, /crewSetBeamWeapon\(player\.combat/);
  assert.match(source, /fire: !player\.hang && playerInput\.fire/);
  assert.match(source, /reloadEdge: !player\.hang && playerInput\.reloadEdge/);
  assert.match(source, /crewControls\[index\]\.touch\(action, down\)/);
  assert.doesNotMatch(source, /WEAPON_MAGAZINE|WEAPON_RELOAD_MS|weaponAmmo|weaponReloadUntil|weaponReadyAt/);
  assert.doesNotMatch(source, /function firePlayerWeapon|function currentWeaponProfile/);
  assert.match(core, /const CREW_BEAM_WEAPONS =/);
  assert.match(core, /function crewFireBeamWeapon\(/);
  assert.match(core, /function crewStartBeamReload\(/);
  assert.match(core, /function crewCanHitTarget\(/);
  assert.match(source, /data-ring-ammo/);
});

test("Ring keeps the Crew arm and race-scaled sprite as its beam visual socket", () => {
  assert.match(functionSource("playerWeaponGrip"), /playerWeaponHand\(player\)[\s\S]*armHandPoint\(hand\)/);
  const muzzle = ["playerWeaponHand", "armHandPoint", "playerWeaponGrip"].map(functionSource).join("\n");
  assert.match(muzzle, /player\.legs/);
  assert.match(muzzle, /arm\.position/);
  assert.match(muzzle, /player\.sprite\.scale\.y/);
  assert.match(functionSource("renderCrewBeamShot"), /playerWeaponMuzzle\(player\)/);
  assert.match(functionSource("renderCrewBeamShot"), /shot\.range/);
  assert.match(functionSource("renderCrewBeamShot"), /shot\.damage/);
  assert.match(functionSource("renderCrewBeamShot"), /shot\.width/);
});

test("Ring beam rendering keeps the shared Crew hand and race-scaled visual socket", () => {
  assert.match(functionSource("playerWeaponGrip"), /playerWeaponHand\(player\)[\s\S]*armHandPoint\(hand\)/);
  const muzzle = ["playerWeaponHand", "armHandPoint", "playerWeaponGrip"].map(functionSource).join("\n");
  assert.match(muzzle, /player\.legs/);
  assert.match(muzzle, /arm\.position/);
  assert.match(muzzle, /player\.sprite\.scale\.y/);
  assert.match(functionSource("playerWeaponMuzzle"), /player\.weaponMuzzle/);
  const beam = functionSource("renderCrewBeamShot");
  assert.match(beam, /playerWeaponMuzzle\(player\)/);
  assert.match(beam, /shot\.range/);
  assert.match(beam, /shot\.damage/);
  assert.match(beam, /shot\.width/);
  assert.match(beam, /shot\.colorMode === "spectrum"/);
});

test("Crew Core starts the downward attack; Ring resolves it only at level landing", () => {
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  assert.match(core, /if \(!player\.grounded && player\.vy < -0\.35 && player\.aimY > 0\.55/);
  assert.match(core, /player\.downwardReadyAt = player\.time \+ 0\.9/);
  assert.match(source, /event\.type === "downward-start"/);
  assert.match(source, /crewFinishDownward\(player\.combat\)/);
  assert.match(source, /performDownwardSlam\(player, landing, now\)/);
  assert.match(functionSource("performDownwardSlam"), /damageCellMob/);
  assert.match(functionSource("performDownwardSlam"), /damageBoss/);
  assert.doesNotMatch(source, /slamReadyAt|slamActive/);
});

test("Ring uses Crew Core's existing input contract and leaves shared movement files out of the combat module", () => {
  assert.match(source, /BCMCrewCore\.createCrewControls\(\{/);
  assert.match(source, /extraActions:\s*\{/);
  assert.match(source, /output:\s*"meleeEdge"/);
  assert.match(source, /data-ring-action="down"/);
  assert.match(source, /crewControls\[i\]\.gamepad\(pad\)/);
  assert.match(source, /crewControls\[index\]\.touch\(action, down\)/);
  assert.match(source, /window\.BCMCrewCore\?\.crewStepCombat/);
  assert.match(source, /window\.BCMCrewCore\.crewReportMeleeHit\(combat, targetId\)/);
  assert.doesNotMatch(source, /function keyboardMove[\s\S]{0,900}KeyH/);
});


test("Ring delegates dodge, player damage, invulnerability and respawn to Crew Core", () => {
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  assert.match(source, /dodgeEdge: !player\.hang && playerInput\.dash/);
  assert.match(source, /player\.combat\.dodgeRemaining/);
  assert.match(functionSource("damagePlayer"), /crewTakeDamage\(combat, 1, knockback, 2\.2, 1\.0\)/);
  assert.match(functionSource("damagePlayer"), /crewRespawnPlayer\(combat,\s*player\.worldX,\s*player\.worldY,\s*1\.5\)/);
  assert.match(source, /player\.combat\.invulnerableRemaining > 0/);
  assert.doesNotMatch(source, /dashReadyAt|dashUntil|invulnerableUntil/);
  assert.match(core, /function crewRespawnPlayer/);
  assert.match(core, /hitInvulnerability: 1\.0/);
});

test("Ring passes Crew combat state into the shared pose system", () => {
  assert.match(functionSource("updatePlayerSprite"), /combatState: player\.combat \? player\.combat\.state : "idle"/);
  assert.match(functionSource("updatePlayerSprite"), /combatKind: player\.combat && player\.combat\.attack/);
  assert.doesNotMatch(source, /player\.feel/);
});

test("Ring delegates health, damage and healing to Crew Core", () => {
  assert.doesNotMatch(source, /player\.hp|player\.maxHp/);
  assert.match(functionSource("damagePlayer"), /crewTakeDamage\(combat, 1, knockback, 2\.2, 1\.0\)/);
  assert.match(functionSource("damagePlayer"), /crewRespawnPlayer\(combat,\s*player\.worldX,\s*player\.worldY,\s*1\.5\)/);
  assert.match(functionSource("collectAt"), /crewRestoreHealth\(player\.combat, 1\)/);
  assert.match(functionSource("updateHud"), /p1\.combat\.hp/);
});


test("Ring feeds actual successful Crew beam recoil into the existing figure, not hit geometry",()=>{
 assert.match(functionSource("updatePlayerSprite"),/beamCombat: player\.combat/);
 assert.doesNotMatch(functionSource("playerWeaponMuzzle"),/beamVisualImpulse|crewBeamRecoilRoll/);
 const core=readFileSync(new URL("../mini-sim/assets/js/crew-core.js",import.meta.url),"utf8");
 assert.match(core,/player\.beamVisualImpulse=\{at:player\.time,strength:profile\.recoil,facing:/);
 assert.match(core,/rotation: hanging \|\| climbing \? 0 : sway \* motion\.sway \* amp\*\.65 \+ crewBeamRecoilRoll\(actor\.beamCombat\)/);
});

test("Ring muzzle tracks the actual barrel when turning and moving during invulnerability blink",()=>{
  class Vec {
    constructor(x,y,z){this.x=x;this.y=y;this.z=z;}
    clone(){return new Vec(this.x,this.y,this.z);}
    add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;}
  }
  const window={BCMCrewCore:{crewBeamWeaponProfile:()=>({id:"pointer"})}};
  const THREE={Vector3:Vec},crewSelection=[{}],texture={};
  const {updateHeldWeapon,playerWeaponMuzzle}=new Function("window","THREE","crewSelection","heldWeaponTexture",
    ["updateHeldWeapon","updateHeldMagazine","updateHeldHands","armHandPoint","playerWeaponHand"].map(functionSource).join("\n")+"\n"+functionSource("playerWeaponGrip")+"\n"+functionSource("playerWeaponMuzzle")+"\nreturn {updateHeldWeapon,playerWeaponMuzzle};")(window,THREE,crewSelection,()=>texture);
  const gun={material:{},center:{set(x,y){this.x=x;this.y=y;}},position:{copy(v){this.x=v.x;this.y=v.y;this.z=v.z;}},scale:{set(x,y){this.x=x;this.y=y;}}};
  const arm={visible:true,position:new Vec(1.3,2,0),material:{rotation:0,map:{}},scale:{y:.4}};
  const p={index:0,worldX:1,worldY:0,facing:1,heldWeapon:gun,sprite:{visible:true,scale:{y:1.5},position:{y:0}},legs:[null,null,arm]};
  updateHeldWeapon(p);
  assert.ok(gun.visible);const right=playerWeaponMuzzle(p);assert.ok(right.x>p.worldX);
  assert.ok(Math.abs(right.x-(gun.position.x+gun.scale.x*(124/128-gun.center.x)))<1e-9);
  assert.ok(Math.abs(right.y-(gun.position.y+gun.scale.y*(1-26.5/64-gun.center.y)))<1e-9);
  p.worldX=10;p.facing=-1;p.sprite.visible=false;arm.visible=false;arm.position=new Vec(9.7,2,0);
  updateHeldWeapon(p);
  const left=playerWeaponMuzzle(p);assert.equal(gun.visible,false);
  assert.ok(left.x>8&&left.x<10,"hidden shot must come from the current left-facing hand, not the old location");
  assert.ok(Math.abs(left.x-(gun.position.x+gun.scale.x*(4/128-gun.center.x)))<1e-9);
  p.hang={};updateHeldWeapon(p);assert.equal(p.weaponMuzzle,null);
});


function checkSlam(src) {
 const start=src.indexOf("      function performDownwardSlam("),end=src.indexOf("      function finishBossArena(",start);
 const run=new Function("worldState","window","damageCellMob","comicPop","updateHud",src.slice(start,end)+";return performDownwardSlam");
 const mob={alive:true,mesh:{position:{x:.9,y:0}},out:{box:{x0:.3,x1:1.5,y0:0}}};
 const player={worldX:0,ringCurrent:{mobs:[mob]}};
 let hits=0;
 const path={solidAt:(x,y)=>x>.35&&x<.65};
 const slam=run({cellPath:path},{},()=>{hits++;return true},()=>{},()=>{});
 const blocked=slam(player,{y:0},0);
 path.solidAt=()=>false;
 const open=slam(player,{y:0},0);
 return [blocked,open,hits];
}
test("Ring: удар сверху не проходит через стены",()=>{assert.deepEqual(checkSlam(source),[false,true,1]);});

test("Ring dispatches only beam events and respawns on the saved physical checkpoint",()=>{
 const start=source.indexOf("if(player.combat)player.combat.events.filter"),end=source.indexOf(";",start);
 assert.ok(start>=0&&end>start);
 const player={combat:{events:[{type:"downward-start"},{type:"beam-fired",id:1},{type:"player-health"},{type:"beam-fired",id:2}]}};
 const hits=[];Function("player","now","renderCrewBeamShot",source.slice(start,end+1))(player,17,(p,e,t)=>{assert.equal(p,player);assert.equal(t,17);hits.push(e.id);});
 assert.deepEqual(hits,[1,2]);
 const p={name:"P1",worldX:8,worldY:1,checkpointX:2,checkpointY:4,combat:{hp:1,maxHp:5},facing:1};
 const core=readFileSync(new URL("../mini-sim/assets/js/crew-core.js",import.meta.url),"utf8");
 const r0=core.indexOf("function crewRespawnPlayer("),r1=core.indexOf("function crewPlayerSnapshot(",r0);
 assert.ok(r0>=0&&r1>r0);
 const window={BCMCrewCore:{crewTakeDamage(c){c.hp--;return true;}}};
 window.BCMCrewCore.crewRespawnPlayer=Function("window",core.slice(r0,r1)+";return crewRespawnPlayer")(window);
 const damage=Function("window","worldState","updateHud",functionSource("damagePlayer")+";return damagePlayer")(window,{},()=>{});
 assert.equal(damage(p,0,9),true);assert.equal(p.worldX,2);assert.equal(p.worldY,4);assert.equal(p.combat.y,4);assert.equal(p.combat.hp,5);assert.equal(p.combat.invulnerableRemaining,1.5);
});
