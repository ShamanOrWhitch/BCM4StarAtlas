// Deterministic CPU reference renderer for the two static vertex-coloured ship GLBs.
// This is NOT a Chromium/Three.js screenshot. All triangles and colours come from the GLBs.
export function decodeShip(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=d.getUint32(12,true);
  if(d.getUint32(0,true)!==0x46546c67||d.getUint32(8,true)!==bytes.length)throw Error("invalid GLB");
  let json="";for(let i=20;i<20+n;i+=4096)json+=String.fromCharCode(...bytes.subarray(i,Math.min(i+4096,20+n)));
  const g=JSON.parse(json),bin=28+n,parts=[];
  if(g.nodes.some(x=>x.matrix||x.translation||x.rotation||x.scale||x.children?.length))throw Error("reference renderer expects static baked coordinates");
  function read(index,dim){
    const a=g.accessors[index],v=g.bufferViews[a.bufferView],size=a.componentType===5121?1:a.componentType===5123?2:4;
    return Array.from({length:a.count},(_,i)=>Array.from({length:dim},(_,k)=>{
      const o=bin+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||dim*size)+k*size;
      return a.componentType===5126?d.getFloat32(o,true):a.componentType===5125?d.getUint32(o,true):a.componentType===5123?d.getUint16(o,true):d.getUint8(o);
    }));
  }
  for(const node of g.nodes)if(node.mesh!==undefined)for(const p of g.meshes[node.mesh].primitives){
    if(p.mode!==undefined&&p.mode!==4)throw Error("not triangles");
    parts.push({pos:read(p.attributes.POSITION,3),col:read(p.attributes.COLOR_0,4),idx:read(p.indices,1).flat()});
  }
  const all=parts.flatMap(p=>p.pos),min=[0,1,2].map(k=>Math.min(...all.map(x=>x[k]))),max=[0,1,2].map(k=>Math.max(...all.map(x=>x[k])));
  return {parts,min,max,triangles:parts.reduce((n,p)=>n+p.idx.length/3,0)};
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const n=Math.hypot(...a)||1;return a.map(x=>x/n)};
export function renderShip(ship,reference,direction,scale,w=256,h=192){
  const forward=unit(direction),right=unit(cross([0,1,0],forward)),up=cross(forward,right);
  const center=reference.min.map((x,i)=>(x+reference.max[i])/2),span=Math.max(...sub(reference.max,reference.min));
  const pixels=new Uint8Array(w*h*3),mask=new Uint8Array(w*h),depth=new Float64Array(w*h).fill(-Infinity);
  for(let i=0;i<w*h;i++)pixels.set([24,32,43],i*3);
  const light=unit([-.35,.85,.5]),factor=scale*Math.min(w,h)/span;
  const proj=p=>{const q=sub(p,center);return [w/2+dot(q,right)*factor,h/2-dot(q,up)*factor,dot(q,forward)]};
  const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055));
  for(const part of ship.parts){
    const pp=part.pos.map(proj);
    for(let j=0;j<part.idx.length;j+=3){
      const ia=part.idx[j],ib=part.idx[j+1],ic=part.idx[j+2],a=pp[ia],b=pp[ib],c=pp[ic];
      const normal=unit(cross(sub(part.pos[ib],part.pos[ia]),sub(part.pos[ic],part.pos[ia])));
      const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
      if(Math.abs(den)<1e-9)continue;
      const shade=.50+.50*Math.max(0,dot(normal,light));
      for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));x++){
        const u=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/den,v=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/den,t=1-u-v;
        if(Math.min(u,v,t)<-1e-7)continue;
        const i=y*w+x,z=u*a[2]+v*b[2]+t*c[2];if(z<=depth[i])continue;
        depth[i]=z;mask[i]=1;
        for(let k=0;k<3;k++)pixels[3*i+k]=srgb(Math.max(0,Math.min(1,(u*part.col[ia][k]+v*part.col[ib][k]+t*part.col[ic][k])/255*shade)));
      }
    }
  }
  return {pixels,mask,w,h};
}
export function compare(a,b){
  let union=0,inter=0,original=0,missing=0,interior=0,holes=0,delta=0;
  for(let i=0;i<a.mask.length;i++){
    if(a.mask[i]||b.mask[i])union++;if(a.mask[i]&&b.mask[i]){inter++;for(let k=0;k<3;k++)delta+=Math.abs(a.pixels[3*i+k]-b.pixels[3*i+k])}
    if(!a.mask[i])continue;original++;if(!b.mask[i])missing++;
    const x=i%a.w,y=Math.floor(i/a.w);
    if(x<2||y<2||x>=a.w-2||y>=a.h-2)continue;
    let solid=true;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(!a.mask[i+dy*a.w+dx])solid=false;
    if(solid){interior++;if(!b.mask[i])holes++}
  }
  return {iou:+(inter/Math.max(1,union)).toFixed(4),missing:+(missing/Math.max(1,original)).toFixed(4),interiorMissing:+(holes/Math.max(1,interior)).toFixed(4),meanRGBError:+(delta/Math.max(1,inter*3)).toFixed(2)};
}
export function png(w,h,pixels){
  const be=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],crc=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
  const chunk=(name,data)=>{const type=Array.from(name,c=>c.charCodeAt(0)),body=new Uint8Array(4+data.length);body.set(type);body.set(data,4);const out=new Uint8Array(12+data.length);out.set(be(data.length));out.set(body,4);out.set(be(crc(body)),8+data.length);return out};
  const scan=new Uint8Array(h*(w*3+1));for(let y=0;y<h;y++)scan.set(pixels.subarray(y*w*3,(y+1)*w*3),y*(w*3+1)+1);
  const def=[0x78,0x01];let s1=1,s2=0;
  for(let i=0;i<scan.length;i+=65535){const n=Math.min(65535,scan.length-i);def.push(i+n===scan.length?1:0,n&255,n>>>8,~n&255,(~n>>>8)&255);for(let j=i;j<i+n;j++){const b=scan[j];def.push(b);s1=(s1+b)%65521;s2=(s2+s1)%65521}}
  def.push(...be((s2<<16)|s1));
  const pieces=[Uint8Array.from([137,80,78,71,13,10,26,10]),chunk("IHDR",Uint8Array.from([...be(w),...be(h),8,2,0,0,0])),chunk("IDAT",Uint8Array.from(def)),chunk("IEND",new Uint8Array())];
  const out=new Uint8Array(pieces.reduce((n,p)=>n+p.length,0));let off=0;for(const p of pieces){out.set(p,off);off+=p.length}return out;
}
export function review(original,lod){
  const w=256,h=192,dirs=[[1,.6,1],[-1,.35,1],[.12,1,.1]],pixels=new Uint8Array(w*3*h*3*3),metrics=[];
  // Columns original near / LOD same close projection / LOD at distant apparent size.
  // Rows: front-quarter, reverse-quarter, top.
  for(let row=0;row<dirs.length;row++){
    const a=renderShip(original,original,dirs[row],1.02,w,h),b=renderShip(lod,original,dirs[row],1.02,w,h),af=renderShip(original,original,dirs[row],.40,w,h),bf=renderShip(lod,original,dirs[row],.40,w,h);
    metrics.push({view:row,close:compare(a,b),distance:compare(af,bf)});
    for(const [col,f] of [a,b,bf].entries())for(let y=0;y<h;y++)pixels.set(f.pixels.subarray(y*w*3,(y+1)*w*3),((row*h+y)*w*3+col*w)*3);
  }
  return {metrics,bytes:png(w*3,h*3,pixels)};
}
