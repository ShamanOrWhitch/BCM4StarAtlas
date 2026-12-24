/* Physical cargo orders on the shared Calico walk grid. Rendering is a consumer. */
(function(root){
  "use strict";
  const I=root.BCMShipDeckItems,D=root.BCMCalicoDeckCore;
  const same=(a,b)=>!!a&&!!b&&a.x===b.x&&a.y===b.y;
  let propSource=null,propCache=null;
  const fixedProps=()=>{const source=D.DECK_PROPS;if(source!==propSource){propSource=source;propCache=source.filter(p=>p.room!=="cargo");}return propCache;};
  const fixedBlocked=c=>fixedProps().some(p=>same(p,c));
  const initial=[
    ["crate-1","crate",1,3,17],["crate-2","crate",1,7,18],
    ["scrap-1","scrap",3,3,18],["water-1","water",6,7,17],["food-1","food",6,4,17]
  ];
  function initialItems(stock={}){
    const items=initial.map(([id,type,quantity,x,y])=>I.createItem({id,type,quantity:Math.max(1,Number.isSafeInteger(stock[type])?stock[type]:quantity),cell:D.legacyCell({x,y})}));
    // Split starting food into two physical stacks, never increase stock.
    const food=items.find(i=>i.id==="food-1");
    if(food.quantity>1){const jars=Math.floor(food.quantity/2);food.quantity-=jars;items.push(I.createItem({id:"food-jar-1",type:"food",quantity:jars,cell:D.legacyCell({x:4,y:17})}));}
    if(Number.isSafeInteger(stock.ore)&&stock.ore>0)items.push(I.createItem({id:"ore-1",type:"ore",quantity:stock.ore,cell:D.legacyCell({x:6,y:17})}));
    return items;
  }
  // BUG-087 (owner 24.12.2026: "toolbox … вообще никак не соприкасается с реальностью"): the ship's one toolbox is a real
  // thing that is carried. What is in it is the TOOLKITS count of the damage core, never a second counter.
  // The portable gas pump is the second such thing; its tank, height and mode live in the damage core (gasPump).
  function ensureToolbox(items,taken=[]){return ensureOne(ensureOne(items,taken,"tools","toolbox-1"),taken,"airpump","airpump-1");}
  function ensureOne(items,taken,type,id){
    if(items.some(i=>i.type===type))return items;
    const free=c=>c&&c.room==="cargo"&&!c.door&&!fixedBlocked(c)&&!items.some(i=>same(i.cell,c))&&!taken.some(t=>same(t,c));
    const cell=[[5,18],[4,18],[6,18],[5,17],[3,17],[7,17]].map(([x,y])=>D.legacyCell({x,y})).map(c=>c&&D.walkCell(c.x,c.y)).find(free)||D.WALK_CELLS.find(free);
    if(cell)items.push(I.createItem({id,type,quantity:1,cell}));
    return items;
  }
  /** Where the pump stands, for the gas model: a compartment, or nowhere while it is carried. */
  function syncGasPump(items,damage){
    const pump=items.find(i=>i.type==="airpump");if(!pump||!damage?.setGasPump)return;
    const room=pump.cell?D.compartment(D.walkCell(pump.cell.x,pump.cell.y)||pump.cell):-1;
    if(damage.gasPump().room!==room)damage.setGasPump({room});
  }
  // Stable one-dimensional side-view projection of the existing 2D deck.
  // Multiple transverse cells share a slice; nearest legal floor cell wins
  // on drop, never a new item or an independent stock counter.
  // A deck cell's place along the side view: its y along the hull (D.holdY), spread a little across the width.
  function holdCellX(cell){
    const c=D.walkCell(cell?.x,cell?.y);if(!c||D.compartment(c)<0)return null;
    // Fit the aft cargo rows within their middle damage compartment.
    if(c.room==="cargo"){
      const firstRow=D.WALK_ROOMS.cargo[1];
      return .12+(D.legacyRow(c.y)-firstRow)*.84+(c.x-5)*.07;
    }
    const x=D.holdY(D.legacyRow(c.y)+.5)+(c.x-5)*.06,room=D.compartment(c);
    const [lo,hi]=[[-6.1,-2.1],[-1.9,1.9],[2.1,6.1]][room];
    return Math.max(lo,Math.min(hi,x));
  }
  function createHoldCargo(actor,items,transport,save=()=>{},side=()=>null){
    const roomAt=x=>x < -2?0:x >= 2?2:1;
    const roomCells=room=>D.WALK_CELLS.filter(c=>c.room&&!c.door&&D.compartment(c)===room&&D.onHoldSide(c,side()));
    const view=()=>items.filter(i=>i.carriedBy===actor.id||i.carriedBy===null&&D.onHoldSide(i.cell,side())).map(i=>({
      id:i.id,type:i.type,quantity:i.quantity,cell:i.cell&&{...i.cell},carried:i.carriedBy===actor.id,x:i.cell?holdCellX(i.cell):null
    }));
    const near=(x,room=roomAt(x))=>roomCells(room).sort((a,b)=>Math.abs(holdCellX(a)-x)-Math.abs(holdCellX(b)-x)||a.y-b.y||a.x-b.x);
    const pickupCandidates=x=>view().filter(i=>!i.carried&&roomAt(i.x)===roomAt(x)&&Math.abs(i.x-x)<=.65)
      .sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x)||a.id.localeCompare(b.id));
    const pickupTarget=(x,preferredId)=>{
      const choices=pickupCandidates(x);
      return choices.find(i=>i.id===preferredId)||choices[0];
    };
    function interact(x,requestedId=null){
      if(!Number.isFinite(x))return null;
      const room=roomAt(x);
      if(actor.carrying){
        const item=actor.carrying,c=near(x,room).find(c=>Math.abs(holdCellX(c)-x)<=.65&&transport.canDrop(c,item));
        if(!c)return null;
        const old=actor.cell;actor.cell=c;
        if(!I.drop(actor,c,transport.canDrop)){actor.cell=old;return null;}
        actor.x=c.x;actor.y=c.y;save();return {kind:"drop",id:item.id,cell:{...c}};
      }
      const choice=requestedId?pickupCandidates(x).find(i=>i.id===requestedId):pickupTarget(x);
      const item=choice&&items.find(i=>i.id===choice.id);
      if(!item)return null;
      const c=D.walkCell(item.cell.x,item.cell.y),old=actor.cell;actor.cell=c;
      if(!I.pickUp(actor,item)){actor.cell=old;return null;}
      actor.x=c.x;actor.y=c.y;save();return {kind:"pickup",id:item.id};
    }
    return Object.freeze({view,interact,pickupCandidates,pickupTarget,entryX:()=>holdCellX(actor.cell),returnCell:(x,blocked)=>near(x).find(c=>!blocked(c))||null});
  }
  function createTransport(actors,items,onChange=()=>{},options={}){
    const blocked=c=>fixedBlocked(c)||options.blocked?.(c)===true;
    const canCross=(a,b)=>D.passageOpen(a,b,options.damage?.());
    I.stockFromItems(items);
    const tasks=new Map(),driftProgress=new Map();
    let driftClock=0;
    // The same canonical objects are referenced by hands and inventory.
    for(const a of actors)a.carrying=null;
    for(const item of items){
      if(item.carriedBy===null)continue;
      const a=actors.find(a=>a.id===item.carriedBy);
      if(!a||a.carrying)throw new Error("Invalid saved cargo carrier: "+item.carriedBy);
      a.carrying=item;
    }
    function groundAt(cell,except){return items.some(i=>i!==except&&i.carriedBy===null&&same(i.cell,cell));}
    function destinationTaken(cell,actorId){
      return actors.some(a=>a.id!==actorId&&(same(a.cell,cell)||same(a.path.at(-1),cell)));
    }
    function canDrop(cell,item,stackScrap=false){
      const c=cell&&D.walkCell(cell.x,cell.y);
      return !!c&&!c.door&&!blocked(c)&&(!groundAt(c,item)||stackScrap&&item?.type==="scrap"&&items.filter(i=>i!==item&&i.carriedBy===null&&same(i.cell,c)).every(i=>i.type==="scrap"))&&
        !actors.some(a=>a.id!==item?.carriedBy&&(same(a.cell,c)||a.moving&&same(a.path[0],c)))&&
        ![...tasks].some(([id,t])=>id!==item?.carriedBy&&t.kind==="drop"&&same(t.target,c));
    }
    function orderPickup(a,item){
      if(!actors.includes(a)||!items.includes(item)||a.carrying||item.carriedBy!==null)return false;
      const source=D.walkCell(item.cell.x,item.cell.y);
      if(!source)return false;
      const targets=blocked(source)?D.WALK_CELLS.filter(c=>Math.abs(c.x-source.x)+Math.abs(c.y-source.y)===1&&!blocked(c)&&canCross(c,source)): [source];
      targets.sort((p,q)=>(D.walkPath(a.cell,p,blocked,canCross)?.length??Infinity)-(D.walkPath(a.cell,q,blocked,canCross)?.length??Infinity));
      for(const target of targets)if(D.orderWalk(a,target,blocked,canCross)){
        tasks.set(a.id,{kind:"pickup",item,target,source});return true;
      }
      return false;
    }
    function manualStep(a,x,y){
      if(!actors.includes(a)||options.damage?.()?.crewSurvival?.(a.id)?.incapacitated)return false;
      const occupied=c=>blocked(c)||actors.some(other=>other!==a&&(same(other.cell,c)||other.moving&&same(other.path[0],c)));
      // Walking with cargo is not a delivery or drop order.
      if(!D.manualStep(a,x,y,occupied,canCross))return false;
      tasks.delete(a.id);return true;
    }
    function orderCell(a,cell){
      if(!actors.includes(a)||!cell||a.carrying&&!canDrop(cell,a.carrying)||!D.orderWalk(a,cell,blocked,canCross))return false;
      if(a.carrying)tasks.set(a.id,{kind:"drop",item:a.carrying,target:cell});else tasks.delete(a.id);
      return true;
    }
    // Construction deliveries alone may stack scrap at a blueprint anchor.
    function orderSupply(a,cell){
      if(!actors.includes(a)||a.carrying?.type!=="scrap"||!canDrop(cell,a.carrying,true)||!D.orderWalk(a,cell,blocked,canCross))return false;
      tasks.set(a.id,{kind:"drop",item:a.carrying,target:cell,stackScrap:true});return true;
    }
    // UI delivery requests may resolve a busy cell within its own room.
    // Keep orderCell strict for callers that require the exact cell.
    function orderDelivery(a,requested){
      if(!actors.includes(a)||!a.carrying||!requested)return false;
      const cell=D.walkCell(requested.x,requested.y);
      if(!cell||cell.door)return false;
      const candidates=[cell,...D.WALK_CELLS.filter(c=>cell.room&&c.room===cell.room&&!same(c,cell))];
      candidates.sort((p,q)=>Math.abs(p.x-cell.x)+Math.abs(p.y-cell.y)-Math.abs(q.x-cell.x)-Math.abs(q.y-cell.y)||p.y-q.y||p.x-q.x);
      for(const target of candidates){
        if(!canDrop(target,a.carrying)||!orderCell(a,target))continue;
        tasks.get(a.id).requested=cell;
        return true;
      }
      return false;
    }
    function rackFree(cell,item){
      const c=cell&&D.walkCell(cell.x,cell.y);
      return !!c&&options.storage?.(c)===true&&!groundAt(c,item)&&
        ![...tasks].some(([id,t])=>id!==item?.carriedBy&&t.kind==="rack"&&same(t.rack,c));
    }
    // In direct mode both hands and the shelf are already in reach. Don't
    // enqueue a walk or allow a closed hatch to be bypassed by a detour.
    function handRack(a,cell){
      const c=cell&&D.walkCell(cell.x,cell.y);
      if(!actors.includes(a)||a.moving||tasks.has(a.id)||!c||!options.storage?.(c)||
        Math.abs(a.cell.x-c.x)+Math.abs(a.cell.y-c.y)!==1||!canCross(a.cell,c)||
        options.damage?.()?.crewSurvival?.(a.id)?.incapacitated)return false;
      const stored=items.find(item=>item.carriedBy===null&&same(item.cell,c));
      if(stored&&[...tasks.values()].some(t=>t.item===stored))return false;
      const changed=a.carrying?I.storeAdjacent(a,c,rackFree):
        !!stored&&I.pickUp(a,stored,(from,to)=>same(from,a.cell)&&same(to,c));
      if(changed)onChange(items);
      return changed;
    }
    function orderRack(a,cell){
      if(!actors.includes(a)||!a.carrying||!rackFree(cell,a.carrying))return false;
      const c=D.walkCell(cell.x,cell.y),targets=D.WALK_CELLS.filter(p=>!p.door&&!blocked(p)&&canCross(p,c)&&Math.abs(p.x-c.x)+Math.abs(p.y-c.y)===1);
      targets.sort((p,q)=>(D.walkPath(a.cell,p,blocked,canCross)?.length??Infinity)-(D.walkPath(a.cell,q,blocked,canCross)?.length??Infinity));
      for(const target of targets)if(D.orderWalk(a,target,blocked,canCross)){
        tasks.set(a.id,{kind:"rack",item:a.carrying,target,rack:c});return true;
      }
      return false;
    }
    // A hatch is operated from either reachable side, never remotely.
    function orderHatch(a,from,to){return orderValve(a,from,to,"hatch");}
    function orderDuct(a,from,to){return orderValve(a,from,to,"duct");}
    function orderDuctFan(a,from,to){return orderValve(a,from,to,"fan");}
    function orderDuctFilter(a,from,to){return orderValve(a,from,to,"filter");}
    function orderValve(a,from,to,kind){
      if(!actors.includes(a)||a.carrying)return false;
      const index=D.hatchIndex(from,to),damage=options.damage?.();
      const door=damage?.ship?.()?.[kind==="hatch"?"bulkheads":"ducts"]?.[index];
      const setter=kind==="filter"?"setDuctFilter":kind==="fan"?"setDuctFan":kind==="duct"?"setDuct":"setBulkhead";
      if(index<0||!door||typeof damage[setter]!=="function"||
        (kind!=="hatch"&&damage.crewSurvival?.(a.id)?.incapacitated))return false;
      const candidates=[from,to].map(c=>D.walkCell(c.x,c.y)).filter(c=>c&&!blocked(c));
      candidates.sort((p,q)=>(D.walkPath(a.cell,p,blocked,canCross)?.length??Infinity)-(D.walkPath(a.cell,q,blocked,canCross)?.length??Infinity));
      for(const target of candidates)if(D.orderWalk(a,target,blocked,canCross)){
        const command=kind==="filter"?{previous:!!door.filter?.enabled,enabled:!door.filter?.enabled}:kind==="fan"?{previous:door.fan,direction:door.fan===0?1:door.fan===1?-1:0}:{open:!door.open};
        tasks.set(a.id,{kind,index,target,...command,ship:damage.ship()});return true;
      }
      return false;
    }
    function handlePick(selected,slot,{cell,crewHit,crewDirect=false,cellIntent=false,itemHit}={}){
      const actor=actors.find(a=>a.id===selected[slot]);
      const selectable=crewHit&&actors.includes(crewHit)&&selected[1-slot]!==crewHit.id;
      // A floor order wins over an expanded picking frame when carrying.
      // A deliberate direct mesh hit away from the floor target may select
      // another crew member. A blocked delivery never steals selection.
      if(actor?.carrying&&cell&&(!selectable||!crewDirect||cellIntent||crewHit===actor)){
        return orderDelivery(actor,cell)?{kind:"walk",actor,target:tasks.get(actor.id).target}:null;
      }
      if(actor&&!actor.carrying&&itemHit&&orderPickup(actor,itemHit))return {kind:"pickup",actor,item:itemHit};
      // An empty-handed pilot's own silhouette can cover the adjacent
      // bridge tile. A centre hit there is a walk order, not re-selection.
      if(actor&&!actor.carrying&&cell&&cellIntent&&!same(cell,actor.cell)&&
        (crewHit===actor||!crewDirect)&&!destinationTaken(cell,actor.id)&&orderCell(actor,cell))
        return {kind:"walk",actor,target:cell};
      if(selectable&&(!actor?.carrying||crewDirect)){
        selected[slot]=crewHit.id;return {kind:"select",actor:crewHit};
      }
      if(actor&&cell&&!destinationTaken(cell,actor.id)&&orderCell(actor,cell))return {kind:"walk",actor,target:cell};
      return null;
    }
    function cancel(a){
      if(!actors.includes(a))return false;
      tasks.delete(a.id);
      // Finish the current edge rather than teleporting back mid-step.
      if(a.moving&&a.path.length)a.path.splice(1);
      return true;
    }
    const compartment=D.compartment;
    function flowRoutes(damage){
      const doors=damage?.ship?.()?.bulkheads;if(!doors)return [];
      const routes=[];
      for(let i=0;i<2;i++){
        const flow=doors[i]?.flow;
        if(doors[i]?.open!==true||!Number.isFinite(flow)||Math.abs(flow)<=.12)continue;
        const from=flow>0?i:i+1,to=flow>0?i+1:i,edges=[];
        for(const c of D.WALK_CELLS){
          if(compartment(c)!==from||blocked(c))continue;
          for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
            const n=D.walkCell(c.x+dx,c.y+dy);
            if(n&&compartment(n)===to&&!blocked(n))edges.push([c,n]);
          }
        }
        if(edges.length)routes.push({from,to,flow:Math.abs(flow),edges});
      }
      return routes;
    }
    function drift(dt,damage){
      if(!Number.isFinite(dt)||dt<=0)return 0;
      // Bounded active time, fixed steps independent of display refresh.
      driftClock+=Math.min(1,dt);let moved=0;
      while(driftClock>=.1-1e-9){
        driftClock=Math.max(0,driftClock-.1);
        const routes=flowRoutes(damage);
        for(const item of items){
          const source=item.carriedBy===null&&D.walkCell(item.cell.x,item.cell.y);
          if(!source||blocked(source)||options.anchored?.(source,item)){driftProgress.delete(item.id);continue;}
          const choices=[];
          for(const route of routes){
            if(compartment(source)!==route.from)continue;
            const unavailable=c=>blocked(c)||options.anchored?.(c,item)||groundAt(c,item)||actors.some(a=>same(a.cell,c)||a.moving&&same(a.path[0],c))||[...tasks.values()].some(t=>(t.kind==="drop"||t.kind==="rack")&&same(t.target,c));
            for(const [edge,next] of route.edges){
              if(unavailable(next))continue;
              const path=D.walkPath(source,edge,c=>!same(c,source)&&(compartment(c)!==route.from||unavailable(c)));
              if(!path)continue;
              const target=path[0]||next;
              if(!unavailable(target))choices.push({target,score:route.flow/(1+path.length*.45),key:route.from+":"+route.to});
            }
          }
          choices.sort((a,b)=>b.score-a.score||a.target.y-b.target.y||a.target.x-b.target.x);
          const choice=choices[0];
          if(!choice){driftProgress.delete(item.id);continue;}
          const prev=driftProgress.get(item.id),key=choice.key+":"+choice.target.x+","+choice.target.y;
          // Heavier stacks move more slowly; no teleport or invented stock.
          const amount=(prev?.key===key?prev.amount:0)+.1*Math.min(2.5,Math.max(0,choice.score-.12)*1.4)/Math.sqrt(item.quantity);
          if(amount<1){driftProgress.set(item.id,{key,amount});continue;}
          item.cell={x:choice.target.x,y:choice.target.y};driftProgress.delete(item.id);moved++;
        }
        for(const id of driftProgress.keys())if(!items.some(i=>i.id===id))driftProgress.delete(id);
      }
      if(moved)onChange(items);return moved;
    }
    function tick(a,dt){
      D.stepWalk(a,dt,blocked,canCross);
      const task=tasks.get(a.id);if(!task||a.moving)return false;
      tasks.delete(a.id);
      if(!same(a.cell,task.target))return false;
      let changed=false;
      if(task.kind==="filter"){
        const damage=options.damage?.(),filter=damage?.ductFilterStatus?.(task.index);
        if(a.carrying||damage?.ship?.()!==task.ship||!filter||filter.enabled!==task.previous||
          damage.crewSurvival?.(a.id)?.incapacitated)return false;
        if(damage.setDuctFilter(task.index,task.enabled)){
          const removed=task.enabled?0:damage.purgeDuctFilter?.(task.index)||0;
          options.onDuctFilter?.({actor:a,index:task.index,removed,...damage.ductFilterStatus(task.index)});
        }
        return false;
      }
      if(task.kind==="fan"){
        const damage=options.damage?.(),duct=damage?.ship?.()?.ducts?.[task.index];
        if(a.carrying||damage?.ship?.()!==task.ship||!duct||duct.fan!==task.previous||
          damage.crewSurvival?.(a.id)?.incapacitated)return false;
        if(damage.setDuctFan(task.index,task.direction))options.onDuctFan?.({actor:a,index:task.index,direction:task.direction,power:damage.ductFanPower(task.index)});
        return false;
      }
      if(task.kind==="hatch"||task.kind==="duct"){
        const duct=task.kind==="duct",damage=options.damage?.();
        const door=damage?.ship?.()?.[duct?"ducts":"bulkheads"]?.[task.index];
        if(a.carrying||damage?.ship?.()!==task.ship||!door||
          (duct&&damage.crewSurvival?.(a.id)?.incapacitated))return false;
        if(door.open===task.open)return false;
        const pressure=Math.abs((damage.gasAt?.(task.index)?.pressureKPa||0)-(damage.gasAt?.(task.index+1)?.pressureKPa||0));
        const setter=duct?"setDuct":"setBulkhead";
        if(damage[setter]?.(task.index,task.open))(duct?options.onDuct:options.onHatch)?.({actor:a,index:task.index,open:task.open,pressure});
        return false;
      }
      if(task.kind==="pickup"){
        if(same(task.item.cell,task.source))changed=I.pickUp(a,task.item,(from,to)=>same(from,task.target)&&same(to,task.source)&&!blocked(from)&&canCross(from,to));
        else if(task.item.carriedBy===null)orderPickup(a,task.item);
      }
      if(task.kind==="rack"&&a.carrying===task.item)
        changed=I.storeAdjacent(a,task.rack,(cell,item)=>rackFree(cell,item)&&canCross(a.cell,cell));
      if(task.kind==="drop"&&a.carrying===task.item){
        changed=I.drop(a,task.target,(cell,item)=>canDrop(cell,item,task.stackScrap===true));
        if(!changed&&task.requested)orderDelivery(a,task.requested);
      }
      if(changed)onChange(items);return changed;
    }
    return Object.freeze({items,orderPickup,manualStep,orderCell,orderSupply,orderDelivery,orderRack,handRack,orderHatch,orderDuct,orderDuctFan,orderDuctFilter,handlePick,cancel,tick,drift,canDrop,canCross,stock:()=>I.stockFromItems(items),task:a=>tasks.get(a.id)||null});
  }
  root.BCMCalicoDeckItems=Object.freeze({initialItems,ensureToolbox,syncGasPump,createTransport,holdCellX,createHoldCargo,get fixedProps(){return fixedProps();},fixedBlocked});
})(typeof window!=="undefined"?window:globalThis);
