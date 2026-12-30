/* Hull dive: inside the ship, where the crew repairs the ship's own damage (IDEA-045, ship-damage-core.js).
   Original compartment, not a copy of any submarine game. */
(function () {
  // Autoptimize moves scripts into wp-content/cache/autoptimize/ (owner 19.12 live 404s); prefer the plugin asset URL.
  const holdOwnURL=typeof document!=="undefined"?document.currentScript?.src:undefined;
  const holdScriptURL=(()=>{const g=typeof window!=="undefined"&&window.BCMMiniSimConfig&&window.BCMMiniSimConfig.gltfLoaderUrl;try{if(g)return new URL("hull-dive.js",new URL(g,location.href)).href;}catch(e){}return holdOwnURL;})();
  const rooms = [
    { name: "нос", x0: -6.2, x1: -2.05 },
    { name: "трюм", x0: -1.95, x1: 1.95 },
    { name: "корма", x0: 2.05, x1: 6.2 },
  ];
  const floor = -1.85;
  const ceil = 1.55;
  const CLIMB_RAILS = [-4.1, 0, 4.1];
  const BULKHEAD_X = [-2, 2];
  // Real water depth and handrails share the same movement for pad, keys and touch.
  function holdCrewStep(player,input,water,dt,constrain) {
    const ground=floor+.42, top=ceil-.2;
    const wet=water>.42;
    const rail=CLIMB_RAILS.find(x=>Math.abs(x-player.x)<.42);
    const next={x:player.x,y:player.y,vy:player.vy||0,climbing:false};
    const dx=Math.max(-1,Math.min(1,Number(input.dx)||0)),dy=Math.max(-1,Math.min(1,Number(input.dy)||0));
    const moveX=x=>Math.max(-6,Math.min(6,constrain(player.x,x)));
    if(!wet && rail!==undefined && Math.abs(dx)<.35 && (Math.abs(dy)>.08||player.climbing)){
      next.x=moveX(player.x+(rail-player.x)*Math.min(1,dt*14));
      next.y=Math.max(ground,Math.min(top,player.y+dy*2.7*dt));
      next.vy=0;next.climbing=next.y>ground+.04||dy>0;
    }else{
      next.x=moveX(player.x+dx*(wet?2.4:4)*dt);
      if(wet){
        const surface=floor+water*3.15;
        // Swim deliberately to the air above the water, then float at its surface.
        const rest=Math.max(ground,Math.min(top,surface-.38));
        next.vy=Math.abs(dy)>.08?dy*1.7:Math.max(-.7,Math.min(.7,(rest-player.y)*2));
        next.y=Math.max(ground,Math.min(top,player.y+next.vy*dt));
      }else{
        next.vy=Math.max(-5,next.vy-9.8*dt);
        next.y=Math.max(ground,player.y+next.vy*dt);
        if(next.y<=ground)next.vy=0;
      }
    }
    return next;
  }
  // The hold's animation describes achieved motion and completed work,
  // not buttons pressed while blocked by a wall or occupied at a post.
  function holdCrewVisualState(player,before,dt,water,activity,carrying) {
    const dx=player.x-before.x,dy=player.y-before.y;
    const speed=dt>0?Math.abs(dx)/dt:0;
    const grounded=water<=.42&&!player.climbing&&player.y<=floor+.46;
    const action=carrying?"carry":activity||((water>.42&&(Math.abs(dx)+Math.abs(dy)>.001))?"swim":"");
    return {facing:Math.abs(dx)>.001?Math.sign(dx):player.facing,
      moving:grounded&&speed>.025&&!activity,speed,grounded,
      climbing:!!player.climbing,action,vy:player.vy||0};
  }

  function holdHeadSubmerged(y,water,height=1.42) {
    return water>.015 && floor+water*3.15 > y+.16+Math.max(.2,height*.36);
  }

  function recoveryDestination(x, conditions, constrain) {
    const safe=r=>r.air>=.3&&r.water<=.42&&r.fire<=.2&&r.smoke<=.65&&r.gasUnsafe!==true&&(r.co2===undefined||r.co2<.03)&&(r.temperatureC===undefined||(r.temperatureC>=5&&r.temperatureC<=45));
    const room=x < -2 ? 0 : x < 2 ? 1 : 2;
    if(safe(conditions[room]))return null;
    // Only a physically reachable safe compartment is a refuge. In a
    // sealed ship the crew must wait for rescue, not pass through a hatch.
    return rooms.map((r,i)=>({i,x:(r.x0+r.x1)/2})).filter(r=>safe(conditions[r.i])&&Math.abs(constrain(x,r.x)-r.x)<.001)
      .sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0]??null;
  }

  // A conscious crewmate can tow an unconscious pilot by walking/swimming
  // beside them toward a reachable refuge. No remote rescue through a hatch.
  function rescueTow(patient,helper,input,safe,constrain) {
    if(!safe||!helper||!input||helper.recovering||helper.survival?.read()?.incapacitated)return null;
    if(Math.abs(patient.x-helper.x)>1.15||Math.abs(patient.y-helper.y)>.85||
       Math.abs(constrain(patient.x,helper.x)-helper.x)>.001)return null;
    const direction=Math.sign(safe.x-patient.x);
    const dx=Math.max(-1,Math.min(1,Number(input.dx)||0));
    if(!direction||dx*direction<.15)return null;
    return {dx:dx*.55,dy:Math.max(-1,Math.min(1,Number(input.dy)||0))*.55};
  }

  /* BUG-110 (owner 26.12.2026: «в трюме вообще ничего ни на что не реагировало»): the player sat in an unconscious pilot,
     in a ship without air for ever, while the other Crew stood beside him. Playing alone, the player is always the one
     who can walk: the seats change places, with the posts they hold. True when they have changed. */
  function wakeSeat(players,posts){
    const out=p=>!!(p.recovering||p.survival?.read()?.incapacitated);
    if(players.length<2||!out(players[0]))return false;
    const next=players.findIndex(p=>!out(p));if(next<1)return false;
    [players[0],players[next]]=[players[next],players[0]];
    for(const name of Object.keys(posts))posts[name]=posts[name]===0?next:posts[name]===next?0:posts[name];
    return true;
  }

  // Owner 30.11.2026 (IDEA-045, mini-sim/SHIP_REPAIR.md): the hold works on the ship's own damage, one state for
  // every game (window.BCMShipDamage, ship-damage-core.js). BCMHullRepairState stays as a view of it by compartment,
  // so the Warp, the asteroid and the return snapshot that speak compartments keep working.
  const core = () => window.BCMShipDamage || null;
  const roomPlates = (index) => (core() ? core().ship().parts.filter((p) => p.kind === "plate" && p.room === index) : []);
  const repairState = window.BCMHullRepairState || (window.BCMHullRepairState = {});
  repairState.compartments = rooms.map((room, index) => ({ id: index + 1, name: room.name, integrity: 100, externalHole: false, waterLevel: 0, smokeLevel: 0, fireLevel: 0 }));
  repairState.sync = () => {
    const D = core();
    if (!D) return repairState.compartments;
    const ship = D.ship();
    repairState.compartments.forEach((c, index) => {
      const plates = roomPlates(index);
      c.integrity = plates.length ? plates.reduce((sum, p) => sum + p.condition, 0) / plates.length : 100;
      c.externalHole = plates.some((p) => p.breach > 0 && !p.patched);
      c.waterLevel = ship.rooms[index].water;
      c.fireLevel = ship.rooms[index].fire;
      c.airLevel = ship.rooms[index].air;
      c.smokeLevel = ship.rooms[index].smoke;
    });
    return repairState.compartments;
  };
  repairState.triggerExternalImpact = (compartmentId, damage) => {
    const D = core();
    const index = Math.floor(Number(compartmentId)) - 1;
    const amount = Math.max(0, Number(damage) || 0);
    if (!D || index < 0 || index > 2 || amount <= 0) return false;
    D.hit({ z: index === 0 ? -1 : index === 2 ? 1 : 0, x: 0, power: amount / 2 });
    return { ...repairState.sync()[index] };
  };
  // A patch from outside (the future spacewalk): closes the worst breach of the compartment as a repair would.
  repairState.patchExternalHole = (compartmentId) => {
    const D = core();
    const index = Math.floor(Number(compartmentId)) - 1;
    const plate = roomPlates(index).filter((p) => p.breach > 0).sort((a, b) => b.breach - a.breach)[0];
    if (!D || !plate) return false;
    D.repair(plate.id, 4);
    return { ...repairState.sync()[index] };
  };
  repairState.takeHit = (hit) => (core() ? core().hit(hit) : null);
  repairState.hullPercent = () => (core() ? core().effects().hull : 100);
  repairState.sync();

  function makeFallbackChibiTexture(THREE, suitColor, accentColor) {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath(); ctx.ellipse(48, 119, 24, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#344453"; ctx.fillRect(62, 53, 13, 30);
    ctx.fillStyle = accentColor; ctx.fillRect(64, 58, 9, 20);
    ctx.fillStyle = "#263744"; ctx.fillRect(27, 87, 16, 25); ctx.fillRect(51, 87, 16, 25);
    ctx.fillStyle = "#0c1720"; ctx.fillRect(23, 108, 21, 8); ctx.fillRect(49, 108, 21, 8);
    ctx.fillStyle = suitColor;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(24, 49, 49, 43, 12);
    else ctx.rect(24, 49, 49, 43);
    ctx.fill();
    ctx.strokeStyle = "#e7eef2"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(27, 58); ctx.lineTo(17, 76); ctx.moveTo(69, 58); ctx.lineTo(80, 74); ctx.stroke();
    ctx.fillStyle = accentColor;
    ctx.beginPath(); ctx.arc(17, 78, 5, 0, Math.PI * 2); ctx.arc(80, 76, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c5d5df"; ctx.beginPath(); ctx.arc(48, 35, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#142632"; ctx.beginPath(); ctx.ellipse(48, 36, 20, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8ee8ff"; ctx.beginPath(); ctx.ellipse(48, 35, 15, 12, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#eafcff"; ctx.beginPath(); ctx.arc(42, 33, 2.5, 0, Math.PI * 2); ctx.arc(54, 33, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e8f3f8"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(48, 35, 26, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = accentColor; ctx.fillRect(39, 60, 18, 12);
    ctx.fillStyle = "#0d2330"; ctx.fillRect(42, 63, 12, 6);
    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
    texture.needsUpdate = true;
    return texture;
  }


  // Colour space for Hull's own canvas textures (walls, labels).
  function setCrewTextureColorSpace(THREE, texture) {
    if (THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
    texture.flipY = true;
    texture.needsUpdate = true;
    return texture;
  }

  // The Crew is cut out and assembled by crew-core.js. Hull Dive only places the
  // returned texture; it keeps no copy of the cutout pipeline.
  function makeCrewTexture(THREE, crew) {
    if (!window.BCMCrewCore || !window.BCMCrewCore.loadCrewTexture) {
      return Promise.reject(new Error("BCMCrewCore is not loaded"));
    }
    // The hold's renderer writes colours as they are; a texture marked sRGB came out nearly black here (owner 26.12.2026).
    return window.BCMCrewCore.loadCrewTexture(THREE, crew).then((texture) => {
      if (THREE.LinearEncoding !== undefined) { texture.encoding = THREE.LinearEncoding; texture.needsUpdate = true; }
      return texture;
    });
  }

  window.BCMCrewCutout = {
    makeTexture(THREE, crewOrUrl) {
      const crew = typeof crewOrUrl === "string" ? { image: crewOrUrl } : (crewOrUrl || {});
      return makeCrewTexture(THREE, crew);
    },
    placeholder(THREE, index) {
      const suit = index ? "#d7a65a" : "#62b9d8";
      const accent = index ? "#fff0bd" : "#d9f6ff";
      return makeFallbackChibiTexture(THREE, suit, accent);
    }
  };

  // The open hold's own finish, so the Warp (a map, a landing) and Tower can close it (owner 30.11.2026: Tower's
  // controls died under a hold left open after a landing).
  let activeFinish = null;
  // A trip to the cockpit releases the posts. Remember feet, never control inputs.
  const holdLocations=new WeakMap();
  let padClosedAt = -1e9;
  function close() {
    if (activeFinish) { activeFinish(); return true; }
    const stale = document.getElementById("bcm-hull-dive");
    if (stale) { stale.remove(); return true; }
    return false;
  }

  // Player entry is owned by the flight host (U/R3), which sets its hullOpen state before calling this view.
  // The complete open / repair / close round trip uses that entry in scripts/hold-repair-probe.mjs.
  function open(onClose,entry=null) {
    if (document.getElementById("bcm-hull-dive")) return;
    const fromCalico=!!entry,sharedCargo=entry?.cargo||null;
    // Owner 17.12: the hold is a cut through one side of the ship; a corridor hatch takes you to the other side.
    const sideRef=fromCalico?(entry.sideRef||{value:"port"}):null;
    const holdSide=()=>sideRef?.value||null;
    const SIDE_HATCH_X=[-3.6,1.35,4.75];
    const partOnSide=p=>!fromCalico||!p||!(window.BCMCalicoDeckCore?.SYSTEM_SIDE?.[p.id])||window.BCMCalicoDeckCore.SYSTEM_SIDE[p.id]===holdSide();
    // Through the hatch: the other side's rooms, objects and systems; a short dark blink is the turn.
    function flipSide(){
      if(!sideRef)return;
      sideRef.value=sideRef.value==="port"?"starboard":"port";
      paintSideIndicator();
      root._dressSide?.();
      for(const o of root._sideObjects||[])o.visible=!o.userData.side||o.userData.side===sideRef.value;
      cargoSync?.();
      const v=root.querySelector("[data-hull-view]")||root;
      if(v.animate)v.animate([{filter:"brightness(.15)"},{filter:"brightness(1)"}],{duration:320,easing:"ease-out"});
    }
    globalThis.BCMHoldSide=fromCalico?{side:holdSide,ok:partOnSide,
      hatch:(player,pointX)=>{if(!SIDE_HATCH_X.some(x=>Math.abs(x-player.x)<.3&&(pointX===null||Math.abs(x-pointX)<.3))||player.y>=floor+.6)return false;flipSide();return true;}}:null;
    if(fromCalico&&(!Number.isInteger(entry.room)||!rooms[entry.room]||
      entry.shipId!==core()?.shipInfo?.().id||!window.BCMCalicoVoyageCore?.rosterFor(entry.shipId).some(r=>r.id===entry.crewId)))return;
    const THREE = window.THREE;
    const en = window.BCMDialogue?.language === "en";
    const say = (ru, english) => en ? english : ru;
    const root = document.createElement("div");
    root.id = "bcm-hull-dive";
    // IDEA-159, N5: the hold of a friend's ship. The posts there are the friend's; the guest repairs, puts out fires and pumps.
    const friendHost=fromCalico?null:core()?.visiting?.()&&window.BCMNetHold?.host?.()||null;
    // Over the flight the Calico hold is a small window that can fill the screen; from the deck it always does.
    const inset=!!entry?.inset,companion=inset&&!!entry.companion;
    if(companion){root.dataset.hullSeat="companion";window.BCMHoldSeat={padIndex:entry.padIndex};}
    // BUG-097: over the flight every ship's hold is a window that can fill the screen, not only the Calico's.
    const sizable=inset||!fromCalico;let refreshSize=null,refreshPipes=null;
    if(sizable)root.dataset.hullInset="";
    root.style.cssText = "position:fixed;left:auto;top:auto;right:max(10px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));width:min(720px,58vw);height:min(365px,56vh);min-width:min(280px,calc(100vw - 20px));min-height:min(235px,calc(100vh - 20px));z-index:1000850;background:#07131c;border:1px solid rgba(103,201,225,.62);border-radius:15px;box-shadow:0 10px 36px rgba(0,0,0,.5);color:#e7eef2;font-family:Rajdhani,sans-serif;overflow:hidden;";
    root.innerHTML =
      '<div data-hull-header style="position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;gap:12px;pointer-events:none;z-index:10">' +
      '<div><div style="letter-spacing:.14em;font-size:10px;color:#c4a35a">' + say("ОТСЕК · РЕМОНТ", "COMPARTMENT · REPAIR") + '</div>' +
      '<div data-hull-status style="font-size:13px;margin-top:3px">' + say("ПРОВЕРЬ ВОДУ И КОРПУС", "CHECK WATER AND HULL") + '</div>' +
       '<progress data-hull-repair-progress max="1" value="0" hidden style="width:min(210px,36vw);height:13px;accent-color:#7cecff"></progress></div>' +
      '<button type="button" data-hull-exit style="pointer-events:auto;height:44px;padding:0 14px;border:1px solid #355066;background:#10202c;color:#e7eef2;border-radius:8px">' + say("НАЗАД В ПОЛЁТ · U / R3", "BACK TO FLIGHT · U / R3") + '</button></div>' +
      '<div data-hull-view style="position:absolute;inset:0"></div>' +
      '<div data-hull-controls style="position:absolute;left:10px;right:10px;bottom:38px;display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;pointer-events:none">' +
      '<div style="display:flex;gap:5px;pointer-events:auto;flex-wrap:wrap;max-width:min(64vw,520px)">' +
      '<button type="button" data-hull-control="left" aria-label="' + say("Идти влево", "Move left") + '">◄</button>' +
      '<button type="button" data-hull-control="right" aria-label="' + say("Идти вправо", "Move right") + '">►</button>' +
      '<button type="button" data-hull-control="up" aria-label="' + say("Плыть / взобраться вверх", "Swim / climb up") + '">▲</button>' +
      '<button type="button" data-hull-control="down" aria-label="' + say("Плыть вниз", "Move down") + '">▼</button></div>' +
      '<div style="display:flex;gap:5px;pointer-events:auto;flex-wrap:wrap;max-width:min(72vw,560px);justify-content:flex-end">' +
      '<button type="button" data-hull-control="helm" aria-label="' + say("Штурвал", "Helm") + '">⌖</button>' +
      '<button type="button" data-hull-control="shoot" aria-label="' + say("Орудие", "Gun") + '">●</button>' +
      '<button type="button" data-hull-control="reload" aria-label="' + say("Боезапас", "Ammo") + '">▣</button>' +
      '<button type="button" data-hull-control="repair" aria-label="' + say("Ремонт", "Repair") + '">✚</button>' +
      '<button type="button" data-hull-control="pump" aria-label="' + say("Насос", "Pump") + '">◐</button></div></div>' +
      '<div data-hull-footer style="position:absolute;left:12px;right:12px;bottom:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12px">' +
      '<span data-hull-ox style="font-variant-numeric:tabular-nums">O2 —</span>' +
      '<span data-hull-weld>TOOLKITS</span>' +
      '<span data-hull-wallet hidden style="color:#c9b6ff"></span>' +
      '<span data-hull-hazards style="font-variant-numeric:tabular-nums"></span>' +
      '<span data-hull-posts style="font-variant-numeric:tabular-nums"></span>' +
      '<span data-hull-ammo>6/6</span>' +
      '<span data-hull-flight>' + say("ТЯГА ", "THRUST ") + '0% · ' + say("КУРС ", "HEADING ") + '0°</span>' +
      '<span data-hull-crew></span>' +
      '<span data-hull-hint hidden style="display:none"></span></div>' +
      '<style>#bcm-hull-dive [data-hull-controls] button{touch-action:none;min-height:38px;min-width:38px;padding:5px 9px;border:1px solid #46667b;border-radius:8px;background:rgba(16,32,44,.94);color:#e7eef2;font-weight:700}#bcm-hull-dive [data-hull-controls] button.is-active{background:#294b60;border-color:#7bd9ee}#bcm-hull-dive canvas{display:block;width:100%;height:100%;touch-action:none}@media(max-width:620px){#bcm-hull-dive{width:min(58vw,320px)!important;height:min(48vh,280px)!important;min-width:220px!important;min-height:210px!important;right:6px!important;bottom:6px!important}#bcm-hull-dive [data-hull-controls]{left:4px;right:4px;bottom:38px;gap:3px}#bcm-hull-dive [data-hull-controls] button{font-size:10px;padding:4px 6px;min-height:32px;min-width:30px}}@media(min-width:1000px){#bcm-hull-dive [data-hull-controls]{left:50%;right:auto;transform:translateX(-50%);width:calc(100% - 20px)}}</style>';
    // R5: the visible cut is a side, not a compartment name. The two
    // halves communicate direction without relying on language or colour.
    function paintSideIndicator(){
      const badge=root.querySelector("[data-hull-side]");
      if(!badge)return;
      badge.dataset.hullSide=holdSide();
      badge.setAttribute("aria-label",holdSide()==="port"?say("Левый борт","Port side"):say("Правый борт","Starboard side"));
    }
    if(sharedCargo){const b=root.querySelector('[data-hull-control="reload"]');b.dataset.hullControl="cargo";b.setAttribute("aria-label",say("Взять / положить груз","Pick up / drop cargo"));b.textContent=say("Груз · G","Cargo · G");}
    if(!fromCalico){
      const style=document.createElement("style");style.textContent='#bcm-hull-dive[data-hull-inset="full"]{inset:0!important;width:100vw!important;height:100dvh!important;min-width:0!important;min-height:0!important;border:0;border-radius:0}';root.append(style);
    }
    if(fromCalico){
      root.dataset.calicoRepair="";root.dataset.calicoRepairRoom=String(entry.room);
      root.dataset.calicoCrew=entry.crewId;root.dataset.calicoShip=entry.shipId;
      const style=document.createElement("style");style.textContent=`
        #bcm-hull-dive[data-calico-repair]:not([data-hull-inset]),#bcm-hull-dive[data-hull-inset="full"]{inset:0!important;width:100vw!important;height:100dvh!important;min-width:0!important;min-height:0!important;border:0;border-radius:0}
        #bcm-hull-dive[data-calico-repair] [data-hull-controls] button{min-width:44px;min-height:44px}
        #bcm-hull-dive[data-calico-repair] [data-hull-header]>div>div:first-child{display:flex;align-items:center;gap:3px;width:46px;height:24px;filter:drop-shadow(0 1px 3px #000)}
        #bcm-hull-dive [data-hull-side] span{display:block;width:20px;height:20px;background:#152632;border:1px solid #647c8a}
        #bcm-hull-dive [data-hull-side] span:first-child{clip-path:polygon(100% 0,100% 100%,0 50%)}
        #bcm-hull-dive [data-hull-side] span:last-child{clip-path:polygon(0 0,100% 50%,0 100%)}
        #bcm-hull-dive [data-hull-side="port"] span:first-child{background:#6fd6ff;border-color:#6fd6ff}
        #bcm-hull-dive [data-hull-side="starboard"] span:last-child{background:#ffc76a;border-color:#ffc76a}
        #bcm-hull-dive[data-calico-repair] [data-hull-exit]{min-height:44px!important}
        #bcm-hull-dive[data-calico-repair] [data-hull-crew]{display:inline}
        #bcm-hull-dive[data-calico-repair] [data-hull-controls]{bottom:70px!important}
        #bcm-hull-dive[data-hull-inset=""] [data-hull-advice]{top:32px!important;padding:3px 10px!important;font-size:12px!important;border-radius:8px!important}
        #bcm-hull-dive[data-hull-inset=""] [data-hull-controls]{bottom:24px!important}
        #bcm-hull-dive[data-calico-repair] [data-hull-flight],#bcm-hull-dive[data-calico-repair] [data-hull-ammo]{display:none}
      `;root.append(style);
    }
    // Fullscreen places the flight root in the browser top layer. A sibling
    // appended to body can be visible to the DOM yet never receive a click.
    function mountHold(){
      const host=document.fullscreenElement||document.body;
      if(root.parentNode!==host)host.appendChild(root);
    }
    mountHold();document.addEventListener("fullscreenchange",mountHold);
    if(!fromCalico)window.BCMSceneTransition?.enterPanel(root,say("Трюм","Hold"));

    const view = root.querySelector("[data-hull-view]");
    const status = root.querySelector("[data-hull-status]");
    // Anchor local progress to the projected work site for each repairer.
    const workRings=new Map();
    function showWork(mending){
      for(const el of workRings.values())el.hidden=true;
      if(!mending.length)return;
      const rect=root.getBoundingClientRect();
      for(const {part,r,index} of mending){
        if(!partOnSide(part))continue;
        const at=window.BCMHullDive.partScreen?.(part.id);
        if(!at||at.x<rect.left||at.x>rect.right||at.y<rect.top||at.y>rect.bottom)continue;
        let ring=workRings.get(index);
        if(!ring){
          ring=document.createElement("div");
          ring.style.cssText="position:absolute;z-index:5;pointer-events:none;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;color:white;text-align:center;font:bold 11px/34px system-ui;box-shadow:0 0 6px #111";
          workRings.set(index,ring);root.append(ring);
        }
        const fill=Math.round(100*Math.max(0,Math.min(1,r.progress)));
        const color=r.stage==="needs-toolkit"?"#ff745c":r.stage==="closing"||r.stage==="patching"?"#ffc95c":"#59f6df";
        ring.hidden=false;ring.dataset.hullWork=part.id;ring.dataset.stage=r.stage;
        ring.style.left=(at.x-rect.left)/rect.width*100+"%";
        ring.style.top=(at.y-rect.top)/rect.height*100+"%";
        ring.style.background="radial-gradient(circle,#0b1e2c 52%,transparent 55%),conic-gradient("+color+" "+fill+"%,#223849bb 0)";
        ring.textContent=r.stage==="needs-toolkit"?"!":"P"+(index+1);
      }
    }
    const progressEl = root.querySelector("[data-hull-repair-progress]");
    const oxEl = root.querySelector("[data-hull-ox]");
    const weldEl = root.querySelector("[data-hull-weld]");
    const walletEl = root.querySelector("[data-hull-wallet]");
    const crewEl = root.querySelector("[data-hull-crew]");
    const ammoEl = root.querySelector("[data-hull-ammo]");
    const hazardsEl = root.querySelector("[data-hull-hazards]");
    const exitButton = root.querySelector("[data-hull-exit]");
    const device = window.BCMInputDevice;
    let resizeCabinView = null, updateCabinFocus=null;
    function controlHint(text,index=0){
      const kind=root.dataset.hullInput;
      const buttons=kind==="pad"?["X","A","B"]:companion?["Enter",".","Shift"]:kind==="touch"?["⌖","✚","◐"]:["X",index===1?".":"F",index===1?"Shift":"E"];
      return text.replaceAll("{post}",buttons[0]).replaceAll("{repair}",buttons[1]).replaceAll("{pump}",buttons[2]);
    }
    function updateExitHint() {
      const prefix = friendHost?say("НА СВОЙ КОРАБЛЬ","TO YOUR SHIP"):fromCalico&&!inset?say("НАЗАД НА ПАЛУБУ","BACK TO DECK"):say("НАЗАД В ПОЛЁТ", "BACK TO FLIGHT");
      const kind = device?.kind ?? (window.matchMedia?.("(pointer: coarse)").matches ? "touch" : "pointer");
      const changed = root.dataset.hullInput !== kind;
      root.dataset.hullInput = kind;
      if (changed) {refreshSize?.();refreshPipes?.();resizeCabinView?.();}
      const shortcut = kind === "pad" ? " · R3" : (kind === "touch" && window.matchMedia?.("(pointer: coarse)").matches) ? "" : fromCalico&&!inset?" · K":" · U";
      const text = prefix + shortcut;
      if (exitButton.textContent !== text) exitButton.textContent = text;
    }
    let stopExitHint;
    if (device) {
      device.now();
      updateExitHint();
      stopExitHint = device.onChange(updateExitHint);
    } else updateExitHint();
    const crewSelection = Array.isArray(window.BCMMiniCrewSelection?.players)
      ? window.BCMMiniCrewSelection.players.slice(0, 2)
      : [];
    const crewName = (entry, index) => String(
      entry?.displayName || entry?.crewName || entry?.name ||
      (entry?.mint ? String(entry.mint).slice(0, 8) + "…" : "Crew " + (index + 1))
    ).slice(0, 28);
    if(friendHost)root.querySelector("[data-hull-header] > div > div").textContent=say("ТРЮМ ДРУГА","FRIEND'S HOLD")+(friendHost.named?" · "+friendHost.name:"");
    const players = fromCalico?[{x:entry.cargoEntry?sharedCargo?.entryX()??(rooms[entry.room].x0+rooms[entry.room].x1)/2:(rooms[entry.room].x0+rooms[entry.room].x1)/2,y:floor+.42,facing:1,sprite:null,texture:null,crew:entry.profile||null,name:entry.name||entry.crewId}]:[
      { x: -4.75, y: floor + 0.42, facing: 1, sprite: null, texture: null, crew: crewSelection[0] || null, name: crewName(crewSelection[0], 0) },
      { x: 4.75, y: floor + 0.42, facing: -1, sprite: null, texture: null, crew: crewSelection[1] || null, name: crewName(crewSelection[1], 1) }
    ].slice(0, friendHost||window.BCMMiniCrewSelection?.maxPlayers === 1 ? 1 : 2);
    // A guest comes in through the middle and leaves the helm to its owner.
    if(friendHost)players[0].x=.8;
    // Same physical ship/seat identity as the strategic deck; no inferred legacy slot.
    const survivalShip=core()?.shipInfo?.().id;
    const selectionShip=window.BCMMiniCrewSelection?.shipId;
    const voyageCore=window.BCMCalicoVoyageCore;
    for(const player of players){
      const id=fromCalico?entry.crewId:survivalShip&&(friendHost||survivalShip===selectionShip)&&player.crew
        ?voyageCore?.crewSeatId?.(friendHost?selectionShip:survivalShip,player.crew.shipSeat,player.crew.shipDuty):null;
      player.survival=id?core()?.claimCrewSurvival?.(id):null;
      player.recovering=false;player.climbing=false;player.vy=0;
      const crewCore=window.BCMCrewCore;
      player.bodyHeight=1.42*(crewCore?.crewSize(crewCore.readCrewProfile(player.crew).species)||1);
    }
    const vessel=fromCalico||friendHost?null:window.BCMiniSimAPI?.getRuntime?.()?.ship;
    const location=vessel&&holdLocations.get(vessel);
    const seats=JSON.stringify(players.map(p=>[p.crew?.mint,p.crew?.shipSeat,p.name]));
    const resumeWalk=location&&location.seats===seats&&location.ship===survivalShip&&
      location.damage===core()?.ship?.()&&!players.some(p=>p.survival?.read()?.incapacitated);
    if(resumeWalk)players.forEach((p,i)=>Object.assign(p,location.feet[i]));
    if (crewEl) {
      crewEl.textContent = "P" + players.map((_, index) => index + 1).join(" / P");
      crewEl.title = players.map((player) => player.name).join(" / ");
    }
    let closed = false,cargoMoved=false,cargoPending=false,cargoPadHeld=false,cargoSync=null,cargoOrder=null,cargoTargetId=null,cargoCyclePadHeld=false,cargoAPadHeld=false,cargoASwallow=false;
    if(fromCalico)players[0].chainPlates=true;
    const cargoStartX=players[0].x;
    const placedCargo=new Set(),pumpGauge=fromCalico?root.querySelector('[data-hull-control="pump"]'):null;
    let pumpLatch=-1,pumpDown=false,pumpWindow=0,pumpStart=null,pumpZone=-1;
    function stopPumping(){pumpLatch=-1;pumpWindow=0;}
    if(pumpGauge){
      pumpGauge.title=say("Дважды — откачивать до сухого пола. Ещё раз — остановить.","Double tap to drain. Tap again to stop.");
      pumpGauge.setAttribute("aria-label",say("Насос. ","Pump. ")+pumpGauge.title);
    }
    let renderer = null;
    let scene = null;
    let plateDressing = null;
    const sectionTiles=[];
    let frame = 0;
    let pointerInteraction = null;
    let viewResizeObserver = null;

    activeFinish = () => finish();
    let padExitArmed = false;
    function finish() {
      activeFinish = null;
      // Nobody stands at the posts once the crew leaves the hold.
      if (window.BCMShipDamage && window.BCMShipDamage.setPosts) window.BCMShipDamage.setPosts({});
      if (closed) return;
      const transition=fromCalico&&window.BCMSceneTransition;
      let outgoing=null;
      if(transition&&renderer){root._paint?.();outgoing=transition.capture(renderer.domElement);}
      closed = true;if(globalThis.BCMHoldSide?.side===holdSide)globalThis.BCMHoldSide=null;
      if(vessel&&typeof vessel==="object"){
        holdLocations.delete(vessel);
        if(helmOwner<0&&players.every(p=>!p.recovering&&!p.survival?.read()?.incapacitated)){
          holdLocations.set(vessel,{seats,ship:survivalShip,damage:core()?.ship?.(),
            feet:players.map(({x,y,facing})=>({x,y,facing}))});
        }
      }
      stopExitHint?.();
      players.forEach(player=>player.survival?.release());
      window.BCMCalicoVoyageHost?.setHoldPlayers?.([]);
      core()?.save?.();
      // The caller decides whether the ship resumes mouse lock when the hold closes.
      cancelAnimationFrame(frame);
      if (viewResizeObserver) {
        try { viewResizeObserver.disconnect(); } catch (e) {}
        viewResizeObserver = null;
      }
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("blur", clearHeldKeys);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("fullscreenchange",mountHold);
      clearHeldKeys();
      for(const v of visitors.values())dropVisitor(v);
      visitors.clear();window.BCMHullDive.visitors=()=>[];
      if(!friendHost){const day=window.BCMHullDive.lifePicture?.();window.BCMHullDive.lifePicture=()=>day&&day.ship===(core()?.homeInfo?.().id)?{...day,live:false}:null;}
      window.BCMHullDive.friendLife=null;
      players.forEach((player) => {
        if (!player.sprite) return;
        const release=window.BCMCrewCore?.disposeCrewFigureTexture||((t)=>t?.dispose?.());
        release(player.texture);player.texture=null;
        for(const limb of player.legs||[]){
          try{limb.material.dispose?.();}catch(e){}
          scene?.remove(limb);
        }
        player.legs=null;
        try { player.sprite.material.dispose?.(); } catch (e) {}
        if (scene) scene.remove(player.sprite);
        player.sprite = null;
      });
      if (plateDressing) plateDressing.dispose();
      clearKitSprites();
      if (scene && scene.traverse) {
        scene.traverse((object) => {
          if (object.geometry && typeof object.geometry.dispose === "function") object.geometry.dispose();
          if (!object.material) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => {
            try { material.map && material.map.dispose && material.map.dispose(); } catch (e) {}
            try { material.dispose && material.dispose(); } catch (e) {}
          });
        });
      }
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      root.remove();
      window.BCMHullDive.cargoState=()=>[];window.BCMHullDive.cargoScreen=()=>null;
      if(companion)window.BCMHoldSeat=null;
      window.BCMHullHelmState = { engaged: false, thrust: 0, yaw: 0 };
      if(friendHost)window.BCMNetHold?.left();
      if (typeof onClose === "function") onClose(fromCalico?{shipId:entry.shipId,crewId:entry.crewId,side:holdSide(),room:roomAt(players[0].x),x:players[0].x,placed:placedCargo.size,drain:pumpStart===null?null:{room:pumpZone,before:pumpStart,after:core().ship().rooms[pumpZone].water},cargoMoved:cargoMoved||Math.abs(players[0].x-cargoStartX)>.2}:undefined);
      if(outgoing&&document.querySelector?.("dialog[data-calico-deck][open]"))transition.reveal(outgoing,say("Палуба","Deck"));
    }
    exitButton.addEventListener("click", finish);
    /** Small window or the whole screen; the flight goes on either way. */
    function toggleSize(){
      if(!sizable)return;
      root.dataset.hullInset=root.dataset.hullInset==="full"?"":"full";
      sizeButton.setAttribute("aria-pressed",String(root.dataset.hullInset==="full"));
      sizeButton.textContent=sizeLabel();resizeCabinView?.();
    }
    const sizeLabel=()=>(root.dataset.hullInset==="full"?say("УМЕНЬШИТЬ","SMALLER"):say("НА ВЕСЬ ЭКРАН","FULL SCREEN"))+(root.dataset.hullInput==="pad"?" · BACK":root.dataset.hullInput==="touch"||companion?"":" · K");
    const sizeButton=document.createElement("button");
    if(sizable){
      refreshSize=()=>{sizeButton.textContent=sizeLabel();};
      sizeButton.type="button";sizeButton.dataset.hullSize="";sizeButton.setAttribute("aria-pressed","false");
      sizeButton.style.cssText="pointer-events:auto;height:26px;padding:0 6px;margin-right:4px;border:1px solid #355066;background:#10202c;color:#e7eef2;border-radius:8px;font-size:10px;white-space:nowrap";
      sizeButton.textContent=sizeLabel();exitButton.before(sizeButton);sizeButton.addEventListener("click",toggleSize);
    }

    // IDEA-157, step 3: the layer of pipes, as in the owner's colony. L on the keyboard, the left stick pressed on a gamepad, the button on a phone.
    const pipeButton=document.createElement("button");let pipePadHeld=true;
    const pipeLabel=()=>say("ТРУБЫ","PIPES")+(root.dataset.hullInput==="pad"?" · L3":root.dataset.hullInput==="touch"||companion?"":" · L");
    pipeButton.type="button";pipeButton.dataset.hullPipes="";pipeButton.hidden=true;pipeButton.setAttribute("aria-pressed","false");
    pipeButton.style.cssText="pointer-events:auto;min-height:26px;padding:0 8px;margin-right:4px;border:1px solid #355066;background:#10202c;color:#e7eef2;border-radius:8px;font-size:10px;white-space:nowrap";
    (sizable?sizeButton:exitButton).before(pipeButton);// On the press, not the click: from a gamepad to the mouse the captions get shorter, the row moves, and the click would miss.
    pipeButton.addEventListener("pointerdown",e=>{if(!e.button)togglePipes();});pipeButton.addEventListener("click",e=>{if(!e.detail)togglePipes();});
    refreshPipes=()=>{pipeButton.textContent=pipeLabel();};refreshPipes();
    function togglePipes(){
      if(!pipeView)return;
      const on=pipeView.layer(!pipeView.layer());
      pipeButton.setAttribute("aria-pressed",String(on));pipeButton.style.background=on?"#294b60":"#10202c";
      if(on)notifyStatus(say("Синее — чистая вода, бурое — грязная, зелёное — воздух, серое — CO₂. Зелёная стрелка — выход, белая — вход.",
        "Blue is clean water, brown is dirty, green is air, grey is CO2. Green arrow: out, white arrow: in."),6000);
    }

    // IDEA-159, N5: over to the friend's ship. B on the keyboard, RB on a gamepad (Y in the Calico hold, where RB is the cargo), the button on a phone.
    const visitButton=document.createElement("button");let visitPadHeld=true,visitAt=0;
    visitButton.type="button";visitButton.dataset.hullVisit="";visitButton.hidden=true;
    visitButton.style.cssText="position:absolute;z-index:11;right:12px;top:52px;min-height:40px;padding:0 10px;border:1px solid #5ef0ff;background:#10303c;color:#d8faff;border-radius:8px;font:700 11px/1.2 system-ui;white-space:nowrap";
    root.append(visitButton);
    const visitFriend=()=>friendHost||companion||window.BCMMiniSimSession?.mode==="multi"?null:window.BCMNetHold?.friends?.()[0]||null;
    function goVisit(){
      const friend=visitFriend();if(!friend)return;
      if(window.BCMNetHold.visit(friend.id))notifyStatus(say("Перехожу на корабль друга: ","Going over to your friend's ship: ")+friend.name,3000);
    }
    // On the press, as the pipes: the captions change with the kind of input and a click would miss.
    visitButton.addEventListener("pointerdown",e=>{if(!e.button)goVisit();});visitButton.addEventListener("click",e=>{if(!e.detail)goVisit();});
    function stepVisit(now,pad){
      const held=!!pad?.buttons?.[sharedCargo?3:5]?.pressed;if(held&&!visitPadHeld)goVisit();visitPadHeld=held;
      if(now-visitAt<250)return;
      visitAt=now;const friend=visitFriend();visitButton.hidden=!friend;if(!friend)return;
      const text=say("ТРЮМ ДРУГА","FRIEND'S HOLD")+(friend.named?": "+friend.name.toUpperCase():"")+(root.dataset.hullInput==="pad"?sharedCargo?" · Y":" · RB":root.dataset.hullInput==="touch"?"":" · B");
      if(visitButton.textContent!==text)visitButton.textContent=text;
    }
    // A Crew NFT goes over the wire as the number of its card; the address of the picture is made here.
    const cardOf=c=>Number((String(c?.image||"").match(/\/crew\/v1\/(\d+)(?:_full)?\.(?:jpe?g|png|webp)/i)||[])[1])||0;
    const crewOfCard=(card,species,name="")=>card?{id:"card:"+card,name,species,image:"https://cdn.staratlas.com/crew/v1/"+card+"_full.jpeg"}:null;
    window.BCMHullDive.heroes=()=>players.slice(0,2).map(p=>[cardOf(p.crew),String(p.crew?.species||"").slice(0,24)]);
    // The people of the other screens in this hold: their chosen Crew with the name over it, a green suit until the picture is cut.
    const visitors=new Map();
    function stepVisitors(dt){
      const here=window.BCMNetHold?.people?.()||[];
      for(const [id,v] of visitors)if(!here.some(p=>p.id===id)){dropVisitor(v);visitors.delete(id);}
      for(const p of here){
        let v=visitors.get(p.id);
        if(!v){
          if(!scene||!root._addCrewSprite)return;
          v={x:p.x,y:p.y,facing:p.facing,sprite:null,texture:null,legs:null,crew:null,label:document.createElement("div")};
          v.label.dataset.hullVisitor=p.id;
          v.label.style.cssText="position:absolute;z-index:6;pointer-events:none;transform:translate(-50%,-100%);padding:1px 6px;border-radius:6px;background:rgba(4,20,28,.82);color:#9dffd2;font:700 11px/1.3 system-ui;white-space:nowrap";
          root.append(v.label);visitors.set(p.id,v);
          v.index=3+visitors.size;root._addCrewSprite(v,v.index,makeFallbackChibiTexture(window.THREE,"#4fbf8f","#d8ffe9"));
        }
        const card=p.hero?.[0]||0;
        if(card&&card!==v.card){
          v.card=card;const crew=crewOfCard(card,p.hero[1]);
          makeCrewTexture(window.THREE,crew).then(texture=>{
            if(closed||visitors.get(p.id)!==v||v.card!==card){(window.BCMCrewCore?.disposeCrewFigureTexture||(t=>t?.dispose?.()))(texture);return;}
            undressVisitor(v);v.crew=crew;root._addCrewSprite(v,v.index,texture);
          }).catch(()=>{});
        }
        // Their place comes ten times a second; a jump longer than two metres is not walked.
        const before={x:v.x,y:v.y},k=Math.abs(p.x-v.x)>2?1:1-Math.exp(-12*dt);
        v.x+=(p.x-v.x)*k;v.y+=(p.y-v.y)*k;if(Math.abs(p.x-v.x)<.004)v.x=p.x;
        const act={repair:"repair",douse:"suppress",handPump:"pump"}[p.work]||"";
        const visual=holdCrewVisualState(v,before,dt,water[roomAt(v.x)],act,false);if(!visual.moving)visual.facing=p.facing;v.facing=visual.facing;v.work=act;
        if(v.sprite){
          if(window.BCMCrewCore?.applyCrewFigure)window.BCMCrewCore.applyCrewFigure(window.THREE,v.sprite,v.legs,{...visual,crew:v.crew,index:3},dt,{texture:v.texture,height:1.42,feetY:v.y-.34,place:(along,y)=>({x:v.x+along,y,z:.8})});
          else v.sprite.position.set(v.x,v.y+.16,.8);
        }
        const at=window.BCMHullDive.worldToScreen?.(v.x,v.y+1.2),box=at&&root.getBoundingClientRect();
        v.label.hidden=!at||!p.name;
        if(at){
          v.label.style.left=at.x-box.left+"px";v.label.style.top=at.y-box.top+"px";
          const text=p.name+(act?" · "+({repair:say("чинит","repairs"),suppress:say("тушит","fights the fire"),pump:say("качает воду","pumps water")})[act]:"");
          if(v.label.textContent!==text)v.label.textContent=text;
        }
      }
    }
    function dropVisitor(v){v.label.remove();undressVisitor(v);}
    function undressVisitor(v){
      if(v.sprite){(window.BCMCrewCore?.disposeCrewFigureTexture||(t=>t?.dispose?.()))(v.texture);v.sprite.material.dispose?.();scene?.remove(v.sprite);}
      for(const limb of v.legs||[]){limb.material.dispose?.();scene?.remove(limb);}
    }
    window.BCMHullDive.visitors=()=>[...visitors].map(([id,v])=>({id,x:+v.x.toFixed(2),y:+v.y.toFixed(2),work:v.work||"",drawn:!!v.sprite,card:v.crew?v.card:0,label:v.label.textContent}));

    // IDEA-157, step 4: the troubles of the hold as a list of words, as in the owner's colony. A press shows the place:
    // the mouse or a finger on the line, J on the keyboard, LT on a gamepad (each press the next line).
    const alarmBox=document.createElement("div"),ALARM_ROWS=4;alarmBox.dataset.hullAlarms="";alarmBox.setAttribute("role","group");alarmBox.setAttribute("aria-label",say("Тревоги","Alarms"));alarmBox.hidden=true;root.append(alarmBox);
    const alarmPin=document.createElement("div");alarmPin.dataset.hullAlarmPin="";alarmPin.hidden=true;root.append(alarmPin);
    const alarmSeen=new Map();let alarmRows=[],alarmPaint="",alarmAt=0,alarmFocus=null,alarmNext=0,alarmPadHeld=true;
    const alarmHint=()=>root.dataset.hullInput==="pad"?"LT":root.dataset.hullInput==="touch"||companion?"":"J";
    /** What is wrong now, the worst first. */
    function alarmList(){
      const D=core(),L=window.BCMHoldLife;if(!L?.alarms)return [];
      const ship=D?.airAdvice?rooms.map((room,i)=>{const a=D.airAdvice(i),part=a.part&&D.part(a.part);return a.room===i&&a.code!=="go"?{...a,x:part?part.x:(room.x0+room.x1)/2}:null;}).filter(Boolean):[];
      return L.alarms({life:pipeLife?.alerts()||[],ship,english:en});
    }
    function showAlarm(row){
      if(!row)return;
      alarmFocus={id:row.id,x:row.x,title:row.title,until:performance.now()+3500};
      alarmPaint="";
    }
    function nextAlarm(){if(!alarmRows.length)return;alarmNext%=alarmRows.length;showAlarm(alarmRows[alarmNext]);alarmNext+=1;}
    function stepAlarms(now){
      if(now-alarmAt>200){
        alarmAt=now;const all=alarmList();
        for(const id of alarmSeen.keys())if(!all.some(r=>r.id===id))alarmSeen.delete(id);
        for(const r of all)if(!alarmSeen.has(r.id))alarmSeen.set(r.id,now);
        // A trouble that is over within a second is not an alarm.
        const next=all.filter(r=>r.ship||now-alarmSeen.get(r.id)>800);
        if(next[0]?.id!==alarmRows[0]?.id)alarmNext=0;
        alarmRows=next;
        const small=root.dataset.hullInset==="",show=next.slice(0,small?1:ALARM_ROWS),more=next.length-show.length;
        const paint=JSON.stringify([show.map(r=>[r.id,r.title,r.why]),more,alarmHint(),alarmFocus?.id||"",small]);
        if(paint!==alarmPaint){
          alarmPaint=paint;alarmBox.hidden=!show.length;
          // The lines stay the same elements, or the one under the finger is gone before the press ends.
          while(alarmBox.children.length>show.length)alarmBox.lastChild.remove();
          while(alarmBox.children.length<show.length){
            const b=document.createElement("button"),t=document.createElement("b"),w=document.createElement("span");b.type="button";b.append(t,w);
            b.addEventListener("pointerdown",e=>{if(e.button)return;e.stopPropagation();showAlarm(alarmRows.find(r=>r.id===b.dataset.alarm));});
            b.addEventListener("click",e=>{if(!e.detail)showAlarm(alarmRows.find(r=>r.id===b.dataset.alarm));});
            alarmBox.append(b);
          }
          show.forEach((r,i)=>{
            const b=alarmBox.children[i],last=i===show.length-1&&more>0;b.dataset.alarm=r.id;b.dataset.level=r.ship?"ship":"life";b.setAttribute("aria-pressed",String(alarmFocus?.id===r.id));
            b.firstChild.textContent=r.title+(i===0&&alarmHint()?" · "+alarmHint():"");b.lastChild.textContent=r.why+(last?say(" · ещё "," · more: ")+more:"");
          });
        }
        if(show.length){
          // Under the header, and under the advice line where the two would meet.
          const top=root.getBoundingClientRect().top,head=root.querySelector("[data-hull-header]").getBoundingClientRect(),tip=root.querySelector("[data-hull-advice]"),t=tip?.textContent?tip.getBoundingClientRect():null;
          const y=Math.round(Math.max(head.bottom,t&&t.left<head.left+250?t.bottom:0)-top+6)+"px";if(alarmBox.style.top!==y)alarmBox.style.top=y;
        }
      }
      if(alarmFocus&&(now>alarmFocus.until||!alarmRows.some(r=>r.id===alarmFocus.id)))alarmFocus=null;
      const at=alarmFocus&&window.BCMHullDive.worldToScreen?.(alarmFocus.x,floor+1),box=at&&root.getBoundingClientRect();
      alarmPin.hidden=!at;
      if(at){alarmPin.style.left=at.x-box.left+"px";alarmPin.style.top=at.y-box.top+"px";if(alarmPin.textContent!==alarmFocus.title)alarmPin.textContent=alarmFocus.title;}
    }

    const keys = Object.create(null);
    const handledCodes = new Set([
      "KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyF", "KeyR", "KeyQ", "KeyC", "KeyX", "Period", "Slash",
      "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", "ShiftLeft", "ShiftRight", "Space"
    ]);
    if(sharedCargo)for(const code of ["KeyG","KeyQ","KeyC"])handledCodes.add(code);
    if(inset)handledCodes.add("KeyV");
    handledCodes.add("KeyL");handledCodes.add("KeyJ");handledCodes.add("KeyB");
    // The second player at the same keyboard has the arrows side of it; every other key flies the ship.
    if(companion){handledCodes.clear();for(const code of ["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Period","Slash","Comma","ShiftRight","Enter"])handledCodes.add(code);}
    let helmTogglePending = false;
    let helmToggleRequestedBy = -1;
    // A tap on fire may begin and end between two frames of a slow machine: it counts until the next frame reads it.
    // A tap while the gun still rests waits for it, up to these seconds of game time: the longest rest is 0.42 s (BUG-128).
    const fireTapWait = 0.45, fireTaps = [0, 0], shootHeld = [false, false];
    function clearHeldKeys() {
      fireTaps.fill(0);
      stopPumping();pumpDown=false;
      Object.keys(keys).forEach((key) => { keys[key] = false; });
      helmToggleWasDown = [false, false];
      helmTogglePending = false;
      helmToggleRequestedBy = -1;
      root.querySelectorAll("[data-hull-control]").forEach((button) => button.classList.remove("is-active"));
    }
    function onVisibilityChange() {
      if (document.hidden) clearHeldKeys();
    }
    function observeControlInput(event) {
      window.dispatchEvent(new CustomEvent("bcm-input-device-observe", { detail: event }));
    }
    function onKey(event) {
      const down = event.type === "keydown";
      if(companion&&!handledCodes.has(event.code)&&event.code!=="KeyU")return;
      if(inset&&down&&!event.repeat&&event.code==="KeyV")toggleSize();
      // K is the ship everywhere: the small window grows to the whole screen, the section of the deck turns back to the view from above.
      if(!companion&&down&&event.code==="KeyK"&&(sizable||fromCalico)){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat){if(sizable)toggleSize();else finish();}return;}
      if(!companion&&down&&!event.repeat&&event.code==="KeyL")togglePipes();
      if(!companion&&down&&!event.repeat&&event.code==="KeyJ")nextAlarm();
      if(!companion&&down&&!event.repeat&&event.code==="KeyB")goVisit();
      if (down && !event.repeat && (handledCodes.has(event.code) || event.code === "Escape" || event.code === "KeyU")) {
        observeControlInput(event);
      }
      const physicalKey = ({
        KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyE: "e",
        KeyF: "f", KeyR: "r", KeyQ: "q", KeyC: "c", KeyX: "x"
      })[event.code] || String(event.key || "").toLowerCase();
      keys[physicalKey] = down;
      if (event.code === "Space") keys.space = down;
      if (down && !event.repeat && event.code === "Space") fireTaps[0] = fireTapWait;
      if (down && !event.repeat && event.code === "Enter") fireTaps[1] = fireTapWait;
      if (event.code === "Period") keys.period = down;
      if (event.code === "Slash") keys.slash = down;
      if(companion&&down&&!event.repeat){
        if(event.code==="Slash")cargoPending=true;
        if(event.code==="Comma"&&nearAirPump())airPumpAct("mode");
        if(event.code==="Enter"){helmTogglePending=true;helmToggleRequestedBy=-1;}
      }
      if(sharedCargo&&!companion&&event.code==="KeyG"&&down&&!event.repeat){
        if(event.shiftKey)cycleCargoTarget();
        else cargoPending=true;
      }
      if(sharedCargo&&down&&!event.repeat&&(event.code==="KeyQ"||event.code==="KeyC")&&nearAirPump())airPumpAct(event.code==="KeyQ"?"mode":"height");
      if (event.code === "KeyX" && down && !event.repeat) {
        if (helmOwner >= 0) window.BCMiniSimAPI?.releaseFlightPointerLock?.();
        else if (players.some((player) => Math.abs(player.x + 4.75) < 0.8)) {
          window.BCMiniSimAPI?.requestFlightPointerLock?.();
        }
        helmTogglePending = true;
        helmToggleRequestedBy = helmOwner >= 0 ? helmOwner : -1;
      }
      if (handledCodes.has(event.code)) {
        event.preventDefault();
        // This input belongs to the Hull Dive scene; it must not also trigger
        // Mini-Sim flight/Warp handlers attached to the same window.
        event.stopImmediatePropagation();
      }
      if ((event.code === "Escape" || (event.code === "KeyU" && !event.repeat)) && down) {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish();
      }
    }
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("blur", clearHeldKeys);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const buttonKeys = { left: "a", right: "d", up: "w", down: "s", helm: "x", shoot: "space", reload: "r", repair: "f", pump: "e", cargo:"g" };
    root.querySelectorAll("[data-hull-control]").forEach((button) => {
      const key = buttonKeys[button.dataset.hullControl];
      if (!key) return;
      const press = (event) => {
        observeControlInput(event);
        event.preventDefault();
        event.stopPropagation();
        keys[key] = true;
        if (key === "space") fireTaps[0] = fireTapWait;
        if(button.dataset.hullControl==="cargo")cargoPending=true;
        if (button.dataset.hullControl === "helm") {
          helmTogglePending = true;
          helmToggleRequestedBy = helmOwner >= 0 ? helmOwner : -1;
        }
        button.classList.add("is-active");
        try { if (button.setPointerCapture && event.pointerId != null) button.setPointerCapture(event.pointerId); } catch (e) {}
      };
      const release = (event) => {
        event.preventDefault();
        event.stopPropagation();
        keys[key] = false;
        button.classList.remove("is-active");
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
      if (typeof window.PointerEvent !== "function") {
        button.addEventListener("touchstart", press, { passive: false });
        button.addEventListener("touchend", release, { passive: false });
        button.addEventListener("touchcancel", release, { passive: false });
      }
    });

    repairState.sync();
    const water = repairState.compartments.map((item) => Math.max(0, Math.min(1, Number(item.waterLevel) || 0)));
    const smoke = repairState.compartments.map((item) => Math.max(0, Math.min(1, Number(item.smokeLevel) || 0)));
    const fire = repairState.compartments.map((item) => Math.max(0, Math.min(0.95, Number(item.fireLevel) || 0)));
    const air = repairState.compartments.map((item) => Math.max(0, Math.min(1, Number(item.airLevel ?? 1))));
    // Where the ship is: a breach vents air in space and floods on water (a landing on the sea, later).
    const medium = "space";
    let survivalCarry = 0;
    const pressure = 1; // actual simulation time, no pressure/time cheat
    let won = false;
    let last = performance.now();
    const maxAmmo = 6;
    let ammo = maxAmmo;
    let shotCooldown = 0;
    const reloadProgress = [0, 0];
    const reloadHeld = [false, false];
    let actionStatus = "",hintSeat=0,actionDescription="",aidLeft=6;
    let actionStatusUntil = 0;
    // Crew 1 starts at the helm. Ownership can move to any Crew at the helm station.
    // X releases/reclaims it; the helm icon and gamepad LB use the same handoff.
    let helmOwner = 0;
    if(fromCalico||friendHost)helmOwner=-1;
    if(resumeWalk){
      helmOwner=-1;
      window.BCMHullHelmState={engaged:false,thrust:0,yaw:0};
      notifyStatus(say("Снова в трюме · штурвал свободен","Back in the hold · helm free"),2400);
    }
    // Owner 30.11.2026: "отдельный пост на корабле для оружия, для управления и для щитов, чтобы персонажи внутри
    // трюма сами выбирали". A crew member takes a post with X at it and leaves it with X; while at a post the
    // movement controls work the post: the gunner aims, the shields crew chooses the compartment to cover.
    const flown=window.BCMiniSimAPI?.getRuntime?.()?.ship||null;
    // With nobody at the helm the ship keeps the speed it had along its nose; drift back or sideways is not pushed on.
    // The thrust only makes up for the drag: thrust equal to the share of the top speed ran the ship up to the top speed.
    const holdCourse=()=>{
      if(!flown?.velocity||!flown.maxSpeed||!flown.quaternion)return {thrust:0,speed:0};
      const ahead=Math.max(0,flown.velocity.dot(new THREE.Vector3(0,0,-1).applyQuaternion(flown.quaternion)));
      return {thrust:flown.thrust>0?Math.min(1,ahead*Math.max(0,Number(flown.linearDrag)||0)/flown.thrust):0,
        speed:Math.min(1,ahead/flown.maxSpeed)};
    };
    const cruise=inset?holdCourse().thrust:0;
    let course=null; // BUG-097, any other ship: the course kept since the helm was left; null while somebody is at it
    const postOwner = { radar: -1, gun: -1, shields: -1 };
    const gunAim = { yaw: 0, pitch: 0 };
    let shieldFocusLocal = 1;
    const shieldEdge = [false, false];
    const POST_NAMES = { radar: say("радар", "radar"), gun: say("орудие", "gun"), shields: say("щиты", "shields") };
    const holdPlan=fromCalico?window.BCMCalicoDeckCore?.HOLD_SECTIONS:window.BCMCalicoDeckCore?.holdPlan(core()?.shipInfo?.());
    const ROOM_NAMES = rooms.map((r,i)=>{const s=holdPlan?.[i];return s?say(s.ru,s.en):r.name;});
    if(fromCalico){
      const badge=root.querySelector("[data-hull-header] > div > div");
      badge.replaceChildren(document.createElement("span"),document.createElement("span"));
      badge.setAttribute("role","img");badge.dataset.hullSide=holdSide();paintSideIndicator();
    }
    // T1: project the actual two deck cuts, not the three damage zones.
    // Keep the original side glyph and reserve the same header height.
    const deckMap=fromCalico?createDeckMap():null;
    function createDeckMap(){
      const deck=window.BCMCalicoDeckCore,badge=root.querySelector("[data-hull-side]");
      if(!badge||!deck?.HOLD_SIDES)return null;
      const names={bridge:say("Мостик","Bridge"),medbay:say("Лазарет","Medbay"),turret:say("Турель","Turret"),
        power:say("Машинное отделение","Engineering"),workshop:say("Мастерская","Workshop"),cargo:say("Трюм","Cargo"),corridor:say("Переход","Passage")};
      const map=document.createElement("div");
      map.setAttribute("role","img");
      map.style.cssText="position:absolute;top:0;left:52px;width:clamp(80px,24vw,154px);height:24px;background:#081521e6;border-radius:5px;box-shadow:0 0 0 1px #557281";
      badge.after(map);
      const percent=x=>Math.max(0,Math.min(100,(x+6.2)*100/12.4));
      const rows={};
      for(const side of ["port","starboard"]){
        const y=side==="port"?3:14;
        rows[side]=deck.HOLD_SIDES[side].map(seg=>{
          const start=deck.holdY(seg.y0),end=deck.holdY(seg.y1),block=document.createElement("i");
          block.style.cssText="position:absolute;box-sizing:border-box;top:"+y+"px;height:7px;left:"+percent(start)+"%;width:"+(percent(end)-percent(start))+"%;border-right:1px solid #081521;border-radius:2px;background:"+(seg.room==="corridor"?"#53616a":"#294657");
          map.append(block);
          return {start,end,block,room:seg.room};
        });
      }
      const dot=document.createElement("i");
      dot.style.cssText="position:absolute;width:6px;height:6px;border-radius:50%;background:white;box-shadow:0 0 0 1.5px #081521;transform:translateX(-50%)";
      map.append(dot);
      let active,position;
      return x=>{
        const side=holdSide(),row=rows[side];
        const here=row.find(seg=>x<seg.end)||row[row.length-1];
        if(here!==active){
          if(active)active.block.style.background=active.room==="corridor"?"#53616a":"#294657";
          active=here;
          here.block.style.background=side==="port"?"#6fd6ff":"#ffc76a";
          dot.style.top=side==="port"?"3px":"14px";
          map.dataset.holdRoom=here.room;map.dataset.holdMapSide=side;
          map.setAttribute("aria-label",badge.getAttribute("aria-label")+" · "+names[here.room]);
        }
        const next=percent(x).toFixed(2);
        if(position!==next){dot.style.left=next+"%";position=next;}
        return names[here.room];
      };
    }
    deckMap?.(players[0].x);
    const STATIONS = [
      { id: "helm", x0: -5.2, x1: -3.95, at: -4.75, name: say("ШТУРВАЛ", "HELM") },
      { id: "radar", x0: -3.55, x1: -2.25, at: -2.9, name: say("РАДАР", "RADAR") },
      { id: "gun", x0: -0.55, x1: 0.65, at: 0.15, name: say("ОРУДИЕ", "GUN") },
      { id: "shields", x0: 1.0, x1: 1.9, at: 1.35, name: say("ЩИТЫ", "SHIELDS") },
    ];
    if(fromCalico){const D0=core();for(const st of STATIONS){const p=D0?.part(st.id);if(!p)continue;const half=st.id==="radar"?.28:st.id==="helm"?.45:.5;st.at=p.x;st.x0=p.x-half;st.x1=p.x+half;}}
    const partner = players[1];
    const partnerStation = { navigator: "radar", weapons: "gun" }[partner?.crew?.shipDuty];
    if (partnerStation) partner.x = STATIONS.find((station) => station.id === partnerStation).at;
    POST_NAMES.helm = say("штурвал", "helm");
    /** The station whose floor zone the crew member stands in (on the floor, not swimming), or null. */
    function stationAt(player) {
      if (!player || player.y > floor + 0.9) return null;
      const z = STATIONS.find((st) => player.x >= st.x0 && player.x <= st.x1);
      return z ? z.id : null;
    }
    function postNear(player) {
      const id = stationAt(player);
      return id && id !== "helm" ? id : null;
    }
    function postOf(index) {
      return Object.keys(postOwner).find((id) => postOwner[id] === index) || null;
    }
    // Read only, for QA: the hold kit dressing the hold and the pictures it put in.
    window.BCMHullDive.kit = () => ({ name: kitName, sprites: Object.keys(kitSprites), hiddenBoxes: stationProps.filter((m) => !m.visible).length, plates: plateDressing ? plateDressing.current() : {},sections:sectionTiles.map(s=>({id:s.id,room:s.room,floor:s.floor,wall:s.wall,floorLoaded:!!s.floorMat.map,wallLoaded:!!s.wallMat.map})) });
    // Read only, for QA and the HUD: where each crew member stands and what they hold.
    window.BCMHullDive.crew = () => players.map((player, index) => ({
      x: +player.x.toFixed(2), y:+player.y.toFixed(2), facing:player.facing<0?-1:1, crewId:fromCalico?entry.crewId:null, room:roomAt(player.x), climbing:!!player.climbing, station: stationAt(player),
      holds: helmOwner === index ? "helm" : postOf(index),
    }));
    window.BCMHullDive.cargoState=()=>sharedCargo?.view()||[];
    function cycleCargoTarget(){
      if(sharedCargo.view().some(i=>i.carried))return;
      const x=players[0].x,choices=sharedCargo.pickupCandidates(x),target=sharedCargo.pickupTarget(x,cargoTargetId);
      cargoTargetId=choices[(choices.findIndex(i=>i.id===target?.id)+1)%choices.length]?.id??null;
    }
    function cargoAction(id=null){
      cargoOrder=null;
      const p=players[0];if(!sharedCargo||p.recovering||p.survival?.read()?.incapacitated||helmOwner===0||postOf(0)||p.y>floor+.95)return false;
      const target=id??sharedCargo.pickupTarget(p.x,cargoTargetId)?.id??null;
      const result=sharedCargo.interact(p.x,target);if(!result){notifyStatus(say("Подойди к грузу / свободной клетке","Approach cargo / clear floor"),1400);return false;}
      stopPumping();
      if(result.kind==="drop")placedCargo.add(result.id);else placedCargo.delete(result.id);
      cargoTargetId=null;cargoMoved=true;syncPumpRoom();cargoSync?.();notifyStatus(result.kind==="pickup"?say("Груз в руках","Carrying cargo"):say("Груз положен","Cargo placed"),1600);return true;
    }
    // BUG-087: the ship's toolbox in the hands or in this compartment makes the repair half as fast again.
    const TOOLBOX_SPEED=1.5;
    let pumpHeightHeld=false,sizePadHeld=false;
    function syncPumpRoom(){
      const D=core(),box=airPumpItem();if(!box||!D?.setGasPump)return;
      const room=box.carried?-1:roomAt(box.x);if(D.gasPump().room!==room)D.setGasPump({room});
    }
    /** Where to go and what to hold for this part (BUG-088: "а как его чинить?"). */
    function repairGuide(part){
      const p=players[0],D=core();
      if(globalThis.BCMHoldSide?.ok?.(part)===false)return say(" — на другом борту, смени борт."," — on the other side, change sides.");
      if(D?.canReach(part,p.x,p.y))return say(" — держи A / F, чтобы чинить."," — hold A / F to repair.");
      const dx=part.x-p.x;
      return " "+(dx<0?"←":"→")+" "+Math.max(1,Math.round(Math.abs(dx)))+say(" м, там держи A / F."," m, hold A / F there.");
    }
    const toolbox=()=>sharedCargo?.view().find(i=>i.type==="tools")||null;
    function toolboxNear(player,index){
      const box=toolbox();
      return !!box&&(box.carried?index===0:roomAt(box.x)===roomAt(player.x));
    }
    // The portable gas pump (owner 24.12.2026: "газы вверху, надо взять этот насос и перетащить его выше").
    const airPumpItem=()=>sharedCargo?.view().find(i=>i.type==="airpump")||null;
    function nearAirPump(){
      const p=players[0],box=airPumpItem();
      return box&&!box.carried&&!p.recovering&&helmOwner!==0&&!postOf(0)&&roomAt(box.x)===roomAt(p.x)&&Math.abs(box.x-p.x)<=.75?box:null;
    }
    const PUMP_TEXT={off:say("ВЫКЛ","OFF"),waste:say("ГАЗ ЗА БОРТ","GAS OVERBOARD"),fill:say("O₂ В БАЛЛОН","O₂ TO TANK"),release:say("O₂ ИЗ БАЛЛОНА","O₂ FROM TANK"),auto:say("АВТО","AUTO")};
    function airPumpAct(kind,value){
      const D=core();if(!D?.setGasPump)return false;
      const g=D.gasPump();
      if(kind==="mode")D.setGasPump({mode:value||D.PUMP_MODES[(D.PUMP_MODES.indexOf(g.mode)+1)%D.PUMP_MODES.length]});
      else D.setGasPump({high:value===undefined?!g.high:value});
      const now=D.gasPump();
      notifyStatus(say("Насос · ","Pump · ")+PUMP_TEXT[now.mode]+" · "+(now.high?say("под потолком","at the ceiling"):say("у пола","at the floor")),1800);
      return true;
    }
    const GAS_NAMES={H2:say("водород H₂","hydrogen H₂"),Cl2:say("хлор Cl₂","chlorine Cl₂"),CO2:say("углекислый газ CO₂","carbon dioxide CO₂"),CO:say("угарный газ CO","carbon monoxide CO"),O2:say("кислород O₂","oxygen O₂")};
    /** One next step, in words the player can act on. The order of steps is the damage core's (airAdvice). */
    function adviceText(){
      const D=core();if(!D?.airAdvice)return "";
      const room=roomAt(players[0].x),a=D.airAdvice(room),g=D.gasPump(),part=a.part&&D.part(a.part);
      const where=p=>globalThis.BCMHoldSide?.ok?.(p)===false?say("на другом борту","on the other side"):D.canReach(p,players[0].x,players[0].y)?say("держи A / F","hold A / F"):(p.x<players[0].x?"← ":"→ ")+Math.max(1,Math.round(Math.abs(p.x-players[0].x)))+say(" м"," m");
      if(a.code==="fire")return a.gas?say("Горит водород! Закрой переборку и туши: B / E","Hydrogen burns! Close the hatch, put it out: B / E"):say("Пожар: держи B / E","Fire: hold B / E");
      if(a.code==="breach")return say("Воздух уходит в пробоину: ","Air escapes through: ")+part.name+" · "+where(part);
      if(a.code==="leak")return part.name[0].toUpperCase()+part.name.slice(1)+say(" травит ("," leaks (")+GAS_NAMES[a.gas]+") · "+say("почини ","repair ")+where(part);
      if(a.code==="gas"){
        const top=a.high?say("под потолком","at the ceiling"):say("у пола","at the floor"),name=GAS_NAMES[a.gas];
        const lead=name[0].toUpperCase()+name.slice(1)+" "+top+" · ";
        if(g.room!==room)return lead+say("принеси сюда газовый насос (RB / G)","bring the gas pump here (RB / G)");
        if(g.high!==a.high)return lead+(a.high?say("подними насос: ▲ / C","raise the pump: ▲ / C"):say("опусти насос: ▼ / C","lower the pump: ▼ / C"));
        if(g.mode!=="waste"&&g.mode!=="auto")return lead+say("включи насос: A / Q → ГАЗ ЗА БОРТ","switch the pump: A / Q → GAS OVERBOARD");
        return lead+(g.work==="no-power"?say("насос без питания, почини двигатель","the pump has no power, repair the engine"):say("насос откачивает","the pump works"));
      }
      if(a.code==="water")return say("Вода в отсеке: дважды B / E — откачка","Water: press B / E twice to pump");
      if(a.code==="air"){
        if(g.room!==room)return say("Мало кислорода · принеси насос с баллоном","Low oxygen · bring the pump with its tank");
        if(g.tank<.02)return say("Баллон пуст · наполни его в отсеке с воздухом: O₂ В БАЛЛОН","The tank is empty · fill it where there is air");
        return g.mode==="release"||g.mode==="auto"?say("Кислород идёт из баллона","Oxygen flows from the tank"):say("Мало кислорода · насос: A / Q → O₂ ИЗ БАЛЛОНА","Low oxygen · pump: A / Q → O₂ FROM TANK");
      }
      if(a.code==="go")return say("Беда в другом отсеке ","Trouble in another room ")+(a.room<room?"←":"→");
      const trouble=alarmRows.find(r=>!r.ship);
      if(trouble){
        const away=trouble.x-players[0].x,byHand=trouble.code==="leak"||trouble.code==="clog";
        return trouble.title+": "+(Math.abs(away)>=.6?(away<0?"← ":"→ ")+Math.max(1,Math.round(Math.abs(away)))+say(" м"," m"):byHand?say("держи A / F","hold A / F"):trouble.why);
      }
      return say("Отсеки в порядке","All compartments are fine");
    }
    /** Gamepad A in the hold: drop what is carried, or pick up the nearby cargo when nothing here needs repair. */
    function padCargoByA(){
      const p=players[0];if(!sharedCargo||!p||helmOwner===0||postOf(0))return false;
      const D=core(),part=D?.partAt?.(p.x,p.y),mend=!!part&&(part.condition<100||part.breach>0)&&globalThis.BCMHoldSide?.ok?.(part)!==false;
      const inHands=sharedCargo.view().find(i=>i.carried);
      // The toolbox stays in the hands while there is something to mend with it.
      if(inHands&&!(mend&&inHands.type==="tools")){cargoAction();return true;}
      if(mend)return false;
      if(nearAirPump())return airPumpAct("mode");
      if(!sharedCargo.pickupTarget(p.x,cargoTargetId))return false;
      return cargoAction();
    }
    /** X: leave the station held, or take the free station of the zone stood in. True when something happened. */
    const VENT_X=[-5.65,.72,5.65];
    function localControl(player,index,pointX=null,stationId=null) {
      const D=core();
      if(!D||!player||player.recovering||player.survival?.read()?.incapacitated||helmOwner===index||postOf(index))return false;
      if(!stationId&&globalThis.BCMHoldSide?.hatch?.(player,pointX))return true;
      const nearDoor=D.DOOR_X.findIndex(x=>Math.abs(x-player.x)<.55&&(pointX===null||Math.abs(x-pointX)<.4));
      if(!stationId&&nearDoor>=0){
        const closing=D.ship().bulkheads[nearDoor].open;
        const x=D.DOOR_X[nearDoor];
        if(closing&&players.some(p=>Math.abs(p.x-x)<.24)){
          notifyStatus(say("Освободи проём переборки","Clear the hatch opening"),1800);return true;
        }
        const difference=Math.abs((D.gasAt?.(nearDoor)?.pressureKPa||0)-(D.gasAt?.(nearDoor+1)?.pressureKPa||0));
        D.toggleBulkhead(nearDoor);
        if(!closing&&difference>25){notifyStatus(say("ДЕКОМПРЕССИЯ · ","DECOMPRESSION · ")+Math.round(difference)+" kPa",2600);return true;}
        notifyStatus(closing?say("Переборка герметизирована","Bulkhead sealed"):say("Переборка открыта","Bulkhead open"),1800);
        return true;
      }
      const vent=VENT_X.findIndex(x=>Math.abs(x-player.x)<.38&&(pointX===null||Math.abs(x-pointX)<.28));
      if(!stationId&&vent>=0){
        const open=!D.ship().rooms[vent].ventOpen;D.setVent(vent,open);
        notifyStatus(say("Вентиляция отсека: ","Room ventilation: ")+(open?say("ОТКРЫТА","OPEN"):say("ЗАКРЫТА","CLOSED")),1800);return true;
      }
      for(const p of D.ship().parts){
        if((stationId&&p.id!==stationId)||p.kind!=="system"||!D.breakerStatus?.(p.id)?.tripped||globalThis.BCMHoldSide?.ok?.(p)===false)continue;
        if(Math.abs(p.x-player.x)>=.4||(pointX!==null&&Math.abs(pointX-p.x)>=.38)||!D.canReach(p,player.x,player.y))continue;
        const ok=D.resetBreaker(p.id);
        notifyStatus(ok?say("Автомат включён: ","Breaker reset: ")+p.name:
          say("Автомат заблокирован — осуши отсек и почини систему","Breaker locked — drain compartment and repair system"),2400);
        return true;
      }
      if(stationId)return false;
      for(const id of ["pump","life"]){
        const part=D.part(id);
        if(globalThis.BCMHoldSide?.ok?.(part)!==false&&Math.abs(part.x-player.x)<.4&&(pointX===null||Math.abs(pointX-part.x)<.38)){
          const on=!D.ship().equipment[id];D.setEquipment(id,on);
          notifyStatus((id==="pump"?say("Насос","Pump"):say("Жизнеобеспечение","Life support"))+" · "+(on?say("ВКЛ","ON"):say("ВЫКЛ","OFF")),1800);
          return true;
        }
      }
      return false;
    }
    /** IDEA-160, D4: how skilled the crew member is at this post (0, 1 minor, 2 major), how many times faster, and the words for it. */
    const postSkill=(index,id)=>window.BCMHoldLife?.postSkill?.(players[index]?.crew,id)||0;
    const postFaster=(index,id)=>window.BCMHoldLife?.FASTER?.[postSkill(index,id)]||1;
    function postTalent(index,id){
      const skill=postSkill(index,id);if(!skill)return "";
      const words={helm:[say("разгон","thrust"),"+15%","+30%"],radar:[say("видит и битым радаром от","works with a radar at"),"35%","20%"],
        gun:[say("темп огня","fire rate"),"×1,5","×2"],shields:[say("щит держит","the shield holds"),"86%","92%"]}[id];
      const trade={helm:say("Пилот","Flight"),radar:say("Оператор","Operator"),gun:say("Командир","Command"),shields:say("Инженер","Engineering")}[id];
      return " "+trade+": "+words[0]+" "+words[skill]+".";
    }
    function takePost(index) {
      const player = players[index];
      if (!player || player.recovering || player.survival?.read()?.incapacitated) return false;
      if (helmOwner === index) {
        helmOwner = -1;
        pilotMode = false;
        notifyStatus(say("Штурвал свободен · {repair} ремонт · {pump} насос", "Helm free · {repair} repair · {pump} pump"), 2800,
          say("Штурвал свободен. Можно откачивать воду и ремонтировать корпус.", "Helm released. Crew can pump water and repair the hull."));
        return true;
      }
      const held = postOf(index);
      if (held) {
        postOwner[held] = -1;
        notifyStatus(say("Пост «", "Post ") + POST_NAMES[held] + say("» свободен.", " is free."), 1800);
        return true;
      }
      const id = stationAt(player);
      // X/LB takes the indicated post, not a nearby hatch or vent. A tripped
      // breaker on this same post remains resettable; pointer actions can still
      // explicitly select nearby equipment. All local controls have floor space
      // outside the station zones (including the forward vent).
      if (localControl(player,index,null,id)) return true;
      if (id && friendHost) {
        notifyStatus(say("Посты этого корабля у его хозяина. Твоё дело — чинить, тушить и качать воду.", "The posts of this ship are its owner's. You repair, put out fires and pump."), 2800);
        return false;
      }
      if (!id) {
        notifyStatus(say("Подойди к посту, переборке, насосу или жизнеобеспечению и нажми X.", "Approach a station, hatch, pump or life support and press X."), 2400);
        return false;
      }
      const station = STATIONS.find((st) => st.id === id);
      if ((id === "helm" ? helmOwner : postOwner[id]) >= 0) {
        notifyStatus(say("Этот пост уже занят.", "That post is taken."), 1600);
        return true;
      }
      player.x = station.at;
      if (id === "helm") {
        helmOwner = index;
        pilotMode = true;
        notifyStatus(say("Штурвал занят. Второй член экипажа может продолжать ремонт.", "Helm engaged. The other crew member can keep repairing.")+postTalent(index,id), 2800);
        return true;
      }
      postOwner[id] = index;
      notifyStatus((id === "gun"
        ? say("Ты за орудием: стрелки или стик — прицел, выстрел — огонь. X — отойти.", "At the gun: arrows or stick aim, fire shoots. X leaves.")
        : id === "shields"
          ? say("Ты у щитов: влево и вправо — какой отсек прикрыть. X — отойти.", "At the shields: left and right choose the compartment to cover. X leaves.")
          : say("Ты у радара: корабль видит на прыжок дальше. X — отойти.", "At the radar: the ship sees a jump further. X leaves."))+postTalent(index,id), postSkill(index,id)?4200:2600);
      return true;
    }
    let pilotMode = true;
    if(fromCalico||friendHost)pilotMode=false;
    if(resumeWalk)pilotMode=false;
    let helmToggleWasDown = [false, false];
    let enginePower = 0;
    let flightHeading = 0;

    function notifyStatus(message, duration, description="") {
      actionDescription=description;
      actionStatus = String(message || "");
      actionStatusUntil = performance.now() + (duration || 2200);
    }

    function readAssignedGamepads(padIndex=null) {
      try {
        const connected = navigator.getGamepads
          ? [...navigator.getGamepads()].filter((pad) => pad && pad.connected).sort((a, b) => a.index - b.index)
          : [];
        if(Number.isInteger(padIndex))return [connected.find(pad=>pad.index===padIndex)||null,null];
        // A solo pilot keeps the flight controller even when the ship has a second berth.
        // Local multiplayer keeps its existing keyboard + pad or two-pad pairing.
        const soloPad = connected.length === 1 && typeof window !== "undefined" && window.BCMMiniSimSession?.mode === "single";
        // The function is scoped to this visit. A disconnect must leave
        // the corresponding seat vacant instead of promoting the next pad.
        let seats=readAssignedGamepads.seats;
        if(!seats&&connected.length){
          const first=connected.find(p=>p.buttons?.[11]?.pressed&&window.BCMMiniSimSession?.mode==="single")||connected[0];
          function initialPair(){
            if(players.length===1||soloPad)return [first,null];
            if (connected.length === 1) return [null, connected[0]];
            if(first!==connected[0])return [first,connected[0]];
            return [connected[0] || null, connected[1] || null];
          }
          const pair=initialPair();
          seats=readAssignedGamepads.seats=pair.map(p=>p&&({id:p.id,index:p.index}));
        }
        if(!seats)return [null,null];
        const assigned=seats.map(slot=>slot&&connected.find(p=>p.index===slot.index&&p.id===slot.id)||null);
        // A second pad may join a vacant P2 seat during a solo visit.
        if(players.length>1&&seats[0]&&!seats[1]&&assigned[0]){
          const other=connected.find(p=>p!==assigned[0]);
          if(other){seats[1]={index:other.index,id:other.id};assigned[1]=other;}
        }
        return assigned;
      } catch (e) {
        return [null, null];
      }
    }

    function readGamepad(gp) {
      if (!gp) return { x: 0, y: 0, repair: false, pump: false, shoot: false, reload: false, helm: false };
      const axis = (value) => Math.abs(value) < 0.18 ? 0 : Math.sign(value) * (Math.abs(value) - 0.18) / 0.82;
      const button = (index) => !!(gp.buttons && gp.buttons[index] && (gp.buttons[index].pressed || gp.buttons[index].value > 0.5));
      const axes = gp.axes || [];
      return {
        x: Math.max(-1, Math.min(1, axis(axes[0] || 0) + (button(15) ? 1 : 0) - (button(14) ? 1 : 0))),
        y: Math.max(-1, Math.min(1, axis(axes[1] || 0) + (button(13) ? 1 : 0) - (button(12) ? 1 : 0))),
        repair: button(0),
        pump: button(1),
        shoot: button(7),
        reload: button(3),
        // X takes and leaves a post, as the screen says and as on the deck; it used to fire, and the pilot stuck to the helm.
        helm: button(2) || (!sharedCargo && button(4))
      };
    }

    function playerInput(index, gamepad) {
      const pad = readGamepad(gamepad);
      if(companion)return {dx:Math.max(-1,Math.min(1,(keys.arrowright?1:0)-(keys.arrowleft?1:0)+pad.x)),dy:Math.max(-1,Math.min(1,(keys.arrowup?1:0)-(keys.arrowdown?1:0)-pad.y)),
        repair:!!(keys.period||pad.repair),pump:!!(keys.shift||pad.pump),shoot:pad.shoot,reload:pad.reload,helm:pad.helm};
      if (index === 0) {
        return {
          dx: Math.max(-1, Math.min(1, (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + pad.x)),
          dy: Math.max(-1, Math.min(1, (keys.w ? 1 : 0) - (keys.s ? 1 : 0) - pad.y)),
          repair: !!(keys.f || pad.repair),
          pump: !!(keys.e || pad.pump),
          shoot: !!(keys.space || pad.shoot),
          reload: !!(keys.r || pad.reload),
          helm: !!(keys.x || pad.helm)
        };
      }
      return {
        dx: Math.max(-1, Math.min(1, (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0) + pad.x)),
        dy: Math.max(-1, Math.min(1, (keys.arrowup ? 1 : 0) - (keys.arrowdown ? 1 : 0) - pad.y)),
        repair: !!(keys.period || pad.repair),
        pump: !!(keys.shift || pad.pump),
        shoot: !!(keys.enter || pad.shoot),
        reload: !!(keys.slash || pad.reload),
        helm: !!(keys.x || pad.helm)
      };
    }

    function makeHullSideTexture(THREE, english = false) {
      const canvas = document.createElement("canvas");
      const logicalWidth=1536,logicalHeight=384;
      canvas.width=logicalWidth/2;
      canvas.height=logicalHeight/2;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      // Preserve the authored wall layout in logical coordinates at half resolution.
      ctx.scale(.5,.5);
      const gradient = ctx.createLinearGradient(0, 0, 0, logicalHeight);
      gradient.addColorStop(0, "#567282");
      gradient.addColorStop(0.18, "#243f50");
      gradient.addColorStop(0.75, "#102534");
      gradient.addColorStop(1, "#07141e");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, logicalWidth, logicalHeight);
      ctx.fillStyle = "#8ca7b2"; ctx.fillRect(0, 18, logicalWidth, 10);
      ctx.fillStyle = "#07131c"; ctx.fillRect(0, 34, logicalWidth, 5);
      ctx.fillRect(0, 336, logicalWidth, 20);
      ctx.fillStyle = "#537384"; ctx.fillRect(0, 359, logicalWidth, 8);
      ctx.fillStyle = "rgba(4,12,18,.62)";
      ctx.fillRect(0, 42, logicalWidth, 280);
      for (let i = 0; i < 3; i += 1) {
        const x = i * 512;
        ctx.fillStyle = i === 1 ? "#182d3a" : "#1b3443";
        ctx.fillRect(x + 10, 52, 492, 260);
        ctx.strokeStyle = "#648392"; ctx.lineWidth = 5;
        ctx.strokeRect(x + 10, 52, 492, 260);
        ctx.strokeStyle = "rgba(160,190,203,.28)"; ctx.lineWidth = 2;
        for (let j = 1; j < 5; j += 1) {
          ctx.beginPath(); ctx.moveTo(x + 20, 52 + j * 52); ctx.lineTo(x + 492, 52 + j * 52); ctx.stroke();
        }
        ctx.fillStyle = i === 0 ? "#7ae4ff" : i === 1 ? "#ffbe65" : "#83e3b0";
        ctx.fillRect(x + 34, 65, 12, 234);
        // No captions on the walls (owner 30.11.2026: "какие ещё надписи"): the posts are the hold kit's pictures.
        ctx.fillStyle = "#081722"; ctx.fillRect(x + 65, 73, 360, 58);
        ctx.strokeStyle = i === 0 ? "#4bb3d0" : i === 1 ? "#b47a37" : "#3e9a70";
        ctx.lineWidth = 3; ctx.strokeRect(x + 65, 73, 360, 58);
        ctx.fillStyle = "#507181";
        for (let j = 0; j < 7; j += 1) {
          ctx.beginPath(); ctx.arc(x + 88 + j * 48, 161, 5, 0, Math.PI * 2); ctx.fill();
        }
        for (let j = 0; j < 4; j += 1) {
          ctx.fillStyle = j % 2 ? "#183b4b" : "#245269";
          ctx.fillRect(x + 75 + j * 86, 190, 70, 62);
          ctx.strokeStyle = "#52798b"; ctx.lineWidth = 2;
          ctx.strokeRect(x + 75 + j * 86, 190, 70, 62);
          ctx.fillStyle = i === 1 ? (j % 2 ? "#f0a248" : "#8b5426") : "#3a7088";
          ctx.fillRect(x + 84 + j * 86, 201, 52, 9);
          ctx.fillStyle = "#a9c3cf";
          ctx.fillRect(x + 84 + j * 86, 218, 35, 5);
        }
      }
      ctx.fillStyle = "#eab85c";
      for (let i = 0; i < 12; i += 1) {
        ctx.fillRect(i * 18, 0, 9, 14);
        ctx.fillRect(logicalWidth - 216 + i * 18, 370, 9, 14);
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.generateMipmaps=false;
      texture.minFilter=THREE.LinearFilter;
      texture.magFilter=THREE.LinearFilter;
      return setCrewTextureColorSpace(THREE, texture);
    }

    let waters = [];
    let smokeParticles = [];
    let waterBubbles = [];
    const flames = [], doorMeshes = [], ventMeshes=[];
    let breach = null;
    let externalHoleMeshes = [];
    const partMeshes = {};
    // The owner's hold kits (hold-kits.js, 30.11.2026: "ставь нормальные текстуры, а не подсветки"): each post and
    // system drawn from its ship's kit. The old box placeholders go when the kit is in.
    const stationProps = [];
    const kitSprites = {};
    let kitName = "";
    let kitGeneration = 0;
    const kitMaps = new Set();
    const stationFallbacks = {};
    const calicoSystems = new Set();
    const systemModels = new Map();   // system id → its deck model in the hold   // systems drawn by their deck model (one object, two angles)
    function clearKitSprites() {
      kitGeneration++;
      Object.keys(kitSprites).forEach(key => {
        const mesh=kitSprites[key];
        if(scene)scene.remove(mesh);
        mesh.geometry.dispose();mesh.material.dispose();delete kitSprites[key];
      });
      kitMaps.forEach(map=>map.dispose());kitMaps.clear();
      stationProps.forEach(m=>{m.visible=true;});
    }
    function kitSprite(THREE, tex, atlas, item, width, maxH) {
      const r = atlas.items[item];
      if (!r) return null;
      let w = width, h = width * r[5] / Math.max(1, r[4]);
      if (h > maxH) { w *= maxH / h; h = maxH; }
      const geometry = new THREE.PlaneGeometry(w, h);
      const uv=geometry.attributes.uv;
      for(let i=0;i<uv.count;i++){
        const coords=window.BCMHoldKits.spriteUV(r,uv.getX(i),uv.getY(i));
        uv.setXY(i,coords[0],coords[1]);
      }
      const mesh = new THREE.Mesh(geometry,
        new THREE.MeshBasicMaterial({ map:tex, transparent: true, alphaTest: 0.04, depthWrite: false }));
      mesh.userData.size = [w, h];
      return mesh;
    }
    /** Dresses the hold in the kit of the ship flown (its category), replacing the box placeholders. */
    function dressHold(THREE) {
      const K = window.BCMHoldKits;
      const D = core();
      if (!K || !scene) return;
      const ship = D && D.shipInfo ? D.shipInfo() : {};
      const name = K.kitFor(ship);
      if (name === kitName) return;
      kitName = name;
      if (plateDressing) plateDressing.set(name);
      clearKitSprites();
      const generation=kitGeneration;
      const current=()=>!closed&&scene&&generation===kitGeneration;
      const loader = new THREE.TextureLoader();
      const textures = {};
      // A copy of a texture made before its image loaded stays empty: the pictures are cut once the atlas is in.
      const texFor = (kit) => textures[kit] || (textures[kit] = new Promise((done) => {
        const url=K.url(kit);
        if(!url){done(null);return;}
        loader.load(url, source=>{
          try{
            const size=K.atlasSize(source.image?.width,source.image?.height);
            if(!current()||!size){done(null);return;}
            const canvas=document.createElement("canvas");
            [canvas.width,canvas.height]=size;
            const ctx=canvas.getContext("2d");
            if(!ctx){done(null);return;}
            ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
            ctx.drawImage(source.image,0,0,...size);
            const map=new THREE.CanvasTexture(canvas);
            if(THREE.SRGBColorSpace!==undefined)map.colorSpace=THREE.SRGBColorSpace;
            else if(THREE.sRGBEncoding!==undefined)map.encoding=THREE.sRGBEncoding;
            // No mipmap bleed between the small packed pictures.
            map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;
            map.name="hold-atlas:"+kit;kitMaps.add(map);done(map);
          }catch(error){done(null);}
          finally{source.dispose();}
        },undefined,()=>{
          try { console.warn("BCM hold kit atlas did not load:", kit, url); } catch (e) {}
          done(null);
        });
      }));
      // Where each post and system stands (on the floor at its place), and the dressing.
      const PLACE = [
        { role: "helm", x: -4.75, w: 1.75 }, { role: "radar", x: -2.9, w: 0.95 }, { role: "pump", x: -1.3, w: 0.6 },
        { role: "gun", x: 0.15, w: 1.05 }, { role: "shields", x: 1.35, w: 0.85 }, { role: "life", x: 2.9, w: 0.8 },
        { role: "engine", x: 4.45, w: 1.2 },
      ];
      const put = (key, kit, item, x, y, w, maxH, z, hang) => texFor(kit).then((tex) => {
        const atlas = K.atlas[kit];
        if (!atlas || !tex || !current()) return;
        const mesh = kitSprite(THREE, tex, atlas, item, w, maxH);
        if (!mesh) return;
        const h = mesh.userData.size[1];
        mesh.position.set(x, hang ? y - h / 2 : y + h / 2, z);
        mesh.name = "hold-kit-" + key;
        if (calicoSystems.has(key)) { mesh.geometry.dispose(); mesh.material.dispose(); return; }
        mesh.renderOrder = 2;
        scene.add(mesh);
        kitSprites[key] = mesh;
        (stationFallbacks[key]||[]).forEach(m=>{m.visible=false;});
      });
      PLACE.forEach((p) => {
        if (calicoSystems.has(p.role)) return;
        if (fromCalico && D && D.part(p.role)) p = { ...p, x: D.part(p.role).x };
        const pick = K.pick(name, p.role);
        if (pick) put(p.role, pick.kit, pick.i, p.x, floor - 0.02, p.w, 1.9, 0.55);
      });
      const crates = K.list(name, "crates");
      if (!sharedCargo&&crates[0] !== undefined) put("crate-0", name, crates[0], 5.7, floor - 0.02, 0.7, 0.9, 0.5);
      if (!sharedCargo&&crates[1] !== undefined) put("crate-1", name, crates[1], -5.88, floor - 0.02, 0.46, 0.6, 0.5);
      if (fromCalico) return;   // owner 17.12: no decoration without a game role in the Calico hold
      K.list(name, "lamps").slice(0, 3).forEach((i, n) => put("lamp-" + n, name, i, [-4.1, 0, 4.1][n], ceil - 0.02, 0.32, 0.5, 0.45, true));
      // The pipes of every room are drawn by roomPipes: whole runs along the ship, not two loose pieces.
      // Each fallback stays visible until its corresponding sprite arrives.
    }
    let airShades = [], paintGases = null, moveParty = null, pipeLife = null, pipeView = null;
    const adviceEl = fromCalico ? document.createElement("div") : null;
    if(adviceEl){adviceEl.dataset.hullAdvice="";adviceEl.setAttribute("role","status");
      adviceEl.style.cssText="position:absolute;z-index:9;left:50%;top:64px;transform:translateX(-50%);max-width:min(620px,88vw);padding:8px 16px;border-radius:12px;background:#0d2230ee;border:1px solid #ffc95c;color:#fff3d6;font:600 16px/1.3 system-ui;text-align:center;pointer-events:none";root.append(adviceEl);}
    if (THREE && view) {
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x07131c);
      const camera = new THREE.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 20);
      camera.position.set(0, 0, 8);
      // Alpha: an opaque second WebGL canvas was drawn again, flipped, at the top right of the flight (owner
      // 30.11.2026: "чёрный квадрат, закрывающий экран … при перелёте с открытым трюмом").
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setClearColor(0x07131c, 1);
      const cabinGL = renderer.getContext();
      const driver = cabinGL.getExtension("WEBGL_debug_renderer_info");
      const softwareCabin = driver && /SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(
        cabinGL.getParameter(driver.UNMASKED_RENDERER_WEBGL)
      );
      let cabinWidth = 0, cabinHeight = 0, viewAt = null, viewAway = false, viewTime = 0;
      resizeCabinView = () => {
        const width = Math.max(1, view.clientWidth || 430);
        const height = Math.max(1, view.clientHeight || 330);
        // Compact inset: scripts/minisim-ui-layer-regression.mjs, scripts/hull-english-copy.test.mjs,
      // scripts/minisim-ui-dialogue.test.mjs and the actual bounds in scripts/hold-repair-probe.mjs.
      // Reserve actual visible HUD bounds, not a permanent 132px of chrome.
        const bounds = view.getBoundingClientRect();
        const header = root.querySelector("[data-hull-header]").getBoundingClientRect();
        const footer = root.querySelector("[data-hull-footer]").getBoundingClientRect();
        const controls = root.querySelector("[data-hull-controls]").getBoundingClientRect();
        const TOP_PX = Math.max(24, header.bottom - bounds.top + 4);
        const small = root.dataset.hullInset === "";
        const BOTTOM_PX = Math.max(small ? 8 : 20, footer.height ? bounds.bottom - footer.top + 4 : 0,
          root.dataset.hullInput === "touch" ? bounds.bottom - controls.top + 4 : 0);
        const Y0 = floor - 0.75, Y1 = 2.7, X = small?3.1:fromCalico?(width<650?2.9:4.4):7.35;   // cabin plus its hull shell (owner 17.12: a ship in section, not a strip)    // physical cabin, not a synthetic gun target lane
        const band = Math.max(60, height - TOP_PX - BOTTOM_PX);
        const upp = Math.max((Y1 - Y0) / band, (2 * X) / width);
        const mid = (Y0 + Y1) / 2;
        camera.top = mid + band * upp / 2 + TOP_PX * upp;
        camera.bottom = camera.top - height * upp;
        const half=width*upp/2;
        updateCabinFocus=()=>{
          // An alarm that was pressed takes the view to its place for a moment, then the view comes back to the player.
          const want=(fromCalico||small)&&half<7.35?Math.max(-7.35+half,Math.min(7.35-half,alarmFocus?alarmFocus.x:players[0].x)):0;
          if(alarmFocus)viewAway=true;
          const now=performance.now(),glide=1-Math.exp(-Math.min(.25,(now-viewTime)/1000)*9);viewTime=now;
          viewAt=viewAway&&viewAt!==null?viewAt+(want-viewAt)*glide:want;
          // The time to look runs from the arrival: a slow computer sees the place as long as a fast one.
          if(alarmFocus&&Math.abs(want-viewAt)>.05)alarmFocus.until=now+3500;
          if(Math.abs(want-viewAt)<.02&&!alarmFocus)viewAway=false;
          const center=viewAt;
          camera.left=center-half;camera.right=center+half;camera.updateProjectionMatrix();
        };
        updateCabinFocus();
        camera.updateProjectionMatrix();
        cabinWidth = width;
        cabinHeight = height;
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        const budget = softwareCabin ? Math.sqrt(832 * 468 / (width * height)) : ratio;
        renderer.setDrawingBufferSize(width, height, Math.min(ratio, budget));
      };
      resizeCabinView();
      if (typeof ResizeObserver === "function") {
        viewResizeObserver = new ResizeObserver(resizeCabinView);
        viewResizeObserver.observe(view);
        for (const selector of ["[data-hull-header]", "[data-hull-footer]", "[data-hull-controls]"])
          viewResizeObserver.observe(root.querySelector(selector));
      }
      view.appendChild(renderer.domElement);
      const cabinLight=new THREE.AmbientLight(0xffffff,0.85);scene.add(cabinLight);root._cabinLight=cabinLight;
      // Key light from the front-left so Crew models and props read as volumes (race, clothes), not flat silhouettes.
      if(fromCalico){const keyLight=new THREE.DirectionalLight(0xfff1dc,.9);keyLight.position.set(-3,5,8);scene.add(keyLight);root._keyLight=keyLight;}
      const hullTexture = makeHullSideTexture(THREE, en);
      const hullMaterial = new THREE.MeshStandardMaterial({ map: hullTexture, color: 0xffffff, metalness: 0.42, roughness: 0.5 });
      const plateMaterials = { floor: hullMaterial.clone(), wall: hullMaterial, trim: hullMaterial.clone() };
      if (window.BCMHoldKits?.createPlateDressing) plateDressing = window.BCMHoldKits.createPlateDressing(THREE, plateMaterials);
      // Solid cabin. The ship is not necessarily beside the Ring, so the hold
      // must not be a window onto it.
      [
        { w: 12.8, h: 1.16, x: 0, y: 1.27 },
        { w: 12.8, h: 1.16, x: 0, y: -1.27 },
        { w: 5.25, h: 1.38, x: -3.775, y: 0 },
        { w: 2.35, h: 1.38, x: 0, y: 0 },
        { w: 5.25, h: 1.38, x: 3.775, y: 0 }
      ].forEach((piece) => {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(piece.w, piece.h, 0.4), plateMaterials[piece.y < -1 ? "floor" : piece.y > 1 ? "trim" : "wall"]);
        panel.position.set(piece.x, piece.y, 0);
        scene.add(panel);
      });

      // The existing cabin is the physical three-compartment projection of
      // Calico. Dress its visible wall and floor bands with the same tiles.
      // No change to physics bounds, stations, breach or collision geometry.
      const sharedDeck=window.BCMCalicoDeckCore;
      if(sharedDeck&&holdScriptURL&&THREE.TextureLoader&&!fromCalico){
        const loader=new THREE.TextureLoader();
        const loadTile=(key,mat,repeatX)=>loader.load(new URL("../textures/deck/"+key+".webp",holdScriptURL).href,tex=>{
          if(closed){tex.dispose();return;}
          tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeatX,1);
          if(THREE.SRGBColorSpace!==undefined)tex.colorSpace=THREE.SRGBColorSpace;
          else if(THREE.sRGBEncoding!==undefined)tex.encoding=THREE.sRGBEncoding;
          mat.map=tex;mat.userData.base.setHex(0xffffff);mat.color.setHex(0xffffff);mat.needsUpdate=true;
        });
        rooms.forEach((r,i)=>{
          const section=holdPlan?.[i];if(!section)return;
          const width=(r.x1-r.x0)/section.rooms.length;
          section.rooms.forEach((room,n)=>{
            const spec=sharedDeck.roomDressing(room),x=r.x0+(n+.5)*width;
            const floorMat=new THREE.MeshBasicMaterial({color:0x35404a}),wallMat=new THREE.MeshBasicMaterial({color:0x27333d});
            for(const m of [floorMat,wallMat])m.userData.base=m.color.clone();   // the lamps of the room shade this colour
            const wall=new THREE.Mesh(new THREE.PlaneGeometry(width,2.24),wallMat);
            wall.position.set(x,-.05,.215);scene.add(wall);
            const strip=new THREE.Mesh(new THREE.PlaneGeometry(width,.55),floorMat);
            strip.position.set(x,floor+.05,.23);scene.add(strip);
            loadTile(spec.wall,wallMat,Math.max(1,Math.round(width)));
            loadTile(spec.floor,floorMat,Math.max(1,Math.round(width)));
            sectionTiles.push({id:section.id,room,x0:x-width/2,x1:x+width/2,...spec,floorMat,wallMat});
          });
        });
      }

      // Owner 17.12: «дизайн вида в трюме не применён» — the hold is the ship in section (art/трюм/hold-ref-cutaway.webp):
      // a hull shell around the compartments, stars behind, each room lit in its own colour under a ceiling lamp,
      // with its name on the ceiling. Decoration only: physics bounds, stations and breaches are unchanged.
      (function dressCutaway(){
        const starGeo=new THREE.BufferGeometry(),pts=[];
        for(let i=0;i<260;i++){const sx=Math.sin(i*12.9898)*43758.5453,sy=Math.sin(i*78.233)*12345.678;pts.push((sx-Math.floor(sx))*26-13,(sy-Math.floor(sy))*12-6,-4);}
        starGeo.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
        const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xcfe6ff,size:.045,transparent:true,opacity:.8}));stars.name="hold-cutaway-stars";scene.add(stars);
        // Hull silhouette: blunt nose on the left, engine block on the right.
        const top=ceil+.75,bot=floor-.55,shape=new THREE.Shape();
        shape.moveTo(-6.75,bot);shape.lineTo(6.6,bot);shape.lineTo(7.05,bot+.45);shape.lineTo(7.05,top-.45);shape.lineTo(6.6,top);
        shape.lineTo(-6.4,top);shape.quadraticCurveTo(-7.55,top-.2,-7.75,(top+bot)/2);shape.quadraticCurveTo(-7.55,bot+.2,-6.75,bot);
        const shellMat=new THREE.MeshStandardMaterial({color:0x8d979e,metalness:.45,roughness:.6});   // the Calico hull colours seen from above
        const shell=new THREE.Mesh(new THREE.ShapeGeometry(shape),shellMat);shell.position.z=-.5;shell.name="hold-cutaway-hull";scene.add(shell);
        // Red stern band, as on the deck view's hull.
        const band=new THREE.Mesh(new THREE.PlaneGeometry(1.15,top-bot),new THREE.MeshStandardMaterial({color:0x8b3437,roughness:.7}));band.position.set(6.3,(top+bot)/2,-.48);scene.add(band);
        for(const y of [bot+.09,top-.09]){const seam=new THREE.Mesh(new THREE.PlaneGeometry(13.6,.05),new THREE.MeshBasicMaterial({color:0x5b666e}));seam.position.set(-.3,y,-.47);scene.add(seam);}
        const rim=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(shape.getPoints(48)),new THREE.LineBasicMaterial({color:0x0b1218}));rim.position.z=-.45;scene.add(rim);
        // Inner frame between hull and rooms: the dark band of the cut.
        const frame=new THREE.Mesh(new THREE.PlaneGeometry(12.95,ceil-floor+.5),new THREE.MeshBasicMaterial({color:0x10171d}));frame.position.set(0,(ceil+floor)/2,-.42);scene.add(frame);
        for(const y of [bot+.18,top-.18])for(const x of [-5.6,-3.2,-.8,1.6,4,6.2]){
          const rivet=new THREE.Mesh(new THREE.CircleGeometry(.05,8),new THREE.MeshBasicMaterial({color:0x3b4954}));rivet.position.set(x,y,-.4);scene.add(rivet);
        }
        // Engines at the stern.
        for(const y of [floor+.75,ceil-.95]){
          const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.34,.46,.62,14),new THREE.MeshStandardMaterial({color:0x3a444c,metalness:.7,roughness:.4}));
          nozzle.rotation.z=-Math.PI/2;nozzle.position.set(7.35,y,-.45);scene.add(nozzle);
          const glow=new THREE.Mesh(new THREE.CircleGeometry(.3,16),new THREE.MeshBasicMaterial({color:0x66d9ff,transparent:true,opacity:.85}));
          glow.rotation.y=Math.PI/2;glow.position.set(7.67,y,-.45);scene.add(glow);
        }
      })();

      // The rooms of the side we stand on, at their real places along the hull (deck y → side x), each in its own
      // tiles and light; corridor stretches carry a hatch to the other side.
      const sideGroup=new THREE.Group();sideGroup.name="hold-side";scene.add(sideGroup);
      const tileCache=new Map();
      const tile=(key,repeatX)=>{
        const mat=new THREE.MeshBasicMaterial({color:0x2b3640});
        mat.userData.base=new THREE.Color(0x2b3640);   // the lamps of the room shade this colour every frame
        if(holdScriptURL&&THREE.TextureLoader){
          if(!tileCache.has(key))tileCache.set(key,new Promise(done=>new THREE.TextureLoader().load(new URL("../textures/deck/"+key+".webp",holdScriptURL).href,done,undefined,()=>done(null))));
          tileCache.get(key).then(src=>{if(!src||closed)return;const tex=src.clone();tex.needsUpdate=true;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeatX,1);
            if(THREE.SRGBColorSpace!==undefined)tex.colorSpace=THREE.SRGBColorSpace;else if(THREE.sRGBEncoding!==undefined)tex.encoding=THREE.sRGBEncoding;
            mat.map=tex;mat.userData.base.setHex(0xffffff);mat.color.setHex(0xffffff);mat.needsUpdate=true;});
        }
        return mat;
      };
      const tint={bridge:0x7fc8ff,medbay:0x8ff0e0,turret:0xffb45a,workshop:0xff9a50,cargo:0xffd28a,power:0xff6a3a,corridor:0x9fb3c2,quarters:0xffb8c8,hydroponics:0x9cff9a,pantry:0xffe0b0};
      // Light of a room (hold-ref-cutaway.webp): a cone from the ceiling lamp with a pool on the floor, and dark corners.
      const lightMap=paint=>{
        const c=document.createElement("canvas");c.width=128;c.height=128;const g=c.getContext("2d");if(g)paint(g);
        const map=new THREE.CanvasTexture(c);map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;return map;
      };
      const coneMap=lightMap(g=>{
        for(const [x,y,r,a] of [[64,6,118,.75],[64,2,46,.6]]){
          const f=g.createRadialGradient(x,y,2,x,y,r);f.addColorStop(0,"rgba(255,255,255,"+a+")");f.addColorStop(.45,"rgba(255,255,255,"+a*.42+")");f.addColorStop(1,"rgba(255,255,255,0)");
          g.fillStyle=f;g.fillRect(0,0,128,128);
        }
        g.save();g.translate(64,116);g.scale(1,.2);
        const pool=g.createRadialGradient(0,0,2,0,0,58);pool.addColorStop(0,"rgba(255,255,255,.55)");pool.addColorStop(1,"rgba(255,255,255,0)");
        g.fillStyle=pool;g.fillRect(-64,-60,128,120);g.restore();
      });
      const cornerMap=lightMap(g=>{
        const f=g.createRadialGradient(64,58,30,64,58,92);f.addColorStop(0,"rgba(3,7,11,0)");f.addColorStop(1,"rgba(3,7,11,.82)");
        g.fillStyle=f;g.fillRect(0,0,128,128);
      });
      // Pipes along the cut (hold-ref-cutaway.webp): two mains under the ceiling run through every room, and each room takes
      // its own drops from them, down its walls. One flat mesh a room; the picture across a pipe makes it round.
      const pipeMap=lightMap(g=>{
        const f=g.createLinearGradient(0,0,0,128);
        for(const [at,v] of [[0,40],[.16,120],[.34,255],[.5,185],[.8,85],[1,28]])f.addColorStop(at,"rgb("+v+","+v+","+v+")");
        g.fillStyle=f;g.fillRect(0,0,128,128);
      });
      const PIPES={bridge:[[.12,.035,0x5f9fc4]],medbay:[[.14,.05,0x5fb3a8],[.3,.03,0xc4d4d8]],turret:[[.14,.05,0xb98a3e]],
        workshop:[[.14,.06,0xb5703c],[.32,.04,0x7f8d96]],power:[[.16,.085,0xa84632],[.38,.055,0xb5703c]],cargo:[[.12,.045,0x7f8d96]],corridor:[],
        quarters:[[.12,.035,0xa08a78]],hydroponics:[[.14,.05,0x4f9f6a],[.3,.03,0x6fb4c8]],pantry:[[.12,.04,0x9a8a6a]]};
      const roomPipes=(room,x0,x1)=>{
        const pos=[],uv=[],col=[],c=new THREE.Color();let layer=0;   // crossing pipes lie one before another, or they flicker
        const strip=(pts,r,color,flip=false)=>{   // flip: the pipe runs right to left, its light side stays on top
          c.setHex(color);
          const rail=pts.map((p,i)=>{
            const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy)||1;
            return [p[0]-dy/n*r,p[1]+dx/n*r,p[0]+dy/n*r,p[1]-dx/n*r];
          });
          for(let i=1;i<rail.length;i++){
            const a=rail[i-1],b=rail[i];
            for(const [x,y,v] of [[a[0],a[1],1],[a[2],a[3],0],[b[2],b[3],0],[a[0],a[1],1],[b[2],b[3],0],[b[0],b[1],1]]){pos.push(x,y,layer);uv.push(.5,flip?1-v:v);col.push(c.r,c.g,c.b);}
          }
        };
        const upper=ceil-.34,lower=ceil-.49,joint=(x,y,r,color,across)=>strip(across?[[x-.035,y],[x+.035,y]]:[[x,y+.035],[x,y-.035]],r*1.5,color);
        strip([[x0,upper],[x1,upper]],.055,0x7f8d96);strip([[x0,lower],[x1,lower]],.035,room==="power"?0xa84632:0x8f6a45);
        layer=.003;
        const runs=Math.max(1,Math.round((x1-x0)/1.1));
        for(let i=0;i<runs;i++){const x=x0+(x1-x0)*(i+.5)/runs;joint(x,upper,.055,0x4c5962,true);joint(x,lower,.035,0x4c5962,true);}
        // A drop leaves the main through a bend and goes down behind the furniture to the floor, on both walls of the room.
        for(const [inset,r,color] of PIPES[room]||[])for(const [wall,way] of [[x0,1],[x1,-1]]){
          const x=wall+way*inset,bend=r*2.2;layer=inset<.2?.005:.007;const pts=[[x+way*(bend+.22),lower]];
          for(let i=0;i<=5;i++){const a=i/5*Math.PI/2;pts.push([x+way*bend*(1-Math.sin(a)),lower-bend*(1-Math.cos(a))]);}
          pts.push([x,floor+.3]);strip(pts,r,color,way>0);layer=.01;
          joint(x+way*(bend+.2),lower,r,0x4c5962,true);
          for(const y of [ceil-1.25,floor+.75,floor+.34])joint(x,y,r,0x4c5962,false);
        }
        const geo=new THREE.BufferGeometry();
        geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
        const mat=new THREE.MeshBasicMaterial({map:pipeMap,vertexColors:true,side:THREE.DoubleSide});mat.userData.base=new THREE.Color(0xffffff);
        const mesh=new THREE.Mesh(geo,mat);mesh.position.z=.245;mesh.name="hold-pipes:"+room;return mesh;
      };
      // What a room is for (hold-ref-cutaway.webp): dark recessed cabinets on its back wall, above the heads of the Crew, with
      // things from the owner's deck kit on the shelves. [width, shelves from the top down], in their order along the wall.
      const FITTINGS={bridge:[[1.24,[["console"]]]],
        medbay:[[.86,[["jar","jar","jar"],["ration","jar","ration"]]],[.72,[["supply-pack","supply-pack"]]],[.5,[["crt"]]]],
        turret:[[.8,[["rifle"],["rifle"],["rifle"]]],[.8,[["rifle"],["rifle"],["rifle"]]],[.56,[["supply-pack","supply-pack"]]]],
        power:[[.62,[["crystal","crystal"]]],[.72,[["gauge","gauge"],["gauge","gauge"]]]],
        workshop:[[.62,[["crt"]]],[.72,[["gauge","gauge"],["supply-pack","ration","supply-pack"]]]],
        cargo:[[.66,[["ration","supply-pack","ration"],["supply-pack","ration","supply-pack"]]]],
        quarters:[[.5,[["crt"]]],[.6,[["jar","ration"],["supply-pack","jar"]]]],
        hydroponics:[[.72,[["jar","jar","jar"],["jar","jar","jar"]]],[.5,[["gauge","gauge"]]]],
        pantry:[[.66,[["ration","ration","ration"],["jar","ration","jar"]]],[.6,[["jar","jar"],["ration","ration"]]]]};
      const FITTING_ASPECT={console:2,crt:261/301,jar:236/265,ration:226/316,"supply-pack":216/316,rifle:376/168,gauge:261/256,crystal:171/311};
      const FITTING_LOW={console:.5};   // of the console picture only the screens hang here, the chair below is cut off
      // The ladders and the sliding bulkheads stand before the wall: a cabinet takes only the wall between them. Of all the ways to
      // share the free stretches the most cabinets win, then the largest, then the widest gaps. In a room with no such
      // stretch (a ladder in the middle of a narrow one) the ladder stands before the cabinet.
      const fittingPlaces=(room,x0,x1)=>{
        const list=(FITTINGS[room]||[]).map(([w,shelves])=>({w,shelves})),share=blocks=>{
          const free=[];let from=x0+.03;
          for(const [x,half] of blocks){if(x+half<=from||x-half>=x1-.03)continue;if(x-half>from)free.push([from,x-half]);from=x+half;}
          if(from<x1-.03)free.push([from,x1-.03]);
          let best=null;
          const go=(i,rows)=>{
            if(i<list.length){for(let z=0;z<=free.length;z++)go(i+1,z<free.length?rows.map((r,n)=>n===z?[...r,list[i]]:r):rows);return;}
            let count=0,used=0,gap=9;
            const gaps=rows.map((r,z)=>{const g=(free[z][1]-free[z][0]-r.reduce((n,f)=>n+f.w+.1,0))/(r.length+1);if(r.length){count+=r.length;used+=r.reduce((n,f)=>n+f.w,0);gap=Math.min(gap,g);}return g;});
            if(count&&gap>=0&&(!best||(count-best.count||(Math.abs(used-best.used)>1e-6?used-best.used:gap-best.gap))>0))best={count,used,gap,rows,gaps};
          };
          go(0,free.map(()=>[]));
          return best&&best.rows.flatMap((r,z)=>{let at=free[z][0];return r.map(f=>{const x=at+best.gaps[z]+.05+f.w/2;at=x+f.w/2+.05;return {...f,x};});});
        };
        return share([...CLIMB_RAILS.map(x=>[x,.21]),...BULKHEAD_X.map(x=>[x,.19])].sort((a,b)=>a[0]-b[0]))||share([])||[];
      };
      const roomFittings=(room,x0,x1)=>{
        const out=[],quads=new Map(),HIGH=.78,MID=.42;
        const quad=(key,x,y,w,h,layer,color=0xffffff)=>{
          if(!quads.has(key))quads.set(key,{pos:[],uv:[],col:[]});
          const q=quads.get(key),c=new THREE.Color(color),low=FITTING_LOW[key]||0;
          for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){q.pos.push(x+(u-.5)*w,y+(v-.5)*h,layer);q.uv.push(u,low+v*(1-low));q.col.push(c.r,c.g,c.b);}
        };
        for(const {x,w,shelves} of fittingPlaces(room,x0,x1)){
          const rowH=HIGH/shelves.length;
          quad("",x,MID,w+.1,HIGH+.1,0,0x46525b);quad("",x,MID+.045,w+.04,HIGH+.01,.0002,0x5d6b75);quad("",x,MID,w,HIGH,.0004,0x05080b);
          shelves.forEach((row,r)=>{
            const base=MID+HIGH/2-(r+1)*rowH,cell=w/row.length;
            row.forEach((key,i)=>{
              const h=Math.min(rowH-.05,cell*.94/FITTING_ASPECT[key]);
              quad(key,x-w/2+cell*(i+.5),base+.025+h/2,h*FITTING_ASPECT[key],h,.0006);
            });
            quad("",x,base+.0125,w,.025,.0008,0x6b7780);
          });
        }
        for(const [key,q] of quads){
          const geo=new THREE.BufferGeometry();
          geo.setAttribute("position",new THREE.Float32BufferAttribute(q.pos,3));geo.setAttribute("uv",new THREE.Float32BufferAttribute(q.uv,2));
          let mat;
          if(key)mat=tile("prop-"+key,1);
          else{geo.setAttribute("color",new THREE.Float32BufferAttribute(q.col,3));mat=new THREE.MeshBasicMaterial({vertexColors:true});mat.userData.base=new THREE.Color(0xffffff);}
          const mesh=new THREE.Mesh(geo,mat);mesh.position.z=.2562;mesh.name="hold-fitting:"+room+":"+(key||"cabinet");out.push(mesh);
        }
        return out;
      };
      const roomLights=[],WHITE=new THREE.Color(0xffffff),EMERGENCY=new THREE.Color(0xff2a1c),FIRELIGHT=new THREE.Color(0xff7a2a);
      // Lamp with its cone, dark corners, pipes and edges of one room: the same in the Calico cut and in the hold of any other ship.
      const lightRoom=(group,room,x0,x1,wall,strip,fittings)=>{
        const w=x1-x0,x=(x0+x1)/2;
        const pool=new THREE.Mesh(new THREE.PlaneGeometry(w*.98,ceil-floor-.1),new THREE.MeshBasicMaterial({color:tint[room]||tint.corridor,transparent:true,map:coneMap,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
        pool.position.set(x,(ceil+floor)/2,.262);pool.name="hold-room-light:"+room;group.add(pool);
        const corners=new THREE.Mesh(new THREE.PlaneGeometry(w,ceil-floor),new THREE.MeshBasicMaterial({map:cornerMap,transparent:true,depthWrite:false}));
        corners.position.set(x,(ceil+floor)/2,.258);group.add(corners);
        const lampW=Math.min(1.1,w*.45),holder=new THREE.Mesh(new THREE.PlaneGeometry(lampW+.12,.13),new THREE.MeshBasicMaterial({color:0x10171d}));
        holder.position.set(x,ceil-.1,.27);group.add(holder);
        const bulb=new THREE.Mesh(new THREE.PlaneGeometry(lampW,.055),new THREE.MeshBasicMaterial({color:0xffffff}));
        bulb.position.set(x,ceil-.13,.275);bulb.name="hold-lamp:"+room;group.add(bulb);
        const pipes=roomPipes(room,x0,x1);group.add(pipes);
        roomLights.push({x,pipes:pipes.material,fittings,wall,strip,pool:pool.material,bulb:bulb.material,tint:new THREE.Color(tint[room]||tint.corridor),gain:room==="corridor"?.22:.42});
        // Room edges: a dark frame, so rooms read as rooms and the corridor as a passage between them.
        for(const ex of [x0,x1]){const post=new THREE.Mesh(new THREE.PlaneGeometry(.06,2.3),new THREE.MeshBasicMaterial({color:0x0c1319}));post.position.set(ex,-.05,.24);group.add(post);}
      };
      function dressSide(){
        const D=window.BCMCalicoDeckCore,side=holdSide();if(!D||!side)return;
        for(const o of [...sideGroup.children]){sideGroup.remove(o);o.geometry?.dispose();o.material?.map?.dispose?.();o.material?.dispose?.();}
        roomLights.length=0;
        for(const seg of D.HOLD_SIDES[side]){
          const x0=D.holdY(seg.y0),x1=D.holdY(seg.y1),w=x1-x0,x=(x0+x1)/2,spec=D.roomDressing(seg.room);
          const wall=new THREE.Mesh(new THREE.PlaneGeometry(w,2.24),tile(spec.wall,Math.max(1,Math.round(w))));wall.position.set(x,-.05,.215);sideGroup.add(wall);
          const strip=new THREE.Mesh(new THREE.PlaneGeometry(w,.55),tile(spec.floor,Math.max(1,Math.round(w))));strip.position.set(x,floor+.05,.23);sideGroup.add(strip);
          const fittings=roomFittings(seg.room,x0,x1);for(const m of fittings)sideGroup.add(m);
          lightRoom(sideGroup,seg.room,x0,x1,wall.material,strip.material,fittings.map(m=>m.material));
        }
        // Hatches to the other side: a round door with a lit rim in each corridor stretch.
        for(const hx of SIDE_HATCH_X){
          const frame=new THREE.Mesh(new THREE.CircleGeometry(.42,28),new THREE.MeshBasicMaterial({color:0x1a242c}));frame.position.set(hx,floor+.72,.25);sideGroup.add(frame);
          const rim=new THREE.Mesh(new THREE.RingGeometry(.38,.44,28),new THREE.MeshBasicMaterial({color:side==="port"?0x6fd6ff:0xffc76a}));rim.position.set(hx,floor+.72,.255);rim.name="hold-hatch";sideGroup.add(rim);
          const wheel=new THREE.Mesh(new THREE.TorusGeometry(.16,.03,6,18),new THREE.MeshBasicMaterial({color:0x8ea3b1}));wheel.position.set(hx,floor+.72,.26);sideGroup.add(wheel);
        }
      }
      // Owner 24.12: "корабль должен тухнуть". The tiles are unlit pictures, so the lamps shade them here.
      const paintRoomLights=now=>{
        const D=core();
        // The lamps from the ship's own kit hang in the middle of each compartment and go out with the rest.
        if(!fromCalico)[-4.1,0,4.1].forEach((x,n)=>kitSprites["lamp-"+n]?.material.color.setScalar(.2+.8*(D?.lampState?.(roomAt(x),now*.001).main??1)));
        for(const l of roomLights){
          const s=D?.lampState?.(roomAt(l.x),now*.001)||{main:1,emergency:0,fire:0},glow=Math.max(s.main,s.emergency*.45);
          const shade=Math.min(1,.14+.82*s.main+.08*s.emergency+.3*s.fire);
          for(const m of [l.wall,l.strip,l.pipes,...l.fittings])m.color.copy(m.userData.base).multiplyScalar(shade);
          l.pool.color.copy(s.main>0?l.tint:EMERGENCY).lerp(FIRELIGHT,s.fire*.8);
          l.pool.opacity=l.gain*Math.min(1.4,glow+s.fire*.7);
          if(s.main>0)l.bulb.color.copy(l.tint).lerp(WHITE,.55).multiplyScalar(.25+.75*s.main);
          else l.bulb.color.copy(EMERGENCY).multiplyScalar(.35+.65*s.emergency);
        }
      };
      if(fromCalico){dressSide();root._dressSide=dressSide;}
      else for(const t of sectionTiles){
        const fittings=roomFittings(t.room,t.x0,t.x1);for(const m of fittings)scene.add(m);
        lightRoom(scene,t.room,t.x0,t.x1,t.wallMat,t.floorMat,fittings.map(m=>m.material));
      }
      if(roomLights.length)root._paintRoomLights=paintRoomLights;

      // One ship, two angles (owner 17.12): what stands on the Calico deck stands here too, at the same
      // place along the hull — room furniture, builds (blueprints as blue ghosts) and the other Crew in
      // their own race models. Models are in metres; the side view draws a 1.78 m human 1.42 high.
      // IDEA-157 (owner 26.12): in the other ships' holds the Crew that is not played lives too, not only on the Calico.
      const meshBase=(()=>{try{return new URL("../../",new URL(window.BCMMiniSimConfig.gltfLoaderUrl,window.location.href)).href;}catch{return null;}})();
      const lifeRoster=()=>{
        const ship=core()?.shipInfo?.().id,list=voyageCore?.rosterFor?.(ship)||[],played=players.map((p,i)=>p.crew?voyageCore?.crewSeatId?.(ship,p.crew.shipSeat,p.crew.shipDuty):list[i]?.id);
        // Owner 26.12.2026: the people here are the chosen Crew NFTs, cut out; a GLB is another thing and stands in only without a picture.
        // A seat left empty before the flight stays empty; with no choice at all the default Crew takes the seats (see crewReady).
        const chosen=window.BCMMiniCrewSelection?.shipId===ship&&Array.isArray(window.BCMMiniCrewSelection.players)?window.BCMMiniCrewSelection.players:null;
        const host=window.BCMCalicoVoyageHost;host?.setHoldPlayers?.(played);
        return (host?.holdCrew?.(ship,chosen,played)||[]).map(m=>({id:m.id,seat:m.seat,profile:m.person?.image?m.person:null,
            name:m.person?.name||"",side:null,x:m.x,height:1.78,url:meshBase+"assets/mesh/characters 3d/human/hahnemann_prototype_jointed.glb"}));
      };
      const crewReady=()=>{
        const nobody=fromCalico?[]:(world.crew||[]).filter(c=>!c.profile&&!c.name);
        if(!nobody.length||!window.BCMCrewCore?.defaultCrew)return Promise.resolve();
        return window.BCMCrewCore.defaultCrew().then(rows=>{for(const c of nobody)if(rows[c.seat]?.image){c.profile=rows[c.seat];c.name=rows[c.seat].name;}});
      };
      // In a friend's hold the Crew comes with the first picture of the owner's day.
      const world=friendHost?{props:[],sites:[],crew:[]}:fromCalico?entry.world:meshBase&&window.BCMHoldLife?{props:[],sites:[],crew:lifeRoster()}:null;
      const dressWorld=()=>{
        const gl=new THREE.GLTFLoader(),cache=new Map(),scale=1.42/1.78;
        const model=url=>{if(!cache.has(url))cache.set(url,gl.loadAsync(url).then(g=>g.scene));return cache.get(url);};
        const sideObjects=[];
        // The rest of the Crew is alive here: the damage-control party runs along the cut and works at the part.
        const crewViews=new Map();
        const modelCrewView=(g,c)=>{
          const joints=[];
          for(const side of ["L","R"])for(const kind of ["thigh","shin","upper_arm","forearm"]){const node=g.getObjectByName(kind+"_"+side);if(node)joints.push({node,kind,s:side==="L"?1:-1,rest:node.rotation.x});}
          let phase=0;
          return {g,home:c.x,side:c.side||null,pose:(state,dt)=>{
            phase+=dt*(state.moving?11:7);
            g.rotation.y=state.moving||state.action?state.facing*Math.PI/2:0;
            for(const j of joints)j.node.rotation.x=j.rest+(state.moving?(j.kind==="thigh"?j.s*.6*Math.sin(phase):j.kind==="shin"?.35+.35*Math.sin(phase*1+j.s):j.kind==="upper_arm"?-j.s*.5*Math.sin(phase):0):
              state.action&&(j.kind==="upper_arm"||j.kind==="forearm")?-.8+.3*Math.sin(phase+j.s):0);
          }};
        };
        // IDEA-157: who is free lives here, by the rules of hold-life.js. The pilot stays at the helm, the unconscious lie where they are.
        const lifeKey="bcm-hold-life-1:"+(core()?.shipInfo?.().id||""),friendDay=friendHost&&window.BCMNetHold.life(),placeName=friendDay?friendDay.life.place:fromCalico?"calico":"plain",lifePlaces=window.BCMHoldLife?.PLACES[placeName];
        const alive=c=>!/^pilot/.test(c.id)&&!c.restingBunk&&!core()?.crewSurvival?.(c.id)?.incapacitated;
        // The pictures of this hold carry their own light; the figures and the garden need a lamp, as on the Calico.
        if(!fromCalico){const lamp=new THREE.DirectionalLight(0xfff1dc,1.1);lamp.position.set(-3,5,8);scene.add(lamp);}
        let life=null,lifeView=null,lifeSaved=0;
        if(window.BCMHoldLife&&meshBase&&(world.crew||[]).some(alive)){
          let saved=null;try{saved=JSON.parse(localStorage.getItem(lifeKey));}catch{}
          const rules=friendDay?o=>window.BCMHoldLife.mirror(friendDay.life,o):window.BCMHoldLife.create;
          life=rules({crew:world.crew.filter(alive).map(c=>({id:c.id,x:c.x,profile:c.profile})),stations:{...lifePlaces,...window.BCMHoldLife.dutyPlaces?.(id=>core()?.part?.(id)?.x)},saved,hooks:{
            onDuty:(kind,id,place)=>{if(friendDay)return;core()?.tend?.(place);if(place==="gun")ammo=maxAmmo;},
            power:()=>{const D=core();return D?.equipmentPower?D.equipmentPower("life")>0:true;},
            busy:id=>{const w=core()?.partyState?.().find(q=>q.id===id);if(!w?.part)return null;
              // What the emergency is, where it burns or leaks, and how high over the floor: the tool and the pose follow from it.
              const at=core().part?.(w.part),i=+w.part.split(":")[1],r=!at&&core().ship?.().rooms[i];
              return {x:w.x,kind:w.doing,facing:w.facing,plate:at?.kind==="plate",at:at?at.x:r?(r.x0+r.x1)/2+(w.doing==="pump"?.5:0):w.x,y:at?at.y-floor:0};},
            reach:(from,to)=>{const D=core();return !D?.constrainCrewX||Math.abs(D.constrainCrewX(from,to)-to)<.05;},
            // IDEA-160, D4: a medic treats the played Crew and the others alike. The unconscious are for the rescue, not for this.
            patients:()=>{const D=core();return [...players.map((p,i)=>({id:"player:"+i,x:p.x,health:p.recovering?0:p.survival?.read()?.health??100})),
              ...life.people().map(p=>({id:p.id,x:p.x,health:D?.crewSurvival?.(p.id)?.health??100}))];},
            heal:(id,points)=>{const D=core(),n=/^player:(\d+)$/.exec(id),p=n&&players[+n[1]];if(!(p?p.survival?.treat?.(points):D?.treatCrew?.(id,points))||!p)return;
              const v=p.survival.read();notifyStatus(say("Медик подлечил тебя · здоровье ","The medic treated you · health ")+Math.round(v.health)+"%",2500);},
            safe:x=>{const r=core()?.ship?.().rooms[roomAt(x)];return !r||r.air>.3&&r.fire<.05&&r.water<.35&&r.smoke<.5;}}});
          const who=id=>world.crew.find(c=>c.id===id);
          lifeView=window.BCMHoldLife.mount({THREE,scene,floor,places:lifePlaces,life,english:en,load:file=>model(meshBase+file),
            name:id=>who(id)?.profile?.name||"",face:id=>crewViews.get(id)?.canvas||null,
            // What the ventilation of the ship core does now: life support feeds every open vent, a hole lets the air of its room out.
            air:()=>{const D=core(),ship=D?.ship?.();if(!ship?.rooms||!D.part)return null;
              return {x:D.part("life")?.x??2.9,power:D.equipmentPower?.("life")||0,
                rooms:ship.rooms.map((r,i)=>({x:VENT_X[i],y:-.55,open:r.ventOpen!==false,stale:r.co2>.001})),
                leaks:ship.parts.filter(p=>p.kind==="plate"&&(D.breachFlow?.(p.id)||0)>.02).map(p=>({x:p.x,y:p.y,fromX:VENT_X[p.room],fromY:-.55}))};}});
          pipeLife=life;pipeView=lifeView;pipeButton.hidden=false;
          if(friendDay)window.BCMHullDive.friendLife=()=>({live:life.live()});
          else window.BCMHullDive.lifePicture=()=>({ship:core()?.homeInfo?.().id,live:true,life:window.BCMHoldLife.picture(life,placeName,id=>{const c=who(id)?.profile;return {card:cardOf(c),species:c?.species,name:c?.name};})});
          window.BCMHullDive.life=()=>({people:life.people(),works:life.people().map(p=>{const v=crewViews.get(p.id);return {id:p.id,doing:p.doing,x:v?.g.position.x,tall:v?.tall,sit:v?.work?.sit||0,tool:v?.work?.tool||null,hand:v?.hand||null};}),garden:life.garden(),water:life.water(),meals:life.meals(),raw:life.raw(),alerts:life.alerts(),alarms:alarmRows.map(r=>({...r})),toilet:life.toilet(),pipes:life.pipes(),layer:lifeView.layer(),portions:lifeView.portions(),figures:crewViews.size});
        }
        moveParty=(dt)=>{
          const D=core(),working=new Map((D?.partyState?.()||[]).map(w=>[w.id,w])),living=new Map();
          if(life){
            if(friendDay){const day=window.BCMNetHold.life();life.see(day?.life,day?.live);}
            life.hull((D?.ship?.().parts||[]).filter(q=>q.kind==="plate"));life.step(dt*(window.BCM_LIFE_SPEED||1));for(const p of life.people())living.set(p.id,p);
            lifeView.step(dt,id=>{const v=crewViews.get(id);return v?{x:v.g.position.x,top:v.tall?v.tall*(1-.2*(v.work?.sit||0))+(v.work?.raise||0):0,facing:v.facing,hand:v.hand,work:v.work}:null;});lifeSaved+=dt;
            if(lifeSaved>5&&!friendDay){lifeSaved=0;try{localStorage.setItem(lifeKey,JSON.stringify(life.snapshot()));}catch{}}
          }
          for(const [id,v] of crewViews){
            const p=living.get(id);
            if(p){
              // Shown a little behind the rules, never in a jump: the alarm may call from another place.
              // Step 5: at the work they stand beside it, sit, and hold the tool of it.
              const want=v.tall?window.BCMHoldLife.pose(p,performance.now()/1000,v.tall):null,dx=p.x+(want?.dx||0)-v.g.position.x,step=Math.sign(dx)*Math.min(Math.abs(dx),4*dt*(window.BCM_LIFE_SPEED||1)),moving=p.moving||Math.abs(dx)>.03;
              v.g.position.x+=step;v.g.visible=!lifeView.hidden(p);
              v.work=window.BCMHoldLife.ease(v.work,moving?null:want,dt);v.facing=moving?Math.sign(dx)||p.facing:want?.facing||p.facing;
              v.hand=v.pose({facing:v.facing,moving,speed:moving?1.5:0,grounded:true,vy:0,work:v.work,action:!v.work&&!moving&&["plant","water","harvest","clean","mend","unclog","cook","heal","food","alarm",...Object.keys(window.BCMHoldLife.DUTIES)].includes(p.doing)?"repair":""},dt);
              continue;
            }
            v.work=v.hand=null;
            const w=working.get(id),busy=!!w?.part,goal=busy?w.x:v.home,dx=goal-v.g.position.x,step=Math.sign(dx)*Math.min(Math.abs(dx),(busy?4:1.6)*dt);
            const moving=Math.abs(dx)>.03;
            if(!busy&&!moving&&!v.live)continue;
            v.g.position.x+=step;v.live=busy||moving;
            v.g.visible=v.live||!v.side||v.side===holdSide();
            v.pose({facing:Math.sign(dx)||w?.facing||1,moving,speed:moving?2.2:0,grounded:true,vy:0,action:busy&&!moving?"repair":""},dt);
          }
        };
        const place=(url,x,z,name,{height=null,ghost=false,fraction=0,lit=false,side=null}={})=>model(url).then(src=>{if(closed)return;
          if(closed)return;
          const body=src.clone(true),box=new THREE.Box3().setFromObject(body),size=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3());
          body.position.set(-mid.x,-box.min.y,-mid.z);
          if(lit)window.BCMCrewCore?.paintCrewModel?.(body,false,.75);
          const g=new THREE.Group();g.add(body);g.name=name;
          g.scale.setScalar(height?height/Math.max(.001,size.y):scale);
          g.position.set(Math.max(-6.2,Math.min(6.2,x)),floor,z);
          // The hold is lit for its own cabin; Crew models get a self-light so race and clothes read, not a black silhouette.
          if(lit)g.traverse(o=>{if(o.isMesh&&o.material&&!o.geometry.attributes.color){o.material=o.material.clone();if(o.material.emissive){o.material.emissive.copy(o.material.color||new THREE.Color(0xffffff)).multiplyScalar(.3);if(o.material.map)o.material.emissiveMap=o.material.map;}}});
          if(ghost){
            // Both halves share one transform and switch sides together.
            const partial=fraction>0&&fraction<=1;
            const cut=floor+size.y*g.scale.y*fraction;
            const upper=new THREE.Plane(new THREE.Vector3(0,1,0),-cut);
            if(partial){
              renderer.localClippingEnabled=true;
              const built=body.clone(true),lower=new THREE.Plane(new THREE.Vector3(0,-1,0),cut);
              built.traverse(o=>{
                if(!o.isMesh)return;
                o.material=o.material.clone();
                o.material.clippingPlanes=[lower];
              });
              g.add(built);
            }
            body.traverse(o=>{
              if(!o.isMesh)return;
              o.material=o.material.clone();
              o.material.transparent=true;o.material.opacity=.38;o.material.depthWrite=false;
              o.material.color?.setHex(0x58bbd2);
              if(partial)o.material.clippingPlanes=[upper];
            });
          }
          g.userData.side=side;g.visible=!side||side===holdSide();sideObjects.push(g);
          scene.add(g);return g;
        }).catch(()=>{});
        const partX=id=>core()?.ship?.().parts?.find(q=>q.id===id)?.x;
        for(const p of world.props||[]){
          const sx=p.system?partX(p.system):null;
          place(p.url,Number.isFinite(sx)?sx:p.x,.45,"hold-prop:"+p.kind,{side:p.side||null}).then(g=>{
            if(!p.system||!g)return;
            g.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();o.userData.baseEmissive=o.material.emissive?.clone();}});
            systemModels.set(p.system,g);
            calicoSystems.add(p.system);
            (stationFallbacks[p.system]||[]).forEach(m=>{m.visible=false;});
            if(kitSprites[p.system])kitSprites[p.system].visible=false;
          });
        }
        for(const s of world.sites||[])place(s.url,s.x,.55,"hold-build:"+s.type,{ghost:s.status!=="built",fraction:s.fraction,side:s.side||null});
        for(const c of world.crew||[]){
          const bunk=c.restingBunk&&(world.sites||[]).find(s=>s.id===c.restingBunk&&s.type==="bunk"&&s.status==="built");
          if(!bunk&&c.profile){
            // The selected NFT itself, cut out as in Tower; the race model only when its picture cannot be cut.
            const holder=new THREE.Group();holder.name="hold-crew:"+c.id;holder.position.set(c.x,0,.75);
            holder.userData.side=c.side||null;holder.visible=!c.side||c.side===holdSide();sideObjects.push(holder);scene.add(holder);
            makeCrewTexture(THREE,c.profile).then(texture=>{
              if(closed||!scene)return;
              const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,alphaTest:.035,depthTest:false,depthWrite:false}));
              sprite.renderOrder=16;holder.add(sprite);
              const legs=window.BCMCrewCore.createCrewLegs(THREE,holder,17);
              for(const limb of legs||[])limb.material.depthTest=false;
              window.BCMCrewCore.applyCrewFigure(THREE,sprite,legs,{crew:c.profile,facing:1,moving:false,grounded:true,speed:0,vy:0},0,
                {texture,height:1.42,feetY:floor+.08,place:(along,y)=>({x:along,y,z:0})});
              holder.userData.cutout=true;crewViews.set(c.id,{g:holder,home:c.x,side:c.side||null,canvas:texture.image,tall:1.42*(window.BCMCrewCore.crewSize?.(c.profile.species)||1),pose:(state,dt)=>{window.BCMCrewCore.applyCrewFigure(THREE,sprite,legs,{crew:c.profile,...state},dt,{texture,height:1.42,feetY:floor+.08+(state.work?.raise||0),floorY:floor+.08,place:(along,y)=>({x:along,y,z:0})});return sprite.userData.bcmWorkHand;}});
            }).catch(()=>{if(!closed){holder.visible=false;holder.name="";const i=sideObjects.indexOf(holder);if(i>=0)sideObjects.splice(i,1);scene?.remove(holder);
              place(c.url,c.x,.75,"hold-crew:"+c.id,{height:1.42*(c.height||1.78)/1.78,lit:true,side:c.side||null}).then(g=>{if(g)crewViews.set(c.id,modelCrewView(g,c));});}});
            continue;
          }
          if(!bunk){
            place(c.url,c.x,.75,"hold-crew:"+c.id,{height:1.42*(c.height||1.78)/1.78,lit:true,side:c.side||null}).then(g=>{if(g)crewViews.set(c.id,modelCrewView(g,c));});
            continue;
          }
          // In side view the bunk runs along X. Keep the sleeper on the same side as the upper mattress.
          const length=1.82*scale;
          place(c.url,bunk.x,.55,"hold-crew:"+c.id,{height:length,lit:true,side:bunk.side||null}).then(g=>{
            if(!g||closed)return;
            g.rotation.set(-Math.PI/2,Math.PI/2,0,"YXZ");
            g.position.x+=length/2;
            g.position.y+=1.48*scale+length*.09;
          });
        }
        root._sideObjects=sideObjects;
        window.BCMHullDive.worldState=()=>({side:holdSide(),hero:!!players[0].model||!!players[0].cutout,heroLook:players[0].cutout?"nft":players[0].model?"model":"waiting",props:(world.props||[]).length,sites:(world.sites||[]).length,crew:(world.crew||[]).length,
          drawn:scene.children.filter(o=>(/^hold-(prop|build|crew):/).test(o.name)).map(o=>o.name)});
      };
      if(world){
        const friendReady=()=>new Promise(done=>{const wait=()=>{
          if(closed)return;
          const day=window.BCMNetHold?.life?.();if(!day){setTimeout(wait,150);return;}
          world.crew=day.life.crew.map((row,i)=>({id:window.BCMHoldLife.crewId(row,i),name:row[2],profile:crewOfCard(row[0],row[1],row[2]),side:null,x:row[4],height:1.78,url:meshBase+"assets/mesh/characters 3d/human/hahnemann_prototype_jointed.glb"}));done();};wait();});
        const dress=()=>(friendHost?meshBase&&window.BCMHoldLife?friendReady():new Promise(()=>{}):crewReady()).then(()=>{if(!closed&&scene)dressWorld();});
        if(THREE.GLTFLoader){if(fromCalico)dressWorld();else dress();}
        else if(!fromCalico&&window.BCMMiniSimConfig?.gltfLoaderUrl){
          const script=document.createElement("script");script.src=window.BCMMiniSimConfig.gltfLoaderUrl;
          script.onload=()=>{if(!closed&&scene&&THREE.GLTFLoader)dress();};document.head.appendChild(script);
        }
      }

      const hullMetal = new THREE.MeshStandardMaterial({ color: 0x426171, metalness: 0.62, roughness: 0.38 });
      const hullDark = new THREE.MeshStandardMaterial({ color: 0x101f2b, metalness: 0.34, roughness: 0.58 });
      const hullScreen = new THREE.MeshStandardMaterial({ color: 0x48c7dc, emissive: 0x125268, emissiveIntensity: 0.8, metalness: 0.15, roughness: 0.28 });
      const hullAmber = new THREE.MeshStandardMaterial({ color: 0x92eaff, emissive: 0x125b78, emissiveIntensity: 0.42 });
      const hullGreen = new THREE.MeshStandardMaterial({ color: 0x69d39a, emissive: 0x113e28, emissiveIntensity: 0.3 });
      const addHullPart = (geometry, material, x, y, z, rz) => {
        const part = new THREE.Mesh(geometry, material);
        part.position.set(x, y, z);
        if (rz) part.rotation.z = rz;
        scene.add(part);
        return part;
      };
      const windowFrame = new THREE.MeshStandardMaterial({ color: 0x426171, metalness: 0.62, roughness: 0.38 });
      if(!fromCalico){
        addHullPart(new THREE.BoxGeometry(2.38, 0.09, 0.1), windowFrame, 0, 0.64, 0.34);
        addHullPart(new THREE.BoxGeometry(2.38, 0.09, 0.1), windowFrame, 0, -0.64, 0.34);
        addHullPart(new THREE.BoxGeometry(0.09, 1.2, 0.1), windowFrame, -1.15, 0, 0.34);
        addHullPart(new THREE.BoxGeometry(0.09, 1.2, 0.1), windowFrame, 1.15, 0, 0.34);
      }

      const propsFrom = scene.children.length;
      // Pilot console and wheel.
      addHullPart(new THREE.BoxGeometry(1.1, 0.52, 0.2), hullMetal, -4.5, -0.85, 0.48);
      addHullPart(new THREE.BoxGeometry(0.76, 0.28, 0.12), hullDark, -4.5, -0.49, 0.61);
      addHullPart(new THREE.BoxGeometry(0.54, 0.1, 0.08), hullScreen, -4.5, -0.49, 0.69);
      addHullPart(new THREE.TorusGeometry(0.22, 0.045, 7, 20), hullMetal, -4.85, -0.08, 0.64);

      stationFallbacks.helm=scene.children.slice(propsFrom);
      const gunPropsFrom=scene.children.length;
      // Central gun mount and magazine: this is a playable station, not just decoration.
      addHullPart(new THREE.CylinderGeometry(0.34, 0.4, 0.18, 12), hullMetal, 0, 1.96, 0.45);
      addHullPart(new THREE.BoxGeometry(1.15, 0.15, 0.18), hullDark, -0.3, 2.11, 0.62);
      addHullPart(new THREE.BoxGeometry(0.92, 0.58, 0.2), hullMetal, 0, -0.9, 0.52);
      for (let i = 0; i < 4; i += 1) {
        addHullPart(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 8), hullAmber, -0.3 + i * 0.2, -0.83, 0.68, Math.PI / 2);
      }
      addHullPart(new THREE.BoxGeometry(0.62, 0.09, 0.08), hullScreen, 0, -0.48, 0.68);

      stationFallbacks.gun=scene.children.slice(gunPropsFrom);
      const enginePropsFrom=scene.children.length;
      // Engineering panel and crossed repair tools.
      addHullPart(new THREE.BoxGeometry(1.1, 0.55, 0.2), hullMetal, 4.45, -0.85, 0.48);
      addHullPart(new THREE.BoxGeometry(0.74, 0.28, 0.12), hullDark, 4.45, -0.49, 0.61);
      addHullPart(new THREE.BoxGeometry(0.54, 0.1, 0.08), hullGreen, 4.45, -0.49, 0.69);
      addHullPart(new THREE.BoxGeometry(0.55, 0.07, 0.08), hullAmber, 4.45, -0.15, 0.64, 0.62);
      addHullPart(new THREE.BoxGeometry(0.55, 0.07, 0.08), hullMetal, 4.45, -0.15, 0.65, -0.62);

      stationFallbacks.engine=scene.children.slice(enginePropsFrom);
      stationProps.push(...scene.children.slice(propsFrom));
      // Physical local vent wheels, independent of station kit visibility.
      VENT_X.forEach(x=>{
        addHullPart(new THREE.BoxGeometry(.34,.36,.13),hullDark,x,-.55,.63);
        const wheel=addHullPart(new THREE.TorusGeometry(.115,.035,6,12),new THREE.MeshStandardMaterial({color:0x69d39a}),x,-.55,.75);
        ventMeshes.push(wheel);
      });
      // Access rails are part of the compartment, not a station kit decoration.
      for(const x of CLIMB_RAILS){
        for(const side of [-1,1])addHullPart(new THREE.BoxGeometry(.045,2.8,.09),hullMetal,x+side*.18,floor+1.4,.38);
        for(let rung=0;rung<9;rung++)addHullPart(new THREE.BoxGeometry(.4,.045,.11),hullMetal,x,floor+.25+rung*.3,.41);
      }
      // Sliding bulkheads with reinforced guide rails and visible sealing status.
      BULKHEAD_X.forEach((x,index)=>{
        const frameMat=new THREE.MeshStandardMaterial({color:0x506678,metalness:.75,roughness:.38});
        addHullPart(new THREE.BoxGeometry(.23,3.4,.46),frameMat,x,(floor+ceil)/2,.24);
        const panel=new THREE.Group();panel.position.set(x,floor,.52);
        const shell=new THREE.Mesh(new THREE.BoxGeometry(.32,2.65,.22),new THREE.MeshStandardMaterial({color:0x273c4b,metalness:.65,roughness:.42}));
        shell.position.y=1.325;panel.add(shell);
        for(let j=0;j<5;j++){
          const rib=new THREE.Mesh(new THREE.BoxGeometry(.36,.12,.27),frameMat);
          rib.position.y=.28+j*.49;panel.add(rib);
        }
        const warning=new THREE.Mesh(new THREE.BoxGeometry(.35,.18,.28),new THREE.MeshBasicMaterial({color:0xd4aa4c}));
        warning.position.y=.13;panel.add(warning);scene.add(panel);
        const lamp=addHullPart(new THREE.BoxGeometry(.34,.13,.12),new THREE.MeshBasicMaterial({color:0x64dba0}),x,ceil-.12,.65);
        const streakGeo=new THREE.BoxGeometry(.42,.025,.025);
        const streakMat=new THREE.MeshBasicMaterial({color:0x9bdcff,transparent:true,opacity:0,depthWrite:false});
        const streaks=Array.from({length:8},()=>{
          const mesh=new THREE.Mesh(streakGeo,streakMat);mesh.visible=false;scene.add(mesh);return mesh;
        });
        doorMeshes.push({panel,lamp,streaks,streakMat});
      });
      waters = rooms.map((room) => {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(room.x1 - room.x0 - 0.08, 1, 0.35),
          new THREE.MeshBasicMaterial({ color: 0x1d6d86, transparent: true, opacity: 0.55 })
        );
        mesh.position.set((room.x0 + room.x1) / 2, floor, 0.2);
        scene.add(mesh);
        return mesh;
      });
      breach = new THREE.Mesh(
        new THREE.CircleGeometry(0.28, 16),
        new THREE.MeshBasicMaterial({ color: 0x72dcf7 })
      );
      breach.position.set(0, floor + 0.15, 0.45);
      scene.add(breach);
      if (core()) core().ship().parts.forEach((p) => {
        const mesh = p.kind === "plate"
          ? new THREE.Mesh(new THREE.CircleGeometry(0.23, 14), new THREE.MeshBasicMaterial({ color: 0x68bfff, transparent: true, opacity: 0.9, depthWrite: false }))
          : new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0x55dd66, emissive: 0x113311 }));
        mesh.position.set(p.x, p.kind === "plate" ? (p.y < 0 ? floor + 0.15 : ceil - 0.15) : p.y + 0.42, p.kind === "plate" ? 0.47 : 0.75);
        mesh.visible = p.kind !== "plate";
        scene.add(mesh);
        partMeshes[p.id] = mesh;
      });
      // Owner 17.12: «минимализм, больше визуального, чем подписей» — no words in the hold. A system shows its state on
      // itself: wear tints it red, a tripped breaker blinks amber, a switched-off pump or life support goes dim, a broken
      // one (<35%) sparks; a running pump works its levers. Same for its deck model and the kit picture.
      const sparks=new Map();
      const systemObject=id=>systemModels.get(id)||kitSprites[id]||null;
      const drawSystemState=(now)=>{
        const D=core();if(!D)return;
        for(const p of D.ship().parts){
          if(p.kind!=="system")continue;
          const here=partOnSide(p);
          if(partMeshes[p.id])partMeshes[p.id].visible=here;
          const obj=systemObject(p.id);if(!obj)continue;
          obj.visible=here;if(sparks.get(p.id))sparks.get(p.id).visible=false;
          if(!here)continue;
          const k=Math.max(0,Math.min(1,p.condition/100)),tripped=!!D.breakerStatus?.(p.id)?.tripped;
          const off=(p.id==="pump"||p.id==="life")&&!D.ship().equipment?.[p.id];
          const blink=tripped?(Math.sin(now*.012)>0?1:.35):1,dim=off?.45:1;
          const r=1,g=.35+.65*k,b=.35+.65*k;
          obj.traverse(o=>{
            if(!o.isMesh||!o.material)return;
            const m=o.material;
            if(m.isMeshBasicMaterial){m.color.setRGB(r*dim*blink,g*dim*blink*(tripped?.75:1),b*dim*blink*(tripped?.35:1));}
            else if(m.emissive){const base=o.userData.baseEmissive;m.emissive.setRGB((base?.r||0)+(1-k)*.45+(tripped&&blink>.5?.5:0),(base?.g||0)+(tripped&&blink>.5?.3:0),base?.b||0);
              if(m.color&&!o.userData.baseColor)o.userData.baseColor=m.color.clone();if(o.userData.baseColor)m.color.copy(o.userData.baseColor).multiplyScalar(dim);}
          });
          // A running pump: its body pumps.
          const running=p.id==="pump"&&!off&&!tripped&&k>0;
          if(!obj.userData.baseScaleY)obj.userData.baseScaleY=obj.scale.y;
          obj.scale.y=obj.userData.baseScaleY*(running?1+Math.sin(now*.014)*.05:1);
          // Sparks on a broken system.
          let sp=sparks.get(p.id);
          if(k<.35&&!sp){
            const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(new Array(18).fill(0),3));
            sp=new THREE.Points(geo,new THREE.PointsMaterial({color:0xffd36a,size:.07,transparent:true,depthTest:false}));sp.renderOrder=31;scene.add(sp);sparks.set(p.id,sp);
          }
          if(sp){
            sp.visible=k<.35;
            if(sp.visible){const a=sp.geometry.attributes.position;for(let i=0;i<a.count;i++){const ph=(now*.004+i*.37)%1;a.setXYZ(i,p.x+Math.sin(i*2.3+now*.01)*.25*ph,floor+.7+ph*.5,1.15);}a.needsUpdate=true;sp.material.opacity=Math.random()>.3?1:.2;}
          }
        }
      };
      root._drawSystemState=drawSystemState;

      dressHold(THREE);
      airShades = rooms.map((room) => {
        const shade = new THREE.Mesh(new THREE.PlaneGeometry(room.x1 - room.x0, ceil - floor), new THREE.MeshBasicMaterial({ color: 0x43596f, transparent: true, opacity: 0, depthWrite: false }));
        shade.position.set((room.x0 + room.x1) / 2, (ceil + floor) / 2, 0.9);
        scene.add(shade);
        return shade;
      });
      // Gases in the cut: every species in its own colour, light ones under the ceiling, heavy ones on the floor.
      const GAS_LOOK={H2:{color:0xff6fc4,gain:3.2,label:"H₂"},O2:{color:0x4ab6ff,gain:.62,label:"O₂"},CO2:{color:0xb59a72,gain:5,label:"CO₂"},Cl2:{color:0xb6f23a,gain:22,label:"Cl₂"}};
      const gasCloud=(()=>{
        const c=document.createElement("canvas");c.width=256;c.height=64;const g=c.getContext("2d");
        for(let i=0;i<46;i++){
          const x=(i*97)%256,y=10+(i*53)%44,r=12+(i*31)%20;
          for(const dx of [-256,0,256]){const fill=g.createRadialGradient(x+dx,y,0,x+dx,y,r);fill.addColorStop(0,"rgba(255,255,255,.30)");fill.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=fill;g.fillRect(x+dx-r,y-r,r*2,r*2);}
        }
        return c;
      })();
      const gasPuffs=[];
      rooms.forEach((room,index)=>Object.entries(GAS_LOOK).forEach(([gas,look],n)=>[0,1].forEach(layer=>{
        const map=new THREE.CanvasTexture(gasCloud);map.wrapS=THREE.RepeatWrapping;map.repeat.x=1.4;
        const half=(ceil-floor)/2,mesh=new THREE.Mesh(new THREE.PlaneGeometry(room.x1-room.x0,half*1.15),
          new THREE.MeshBasicMaterial({map,color:look.color,transparent:true,opacity:0,depthWrite:false}));
        mesh.position.set((room.x0+room.x1)/2,floor+half*(layer?1.5:.5),.93+n*.004);mesh.renderOrder=12;mesh.visible=false;mesh.name="hold-gas:"+gas+":"+index+":"+layer;
        scene.add(mesh);gasPuffs.push({mesh,map,index,layer,gas,look,speed:(n%2?-1:1)*(.012+n*.004)});
      })));
      const gasTags=rooms.map(()=>[0,1].map(()=>{
        const tag=document.createElement("span");tag.dataset.hullGas="";tag.hidden=true;
        tag.style.cssText="position:absolute;z-index:6;pointer-events:none;transform:translate(-50%,-50%);padding:2px 8px;border-radius:10px;background:#07131cd9;font:700 13px system-ui;white-space:nowrap";
        root.append(tag);return tag;
      }));
      paintGases=now=>{
        const D=core();if(!D?.gasAt)return;
        const rect=view.getBoundingClientRect(),cam=camera,ship=D.ship();
        for(const p of gasPuffs){
          const l=ship.rooms[p.index].gasLayers[p.layer],base=D.STANDARD_GAS[p.gas]||0;
          // Oxygen is always there: it shows as a faint blue that thins out; the others show what does not belong.
          const amount=p.gas==="O2"?l.O2:Math.max(0,l[p.gas]-base),goal=Math.min(p.gas==="O2"?.16:.85,amount*p.look.gain);
          const m=p.mesh.material;m.opacity+=(goal-m.opacity)*.08;p.mesh.visible=m.opacity>.012;
          p.map.offset.x=now*.001*p.speed;
        }
        rooms.forEach((room,index)=>gasTags[index].forEach((tag,layer)=>{
          const l=ship.rooms[index].gasLayers[layer],total=Object.values(l).reduce((n,v)=>n+v,0);
          const seen=["H2","Cl2","CO2"].map(k=>[k,total>.02?l[k]/total:0]).filter(([k,v])=>v>(k==="Cl2"?.0015:.012)).sort((a,b)=>b[1]*GAS_LOOK[b[0]].gain-a[1]*GAS_LOOK[a[0]].gain);
          const x=((room.x0+room.x1)/2-cam.left)/(cam.right-cam.left)*rect.width,y=(cam.top-(floor+(ceil-floor)*(layer?.80:.30)))/(cam.top-cam.bottom)*rect.height;
          tag.hidden=!seen.length||x<40||x>rect.width-40;if(tag.hidden)return;
          const text=seen.slice(0,2).map(([k,v])=>GAS_LOOK[k].label+" "+(v*100).toFixed(v<.1?1:0)+"%").join(" · ");
          if(tag.textContent!==text)tag.textContent=text;
          tag.style.color="#"+GAS_LOOK[seen[0][0]].color.toString(16).padStart(6,"0");tag.style.left=x+"px";tag.style.top=y+"px";
        }));
        const step=adviceText();if(adviceEl&&adviceEl.textContent!==step)adviceEl.textContent=step;
      };
      externalHoleMeshes = rooms.map((room) => {
        const mesh = new THREE.Mesh(
          new THREE.CircleGeometry(0.23, 14),
          new THREE.MeshBasicMaterial({ color: 0x68bfff, transparent: true, opacity: 0.9, depthWrite: false })
        );
        mesh.position.set((room.x0 + room.x1) / 2, floor + 0.15, 0.47);
        mesh.visible = false;
        scene.add(mesh);
        return mesh;
      });
      // Local fires in every compartment: animated tongues of flame, not a cyan ring.
      rooms.forEach((room,roomIndex)=>{
        const group=new THREE.Group();group.position.set((room.x0+room.x1)/2,floor+.12,.67);
        const shape=new THREE.Shape();shape.moveTo(-.16,0);shape.quadraticCurveTo(-.26,.30,.01,.72);shape.quadraticCurveTo(.04,.34,.18,.18);shape.quadraticCurveTo(.22,.04,-.16,0);
        const geo=new THREE.ShapeGeometry(shape);
        const tongues=[];
        for(let i=0;i<5;i++){
          const outer=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xff6d24,transparent:true,opacity:.8,depthWrite:false}));
          const inner=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xffe4a0,transparent:true,opacity:.9,depthWrite:false}));
          outer.position.set((i-2)*.26,0,0);inner.position.set(outer.position.x,0,.015);
          group.add(outer,inner);tongues.push({outer,inner});
        }
        group.visible=false;scene.add(group);flames.push({group,tongues,roomIndex});
      });
      // Dense but bounded smoke fields: particles are reused, not created during frames.
      rooms.forEach((room, roomIndex) => {
        const puffCount = 54;
        for (let puff = 0; puff < puffCount; puff += 1) {
          const phase = puff * 0.83 + roomIndex * 1.71;
          const baseX = room.x0 + 0.22 + (puff + 0.5) / puffCount * (room.x1 - room.x0 - 0.44);
          const mesh = new THREE.Mesh(
            new THREE.CircleGeometry(0.095 + (puff % 4) * 0.035, 8),
            new THREE.MeshBasicMaterial({ color: 0x9eafb8, transparent: true, opacity: 0, depthWrite: false })
          );
          mesh.position.set(baseX, floor + 0.45 + ((puff * 3) % 6) * 0.29, 0.73);
          mesh.visible = false;
          scene.add(mesh);
          smokeParticles.push({ mesh, roomIndex, phase, baseX, roomParticleIndex: puff, particleCount: puffCount });
        }
      });

      // Water bubbles use a fixed pool with a density curve tied to water level.
      rooms.forEach((room, roomIndex) => {
        const bubbleCount = 96;
        for (let bubble = 0; bubble < bubbleCount; bubble += 1) {
          const phase = ((bubble * 0.61803398875) + roomIndex * 0.37) % 1;
          const baseX = room.x0 + 0.18 + (bubble + 0.5) / bubbleCount * (room.x1 - room.x0 - 0.36);
          const mesh = new THREE.Mesh(
            new THREE.CircleGeometry(0.032 + (bubble % 4) * 0.011, 6),
            new THREE.MeshBasicMaterial({ color: 0x9cefff, transparent: true, opacity: 0.66, depthWrite: false })
          );
          mesh.position.set(baseX, floor + 0.05, 0.66);
          mesh.scale.setScalar(0.7 + (bubble % 4) * 0.12);
          mesh.visible = false;
          scene.add(mesh);
          waterBubbles.push({ mesh, roomIndex, phase, baseX, bubbleIndex: bubble, particleCount: bubbleCount });
        }
      });
      const addCrewSprite = (player, index, texture) => {
        if (!texture || closed || !scene) {
          try { texture && texture.dispose(); } catch (e) {}
          return;
        }
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: texture, transparent: true, depthTest: false, depthWrite: false
        }));
        const image = texture.image || {};
        const imageWidth = image.width || image.naturalWidth || 1;
        const imageHeight = image.height || image.naturalHeight || 1;
        const spriteHeight = 1.42;
        sprite.scale.set(spriteHeight * imageWidth / Math.max(1, imageHeight), spriteHeight, 1);
        sprite.position.set(player.x, player.y + 0.16, 0.82 + index * 0.015);
        sprite.renderOrder = 20 + index;
        player.sprite = sprite;
        player.texture = texture;
        scene.add(sprite);
        player.legs=window.BCMCrewCore?.createCrewLegs?.(THREE,scene,22+index)||null;
        for(const limb of player.legs||[])limb.material.depthTest=false;
      };
      root._addCrewSprite=addCrewSprite;
      players.forEach((player, index) => {
        if(fromCalico&&entry.avatarCanvas){
          const texture=setCrewTextureColorSpace(THREE,new THREE.CanvasTexture(entry.avatarCanvas));
          texture.userData={bcmCutoutReady:true,bcmCutoutFeetPadRatio:0};
          addCrewSprite(player,index,texture);
        }else if (player.crew && player.crew.image) {
          makeCrewTexture(THREE, player.crew)
            .then((texture) => addCrewSprite(player, index, texture))
            .catch((error) => {
              console.warn("Hull Dive Crew cut-out unavailable; selected Crew was not replaced by a substitute", error);
              notifyStatus(say("Не удалось подготовить изображение выбранного Crew", "Could not prepare the selected Crew portrait"), 3500);
            });
        } else {
          const fallback = makeFallbackChibiTexture(THREE, index === 0 ? "#62b9d8" : "#d7a65a", index === 0 ? "#d9f6ff" : "#fff0bd");
          addCrewSprite(player, index, fallback);
        }
      });
      // Owner 24.12: the hold is a flat view, so the hero is the selected NFT cut out as in Tower (17.12 it was the race
      // model, the same for everybody). The model stays for a hero without a picture, or when it cannot be cut.
      const heroModel=fromCalico?entry.world?.hero:null;
      const showHeroModel=()=>{
        if(!heroModel?.url||!THREE.GLTFLoader)return;
        new THREE.GLTFLoader().loadAsync(heroModel.url).then(g=>{
          if(closed||!scene)return;
          const body=g.scene,box=new THREE.Box3().setFromObject(body),size=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3());
          if(!(size.y>0))return;
          body.position.set(-mid.x,-box.min.y,-mid.z);
          const turn=new THREE.Group(),pivot=new THREE.Group();turn.add(body);pivot.add(turn);
          pivot.scale.setScalar(1.42*(heroModel.height||1.78)/1.78/size.y);pivot.name="hold-hero-model";
          window.BCMCrewCore?.paintCrewModel?.(body,false,.75);
          body.traverse(o=>{if(o.isMesh&&o.material&&!o.geometry.attributes.color){o.material=o.material.clone();if(o.material.emissive){o.material.emissive.copy(o.material.color||new THREE.Color(0xffffff)).multiplyScalar(.3);if(o.material.map)o.material.emissiveMap=o.material.map;}o.renderOrder=21;}});
          const joints=[];
          for(const side of ["L","R"])for(const kind of ["thigh","shin","foot","upper_arm","forearm","hand"]){const node=body.getObjectByName(kind+"_"+side);if(node)joints.push({node,kind,side,rest:node.rotation.x});}
          scene.add(pivot);
          const p=players[0];p.model={pivot,turn,joints,phase:0,stride:0,lastX:p.x,profile:window.BCMCrewRig?.rigProfile?.(heroModel.species,heroModel.sex)};
        }).catch(()=>{});
      };
      if(fromCalico&&players[0].crew?.image)makeCrewTexture(THREE,players[0].crew).then(texture=>{
        if(closed||!scene)return;
        const p=players[0];
        if(p.sprite){p.texture=texture;p.sprite.material.map=texture;p.sprite.material.needsUpdate=true;}
        else addCrewSprite(p,0,texture);
        p.cutout=true;
      }).catch(showHeroModel);
      else showHeroModel();
      /* The figures are small and all alike: a bright arrow hangs over the one the player leads (BUG-110). */
      const heroArrow=new THREE.Mesh(new THREE.ConeGeometry(.13,.24,3),new THREE.MeshBasicMaterial({color:0x7cffc4,depthTest:false,transparent:true}));
      heroArrow.rotation.z=Math.PI;heroArrow.renderOrder=60;heroArrow.name="hold-hero-arrow";scene.add(heroArrow);
      root._heroArrow=p=>{heroArrow.position.set(p.x,p.y-.34+(p.bodyHeight||1.42)+.3+Math.sin(performance.now()/260)*.05,1.2);heroArrow.material.color.setHex(p.recovering?0xff7a5c:0x7cffc4);};
      function poseHeroModel(p,dt){
        const m=p.model;if(!m)return false;
        if(p.sprite)p.sprite.visible=false;for(const l of p.legs||[])l.visible=false;
        const moving=Math.abs(p.x-m.lastX)>1e-4;m.lastX=p.x;
        m.pivot.position.set(p.x,p.y-.34,.82);
        const target=(p.facing<0?-1:1)*Math.PI/2;m.turn.rotation.y+=(target-m.turn.rotation.y)*Math.min(1,dt*12);
        m.stride+=(Number(moving)-m.stride)*Math.min(1,dt*12);
        const rig=window.BCMCrewRig;
        if(rig?.stepPhase&&rig.walkPose){
          m.phase=rig.stepPhase(m.phase,dt,m.profile,Number(moving));const q=rig.walkPose(m.phase,m.profile)||{};
          for(const j of m.joints){const L=j.side==="L";
            const a=j.kind==="thigh"?(L?q.hipL:q.hipR):j.kind==="shin"?(L?q.kneeL:q.kneeR):j.kind==="foot"?-(L?q.footL:q.footR):
              j.kind==="upper_arm"?(L?q.armL:q.armR):j.kind==="forearm"?-Math.abs(L?q.armL||0:q.armR||0)*.65:0;
            j.node.rotation.x=j.rest-(Number(a)||0)*m.stride;}
        }
        return true;
      }
      if(sharedCargo){
        const cargoModels=new Map();
        const shapes=new Map(),colors={crate:0xa39472,scrap:0x91a4ab,ore:0x9b72d7,food:0xcda54f,water:0x61bde7,tools:0xc23b2c,airpump:0x2f7fb8};
        const cargoLabel=document.createElement("span");cargoLabel.dataset.hullCargoLabel="";
        root.querySelector("[data-hull-footer]").append(cargoLabel);
        function meshFor(item){
          const group=new THREE.Group(),material=new THREE.MeshBasicMaterial({color:colors[item.type]||0xb2bbc0});
          const add=(geometry,x,y,z=0,rot=0,mat=material)=>{const m=new THREE.Mesh(geometry,mat);m.position.set(x,y,z);m.rotation.z=rot;group.add(m);return m;};
          if(item.type==="scrap"){for(const [x,y,r] of [[-.10,0,.5],[.12,.10,-.45],[0,-.10,.2]])add(new THREE.BoxGeometry(.26,.12,.12),x,y,0,r);}
          else if(item.type==="ore")add(new THREE.OctahedronGeometry(.21),0,0);
          else if(item.type==="water"){add(new THREE.CylinderGeometry(.12,.15,.29,9),0,0);add(new THREE.CylinderGeometry(.068,.068,.078,8),0,.18);}
          else {add(new THREE.BoxGeometry(.32,.28,.15),0,0);add(new THREE.BoxGeometry(.35,.055,.16),0,.09,.01,0,new THREE.MeshBasicMaterial({color:0x523e29}));}
          if(item.type==="airpump"){
            const flat=color=>new THREE.MeshBasicMaterial({color}),tank=add(new THREE.CylinderGeometry(.09,.09,.42,12),.20,.08,.05,0,flat(0x8fd8ff));
            const pole=add(new THREE.BoxGeometry(.035,1,.03),-.10,0,.02,0,flat(0xb9c2c6)),nozzle=add(new THREE.CylinderGeometry(.05,.13,.14,12),-.10,0,.06,0,flat(0xe0a83c));
            group.userData.pump={pole,nozzle,tank};
          }
          if(item.type==="tools"){const steel=new THREE.MeshBasicMaterial({color:0xc6d0d4});for(const x of [-.09,.09])add(new THREE.BoxGeometry(.03,.09,.05),x,.18,.02,0,steel);add(new THREE.BoxGeometry(.21,.03,.05),0,.23,.02,0,steel);}
          group.name="hold-cargo:"+item.id;group.renderOrder=25;group.traverse(o=>{if(o.isMesh){o.renderOrder=25;o.material.depthTest=false;}});
          scene.add(group);shapes.set(item.id,group);
          // Owner 17.12: «дизайны всех этих ящиков тоже должны быть нормальные» — the same cargo model as on the deck
          // (CARGO_VISUALS); the coloured block above is only shown until the model arrives.
          const D=window.BCMCalicoDeckCore,file=D?.CARGO_VISUALS?.[D.cargoVisual?.(item)]?.file;
          if(file&&THREE.GLTFLoader&&holdScriptURL){
            const url=new URL("../../"+file,holdScriptURL).href;
            if(!cargoModels.has(url))cargoModels.set(url,new THREE.GLTFLoader().loadAsync(url).then(g=>g.scene));
            cargoModels.get(url).then(src=>{
              if(closed)return;
              const body=src.clone(true),box=new THREE.Box3().setFromObject(body),size=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3());
              body.position.set(-mid.x,-mid.y,-mid.z);
              const holder=new THREE.Group();holder.add(body);holder.scale.setScalar(.46/Math.max(.001,size.x,size.y));holder.name="hold-cargo-model";
              holder.traverse(o=>{if(o.isMesh){o.renderOrder=26;o.material=o.material.clone();o.material.depthTest=false;}});
              for(const c of [...group.children])c.visible=false;
              group.add(holder);
            }).catch(()=>{});
          }
          return group;
        }
        cargoSync=()=>{
          const state=sharedCargo.view(),p=players[0],carried=state.find(i=>i.carried);
          for(const i of state){
            const g=shapes.get(i.id)||meshFor(i);
            g.visible=true;g.position.set(i.carried?p.x+p.facing*.35:i.x,i.carried?p.y+.15:floor+.19,1.1);
          }
          for(const [id,g] of shapes)if(!state.some(i=>i.id===id))g.visible=false;
          syncPumpRoom();
          const box=state.find(i=>i.type==="airpump"),rig=box&&shapes.get(box.id)?.userData.pump;
          if(rig){
            const gas=core()?.gasPump?.()||{},tall=box.carried?.35:gas.high?ceil-floor-.62:.42,on=gas.work&&gas.work!=="no-power";
            rig.pole.scale.y+=(tall-rig.pole.scale.y)*.18;rig.pole.position.y=rig.pole.scale.y/2;rig.nozzle.position.y=rig.pole.scale.y;
            rig.nozzle.material.color.setHex(gas.work==="waste"?0xff8a5c:on?0x74e0ff:0xe0a83c);
            rig.nozzle.scale.setScalar(on?1.15+Math.sin(performance.now()*.012)*.2:1);
            rig.tank.scale.y=.25+.75*Math.min(1,(gas.tank||0)/(gas.cap||1));
          }
          const closest=sharedCargo.pickupTarget(p.x,cargoTargetId);
          if(closest?.id!==cargoTargetId)cargoTargetId=null;
          cargoLabel.dataset.cargoTarget=closest?.id??"";
          for(const [id,g] of shapes)g.scale.setScalar(!carried&&closest?.id===id?1.16:1);
          const n=carried||closest,labels={crate:say("Ящик","Crate"),scrap:say("Лом","Scrap"),food:say("Еда","Food"),water:say("Вода","Water"),ore:say("Руда","Ore"),tools:say("Инструменты","Toolbox"),airpump:say("Газовый насос","Gas pump")};
          const need=core()?.partAt?.(p.x,p.y),mend=!!need&&(need.condition<100||need.breach>0)&&globalThis.BCMHoldSide?.ok?.(need)!==false;
          const count=i=>i.type==="tools"?core()?.cargo().toolkits??0:i.quantity;
          const pumpAt=!carried&&nearAirPump(),gas=core()?.gasPump?.();
          const caption=pumpAt?say("Насос · ","Pump · ")+PUMP_TEXT[gas.mode]+" · O₂ "+Math.round(100*gas.tank/gas.cap)+say("% · A / Q — режим · ▲▼ / C — высота · RB / G — взять","% · A / Q mode · ▲▼ / C height · RB / G take"):n?(carried?say("В руках: ","Carrying: "):say("Выбрано: ","Selected: "))+labels[n.type]+" ×"+count(n)+(carried?(mend&&n.type==="tools"?say(" · держи A — чинить"," · hold A to repair"):""):mend?say(" · RB — взять, держи A — чинить"," · RB — take, hold A to repair"):say(" · A — взять, смена Shift+G / LB"," · A — take, cycle Shift+G / LB")):say("Груз · G / A / RB","Cargo · G / A / RB");
          if(cargoLabel.textContent!==caption)cargoLabel.textContent=caption;
        };
        cargoSync();
      }
      const paint = () => {
        if (!renderer || closed) return;
        const w = view.clientWidth || window.innerWidth;
        const h = view.clientHeight || window.innerHeight;
        if (w !== cabinWidth || h !== cabinHeight) resizeCabinView();
        cargoSync?.();updateCabinFocus?.();stepAlarms(performance.now());root._heroArrow?.(players[0]);renderer.render(scene, camera);
      };
      root._paint = paint;

      // One pointer path covers mouse, touchpad and finger. Crew can be dragged;
      // holding on a flooded compartment pumps it, while holding the central seam repairs.
      const canvas = renderer.domElement;
      const pointerWorld = (event) => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: camera.left + (event.clientX - rect.left) / Math.max(1, rect.width) * (camera.right - camera.left),
          y: camera.top - (event.clientY - rect.top) / Math.max(1, rect.height) * (camera.top - camera.bottom)
        };
      };
      window.BCMHullDive.cargoScreen=(idOrX)=>{
        const item=typeof idOrX==="string"?sharedCargo?.view().find(i=>i.id===idOrX&&!i.carried):null;
        const x=item?.x??(typeof idOrX==="number"?idOrX:null);if(x===null)return null;
        const r=canvas.getBoundingClientRect(),y=floor+.19;
        return {x:r.left+(x-camera.left)/(camera.right-camera.left)*r.width,
          y:r.top+(camera.top-y)/(camera.top-camera.bottom)*r.height};
      };
      // Read-only geometry for the browser probe, projected by the actual camera.
      window.BCMHullDive.worldToScreen = (x, y) => {
        const r = renderer.domElement.getBoundingClientRect();
        return { x: r.left + (x - camera.left) / (camera.right - camera.left) * r.width, y: r.top + (camera.top - y) / (camera.top - camera.bottom) * r.height };
      };
      window.BCMHullDive.partScreen = (id) => {
        const mesh = partMeshes[id];
        if (!mesh) return null;
        const rect = canvas.getBoundingClientRect();
        return { x: rect.left + (mesh.position.x - camera.left) / (camera.right - camera.left) * rect.width,
          y: rect.top + (camera.top - mesh.position.y) / (camera.top - camera.bottom) * rect.height,
          visible: mesh.visible, color: mesh.material.color.getHex() };
      };
      const endPointerAction = (event) => {
        if (!pointerInteraction || (event && event.pointerId != null && event.pointerId !== pointerInteraction.pointerId)) return;
        pointerInteraction = null;
      };
      canvas.addEventListener("pointerdown", (event) => {
        if (closed || event.button !== 0) return;
        const point = pointerWorld(event);
        if(sharedCargo&&point.y>=floor-.05&&point.y<=floor+.55){
          const state=sharedCargo.view(),carrying=state.some(i=>i.carried);
          const item=!carrying&&state.filter(i=>!i.carried&&Math.abs(i.x-point.x)<.22).sort((a,b)=>Math.abs(a.x-point.x)-Math.abs(b.x-point.x))[0];
          if((carrying||item)&&!players[0].recovering&&!players[0].survival?.read()?.incapacitated&&helmOwner!==0&&!postOf(0)){
            const x=item?item.x:Math.max(-6,Math.min(6,point.x)),D=core();
            if(!D||Math.abs(D.constrainCrewX(players[0].x,x)-x)<.01){
              cargoOrder={id:item?.id??null,x};notifyStatus(carrying?say("Несу груз","Delivering cargo"):say("Иду за грузом","Approaching cargo"),1400);
            }else notifyStatus(say("Переборка закрыта","Hatch closed"),1400);
            event.preventDefault();return;
          }
        }
        const crewIndex = players.findIndex((player) =>
          Math.abs(point.x - player.x) < 0.48 &&
          point.y >= player.y - 0.58 && point.y <= player.y + 0.9
        );
        let action = "";
        let roomIndex = roomAt(point.x);
        const D = core();
        if(crewIndex<0&&D&& (D.DOOR_X.some(x=>Math.abs(x-point.x)<.4)||VENT_X.some(x=>Math.abs(x-point.x)<.28&&Math.abs(point.y+.55)<.3))&&players.some((player,index)=>localControl(player,index,point.x))){
          event.preventDefault();return;
        }
        // Pick the drawn part itself, not a different damaged part in the same room.
        const target = D && D.ship().parts.filter(p => (p.condition < 100 || p.breach > 0) && partMeshes[p.id] && globalThis.BCMHoldSide?.ok?.(p)!==false)
          .map(p => ({ p, d: Math.hypot(point.x - partMeshes[p.id].position.x, point.y - partMeshes[p.id].position.y) }))
          .filter(t => t.d < 0.48).sort((a,b) => a.d - b.d)[0]?.p;
        const repairer = target ? players.findIndex((p,i) => !p.recovering && !p.survival?.read()?.incapacitated && i !== helmOwner && !postOf(i) && D.canReach(target, p.x, p.y)) : -1;
        if (target && repairer >= 0) {
          action = "repair";
        } else if (crewIndex >= 0) {
          action = "drag";
        } else {
          if(!target&&point.y<.4&&players.some((player,index)=>localControl(player,index,point.x))){event.preventDefault();return;}
          const surface = floor + Math.max(0.04, water[roomIndex] * 3.15);
          if ((water[roomIndex] > 0.015 && point.y >= floor - 0.08 && point.y <= surface + 0.24) ||
              (fire[roomIndex]>.015&&point.y>=floor&&point.y<=ceil)) {
            action = "pump";
          } else if (target) {
            notifyStatus(say("Подведи свободного члена Crew к этой детали", "Bring a free Crew member to this part"), 1800);
          }
        }
        if (!action) return;
        event.preventDefault();
        pointerInteraction = {
          pointerId: event.pointerId,
          action,
          playerIndex: action === "repair" ? repairer : crewIndex,
          roomIndex,
          partId: action === "repair" ? target.id : "",
          blockedNotice: false, targetX:point.x,targetY:point.y
        };
        try { canvas.setPointerCapture(event.pointerId); } catch (e) {}
        // Drag is an input order, not a teleport through the compartment.
      });
      canvas.addEventListener("pointermove", (event) => {
        if (!pointerInteraction || event.pointerId !== pointerInteraction.pointerId) return;
        const point = pointerWorld(event);
        if (pointerInteraction.action === "drag") {
          const player = players[pointerInteraction.playerIndex];
          if (!player) return;
          pointerInteraction.targetX=point.x;pointerInteraction.targetY=point.y;
        } else if (pointerInteraction.action === "pump") {
          const roomIndex = roomAt(point.x);
          const surface = floor + Math.max(0.04, water[roomIndex] * 3.15);
          if ((water[roomIndex]>.015&&point.y >= floor - 0.08 && point.y <= surface + 0.24) ||
              (fire[roomIndex]>.015&&point.y>=floor&&point.y<=ceil)) pointerInteraction.roomIndex = roomIndex;
        }
      });
      ["pointerup", "pointercancel", "lostpointercapture"].forEach((name) => {
        canvas.addEventListener(name, endPointerAction);
      });
    }

    function fireWeapon(player) {
      // The pilot at the helm fires straight ahead (owner 30.11.2026: "пилот корабля имеет простой выстрел перед собой по прямой").
      if (players.indexOf(player) === helmOwner && typeof window.BCMiniSimPilotShot === "function") {
        return window.BCMiniSimPilotShot(); // false while the ship's gun rests
      }
      if (Math.abs(player.x) > 1.35) {
        notifyStatus(say("Орудие и боезапас — в центральном отсеке", "The gun and ammo rack are in the central compartment"), 1800);
        return;
      }
      if (ammo <= 0) {
        notifyStatus(say("Боезапас пуст. У стойки удерживай кнопку боезапаса для зарядки", "Out of ammo. Hold the ammo control at the rack to reload"), 2300);
        return;
      }
      // The gun post: the shot leaves the ship outside too, as strong as the gun system is (IDEA-032).
      if (window.BCMShipDamage && postOf(players.indexOf(player)) !== "gun") {
        notifyStatus(say("Займи орудие · нажми {post}", "Take the gun · press {post}"), 1800);
        return;
      }
      const gunPower = window.BCMShipDamage && window.BCMShipDamage.postPower ? window.BCMShipDamage.postPower("gun") : 1;
      if (gunPower <= 0.15) {
        notifyStatus(say("Орудие не стреляет: почини его ({repair} у орудия) или дай воздух отсеку", "The gun is out: repair it ({repair} at the gun) or get air into the compartment"), 2200);
        return;
      }
      // The exterior simulation owns hits; a missed shot never destroys a fake rock inside the hold.
      if (!window.BCMiniSimGunShot?.({ yaw: gunAim.yaw, pitch: gunAim.pitch }, gunPower)) {
        notifyStatus(say("Орудие пока недоступно", "Exterior gun unavailable"), 1500);
        return;
      }
      ammo -= 1;
      shotCooldown = 0.42 / postFaster(players.indexOf(player), "gun");
      notifyStatus(say("Выстрел · боезапас ", "Shot fired · ammo ") + ammo + "/" + maxAmmo, 900);
    }

    function roomAt(x) { return x < -2 ? 0 : x < 2 ? 1 : 2; }
    // One manual work action per crew member. Fire is the immediate threat;
    // when the local extinguisher is empty, pumping remains available.
    function emergencyWork(D,room,dt){
      const r=D.ship().rooms[room];
      if(!r)return "idle";
      if(r.fire>.015&&(r.suppressant??1)>1e-6){D.douse(room, dt);return "suppress";}
      if(r.water>.015){D.handPump(room,dt);return "pump";}
      return r.fire>.015?"depleted":"idle";
    }

    const repairTargets = players.map(() => null);
    function tick(now) {
      if (closed) return;
      const dt = Math.max(0,Math.min(0.05, (now - last) / 1000));
      last = now;
      if(document.hidden){frame=requestAnimationFrame(tick);return;}
      const D = core();
      shotCooldown = Math.max(0, shotCooldown - dt);
      // The ship core runs the damage: air out of the breaches (space) or water in (sea), the open bulkheads,
      // life support, the pump, fire that needs air. The hold draws it and lets the crew work on it.
      if (D) {
        D.step(dt * pressure, medium);
        D.ship().rooms.forEach((r, i) => {
          water[i] = r.water;
          fire[i] = Math.min(0.95, r.fire);
          air[i] = r.air;
          smoke[i] = r.smoke || 0;
        });
      }
      const assignedPads = readAssignedGamepads(entry?.padIndex);
      // Owner 07.12.2026: the hold closes on the gamepad with the same button that opens it (R3, button 11).
      // The press that opened the hold is still held on the first frames, so R3 counts only after a release.
      let r3Down = false;
      if(Number.isInteger(entry?.padIndex))r3Down=!!assignedPads[0]?.buttons?.[11]?.pressed;
      else r3Down=assignedPads.some(p=>p?.buttons?.[11]?.pressed);
      const lost=readAssignedGamepads.seats?.findIndex((seat,i)=>seat&&!assignedPads[i])??-1;
      if(sizable){const back=assignedPads.some(p=>p?.buttons?.[8]?.pressed);if(back&&!sizePadHeld)toggleSize();sizePadHeld=back;}
      {const l3=assignedPads.some(p=>p?.buttons?.[10]?.pressed);if(l3&&!pipePadHeld)togglePipes();pipePadHeld=l3;}
      {const lt=assignedPads.some(p=>p?.buttons?.[6]&&(p.buttons[6].pressed||p.buttons[6].value>.5));if(lt&&!alarmPadHeld)nextAlarm();alarmPadHeld=lt;}
      if (!r3Down) padExitArmed = true;
      else if (padExitArmed) { padClosedAt = performance.now(); finish(); return; }
      const inputs = players.map((player, index) => playerInput(index, assignedPads[index]));
      inputs.forEach((input, index) => {
        if (input.shoot && !shootHeld[index]) fireTaps[index] = fireTapWait; // a gamepad has no key event of its own
        shootHeld[index] = !!input.shoot;
        if (fireTaps[index] > 0) input.shoot = true;
        fireTaps[index] = Math.max(0, fireTaps[index] - Math.min(dt, 0.033)); // the ship's gun rests by the flight clock, 0.033 s a frame at most
      });
      const cyclePad=!!assignedPads[0]?.buttons[4]?.pressed;
      if(sharedCargo&&cyclePad&&!cargoCyclePadHeld)cycleCargoTarget();
      cargoCyclePadHeld=cyclePad;
      const cargoPad=!!assignedPads[0]?.buttons[5]?.pressed;if(sharedCargo&&cargoPad&&!cargoPadHeld)cargoPending=true;cargoPadHeld=cargoPad;
      if(cargoPending){cargoPending=false;cargoAction();}
      // Owner 19.12 (H1, live with a gamepad): in the hold A takes / puts down cargo, like the deck, not only RB.
      // A still repairs where there is something to mend; the press that moved cargo does not also start a repair.
      const aPad=!!assignedPads[0]?.buttons[0]?.pressed;
      if(sharedCargo&&aPad&&!cargoAPadHeld&&padCargoByA())cargoASwallow=true;
      if(!aPad)cargoASwallow=false;
      cargoAPadHeld=aPad;
      if(cargoASwallow&&inputs[0])inputs[0].repair=!!keys.f;
      // At the pump the d-pad sets its height; the stick still walks and climbs.
      {const up=!!assignedPads[0]?.buttons[12]?.pressed,dn=!!assignedPads[0]?.buttons[13]?.pressed;
       if((up||dn)&&nearAirPump()){if(!pumpHeightHeld)airPumpAct("height",up);inputs[0].dy=0;}
       pumpHeightHeld=up||dn;}
      if(pointerInteraction?.action==="drag"){
        const i=pointerInteraction.playerIndex,p=players[i];
        if(p&&i!==helmOwner&&!postOf(i)&&!p.recovering){
          const axis=d=>Math.max(-1,Math.min(1,d*3));
          inputs[i].dx=axis(pointerInteraction.targetX-p.x);
          inputs[i].dy=axis(pointerInteraction.targetY-p.y);
        }
      }
      if(cargoOrder){
        const p=players[0],input=inputs[0],target=cargoOrder;
        if(p.recovering||p.survival?.read()?.incapacitated||helmOwner===0||postOf(0)||
          Math.abs(input.dx)>.05||Math.abs(input.dy)>.05||input.repair||input.pump||input.helm||
          (D&&Math.abs(D.constrainCrewX(p.x,target.x)-target.x)>.01))cargoOrder=null;
        else if(Math.abs(p.x-target.x)<.09&&p.y<=floor+.95)cargoAction(target.id);
        else input.dx=Math.max(-1,Math.min(1,(target.x-p.x)*4));
      }
      const inputRecovery=players.map(()=>null);
      const submergedRooms = players.map((player) => water[roomAt(player.x)] > 0.42);
      survivalCarry+=dt*1000;
      const survivalMs=Math.floor(survivalCarry+1e-6);
      survivalCarry-=survivalMs;
      players.forEach((player,index)=>{
        const lease=player.survival;
        const before=lease?.read();
        if(!before)return;
        const room=roomAt(player.x);
        if(before.incapacitated)player.recovering=true;
        const headUnder=holdHeadSubmerged(player.y,water[room],player.bodyHeight);
        if(survivalMs>0)lease.advance(survivalMs,D.ROOMS[room].id,player.recovering,headUnder,Math.max(0,Math.min(1,(player.y+Math.max(.2,(player.bodyHeight||1.42)*.75)-floor)/(ceil-floor))));
        const after=lease.read();
        if(after?.incapacitated)player.recovering=true;
        if(player.recovering&&after?.health>=25)player.recovering=false;
        if(!player.recovering)return;
        if(helmOwner===index){helmOwner=-1;pilotMode=false;}
        const held=postOf(index);if(held)postOwner[held]=-1;
        const input=inputs[index];
        Object.assign(input,{dx:0,dy:0,pump:false,shoot:false,reload:false,repair:false,helm:false});
      });
      if(window.BCMMiniSimSession?.mode!=="multi"&&!companion){
        const down=players[0],posts={...postOwner,helm:helmOwner};
        if(wakeSeat(players,posts)){
          helmOwner=posts.helm;delete posts.helm;Object.assign(postOwner,posts);cargoOrder=null;clearHeldKeys();
          notifyStatus(say((down.name||"Пилот")+" без сознания · теперь ты "+(players[0].name||"второй Crew")+" · подойди и уведи его туда, где есть воздух",
            (down.name||"The pilot")+" is unconscious · you are "+(players[0].name||"the other Crew")+" now · walk him to a room with air"),9000);
        }
        if(players.every(p=>p.survival?.read()?.incapacitated)){
          aidLeft-=dt;
          notifyStatus(say("Без сознания · аптечка скафандра поднимет через "+Math.max(1,Math.ceil(aidLeft))+" с","Unconscious · the suit's kit wakes you in "+Math.max(1,Math.ceil(aidLeft))+" s"),900);
          if(aidLeft<=0){players[0].survival.firstAid?.();aidLeft=6;notifyStatus(say("Ты снова на ногах · воздуха на 30 с · беги к пробоине или в отсек с воздухом","You are on your feet · air for 30 s · run to the breach or to a room with air"),8000);}
        }else aidLeft=6;
      }
      // Resolve assistance only after every pilot's survival update. A helper
      // must actually be present, free of a post and moving toward safety.
      const conditions=rooms.map((_,i)=>({air:air[i],water:water[i],fire:fire[i],smoke:smoke[i],temperatureC:D?.ship().rooms[i].temperatureC,co2:D?.ship().rooms[i].co2,gasUnsafe:D?.gasAt?.(i,.65)?.unsafe}));
      const towing=new Set();
      players.forEach((player,index)=>{
        if(!player.recovering||!D)return;
        const constrain=(a,b)=>D.constrainCrewX(a,b);
        const safe=recoveryDestination(player.x,conditions,constrain);
        if(!safe)return;
        if(!player.survival?.read()?.incapacitated){
          inputRecovery[index]={dx:Math.sign(safe.x-player.x)*.55,dy:water[roomAt(player.x)]>.42?1:0};
          return;
        }
        for(let i=0;i<players.length;i++){
          if(i===index||i===helmOwner||postOf(i)||towing.has(i))continue;
          const tow=rescueTow(player,players[i],inputs[i],safe,constrain);
          if(!tow)continue;
          towing.add(i);
          Object.assign(inputs[i],tow,{pump:false,shoot:false,reload:false,repair:false,helm:false});
          inputRecovery[index]=tow;
          break;
        }
      });
      // The latch is a crew order, not a second pump. Route it through the
      // same work scheduler and never follow the operator to another room.
      if(fromCalico&&D&&pumpGauge){
        const input=inputs[0],pilot=players[0],zone=roomAt(pilot.x),r=D.ship().rooms[zone];
        const down=!!input.pump,edge=down&&!pumpDown;
        pumpWindow=Math.max(0,pumpWindow-dt);
        const unavailable=pilot.recovering||pilot.survival?.read()?.incapacitated||towing.has(0)||postOf(0)||helmOwner===0||
          Math.abs(input.dx)>.05||Math.abs(input.dy)>.05||input.repair||input.helm||input.shoot||cargoOrder||r.fire>.015||r.water<=.015;
        if(unavailable||(pumpLatch>=0&&pumpLatch!==zone))stopPumping();
        else if(edge){
          if(pumpLatch>=0){stopPumping();input.pump=false;}
          else if(pumpWindow>0){pumpLatch=zone;pumpWindow=0;}
          else pumpWindow=.45;
        }
        pumpDown=down;
        if(pumpLatch===zone)input.pump=true;
        const active=pumpLatch>=0,level=Math.round(r.water*100);
        const face=active?"■ "+level+"%":level>1?"◐ "+level+"% ×2":"◐";
        if(pumpGauge.textContent!==face)pumpGauge.textContent=face;
        if(pumpGauge.getAttribute("aria-pressed")!==String(active))pumpGauge.setAttribute("aria-pressed",String(active));
      }
      const emergencyWorkers=new Set();
      const emergencyActions=[];
      // Pointer and held controls use the same work scheduler. A helper
      // towing a casualty cannot also operate emergency tools.
      if(pointerInteraction?.action==="pump"&&D){
        const roomIndex=pointerInteraction.roomIndex;
        const worker=players.findIndex((p,i)=>roomAt(p.x)===roomIndex&&i!==helmOwner&&!postOf(i)&&
          !towing.has(i)&&!p.recovering&&!p.survival?.read()?.incapacitated);
        if(worker>=0)inputs[worker].pump=true;
      }
      const toggleRequester = inputs.findIndex((input, index) => input.helm && !helmToggleWasDown[index]);
      if (toggleRequester >= 0) helmTogglePending = true;
      if (helmTogglePending) {
        const requestIndex = toggleRequester >= 0 ? toggleRequester : (helmToggleRequestedBy >= 0 ? helmToggleRequestedBy : 0);
        hintSeat=requestIndex;
        takePost(requestIndex);
        helmTogglePending = false;
        fireTaps.fill(0); // a tap belongs to the post it was made at
        helmToggleRequestedBy = -1;
      }
      inputs.forEach((input, index) => { helmToggleWasDown[index] = !!input.helm; });
      const visualBefore=players.map(p=>({x:p.x,y:p.y}));
      players.forEach((player, index) => {
        const input = inputs[index];
        const atHelm = Math.abs(player.x + 4.75) < 0.8;
        const usingHelm = index === helmOwner && atHelm;
        const atPost = postOf(index);
        if (atPost) {
          if (atPost === "gun") {
            gunAim.yaw = Math.max(-1, Math.min(1, gunAim.yaw + input.dx * dt * 1.2));
            gunAim.pitch = Math.max(-1, Math.min(1, gunAim.pitch + input.dy * dt * 1.2));
          } else if (atPost === "shields") {
            const push = Math.abs(input.dx) > 0.5;
            if (push && !shieldEdge[index]) shieldFocusLocal = Math.max(0, Math.min(2, shieldFocusLocal + (input.dx > 0 ? 1 : -1)));
            shieldEdge[index] = push;
          }
        } else if (usingHelm) {
          enginePower = Math.max(0, Math.min(1, enginePower + input.dy * dt * 0.7));
          flightHeading = Math.max(-1, Math.min(1, flightHeading + input.dx * dt * 0.75));
        } else {
          const next=holdCrewStep(player,inputRecovery[index]||input,water[roomAt(player.x)],dt,(from,to)=>D?D.constrainCrewX(from,to):to);
          Object.assign(player,next);
          if(D?.driftCrewX)player.x=D.driftCrewX(player.x,dt,player.climbing||water[roomAt(player.x)]>.42);
        }
        player.x = Math.max(-6, Math.min(6, player.x));
        player.y = Math.max(floor + 0.3, Math.min(ceil - 0.2, player.y));
        if (input.pump && D && !usingHelm && !atPost&&!towing.has(index)&&!player.recovering) {
          const room = roomAt(player.x),beforeWater=D.ship().rooms[room].water;
          const action=emergencyWork(D,room,dt);
          if(fromCalico&&action==="pump"&&pumpZone!==room){pumpZone=room;pumpStart=beforeWater;}
          if(action!=="idle"&&action!=="depleted"){
            emergencyWorkers.add(index);
            input.shoot=false;input.reload=false;input.repair=false;
          }
          if(action!=="idle")emergencyActions.push({index,room,action});
        }
        if (input.shoot && shotCooldown <= 0 && fireWeapon(player) !== false) fireTaps[index] = 0;
        if (input.reload && Math.abs(player.x) < 1.35) {
          if (ammo < maxAmmo) {
            reloadProgress[index] += dt;
            if (reloadProgress[index] >= 1.05 / postFaster(index, "gun")) {
              ammo = maxAmmo;
              reloadProgress[0] = 0;
              reloadProgress[1] = 0;
              notifyStatus(say("Боезапас пополнен ", "Ammo reloaded: ") + ammo + "/" + maxAmmo, 2000);
            }
          } else {
            reloadProgress[index] = 0;
          }
        } else {
          reloadProgress[index] = 0;
        }
        if (input.reload && !reloadHeld[index] && Math.abs(player.x) >= 1.35) {
          notifyStatus(say("Подойди к центральной стойке боезапаса и удерживай кнопку перезарядки", "Move to the central ammo rack and hold the reload control"), 2200);
        }
        reloadHeld[index] = input.reload;
      });
      // Posts (IDEA-032): a crew member on the floor within reach of a post's place works it; the helm is the helm owner.
      if (D) {
        const manned = { helm: helmOwner >= 0 ? helmOwner : -1, radar: postOwner.radar, gun: postOwner.gun, shields: postOwner.shields };
        D.setPosts(manned, Object.fromEntries(Object.entries(manned).map(([id,who])=>[id,who<0?0:postSkill(who,id)])));
        D.setShieldFocus(shieldFocusLocal);
        D.setGunAim(gunAim.yaw, gunAim.pitch);
        const postsEl = root.querySelector("[data-hull-posts]");
        if (postsEl) {
          const names = { helm: say("штурвал", "helm"), radar: say("радар", "radar"), gun: say("орудие", "gun"), shields: say("щиты", "shields") };
          postsEl.textContent = say("ПОСТЫ ", "POSTS ") + ["helm", "radar", "gun", "shields"].map((id) => {
            const p = D.postPower(id);
            return names[id] + " " + (manned[id] < 0 ? "—" : p <= 0 ? "✕" : Math.round(p * 100) + "%" + "★".repeat(D.postSkill?.(id) || 0));
          }).join(" · ")
            + (manned.shields >= 0 ? " · " + say("прикрыт ", "covered ") + ROOM_NAMES[shieldFocusLocal] : "")
            + (manned.gun >= 0 ? " · " + say("прицел ", "aim ") + Math.round(gunAim.yaw * 60) + "° / " + Math.round(gunAim.pitch * 60) + "°" : "");
        }
      }
      const calicoHelm=D?.shipInfo?.().id==="calico-evac";
      const pilotId=calicoHelm&&helmOwner>=0?(fromCalico?entry.crewId:window.BCMCalicoVoyageCore?.crewSeatId("calico-evac",helmOwner)):null;
      const pilotReady=!calicoHelm||!!pilotId&&window.BCMCalicoVoyageCore?.rosterFor("calico-evac").some(p=>p.id===pilotId&&p.post==="pilot")&&!D.crewSurvival?.(pilotId)?.incapacitated&&(D.systemPower?.("helm")??1)>0;
      if(helmOwner>=0)course=null;
      const activeHelmInput = helmOwner >= 0 && pilotReady && Math.abs(players[helmOwner].x - (calicoHelm?(D.part("helm")?.x??-4.75):-4.75)) < 0.8 ? inputs[helmOwner] : null;
      // Alone over the flight: the ship's own pilot holds the speed it had while you work below; the mouse still steers.
      if(inset&&!companion&&helmOwner<0){
        const ready=window.BCMCalicoVoyageHost?.helmStatus?.(entry.shipId,{english:en})?.ready!==false;
        window.BCMHullHelmState={engaged:ready,pilotReady:ready,thrust:ready?cruise:0,yaw:0};
      }else if(!calicoHelm&&helmOwner<0){
        course=course||holdCourse();
        window.BCMHullHelmState={engaged:true,pilotReady:true,thrust:course.thrust,yaw:0};
      }else window.BCMHullHelmState = {
        engaged: !!activeHelmInput,pilotReady,
        skill: activeHelmInput ? postSkill(helmOwner,"helm") : 0,
        thrust: activeHelmInput ? Number(activeHelmInput.dy) || 0 : 0,
        yaw: activeHelmInput ? Number(activeHelmInput.dx) || 0 : 0
      };

      // F: repair the part the crew member stands at (ship core: a breach costs a toolkit to close, a system one
      // toolkit per 50; without toolkits only a temporary patch). The pilot at the helm cannot.
      const mending = [];
      const worked = new Set();
      const repairWorkers = new Set();
      players.forEach((player, index) => {
        if (!inputs[index].repair || index === helmOwner || postOf(index) || !D) { repairTargets[index] = null; return; }
        let target = repairTargets[index] && D.part(repairTargets[index]);
        if (!D.canReach(target, player.x, player.y)) {
          target = D.partAt(player.x, player.y);
          if (target && globalThis.BCMHoldSide?.ok?.(target)===false) target = null;
          repairTargets[index] = target?.id || null;
        }
        // T2: a continuous weld can finish the paired plate in this section.
        // Releasing repair clears the target. Never spend kits on a nearby system.
        if(player.chainPlates&&target?.kind==="plate"&&target.condition>=100&&!target.breach){
          const next=D.ship().parts.find(p=>p.room===target.room&&p.kind==="plate"&&
            p.id!==target.id&&(p.breach>0||p.condition<100)&&!worked.has(p.id)&&D.canReach(p,player.x,player.y));
          if(next){target=next;repairTargets[index]=next.id;}
        }
        if (!target || (target.condition >= 100 && !target.breach)) {
          const mended=pipeLife?.mendAt(player.x,dt);
          if(Number.isFinite(mended)){notifyStatus(mended>=1?say("Труба починена, вода собрана","The pipe is mended, the water is mopped up"):say("Чиню трубу ","Mending the pipe ")+Math.round(mended*100)+"%",mended>=1?2200:400);return;}
          const cleared=pipeLife?.unclogAt(player.x,dt);
          if(Number.isFinite(cleared)){notifyStatus(cleared>=1?say("Туалет снова работает","The toilet works again"):say("Прочищаю туалет ","Clearing the toilet ")+Math.round(cleared*100)+"%",cleared>=1?2200:400);return;}
          if (!target) notifyStatus(say("Здесь нечего чинить: подойди к обшивке или к системе", "Nothing to repair here: go to a hull plate or a system"), 1400);
          return;
        }
        if (worked.has(target.id)) return;
        worked.add(target.id);
        const r = D.repair(target.id, dt*(toolboxNear(player,index)?TOOLBOX_SPEED:1));
        if (r) { repairWorkers.add(index); mending.push({ part: target, r, index }); }
      });
      // Pointer emergency work has already been applied by the shared scheduler.
      if (pointerInteraction && pointerInteraction.action === "repair" && D && pointerInteraction.partId) {
        const target = D.part(pointerInteraction.partId);
        const index = pointerInteraction.playerIndex, player = players[index];
        const r = target && player && !player.recovering && !player.survival?.read()?.incapacitated && index !== helmOwner && !postOf(index) && !emergencyWorkers.has(index)&&!towing.has(index)&&!repairWorkers.has(index)&& D.canReach(target, player.x, player.y) && !worked.has(target.id)
          ? D.repair(target.id, dt*(toolboxNear(player,index)?TOOLBOX_SPEED:1)) : null;
        if (r) { worked.add(target.id); mending.push({ part: target, r, index }); }
      }
      const activities=new Map(emergencyActions.filter(a=>a.action==="pump"||a.action==="suppress").map(a=>[a.index,a.action]));
      for(const m of mending)if(m.r.stage!=="needs-toolkit"&&m.r.stage!=="done")activities.set(m.index,"repair");
      players.forEach((player,index)=>{
        const visual=holdCrewVisualState(player,visualBefore[index],dt,water[roomAt(player.x)],activities.get(index),towing.has(index)||!!(sharedCargo&&index===0&&sharedCargo.view().some(i=>i.carried)));
        player.facing=visual.facing;
        const crewCore=window.BCMCrewCore;
        if(index===0&&poseHeroModel(player,dt))return;
        if(!player.sprite)return;
        if(crewCore?.applyCrewFigure){
          crewCore.applyCrewFigure(THREE,player.sprite,player.legs,{...visual,crew:player.crew,index},dt,{
            texture:player.texture,height:1.42,feetY:player.y-.34,
            place:(along,y)=>({x:player.x+along,y,z:.82+index*.015})
          });
        }else if(crewCore?.applyPlatformSprite){
          crewCore.applyPlatformSprite(player.sprite,{...visual,crew:player.crew,index,y:player.y+.16},dt);
          player.sprite.position.x=player.x;player.sprite.position.z=.82+index*.015;
        }else player.sprite.position.set(player.x,player.y+.16,.82+index*.015);
      });
      // The status line: what is being worked on, else what is broken worst, else the ship is whole.
      const fx = D ? D.effects(true) : null;
      const kits = D ? D.cargo(true).toolkits : 0;
      const walletLeft = D ? D.walletLeft() : 0;
      const broken = D ? D.ship().parts.filter((p) => p.condition < 100 || p.breach > 0).sort((a, b) => (b.breach - a.breach) || (a.condition - b.condition)) : [];
      showWork(mending);
      progressEl.hidden = !mending.length;
      if (mending.length) {
        const m = mending[0];
        progressEl.value = Math.max(0, Math.min(1, m.r.progress));
        progressEl.dataset.part = m.part.id;
        progressEl.dataset.stage = m.r.stage;
        const pct = Math.round(m.r.progress * 100);
        status.textContent = m.r.stage === "closing" ? say("Завариваю пробоину: ", "Closing the breach: ") + m.part.name + " " + pct + "%"
          : m.r.stage === "patching" ? say("Нет toolkits: временная заплата на ", "No toolkits: a temporary patch on ") + m.part.name + " " + pct + "%"
          : m.r.stage === "welding" ? say("Сварка: ", "Welding: ") + m.part.name + " " + Math.round(m.r.condition) + "%"
          : m.r.stage === "fixing" ? say("Ремонт: ", "Repairing: ") + m.part.name + " " + Math.round(m.r.condition) + "%"
          : m.r.stage === "needs-toolkit" ? say("Нужен toolkit: ", "A toolkit is needed: ") + m.part.name + " " + Math.round(m.r.condition) + "%"
          : say("Готово: ", "Done: ") + m.part.name;
        // The hold is empty and the work goes on: say whose toolkits are counted now.
        if (!kits && walletLeft && (m.r.stage === "closing" || m.r.stage === "welding" || m.r.stage === "fixing")) status.textContent += say(" · в счёт кошелька", " · on the wallet's count");
      } else if (broken.length) {
        const w = broken[0];
        status.textContent = say("Корпус ", "Hull ") + Math.round(fx.hull) + "%. " + (w.breach > 0
          ? say("Пробоина: ", "Breach: ") + w.name
          : say("Повреждено: ", "Damaged: ") + w.name + " " + Math.round(w.condition) + "%") + repairGuide(w)
          + (helmOwner >= 0 && players.length < 2 ? say(" Сначала отпусти штурвал ({post}).", " Release the helm first ({post}).") : "");
      } else {
        status.textContent = say("Корабль цел. Toolkits в трюме: ", "The ship is whole. Toolkits in the hold: ") + kits;
      }
      if(!mending.length&&emergencyActions.length){
        const work=emergencyActions[0],r=D.ship().rooms[work.room];
        status.textContent=work.action==="suppress"?say("Тушение · запас ","Fire suppression · charge ")+Math.round(100*r.suppressant/D.SUPPRESSION_CAP)+"%":
          work.action==="pump"?say("Ручная откачка воды","Manual pumping"):
          say("Огнетушитель пуст · изолируй отсек, пока огонь не погаснет","Suppressant depleted · isolate compartment until fire dies");
      }
      won = !broken.length;
      const survival=players.map(player=>player.survival?.read());
      oxEl.textContent=survival.map((v,i)=>"P"+(i+1)+" O2 "+(v?Math.ceil(v.airSeconds)+"s · HP "+Math.ceil(v.health):"—")).join(" / ")+" · "+air.map(a=>Math.round(a*100)).join("/");
      oxEl.style.color=survival.some(v=>v&&(v.airSeconds<10||v.incapacitated))||air.some(a=>a<.3)?"#ffad83":"#c4d2d9";
      if(!mending.length){
        if(players.some(p=>p.recovering))status.textContent=players[0].recovering?say("Герой приходит в себя","The hero is coming round"):say((players.find(p=>p.recovering).name||"Crew")+" лежит · подойди и уведи в отсек с воздухом",(players.find(p=>p.recovering).name||"Crew")+" is down · walk him to a room with air");
        else if(survival.some(v=>v&&v.airSeconds<=0))status.textContent=say("Воздух кончился. Уйди в отсек с воздухом и заделай пробоину.", "Oxygen depleted. Get to a compartment with air and close the breach.");
      }
      // The game's own toolkits and the wallet's are two counts with two labels (IDEA-160, D3).
      walletEl.hidden = !(D && D.cargo(true).wallet > 0);
      if (!walletEl.hidden) walletEl.textContent = say("КОШЕЛЁК: TOOLKIT ", "WALLET: TOOLKIT ") + walletLeft + "/" + D.cargo(true).wallet;
      const box=toolbox();
      weldEl.textContent = say("В ТРЮМЕ: TOOLKITS ", "HOLD: TOOLKITS ") + kits + (box?box.carried?say(" в руках"," in hand"):toolboxNear(players[0],0)?say(" рядом"," near"):" "+(box.x<players[0].x?"←":"→"):"")
        + (fx ? " · HP " + Math.round(D.hp()) + "/" + Math.round(D.maxHp()) + " · " + say("КОРПУС ", "HULL ") + Math.round(fx.hull) + "%" : "");
      const activeReload = Math.max(reloadProgress[0], reloadProgress[1]);
      if (ammoEl) ammoEl.textContent = say("БОЕЗАПАС ", "AMMO ") + ammo + "/" + maxAmmo + (activeReload > 0 ? " · " + say("ЗАРЯДКА ", "RELOADING ") + Math.round(activeReload / 1.05 * 100) + "%" : "");
      const flightEl = root.querySelector("[data-hull-flight]");
      if (flightEl) flightEl.textContent = course ? say("БЕЗ РУЛЕВОГО · ДЕРЖИТ ХОД ", "NO HELMSMAN · HOLDS SPEED ") + Math.round(course.speed * 100) + "%" : say("ТЯГА ", "THRUST ") + Math.round(enginePower * 100) + "% · " + say("КУРС ", "HEADING ") + Math.round(flightHeading * 45) + "°";
      waters.forEach((mesh, index) => {
        const depth = Math.max(0.04, water[index] * 3.15);
        mesh.scale.y = depth;
        mesh.position.y = floor + depth / 2;
      });
      repairState.sync();
      root._drawSystemState?.(now);root._paintRoomLights?.(now);
      // Breaches where they are (low and high plates); a patched one in amber. Systems: a lamp green to red.
      if (D) {
        D.ship().parts.forEach((p) => {
          const mesh = partMeshes[p.id];
          if (!mesh) return;
          if (p.kind === "plate") {
            mesh.visible = p.condition < 100 || p.breach > 0 || p.patched;
            const leakFlow=D.breachFlow?.(p.id)||0;
            mesh.material.color.setHex(p.patched ? 0xffb347 : leakFlow>.12&&Math.sin(now*.018)>0 ? 0x9bdcff : p.breach > 0 ? 0xff6555 : 0xe7bd65);
            mesh.material.opacity=leakFlow>.12?.95:.72;
            mesh.scale.setScalar((0.5 + p.breach * 1.4) * (0.9 + Math.sin(now * 0.008 + p.x) * 0.08));
          } else {
            const k=p.condition/100,tripped=!!D.breakerStatus?.(p.id)?.tripped;
            mesh.material.color.setRGB(tripped?1:1-k*.6,tripped?.62:.25+k*.6,.25);
            mesh.material.emissive.setRGB(tripped?.55:(1-k)*.6,tripped?.18:k*.35,.05);
          }
        });
        ventMeshes.forEach((wheel,i)=>wheel.material.color.setHex(D.ship().rooms[i].ventOpen?0x69d39a:0xffa14a));
        airShades.forEach((shade, i) => { shade.material.opacity = Math.max(0, 0.24 - air[i] * 0.24); });
        dressHold(THREE);
        D.ship().parts.forEach((p) => {
          const sprite = kitSprites[p.id];
          if(p.kind==="system"&&partMeshes[p.id])partMeshes[p.id].visible=!sprite;
          if (!sprite || p.kind !== "system") return;
          const k=Math.max(0,Math.min(1,p.condition/100));
          const tripped=!!D.breakerStatus?.(p.id)?.tripped;
          sprite.material.color.setRGB(tripped?1:.45+k*.55,tripped?.62:.3+k*.7,tripped?.20:.3+k*.7);
          if (partMeshes[p.id]) partMeshes[p.id].visible = false;
        });
      }
      // Spread the active subset over the whole compartment instead of
      // bunching the first N particles at its left edge. Inactive meshes
      // retain their allocation but perform no transform/material work.
      function particleLane(room, index, count, margin) {
        return room.x0 + margin + (index + .5) / Math.max(1,count) * Math.max(0,room.x1-room.x0-2*margin);
      }
      smokeParticles.forEach((puff) => {
        const level = smoke[puff.roomIndex];
        const activeCount = level > 0.012 ? Math.min(puff.particleCount, Math.max(7, Math.ceil(level * puff.particleCount * 2.1))) : 0;
        puff.mesh.visible = puff.roomParticleIndex < activeCount;
        if (!puff.mesh.visible) return;
        const cycle = ((now * 0.00012 + puff.phase) % 1 + 1) % 1;
        puff.mesh.position.x = particleLane(rooms[puff.roomIndex],puff.roomParticleIndex,activeCount,.22) + Math.sin(now * 0.0011 + puff.phase) * (0.07 + level * 0.2);
        puff.mesh.position.y = floor + 0.18 + cycle * 2.65;
        puff.mesh.scale.setScalar(0.8 + level * 1.7);
        puff.mesh.material.opacity = Math.min(0.48, 0.13 + level * 0.58) * (0.78 + Math.sin(now * 0.003 + puff.phase) * 0.16);
      });
      waterBubbles.forEach((bubble) => {
        const level = water[bubble.roomIndex];
        const activeCount = level > 0.01 ? Math.min(bubble.particleCount, Math.max(6, Math.ceil(level * bubble.particleCount * 2.2))) : 0;
        bubble.mesh.visible = bubble.bubbleIndex < activeCount;
        if (!bubble.mesh.visible) return;
        const surface = floor + Math.max(0.06, level * 3.15);
        const height = Math.max(0.06, surface - floor - 0.035);
        const cycle = ((now * (0.00038 + level * 0.00026) + bubble.phase) % 1 + 1) % 1;
        bubble.mesh.position.x = particleLane(rooms[bubble.roomIndex],bubble.bubbleIndex,activeCount,.18) + Math.sin(now * 0.002 + bubble.phase * 7) * (0.035 + level * 0.08);
        bubble.mesh.position.y = floor + 0.035 + cycle * height;
        bubble.mesh.scale.setScalar(0.5 + level * 1.8 + (bubble.bubbleIndex % 4) * 0.12);
      });
      flames.forEach(({group,tongues,roomIndex})=>{
        const level=fire[roomIndex];group.visible=level>.015;
        if(!group.visible)return;
        tongues.forEach(({outer,inner},i)=>{
          const flicker=.85+.15*Math.sin(now*.014+i*2.1);
          outer.scale.set(.7+level*.5,(.2+level*1.5)*flicker,1);
          inner.scale.set(outer.scale.x*.48,outer.scale.y*.65,1);
          outer.material.opacity=.35+level*.55;inner.material.opacity=.4+level*.5;
        });
      });
      if(D){
        if(root._cabinLight)root._cabinLight.intensity=.10+.75*D.electricalPower();
        if(root._keyLight)root._keyLight.intensity=.2+.7*D.electricalPower();
        doorMeshes.forEach(({panel,lamp,streaks,streakMat},i)=>{
          const open=D.ship().bulkheads[i].open;
          panel.scale.y+=((open ? .06 : 1)-panel.scale.y)*Math.min(1,dt*10);
          panel.position.y=floor+(2.65*(1-panel.scale.y));
          const flow=Math.abs(D.ship().bulkheads[i].flow||0);
          lamp.material.color.setHex(open?(flow>.12?(Math.sin(now*.018)>0?0xeffaff:0x53aaff):0x64dba0):0xffa442);
          const direction=Math.sign(D.ship().bulkheads[i].flow||0),active=open&&flow>.12;
          streakMat.opacity=active?Math.min(.65,(flow-.12)*.36):0;
          streaks.forEach((mesh,j)=>{
            mesh.visible=active;if(!active)return;
            const phase=((now*.001*(.6+Math.min(2,flow))+j*.137)%1);
            mesh.position.set(D.DOOR_X[i]+direction*(phase*2.4-1.2),floor+.42+(j%4)*.49,.9+(j%2)*.08);
            mesh.scale.x=.7+Math.min(2,flow)*.5;mesh.scale.y=.6+Math.sin(phase*Math.PI)*.4;
          });
        });
      }
      const currentDeckRoom=deckMap?.(players[0].x);
      if (hazardsEl) {
        const room=roomAt(players[0].x);
        const temperature=D?.ship().rooms[room].temperatureC,co2=D?.ship().rooms[room].co2;
        const gas=D?.gasAt?.(room,.65);
        const gasDetail=gas?Math.round(gas.pressureKPa)+" kPa · O₂ "+(gas.fractions.O2*100).toFixed(1)+"% · CO₂ "+(gas.fractions.CO2*100).toFixed(1)+"%"+Object.entries(gas.fractions).filter(([k,v])=>!["N2","O2","Ar","CO2"].includes(k)&&v>.0001).map(([k,v])=>" · "+k+" "+(v*100).toFixed(2)+"%").join("")+" · ":(Number.isFinite(co2)?"CO₂ "+(co2*100).toFixed(1)+"% · ":"");
        const detail=(D?say("ВЕНТ ","VENT ")+(D.ship().rooms[room].ventOpen?"○":"■")+" · ":"")+gasDetail+(Number.isFinite(temperature)?Math.round(temperature)+"°C · ":"")+say("ВОДА ","WATER ")+Math.round(water[room]*100)+"% · "+say("ДЫМ ","SMOKE ")+Math.round(smoke[room]*100)+"% · "+say("ОГОНЬ ","FIRE ")+Math.round(fire[room]*100)+"%";
        hazardsEl.textContent=(currentDeckRoom||ROOM_NAMES[room])+" · "+detail+(D?" · "+say("ШИНА ","BUS ")+Math.round(D.electricalPower()*100)+"% · "+say("ОГНЕТУШИТЕЛЬ ","SUPPRESSANT ")+Math.round(100*D.ship().rooms[room].suppressant/D.SUPPRESSION_CAP)+"% · "+say("ПЕРЕБОРКИ ","HATCHES ")+D.ship().bulkheads.map(b=>b.open?(Math.abs(b.flow||0)>.12?(b.flow>0?"→":"←"):"○"):"■").join("/"):"");
        const isolated=D?D.ship().parts.filter(p=>p.kind==="system"&&p.room===room&&D.breakerStatus?.(p.id)?.tripped):[];
        if(isolated.length)hazardsEl.textContent+=" · "+say("АВТОМАТЫ ВЫКЛ: ","BREAKERS OFF: ")+isolated.map(p=>p.id).join(", ")+" · X";
        hazardsEl.style.color=fire[room]>.45||smoke[room]>.65||temperature>45||temperature<5||gas?.unsafe||co2>=.03||isolated.length?"#ffad83":"#c4d2d9";
      }
      // The old training seam in the middle is gone (IDEA-045): breaches are on the plates now.
      if (breach) breach.visible = false;
      if (!mending.length && now < actionStatusUntil && actionStatus) status.textContent = actionStatus;
      if(lost>=0&&!mending.length)status.textContent="P"+(lost+1)+" · "+say("Нет связи с геймпадом","Controller disconnected");
      if(actionDescription&&status.textContent===actionStatus)status.setAttribute("aria-description",actionDescription);
      else status.removeAttribute("aria-description");
      if(status.textContent.includes("{"))status.textContent=controlHint(status.textContent,hintSeat);
      moveParty?.(dt);paintGases?.(now);stepVisitors(dt);stepVisit(now,assignedPads[0]);
      if (root._paint) root._paint();
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  // The flight's own R3 check sees the same press on the same frame: it asks here not to reopen the hold.
  window.BCMHullDive = { open: open, close: close, closedByPadRecently: () => performance.now() - padClosedAt < 600 };
})();
