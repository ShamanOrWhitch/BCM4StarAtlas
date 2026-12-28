(() => {
  "use strict";

  const core = window.BCMCalicoVoyageCore;
  const host = window.BCMCalicoVoyageHost;
  // Owner 19.12 (live): "[object ProgressEvent]" in the hold. Autoptimize serves this file from
  // wp-content/cache/autoptimize/, so paths relative to the script went to wp-content/cache/mesh/... (404).
  // Resolve from the plugin's own asset URL (BCMMiniSimConfig.gltfLoaderUrl lives in assets/js/).
  const voyageOwnURL = document.currentScript.src;
  const voyageBase = () => {
    const g = window.BCMMiniSimConfig && window.BCMMiniSimConfig.gltfLoaderUrl;
    try { if (g) return new URL("calico-voyage.js", new URL(g, location.href)).href; } catch (e) {}
    return voyageOwnURL;
  };
  if (!core || !host) return;
  const crewArt = ["one_eye_robot", "spherical_robot", "hooded_traveller"].map(name =>
    new URL("../mesh/twinsun_characters_test/" + name + "_blockout.png", voyageBase()).href);
  const roles = { bridge: "helm", power: "engine", cargo: "crates", turret: "gun", workshop: "pump", medbay: "medical" };
  const ru = {
    bridge: "Мостик", power: "Реактор", cargo: "Трюм", turret: "Турель", workshop: "Мастерская", medbay: "Лазарет",
    engineer: "Инженер", quartermaster: "Снабженец", gunner: "Стрелок",
    helm: "Взять штурвал", warp: "Открыть Warp", buy: "Купить руду", sell: "Продать руду",
    fire: "Залп по перехватчику", repair: "Ремонт корпуса", emergency: "Аварийное восстановление",
    credits: "Кредиты", ore: "Руда", hull: "Корпус", charge: "Заряд турели",
    food:"Еда", water:"Питьевая вода", scrap:"Лом", filter:"Фильтры", buyScrap:"Купить лом", salvageScrap:"Выход в скафандре: лом", refillSuit:"Заправить баллоны", craftFilter:"Фильтр: лом + вода", installFilter:"Установить фильтр", filterActive:"Активен", eat:"За едой", drink:"За водой", buyFood:"Купить еду", buyWater:"Купить воду", rest:"Отдыхает", fatigue:"Истощение: скорость −30%, меткость −50%",fatigueMiss:"Промах: стрелки истощены.",salvageDone:"Экипаж вернулся со шлюза: +1 лом в трюме.",salvageNoAir:"Баллоны пусты — заправьте в порту.",salvageStripped:"Здесь лом уже собран — летите в другой сектор.",salvageHoldFull:"Трюм полон — переработайте лом в фильтры.",wreckLayer:{fittings:"оснастка",systems:"системы",plates:"плиты корпуса"},wreckDone:"Обломок разобран до каркаса — летите к другому.",
    home: "ONI CSS", opus: "Орбита Opus", flight: "Сектор", dock: "Перед вылетом",
    buying: "Купи руду у ONI CSS. Затем проложи Warp к Opus (−41, 30).",
    homeBound: "Рейс завершён. Вернись к ONI CSS за следующей партией.",
    carrying: "Руда в трюме. Следующая точка — Opus (−41, 30).",
    selling: "Продай руду на Opus. С каждой второй единицей цена падает, со временем растёт снова.",
    marketTitle: "Рынок руды", marketStock: "на складе", marketVein: "в залежи", marketDry: "залежь пуста, идёт разведка", marketPay: "платит", marketAsk: "просит", marketNone: "руды нет", marketFull: "склад полон",
    dockEmpty: "На складе ONI CSS нет руды. Подожди добычу или разведку новой залежи.",
    portFull: "Склад Opus полон. Подожди, пока руду израсходуют.",
    combat: "Перехватчик атакует. Отправь стрелка к турели и дай залп после зарядки.",
    wreck: "Корпус уничтожен. Физический корпус восстанавливается в трюме; резервный — ограниченным аварийным действием.",
    unfitted: "Трюму нужно питание. Проверь генератор, реле и склад в «Оснащении».",
    reactorIdle: "Отправь члена экипажа в реактор, чтобы запитать корабль.",
    holdIdle: "Назначь члена экипажа в трюм для работы с грузом.",
    pilot: "Сядь за штурвал Calico Evac, чтобы начать рейс из ONI CSS.",
    offRoute: "Найди на карте Warp ONI CSS или Opus. Торговые операции доступны в этих секторах.",
    crew: "Выбери члена экипажа, затем укажи отсек на палубе.",
    blocked: "Переход пока недоступен. Закончи текущий манёвр.",
    autoCrew:"Автономный режим", manualCrew:"Ручные команды", jobNames:{food:"За едой",water:"За водой",rest:"Восстановление",return:"Возврат на пост",duty:"Рабочий пост"},
    move: "Идёт", idle: "На посту", threat: "Перехватчик",
    phaseNames:{docked:"Стоянка",voyage:"Рейс",encounter:"Бой",disabled:"Недоступен"},activeTime:"Активное время",airLabel:"Воздух отсека",fireLabel:"Огонь",smokeLabel:"Дым",waterLabel:"Затопление",vacuum:"Недостаточно воздуха",suitLabel:"Резерв воздуха",healthLabel:"Здоровье",evacuation:"Эвакуация в лазарет",needsNames:["Сытость","Вода","Бодрость"]
  };
  const en = {
    bridge: "Bridge", power: "Reactor", cargo: "Cargo hold", turret: "Turret", workshop: "Workshop", medbay: "Medbay",
    engineer: "Engineer", quartermaster: "Quartermaster", gunner: "Gunner",
    helm: "Take the helm", warp: "Open Warp", buy: "Buy ore", sell: "Sell ore",
    fire: "Fire on interceptor", repair: "Repair hull", emergency: "Emergency recovery",
    credits: "Credits", ore: "Ore", hull: "Hull", charge: "Turret charge",
    food:"Food", water:"Drinking water", scrap:"Scrap", filter:"Filters", buyScrap:"Buy scrap", salvageScrap:"EVA: haul scrap", refillSuit:"Refill suit air", craftFilter:"Filter: scrap + water", installFilter:"Install filter", filterActive:"Active", eat:"Fetch food", drink:"Fetch water", buyFood:"Buy food", buyWater:"Buy water", rest:"Resting", fatigue:"Exhausted: speed −30%, accuracy −50%",fatigueMiss:"Miss: turret crew exhausted.",salvageDone:"EVA crew back through the airlock: +1 scrap in the hold.",salvageNoAir:"Suit tanks empty — refill in port.",salvageStripped:"Scrap here already hauled — fly to another sector.",salvageHoldFull:"Hold full — turn scrap into filters first.",wreckLayer:{fittings:"fittings",systems:"systems",plates:"hull plates"},wreckDone:"Wreck stripped to the frame — fly to another.",
    home: "ONI CSS", opus: "Opus orbit", flight: "Sector", dock: "Before departure",
    buying: "Buy ore at ONI CSS. Plot a Warp jump to Opus (−41, 30).",
    homeBound: "Delivery complete. Return to ONI CSS for another shipment.",
    carrying: "Ore aboard. Next stop: Opus (−41, 30).",
    selling: "Sell ore at Opus. Every second unit lowers the price, time raises it again.",
    marketTitle: "Ore market", marketStock: "in stock", marketVein: "in the vein", marketDry: "vein is dry, survey under way", marketPay: "pays", marketAsk: "asks", marketNone: "no ore", marketFull: "store is full",
    dockEmpty: "ONI CSS has no ore in stock. Wait for the miners or for a new vein.",
    portFull: "The Opus store is full. Wait until some ore is used up.",
    combat: "Interceptor incoming. Send your gunner to the turret and fire when charged.",
    wreck: "Hull disabled. Use Hull Dive for physical repairs; fallback recovery has a limited separate action.",
    unfitted: "Cargo needs power. Check the generator, relays and storage in Outfitting.",
    reactorIdle: "Send a crew member to the reactor to restore power.",
    holdIdle: "Assign a crew member to the cargo hold to handle the shipment.",
    pilot: "Take the helm of Calico Evac to depart from ONI CSS.",
    offRoute: "Find ONI CSS or Opus on the Warp chart. Trade is available in those sectors.",
    crew: "Select a crew member, then select a room on the deck.",
    blocked: "Finish the current maneuver before leaving this view.",
    autoCrew:"Autonomous crew", manualCrew:"Manual orders", jobNames:{food:"Fetching food",water:"Fetching water",rest:"Resting",return:"Returning to duty",duty:"Duty"},
    move: "En route", idle: "On station", threat: "Interceptor",
    phaseNames:{docked:"Docked",voyage:"Voyage",encounter:"Encounter",disabled:"Disabled"},activeTime:"Active time",airLabel:"Compartment air",fireLabel:"Fire",smokeLabel:"Smoke",waterLabel:"Flooding",vacuum:"Unsafe air",suitLabel:"Air reserve",healthLabel:"Health",evacuation:"Medbay evacuation",needsNames:["Satiety","Water","Energy"]
  };


  // A visual adapter only: seat identity and positions still belong to the
  // actual voyage session. All clones share their species' GLB buffers.
  function voyageCrewModel(species) {
    const key=String(species||"").toLowerCase();
    if(key.includes("high"))return {file:"high/high_prototype_jointed.glb",height:.95};
    if(key.includes("punaab")||key.includes("profound"))return {file:"profound/profound_prototype_jointed.glb",height:.95};
    if(key.includes("ustur"))return {file:"ustur/ustur_prototype_jointed.glb",height:1.7};
    if(key.includes("mierese"))return {file:"mierese/mierese_prototype_jointed.glb",height:1.66};
    if(key.includes("sogmian"))return {file:"sogmian/trandor_prototype_jointed.glb",height:2.05};
    if(key.includes("victorn")||key.includes("dread"))return {file:"human/ja_victorn_prototype_jointed.glb",height:1.84};
    return {file:"human/hahnemann_prototype_jointed.glb",height:1.78};
  }
  function voyageCrewProfile(shipId,index,selection) {
    if(selection?.shipId!==shipId||!Array.isArray(selection.players))return null;
    return selection.players.find(p=>p&&p.shipSeat===index)||null;
  }
  // The chosen crew, or the default one with the same rights: names, abilities and characters.
  const crewAboard=shipId=>window.BCMCrewCore?.crewAboard?.(shipId)||window.BCMMiniCrewSelection;
  // Anchor the badge to the actual animated head/helmet of this GLB.
  // A world AABB of the entire rotated body is not a head position.
  function crewHeadAnchor(T,body){
    let head=null,helmet=null;
    body.traverse(n=>{
      if(!head&&/^head(?:_\d+)?$/i.test(n.name))head=n;
      if(!helmet&&/^helmet(?:_\d+)?$/i.test(n.name))helmet=n;
    });
    const parent=head||helmet||body;
    body.updateWorldMatrix(true,true);
    let box=new T.Box3().setFromObject(parent);
    if(box.isEmpty())box=new T.Box3().setFromObject(body);
    const top=box.getCenter(new T.Vector3());top.y=box.max.y;
    const anchor=new T.Object3D();anchor.name="crew-head-label-anchor";
    anchor.position.copy(parent.worldToLocal(top));parent.add(anchor);
    return anchor;
  }
  function voyageCrewYaw(dx,dy,previous=0) {
    return Math.hypot(dx,dy)>.001?Math.atan2(dx-dy*.67,dx*.40+dy*.60):previous;
  }
  function voyagePoseJoints(joints,pose,stride) {
    for(const j of joints){
      const left=j.side==="L", p=pose||{};
      const a=j.kind==="thigh"?(left?p.hipL:p.hipR):
        j.kind==="shin"?(left?p.kneeL:p.kneeR):
        j.kind==="foot"?-(left?p.footL:p.footR):
        j.kind==="upper_arm"?(left?p.armL:p.armR):
        j.kind==="forearm"?-Math.abs(left?p.armL||0:p.armR||0)*.65:0;
      j.node.rotation.x=j.rest-(Number(a)||0)*stride;
    }
  }

  function createVoyageCrewModels() {
    let renderer=null,scene=null,camera=null,THREE=null,loaderPromise=null,failed=false,disposed=false;
    let rw=0,rh=0,last=0;
    const assets=new Map(),models=new Map();
    const MAX_LIVE=24;
    function disposeAsset(root) {
      const geometries=new Set(),materials=new Set(),textures=new Set();
      root?.traverse(o=>{
        if(o.geometry)geometries.add(o.geometry);
        for(const m of (Array.isArray(o.material)?o.material:[o.material])){
          if(!m)continue;materials.add(m);
          for(const v of Object.values(m))if(v?.isTexture)textures.add(v);
        }
      });
      textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
    }
    function ensure() {
      if(failed||disposed)return false;
      if(renderer)return true;
      THREE=window.THREE;
      if(!THREE?.WebGLRenderer)return false;
      try{
        renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
        renderer.setPixelRatio(1);renderer.setClearColor(0x000000,0);
        if(THREE.sRGBEncoding!==undefined)renderer.outputEncoding=THREE.sRGBEncoding;
        scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,4000);
        camera.position.z=2000;
        scene.add(new THREE.HemisphereLight(0xf5faff,0x495963,1.15));
        const key=new THREE.DirectionalLight(0xfff1db,1.15);key.position.set(-2,5,6);scene.add(key);
        renderer.domElement.addEventListener("webglcontextlost",e=>{e.preventDefault();failed=true;});
        return true;
      }catch(e){failed=true;return false;}
    }
    function loader() {
      if(loaderPromise)return loaderPromise;
      loaderPromise=new Promise((resolve,reject)=>{
        if(THREE.GLTFLoader){resolve(new THREE.GLTFLoader());return;}
        const script=document.createElement("script");
        script.src=window.BCMMiniSimConfig?.gltfLoaderUrl||new URL("GLTFLoader.js",voyageBase()).href;
        script.onload=()=>THREE.GLTFLoader?resolve(new THREE.GLTFLoader()):reject(Error("GLTFLoader"));
        script.onerror=()=>reject(Error("GLTFLoader"));document.head.appendChild(script);
      });
      return loaderPromise;
    }
    function asset(spec) {
      if(assets.has(spec.file))return assets.get(spec.file);
      const entry={root:null,failed:false};assets.set(spec.file,entry);
      if(spec.crew){
        // The person of the NFT itself, the same for every wallet (BCMCrewCore.crewSolid). Until it is built the race model stands in.
        window.BCMCrewCore.crewSolid(spec.crew,{lite:true}).then(figure=>{
          if(disposed||failed)return;
          const root=window.BCMCrewCore.crewSolidModel(THREE,figure);
          entry.root=root;entry.solid=true;entry.minY=0;entry.cx=0;entry.cz=0;entry.height=figure.height;
        }).catch(()=>{entry.failed=true;});
        return entry;
      }
      loader().then(l=>new Promise((resolve,reject)=>l.load(
        new URL("../mesh/characters 3d/"+spec.file,voyageBase()).href,resolve,undefined,reject
      ))).then(gltf=>{
        if(disposed||failed){disposeAsset(gltf.scene);return;}
        const root=gltf.scene;
        window.BCMCrewCore?.paintCrewModel?.(root,true);
        root.updateMatrixWorld(true);
        const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());
        if(!(size.y>.001)){disposeAsset(root);entry.failed=true;return;}
        entry.root=root;entry.minY=box.min.y;entry.cx=(box.min.x+box.max.x)*.5;
        entry.cz=(box.min.z+box.max.z)*.5;entry.height=size.y;
      }).catch(()=>{entry.failed=true;});
      return entry;
    }
    function remove(id) {
      const old=models.get(id);if(!old)return;
      scene.remove(old.anchor);models.delete(id);
    }
    // Two seats with the same card, or a card that cannot be built: the race model.
    function personSpec(id,profile,base) {
      const source=window.BCMCrewCore?.crewSolidSource?.(profile);if(!source?.number)return base;
      const file="nft:"+source.number;for(const [other,m] of models)if(other!==id&&m.file===file)return base;
      const spec={file,height:base.height,crew:profile},entry=asset(spec);return entry.root?spec:base;
    }
    function actor(id,spec) {
      let model=models.get(id);
      if(model&&model.file!==spec.file){remove(id);model=null;}
      if(model)return model;
      const entry=asset(spec);if(!entry.root)return null;
      const anchor=new THREE.Group(),tilt=new THREE.Group(),turn=new THREE.Group();
      // A person of an NFT is one of a kind: the model itself goes on stage, its skirt moves with its own legs.
      const mesh=entry.solid?entry.root:entry.root.clone(true),joints=[];
      for(const side of ["L","R"])for(const kind of ["thigh","shin","foot","upper_arm","forearm","hand"]){
        const node=mesh.getObjectByName(kind+"_"+side);
        if(node)joints.push({node,kind,side,rest:node.rotation.x});
      }
      mesh.position.set(-entry.cx,-entry.minY,-entry.cz);
      turn.add(mesh);tilt.add(turn);anchor.add(tilt);scene.add(anchor);
      tilt.rotation.x=.56;
      model={anchor,tilt,turn,joints,solid:entry.solid?mesh:null,file:spec.file,baseHeight:entry.height,phase:0,stride:0,yaw:0};
      models.set(id,model);return model;
    }
    function paint(ctx,people,w,h,scale,now,selected,shipId,damage,project) {
      const drawn=new Set();if(!people.length||!ensure())return drawn;
      try{
        const width=Math.max(1,Math.min(1600,Math.round(w))),height=Math.max(1,Math.min(1200,Math.round(h)));
        if(rw!==width||rh!==height){rw=width;rh=height;renderer.setSize(rw,rh,false);}
        camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();
        const dt=last?Math.min(.1,Math.max(0,(now-last)/1000)):1/30;last=now;
        const ranked=people.slice().sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)).slice(0,MAX_LIVE);
        const chosen=new Set(ranked.map(p=>p.id));
        for(const id of models.keys())if(!chosen.has(id))remove(id);
        const selection=crewAboard(shipId);
        const rig=window.BCMCrewRig;
        let depthRank=0;
        for(const p of people){
          if(!chosen.has(p.id))continue;
          const profile=voyageCrewProfile(shipId,p.index,selection),species=profile?.species||profile?.spec||"human";
          const spec=personSpec(p.id,profile,voyageCrewModel(species)),m=actor(p.id,spec);if(!m)continue;
          const q=project(p.x,p.y);
          m.yaw=voyageCrewYaw(p.dx,p.dy,m.yaw);
          const desired=p.moving?1:0;
          m.stride+=(desired-m.stride)*(1-Math.exp(-dt*12));
          const rp=rig?.rigProfile(species,profile?.sex);
          m.phase=rig?.stepPhase(m.phase,dt,rp,p.moving?1:0)||0;
          voyagePoseJoints(m.joints,rig?.walkPose(m.phase,rp),m.stride);
          if(m.solid)window.BCMCrewCore.poseCrewSolid(m.solid);
          m.turn.rotation.y=m.yaw;
          // Depth ranks belong to rendered models, not the unbounded roster.
          m.anchor.position.set(q.x-w/2,h/2-q.y,depthRank++*48);
          const factor=Math.max(8,scale*5.2)*spec.height/1.78/m.baseHeight;
          m.anchor.scale.setScalar(factor);
          const down=!!damage?.crewSurvival?.(p.id)?.incapacitated;
          m.tilt.rotation.z=down?Math.PI*.43:0;
          drawn.add(p.id);
        }
        if(drawn.size){renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,w,h);}
        return drawn;
      }catch(e){failed=true;return new Set();}
    }
    return {paint,dispose(){
      disposed=true;models.clear();
      assets.forEach(a=>disposeAsset(a.root));assets.clear();
      renderer?.dispose();renderer?.forceContextLoss?.();renderer=null;
    }};
  }

  // Comparison is local presentation only, never a session command.
  // Default to the previously shipped 2D figures; don't even allocate WebGL
  // unless the user explicitly chooses the experimental view.
  function createVoyagePresentation(factory) {
    let enabled=false,crewModels=null;
    function release(){if(crewModels){crewModels.dispose();crewModels=null;}}
    return {
      enabled:()=>enabled,
      set(value){enabled=value===true;if(!enabled)release();},
      paint(...args){if(!enabled)return new Set();if(!crewModels)crewModels=factory();return crewModels.paint(...args);},
      release,
      dispose(){enabled=false;release();}
    };
  }

  // Canvas deck: the existing navigable nodes and edges are the source of
  // floor geometry, door openings, room selection and Crew paths.
  function createDeckView(map,session,onPick,onSelect,language){
    const canvas=document.createElement("canvas");
    canvas.className="calico-spatial-deck";canvas.tabIndex=0;
    canvas.setAttribute("aria-label","Voyager deck");
    map.prepend(canvas);
    const ctx=canvas.getContext("2d");
    if(!ctx){canvas.remove();return null;}
    map.classList.add("has-spatial-deck");
    const sizes={bridge:[18,13],medbay:[17,15],turret:[17,15],power:[17,16],workshop:[17,16],cargo:[25,13]};
    const colors={bridge:"#437683",medbay:"#5e778b",turret:"#785c50",power:"#75684b",workshop:"#56716d",cargo:"#656c78"};
    let w=0,h=0,scale=1,ox=0,oy=0,dpr=1,selected=null,damage=null,raf=0,visible=false,last=0;
    const actors=new Map(),floor=document.createElement("canvas"),bg=floor.getContext("2d");
    const crewModels=createVoyagePresentation(createVoyageCrewModels);
    canvas.dataset.crewView="2d";
    canvas.dataset.crewModels="0";
    const project=(x,y,z=0)=>({x:ox+(x-50-(y-50)*.67)*scale,y:oy+((x-50)*.40+(y-50)*.60-z)*scale});
    const pct=(p)=>({x:p.x/w*100,y:p.y/h*100});
    function poly(c,points,fill,stroke){
      c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();
      if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}
    }
    const rect=(x,y,a,b,z=0)=>[[x-a/2,y-b/2],[x+a/2,y-b/2],[x+a/2,y+b/2],[x-a/2,y+b/2]].map(p=>project(...p,z));
    function box(c,x,y,a,b,z,color){
      const p=rect(x,y,a,b),q=rect(x,y,a,b,z);
      poly(c,[p[1],p[2],q[2],q[1]],"#26333b","#18242c");
      poly(c,[p[2],p[3],q[3],q[2]],"#1c2a32","#18242c");
      poly(c,q,color,"#91a4a2");
    }
    function corridor(c,a,b){
      const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1,nx=-dy/l*3.2,ny=dx/l*3.2;
      const p=[[a.x+nx,a.y+ny],[b.x+nx,b.y+ny],[b.x-nx,b.y-ny],[a.x-nx,a.y-ny]];
      poly(c,p.map(q=>project(...q,-1.5)),"#162b35","#18303b");
      poly(c,p.map(q=>project(...q)),"#3c5359","#779095");
      for(let i=3;i<l;i+=4){const t=i/l,x=a.x+dx*t,y=a.y+dy*t;poly(c,[[x+nx,y+ny],[x-nx,y-ny],[x-nx+dx/l*.4,y-ny+dy/l*.4],[x+nx+dx/l*.4,y+ny+dy/l*.4]].map(q=>project(...q)),"#68777b");}
    }
    function wall(c,x1,y1,x2,y2,doors){
      const dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy)||1;
      let start=0;
      const slab=(a,b)=>{
        if(b-a<.1)return;
        const p=project(x1+dx*a,y1+dy*a),q=project(x1+dx*b,y1+dy*b);
        const u=project(x1+dx*a,y1+dy*a,3),v=project(x1+dx*b,y1+dy*b,3);
        poly(c,[p,q,v,u],"#617881","#99adb1");
      };
      for(const t of doors.sort((a,b)=>a-b)){const lo=Math.max(0,t-3.6/l),hi=Math.min(1,t+3.6/l);slab(start,lo);start=Math.max(start,hi);}
      slab(start,1);
    }
    function room(c,id,n){
      const [a,b]=sizes[id],x=n.x,y=n.y;
      poly(c,rect(x,y,a+1,b+1,-1.5),"#192b35","#53717a");
      poly(c,rect(x,y,a,b),colors[id],"#9aadb0");
      for(let i=-a/2+2;i<a/2;i+=3){const p=project(x+i,y-b/2),q=project(x+i,y+b/2);c.strokeStyle="#afc5c322";c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();}
      for(let j=-b/2+2;j<b/2;j+=3){const p=project(x-a/2,y+j),q=project(x+a/2,y+j);c.strokeStyle="#afc5c322";c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();}
      // Back cutaway bulkheads with apertures at each actual corridor intersection.
      const neighbours=core.LINKS.filter(e=>e.includes(id)).map(e=>core.NODES[e[0]===id?e[1]:e[0]]);
      const north=[],west=[];
      for(const m of neighbours){
        const dx=m.x-x,dy=m.y-y;
        if(dy<0){const t=(-b/2)/dy,u=(dx*t+a/2)/a;if(u>=0&&u<=1)north.push(u);}
        if(dx<0){const t=(-a/2)/dx,u=(dy*t+b/2)/b;if(u>=0&&u<=1)west.push(u);}
      }
      wall(c,x-a/2,y-b/2,x+a/2,y-b/2,north);
      wall(c,x-a/2,y-b/2,x-a/2,y+b/2,west);
      // Equipment sits off the center walking lane.
      const side=x+a/2-3,back=y-b/2+3;
      if(id==="bridge"){box(c,side,back,4,4,2,"#63bbbe");box(c,x-a/2+3,back,4,4,2,"#63bbbe");}
      if(id==="power"){box(c,side,back,4,5,4,"#e5ba65");box(c,x-a/2+3,y+3,4,4,3,"#9c815b");}
      if(id==="medbay"){box(c,side,y+1,4,7,1.5,"#a3c8dc");box(c,x-a/2+3,back,4,4,2,"#83a5ad");}
      if(id==="turret"){box(c,side,back,4,4,3,"#b38a6e");box(c,x-a/2+3,y+3,4,4,2,"#9c8373");}
      if(id==="workshop"){box(c,side,y+1,4,8,2,"#9ab7ab");box(c,x-a/2+3,back,4,4,2,"#8a9891");}
      if(id==="cargo"){for(let i=0;i<3;i++)box(c,x-a/2+3+i*4,back,3.4,3.4,2+i%2,"#ac9365");box(c,side,y+2,4,4,2,"#879caf");}
    }
    function resize(){
      const nw=map.clientWidth,nh=map.clientHeight;
      if(!nw||!nh)return false;
      if(w===nw&&h===nh)return true;
      w=nw;h=nh;dpr=Math.min(1.5,window.devicePixelRatio||1);
      canvas.width=floor.width=Math.round(w*dpr);canvas.height=floor.height=Math.round(h*dpr);
      scale=Math.min(w/115,h/83);ox=w*.5;oy=h*.49;
      bg.setTransform(dpr,0,0,dpr,0,0);bg.clearRect(0,0,w,h);
      bg.fillStyle="#07131b";bg.fillRect(0,0,w,h);
      for(let i=0;i<70;i++){bg.fillStyle=i%7?"#708c9b55":"#cfdee3";bg.fillRect((i*97.37)%w,(i*57.13)%h,i%7?1:1.6,1);}
      for(const [a,b] of core.LINKS)corridor(bg,core.NODES[a],core.NODES[b]);
      const nodes=Object.entries(core.NODES).filter(([id])=>sizes[id]).sort((a,b)=>project(a[1].x,a[1].y).y-project(b[1].x,b[1].y).y);
      for(const [id,n] of nodes)room(bg,id,n);
      return true;
    }
    function position(id,now){
      const a=actors.get(id);if(!a)return null;
      const f=Math.min(1,Math.max(0,(now-a.since)/620));
      return {x:a.from.x+(a.to.x-a.from.x)*f,y:a.from.y+(a.to.y-a.from.y)*f,dx:a.to.x-a.from.x,dy:a.to.y-a.from.y,moving:f<1&&Math.hypot(a.to.x-a.from.x,a.to.y-a.from.y)>.2};
    }
    function update(state,sel,D){
      selected=sel;damage=D;
      const now=performance.now(),groups=new Map();
      for(const id of actors.keys())if(!state.crew[id])actors.delete(id);
      for(const [id,m] of Object.entries(state.crew)){const g=groups.get(m.at)||[];g.push(id);groups.set(m.at,g);}
      for(const [id,m] of Object.entries(state.crew)){
        const g=groups.get(m.at),i=g.indexOf(id),a=2*Math.PI*i/g.length,r=g.length>1?Math.min(3.5,1+g.length*.35):0,n=core.NODES[m.at];
        const to={x:n.x+Math.cos(a)*r,y:n.y+Math.sin(a)*r},old=actors.get(id);
        if(!old||old.to.x!==to.x||old.to.y!==to.y)actors.set(id,{from:old?position(id,now):to,to,since:now});
      }
    }
    function paint(now){
      if(!visible)return;raf=requestAnimationFrame(paint);
      if(document.hidden||now-last<32||!resize())return;last=now;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.drawImage(floor,0,0,w,h);
      const state=session.voyage();
      for(const [id,n] of Object.entries(core.NODES)){
        if(!sizes[id])continue;
        const cond=core.compartmentConditions(id,damage);
        if(cond){const tint=cond.fire>.2||cond.temperatureC>45?"#dc623955":cond.air<core.MIN_BREATHABLE_AIR||cond.smoke>.65||cond.gasUnsafe||cond.co2>=.03||cond.temperatureC<5?"#edbd4655":cond.water>.6?"#388ad477":null;
          if(tint)poly(ctx,rect(n.x,n.y,...sizes[id],.04),tint);
        }
        if(state.crew[selected]?.target===id)poly(ctx,rect(n.x,n.y,...sizes[id],.07),null,"#e1f7c0");
      }
      // Draw sealed physical hatches at the midpoint of each blocked
      // schematic crossing; the floor remains a cached static layer.
      for(const [a,b] of core.LINKS){
        if(core.passageOpen(a,b,damage))continue;
        const p=project(core.NODES[a].x,core.NODES[a].y,.5),q=project(core.NODES[b].x,core.NODES[b].y,.5);
        const dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)||1,x=(p.x+q.x)/2,y=(p.y+q.y)/2,k=Math.max(5,scale*2);
        ctx.strokeStyle="#ee8872";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x-dy/len*k,y+dx/len*k);ctx.lineTo(x+dy/len*k,y-dx/len*k);ctx.stroke();
      }
      const m=state.crew[selected];
      if(m&&m.at!==m.target){
        let node=m.at;ctx.beginPath();const p=project(core.NODES[node].x,core.NODES[node].y,.15);ctx.moveTo(p.x,p.y);
        for(let i=0;i<20&&node!==m.target;i++){const next=core.nextNode(node,m.target,damage);if(next===node)break;node=next;const q=project(core.NODES[node].x,core.NODES[node].y,.15);ctx.lineTo(q.x,q.y);}
        ctx.strokeStyle="#d6efb1";ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);
      }
      if(session.controlled()){
        for(const id of session.neighbours(session.controlled(),damage)){const n=core.NODES[id],p=project(n.x,n.y);ctx.strokeStyle="#75ebff";ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(p.x,p.y,Math.max(5,scale*2),0,Math.PI*2);ctx.stroke();}
      }
      const seats=new Map(session.roster().map((crew,index)=>[crew.id,index]));
      const people=[...actors.keys()].map(id=>({id,index:seats.get(id),...position(id,now)})).sort((a,b)=>project(a.x,a.y).y-project(b.x,b.y).y);
      function shadow(p){
        const q=project(p.x,p.y),size=Math.max(3.7,scale*1.2);
        ctx.fillStyle="#07131bb0";ctx.beginPath();ctx.ellipse(q.x,q.y,size*1.45,size*.7,0,0,Math.PI*2);ctx.fill();
        if(p.id===selected){ctx.strokeStyle=session.controlled()===p.id?"#75ebff":"#e3f7c6";ctx.lineWidth=1.6;ctx.beginPath();ctx.ellipse(q.x,q.y,size*2,size,0,0,Math.PI*2);ctx.stroke();}
      }
      function legacyFigure(p){
        const q=project(p.x,p.y),size=Math.max(3.7,scale*1.2),idx=p.index||0;
        const step=p.moving?Math.sin(now*.019)*size*.45:0;
        ctx.strokeStyle="#253741";ctx.lineWidth=size*.65;ctx.beginPath();ctx.moveTo(q.x-size*.4,q.y-size*.4);ctx.lineTo(q.x-size*.55,q.y+step);ctx.moveTo(q.x+size*.4,q.y-size*.4);ctx.lineTo(q.x+size*.55,q.y-step);ctx.stroke();
        ctx.fillStyle=["#77b8b5","#d3ab7a","#b5acd8","#7b9ec5"][idx%4];ctx.beginPath();ctx.ellipse(q.x,q.y-size*1.2,size,size*.85,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#dfd6bd";ctx.beginPath();ctx.arc(q.x,q.y-size*2.15,size*.65,0,Math.PI*2);ctx.fill();
      }
      // Restore the old painter's order when comparing the previous figures.
      if(!crewModels.enabled()){
        for(const p of people){shadow(p);legacyFigure(p);}
        canvas.dataset.crewModels="0";
      }else{
        for(const p of people)shadow(p);
        const rendered=crewModels.paint(ctx,people,w,h,scale,now,selected,session.shipId,damage,project);
        canvas.dataset.crewModels=String(rendered.size);
        for(const p of people)if(!rendered.has(p.id))legacyFigure(p);
      }
    }
    function click(e){
      const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      let nearest=null,best=Math.max(17,scale*3.6);
      if(!session.controlled())for(const id of actors.keys()){const a=position(id,performance.now()),p=project(a.x,a.y,2.1);const d=Math.hypot(x-p.x,y-p.y);if(d<best){nearest=id;best=d;}}
      if(nearest){onSelect(nearest);return;}
      best=Infinity;let node=null;
      const candidates=session.controlled()?session.neighbours(session.controlled(),damage):Object.keys(sizes);
      for(const id of candidates){const n=core.NODES[id],p=project(n.x,n.y),d=Math.hypot(x-p.x,y-p.y);if(d<best){best=d;node=id;}}
      if(node&&best<Math.max(20,scale*8))onPick(node);
    }
    canvas.addEventListener("click",click);
    return {update,position(id){const p=position(id,performance.now());return p&&pct(project(p.x,p.y,1.5));},node(id){const n=core.NODES[id];return pct(project(n.x,n.y));},
      setModelView(on){crewModels.set(on);canvas.dataset.crewView=on?"3d":"2d";if(!on)canvas.dataset.crewModels="0";last=0;},
      show(on){visible=on;cancelAnimationFrame(raf);if(on){resize();raf=requestAnimationFrame(paint);}else crewModels.release();},
      focus(){canvas.focus();},dispose(){visible=false;cancelAnimationFrame(raf);crewModels.dispose();canvas.remove();}};
  }

  function mount(container, hooks) {
    const session = hooks.session;
    if (!session) return null;
    let state = session.voyage();
    const roster = session.roster();
    let selected = roster.find(c=>c.post==="weapons")?.id ?? roster[2]?.id ?? roster[0]?.id;
    let active = false;
    let modelView = false;
    let message = "", salvagedLayer = null;

    container.className = "bcm-calico-voyage";
    container.innerHTML =
      '<header class="calico-voyage-brief"><div><strong data-voyage-sector></strong>' +
      '<p data-voyage-phase></p><p data-voyage-intent aria-live="polite"></p></div></header>' +
      '<div class="calico-voyage-main"><section class="calico-voyage-deck">' +
      '<div class="calico-voyage-map" role="group" aria-label="Calico Evac">' +
      '<div class="calico-voyage-paths" aria-hidden="true"></div></div>' +
      '<p class="calico-voyage-crew-help" data-voyage-label="crew"></p><div class="calico-direct-controls"><button type="button" data-voyage-local-mode aria-pressed="false"></button><button type="button" data-voyage-control></button><span data-voyage-control-hint></span><button type="button" data-voyage-model-view aria-pressed="false"></button></div>' +
      '<div class="calico-voyage-crew"></div></section>' +
      '<aside class="calico-voyage-ops"><div class="calico-voyage-stats">' +
      ["credits", "ore", "hull", "charge", "food", "water", "scrap", "filter"].map(key =>
        '<div><span data-voyage-label="' + key + '"></span><strong data-voyage-stat="' + key + '"></strong></div>'
      ).join("") + '</div><small data-voyage-awards hidden></small><div class="calico-run" data-oni-run hidden><strong></strong><div class="calico-track"><i></i></div><span></span></div><div class="calico-run" data-oni-shift hidden><strong></strong><div></div><button type="button" data-oni-collect></button></div><p class="calico-voyage-market" data-voyage-market></p><div class="calico-voyage-contact" data-voyage-contact hidden></div>' +
      '<div class="calico-voyage-actions">' +
      ["helm", "warp", "autoCrew", "buy", "sell", "fire", "repair", "emergency", "eat", "drink", "buyFood", "buyWater", "buyScrap", "salvageScrap", "refillSuit", "craftFilter", "installFilter"].map(action =>
        '<button type="button" data-voyage-action="' + action + '" data-voyage-label="' + action + '"></button>'
      ).join("") + '</div><p data-voyage-message hidden role="status"></p></aside></div>';
    const map = container.querySelector(".calico-voyage-map");
    map.setAttribute("aria-label", hooks.shipName || session.shipId);
    const partnerCursor = document.createElement("span");
    partnerCursor.dataset.voyagePartnerCursor = "";
    partnerCursor.setAttribute("aria-hidden", "true");
    partnerCursor.textContent = "P2";
    partnerCursor.hidden = true;
    map.append(partnerCursor);
    let partnerOrder = null;
    let partnerConfirm = false;
    const partnerOwns = id => session.controlled(1) === id || partnerOrder?.id === id;
    const brief = container.querySelector("[data-voyage-sector]");
    if (/^[a-z0-9-]+$/.test(session.shipId)) brief.parentElement.parentElement.style.setProperty("--voyage-ship-preview", `url("../mesh/ships/previews/${session.shipId}.webp")`);
    const phaseNode=container.querySelector("[data-voyage-phase]");
    const intent = container.querySelector("[data-voyage-intent]");
    const contact = container.querySelector("[data-voyage-contact]");
    const shiftNode = container.querySelector("[data-oni-shift]");
    const collect = shiftNode.querySelector("button");
    collect.addEventListener("click",()=>{
      if(!host.running() || host.selectedShip()?.id!==session.shipId)return;
      const here=refreshLocation();
      if(!here || here.x!==core.PORTS.oni.x || here.y!==core.PORTS.oni.y)return;
      session.collectStationScrap();
      render(here);
    });
    const runNode = container.querySelector("[data-oni-run]");
    const marketNode = container.querySelector("[data-voyage-market]");
    const feedback = container.querySelector("[data-voyage-message]");
    const paths = container.querySelector(".calico-voyage-paths");
    const crewList = container.querySelector(".calico-voyage-crew");
    const controlButton=container.querySelector('[data-voyage-control]'),controlHint=container.querySelector('[data-voyage-control-hint]');
    const modelButton=container.querySelector('[data-voyage-model-view]');
    let deckView=null;
    const crewNodes = new Map();
    const rooms = new Map();
    const awardNode = container.querySelector("[data-voyage-awards]");
    const statNodes = new Map([...container.querySelectorAll("[data-voyage-stat]")]
      .map(node => [node.dataset.voyageStat, node]));
    const actions = new Map([...container.querySelectorAll("[data-voyage-action]")]
      .map(node => [node.dataset.voyageAction, node]));
    const labelNodes = [...container.querySelectorAll("[data-voyage-label]")];

    function drawPaths() {
      if (deckView||!map.clientWidth) return;
      for (const [from, to] of core.LINKS) {
        const a = core.NODES[from], b = core.NODES[to];
        const dx = (b.x - a.x) * map.clientWidth / 100;
        const dy = (b.y - a.y) * map.clientHeight / 100;
        const edge = document.createElement("span");
        edge.className = "calico-voyage-conduit";
        edge.style.left = a.x + "%";
        edge.style.top = a.y + "%";
        edge.style.width = Math.hypot(dx, dy) + "px";
        edge.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
        paths.append(edge);
      }
    }
    const resize = new ResizeObserver(() => {
      paths.replaceChildren();
      drawPaths();
    });
    resize.observe(map);

    function applyArt(node, role) {
      const kits = window.BCMHoldKits;
      if (!kits) return;
      const item = role === "crates" ? { kit: "cargo", i: kits?.list("cargo", "crates")[0] } :
        kits?.pick("cargo", role);
      const sprite = item && kits.atlas[item.kit]?.items?.[item.i];
      const url = item && kits.url(item.kit);
      if (!sprite || !url) return;
      const [x, y, right, bottom] = sprite;
      const width = right - x, height = bottom - y;
      node.style.setProperty("--room-atlas", "url(" + JSON.stringify(url) + ")");
      node.style.setProperty("--room-sprite-scale", (100 / width) + "% " + (100 / height) + "%");
      node.style.setProperty("--room-sprite-position", (100 * x / (1 - width)) + "% " +
        (100 * y / (1 - height)) + "%");
    }

    function setPosition(element, node) {
      element.style.left = node.x + "%";
      element.style.top = node.y + "%";
    }

    for (const [id, node] of Object.entries(core.NODES)) {
      if (node.kind !== "room") continue;
      const room = document.createElement("button");
      room.type = "button";
      room.className = "calico-voyage-room";
      room.dataset.room = id;
      room.dataset.voyageRoom = id;
      applyArt(room, roles[id]);
      const label = document.createElement("strong");
      room.append(label);
      setPosition(room, node);
      room.addEventListener("click", () => {
        message = "";
        if(session.controlled())session.moveControlled(id,host.damage(session.shipId));else session.command(selected,id);state=session.voyage();
        render();
      });
      rooms.set(id, { room, label });
      map.append(room);
    }

    for (const [index, crew] of roster.entries()) {
      const actor = document.createElement("button");
      actor.type="button";
      actor.className = "calico-voyage-agent";
      actor.dataset.voyageCrew = crew.id;
      actor.dataset.crewIndex = String(index);
      const figure = document.createElement("img");
      figure.src = crewArt[index % crewArt.length];
      actor.dataset.voyagePost = crew.post || crew.id;
      actor.dataset.voyageAt = state.crew[crew.id].at;
      figure.alt = "";
      actor.append(figure);
      actor.addEventListener("click",()=>{if(partnerOwns(crew.id))return;session.endControl();selected=crew.id;state=session.voyage();render();});
      map.append(actor);

      const row = document.createElement("button");
      row.type = "button";
      row.dataset.voyageSelect = crew.id;
      row.dataset.voyagePost = crew.post || crew.id;
      row.dataset.crewIndex = String(index);
      const portrait = document.createElement("span");
      portrait.className = "calico-voyage-portrait";
      portrait.setAttribute("aria-hidden", "true");
      const portraitImage = figure.cloneNode();
      portrait.append(portraitImage);
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      const job = document.createElement("small");
      const needs=document.createElement("small");
      needs.dataset.voyageNeeds=crew.id;
      copy.append(name, job, needs);
      row.append(portrait, copy);
      row.addEventListener("click", () => {
        if(partnerOwns(crew.id))return;
        session.endControl();selected = crew.id;state=session.voyage();
        render();
      });
      crewList.append(row);
      crewNodes.set(crew.id, { actor, row, name, job, needs, figure, portraitImage });
    }

    deckView=createDeckView(map,session,id=>{
      const D=host.damage(session.shipId);
      if(session.controlled())session.moveControlled(id,D);else session.command(selected,id);
      state=session.voyage();render();
    },id=>{if(partnerOwns(id))return;session.endControl();selected=id;state=session.voyage();render();},hooks.english);
    modelButton.addEventListener("click",()=>{
      if(!deckView)return;
      modelView=!modelView;
      deckView.setModelView(modelView);
      render();
    });
    controlButton.addEventListener("click",()=>{
      if(session.controlled())session.endControl();else session.beginControl(selected,host.damage(session.shipId));
      state=session.voyage();render();deckView?.focus();
    });
    const localMulti = () => window.BCMMiniSimSession?.mode === "multi";
    const localModeButton = container.querySelector("[data-voyage-local-mode]");
    localModeButton.addEventListener("click", () => {
      const gameSession = window.BCMMiniSimSession;
      if (!gameSession || roster.length < 2) return;
      gameSession.mode = localMulti() ? "single" : "multi";
      session.endControl(0);
      session.endControl(1);
      padSlots.fill(null);
      connectedSlots.fill(false);
      clearPartnerCursor();
      state = session.voyage();
      render();
      deckView?.focus();
    });
    function steer(slot, x, y) {
      const damage = host.damage(session.shipId);
      let id = session.controlled(slot);
      if (!id) {
        id = slot === 0 ? selected : partnerCrew();
        if (!id || !session.beginControl(id, damage, slot)) return false;
      }
      const member = session.voyage().crew[id];
      const from = deckView?.node(member.at) ?? core.NODES[member.at];
      let best = 0.2, target = null;
      for (const node of session.neighbours(id, damage)) {
        const next = deckView?.node(node) ?? core.NODES[node];
        const dx = next.x - from.x, dy = next.y - from.y;
        const score = (dx * x + dy * y) / (Math.hypot(dx, dy) || 1);
        if (score > best) { best = score; target = node; }
      }
      if (target) session.moveControlled(target, damage, slot);
      state = session.voyage();
      return true;
    }

    function directKey(event) {
      if (!active || event.repeat) return;
      const slot = localMulti() && event.code.startsWith("Arrow") ? 1 : 0;
      if (event.code === "Escape" && (session.controlled(0) || session.controlled(1))) {
        session.endControl(0);
        session.endControl(1);
        state = session.voyage();
      } else {
        const directions = {KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],
          KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
        const direction = directions[event.code];
        if (!direction || (!slot && !session.controlled(0)) || !steer(slot, ...direction)) return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      render();
    }

    let controllerTimer = null;
    const padSlots = [null, null];
    const connectedSlots = [false, false];
    function partnerCrew() {
      return session.controlled(1) ?? partnerOrder?.id ??
        (roster.find(member => member.post === "navigator" && member.id !== selected) ||
         roster.find(member => member.id !== selected))?.id;
    }

    function clearPartnerCursor() {
      partnerCursor.hidden = true;
      delete partnerCursor.dataset.room;
      partnerOrder = null;
      partnerConfirm = false;
    }

    function pointPartner(pad) {
      const x = pad.axes?.[2] || 0, y = pad.axes?.[3] || 0;
      const confirm = !!pad.buttons?.[0]?.pressed;
      const pressed = confirm && !partnerConfirm;
      partnerConfirm = confirm;
      if (Math.max(Math.abs(x), Math.abs(y)) >= 0.2) {
        if (!partnerOrder) {
          const id = partnerCrew();
          const at = state.crew[id]?.at;
          if (!at) return false;
          const origin = deckView?.node(at) ?? core.NODES[at];
          partnerOrder = {id, x:origin.x, y:origin.y};
        }
        partnerOrder.x = Math.max(0, Math.min(100, partnerOrder.x + x * 4));
        partnerOrder.y = Math.max(0, Math.min(100, partnerOrder.y + y * 4));
        setPosition(partnerCursor, partnerOrder);
        partnerCursor.hidden = false;
      }
      if (!partnerOrder) return false;
      let nearest = 7, roomId = "";
      for (const id of rooms.keys()) {
        const node = deckView?.node(id) ?? core.NODES[id];
        const distance = Math.hypot(partnerOrder.x - node.x, partnerOrder.y - node.y);
        if (distance < nearest) { nearest = distance; roomId = id; }
      }
      partnerCursor.dataset.room = roomId;
      if (!pressed || !roomId || !session.command(partnerOrder.id, roomId)) return false;
      state = session.voyage();
      return true;
    }

    function pollControllers() {
      if (document.hidden) return;
      const pads = Array.from(navigator.getGamepads?.() || []).filter(pad => pad?.connected);
      const multi = localMulti();
      const slots = multi ? (pads.length === 1 ? [1, 0] : [0, 1]) : [0];
      for (const slot of slots) {
        if (padSlots[slot] == null) padSlots[slot] = pads.find(pad => !padSlots.includes(pad.index))?.index ?? null;
      }
      let changed = false;
      padSlots.forEach((index,slot) => {
        const pad = pads.find(candidate => candidate.index === index);
        if (connectedSlots[slot] && !pad) {
          session.endControl(slot);
          if (slot === 1) clearPartnerCursor();
          state = session.voyage();
          changed = true;
        }
        connectedSlots[slot] = Boolean(pad);
        if (!pad) return;
        if (slot === 1) changed = pointPartner(pad) || changed;
        const x = (pad.buttons?.[15]?.pressed ? 1 : 0) - (pad.buttons?.[14]?.pressed ? 1 : 0) || pad.axes?.[0] || 0;
        const y = (pad.buttons?.[13]?.pressed ? 1 : 0) - (pad.buttons?.[12]?.pressed ? 1 : 0) || pad.axes?.[1] || 0;
        if (Math.max(Math.abs(x), Math.abs(y)) >= 0.4) changed = steer(slot, x, y) || changed;
      });
      if (changed) render();
    }
    map.addEventListener("keydown",directKey,true);
    function update(next) {
      if (next === state) return;
      state = next;
      session.setVoyage(state);
    }

    function refreshLocation() {
      const D = host.damage(session.shipId);
      const sector = host.selectedShip()?.id === session.shipId ? host.sector() : null;
      if (D) update(core.projectDamage(state, D));
      if (sector) update(core.locate(state, sector));
      return sector;
    }

    function setText(node, value) {
      const copy = String(value);
      if (node.textContent !== copy) node.textContent = copy;
    }

    function render(sector = host.selectedShip()?.id === session.shipId ? host.sector() : null) {
      const l = hooks.english() ? en : ru;
      const D = host.damage(session.shipId);
      const configuration = { powered: hooks.powered(), damage: D };
      if (D) update(core.projectDamage(state,D));
      const status = core.status(state, configuration);
      const autoButton=actions.get("autoCrew");
      for (const element of labelNodes) setText(element, l[element.dataset.voyageLabel]);
      const selectedJob=session.job(selected);
      const controlled=session.controlled();
      modelButton.disabled=!deckView;
      modelButton.setAttribute("aria-pressed",String(modelView));
      modelButton.textContent=hooks.english()?(modelView?"Crew: 3D · switch to classic":"Crew: classic · try 3D"):(modelView?"Crew: 3D · вернуть фигурки":"Crew: фигурки · попробовать 3D");
      localModeButton.disabled = roster.length < 2 || !window.BCMMiniSimSession;
      localModeButton.setAttribute("aria-pressed", String(localMulti()));
      setText(localModeButton, localMulti() ? (hooks.english() ? "Local: 2 players" : "Локально: 2 игрока") : (hooks.english() ? "Local: 1 player" : "Локально: 1 игрок"));
      controlButton.disabled=!selected||state.hull<=0;
      controlButton.textContent=controlled?(hooks.english()?"Release crew":"Вернуть автоматике"):(hooks.english()?"Control crew":"Управлять Crew");
      controlHint.textContent=localMulti()?(hooks.english()?"P1 WASD · P2 right stick + A orders":"P1 WASD · P2 правый стик + A для приказа"):controlled?(hooks.english()?"WASD / arrows or select a highlighted passage":"WASD / стрелки или касание подсвеченного прохода"):(hooks.english()?"Select a crew member and a room":"Выбери Crew и помещение");
      deckView?.update(state,selected,D);
      autoButton.disabled=!selectedJob;
      autoButton.setAttribute("aria-pressed",String(!!selectedJob?.auto));
      setText(autoButton,selectedJob?.auto?l.autoCrew:l.manualCrew);
      brief.textContent = !sector ? l.dock : status.port === "oni" ? l.home : status.port === "opus"
        ? l.opus : l.flight + " " + sector.x + ", " + sector.y;
      const phase=session.phase({running:host.selectedShip()?.id===session.shipId&&host.running(),sector});
      phaseNode.dataset.voyagePhase=phase;
      phaseNode.dataset.activeSeconds=String(session.activeSeconds());
      setText(phaseNode,(l.phaseNames[phase]||phase)+" · "+l.activeTime+": "+Math.floor(session.activeSeconds())+" s");
      let instruction = "offRoute";
      if (!sector) instruction = "pilot";
      else if (state.hull <= 0) instruction = "wreck";
      else if (!configuration.powered) instruction = "unfitted";
      else if (!status.powerStaffed) instruction = "reactorIdle";
      else if (status.combat) instruction = "combat";
      else if (status.port && !status.cargoStaffed) instruction = "holdIdle";
      else if (status.port === "oni") instruction = state.ore ? "carrying" : state.market.oni ? "buying" : "dockEmpty";
      else if (status.port === "opus") instruction = !state.ore ? "homeBound" : state.market.opus < core.MARKET.opusMax ? "selling" : "portFull";
      if (intent.textContent !== l[instruction]) intent.textContent = l[instruction];
      // Show the committed decision, not a new roll every render.
      runNode.hidden = !sector || status.port !== "oni";
      if (!runNode.hidden) {
        const r=session.traffic(), enUI=l===en;
        const say=(ru,en)=>enUI?en:ru;
        const verdict = !r.attack ? say("отступил","withdrew") :
          r.step < 15 ? say("атакует","attacking") :
          r.seized ? say("забрал груз","took cargo") : say("отбит","repelled");
        const cargo = r.step>=15 && r.seized ? 0 : r.crates;
        setText(runNode.querySelector("strong"),say("Транспорт","Freighter")+" #"+(r.serial+1)+
          " → ONI CSS · "+say("припасы","supplies")+" ×"+cargo);
        runNode.dataset.attack=String(r.attack);
        runNode.querySelector("i").style.left=(100*r.step/(r.duration-1))+"%";
        setText(runNode.querySelector("span"),say("Пират","Pirate")+" · "+verdict+" · "+
          Math.round(r.chance*100)+"% "+say("на победу","win chance")+
          (r.surprise?say(" · засада"," · ambush"):"")+
          (r.escort?say(" · прикрытие Calico"," · Calico escort"):"")+
          "\n"+say("Доставлено ","Delivered ")+r.delivered+say(" · похищено "," · stolen ")+r.stolen);
      }
      const shift=session.stationShift();
      shiftNode.hidden=!sector || (!shift.elapsed && status.port!=="oni");
      if (!shiftNode.hidden) {
        const say=(ru,en)=>l===en?en:ru;
        const n=shift.completed;
        setText(shiftNode.querySelector("strong"),say("Бригада ONI","ONI crew")+
          (shift.elapsed?" · "+shift.seconds+say(" с в рейсе"," s away"):say(" · разбор обломков"," · salvaging")));
        const reason = shift.bin===shift.capacity ? say("Склад полон","Storage full") :
          !shift.kits ? say("Ждут припасы","Awaiting supplies") :
          shift.away ? say("В работе ","Sorting ")+shift.progress+"/"+shift.required :
          say("В резерве: ","In reserve: ")+shift.kits;
        setText(shiftNode.querySelector("div"),(shift.elapsed ?
          say("Лом +","Scrap +")+n+say(" · опыт +"," · XP +")+n+say(" · еда −"," · food −")+n+say(" · вода −"," · water −")+n+"\n":
          say("В отлёте: еда + вода → лом и опыт\n","While away: food + water → scrap and XP\n"))+
          reason+say(" · на базе "," · stored ")+shift.bin+"/"+shift.capacity);
        collect.hidden=shift.away || !shift.bin || status.port!=="oni";
        const stock=session.workshopStock();
        collect.disabled=stock.scrap>=stock.capacity || !state.hull;
        setText(collect,stock.scrap>=stock.capacity?say("Трюм полон","Hold full"):
          say("Забрать лом ×","Collect scrap ×")+Math.min(shift.bin,stock.capacity-stock.scrap));
      }
      // IDEA-148: both ports are told at once, so the trip can be weighed before it is flown.
      const market = state.market;
      const survey = Math.floor(market.survey * 100 / core.MARKET.surveySteps) + "%";
      setText(marketNode, l.marketTitle + "\nONI CSS: " +
        (market.oni ? l.marketAsk + " " + status.buyPrice + " · " + l.marketStock + " " + market.oni : l.marketNone) + " · " +
        (market.vein ? l.marketVein + " " + market.vein : l.marketDry + " " + survey) + "\nOpus: " +
        (market.opus < core.MARKET.opusMax ? l.marketPay + " " + status.sellPrice : l.marketFull) + " · " + l.marketStock + " " + market.opus);
      setText(statNodes.get("credits"), state.credits);
      const wins = session.awards();
      awardNode.hidden = !wins.length;
      if (wins.length) {
        const names = { tower: "Tower", shoal: "Shoal", room0: "Room 0" };
        setText(awardNode, (l === en ? "First wins · " : "Первые победы · ") +
          wins.map(id => names[id] + (l === en ? " +2 cr" : " +2 кр")).join(" · "));
      }
      setText(statNodes.get("ore"), state.ore + " / " + core.RULES.maxOre);
      setText(statNodes.get("hull"), D ? Math.round(D.hp()) + " / " + D.maxHp() : state.hull + " / " + core.RULES.maxHull);
      setText(statNodes.get("charge"), state.charge + " / " + core.RULES.maxCharge);
      const supplies=session.supplies();
      setText(statNodes.get("food"),supplies.food+" / "+supplies.capacity);
      setText(statNodes.get("water"),supplies.water+" / "+supplies.capacity);
      const onboard=host.running()&&host.selectedShip()?.id===session.shipId;
      const stock=session.workshopStock();
      setText(statNodes.get("scrap"),stock.scrap+" / "+stock.capacity);
      const filterLeft=D?.filterRemaining?.()??0;
      setText(statNodes.get("filter"),stock.filter+" / "+stock.capacity+(filterLeft>0?" · "+(D?.filterOperating?.()?l.filterActive:(hooks.english()?"Paused":"Пауза"))+" "+Math.ceil(filterLeft)+"s":""));
      actions.get("installFilter").disabled=!onboard||!session.canInstallFilter(configuration);
      actions.get("buyScrap").hidden=!sector||status.port!=="oni";
      actions.get("buyScrap").disabled=!onboard||!session.canBuyScrap(configuration);
      setText(actions.get("buyScrap"),l.buyScrap+" · "+core.SUPPLY_RULES.price);
      // R7 step 3: EVA haul in open space, suit refill in any port; air tanks shown on the button.
      actions.get("salvageScrap").hidden=!sector||!!status.port;
      actions.get("salvageScrap").disabled=!onboard||!session.canSalvageScrap(configuration);
      setText(actions.get("salvageScrap"),l.salvageScrap+(stock.wreckLayer?" ("+l.wreckLayer[stock.wreckLayer]+")":"")+" · "+stock.suitAir+"/3");
      // R7 step 5: say why the EVA button is off (empty tanks / sector stripped / hold full; R7 step 6).
      actions.get("salvageScrap").title=stock.suitAir<1?l.salvageNoAir:(sector&&stock.salvaged===sector.x+","+sector.y?l.salvageStripped:(!stock.wreckLayer?l.wreckDone:(stock.scrap>=stock.capacity?l.salvageHoldFull:"")));
      actions.get("refillSuit").hidden=!sector||!status.port;
      actions.get("refillSuit").disabled=!onboard||stock.suitAir>=3;
      // R7 step 8: refill button shows the same tank level as the EVA button.
      setText(actions.get("refillSuit"),l.refillSuit+" · "+stock.suitAir+"/3");
      const production=session.production();
      actions.get("craftFilter").disabled=!onboard||(production?production.cancel:!session.canCraftFilter(configuration,selected));
      const productionPhase=production?.phase==="work"?production.progress+"/"+production.total:
        production?.phase==="paused"?(hooks.english()?"paused":"пауза"):production?.phase==="blocked"?(hooks.english()?"blocked":"проход закрыт"):
        production?.cancel?(hooks.english()?"return cargo":"возврат сырья"):production?.loaded?(hooks.english()?"to workshop":"в мастерскую"):(hooks.english()?"fetch materials":"за сырьём");
      setText(actions.get("craftFilter"),production?(hooks.english()?"Cancel filter":"Отменить фильтр")+" · "+productionPhase:l.craftFilter);
      for(const [action,kind] of [["eat","food"],["drink","water"]]){
        actions.get(action).disabled=!onboard||!session.canUseSupply(selected,kind,D);
      }
      for(const [action,kind] of [["buyFood","food"],["buyWater","water"]]){
        const button=actions.get(action);
        button.hidden=!sector||status.port!=="oni";
        button.disabled=!onboard||!sector||!session.canBuySupply(kind,configuration);
        setText(button,l[action]+" · "+core.SUPPLY_RULES.price);
      }
      contact.hidden = !status.combat;
      if (status.combat) contact.textContent = l.threat + " · " + status.combat.hp;
      actions.get("warp").hidden = !sector;
      actions.get("buy").hidden = !sector || status.port !== "oni";
      actions.get("sell").hidden = !sector || status.port !== "opus";
      actions.get("fire").hidden = !sector || !status.combat;
      const maintenance=session.maintenance();
      actions.get("repair").hidden = !maintenance&&(!sector || (D ? D.hp() >= D.maxHp() - 1e-6 : state.hull >= core.RULES.maxHull));
      actions.get("emergency").hidden = !sector || !!D || state.hull !== 0;
      actions.get("emergency").disabled = !sector || !status.canEmergencyRepair;
      actions.get("emergency").textContent = l.emergency + " · " + (2 - state.emergencyRepairs) + "/2";
      actions.get("warp").disabled = !sector || state.hull <= 0;
      actions.get("buy").disabled = !sector || !status.canBuy;
      actions.get("sell").disabled = !sector || !status.canSell;
      actions.get("fire").disabled = !sector || !status.canFire;
      actions.get("repair").disabled = !maintenance&&(!onboard||!session.canOrderRepair(selected,configuration));
      const repairLabel=maintenance?(hooks.english()?"Cancel repair":"Отменить ремонт")+" · "+(maintenance.phase==="work"?maintenance.progress+"/"+maintenance.total:maintenance.phase==="paused"?(hooks.english()?"paused":"пауза"):(hooks.english()?"en route":"в пути")):l.repair+" · "+core.RULES.repairCost;
      setText(actions.get("repair"),repairLabel);
      actions.get("buy").textContent = l.buy + " · " + (state.market.oni ? status.buyPrice : l.marketNone);
      actions.get("sell").textContent = l.sell + " · " + (state.market.opus < core.MARKET.opusMax ? "+" + status.sellPrice : l.marketFull);
      feedback.hidden = !message;
      feedback.textContent = message ? l[message]+(message==="salvageDone"&&salvagedLayer?" ("+l.wreckLayer[salvagedLayer]+")":"") : "";

      for (const [id, { room, label }] of rooms) {
        setText(label, l[id]);
        const projected=deckView?.node(id);if(projected&&Number.isFinite(projected.x))setPosition(room,projected);
        room.dataset.staffed = String(core.staffed(state.crew,id,D));
        const condition=core.compartmentConditions(id,D);
        if(!condition){
          for(const key of ["air","fire","smoke","water","hazard","temperature","co2","vent","pressure"])delete room.dataset[key];
          room.removeAttribute("title");
        }else{
          for(const key of ["air","fire","smoke","water"])room.dataset[key]=String(Math.round(condition[key]*100));
          if(Number.isFinite(condition.temperatureC))room.dataset.temperature=String(Math.round(condition.temperatureC));else delete room.dataset.temperature;
          if(Number.isFinite(condition.co2))room.dataset.co2=((condition.gasFractions?.CO2??condition.co2)*100).toFixed(1);else delete room.dataset.co2;
          if(Number.isFinite(condition.pressureKPa))room.dataset.pressure=String(Math.round(condition.pressureKPa));else delete room.dataset.pressure;
          if(typeof condition.ventOpen==="boolean")room.dataset.vent=condition.ventOpen?"open":"closed";else delete room.dataset.vent;
          room.dataset.hazard=condition.fire>.2||condition.temperatureC>45?"fire":condition.air<core.MIN_BREATHABLE_AIR||condition.smoke>.65||condition.gasUnsafe||condition.co2>=.03||condition.temperatureC<5?"air":condition.water>.6?"water":"none";
          room.title=(room.dataset.pressure?room.dataset.pressure+" kPa · O₂ "+(condition.gasFractions.O2*100).toFixed(1)+"% · ":"")+(room.dataset.vent?(hooks.english()?"VENT ":"ВЕНТ ")+(condition.ventOpen?"○":"■")+" · ":"")+(room.dataset.co2!==undefined?"CO₂ "+room.dataset.co2+"% · ":"")+(room.dataset.temperature!==undefined?room.dataset.temperature+"°C · ":"")+l.airLabel+" "+room.dataset.air+"% · "+l.fireLabel+" "+room.dataset.fire+"% · "+l.smokeLabel+" "+room.dataset.smoke+"% · "+l.waterLabel+" "+room.dataset.water+"%"+(condition.air<core.MIN_BREATHABLE_AIR?" · "+l.vacuum:"");
        }
      }
      const grouped = new Map();
      for (const [id, member] of Object.entries(state.crew)) { const group=grouped.get(member.at)||[]; group.push(id); grouped.set(member.at,group); }
      for (const [id, { actor, row, name, job, needs, figure, portraitImage }] of crewNodes) {
        const crew = state.crew[id];
        const walking = crew.at !== crew.target;
        const group=grouped.get(crew.at), index=group.indexOf(id), node=core.NODES[crew.at];
        const angle=index * 2*Math.PI/group.length, radius=group.length>1?Math.min(6, 2.2+group.length*.35):0;
        const projected=deckView?.position(id);
        setPosition(actor, projected&&Number.isFinite(projected.x)?projected:{x:node.x+Math.cos(angle)*radius,y:node.y+Math.sin(angle)*radius});
        actor.dataset.voyageAt=crew.at;
        actor.dataset.selected = String(id === selected);
        actor.dataset.localPilot = session.controlled(0) === id ? "P1" : partnerOwns(id) ? "P2" : "";
        actor.dataset.walking = String(walking);
        const blocked=walking&&core.nextNode(crew.at,crew.target,D)===crew.at;
        actor.dataset.blocked=String(blocked);
        row.setAttribute("aria-pressed", String(id === selected));
        const post=crew.post || id;
        const label=host.postLabel(post,hooks.english()) || l[id] || post;
        const profile=voyageCrewProfile(session.shipId,Number(actor.dataset.crewIndex),crewAboard(session.shipId));
        const person=modelView?(profile?.displayName||profile?.name):null;
        const photo=profile?.image||crewArt[Number(actor.dataset.crewIndex)%crewArt.length];
        const shownPhoto=modelView?photo:crewArt[Number(actor.dataset.crewIndex)%crewArt.length];
        for(const img of [figure,portraitImage])if(img.getAttribute("src")!==shownPhoto)img.src=shownPhoto;
        setText(name, (person?person+" · ":"")+label + (/-\d+$/.test(id) ? " " + id.split("-").pop() : ""));
        const assignment=session.job(id);
        const emergency=session.emergency(id),rescue=session.rescue(id);
        const incapacitated=!!D?.crewSurvival?.(id)?.incapacitated;
        actor.dataset.emergency=String(!!emergency||!!rescue||incapacitated);
        actor.dataset.rescue=rescue?.role||"";
        actor.dataset.incapacitated=String(incapacitated);
        actor.setAttribute("aria-label",label);
        actor.setAttribute("aria-pressed",String(id===selected));
        const rescueLabel=rescue?(rescue.phase==="blocked"?(hooks.english()?"Rescue blocked":"Спасение заблокировано"):
          rescue.phase==="aid"?(hooks.english()?"First aid":"Первая помощь"):
          rescue.role==="patient"?(hooks.english()?"Being rescued":"Эвакуация пострадавшего"):
          rescue.phase==="carry"?(hooks.english()?"Carrying patient":"Перенос пострадавшего"):(hooks.english()?"To casualty":"К пострадавшему")):
          incapacitated?(hooks.english()?"Unconscious · awaiting rescue":"Без сознания · ждёт помощи"):null;
        setText(job,(rescueLabel??(emergency?(hooks.english()?"Shelter · resume ":"Укрытие · вернуться: ")+(l[emergency.returnTarget]||emergency.returnTarget):blocked?(hooks.english()?"Hatch closed · waiting":"Переборка закрыта · ожидание"):production?.id===id?(hooks.english()?"Filter":"Фильтр")+" · "+productionPhase:maintenance?.id===id?(hooks.english()?"Repair":"Ремонт")+" · "+maintenance.progress+"/"+maintenance.total:(assignment?.auto||assignment?.manualNeed)?l.jobNames[assignment.task]:(walking?l.move:crew.at==="medbay"?l.rest:l.idle)))+" · "+(l[crew.target]||crew.target));
        const values=session.needs(id);
        if(values){
          needs.dataset.satiety=String(values.satiety);needs.dataset.water=String(values.water);needs.dataset.energy=String(values.energy);
          const exhausted=values.energy<core.EXHAUSTION.threshold;
          needs.dataset.exhausted=String(exhausted);
          const air=core.compartmentAir(crew.at,D);
          if(air===null)delete needs.dataset.air;
          else needs.dataset.air=String(Math.round(air*100));
          const survival=D?.crewSurvival?.(id);
          if(survival){needs.dataset.suitSeconds=String(Math.ceil(survival.airSeconds));needs.dataset.health=String(Math.ceil(survival.health));}
          else {delete needs.dataset.suitSeconds;delete needs.dataset.health;}
          setText(needs,[values.satiety,values.water,values.energy].map((v,i)=>l.needsNames[i]+" "+v+"%").join(" · ")+(exhausted?" · "+l.fatigue:"")+
            (air===null?"":" · "+l.airLabel+" "+needs.dataset.air+"%"+(air<core.MIN_BREATHABLE_AIR?" · "+l.vacuum:""))+
            (survival?" · "+l.suitLabel+" "+needs.dataset.suitSeconds+" s · "+l.healthLabel+" "+needs.dataset.health+"%"+(survival.incapacitated?" · "+l.evacuation:""):""));
        }
      }
    }

    actions.get("helm").addEventListener("click", hooks.helm);
    actions.get("warp").addEventListener("click", hooks.warp);
    actions.get("autoCrew").addEventListener("click",()=>{
      const job=session.job(selected);
      if(job)session.setAuto(selected,!job.auto);
      state=session.voyage();render();
    });
    for (const action of ["buy", "sell", "fire", "repair", "emergency"]) {
      actions.get(action).addEventListener("click", () => {
        if(action==="repair"&&session.maintenance()){session.cancelRepair();state=session.voyage();render();return;}
        if (!refreshLocation()) return;
        const rules = { powered: hooks.powered(), damage: host.damage(session.shipId) };
        message="";
        if(action==="fire"){
          const shot=session.fire(rules);state=session.voyage();
          if(shot.fired&&!shot.hit)message="fatigueMiss";
          render();return;
        }
        if(action==="repair"){session.orderRepair(selected,rules);state=session.voyage();render();return;}
        const next = action === "emergency" ? core.emergencyRepair(state, rules) : core.trade(state, action, rules);
        update(next);
        render();
      });
    }

    for(const [action,kind] of [["eat","food"],["drink","water"],["buyFood","food"],["buyWater","water"]]){
      actions.get(action).addEventListener("click",()=>{
        if(!host.running()||host.selectedShip()?.id!==session.shipId)return;
        const sector=refreshLocation();
        if(action==="eat"||action==="drink")session.useSupply(selected,kind,host.damage(session.shipId));
        else if(sector)session.buySupply(kind,{powered:hooks.powered(),damage:host.damage(session.shipId)});
        state=session.voyage();render(sector);
      });
    }


    for(const [action,method] of [["buyScrap","buyScrap"],["salvageScrap","salvageScrap"],["refillSuit","refillSuit"],["craftFilter","craftFilter"],["installFilter","installFilter"]]){
      actions.get(action).addEventListener("click",()=>{
        if(!host.running()||host.selectedShip()?.id!==session.shipId)return;
        refreshLocation();
        if(action==="craftFilter"&&session.production())session.cancelProduction();
        else{const layer=action==="salvageScrap"?session.workshopStock().wreckLayer:null;const done=session[method]({powered:hooks.powered(),damage:host.damage(session.shipId)},selected);message=action==="salvageScrap"&&done?"salvageDone":"";salvagedLayer=done?layer:null;}
        state=session.voyage();render();
      });
    }

    function cycle() {
      const running=host.running(),preflightActive=hooks.preflightActive?.()===true;
      if (hooks.paused?.() || !session.started() || document.hidden || host.selectedShip()?.id !== session.shipId || (!running&&!preflightActive)) {session.suspend();return;}
      const sector = refreshLocation(), D = host.damage(session.shipId);
      // Flight/Hull Dive already own the clock when active. Preflight has
      // no elapsed simulation while its panels are closed or the tab is hidden.
      state = session.advanceTo(performance.now(),{ powered: hooks.powered(), damage: D, encounterActive: !!sector, crewActive:running, inTransit:globalThis.BCMDeepSpaceWarpState?.()?.mode==="tube", deckRest:hooks.deckRest?.(),
        beforeTick(){if(D&&host.damageIdle(preflightActive))for(let i=0;i<17;i++)D.step(.05,"space");} });
      if (active) render(sector);
    }
    // A single timer lives with the mounted session, not the dialog. scripts/calico-life-probe.mjs.
    const timer = setInterval(cycle, core.VOYAGE_TICK_MS);
    const suspendClock=()=>session.suspend();
    document.addEventListener("visibilitychange",suspendClock);
    return {
      show(value) {
        active = value;
        clearInterval(controllerTimer);
        controllerTimer = active ? setInterval(pollControllers, 100) : null;
        padSlots.fill(null);
        connectedSlots.fill(false);
        clearPartnerCursor();
        if(!active){session.endControl(0);session.endControl(1);state=session.voyage();}
        deckView?.show(active);
        if (active) {
          session.start({auto:true});
          render(refreshLocation());
          paths.replaceChildren();
          drawPaths();
        }
      },
      unavailable() { message = "blocked"; if (active) render(); },
      dispose() { clearInterval(controllerTimer);session.endControl(0);session.endControl(1);deckView?.dispose();map.removeEventListener("keydown",directKey,true);clearInterval(timer); document.removeEventListener("visibilitychange",suspendClock);session.suspend();resize.disconnect(); }
    };
  }


  // Actual hull and Crew GLBs in one WebGL world. Legacy voyage remains
  // available as a separate tab; this scene owns its renderer only while open.
  // IDEA-153 B2.15: r128 Lambert lights the vertices. Keep the Standard
  // material and its uniforms so deck controls and GLB material sharing still work.
  function softwareDeckPaint(T, enabled) {
    const lambert = T.ShaderLib?.lambert;
    const diffuse = "#include <lightmap_fragment>";
    if (!enabled || T.REVISION !== "128" || !lambert) return material => material;
    const vertexShader = "#undef STANDARD\n" + lambert.vertexShader;
    const fragmentShader = ("#undef STANDARD\n" + lambert.fragmentShader)
      .replace("#include <common>", "#include <common>\nuniform float metalness;")
      .replace(diffuse, diffuse + "\n\tdiffuseColor.rgb *= 1.0 - metalness;");
    const plain = T.Material.prototype;
    function matte(shader) {
      shader.vertexShader = vertexShader;
      shader.fragmentShader = fragmentShader;
    }
    return material => {
      // Lambert in r128 cannot draw these maps or reproduce flat normals.
      if (material?.type === "MeshStandardMaterial" && material.onBeforeCompile === plain.onBeforeCompile &&
          material.customProgramCacheKey === plain.customProgramCacheKey && !material.flatShading &&
          !material.normalMap && !material.bumpMap && !material.displacementMap &&
          !material.envMap && !material.roughnessMap && !material.metalnessMap) {
        material.onBeforeCompile = matte;
        material.needsUpdate = true;
      }
      return material;
    };
  }

  function mountLivingDeck(panel,session,hooks){
    const deck=window.BCMCalicoDeckCore, cargo=window.BCMCalicoDeckItems, builds=window.BCMShipDeckBuilds, live=window.BCMCalicoDeckBuildsLive;
    const names={crate:"Груз",scrap:"Лом",ore:"Руда",food:"Еда",water:"Вода",tools:"Инструменты",airpump:"Газовый насос"};
    const saveKey=session.key+":physical-deck-v1";
    const localCrewKey=session.key+":local-crew-v1";
    let items=null,actors=null,transport=null,grid=null,construction=null,savedSites=[],migrated=false,returningHero=null,holdReport="",deckLife=null;
    // Crew assignments belong to this ship's deck, not its disposable renderer.
    const selected=[null,null];
    let storedCrew=null;
    let pairedPadIndexes=null;
    function restoreLocalCrew(){
      try{
        const saved=JSON.parse(hooks.storage?.getItem(localCrewKey)||"null");
        if(Array.isArray(saved)&&saved.length===2){
          storedCrew=saved;
          selected[0]=saved[0];selected[1]=saved[1];
        }
      }catch{} // A corrupt optional preference cannot prevent boarding.
    }
    function saveLocalCrew(){
      if(window.BCMMiniSimSession?.mode!=="multi"||!selected.some(Boolean)||selected.every((id,slot)=>id===storedCrew?.[slot]))return;
      storedCrew=selected.slice();
      try{hooks.storage?.setItem(localCrewKey,JSON.stringify(storedCrew));}catch{}
    }
    function saveItems(){
      try{hooks.storage?.setItem(saveKey,JSON.stringify({rowScale:deck.rowScale,items,sites:grid?.sites??savedSites}));}
      catch(error){console.warn("Physical cargo save unavailable",error);}
    }
    function loadItems(){
      if(items)return items;
      const raw=hooks.storage?.getItem(saveKey);
      if(raw){const saved=JSON.parse(raw),next=deck.migratePhysicalDeck(saved);migrated=(saved.rowScale??1)!==next.rowScale;items=next.items;savedSites=next.sites;window.BCMShipDeckItems.stockFromItems(items);cargo.ensureToolbox(items,savedSites.flatMap(s=>s.cells));return items;}
      const supplies=session.supplies?.()||{},workshop=session.workshopStock?.()||{};
      items=cargo.initialItems({food:supplies.food,water:supplies.water,scrap:Math.max(3,workshop.scrap||0),ore:session.voyage().ore});
      cargo.ensureToolbox(items);
      saveItems();return items;
    }
    const status=document.createElement("p");status.setAttribute("role","status");
    const viewport=document.createElement("div");viewport.className="calico-living-viewport";
    const hint=document.createElement("p");hint.className="calico-living-hint";
    const help=document.createElement("button");help.type="button";help.className="calico-help-toggle";help.textContent="?";
    help.setAttribute("aria-label","Управление / Controls");help.setAttribute("aria-expanded","false");
    const setHelp=open=>{hint.classList.toggle("is-open",open);help.setAttribute("aria-expanded",String(open));};
    help.onclick=()=>setHelp(help.getAttribute("aria-expanded")!=="true");
    const evaButton=document.createElement("button");evaButton.type="button";evaButton.dataset.calicoEva="";evaButton.textContent="Шлюз";evaButton.hidden=true;
    const menu=document.createElement("button");menu.type="button";menu.dataset.calicoLivingMenu="";menu.textContent="Рейс / меню";menu.addEventListener("click",hooks.menu);
    const inventory=document.createElement("p");inventory.className="calico-living-stock";inventory.dataset.calicoLivingStock="";
    // Owner 17.12: the deck said "navigator / pilot / medical" over Russian Crew. Post names come from the
    // Mini-Sim post table; this table is only the fallback when the page has none.
    // Deck camera offset: one source with the view-change tracks (scene-transition.js views.deck).
    // Owner 17.12: «покрутить — в 4 разворота посмотреть с разных перспектив». The deck camera turns in quarter
    // steps around the ship (Q/E, LB/RB, the two arrows); yawNow eases to the step.
    let yawStep=0,yawNow=0;
    // Owner 17.12: «всё мелкое … на удобном расстоянии глаз». Hero view: a room fills most of the screen.
    const CLOSE=1.9;
    // Owner 17.12: «двигать туда-сюда, отдалять, приближать — мы будем и вне корабля». Free zoom and pan on top of
    // the follow camera: wheel / + − / triggers zoom; drag (any mouse button) / right stick pans; Home or R3 recentres.
    let userZoom=1,panX=0,panZ=0;
    const clampView=()=>{userZoom=Math.max(.35,Math.min(3.2,userZoom));const r=Math.hypot(panX,panZ),m=60;if(r>m){panX*=m/r;panZ*=m/r;}};
    const recentre=()=>{userZoom=1;panX=0;panZ=0;};
    const deckView=()=>{
      const v=window.BCMSceneTransition?.views?.deck||{x:0,y:24,z:24},c=Math.cos(yawNow),s=Math.sin(yawNow),x=v.x||0;
      return {...v,x:x*c-v.z*s,z:x*s+v.z*c};
    };
    // Screen input to deck directions for the current quarter (W leads screen up-right at every turn).
    const screenToDeck=(x,y)=>{let a=x,b=y;for(let i=0;i<((yawStep%4)+4)%4;i++)[a,b]=[-b,a];return [a,b];};
    const POST_RU={pilot:"Пилот",navigator:"Штурман",medical:"Медик",medic:"Медик",engineer:"Инженер",weapons:"Стрелок",gunner:"Стрелок",science:"Учёный",cargo:"Грузчик",captain:"Капитан"};
    function voyageCrewLabel(profile,post,english,id){
      if(profile?.name)return profile.name;
      const named=host?.postLabel?.(post,english);if(named)return named;
      if(!english&&POST_RU[post])return POST_RU[post];
      return post||id;
    }
    const buildNames={hydro_bed:"Грядка",water_filter:"Фильтр воды",workbench:"Верстак",bunk:"Койка",rack:"Стеллаж",turret_post:"Турельный пост"};
    const buildButton=document.createElement("button");buildButton.type="button";buildButton.dataset.calicoBuildToggle="";buildButton.textContent="Строить · Y";
    const buildMenu=document.createElement("div");buildMenu.className="calico-build-menu";buildMenu.hidden=true;
    const planPanel=document.createElement("div");planPanel.className="calico-build-plan";planPanel.hidden=true;
    const controlButton=document.createElement("button");controlButton.type="button";controlButton.dataset.calicoDirectToggle="";
    const holdButton=document.createElement("button");holdButton.type="button";holdButton.dataset.calicoHoldEntry="";holdButton.textContent="Разрез · K";
    const touchPad=document.createElement("div");touchPad.className="calico-hero-pad";touchPad.hidden=true;
    panel.replaceChildren(status,viewport,hint,help,evaButton,controlButton,menu,inventory,buildButton,holdButton,touchPad,buildMenu,planPanel);
    let visible=false,held=false,generation=0,raf=0,release=null,debug=null,keyboardInput=null,onHoldResume=null;
    let parked=null,parkTimer=0,park=null;
    function dispose(){window.BCMCalicoVoyageHost?.setLedCrew?.([]);clearTimeout(parkTimer);parked=park=null;held=false;onHoldResume=null;panel.inert=false;generation++;cancelAnimationFrame(raf);raf=0;deckLife?.save();deckLife=null;if(items&&grid)saveItems();saveLocalCrew();evaButton.hidden=true;evaButton.onclick=null;buildMenu.hidden=true;buildButton.onclick=null;holdButton.onclick=null;controlButton.onclick=null;buildMenu.replaceChildren();planPanel.hidden=true;planPanel.replaceChildren();touchPad.hidden=true;touchPad.replaceChildren();release?.();release=null;viewport.replaceChildren();debug=null;}
    let crewNames=id=>id;
    function holdWorld(hero){
      const selection=crewAboard(session.shipId);
      const H=cargo.holdCellX,file=f=>new URL("../../"+f,voyageBase()).href;
      const S=c=>deck.holdSideOf?.(c)||null;
      const props=cargo.fixedProps.filter(p=>p.file&&!p.life).map(p=>({kind:p.kind,system:p.system||null,side:S(p),url:file(p.file),x:H(p)})).filter(p=>Number.isFinite(p.x));
      const sites=(grid?.sites||[]).map(s=>{
        const def=builds.CATALOG[s.type],name=deck.buildPropFile?.(s,def?.growSeconds);if(!def||!name)return null;
        return {id:s.id,type:s.type,status:s.status,fraction:Math.min(1,Math.max(0,(s.progress||0)/def.seconds)),side:S(s.cell),url:file(name),x:H({x:s.cell.x+Math.floor((def.width-1)/2),y:s.cell.y+Math.floor((def.height-1)/2)})};
      }).filter(s=>s&&Number.isFinite(s.x));
      const crew=actors.filter(a=>a!==hero&&a.cell).map(a=>{
        const prof=voyageCrewProfile(session.shipId,a.index,selection),spec=voyageCrewModel(prof?.species||prof?.spec||"human");
        return {id:a.id,profile:prof?.image?prof:null,restingBunk:a.restingBunk||null,side:S(a.cell),name:crewNames(a.id),url:new URL("../mesh/characters 3d/"+spec.file,voyageBase()).href,height:spec.height,x:H(a.cell)};
      }).filter(c=>Number.isFinite(c.x));
      // The hero walks into the hold as the same race model it is on the deck.
      const hp=voyageCrewProfile(session.shipId,hero.index,selection),hs=hp?.species||hp?.spec||"human",hspec=voyageCrewModel(hs);
      const heroModel={url:new URL("../mesh/characters 3d/"+hspec.file,voyageBase()).href,height:hspec.height,species:hs,sex:hp?.sex||null};
      return {props,sites,crew,hero:heroModel};
    }

    // The same hold from the cockpit (owner 24.12.2026: the small window was "отдельная игра" with old characters). It needs
    // the deck's measured cells, cargo and Crew, but no second picture of the deck: the hull is loaded, measured and let go.
    let cockpitReady=null,unfoldAt=0;   // unfoldAt: 0 no, -1 waits for the first frame, else the time of the turn
    for(const move of ["pointerdown","wheel"])panel.addEventListener(move,()=>{if(unfoldAt>0)unfoldAt=0;},{capture:true,passive:true});
    async function prepareCockpit(){
      await window.BCMCrewCore?.defaultCrew?.();
      if(transport&&grid&&items&&actors)return true;
      const T=window.THREE;if(!T||!cargo||!builds||!live)return false;
      if(!T.GLTFLoader)await new Promise((resolve,reject)=>{
        const script=document.createElement("script");script.src=window.BCMMiniSimConfig?.gltfLoaderUrl||new URL("GLTFLoader.js",voyageBase()).href;
        script.onload=()=>T.GLTFLoader?resolve():reject(Error("GLTFLoader"));script.onerror=()=>reject(Error("GLTFLoader"));document.head.appendChild(script);
      });
      const catalog=window.BCMMiniSimConfig?.shipCatalog,selection=window.BCMMiniCrewSelection,ship=(Array.isArray(catalog)?catalog:[]).find(s=>s.id===session.shipId);
      const raw=selection?.shipId===session.shipId&&selection.shipFile?.startsWith("mesh/ships/")?selection.shipFile.slice(5):ship?.flight;
      const file=raw?(raw.startsWith("ships/")?raw:"ships/"+raw):session.shipId==="calico-evac"?"ships/medium/calico_evac_v1/calico_evac.glb":null;
      if(!file)return false;
      const hull=(await new Promise((resolve,reject)=>new T.GLTFLoader().load(new URL("../mesh/"+file,voyageBase()).href,resolve,undefined,reject))).scene;
      if(visible||transport)return !!transport; // the deck itself was opened meanwhile and owns the state
      const {fit,deckY,sectionAt}=deck.fitHullDeck(T,hull,session.shipId);if(!fit)return false;
      const cells=deck.configureDeckSection(fit,z=>sectionAt(deckY,z));
      hull.traverse(o=>{o.geometry?.dispose?.();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose?.();});
      loadItems();
      const roster=session.roster(),crew=session.voyage().crew;
      if(!actors)actors=deck.createWalkCrew(roster.map(p=>({...p,room:crew[p.id]?.at||p.room})));
      deck.configureSystemProps([...savedSites.flatMap(s=>s.cells),...items.filter(i=>i.cell).map(i=>i.cell),...actors.map(a=>a.cell)],savedSites.flatMap(s=>s.cells));
      const fresh=live.createGrid(actors);fresh.cells=cells;builds.restoreSites(fresh,items,savedSites);grid=fresh;if(migrated){saveItems();migrated=false;}
      transport=cargo.createTransport(actors,items,saveItems,{blocked:c=>builds.isOccupied(grid,c),storage:c=>grid.sites.some(s=>s.type==="rack"&&s.status==="built"&&s.cell.x===c.x&&s.cell.y===c.y),
        damage:()=>window.BCMCalicoVoyageHost?.damage(session.shipId),onHatch:()=>{}});
      return true;
    }
    /** What the hold needs to open over the flight. The pilot stays at the helm; the hero is the player's own Crew if they are not the pilot. */
    async function cockpitEntry({slot=0,padIndex=null,companion=false}={}){
      cockpitReady??=prepareCockpit().catch(error=>{console.warn("Calico cockpit hold",error);return false;}).finally(()=>{cockpitReady=null;});
      // A deck left a moment ago is only parked: it is off the screen and lends its Crew and cargo.
      if(!await cockpitReady||(visible&&!parked))return null;
      const damage=window.BCMCalicoVoyageHost?.damage(session.shipId),selection=window.BCMMiniCrewSelection,roster=session.roster();
      const able=a=>roster[a.index]?.post!=="pilot"&&!damage?.crewSurvival?.(a.id)?.incapacitated&&!damage?.isCrewSurvivalClaimed?.(a.id);
      const own=selection?.shipId===session.shipId&&Array.isArray(selection.players)?selection.players[slot]?.shipSeat:null;
      const actor=actors.find(a=>a.index===own&&able(a))||actors.find(a=>able(a)&&roster[a.index]?.post==="rig")||actors.find(able);
      if(!actor||!damage)return null;
      actor.path=[];actor.moving=false;actor.restingBunk=null;construction?.cancel(actor);transport.cancel(actor);
      const sideRef={value:deck.holdSideOf?.(actor.cell)||"port"},profile=voyageCrewProfile(session.shipId,actor.index,crewAboard(session.shipId));
      return {shipId:session.shipId,crewId:actor.id,profile,name:profile?.name||actor.id,room:Math.max(0,deck.compartment(actor.cell)),padIndex,avatarCanvas:null,
        cargo:cargo.createHoldCargo(actor,items,transport,saveItems,()=>sideRef.value),sideRef,cargoEntry:deck.compartment(actor.cell)>=0,world:holdWorld(actor),inset:true,companion};
    }
    function show(on){
      if(parked){
        const cached=parked;
        clearTimeout(parkTimer);parked=null;
        if(on&&cached.ship===window.BCMiniSimAPI?.getRuntime?.()?.ship&&
            cached.damage===window.BCMShipDamage?.ship?.()&&cached.resume())return;
        visible=false;dispose();
      }
      if(visible===on)return;visible=on;
      if(!on){unfoldAt=0;dispose();return;}
      const token=++generation;
      setHelp(false);status.textContent="Загрузка корпуса и экипажа…";
      hint.textContent="WASD / стрелки / левый стик — герой. R3 — герой / колония.";
      void build(token).catch(error=>{
        if(token!==generation)return;
        status.textContent="Палуба недоступна: "+String(error.message||error);dispose();
        visible=false;
        const retry=document.createElement("button");retry.type="button";
        retry.textContent="Повторить загрузку палубы";
        retry.addEventListener("click",()=>{retry.remove();show(true);});
        viewport.append(retry);
      });
    }
    async function build(token){
      const valid=()=>visible&&token===generation;
      const T=window.THREE;if(!T?.WebGLRenderer)throw Error("Three.js ещё не готов");
      if(!T.GLTFLoader)await new Promise((resolve,reject)=>{
        const script=document.createElement("script");script.src=window.BCMMiniSimConfig?.gltfLoaderUrl||new URL("GLTFLoader.js",voyageBase()).href;
        script.onload=()=>T.GLTFLoader?resolve():reject(Error("GLTFLoader"));
        script.onerror=()=>reject(Error("GLTFLoader"));document.head.appendChild(script);
      });
      if(!valid())return;
      let glbLoads=0;
      const loader=new T.GLTFLoader(),load=url=>{glbLoads++;return new Promise((resolve,reject)=>loader.load(url,resolve,undefined,reject));};
      const renderer=new T.WebGLRenderer({antialias:true,powerPreference:"low-power"});
      const deckGL=renderer.getContext(),driverInfo=deckGL.getExtension("WEBGL_debug_renderer_info");
      const softwareDeck=driverInfo&&/SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(deckGL.getParameter(driverInfo.UNMASKED_RENDERER_WEBGL));
      const paintMaterial=softwareDeckPaint(T,softwareDeck);
      const standardMaterial=options=>paintMaterial(new T.MeshStandardMaterial(options));
      function paintModel(root){
        if(!softwareDeck)return;
        root.traverse(o=>{
          if(Array.isArray(o.material))o.material.forEach(paintMaterial);
          else paintMaterial(o.material);
        });
      }
      renderer.localClippingEnabled=true;
      if(T.sRGBEncoding!==undefined)renderer.outputEncoding=T.sRGBEncoding;
      const scene=new T.Scene();scene.background=new T.Color(0x101b25);
      const camera=new T.OrthographicCamera(-10,10,10,-10,.1,150);
      scene.add(new T.HemisphereLight(0xe8f5ff,0x405261,1.5));
      const key=new T.DirectionalLight(0xffedcf,1.35);key.position.set(-6,15,8);scene.add(key);
      const canvas=renderer.domElement;canvas.tabIndex=0;canvas.dataset.calicoLivingCanvas="";
      canvas.setAttribute("aria-label","Палуба корабля: выбрать экипаж, затем клетку");viewport.append(canvas);
      const resources=new Set();let releaseCargo=null,plateDressing=null;
      function free(root){
        root.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});
      }
      function flush(){for(const r of resources)r.dispose?.();resources.clear();}
      release=()=>{releaseCargo?.();plateDressing?.dispose();plateDressing=null;free(scene);flush();renderer.dispose();renderer.forceContextLoss?.();};
      const cfg=window.BCMMiniSimConfig||{},catalog=Array.isArray(cfg.shipCatalog)?cfg.shipCatalog:[];
      const ship=catalog.find(s=>s.id===session.shipId),selection=window.BCMMiniCrewSelection;
      const raw=selection?.shipId===session.shipId&&selection.shipFile?.startsWith("mesh/ships/")?selection.shipFile.slice(5):ship?.flight;
      const file=raw?(raw.startsWith("ships/")?raw:"ships/"+raw):session.shipId==="calico-evac"?"ships/medium/calico_evac_v1/calico_evac.glb":null;
      if(!file)throw Error("Корпус не найден в каталоге: "+session.shipId);
      const hull=(await load(new URL("../mesh/"+file,voyageBase()).href)).scene;
      if(!valid()){free(hull);flush();return;}
      free(hull);
      paintModel(hull);
      const {shell,bodyBox,fit,deckY,sectionAt}=deck.fitHullDeck(T,hull,session.shipId);
      scene.add(shell);
      if(!fit)throw Error("Не удалось вписать палубу в сечение корпуса");
      const {cellX,cellZ,originX,originZ}=fit;
      // Configure the current hull before restoring cargo, sites and crew cells.
      const deckCells=deck.configureDeckSection(fit,z=>sectionAt(deckY,z));
      if(grid)grid.cells=deckCells;
      // QA: hull section width per deck row, to see how much of the fuselage the rooms use.
      canvas.dataset.deckFit=JSON.stringify({cellX:+cellX.toFixed(3),cellZ:+cellZ.toFixed(3),rowScale:deck.rowScale,rows:Array.from({length:deck.WALK_H+2},(_,i)=>{const s=sectionAt(deckY,originZ+(i-deck.deckRow(9)-1)*cellZ);return s?+((s.maxX-s.minX)/cellX).toFixed(1):0;})});
      // All hull geometry above the floor is cut away, including greebles
      // and structural bars. No coplanar hull/metal surfaces at deck height.
      const clip=new T.Plane(new T.Vector3(0,-1,0),deckY-.055);
      hull.traverse(o=>{if(o.isMesh&&o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){m.clippingPlanes=[clip];m.needsUpdate=true;}});
      canvas.dataset.hullFile=file;
      const centerRow=deck.deckRow(9);
      const pos=(x,y)=>new T.Vector3(originX+(x-5)*cellX,deckY,originZ+(y-centerRow)*cellZ);
      // Flat continuous metal, single non-overlapping triangle surface.
      // MeshBasicMaterial keeps the specified dark finish independent of
      // exposure and avoids the previous white blown-out bulkheads.
      const finish=deck.DECK_FINISH;
      const floorMat=new T.MeshBasicMaterial({color:finish.floor,side:T.DoubleSide}),doorMat=new T.MeshBasicMaterial({color:finish.door,side:T.DoubleSide});
      const wallMat=new T.MeshBasicMaterial({color:finish.wall}),wallEdge=new T.MeshBasicMaterial({color:finish.trim});
      // Reuse the authored T03 kit already used in Hull Dive. The view owns
      // exactly three maps, with guarded async load and disposal on close.
      const kits=window.BCMHoldKits,plateKit=kits?.kitFor(ship||{id:session.shipId});
      if(kits?.createPlateDressing&&T.TextureLoader){
        plateDressing=kits.createPlateDressing(T,{floor:floorMat,wall:wallMat,trim:wallEdge});
        plateDressing.set(plateKit);
      }
      const gridLines=new T.Group();gridLines.visible=false;scene.add(gridLines);
      const gridMaterial=new T.LineBasicMaterial({color:0x7395a6,transparent:true,opacity:.35});
      const gridSegments=[];
      const box=(sx,sy,sz,mat,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);scene.add(m);return m;};
      const floorVerts=[],doorVerts=[],roomMeshes=new Map(),roomVerts=new Map(),roomMaterials=new Map(),roomTileState={};
      const tileLoader=new T.TextureLoader(),tileRequests=new Map();
      function tileFor(key,material){
        if(!tileRequests.has(key))tileRequests.set(key,new Promise(resolve=>{
          tileLoader.load(new URL("../textures/deck/"+key+".webp",voyageBase()).href,tex=>{
            if(!valid()){tex.dispose();resolve(null);return;}
            tex.wrapS=tex.wrapT=T.RepeatWrapping;
            if(T.SRGBColorSpace!==undefined)tex.colorSpace=T.SRGBColorSpace;
            else if(T.sRGBEncoding!==undefined)tex.encoding=T.sRGBEncoding;
            resources.add(tex);resolve(tex);
          },undefined,()=>resolve(null));
        }));
        tileRequests.get(key).then(tex=>{
          if(!tex||!valid())return;
          material.map=tex;material.color.setHex(0xffffff);material.needsUpdate=true;
        });
      }
      function materialsFor(room){
        const id=room||"corridor";
        if(!roomMaterials.has(id)){
          const spec=deck.roomDressing(id),f=new T.MeshBasicMaterial({color:finish.floor,side:T.DoubleSide}),w=new T.MeshBasicMaterial({color:finish.wall});
          roomMaterials.set(id,{floor:f,wall:w});
          roomTileState[id]={floor:spec.floor,wall:spec.wall};
          tileFor(spec.floor,f);tileFor(spec.wall,w);
        }
        return roomMaterials.get(id);
      }
      const wallThickness=Math.min(.08,cellX*.18),wallHeight=Math.min(.35,cellX*.65);
      for(const c of deckCells){
        const p=pos(c.x,c.y),q=deck.deckCellBounds(fit,c),id=c.room||"corridor";
        if(!roomVerts.has(id))roomVerts.set(id,[]);
        const v=roomVerts.get(id),roomMats=materialsFor(id);
        // Adjacent quads share an exact edge, not overlapping box surfaces.
        v.push(q.minX,deckY,q.minZ,q.maxX,deckY,q.minZ,q.maxX,deckY,q.maxZ,q.minX,deckY,q.minZ,q.maxX,deckY,q.maxZ,q.minX,deckY,q.maxZ);
        const outline=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,z])=>new T.Vector3(p.x+x*cellX/2,p.y+.014,p.z+z*cellZ/2));
        if(softwareDeck){
          // Retain both strokes along shared edges for the same alpha blending.
          for(let i=1;i<outline.length;i++)gridSegments.push(outline[i-1],outline[i]);
        }else gridLines.add(new T.Line(new T.BufferGeometry().setFromPoints(outline),gridMaterial));
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
          if(deck.walkCell(c.x+dx,c.y+dy))continue;
          const sx=dx?wallThickness:cellX,sz=dy?wallThickness:cellZ;
          const wall=box(sx,wallHeight,sz,roomMats.wall,p.x+dx*cellX/2,p.y+wallHeight/2,p.z+dy*cellZ/2);
          const edge=box(sx,.035,sz,wallEdge,wall.position.x,p.y+wallHeight+.0175,wall.position.z);
          if(c.room){if(!roomMeshes.has(c.room))roomMeshes.set(c.room,[]);roomMeshes.get(c.room).push(wall,edge);}
        }
      }
      if(softwareDeck)gridLines.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(gridSegments),gridMaterial));
      function makeFloor(vertices,material){
        const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));g.setAttribute("uv",new T.Float32BufferAttribute(deck.roomTileUV(vertices,fit),2));g.computeVertexNormals();
        const floor=new T.Mesh(g,material);scene.add(floor);return floor;
      }
      for(const [id,verts] of roomVerts)makeFloor(verts,materialsFor(id).floor).name="deck-floor-"+id;
      // Existing dark-finish diagnostic refers to the untextured fallback,
      // not the white tint required to display the authored tile faithfully.
      const floor={material:floorMat};
      // Physical barrier at each projected shared-hatch boundary, using
      // the same edge predicate as Crew and cargo. No additional gas state.
      const pressureGates=[],ductPlaced=new Set();
      const tripMat=new T.MeshBasicMaterial({color:0xff5347});
      const alarm=document.createElement("div");
      alarm.dataset.ductAlarm="";alarm.setAttribute("role","status");alarm.hidden=true;
      alarm.style.cssText="position:absolute;top:18%;left:50%;transform:translateX(-50%);pointer-events:none;background:#28191dee;color:#ffb69b;padding:5px 9px;border-radius:6px;font:600 13px system-ui;white-space:nowrap";
      viewport.append(alarm);
      const ductOpenMat=new T.MeshBasicMaterial({color:0x78e3a1}),ductClosedMat=new T.MeshBasicMaterial({color:0x9b7bd9}),ductPipeMat=new T.MeshBasicMaterial({color:0x47717e});
      const hatchMarkerMat=new T.MeshBasicMaterial({color:0x73c9cf}),hatchClosedMat=new T.MeshBasicMaterial({color:0xdb9960});
      const fanOffMat=new T.MeshBasicMaterial({color:0x788490}),fanOnMat=new T.MeshBasicMaterial({color:0x59c7ee}),fanNoPowerMat=new T.MeshBasicMaterial({color:0xe3ac58}),airFlowMat=new T.MeshBasicMaterial({color:0x94def3});
      const filterOffMat=new T.MeshBasicMaterial({color:0x867b67}),filterActiveMat=new T.MeshBasicMaterial({color:0x7fd58a}),filterWaitMat=new T.MeshBasicMaterial({color:0xe3ac58}),filterFullMat=new T.MeshBasicMaterial({color:0xd66755});
      for(const c of deck.WALK_CELLS)for(const [dx,dy] of [[1,0],[0,1]]){
        const n=deck.walkCell(c.x+dx,c.y+dy);if(!n||deck.compartment(c)===deck.compartment(n))continue;
        const p=pos(c.x+dx*.5,c.y+dy*.5);
        const mesh=box(dx?wallThickness:cellX,wallHeight,dy?wallThickness:cellZ,wallEdge,p.x,p.y+wallHeight/2,p.z);
        mesh.visible=false;
        const index=deck.hatchIndex(c,n);
        const marker=index>=0?box(Math.min(.20,cellX*.32),.10,Math.min(.20,cellZ*.32),hatchMarkerMat,p.x,p.y+wallHeight+.065,p.z):null;
        if(marker)marker.visible=false;
        let valve=null,pipe=null,fan=null,filter=null,flowArrow=null;
        // One independent narrow duct per actual compartment boundary.
        // Offset it beside the rectangular hatch control, above the cut wall.
        if(index>=0&&!ductPlaced.has(index)){
          ductPlaced.add(index);
          const vx=p.x+(dy?cellX*.32:0),vz=p.z+(dx?cellZ*.32:0),vy=p.y+wallHeight+.12;
          pipe=box(dx?cellX*.86:.07,.055,dy?cellZ*.86:.07,ductPipeMat,vx,vy-.04,vz);
          valve=new T.Mesh(new T.SphereGeometry(Math.min(.15,cellX*.19),12,8),ductClosedMat);
          valve.position.set(vx,vy+.065,vz);scene.add(valve);valve.visible=pipe.visible=false;
          const fx=p.x-(dy?cellX*.36:0),fz=p.z-(dx?cellZ*.36:0),size=Math.min(.23,cellX*.27,cellZ*.27);
          fan=box(size,.13,size,fanOffMat,fx,vy+.075,fz);fan.visible=false;
          // Separate elongated filter housing, offset into the adjoining
          // corridor along the duct axis rather than over the three controls.
          filter=box(dx?size*1.45:size,.12,dy?size*1.45:size,filterOffMat,vx+dx*cellX*.52,vy+.09,vz+dy*cellZ*.52);filter.visible=false;
          const scale=box(size*1.6,.045,size*.52,filterFullMat,0,.095,0);
          filter.add(scale);scale.visible=false;
          flowArrow=new T.Mesh(new T.ConeGeometry(size*.30,size*.85,8),airFlowMat);
          flowArrow.position.set(vx,vy+.24,vz);flowArrow.visible=false;scene.add(flowArrow);
        }
        pressureGates.push({c,n,mesh,marker,index,valve,pipe,fan,filter,flowArrow,dx,dy,orientation:Math.sign(deck.compartment(n)-deck.compartment(c))});
      }
      if(!cargo||!builds||!live)throw Error("Deck item/build modules not loaded");
      loadItems();
      const roster=session.roster(),crew=session.voyage().crew;
      const freshActors=!actors;
      if(!actors)actors=deck.createWalkCrew(roster.map(p=>({...p,room:crew[p.id]?.at||p.room})));
      if(!grid){
        deck.configureSystemProps([...savedSites.flatMap(s=>s.cells),...items.filter(i=>i.cell).map(i=>i.cell),...actors.map(a=>a.cell)],savedSites.flatMap(s=>s.cells));
        const restoredGrid=live.createGrid(actors);builds.restoreSites(restoredGrid,items,savedSites);grid=restoredGrid;if(migrated){saveItems();migrated=false;}
        for(const a of actors)if(builds.isOccupied(grid,a.cell)){
          const cell=deck.WALK_CELLS.find(c=>c.room===a.cell.room&&!c.door&&!cargo.fixedBlocked(c)&&!builds.isOccupied(grid,c)&&!actors.some(other=>other!==a&&other.cell===c));
          if(cell){a.cell=cell;a.x=cell.x;a.y=cell.y;}
        }
      }
      // The pilot named by the session stands at the console: on a fresh deck, and after walking back while it was closed.
      const seatPilot=()=>{
        const pilot=actors.find(a=>a.id===session.helmCrewId()),helm=cargo.fixedProps.find(p=>p.system==="helm");
        if(pilot&&helm&&(freshActors||pilot.cell.room!=="bridge"||Math.abs(pilot.cell.x-helm.x)+Math.abs(pilot.cell.y-helm.y)!==1)){
          const cell=deck.WALK_CELLS.find(c=>c.room==="bridge"&&Math.abs(c.x-helm.x)+Math.abs(c.y-helm.y)===1&&!cargo.fixedBlocked(c)&&!builds.isOccupied(grid,c)&&!items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y)&&!actors.some(a=>a!==pilot&&a.cell===c));
          if(cell&&!pilot.carrying){construction?.cancel(pilot);transport?.cancel(pilot);Object.assign(pilot,{cell,x:cell.x,y:cell.y,path:[],moving:false,restingBunk:null});}
          else session.setPhysicalHelm(null);
        }
      };
      if(session.shipId==="calico-evac")seatPilot();
      if(freshActors&&session.shipId==="calico-evac"){
        const nav=actors.find(a=>roster[a.index]?.post==="navigator"&&a.cell.room==="bridge");
        const radar=cargo.fixedProps.find(p=>p.system==="radar");
        if(nav&&radar){
          const cell=deck.WALK_CELLS.filter(c=>c.room==="bridge"&&!c.door&&Math.abs(c.x-radar.x)+Math.abs(c.y-radar.y)===1&&
            !cargo.fixedBlocked(c)&&!builds.isOccupied(grid,c)&&!items.some(i=>i.cell?.x===c.x&&i.cell?.y===c.y)&&
            !actors.some(a=>a!==nav&&a.cell===c)).sort((a,b)=>b.y-a.y)[0];
          if(cell){nav.cell=cell;nav.x=cell.x;nav.y=cell.y;}
        }
      }
      const rackAt=c=>grid.sites.find(s=>s.type==="rack"&&s.status==="built"&&s.cell.x===c.x&&s.cell.y===c.y);
      if(!transport)transport=cargo.createTransport(actors,items,saveItems,{blocked:c=>builds.isOccupied(grid,c),storage:c=>!!rackAt(c),damage:()=>window.BCMCalicoVoyageHost?.damage(session.shipId),onHatch:({index,open,pressure})=>{status.textContent="Переборка "+(index+1)+(open?" открыта":" закрыта")+(open&&pressure>25?" · ДЕКОМПРЕССИЯ "+Math.round(pressure)+" kPa":"");},onDuct:({index,open,pressure})=>{status.textContent="Клапан "+(index+1)+(open?" открыт":" закрыт")+(open?" · ΔP "+Math.round(pressure)+" kPa":"");},onDuctFan:({index,direction,power})=>{status.textContent="Вентилятор "+(index+1)+" · "+(direction===0?"стоп":(direction>0?"к корме":"к носу")+(power?" · "+Math.round(power*100)+"%":" · нет тяги"));},onDuctFilter:({index,enabled,load,capacity,operating,removed})=>{status.textContent="Фильтр газа и дыма "+(index+1)+" · "+(removed?"Сброс за борт · CO₂ сохранён":enabled?(operating?"очистка":"ожидание / насыщен"):"обход")+" · "+Math.round(load/capacity*100)+"% заполнения";},anchored:c=>grid.sites.some(s=>s.cells.some(p=>p.x===c.x&&p.y===c.y))});
      if(!construction)construction=live.createConstruction(grid,items,transport,saveItems,{damage:()=>window.BCMCalicoVoyageHost?.damage(session.shipId),
        meals:{wanted:()=>session.larderShort?.()===true,add:a=>{if(session.addMeal())status.textContent=crewTitle(a.id)+" · порция готова · еда в кладовой: "+session.supplies().food;showStock();}}});
      function showStock(){
        const earned = session.ringEarnings();
        const bonus = earned ? (window.BCMDialogue?.language === "en"
          ? "Ring · +" + earned + " cr total   |   "
          : "Кольцо · +" + earned + " кр. всего   |   ") : "";
        const text=bonus+Object.entries(transport.stock()).filter(([k])=>k!=="airpump").map(([k,n])=>names[k]+": "+(k==="tools"?window.BCMCalicoVoyageHost?.damage(session.shipId)?.cargo?.().toolkits??0:n)).join(" · ");if(inventory.textContent!==text)inventory.textContent=text;
      }
      showStock();
      const props=[],propAssets=new Map(),systemWearTint=new T.Color(0xff4935);
      const physicalProp=item=>{
        const kind=deck.cargoVisual(item),spec=deck.CARGO_VISUALS[kind];
        return {item,room:item.cell?deck.walkCell(item.cell.x,item.cell.y)?.room:null,x:item.cell?.x??5,y:item.cell?.y??deck.deckRow(16),kind,file:spec.file||"procedural:"+kind,assetKey:spec.file||kind};
      };
      // Reusable low-poly containers for the two food variants. These are
      // original shapes, not recolored crates; the rest use existing GLBs.
      function foodModel(kind){
        const group=new T.Group(),material=(color,metalness=0)=>standardMaterial({color,metalness,roughness:.65});
        const add=(g,m,x,y,z)=>{const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
        if(kind==="wc"){
          // The toilet of the Crew: three walls, a bowl and a lamp, open to the camera above.
          const wall=material(0x6d8a92,.2),china=material(0xeef5f5),dark=material(0x22343b),lamp=new T.Mesh(new T.BoxGeometry(.2,.06,.08),new T.MeshBasicMaterial({color:0x59f6a0}));
          add(new T.BoxGeometry(1,.05,1),material(0x2c4a55),0,.025,0);add(new T.BoxGeometry(1,1.1,.07),wall,0,.55,-.47);
          for(const x of [-.47,.47])add(new T.BoxGeometry(.07,1.1,1),wall,x,.55,0);
          add(new T.BoxGeometry(.44,.42,.18),china,0,.55,-.33);add(new T.CylinderGeometry(.2,.13,.36,16),china,0,.22,-.02);
          const seat=add(new T.TorusGeometry(.17,.05,8,20),china,0,.41,-.02);seat.rotation.x=Math.PI/2;add(new T.CylinderGeometry(.13,.13,.02,16),dark,0,.4,-.02);
          lamp.position.set(0,1.13,-.47);lamp.name="deck-wc-lamp";group.add(lamp);
        }else if(kind==="ration"){
          const foil=material(0xc5b996,.65),seal=material(0x485f69,.3),label=material(0x9db986);
          for(let i=0;i<2;i++){
            const y=.10+i*.14,x=i*.025;
            add(new T.BoxGeometry(.88,.13,.60),foil,x,y,0);
            for(const z of [-.29,.29])add(new T.BoxGeometry(.9,.025,.068),seal,x,y+.055,z);
            add(new T.BoxGeometry(.32,.012,.34),label,x,y+.07,0);
          }
        }else if(kind==="tools"){
          const red=material(0xc23b2c,.25),steel=material(0xb9c2c6,.7),dark=material(0x2a3136,.4);
          add(new T.BoxGeometry(.86,.34,.42),red,0,.18,0);add(new T.BoxGeometry(.90,.07,.46),dark,0,.37,0);
          for(const x of [-.24,.24]){add(new T.BoxGeometry(.05,.20,.05),steel,x,.50,0);add(new T.BoxGeometry(.10,.10,.03),steel,x,.30,.225);}
          add(new T.BoxGeometry(.53,.05,.06),steel,0,.61,0);
        }else if(kind==="airpump"){
          const body=material(0x2f7fb8,.35),tank=material(0x8fd8ff,.3),dark=material(0x20282e,.5),brass=material(0xe0a83c,.6);
          add(new T.BoxGeometry(.80,.12,.50),dark,0,.06,0);add(new T.BoxGeometry(.38,.42,.40),body,-.18,.33,0);
          add(new T.CylinderGeometry(.16,.16,.62,14),tank,.22,.43,0);add(new T.CylinderGeometry(.06,.10,.10,10),brass,.22,.79,0);
          add(new T.CylinderGeometry(.035,.035,.60,8),dark,-.30,.80,0);add(new T.ConeGeometry(.11,.16,12),brass,-.30,1.12,0);
        }else{
          const glass=material(0x779b52,.15),cap=material(0xc8b375,.55),label=material(0xe1d7b1);
          for(const x of [-.22,.22]){
            add(new T.CylinderGeometry(.18,.2,.53,12),glass,x,.28,0);
            add(new T.CylinderGeometry(.205,.205,.085,12),cap,x,.59,0);
            add(new T.CylinderGeometry(.183,.191,.18,12),label,x,.30,0);
          }
        }
        return group;
      }
      function setPropBody(p,asset,key){
        if(p.body&&p.assetKey===key)return;
        if(p.body)p.pivot.remove(p.body);
        const body=asset.clone(true);
        // Keep original model transform inside a centering parent.
        const centered=new T.Group();centered.add(body);
        const b=new T.Box3().setFromObject(centered),s=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());
        const k=Math.min(cellX*.88/Math.max(.001,s.x),cellZ*.88/Math.max(.001,s.z),1.2/Math.max(.001,s.y));
        centered.position.sub(new T.Vector3(c.x,b.min.y,c.z));p.pivot.add(centered);
        p.body=centered;p.assetKey=key;p.baseScale=k;p.modelSize=Math.max(s.x,s.y,s.z);p.needsFit=true;
      }
      function addProp(prop,asset){
        const pivot=new T.Group();scene.add(pivot);pivot.position.copy(pos(prop.x,prop.y));
        const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.4,depthWrite:false}));
        shadow.rotation.x=-Math.PI/2;shadow.scale.set(cellX*.46,cellZ*.43,1);shadow.position.copy(pivot.position);shadow.position.y+=.007;scene.add(shadow);
        const itemLabel=null; // physical cargo is identified by its authored shape
        const p={...prop,pivot,shadow,itemLabel,assetKey:null};setPropBody(p,asset,prop.assetKey||prop.file);// The table and the toilet are as big as the people who use them, not as one cell of the grid.
        if(prop.life){const size=new T.Box3().setFromObject(asset).getSize(new T.Vector3());p.baseScale=(prop.kind==="wc"?1.15:.62)/Math.max(.001,size.y);shadow.visible=false;}
        pivot.scale.setScalar(p.baseScale);props.push(p);return p;
      }
      for(const prop of [...cargo.fixedProps,...Object.entries(deck.CARGO_VISUALS).map(([kind,spec])=>({file:spec.file,kind,templateOnly:true}))]){
        const key=prop.file||prop.kind;
        let asset=propAssets.get(key);
        if(!asset){
          asset=prop.file?(await load(new URL("../../"+prop.file,voyageBase()).href)).scene:foodModel(prop.kind);
          if(!valid()){free(asset);flush();return;}
          free(asset);
          paintModel(asset);
          propAssets.set(key,asset);
        }
        if(!prop.templateOnly)addProp(prop,asset);
      }
      const cargoViews=live.createItemViews({
        create(item){const prop=physicalProp(item);return addProp(prop,propAssets.get(prop.assetKey));},
        attach(p,item){
          const prop=physicalProp(item);
          // The pooled holder can change from scrap to harvested food.
          // Replace its shared template, not its private label/shadow.
          setPropBody(p,propAssets.get(prop.assetKey),prop.assetKey);Object.assign(p,prop);
          if(!props.includes(p))props.push(p);
          scene.add(p.pivot,p.shadow);p.pivot.rotation.set(0,0,0);
          p.pivot.scale.setScalar(p.baseScale);p.pivot.position.copy(pos(p.x,p.y));
          p.shadow.visible=true;p.shadow.position.copy(p.pivot.position);p.shadow.position.y+=.007;
          if(p.itemLabel){p.itemLabel.textContent=itemLabelText(item);viewport.append(p.itemLabel);}
          p.needsFit=true;
        },
        detach(p){
          const index=props.indexOf(p);if(index>=0)props.splice(index,1);
          p.pivot.parent?.remove(p.pivot);p.shadow.parent?.remove(p.shadow);p.itemLabel?.remove();
        },
        destroy(p){
          // Only the shadow is private. Template geometry/materials stay alive.
          p.shadow.geometry.dispose();p.shadow.material.dispose();p.pivot.remove(p.body);p.body=null;
        }
      });
      releaseCargo=()=>{
        cargoViews.clear();
        propAssets.clear();
      };
      cargoViews.sync(items);
      const models=new Map();
      crewNames=id=>models.get(id)?.label.textContent||id;
      // IDEA-160 (owner 27.12): on the deck walk the player's own people, whoever's wallet it is. The race model stands in until the
      // figure of the NFT is built, and stays when the card cannot be had. Nobody chosen: the same default Crew as in the hold.
      const crewCore=window.BCMCrewCore;await crewCore?.defaultCrew?.();if(!valid())return;
      async function wearPerson(model,actor,profile,spec){
        if(!crewCore?.crewSolid)return;
        try{
          if(!profile)return;
          const figure=await crewCore.crewSolid(profile,{lite:true});if(!valid()||models.get(actor.id)!==model)return;
          const body=crewCore.crewSolidModel(T,figure),height=1.55*spec.height/1.78;
          free(body);paintModel(body);
          model.headAnchor.parent?.remove(model.headAnchor);model.mesh.remove(model.body);model.mesh.add(body);
          Object.assign(model,{body,solid:body,bodyHeight:height,baseScale:height/figure.height,joints:[]});model.mesh.scale.setScalar(model.baseScale);
          for(const side of ["L","R"])for(const kind of ["thigh","shin","foot","upper_arm","forearm","hand"]){const node=body.getObjectByName(kind+"_"+side);if(node)model.joints.push({node,kind,side,rest:node.rotation.x});}
          model.headAnchor=crewHeadAnchor(T,body);
          // For the bunk: how far the back stands out behind the feet, and how to lay the tail along the legs.
          body.updateMatrixWorld(true);const inverse=new T.Matrix4().copy(body.matrixWorld).invert(),tail=body.getObjectByName("tail"),back=new T.Box3(),point=new T.Vector3();let end=null;
          body.traverse(o=>{
            const p=o.isMesh&&o.geometry.attributes.position;if(!p)return;let ofTail=false;for(let n=o;n&&n!==body;n=n.parent)if(n===tail)ofTail=true;
            for(let i=0;i<p.count;i+=1){point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(ofTail){tail.worldToLocal(point);if(!end||point.lengthSq()>end.lengthSq())end=point.clone();}else back.expandByPoint(point.applyMatrix4(inverse));}
          });
          model.back=Math.max(0,-back.min.z);
          if(tail){
            // Turned to the legs, and curled up to end at the feet, so that it stays on the bed.
            const root=body.worldToLocal(tail.getWorldPosition(new T.Vector3())).y;
            model.tail={node:tail,rest:tail.rotation.x,lying:end?Math.atan2(end.z,-end.y):0,curl:end?Math.min(1,root/end.length()):1};
          }
        }catch(error){model.solidError=String(error?.message||error);}
      }
      const layTail=(m,down)=>{const t=m.tail;if(t){t.node.rotation.x=t.rest+(down?t.lying:0);t.node.scale.setScalar(down?t.curl:1);}};
      const dressPeople=()=>{for(const m of models.values())if(m.solid)crewCore.poseCrewSolid(m.solid);};
      const WATCH_POSTS={pilot:{system:"helm",to:"к штурвалу"},navigator:{system:"radar",to:"к радару"},
        medical:{system:"pump",to:"в лазарет",roomy:true},rig:{system:"engine",to:"к реактору",roomy:true},weapons:{system:"gun",to:"к турели",roomy:true}};
      const crewTitle=id=>{
        const title=models.get(id)?.label.textContent;if(!title)return id;
        const twin=[...models].some(([other,m])=>other!==id&&m.label.textContent===title),number=/-(\d+)$/.exec(id)?.[1];
        return twin&&number?title+" "+number:title;
      };
      if(window.BCMMiniSimSession?.mode==="multi")restoreLocalCrew();
      else selected.fill(null);
      for(const [slot,id] of selected.entries()){
        if(!actors.some(a=>a.id===id))selected[slot]=null;
      }
      if(selected[1]===selected[0])selected[1]=null;
      selected[0]??=actors.find(a=>a.id===returningHero&&a.id!==selected[1])?.id||actors.find(a=>a.id!==selected[1])?.id||null;
      returningHero=null;
      // The stand-in is of the race of the one who comes: a raccoon does not start as a tall human.
      for(const actor of actors){
        const profile=voyageCrewProfile(session.shipId,actor.index,crewAboard(session.shipId)),species=profile?.species||profile?.spec||"human",spec=voyageCrewModel(species);
        const body=(await load(new URL("../mesh/characters 3d/"+spec.file,voyageBase()).href)).scene;
        if(!valid()){free(body);flush();return;}
        free(body);
        window.BCMCrewCore?.paintCrewModel?.(body,true);
        paintModel(body);
        const pivot=new T.Group(),mesh=new T.Group();scene.add(pivot);pivot.add(mesh);mesh.add(body);
        body.updateMatrixWorld(true);
        const b=new T.Box3().setFromObject(body),s=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());
        if(!(s.y>0))throw Error("Crew GLB invalid");
        body.position.sub(new T.Vector3(c.x,b.min.y,c.z));mesh.scale.setScalar(1.55*spec.height/1.78/s.y);
        const label=document.createElement("span");label.className="calico-crew-label";label.dataset.crewId=actor.id;label.textContent=voyageCrewLabel(profile,roster[actor.index]?.post,hooks.english?.(),actor.id);viewport.append(label);
        const joints=[];
        for(const side of ["L","R"])for(const kind of ["thigh","shin","foot","upper_arm","forearm","hand"]){
          const node=body.getObjectByName(kind+"_"+side);if(node)joints.push({node,kind,side,rest:node.rotation.x});
        }
        const carrySocket=new T.Group();carrySocket.name="physical-cargo:"+actor.id;pivot.add(carrySocket);
        const model={pivot,mesh,body,headAnchor:crewHeadAnchor(T,body),carrySocket,bodyHeight:1.55*spec.height/1.78,label,baseScale:mesh.scale.x,joints,phase:0,stride:0,profile:window.BCMCrewRig?.rigProfile(species,profile?.sex)};
        models.set(actor.id,model);wearPerson(model,actor,profile,spec);
      }
      // A folding helm seat deploys on the occupied side of the console.
      const helmSeat=new T.Group();
      helmSeat.visible=false;
      scene.add(helmSeat);
      function seatPart(w,h,d,x,y,z,color){
        const part=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}));
        part.position.set(x,y,z);helmSeat.add(part);
      }
      seatPart(.19,.36,.19,0,.18,0,0x657784);
      seatPart(.56,.1,.48,0,.39,0,0x254456);
      seatPart(.56,.65,.1,0,.73,-.23,0x243644);
      seatPart(.48,.08,.12,0,1,-.23,0xe49b4c);
      for(const side of [-1,1])seatPart(.065,.08,.4,side*.29,.61,0,0x507389);
      const radarSeat=helmSeat.clone();
      scene.add(radarSeat);
      function poseAtConsole(seat,consoleProp,operator){
          seat.visible=!!operator;
          seat.userData.operator=operator?.id;
          if(operator){
            const m=models.get(operator.id);
            m.pivot.rotation.y=Math.atan2(consoleProp.x-operator.x,consoleProp.y-operator.y);
            seat.position.copy(m.pivot.position);
            seat.rotation.y=m.pivot.rotation.y;
            m.mesh.position.y=.44-m.bodyHeight*.49;
            for(const j of m.joints){
              if(j.kind==="thigh")j.node.rotation.x=j.rest-1.48;
              if(j.kind==="shin")j.node.rotation.x=j.rest+1.48;
              if(j.kind==="upper_arm")j.node.rotation.x=j.rest-.6;
              if(j.kind==="forearm")j.node.rotation.x=j.rest-.85;
            }
          }
      }
      // IDEA-157: the Crew nobody leads lives on the deck by the rules of the hold (calico-deck-life.js): eats, sleeps, goes to the toilet.
      const messSeat=helmSeat.clone();scene.add(messSeat);
      const lifeMats=new Map(),lifeHatches=new Map(),wcLamps=[];
      for(const p of props)if(p.kind==="wc")p.pivot.traverse(o=>{if(o.name==="deck-wc-lamp"){o.material=o.material.clone();wcLamps.push(o);}});
      const lifeWord=p=>{const kind=p.doing==="walk"?p.going:p.doing,word=window.BCMHoldLife?.WORDS[kind]?.[hooks.english?.()?1:0];return !word||p.doing==="alarm"?"":(p.doing==="walk"?"→ ":"")+word;};
      function stepLife(elapsed,damage){
        const make=window.BCMCalicoDeckLife;if(!make||!window.BCMHoldLife||!damage||window.BCMMiniSimConfig?.deckLife===false)return;
        const claimed=a=>!!damage.crewSurvival?.(a.id)?.incapacitated||!!damage.isCrewSurvivalClaimed?.(a.id);
        deckLife??=make.create({actors,grid,items,hooks:{storage:window.localStorage,shipId:damage.shipInfo?.().id||session.shipId,
          busy:a=>selected.includes(a.id)||onAlarm.has(a.id)||!!a.carrying||!!construction.job(a)||!!transport.task(a)||repairOrder?.actor===a||evaApproach?.actor===a||eva?.actor===a||!!session.emergency(a.id)||!!session.rescue(a.id)||claimed(a),
          blocked:c=>cargo.fixedBlocked(c)||builds.isOccupied(grid,c),canCross:(a,b)=>deck.passageOpen(a,b,window.BCMCalicoVoyageHost?.damage(session.shipId)),
          safe:c=>{const D=window.BCMCalicoVoyageHost?.damage(session.shipId),room=window.BCMCalicoVoyageCore?.compartmentConditions(c.room||"corridor",D);return !room||window.BCMCalicoVoyageCore.habitableRoom(room);},
          profile:a=>voyageCrewProfile(session.shipId,a.index,crewAboard(session.shipId)),home:a=>{const room=session.job(a.id)?.duty;return deck.WALK_ROOMS[room]?room:roster[a.index]?.room||a.cell.room;},
          partX:id=>window.BCMCalicoVoyageHost?.damage(session.shipId)?.part?.(id)?.x,onDuty:(kind,id,place)=>{window.BCMCalicoVoyageHost?.damage(session.shipId)?.tend?.(place);},
          seated:a=>{const watch=WATCH_POSTS[roster[a.index]?.post];return !!watch&&!watch.roomy;},
          power:()=>(window.BCMCalicoVoyageHost?.damage(session.shipId)?.equipmentPower?.("life")??1)>0,
          plates:()=>(window.BCMCalicoVoyageHost?.damage(session.shipId)?.ship?.().parts||[]).filter(p=>p.kind==="plate")}});
        deckLife.step(elapsed*(window.BCM_LIFE_SPEED||1));
      }
      function drawLife(now){
        messSeat.visible=false;for(const m of lifeMats.values())m.visible=false;for(const m of lifeHatches.values())m.visible=false;
        for(const m of models.values())m.pivot.visible=true;
        const people=deckLife?.people()||[];
        for(const p of people){
          const a=actors.find(a=>a.id===p.id),m=models.get(p.id),word=lifeWord(p);
          if((m.label.dataset.doing||"")!==word){m.label.dataset.doing=word;m.tagWidth=0;}
          m.pivot.visible=!p.hidden;
          if(p.below){
            let hatchUnder=lifeHatches.get(p.id);
            if(!hatchUnder){hatchUnder=new T.Group();const hole=new T.Mesh(new T.CircleGeometry(.36,28),new T.MeshBasicMaterial({color:0x04090d})),rim=new T.Mesh(new T.RingGeometry(.36,.46,28),new T.MeshBasicMaterial({color:0xe2a93b}));hole.rotation.x=rim.rotation.x=-Math.PI/2;hatchUnder.add(hole,rim);scene.add(hatchUnder);lifeHatches.set(p.id,hatchUnder);}
            hatchUnder.visible=true;hatchUnder.position.copy(m.pivot.position);hatchUnder.position.y+=.03;continue;
          }
          if(p.hidden||a.moving)continue;
          if(p.doing==="food"&&p.look){
            poseAtConsole(messSeat,p.look,a);
            // The table is wider than its cell: the seat stands back from it.
            const turn=m.pivot.rotation.y,back=.34;for(const o of [m.pivot,messSeat]){o.position.x-=Math.sin(turn)*back;o.position.z-=Math.cos(turn)*back;}
            const bite=Math.max(0,Math.sin(now*.004));for(const j of m.joints)if(j.side==="R"){if(j.kind==="upper_arm")j.node.rotation.x=j.rest-.6-.35*bite;if(j.kind==="forearm")j.node.rotation.x=j.rest-.85-1.05*bite;}
          }else if(p.mat){
            let mat=lifeMats.get(p.id);
            if(!mat){mat=new T.Group();const cloth=new T.Mesh(new T.BoxGeometry(.7,.06,1.75),new T.MeshBasicMaterial({color:0x3f6f9a})),pillow=new T.Mesh(new T.BoxGeometry(.5,.12,.3),new T.MeshBasicMaterial({color:0xd8dde0}));pillow.position.set(0,.05,-.72);mat.add(cloth,pillow);scene.add(mat);lifeMats.set(p.id,mat);}
            mat.visible=true;mat.position.copy(m.pivot.position);mat.position.y+=.03;mat.position.z+=m.bodyHeight/2;
            m.pivot.rotation.y=0;m.mesh.rotation.x=-Math.PI/2;layTail(m,true);m.pivot.position.y+=m.solid?.06+m.back*m.mesh.scale.x:.16;m.pivot.position.z+=m.bodyHeight;
          }else if(p.look){
            m.pivot.rotation.y=Math.atan2((p.look.x-a.x)*cellX,(p.look.y-a.y)*cellZ);
            if(["unclog","cook","help",...Object.keys(window.BCMHoldLife.DUTIES)].includes(p.doing))for(const j of m.joints)if(j.kind==="upper_arm"||j.kind==="forearm")j.node.rotation.x=j.rest-.6+Math.sin(now*.012)*.28;
          }
        }
        const clogged=deckLife?.toilet().clogged,inside=people.some(p=>p.doing==="toilet");
        for(const l of wcLamps)l.material.color.setHex(clogged?0xff5a45:inside?0xffb642:0x59f6a0);
      }
      function seatState(seat,a,model){
        if(!seat.visible||seat.userData.operator!==a.id)return null;
        return {bentLegs:model.joints.filter(j=>(j.kind==="thigh"||j.kind==="shin")&&Math.abs(j.node.rotation.x-j.rest)>1).length};
      }
      canvas.dataset.crewModels=String(models.size);
      // R7: the outside expedition is a small walkable extension of this
      // very scene. No payout on opening the airlock or collecting the rock.
      let eva=null,evaApproach=null;
      const evaGroup=new T.Group();evaGroup.visible=false;scene.add(evaGroup);
      // Bake facet shading once so deck lighting cannot bleach the EVA surface.
      // Equal positions on adjacent faces get the same displacement. Keep the path level.
      const rockGeometry=new T.IcosahedronGeometry(1,3);
      const vertices=rockGeometry.getAttribute("position"),colors=[];
      const rockMaterial=new T.MeshBasicMaterial({vertexColors:true});
      for(let i=0;i<vertices.count;i++){
        const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
        const ridge=Math.sin(13*x+4*z)*Math.cos(9*z-6*y);
        const r=1+.1*ridge+.055*Math.sin(6*z+5*x);
        const path=y>.7&&Math.abs(x)<.42&&Math.abs(z)<.55;
        vertices.setXYZ(i,x*r,path ? .85+.025*ridge:y*r,z*r);
      }
      const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
      const sun=new T.Vector3(-.6,.7,.35).normalize();
      for(let i=0;i<vertices.count;i+=3){
        a.fromBufferAttribute(vertices,i);b.fromBufferAttribute(vertices,i+1);c.fromBufferAttribute(vertices,i+2);
        const vein=Math.abs(a.x+.28*Math.sin(6*a.z)-.13)<.095;
        const light=Math.max(0,b.sub(a).cross(c.sub(a)).normalize().dot(sun));
        const tint=new T.Color(vein?0xbd844e:0x657380).multiplyScalar(.32+.7*light+.13*Math.sin(i));
        for(let j=0;j<3;j++)colors.push(tint.r,tint.g,tint.b);
      }
      rockGeometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
      const asteroid=new T.Mesh(rockGeometry,rockMaterial);asteroid.scale.set(2.7,.55,3.2);evaGroup.add(asteroid);
      const ramp=new T.Mesh(new T.BoxGeometry(.9,.14,1),new T.MeshBasicMaterial({color:0x647783}));evaGroup.add(ramp);
      const nugget=new T.Mesh(new T.DodecahedronGeometry(.24),standardMaterial({color:0xb5a47c,metalness:.65,roughness:.5}));evaGroup.add(nugget);
      const helmet=new T.Mesh(new T.SphereGeometry(.34,12,8),standardMaterial({color:0x9ddbe4,transparent:true,opacity:.55,metalness:.25,roughness:.25}));helmet.visible=false;scene.add(helmet);
      const hatch=new T.Mesh(new T.TorusGeometry(.28,.065,8,20),new T.MeshBasicMaterial({color:0x68def3}));hatch.rotation.x=-Math.PI/2;hatch.visible=false;scene.add(hatch);
      const cargoCells=deck.WALK_CELLS.filter(c=>c.room==="cargo"&&!c.door).sort((a,b)=>b.y-a.y||Math.abs(a.x-5)-Math.abs(b.x-5));
      const cellEqual=(a,b)=>a?.x===b?.x&&a?.y===b?.y;
      const freeEvaCell=(c,a)=>!cargo.fixedBlocked(c)&&!builds.isOccupied(grid,c)&&!actors.some(o=>o!==a&&cellEqual(o.cell,c))&&!items.some(i=>cellEqual(i.cell,c));
      const airlockCell=a=>cargoCells.find(c=>freeEvaCell(c,a));
      const actualSector=()=>host.running()&&host.selectedShip()?.id===session.shipId?host.sector():null;
      const evaOptions=(sector,damage)=>({sectorKey:sector?sector.x+","+sector.y:null,damage,powered:hooks.powered?.()===true,physicalScrap:transport.stock().scrap||0});
      function currentEvaOptions(){const sector=actualSector(),D=host.damage(session.shipId);if(sector){session.setVoyage(window.BCMCalicoVoyageCore.locate(session.voyage(),sector));}return evaOptions(sector,D);}
      function canEva(a){if(session.shipId!=="calico-evac"||!a||!actualSector())return false;const o=currentEvaOptions();return !a.carrying&&!o.damage?.isCrewSurvivalClaimed?.(a.id)&&o.damage?.crewSurvival?.(a.id)?.airSeconds>0&&session.canPhysicalSalvage(a.id,o)&&!!airlockCell(a);}
      function endEva(){if(!eva)return;eva.lease.release();eva=null;evaGroup.visible=false;helmet.visible=false;menu.disabled=holdButton.disabled=buildButton.disabled=controlButton.disabled=false;evaButton.textContent="Шлюз";}
      const oldRelease=release;release=()=>{endEva();oldRelease?.();};
      function enterEva(a,cell){
        if(!cellEqual(a.cell,cell)||a.moving||!canEva(a))return false;
        const opts=currentEvaOptions(),lease=opts.damage.claimCrewSurvival(a.id);if(!lease)return false;
        if(a.id===session.helmCrewId())session.setPhysicalHelm(null);
        const start=pos(cell.x,cell.y),z=Math.max(bodyBox.max.z,start.z)+.6;
        eva={actor:a,cell,lease,sectorKey:opts.sectorKey,x:0,y:0,cooldown:0,loot:false,startZ:z,startX:start.x};
        asteroid.position.set(start.x,deckY-.47,z+2);ramp.position.set(start.x,deckY-.12,(start.z+z)/2);ramp.scale.z=z-start.z+.3;
        nugget.position.set(start.x,deckY+.28,z+3.2);nugget.visible=true;evaGroup.visible=true;
        setDirect(true);followId=a.id;canvas.focus({preventScroll:true});menu.disabled=holdButton.disabled=buildButton.disabled=controlButton.disabled=true;
        status.textContent="Шлюз · выход в скафандре";updateEvaGuide();return true;
      }
      function requestEva(a){
        if(eva||!canEva(a))return false;
        const cell=airlockCell(a);cancelCrewOrder(a);a.restingBunk=null;session.command(a.id,"cargo");
        if(cellEqual(a.cell,cell)&&!a.moving)return enterEva(a,cell);
        const blocked=c=>!freeEvaCell(c,a);
        if(!deck.orderWalk(a,cell,blocked,(u,v)=>deck.passageOpen(u,v,host.damage(session.shipId))))return false;
        evaApproach={actor:a,cell};status.textContent="Crew → шлюз";return true;
      }
      function evaPosition(){return new T.Vector3(eva.startX+eva.x*.65,deckY,eva.startZ+eva.y*.8);}
      function updateEvaGuide(){
        const english=hooks.english?.();
        const goal=eva.loot?(english?"Hatch":"Шлюз"):(english?"Scrap":"Лом");
        const dy=(eva.loot?0:4)-eva.y;
        const next=eva.x?(eva.x>0?"← ":"→ ")+Math.abs(eva.x):dy?(dy>0?"↓ ":"↑ ")+Math.abs(dy):"A";
        const label=goal+" · "+next+" · "+Math.ceil(eva.lease.read()?.airSeconds||0)+"s";
        if(evaButton.textContent!==label)evaButton.textContent=label;
      }
      function evaStep(x,y){
        if(!eva||eva.cooldown>0||eva.lease.read()?.incapacitated)return false;
        const [dx,dy]=Math.abs(x)>Math.abs(y)?[Math.sign(x),0]:[0,Math.sign(y)];if(!dx&&!dy)return false;
        const nx=Math.max(-1,Math.min(1,eva.x+dx)),ny=Math.max(0,Math.min(4,eva.y+dy));
        if(nx===eva.x&&ny===eva.y)return false;eva.x=nx;eva.y=ny;eva.cooldown=.18;return true;
      }
      function evaAct(){
        if(!eva)return false;
        if(eva.lease.read()?.incapacitated)return true;
        if(!eva.loot&&eva.y===4&&eva.x===0){eva.loot=true;status.textContent="Лом найден · вернись к шлюзу";updateEvaGuide();return true;}
        if(eva.y!==0||eva.x!==0)return true;
        const e=eva,o=currentEvaOptions();
        if(e.loot&&e.sectorKey===o.sectorKey){
          const cell=cargoCells.find(c=>freeEvaCell(c,e.actor)&&!cellEqual(c,e.cell));
          if(!cell){
            // The hatch may be the last clear cell. Never block re-entry or consume the sector.
            endEva();
            status.textContent=hooks.english?.()?"Crew aboard · hold full · scrap left outside":"Экипаж на борту · трюм полон · лом остался снаружи";
            return true;
          }
          // Credit only after the return to the hatch. Both inventory views
          // receive the same one-unit haul; never credit a failed expedition.
          if(session.completePhysicalSalvage(e.actor.id,o)){
            items.push(window.BCMShipDeckItems.createItem({id:"eva-scrap:"+o.sectorKey+":"+Date.now(),type:"scrap",cell}));saveItems();showStock();status.textContent="Шлюз · +1 лом в трюме";
          }else status.textContent="Шлюз · сбор недоступен";
        }
        endEva();return true;
      }
      evaButton.onclick=()=>{if(eva)evaAct();else requestEva(actors.find(a=>a.id===selected[0]));};

      let heroAct=()=>false,buildType=null,buildSlot=0,planCell=null,planRefresh=0,buildIndex=0,direct=true,followId=null,repairOrder=null;
      const manualActors=[null,null];
      // A surviving controller can move between primary and partner in one frame.
      // Snapshot both before dispatch, including buttons ignored in the current role.
      const heldButtons=new Map();
      function sampleDeckButtons(controller){
        if(!controller)return 0;
        let mask=0;
        for(let i=0;i<=11;i++)if(controller.buttons[i]?.pressed)mask|=1<<i;
        const prior=heldButtons.get(controller.index)||0;
        heldButtons.set(controller.index,mask);
        return mask&~prior;
      }
      let evaFocusSlot=0;
      let touchAxis=[0,0],touchPointer=null,viewTurn=null,doorTrack=null,doorRoom=null;
      const transition=window.BCMSceneTransition,reduced=()=>!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const keys=new Set(),motionKeys=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight"]);
      const roomNames={bridge:"Мостик",medbay:"Лазарет",turret:"Турель",power:"Машинное отделение",workshop:"Мастерская",cargo:"Трюм"};
      let lastRoom=null,roomUntil=0;
      const roomTitle=document.createElement("div");roomTitle.setAttribute("aria-live","polite");
      Object.assign(roomTitle.style,{position:"absolute",top:"8%",left:"50%",transform:"translateX(-50%)",padding:"6px 12px",background:"#101b25df",color:"#fff",pointerEvents:"none",zIndex:"4"});
      roomTitle.hidden=true;viewport.append(roomTitle);
      function setDirect(on){
        if(eva&&!on)return;recentre();setHelp(false);
        direct=on;followId=null;manualActors.fill(null);keys.clear();touchAxis=[0,0];touchPointer=null;touchPad.hidden=!direct;lastRoom=null;roomTitle.hidden=true;
        controlButton.textContent=direct?"Герой · R3":"Колония · R3";
        controlButton.setAttribute("aria-pressed",String(direct));
        if(direct&&!selected[0])selected[0]=actors.find(a=>a.id!==selected[1])?.id??null;
        // First screen = the hero walking (DESIGN_HOLD_CALICO §0): the camera follows from the first frame, not after the first step.
        if(direct)followId=selected[0]||null;
        writeHint();
      }
      // The line names the buttons of the device in hand; the frame loop rewrites it when the player changes it.
      let hintPad=null;
      function writeHint(){
        hintPad=window.BCMInputDevice?.kind==="pad";
        const heroPad="Геймпад: стик / крестовина — ходьба, A — действие, X — разрез корабля, Y — строить, B — отмена и колония, LB / RB — повернуть, LT / RT — зум, R3 — колония, Start — меню, Back — выход.";
        const colonyPad="Геймпад: стик — курсор, A — приказ, X — разрез корабля, Y — строить, B — отмена, LB / RB — повернуть, LT / RT — зум, правый стик — сдвиг, R3 — герой, Start — меню, Back — выход.";
        hint.textContent=hintPad?(direct?heroPad:colonyPad)
          :direct?"WASD / стрелки — ходьба. K — разрез корабля и обратно. Пробел — грядка, груз или стеллаж перед собой. Q/E — повернуть, колесо — ближе, тяни — сдвиг."
          :"Клик — выбрать Crew или дать приказ. Q/E — повернуть, колесо — ближе, тяни — сдвиг.";
      }
      setDirect(true);controlButton.onclick=()=>{setDirect(!direct);canvas.focus({preventScroll:true});};
      function keyDown(e){
        if(held||viewTurn)return;
        if(unfoldAt>0&&!["KeyK","KeyX"].includes(e.code))unfoldAt=0;
        // The flight guard captures keydown on window before it reaches the menu.
        if(valid()&&!buildMenu.hidden&&buildMenu.contains(e.target)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
          const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[e.code];
          if(step){e.preventDefault();e.stopImmediatePropagation();selectBuild(buildIndex+step);return;}
        }
        if(eva&&e.code==="KeyX")return;
        if(valid()&&(e.code==="KeyX"||e.code==="KeyK")&&!e.repeat&&buildMenu.hidden&&!buildType&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
          e.preventDefault();e.stopImmediatePropagation();holdButton.click();return;
        }
        if(valid()&&/^(Equal|Minus|NumpadAdd|NumpadSubtract|Home)$/.test(e.code)&&!e.ctrlKey&&!e.metaKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||"")){
          e.preventDefault();if(e.code==="Home")recentre();else{userZoom*=/Equal|Add/.test(e.code)?1.2:1/1.2;clampView();}return;
        }
        if(valid()&&(e.code==="KeyQ"||e.code==="KeyE")&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||"")){
          e.preventDefault();e.stopImmediatePropagation();turnView(e.code==="KeyE"?1:-1);return;
        }
        if(valid()&&direct&&(e.code==="Space"||e.code==="Enter")&&!e.repeat&&buildMenu.hidden&&!/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target?.tagName||"")){
          if(heroAct()){e.preventDefault();e.stopImmediatePropagation();return;}
        }
        if(!valid()||!motionKeys.has(e.code)||e.ctrlKey||e.metaKey||e.altKey||!buildMenu.hidden)return;
        if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||""))return;
        e.preventDefault();e.stopImmediatePropagation();
        if(!direct)setDirect(true);
        const firstPress=!keys.has(e.code);
        keys.add(e.code);
        // Start the first deck edge even if the key is released before the next frame.
        // Held motion continues in the normal input loop. EVA has its own step cadence.
        if(firstPress&&!e.repeat&&!eva)steer(0,...keyboardAxis());
      }
      function keyUp(e){if(!keys.has(e.code))return;keys.delete(e.code);e.preventDefault();e.stopImmediatePropagation();}
      const clearKeys=()=>{keys.clear();touchAxis=[0,0];touchPointer=null;manualActors.fill(null);};
      keyboardInput=keyDown;document.addEventListener("keyup",keyUp,true);
      window.addEventListener("blur",clearKeys);document.addEventListener("visibilitychange",clearKeys);
      const releaseInput=release;release=()=>{keyboardInput=null;document.removeEventListener("keyup",keyUp,true);window.removeEventListener("blur",clearKeys);document.removeEventListener("visibilitychange",clearKeys);controlButton.onclick=null;releaseInput?.();};
      // A deliberate D-pad press overrides stick drift. Keep both players on the
      // same camera-relative manual path, including collision and facing.
      function walkAxes(p){
        const b=p?.buttons;
        const down=i=>!!b?.[i]?.pressed;
        if(down(12)||down(13)||down(14)||down(15))
          return [Number(down(15))-Number(down(14)),Number(down(13))-Number(down(12))];
        return [Number(p?.axes?.[0])||0,Number(p?.axes?.[1])||0];
      }
      function steer(slot,x,y){
        [x,y]=screenToDeck(x,y);
        if(eva&&selected[slot]===eva.actor.id){if(deck.manualDirection(x,y))evaStep(x,y);return;}
        if(!deck.manualDirection(x,y)){manualActors[slot]=null;return;}
        let a=assignPadCrew(slot);
        if(!a&&slot===0){a=actors.find(a=>a.id!==selected[1]);if(a)selected[0]=a.id;}
        if(!a)return;
        if(slot===0&&!eva)followId=a.id;
        a.restingBunk=null;
        if(manualActors[slot]!==a.id){
          cancelCrewOrder(a);manualActors[slot]=a.id;
        }
        a.face=Math.abs(x)>=Math.abs(y)?[Math.sign(x),0]:[0,Math.sign(y)];
        if(!a.moving&&transport.manualStep(a,x,y))status.textContent=crewTitle(a.id)+" · прямое управление";
      }
      function cancelCrewOrder(actor){
        if(evaApproach?.actor===actor)evaApproach=null;
        if(repairOrder?.actor===actor)repairOrder=null;
        construction.cancel(actor);
        transport.cancel(actor);
      }
      // A touch press takes one edge immediately; holding keeps walking.
      for(const [label,x,y] of [["↑",0,-1],["←",-1,0],["↓",0,1],["→",1,0]]){
        const b=document.createElement("button");b.type="button";b.textContent=label;
        b.dataset.calicoHeroDirection=x+","+y;b.setAttribute("aria-label",{"↑":"Вперёд","←":"Влево","↓":"Назад","→":"Вправо"}[label]);
        b.onpointerdown=e=>{
          if(!valid()||held||viewTurn||!direct||touchPointer!==null)return;
          e.preventDefault();b.setPointerCapture(e.pointerId);touchPointer=e.pointerId;touchAxis=[x,y];steer(0,x,y);
        };
        const releaseTouch=e=>{if(touchPointer===e.pointerId){touchAxis=[0,0];touchPointer=null;}};
        b.onpointerup=b.onpointercancel=b.onlostpointercapture=releaseTouch;
        touchPad.append(b);
      }
      const touchAction=document.createElement("button");touchAction.type="button";touchAction.dataset.calicoHeroAction="";
      touchAction.textContent="A";touchAction.setAttribute("aria-label","Действие героя: грядка, отдых, взять, поставить");
      touchAction.onclick=()=>{if(valid()&&!held&&!viewTurn&&direct)heroAct();};touchPad.append(touchAction);
      function keyboardAxis(){return [Number(keys.has("KeyD")||keys.has("ArrowRight"))-Number(keys.has("KeyA")||keys.has("ArrowLeft")),Number(keys.has("KeyS")||keys.has("ArrowDown"))-Number(keys.has("KeyW")||keys.has("ArrowUp"))];}
      const buildHint=document.createElement("p");buildHint.dataset.calicoBuildHint="";
      buildHint.textContent="Крестовина — выбрать · A — строить · B — отмена";buildMenu.append(buildHint);
      const buildOptions=Object.entries(builds.CATALOG).map(([type,def])=>{
        const b=document.createElement("button");b.type="button";b.dataset.calicoBuildType=type;
        b.textContent=buildNames[type]+" · "+def.scrap+" лом";
        b.onclick=()=>{clearPlan();buildType=type;buildMenu.hidden=true;canvas.focus({preventScroll:true});status.textContent=buildNames[type]+" · укажи клетку";};
        buildMenu.append(b);return b;
      });
      // Owner 19.12 (H2): the pad selection is drawn by the game, not left
      // to :focus-visible, which stays hidden after a mouse click into the deck.
      function markBuild(i){
        buildIndex=(i+buildOptions.length)%buildOptions.length;
        buildOptions.forEach((b,j)=>b.toggleAttribute("data-calico-build-selected",j===buildIndex));
      }
      function selectBuild(i){
        markBuild(i);
        buildOptions[buildIndex].focus({preventScroll:true});
      }
      // Keep Tab, arrows and a subsequent pad confirmation on the same blueprint.
      buildOptions.forEach((button,i)=>button.addEventListener("focus",()=>markBuild(i)));

      const unfinishedNear=a=>grid.sites.find(s=>s.status!=="built"&&s.cells.some(c=>Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)<=1));
      function ownsBuild(slot){return slot===buildSlot&&(!!buildType||!buildMenu.hidden);}
      function toggleBuild(slot){
        if(eva)return;
        if(ownsBuild(1-slot))return;
        if(slot===1&&!assignPadCrew(slot)){status.textContent="Стройка · выбери свободного Crew";return;}
        clearPlan();
        // Building stays in hero mode: the blueprint stands in front of the hero (owner 17.12, no cursor on a pad).
        if(!buildMenu.hidden){buildMenu.hidden=true;buildType=null;canvas.focus({preventScroll:true});return;}
        buildType=null;buildSlot=slot;buildMenu.hidden=false;selectBuild(0);
      }
      buildButton.onclick=()=>toggleBuild(0);
      // A proposed site is an uncommitted hologram. It never reserves cells
      // or starts hauling until the player explicitly confirms.
      const planMesh=new T.Group(),planGeometry=new T.BoxGeometry(1,1,1);
      const planMaterial=new T.MeshBasicMaterial({color:0x5ae4ff,transparent:true,opacity:.32,depthWrite:false});
      const planEdges=new T.LineBasicMaterial({color:0x79ecff,transparent:true,opacity:.95});
      const planOutline=new T.EdgesGeometry(planGeometry);
      for(let i=0;i<4;i++){
        const tile=new T.Mesh(planGeometry,planMaterial);tile.add(new T.LineSegments(planOutline,planEdges));
        planMesh.add(tile);
      }
      planMesh.visible=false;scene.add(planMesh);
      // C3: reuse the finished prop's GLB and fit before spending any scrap.
      const previewRoot=new T.Group(),previews=new Map();
      const previewMat=new T.MeshBasicMaterial({color:0x59e7ff,transparent:true,opacity:.52,depthWrite:false});
      previewRoot.visible=false;scene.add(previewRoot);
      function previewBuild(p){
        const def=builds.CATALOG[p.type],file=deck.buildPropFile({type:p.type});
        const center=pos(p.cell.x+(def.width-1)/2,p.cell.y+(def.height-1)/2);
        previewRoot.position.copy(center);previewRoot.position.y+=.045;
        previewRoot.visible=true;
        const color=!p.valid?0xff6262:p.powerWarning||p.missing?0xffb749:0x59e7ff;
        previewMat.color.setHex(color);planMaterial.color.setHex(color);
        for(const [key,model] of previews)if(model)model.visible=key===p.type;
        if(!file||previews.has(p.type))return;
        previews.set(p.type,null);
        siteModel(file).then(src=>{
          if(!src||!valid())return;
          const model=fitSiteModel({s:{type:p.type}},src,false);
          model.traverse(o=>{if(o.isMesh)o.material=previewMat;});
          model.visible=buildType===p.type;
          previews.set(p.type,model);previewRoot.add(model);
        }).catch(()=>{}); // The coloured footprint remains usable when a model is unavailable.
      }
      const planInfo=document.createElement("p");planInfo.setAttribute("aria-live","polite");
      const confirmPlan=document.createElement("button");confirmPlan.type="button";confirmPlan.dataset.calicoBuildConfirm="";confirmPlan.textContent="Построить · A";
      const cancelPlan=document.createElement("button");cancelPlan.type="button";cancelPlan.dataset.calicoBuildCancel="";cancelPlan.textContent="Отмена · B";
      planPanel.append(planInfo,confirmPlan,cancelPlan);
      let planQueued=false;
      function clearPlan(){planQueued=false;planCell=null;planRefresh=0;planMesh.visible=false;previewRoot.visible=false;planPanel.hidden=true;}
      function planData(){return planCell&&buildType?builds.plan(grid,items,buildType,planCell,window.BCMCalicoVoyageHost?.damage(session.shipId)?.electricalPower?.()??1):null;}
      function showPlan(cell){
        planCell=cell;const p=planData();if(!p){clearPlan();return;}
        planMesh.visible=true;planPanel.hidden=false;
        planMaterial.color.setHex(p.valid?0x5ae4ff:0xff6262);planEdges.color.setHex(p.valid?0x79ecff:0xff8b81);
        for(const [i,tile] of planMesh.children.entries()){
          const c=p.cells[i];tile.visible=!!c;if(!c)continue;
          tile.position.copy(pos(c.x,c.y));tile.position.y+=.022;tile.scale.set(cellX*.94,.04,cellZ*.94);
        }
        syncPlan();
      }
      function syncPlan(){
        const p=planData();if(!p)return;
        const actor=actors.find(a=>a.id===selected[buildSlot]);
        const warning=p.requiresPower?(p.powerWarning?" · Питание "+Math.round(p.power*100)+"% — нужен реактор":" · Питание требуется"):" · Без питания";
        // Owner 19.12 (live, gamepad): "строит бесконечно, никогда не построит". The button went grey for hidden
        // reasons; a walking hero (always moving under the stick) never enabled it. Walking no longer blocks,
        // and every remaining reason is written next to the button.
        const busy=!actor?"выбери свободного Crew":actor.carrying?"Crew несёт груз — поставь его":construction.job(actor)?"Crew уже строит":transport.task(actor)?"Crew везёт лом":"";
        const text=buildNames[p.type]+" · "+p.cost+" лом (есть "+p.stock+")"+warning+
          (!p.valid?" · Место занято / проход закрыт":p.missing?" · Не хватает "+p.missing+" лома":"")+(busy?" · "+busy:"");
        if(planInfo.textContent!==text)planInfo.textContent=text;
        confirmPlan.disabled=!p.valid||!!busy;
        // A press while the hero walks waits for the stop (construction.place refuses a moving Crew).
        if(planQueued&&!confirmPlan.disabled&&actor&&!actor.moving){planQueued=false;confirmPlan.onclick();}
        planMaterial.color.setHex(p.valid?0x5ae4ff:0xff6262);planEdges.color.setHex(p.valid?0x79ecff:0xff8b81);
        if(planCell)previewBuild(p);
      }
      confirmPlan.onclick=()=>{
        syncPlan();if(confirmPlan.disabled||!planCell)return;
        const actor=actors.find(a=>a.id===selected[buildSlot]);
        if(actor&&actor.moving){planQueued=true;status.textContent="Стройка начнётся, как только Crew остановится";return;}
        const site=construction.place(actor,buildType,planCell);
        if(site){clearPlan();buildType=null;status.textContent="Чертёж · доставка лома";canvas.focus({preventScroll:true});}
        else status.textContent="Нельзя строить здесь / Crew занят";
      };
      cancelPlan.onclick=()=>{clearPlan();buildType=null;canvas.focus({preventScroll:true});status.textContent="Чертёж отменён";};
      function closeBuild(){buildMenu.hidden=true;cancelPlan.click();}
      const siteViews=new Map();
      function siteView(s){
        const def=builds.CATALOG[s.type],group=new T.Group(),ghost=new T.Group(),solid=new T.Group(),sprouts=[];
        const w=cellX*def.width*.92,d=cellZ*def.height*.92,h=Math.min(.7,Math.max(.19,cellX*.75));
        const center=pos(s.cell.x+(def.width-1)/2,s.cell.y+(def.height-1)/2);
        group.position.copy(center);group.add(ghost,solid);scene.add(group);
        function block(parent,x,y,z,sx,sy,sz,color,opacity=1){
          const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),standardMaterial({color,roughness:.78,transparent:opacity<1,opacity,depthWrite:opacity===1}));
          m.position.set(x,y,z);parent.add(m);return m;
        }
        block(ghost,0,.045,0,w,.09,d,0x58bbd2,.42);
        block(ghost,0,h*.32,0,w*.95,h*.55,d*.95,0x4599b9,.25);
        block(solid,0,h*.10,0,w,h*.2,d,0x435a60);
        if(s.type==="hydro_bed"){
          block(solid,0,h*.20,0,w*.82,h*.18,d*.82,0x514135);
          for(const x of [-w*.45,w*.45])block(solid,x,h*.27,0,w*.10,h*.4,d,0x546f73);
          for(const z of [-d*.45,d*.45])block(solid,0,h*.27,z,w,h*.4,d*.10,0x546f73);
          for(let stage=1;stage<=3;stage++){
            const g=new T.Group();solid.add(g);sprouts.push(g);
            for(const x of [-w*.26,0,w*.26])for(const z of [-d*.20,d*.20]){
              const stem=h*(.18+stage*.24);
              block(g,x,h*.29+stem*.5,z,w*.035,stem,w*.035,0x528748);
              const leaf=new T.Mesh(new T.SphereGeometry(Math.max(.025,w*.045*stage),7,5),standardMaterial({color:stage===3?0x91c756:0x469a55}));
              leaf.position.set(x,h*.29+stem,z);leaf.scale.set(1.35,.65,1);g.add(leaf);
            }
          }
        }else if(s.type==="water_filter"){
          for(const x of [-w*.23,w*.23]){
            const m=new T.Mesh(new T.CylinderGeometry(w*.18,w*.18,h*.85,10),standardMaterial({color:0x467f9f,roughness:.4}));m.position.set(x,h*.65,0);solid.add(m);
          }
        }else if(s.type==="workbench"){
          block(solid,0,h*.55,0,w,h*.18,d,0x8a7457);
          for(const x of [-w*.35,w*.35])block(solid,x,h*.28,0,w*.12,h*.4,d*.75,0x3c5054);
          block(solid,w*.25,h*.74,0,w*.2,h*.16,d*.30,0xa9a36d);
        }else if(s.type==="bunk"){
          block(solid,0,h*.36,0,w*.8,h*.32,d*.8,0x657d87);block(solid,0,h*.55,-d*.28,w*.68,h*.16,d*.20,0xb7c9b4);
        }else if(s.type==="rack"){
          for(const x of [-w*.4,w*.4])block(solid,x,h*.55,0,w*.10,h,d,0x526269);
          for(const y of [.25,.65,1])block(solid,0,h*y,0,w,h*.08,d,0x826c48);
        }else{
          block(solid,0,h*.5,0,w*.65,h*.6,d*.6,0x465860);block(solid,0,h*.9,d*.15,w*.16,h*.15,d*.8,0x884b49);
        }
        const label=document.createElement("div");label.className="calico-site-label";label.dataset.siteId=s.id;
        const lamp=s.type==="rack"?block(group,0,h*1.04,0,w*.65,h*.09,d*.24,0x65dfae):s.type==="bunk"?block(group,w*.43,h*.72,-d*.35,w*.12,h*.12,d*.09,0x65dfae):null;
        const caption=document.createElement("span"),bar=document.createElement("progress");bar.max=1;bar.value=0;label.append(caption,bar);viewport.append(label);
        const v={s,group,ghost,solid,sprouts,label,caption,bar,lamp,models:new Map(),modelFile:null};siteViews.set(s.id,v);return v;
      }
      // Owner 17.12: one ship at two angles — a finished build is the same model on the deck and in the hold
      // (deck.buildPropFile). Blocks above stay only until the model arrives; a blueprint is the model as a blue ghost.
      const siteModelAssets=new Map();
      function siteModel(file){
        if(!siteModelAssets.has(file))siteModelAssets.set(file,load(new URL("../../"+file,voyageBase()).href).then(g=>{
          free(g.scene);
          if(!valid()){flush();return null;}
          return g.scene;
        }));
        return siteModelAssets.get(file);
      }
      function fitSiteModel(v,src,ghost){
        const def=builds.CATALOG[v.s.type],w=cellX*def.width*.92,d=cellZ*def.height*.92;
        const body=src.clone(true),holder=new T.Group();holder.add(body);
        if(v.s.type==="bunk")body.rotation.y-=Math.PI/2; // GLB length X, deck footprint Z
        const b=new T.Box3().setFromObject(holder),size=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());
        body.position.sub(new T.Vector3(c.x,b.min.y,c.z));
        holder.scale.setScalar(Math.min(w/Math.max(.001,size.x),d/Math.max(.001,size.z),1.4/Math.max(.001,size.y)));
        if(ghost)holder.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.map=null;o.material.transparent=true;o.material.opacity=.6;o.material.depthWrite=false;o.material.color?.setHex(0x58bbd2);if(o.material.emissive)o.material.emissive.setHex(0x1d5a70);o.material.needsUpdate=true;}});
        return holder;
      }
      function syncSiteModel(v){
        const def=builds.CATALOG[v.s.type],file=deck.buildPropFile?.(v.s,def.growSeconds);
        if(!file||v.modelFile===file)return;
        v.modelFile=file;
        siteModel(file).then(src=>{
          if(!src||v.modelFile!==file||!v.group.parent)return;
          if(!v.models.has(file)){
            const solid=fitSiteModel(v,src,false),ghost=fitSiteModel(v,src,true);
            solid.name="site-model:"+v.s.type;ghost.name="site-ghost:"+v.s.type;
            // Reveal the solid from the floor up, keeping the unfinished part as a blueprint.
            const height=new T.Box3().setFromObject(solid).getSize(new T.Vector3()).y;
            const lower=new T.Plane(new T.Vector3(0,-1,0),v.group.position.y);
            const upper=new T.Plane(new T.Vector3(0,1,0),-v.group.position.y);
            for(const [part,plane] of [[solid,lower],[ghost,upper]])part.traverse(o=>{
              if(!o.isMesh)return;
              if(part===solid)o.material=o.material.clone();
              o.material.clippingPlanes=[plane];
            });
            paintModel(solid);paintModel(ghost);
            v.solid.add(solid);v.ghost.add(ghost);v.models.set(file,{solid,ghost,lower,upper,height});
          }
          for(const [key,m] of v.models){m.solid.visible=m.ghost.visible=key===file;}
          for(const o of [...v.solid.children,...v.ghost.children])if(!/^site-(model|ghost):/.test(o.name))o.visible=false;
          v.sprouts.length=0;v.label.dataset.siteModel=file.split("/").pop();
        }).catch(()=>{});
      }
      function cropStage(s){return !s.crop?0:Math.min(3,1+Math.floor(s.crop.elapsed/10));}
      function siteAssembly(s){
        const v=siteViews.get(s.id),m=v?.models.get(v.modelFile);
        if(!m?.height||m.lower.constant!==-m.upper.constant)return null;
        return {scaleY:v.solid.scale.y,fraction:Math.min(1,(m.lower.constant-v.group.position.y)/m.height)};
      }
      function syncSites(){
        const rect=canvas.getBoundingClientRect();
        for(const s of grid.sites){
          const v=siteViews.get(s.id)||siteView(s),built=s.status==="built",stage=cropStage(s),def=builds.CATALOG[s.type];
          const progress=built?1:Math.max(0,Math.min(1,s.progress/def.seconds));
          v.ghost.visible=!built;v.solid.visible=progress>0;v.visualProgress=progress;
          const model=v.models.get(v.modelFile);
          if(model){
            v.solid.scale.y=1;
            const cut=v.group.position.y+model.height*progress+(built ? .001 : 0);
            model.lower.constant=cut;model.upper.constant=-cut;
          }else v.solid.scale.y=progress;
          const occupied=actors.some(a=>a.restingBunk===s.id);
          if(v.lamp){
            v.lamp.visible=built;
            if(s.type==="rack"){
              const full=items.some(i=>i.carriedBy===null&&cellEqual(i.cell,s.cell));
              // A long amber bar marks a load, a short green one a free slot.
              v.lamp.scale.x=full?1:.35;
              v.lamp.material.color.setHex(full?0xffb642:0x53f0ac);
              v.lamp.material.emissive.setHex(full?0x9e5008:0x147653);
            }else v.lamp.material.color.setHex(occupied?0xe2aa56:0x65dfae);
          }
          v.sprouts.forEach((g,i)=>{g.visible=stage===i+1;});syncSiteModel(v);
          const reason=construction.waitReason(s),job=construction.siteJob(s);
          const wait=reason==="clearance"?" · Освободите площадку":reason==="supply-cell"?" · Освободите клетку доставки":reason==="unsafe-atmosphere"?" · Опасная атмосфера":reason==="crew-incapacitated"?" · Crew недееспособен":reason==="product-claimed"?" · Груз занят":reason==="missing-water"?" · Запас воды пуст":reason==="missing-power"?" · Нет питания":reason==="missing-nitrogen"?" · Нет азота":reason==="missing-co2"?" · Нет CO₂":reason==="missing-vapor"?" · Нет водяного пара":"";
          const text=!built?buildNames[s.type]+" · "+Math.floor(s.progress/def.seconds*100)+"%"+wait:
            s.type==="hydro_bed"?(job?.phase==="deliver-food"?"Урожай · в кладовую":job?.phase==="fetch-food"?"Урожай · забрать":s.crop?(s.crop.watered?(s.crop.elapsed>=def.growSeconds?"Урожай созрел":"Рост "+stage+"/3 · "+Math.ceil(def.growSeconds-s.crop.elapsed)+" с при полном питании"):"Посеяно · полить") :job?.phase==="plant"?"Crew · посадка":"Грядка · посадить")+wait :def.recipe?(job?.phase==="study"?"Исследование руды · "+Math.floor(job.work/builds.STUDY.seconds*100)+"%":reason==="missing-ore"?"Верстак · нужна руда":job?.phase==="manufacture"?(s.type==="water_filter"?"Конденсация":"Переработка")+" · "+Math.floor(job.work/builds.cycleSeconds(s)*100)+"%":job?buildNames[s.type]+" · груз в пути":s.type==="water_filter"?"Фильтр · собрать воду":"Верстак · руда → лом"+(s.study?" · изучено "+s.study+"/"+builds.STUDY.levels:""))+wait:buildNames[s.type];
          const vapor=built&&s.type==="water_filter"?window.BCMCalicoVoyageHost?.damage(session.shipId)?.waterVapor?.(deck.compartment(deck.walkCell(s.cell.x,s.cell.y))):null;
          const display=(s.crop?.carbon>0&&s.crop.elapsed<def.growSeconds?text+" · CO₂→O₂":text)+(Number.isFinite(vapor)?" · Пар "+vapor.toFixed(2)+"/1":"");
          const fromDuct=construction.fromDuct(s)&&s.crop.elapsed<def.growSeconds&&!reason;
          v.caption.textContent=reason==="missing-power"?"⚡̸":reason==="missing-nitrogen"?"N₂ !":reason?"!":fromDuct?"↻ CO₂ + N₂":s.crop?.nitrogen>0?"N₂ ✓":"";
          v.label.dataset.ductFeed=String(fromDuct);
          v.bar.style.accentColor=fromDuct?"#59c7ee":"";
          v.label.setAttribute("aria-label",display);
          v.label.dataset.siteWait=reason||"";
          v.label.dataset.occupied=String(occupied);
          v.label.dataset.buildProgress=String(progress);
          v.label.classList.toggle("is-blocked",!!reason);
          if(s.crop?.carbon>0)v.label.title=(fromDuct?"Питание из фильтра · ":"")+"Углерод в растении: "+s.crop.carbon.toFixed(6)+" · Азот "+(s.crop.nitrogen||0).toFixed(6);else v.label.removeAttribute("title");
          v.bar.hidden=built&&!s.crop&&!["manufacture","study"].includes(job?.phase);v.label.hidden=v.bar.hidden&&!reason;v.bar.value=built?(def.recipe?((job?.work||0)/(job?.kind==="study"?builds.STUDY.seconds:builds.cycleSeconds(s))):(s.crop?.elapsed||0)/(def.growSeconds||1)):s.progress/def.seconds;
          const p=screen(pos(s.cell.x+(def.width-1)/2,s.cell.y+(def.height-1)/2));
          v.label.style.left=(p.x-rect.left)+"px";v.label.style.top=(p.y-rect.top)+"px";
        }
      }
      const ring=(color)=>{const m=new T.Mesh(new T.RingGeometry(.30,.39,32),new T.MeshBasicMaterial({color,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);return m;};
      const rings=[ring(0xffe0a1),ring(0x72e7ff)],cursor=ring(0x80ddff),partnerCursor=ring(0x72e7ff);
      const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),-deckY);
      function usePump(actor,prop){
        if(!actor||prop?.system!=="pump"||actor.restingBunk||actor.moving||actor.carrying||construction.job(actor)||transport.task(actor)||Math.abs(actor.cell.x-prop.x)+Math.abs(actor.cell.y-prop.y)>1)return false;
        const D=host.damage(session.shipId);if(!D||D.crewSurvival?.(actor.id)?.incapacitated)return false;
        return D.setEquipment("pump",!D.ship().equipment.pump);
      }
      function useBunk(actor,site){
        if(!actor||!site||site.type!=="bunk"||site.status!=="built"||actor.moving||actor.carrying||construction.job(actor)||transport.task(actor))return false;
        if(actor.restingBunk===site.id){actor.restingBunk=null;return true;}
        if(actors.some(a=>a!==actor&&a.restingBunk===site.id))return false;
        const cell=site.cells.map(c=>deck.walkCell(c.x,c.y)).find(c=>c&&Math.abs(c.x-actor.cell.x)+Math.abs(c.y-actor.cell.y)<=1&&!actors.some(a=>a!==actor&&a.cell.x===c.x&&a.cell.y===c.y));
        if(!cell)return false;
        actor.cell=cell;actor.x=cell.x;actor.y=cell.y;actor.path=[];actor.restingBunk=site.id;if(cell.room)session.command(actor.id,cell.room);return true;
      }
      function useRack(actor,cell){
        const stored=items.find(i=>i.carriedBy===null&&cellEqual(i.cell,cell));
        if(actor.carrying){
          status.textContent=transport.orderRack(actor,cell)?"Стеллаж · нести груз":"Стеллаж занят / путь закрыт";
        }else if(stored){
          status.textContent=transport.orderPickup(actor,stored)?"Стеллаж · забрать "+names[stored.type]:"Стеллаж · путь закрыт";
        }else status.textContent="Стеллаж пуст · принеси груз";
      }
      function pick(px,py,slot){
        if(eva)return;
        const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
        ray.setFromCamera(new T.Vector2((px-r.left)/r.width*2-1,1-(py-r.top)/r.height*2),camera);
        const actor=actors.find(a=>a.id===selected[slot]);
        let cargoHit=null,cargoDistance=Infinity;
        if(actor&&!actor.carrying)for(const p of props){
          if(!p.item||p.item.carriedBy!==null)continue;
          const hits=ray.intersectObject(p.pivot,true);
          if(hits.length&&hits[0].distance<cargoDistance){cargoDistance=hits[0].distance;cargoHit=p;}
        }
        let hit=null,best=Infinity,crewDirect=false;
        for(const a of actors){
          if(selected[1-slot]===a.id)continue;
          const hits=ray.intersectObject(models.get(a.id).mesh,true);
          if(hits.length&&hits[0].distance<best){best=hits[0].distance;hit=a;crewDirect=true;}
          else if(!hit&&!actor?.carrying){const b=screenFrame(models.get(a.id).mesh);if(px>=b.x&&px<=b.x+b.width&&py>=b.y&&py<=b.y+b.height)hit=a;}
        }
        const p=ray.ray.intersectPlane(plane,new T.Vector3());
        const cell=p&&deck.walkCell(Math.round((p.x-originX)/cellX+5),Math.round((p.z-originZ)/cellZ+centerRow));
        const centre=cell&&screen(pos(cell.x,cell.y),r);
        const cellDistance=centre?Math.hypot(px-centre.x,py-centre.y):Infinity;
        const cellIntent=!!centre&&cellDistance<=Math.max(4,Math.min(12,Math.abs(screen(pos(cell.x+.5,cell.y),r).x-centre.x)*.65));
        // Direct marker hit wins only over geometry behind it, not a
        // deliberate Crew/cargo selection in front of the marker.
        if(actor&&!ownsBuild(slot)){
          const controls=[];
          for(const gate of pressureGates)for(const [control,kind] of [[gate.marker,"hatch"],[gate.valve,"duct"],[gate.fan,"fan"],[gate.filter,"filter"]]){
            if(!control?.visible)continue;
            const hits=ray.intersectObject(control),p=screen(control.position,r);
            controls.push({gate,kind,visible:true,x:p.x,y:p.y,hit:hits[0]?.distance??Infinity});
          }
          // The already-selected operator must not hide its own valve;
          // other crew and cargo remain foreground selections.
          const foreground=Math.min(crewDirect&&hit!==actor?best:Infinity,cargoDistance);
          const picked=deck.pickPressureControl(controls,px,py,foreground);
          if(picked&&(Number.isFinite(picked.hit)||!cellIntent||Math.hypot(px-picked.x,py-picked.y)<cellDistance)){
            const gateHit=picked.gate,controlKind=picked.kind;
            const name=controlKind==="filter"?"Газовый фильтр":controlKind==="fan"?"Вентилятор":controlKind==="duct"?"Клапан":"Переборка";
            if(actor.carrying){status.textContent=name+" · сначала положи груз";return;}
            if(construction.job(actor))construction.cancel(actor);
            const ordered=controlKind==="filter"?transport.orderDuctFilter(actor,gateHit.c,gateHit.n):controlKind==="fan"?transport.orderDuctFan(actor,gateHit.c,gateHit.n):controlKind==="duct"?transport.orderDuct(actor,gateHit.c,gateHit.n):transport.orderHatch(actor,gateHit.c,gateHit.n);
            status.textContent=ordered?"Crew → "+name:name+" · путь закрыт / Crew занят";
            return;
          }
        }
        if(actor&&!actor.carrying&&!cargoHit&&!hit&&cell)cargoHit=props.find(q=>q.item?.carriedBy===null&&q.item.cell.x===cell.x&&q.item.cell.y===cell.y);
        // Cell-centre taps explicitly address the floor, even when a Crew
        // silhouette is projected across it. A direct figure hit elsewhere
        // still allows a deliberate change of selection.
        if(buildType&&ownsBuild(slot)&&cell){
          if(!actor){status.textContent="Выбери свободного Crew";return;}
          showPlan(cell);return;
        }
        const pump=cell&&props.find(p=>p.system==="pump"&&p.x===cell.x&&p.y===cell.y);
        if(pump&&usePump(actor,pump))return;
        const site=cell&&grid.sites.find(s=>s.cells.some(c=>c.x===cell.x&&c.y===cell.y));
        if(actor&&site?.type==="bunk"&&site.status==="built"){useBunk(actor,site);return;}
        if(actor&&site?.type==="rack"&&site.status==="built"){
          if(construction.job(actor))construction.cancel(actor);
          useRack(actor,cell);
          return;
        }
        if(actor&&site&&!actor.carrying){
          if(construction.activate(actor,site))status.textContent=site.status!=="built"?"Продолжить стройку":site.type==="workbench"?"Верстак · переработать руду":site.type==="water_filter"?"Фильтр · собрать воду":"Посадка и полив";
          else{const busy=construction.diagnostics(site).worker;if(busy&&busy.id!==actor.id)status.textContent=crewTitle(busy.id)+" · уже работает здесь";}
          return;
        }
        if(actor&&construction.job(actor)&&(!hit||cellIntent||cargoHit))construction.cancel(actor);
        const order=transport.handlePick(selected,slot,{cell,crewHit:hit,crewDirect,cellIntent,itemHit:cargoHit&&(!hit||cargoDistance<best)?cargoHit.item:null});
        if(!order)return;
        if(order.kind==="pickup"){status.textContent=crewTitle(order.actor.id)+" → взять "+deck.CARGO_VISUALS[deck.cargoVisual(order.item)].label;return;}
        if(order.kind==="select"){status.textContent="P"+(slot+1)+" · "+crewTitle(order.actor.id);return;}
        // The actual resolved cell is authoritative, including busy-cell
        // fallback. Do not send the originally rejected cell as a goal.
        if(order.target.room)session.command(order.actor.id,order.target.room);
        status.textContent="P"+(slot+1)+" · "+crewTitle(order.actor.id)+" → "+(order.target.room||"коридор");
      }
      let drag=null,dragged=false;
      const panBy=(dx,dy)=>{
        const e=camera.matrixWorld.elements,rx=e[0],rz=e[2],fx=-e[8],fz=-e[10],fl=Math.hypot(fx,fz)||1,k=2*(camera.top-camera.bottom)/2/Math.max(1,canvas.clientHeight);
        panX+=(-rx*dx+fx/fl*dy/.66)*k;panZ+=(-rz*dx+fz/fl*dy/.66)*k;clampView();
      };
      const touches=new Map();let pinch=null;
      canvas.addEventListener("pointerdown",e=>{if(e.pointerType!=="touch")return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(touches.size===2){const [a,b]=[...touches.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};dragged=true;}});
      canvas.addEventListener("pointermove",e=>{if(e.pointerType!=="touch"||!touches.has(e.pointerId))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(pinch&&touches.size===2){const [a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
          if(pinch.d>10){userZoom*=d/pinch.d;clampView();}panBy(cx-pinch.cx,cy-pinch.cy);pinch={d,cx,cy};}});
      const touchEnd=e=>{touches.delete(e.pointerId);if(touches.size<2)pinch=null;};
      canvas.addEventListener("pointerup",touchEnd);canvas.addEventListener("pointercancel",touchEnd);
      canvas.style.touchAction="none";
      canvas.addEventListener("wheel",e=>{e.preventDefault();userZoom*=Math.exp(-e.deltaY*.0015);clampView();},{passive:false});
      canvas.addEventListener("pointerdown",e=>{if(e.pointerType==="touch")return;drag={x:e.clientX,y:e.clientY,moved:0};dragged=false;});
      canvas.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;if(drag.moved>6){dragged=true;panBy(dx,dy);}});
      window.addEventListener("pointerup",()=>{drag=null;});
      canvas.addEventListener("contextmenu",e=>e.preventDefault());
      canvas.addEventListener("click",e=>{if(dragged){dragged=false;e.stopImmediatePropagation();}},true);
      canvas.addEventListener("click",e=>{if(eva)return;if(direct)setDirect(false);pick(e.clientX,e.clientY,0);});
      let cx=.5,cy=.5,cameraX=originX,cameraZ=originZ,cameraZoom=1,baseSpan=10,navPressed=false,entryWait=null,last=0,sw=0,sh=0;
      let partnerX=.5,partnerY=.5,cursorSlot=0;
      const cursorStep=(position,axis,dt)=>Math.max(.02,Math.min(.98,position+deck.cursorAxis(axis)*dt*.65));
      function drawCursor(mesh,pad,x,y){
        mesh.visible=false;
        if(!pad||direct)return;
        ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);
        const at=ray.ray.intersectPlane(plane,mesh.position);
        if(at){mesh.position.y+=.06;mesh.visible=true;}
      }
      const repairMarkers=deck.HOLD_SECTIONS.map((section,index)=>{
        const marker=document.createElement("button");marker.type="button";marker.className="calico-repair-marker";marker.dataset.calicoRepairRoom=String(index);marker.hidden=true;
        marker.onclick=()=>requestRepair(index,0);viewport.append(marker);
        return {marker,index,cell:deck.roomCell(index===1?"cargo":section.rooms[0])};
      });
      // Render the very same selected GLB into a small transparent side-view
      // cutout, rather than replacing an unconfigured crew with a generic suit.
      function repairAvatar(actor){
        const mesh=models.get(actor.id)?.mesh;if(!mesh)return null;
        const scene2=new T.Scene(),model=mesh.clone(true);model.position.set(0,0,0);model.rotation.set(0,0,0);scene2.add(model);
        const b=new T.Box3().setFromObject(model),size=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3());
        if(!(size.y>0))return null;
        const span=Math.max(size.y*.58,size.x,size.z),cam=new T.OrthographicCamera(-span*.65,span*.65,span,-span,.01,100);
        cam.position.copy(center).add(new T.Vector3(3,0,4));cam.lookAt(center);
        scene2.add(new T.HemisphereLight(0xe8f5ff,0x405261,1.5));
        const light=new T.DirectionalLight(0xffedcf,1.35);light.position.set(3,5,4);scene2.add(light);
        const width=128,height=192,target=new T.WebGLRenderTarget(width,height),oldTarget=renderer.getRenderTarget(),color=renderer.getClearColor(new T.Color()).clone(),alpha=renderer.getClearAlpha();
        try{
          renderer.setRenderTarget(target);renderer.setClearColor(0x000000,0);renderer.clear();renderer.render(scene2,cam);
          const pixels=new Uint8Array(width*height*4);renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
          const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
          const ctx=canvas.getContext("2d"),image=ctx.createImageData(width,height);
          for(let y=0;y<height;y++)image.data.set(pixels.subarray((height-1-y)*width*4,(height-y)*width*4),y*width*4);
          ctx.putImageData(image,0,0);
          return canvas;
        }catch(error){console.warn("Calico side-view avatar capture",error);return null;}finally{renderer.setRenderTarget(oldTarget);renderer.setClearColor(color,alpha);target.dispose();}
      }
      function requestRepair(index,slot=0,allowHealthy=false,padIndex=null){
        if(held||viewTurn||eva)return false;
        const D=window.BCMCalicoVoyageHost?.damage(session.shipId),hazard=deck.compartmentDamage(D,index);
        let actor=actors.find(a=>a.id===selected[slot])||actors.find(a=>a.id===selected[0]);
        // An unconscious hero cannot walk in: the nearest conscious Crew goes and takes control (owner 17.12: «в трюм зайти не могу»).
        if(actor&&D?.crewSurvival?.(actor.id)?.incapacitated){
          const from=actor,awake=actors.filter(a=>a!==from&&!D.crewSurvival?.(a.id)?.incapacitated&&!selected.includes(a.id))
            .sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y))[0];
          if(awake){selected[slot]=awake.id;if(direct&&slot===0)followId=awake.id;actor=awake;}
        }
        if((!hazard?.damaged&&!allowHealthy)||!hazard||!actor||D.crewSurvival?.(actor.id)?.incapacitated){
          status.textContent="Трюм · выбери свободного Crew";return false;
        }
        actor.restingBunk=null;construction.cancel(actor);transport.cancel(actor);repairOrder=null;
        if(actor.id===session.helmCrewId())session.setPhysicalHelm(null);
        // Enter through the actual compartment. If the selected hero is elsewhere,
        // walk there through the same doors used by cargo and colony orders.
        if(deck.compartment(actor.cell)!==index||actor.moving){
          const blocked=c=>cargo.fixedBlocked(c)||builds.isOccupied(grid,c)||actors.some(a=>a!==actor&&a.cell.x===c.x&&a.cell.y===c.y);
          const choices=deck.WALK_CELLS.filter(c=>c.room&&deck.compartment(c)===index&&!blocked(c))
            .map(c=>({c,path:deck.walkPath(actor.cell,c,blocked,(a,b)=>deck.passageOpen(a,b,D))})).filter(r=>r.path).sort((a,b)=>a.path.length-b.path.length);
          if(!choices.length||!deck.orderWalk(actor,choices[0].c,blocked,(a,b)=>deck.passageOpen(a,b,D))){status.textContent="Ремонт · проход закрыт";return false;}
        }
        repairOrder={actor,index,allowHealthy,padIndex};status.textContent="Crew → "+deck.HOLD_SECTIONS[index].ru+(hazard.damaged?" · ремонт":" · трюм");
        return true;
      }
      // BUG-088: the repair marker answers the pad's cursor, not only the mouse.
      function padPick(px,py,slot,padIndex){
        const hit=!eva&&!buildType&&repairMarkers.find(({marker})=>{
          if(marker.hidden)return false;const r=marker.getBoundingClientRect();
          return px>=r.left-10&&px<=r.right+10&&py>=r.top-10&&py<=r.bottom+10;
        });
        if(hit)requestRepair(hit.index,slot,false,padIndex);else pick(px,py,slot);
      }
      /** A with nothing else to do: mend the compartment the hero stands in, or say where the damage is. */
      function heroRepair(a,slot,padIndex){
        const damage=window.BCMCalicoVoyageHost?.damage(session.shipId),here=deck.compartment(a.cell);
        const broken=deck.HOLD_SECTIONS.map((_,i)=>i).filter(i=>deck.compartmentDamage(damage,i)?.damaged);
        if(!broken.length)return false;
        if(broken.includes(here))return requestRepair(here,slot,false,padIndex);
        status.textContent="Повреждение: "+broken.map(i=>deck.HOLD_SECTIONS[i].ru).join(", ")+" · подойди и нажми A";
        return true;
      }
      // The ship's damage-control party, seen on the deck: the core decides and mends, the figures run there.
      const onAlarm=new Map(),ALARM_TEXT={run:"бежит на аварию",fire:"тушит пожар",repair:"чинит",pump:"откачивает воду"};
      function answerAlarm(damage){
        window.BCMCalicoVoyageHost?.setLedCrew?.([...selected]);
        const working=(damage?.partyState?.()||[]).filter(w=>w.part);
        for(const id of [...onAlarm.keys()])if(!working.some(w=>w.id===id))onAlarm.delete(id);
        for(const w of working){
          const a=actors.find(a=>a.id===w.id);if(!a||eva?.actor===a||repairOrder?.actor===a)continue;
          if(onAlarm.get(w.id)!==w.part){
            const room=w.part.includes(":")?Number(w.part.split(":")[1]):damage.part(w.part)?.room,at=damage.part(w.part)?.x??0;
            const taken=c=>cargo.fixedBlocked(c)||builds.isOccupied(grid,c)||actors.some(b=>b!==a&&b.cell.x===c.x&&b.cell.y===c.y);
            const spot=deck.WALK_CELLS.filter(c=>c.room&&!c.door&&deck.compartment(c)===room&&!taken(c))
              .sort((p,q)=>Math.abs((cargo.holdCellX(p)??9)-at)-Math.abs((cargo.holdCellX(q)??9)-at)).slice(0,6)
              .find(c=>deck.walkPath(a.cell,c,taken,(p,q)=>deck.passageOpen(p,q,damage)));
            construction.cancel(a);transport.cancel(a);a.restingBunk=null;
            if(!spot||!deck.orderWalk(a,spot,taken,(p,q)=>deck.passageOpen(p,q,damage)))continue;
            onAlarm.set(w.id,w.part);
          }
          status.textContent=crewTitle(a.id)+" · "+(ALARM_TEXT[a.moving?"run":w.doing]||"")+(damage.part(w.part)?": "+damage.part(w.part).name:"");
        }
      }
      function assignPadCrew(slot,eligible=null){
        let actor=actors.find(a=>a.id===selected[slot]);
        // The stick and action buttons share the same initial crew selection. Never borrow the other player's hero.
        if(!actor&&slot===1){
          const damage=window.BCMCalicoVoyageHost?.damage(session.shipId);
          actor=actors.find(a=>a.id!==selected[0]&&!a.moving&&!a.restingBunk&&!a.carrying&&
            !construction.job(a)&&!transport.task(a)&&repairOrder?.actor!==a&&evaApproach?.actor!==a&&
            !damage?.crewSurvival?.(a.id)?.incapacitated&&!damage?.isCrewSurvivalClaimed?.(a.id)&&(!eligible||eligible(a)));
          if(actor)selected[slot]=actor.id;
        }
        return actor;
      }
      function requestPadHold(slot,pad,x,y){
        if(held||viewTurn||eva)return false;
        const actor=assignPadCrew(slot);
        if(!actor){status.textContent="Трюм · выбери свободного Crew";return false;}
        if(direct)return actor&&requestRepair(deck.compartment(actor.cell),slot,true,pad.index);
        ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);
        const p=ray.ray.intersectPlane(plane,new T.Vector3());
        const cell=p&&deck.walkCell(Math.round((p.x-originX)/cellX+5),Math.round((p.z-originZ)/cellZ+centerRow));
        return cell?.room&&requestRepair(deck.compartment(cell),slot,true,pad.index);
      }
      function turnView(d){yawStep+=d;}
      // Side view tools: zoom, quarter turn, back to the hero. Glyphs, no words.
      {const tools=document.createElement("div");tools.className="calico-view-tools";
        for(const spec of [["+","Ближе",()=>{userZoom*=1.25;clampView();},"in"],["−","Дальше",()=>{userZoom/=1.25;clampView();},"out"],null,
          ["⟲","Повернуть влево",()=>turnView(-1),"-1"],["⟳","Повернуть вправо",()=>turnView(1),"1"],null,["◎","К герою",()=>recentre(),"home"]]){
          if(!spec){tools.append(document.createElement("hr"));continue;}
          const [glyph,label,run,attr]=spec;
          const b=document.createElement("button");b.type="button";b.textContent=glyph;b.title=label;b.setAttribute("aria-label",label);
          if(/^-?1$/.test(attr))b.dataset.calicoTurn=attr;else b.dataset.calicoZoom=attr;
          b.onclick=()=>{run();canvas.focus({preventScroll:true});};tools.append(b);
        }
        viewport.append(tools);}
      holdButton.onclick=()=>{if(buildType||!buildMenu.hidden)return;const a=actors.find(a=>a.id===selected[0]);if(a)requestRepair(deck.compartment(a.cell),0,true);};
      canvas.addEventListener("dblclick",e=>{
        if(buildType||!buildMenu.hidden)return;
        const r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
        const p=ray.ray.intersectPlane(plane,new T.Vector3());const cell=p&&deck.walkCell(Math.round((p.x-originX)/cellX+5),Math.round((p.z-originZ)/cellZ+centerRow));
        if(cell?.room)requestRepair(deck.compartment(cell),0,true);
      });
      function startViewTurn(actor,index,allowHealthy,now,returning=false,padIndex=null){
        if(!transition)return false;
        const point=transition.point({id:"calico-hatch-"+index,from:returning?"side":"deck",to:returning?"deck":"side",
          label:returning?roomNames[actor.cell.room]||"Палуба":deck.HOLD_SECTIONS[index].ru,crewId:actor.id,
          position:{x:actor.cell.x,y:actor.cell.y},arrival:{room:index,x:cargo.holdCellX(actor.cell)}});
        const initial=returning?null:{x:camera.position.x-cameraX,y:camera.position.y-deckY,z:camera.position.z-cameraZ,zoom:cameraZoom/CLOSE};
        const center=returning?pos(actor.x,actor.y):{x:cameraX,z:cameraZ};
        viewTurn={actor,index,allowHealthy,returning,center,track:transition.track(point,now,{reduced:reduced(),initial}),padIndex};
        clearKeys();panel.inert=true;viewport.dataset.calicoTransition=returning?"side-to-deck":"deck-to-side";
        roomTitle.textContent=point.label;roomTitle.hidden=false;
        return true;
      }
      // Owner 17.12: «это должно быть одно единое пространство, просто под разными углами; то, что в одном
      // сделано, должно быть отображено в другом». The hold receives what stands on the deck right now:
      // room furniture, builds and blueprints, and the rest of the Crew with their own race models,
      // each at its place along the hull (the same holdCellX as the cargo).
      function enterSide(actor,index,allowHealthy,padIndex){
        // The hero enters the side of the ship they stand on; in the corridor or a centre room, the side they face.
        const sideRef={value:deck.holdSideOf?.(actor.cell)||((actor.face?.[0]||0)>0?"starboard":"port")};
        const damage=window.BCMCalicoVoyageHost?.damage(session.shipId),profile=voyageCrewProfile(session.shipId,actor.index,crewAboard(session.shipId));
        return hooks.hold?.({shipId:session.shipId,crewId:actor.id,profile,name:profile?.name||actor.id,room:index,padIndex,
          avatarCanvas:repairAvatar(actor),cargo:cargo.createHoldCargo(actor,items,transport,saveItems,()=>sideRef.value),sideRef,
          cargoEntry:allowHealthy&&!deck.compartmentDamage(damage,index)?.damaged,world:holdWorld(actor)});
      }
      onHoldResume=()=>{
        last=0;clearKeys();panel.inert=false;entryWait=null;
        const actor=actors.find(a=>a.id===returningHero)||actors.find(a=>a.id===selected[0]);returningHero=null;
        if(actor){
          if(!selected.includes(actor.id))selected[0]=actor.id;
          setDirect(true);doorRoom=null;doorTrack=null;
          models.get(actor.id).pivot.position.copy(pos(actor.x,actor.y));syncCargo(true);
          startViewTurn(actor,deck.compartment(actor.cell),true,performance.now(),true);}
        canvas.focus({preventScroll:true});
      };
      const resetClock=()=>{last=0;};
      document.addEventListener("visibilitychange",resetClock);
      const releaseScene=release;release=()=>{document.removeEventListener("visibilitychange",resetClock);releaseScene?.();};
      function screen(p,rect=canvas.getBoundingClientRect()){
        const v=p.clone().project(camera);return {x:rect.left+(v.x+1)*rect.width/2,y:rect.top+(1-v.y)*rect.height/2};
      }
      function screenFrame(pivot){
        const b=pivot.isBox3?pivot:new T.Box3().setFromObject(pivot),points=[];
        for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z])points.push(screen(new T.Vector3(x,y,z)));
        const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));
        return {x,y,width:Math.max(...points.map(p=>p.x))-x,height:Math.max(...points.map(p=>p.y))-y};
      }
      function fitProp(p){
        p.pivot.scale.setScalar(p.baseScale);p.pivot.updateMatrixWorld(true);
        for(let i=0;i<5&&screenFrame(p.pivot).height<22;i++){
          p.pivot.scale.y*=deck.propScreenScale(screenFrame(p.pivot).height);p.pivot.updateMatrixWorld(true);
        }
      }
      function syncCargo(force=false){
        cargoViews.sync(items);
        showStock();
        for(const p of props){
          if(!p.item)continue;
          const item=p.item,m=item.carriedBy&&models.get(item.carriedBy);
          if(m){
            const height=m.bodyHeight*m.mesh.scale.x/m.baseScale;
            m.carrySocket.position.set(0,height*.58,height*.24);
            if(p.pivot.parent!==m.carrySocket||force||p.needsFit){
              m.carrySocket.add(p.pivot);p.pivot.position.set(0,-height*.12,0);
              p.pivot.rotation.set(0,0,0);p.pivot.scale.setScalar(height*.43/Math.max(.001,p.modelSize));
            }
            p.shadow.visible=false;
          }else if(item.cell){
            const changed=p.pivot.parent!==scene||p.x!==item.cell.x||p.y!==item.cell.y;
            if(changed||force||p.needsFit){
              scene.add(p.pivot);p.pivot.rotation.set(0,0,0);p.pivot.position.copy(pos(item.cell.x,item.cell.y));
              p.x=item.cell.x;p.y=item.cell.y;p.room=deck.walkCell(p.x,p.y)?.room;fitProp(p);
              if(rackAt(item.cell)){
                p.pivot.position.y+=Math.min(.7,Math.max(.19,cellX*.75))*.65;
                p.pivot.scale.setScalar(Math.min(p.baseScale,Math.min(cellX,cellZ)*.58/Math.max(.001,p.modelSize)));
              }
            }
            p.shadow.position.copy(p.pivot.position);p.shadow.position.y+=.007;p.shadow.visible=!rackAt(item.cell);
          }
          p.needsFit=false;p.pivot.updateMatrixWorld(true);
        }
      }
      let staticQA=null,lastSnapshot=null;const projectedFrames=new Map();
      function sleeperFit(actor,model){
        const bed=siteViews.get(actor.restingBunk)?.solid;
        if(!bed)return null;
        const frame=new T.Box3().setFromObject(bed),body=new T.Box3(),point=new T.Vector3();
        // Corner by corner: setFromObject turns the box of each part, and a turned box is larger than the part (a tail most of all).
        model.mesh.updateWorldMatrix(true,true);
        model.mesh.traverse(o=>{const p=o.isMesh&&o.geometry.attributes.position;if(p)for(let i=0;i<p.count;i+=1)body.expandByPoint(point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));});
        return {length:(body.max.z-body.min.z)/(frame.max.z-frame.min.z),
          offset:Math.abs(body.max.z+body.min.z-frame.max.z-frame.min.z)/(2*(frame.max.z-frame.min.z)),
          base:(body.min.y-frame.min.y)/(frame.max.y-frame.min.y)};
      }
      function projectedFrame(pivot){if(!projectedFrames.has(pivot))projectedFrames.set(pivot,screenFrame(pivot));return projectedFrames.get(pivot);}
      function snapshot(){
        if(lastSnapshot)return lastSnapshot;
        const rect=canvas.getBoundingClientRect();
        if(!staticQA)staticQA=computeStaticQA();
        let liveMeshes=0;scene.traverse(o=>{if(o.isMesh)liveMeshes++;});
        lastSnapshot={crewFigures:[...models].map(([id,m])=>({id,solid:!!m.solid,error:m.solidError||null})),life:deckLife?{people:deckLife.people().map(p=>({...p,word:lifeWord(p),shown:models.get(p.id).pivot.visible})),meals:deckLife.meals(),toilet:deckLife.toilet(),water:deckLife.water(),seat:messSeat.visible,fixtures:props.filter(p=>p.life).map(p=>({kind:p.kind,x:p.x,y:p.y,screen:screen(p.pivot.position)}))}:null,eva:eva?{crewId:eva.actor.id,x:eva.x,y:eva.y,loot:eva.loot,air:eva.lease.read()?.airSeconds,sector:eva.sectorKey}:null,airlock:hatch.visible?{cell:airlockCell(actors.find(a=>a.id===selected[0])),screen:screen(hatch.position)}:null,transition:viewTurn?{id:viewTurn.track.point.id,from:viewTurn.track.point.from,to:viewTurn.track.point.to}:null,direct,following:!!followId,camera:{x:cameraX,z:cameraZ,zoom:cameraZoom},actors:actors.map(a=>{const model=models.get(a.id),frame=projectedFrame(model.mesh),head=screen(model.headAnchor.getWorldPosition(new T.Vector3()));return {head, labelAnchor:{x:rect.left+parseFloat(model.label.style.left),y:rect.top+parseFloat(model.label.style.top)},id:a.id,helmSeat:seatState(helmSeat,a,model),radarSeat:seatState(radarSeat,a,model),x:a.x,y:a.y,cell:a.cell,face:a.face||[0,1],moving:a.moving,carrying:a.carrying?.id??null,restingBunk:a.restingBunk??null,sleeperFit:a.restingBunk?sleeperFit(a,model):null,frame,screen:{x:frame.x+frame.width/2,y:frame.y+frame.height*.55}};}),selected:[...selected],props:props.map(({room,file,x,y,pivot,system,systemVisual})=>({room,file,x,y,system,systemVisual,frame:projectedFrame(pivot)})),
          items:props.filter(p=>p.item).map(p=>{const b=projectedFrame(p.pivot);return {...p.item,visual:p.kind,model:p.file||"procedural:"+p.kind,modelSize:p.modelSize,attachedTo:p.pivot.parent?.name||null,screen:{x:b.x+b.width/2,y:b.y+b.height/2},frame:b};}),stock:transport.stock(),
          hatches:pressureGates.filter(g=>g.marker?.visible).map(g=>({index:g.index,closed:g.mesh.visible,screen:screen(g.marker.position)})),
          ducts:pressureGates.filter(g=>g.valve?.visible).map(g=>{const d=window.BCMCalicoVoyageHost?.damage(session.shipId)?.ship?.()?.ducts?.[g.index];return {index:g.index,open:!!d?.open,flow:d?.flow||0,screen:screen(g.valve.position),sides:[g.c,g.n].map(c=>({x:c.x,y:c.y})),color:g.valve.material.color.getHex(),fan:d?.fan??0,power:window.BCMCalicoVoyageHost?.damage(session.shipId)?.ductFanPower?.(g.index)||0,fanScreen:screen(g.fan.position),fanColor:g.fan.material.color.getHex(),filterScreen:screen(g.filter.position),gauge:g.filter.children[0].visible,filterColor:g.filter.material.color.getHex(),filter:window.BCMCalicoVoyageHost?.damage(session.shipId)?.ductFilterStatus?.(g.index),arrowVisible:g.flowArrow.visible,arrowDirection:g.flowArrow.visible?Math.sign(g.dy?g.flowArrow.rotation.x:-g.flowArrow.rotation.z)*g.orientation:0};}),
          repairCompartments:repairMarkers.map(({index,marker,cell})=>({...deck.compartmentDamage(window.BCMCalicoVoyageHost?.damage(session.shipId),index),markerVisible:!marker.hidden,screen:screen(pos(cell.x,cell.y))})),
          buildType,buildMenuOpen:!buildMenu.hidden,buildPlan:planData(),previewModel:previewRoot.visible&&previews.get(buildType)?.visible?buildType:null,sites:grid.sites.map(s=>({...s,stage:cropStage(s),rackFull:s.type==="rack"&&s.status==="built"?siteViews.get(s.id)?.lamp?.scale.x===1:null,ghost:siteViews.get(s.id)?.ghost.visible??true,visualProgress:siteViews.get(s.id)?.visualProgress??0,assembly:siteAssembly(s),occupied:actors.some(a=>a.restingBunk===s.id),waitVisual:siteViews.get(s.id)?.label.dataset.siteWait||null,screen:screen(pos(s.cell.x,s.cell.y))})),
          jobs:actors.map(a=>({id:a.id,phase:construction.job(a)?.phase??null,transport:transport.task(a)?.kind??null,target:transport.task(a)?.target??null})),
          simulationSeconds:construction.clock(),buildDiagnostics:grid.sites.map(s=>({id:s.id,...construction.diagnostics(s)})),
          resources:{glbLoads,liveMeshes,cargoViews:cargoViews.stats(),geometry:renderer.info.memory.geometries,textures:renderer.info.memory.textures},
          plates:plateDressing?.current()||{},plateKit:plateKit||null,roomTiles:Object.fromEntries([...roomMaterials].map(([id,m])=>[id,{...roomTileState[id],floorLoaded:!!m.floor.map,wallLoaded:!!m.wall.map}])),gridVisible:gridLines.visible, floorBrightness:deck.deckMaterialBrightness(floor.material.color.getHex()),
          floorClipClearance:deckY-clip.constant,
          ...staticQA,cursor:{x:rect.left+cx*rect.width,y:rect.top+cy*rect.height},
          partnerCursor:partnerCursor.visible?{x:rect.left+partnerX*rect.width,y:rect.top+partnerY*rect.height}:null,
          physicalShipId:window.BCMCalicoVoyageHost?.damage(session.shipId)?.shipInfo?.().id||null,
          sessionShipId:session.shipId};return lastSnapshot;
      }
      function computeStaticQA(){
        return {rowScale:deck.rowScale,cells:deck.WALK_CELLS.map(c=>({...c,screen:screen(pos(c.x,c.y))})),
          bodyFrame:screenFrame(bodyBox), rooms:Object.keys(deck.WALK_ROOMS).map(room=>{
            const cells=deck.WALK_CELLS.filter(c=>c.room===room),points=[];
            for(const c of cells){const q=deck.deckCellBounds(fit,c);for(const x of [q.minX,q.maxX])for(const z of [q.minZ,q.maxZ])points.push(screen(new T.Vector3(x,deckY,z)));}
            for(const m of roomMeshes.get(room)||[]){const r=screenFrame(m);points.push({x:r.x,y:r.y},{x:r.x+r.width,y:r.y+r.height});}
            const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));
            const frame={x,y,width:Math.max(...points.map(p=>p.x))-x,height:Math.max(...points.map(p=>p.y))-y};
            const insideSection=cells.every(c=>{const q=deck.deckCellBounds(fit,c);return Array.from({length:5},(_,i)=>sectionAt(deckY,q.minZ+(q.maxZ-q.minZ)*i/4)).every(s=>s&&q.minX>=s.minX&&q.maxX<=s.maxX);});
            return {room,frame,insideSection};
          })};
      }
      function frame(now){
        if(!valid())return;raf=requestAnimationFrame(frame);
        if(document.hidden||held){last=0;return;}
        const elapsed=last?Math.max(0,(now-last)/1000):0,dt=Math.min(.1,elapsed);last=now;
        const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;
        const resized=w!==sw||h!==sh;
        if(resized){
          sw=w;sh=h;staticQA=null;
          // Keep input and crew projection in CSS pixels even on CPU rasterizers.
          const ratio=Math.min(1.5,window.devicePixelRatio||1);
          renderer.setDrawingBufferSize(w,h,softwareDeck?Math.min(ratio,Math.sqrt(832*468/(w*h))):ratio);
          const aspect=w/h,span=deck.livingCameraSpan(w,h,cellX*10,cellZ*deck.WALK_H);baseSpan=span;
          camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;
          camera.position.set(originX+(deckView().x||0),deckY+deckView().y,originZ+deckView().z);camera.lookAt(originX,deckY,originZ);camera.updateProjectionMatrix();camera.updateMatrixWorld();
          // Keep the actual ground footprint out of walking lanes. If a
          // low prop reads too small on a narrow display, increase height,
          // rather than widening it into a door or another cell.
          for(const p of props)if(!p.item)fitProp(p);
          for(const a of actors){
            const m=models.get(a.id);m.pivot.position.copy(pos(a.x,a.y));m.pivot.scale.setScalar(1);m.mesh.rotation.x=0;m.mesh.position.set(0,0,0);m.mesh.scale.setScalar(m.baseScale);
            m.pivot.updateMatrixWorld(true);m.mesh.scale.multiplyScalar(deck.crewScreenScale(screenFrame(m.mesh).height));
          }
          syncCargo(true);
        }
        if(viewTurn){
          const turn=viewTurn,t=transition.sampleRenderedTurn(turn.track,now,turn.progress),target=pos(turn.actor.x,turn.actor.y);
          turn.progress=t.progress;
          const u=t.progress*t.progress*(3-2*t.progress);
          cameraX=turn.center.x+(target.x-turn.center.x)*u;cameraZ=turn.center.z+(target.z-turn.center.z)*u;cameraZoom=t.zoom*CLOSE;   // the closeness of the deck: it comes nearer, it does not fly away
          camera.position.set(cameraX+t.x,deckY+t.y,cameraZ+t.z);camera.lookAt(cameraX,deckY,cameraZ);
          const span=baseSpan/cameraZoom,aspect=w/h;camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;
          camera.updateProjectionMatrix();camera.updateMatrixWorld();dressPeople();renderer.render(scene,camera);
          // Publish the actual painted frame before WebGL clears its back buffer. No second renderer or capture in normal play.
          viewport.dispatchEvent(new CustomEvent("bcm:calico-turn-frame",{detail:{direction:turn.returning?"side-to-deck":"deck-to-side",progress:t.progress,canvas}}));
          staticQA=null;lastSnapshot=null;projectedFrames.clear();debug=snapshot;
          if(t.done){
            viewTurn=null;delete viewport.dataset.calicoTransition;panel.inert=false;
            if(!turn.returning){
              const frame=transition.capture(canvas);
              if(enterSide(turn.actor,turn.index,turn.allowHealthy,turn.padIndex)){transition.reveal(frame,turn.track.point.label);return;}
              startViewTurn(turn.actor,turn.index,turn.allowHealthy,now,true);
            }else{
              if(holdReport){roomTitle.textContent=holdReport;roomTitle.dataset.holdReport=holdReport;roomTitle.hidden=false;}
              roomUntil=now+(holdReport?3800:1500);holdReport="";lastRoom=turn.actor.cell.room;canvas.focus({preventScroll:true});}
          }
          return;
        }
        const damage=window.BCMCalicoVoyageHost?.damage(session.shipId);
        if(eva){eva.cooldown=Math.max(0,eva.cooldown-dt);const ms=Math.min(1000,Math.round(dt*1000));if(ms>0)eva.lease.surface(ms,false,false,"vacuum");updateEvaGuide();}
        for(const gate of pressureGates){
          gate.mesh.visible=!deck.passageOpen(gate.c,gate.n,damage);
          if(gate.marker){gate.marker.visible=!!damage?.ship?.()?.bulkheads?.[gate.index];gate.marker.material=gate.mesh.visible?hatchClosedMat:hatchMarkerMat;}
          if(gate.valve){
            const duct=damage?.ship?.()?.ducts?.[gate.index];
            gate.valve.visible=gate.pipe.visible=!!duct;
            gate.valve.material=duct?.tripped?tripMat:duct?.open?ductOpenMat:ductClosedMat;
            const power=damage?.ductFanPower?.(gate.index)||0;
            gate.fan.visible=!!duct;
            gate.fan.material=!duct?.fan?fanOffMat:power>0?fanOnMat:fanNoPowerMat;
            const f=damage?.ductFilterStatus?.(gate.index);
            gate.filter.visible=!!f;
            const gauge=gate.filter.children[0];
            gauge.visible=!!f?.load;
            if(gauge.visible){
              gauge.scale.x=Math.max(.08,f.load/f.capacity);
              gauge.material=f.load/f.capacity>.85?filterFullMat:filterWaitMat;
            }
            gate.filter.material=!f?.enabled?(f?.captured.CO2>0&&f.soot===0&&f.captured.CO===0&&f.captured.CH4===0?fanOnMat:filterOffMat):f.remaining<=1e-9?filterFullMat:f.operating?filterActiveMat:filterWaitMat;
            const flow=duct?.flow||0;
            const arrow=deck.pressureArrow(flow,!!duct?.open,gate.dx,gate.dy,gate.orientation);
            gate.flowArrow.visible=arrow.visible;
            if(arrow.visible)gate.flowArrow.rotation.set(arrow.x,0,arrow.z);
          }
        }
        // Owner 17.12: «на джойстике ненавижу курсор — управлять самими персонажами». In hero mode a chosen build
        // stands on the cell in front of the hero and moves with them; A (or E) places it. Without a build, A picks up
        // the cargo at the hero's feet or in front, and with cargo in hand puts it down in front.
        const heroNow=direct?actors.find(a=>a.id===selected[buildSlot]):null;
        const frontOf=a=>{const f=a.face||[0,1];return deck.walkCell(a.cell.x+f[0],a.cell.y+f[1]);};
        if(heroNow&&buildType&&buildMenu.hidden&&!heroNow.moving){
          const fc=frontOf(heroNow);
          if(fc&&(!planCell||planCell.x!==fc.x||planCell.y!==fc.y))showPlan(fc);
        }
        heroAct=(slot=0,padIndex=null)=>{
          if(eva&&selected[slot]===eva.actor.id)return evaAct();
          const operator=assignPadCrew(slot);
          if(!eva&&operator&&!operator.moving&&cellEqual(operator.cell,airlockCell(operator))&&canEva(operator))return enterEva(operator,operator.cell);
          if(buildType&&ownsBuild(slot)){if(planCell)confirmPlan.click();return true;}
          const a=actors.find(a=>a.id===selected[slot]);if(!a||a.moving)return false;
          if(construction.job(a))return true;
          const fc=frontOf(a);
          // Deliberately facing a shelf wins over nearby furniture. A full
          // shelf must never redirect the carried item to a spare floor tile.
          if(fc&&rackAt(fc)){
            const heldItem=a.carrying;
            if(transport.handRack(a,fc)){
              syncCargo(true);
              status.textContent=heldItem?"Стеллаж · "+names[heldItem.type]:"В руках · "+names[a.carrying.type];
            }else status.textContent=heldItem?"Стеллаж занят или недоступен":"Стеллаж пуст или недоступен";
            return true;
          }
          const beds=grid.sites.filter(s=>s.type==="hydro_bed"&&s.status==="built"&&
            s.cells.some(c=>Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)===1&&transport.canCross(a.cell,c)));
          const bed=beds.find(s=>s.cells.some(c=>cellEqual(c,fc)))||(beds.length===1&&!a.carrying?beds[0]:null);
          if(bed&&(!a.carrying||a.carrying.id.startsWith(bed.id+":food:")||(a.carrying.type==="water"&&bed.crop&&!bed.crop.watered))){
            status.textContent=construction.activate(a,bed)?"Грядка · посадка, полив и сбор":"Грядка уже занята";
            return true;
          }
          const pump=props.find(p=>p.system==="pump"&&Math.abs(p.x-a.cell.x)+Math.abs(p.y-a.cell.y)<=1);
          const bunk=grid.sites.find(s=>s.type==="bunk"&&s.status==="built"&&(s.id===a.restingBunk||s.cells.some(c=>Math.abs(c.x-a.cell.x)+Math.abs(c.y-a.cell.y)<=1)));
          if(bunk&&useBunk(a,bunk))return true;
          if(pump&&usePump(a,pump))return true;
          if(a.carrying){
            if(fc&&transport.orderDelivery(a,fc)){status.textContent="";return true;}
            return false;
          }
          // Owner 19.12 (H3): A next to an unfinished blueprint takes the build up again (fetching any missing scrap),
          // instead of lifting the scrap already delivered onto it.
          const site=unfinishedNear(a);
          if(site&&!construction.siteJob(site)){
            if(construction.activate(a,site)){status.textContent=buildNames[site.type]+" · Crew строит";return true;}
          }
          const free=i=>i.carriedBy===null&&i.cell&&!grid.sites.some(s=>s.status!=="built"&&s.cells.some(c=>c.x===i.cell.x&&c.y===i.cell.y));
          const near=items.find(i=>free(i)&&((i.cell.x===a.cell.x&&i.cell.y===a.cell.y)||(fc&&i.cell.x===fc.x&&i.cell.y===fc.y)))
            ||items.find(i=>free(i)&&Math.abs(i.cell.x-a.cell.x)+Math.abs(i.cell.y-a.cell.y)===1);
          if(near&&transport.orderPickup(a,near)){status.textContent="";return true;}
          return heroRepair(a,slot,padIndex);
        };
        // Owner 19.12 (H3): «строит бесконечно». Any stick touch cancels the hero's build order, and the blueprint then
        // waited forever. A hero who stops next to an unfinished blueprint whose scrap is already delivered goes on building.
        if(direct&&!eva)for(const slot of [0,1]){
          const a=actors.find(x=>x.id===selected[slot]);
          if(!a||manualActors[slot]===a.id||a.moving||a.carrying||a.restingBunk||construction.job(a)||transport.task(a)||repairOrder?.actor===a||evaApproach?.actor===a)continue;
          const site=unfinishedNear(a);
          if(site&&!construction.siteJob(site)&&construction.diagnostics(site).delivered>=builds.CATALOG[site.type].scrap&&construction.activate(a,site))
            status.textContent=buildNames[site.type]+" · Crew строит";
        }
        const connectedPads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected).slice(0,2);
        const multi=window.BCMMiniSimSession?.mode==="multi";
        if(!multi||!connectedPads.length)pairedPadIndexes=null;
        if(multi&&connectedPads.length===2){
          const [first,second]=connectedPads;
          const swapped=second.index===pairedPadIndexes?.[0]||first.index===pairedPadIndexes?.[1];
          if(swapped)connectedPads.reverse();
          pairedPadIndexes=connectedPads.map(p=>p.index);
        }
        const [rawPad,secondPad]=connectedPads;
        // X boarded from Warp; Y boarded from strategy. Do not replay that
        // held edge as an immediate Hold entry or build order on the deck.
        // Only the controller carrying a press through the transition waits for
        // release. Keep slot assignment based on connected pads, even while muted.
        if(entryWait===null)entryWait=new Set(connectedPads.map(p=>p.index));
        for(const index of entryWait){
          const current=connectedPads.find(p=>p.index===index);
          if(!current||window.BCMSceneTransition?.neutralPad(current)!==false)entryWait.delete(index);
        }
        const pad=entryWait.has(rawPad?.index)?null:rawPad;
        const partnerPad=multi&&!entryWait.has(secondPad?.index)?secondPad:null;
        const primarySlot=!multi||(pairedPadIndexes&&rawPad?.index===pairedPadIndexes[0])?0:1;
        // The first connected controller can belong to P2. Keep each aim with its
        // crew slot before reading X (hold repair) or A (colony order).
        if(pad&&cursorSlot!==primarySlot){
          [cx,partnerX]=[partnerX,cx];
          [cy,partnerY]=[partnerY,cy];
          cursorSlot=primarySlot;
        }
        if(ownsBuild(1)&&!partnerPad&&(!pad||primarySlot!==1))closeBuild();
        if((window.BCMInputDevice?.now?.().kind==="pad")!==hintPad)writeHint();
        for(const index of heldButtons.keys()){
          if(index!==pad?.index&&index!==partnerPad?.index)heldButtons.delete(index);
        }
        const primaryEdges=sampleDeckButtons(pad),partnerEdges=sampleDeckButtons(partnerPad);
        const hit=i=>!!(primaryEdges&(1<<i)),partnerHit=i=>!!(partnerEdges&(1<<i));
        if(hit(3))toggleBuild(primarySlot);
        else if(partnerHit(3))toggleBuild(1);
        const buildPad=buildSlot===primarySlot?pad:partnerPad;
        // The menu is a 2-column grid: up/down jump a row, left/right step.
        const navY=buildPad?(buildPad.buttons[13]?.pressed||buildPad.axes[1]>.5?1:buildPad.buttons[12]?.pressed||buildPad.axes[1]<-.5?-1:0):0;
        const navX=buildPad?(buildPad.buttons[15]?.pressed||buildPad.axes[0]>.5?1:buildPad.buttons[14]?.pressed||buildPad.axes[0]<-.5?-1:0):0;
        const nav=navY*2||navX;
        if(!buildMenu.hidden&&nav&&!navPressed)selectBuild(buildIndex+nav);
        navPressed=!!nav;
        if(buildMenu.hidden&&!buildType){
          if(hit(2))requestPadHold(primarySlot,pad,cx,cy);
          else if(partnerHit(2))requestPadHold(1,partnerPad,partnerX,partnerY);
        }
        if(hit(11))setDirect(!direct);
        if(direct&&buildMenu.hidden){
          const k=keyboardAxis(),keyboard=deck.manualDirection(...k);
          const local=keyboard?k:touchPointer!==null?touchAxis:null;
          const playerOne=primarySlot===0?pad:null;
          const playerTwo=partnerPad||(primarySlot===1?pad:null);
          steer(0,...(local||walkAxes(playerOne)));
          steer(1,...walkAxes(playerTwo));
        }
        if(partnerHit(9)&&!eva&&buildMenu.hidden&&!buildType&&canEva(assignPadCrew(1,canEva))){
          evaFocusSlot=1;evaButton.hidden=false;evaButton.focus({preventScroll:true});
        }

        const partnerBack=!!partnerPad?.buttons[1]?.pressed;
        if(partnerHit(1)){
          const actor=actors.find(a=>a.id===selected[1]);
          if(ownsBuild(1))closeBuild();
          else if(actor){cancelCrewOrder(actor);status.textContent="P2 · приказ отменён";}
        }
        const partnerActionEdge=partnerHit(0)&&!partnerBack;
        const partnerMenuConfirmed=partnerActionEdge&&!buildMenu.hidden&&ownsBuild(1);
        const partnerAirlockConfirmed=partnerActionEdge&&!eva&&evaFocusSlot===1&&document.activeElement===evaButton;
        if(partnerActionEdge){
          if(partnerAirlockConfirmed){canvas.focus({preventScroll:true});requestEva(actors.find(a=>a.id===selected[1]));}
          else if(partnerMenuConfirmed)buildOptions[buildIndex].click();
          else if(direct&&buildMenu.hidden)heroAct(1,partnerPad?.index??null);
        }
        const isolated=damage?.ship?.()?.ducts?.findIndex(d=>d.tripped)??-1;
        const gas=damage?.gasAlarm?.();
        const hazard=gas?"⚠ "+gas.room+" · "+({CO2:"CO₂",H2:"водород H₂",Cl2:"хлор Cl₂"}[gas.species]||gas.species)+" "+({floor:"↓ у пола",ceiling:"↑ вверху",both:"↕ везде"})[gas.layer]:"";
        const warning=isolated>=0?"⚠ Канал "+(isolated+1)+" · аварийная отсечка":hazard;
        alarm.hidden=!warning;if(alarm.textContent!==warning)alarm.textContent=warning;
        const shifted=transport.drift(elapsed,damage);
        if(shifted)status.textContent="Разгерметизация · груз смещён: "+shifted;
        const previous=actors.map(a=>({x:a.x,y:a.y}));
        answerAlarm(damage);
        for(const actor of construction.advanceFrame(elapsed)){
          showStock();status.textContent=crewTitle(actor.id)+(actor.carrying?" · несёт "+names[actor.carrying.type]:" · груз доставлен");
        }
        // Idle Crew takes over an abandoned blueprint (H4). Players' heroes, the bridge watch and manual orders stay put.
        stepLife(elapsed,damage);
        const helper=construction.assist(elapsed,a=>!onAlarm.has(a.id)&&!deckLife?.errand(a.id)&&!selected.includes(a.id)&&!a.restingBunk&&!["pilot","navigator"].includes(roster[a.index]?.post)&&
          repairOrder?.actor!==a&&evaApproach?.actor!==a&&eva?.actor!==a&&!damage?.isCrewSurvivalClaimed?.(a.id)&&
          (!session.started()||session.job(a.id)?.auto===true));
        if(helper)status.textContent=crewTitle(helper.actor.id)+" → "+(helper.kind==="cook"?"трюм · готовит еду":buildNames[helper.site.type]+({crop:" · ухаживает сам",manufacture:" · работает сам",study:" · исследует руду"}[helper.kind]||" · строит сам"));
        // The crew returns to its posts when no player leads it: pilot and navigator to their consoles, the others to their rooms. An explicit order to
        // another room (duty) keeps them there; the helm itself switches the pilot's schematic job to manual.
        if(session.shipId==="calico-evac")for(const a of actors){
          const post=roster[a.index]?.post,watch=WATCH_POSTS[post],station=watch&&props.find(p=>p.system===watch.system);if(!station)continue;
          const job=session.job(a.id);
          const onDuty=!onAlarm.has(a.id)&&!deckLife?.errand(a.id)&&!selected.includes(a.id)&&!a.restingBunk&&repairOrder?.actor!==a&&evaApproach?.actor!==a&&eva?.actor!==a&&
            !session.emergency(a.id)&&!session.rescue(a.id)&&!damage?.isCrewSurvivalClaimed?.(a.id)&&job?.task==="duty"&&job.duty===station.room;
          if(construction.keepWatch(elapsed,a,{x:station.x,y:station.y,room:station.room,roomy:!!watch.roomy},onDuty))
            status.textContent=crewTitle(a.id)+" → "+watch.to;
        }
        if(evaApproach&&!evaApproach.actor.moving){const {actor,cell}=evaApproach;evaApproach=null;if(cellEqual(actor.cell,cell))enterEva(actor,cell);}
        const evaHero=actors.find(a=>a.id===selected[0]),hatchCell=airlockCell(evaHero);
        hatch.visible=!!hatchCell&&canEva(evaHero);if(hatchCell){hatch.position.copy(pos(hatchCell.x,hatchCell.y));hatch.position.y+=.055;}
        evaButton.hidden=!eva&&!hatch.visible&&!canEva(actors.find(a=>a.id===selected[1]));
        helmet.visible=!!eva;
        if(eva){const p=evaPosition();helmet.position.copy(p);helmet.position.y+=models.get(eva.actor.id).bodyHeight*.91;
          if(eva.loot){nugget.position.copy(p);nugget.position.y+=.8;nugget.position.z+=.35;}
        }
        for(const [i,actor] of actors.entries()){
          const {x,y}=previous[i];
          const m=models.get(actor.id);m.pivot.position.copy(eva?.actor===actor?evaPosition():pos(actor.x,actor.y));
          if(actor.moving||construction.job(actor)||transport.task(actor))actor.restingBunk=null;
          const bunk=actor.restingBunk&&grid.sites.find(s=>s.id===actor.restingBunk&&s.status==="built");
          m.mesh.rotation.x=bunk?-Math.PI/2:0;
          layTail(m,!!bunk);
          m.mesh.position.set(0,0,0);
          m.pivot.scale.setScalar(1);
          if(bunk){
            const bed=siteViews.get(bunk.id);
            m.pivot.position.copy(pos(bunk.cell.x,bunk.cell.y+.5));m.pivot.rotation.y=0;
            // The upper mattress ends at 1.48 m on the 1.72 m bunk_bed GLB.
            const height=bed?.models.get(bed.modelFile)?.height;
            const length=height?height*1.82/1.72:cellZ*1.6;
            const standingHeight=m.bodyHeight*m.mesh.scale.x/m.baseScale;
            m.pivot.scale.setScalar(length/standingHeight);
            m.pivot.position.z+=length/2;
            m.pivot.position.y+=(height?height*1.48/1.72:cellX*.75)+(m.solid?m.back*m.mesh.scale.x*length/standingHeight:length*.09);
          }else if(Math.hypot(actor.x-x,actor.y-y)>1e-5)m.pivot.rotation.y=Math.atan2((actor.x-x)*cellX,(actor.y-y)*cellZ);
          const rig=window.BCMCrewRig;m.stride+=(Number(actor.moving)-m.stride)*Math.min(1,dt*12);
          if(rig){m.phase=rig.stepPhase(m.phase,dt,m.profile,Number(actor.moving));voyagePoseJoints(m.joints,rig.walkPose(m.phase,m.profile),m.stride);}
          if(actor.carrying)for(const j of m.joints){if(j.kind==="upper_arm")j.node.rotation.x=j.rest-.55;if(j.kind==="forearm")j.node.rotation.x=j.rest-.75;}
          else if((onAlarm.has(actor.id)||["build","cook"].includes(construction.job(actor)?.phase))&&!actor.moving)for(const j of m.joints){if(j.kind==="upper_arm"||j.kind==="forearm")j.node.rotation.x=j.rest-.6+Math.sin(now*.012)*.28;}
        }
        for(const [i,r] of rings.entries()){const a=actors.find(a=>a.id===selected[i]);r.visible=!!a;if(a){r.position.copy(eva?.actor===a?evaPosition():pos(a.x,a.y));r.position.y+=.04;}}
        if(repairOrder&&!repairOrder.actor.moving){
          const {actor,index,allowHealthy,padIndex}=repairOrder;repairOrder=null;
          if(deck.compartment(actor.cell)===index&&(allowHealthy||deck.compartmentDamage(damage,index)?.damaged)){
            if(startViewTurn(actor,index,allowHealthy,now,false,padIndex)||enterSide(actor,index,allowHealthy,padIndex))return;
          }
        }
        const hero=deck.followedActor(actors,direct,followId);
        if(unfoldAt){
          if(unfoldAt<0){unfoldAt=now+(reduced()?1:900);cameraX=originX;cameraZ=originZ;cameraZoom=1;}
          else if(now>=unfoldAt){unfoldAt=0;if(hero&&!hero.moving&&buildMenu.hidden&&!buildType)requestRepair(deck.compartment(hero.cell),0,true);}
        }
        {const goal=yawStep*Math.PI/2,k=1-Math.exp(-dt*9);yawNow+=Math.abs(goal-yawNow)<1e-4?goal-yawNow:(goal-yawNow)*k;}
        // While a blueprint is being placed the camera looks at it, not at the hero.
        const follow=eva?evaPosition():buildType&&planCell&&!direct?pos(planCell.x,planCell.y):hero?pos(hero.x,hero.y):{x:originX,z:originZ};
        // Keep both players in the shared view while one walks outside the hull.
        const aboard=eva&&multi&&actors.find(a=>a!==eva.actor&&selected.includes(a.id));
        let fitZoom=Infinity;
        if(aboard){
          const partner=pos(aboard.x,aboard.y);
          const radius=Math.hypot(partner.x-follow.x,partner.z-follow.z)*.5+2;
          fitZoom=baseSpan*Math.min(1,w/h)/radius;
          follow.x=(follow.x+partner.x)*.5;
          follow.z=(follow.z+partner.z)*.5;
        }
        const target={x:follow.x+panX,z:follow.z+panZ};
        const room=eva?null:hero?.cell?.room||null;
        if(transition&&hero&&room!==doorRoom){
          const point=transition.point({id:"calico-door-"+(room||doorRoom||"corridor"),from:doorRoom?"room":"deck",to:room?"room":"deck",
            label:roomNames[room]||"Коридор",crewId:hero.id,position:{x:hero.cell.x,y:hero.cell.y},arrival:{room}});
          doorTrack=transition.track(point,now,{reduced:reduced(),initial:{...transition.views.deck,zoom:cameraZoom}});doorRoom=room;
        }
        if(!hero){doorRoom=null;doorTrack=null;}
        const door=doorTrack&&transition.sample(doorTrack,now);
        if(door?.done)doorTrack=null;
        const overviewZoom=1.35;
        const ease=hero?1-Math.exp(-dt*8):1,zoom=Math.min(fitZoom,(hero?(door?.zoom??(room?1.72:1.45))*CLOSE:overviewZoom)*userZoom);
        const nx=cameraX+(target.x-cameraX)*ease,nz=cameraZ+(target.z-cameraZ)*ease,nZoom=cameraZoom+(zoom-cameraZoom)*ease;
        const turning=Math.abs(yawNow-(camera.userData.yaw??yawNow))>1e-6;camera.userData.yaw=yawNow;
        if(resized||turning||Math.abs(nx-cameraX)+Math.abs(nz-cameraZ)+Math.abs(nZoom-cameraZoom)>1e-5||cameraZoom!==nZoom){
          cameraX=nx;cameraZ=nz;cameraZoom=nZoom;
          const view=deckView(),aspect=w/h;
          camera.position.set(cameraX+(view.x||0),deckY+view.y,cameraZ+view.z);camera.lookAt(cameraX,deckY,cameraZ);
          let span=baseSpan/cameraZoom;
          if(!direct&&aspect<1){
            // The oblique camera projects part of the ship's length across the narrow viewport.
            const projectedWidth=(Math.abs(view.z)*cellX*10+Math.abs(view.x)*cellZ*deck.WALK_H)/Math.hypot(view.x,view.z);
            span=Math.max(span,projectedWidth*.57/(aspect*userZoom));
          }
          camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;
          camera.updateProjectionMatrix();camera.updateMatrixWorld();staticQA=null;
        }
        if(!eva&&hero?.cell?.room&&hero.cell.room!==lastRoom){lastRoom=hero.cell.room;roomTitle.textContent=roomNames[lastRoom]||lastRoom;roomUntil=now+1500;roomTitle.hidden=false;}
        if(now>=roomUntil)roomTitle.hidden=true;
        // The physical operator at the console, not a nominal assigned room,
        // owns thrust. Leaving for any reason immediately releases the helm.
        if(session.shipId==="calico-evac"){
          const helm=props.find(p=>p.system==="helm"),pilot=helm&&actors.find(a=>roster[a.index]?.post==="pilot"&&repairOrder?.actor!==a&&!a.moving&&!a.restingBunk&&!a.carrying&&!construction.job(a)&&!transport.task(a)&&!damage?.crewSurvival?.(a.id)?.incapacitated&&!damage?.isCrewSurvivalClaimed?.(a.id)&&a.cell.room==="bridge"&&Math.abs(a.cell.x-helm.x)+Math.abs(a.cell.y-helm.y)===1);
          session.setPhysicalHelm(pilot?.id??null,damage);
          poseAtConsole(helmSeat,helm,pilot);
          const radar=props.find(p=>p.system==="radar");
          const nav=radar&&actors.find(a=>roster[a.index]?.post==="navigator"&&a.cell.room==="bridge"&&
            Math.abs(a.cell.x-radar.x)+Math.abs(a.cell.y-radar.y)===1&&!a.moving&&!a.restingBunk&&!a.carrying&&
            repairOrder?.actor!==a&&!construction.job(a)&&!transport.task(a)&&!damage?.crewSurvival?.(a.id)?.incapacitated&&
            !damage?.isCrewSurvivalClaimed?.(a.id));
          poseAtConsole(radarSeat,radar,nav);
        }
        drawLife(now);
        // Model state uses the same physical damage and power as the side view.
        for(const p of props){
          if(!["pump","shields","helm"].includes(p.system)||p.system==="helm"&&session.shipId!=="calico-evac")continue;
          const part=damage?.part(p.system);if(!part)continue;
          const on=p.system==="pump"?damage.ship().equipment.pump:p.system==="helm"?session.helmReady(damage):true,condition=part.condition/100,
            tripped=!!damage.breakerStatus(p.system)?.tripped,power=p.system==="pump"?damage.equipmentPower("pump"):damage.systemPower(p.system);
          p.systemVisual={on,condition,tripped,power};
          const brightness=(on&&power>0?1:.43)*(tripped&&Math.sin(now*.012)<0?.38:1);
          p.body.traverse(o=>{if(!o.isMesh||!o.material?.color)return;
            const m=o.material;if(!o.userData.systemColor)o.userData.systemColor=m.color.clone();
            m.color.copy(o.userData.systemColor).lerp(systemWearTint,1-condition).multiplyScalar(brightness);
          });
          p.body.scale.y=p.system==="pump"&&on&&power>0?1+Math.sin(now*.014)*.05:1;
        }
        cargo.syncGasPump(items,damage);
        syncSites();
        if(planCell&&now>=planRefresh){syncPlan();planRefresh=now+250;}
        gridLines.visible=!!buildType||(!direct&&selected.some(Boolean));
        scene.updateMatrixWorld(true);syncCargo();scene.updateMatrixWorld(true);
        projectedFrames.clear();lastSnapshot=null;
        const rect=canvas.getBoundingClientRect();
        for(const {marker,index,cell} of repairMarkers){
          const h=deck.compartmentDamage(damage,index),p=screen(pos(cell.x,cell.y),rect);
          marker.hidden=!h?.damaged||p.x<rect.left+30||p.x>rect.right-30||p.y<rect.top+90||p.y>rect.bottom-44;
          const text=h?.breach?"Пробоина":h?.fire>.015?"Пожар":h?.water>.015?"Вода":"Ремонт";
          const broken=h?.damaged?damage.ship().parts.filter(p=>p.room===index&&p.kind==="plate"&&(p.breach>0||p.condition<100)):[];
          const caption=(broken.length>1?text+" ×"+broken.length:text)+(pad?" · A":"");
          if(marker.textContent!==caption)marker.textContent=caption;
          marker.dataset.plateCount=String(broken.length);
          marker.setAttribute("aria-label",deck.HOLD_SECTIONS[index].ru+" · "+text+" · вход в трюм");
          marker.style.left=(p.x-rect.left)+"px";marker.style.top=(p.y-rect.top)+"px";
        }
        // Measure each name once. Keep left/top on the head for picking and QA.
        const tags=[];
        for(const a of actors){
          const m=models.get(a.id),p=screen(m.headAnchor.getWorldPosition(new T.Vector3()),rect);
          if(!m.tagWidth&&!m.label.hidden)m.tagWidth=m.label.offsetWidth;
          tags.push({label:m.label,x:p.x-rect.left,y:p.y-rect.top-2,width:m.tagWidth||0,active:selected.includes(a.id)});
        }
        const placed=[];
        for(const tag of tags.sort((a,b)=>b.y-a.y)){
          const {label,x,y,width,active}=tag;
          label.style.left=x+"px";label.style.top=y+"px";
          label.classList.toggle("is-selected",active);
          label.hidden=x<0||x>rect.width||y+2<0||y+2>rect.height;
          if(label.hidden)continue;
          let bottom=y;
          for(const other of placed){
            if(Math.abs(x-other.x)<(width+other.width)/2+4&&Math.abs(bottom-other.bottom)<17)
              bottom=other.bottom-17;
          }
          label.style.translate=bottom===y?"":"0 "+(bottom-y)+"px";
          placed.push({x,width,bottom});
          placed.sort((a,b)=>b.bottom-a.bottom);
        }
        if(!direct&&partnerPad){
          partnerX=cursorStep(partnerX,partnerPad.axes[0],dt);
          partnerY=cursorStep(partnerY,partnerPad.axes[1],dt);
          if(partnerActionEdge&&buildMenu.hidden&&!partnerMenuConfirmed&&!partnerAirlockConfirmed){
            if(planCell&&ownsBuild(1))confirmPlan.click();
            else padPick(rect.left+partnerX*rect.width,rect.top+partnerY*rect.height,1,partnerPad.index);
          }
        }
        drawCursor(partnerCursor,partnerPad,partnerX,partnerY);
        if(pad){
          const axis=n=>Math.abs(Number(pad.axes[n])||0)>.18?Number(pad.axes[n]):0;
          if(!direct){cx=cursorStep(cx,pad.axes[0],dt);cy=cursorStep(cy,pad.axes[1],dt);}
          cursor.material.color.setHex(multi&&primarySlot===0?0xffe0a1:0x80ddff);
          drawCursor(cursor,pad,cx,cy);
          if(hit(9)&&!eva){
            if(document.activeElement===menu&&canEva(assignPadCrew(primarySlot,canEva))){
              evaFocusSlot=primarySlot;evaButton.hidden=false;evaButton.focus({preventScroll:true});
            }
            else menu.focus({preventScroll:true});
          }
          if(!eva&&!evaButton.hidden&&evaButton.textContent!=="Шлюз · Start×2, A")evaButton.textContent="Шлюз · Start×2, A";
          {const lt=Number(pad.buttons[6]?.value)||0,rt=Number(pad.buttons[7]?.value)||0;if(lt>.1||rt>.1){userZoom*=Math.exp((rt-lt)*dt*1.6);clampView();}
           const px=axis(2),py=axis(3);if(px||py)panBy(-px*dt*700,-py*dt*700);}
          if(hit(4))turnView(-1);else if(hit(5))turnView(1);
          if(!eva&&hit(8)){hooks.close?.();return;}
          if(!eva&&hit(1)){
            if(ownsBuild(primarySlot))closeBuild();
            else {
              const a=actors.find(a=>a.id===selected[primarySlot]);
              // In colony mode P2 cancels their order, even when P1 uses only the keyboard.
              // Deselecting here would orphan carried cargo. Only P1 can back out this way.
              if(!a&&!direct&&primarySlot===0){hooks.close?.();return;}
              if(a)cancelCrewOrder(a);
              if(direct)setDirect(false);
              else if(primarySlot===0)selected[0]=null;
              menu.blur();
            }
            status.textContent="Приказ отменён";
          }
          if(hit(0)){
            if(eva){heroAct(primarySlot);}
            else if(primarySlot===evaFocusSlot&&!evaButton.hidden&&document.activeElement===evaButton){canvas.focus({preventScroll:true});requestEva(actors.find(a=>a.id===selected[primarySlot]));}
            else if(document.activeElement===menu){menu.click();return;}
            else if(!buildMenu.hidden){if(ownsBuild(primarySlot))buildOptions[buildIndex].click();}
            else if(direct&&heroAct(primarySlot,pad.index)){}
            else if(planCell&&ownsBuild(primarySlot)){confirmPlan.click();}
            else if(document.activeElement===buildButton){toggleBuild(primarySlot);}
            else if(!direct)padPick(rect.left+cx*rect.width,rect.top+cy*rect.height,primarySlot,pad.index);
          }
        }else{if(!partnerPad)navPressed=false;cursor.visible=false;}
        // A neutral, still dark tint lets the authored plate pattern read
        // instead of multiplying it by the near-black procedural fallback.
        const floorTint=floorMat.map?0x50575c:finish.floor;
        const wallTint=wallMat.map?0x667078:finish.wall;
        const trimTint=wallEdge.map?0xb07878:finish.trim;
        if(floorMat.color.getHex()!==floorTint)floorMat.color.setHex(floorTint);
        if(wallMat.color.getHex()!==wallTint)wallMat.color.setHex(wallTint);
        if(wallEdge.color.getHex()!==trimTint)wallEdge.color.setHex(trimTint);
        saveLocalCrew();dressPeople();renderer.render(scene,camera);debug=snapshot;
      }
      // Retain just this ship's view for a short round trip through navigation.
      park=()=>{
        const ship=window.BCMiniSimAPI?.getRuntime?.()?.ship;
        if(!ship||!debug||held||viewTurn||eva||buildType||!buildMenu.hidden||!valid())return false;
        cancelAnimationFrame(raf);raf=0;clearKeys();saveItems();saveLocalCrew();setHelp(false);
        parked={ship,damage:window.BCMShipDamage?.ship?.(),resume(){
          if(!canvas.isConnected||renderer.getContext().isContextLost())return false;
          if(session.shipId==="calico-evac")seatPilot();
          last=0;entryWait=null;staticQA=lastSnapshot=null;projectedFrames.clear();
          canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame);return true;
        }};
        window.BCMCalicoVoyageHost?.setLedCrew?.([]);
        parkTimer=setTimeout(()=>{visible=false;dispose();},90000);
        return true;
      };
      status.textContent="Палуба · "+models.size+" Crew";canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame);
    }
    return {cockpitEntry,show,park:()=>!parked&&park?.(),dispose(){visible=false;dispose();},snapshot:()=>parked?undefined:debug?.(),keyInput:e=>!parked&&keyboardInput?.(e),
      restingCrew(){
        if(!visible||parked||held||!grid||!construction||!transport)return {};
        return Object.fromEntries(actors.filter(a=>{
          const site=grid.sites.find(s=>s.id===a.restingBunk&&s.type==="bunk"&&s.status==="built");
          return site&&!a.moving&&!a.path?.length&&!a.carrying&&!construction.job(a)&&!transport.task(a)&&site.cells.some(c=>c.x===a.cell.x&&c.y===a.cell.y);
        }).map(a=>[a.id,a.cell.room]));
      },
      /** The deck about to open turns into the section by itself; the player's first own move on it cancels that. */
      unfold(){unfoldAt=-1;},
      suspendForHold(){held=true;saveItems();deckLife?.save();deckLife=null;},
      resumeFromHold(){held=false;onHoldResume?.();},
      returnFromHold(result){
        const actor=actors?.find(a=>a.id===result.crewId);if(!actor)return;
        const blocked=c=>cargo.fixedBlocked(c)||builds.isOccupied(grid,c)||actors.some(a=>a!==actor&&a.cell.x===c.x&&a.cell.y===c.y);
        const cell=(result.cargoMoved&&cargo.createHoldCargo(actor,items,transport,()=>null,()=>result.side||null).returnCell(result.x,blocked))||deck.holdReturnCell(result.room,actor.cell,blocked);
        if(cell){actor.cell=cell;actor.x=cell.x;actor.y=cell.y;actor.path=[];actor.moving=false;if(cell.room)session.command(actor.id,cell.room);}
        const facts=[];
        if(result.placed)facts.push("Грузов размещено: "+result.placed);
        if(result.drain){
          const {before,after}=result.drain;
          facts.push("Вода "+Math.round(before*100)+"% → "+Math.round(after*100)+"%");
        }
        holdReport=facts.join(" · ");
        returningHero=actor.id;
      }};
  }

  window.BCMCalicoVoyage = Object.freeze({ mount, mountLivingDeck });
})();
