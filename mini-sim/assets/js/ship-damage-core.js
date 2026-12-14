/* Ship damage core: the ship's own damage and repair, one state for every game (IDEA-045, mini-sim/SHIP_REPAIR.md).
   Owner 30.11.2026: "работаем над нормальной механикой урона и починки внутри корабля … разработка общей механики
   ремонта и фиксирования урона, включая ремонтные материалы toolkits, которые можно раздобыть на некоторых рынках в
   планетах, за квесты или собрать с разбитых кораблей". Independent spacecraft simulation; no Barotrauma code, art or text imported.

   Pure logic: no DOM, no THREE (node tests run it in a vm). Saved in localStorage so the damage outlives a jump,
   a landing and a reload.

     BCMShipDamage.ship()                    the live state: rooms (air, water, fire) and parts (plates, systems)
     BCMShipDamage.hit({ z, x, power, side }) a hit outside lands on the compartment under it (nose -z, stern +z)
     BCMShipDamage.step(dt, medium)          air vents through breaches in "space", water floods in "water";
                                             air and water flow through the open bulkheads; life support refills
                                             air, the pump drains water; fire needs air
     BCMShipDamage.repair(partId, dt)        a crew member at the part holding repair; spends toolkits
     BCMShipDamage.partAt(x, y)              the part a crew member at (x, y) in the hold can reach
     BCMShipDamage.effects()                 what the damage does outside: thrust, shields, guns, radar, hull
     BCMShipDamage.setPosts({ helm, radar, gun, shields })  who stands at which post in the hold (crew index)
     BCMShipDamage.postPower(id)             how well a post works: manned, its system, its compartment (air, water)
     BCMShipDamage.setShieldFocus(room) / setGunAim(yaw, pitch)  the shields crew's compartment, the gunner's aim
     BCMShipDamage.setShip({ id, size, hp }) / maxHp() / hp()  the ship's own hit points (by its class, or given)
     BCMShipDamage.setWalletToolkits(n) / toolkitsFromInventory(list) / available()  toolkits in the wallet, read only
     BCMShipDamage.cargo() / addToolkits(n, source)
     BCMShipDamage.save() / reset()
*/
(function (root) {
  "use strict";

  var KEY = "bcm-ship-damage-v1";
  // The hold's layout (hull-dive.js draws it): three compartments side by side, x from the nose (-) to the stern (+).
  var ROOMS = [
    { id: "nose", name: "нос", x0: -6.2, x1: -2.05 },
    { id: "hold", name: "трюм", x0: -1.95, x1: 1.95 },
    { id: "stern", name: "корма", x0: 2.05, x1: 6.2 }
  ];
  var LOW = -1.7, HIGH = 1.35;
  var PARTS = [
    { id: "nose-low", kind: "plate", room: 0, x: -4.1, y: LOW, name: "обшивка носа, низ" },
    { id: "nose-high", kind: "plate", room: 0, x: -4.1, y: HIGH, name: "обшивка носа, верх" },
    { id: "hold-low", kind: "plate", room: 1, x: 0, y: LOW, name: "обшивка трюма, низ" },
    { id: "hold-high", kind: "plate", room: 1, x: 0, y: HIGH, name: "обшивка трюма, верх" },
    { id: "stern-low", kind: "plate", room: 2, x: 4.1, y: LOW, name: "обшивка кормы, низ" },
    { id: "stern-high", kind: "plate", room: 2, x: 4.1, y: HIGH, name: "обшивка кормы, верх" },
    { id: "helm", kind: "system", room: 0, x: -4.5, y: -0.85, name: "штурвал" },
    { id: "radar", kind: "system", room: 0, x: -2.9, y: 0.35, name: "радар" },
    { id: "pump", kind: "system", room: 1, x: -1.3, y: -0.9, name: "насос" },
    { id: "gun", kind: "system", room: 1, x: 0.15, y: -0.9, name: "орудие" },
    { id: "shields", kind: "system", room: 1, x: 1.35, y: -0.9, name: "щиты" },
    { id: "life", kind: "system", room: 2, x: 2.9, y: -0.9, name: "жизнеобеспечение" },
    { id: "engine", kind: "system", room: 2, x: 4.45, y: -0.85, name: "двигатель" }
  ];
  // Suppressant charge is a physical inventory in each compartment,
  // not oxygen and not water. A full station can extinguish a full fire.
  const SUPPRESSION_CAP=1.35, SUPPRESSION_RATE=.30, SUPPRESSION_REFILL=.045;
  // CO2 inventory per nominal compartment volume; legacy air is not a pressure solver.
  const CO2_BASE=.0004, CO2_UNSAFE=.03, CO2_CAP=.30;
  // Sealed bilge pumps can work deeper than exposed consoles.
  const BREAKER_WATER={helm:.46,radar:.72,pump:.84,gun:.48,shields:.48,life:.68,engine:.70};
  const RESET_MARGIN=.15;
  var START_TOOLKITS = 3;
  var BREACH_AT = 35;          // a plate under this condition is breached
  var PATCH_TO = 30;           // a patch without toolkits brings a plate back to this
  var SYSTEM_BARE = 40;        // a system mended without toolkits reaches this at most
  var CLOSE_TIME = 4;          // seconds at a breach to close it
  var WELD_RATE = 12;          // plate condition per second of welding
  var FIX_RATE = 15;           // system condition per second of repair
  var PER_TOOLKIT = 25;        // system condition one toolkit pays for (owner 30.11.2026: hull is 1 toolkit = 1 HP)
  // The ship's hit points by its class (the published Star Atlas data gives classes and sizes, no hull numbers;
  // mini-sim/SHIP_REPAIR.md). HP = these × the hull's condition. A ship with its own number (later: Galia) gives hp.
  var CLASS_HP = { "xx-small": 60, "x-small": 100, small: 180, medium: 320, large: 560, capital: 1000, commander: 1800, titan: 3000 };
  var TOOLKIT_MINT = "tooLsNYLiVqzg8o4m3L2Uetbn62mvMWRqkog6PQeYKL";

  function fresh() {
    return {
      version: 1,
      rooms: ROOMS.map(function (r) { return { id: r.id, name: r.name, x0: r.x0, x1: r.x1, air: 1, water: 0, fire: 0, smoke: 0, temperatureC:22, co2:CO2_BASE, ventOpen:true, suppressant:SUPPRESSION_CAP }; }),
      parts: PARTS.map(function (p) {
        return { id: p.id, kind: p.kind, room: p.room, x: p.x, y: p.y, name: p.name, condition: 100, breach: 0, patched: false, work: 0, owed: 0, breakerTripped:false };
      }),
      cargo: { toolkits: START_TOOLKITS, wallet: 0, walletSpent: 0, log: [] },
      bulkheads: [{open:true},{open:true}],
      equipment: {life:true,pump:true},
      crewSurvival: Object.create(null),
      filterSeconds:0,
      hits: 0
    };
  }

  function damageKey(id) { return KEY + ":" + encodeURIComponent(id); }
  function load(key) {
    try {
      var raw = root.localStorage && root.localStorage.getItem(key || KEY);
      if (!raw) return fresh();
      var saved = JSON.parse(raw);
      var s = fresh();
      if (saved && Array.isArray(saved.rooms)) saved.rooms.forEach(function (r, i) { if (s.rooms[i]) { s.rooms[i].air = clamp(num(r.air, 1), 0, 1); s.rooms[i].water = clamp(num(r.water, 0), 0, 1); s.rooms[i].fire = clamp(num(r.fire, 0), 0, 1); s.rooms[i].smoke = clamp(num(r.smoke, 0), 0, 1); s.rooms[i].temperatureC=clamp(num(r.temperatureC,22),-80,180); s.rooms[i].co2=clamp(num(r.co2,CO2_BASE),0,CO2_CAP); s.rooms[i].ventOpen=r.ventOpen!==false; s.rooms[i].suppressant=clamp(num(r.suppressant,SUPPRESSION_CAP),0,SUPPRESSION_CAP); } });
      if (Array.isArray(saved?.bulkheads)) s.bulkheads.forEach((door,i)=>{door.open=saved.bulkheads[i]?.open!==false;});
      if (saved?.equipment) {s.equipment.life=saved.equipment.life!==false;s.equipment.pump=saved.equipment.pump!==false;}
      if (saved && Array.isArray(saved.parts)) saved.parts.forEach(function (p) {
        var own = s.parts.find(function (q) { return q.id === p.id; });
        if (!own) return;
        own.condition = clamp(num(p.condition, 100), 0, 100); own.patched = !!p.patched; own.work = clamp(num(p.work, 0), 0, 1); own.owed = Math.max(0, num(p.owed, 0)); own.breakerTripped=own.kind==="system"&&p.breakerTripped===true;
      });
      if (saved && saved.cargo) {
        s.cargo.toolkits = Math.max(0, Math.floor(num(saved.cargo.toolkits, START_TOOLKITS)));
        s.cargo.wallet = Math.max(0, Math.floor(num(saved.cargo.wallet, 0)));
        s.cargo.walletSpent = Math.max(0, Math.floor(num(saved.cargo.walletSpent, 0)));
      }
      if (saved?.crewSurvival && typeof saved.crewSurvival === "object") {
        Object.entries(saved.crewSurvival).slice(0,512).forEach(function ([id,v]) {
          if (validCrewId(id)) s.crewSurvival[id] = normalizeSurvival(v);
        });
      }
      s.filterSeconds=clamp(num(saved?.filterSeconds,0),0,60);
      s.hits = num(saved && saved.hits, 0);
      s.shipId = typeof saved?.shipId === "string" ? saved.shipId : "";
      s.parts.forEach(settle);
      return s;
    } catch (e) {
      return fresh();
    }
  }
  function num(v, d) { var n = Number(v); return v != null && v !== "" && isFinite(n) ? n : d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // Calico's personal reserve is physical state, keyed by ship and roster slot.
  // Provisional capacity; integer milliseconds/milli-HP avoid tick rounding drift.
  const SUIT_MS = 60000, CREW_HP_MILLI = 100000;
  function validCrewId(id) { return typeof id === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(id); }
  function normalizeSurvival(v) {
    return { reserveMs:Math.round(clamp(num(v?.reserveMs,60000),0,60000)),
      hpMilli:Math.round(clamp(num(v?.hpMilli,100000),0,100000)) };
  }
  function crewSurvival(id) {
    if (!validCrewId(id)) return null;
    const v = state.crewSurvival[id] || {reserveMs:SUIT_MS,hpMilli:CREW_HP_MILLI};
    return {airSeconds:v.reserveMs/1000,health:v.hpMilli/1000,incapacitated:v.hpMilli===0};
  }
  // A live manual avatar may take temporary ownership of its existing roster slot.
  // The lease is not saved and cannot cross ship changes.
  const survivalClaims = new Map();
  function isCrewSurvivalClaimed(id) { return survivalClaims.has(id); }
  function claimCrewSurvival(id) {
    if(!state.shipId || !validCrewId(id) || survivalClaims.has(id))return null;
    const token={}, shipId=state.shipId;
    survivalClaims.set(id,token);
    const valid=()=>state.shipId===shipId&&survivalClaims.get(id)===token;
    return {
      read:()=>valid()?crewSurvival(id):null,
      advance:(ms,room,resting,submerged)=>valid()&&advanceCrewSurvival(id,ms,room,resting,token,submerged),
      surface:(ms,unsafe,recovery,airMode)=>valid()&&advanceSurfaceSurvival(id,ms,unsafe,recovery,token,airMode),
      release:()=>{if(valid())survivalClaims.delete(id);}
    };
  }
  function advanceCrewSurvival(id, elapsedMs, roomId, resting, token, submerged=false) {
    if(survivalClaims.has(id)&&survivalClaims.get(id)!==token)return false;
    if (!validCrewId(id) || !Number.isSafeInteger(elapsedMs) || elapsedMs<=0 || elapsedMs>1000) return false;
    const room=state.rooms.find(r=>r.id===roomId);
    if (!room) return false;
    const old=state.crewSurvival[id] || {reserveMs:SUIT_MS,hpMilli:CREW_HP_MILLI};
    const next={...old};
    const beforeCO2=room.co2;
    const thermalRate=room.temperatureC>45?Math.min(8,(room.temperatureC-45)/10):room.temperatureC<5?Math.min(8,(5-room.temperatureC)/10):0;
    const heat=Math.round(Math.max(room.fire>.2?8*room.fire:0,thermalRate)*elapsedMs);
    if(room.air<0.3||room.smoke>.65||room.co2>=CO2_UNSAFE||submerged===true){
      next.reserveMs=Math.max(0,old.reserveMs-elapsedMs);
      next.hpMilli=Math.max(0,old.hpMilli-5*Math.max(0,elapsedMs-old.reserveMs));
    }else{
      next.reserveMs=Math.min(SUIT_MS,old.reserveMs+elapsedMs);
      // Only the owner of the crew survival tick exhales into the room, not a second view.
      room.co2=Math.min(CO2_CAP,room.co2+.0004*(elapsedMs/1000)*4/VOLUMES[state.rooms.indexOf(room)]);
      dirty=true;
      if(resting&&!heat)next.hpMilli=Math.min(CREW_HP_MILLI,old.hpMilli+5*elapsedMs);
    }
    if(heat)next.hpMilli=Math.max(0,next.hpMilli-heat);
    if(next.reserveMs===old.reserveMs&&next.hpMilli===old.hpMilli)return room.co2!==beforeCO2;
    state.crewSurvival[id]=next;dirty=true;return true;
  }
  // The surface lease owns the same reserve and HP as the manual avatar
  // aboard the ship. Ordinary breathable terrain never refills the suit.
  function advanceSurfaceSurvival(id,ms,unsafe,recovery,token,airMode){
    if(!validCrewId(id)||survivalClaims.get(id)!==token||!token||!Number.isSafeInteger(ms)||ms<=0||ms>1000)return false;
    if(airMode!==undefined&&airMode!=="vacuum"&&airMode!=="refill")return false;
    const old=state.crewSurvival[id]||{reserveMs:SUIT_MS,hpMilli:CREW_HP_MILLI};
    const reserveMs=airMode==="vacuum"?Math.max(0,old.reserveMs-ms):
      airMode==="refill"?Math.min(SUIT_MS,old.reserveMs+ms):old.reserveMs;
    const asphyxia=airMode==="vacuum"?5*Math.max(0,ms-old.reserveMs):0;
    const thermal=unsafe===true?2*ms:0;
    const hp=asphyxia+thermal>0?Math.max(0,old.hpMilli-asphyxia-thermal):
      airMode!=="vacuum"&&recovery===true&&old.hpMilli<25000?Math.min(25000,old.hpMilli+5*ms):old.hpMilli;
    if(hp===old.hpMilli&&reserveMs===old.reserveMs)return false;
    state.crewSurvival[id]={reserveMs,hpMilli:hp};dirty=true;return true;
  }
  function hash(n) {
    var h = (n | 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // Posts (IDEA-032, owner 26.11.2026: "вставать за радар … кто-то за пушками … за щитами, а если затопило тот сектор,
  // где щиты, они не работают"). A post is the place of its system in the hold.
  var POSTS = ["helm", "radar", "gun", "shields"];
  var posts = { helm: -1, radar: -1, gun: -1, shields: -1 };
  var shieldFocus = 1;              // the compartment the shields crew covers most: 0 nose, 1 middle, 2 stern
  var gunAim = { yaw: 0, pitch: 0 }; // the gunner's aim, -1..1 each (±60°)
  var shipInfo = { id: "", name: "", size: "small", hp: 0 };

  var state = load();
  var dirty = false;
  var saveClock = 0;

  /** A plate's breach follows its condition; a patch shrinks it to a quarter. */
  function settle(p) {
    if (p.kind !== "plate") return;
    var b = p.condition < BREACH_AT ? (BREACH_AT - p.condition) / BREACH_AT : 0;
    if (b === 0) p.patched = false;
    p.breach = p.patched ? b * 0.25 : b;
  }
  function part(id) { return state.parts.find(function (p) { return p.id === id; }) || null; }
  function partsIn(room) { return state.parts.filter(function (p) { return p.room === room; }); }

  function hit(h) {
    var z = num(h && h.z, 0);
    var power = Math.max(0, num(h && h.power, 0));
    if (!power) return null;
    state.hits += 1;
    var room = z < -0.35 ? 0 : z > 0.35 ? 2 : 1;
    // Manned shields (owner 30.11.2026: "в какую часть судна больше нужны щиты"): the compartment the shields crew
    // covers loses 80% less, the others 30% less, as well as the post works.
    power *= 1 - (room === shieldFocus ? 0.8 : 0.3) * postPower("shields");
    var side = h && (h.side === "high" || h.side === "low") ? h.side : (hash(state.hits * 31) < 0.5 ? "low" : "high");
    var plate = part(ROOMS[room].id + "-" + side);
    plate.condition = clamp(plate.condition - power * 2, 0, 100);
    plate.patched = false;
    plate.work = 0;
    settle(plate);
    partsIn(room).forEach(function (p, i) {
      if (p.kind !== "system") return;
      p.condition = clamp(p.condition - power * 0.6 * (0.5 + 0.5 * hash(state.hits * 97 + i)), 0, 100);
    });
    var r = state.rooms[room];
    if (power > 35 && r.air > 0.5 && hash(state.hits * 13) < power / 100) r.fire = Math.min(1, r.fire + 0.3);
    dirty = true;
    save(); // Damage during flight must survive even if the hold is never opened.
    return { room: room, plate: plate.id };
  }

  // A consumable cartridge improves existing life support, not a second air store.
  const FILTER_SECONDS=60;
  function filterRemaining(){return state.filterSeconds;}
  function canInstallFilter(){return !!state.shipId&&state.filterSeconds<=0&&part("life").condition>25;}
  function installFilter(){
    if(!canInstallFilter())return false;
    state.filterSeconds=FILTER_SECONDS;dirty=true;save();return true;
  }
  // Actual compartments share gas and liquid inventories only through open doors.
  const DOOR_X=[-2,2];
  const VOLUMES=ROOMS.map(r=>r.x1-r.x0);
  function setBulkhead(index,open){
    const door=state.bulkheads[index];
    if(!door||typeof open!=="boolean")return false;
    door.open=open;dirty=true;save();return true;
  }
  function setVent(index,open){
    const room=state.rooms[index];
    if(!room||typeof open!=="boolean")return false;
    room.ventOpen=open;dirty=true;save();return true;
  }
  function toggleBulkhead(index){
    const door=state.bulkheads[index];return door?setBulkhead(index,!door.open):false;
  }
  function constrainCrewX(from,to,radius=.22){
    if(!Number.isFinite(from)||!Number.isFinite(to))return from;
    let result=to;
    state.bulkheads.forEach((door,i)=>{
      if(door.open)return;
      const x=DOOR_X[i];
      if(from<=x&&result>x-radius)result=Math.min(result,x-radius);
      else if(from>x&&result<x+radius)result=Math.max(result,x+radius);
    });
    return result;
  }
  function setEquipment(id,on){
    if(!Object.prototype.hasOwnProperty.call(state.equipment,id)||typeof on!=="boolean")return false;
    state.equipment[id]=on;dirty=true;save();return true;
  }
  // Draining a flooded compartment does not automatically restart a circuit.
  function breakerStatus(id){
    const p=part(id),limit=BREAKER_WATER[id];
    if(!p||limit===undefined)return null;
    const water=state.rooms[p.room].water;
    return {tripped:p.breakerTripped===true,water,limit,flooded:water>=limit,
      resettable:p.breakerTripped===true&&water<=limit-RESET_MARGIN&&p.condition>25};
  }
  function wetFactor(id){
    const b=breakerStatus(id);
    if(!b)return 1;
    if(b.tripped||b.flooded)return 0;
    return clamp((b.limit-b.water)/RESET_MARGIN,.20,1);
  }
  function refreshBreakers(){
    let changed=false;
    for(const p of state.parts){
      if(p.kind!=="system"||p.breakerTripped||state.rooms[p.room].water<BREAKER_WATER[p.id])continue;
      p.breakerTripped=true;changed=true;
    }
    if(changed)dirty=true;
    return changed;
  }
  function resetBreaker(id){
    if(!breakerStatus(id)?.resettable)return false;
    part(id).breakerTripped=false;
    dirty=true;save();return true;
  }
  function electricalPower(){return clamp(part("engine").condition/30,0,1)*wetFactor("engine");}
  function systemPower(id){
    const p=part(id);
    if(!p||p.kind!=="system")return 0;
    return clamp(p.condition/100,0,1)*wetFactor(id)*(id==="engine"?1:electricalPower());
  }
  function equipmentPower(id){
    const device=part(id);
    if(!device||!state.equipment[id]||device.condition<=25)return 0;
    return systemPower(id);
  }
  function handPump(room,dt){
    const r=state.rooms[room];if(!r)return false;
    const before=r.water;r.water=Math.max(0,r.water-.16*clamp(num(dt,0),0,1));
    if(r.water!==before)dirty=true;
    return true;
  }
  // Conservative exchange in concentration units, weighted by compartment volume.
  function exchange(a,b,field,rate,dt,va,vb){
    const amount=(a[field]-b[field])*(-Math.expm1(-rate*dt))*va*vb/(va+vb);
    a[field]-=amount/va;b[field]+=amount/vb;
  }
  function step(dt, medium) {
    dt=clamp(num(dt,0),0,10);
    if(!dt)return;
    const water=medium==="water",rooms=state.rooms;
    const leaks=[0,0,0];
    state.parts.forEach(p=>{if(p.kind==="plate")leaks[p.room]+=p.breach;});
    const n=Math.ceil(dt/.1),elapsed=dt/n;
    let changed=false;
    for(let i=0;i<n;i++){
      rooms.forEach((r,j)=>{
        if(leaks[j]>0){
          changed=true;
          if(water)r.water=clamp(r.water+leaks[j]*.5*elapsed,0,1);
          else{const oldAir=r.air;r.air=clamp(r.air-leaks[j]*.6*elapsed,0,1);r.smoke*=Math.exp(-leaks[j]*elapsed);r.co2*=oldAir>0?r.air/oldAir:0;}
        }
      });
      // A vacuum/fire-suppressed compartment cannot ignite a neighbour before its own fire is extinguished.
      rooms.forEach(r=>{if(r.air<.15||r.water>.6){if(r.fire>0)changed=true;r.fire=0;}});
      state.bulkheads.forEach((door,j)=>{
        if(!door.open)return;
        const a=rooms[j],b=rooms[j+1],va=VOLUMES[j],vb=VOLUMES[j+1];
        exchange(a,b,"water",.75,elapsed,va,vb);
        if(Math.max(a.water,b.water)<.95){
          exchange(a,b,"air",.85,elapsed,va,vb);
          exchange(a,b,"smoke",.8,elapsed,va,vb);
          exchange(a,b,"co2",.85,elapsed,va,vb);
          // Shared room heat, no independent temperature store in either view.
          exchange(a,b,"temperatureC",.32,elapsed,va,vb);
        }
        const heat=(a.fire-b.fire)*.045*elapsed;
        if(heat>0&&a.fire>.55&&a.air>=.15&&a.water<=.6&&b.air>.3&&b.water<.5)b.fire=clamp(b.fire+heat,0,1);
        if(heat<0&&b.fire>.55&&b.air>=.15&&b.water<=.6&&a.air>.3&&a.water<.5)a.fire=clamp(a.fire-heat,0,1);
      });
      if(refreshBreakers())changed=true;
      const life=equipmentPower("life"),pump=equipmentPower("pump");
      const boosted=life>0?Math.min(elapsed,state.filterSeconds):0;
      if(boosted){state.filterSeconds=Math.max(0,state.filterSeconds-boosted);if(state.filterSeconds<1e-8)state.filterSeconds=0;dirty=true;}
      rooms.forEach((r,j)=>{
        const ventilation=r.ventOpen?life:0, filtered=r.ventOpen?boosted:0;
        if(r.air<1||r.water>0||r.fire>0||r.smoke>0)changed=true;
        if(r.air<.15||r.water>.6)r.fire=0;
        else if(r.fire>0){
          r.fire=clamp(r.fire+.04*elapsed*r.air,0,1);
          r.air=clamp(r.air-.05*r.fire*elapsed,0,1);
          r.smoke=clamp(r.smoke+.2*r.fire*elapsed,0,1);
          r.co2=Math.min(CO2_CAP,r.co2+.009*r.fire*elapsed);
          partsIn(j).forEach(p=>{if(p.kind==="system")p.condition=clamp(p.condition-6*r.fire*elapsed,0,100);});
        }
        // Thermal gameplay model: fire heats the room, powered climate control
        // pulls towards 22 C, flooded rooms exchange heat with cold water.
        // No ideal-gas pressure claim: air is still the legacy breathable fraction.
        const temp=r.temperatureC;
        r.temperatureC=clamp(temp+18*r.fire*elapsed+
          (22-temp)*(-Math.expm1(-.12*ventilation*elapsed))+
          (8-temp)*(-Math.expm1(-.20*r.water*elapsed)), -80,180);
        if(Math.abs(r.temperatureC-22)<1e-7)r.temperatureC=22;
        if(r.temperatureC!==temp||r.temperatureC!==22)changed=true;
        r.air=clamp(r.air+ventilation*(.04*elapsed+.02*filtered),0,1);
        r.smoke=clamp(r.smoke-(.012+.06*ventilation)*elapsed,0,1);
        // A powered scrubber removes CO2; a disabled/broken one cannot clean a sealed room.
        if(r.co2>CO2_BASE)r.co2=CO2_BASE+(r.co2-CO2_BASE)*Math.exp(-ventilation*(.16*elapsed+.12*filtered));
        if(r.co2!==CO2_BASE)changed=true;
        // Local extinguishing stations recharge from existing powered
        // life-support machinery only after the room is secure.
        if(r.fire<=.01&&r.water<.35&&r.air>=.4&&life>0&&r.suppressant<SUPPRESSION_CAP){
          r.suppressant=Math.min(SUPPRESSION_CAP,r.suppressant+SUPPRESSION_REFILL*life*elapsed);
          changed=true;
        }
      });
      rooms[1].water=clamp(rooms[1].water-.12*pump*elapsed,0,1);
    }
    if(changed)dirty=true;
    saveClock+=dt;
    if(dirty&&saveClock>2)save();
  }

  /** Puts out fire in a compartment (a crew member with the extinguisher / pump control there). */
  function douse(room, dt) {
    var r = state.rooms[room];
    if (!r) return 0;
    const amount=Math.min(r.fire,r.suppressant,SUPPRESSION_RATE*clamp(num(dt,0),0,10));
    if(amount>0){r.fire=Math.max(0,r.fire-amount);r.suppressant=Math.max(0,r.suppressant-amount);dirty=true;}
    return r.fire;
  }

  /** Toolkits the crew can use: the game's own, plus the wallet's not yet used up in this game. */
  function available() {
    return state.cargo.toolkits + Math.max(0, state.cargo.wallet - state.cargo.walletSpent);
  }
  function spend() {
    if (state.cargo.toolkits >= 1) {
      state.cargo.toolkits -= 1;
    } else if (state.cargo.wallet - state.cargo.walletSpent >= 1) {
      // Read only: the wallet is never touched; the game keeps its own tally of the wallet's toolkits it has used.
      state.cargo.walletSpent += 1;
    } else {
      return false;
    }
    state.cargo.log.push({ at: Date.now(), n: -1, source: "repair" });
    return true;
  }
  /** HP of one plate's condition point: the ship's HP spread over six plates. */
  function hpPerPoint() { return maxHp() / 100 / 6; }
  /** Pays for hp of hull repair: one toolkit per whole HP, the fraction carried on the plate. */
  function payHull(p, hp) {
    p.owed += hp;
    while (p.owed >= 0.999) {
      if (!spend()) return false;
      p.owed = Math.max(0, p.owed - 1);
    }
    return true;
  }

  /**
   * A crew member holds repair at a part. Returns what happened, for the hold's status line:
   *   { part, stage: "closing" | "patching" | "welding" | "fixing" | "done" | "needs-toolkit", progress, condition }
   */
  function repair(id, dt) {
    var p = part(id);
    dt = Math.max(0, num(dt, 0));
    if (!p || !dt) return null;
    dirty = true;
    if (p.kind === "plate") {
      var closeCost = Math.max(0, BREACH_AT + 1 - p.condition) * hpPerPoint();
      var canClose = available() + 1e-9 >= closeCost + p.owed;
      if (p.breach > 0 && (!p.patched || canClose)) {
        p.work = Math.min(1, p.work + dt / CLOSE_TIME);
        var progress = p.work;
        if (p.work >= 1) {
          p.work = 0;
          if (canClose && payHull(p, closeCost)) { p.patched = false; p.condition = Math.max(p.condition, BREACH_AT + 1); }
          else { p.patched = true; p.condition = Math.max(p.condition, PATCH_TO); }
          settle(p);
        }
        return { part: p.id, stage: canClose ? "closing" : "patching", progress: progress, condition: p.condition };
      }
      if (p.condition < 100) {
        // Limited kits still buy incremental welding, even after a temporary patch.
        var budget = Math.max(0, available() - p.owed);
        if (budget < 1e-8) return { part: p.id, stage: "needs-toolkit", progress: p.condition / 100, condition: p.condition };
        var step = Math.min(100 - p.condition, WELD_RATE * dt, budget / hpPerPoint());
        if (!payHull(p, step * hpPerPoint())) return { part: p.id, stage: "needs-toolkit", progress: p.condition / 100, condition: p.condition };
        p.condition = Math.min(100, p.condition + step);
        settle(p);
        return { part: p.id, stage: "welding", progress: p.condition / 100, condition: p.condition };
      }
      return { part: p.id, stage: "done", progress: 1, condition: 100 };
    }
    if (p.condition >= 100) return { part: p.id, stage: "done", progress: 1, condition: 100 };
    if (available() < 1 && p.condition >= SYSTEM_BARE) {
      return { part: p.id, stage: "needs-toolkit", progress: p.condition / 100, condition: p.condition };
    }
    var gain = Math.min(100 - p.condition, FIX_RATE * dt);
    p.condition += gain;
    p.owed += gain;
    if (p.owed >= PER_TOOLKIT && spend()) p.owed -= PER_TOOLKIT;
    return { part: p.id, stage: "fixing", progress: p.condition / 100, condition: p.condition };
  }

  /** The part a crew member standing at (x, y) in the hold can work on: the nearest within reach. */
  function canReach(p, x, y) {
    if (!p || Math.abs(x - p.x) >= 1.1) return false;
    if (Math.abs(constrainCrewX(x,p.x,0)-p.x)>1e-6) return false;
    // An upper plate can be welded from the dry floor using an extended repair tool.
    if (p.kind === "plate" && p.y > 0 && y < -0.8) return true;
    return Math.abs(y - p.y) <= (p.kind === "plate" ? 1.3 : 1.6);
  }
  function partAt(x, y) {
    // Within reach, a broken part comes before a whole one (a breach first), then the nearest: a crew member standing
    // between the helm and a breached plate mends the breach, not the whole helm.
    var best = null, bestScore = Infinity;
    state.parts.forEach(function (p) {
      if (!canReach(p, x, y)) return;
      var d = Math.abs(x - p.x) + Math.abs(y - p.y) * 0.25;
      var broken = p.breach > 0 || p.patched ? 0 : p.condition < 100 ? 1 : 2;
      var score = broken * 10 + d;
      if (score < bestScore) { bestScore = score; best = p; }
    });
    return best;
  }

  function setPosts(map) {
    POSTS.forEach(function (id) {
      var v = map && map[id];
      posts[id] = v === undefined || v === null || v === false || Number(v) < 0 ? -1 : Math.floor(Number(v) || 0);
    });
    return posts;
  }
  /** 0..1: nobody at the post, a dead system, or its compartment without air or under water is 0. */
  function postPower(id) {
    if (!(id in posts) || posts[id] < 0) return 0;
    var p = part(id);
    if (!p) return 0;
    var r = state.rooms[p.room];
    if (r.air < 0.3 || r.co2 >= CO2_UNSAFE || r.water >= 0.5) return 0;
    return systemPower(id);
  }

  function setShieldFocus(room) { shieldFocus = clamp(Math.round(num(room, 1)), 0, 2); return shieldFocus; }
  function setGunAim(yaw, pitch) { gunAim.yaw = clamp(num(yaw, 0), -1, 1); gunAim.pitch = clamp(num(pitch, 0), -1, 1); return gunAim; }
  function setShip(info) {
    var size = String(info && info.size || "").toLowerCase().replace(/\s+/g, "-").replace(/^xxsmall$/, "xx-small").replace(/^xsmall$/, "x-small");
    const id = String(info && info.id || "");
    if(id!==state.shipId)survivalClaims.clear();
    // Migrate the unbound legacy hull once; preserve existing shared cargo accounting.
    // Keyed records contain only physical damage, not cargo or wallet data.
    if (id && state.shipId && state.shipId !== id) {
      save();
      const cargo = state.cargo;
      state = load(damageKey(id));
      state.cargo = cargo;
      setPosts({}); shieldFocus = 1; gunAim = { yaw: 0, pitch: 0 };
    }
    const changed = id && state.shipId !== id;
    if (id) state.shipId = id;
    shipInfo = { id: id, name: String(info && info.name || ""), size: CLASS_HP[size] ? size : "small", hp: Math.max(0, num(info && info.hp, 0)),
      category: String(info && info.category || ""), holdKit: String(info && info.holdKit || "") };
    if (changed) save();
    return shipInfo;
  }
  function maxHp() { return shipInfo.hp > 0 ? shipInfo.hp : CLASS_HP[shipInfo.size] || CLASS_HP.small; }
  function hp() { return maxHp() * effects().hull / 100; }
  function toolkitsFromInventory(list) {
    return (Array.isArray(list) ? list : []).reduce(function (n, item) {
      return n + (item && String(item.mint) === TOOLKIT_MINT ? Math.max(0, Math.floor(num(item.amount, 0))) : 0);
    }, 0);
  }
  function setWalletToolkits(n) {
    state.cargo.wallet = Math.max(0, Math.floor(num(n, 0)));
    save();
    return available();
  }

  function factor(id) {
    var p=part(id);
    return (.35+.65*(p?p.condition:100)/100)*wetFactor(id)*(id==="engine"?1:electricalPower());
  }
  function effects() {
    var plates = state.parts.filter(function (p) { return p.kind === "plate"; });
    return {
      thrust: factor("engine"),
      shields: factor("shields"),
      guns: factor("gun"),
      radar: factor("radar"),
      steering: factor("helm"),
      hull: plates.reduce(function (s, p) { return s + p.condition; }, 0) / plates.length,
      engine: part("engine").condition
    };
  }

  function addToolkits(n, source) {
    var k = Math.max(0, Math.floor(num(n, 0)));
    if (!k) return state.cargo.toolkits;
    state.cargo.toolkits += k;
    state.cargo.log.push({ at: Date.now(), n: k, source: String(source || "") });
    if (state.cargo.log.length > 40) state.cargo.log.splice(0, state.cargo.log.length - 40);
    save();
    return state.cargo.toolkits;
  }

  function save() {
    saveClock = 0;
    dirty = false;
    try {
      if (root.localStorage) {
        const physical = { version: 1, shipId: state.shipId || "", rooms: state.rooms, parts: state.parts, bulkheads: state.bulkheads, equipment: state.equipment, hits: state.hits, crewSurvival: state.crewSurvival, filterSeconds:state.filterSeconds };
        root.localStorage.setItem(KEY, JSON.stringify({ ...physical, cargo: { toolkits: state.cargo.toolkits, wallet: state.cargo.wallet, walletSpent: state.cargo.walletSpent } }));
        if (physical.shipId) root.localStorage.setItem(damageKey(physical.shipId), JSON.stringify(physical));
      }
      return true;
    } catch (e) { return false; }
  }

  function reset() { const id = state.shipId; state = fresh(); state.shipId = id || ""; save(); return state; }

  root.BCMShipDamage = {
    ship: function () { return state; },
    hit: hit,
    step: step,
    setBulkhead,toggleBulkhead,setVent,constrainCrewX,setEquipment,electricalPower,equipmentPower,handPump,DOOR_X,
    breakerStatus,resetBreaker,systemPower,
    douse: douse,
    SUPPRESSION_CAP:SUPPRESSION_CAP, CO2_UNSAFE:CO2_UNSAFE,
    repair: repair,
    partAt: partAt,
    canReach: canReach,
    part: part,
    effects: effects,
    cargo: function () { return state.cargo; },
    addToolkits: addToolkits,
    setPosts: setPosts,
    setShieldFocus: setShieldFocus,
    shieldFocus: function () { return shieldFocus; },
    setGunAim: setGunAim,
    gunAim: function () { return { yaw: gunAim.yaw, pitch: gunAim.pitch }; },
    setShip: setShip,
    shipInfo: function () { return shipInfo; },
    maxHp: maxHp,
    hp: hp,
    available: available,
    toolkitsFromInventory: toolkitsFromInventory,
    setWalletToolkits: setWalletToolkits,
    TOOLKIT_MINT: TOOLKIT_MINT,
    postPower: postPower,
    crewSurvival: crewSurvival,
    filterRemaining,canInstallFilter,installFilter,
    claimCrewSurvival: claimCrewSurvival,
    isCrewSurvivalClaimed: isCrewSurvivalClaimed,
    advanceCrewSurvival: advanceCrewSurvival,
    posts: function () { return posts; },
    POSTS: POSTS,
    save: save,
    reset: reset,
    ROOMS: ROOMS
  };
})(typeof window !== "undefined" ? window : globalThis);
