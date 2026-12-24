/* Physical deck inventory. No DOM, timers, network or renderer.
 * One canonical item per id, one carried stack per crew member.
 * Cell coordinates are integers in the host deck grid; host owns walkability,
 * doors and pathfinding. The renderer derives hand/floor placement from
 * carriedBy and cell, never from a second inventory counter.
 */
(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.BCMShipDeckItems=api;
})(typeof window!=="undefined"?window:null,function(){
  "use strict";
  const TYPES=Object.freeze(["crate","scrap","ore","food","water","tools","airpump"]);
  const validId=id=>typeof id==="string"&&id.trim().length>0;
  const validCell=c=>!!c&&Number.isSafeInteger(c.x)&&Number.isSafeInteger(c.y)&&c.x>=0&&c.y>=0;
  const copyCell=c=>({x:c.x,y:c.y});
  const sameCell=(a,b)=>validCell(a)&&validCell(b)&&a.x===b.x&&a.y===b.y;
  const validQuantity=q=>Number.isSafeInteger(q)&&q>0;
  function validItem(item){
    return !!item&&validId(item.id)&&TYPES.includes(item.type)&&validQuantity(item.quantity)&&
      (item.carriedBy===null?validCell(item.cell):validId(item.carriedBy)&&item.cell===null);
  }
  function createItem({id,type,quantity=1,cell}={}){
    const item={id,type,quantity,cell:validCell(cell)?copyCell(cell):null,carriedBy:null};
    if(!validItem(item))throw new TypeError("Invalid deck item");
    return item;
  }
  function validCrew(crew){
    return !!crew&&validId(crew.id)&&validCell(crew.cell);
  }
  // Caller may permit a neighbouring pickup cell, e.g. a crate that blocks
  // its own tile. It must supply the actual door/occupancy predicate; without
  // it the conservative default is same-cell interaction only.
  function pickUp(crew,item,canReach){
    if(!validCrew(crew)||!validItem(item)||item.carriedBy!==null||crew.carrying!=null||crew.moving===true)return false;
    const from=crew.cell,to=item.cell;
    const adjacent=Math.abs(from.x-to.x)+Math.abs(from.y-to.y)===1;
    if(!sameCell(from,to)&&!(adjacent&&typeof canReach==="function"&&canReach(from,to)))return false;
    item.cell=null;
    item.carriedBy=crew.id;
    crew.carrying=item;
    return true;
  }
  // Put down only on the cell the crew actually reached. Optional placement
  // policy can reject a blocked or occupied cell without losing the item.
  function drop(crew,cell,canPlace){
    if(!validCrew(crew)||crew.moving===true||!sameCell(crew.cell,cell))return false;
    const item=crew.carrying;
    if(!validItem(item)||item.carriedBy!==crew.id)return false;
    if(typeof canPlace==="function"&&!canPlace(cell,item))return false;
    item.cell=copyCell(cell);
    item.carriedBy=null;
    crew.carrying=null;
    return true;
  }
  // Rack storage is a deliberate adjacent transfer, not a walk onto a solid building.
  function storeAdjacent(crew,cell,canPlace){
    if(!validCrew(crew)||crew.moving===true||!validCell(cell)||Math.abs(crew.cell.x-cell.x)+Math.abs(crew.cell.y-cell.y)!==1)return false;
    const item=crew.carrying;
    if(!validItem(item)||item.carriedBy!==crew.id||typeof canPlace!=="function"||!canPlace(cell,item))return false;
    item.cell=copyCell(cell);item.carriedBy=null;crew.carrying=null;return true;
  }
  // Accept a canonical item collection, not separate floor and hand lists.
  // Reject duplicate ids instead of silently inventing or deleting stock.
  function stockFromItems(items){
    if(!Array.isArray(items))throw new TypeError("Expected deck item array");
    const stock=Object.fromEntries(TYPES.map(type=>[type,0])),seen=new Set();
    for(const item of items){
      if(!validItem(item))throw new TypeError("Invalid deck item");
      if(seen.has(item.id))throw new Error("Duplicate deck item id: "+item.id);
      seen.add(item.id);
      const next=stock[item.type]+item.quantity;
      if(!Number.isSafeInteger(next))throw new RangeError("Deck stock overflow: "+item.type);
      stock[item.type]=next;
    }
    return stock;
  }
  return Object.freeze({TYPES,createItem,pickUp,drop,storeAdjacent,stockFromItems});
});
