/* Physical cargo orders on the shared Calico walk grid. Rendering is a consumer. */
(function(root){
  "use strict";
  const I=root.BCMShipDeckItems,D=root.BCMCalicoDeckCore;
  const same=(a,b)=>!!a&&!!b&&a.x===b.x&&a.y===b.y;
  const fixedProps=D.DECK_PROPS.filter(p=>p.room!=="cargo");
  const fixedBlocked=c=>fixedProps.some(p=>same(p,c));
  const initial=[
    ["crate-1","crate",1,3,16],["crate-2","crate",1,7,17],
    ["scrap-1","scrap",3,3,17],["water-1","water",6,7,16],["food-1","food",6,4,16]
  ];
  function initialItems(stock={}){
    const items=initial.map(([id,type,quantity,x,y])=>I.createItem({id,type,quantity:Math.max(1,Number.isSafeInteger(stock[type])?stock[type]:quantity),cell:{x,y}}));
    if(Number.isSafeInteger(stock.ore)&&stock.ore>0)items.push(I.createItem({id:"ore-1",type:"ore",quantity:stock.ore,cell:{x:6,y:17}}));
    return items;
  }
  function createTransport(actors,items,onChange=()=>{}){
    I.stockFromItems(items);
    const tasks=new Map();
    // The same canonical objects are referenced by hands and inventory.
    for(const a of actors)a.carrying=null;
    for(const item of items){
      if(item.carriedBy===null)continue;
      const a=actors.find(a=>a.id===item.carriedBy);
      if(!a||a.carrying)throw new Error("Invalid saved cargo carrier: "+item.carriedBy);
      a.carrying=item;
    }
    function groundAt(cell,except){return items.some(i=>i!==except&&i.carriedBy===null&&same(i.cell,cell));}
    function canDrop(cell,item){
      const c=cell&&D.walkCell(cell.x,cell.y);
      return !!c&&!c.door&&!fixedBlocked(c)&&!groundAt(c,item)&&
        !actors.some(a=>a.id!==item?.carriedBy&&(same(a.cell,c)||a.moving&&same(a.path[0],c)))&&
        ![...tasks].some(([id,t])=>id!==item?.carriedBy&&t.kind==="drop"&&same(t.target,c));
    }
    function orderPickup(a,item){
      if(!actors.includes(a)||!items.includes(item)||a.carrying||item.carriedBy!==null)return false;
      const target=D.walkCell(item.cell.x,item.cell.y);
      if(!target||!D.orderWalk(a,target,fixedBlocked))return false;
      tasks.set(a.id,{kind:"pickup",item,target});return true;
    }
    function orderCell(a,cell){
      if(!actors.includes(a)||!cell||a.carrying&&!canDrop(cell,a.carrying)||!D.orderWalk(a,cell,fixedBlocked))return false;
      if(a.carrying)tasks.set(a.id,{kind:"drop",item:a.carrying,target:cell});else tasks.delete(a.id);
      return true;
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
      if(selectable&&(!actor?.carrying||crewDirect)){
        selected[slot]=crewHit.id;return {kind:"select",actor:crewHit};
      }
      if(actor&&cell&&orderCell(actor,cell))return {kind:"walk",actor,target:cell};
      return null;
    }
    function cancel(a){
      if(!actors.includes(a))return false;
      tasks.delete(a.id);
      // Finish the current edge rather than teleporting back mid-step.
      if(a.moving&&a.path.length)a.path.splice(1);
      return true;
    }
    function tick(a,dt){
      D.stepWalk(a,dt,fixedBlocked);
      const task=tasks.get(a.id);if(!task||a.moving)return false;
      tasks.delete(a.id);
      if(!same(a.cell,task.target))return false;
      let changed=false;
      if(task.kind==="pickup"&&same(task.item.cell,task.target))changed=I.pickUp(a,task.item);
      if(task.kind==="drop"&&a.carrying===task.item){
        changed=I.drop(a,task.target,canDrop);
        if(!changed&&task.requested)orderDelivery(a,task.requested);
      }
      if(changed)onChange(items);return changed;
    }
    return Object.freeze({items,orderPickup,orderCell,orderDelivery,handlePick,cancel,tick,canDrop,stock:()=>I.stockFromItems(items),task:a=>tasks.get(a.id)||null});
  }
  root.BCMCalicoDeckItems=Object.freeze({initialItems,createTransport,fixedProps,fixedBlocked});
})(typeof window!=="undefined"?window:globalThis);
