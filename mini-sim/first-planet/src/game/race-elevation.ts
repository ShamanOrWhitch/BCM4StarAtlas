import type { PlanetMap } from "./world-map";
export type DeckPoint={x:number;y:number;z:number};
export type Viaduct={id:number;half:number;points:DeckPoint[]};
export type Surface={height:number;road:boolean;water:boolean;deck:number|null};
export type Elevation={altitude:number|null;verticalSpeed:number;deck:number|null;airT:number};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
/** Seeded alternate roads; ramps join the old road at both ends. */
export function createViaducts(map:PlanetMap,seed:number):Viaduct[]{
  if(map.planet!=="first")return [];
  let rnd=(seed>>>0)||1;
  const random=()=>((rnd=(Math.imul(rnd,1664525)+1013904223)>>>0)/4294967296);
  const pool=map.roads.filter(r=>r.points.length>=34).slice();
  const result:Viaduct[]=[];
  while(pool.length&&result.length<3){
    const road=pool.splice(Math.floor(random()*pool.length),1)[0];
    const n=road.points.length,count=Math.min(35,n-4);
    const start=2+Math.floor(random()*Math.max(1,n-count-3));
    const sign=random()<.5?-1:1,height=8+random()*5;
    const points:DeckPoint[]=[];
    for(let i=0;i<count;i++){
      const p=road.points[start+i],a=road.points[start+i-1],b=road.points[start+i+1];
      const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;
      const t=i/(count-1),offset=sign*16*Math.sin(Math.PI*t)**2;
      const x=p.x-dz/l*offset,z=p.z+dx/l*offset;
      const ramp=clamp(Math.min(t,1-t)/.28,0,1);
      points.push({x,z,y:map.roadHeight(x,z)+height*ramp*ramp*(3-2*ramp)});
    }
    result.push({id:result.length+1,half:5.5,points});
  }
  return result;
}
export function deckAt(deck:Viaduct,x:number,z:number):number|null{
  let best=deck.half**2,hit:number|null=null;
  for(let i=1;i<deck.points.length;i++){
    const a=deck.points[i-1],b=deck.points[i],dx=b.x-a.x,dz=b.z-a.z;
    const t=((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1);
    if((t<0&&i===1)||(t>1&&i===deck.points.length-1))continue;
    const f=clamp(t,0,1),d=(x-a.x-dx*f)**2+(z-a.z-dz*f)**2;
    if(d<=best){best=d;hit=a.y+(b.y-a.y)*f;}
  }
  return hit;
}
/** Absolute Y, gravity and swept touchdown; no snapping onto overhead decks. */
export function stepElevation(c:Elevation,surfaces:Surface[],dt:number,launch=0):number{
  const ground=surfaces[0];
  if(c.altitude===null){c.altitude=ground.height;c.deck=null;c.verticalSpeed=0;c.airT=0;}
  const y=c.altitude;
  if(c.airT<=0&&launch<=0){
    const current=surfaces.find(s=>s.deck===c.deck);
    const entry=c.deck===null?surfaces.slice(1).find(s=>Math.abs(s.height-y)<.75&&s.height>=ground.height-.2):null;
    const next=entry??current??ground;
    if(next.height>=y-.9&&(next.deck===null||next.height<=y+1.8)&&!next.water){
      c.altitude=next.height;c.deck=next.deck;c.verticalSpeed=0;return 0;
    }
    c.airT=.0001;
  }
  if(launch>0&&c.airT<=0){c.verticalSpeed=launch;c.airT=.0001;}
  const vy=c.verticalSpeed-9.81*dt,next=y+(c.verticalSpeed+vy)*.5*dt;
  c.verticalSpeed=vy;c.airT+=dt;
  if(vy<=0){
    const floor=surfaces.filter(s=>!s.water&&s.height>=next&&(s.deck===null||s.height<=y+.12)).sort((a,b)=>b.height-a.height)[0];
    if(floor){c.altitude=floor.height;c.deck=floor.deck;c.airT=0;c.verticalSpeed=0;return -vy;}
  }
  c.altitude=next;c.deck=null;return 0;
}
export function sameElevation(a:number|null,b:number|null,tolerance=2.4){return a===null||b===null||Math.abs(a-b)<tolerance;}
