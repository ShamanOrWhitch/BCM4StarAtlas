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
     BCMShipDamage.setPosts({ helm, radar, gun, shields }, skills)  who stands at which post in the hold (crew index), and how skilled: 0, 1, 2
     BCMShipDamage.postPower(id)             how well a post works: manned, its system, its compartment (air, water)
     BCMShipDamage.setShieldFocus(room) / setGunAim(yaw, pitch)  the shields crew's compartment, the gunner's aim
     BCMShipDamage.setShip({ id, size, hp }) / maxHp() / hp()  the ship's own hit points (by its class, or given)
     BCMShipDamage.setWalletToolkits(n, owner) / walletLeft() / toolkitsFromInventory(list) / available()  toolkits in the wallet, read only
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
  // Normalized molar inventories per nominal half-room volume at 22 C.
  // Values are reference-atmosphere equivalents, not mass percentages.
  const CO2_BASE=.0004, CO2_UNSAFE=.03, CO2_CAP=.30;
  const GAS_MASS=Object.freeze({H2:2.016,He:4.003,CH4:16.04,H2O:18.015,N2:28.014,CO:28.01,O2:31.998,Ar:39.948,CO2:44.01,Cl2:70.906});
  const GAS_KEYS=Object.keys(GAS_MASS), STANDARD_GAS=Object.freeze({H2:0,He:0,CH4:0,H2O:0,N2:.7808,CO:0,O2:.2095,Ar:.0093,CO2:CO2_BASE,Cl2:0});
  // Owner 24.12.2026: gases that matter in the hold. Hydrogen from a broken reactor gathers under the ceiling and burns,
  // chlorine from a broken life support lies on the floor and chokes. Game thresholds and rates, not chemistry data.
  const H2_FLAMMABLE=.04, CL2_UNSAFE=.005, HARMFUL=["H2","CO","CO2","CH4","Cl2"];
  const SYSTEM_LEAKS=Object.freeze({engine:{gas:"H2",below:60,rate:.02,cap:.25},life:{gas:"Cl2",below:60,rate:.004,cap:.06}});
  // The portable pump: room -1 while it is carried. The tank holds oxygen in volume-weighted units (one full room is ~.85).
  const PUMP_MODES=Object.freeze(["off","waste","fill","release","auto"]), TANK_CAP=1.2, TANK_START=.8, PUMP_RATE=.10;
  function freshGasPump(){return {room:-1,high:false,mode:"off",tank:TANK_START,work:""};}
  const REF_K=295.15, REF_KPA=101.325;
  // Game-scale normalized molar inventory, not a real respirator rating.
  // A finite sorbent retains selected contaminants; captured material
  // remains part of the hull's inventory rather than disappearing.
  const DUCT_FILTER_CAP=.20, DUCT_FILTER_KEYS=["CO2","CO","CH4"];
  function freshDuctFilter(){return {enabled:false,soot:0,captured:{CO2:0,CO:0,CH4:0}};}
  function filterLoad(f){return DUCT_FILTER_KEYS.reduce((n,k)=>n+f.captured[k],f.soot||0);}
  function captureDuctGas(f,k,n,power){
    if(!f?.enabled||!DUCT_FILTER_KEYS.includes(k)||power<=0)return 0;
    const caught=Math.min(n*.85*power,Math.max(0,DUCT_FILTER_CAP-filterLoad(f)));
    f.captured[k]+=caught;return caught;
  }
  const gasRound=n=>Math.round(n*1e12)/1e12;
  function totalGas(layer){return GAS_KEYS.reduce((n,k)=>n+layer[k],0);}
  function roomGasMean(r,k){return (r.gasLayers[0][k]+r.gasLayers[1][k])*.5;}
  function gasLayer(saved,air=1,co2=CO2_BASE){
    return Object.fromEntries(GAS_KEYS.map(k=>[k,clamp(num(saved?.[k],k==="CO2"?co2:STANDARD_GAS[k]*air),0,20)]));
  }
  function initAtmosphere(r,saved){
    const air=clamp(num(saved?.air,1),0,1),co2=clamp(num(saved?.co2,CO2_BASE),0,CO2_CAP);
    r.gasLayers=[gasLayer(saved?.gasLayers?.[0],air,co2),gasLayer(saved?.gasLayers?.[1],air,co2)];
    // Keep older scenes and save files compatible; new simulation never
    // transfers gas by assigning these aggregate compatibility fields.
    Object.defineProperties(r,{
      air:{enumerable:true,get(){return gasRound(clamp(roomGasMean(r,"O2")/STANDARD_GAS.O2,0,1));},
        set(v){v=clamp(num(v,0),0,1);for(const l of r.gasLayers)for(const k of ["O2","N2","Ar"])l[k]=STANDARD_GAS[k]*v;}},
      co2:{enumerable:true,get(){return gasRound(roomGasMean(r,"CO2"));},
        set(v){for(const l of r.gasLayers)l.CO2=clamp(num(v,0),0,CO2_CAP);}}
    });return r;
  }
  function thermalFactor(r){return (r.temperatureC+273.15)/REF_K;}
  function layerPressure(r,l){return totalGas(l)*thermalFactor(r);}
  function roomPressure(r){return (layerPressure(r,r.gasLayers[0])+layerPressure(r,r.gasLayers[1]))*.5*REF_KPA;}
  function gasAt(index,height){
    const r=state.rooms[index];if(!r)return null;
    const t=Number.isFinite(height)?clamp(height,0,1):.5;
    const g=Object.fromEntries(GAS_KEYS.map(k=>[k,r.gasLayers[0][k]*(1-t)+r.gasLayers[1][k]*t]));
    const total=totalGas(g),pressureKPa=roomPressure(r),partialO2=g.O2*thermalFactor(r)*REF_KPA;
    const fractions=Object.fromEntries(GAS_KEYS.map(k=>[k,total>0?g[k]/total:0]));
    // Game thresholds, not a real-world life support specification.
    const unsafe=partialO2<.3*STANDARD_GAS.O2*REF_KPA||pressureKPa<25||pressureKPa>180||
      g.CO2>=CO2_UNSAFE||g.CO>=.0005||g.Cl2>=CL2_UNSAFE;
    return {pressureKPa,partialO2,fractions,inventory:g,unsafe};
  }
  // Sample both physical layers without averaging away a hazardous pocket.
  function gasAlarm(){
    for(const [species,limit] of [["Cl2",CL2_UNSAFE],["CO",.0005],["CO2",CO2_UNSAFE],["H2",H2_FLAMMABLE]]){
      for(const r of state.rooms){
        const low=r.gasLayers[0][species]>=limit,high=r.gasLayers[1][species]>=limit;
        if(low||high)return {room:r.name,species,layer:low&&high?"both":low?"floor":"ceiling"};
      }
    }
    return null;
  }
  function setRoomGas(index,species,value,layer){
    const r=state.rooms[index];if(!r||!GAS_KEYS.includes(species)||!Number.isFinite(value)||value<0||value>20||
      (layer!==undefined&&layer!==0&&layer!==1))return false;
    for(let i=0;i<2;i++)if(layer===undefined||i===layer)r.gasLayers[i][species]=value;
    dirty=true;save();return true;
  }
  // Game-scale photosynthesis: each captured CO2 molecule contributes one
  // carbon unit to the physical crop and releases one O2 molecule. Both
  // half-room layers are debited proportionally; neither may go negative.
  // Other biomass elements and water chemistry remain separate work.
  function photosynthesize(index,requested){
    const r=state.rooms[index];if(!r||!Number.isFinite(requested)||requested<=0||electricalPower()<=0)return 0;
    const total=r.gasLayers.reduce((n,l)=>n+l.CO2,0),taken=Math.min(total,requested);
    if(taken<=0)return 0;
    for(const l of r.gasLayers){const q=taken*(l.CO2/total);l.CO2=Math.max(0,l.CO2-q);l.O2+=q;}
    dirty=true;return taken;
  }
  // A clean cartridge can feed either adjacent bed with the valve shut.
  // Gas transfer counts volume, crops count the sum of two layer concentrations.
  function nitrogenReserve(index){
    const r=state.rooms[index];
    return r?roomGasMean(r,"N2")*VOLUMES[index]:0;
  }
  // Game-scale nitrogen fixation by the hydroponic culture.
  function fixNitrogen(index,amount){
    const available=nitrogenReserve(index);
    if(!available||!Number.isFinite(amount)||amount<=0||electricalPower()<=0)return 0;
    const used=Math.min(available,amount);
    for(const layer of state.rooms[index].gasLayers)layer.N2*=1-used/available;
    dirty=true;return used;
  }
  function feedFromDuct(index,requested){
    if(!Number.isInteger(index)||!state.rooms[index]||!Number.isFinite(requested)||requested<=0||systemPower("life")<=0)return 0;
    const half=VOLUMES[index]*.5;
    let used=0;
    for(const j of [index-1,index]){
      const d=state.ducts[j],f=d?.filter;
      if(!f||d.open||d.fan||f.enabled||f.soot||f.captured.CO||f.captured.CH4)continue;
      const amount=Math.min(f.captured.CO2,Math.max(0,requested*half-used));
      f.captured.CO2-=amount;used+=amount;
    }
    if(used>0){
      for(const layer of state.rooms[index].gasLayers)layer.O2+=used/(2*half);
      dirty=true;
    }
    return used/half;
  }
  // One cargo water unit = .002 normalized volume-weighted H2O units.
  // Gas concentration is not mass: account for the actual compartment volume.
  const WATER_VAPOR_PER_UNIT=.002;
  function waterVapor(index){
    const r=state.rooms[index];return r?roomGasMean(r,"H2O")*VOLUMES[index]/WATER_VAPOR_PER_UNIT:0;
  }
  function evaporateWater(index,units){
    const r=state.rooms[index];if(!r||!Number.isFinite(units)||units<=0)return false;
    const concentration=units*WATER_VAPOR_PER_UNIT/VOLUMES[index];
    for(const layer of r.gasLayers)layer.H2O+=concentration;
    dirty=true;return true;
  }
  function condenseWater(index,units=1){
    const r=state.rooms[index];if(!r||!Number.isFinite(units)||units<=0||electricalPower()<=0)return false;
    const available=waterVapor(index);if(available+1e-10<units||available<=0)return false;
    const fraction=Math.min(1,units/available);for(const layer of r.gasLayers)layer.H2O*=1-fraction;
    dirty=true;return true;
  }
  // Pressure-driven bulk flow carries every constituent in its source
  // proportion; diffusion continues even at equal total pressure.
  function gasExchange(a,b,dt,va,vb,pressureHead=0,capture=null){
    let flow=0;
    for(let i=0;i<2;i++){
      const x=a.gasLayers[i],y=b.gasLayers[i],av=va*.5,bv=vb*.5;
      const ta=thermalFactor(a),tb=thermalFactor(b);
      const delta=layerPressure(a,x)-layerPressure(b,y)+pressureHead;
      const amount=Math.abs(delta)*(-Math.expm1(-2.4*dt))/(ta/av+tb/bv);
      const src=delta>=0?x:y,dst=delta>=0?y:x,sv=delta>=0?av:bv,dv=delta>=0?bv:av;
      const total=totalGas(src),moved=Math.min(total*sv,amount);
      if(total>0&&moved>0)for(const k of GAS_KEYS){
        const n=moved*src[k]/total;src[k]-=n/sv;dst[k]+=(n-(capture?.(k,n)||0))/dv;
      }
      flow+=Math.sign(delta)*moved;
      for(const k of GAS_KEYS)exchange(x,y,k,.45,dt,av,bv);
    }
    return flow/Math.max(.001,dt);
  }
  // Two vertical zones with conserved inventories. Buoyancy bias is
  // deliberately accelerated for readable gameplay, not atmospheric CFD.
  function stratify(r,dt,mixing){
    const low=r.gasLayers[0],high=r.gasLayers[1],mix=clamp(mixing,0,1);
    let changed=false;
    for(const k of GAS_KEYS){
      const total=low[k]+high[k],bias=clamp((29-GAS_MASS[k])/29*.24,-.24,.24)*(1-.8*mix);
      const target=total*(.5+bias);
      const shift=(target-high[k])*(-Math.expm1(-(.25+mix)*dt));
      if(Math.abs(shift)>1e-10)changed=true;
      high[k]+=shift;low[k]-=shift;
    }
    return changed;
  }
  function addBreath(r,amount,height){
    const t=clamp(num(height,.5),0,1);
    for(let i=0;i<2;i++){const l=r.gasLayers[i],used=Math.min(l.O2,amount*2*(i?t:1-t));l.O2-=used;l.CO2+=used;}
  }
  function burnGas(r,amount){
    for(const l of r.gasLayers){const used=Math.min(l.O2,amount*STANDARD_GAS.O2);l.O2-=used;l.CO2+=used;}
  }
  function ventilateGas(r,rate,filtered,dt){
    if(!rate)return false;
    const fill=Math.min(1-r.air,rate*(.04*dt+.02*filtered));
    const keep=Math.exp(-rate*(.16*dt+.12*filtered));
    let changed=fill>0;
    for(const l of r.gasLayers){
      for(const k of ["O2","N2","Ar"])l[k]+=Math.max(0,fill)*STANDARD_GAS[k];
      // Recirculating ventilation must not silently destroy recoverable humidity.
      for(const k of ["CO2","CO","CH4","H2","He","Cl2"]){
        const target=STANDARD_GAS[k],before=l[k];
        if(before>target)l[k]=target+(before-target)*keep;
        if(Math.abs(l[k]-before)>1e-12)changed=true;
      }
    }
    return changed;
  }
  /** What a broken system lets out into its compartment, per second (BUG: gases had no source in the game). */
  function leakSystems(dt){
    let changed=false;
    for(const id in SYSTEM_LEAKS){
      const s=SYSTEM_LEAKS[id],p=part(id),r=p&&state.rooms[p.room];
      if(!r||p.condition>=s.below)continue;
      const n=Math.min(Math.max(0,s.cap-roomGasMean(r,s.gas)),s.rate*(1-p.condition/s.below)*dt);
      if(n>0){for(const l of r.gasLayers)l[s.gas]+=n;changed=true;}
    }
    return changed;
  }
  /** Hydrogen meets a fire: 2 H2 + O2 -> 2 H2O, a flash that feeds the fire. */
  function igniteHydrogen(r){
    if(r.fire<=.02)return false;
    let burnt=0;
    for(const l of r.gasLayers)if(l.H2>=H2_FLAMMABLE){const q=Math.min(l.H2,2*l.O2);l.H2-=q;l.O2-=q/2;l.H2O+=q;burnt+=q;}
    if(burnt<=0)return false;
    r.fire=clamp(r.fire+Math.min(.5,burnt*2),0,1);r.temperatureC=clamp(r.temperatureC+burnt*120,-80,180);
    state.flashes=(state.flashes||0)+1;
    return true;
  }
  /** The pump works on the half of the compartment its nozzle is in: that is why its height matters. */
  function runGasPump(dt){
    const g=state.gasPump,r=state.rooms[g.room];
    g.work="";
    if(!r||g.mode==="off")return false;
    const power=electricalPower();if(power<=0){g.work="no-power";return false;}
    const l=r.gasLayers[g.high?1:0],half=VOLUMES[g.room]*.5;
    const suck=()=>{
      let n=0;
      for(const k of HARMFUL){const extra=l[k]-STANDARD_GAS[k];if(extra>1e-6){const q=extra*(-Math.expm1(-.55*power*dt));l[k]-=q;n+=q;}}
      return n>1e-9;
    };
    const release=()=>{
      if(roomGasMean(r,"O2")>=STANDARD_GAS.O2)return false;
      const n=Math.min(g.tank,PUMP_RATE*power*dt);if(n<=0)return false;
      g.tank-=n;l.O2+=n/half;return true;
    };
    const dirtyAir=HARMFUL.some(k=>l[k]-STANDARD_GAS[k]>(k==="CO"||k==="Cl2"?.0003:.004));
    let done=false;
    if(g.mode==="waste"||g.mode==="auto"&&dirtyAir)done=suck()&&(g.work="waste");
    else if(g.mode==="fill"){const n=Math.min(l.O2*half,TANK_CAP-g.tank,PUMP_RATE*power*dt);if(n>1e-9){l.O2-=n/half;g.tank+=n;done=g.work="fill";}}
    else done=release()&&(g.work="release");
    return !!done;
  }
  function gasPump(){return {...state.gasPump,cap:TANK_CAP};}
  function setGasPump(next){
    const g=state.gasPump,o=next||{},before=g.room+"|"+g.high+"|"+g.mode;
    if(o.room!==undefined)g.room=Number.isInteger(o.room)&&state.rooms[o.room]?o.room:-1;
    if(o.high!==undefined)g.high=o.high===true;
    if(PUMP_MODES.includes(o.mode))g.mode=o.mode;
    if(before!==g.room+"|"+g.high+"|"+g.mode){dirty=true;save();}
    return gasPump();
  }
  // The damage-control party (owner 24.12.2026: "своя команда до сих пор не двигается … ничего никто не чинит"). Free Crew run
  // to a fire, a breach, a leaking system or water by themselves, in every view, because the ship's own clock drives them.
  // They stop the disaster; the full repair stays with the player, and so do most of the toolkits.
  const PARTY=Object.freeze({wait:2.5,walk:2.2,skill:.6,systemTo:75,wearBelow:50,wear:.2});
  let partySource=null;
  const party=new Map();
  // The source gives null when this ship carries nobody but the pilot: then there is no party, and the old rules stay.
  function setPartySource(fn){partySource=typeof fn==="function"?fn:null;party.clear();}
  const badAir=r=>r.air<.3||r.smoke>.65||gasAt(state.rooms.indexOf(r),.5).unsafe;
  function partyTasks(){
    const list=[];
    state.rooms.forEach((r,i)=>{
      const mine=state.parts.filter(p=>p.room===i);
      if(r.fire>(party.job("fire:"+i)?0:.02)&&r.suppressant>.01)list.push({key:"fire:"+i,kind:"fire",room:i,x:(r.x0+r.x1)/2,rank:0});
      for(const p of mine)if(p.kind==="plate"&&p.breach>0&&!p.patched)list.push({key:p.id,kind:"repair",room:i,x:p.x,part:p.id,rank:1});
      for(const p of mine)if(p.kind==="system"&&p.condition<(party.job(p.id)?PARTY.systemTo:60))list.push({key:p.id,kind:"repair",room:i,x:p.x,part:p.id,rank:SYSTEM_LEAKS[p.id]?2:3});
      if(r.water>.12)list.push({key:"water:"+i,kind:"pump",room:i,x:(r.x0+r.x1)/2+.5,rank:4});
    });
    return list.sort((a,b)=>a.rank-b.rank);
  }
  party.job=key=>[...party.values()].some(w=>w.job===key);
  function runParty(dt){
    const called=partySource?.();party.aboard=!!called;
    if(!called){if(party.size)party.clear();return false;}
    const crew=called.filter(c=>validCrewId(c.id)&&!survivalClaims.has(c.id)&&!crewSurvival(c.id).incapacitated);
    for(const id of party.keys())if(!crew.some(c=>c.id===id))party.delete(id);
    const tasks=partyTasks();
    if(!tasks.length){for(const w of party.values()){w.job=null;w.doing="idle";}party.alarm=0;return false;}
    party.alarm=(party.alarm||0)+dt;
    if(party.alarm<PARTY.wait)return false;
    let changed=false;
    for(const c of crew){
      if(!party.has(c.id))party.set(c.id,{id:c.id,x:Number.isFinite(c.x)?c.x:0,job:null,doing:"idle",facing:1});
      const w=party.get(c.id);
      // IDEA-160, D4: work = { repair, fire, pump } from the aptitudes of the NFT, 1 without them.
      w.work=c.work||null;
      if(w.job&&!tasks.some(t=>t.key===w.job))w.job=null;
    }
    // Nobody walks into bad air with less than ten seconds left in the suit.
    const pace=(w,t)=>Math.max(1,Math.min(2,num(w.work?.[t.kind],1)));
    const canGo=(w,t)=>Math.abs(constrainCrewX(w.x,t.x)-t.x)<.3&&(!badAir(state.rooms[t.room])||crewSurvival(w.id).airSeconds>10);
    for(const w of party.values())if(w.job&&!canGo(w,tasks.find(t=>t.key===w.job)))w.job=null;
    for(const t of tasks){
      if(party.job(t.key))continue;
      const free=[...party.values()].filter(w=>!w.job&&canGo(w,t)&&(w.gaveUp!==t.key||available()>=1)).sort((a,b)=>Math.abs(a.x-t.x)-4*pace(a,t)-Math.abs(b.x-t.x)+4*pace(b,t))[0];
      if(free)free.job=t.key;
    }
    for(const w of party.values()){
      const t=tasks.find(q=>q.key===w.job);
      if(!t){w.doing="idle";continue;}
      const d=t.x-w.x;
      if(Math.abs(d)>.35){w.doing="run";w.facing=Math.sign(d);w.x=constrainCrewX(w.x,w.x+Math.sign(d)*Math.min(Math.abs(d),PARTY.walk*dt));changed=true;continue;}
      w.doing=t.kind;changed=true;
      const effort=dt*PARTY.skill*pace(w,t);
      if(t.kind==="fire")douse(t.room,effort);
      else if(t.kind==="pump")handPump(t.room,effort);
      else{const r=repair(t.part,effort);if(r&&(r.stage==="needs-toolkit"||r.stage==="patching"&&part(t.part).patched)){w.gaveUp=t.key;w.job=null;}}
    }
    return changed;
  }
  /** Who is doing what now: [{ id, x, room, doing: "idle"|"run"|"fire"|"repair"|"pump", part, facing }]. */
  function partyState(){
    return [...party.values()].map(w=>({id:w.id,x:w.x,room:w.x<DOOR_X[0]?0:w.x<DOOR_X[1]?1:2,doing:w.doing,part:w.job,facing:w.facing}));
  }
  /** A half-broken system left alone gets worse: with nobody to mend it the ship goes dark (owner: "корабль должен тухнуть"). */
  // Owner 27.12: what the Crew has just looked after runs better for a while: it does not wear, and the radar and the shields
  // work at half power without anybody at the post.
  const tended={};
  function tend(id,seconds){if(!part(id))return false;tended[id]=clamp(num(seconds,100),0,300);return true;}
  function tendedParts(){const list={};for(const id in tended)if(tended[id]>0)list[id]=tended[id];return list;}
  function wearSystems(dt){
    let changed=false;
    for(const p of state.parts)if(p.kind==="system"&&!(tended[p.id]>0)&&p.condition>0&&p.condition<PARTY.wearBelow&&!party.job(p.id)){p.condition=Math.max(0,p.condition-PARTY.wear*dt);changed=true;}
    return changed;
  }
  /** What to do first in this compartment: { code, room, part?, gas?, high? }. The words are the view's. */
  function airAdvice(index){
    const look=i=>{
      const r=state.rooms[i],mine=state.parts.filter(p=>p.room===i);
      const plate=mine.find(p=>p.kind==="plate"&&p.breach>0);
      if(r.fire>.02)return {code:"fire",room:i,gas:r.gasLayers.some(l=>l.H2>=H2_FLAMMABLE)?"H2":null};
      if(plate)return {code:"breach",room:i,part:plate.id};
      const leak=mine.find(p=>SYSTEM_LEAKS[p.id]&&p.condition<SYSTEM_LEAKS[p.id].below);
      if(leak)return {code:"leak",room:i,part:leak.id,gas:SYSTEM_LEAKS[leak.id].gas};
      for(const [k,limit] of [["Cl2",CL2_UNSAFE*.4],["H2",H2_FLAMMABLE*.4],["CO",.0005],["CO2",CO2_UNSAFE*.7]]){
        const low=r.gasLayers[0][k],high=r.gasLayers[1][k];
        if(Math.max(low,high)>=limit)return {code:"gas",room:i,gas:k,high:high>low};
      }
      if(r.water>.1)return {code:"water",room:i};
      if(r.air<.6)return {code:"air",room:i};
      return null;
    };
    const here=look(index);if(here)return here;
    for(let i=0;i<state.rooms.length;i++)if(i!==index){const far=look(i);if(far)return {code:"go",room:i,why:far.code};}
    return {code:"ok",room:index};
  }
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

  var WALLETS_KEPT = 8;        // wallets whose tally is remembered

  function fresh() {
    return {
      version: 1,
      rooms: ROOMS.map(function (r) { return initAtmosphere({ id: r.id, name: r.name, x0: r.x0, x1: r.x1, water: 0, fire: 0, smoke: 0, temperatureC:22, ventOpen:true, suppressant:SUPPRESSION_CAP }); }),
      parts: PARTS.map(function (p) {
        return { id: p.id, kind: p.kind, room: p.room, x: p.x, y: p.y, name: p.name, condition: 100, breach: 0, patched: false, work: 0, owed: 0, breakerTripped:false };
      }),
      cargo: { toolkits: START_TOOLKITS, wallet: 0, walletSpent: 0, walletKey: "", spentBy: {}, log: [] },
      bulkheads: [{open:true},{open:true}],
      // Separate, normally isolated passive ducts; a closed hatch still blocks Crew and water.
      ducts: Array.from({length:2},()=>({open:false,fan:0,flow:0,filter:freshDuctFilter()})),
      equipment: {life:true,pump:true},
      gasPump: freshGasPump(),
      crewSurvival: Object.create(null),
      filterSeconds:0,
      hits: 0
    };
  }

  // Owner 17.12: on the Calico the systems stand where their objects stand on the deck (deck y → side x):
  // helm and radar on the bridge, gun in the turret room, shields in the workshop (starboard), pump in the medbay,
  // engine (reactor) and life support (water barrel) in the power room (port). Other ships keep the generic layout.
  var SHIP_LAYOUTS = {
    "calico-evac": { helm:{x:-5.1,room:0}, radar:{x:-4.45,room:0}, gun:{x:-2.7,room:0}, pump:{x:-1.0,room:1},
      shields:{x:3.2,room:2}, engine:{x:2.6,room:2}, life:{x:4.0,room:2} }
  };
  function applyLayout(s) {
    var L = SHIP_LAYOUTS[s && s.shipId] || {};
    s.parts.forEach(function (p) {
      var def = PARTS.find(function (q) { return q.id === p.id; }), o = L[p.id];
      if (!def) return;
      p.x = o ? o.x : def.x; p.room = o ? o.room : def.room;
    });
  }
  function layoutOf(id) { return SHIP_LAYOUTS[id] || null; }
  function damageKey(id) { return KEY + ":" + encodeURIComponent(id); }
  function load(key) {
    try {
      var raw = root.localStorage && root.localStorage.getItem(key || KEY);
      if (!raw) return fresh();
      var saved = JSON.parse(raw);
      // Owner 19.12 (live): a save where every Crew is incapacitated was a dead end. Nobody could walk, enter the
      // hold or repair, and every new game opened the same vented ship. Such a ship is towed in and refitted:
      // the game starts with a whole ship and a living crew.
      if (allCrewDown(saved)) return fresh();
      var s = fresh();
      if (saved && Array.isArray(saved.rooms)) saved.rooms.forEach(function (r, i) { if (s.rooms[i]) { s.rooms[i].gasLayers=[gasLayer(r.gasLayers?.[0],clamp(num(r.air,1),0,1),clamp(num(r.co2,CO2_BASE),0,CO2_CAP)),gasLayer(r.gasLayers?.[1],clamp(num(r.air,1),0,1),clamp(num(r.co2,CO2_BASE),0,CO2_CAP))]; s.rooms[i].water = clamp(num(r.water, 0), 0, 1); s.rooms[i].fire = clamp(num(r.fire, 0), 0, 1); s.rooms[i].smoke = clamp(num(r.smoke, 0), 0, 1); s.rooms[i].temperatureC=clamp(num(r.temperatureC,22),-80,180); s.rooms[i].ventOpen=r.ventOpen!==false; s.rooms[i].suppressant=clamp(num(r.suppressant,SUPPRESSION_CAP),0,SUPPRESSION_CAP); } });
      if (Array.isArray(saved?.bulkheads)) s.bulkheads.forEach((door,i)=>{door.open=saved.bulkheads[i]?.open!==false;});
      if (Array.isArray(saved?.ducts)) s.ducts.forEach((duct,i)=>{
        const d=saved.ducts[i];duct.open=d?.open===true;const fan=d?.fan;duct.fan=fan===-1||fan===1?fan:0;
        duct.tripped=!duct.open&&d?.tripped===true;
        duct.filter.enabled=d?.filter?.enabled===true;
        for(const k of DUCT_FILTER_KEYS)duct.filter.captured[k]=clamp(num(d?.filter?.captured?.[k],0),0,Math.max(0,DUCT_FILTER_CAP-filterLoad(duct.filter)));
        duct.filter.soot=clamp(num(d?.filter?.soot,0),0,Math.max(0,DUCT_FILTER_CAP-filterLoad(duct.filter)));
      });
      if (saved?.gasPump) Object.assign(s.gasPump,{room:s.rooms[saved.gasPump.room]?saved.gasPump.room:-1,high:saved.gasPump.high===true,mode:PUMP_MODES.includes(saved.gasPump.mode)?saved.gasPump.mode:"off",tank:clamp(num(saved.gasPump.tank,TANK_START),0,TANK_CAP)});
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
        s.cargo.walletKey = /^w[0-9a-z]{1,8}$/.test(saved.cargo.walletKey) ? saved.cargo.walletKey : "";
        if (saved.cargo.spentBy && typeof saved.cargo.spentBy === "object") Object.entries(saved.cargo.spentBy).slice(-WALLETS_KEPT).forEach(function ([k, v]) {
          if (/^w[0-9a-z]{1,8}$/.test(k)) s.cargo.spentBy[k] = Math.max(0, Math.floor(num(v, 0)));
        });
      }
      if (saved?.crewSurvival && typeof saved.crewSurvival === "object") {
        Object.entries(saved.crewSurvival).slice(0,512).forEach(function ([id,v]) {
          if (validCrewId(id)) s.crewSurvival[id] = normalizeSurvival(v);
        });
      }
      s.filterSeconds=clamp(num(saved?.filterSeconds,0),0,60);
      s.hits = num(saved && saved.hits, 0);
      s.shipId = typeof saved?.shipId === "string" ? saved.shipId : "";
      applyLayout(s);
      s.parts.forEach(settle);
      return s;
    } catch (e) {
      return fresh();
    }
  }
  function allCrewDown(saved) {
    var cs = saved && saved.crewSurvival;
    if (!cs || typeof cs !== "object") return false;
    var rows = Object.keys(cs).filter(validCrewId).map(function (id) { return cs[id]; });
    return rows.length > 0 && rows.every(function (v) { return num(v && v.hpMilli, 100000) <= 0; });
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
      advance:(ms,room,resting,submerged,height)=>valid()&&advanceCrewSurvival(id,ms,room,resting,token,submerged,height),
      surface:(ms,unsafe,recovery,airMode)=>valid()&&advanceSurfaceSurvival(id,ms,unsafe,recovery,token,airMode),
      firstAid:()=>valid()&&firstAid(id),
      treat:points=>valid()&&treatCrew(id,points),
      release:()=>{if(valid())survivalClaims.delete(id);}
    };
  }
  // BUG-110: nobody is left to help. The suit's own kit puts an unconscious Crew on his feet with some air to get away.
  function firstAid(id){
    const old=state.crewSurvival[id];if(!old||old.hpMilli>0)return false;
    state.crewSurvival[id]={reserveMs:Math.max(old.reserveMs,30000),hpMilli:25000};dirty=true;return true;
  }
  // IDEA-160, D4: a Crew with the Medical aptitude gives health back. The unconscious are for the rescue, not for this.
  function treatCrew(id,points){
    const old=state.crewSurvival[id],add=Math.round(num(points,0)*1000);
    if(!old||!(add>0)||old.hpMilli<=0||old.hpMilli>=CREW_HP_MILLI)return false;
    state.crewSurvival[id]={...old,hpMilli:Math.min(CREW_HP_MILLI,old.hpMilli+add)};dirty=true;return true;
  }
  function advanceCrewSurvival(id, elapsedMs, roomId, resting, token, submerged=false,height=.5) {
    if(survivalClaims.has(id)&&survivalClaims.get(id)!==token)return false;
    if (!validCrewId(id) || !Number.isSafeInteger(elapsedMs) || elapsedMs<=0 || elapsedMs>1000) return false;
    const room=state.rooms.find(r=>r.id===roomId);
    if (!room) return false;
    const old=state.crewSurvival[id] || {reserveMs:SUIT_MS,hpMilli:CREW_HP_MILLI};
    const next={...old};
    const beforeCO2=room.co2;
    const thermalRate=room.temperatureC>45?Math.min(8,(room.temperatureC-45)/10):room.temperatureC<5?Math.min(8,(5-room.temperatureC)/10):0;
    const heat=Math.round(Math.max(room.fire>.2?8*room.fire:0,thermalRate)*elapsedMs);
    if(room.air<0.3||room.smoke>.65||gasAt(state.rooms.indexOf(room),height).unsafe||submerged===true){
      next.reserveMs=Math.max(0,old.reserveMs-elapsedMs);
      next.hpMilli=Math.max(0,old.hpMilli-5*Math.max(0,elapsedMs-old.reserveMs));
    }else{
      next.reserveMs=Math.min(SUIT_MS,old.reserveMs+elapsedMs);
      // Only the owner of the crew survival tick exhales into the room, not a second view.
      addBreath(room,.0004*(elapsedMs/1000)*4/VOLUMES[state.rooms.indexOf(room)],height);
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
      airMode!=="vacuum"&&recovery===true&&old.hpMilli<25000?Math.min(25000,old.hpMilli+5*ms):
      // Rest in a safe surface spot (owner 16.12.2026, survival by adapting): 1 hp a second up to full.
      airMode!=="vacuum"&&recovery==="rest"&&old.hpMilli<CREW_HP_MILLI?Math.min(CREW_HP_MILLI,old.hpMilli+ms):old.hpMilli;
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
  var postSkills = { helm: 0, radar: 0, gun: 0, shields: 0 }; // 0, 1 minor, 2 major: BCMHoldLife.postSkill of who stands there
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
    // covers loses 80% less, the others 30% less, as well as the post works. An engineer there: 86/40% (minor), 92/50% (major).
    power *= 1 - (room === shieldFocus ? [0.8, 0.86, 0.92] : [0.3, 0.4, 0.5])[postSkills.shields] * postPower("shields");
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
  function filterOperating(){return state.filterSeconds>0&&equipmentPower("life")>0&&state.rooms.some(r=>r.ventOpen);}
  function canInstallFilter(){return !!state.shipId&&state.filterSeconds<=0&&part("life").condition>25;}
  function installFilter(){
    if(!canInstallFilter())return false;
    state.filterSeconds=FILTER_SECONDS;dirty=true;save();return true;
  }
  // Actual compartments share gas and liquid inventories only through open doors.
  const DOOR_X=[-2,2];
  const VOLUMES=ROOMS.map(r=>r.x1-r.x0);
  // Transient flow measured by the gas solver; never persist old jets or
  // carry them over when the player switches hulls.
  let leakState=null, leakFlows=Object.create(null);
  function breachFlow(id){
    const p=part(id),entry=leakFlows[id];
    if(leakState!==state||!p||p.kind!=="plate"||p.breach<=0||!entry)return 0;
    return entry.rate*Math.min(1,p.breach/entry.opening);
  }
  // Bounded gameplay velocity from pressure-driven doorway and breach jets.
  function draftAt(x){
    if(!Number.isFinite(x))return 0;
    let speed=0;
    state.bulkheads.forEach((door,i)=>{
      if(!door.open)return;
      const d=Math.abs(x-DOOR_X[i]),flow=num(door.flow,0);
      speed+=Math.sign(flow)*Math.min(3.5,Math.max(0,Math.abs(flow)-.12)*2.1)*Math.max(0,1-d/2.2);
    });
    const room=x < DOOR_X[0] ? 0 : x < DOOR_X[1] ? 1 : 2;
    for(const p of state.parts){
      if(p.kind!=="plate"||p.room!==room)continue;
      const d=p.x-x,flow=breachFlow(p.id);
      speed+=Math.sign(d)*Math.min(3.5,Math.max(0,flow-.12)*2.1)*Math.max(0,1-Math.abs(d)/2.2);
    }
    return clamp(speed,-3.5,3.5);
  }
  function driftCrewX(x,dt,braced=false){
    const delta=draftAt(x)*clamp(num(dt,0),0,.1)*(braced?.15:1);
    if(!delta)return x;
    return clamp(constrainCrewX(x,x+delta),-6,6);
  }
  function setBulkhead(index,open){
    const door=state.bulkheads[index];
    if(!door||typeof open!=="boolean")return false;
    door.open=open;if(!open)door.flow=0;dirty=true;save();return true;
  }
  function setVent(index,open){
    const room=state.rooms[index];
    if(!room||typeof open!=="boolean")return false;
    room.ventOpen=open;dirty=true;save();return true;
  }
  // A duct valve controls a narrow independent gas path, not the hatch.
  // Flow is signed nose -> stern in reference inventory units per second.
  function setDuct(index,open){
    if(!Number.isInteger(index)||typeof open!=="boolean")return false;
    const duct=state.ducts[index];if(!duct)return false;
    duct.tripped=false;duct.open=open;if(!open)duct.flow=0;dirty=true;save();return true;
  }
  // Fan command: -1 toward the nose, 0 passive, +1 toward the stern.
  // The fan uses the existing powered life-support machinery, independently
  // of the room replenishment switch; no free power or second gas inventory.
  function setDuctFan(index,direction){
    if(!Number.isInteger(index)||![-1,0,1].includes(direction)||!state.ducts[index])return false;
    const duct=state.ducts[index];
    duct.fan=direction;duct.flow=0;dirty=true;save();return true;
  }
  function ductFanPower(index){
    const duct=state.ducts[index];
    if(!duct?.open||!duct.fan||Math.max(state.rooms[index].water,state.rooms[index+1].water)>=.65)return 0;
    return systemPower("life");
  }
  function setDuctFilter(index,enabled){
    if(!Number.isInteger(index)||typeof enabled!=="boolean"||!state.ducts[index])return false;
    state.ducts[index].filter.enabled=enabled;dirty=true;save();return true;
  }
  // A crew service action on an isolated cartridge vents contaminants
  // overboard. Keep the separate CO2 fraction for the hydroponics feed.
  function purgeDuctFilter(index){
    const d=state.ducts[index];
    if(!Number.isInteger(index)||!d||d.open||d.fan!==0||d.filter.enabled||systemPower("life")<=0)return 0;
    const f=d.filter,removed=f.soot+f.captured.CO+f.captured.CH4;
    if(removed>0){
      f.soot=f.captured.CO=f.captured.CH4=0;
      dirty=true;save();
    }
    return removed;
  }
  function ductFilterStatus(index){
    const f=state.ducts[index]?.filter;if(!f)return null;
    const load=filterLoad(f),remaining=Math.max(0,DUCT_FILTER_CAP-load);
    return {enabled:f.enabled,soot:f.soot,captured:{...f.captured},load,capacity:DUCT_FILTER_CAP,remaining,
      operating:f.enabled&&remaining>1e-9&&ductFanPower(index)>0};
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
  // The lamp of a compartment: steady on a healthy bus, unsteady on a weak one, out without power (then only the slow
  // red emergency light is left). A fire in the room lights it by itself.
  function lampState(index,seconds){
    const r=state.rooms[index],power=electricalPower(),t=Number(seconds)||0,shift=(Number(index)||0)*2.1;
    const drop=power>=.7?0:(.7-power)*(.5+.5*Math.sin(t*5.3+shift)*Math.sin(t*2.1+shift));
    const main=power<=.02?0:clamp(.25+.75*power-drop,0,1);
    return {main,emergency:main>0?0:.6+.4*Math.sin(t*2.2),fire:r?clamp(r.fire,0,1):0};
  }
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
    for(const id in tended)tended[id]=Math.max(0,tended[id]-dt);
    const water=medium==="water",rooms=state.rooms;
    const leaks=[0,0,0],vented=[0,0,0];
    state.parts.forEach(p=>{if(p.kind==="plate")leaks[p.room]+=p.breach;});
    const n=Math.ceil(dt/.1),elapsed=dt/n;
    let changed=false;
    if(partySource){if(runParty(dt))changed=true;if(party.aboard&&wearSystems(dt))changed=true;}
    for(let i=0;i<n;i++){
      rooms.forEach((r,j)=>{
        if(leaks[j]>0){
          changed=true;
          if(water)r.water=clamp(r.water+leaks[j]*.5*elapsed,0,1);
          else{
            const keep=Math.exp(-1.5*leaks[j]*elapsed);
            const inventory=(totalGas(r.gasLayers[0])+totalGas(r.gasLayers[1]))*.5*VOLUMES[j];
            vented[j]=inventory*(1-keep)/elapsed;
            for(const l of r.gasLayers)for(const k of GAS_KEYS)l[k]*=keep;
            r.smoke*=Math.exp(-leaks[j]*elapsed);
          }
        }
      });
      if(!water&&leakSystems(elapsed))changed=true;
      if(runGasPump(elapsed))changed=true;
      rooms.forEach(r=>{if(igniteHydrogen(r))changed=true;});
      // A vacuum/fire-suppressed compartment cannot ignite a neighbour before its own fire is extinguished.
      rooms.forEach(r=>{if(r.air<.15||r.water>.6){if(r.fire>0)changed=true;r.fire=0;}});
      state.bulkheads.forEach((door,j)=>{
        door.flow=0;if(!door.open)return;
        const a=rooms[j],b=rooms[j+1],va=VOLUMES[j],vb=VOLUMES[j+1];
        exchange(a,b,"water",.75,elapsed,va,vb);
        if(Math.max(a.water,b.water)<.95){
          door.flow=gasExchange(a,b,elapsed,va,vb);
          if(Math.abs(door.flow)>1e-10||GAS_KEYS.some(k=>Math.abs(roomGasMean(a,k)-roomGasMean(b,k))>1e-10))changed=true;
          exchange(a,b,"smoke",.8,elapsed,va,vb);
          // Shared room heat, no independent temperature store in either view.
          exchange(a,b,"temperatureC",.32,elapsed,va,vb);
        }
        const heat=(a.fire-b.fire)*.045*elapsed;
        if(heat>0&&a.fire>.55&&a.air>=.15&&a.water<=.6&&b.air>.3&&b.water<.5)b.fire=clamp(b.fire+heat,0,1);
        if(heat<0&&b.fire>.55&&b.air>=.15&&b.water<=.6&&a.air>.3&&a.water<.5)a.fire=clamp(a.fire-heat,0,1);
      });
      // Ducts share the exact gas inventories with the door solver. Their
      // smaller conductance limits pressure jets, with no Crew/liquid route
      // and no direct flame propagation. They are blocked by near-full flooding.
      state.ducts.forEach((duct,j)=>{
        duct.flow=0;if(!duct.open)return;
        const a=rooms[j],b=rooms[j+1],va=VOLUMES[j],vb=VOLUMES[j+1];
        // Mechanical isolation only on the leaking side of a steep gradient.
        // No power needed. Reopening after repairs is a crew decision.
        const delta=roomPressure(a)-roomPressure(b);
        if(!water&&((delta<-25&&leaks[j]>0)||(delta>25&&leaks[j+1]>0))){
          duct.open=false;duct.tripped=true;duct.fan=0;changed=true;return;
        }
        if(Math.max(a.water,b.water)>=.95)return;
        const before=GAS_KEYS.map(k=>roomGasMean(a,k));
        const smoke=a.smoke,temp=a.temperatureC;
        const power=ductFanPower(j);
        // Bounded fan pressure head (gameplay 18% reference atmosphere at
        // full power) cannot overcome arbitrary adverse pressure. Without
        // power an open duct remains the original passive restriction.
        const conductance=.15+.30*power;
        const filterBefore=filterLoad(duct.filter);
        duct.flow=gasExchange(a,b,elapsed*conductance,va,vb,.18*power*duct.fan,
          power>0&&duct.filter.enabled?(k,n)=>captureDuctGas(duct.filter,k,n,power):null)*conductance;
        if(filterLoad(duct.filter)!==filterBefore)changed=true;
        // Advect smoke in the measured net direction, retaining the
        // existing scalar diffusion even when net pressure flow is zero.
        if(power>0&&duct.flow!==0){
          const donor=duct.flow>0?a:b,receiver=duct.flow>0?b:a;
          const dv=duct.flow>0?va:vb,rv=duct.flow>0?vb:va;
          const moved=Math.min(donor.smoke*dv,(1-receiver.smoke)*rv,Math.abs(duct.flow)*elapsed*donor.smoke);
          // Only forced flow passes through the particulate screen. Soot
          // and gases consume the same finite cartridge, in volume units.
          const f=duct.filter;
          const trapped=f.enabled?Math.min(moved*.8*power,Math.max(0,DUCT_FILTER_CAP-filterLoad(f))):0;
          f.soot+=trapped;
          donor.smoke-=moved/dv;receiver.smoke+=(moved-trapped)/rv;
          if(trapped>0)changed=true;
        }
        exchange(a,b,"smoke",.8*conductance,elapsed,va,vb);
        exchange(a,b,"temperatureC",.32*conductance,elapsed,va,vb);
        if(GAS_KEYS.some((k,i)=>Math.abs(roomGasMean(a,k)-before[i])>1e-12)||
          a.smoke!==smoke||a.temperatureC!==temp)changed=true;
      });
      if(refreshBreakers())changed=true;
      const life=equipmentPower("life"),pump=equipmentPower("pump");
      const boosted=filterOperating()?Math.min(elapsed,state.filterSeconds):0;
      if(boosted){state.filterSeconds=Math.max(0,state.filterSeconds-boosted);if(state.filterSeconds<1e-8)state.filterSeconds=0;dirty=true;}
      rooms.forEach((r,j)=>{
        const ventilation=r.ventOpen?life:0, filtered=r.ventOpen?boosted:0;
        if(r.air<1||r.water>0||r.fire>0||r.smoke>0)changed=true;
        if(r.air<.15||r.water>.6)r.fire=0;
        else if(r.fire>0){
          r.fire=clamp(r.fire+.04*elapsed*r.air,0,1);
          burnGas(r,.05*r.fire*elapsed);
          r.smoke=clamp(r.smoke+.2*r.fire*elapsed,0,1);
          partsIn(j).forEach(p=>{if(p.kind==="system")p.condition=clamp(p.condition-6*r.fire*elapsed,0,100);});
        }
        // Thermal gameplay model: fire heats the room, powered climate control
        // pulls towards 22 C, flooded rooms exchange heat with cold water.
        // Gas pressure uses the temperature of this shared compartment.
        const temp=r.temperatureC;
        r.temperatureC=clamp(temp+18*r.fire*elapsed+
          (22-temp)*(-Math.expm1(-.12*ventilation*elapsed))+
          (8-temp)*(-Math.expm1(-.20*r.water*elapsed)), -80,180);
        if(Math.abs(r.temperatureC-22)<1e-7)r.temperatureC=22;
        if(r.temperatureC!==temp||r.temperatureC!==22)changed=true;
        if(ventilateGas(r,ventilation,filtered,elapsed))changed=true;
        r.smoke=clamp(r.smoke-(.012+.06*ventilation)*elapsed,0,1);
        if(stratify(r,elapsed,ventilation))changed=true;
        // Local extinguishing stations recharge from existing powered
        // life-support machinery only after the room is secure.
        if(r.fire<=.01&&r.water<.35&&r.air>=.4&&life>0&&r.suppressant<SUPPRESSION_CAP){
          r.suppressant=Math.min(SUPPRESSION_CAP,r.suppressant+SUPPRESSION_REFILL*life*elapsed);
          changed=true;
        }
      });
      rooms[1].water=clamp(rooms[1].water-.12*pump*elapsed,0,1);
    }
    leakState=state;leakFlows=Object.create(null);
    if(!water)for(const p of state.parts){
      if(p.kind!=="plate"||p.breach<=0||leaks[p.room]<=0)continue;
      leakFlows[p.id]={rate:vented[p.room]*p.breach/leaks[p.room],opening:p.breach};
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
    return state.cargo.toolkits + walletLeft();
  }
  /** What is left of the wallet's toolkits in the game's own tally. The tokens themselves stay where they are. */
  function walletLeft() { return Math.max(0, state.cargo.wallet - state.cargo.walletSpent); }
  function spend() {
    if (state.cargo.toolkits >= 1) {
      state.cargo.toolkits -= 1;
    } else if (walletLeft() >= 1) {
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

  function setPosts(map, skills) {
    POSTS.forEach(function (id) {
      var v = map && map[id];
      posts[id] = v === undefined || v === null || v === false || Number(v) < 0 ? -1 : Math.floor(Number(v) || 0);
      postSkills[id] = posts[id] < 0 ? 0 : clamp(Math.round(num(skills && skills[id], 0)), 0, 2);
    });
    return posts;
  }
  /** 0..1: nobody at the post, a dead system, or its compartment without air or under water is 0. */
  function postPower(id) {
    const alone = id in posts && posts[id] < 0 && (id === "radar" || id === "shields") && tended[id] > 0;
    if (!(id in posts) || (posts[id] < 0 && !alone)) return 0;
    var p = part(id);
    if (!p) return 0;
    var r = state.rooms[p.room];
    if (r.air < 0.3 || gasAt(p.room,.65).unsafe || r.water >= 0.5) return 0;
    return systemPower(id) * (alone ? 0.5 : 1);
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
      party.clear(); setPosts({}); shieldFocus = 1; gunAim = { yaw: 0, pitch: 0 };
    }
    const changed = id && state.shipId !== id;
    if (id) state.shipId = id;
    applyLayout(state);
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
  // A short mark of the wallet, so that the address itself is not written into the save.
  function walletMark(owner) {
    var h = 2166136261, text = String(owner);
    for (var i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return "w" + (h >>> 0).toString(36);
  }
  /** The toolkits of one wallet. Each wallet has its own tally of what the game has used (IDEA-160, D3). */
  function setWalletToolkits(n, owner) {
    var c = state.cargo, key = owner ? walletMark(owner) : c.walletKey;
    if (key !== c.walletKey) {
      // A save from before D3 has a tally and no wallet: it belongs to the first wallet that is read.
      if (c.walletKey) {
        delete c.spentBy[c.walletKey]; c.spentBy[c.walletKey] = c.walletSpent;
        c.walletSpent = c.spentBy[key] || 0;
        delete c.spentBy[key];
        Object.keys(c.spentBy).slice(0, -WALLETS_KEPT).forEach(function (k) { delete c.spentBy[k]; });
      }
      c.walletKey = key;
    }
    c.wallet = Math.max(0, Math.floor(num(n, 0)));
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

  // IDEA-159, N5: a visit to a friend's hold. While it lasts, `state` is a picture of the friend's ship: the friend's game counts it and
  // sends it, the guest's hands go back as orders. The guest's own ship stays in visit.home and lives on by its own clock.
  var visit = null;
  const GUEST_WORK = { repair, douse, handPump, setBulkhead, setVent, setEquipment, resetBreaker };
  const LASTING = ["repair", "douse", "handPump"];
  const GEAR = ["life", "pump"];
  /** Runs fn on the player's own ship, wherever the player is. */
  function own(fn) {
    if (!visit) return fn();
    const there = state, info = shipInfo;
    state = visit.home; shipInfo = visit.info;
    try { return fn(); } finally { state = there; shipInfo = info; }
  }
  // refit and reset put a new state in place, so the visit must be over first.
  const atHomeOnly = fn => (...args) => { endVisit(); return fn(...args); };
  const atHome = fn => (...args) => own(() => fn(...args));
  /** What a guest must know of the player's own ship, in numbers. */
  function holdPicture() {
    return own(() => {
      const n = v => Math.round(v * 1e4) / 1e4;
      return { id: shipInfo.id, size: shipInfo.size, category: shipInfo.category || "", kits: available(),
        rooms: state.rooms.map(r => [r.water, r.fire, r.smoke, r.temperatureC, r.suppressant, r.ventOpen ? 1 : 0, r.air, r.co2,
          roomGasMean(r, "H2"), roomGasMean(r, "Cl2"), roomGasMean(r, "CO")].map(n)),
        parts: state.parts.map(p => [p.condition, p.patched ? 1 : 0, p.work, p.breakerTripped ? 1 : 0].map(n)),
        doors: state.bulkheads.map(d => d.open ? 1 : 0), gear: GEAR.map(id => state.equipment[id] ? 1 : 0) };
    });
  }
  function drawPicture(pic) {
    state.cargo.toolkits = Math.max(0, Math.floor(num(pic.kits, 0)));
    state.rooms.forEach((r, i) => {
      const v = pic.rooms[i];
      r.water = clamp(num(v[0], 0), 0, 1); r.fire = clamp(num(v[1], 0), 0, 1); r.smoke = clamp(num(v[2], 0), 0, 1);
      r.temperatureC = clamp(num(v[3], 22), -80, 180); r.suppressant = clamp(num(v[4], 0), 0, SUPPRESSION_CAP); r.ventOpen = v[5] === 1;
      r.air = num(v[6], 1); r.co2 = num(v[7], CO2_BASE);
      for (const l of r.gasLayers) ["H2", "Cl2", "CO"].forEach((k, j) => { l[k] = clamp(num(v[8 + j], 0), 0, 20); });
    });
    state.parts.forEach((p, i) => {
      const v = pic.parts[i];
      p.condition = clamp(num(v[0], 100), 0, 100); p.patched = v[1] === 1; p.work = clamp(num(v[2], 0), 0, 1);
      p.breakerTripped = p.kind === "system" && v[3] === 1; settle(p);
    });
    state.bulkheads.forEach((d, i) => { d.open = pic.doors[i] === 1; });
    GEAR.forEach((id, i) => { state.equipment[id] = pic.gear[i] === 1; });
  }
  function beginVisit(pic) {
    if (visit || !pic || !pic.id) return false;
    save();
    visit = { home: state, info: shipInfo, orders: new Map() };
    survivalClaims.clear();
    state = fresh();
    // The body of the guest is the same body: its air and health go along.
    state.crewSurvival = visit.home.crewSurvival;
    state.shipId = String(pic.id);
    shipInfo = { id: state.shipId, name: "", size: CLASS_HP[pic.size] ? pic.size : "small", hp: 0, category: String(pic.category || ""), holdKit: "" };
    applyLayout(state); drawPicture(pic);
    return true;
  }
  function endVisit() {
    if (!visit) return false;
    state = visit.home; shipInfo = visit.info; visit = null;
    survivalClaims.clear(); setPosts({}); save();
    return true;
  }
  /** The guest's hands: seen at once on the picture, and kept as an order for the owner of the ship. */
  function guestWork(name) {
    const work = GUEST_WORK[name];
    return (target, value) => {
      const result = work(target, value);
      if (visit) {
        const key = name + "|" + target, before = LASTING.includes(name) ? visit.orders.get(key)?.[2] || 0 : 0;
        visit.orders.set(key, [name, target, before + Number(value === undefined ? 1 : value)]);
      }
      return result;
    };
  }
  function takeOrders() {
    if (!visit) return [];
    const list = [...visit.orders.values()].slice(0, 12);
    visit.orders.clear();
    return list;
  }
  /** Orders of a guest, done on the player's own ship with the ship's own toolkits. */
  function doOrders(list) {
    own(() => { for (const [name, target, value] of Array.isArray(list) ? list.slice(0, 12) : []) {
      if (!Object.hasOwn(GUEST_WORK, name)) continue;
      GUEST_WORK[name](target, LASTING.includes(name) ? clamp(num(value, 0), 0, .5) : value === 1);
    } });
  }

  function save() { return own(saveOwn); }
  function saveOwn() {
    saveClock = 0;
    dirty = false;
    try {
      if (root.localStorage) {
        const physical = { version: 1, shipId: state.shipId || "", rooms: state.rooms, parts: state.parts, bulkheads: state.bulkheads, ducts: state.ducts.map(d=>({open:d.open,fan:d.fan,tripped:!!d.tripped,filter:d.filter})), equipment: state.equipment, gasPump: state.gasPump, hits: state.hits, crewSurvival: state.crewSurvival, filterSeconds:state.filterSeconds };
        root.localStorage.setItem(KEY, JSON.stringify({ ...physical, cargo: { toolkits: state.cargo.toolkits, wallet: state.cargo.wallet, walletSpent: state.cargo.walletSpent, walletKey: state.cargo.walletKey, spentBy: state.cargo.spentBy } }));
        if (physical.shipId) root.localStorage.setItem(damageKey(physical.shipId), JSON.stringify(physical));
      }
      return true;
    } catch (e) { return false; }
  }

  /** Towed in and refitted: a whole ship, breathable air, the Crew on its feet. What is in the cargo stays (owner 24.12.2026: a
   * broken ship was saved for ever and nothing could be tested). */
  function refit() {
    const old = state; state = fresh(); state.shipId = old.shipId || ""; state.hits = old.hits;
    state.cargo = old.cargo; state.cargo.toolkits = Math.max(START_TOOLKITS, state.cargo.toolkits);
    party.clear(); save(); return state;
  }

  function reset() { const id = state.shipId; state = fresh(); state.shipId = id || ""; save(); return state; }

  root.BCMShipDamage = {
    ship: function () { return state; },
    hit: atHome(hit),
    step: atHome(step),
    holdPicture, beginVisit, endVisit, takeOrders, doOrders,
    seePicture: function (pic) { if (visit) drawPicture(pic); },
    visiting: function () { return !!visit; },
    homeInfo: function () { return visit ? visit.info : shipInfo; },
    lampState,setBulkhead:guestWork("setBulkhead"),toggleBulkhead:function(i){const d=state.bulkheads[i];return d?this.setBulkhead(i,!d.open):false;},setVent:guestWork("setVent"),setDuct,setDuctFan,ductFanPower,setDuctFilter,purgeDuctFilter,ductFilterStatus,constrainCrewX,draftAt,driftCrewX,breachFlow,setEquipment:guestWork("setEquipment"),electricalPower,equipmentPower,handPump:guestWork("handPump"),DOOR_X,
    breakerStatus,resetBreaker:guestWork("resetBreaker"),systemPower,
    douse: guestWork("douse"),
    SUPPRESSION_CAP:SUPPRESSION_CAP, CO2_UNSAFE:CO2_UNSAFE, GAS_MASS, STANDARD_GAS, H2_FLAMMABLE, CL2_UNSAFE, SYSTEM_LEAKS, PUMP_MODES, gasPump, setGasPump, setPartySource, partyState, airAdvice, gasAt, gasAlarm, setRoomGas, photosynthesize, nitrogenReserve, fixNitrogen, feedFromDuct, waterVapor, evaporateWater, condenseWater,
    repair: guestWork("repair"),
    partAt: partAt,
    canReach: canReach,
    part: part,
    // The flight asks for its own ship; the hold (here = true) for the one it shows.
    effects: function (here) { return here ? effects() : own(effects); },
    cargo: function (here) { return here || !visit ? state.cargo : visit.home.cargo; },
    addToolkits: atHome(addToolkits),
    setPosts: setPosts,
    tend: tend, tended: tendedParts,
    refit: atHomeOnly(refit),
    setShieldFocus: setShieldFocus,
    shieldFocus: function () { return shieldFocus; },
    setGunAim: setGunAim,
    gunAim: function () { return { yaw: gunAim.yaw, pitch: gunAim.pitch }; },
    setShip: function (info) {
      if (visit && String(info && info.id || "") === visit.info.id) return visit.info;
      endVisit(); return setShip(info);
    },
    shipInfo: function () { return shipInfo; },
    maxHp: atHome(maxHp),
    hp: atHome(hp),
    available: available,
    walletLeft: walletLeft,
    isWallet: function (owner) { return !!owner && state.cargo.walletKey === walletMark(owner); },
    toolkitsFromInventory: toolkitsFromInventory,
    setWalletToolkits: atHome(setWalletToolkits),
    TOOLKIT_MINT: TOOLKIT_MINT,
    postPower: postPower,
    postSkill: function (id) { return postSkills[id] || 0; },
    crewSurvival: crewSurvival,
    treatCrew: treatCrew,
    aidCrew: (id)=>!survivalClaims.has(id)&&firstAid(id),
    filterRemaining,filterOperating,canInstallFilter,installFilter,
    claimCrewSurvival: claimCrewSurvival,
    isCrewSurvivalClaimed: isCrewSurvivalClaimed,
    advanceCrewSurvival: advanceCrewSurvival,
    posts: function () { return posts; },
    POSTS: POSTS,
    save: save,
    reset: atHomeOnly(reset),
    layoutOf: layoutOf,
    ROOMS: ROOMS
  };
})(typeof window !== "undefined" ? window : globalThis);
