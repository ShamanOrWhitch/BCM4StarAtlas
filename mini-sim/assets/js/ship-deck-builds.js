/* Deck construction and crops. Pure simulation, no rendering or timers.
 * Grid contract: {cells:[{x,y,room?,door?,walkable?,blocked?}], sites:[],
 *   isBlocked?(cell), canTraverse?(from,to), crew?:[] }.
 * Use actual deck cells (e.g. WALK_CELLS), not a rectangular bounding box.
 * sites is the canonical list. Blueprints reserve cells for topology checks;
 * only completed sites obstruct movement. Material deliveries are normal
 * BCMShipDeckItems.drop operations onto the blueprint's anchor cell.
 */
(function(root,factory){
  "use strict";
  const api=factory(()=>root?.BCMShipDeckItems);
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.BCMShipDeckBuilds=api;
})(typeof window!=="undefined"?window:typeof globalThis!=="undefined"?globalThis:null,function(itemsApi){
  "use strict";
  const CATALOG=Object.freeze(Object.fromEntries(Object.entries({
    hydro_bed:{width:2,height:1,scrap:3,seconds:6,growSeconds:30,powered:true},
    water_filter:{width:1,height:1,scrap:4,seconds:8,powered:true,recipe:Object.freeze({input:null,cost:0,output:"water",quantity:1,seconds:18})},
    workbench:{width:2,height:1,scrap:5,seconds:10,powered:true,recipe:Object.freeze({input:"ore",cost:1,output:"scrap",quantity:2,seconds:8})},
    bunk:{width:1,height:2,scrap:3,seconds:6},
    rack:{width:1,height:1,scrap:2,seconds:4},
    turret_post:{width:2,height:2,scrap:8,seconds:16,powered:true}
  }).map(([type,def])=>[type,Object.freeze(def)])));
  // Studying ore at a bench makes that bench refine faster: 8 s, then 7, 6 and 5. The sample is not spent.
  const STUDY=Object.freeze({levels:3,seconds:20,saves:1});
  const canStudy=type=>!!CATALOG[type]?.recipe?.input;
  const cycleSeconds=site=>CATALOG[site.type].recipe.seconds-(site.study||0)*STUDY.saves;
  const bindings=new WeakMap();
  const validCell=c=>!!c&&Number.isSafeInteger(c.x)&&Number.isSafeInteger(c.y)&&c.x>=0&&c.y>=0;
  const key=c=>c.x+","+c.y;
  const copy=c=>({x:c.x,y:c.y});
  const same=(a,b)=>validCell(a)&&validCell(b)&&key(a)===key(b);
  const adjacent=(a,b)=>validCell(a)&&validCell(b)&&Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;
  const directions=[[1,0],[-1,0],[0,1],[0,-1]];
  function api(){const a=itemsApi();if(!a)throw new Error("BCMShipDeckItems must be loaded first");return a;}
  function cellsOf(grid){
    if(!Array.isArray(grid?.cells)||!Array.isArray(grid.sites))throw new TypeError("Expected deck grid cells and sites");
    const cells=new Map();
    for(const c of grid.cells){if(!validCell(c)||cells.has(key(c)))throw new TypeError("Invalid/duplicate deck cell");cells.set(key(c),c);}
    return cells;
  }
  function blocked(grid,c){return c.walkable===false||c.blocked===true||grid.isBlocked?.(c)===true;}
  function edge(grid,a,b){return adjacent(a,b)&&(!grid.canTraverse||grid.canTraverse(a,b)===true);}
  function reserved(grid,ignore){
    const out=new Set();
    for(const site of grid.sites)if(site!==ignore)for(const c of site.cells)out.add(key(c));
    return out;
  }
  function footprint(type,cell){
    const def=CATALOG[type];if(!def||!validCell(cell))return null;
    const cells=[];for(let y=0;y<def.height;y++)for(let x=0;x<def.width;x++)cells.push({x:cell.x+x,y:cell.y+y});return cells;
  }
  function flood(grid,available,start){
    const seen=new Set([key(start)]),queue=[start];
    for(let i=0;i<queue.length;i++)for(const [dx,dy] of directions){
      const a=queue[i],b=available.get((a.x+dx)+","+(a.y+dy));
      if(b&&!seen.has(key(b))&&edge(grid,a,b)){seen.add(key(b));queue.push(b);}
    }
    return seen;
  }
  // All surviving cells in each pre-existing connected component must stay
  // connected. Also retain at least one accessible cell of each room.
  function preservesConnectivity(grid,before,after){
    const remaining=new Set(before.keys());
    while(remaining.size){
      const k=remaining.values().next().value,component=flood(grid,before,before.get(k));
      for(const id of component)remaining.delete(id);
      const survivors=[...component].filter(id=>after.has(id));
      if(!survivors.length)return false;
      const reached=flood(grid,after,after.get(survivors[0]));
      if(survivors.some(id=>!reached.has(id)))return false;
      const rooms=new Set([...component].map(id=>before.get(id).room).filter(Boolean));
      for(const room of rooms)if(!survivors.some(id=>after.get(id).room===room))return false;
    }
    return true;
  }
  function canPlace(grid,items,type,cell,ignore=null){
    const shape=footprint(type,cell);if(!shape)return false;
    const cells=cellsOf(grid),occupied=reserved(grid,ignore),shapeKeys=new Set(shape.map(key));
    const before=new Map([...cells].filter(([id,c])=>!blocked(grid,c)&&!occupied.has(id)));
    for(const pos of shape){const c=before.get(key(pos));if(!c||c.door===true)return false;}
    // Delivery scrap may lie on the anchor, but any other item is a real
    // obstruction. No destruction of existing objects under a building.
    if(items.some(i=>i.carriedBy===null&&validCell(i.cell)&&shapeKeys.has(key(i.cell))&&!(i.type==="scrap"&&same(i.cell,cell))))return false;
    const after=new Map([...before].filter(([id])=>!shapeKeys.has(id)));
    if(!preservesConnectivity(grid,before,after))return false;
    // At least one legal neighbouring work cell must remain after placement.
    return shape.some(p=>directions.some(([dx,dy])=>{const n=after.get((p.x+dx)+","+(p.y+dy));return n&&edge(grid,n,cells.get(key(p)));}));
  }
  // Read-only preview: topology and cost are the exact placement rules,
  // power is a live warning (construction itself is manual).
  function plan(grid,items,type,cell,power=1){
    const def=CATALOG[type],cells=footprint(type,cell);if(!def||!cells)return null;
    const stock=api().stockFromItems(items).scrap||0;
    return {type,cell:copy(cell),cells,valid:canPlace(grid,items,type,cell),cost:def.scrap,stock,
      missing:Math.max(0,def.scrap-stock),requiresPower:!!def.powered,powerWarning:!!def.powered&&power<.95,power};
  }
  function placeBlueprint(grid,items,type,cell){
    api().stockFromItems(items); // validate canonical collection before mutation
    if(!canPlace(grid,items,type,cell))return null;
    const id="build:"+type+":"+key(cell);
    if(grid.sites.some(s=>s.id===id))return null;
    const site={id,type,cell:copy(cell),cells:footprint(type,cell),progress:0,status:"blueprint",crop:null,harvestCount:0};
    bindings.set(site,{grid,items});grid.sites.push(site);return site;
  }
  // Restore only canonical, validated footprints. Inventory and buildings
  // are saved together; never charge a completed blueprint a second time.
  function restoreSites(grid,items,saved){
    api().stockFromItems(items);
    if(!Array.isArray(saved)||grid.sites.length)throw new TypeError("Invalid saved construction sites");
    const staged={...grid,sites:[]};
    for(const raw of saved){
      const def=Object.hasOwn(CATALOG,raw?.type)&&CATALOG[raw.type];
      if(!def||!validCell(raw.cell)||raw.id!=="build:"+raw.type+":"+key(raw.cell)||!canPlace(staged,[],raw.type,raw.cell)||
        !["blueprint","building","built"].includes(raw.status)||!Number.isFinite(raw.progress)||raw.progress<0||raw.progress>def.seconds||
        (raw.status==="built")!==(raw.progress===def.seconds)||!Number.isSafeInteger(raw.harvestCount)||raw.harvestCount<0||
        raw.study!==undefined&&(!canStudy(raw.type)||raw.status!=="built"||!Number.isSafeInteger(raw.study)||raw.study<1||raw.study>STUDY.levels))throw new TypeError("Invalid saved blueprint");
      const crop=raw.crop;
      if(crop!==null&&(raw.type!=="hydro_bed"||raw.status!=="built"||typeof crop?.seed!=="string"||!crop.seed.trim()||typeof crop.watered!=="boolean"||!Number.isFinite(crop.elapsed)||crop.elapsed<0||crop.elapsed>def.growSeconds||!crop.watered&&crop.elapsed!==0||(crop.nitrogen!==undefined&&(!Number.isFinite(crop.nitrogen)||crop.nitrogen<0))||(crop.carbon!==undefined&&(!Number.isFinite(crop.carbon)||crop.carbon<0))))throw new TypeError("Invalid saved crop");
      staged.sites.push({id:raw.id,type:raw.type,cell:copy(raw.cell),cells:footprint(raw.type,raw.cell),progress:raw.progress,status:raw.status,crop:crop&&{...crop},harvestCount:raw.harvestCount,...(raw.study?{study:raw.study}:{})});
    }
    for(const site of staged.sites){grid.sites.push(site);bindings.set(site,{grid,items});}
    return grid.sites;
  }
  function isOccupied(grid,cell){return grid.sites.some(s=>s.status==="built"&&s.cells.some(c=>same(c,cell)));}
  function deliveries(items,site,type){return items.filter(i=>i.type===type&&i.carriedBy===null&&same(i.cell,site.cell));}
  function enough(stacks,quantity){let left=quantity;for(const i of stacks){left-=Math.min(left,i.quantity);if(left===0)return true;}return false;}
  function consume(items,stacks,quantity){
    if(!enough(stacks,quantity))return false;
    for(const item of stacks){if(!quantity)break;const n=Math.min(quantity,item.quantity);quantity-=n;if(n===item.quantity)items.splice(items.indexOf(item),1);else item.quantity-=n;}
    return true;
  }
  function live(site){const b=bindings.get(site);return b&&b.grid.sites.includes(site)?b:null;}
  function workOn(crew,site,dt){
    const b=live(site);if(!b||site.status==="built"||!Number.isFinite(dt)||dt<=0||!crew||crew.moving===true||!validCell(crew.cell))return false;
    const {grid,items}=b,def=CATALOG[site.type],cells=cellsOf(grid),at=cells.get(key(crew.cell));
    if(!at||blocked(grid,at)||isOccupied(grid,at)||site.cells.some(c=>same(c,at))||!site.cells.some(c=>edge(grid,at,cells.get(key(c)))))return false;
    api().stockFromItems(items);
    const scrap=deliveries(items,site,"scrap");
    if(!enough(scrap,def.scrap)||!canPlace(grid,items,site.type,site.cell,site))return false;
    const next=Math.min(def.seconds,site.progress+dt);
    if(next>=def.seconds){
      if(grid.crew?.some(c=>site.cells.some(p=>same(p,c.cell))))return false;
      // Excess scrap must be carried away rather than buried under the build.
      // It remains a physical stack on the anchor, available for adjacent pickup.
      if(!consume(items,scrap,def.scrap))return false;
      site.status="built";
    }else site.status="building";
    site.progress=next;return true;
  }
  function plant(site,seed){
    if(!live(site)||site.type!=="hydro_bed"||site.status!=="built"||site.crop!==null||typeof seed!=="string"||!seed.trim())return false;
    site.crop={seed,elapsed:0,watered:false};return true;
  }
  // A water unit delivered to the plot or an adjacent legal work cell
  // irrigates one crop cycle. Water carried by a crew member is not spent.
  function water(site,item){
    const b=live(site);if(!b||site.type!=="hydro_bed"||site.status!=="built"||!site.crop||site.crop.watered||!b.items.includes(item))return false;
    api().stockFromItems(b.items);
    if(item.type!=="water"||item.carriedBy!==null)return false;
    const cells=cellsOf(b.grid),at=cells.get(key(item.cell));
    if(!at||blocked(b.grid,at))return false;
    const onPlot=site.cells.some(c=>same(c,at));
    if(!onPlot&&(isOccupied(b.grid,at)||!site.cells.some(c=>edge(b.grid,at,cells.get(key(c))))))return false;
    if(!consume(b.items,[item],1))return false;
    site.crop.watered=true;return true;
  }
  function grow(site,dt,carbon=0){
    if(!live(site)||site.type!=="hydro_bed"||site.status!=="built"||!site.crop?.watered||!Number.isFinite(dt)||dt<=0)return false;
    const next=Math.min(CATALOG.hydro_bed.growSeconds,site.crop.elapsed+dt);
    if(next===site.crop.elapsed||!Number.isFinite(carbon)||carbon<0)return false;site.crop.elapsed=next;
    if(carbon>0)site.crop.carbon=(site.crop.carbon||0)+carbon;return true;
  }
  function harvest(site){
    const b=live(site);if(!b||site.type!=="hydro_bed"||site.status!=="built"||!site.crop?.watered||site.crop.elapsed<CATALOG.hydro_bed.growSeconds)return null;
    api().stockFromItems(b.items);
    let n=site.harvestCount+1,id=site.id+":food:"+n;
    while(b.items.some(i=>i.id===id)){n++;id=site.id+":food:"+n;}
    const food=api().createItem({id,type:"food",quantity:1,cell:site.cell});
    if(site.crop.nitrogen>0)food.nitrogen=site.crop.nitrogen;
    if(site.crop.carbon>0)food.carbon=site.crop.carbon;
    b.items.push(food);site.harvestCount=n;site.crop=null;return food;
  }
  // Workbench refines a physical ore stack, never a detached stock counter.
  // Input is spent only when an adjacent worker completes the cycle.
  function manufacture(crew,site,item,recoverWater){
    const b=live(site),recipe=CATALOG[site?.type]?.recipe;
    if(!b||!recipe||site.status!=="built"||!crew||crew.moving||crew.carrying)return null;
    // The condenser recovers humidity from the closed ship atmosphere.
    // It is a staffed, timed cycle; ore refining still needs physical input.
    if(recipe.input&&(!b.items.includes(item)||item.type!==recipe.input||item.carriedBy!==null||
      item.quantity<recipe.cost||!same(crew.cell,item.cell)))return null;
    const at=cellsOf(b.grid).get(key(crew.cell));
    if(!at||blocked(b.grid,at)||isOccupied(b.grid,at)||!site.cells.some(c=>adjacent(c,at)))return null;
    if(b.items.some(i=>i.carriedBy===null&&same(i.cell,site.cell)))return null;
    api().stockFromItems(b.items);
    let n=site.harvestCount+1,id=site.id+":product:"+n;
    while(b.items.some(i=>i.id===id)){n++;id=site.id+":product:"+n;}
    const output=api().createItem({id,type:recipe.output,quantity:recipe.quantity,cell:site.cell});
    if(recipe.input&&!consume(b.items,[item],recipe.cost))return null;
    if(!recipe.input&&recoverWater?.(recipe.quantity)!==true)return null;
    b.items.push(output);site.harvestCount=n;return output;
  }
  // One finished study by a worker standing on the ore sample beside the bench.
  function study(crew,site,item){
    const b=live(site);
    if(!b||!canStudy(site.type)||site.status!=="built"||(site.study||0)>=STUDY.levels||!crew||crew.moving||crew.carrying)return false;
    if(!b.items.includes(item)||item.type!==CATALOG[site.type].recipe.input||item.carriedBy!==null||!same(crew.cell,item.cell)||
      !site.cells.some(c=>adjacent(c,crew.cell)))return false;
    site.study=(site.study||0)+1;return true;
  }
  return Object.freeze({STUDY,canStudy,cycleSeconds,study,CATALOG,canPlace,plan,placeBlueprint,restoreSites,isOccupied,workOn,plant,water,grow,harvest,manufacture});
});
