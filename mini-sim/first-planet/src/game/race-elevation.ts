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

// Follow the actual deck centerline, with a persistent direction. An approaching
// driver may choose an entrance but never steer straight up to the upper level.
export type DeckGoal={id:number;direction:1|-1};
export type DeckDriver={x:number;z:number;yaw:number;deck:number|null;airT:number;deckGoal:DeckGoal|null};
export function guideViaduct(c:DeckDriver,decks:Viaduct[],seek:boolean){
  if(c.airT>0){c.deckGoal=null;return null;}
  const fx=-Math.sin(c.yaw),fz=-Math.cos(c.yaw);
  if(!c.deckGoal){
    let best=Infinity;
    for(const d of decks){
      const last=d.points.length-1;
      if(c.deck===d.id){
        let index=0,near=Infinity;
        d.points.forEach((p,i)=>{const dist=Math.hypot(p.x-c.x,p.z-c.z);if(dist<near){near=dist;index=i;}});
        const a=d.points[Math.max(0,index-1)],b=d.points[Math.min(last,index+1)];
        c.deckGoal={id:d.id,direction:fx*(b.x-a.x)+fz*(b.z-a.z)>=0?1:-1};break;
      }
      if(c.deck!==null||!seek)continue;
      for(const direction of [1,-1] as const){
        const p=d.points[direction===1?0:last],q=d.points[direction===1?1:last-1];
        const dx=p.x-c.x,dz=p.z-c.z,dist=Math.hypot(dx,dz),length=Math.hypot(q.x-p.x,q.z-p.z)||1;
        if(dist>24||dist>=best||(fx*dx+fz*dz)<-2||(fx*(q.x-p.x)+fz*(q.z-p.z))/length<.65)continue;
        c.deckGoal={id:d.id,direction};best=dist;
      }
    }
  }
  const goal=c.deckGoal,d=decks.find(d=>d.id===goal?.id);
  if(!goal||!d)return null;
  const last=d.points.length-1,entry=goal.direction===1?0:last,exit=goal.direction===1?last:0;
  let index=entry,near=Infinity;
  d.points.forEach((p,i)=>{const dist=Math.hypot(p.x-c.x,p.z-c.z);if(dist<near){near=dist;index=i;}});
  const end=d.points[exit],prev=d.points[exit-goal.direction];
  const dx=end.x-prev.x,dz=end.z-prev.z,len=Math.hypot(dx,dz)||1;
  const beyond=((c.x-end.x)*dx+(c.z-end.z)*dz)/len;
  if(c.deck===null&&((index===exit&&beyond>2)||near>30)){c.deckGoal=null;return null;}
  if(index===exit)return {x:end.x+dx/len*12,z:end.z+dz/len*12};
  // Before reaching the ramp, aim for its mouth; on the deck look 1–2 samples ahead.
  const offset=c.deck===d.id?2:near<6?1:0;
  const target=d.points[Math.max(0,Math.min(last,index+goal.direction*offset))];
  return {x:target.x,z:target.z};
}
export function rampHeight(x:number,z:number,ramps:readonly {x:number;z:number;yaw:number;half:number;len:number}[]){
  let rise=0;
  for(const r of ramps){
    const fx=-Math.sin(r.yaw),fz=-Math.cos(r.yaw),dx=x-r.x,dz=z-r.z;
    const along=dx*fx+dz*fz,lateral=dx*fz-dz*fx;
    if(Math.abs(lateral)<=r.half&&along>=-r.len/2&&along<=r.len/2)rise=Math.max(rise,1.1*(along/r.len+.5));
  }
  return rise;
}
