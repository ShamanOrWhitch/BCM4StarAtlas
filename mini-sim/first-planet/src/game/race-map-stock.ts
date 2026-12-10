import type {PlanetMap} from "./world-map";
import {ROAD_Y,type Track} from "./track";
type Ground=(x:number,z:number)=>number;
type Point={x:number;z:number};
type Stock={file:string;x:number;y:number;z:number;yaw:number;size:number;axis:"y"|"xz";clearance:number};

// Match the exact triangles [a,c,b,b,c,d] in world.ts, including its road cuts.
export function mapMeshGroundAt(positions:ArrayLike<number>,size:number,n:number,x:number,z:number):number {
  const u=Math.max(0,Math.min(n-1e-6,(x/size+.5)*n));
  const v=Math.max(0,Math.min(n-1e-6,(z/size+.5)*n));
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=(j*(n+1)+i)*3+1;
  const y0=positions[k],y1=positions[k+3],y2=positions[k+(n+1)*3],y3=positions[k+(n+2)*3];
  return a+b<=1?y0+(y1-y0)*a+(y2-y0)*b:y3+(y2-y3)*(1-a)+(y1-y3)*(1-b);
}
export function mapRaceStockPlan(map:PlanetMap,track:Track,ground:Ground){
  const markers:Stock[]=[],shore:Stock[]=[],occupied:Stock[]=[];
  if(!track.heightAt||!["fable","akenat"].includes(map.planet)||!track.samples.length)return {markers,shore};
  const sea=ROAD_Y+map.sea-.2,limit=map.size/2-60;
  const roads=[...map.roads,...map.streets].flatMap(r=>r.points).concat(track.samples);
  const cells=new Map<string,Point[]>(),cell=48;
  const key=(x:number,z:number)=>Math.floor(x/cell)+","+Math.floor(z/cell);
  for(const p of roads){const k=key(p.x,p.z),bucket=cells.get(k)||[];bucket.push(p);cells.set(k,bucket);}
  const houses=map.towns.flatMap(t=>t.houses);
  function clear(p:Point,r:number){
    if(Math.abs(p.x)>limit||Math.abs(p.z)>limit)return false;
    const cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell),reach=Math.max(map.roadHalf,track.halfWidth)+r+8;
    const gr=Math.ceil(reach/cell);
    for(let i=-gr;i<=gr;i++)for(let j=-gr;j<=gr;j++)
      for(const q of cells.get((cx+i)+","+(cz+j))||[])if(Math.hypot(q.x-p.x,q.z-p.z)<=reach)return false;
    if(houses.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<=q.r+r+3))return false;
    return occupied.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>q.clearance+r+2);
  }
  const heights=(p:Point,r:number)=>[ground(p.x,p.z),ground(p.x-r,p.z-r),ground(p.x+r,p.z-r),ground(p.x-r,p.z+r),ground(p.x+r,p.z+r)];
  function land(p:Point,r:number){
    const ys=heights(p,r*.7),min=Math.min(...ys),max=Math.max(...ys);
    return min>sea+.25&&max-min<=1.05&&clear(p,r)?min-.03:null;
  }
  const specs=[["buoy",2.94],["divider_pylon",1.76],["flag_banner",4.35]] as const;
  for(let k=0;k<specs.length;k++){
    const [name,size]=specs[k];let found:Stock|null=null;
    for(let j=0;j<48&&!found;j++){
      const t=track.samples[Math.floor(((k/3+.11+j/48)%1)*track.samples.length)];
      for(const side of [1,-1])for(const d of [25,34,46]){
        const p={x:t.x+t.nx*side*d,z:t.z+t.nz*side*d},y=land(p,1.6);
        if(y!==null&&!found)found={file:"race_deco/"+map.planet+"/"+name+".glb",...p,y,yaw:Math.atan2(t.tx,t.tz),size,axis:"y",clearance:1.6};
      }
    }
    if(found){markers.push(found);occupied.push(found);}
  }
  // Locate a useful shore on the real mesh, not a fabricated flat island.
  // At most one outpost; reject steep/wet/occupied sites.
  const step=24,candidates:Point[]=[];
  const samples=Array.from({length:24},(_,i)=>track.samples[Math.floor(i*track.samples.length/24)]);
  for(let z=-limit;z<=limit-step;z+=step)for(let x=-limit;x<=limit-step;x+=step){
    const a=ground(x,z)-sea;
    for(const [dx,dz] of [[step,0],[0,step]]){
      const b=ground(x+dx,z+dz)-sea;
      if((a>=0)===(b>=0))continue;
      let lo=0,hi=1;
      for(let i=0;i<12;i++){const t=(lo+hi)/2,h=ground(x+dx*t,z+dz*t)-sea;if((h>=0)===(a>=0))lo=t;else hi=t;}
      candidates.push({x:x+dx*(lo+hi)/2,z:z+dz*(lo+hi)/2});
    }
  }
  const distance=(p:Point)=>Math.min(...samples.map(s=>Math.hypot(s.x-p.x,s.z-p.z)));
  const ranked=candidates.map(p=>({p,d:distance(p)})).sort((a,b)=>a.d-b.d),prefix="race_shore/"+map.planet+"/";
  for(const {p} of ranked){
    const gx=ground(p.x+4,p.z)-ground(p.x-4,p.z),gz=ground(p.x,p.z+4)-ground(p.x,p.z-4),mag=Math.hypot(gx,gz);
    if(mag<.04)continue;
    const ux=-gx/mag,uz=-gz/mag,yaw=Math.atan2(ux,uz);
    const at=(d:number,l:number)=>({x:p.x+ux*d-uz*l,z:p.z+uz*d+ux*l});
    const inland=at(-3.8,0),out=at(3.8,0),h=ground(inland.x,inland.z)-sea;
    if(h<.05||h>.95||ground(out.x,out.z)>sea-.025||!clear(p,4.6))continue;
    const pier:Stock={file:prefix+"pier_walkway_8m.glb",...p,y:sea-.06,yaw,size:8,axis:"xz",clearance:4.6};
    occupied.push(pier);
    let boat:Stock|null=null,tent:Stock|null=null,tower:Stock|null=null;
    for(const d of [10,16,24,34,46]){
      const q=at(d,6);
      if(!boat&&Math.max(...heights(q,2))<sea-.18&&clear(q,2.7))boat={file:prefix+"mechanics_boat.glb",...q,y:sea-.12,yaw:yaw+Math.PI/2,size:3.65,axis:"xz",clearance:2.7};
    }
    if(boat)occupied.push(boat);
    for(const d of [14,22,30,40,52]){
      for(const l of [9,14,20]){
        const q=at(-d,l),y=land(q,3.6);
        if(!tent&&y!==null)tent={file:prefix+"mechanics_tent_crates.glb",...q,y,yaw,size:5.4,axis:"xz",clearance:3.6};
      }if(tent)break;
    }
    if(tent)occupied.push(tent);
    for(const d of [14,22,30,40,52]){
      for(const l of [-9,-14,-20]){
        const q=at(-d,l),y=land(q,2);
        if(!tower&&y!==null)tower={file:prefix+"signal_tower.glb",...q,y,yaw,size:5.07,axis:"y",clearance:2};
      }if(tower)break;
    }
    if(boat&&tent&&tower){shore.push(pier,boat,tent,tower);break;}
    occupied.splice(markers.length);
  }
  return {markers,shore};
}
