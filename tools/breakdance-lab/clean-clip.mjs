// BUG-082: offline repair of DeepMotion tracking discontinuities. No change to sampling times,
// pelvis positions, clip length or the original BVH/GLB. Preserve nearby endpoints; never filter
// ordinary fast turns globally. Quaternion distance is invariant to q/-q.
export const slots = [3, 7, 10, 13, 16, 19, 22];
const unit = a => { const n = Math.hypot(...a); if (!(n > 0)) throw Error("invalid mocap direction"); return a.map(v => v / n); };
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const clamp = v => Math.max(-1,Math.min(1,v));
export function angularDistance(a,b,q=false) {
  const d=dot(unit(a),unit(b));
  return Math.acos(clamp(q?Math.abs(d):d))*180/Math.PI*(q?2:1);
}
function slerp(a,b,t,q) {
  a=unit(a); b=unit(b);
  let d=dot(a,b);
  if(q&&d<0){b=b.map(v=>-v);d=-d;}
  d=clamp(d);
  if(d>.9995)return unit(a.map((v,i)=>v+(b[i]-v)*t));
  const theta=Math.acos(d), sin=Math.sin(theta);
  if(sin<1e-8){
    // Antipodal vector: choose a deterministic perpendicular, not a zero vector.
    const k=a.reduce((j,v,i)=>Math.abs(v)<Math.abs(a[j])?i:j,0);
    const axis=a.map((_,i)=>i===k?1:0);
    const u=unit(axis.map((v,i)=>v-a[i]*dot(a,axis)));
    return unit(a.map((v,i)=>v*Math.cos(Math.PI*t)+u[i]*Math.sin(Math.PI*t)));
  }
  return unit(a.map((v,i)=>(v*Math.sin((1-t)*theta)+b[i]*Math.sin(t*theta))/sin));
}
export function cleanClip(clip) {
  const frames=clip.frames.map(f=>f.slice());
  const edits=[];
  for(const slot of (frames[0]?.length >= 37 ? [...slots,25,28,31,34] : slots)){
    const q=slot===3, len=q?4:3;
    const get=i=>frames[i].slice(slot,slot+len);
    const put=(i,v)=>frames[i].splice(slot,len,...v.map(x=>+x.toFixed(6)));
    // Isolated outlier between two nearly identical poses.
    for(let i=1;i<frames.length-1;i++){
      const a=get(i-1), b=get(i), c=get(i+1);
      if(Math.max(angularDistance(a,b,q),angularDistance(b,c,q))>60&&angularDistance(a,c,q)<30){
        put(i,slerp(a,c,.5,q)); edits.push({slot,frame:i,kind:"isolated"});
      }
    }
    // Persistent half-turn discontinuities are not isolated points. Bridge the shortest
    // arc over a local four-interval window; keep both endpoints. At most 45° per interval.
    // Re-evaluate after each repair, since tracking faults can occupy adjacent frames.
    for(let pass=0;pass<frames.length;pass++){
      let worst=60,index=-1;
      for(let i=1;i<frames.length;i++){const a=angularDistance(get(i-1),get(i),q);if(a>worst){worst=a;index=i;}}
      if(index<0)break;
      let l=Math.max(0,index-2),r=Math.min(frames.length-1,index+2);
      if(r-l<3){l=Math.max(0,r-3);r=Math.min(frames.length-1,l+3);}
      if(r-l<3)throw Error("clip too short for a tracking repair");
      const a=get(l),b=get(r);
      for(let i=l+1;i<r;i++)put(i,slerp(a,b,(i-l)/(r-l),q));
      edits.push({slot,frame:index,kind:"transition",from:l,to:r,degrees:worst});
      if(pass===frames.length-1)throw Error("mocap cleanup did not converge");
    }
  }
  return {clip:{...clip,version:frames[0]?.length >= 37 ? 3 : 2,frames},edits};
}
