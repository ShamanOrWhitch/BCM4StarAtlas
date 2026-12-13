// Position replay, independent of input devices and rendering rate.
import type { Track } from "./track";
export type GhostPose={x:number;y:number;z:number;yaw:number};
type Frame=[number,number,number,number,number];
type Lap={v:1;time:number;frames:Frame[];splits:Record<string,number>};
const MAX_FRAMES=12001, INTERVAL=.1;
export function ghostTrackKey(track:Track,planet:string,mode:string,level:number){
  let hash=2166136261;
  for(const p of track.samples)for(const v of [p.x,p.z,track.heightAt?.(p.x,p.z)??0])hash=Math.imul(hash^Math.round(v*20),16777619);
  return "bcm-race-ghost-v1:"+planet+":"+mode+":"+level+":"+track.seed+":"+(hash>>>0).toString(16);
}
export function ghostPose(lap:Lap|null,t:number):GhostPose|null{
  if(!lap||!Number.isFinite(t)||t<0||t>lap.time)return null;
  const f=lap.frames;
  let lo=0,hi=f.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(f[mid][0]<=t)lo=mid;else hi=mid;}
  const a=f[lo],b=f[hi],k=Math.max(0,Math.min(1,(t-a[0])/Math.max(1e-8,b[0]-a[0])));
  const dy=Math.atan2(Math.sin(b[4]-a[4]),Math.cos(b[4]-a[4]));
  return{x:a[1]+(b[1]-a[1])*k,y:a[2]+(b[2]-a[2])*k,z:a[3]+(b[3]-a[3])*k,yaw:a[4]+dy*k};
}
export function validGhost(lap:Lap):boolean{
  return !!lap&&lap.v===1&&Number.isFinite(lap.time)&&lap.time>1&&lap.time<=1200&&Array.isArray(lap.frames)&&lap.frames.length>=2&&lap.frames.length<=MAX_FRAMES&&lap.frames[0]?.[0]===0&&Math.abs(lap.frames.at(-1)![0]-lap.time)<.001&&lap.frames.every((f,i)=>Array.isArray(f)&&f.length===5&&f.every(Number.isFinite)&&(i===0||f[0]>lap.frames[i-1][0]))&&!!lap.splits&&typeof lap.splits==="object"&&Object.values(lap.splits).every(v=>Number.isFinite(v)&&v>=0&&v<=lap.time);
}
export function createLapGhost(key:string,enabled:boolean,storage?:Pick<Storage,"getItem"|"setItem">){
  let reference:Lap|null=null,frames:Frame[]=[],splits:Record<string,number>={},valid=true,delta:number|null=null,slot=key+":grid";
  const store=storage??(typeof localStorage==="undefined"?undefined:localStorage);
  function read(){try{const x=JSON.parse(store?.getItem(slot)??"null");return validGhost(x)?x:null;}catch{return null;}}
  function capture(t:number,p:GhostPose,force=false){
    if(!enabled||!valid||!Number.isFinite(t)||t<0)return;
    if(t>1200||frames.length>=MAX_FRAMES){valid=false;return;}
    const last=frames.at(-1);
    if(last&&t<=last[0])return;
    if(!force&&last&&t-last[0]<INTERVAL-1e-6)return;
    frames.push([t,p.x,p.y,p.z,p.yaw]);
  }
  function begin(grid:boolean,p:GhostPose){
    slot=key+(grid?":grid":":flying");reference=enabled?read():null;frames=[];splits={};valid=true;delta=null;capture(0,p,true);
  }
  function split(gate:number,t:number){
    if(!enabled||!valid)return;
    splits[String(gate)]=t;
    const other=reference?.splits[String(gate)];
    if(typeof other==="number")delta=t-other;
  }
  function finish(t:number,p:GhostPose){
    capture(t,p,true);
    const lap:Lap={v:1,time:t,frames,splits};
    if(!enabled||!valid||!validGhost(lap))return false;
    if(reference&&reference.time<=t)return false;
    reference=lap;
    try{store?.setItem(slot,JSON.stringify(lap));}catch{/* retain in-session record */}
    return true;
  }
  return{begin,capture,split,finish,invalidate(){valid=false;delta=null;},pose(t:number){return ghostPose(reference,t);},best(){return reference?.time??0;},delta(){return delta;}};
}
