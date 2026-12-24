/* Physical construction orders; all resource transfers use the cargo controller. */
(function(root){
  "use strict";
  const D=root.BCMCalicoDeckCore,C=root.BCMCalicoDeckItems,B=root.BCMShipDeckBuilds;
  const same=(a,b)=>!!a&&!!b&&a.x===b.x&&a.y===b.y;
  const adjacent=(a,b)=>!!a&&!!b&&Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;
  function createGrid(actors){return {cells:D.WALK_CELLS,sites:[],crew:actors,isBlocked:C.fixedBlocked};}
  // Use the same real compartment state and survival rules as ship posts.
  // Do not make a second atmosphere or consume inputs while work is unsafe.
  function atmosphereSafe(damage,cell){
    const core=root.BCMCalicoVoyageCore;
    if(!damage||!core)return true;
    const index=D.compartment(cell);
    const room=Object.keys(core.DECK_COMPARTMENTS).find(k=>core.DECK_COMPARTMENTS[k]===["nose","hold","stern"][index]);
    return !!room&&core.habitableRoom(core.compartmentConditions(room,damage));
  }
  function createConstruction(grid,items,transport,onChange=()=>{},options={}){
    const damage=()=>options.damage?.();
    const safeSite=s=>s.cells.every(c=>atmosphereSafe(damage(),D.walkCell(c.x,c.y)));
    // Normalized carbon units per second of actual crop growth; a standard
    // atmosphere starts with enough CO2 for one crop, then ventilation / crew
    // respiration provide more. No claim of full CHNOPS chemistry yet.
    const CARBON_RATE=.00002;
    const NITROGEN_RATE=CARBON_RATE/6;
    const cropRoom=s=>D.compartment(D.walkCell(s.cell.x,s.cell.y));
    const cropPower=()=>Math.max(0,Math.min(1,damage()?.electricalPower?.()??1));
    const storedFood=(item,site)=>item.carriedBy===null&&!site.cells.some(c=>same(c,item.cell))&&D.walkCell(item.cell.x,item.cell.y)?.room==="cargo";
    const waterReserved=(a,item)=>grid.crew.some(b=>b!==a&&(transport.task(b)?.item===item||jobs.get(b.id)?.waterId===item.id));
    function safeWork(a,s,j){
      if(damage()?.crewSurvival?.(a.id)?.incapacitated){j.reason="crew-incapacitated";return false;}
      if(!safeSite(s)||!atmosphereSafe(damage(),a.cell)){j.reason="unsafe-atmosphere";return false;}
      return true;
    }
    const jobs=new Map(),feeding=new WeakSet();
    const blocked=c=>C.fixedBlocked(c)||B.isOccupied(grid,c);
    const canCross=(a,b)=>transport.canCross?.(a,b)!==false;
    const walkPath=(a,b,stop)=>D.walkPath(a,b,stop,canCross);
    const orderWalk=(a,b,stop)=>D.orderWalk(a,b,stop,canCross);
    const floor=(type)=>items.filter(i=>i.type===type&&i.carriedBy===null);
    const atSite=(i,s)=>same(i.cell,s.cell);
    const workCells=s=>grid.cells.filter(c=>!blocked(c)&&!c.door&&!s.cells.some(p=>same(p,c))&&s.cells.some(p=>adjacent(p,c)));
    function sorted(a,cells){return cells.map(c=>({c,n:walkPath(a.cell,c,blocked)?.length??Infinity})).filter(x=>Number.isFinite(x.n)).sort((p,q)=>p.n-q.n||p.c.y-q.c.y||p.c.x-q.c.x).map(x=>x.c);}
    function approach(a,s){if(workCells(s).some(c=>same(c,a.cell)))return true;for(const c of sorted(a,workCells(s)))if(orderWalk(a,c,blocked))break;return false;}
    function inFootprint(s,cell){return s.cells.some(c=>same(c,cell));}
    // A crop or product appears on the anchor cell. In a narrow room that cell can have no free side of
    // its own, so take it across whichever side of the same bed or bench the crew can stand at.
    function takeOutput(a,s,item){
      if(transport.orderPickup(a,item))return true;
      if(item.carriedBy!==null||!inFootprint(s,item.cell))return false;
      if(!approach(a,s))return a.moving;
      const side=s.cells.find(c=>adjacent(c,a.cell)&&canCross(a.cell,c));
      if(!side)return false;
      item.cell={x:side.x,y:side.y};
      return transport.orderPickup(a,item);
    }
    function occupants(s){return grid.crew.filter(a=>inFootprint(s,a.cell));}
    // A blueprint must not solidify around a crew member. Idle crew who
    // have wandered onto the footprint walk to a free nearby cell; active
    // orders are never silently reassigned; idle carriers keep their cargo
    // in hand while walking off the footprint.
    function clearFootprint(s,worker){
      for(const a of occupants(s)){
        if(a===worker||a.moving||transport.task(a)||jobs.has(a.id))continue;
        const reserved=c=>grid.sites.some(site=>inFootprint(site,c));
        const busy=c=>grid.crew.some(b=>b!==a&&(same(b.cell,c)||b.path.some(p=>same(p,c))));
        const room=D.walkCell(a.cell.x,a.cell.y)?.room;
        const candidates=grid.cells.filter(c=>c.room&&!c.door&&!blocked(c)&&!reserved(c)&&!busy(c)&&!items.some(i=>i.carriedBy===null&&same(i.cell,c)));
        // Reserve whole escape routes. A waiting crew retries once the
        // current evacuee clears the shared exit.
        const escapeBlocked=c=>blocked(c)||busy(c);
        // Do not park in the only exit available to another occupant.
        const leavesExit=target=>occupants(s).filter(b=>b!==a&&b!==worker&&!b.moving).every(b=>{
          const stops=c=>blocked(c)||same(c,target)||grid.crew.some(other=>other!==a&&other!==b&&!inFootprint(s,other.cell)&&same(other.cell,c));
          return candidates.some(c=>!same(c,target)&&walkPath(b.cell,c,stops)!==null);
        });
        const routes=candidates.map(c=>({c,path:walkPath(a.cell,c,escapeBlocked)}))
          .filter(r=>r.path!==null&&leavesExit(r.c)).sort((p,q)=>Number(p.c.room!==room)-Number(q.c.room!==room)||p.path.length-q.path.length||p.c.y-q.c.y||p.c.x-q.c.x);
        for(const {c} of routes)if(orderWalk(a,c,escapeBlocked))break;
      }
      return occupants(s);
    }
    function waitReason(s){return [...jobs.values()].find(j=>j.site===s)?.reason??null;}
    function diagnostics(s){
      const worker=grid.crew.find(a=>jobs.get(a.id)?.site===s);
      return {reason:waitReason(s),delivered:floor("scrap").filter(i=>atSite(i,s)).reduce((n,i)=>n+i.quantity,0),
        occupants:occupants(s).map(a=>({id:a.id,cell:{x:a.cell.x,y:a.cell.y},moving:a.moving,carrying:a.carrying?.id??null})),
        worker:worker?{id:worker.id,cell:{x:worker.cell.x,y:worker.cell.y},phase:jobs.get(worker.id).phase}:null};
    }
    function start(a,s,kind){
      const resuming=kind==="crop"&&a?.carrying&&(a.carrying.id.startsWith(s.id+":food:")||
        (a.carrying.type==="water"&&s.crop&&!s.crop.watered));
      if(!grid.crew.includes(a)||(a.carrying&&!resuming)||a.moving||transport.task(a)||jobs.has(a.id)||!grid.sites.includes(s)||[...jobs.values()].some(j=>j.site===s))return false;
      // A cancelled or restored crop order can leave its harvested crate
      // on deck. Finish that physical delivery before planting another crop.
      const pending=kind==="crop"&&items.find(i=>i.type==="food"&&i.id.startsWith(s.id+":food:")&&
        !storedFood(i,s));
      // An interrupted hauling order may leave the completed product on
      // another deck cell. Recover that physical stack before consuming
      // more ore or running another condenser cycle.
      const product=kind==="manufacture"&&items.find(i=>i.id.startsWith(s.id+":product:")&&i.carriedBy===null&&
        (inFootprint(s,i.cell)||D.walkCell(i.cell.x,i.cell.y)?.room!=="cargo")&&
        !grid.crew.some(b=>b!==a&&transport.task(b)?.item===i));
      jobs.set(a.id,{site:s,kind,phase:"queued",harvestId:pending?pending.id:null,waterId:null,productId:product?.id??null,work:0});return true;
    }
    function place(a,type,cell){
      if(!grid.crew.includes(a)||a.carrying||a.moving||transport.task(a)||jobs.has(a.id))return null;
      const site=B.placeBlueprint(grid,items,type,cell);if(!site)return null;
      if(!start(a,site,"build")){grid.sites.pop();return null;}
      onChange();return site;
    }
    function activate(a,s){
      if(!s)return false;
      // The player's order replaces a Crew who took this work on their own, unless that Crew already holds the goods.
      const helper=grid.crew.find(b=>b!==a&&helpers.has(b.id)&&jobs.get(b.id)?.site===s);
      if(helper&&!helper.carrying&&grid.crew.includes(a)&&free(a))cancel(helper);
      if(s.status!=="built")return start(a,s,"build");
      return s.type==="hydro_bed"?start(a,s,"crop"):B.CATALOG[s.type]?.recipe?start(a,s,"manufacture"):false;
    }
    function cancel(a){if(!jobs.delete(a.id))return false;transport.cancel(a);return true;}
    function source(a,type,site){
      // Never steal material delivered to any blueprint or claimed by another worker.
      return floor(type).filter(i=>!grid.sites.some(s=>s.status!=="built"&&atSite(i,s))&&!grid.crew.some(b=>b!==a&&transport.task(b)?.item===i)&&
        (type!=="water"||!waterReserved(a,i)))
        .sort((p,q)=>Math.abs(p.cell.x-a.cell.x)+Math.abs(p.cell.y-a.cell.y)-Math.abs(q.cell.x-a.cell.x)-Math.abs(q.cell.y-a.cell.y)).find(i=>transport.orderPickup(a,i));
    }
    // Owner 19.12 (H4): cooking. One stored food unit in the hold becomes one ration in the larder the
    // crew eats from. The food is spent only when the meal is finished; the host owns the larder.
    const COOK_SECONDS=12;
    const cookSpots=(a,item)=>{
      const at=D.walkCell(item.cell.x,item.cell.y);
      return sorted(a,at&&!blocked(at)?[at]:grid.cells.filter(c=>!c.door&&!blocked(c)&&adjacent(c,item.cell)&&canCross(c,at)));
    };
    const cookable=(a,item)=>items.includes(item)&&item.carriedBy===null&&D.walkCell(item.cell.x,item.cell.y)?.room==="cargo"&&
      !grid.crew.some(b=>b!==a&&(transport.task(b)?.item===item||jobs.get(b.id)?.item===item||jobs.get(b.id)?.harvestId===item.id));
    function cook(a,j,dt){
      j.reason=null;
      if(a.carrying||!options.meals?.wanted()||!cookable(a,j.item)){jobs.delete(a.id);return;}
      const spots=cookSpots(a,j.item);
      if(!spots.some(c=>same(c,a.cell))){
        j.phase="approach-food";j.work=0;
        if(!spots.some(c=>orderWalk(a,c,blocked)))jobs.delete(a.id);
        return;
      }
      if(damage()?.crewSurvival?.(a.id)?.incapacitated||!atmosphereSafe(damage(),a.cell)){jobs.delete(a.id);return;}
      j.phase="cook";j.work=Math.min(COOK_SECONDS,j.work+dt);
      if(j.work<COOK_SECONDS)return;
      if(j.item.quantity>1)j.item.quantity--;else items.splice(items.indexOf(j.item),1);
      jobs.delete(a.id);onChange();options.meals.add(a);
    }
    function tick(a,dt){
      const j=jobs.get(a.id);if(!j||a.moving||transport.task(a))return;
      if(j.kind==="cook"){cook(a,j,dt);return;}
      const s=j.site,def=B.CATALOG[s.type];j.reason=null;
      if(j.kind==="build"){
        const delivered=floor("scrap").filter(i=>atSite(i,s)).reduce((n,i)=>n+i.quantity,0);
        if(a.carrying){
          j.phase="deliver-scrap";
          if(!transport.orderSupply(a,D.walkCell(s.cell.x,s.cell.y))){
            j.phase="wait-supply";
            const occupied=clearFootprint(s,a);
            j.reason=occupied.length?"clearance":"supply-cell";
          }
          return;
        }
        if(delivered<def.scrap){j.phase="fetch-scrap";if(!source(a,"scrap",s))j.reason="missing-scrap";return;}
        j.phase="build";if(!approach(a,s)||!safeWork(a,s,j))return;
        const occupied=clearFootprint(s,a);
        // Do not solidify across a previously issued walking route. Let that
        // order finish, then clear the now-idle occupant as usual.
        const approaching=grid.crew.some(b=>b!==a&&b.moving&&b.path.some(c=>inFootprint(s,c)));
        if((occupied.length||approaching)&&s.progress+dt>=def.seconds){j.phase="clear-site";j.reason="clearance";return;}
        if(B.workOn(a,s,dt)){if(s.status==="built"){jobs.delete(a.id);onChange();}}return;
      }
      if(j.kind==="manufacture"||j.kind==="study"){
        const recipe=def.recipe;
        if(j.productId){
          const item=items.find(i=>i.id===j.productId);
          if(!item||item.carriedBy===null&&!inFootprint(s,item.cell)&&D.walkCell(item.cell.x,item.cell.y)?.room==="cargo"){jobs.delete(a.id);onChange();return;}
          if(a.carrying===item){j.phase="deliver-product";if(!transport.orderDelivery(a,D.roomCell("cargo")))j.reason="supply-cell";return;}
          j.phase="fetch-product";
          if(item.carriedBy!==null||grid.crew.some(b=>b!==a&&transport.task(b)?.item===item)){j.reason="product-claimed";return;}
          if(!takeOutput(a,s,item))j.reason="supply-cell";return;
        }
        if(!recipe.input){
          j.phase="approach-filter";
          if(!approach(a,s)||!safeWork(a,s,j))return;
          const Dmg=damage(),room=cropRoom(s),power=cropPower();
          if(power<=0){j.reason="missing-power";return;}
          if(!Dmg?.waterVapor||Dmg.waterVapor(room)+1e-10<recipe.quantity){j.reason="missing-vapor";return;}
          j.phase="manufacture";j.work=Math.min(recipe.seconds,j.work+dt*power);
          if(j.work>=recipe.seconds){
            const output=B.manufacture(a,s,null,units=>Dmg.condenseWater(room,units));
            if(output){j.productId=output.id;onChange();Dmg.save?.();transport.orderPickup(a,output);}
            else j.reason="supply-cell";
          }
          return;
        }
        if(a.carrying?.type===recipe.input){
          j.phase="deliver-input";
          for(const c of sorted(a,workCells(s)))if(transport.orderCell(a,c))return;
          j.reason="supply-cell";return;
        }
        const input=floor(recipe.input).find(i=>workCells(s).some(c=>same(i.cell,c))&&!grid.crew.some(b=>b!==a&&transport.task(b)?.item===i));
        if(!input){j.phase="fetch-input";j.work=0;if(!source(a,recipe.input,s))j.reason="missing-ore";return;}
        if(!same(a.cell,input.cell)){j.phase="approach-workbench";orderWalk(a,D.walkCell(input.cell.x,input.cell.y),blocked);return;}
        if(!safeWork(a,s,j))return;
        if(j.kind==="study"){
          j.phase="study";j.work=Math.min(B.STUDY.seconds,j.work+dt);
          if(j.work>=B.STUDY.seconds&&B.study(a,s,input)){jobs.delete(a.id);onChange();}
          return;
        }
        const seconds=B.cycleSeconds(s);
        j.phase="manufacture";j.work=Math.min(seconds,j.work+dt);
        if(j.work>=seconds){const output=B.manufacture(a,s,input);if(output){j.productId=output.id;onChange();transport.orderPickup(a,output);}else j.reason="supply-cell";}
        return;
      }
      // A single ordered crop cycle: plant, haul water, grow, harvest, haul food.
      if(j.harvestId){
        const food=items.find(i=>i.id===j.harvestId);
        if(!food){jobs.delete(a.id);return;}
        if(a.carrying===food){
          j.phase="deliver-food";
          const racks=grid.sites.filter(r=>r.status==="built"&&r.type==="rack"&&D.walkCell(r.cell.x,r.cell.y)?.room==="cargo");
          racks.sort((p,q)=>Math.abs(p.cell.x-a.cell.x)+Math.abs(p.cell.y-a.cell.y)-Math.abs(q.cell.x-a.cell.x)-Math.abs(q.cell.y-a.cell.y));
          if(racks.some(r=>transport.orderRack(a,r.cell)))return;
          if(!transport.orderDelivery(a,D.roomCell("cargo")))j.reason="supply-cell";
          return;
        }
        if(storedFood(food,s)){jobs.delete(a.id);onChange();return;}
        j.phase="fetch-food";
        if(food.carriedBy!==null||grid.crew.some(b=>b!==a&&transport.task(b)?.item===food)){j.reason="product-claimed";return;}
        if(!takeOutput(a,s,food))j.reason="supply-cell";
        return;
      }
      if(!s.crop){j.phase="plant";if(approach(a,s)&&safeWork(a,s,j)&&B.plant(s,"greens"))onChange();return;}
      if(!s.crop.watered){
        j.phase="water";
        if(a.carrying?.type==="water"){
          const water=a.carrying;
          for(const cell of sorted(a,workCells(s)))if(transport.orderCell(a,cell)){j.waterId=water.id;return;}
          j.reason="supply-cell";return;
        }
        const delivered=floor("water").find(i=>!waterReserved(a,i)&&workCells(s).some(c=>same(c,i.cell)));
        if(delivered){
          const target=D.walkCell(delivered.cell.x,delivered.cell.y);
          if(!same(a.cell,target)){orderWalk(a,target,blocked);return;}
          if(!safeWork(a,s,j))return;
          if(B.water(s,delivered)){j.waterId=null;onChange();return;}
        }
        if(!source(a,"water",s))j.reason=floor("water").length?"supply-cell":"missing-water";return;
      }
      j.phase="grow";if(!safeSite(s)){j.reason="unsafe-atmosphere";return;}
      if(s.crop.elapsed<def.growSeconds){if(cropPower()===0)j.reason="missing-power";else if(damage()?.nitrogenReserve?.(cropRoom(s))===0)j.reason="missing-nitrogen";else if(!feeding.has(s.crop)&&damage()?.photosynthesize&&damage().gasAt(cropRoom(s),.5)?.inventory.CO2<=1e-12)j.reason="missing-co2";return;}
      j.phase="harvest";if(!approach(a,s)||!safeWork(a,s,j))return;
      const food=B.harvest(s);if(food){j.harvestId=food.id;onChange();transport.orderPickup(a,food);}
      else j.reason="supply-cell";
    }
    // Owner 19.12 (H4): the rest of the crew takes work on its own. A blueprint, hydroponic bed or machine nobody works on for
    // ASSIST_AFTER seconds goes to the nearest idle Crew, who walks back to where they stood afterwards.
    const ASSIST_AFTER=8,abandoned=new Map(),helpers=new Map();
    const free=a=>!a.moving&&!a.carrying&&!transport.task(a)&&!jobs.has(a.id);
    // Scrap a site can count on: on its anchor, free on the deck, or already claimed or carried by its own builder.
    function scrapFor(s){
      return items.filter(i=>{
        if(i.type!=="scrap")return false;
        const holder=grid.crew.find(b=>b.carrying===i||transport.task(b)?.item===i);
        if(holder){const j=jobs.get(holder.id);return j?.kind==="build"&&j.site===s;}
        return i.carriedBy===null&&(atSite(i,s)||!grid.sites.some(o=>o.status!=="built"&&atSite(i,o)));
      }).reduce((n,i)=>n+i.quantity,0);
    }
    const total=type=>items.reduce((n,i)=>i.type===type?n+i.quantity:n,0);
    const looseHarvest=s=>items.some(i=>i.type==="food"&&i.id.startsWith(s.id+":food:")&&i.carriedBy===null&&!storedFood(i,s));
    const looseProduct=s=>items.some(i=>i.id.startsWith(s.id+":product:")&&i.carriedBy===null&&
      (inFootprint(s,i.cell)||D.walkCell(i.cell.x,i.cell.y)?.room!=="cargo")&&!grid.crew.some(b=>transport.task(b)?.item===i));
    // The condenser runs while the ship has less water than food and the room holds enough vapor;
    // ore is spent at the bench only when a blueprint is short of scrap. With nothing left to build,
    // the ore is studied there instead (it is not spent) and the bench refines faster afterwards.
    function machineWork(s,recipe){
      if(looseProduct(s))return "manufacture";
      if(!recipe.input)return total("water")<total("food")&&cropPower()>0&&
        (damage()?.waterVapor?.(cropRoom(s))??0)+1e-10>=recipe.quantity?"manufacture":null;
      if(!floor(recipe.input).some(i=>!grid.crew.some(b=>transport.task(b)?.item===i)))return null;
      const unbuilt=grid.sites.filter(o=>o.status!=="built");
      if(unbuilt.some(o=>scrapFor(o)<B.CATALOG[o.type].scrap))return "manufacture";
      return !unbuilt.length&&(s.study||0)<B.STUDY.levels?"study":null;
    }
    // What an idle Crew may do here now, or null. A bed is sown only while the ship has less food
    // than water and a spare unit stays for drinking; nobody stands beside a growing crop.
    function openWork(s){
      if(s.status!=="built")return scrapFor(s)>=B.CATALOG[s.type].scrap?"build":null;
      const recipe=B.CATALOG[s.type].recipe;if(recipe)return machineWork(s,recipe);
      if(s.type!=="hydro_bed")return null;
      if(looseHarvest(s))return "crop";
      if(!s.crop)return total("water")>=2&&total("food")<total("water")?"crop":null;
      if(!s.crop.watered)return total("water")>=1?"crop":null;
      return s.crop.elapsed>=B.CATALOG[s.type].growSeconds?"crop":null;
    }
    function assist(elapsed,eligible=()=>true){
      if(!Number.isFinite(elapsed)||elapsed<=0)return null;
      for(const [id,home] of helpers){
        const a=grid.crew.find(b=>b.id===id);
        if(!a||!eligible(a)){helpers.delete(id);continue;}
        const job=jobs.get(id);
        if(job?.kind==="crop"&&!a.moving&&!a.carrying&&!transport.task(a)&&(job.phase==="grow"||job.reason==="missing-water"))cancel(a);
        if((job?.kind==="manufacture"||job?.kind==="study")&&!a.moving&&!a.carrying&&!transport.task(a)&&["missing-ore","missing-vapor","missing-power"].includes(job.reason))cancel(a);
        if(!free(a))continue;
        helpers.delete(id);
        if(!same(a.cell,home)&&!grid.crew.some(b=>b!==a&&same(b.cell,home)))orderWalk(a,D.walkCell(home.x,home.y),blocked);
      }
      const waiting=grid.sites.filter(s=>![...jobs.values()].some(j=>j.site===s)&&openWork(s));
      for(const id of abandoned.keys())if(!waiting.some(s=>s.id===id))abandoned.delete(id);
      for(const s of waiting){
        const idle=(abandoned.get(s.id)||0)+Math.min(1,elapsed);abandoned.set(s.id,idle);
        if(idle<ASSIST_AFTER||!safeSite(s))continue;
        const near=grid.crew.filter(a=>free(a)&&eligible(a)&&!damage()?.crewSurvival?.(a.id)?.incapacitated&&atmosphereSafe(damage(),a.cell))
          .map(a=>({a,n:Math.min(...workCells(s).map(c=>walkPath(a.cell,c,blocked)?.length??Infinity))}))
          .filter(r=>Number.isFinite(r.n)).sort((p,q)=>p.n-q.n)[0];
        if(!near){abandoned.set(s.id,ASSIST_AFTER-1);continue;} // retry in a second, not every frame
        const home={x:near.a.cell.x,y:near.a.cell.y};
        const kind=openWork(s);
        if(start(near.a,s,kind)){helpers.set(near.a.id,home);abandoned.delete(s.id);return {actor:near.a,site:s,kind};}
      }
      return assistCook(elapsed,eligible);
    }
    // One cook at a time, after the same wait, while the larder is short and the hold has food.
    let unfed=0;
    function assistCook(elapsed,eligible){
      const stored=()=>floor("food").filter(i=>cookable(null,i));
      if(!options.meals?.wanted()||[...jobs.values()].some(j=>j.kind==="cook")||!stored().length){unfed=0;return null;}
      unfed+=Math.min(1,elapsed);if(unfed<ASSIST_AFTER)return null;
      unfed=ASSIST_AFTER-1; // retry in a second, not every frame
      let best=null;
      for(const a of grid.crew){
        if(!free(a)||!eligible(a)||damage()?.crewSurvival?.(a.id)?.incapacitated||!atmosphereSafe(damage(),a.cell))continue;
        for(const item of stored()){
          const spot=cookSpots(a,item).find(c=>atmosphereSafe(damage(),c)&&!grid.crew.some(b=>b!==a&&same(b.cell,c)));
          const n=spot?walkPath(a.cell,spot,blocked)?.length??Infinity:Infinity;
          if(Number.isFinite(n)&&(!best||n<best.n))best={a,item,n};
        }
      }
      if(!best)return null;
      unfed=0;helpers.set(best.a.id,{x:best.a.cell.x,y:best.a.cell.y});
      jobs.set(best.a.id,{site:null,kind:"cook",item:best.item,phase:"queued",work:0});
      return {actor:best.a,site:null,kind:"cook"};
    }
    // A watchkeeper (pilot, navigator) left away from the console walks back to it after the same wait.
    // Returns the cell once, when the walk begins. With station.roomy the whole room is the post: Crew inside it
    // stay where they are, and one who left goes to the station or, if its sides are taken, to a free cell there.
    const offWatch=new Map();
    function keepWatch(elapsed,a,station,eligible=true){
      const beside=c=>c.room===station.room&&adjacent(c,station);
      const seat=station.roomy?c=>c.room===station.room&&!c.door:beside;
      if(!Number.isFinite(elapsed)||elapsed<=0)return null;
      if(!eligible||!grid.crew.includes(a)||!free(a)||seat(a.cell)||damage()?.crewSurvival?.(a.id)?.incapacitated){offWatch.delete(a.id);return null;}
      const away=(offWatch.get(a.id)||0)+Math.min(1,elapsed);offWatch.set(a.id,away);
      if(away<ASSIST_AFTER)return null;
      const seats=sorted(a,grid.cells.filter(c=>seat(c)&&!blocked(c)&&atmosphereSafe(damage(),c)&&
        !items.some(i=>i.carriedBy===null&&same(i.cell,c))&&
        !grid.crew.some(b=>b!==a&&(same(b.cell,c)||b.path?.some(p=>same(p,c))))));
      const target=seats.find(beside)??seats[0];
      if(!target||!orderWalk(a,target,blocked)){offWatch.set(a.id,ASSIST_AFTER-1);return null;} // retry in a second
      offWatch.delete(a.id);return target;
    }
    let saveClock=0;
    function advance(dt){
      let changed=false;
      for(const s of grid.sites){
        if(!s.crop?.watered||!safeSite(s))continue;
        const remaining=B.CATALOG[s.type].growSeconds-s.crop.elapsed;
        const Dmg=damage();
        const supply=Dmg?.nitrogenReserve?.(cropRoom(s))??Infinity;
        const potential=Math.min(remaining,dt*cropPower(),supply/NITROGEN_RATE);
        if(potential<=0||s.crop.elapsed+potential===s.crop.elapsed)continue;
        if(Dmg?.photosynthesize){
          const room=cropRoom(s),need=potential*CARBON_RATE;
          const reserve=Dmg.feedFromDuct?.(room,need)||0;
          if(reserve>0)feeding.add(s.crop);else feeding.delete(s.crop);
          const carbon=reserve+Dmg.photosynthesize(room,Math.max(0,need-reserve));
          const elapsed=s.crop.elapsed;
          if(carbon>0&&B.grow(s,Math.min(potential,carbon/CARBON_RATE),carbon)){
            const bound=Dmg.fixNitrogen?.(room,(s.crop.elapsed-elapsed)*NITROGEN_RATE);
            if(bound>0)s.crop.nitrogen=(s.crop.nitrogen||0)+bound;
            Dmg.evaporateWater?.(cropRoom(s),(s.crop.elapsed-elapsed)/B.CATALOG[s.type].growSeconds);changed=true;
          }
        }else if(B.grow(s,potential))changed=true;
      }
      if(changed){saveClock+=dt;if(saveClock>=1){saveClock=0;onChange();damage()?.save?.();}}
    }
    // Render rate is not the simulation rate. Consume up to one second of
    // active elapsed time in <=100 ms steps; never catch up a suspended tab
    // for an unbounded interval or teleport through a door.
    let simulated=0;
    function advanceFrame(elapsed){
      if(!Number.isFinite(elapsed)||elapsed<=0)return [];
      const budget=Math.min(1,elapsed),steps=Math.ceil(budget/.1),dt=budget/steps,changed=new Set();
      for(let i=0;i<steps;i++){
        for(const a of grid.crew){if(transport.tick(a,dt))changed.add(a);tick(a,dt);}
        advance(dt);simulated+=dt;
      }
      return [...changed];
    }
    return Object.freeze({grid,place,activate,cancel,tick,advance,advanceFrame,assist,keepWatch,clock:()=>simulated,fromDuct:s=>feeding.has(s.crop),diagnostics,waitReason,siteJob:s=>[...jobs.values()].find(j=>j.site===s)||null,job:a=>jobs.get(a.id)||null});
  }
  // One render view per item id. Keep at most one reusable retired view
  // (e.g. the spent scrap crate becomes the harvested food crate).
  // The adapter owns shared asset resources; destroy only private resources.
  function createItemViews(adapter){
    const active=new Map(),pool=[];
    let created=0,reused=0,retired=0,destroyed=0;
    function destroy(view){adapter.destroy(view);destroyed++;}
    function sync(items){
      const wanted=new Map(items.map(item=>[item.id,item]));
      if(wanted.size!==items.length)throw Error("Duplicate physical cargo view id");
      for(const [id,entry] of active)if(!wanted.has(id)){
        active.delete(id);adapter.detach(entry.view);retired++;
        if(pool.length<1)pool.push(entry.view);else destroy(entry.view);
      }
      for(const [id,item] of wanted){
        const old=active.get(id);
        if(old){if(old.item!==item){adapter.attach(old.view,item);old.item=item;}continue;}
        let view;
        if(pool.length){view=pool.pop();reused++;}else{view=adapter.create(item);created++;}
        adapter.attach(view,item);active.set(id,{item,view});
      }
    }
    function clear(){for(const {view} of active.values()){adapter.detach(view);destroy(view);}active.clear();for(const view of pool)destroy(view);pool.length=0;}
    return Object.freeze({sync,clear,stats:()=>({created,reused,retired,destroyed,live:active.size,pooled:pool.length})});
  }
  root.BCMCalicoDeckBuildsLive=Object.freeze({createGrid,createConstruction,createItemViews});
})(typeof window!=="undefined"?window:globalThis);
