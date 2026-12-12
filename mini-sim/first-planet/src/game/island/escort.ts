/** Original gameplay adaptation, not a quotation from the owner's tales. */
export type Escort = { phase:"waiting"|"escort"|"safe"; distance:number };
export const ESCORT_ROUTE = [{x:-1.8,z:-6},{x:-1.8,z:0},{x:-2.2,z:8},{x:-2.2,z:16},{x:-1.8,z:24}];
export const ESCORT_REWARD = 8;
const segments=ESCORT_ROUTE.slice(1).map((p,i)=>Math.hypot(p.x-ESCORT_ROUTE[i].x,p.z-ESCORT_ROUTE[i].z));
export const ESCORT_LENGTH=segments.reduce((a,b)=>a+b,0);
export function createEscort(saved?:Partial<Escort>):Escort {
  const distance=typeof saved?.distance==="number"&&Number.isFinite(saved.distance)?Math.max(0,Math.min(ESCORT_LENGTH,saved.distance)):0;
  if(saved?.phase==="safe")return {phase:"safe",distance:ESCORT_LENGTH};
  return saved?.phase==="escort"?{phase:"escort",distance}:{phase:"waiting",distance:0};
}
export function escortPosition(e:Escort) {
  let d=e.distance;
  for(let i=0;i<segments.length;i++){
    if(d<=segments[i]||i===segments.length-1){
      const a=ESCORT_ROUTE[i],b=ESCORT_ROUTE[i+1],t=Math.min(1,d/segments[i]);
      return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z)};
    }
    d-=segments[i];
  }
  return {...ESCORT_ROUTE[0],yaw:0};
}
type EscortPilot={x:number;z:number;y:number;mode:string};
export function escortNear(e:Escort,p:EscortPilot,ground:(x:number,z:number)=>number,radius=2.1) {
  const pos=escortPosition(e);
  return p.mode==="foot"&&Math.hypot(p.x-pos.x,p.z-pos.z)<=radius&&Math.abs(p.y-ground(pos.x,pos.z))<2;
}
export function startEscort(e:Escort,p:EscortPilot,ground:(x:number,z:number)=>number) {
  if(e.phase!=="waiting"||!escortNear(e,p,ground))return false;
  e.phase="escort";return true;
}
export function stepEscort(e:Escort,p:EscortPilot,dt:number,ground:(x:number,z:number)=>number,clear:(x:number,z:number,y:number)=>boolean) {
  if(e.phase!=="escort"||!Number.isFinite(dt)||dt<=0||!escortNear(e,p,ground,5.5))return false;
  const ahead=escortPosition({...e,distance:Math.min(ESCORT_LENGTH,e.distance+1.5)});
  const pos=escortPosition(e);
  const remaining=ESCORT_LENGTH-e.distance;
  if(remaining>1e-6&&(Math.hypot(p.x-ahead.x,p.z-ahead.z)+Math.min(.15,remaining*.25)<Math.hypot(p.x-pos.x,p.z-pos.z)||remaining<.3&&Math.hypot(p.x-ahead.x,p.z-ahead.z)<1)){
    const next=Math.min(ESCORT_LENGTH,e.distance+Math.min(dt,.1)*1.65);
    const q=escortPosition({...e,distance:next});
    if(clear(q.x,q.z,ground(q.x,q.z)))e.distance=next;
  }
  if(e.distance>=ESCORT_LENGTH-1e-6&&escortNear(e,p,ground,3)){
    e.phase="safe";return true;
  }
  return false;
}
export function escortStatus(e:Escort) {
  return e.phase==="waiting"?"Найти геодезиста у северной дороги":e.phase==="safe"?"Геодезист доставлен в посёлок":`Сопровождение: ${Math.floor(100*e.distance/ESCORT_LENGTH)}% · веди пешком к посадочной`;
}
