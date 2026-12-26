(function (root) {
  "use strict";

  const SIZE = 5;
  const DECK = ["..B..", ".###.", "#####", "#####", ".###."];
  const MODULES = Object.freeze({
    power: Object.freeze({ id: "power", limit: 1 }),
    storage: Object.freeze({ id: "storage", limit: 1 }),
    relay: Object.freeze({ id: "relay", limit: 2 })
  });

  const CELLS = Object.freeze(DECK.flatMap((line, row) =>
    [...line].flatMap((tile, col) => tile === "." ? [] : [
      Object.freeze({ id: "r" + row + "c" + col, row, col, kind: tile === "B" ? "bridge" : "bay" })
    ])
  ));
  const bays = new Map(CELLS.filter((cell) => cell.kind === "bay").map((cell) => [cell.id, cell]));

  function wrapRotation(turns) {
    return ((turns % 4) + 4) % 4;
  }

  function stateWith(layout, crewCell, rotation, prepared) {
    return Object.freeze({ layout: Object.freeze(layout), crewCell, rotation, prepared });
  }

  function createState() {
    return stateWith({}, null, 0, false);
  }

  function adjacent(firstId, secondId) {
    const first = bays.get(firstId);
    const second = bays.get(secondId);
    return Math.abs(first.row - second.row) + Math.abs(first.col - second.col) === 1;
  }

  function readiness({ layout, crewCell }) {
    const installed = Object.keys(layout).filter((id) => bays.has(id));
    const generator = installed.find((id) => layout[id] === "power");
    const storage = installed.find((id) => layout[id] === "storage");
    const staffed = !!generator && generator === crewCell;
    const missing = [];
    if (!generator) missing.push("power");
    if (!storage) missing.push("storage");
    if (!staffed) missing.push("crew");

    const poweredCells = [];
    if (staffed) {
      const reachable = new Set([generator]);
      const relays = installed.filter((id) => layout[id] === "relay");
      // Newly reached relays are visited in the same pass. Storage only receives power.
      for (const source of reachable) {
        for (const relay of relays) {
          if (adjacent(source, relay)) reachable.add(relay);
        }
      }
      poweredCells.push(...reachable);
      if (storage) {
        if (poweredCells.some((source) => adjacent(source, storage))) poweredCells.push(storage);
        else missing.push("connection");
      }
    }
    return { ready: missing.length === 0, missing, poweredCells };
  }

  function normalizeState(value) {
    if (!value || typeof value !== "object") return createState();
    const layout = {};
    const saved = value.layout;
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      const counts = new Map();
      for (const bay of bays.keys()) {
        if (!Object.hasOwn(saved, bay)) continue;
        const part = saved[bay];
        if (typeof part !== "string" || !Object.hasOwn(MODULES, part)) continue;
        const count = counts.get(part) ?? 0;
        if (count >= MODULES[part].limit) continue;
        layout[bay] = part;
        counts.set(part, count + 1);
      }
    }
    const crewCell = typeof value.crewCell === "string" && layout[value.crewCell] === "power"
      ? value.crewCell : null;
    const rotation = Number.isSafeInteger(value.rotation) ? wrapRotation(value.rotation) : 0;
    const prepared = value.prepared === true && readiness({ layout, crewCell }).ready;
    return stateWith(layout, crewCell, rotation, prepared);
  }

  function place(state, cellId, part) {
    if (!bays.has(cellId)) return state;
    const current = state.layout[cellId];
    const layout = { ...state.layout };
    if (part === null) {
      if (!current) return state;
      delete layout[cellId];
    } else {
      if (typeof part !== "string" || !Object.hasOwn(MODULES, part) || current) return state;
      const count = Object.values(state.layout).filter((installed) => installed === part).length;
      if (count >= MODULES[part].limit) return state;
      layout[cellId] = part;
    }
    const crewCell = state.crewCell === cellId ? null : state.crewCell;
    return stateWith(layout, crewCell, state.rotation, false);
  }

  function assignCrew(state, cellId) {
    if (cellId === state.crewCell || (cellId !== null && state.layout[cellId] !== "power")) return state;
    return stateWith(state.layout, cellId, state.rotation, false);
  }

  function rotate(state, quarterTurns) {
    if (!Number.isSafeInteger(quarterTurns)) return state;
    const rotation = wrapRotation(state.rotation + wrapRotation(quarterTurns));
    return rotation === state.rotation ? state : stateWith(state.layout, state.crewCell, rotation, state.prepared);
  }

  function viewPosition({ row, col }, rotation) {
    const last = SIZE - 1;
    switch (rotation) {
      case 1: return { row: col, col: last - row };
      case 2: return { row: last - row, col: last - col };
      case 3: return { row: last - col, col: row };
      default: return { row, col };
    }
  }

  function prepare(state) {
    if (state.prepared || !readiness(state).ready) return state;
    return stateWith(state.layout, state.crewCell, state.rotation, true);
  }


  // A door is a real walkable cell between a room and the central spine.
  // Rendering and BFS share these cells; no diagonal moves across walls.
  const WALK_W=11,WALK_H=19;
  const WALK_ROOMS=Object.freeze({
    // Owner 17.12: «каждый сантиметр полезен». Rooms reach the hull where it widens (measured section): the medbay
    // and turret run to the bulkhead row, power and workshop to the outer columns, the cargo bay spans the stern.
    bridge:[3,1,7,3],medbay:[1,5,3,9],turret:[7,5,9,9],
    power:[0,11,3,15],workshop:[7,11,10,15],cargo:[0,17,10,18]
  });
  // Owner deck kit: actual tiles, never room-card backgrounds. Shared
  // identifiers also serve the side-view hold at the same compartment.
  const ROOM_DRESSING=Object.freeze(Object.fromEntries(Object.entries({
    bridge:["floor-metal","wall-window"],medbay:["floor-med-tile","wall-medlab"],
    turret:["floor-hazard","wall-weapon-rack"],power:["floor-pipework","wall-reactor-grill"],
    workshop:["floor-metal","wall-dark-panels"],cargo:["floor-grating","wall-cables"],
    corridor:["floor-grating","wall-dark-panels"],
    quarters:["floor-rug-emblem","wall-quilted"],hydroponics:["floor-leaves","wall-moss-terrace"],
    pantry:["floor-wood","wall-crate-door"]
  }).map(([id,[floor,wall]])=>[id,Object.freeze({floor,wall})])));
  const HOLD_SECTIONS=Object.freeze([
    {id:"nose",ru:"Нос · мостик / лазарет",en:"Nose · bridge / medbay",rooms:["bridge","medbay"]},
    {id:"hold",ru:"Трюм · турель / мастерская / склад",en:"Hold · turret / workshop / cargo",rooms:["turret","workshop","cargo"]},
    {id:"stern",ru:"Корма · машинное отделение",en:"Stern · engineering",rooms:["power"]}
  ].map(s=>Object.freeze({...s,rooms:Object.freeze(s.rooms)})));
  // Owner 17.12: the side view is a real cut through one side of the ship. Port (left of the corridor on the deck):
  // bridge, medbay, power, cargo; starboard: bridge, turret, workshop, cargo. The deck's length (y) becomes the
  // side view's x, with compartment borders kept where the damage model has its bulkheads (y 7 → x -2, y 11 → x 2).
  const CENTER_ROOMS=Object.freeze(["bridge","cargo"]);
  const HOLD_SIDES=Object.freeze(Object.fromEntries(["port","starboard"].map(side=>[side,Object.freeze([
    ["bridge",1,4],["corridor",4,5],[side==="port"?"medbay":"turret",5,10],["corridor",10,11],
    [side==="port"?"power":"workshop",11,16],["corridor",16,17],["cargo",17,19]
  ].map(([room,y0,y1])=>Object.freeze({room,y0,y1})))])));
  function holdY(y){
    const v=Number(y);if(!Number.isFinite(v))return null;
    if(v<7)return -6.2+(Math.max(1,v)-1)*(4.15/6);
    if(v<11)return -1.95+(v-7)*(3.9/4);
    return 2.05+(Math.min(19,v)-11)*(4.15/8);
  }
  function holdSideOf(cell){
    const c=cell&&walkCell(cell.x,cell.y);if(!c)return null;
    if(!c.room||CENTER_ROOMS.includes(c.room))return null;   // corridor and centre rooms are seen from both sides
    return c.x<5?"port":"starboard";
  }
  function onHoldSide(cell,side){const s=holdSideOf(cell);return !side||!s||s===side;}
  // Systems by side, from where their object stands on the deck; pump and shields share their physical deck objects.
  const SYSTEM_SIDE=Object.freeze({helm:null,radar:null,gun:"starboard",shields:"starboard",engine:"port",life:"port",pump:"port"});
  function holdDressing(index){return HOLD_SECTIONS[index]||null;}
  // BUG-097: every other ship has rooms of its own, by its size and trade from the catalogue. The posts and systems keep their
  // places on every ship, so the helm is always on the bridge, the gun in the room of the ship's trade and the engine in power.
  const ROOM_TITLES=Object.freeze({bridge:["мостик","bridge"],medbay:["лазарет","medbay"],turret:["турель","turret"],workshop:["мастерская","workshop"],
    cargo:["склад","cargo"],power:["машинное отделение","engineering"],quarters:["каюты","quarters"],hydroponics:["оранжерея","greenhouse"],pantry:["кладовая","pantry"]});
  const ROOM_TRADES=[[/cargo|freight|transport/,["cargo","workshop"]],[/mining/,["workshop","cargo"]],[/fighter|bomber|combat|bounty/,["turret","workshop"]],
    [/rescue|support|medic/,["medbay","workshop"]],[/multi/,["turret","cargo"]],[/racer/,["workshop","cargo"]]];
  function holdPlan(ship){
    const size=String(ship?.size||"").toLowerCase().replace(/[\s-]/g,""),category=String(ship?.category||"").toLowerCase();
    // The words of the category in their order: "Cargo / combat" is a cargo ship with a gun, "Combat / transport" the reverse.
    const trades=category.split("/").map(word=>ROOM_TRADES.find(([test])=>test.test(word))?.[1]).filter(Boolean);
    if(!trades.length||ship?.id==="calico-evac")return HOLD_SECTIONS;
    const main=trades[0][0],second=trades.slice(1).map(t=>t[0]).find(r=>r!==main)||trades[0][1],aid=[main,second].includes("medbay")?"hydroponics":"medbay";
    const rooms=size==="xxsmall"?[["bridge"],[main],["power"]]:
      size==="xsmall"?[["bridge"],["quarters",main],["power"]]:
      size==="medium"?[["bridge",aid],["quarters",main,second],["pantry","power"]]:
      size==="large"?[["bridge","quarters"],[aid,main,second],["pantry","power"]]:
      /^(capital|commander|titan)$/.test(size)?[["bridge",aid],["pantry",main,second],["hydroponics","power"]]:
      [["bridge","quarters"],[second,main],["power"]];
    return HOLD_SECTIONS.map((s,i)=>({id:s.id,rooms:rooms[i],
      ru:s.ru.split(" · ")[0]+" · "+rooms[i].map(r=>ROOM_TITLES[r][0]).join(" / "),en:s.en.split(" · ")[0]+" · "+rooms[i].map(r=>ROOM_TITLES[r][1]).join(" / ")}));
  }
  function roomDressing(room){return ROOM_DRESSING[room]||ROOM_DRESSING.corridor;}
  function roomTileUV(vertices,fit){
    const uv=[];
    for(let i=0;i<vertices.length;i+=3)uv.push((vertices[i]-fit.originX)/fit.cellX,(vertices[i+2]-fit.originZ)/fit.cellZ);
    return uv;
  }
  const WALK_DOORS=Object.freeze([[5,4],[4,7],[6,7],[4,13],[6,13],[5,16]].map(Object.freeze));
  const walkKey=(x,y)=>x+","+y;
  const walkCells=new Map();
  function addWalk(x,y,room,door=false){walkCells.set(walkKey(x,y),Object.freeze({x,y,room,door}));}
  for(let y=5;y<=15;y++)addWalk(5,y,null);
  for(const [room,[x0,y0,x1,y1]] of Object.entries(WALK_ROOMS))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)addWalk(x,y,room);
  for(const [x,y] of WALK_DOORS)addWalk(x,y,null,true);
  const BASE_WALK_CELLS=Object.freeze([...walkCells.values()]);
  let WALK_CELLS=BASE_WALK_CELLS,rowScale=1;
  const legacyRow=y=>y/rowScale;
  const deckRow=y=>y*rowScale;
  const legacyCell=c=>c&&({...c,y:deckRow(c.y)});
  // Stable 3:1 subdivision preserves every old cell centre; door openings
  // along the transverse wall remain a single cell, not three entrances.
  function refineDeckFit(fit){
    return {...fit,rowScale:3,legacyCellZ:fit.cellZ,cellZ:fit.cellZ/3};
  }
  function migratePhysicalDeck(saved,targetScale=rowScale){
    const data=Array.isArray(saved)?{items:saved,sites:[]}:saved;
    const oldScale=data.rowScale??1;
    if(oldScale===targetScale)return {items:data.items,sites:data.sites??[],rowScale:targetScale};
    if(oldScale!==1||targetScale!==3)throw Error("Unsupported physical deck grid migration");
    const cell=c=>c&&({...c,y:c.y*3});
    return {rowScale:3,items:data.items.map(i=>({...i,cell:cell(i.cell)})),sites:(data.sites??[]).map(site=>{
      const anchor=cell(site.cell);
      return {...site,cell:anchor,id:"build:"+site.type+":"+anchor.x+","+anchor.y,
        cells:site.cells.map(c=>({x:c.x,y:anchor.y+c.y-site.cell.y}))};
    })};
  }
  // Grow existing rooms sideways into measured fuselage space. Keep every
  // old coordinate/door so saves, hold projection and item IDs stay valid.
  function sectionRoomCells(fit,sample){
    if(!fit||!sample)return BASE_WALK_CELLS;
    if(fit.rowScale===3){
      const old=sectionRoomCells({...fit,rowScale:1,cellZ:fit.legacyCellZ},sample);
      const result=new Map();
      const add=(x,y,room,door)=>result.set(walkKey(x,y),Object.freeze({x,y,room,door}));
      for(const c of old)for(const d of (c.door&&c.x!==5?[0]:[-1,0,1]))add(c.x,c.y*3+d,c.room,c.door);
      // Use each refined row's measured cross-section independently.
      for(const [room,[x0,y0,x1,y1]] of Object.entries(WALK_ROOMS)){
        const limits=room==="bridge"||room==="cargo"?[0,WALK_W-1]:x1<5?[0,3]:[7,WALK_W-1];
        for(let y=y0*3-1;y<=y1*3+1;y++){
          const fits=x=>deckCellFits(fit,{x,y},sample,fit.cellX*.12);
          for(const [start,end,dir] of [[x0-1,limits[0],-1],[x1+1,limits[1],1]])for(let x=start;dir<0?x>=end:x<=end;x+=dir){
            if(result.has(walkKey(x,y)))continue;
            if(!fits(x))break;add(x,y,room,false);
          }
        }
      }
      return Object.freeze([...result.values()]);
    }
    const result=new Map(BASE_WALK_CELLS.map(c=>[walkKey(c.x,c.y),c]));
    for(const [room,[x0,y0,x1,y1]] of Object.entries(WALK_ROOMS)){
      const limits=room==="bridge"||room==="cargo"?[0,WALK_W-1]:x1<5?[0,3]:[7,WALK_W-1];
      function extend(x,y){
        if(!deckCellFits(fit,{x,y},sample,fit.cellX*.12))return false;
        const id=walkKey(x,y);
        if(result.has(id))return false;
        result.set(id,Object.freeze({x,y,room,door:false}));return true;
      }
      for(let y=y0;y<=y1;y++){
        for(let x=x0-1;x>=limits[0];x--)if(!extend(x,y))break;
        for(let x=x1+1;x<=limits[1];x++)if(!extend(x,y))break;
      }
    }
    return Object.freeze([...result.values()]);
  }
  function configureDeckSection(fit,sample){
    const cells=sectionRoomCells(fit,sample);
    rowScale=fit?.rowScale||1;
    if(cells.length===WALK_CELLS.length&&cells.every((c,i)=>c.x===WALK_CELLS[i].x&&c.y===WALK_CELLS[i].y&&c.room===WALK_CELLS[i].room))return WALK_CELLS;
    walkCells.clear();for(const c of cells)walkCells.set(walkKey(c.x,c.y),c);
    WALK_CELLS=cells;return WALK_CELLS;
  }
  function walkCell(x,y){return walkCells.get(walkKey(x,y))??null;}
  function roomCell(room){const r=WALK_ROOMS[room];return r?walkCell(Math.floor((r[0]+r[2])/2),deckRow(Math.floor((r[1]+r[3])/2))):walkCell(5,deckRow(9));}
  // Shared projection of Hull Dive compartments onto this deck grid.
  function compartment(c){
    if(!c)return -1;
    const room=HOLD_SECTIONS.find(s=>s.rooms.includes(c.room))?.id||root.BCMCalicoVoyageCore?.DECK_COMPARTMENTS[c.room];
    if(room)return ["nose","hold","stern"].indexOf(room);
    return legacyRow(c.y)<6.5?0:legacyRow(c.y)<10.5?1:2;
  }
  function compartmentDamage(damage,index){
    const ship=damage?.ship?.(),room=ship?.rooms?.[index];
    if(!room||!HOLD_SECTIONS[index])return null;
    const parts=ship.parts.filter(p=>p.room===index&&p.kind==="plate");
    const integrity=parts.length?parts.reduce((n,p)=>n+p.condition,0)/parts.length:100;
    const breach=parts.some(p=>p.breach>0&&!p.patched);
    const fire=room.fire||0,water=room.water||0;
    return {index,integrity,breach,fire,water,damaged:integrity<99.99||breach||fire>.015||water>.015};
  }
  function holdReturnCell(index,previous,blocked=()=>false){
    if(!HOLD_SECTIONS[index])return null;
    if(previous&&compartment(previous)===index&&!blocked(previous))return walkCell(previous.x,previous.y);
    const rooms=HOLD_SECTIONS[index].rooms;
    const candidates=rooms.flatMap(room=>WALK_CELLS.filter(c=>c.room===room&&!blocked(c)));
    const anchor=roomCell(rooms[0]);
    return candidates.sort((a,b)=>Math.abs(a.x-anchor.x)+Math.abs(a.y-anchor.y)-Math.abs(b.x-anchor.x)-Math.abs(b.y-anchor.y))[0]||null;
  }
  function hatchIndex(from,to){
    if(!from||!to||Math.abs(from.x-to.x)+Math.abs(from.y-to.y)!==1)return -1;
    const a=compartment(walkCell(from.x,from.y)),b=compartment(walkCell(to.x,to.y));
    return a>=0&&b>=0&&Math.abs(a-b)===1?Math.min(a,b):-1;
  }
  function passageOpen(from,to,damage){
    const a=compartment(from),b=compartment(to),doors=damage?.ship?.()?.bulkheads;
    if(a<0||b<0||!doors)return true;
    for(let i=Math.min(a,b);i<Math.max(a,b);i++)if(doors[i]?.open===false)return false;
    return true;
  }
  function walkPath(from,to,blocked=()=>false,canCross=()=>true){
    const a=from&&walkCell(from.x,from.y),b=to&&walkCell(to.x,to.y);
    if(!a||!b||blocked(b))return null;
    const queue=[a],prev=new Map([[walkKey(a.x,a.y),null]]);
    for(let i=0;i<queue.length;i++){
      const c=queue[i],key=walkKey(c.x,c.y);
      if(c===b){
        const path=[];let k=key;
        while(prev.get(k)!==null){path.push(walkCells.get(k));k=prev.get(k);}
        return path.reverse();
      }
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const n=walkCell(c.x+dx,c.y+dy);
        if(!n||blocked(n)||!canCross(c,n)||prev.has(walkKey(n.x,n.y)))continue;
        prev.set(walkKey(n.x,n.y),key);queue.push(n);
      }
    }
    return null;
  }
  function createWalkCrew(roster){
    const used=new Set();
    return roster.map((p,index)=>{
      const start=roomCell(p.room),candidates=WALK_CELLS.filter(c=>c.room===start.room);
      const cell=[start,...candidates,...WALK_CELLS].find(c=>!used.has(walkKey(c.x,c.y)));
      if(!cell)return null;
      used.add(walkKey(cell.x,cell.y));
      return {id:p.id,index,cell,x:cell.x,y:cell.y,path:[],moving:false};
    }).filter(Boolean);
  }
  // Direct input requests a single cardinal edge, not a BFS detour.
  function followedActor(actors,direct,id){return direct&&id?actors.find(a=>a.id===id)||null:null;}
  function manualDirection(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||Math.max(Math.abs(x),Math.abs(y))<.18)return null;
    return Math.abs(x)>Math.abs(y)?[Math.sign(x),0]:[0,Math.sign(y)];
  }
  function manualStep(actor,x,y,blocked=()=>false,canCross=()=>true){
    const dir=manualDirection(x,y);
    if(!dir||actor.moving||actor.path.length)return false;
    const next=walkCell(actor.cell.x+dir[0],actor.cell.y+dir[1]);
    if(!next||blocked(next)||!canCross(actor.cell,next))return false;
    actor.path=[next];actor.moving=true;return true;
  }
  function orderWalk(actor,to,blocked,canCross=()=>true){
    const path=walkPath(actor.cell,to,blocked,canCross);
    if(path===null)return false;
    // If the current edge has been entered, finish that edge before turning.
    // Reversing along it is also safe; never jump across a room boundary.
    if(actor.path.length&&(actor.x!==actor.cell.x||actor.y!==actor.cell.y)){
      const edge=actor.path[0],next=blocked?.(edge)||!canCross(actor.cell,edge)?null:walkPath(edge,to,blocked,canCross);
      if(next!==null){actor.path=[edge,...next];actor.moving=true;return true;}
    }
    if(actor.x!==actor.cell.x||actor.y!==actor.cell.y){
      actor.path=[actor.cell,...path];actor.moving=true;return true;
    }
    actor.path=path;actor.x=actor.cell.x;actor.y=actor.cell.y;actor.moving=path.length>0;
    return true;
  }
  // The deck grid became three times finer and the speed stayed in cells: the Crew crawled (owner 24.12.2026).
  const WALK_CELLS_PER_SECOND=3;
  function stepWalk(actor,dt,blocked=()=>false,canCross=()=>true){
    let budget=Math.max(0,Math.min(.25,Number(dt)||0))*WALK_CELLS_PER_SECOND*(rowScale===3?2.2:1);
    while(budget>0&&actor.path.length){
      const next=actor.path[0];
      if(blocked(next)||next!==actor.cell&&!canCross(actor.cell,next)){
        // A new obstacle may appear while Crew is between cells. Retreat
        // along the entered edge at walking speed, never teleport.
        if(next!==actor.cell&&(actor.x!==actor.cell.x||actor.y!==actor.cell.y)&&!blocked(actor.cell)){
          actor.path=[actor.cell];
          continue;
        }
        actor.path=[];break;
      }
      const dx=next.x-actor.x,dy=next.y-actor.y,d=Math.hypot(dx,dy);
      if(d<=budget+1e-9){actor.x=next.x;actor.y=next.y;actor.cell=next;actor.path.shift();budget-=d;}
      else{actor.x+=dx/d*budget;actor.y+=dy/d*budget;budget=0;}
    }
    actor.moving=actor.path.length>0;
    return actor;
  }


  // Real models, located on perimeter cells so the central door lanes stay open.
  // Owner 17.12: rooms are dressed with Dr Arena's T-36 Calico deck props (mesh/library/deck_props),
  // each room with what it is for; the old story terminal and teal bench were placeholders.
  const DP="first-planet/mesh/library/deck_props/";
  const DECK_PROP_FILES=Object.freeze({
    terminal:"first-planet/mesh/library/story_box/terminal.glb",
    bench:"assets/mesh/twinsun_pack03/bench_teal.glb",
    crate:"first-planet/mesh/library/supply_drop/crate_closed.glb",
    helm:DP+"helm_console.glb",monitor:DP+"monitor_console.glb",radar:DP+"radar.glb",
    bunk:DP+"bunk_bed.glb",shelf:DP+"shelf_storage.glb",
    turret:DP+"turret_post.glb",rack:DP+"weapon_rack.glb",
    reactor:DP+"reactor_crystal.glb",barrel:DP+"barrel_water.glb",
    pump:DP+"water_filter.glb",shields:DP+"radar.glb",
    table:DP+"mess_table.glb",workbench:DP+"workbench.glb",scrap:DP+"scrap_pile.glb",
    steel:DP+"crate_steel.glb",rusted:DP+"crate_rusted.glb"
  });
  // What a finished build looks like, on the deck and in the hold's side view (one ship, two angles).
  // A hydro bed shows empty, early growth and late growth; harvest still requires full maturity.
  const BUILD_PROP_FILES=Object.freeze({
    hydro_bed:DP+"hydro_bed_1.glb",water_filter:DP+"water_filter.glb",workbench:DP+"workbench.glb",
    bunk:DP+"bunk_bed.glb",rack:DP+"shelf_storage.glb",turret_post:DP+"turret_post.glb"
  });
  function buildPropFile(site,growSeconds=30){
    if(site?.type!=="hydro_bed")return BUILD_PROP_FILES[site?.type]||null;
    const c=site.crop;if(!c||!c.watered)return DP+"hydro_bed_1.glb";
    return DP+(c.elapsed>=growSeconds*2/3?"hydro_bed_3.glb":"hydro_bed_2.glb");
  }
  // Only physical appearance changes: the canonical item keeps its resource
  // type, id, quantity, cell/carrier and the same accounting rules.
  const CARGO_VISUALS=Object.freeze({
    crate:Object.freeze({file:DECK_PROP_FILES.crate,label:"Груз"}),
    ration:Object.freeze({file:null,label:"Паёк"}),
    jar:Object.freeze({file:null,label:"Банки"}),
    tools:Object.freeze({file:null,label:"Инструменты"}),
    airpump:Object.freeze({file:null,label:"Газовый насос"}),
    water:Object.freeze({file:DECK_PROP_FILES.barrel,label:"Вода"}),
    ore:Object.freeze({file:"assets/mesh/twinsun_pack01/twinsun_pack01/assembled/crystal_rock_violet.glb",label:"Руда"}),
    scrap:Object.freeze({file:"assets/mesh/warp_props/ship_debris_01.glb",label:"Лом"})
  });
  function cargoVisual(item){
    return item.type==="food"?(item.id==="food-1"?"ration":"jar"):item.type;
  }
  // Owner 17.12: «все объекты — это непосредственно что-то в самой игре». A fixed deck prop is a ship system
  // (ship-damage-core part id): it wears, breaks and is repaired, on the deck and in the hold, as one object.
  // Furniture with no game role (bunk, shelf, rack, scrap) is gone; bunks and racks are player builds.
  const DECK_PROPS=Object.freeze([
    ["bridge",3,1,"helm","helm"],["bridge",7,1,"monitor","radar"],
    ["turret",9,5,"turret","gun"],
    ["power",1,11,"reactor","engine"],["power",1,14,"barrel","life"],
    ["cargo",1,17,"steel",null],["cargo",9,18,"rusted",null]
  ].map(([room,x,y,kind,system])=>Object.freeze({room,x,y,kind,system,file:DECK_PROP_FILES[kind]})));
  const refinedProps=Object.freeze(DECK_PROPS.map(p=>Object.freeze({...p,y:p.y*3})));
  let fittedProps=refinedProps;
  // Two existing authored GLBs, repurposed as working system housings.
  // Never invalidate an owner's construction/cargo save when adding systems.
  function configureSystemProps(occupied=[],siteCells=[]){
    if(rowScale!==3)return DECK_PROPS;
    const result=[...refinedProps],taken=new Set(occupied.map(c=>walkKey(c.x,c.y))),built=new Set(siteCells.map(c=>walkKey(c.x,c.y)));
    for(const [room,x,y,system] of [["medbay",1,14,"pump"],["workshop",10,32,"shields"]]){
      const blocked=c=>result.some(p=>p.x===c.x&&p.y===c.y);
      const candidates=WALK_CELLS.filter(c=>c.room===room&&!c.door&&!taken.has(walkKey(c.x,c.y))&&!blocked(c))
        .sort((a,b)=>Math.abs(a.x-x)+Math.abs(a.y-y)-Math.abs(b.x-x)-Math.abs(b.y-y));
      const c=candidates.find(c=>{
        const impassable=p=>blocked(p)||built.has(walkKey(p.x,p.y));
        const neighbours=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>walkCell(c.x+dx,c.y+dy)).filter(p=>p&&!impassable(p));
        return neighbours.length>0&&neighbours.every(p=>walkPath(neighbours[0],p,n=>impassable(n)||n===c));
      });
      if(c)result.push(Object.freeze({room,x:c.x,y:c.y,kind:system,system,file:DECK_PROP_FILES[system]}));
    }
    // IDEA-157: the mess table and the toilet of the Crew, at the same places along the hull as in the hold.
    for(const [room,x,y,kind] of [["medbay",3,24,"table"],["power",0,40,"wc"]]){
      const blocked=c=>result.some(p=>p.x===c.x&&p.y===c.y);
      const impassable=p=>blocked(p)||built.has(walkKey(p.x,p.y));
      const c=WALK_CELLS.filter(c=>c.room===room&&!c.door&&!taken.has(walkKey(c.x,c.y))&&!impassable(c))
        .sort((a,b)=>Math.abs(a.x-x)+Math.abs(a.y-y)-Math.abs(b.x-x)-Math.abs(b.y-y)).find(c=>{
          const sides=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>walkCell(c.x+dx,c.y+dy)).filter(p=>p&&!impassable(p));
          return sides.length>0&&!sides.some(p=>p.door)&&sides.every(p=>walkPath(sides[0],p,n=>impassable(n)||n===c));
        });
      if(c)result.push(Object.freeze({room,x:c.x,y:c.y,kind,system:null,life:true,file:DECK_PROP_FILES[kind]||null}));
    }
    fittedProps=Object.freeze(result);return fittedProps;
  }
  function deckProps(){return rowScale===1?DECK_PROPS:fittedProps;}
  function propBlocked(cell){return deckProps().some(p=>p.x===cell.x&&p.y===cell.y);}
  function livingCameraSpan(width,height,deckWidth,deckDepth){
    const aspect=Math.max(.1,width/Math.max(1,height));
    // Keep the usable interior in frame, not the full extent of wings.
    return Math.max(deckDepth*.58,deckWidth*.53/aspect);
  }
  function crewScreenScale(heightPx){return Math.max(1,30/Math.max(1,heightPx));}

  // Fit the actual occupied grid to the central hull's horizontal section.
  // sample(z) returns the unobstructed section's lateral bounds at deckY.
  // Wing/drone bounding boxes are deliberately not used as interior space.
  const DECK_FINISH=Object.freeze({floor:0x18242b,door:0x303a3d,wall:0x26343b,trim:0x8b3437});
  function deckCellFits(fit,cell,sample,margin=0){
    const {minX,maxX,minZ,maxZ}=deckCellBounds(fit,cell);
    for(let i=0;i<=8;i++){
      const section=sample(minZ+(maxZ-minZ)*i/8);
      if(!section||minX-margin<section.minX||maxX+margin>section.maxX)return false;
    }
    return true;
  }
  const deckRowExtents=new Map();
  for(const c of BASE_WALK_CELLS)
    deckRowExtents.set(c.y,Math.max(deckRowExtents.get(c.y)||0,Math.abs(c.x-5)+.62));
  function fitDeckSection(bounds,sample){
    const midX=(bounds.minX+bounds.maxX)/2,depth=bounds.maxZ-bounds.minZ;
    let best=null;
    for(const fraction of [.80,.74,.68,.62,.56,.50]){
      const cellZ=depth*fraction/17;
      for(const shift of [.05,.02,0,-.03]){
        const originZ=(bounds.minZ+bounds.maxZ)/2+depth*shift;
        let cellX=Infinity,valid=true;
        for(const [row,extent] of deckRowExtents){
          // Include the complete cell and the outer wall margin; sample the
          // whole longitudinal edge, not merely the room's centre.
          for(let k=0;k<=4;k++){
            const z=originZ+(row-9-.58+1.16*k/4)*cellZ;
            const section=sample(z);
            if(!section||section.minX>=midX||section.maxX<=midX){valid=false;break;}
            cellX=Math.min(cellX,Math.min(midX-section.minX,section.maxX-midX)/extent);
          }
          if(!valid)break;
        }
        if(!valid||!(cellX>0))continue;
        cellX*=.90;
        const area=cellX*cellZ;
        const candidate={cellX,cellZ,originX:midX,originZ,area};
        if((!best||area>best.area)&&BASE_WALK_CELLS.every(c=>deckCellFits(candidate,c,sample)))best=candidate;
      }
    }
    return best;
  }
  // Narrow or offset fuselages may have no continuous section around the
  // bounding-box midpoint. Find a rectangle using the overlap across rows.
  function compactDeckFits(bounds,sample){
    const steps=64,step=(bounds.maxZ-bounds.minZ)/steps;
    const sections=Array.from({length:steps+1},(_,i)=>sample(bounds.minZ+i*step));
    const candidates=[];
    for(let start=0;start<steps;start++){
      let minX=-Infinity,maxX=Infinity;
      for(let end=start;end<=steps;end++){
        const section=sections[end];
        if(!section)break;
        minX=Math.max(minX,section.minX);maxX=Math.min(maxX,section.maxX);
        if(maxX<=minX)break;
        if(end===start)continue;
        const cellX=(maxX-minX)*.9/WALK_W,cellZ=(end-start)*step*.9/18;
        candidates.push({cellX,cellZ,originX:(minX+maxX)/2,
          originZ:bounds.minZ+(start+end)*step/2-cellZ*.5,area:cellX*cellZ});
      }
    }
    return candidates.sort((a,b)=>b.area-a.area);
  }
  // A section ray runs along X at one height and one Z, so only triangles that
  // cross that height near that Z can be hit. Hand exactly those to three.js:
  // its own intersection keeps the measured section identical, without testing
  // the whole hull (up to hundreds of thousands of triangles) for every ray.
  function hullSectionIndex(T,parts,box){
    const plain=[],others=[],SLACK=.01,BINS=96,step=Math.max(1e-6,(box.max.z-box.min.z)/BINS),v=new T.Vector3();
    for(const part of parts)part.traverse(o=>{
      const g=o.geometry,p=g?.attributes?.position,range=g?.drawRange;
      if(!p)return;
      const simple=o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!Array.isArray(o.material)
        &&!g.morphAttributes?.position&&range.start===0&&range.count===Infinity;
      if(!simple){others.push(o);return;}
      const y=new Float64Array(p.count),z=new Float64Array(p.count);
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);y[i]=v.y;z[i]=v.z;}
      if(!g.boundingSphere)g.computeBoundingSphere();
      plain.push({o,g,p,y,z,count:Math.floor((g.index?g.index.count:p.count)/3)*3});
    });
    const levels=new Map();
    const binOf=z=>Math.max(0,Math.min(BINS-1,Math.floor((z-box.min.z)/step)));
    function level(height){
      const bins=Array.from({length:BINS},()=>others.slice());
      for(const {o,g,p,y,z,count} of plain){
        const lists=new Map(),index=g.index;
        for(let i=0;i<count;i+=3){
          const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
          if(Math.min(y[a],y[b],y[c])>height+SLACK||Math.max(y[a],y[b],y[c])<height-SLACK)continue;
          const last=binOf(Math.max(z[a],z[b],z[c])+SLACK);
          for(let k=binOf(Math.min(z[a],z[b],z[c])-SLACK);k<=last;k++){
            if(!lists.has(k))lists.set(k,[]);
            lists.get(k).push(a,b,c);
          }
        }
        for(const [k,list] of lists){
          const geometry=new T.BufferGeometry();
          geometry.setAttribute("position",p);geometry.setIndex(list);
          geometry.boundingSphere=g.boundingSphere;geometry.boundingBox=g.boundingBox;
          const slice=new T.Mesh(geometry,o.material);
          slice.matrixWorld=o.matrixWorld;slice.layers.mask=o.layers.mask;
          bins[k].push(slice);
        }
      }
      return bins;
    }
    return (height,z)=>{
      if(!levels.has(height))levels.set(height,level(height));
      return levels.get(height)[binOf(z)];
    };
  }
  function fitHullDeck(T,hull,shipId){
    const hullPivot=new T.Group();hullPivot.add(hull);
    let bounds=new T.Box3().setFromObject(hullPivot),size=bounds.getSize(new T.Vector3());
    if(size.y>size.x&&size.y>size.z)hull.rotation.x=Math.PI/2;
    hullPivot.updateMatrixWorld(true);bounds=new T.Box3().setFromObject(hullPivot);size=bounds.getSize(new T.Vector3());
    if(size.x>size.z)hullPivot.rotation.y=shipId==="calico-evac"?-Math.PI/2:Math.PI/2;
    hullPivot.updateMatrixWorld(true);bounds=new T.Box3().setFromObject(hullPivot);size=bounds.getSize(new T.Vector3());
    if(!(size.x>0&&size.z>0))throw Error("Некорректные размеры корпуса");
    const factor=22/size.z,center=bounds.getCenter(new T.Vector3());
    // Center the measured world-space bounds without losing their rotation.
    const shell=new T.Group();shell.add(hullPivot);
    shell.scale.setScalar(factor);shell.position.set(-center.x*factor,-center.y*factor,-center.z*factor);
    shell.updateMatrixWorld(true);
    // Calico GLB separates its fuselage, wing arms, landing skids and drones.
    // Only the actual fuselage may define rooms. Other ships retain their
    // own meshes as the section source rather than substituting a box.
    const bodyParts=["hull_mid","hull_fwd","hull_rear"].map(n=>hull.getObjectByName(n)).filter(Boolean);
    const sectionParts=bodyParts.length===3?bodyParts:[hull];
    const bodyBox=new T.Box3();
    for(const part of sectionParts)bodyBox.union(new T.Box3().setFromObject(part));
    const bodySize=bodyBox.getSize(new T.Vector3());
    const bounds2={minX:bodyBox.min.x,maxX:bodyBox.max.x,minZ:bodyBox.min.z,maxZ:bodyBox.max.z};
    hull.traverse(o=>{if(o.isMesh&&o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.side=T.DoubleSide;});
    const sectionRay=new T.Raycaster(),direction=new T.Vector3(1,0,0);
    const samples=new Map();
    let nearRay=null;
    function sectionAt(y,z){
      const k=y.toFixed(6)+":"+z.toFixed(6);
      if(samples.has(k))return samples.get(k);
      sectionRay.set(new T.Vector3(bodyBox.min.x-1,y,z),direction);
      nearRay??=hullSectionIndex(T,sectionParts,bodyBox);
      const hits=sectionRay.intersectObjects(nearRay(y,z),false);
      const section=hits.length>=2?{minX:hits[0].point.x,maxX:hits[hits.length-1].point.x}:null;
      samples.set(k,section);return section;
    }
    let fit=null,deckY=0;
    function consider(height,findFit){
      const y=bodyBox.min.y+bodySize.y*height;
      const candidate=findFit(z=>sectionAt(y,z));
      if(candidate&&(!fit||candidate.area>fit.area)){fit=candidate;deckY=y;}
    }
    for(const height of [.36,.43,.50])consider(height,sample=>fitDeckSection(bounds2,sample));
    if(!fit)for(const height of [.36,.43,.50,.29,.57,.22,.64]){
      consider(height,sample=>compactDeckFits(bounds2,sample).find(candidate=>
        (!fit||candidate.area>fit.area)&&BASE_WALK_CELLS.every(c=>deckCellFits(candidate,c,sample))));
    }
    if(fit&&shipId==="calico-evac")fit=refineDeckFit(fit);
    return {shell,bodyBox,fit,deckY,sectionAt};
  }
  function deckCellBounds(fit,c){
    const x=fit.originX+(c.x-5)*fit.cellX,z=fit.originZ+(c.y-9*(fit.rowScale||1))*fit.cellZ;
    return {minX:x-fit.cellX*.5,maxX:x+fit.cellX*.5,minZ:z-fit.cellZ*.5,maxZ:z+fit.cellZ*.5};
  }
  // World-aligned UVs keep plate seams continuous across adjacent cells.
  // Hold floor textures repeat four times in U and once in V.
  function deckPlateUV(vertices,fit){
    const uv=[];
    for(let i=0;i<vertices.length;i+=3)uv.push((vertices[i]-fit.originX)/(4*fit.cellX),(vertices[i+2]-fit.originZ)/fit.cellZ);
    return uv;
  }
  function deckMaterialBrightness(hex){
    return (.2126*((hex>>16)&255)+.7152*((hex>>8)&255)+.0722*(hex&255))/255;
  }
  // Small controls remain addressable on a phone or analog cursor without
  // overlapping a neighbour's target. Direct geometry hits retain priority.
  // Continuous dead-zone remap: small stick deflections remain precise
  // even at low frame rates; full throw retains original speed.
  function pressureArrow(flow,open,dx,dy,orientation){
    const visible=open===true&&Number.isFinite(flow)&&Math.abs(flow)>.005;
    const sign=visible?Math.sign(flow)*Math.sign(orientation):0;
    return {visible:visible&&sign!==0,x:dy?sign*Math.PI/2:0,z:dx?-sign*Math.PI/2:0,sign};
  }
  function cursorAxis(raw){
    const n=Number(raw)||0, magnitude=Math.min(1,Math.abs(n));
    return magnitude<=.18?0:magnitude===1?Math.sign(n):Math.sign(n)*(magnitude-.18)/.82;
  }
  function pickPressureControl(controls,x,y,occlusion=Infinity){
    if(!Number.isFinite(x)||!Number.isFinite(y))return null;
    const visible=controls.filter(c=>c.visible&&Number.isFinite(c.x)&&Number.isFinite(c.y));
    const direct=visible.filter(c=>Number.isFinite(c.hit)&&c.hit<occlusion).sort((a,b)=>a.hit-b.hit);
    if(direct.length)return direct[0];
    // Never reach through another Crew or cargo mesh. Only a small projected
    // centre fallback is allowed when there is no foreground selection.
    if(Number.isFinite(occlusion)||visible.some(c=>Number.isFinite(c.hit)))return null;
    let best=null,bestDistance=Infinity;
    for(const c of visible){
      const spacing=visible.reduce((m,n)=>n===c?m:Math.min(m,Math.hypot(c.x-n.x,c.y-n.y)),Infinity);
      const radius=Math.min(12,spacing*.45);
      const d=Math.hypot(x-c.x,y-c.y);
      if(radius>0&&d<=radius&&d<bestDistance){best=c;bestDistance=d;}
    }
    return best;
  }
  function propScreenScale(height){return Math.max(1,22/Math.max(1,height));}
  root.BCMCalicoDeckCore = Object.freeze({
    DECK_FINISH,ROOM_DRESSING,HOLD_SECTIONS,holdDressing,holdPlan,roomDressing,roomTileUV,fitDeckSection,fitHullDeck,deckCellBounds,deckPlateUV,deckMaterialBrightness,propScreenScale,pickPressureControl,cursorAxis,pressureArrow,
    HOLD_SIDES,holdY,holdSideOf,onHoldSide,SYSTEM_SIDE,get DECK_PROPS(){return deckProps();},DECK_PROP_FILES,BUILD_PROP_FILES,buildPropFile,CARGO_VISUALS,cargoVisual,propBlocked,livingCameraSpan,crewScreenScale,
    WALK_W,get WALK_H(){return WALK_H*rowScale;},WALK_ROOMS,get WALK_DOORS(){return WALK_DOORS.map(([x,y])=>[x,deckRow(y)]);},get rowScale(){return rowScale;},deckRow,legacyRow,legacyCell,refineDeckFit,migratePhysicalDeck,configureSystemProps,get WALK_CELLS(){return WALK_CELLS;},sectionRoomCells,configureDeckSection,walkCell,roomCell,compartment,compartmentDamage,holdReturnCell,hatchIndex,passageOpen,walkPath,createWalkCrew,followedActor,manualDirection,manualStep,orderWalk,stepWalk,
    SIZE, CELLS, MODULES, createState, normalizeState, place, assignCrew, rotate, viewPosition, readiness, prepare
  });
})(typeof window !== "undefined" ? window : globalThis);
