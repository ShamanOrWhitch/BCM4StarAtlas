import type { PlanetMap, MapHouse } from "./world-map";
import type { Sample } from "./track";
import {createViaducts,deckAt,type Surface} from "./race-elevation";
type Point={x:number;z:number};
type Segment={a:Point;b:Point};
const CELL=48;
/** A car's own half-width: houses keep it this far from their wall. */
export const CAR_REACH=1.3;
/** Roofs are surfaces like the bypass decks; their ids start here. */
export const ROOF_ID=1000;
// Height of each house model as drawn, in footprint radii (world.ts bakes every model to a footprint 2.1 wide).
export const HOUSE_HEIGHT:Record<string,number>={
  "desert_next_stage/models/desert_dome_house.glb":1.5,
  "desert_pack01/desert_market_awning.glb":2.03,
  "desert_next_stage/models/ruined_watchtower.glb":2.08,
  "desert_pack01/stepped_desert_temple.glb":1.19,
};
const key=(x:number,z:number)=>Math.floor(x/CELL)+","+Math.floor(z/CELL);
export function segmentDistanceSq(x:number,z:number,a:Point,b:Point){
  const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return (x-a.x-t*dx)**2+(z-a.z-t*dz)**2;
}
export function gateCrossing(a:Point,b:Point,gate:Sample,half:number){
  const ax=a.x-gate.x,az=a.z-gate.z,bx=b.x-gate.x,bz=b.z-gate.z;
  const u=ax*gate.tx+az*gate.tz,v=bx*gate.tx+bz*gate.tz;
  if(u>=0||v<0||v<=u)return false;
  const f=-u/(v-u);
  return Math.abs((ax+(bx-ax)*f)*gate.nx+(az+(bz-az)*f)*gate.nz)<=half;
}
export function createOpenRoadWorld(map:PlanetMap,seed=1){
  const viaducts=createViaducts(map,seed);
  const roads=new Map<string,Segment[]>(),houses=new Map<string,MapHouse[]>();
  for(const road of [...map.roads,...map.streets])for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i],seg={a,b};
    // Put each short segment in every cell it overlaps. Queries only visit nearby cells.
    for(let x=Math.floor(Math.min(a.x,b.x)/CELL);x<=Math.floor(Math.max(a.x,b.x)/CELL);x++)
      for(let z=Math.floor(Math.min(a.z,b.z)/CELL);z<=Math.floor(Math.max(a.z,b.z)/CELL);z++){
        const k=x+","+z,bin=roads.get(k);if(bin)bin.push(seg);else roads.set(k,[seg]);
      }
  }
  for(const t of map.towns)for(const h of t.houses){const k=key(h.x,h.z),bin=houses.get(k);if(bin)bin.push(h);else houses.set(k,[h]);}
  // A house stands on the lowest ground under it, as world.ts draws it.
  const tops=new Map<MapHouse,{id:number;height:number}>();
  function roof(h:MapHouse){
    let top=tops.get(h);
    if(!top){
      const reach=Math.max(1,h.r)*.8;let ground=map.height(h.x,h.z);
      for(let k=0;k<8;k++)ground=Math.min(ground,map.height(h.x+Math.cos(k*Math.PI/4)*reach,h.z+Math.sin(k*Math.PI/4)*reach));
      top={id:ROOF_ID+tops.size,height:ground-.2+h.r*(HOUSE_HEIGHT[h.model]??1.5)};tops.set(h,top);
    }
    return top;
  }
  /** Pushes a circle at this altitude out of the houses; "blocked" is a gap it does not fit into. */
  function pushOut(x:number,z:number,altitude:number|null){
    const near=nearbyHouses(x,z).filter(h=>altitude===null||altitude<roof(h).height-.75);
    const hits:{nx:number;nz:number}[]=[];
    const overlap=()=>near.find(h=>Math.hypot(x-h.x,z-h.z)<h.r+CAR_REACH-1e-6);
    for(let pass=0;pass<4;pass++){
      const h=overlap();if(!h)return{x,z,hits,blocked:false};
      const dx=x-h.x,dz=z-h.z,dist=Math.hypot(dx,dz),nx=dist>1e-6?dx/dist:1,nz=dist>1e-6?dz/dist:0;
      x=h.x+nx*(h.r+CAR_REACH);z=h.z+nz*(h.r+CAR_REACH);hits.push({nx,nz});
    }
    return{x,z,hits,blocked:!!overlap()};
  }
  function onRoad(x:number,z:number){
    const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL),r2=(map.roadHalf+1)**2;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const r of roads.get((cx+i)+","+(cz+j))??[])
      if(segmentDistanceSq(x,z,r.a,r.b)<=r2)return true;
    return false;
  }
  function nearbyHouses(x:number,z:number){
    const result:MapHouse[]=[],cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const h of houses.get((cx+i)+","+(cz+j))??[])result.push(h);
    return result;
  }
  function surface(x:number,z:number){
    const road=onRoad(x,z),height=road?map.roadHeight(x,z):map.height(x,z);
    return{road,height,water:!road&&height<map.sea+.15};
  }
  function surfaces(x:number,z:number):Surface[]{
    const out:Surface[]=[{...surface(x,z),deck:null}];
    for(const d of viaducts){const height=deckAt(d,x,z);if(height!==null)out.push({height,road:true,water:false,deck:d.id});}
    for(const h of nearbyHouses(x,z))if(Math.hypot(x-h.x,z-h.z)<h.r+CAR_REACH){
      const top=roof(h);out.push({height:top.height,road:true,water:false,deck:top.id});
    }
    return out;
  }
  return{roof,pushOut,surface,surfaces,viaducts,onRoad,nearbyHouses,height(x:number,z:number){return surface(x,z).height;}};
}
