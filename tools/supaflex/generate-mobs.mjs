#!/usr/bin/env node
/**
 * SupaFlex low-poly mob generator. Pure Node.js ES module; no packages/network.
 * Usage: node tools/supaflex/generate-mobs.mjs [output-directory]
 * Output: supaflex_mob_b.glb ... supaflex_mob_w.glb
 * Axes: Y up, mob front +Z, floor y=0, board cell = 1 unit.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(process.argv[2] || './out');
const here = path.dirname(fileURLToPath(import.meta.url));
const TAU = Math.PI * 2;
const M = {
  black:   { name:'graphite-black', color:[0.022,0.028,0.038,1], rough:.72, metal:.22 },
  seam:    { name:'dark-seams', color:[0.012,0.018,0.024,1], rough:.7, metal:.28 },
  red:     { name:'beetle-red-shell', color:[.72,.045,.035,1], rough:.34, metal:.22 },
  red2:    { name:'beetle-red-segment', color:[.91,.09,.055,1], rough:.32, metal:.18 },
  yellow:  { name:'cutter-yellow', color:[.96,.62,.045,1], rough:.38, metal:.28 },
  yellow2: { name:'cutter-highlight', color:[1,.79,.12,1], rough:.34, metal:.22 },
  blue:    { name:'drone-blue-enamel', color:[.045,.27,.72,1], rough:.25, metal:.42 },
  silver:  { name:'rotor-titanium', color:[.34,.42,.48,1], rough:.32, metal:.72 },
  steel:   { name:'ballbot-steel', color:[.17,.21,.24,1], rough:.4, metal:.78 },
  green:   { name:'slime-green', color:[.12,.66,.17,1], rough:.42, metal:.05 },
  green2:  { name:'slime-lime', color:[.29,.86,.22,1], rough:.38, metal:.04 },
  sand:    { name:'worm-sand', color:[.66,.48,.27,1], rough:.84, metal:0 },
  sand2:   { name:'worm-ring-light', color:[.79,.61,.37,1], rough:.8, metal:0 },
  mouth:   { name:'mouth-interior', color:[.18,.018,.045,1], rough:.74, metal:0 },
  tooth:   { name:'dark-burgundy-teeth', color:[.31,.035,.075,1], rough:.58, metal:.02 },
  white:   { name:'specular-highlight', color:[.92,.97,1,1], rough:.2, metal:.05 },
  eyeYellow:{ name:'glow-yellow-eye', color:[.98,.8,.1,1], emissive:[1,.65,.035], strength:2.0, rough:.2, metal:.02 },
  eyeBlue: { name:'glow-cyan-eye', color:[.08,.75,1,1], emissive:[.02,.62,1], strength:2.2, rough:.18, metal:.08 },
  stripe:  { name:'cyan-energy-band', color:[.035,.64,.82,1], emissive:[.02,.52,.8], strength:1.6, rough:.25, metal:.28 },
  nozzle:  { name:'nozzle-glow', color:[.03,.42,.58,1], emissive:[.01,.28,.48], strength:1.1, rough:.3, metal:.35 },
};

class Geo {
  constructor(){ this.p=[]; this.n=[]; this.i=[]; }
  tri(a,b,c){
    const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2];
    const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    const l=Math.hypot(nx,ny,nz)||1; nx/=l; ny/=l; nz/=l;
    const k=this.p.length/3;
    for(const v of [a,b,c]){ this.p.push(v[0],v[1],v[2]); this.n.push(nx,ny,nz); }
    this.i.push(k,k+1,k+2);
  }
  quad(a,b,c,d){ this.tri(a,b,c); this.tri(a,c,d); }
  box(cx,cy,cz,sx,sy,sz){
    const x=sx/2,y=sy/2,z=sz/2;
    const v=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]]
      .map(q=>[q[0]+cx,q[1]+cy,q[2]+cz]);
    [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].forEach(f=>this.quad(...f.map(j=>v[j])));
  }
  bevelBox(cx,cy,cz,sx,sy,sz,b=.045){
    const hx=sx/2,hz=sz/2,hy=sy/2;
    const ring=(y,cut)=>[[-hx+cut,-hz], [hx-cut,-hz], [hx,-hz+cut], [hx,hz-cut], [hx-cut,hz], [-hx+cut,hz], [-hx,hz-cut], [-hx,-hz+cut]]
      .map(([x,z])=>[x+cx,y+cy,z+cz]);
    const rings=[ring(-hy,b),ring(-hy+b,b*.35),ring(hy-b,b*.35),ring(hy,b)];
    for(let r=0;r<rings.length-1;r++) for(let j=0;j<8;j++) this.quad(rings[r][j],rings[r][(j+1)%8],rings[r+1][(j+1)%8],rings[r+1][j]);
    for(let j=1;j<7;j++){ this.tri(rings[0][0],rings[0][j+1],rings[0][j]); this.tri(rings[3][0],rings[3][j],rings[3][j+1]); }
  }
  sphere(cx,cy,cz,rx,ry,rz,seg=10,rings=6){
    const rows=[];
    for(let j=0;j<=rings;j++){
      const v=-Math.PI/2+Math.PI*j/rings, row=[];
      for(let k=0;k<=seg;k++){
        const u=TAU*k/seg;
        row.push([cx+rx*Math.cos(v)*Math.cos(u),cy+ry*Math.sin(v),cz+rz*Math.cos(v)*Math.sin(u)]);
      } rows.push(row);
    }
    for(let j=0;j<rings;j++) for(let k=0;k<seg;k++){
      const a=rows[j][k],b=rows[j][k+1],c=rows[j+1][k+1],d=rows[j+1][k];
      this.tri(a,b,d); this.tri(b,c,d);
    }
  }
  cylinderBetween(a,b,r1,r2=r1,seg=6){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], len=Math.hypot(...d)||1, w=d.map(x=>x/len);
    const helper=Math.abs(w[1])<.9?[0,1,0]:[1,0,0];
    let u=[w[1]*helper[2]-w[2]*helper[1],w[2]*helper[0]-w[0]*helper[2],w[0]*helper[1]-w[1]*helper[0]];
    const ul=Math.hypot(...u)||1; u=u.map(x=>x/ul);
    const v=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]];
    const lo=[],hi=[];
    for(let k=0;k<seg;k++){
      const t=TAU*k/seg, ct=Math.cos(t),st=Math.sin(t);
      lo.push(a.map((x,i)=>x+r1*(u[i]*ct+v[i]*st)));
      hi.push(b.map((x,i)=>x+r2*(u[i]*ct+v[i]*st)));
    }
    for(let k=0;k<seg;k++) this.quad(lo[k],lo[(k+1)%seg],hi[(k+1)%seg],hi[k]);
    for(let k=1;k<seg-1;k++){ this.tri(a,lo[k+1],lo[k]); this.tri(b,hi[k],hi[k+1]); }
  }
  cone(cx,cy,cz,r,h,seg=7,axis=[0,1,0]){
    const al=Math.hypot(...axis)||1, w=axis.map(x=>x/al), helper=Math.abs(w[1])<.9?[0,1,0]:[1,0,0];
    let u=[w[1]*helper[2]-w[2]*helper[1],w[2]*helper[0]-w[0]*helper[2],w[0]*helper[1]-w[1]*helper[0]];
    const ul=Math.hypot(...u)||1;u=u.map(x=>x/ul);const v=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]];
    const base=[cx-w[0]*h/2,cy-w[1]*h/2,cz-w[2]*h/2],tip=[cx+w[0]*h/2,cy+w[1]*h/2,cz+w[2]*h/2], ring=[];
    for(let k=0;k<seg;k++){const t=TAU*k/seg;ring.push(base.map((q,i)=>q+r*(u[i]*Math.cos(t)+v[i]*Math.sin(t))));}
    for(let k=0;k<seg;k++){this.tri(ring[k],ring[(k+1)%seg],tip);this.tri(base,ring[(k+1)%seg],ring[k]);}
  }
  torusY(cx,cy,cz,R,r,seg=12,tube=5){
    const rows=[];for(let j=0;j<=tube;j++){const v=TAU*j/tube,row=[];for(let k=0;k<=seg;k++){const u=TAU*k/seg;row.push([cx+(R+r*Math.cos(v))*Math.cos(u),cy+r*Math.sin(v),cz+(R+r*Math.cos(v))*Math.sin(u)]);}rows.push(row);}
    for(let j=0;j<tube;j++)for(let k=0;k<seg;k++)this.quad(rows[j][k],rows[j][k+1],rows[j+1][k+1],rows[j+1][k]);
  }
  torusZ(cx,cy,cz,R,r,seg=12,tube=5){
    const rows=[];for(let j=0;j<=tube;j++){const v=TAU*j/tube,row=[];for(let k=0;k<=seg;k++){const u=TAU*k/seg;row.push([cx+(R+r*Math.cos(v))*Math.cos(u),cy+(R+r*Math.cos(v))*Math.sin(u),cz+r*Math.sin(v)]);}rows.push(row);}
    for(let j=0;j<tube;j++)for(let k=0;k<seg;k++)this.quad(rows[j][k],rows[j][k+1],rows[j+1][k+1],rows[j+1][k]);
  }
  torusX(cx,cy,cz,R,r,seg=12,tube=5){
    const rows=[];for(let j=0;j<=tube;j++){const v=TAU*j/tube,row=[];for(let k=0;k<=seg;k++){const u=TAU*k/seg;row.push([cx+r*Math.sin(v),cy+(R+r*Math.cos(v))*Math.cos(u),cz+(R+r*Math.cos(v))*Math.sin(u)]);}rows.push(row);}
    for(let j=0;j<tube;j++)for(let k=0;k<seg;k++)this.quad(rows[j][k],rows[j][k+1],rows[j+1][k+1],rows[j+1][k]);
  }
  skirt(cx,baseY,cz,rTop,rBottom,h,seg=12,waves=6){
    const top=[],bottom=[];
    for(let k=0;k<=seg;k++){const a=TAU*k/seg;top.push([cx+rTop*Math.cos(a),baseY+h,cz+rTop*Math.sin(a)]);const wave=Math.sin(a*waves);bottom.push([cx+(rBottom+.025*wave)*Math.cos(a),baseY+.025*Math.cos(a*waves*1.5),cz+(rBottom+.025*wave)*Math.sin(a)]);}
    for(let k=0;k<seg;k++)this.quad(top[k],top[k+1],bottom[k+1],bottom[k]);
  }
}

class Model {
  constructor(code,name){ this.code=code;this.name=name;this.nodes=[];this.meshes=[]; }
  node(name,parent=null,translation=[0,0,0],extras={}){ const n={name,translation,children:[],mesh:null,extras};const id=this.nodes.push(n)-1;if(parent===null)this.root=id;else this.nodes[parent].children.push(id);return id; }
  part(name,parent,material,draw,translation=[0,0,0],extras={}){const g=new Geo();draw(g);const mesh=this.meshes.push({name,material,p:g.p,n:g.n,i:g.i})-1;const id=this.node(name,parent,translation,extras);this.nodes[id].mesh=mesh;return id;}
  ellipsoid(name,parent,mat,pos,scale,seg=10,rings=6){return this.part(name,parent,mat,g=>g.sphere(0,0,0,...scale,seg,rings),pos);}
  cylinder(name,parent,mat,a,b,r1,r2=r1,seg=6){return this.part(name,parent,mat,g=>g.cylinderBetween(a,b,r1,r2,seg));}
  bounds(){let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];const walk=(id,t)=>{const n=this.nodes[id],p=t.map((x,i)=>x+(n.translation?.[i]||0));if(n.mesh!==null){const m=this.meshes[n.mesh];for(let i=0;i<m.p.length;i+=3)for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],m.p[i+a]+p[a]);hi[a]=Math.max(hi[a],m.p[i+a]+p[a]);}}for(const c of n.children)walk(c,p);};walk(this.root,[0,0,0]);return {min:lo,max:hi,size:hi.map((x,i)=>x-lo[i])};}
  triangles(){return this.meshes.reduce((s,m)=>s+m.i.length/3,0);}
}

function buildBug(){
 const m=new Model('b','Жук'),r=m.node('mob_b_beetle');
 m.ellipsoid('abdomen',r,'black',[0,.25,0],[.245,.15,.235],10,6);
 m.ellipsoid('red_armored_dome',r,'red',[0,.43,-.015],[.265,.22,.255],12,7);
 // Eight dark armor seams radiate from crown; segmented shell remains readable from above.
 for(let k=0;k<8;k++){const a=TAU*k/8;const p0=[0,.635,-.015],p1=[.255*Math.cos(a),.455,-.015+.246*Math.sin(a)];m.cylinder('shell_seam_'+(k+1),r,'seam',p0,p1,.009,.006,5);}
 m.ellipsoid('front_head',r,'black',[0,.415,.205],[.14,.135,.105],10,6);
 for(const s of [-1,1]){m.ellipsoid(s<0?'eye_L':'eye_R',r,'eyeYellow',[s*.065,.475,.285],[.034,.037,.024],8,5);}
 // Six short legs in three pairs; each is its own pivotable scene node.
 for(const [label,x,z] of [['FL',-.17,.13],['FM',-.205,0],['FR',-.17,-.13],['BL',.17,.13],['BM',.205,0],['BR',.17,-.13]]){
   const leg=m.node('leg_'+label,r,[x,.28,z],{joint:'shoulder'});
   const out=[Math.sign(x)*.065,-.075,z>=0?.075:-.075], foot=[Math.sign(x)*.105,-.16,z>=0?.12:-.12];
   m.part('leg_'+label+'_segments',leg,'black',g=>{g.cylinderBetween([0,0,0],out,.028,.021,5);g.cylinderBetween(out,foot,.021,.014,5);g.cone(foot[0],foot[1]-.018,foot[2],.025,.06,5,[Math.sign(x)*.5,-.7,z>=0?.5:-.5]);});
   m.ellipsoid('leg_'+label+'_joint',leg,'red2',[0,0,0],[.04,.04,.04],6,4);
 }
 return m;
}
function buildDrone(){
 const m=new Model('d','Дрон'),r=m.node('mob_d_drone');
 m.ellipsoid('blue_spherical_hull',r,'blue',[0,.37,0],[.235,.235,.235],12,8);
 m.ellipsoid('faceplate',r,'black',[0,.385,.205],[.145,.105,.045],10,6);
 for(const s of [-1,1])m.ellipsoid(s<0?'eye_L':'eye_R',r,'eyeBlue',[s*.058,.405,.247],[.027,.032,.018],8,5);
 m.cylinder('antenna_stem',r,'silver',[0,.57,0],[0,.665,0],.012,.008,5);
 m.ellipsoid('antenna_bead',r,'eyeBlue',[0,.681,0],[.024,.024,.024],8,5);
 // Side pods and independent vertical-axis rotors (runtime can spin rotor_L/R around local Y).
 for(const s of [-1,1]){
   const side=s<0?'L':'R';
   m.cylinder('rotor_arm_'+side,r,'silver',[s*.15,.38,0],[s*.235,.39,0],.018,.014,5);
   const rotor=m.node('rotor_'+side,r,[s*.265,.39,0],{spinAxis:'Y',role:'rotor'});
   m.part('rotor_ring_'+side,rotor,'silver',g=>g.torusY(0,0,0,.095,.018,10,4));
   m.part('rotor_hub_'+side,rotor,'black',g=>g.cylinderBetween([0,-.035,0],[0,.035,0],.032,.032,8));
   m.part('rotor_blades_'+side,rotor,'silver',g=>{g.box(0,0,0,.16,.012,.025);g.box(0,0,0,.025,.012,.16);});
   m.part('rotor_screws_'+side,rotor,'black',g=>{for(const [x,z] of [[.078,0],[-.078,0],[0,.078],[0,-.078]])g.sphere(x,.016,z,.012,.012,.012,5,3);});
 }
 m.part('side_front_nozzle',r,'nozzle',g=>{g.cylinderBetween([0,0,0],[0,0,.075],.045,.03,8);g.cylinderBetween([0,0,.075],[0,0,.09],.022,.022,8);},[.16,.32,.17]);
 return m;
}
function buildSlime(){
 const m=new Model('s','Слизень'),r=m.node('mob_s_slime');
 m.part('wavy_skirt',r,'green2',g=>g.skirt(0,.045,0,.185,.285,.16,16,7));
 m.ellipsoid('droplet_dome',r,'green',[0,.32,-.01],[.21,.285,.205],12,8);
 for(const s of [-1,1])m.ellipsoid(s<0?'eye_L':'eye_R',r,'black',[s*.066,.365,.185],[.027,.077,.018],8,6);
 m.ellipsoid('top_glint',r,'white',[-.075,.55,.075],[.055,.025,.018],8,4);
 return m;
}
function buildCutter(){
 const m=new Model('k','Кусач'),r=m.node('mob_k_cutter');
 m.part('chamfered_cube_body',r,'yellow',g=>g.bevelBox(0,.38,0,.43,.34,.40,.055));
 m.part('front_optic_rim',r,'black',g=>g.torusZ(0,.405,.202,.078,.018,12,5));
 m.ellipsoid('single_cyan_lens',r,'eyeBlue',[0,.405,.223],[.058,.058,.022],10,6);
 for(const [label,x,z] of [['FL',-.16,.145],['FR',.16,.145],['BL',-.16,-.145],['BR',.16,-.145]]){
   const leg=m.node('leg_'+label,r,[x,.34,z],{joint:'hip',limb:'articulated'});
   const dx=Math.sign(x)*.115,dz=z>=0?.095:-.095, knee=[dx,-.105,dz],toe=[Math.sign(x)*.17,-.25,z>=0?.19:-.19];
   m.part('leg_'+label+'_upper_lower',leg,'black',g=>{g.cylinderBetween([0,0,0],knee,.028,.022,6);g.cylinderBetween(knee,toe,.022,.012,6);g.cone(toe[0],toe[1]-.015,toe[2]+(z>=0?.015:-.015),.024,.075,5,[Math.sign(x)*.25,-.82,z>=0?.48:-.48]);});
   m.ellipsoid('leg_'+label+'_yellow_joint',leg,'yellow2',[0,0,0],[.044,.044,.044],7,4);
   m.ellipsoid('leg_'+label+'_knee',leg,'yellow',[...knee],[.033,.033,.033],7,4);
 }
 return m;
}
function buildBallbot(){
 const m=new Model('r','Шар-бот'),root=m.node('mob_r_ballbot');
 const ball=m.node('ball',root,[0,.33,0],{motion:'roll'});
 m.ellipsoid('segmented_steel_sphere',ball,'steel',[0,0,0],[.292,.292,.292],12,8);
 m.part('cyan_equatorial_band',ball,'stripe',g=>g.torusY(0,0,0,.294,.026,16,5));
 m.part('front_panel_seam',ball,'seam',g=>g.torusZ(0,0,.012,.287,.008,16,4));
 // Rear meridian and two short panel dividers make the shell read as assembled plates.
 m.part('side_panel_meridian',ball,'seam',g=>g.torusX(0,0,0,.288,.007,16,4));
 m.ellipsoid('single_front_eye',ball,'eyeBlue',[0,.035,.292],[.055,.055,.026],10,6);
 m.ellipsoid('eye_dark_socket',ball,'black',[0,.035,.276],[.076,.076,.025],10,6);
 return m;
}
function buildWorm(){
 const m=new Model('w','Червь'),root=m.node('mob_w_worm');
 const mound=m.node('mound',root,[0,0,0],{state:'warning',shownBeforeEmergence:true});
 m.part('sand_hill',mound,'sand',g=>g.sphere(0,.11,0,.31,.11,.29,10,4));
 m.part('hill_rim',mound,'sand2',g=>g.torusY(0,.035,0,.275,.018,10,3));
 const body=m.node('body',root,[0,0,0],{state:'emerged',toggleFromGame:true});
 // Seven overlapping low-poly rings rise from the hill; slight +Z lean presents the mouth.
 for(let j=0;j<7;j++){
   const y=.15+j*.088,z=.015+j*.018,rad=.125-j*.004;
   m.ellipsoid('body_ring_'+(j+1),body,j%2?'sand2':'sand',[0,y,z],[rad,.073,rad*.92],10,5);
   // Alternating PBR bands are the segment breaks; avoid excessive ring geometry.
 }
 const my=.75,mz=.14;
 m.ellipsoid('open_mouth_dark_cavity',body,'mouth',[0,my,mz+.006],[.112,.112,.036],12,7);
 m.part('mouth_lip_ring',body,'sand2',g=>g.torusZ(0,my,mz+.025,.112,.022,10,4));
 for(let k=0;k<8;k++){
   const a=TAU*k/8,x=.096*Math.cos(a),y=my+.096*Math.sin(a);
   m.part('mouth_tooth_'+String(k+1).padStart(2,'0'),body,'tooth',g=>g.cone(0,0,0,.018,.058,5,[Math.cos(a)*.42,Math.sin(a)*.42,.82]),[x,y,mz+.055]);
 }
 return m;
}

function buildGlb(model){
 const binParts=[],views=[],accessors=[];let binLength=0;
 const addView=(bytes,target)=>{const pad=(4-bytes.length%4)%4;if(pad)bytes=Buffer.concat([bytes,Buffer.alloc(pad)]);const v={buffer:0,byteOffset:binLength,byteLength:bytes.length};if(target)v.target=target;views.push(v);binParts.push(bytes);binLength+=bytes.length;return views.length-1;};
 const addAccessor=(arr,type,components,target,minmax=false)=>{const b=Buffer.alloc(arr.length*4);for(let i=0;i<arr.length;i++)b.writeFloatLE(arr[i],i*4);const view=addView(b,target);const a={bufferView:view,componentType:5126,count:arr.length/components,type};if(minmax){const mins=Array(components).fill(Infinity),maxs=Array(components).fill(-Infinity);for(let i=0;i<arr.length;i++) {const c=i%components;mins[c]=Math.min(mins[c],arr[i]);maxs[c]=Math.max(maxs[c],arr[i]);}a.min=mins;a.max=maxs;}accessors.push(a);return accessors.length-1;};
 const meshes=[];
 for(const mesh of model.meshes){
   // Weld only identical position+flat-normal pairs; edges stay hard-shaded.
   const map=new Map(),p=[],n=[],ix=[];
   for(let t=0;t<mesh.i.length;t++){
     const src=mesh.i[t],q=src*3,vals=[mesh.p[q],mesh.p[q+1],mesh.p[q+2],mesh.n[q],mesh.n[q+1],mesh.n[q+2]];
     const key=vals.map(v=>Math.round(v*1e6)).join(',');let dst=map.get(key);
     if(dst===undefined){dst=p.length/3;map.set(key,dst);p.push(...vals.slice(0,3));n.push(...vals.slice(3));}
     ix.push(dst);
   }
   if(p.length/3>65535)throw new Error(`${mesh.name}: too many indexed vertices`);
   const pos=addAccessor(p,'VEC3',3,34962,true);
   const nb=Buffer.alloc(n.length*2);n.forEach((v,i)=>nb.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(v*32767))),i*2));
   const nv=addView(nb,34962),nor=accessors.push({bufferView:nv,componentType:5122,normalized:true,count:n.length/3,type:'VEC3'})-1;
   const ib=Buffer.alloc(ix.length*2);ix.forEach((x,i)=>ib.writeUInt16LE(x,i*2));const iv=addView(ib,34963);const ia=accessors.push({bufferView:iv,componentType:5123,count:ix.length,type:'SCALAR'})-1;
   meshes.push({name:mesh.name,primitives:[{attributes:{POSITION:pos,NORMAL:nor},indices:ia,material:Object.keys(M).indexOf(mesh.material),mode:4}]});
 }
 const mats=Object.values(M).map(x=>{const p={baseColorFactor:x.color,metallicFactor:x.metal,roughnessFactor:x.rough};if(x.emissive){p.emissiveFactor=x.emissive;}const o={name:x.name,pbrMetallicRoughness:p};if(x.emissive)o.emissiveFactor=x.emissive;if(x.strength)o.extensions={'KHR_materials_emissive_strength':{emissiveStrength:x.strength}};return o;});
 const nodes=model.nodes.map(n=>{const o={name:n.name,translation:n.translation,children:n.children};if(n.mesh!==null)o.mesh=n.mesh;if(Object.keys(n.extras||{}).length)o.extras=n.extras;return o;});
 const gltf={asset:{version:'2.0',generator:'SupaFlex procedural low-poly mobs (pure Node.js)'},extensionsUsed:['KHR_materials_emissive_strength'],scene:0,scenes:[{name:'SupaFlex '+model.name,nodes:[model.root]}],nodes,meshes,materials:mats,accessors,bufferViews:views,buffers:[{byteLength:binLength}]};
 let json=Buffer.from(JSON.stringify(gltf));const jp=(4-json.length%4)%4;if(jp)json=Buffer.concat([json,Buffer.alloc(jp,0x20)]);let binary=Buffer.concat(binParts);const bp=(4-binary.length%4)%4;if(bp)binary=Buffer.concat([binary,Buffer.alloc(bp)]);
 const total=12+8+json.length+8+binary.length;const out=Buffer.alloc(total);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(total,8);out.writeUInt32LE(json.length,12);out.writeUInt32LE(0x4e4f534a,16);json.copy(out,20);const bo=20+json.length;out.writeUInt32LE(binary.length,bo);out.writeUInt32LE(0x004e4942,bo+4);binary.copy(out,bo+8);return out;
}

const builders=[buildBug,buildDrone,buildSlime,buildCutter,buildBallbot,buildWorm];
fs.mkdirSync(OUT,{recursive:true});
const rows=[];
for(const build of builders){const model=build(),buffer=buildGlb(model),file=path.join(OUT,`supaflex_mob_${model.code}.glb`),bounds=model.bounds();
  if(model.triangles()>1500)throw new Error(`${file}: ${model.triangles()} triangles exceeds 1500`);
  const maxH=model.code==='w'?.9:.7;
  if(bounds.min[1]<-1e-5||bounds.size[0]>.8001||bounds.size[2]>.8001||bounds.size[1]>maxH+.0001)throw new Error(`${file}: bounds out of spec ${JSON.stringify(bounds)}`);
  if(buffer.length>100*1024)throw new Error(`${file}: ${buffer.length} bytes exceeds 100 KiB`);
  fs.writeFileSync(file,buffer);rows.push({file:path.basename(file),triangles:model.triangles(),bounds:bounds.size.map(x=>Number(x.toFixed(3))),bytes:buffer.length});
}
console.log(`SupaFlex mob GLBs → ${OUT}`);
console.log('file                          triangles    bounds X×Y×Z       bytes');
for(const r of rows)console.log(`${r.file.padEnd(30)} ${String(r.triangles).padStart(5)}        ${r.bounds.map(x=>x.toFixed(3)).join(' × ').padEnd(19)} ${String(r.bytes).padStart(6)}`);
