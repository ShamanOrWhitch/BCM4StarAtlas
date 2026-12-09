// IDEA-080: exact BVH forward kinematics, independent of browser/GLB export.
// Channel order is the declared BVH order. arm -> forearm -> hand are shoulder,
// elbow and wrist (shoulder_JNT is the clavicle, not the joint).
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>{const n=Math.hypot(...a);if(!(n>0))throw Error("degenerate BVH direction");return a.map(v=>v/n);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const qmul=(a,b)=>[
  a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
  a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
  a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
  a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2],
];
const rot=(v,q)=>qmul(qmul(q,[...v,0]),[-q[0],-q[1],-q[2],q[3]]).slice(0,3);
export function readArmDirections(bvh) {
  const split=bvh.indexOf("MOTION");
  if(split<0)throw Error("BVH MOTION missing");
  const tok=bvh.slice(0,split).match(/[{}]|[^\s{}]+/g);
  let pos=1,channel=0;
  const nodes=[];
  function parse(parent){
    const type=tok[pos++];
    const name=type==="End"?("end_"+(pos++)):tok[pos++];
    if(tok[pos++]!=="{")throw Error("BVH joint "+name);
    const node={name,parent,offset:[],channels:[],index:channel};nodes.push(node);
    while(tok[pos]!=="}"){
      const t=tok[pos++];
      if(t==="OFFSET")node.offset=tok.slice(pos,pos+=3).map(Number);
      else if(t==="CHANNELS"){const n=+tok[pos++];node.channels=tok.slice(pos,pos+=n);channel+=n;}
      else if(t==="JOINT"||t==="End"){pos--;parse(node);}
      else throw Error("BVH token "+t);
    }
    pos++;
  }
  parse(null);
  const motion=bvh.slice(split).trim().split(/\r?\n/);
  const frameCount=Number(motion[1].split(":")[1]),frameTime=Number(motion[2].split(":")[1]);
  const rows=motion.slice(3).filter(s=>s.trim()).map(s=>s.trim().split(/\s+/).map(Number));
  if(rows.length!==frameCount||!(frameTime>0)||rows.some(r=>r.length!==channel||r.some(v=>!Number.isFinite(v))))throw Error("BVH motion layout");
  const directions=rows.map(row=>{
    const world=new Map();
    for(const n of nodes){
      let p=n.offset.slice(),q=[0,0,0,1];
      for(let k=0;k<n.channels.length;k++){
        const c=n.channels[k],axis="XYZ".indexOf(c[0]),v=row[n.index+k];
        if(axis<0)throw Error("BVH axis "+c);
        if(c.endsWith("position"))p[axis]+=v;
        else if(c.endsWith("rotation")){
          const r=[0,0,0,Math.cos(v*Math.PI/360)];r[axis]=Math.sin(v*Math.PI/360);q=qmul(q,r);
        }else throw Error("BVH channel "+c);
      }
      if(n.parent){const parent=world.get(n.parent.name);p=add(parent.p,rot(p,parent.q));q=qmul(parent.q,q);}
      world.set(n.name,{p,q});
    }
    const P=n=>world.get(n+"_JNT").p;
    const up=unit(sub(P("spine2"),P("hips")));
    const left0=sub(P("l_upleg"),P("r_upleg"));
    const left=unit(sub(left0,up.map(x=>x*dot(left0,up))));
    const fwd=unit(cross(left,up));
    const d=(a,b)=>{const v=unit(sub(P(b),P(a)));return [dot(v,left),dot(v,up),dot(v,fwd)];};
    return [d("l_arm","l_forearm"),d("r_arm","r_forearm"),d("l_forearm","l_hand"),d("r_forearm","r_hand")].flat().map(v=>+v.toFixed(6));
  });
  return {fps:1/frameTime,directions};
}
export function withArmDirections(clip,bvh){
  const {fps,directions}=readArmDirections(bvh);
  if(Math.abs(fps-clip.fps)>.01||directions.length!==clip.frames.length)throw Error("BVH and compact clip timebases differ");
  return {...clip,version:3,frames:clip.frames.map((f,i)=>[...f.slice(0,25),...directions[i]])};
}
