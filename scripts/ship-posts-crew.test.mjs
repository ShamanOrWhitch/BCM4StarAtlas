// Owner 30.11.2026: "отдельный пост на корабле для оружия, для управления и для щитов, чтобы персонажи внутри трюма
// сами выбирали, кто будет управлять кораблём, а кто щиты или стрелять бегать; при том пилот корабля имеет простой
// выстрел перед собой по прямой, а второй пилот, вставший за пушки, чтобы имел возможность управлять прицельно, куда
// стрелять, или в какую часть судна больше нужны щиты; ещё toolkits считываются тоже с кошелька, и от количества
// toolkits зависит хп: 1 toolkit = 1 hp корабля; запасы прочности кораблей … по разным кораблям свои".
// Design: mini-sim/SHIP_REPAIR.md, "Посты, прицел, HP и toolkits из кошелька".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const TOOLKIT = "tooLsNYLiVqzg8o4m3L2Uetbn62mvMWRqkog6PQeYKL";

function core() {
  const store = new Map();
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/ship-damage-core.js"), ctx);
  const D = ctx.BCMShipDamage;
  D.reset();
  return D;
}
const lostIn = (D, room) => {
  const id = ["nose", "hold", "stern"][room] + "-low";
  const before = D.part(id).condition;
  D.hit({ z: [-1, 0, 1][room], power: 30, side: "low" });
  return before - D.part(id).condition;
};

test("the shields post covers the compartment its crew chose more than the rest", () => {
  const D = core();
  assert.equal(typeof D.setShieldFocus, "function", "the shields post cannot choose a compartment");
  const bare = lostIn(D, 0);
  D.reset();
  D.setPosts({ shields: 1 });
  D.setShieldFocus(0);
  const nose = lostIn(D, 0);
  const stern = lostIn(D, 2);
  assert.ok(nose <= bare * 0.25, `the covered nose lost ${nose} of ${bare}`);
  assert.ok(stern < bare && stern > nose * 2, `the uncovered stern lost ${stern}, the covered nose ${nose}`);
});

test("each ship has its own hit points by its class; repairing the hull costs one toolkit per hit point", () => {
  const D = core();
  assert.equal(typeof D.setShip, "function", "the ship has no hit points of its own");
  D.setShip({ id: "x", size: "xx-small" });
  assert.equal(D.maxHp(), 60);
  D.setShip({ id: "t", size: "titan" });
  assert.equal(D.maxHp(), 3000);
  D.setShip({ id: "s", size: "small" });
  assert.equal(D.maxHp(), 180);
  D.part("hold-low").condition = 70; // 30% of one of six plates: 180 × 0.3 / 6 = 9 HP lost
  assert.equal(Math.round(D.hp()), 171);
  D.cargo().toolkits = 20;
  for (let t = 0; t < 10; t += 0.1) D.repair("hold-low", 0.1);
  assert.equal(D.part("hold-low").condition, 100);
  assert.equal(D.cargo().toolkits, 11, `9 HP of welding cost ${20 - D.cargo().toolkits} toolkits`);
});

test("toolkits in the wallet count (read only): spent ones are kept in the game's own tally, never below zero", () => {
  const D = core();
  assert.equal(D.toolkitsFromInventory([{ mint: TOOLKIT, amount: 120 }, { mint: "other", amount: 5 }]), 120);
  D.cargo().toolkits = 0;
  D.setWalletToolkits(120);
  assert.equal(D.available(), 120, "the wallet's toolkits are not available for repair");
  D.setShip({ id: "s", size: "small" });
  D.part("hold-low").condition = 40;
  for (let t = 0; t < 10; t += 0.1) D.repair("hold-low", 0.1);
  assert.equal(D.part("hold-low").condition, 100);
  assert.equal(D.available(), 102, "welding 18 HP did not draw 18 of the wallet's toolkits");
  assert.equal(D.cargo().walletSpent, 18);
  D.setWalletToolkits(10); // the wallet holds fewer now than the game has used
  assert.equal(D.available(), 0);
  assert.match(read("mini-sim/assets/js/crew-wallet.js"), /setWalletToolkits\(/, "the wallet scan never reads the toolkits");
  assert.doesNotMatch(read("mini-sim/assets/js/ship-damage-core.js"), /signTransaction|sendTransaction|signAndSend/, "the ship core touches the wallet");
});

test("posts are taken with X, not stood near; the gunner aims, the pilot fires straight ahead", () => {
  const hold = read("mini-sim/assets/js/hull-dive.js");
  assert.match(hold, /function takePost\(/, "the crew cannot take a post");
  assert.doesNotMatch(hold, /Math\.abs\(player\.x - at\.x\) < 0\.6\)/, "a post is still manned by whoever walks past it");
  assert.match(hold, /gunAim\.(yaw|pitch)/, "the gunner cannot aim");
  assert.match(hold, /D\.setShieldFocus\(/, "the shields crew cannot choose a compartment");
  const sim = read("mini-sim/assets/js/mini-sim.js");
  assert.match(sim, /function pilotShot\(/, "the pilot has no shot of his own");
  assert.match(sim, /gunnerShot\(event\.detail\?\.aim, event\.detail\?\.power \?\? 1\)/, "legacy gunner event must pass the aim");
  assert.match(hold, /BCMiniSimGunShot\?\.\(\{ yaw: gunAim\.yaw, pitch: gunAim\.pitch \}, gunPower\)/);
  const from=sim.indexOf("function gunnerShot("),to=sim.indexOf("let shipClassShared",from);
  assert.ok(from>=0&&to>from);
  const calls=[],events={},window={addEventListener:(name,fn)=>{events[name]=fn;},BCMShipDamage:{effects:()=>({guns:.8}),electricalPower:()=>.5}};
  const api=Function("window","shipBolt","tactics","let running=true;"+sim.slice(from,to)+";return {gunnerShot,pilotShot,stop(){running=false;}}")(window,(...args)=>{calls.push(args);return {};},{});
  const aim={yaw:.4,pitch:-.3};
  assert.equal(api.gunnerShot(aim,.6),true);
  assert.deepEqual(calls[0],[aim,.6,0x74efff,"ship-gun-bolt"]);
  events["bcm:ship-gun"]({detail:{aim,power:.7}});
  assert.deepEqual(calls[1],[aim,.7,0x74efff,"ship-gun-bolt"]);
  assert.equal(api.pilotShot(),true);
  assert.deepEqual(calls[2],[{yaw:0,pitch:0},.4,0xffd27a,"ship-pilot-bolt"]);
  assert.equal(api.pilotShot(),false);
  assert.equal(api.gunnerShot(aim,.1),false);
  api.stop();assert.equal(api.gunnerShot(aim,.8),false);assert.equal(calls.length,3);
});

// Owner 30.11.2026: "в трюме кораблём управляет тот, кто за штурвалом … отключается управление, если он отходит от
// штурвала, вроде x" and "просто нужна кнопка активации того, кто за чем стоит и чем управляет, на расстоянии
// бесконфликтном и визуально понятном". One X for every station (the helm too), zones on the floor that do not
// overlap, a label over each station saying who holds it.
test("one X for every station, zones that do not overlap, each labelled with who holds it", () => {
  const hold = read("mini-sim/assets/js/hull-dive.js");
  const block = hold.slice(hold.indexOf("const STATIONS = ["), hold.indexOf("];", hold.indexOf("const STATIONS = [")));
  const zones = [...block.matchAll(/id: "(\w+)", x0: (-?[\d.]+), x1: (-?[\d.]+), at: (-?[\d.]+)/g)].map((m) => ({ id: m[1], x0: +m[2], x1: +m[3], at: +m[4] }));
  assert.deepEqual(zones.map((z) => z.id), ["helm", "radar", "gun", "shields"], "the stations are not helm, radar, gun, shields");
  for (let i = 1; i < zones.length; i += 1) assert.ok(zones[i].x0 - zones[i - 1].x1 >= 0.3, `the ${zones[i - 1].id} and ${zones[i].id} zones touch`);
  for (const z of zones) assert.ok(z.at > z.x0 && z.at < z.x1, z.id + " stands outside its own zone");
  assert.match(hold, /if \(helmOwner === index\) \{\s*helmOwner = -1;/, "X does not release the helm through the one station path");
  assert.doesNotMatch(hold, /leavingPilot\.x = Math\.min\(6, leavingPilot\.x \+ 1\.15\)/, "leaving the helm still pushes the pilot out of its zone");
  // 30.11.2026: no lit zones or captions; each post is its hold kit's picture (scripts/hold-kits.test.mjs).
  assert.match(hold, /window\.BCMHoldKits/, "the stations have no picture to see");
});

// Found by the hold probe (0.16.72): stepping off the helm keeps the pilot by the helm; F there kept mending the (now
// whole) helm and never reached the breached nose plate next to it.
test("repair at a spot takes the broken part within reach before a whole one, a breach first", () => {
  const D = core();
  D.part("nose-low").condition = 0;
  D.ship().parts.forEach((p) => { if (p.kind === "plate") p.breach = p.condition < 35 ? (35 - p.condition) / 35 : 0; });
  assert.equal(D.partAt(-4.75, -1.43).id, "nose-low", "by the whole helm, repair does not reach the breach");
  D.part("nose-low").condition = 100; D.part("nose-low").breach = 0;
  assert.equal(D.partAt(-4.75, -1.43).id, "helm", "with nothing broken, the nearest part is not taken");
});

test("hold gun spends ammunition only after the exterior accepts the aimed shot",()=>{
  const hold=read("mini-sim/assets/js/hull-dive.js");
  const from=hold.indexOf("function fireWeapon("),to=hold.indexOf("function roomAt(",from);
  assert.ok(from>=0&&to>from);
  const p={x:0},calls=[];
  const window={BCMShipDamage:{postPower:()=>.7},BCMiniSimGunShot:(aim,power)=>{calls.push([aim,power]);return false;}};
  let faster=1;
  const gun=Function("window","players","notifyStatus","say","postOf","postFaster",
    "let ammo=3,maxAmmo=3,shotCooldown=0,helmOwner=-1;const gunAim={yaw:.5,pitch:-.25};"+hold.slice(from,to)+";return {fireWeapon,ammo:()=>ammo,cooldown:()=>shotCooldown}")(
    window,[p],()=>{},(a,b)=>b,()=>"gun",()=>faster);
  gun.fireWeapon(p);assert.equal(gun.ammo(),3);assert.equal(gun.cooldown(),0);
  assert.deepEqual(calls[0],[{yaw:.5,pitch:-.25},.7]);
  window.BCMiniSimGunShot=()=>true;gun.fireWeapon(p);assert.equal(gun.ammo(),2);assert.equal(gun.cooldown(),.42);
  window.BCMShipDamage.postPower=()=>.1;gun.fireWeapon(p);assert.equal(gun.ammo(),2);
  // IDEA-160, D4: a gunner with the Command ability shoots again sooner.
  window.BCMShipDamage.postPower=()=>1;faster=2;gun.fireWeapon(p);assert.equal(gun.ammo(),1);assert.equal(gun.cooldown(),.21);
});

test("X at a post boundary cannot silently toggle nearby ventilation or hatches",()=>{
  const hold=read("mini-sim/assets/js/hull-dive.js");
  const from=hold.indexOf("const STATIONS = ["),zonesEnd=hold.indexOf("];",from)+2;
  const a=hold.indexOf("function stationAt("),b=hold.indexOf("    // Read only, for QA:",a);
  const c=hold.indexOf("const VENT_X="),d=hold.indexOf("    let pilotMode",c);
  assert.ok(from>=0&&zonesEnd>from&&a>=0&&b>a&&c>=0&&d>c);
  const source=hold.slice(from,zonesEnd)+hold.slice(a,b)+hold.slice(c,d);
  const D=core(),player={x:1.001,y:-1.43};
  const api=Function("D","player","say","notifyStatus",
    "const window={},floor=-1.43,players=[player],POST_NAMES={helm:'helm',radar:'radar',gun:'gun',shields:'shields'};let helmOwner=-1,pilotMode=false;const friendHost=null,postOwner={radar:-1,gun:-1,shields:-1};const core=()=>D;"+source+";return {takePost,stationAt,localControl,postOf,helm:()=>helmOwner}")(
      D,player,(a,b)=>b,()=>{});
  const originalVent=D.ship().rooms[1].ventOpen;
  assert.equal(api.stationAt(player),"shields");
  assert.equal(api.takePost(0),true);
  assert.equal(api.postOf(0),"shields","X in shields zone must take shields, not vent");
  assert.equal(D.ship().rooms[1].ventOpen,originalVent);
  assert.equal(api.takePost(0),true);
  assert.equal(api.postOf(0),null);
  player.x=.72;
  assert.equal(api.stationAt(player),null);
  assert.equal(api.takePost(0),true);
  assert.equal(D.ship().rooms[1].ventOpen,!originalVent,"keyboard still reaches vent");
  player.x=1.8;
  const originalDoor=D.ship().bulkheads[1].open;
  assert.equal(api.takePost(0),true);
  assert.equal(api.postOf(0),"shields","X by door edge still takes shields");
  assert.equal(D.ship().bulkheads[1].open,originalDoor);
  api.takePost(0);
  player.x=2.35;
  assert.equal(api.stationAt(player),null);
  assert.equal(api.takePost(0),true);
  assert.equal(D.ship().bulkheads[1].open,!originalDoor,"door can be toggled outside station");
  player.x=-5.65;
  const frontVent=D.ship().rooms[0].ventOpen;
  assert.equal(api.stationAt(player),null);
  assert.equal(api.takePost(0),true);
  assert.equal(D.ship().rooms[0].ventOpen,!frontVent,"forward vent has its own keyboard position");
  player.x=-4.75;
  assert.equal(api.takePost(0),true);
  assert.equal(api.helm(),0);
  api.takePost(0);
  player.x=.15;
  assert.equal(api.takePost(0),true);
  assert.equal(api.postOf(0),"gun");
  api.takePost(0);
  // Explicit pointer selection is still available near the edge of a post.
  player.x=1.001;
  const vent=D.ship().rooms[1].ventOpen;
  assert.equal(api.localControl(player,0,.72),true);
  assert.equal(D.ship().rooms[1].ventOpen,!vent);
});
