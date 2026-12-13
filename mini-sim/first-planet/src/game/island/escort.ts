/** Original gameplay adaptation, not a quotation from the owner's tales. */
type Point={x:number;z:number};
type Pose=Point&{yaw:number};
type Ground=(x:number,z:number)=>number;
type Clear=(x:number,z:number,y:number)=>boolean;
export type Escort = { phase:"waiting"|"escort"|"safe"; distance:number; detour?:Pose; rejoin?:number };
export const ESCORT_ROUTE = [{x:-1.8,z:-6},{x:-1.8,z:0},{x:-2.2,z:8},{x:-2.2,z:16},{x:-1.8,z:24}];
export const ESCORT_REWARD = 8;
const segments=ESCORT_ROUTE.slice(1).map((p,i)=>Math.hypot(p.x-ESCORT_ROUTE[i].x,p.z-ESCORT_ROUTE[i].z));
export const ESCORT_LENGTH=segments.reduce((a,b)=>a+b,0);
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const finite=(p:Point)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
function routePosition(distance:number):Pose {
  let d=distance;
  for(let i=0;i<segments.length;i++){
    if(d<=segments[i]||i===segments.length-1){
      const a=ESCORT_ROUTE[i],b=ESCORT_ROUTE[i+1],t=Math.min(1,d/segments[i]);
      return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z)};
    }
    d-=segments[i];
  }
  return {...ESCORT_ROUTE[0],yaw:0};
}
export function createEscort(saved?:Partial<Escort>):Escort {
  const distance=typeof saved?.distance==="number"&&Number.isFinite(saved.distance)?Math.max(0,Math.min(ESCORT_LENGTH,saved.distance)):0;
  if(saved?.phase==="safe")return {phase:"safe",distance:ESCORT_LENGTH};
  if(saved?.phase!=="escort")return {phase:"waiting",distance:0};
  const result:Escort={phase:"escort",distance};
  if(saved.detour&&finite(saved.detour)&&Number.isFinite(saved.detour.yaw)&&typeof saved.rejoin==="number"&&
     Number.isFinite(saved.rejoin)&&saved.rejoin>=distance&&saved.rejoin<=Math.min(ESCORT_LENGTH,distance+6.01)&&
     dist(saved.detour,routePosition(distance))<=10){
    result.detour={...saved.detour};result.rejoin=saved.rejoin;
  }
  return result;
}
export function escortPosition(e:Escort):Pose {
  return e.detour?{...e.detour}:routePosition(e.distance);
}
type EscortPilot={x:number;z:number;y:number;mode:string};
export function escortNear(e:Escort,p:EscortPilot,ground:Ground,radius=2.1) {
  const pos=escortPosition(e);
  return p.mode==="foot"&&dist(p,pos)<=radius&&Math.abs(p.y-ground(pos.x,pos.z))<2;
}
export function startEscort(e:Escort,p:EscortPilot,ground:Ground) {
  if(e.phase!=="waiting"||!escortNear(e,p,ground))return false;
  e.phase="escort";return true;
}
/** Sample the full walking segment: walls, shoreline and abrupt terrain
 * changes must block the NPC just as they block the pilot. */
export function escortWalkClear(a:Point,b:Point,ground:Ground,clear:Clear) {
  const n=Math.max(1,Math.ceil(dist(a,b)/.24));
  let y=ground(a.x,a.z);
  if(!Number.isFinite(y))return false;
  for(let i=1;i<=n;i++){
    const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n,h=ground(x,z);
    if(!Number.isFinite(h)||h<-.4||Math.abs(h-y)>.38||!clear(x,z,h))return false;
    y=h;
  }
  return true;
}
/** Bounded local A*: eight-connected half-metre grid, swept edge checks
 * and exact rejoin point. No whole-island navmesh or per-frame search. */
export function escortDetour(from:Point,to:Point,ground:Ground,clear:Clear):Point[]|null {
  if(escortWalkClear(from,to,ground,clear))return [to];
  if(!clear(to.x,to.z,ground(to.x,to.z)))return null;
  const step=.65,limit=9;
  type Node={x:number;z:number;ix:number;iz:number;cost:number;score:number;prev:Node|null};
  const start:Node={...from,ix:0,iz:0,cost:0,score:dist(from,to),prev:null};
  const open:Node[]=[start],best=new Map<string,number>([["0:0",0]]);
  for(let count=0;count<240&&open.length;count++){
    open.sort((a,b)=>a.score-b.score);
    const p=open.shift()!;
    if(p.cost>(best.get(p.ix+":"+p.iz)??Infinity)+1e-7)continue;
    if(dist(p,to)<=1.5&&escortWalkClear(p,to,ground,clear)){
      const route:Point[]=[to];
      let q:Node|null=p;
      while(q?.prev){route.unshift({x:q.x,z:q.z});q=q.prev;}
      return route;
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const ix=p.ix+dx,iz=p.iz+dz;
      if(Math.abs(ix)>limit||Math.abs(iz)>limit)continue;
      const q={x:from.x+ix*step,z:from.z+iz*step};
      const cost=p.cost+Math.hypot(dx,dz)*step,k=ix+":"+iz;
      if(cost>12||cost>=(best.get(k)??Infinity)||!escortWalkClear(p,q,ground,clear))continue;
      best.set(k,cost);open.push({...q,ix,iz,cost,score:cost+dist(q,to),prev:p});
    }
  }
  return null;
}
type Navigation={route:Point[];retry:number;status:"following"|"waiting"|"blocked"|"detour"};
const navigation=new WeakMap<Escort,Navigation>();
function navFor(e:Escort){
  let n=navigation.get(e);
  if(!n){n={route:[],retry:0,status:"waiting"};navigation.set(e,n);}
  return n;
}
export function stepEscort(e:Escort,p:EscortPilot,dt:number,ground:Ground,clear:Clear) {
  if(e.phase!=="escort"||!Number.isFinite(dt)||dt<=0)return false;
  const n=navFor(e),d=Math.min(dt,.1);
  n.retry=Math.max(0,n.retry-d);
  if(!escortNear(e,p,ground,5.5)){n.status="waiting";return false;}
  const pos=escortPosition(e),remaining=ESCORT_LENGTH-e.distance;
  if(e.detour&&e.rejoin!==undefined){
    const target=routePosition(e.rejoin);
    if(!n.route.length&&n.retry===0){
      n.route=escortDetour(pos,target,ground,clear)||[];n.retry=.7;
    }
    const q=n.route[0];
    if(!q){n.status="blocked";return false;}
    // Keep the leader near the actual walking position, including lateral detours.
    const len=dist(pos,q),move=Math.min(len,d*1.65),k=len>1e-8?move/len:0;
    const next={x:pos.x+(q.x-pos.x)*k,z:pos.z+(q.z-pos.z)*k,yaw:len>1e-8?Math.atan2(q.x-pos.x,q.z-pos.z):pos.yaw};
    if(!escortWalkClear(pos,next,ground,clear)){n.route=[];n.retry=.7;n.status="blocked";return false;}
    e.detour=next;n.status="detour";
    if(move>=len-1e-7){
      n.route.shift();
      if(!n.route.length&&dist(next,target)<1e-5){
        e.distance=e.rejoin;delete e.detour;delete e.rejoin;n.status="following";
      }
    }
  }else if(remaining>1e-6){
    const ahead=routePosition(Math.min(ESCORT_LENGTH,e.distance+1.5));
    const leading=dist(p,ahead)+Math.min(.15,remaining*.25)<dist(p,pos)||remaining<.3&&dist(p,ahead)<1;
    if(!leading){n.status="waiting";return false;}
    const nextDistance=Math.min(ESCORT_LENGTH,e.distance+d*1.65),q=routePosition(nextDistance);
    if(escortWalkClear(pos,q,ground,clear)){e.distance=nextDistance;n.status="following";}
    else{
      n.status="blocked";
      if(n.retry===0){
        n.retry=.7;
        for(const advance of [2,4,6]){
          const rejoin=Math.min(ESCORT_LENGTH,e.distance+advance);
          const route=escortDetour(pos,routePosition(rejoin),ground,clear);
          if(!route)continue;
          e.detour={...pos};e.rejoin=rejoin;n.route=route;n.status="detour";break;
        }
      }
    }
  }
  if(!e.detour&&e.distance>=ESCORT_LENGTH-1e-6&&escortNear(e,p,ground,3)){
    e.phase="safe";navigation.delete(e);return true;
  }
  return false;
}
export function escortStatus(e:Escort) {
  if(e.phase==="waiting")return "Найти геодезиста у северной дороги";
  if(e.phase==="safe")return "Геодезист доставлен в посёлок";
  const status=navFor(e).status;
  const detail=status==="blocked"?"Дорога перекрыта · ищу проход":status==="detour"?"Обхожу препятствие · держись рядом":status==="waiting"?"Жду проводника · подойди пешком":"Веди пешком к посадочной";
  return `Сопровождение: ${Math.floor(100*e.distance/ESCORT_LENGTH)}% · ${detail}`;
}
