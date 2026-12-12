import type { PlanetMap, MapHouse } from "./world-map";
import type { Sample } from "./track";
import {createViaducts,deckAt,type Surface} from "./race-elevation";
type Point={x:number;z:number};
type Segment={a:Point;b:Point};
const CELL=48;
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
    return out;
  }
  return{surface,surfaces,viaducts,onRoad,nearbyHouses,height(x:number,z:number){return surface(x,z).height;}};
}
