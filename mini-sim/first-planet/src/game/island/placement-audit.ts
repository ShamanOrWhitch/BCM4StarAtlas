// Bounds are measured after model fitting and seating. This is a conservative
// placement check, not a triangle intersection or a proof of z-fighting.
export type Bounds = {min:{x:number;y:number;z:number};max:{x:number;y:number;z:number}};
type Entry = {name:string;bounds:Bounds};
const axes=["x","y","z"] as const;
export function overlapVolume(a:Bounds,b:Bounds) {
  const widths=axes.map(k=>Math.min(a.max[k],b.max[k])-Math.max(a.min[k],b.min[k]));
  if(widths.some(n=>n<=.05))return 0; // contact is not penetration
  return widths.reduce((s,n)=>s*n,1);
}
function copy(b:Bounds):Bounds {
  return {min:{x:b.min.x,y:b.min.y,z:b.min.z},max:{x:b.max.x,y:b.max.y,z:b.max.z}};
}
export function createPlacementAudit() {
  const placed:Entry[]=[],rejected:Array<{name:string;against:string;bounds:Bounds;overlap:number}>=[];
  function conflict(bounds:Bounds) {
    for(const other of placed){
      const overlap=overlapVolume(bounds,other.bounds);
      if(overlap>0)return {other,overlap};
    }
    return null;
  }
  function reserve(name:string,bounds:Bounds) {
    if(axes.some(k=>!Number.isFinite(bounds.min[k])||!Number.isFinite(bounds.max[k])||bounds.max[k]<bounds.min[k]))return false;
    const hit=conflict(bounds);
    if(hit){if(rejected.length<256)rejected.push({name,against:hit.other.name,bounds:copy(bounds),overlap:hit.overlap});return false;}
    placed.push({name,bounds:copy(bounds)});return true;
  }
  return {conflict,reserve,report:()=>({placed:placed.map(p=>({name:p.name,bounds:copy(p.bounds)})),rejected:rejected.map(p=>({...p,bounds:copy(p.bounds)}))})};
}
