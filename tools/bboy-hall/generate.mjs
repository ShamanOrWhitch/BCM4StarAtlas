#!/usr/bin/env node
/** Procedural, closed B-boy training room. Pure Node.js; no packages or network. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const outPath=path.resolve(process.argv[2]||path.join(here,'../../mini-sim/first-planet/mesh/library/bboy_hall/bboy_room.glb'));
const W=12,D=10,H=4.5;
const MAT={
  floor:{base:[.25,.29,.32,1],metal:.12,rough:.62},
  mat:{base:[.035,.10,.16,1],metal:.08,rough:.72},
  wall:{base:[.34,.37,.38,1],metal:.08,rough:.84},
  trim:{base:[.19,.25,.29,1],metal:.72,rough:.28},
  wood:{base:[.42,.24,.11,1],metal:0,rough:.7},
  led:{base:[.08,.8,1,1],em:[.05,.72,1],strength:2.8,metal:.05,rough:.25},
  ceiling:{base:[.12,.16,.2,1],metal:.28,rough:.65},
  stickers:{base:[1,1,1,1],metal:0,rough:.8},
};
class Builder{constructor(name){this.name=name;this.pos=[];this.norm=[];this.uv=[];this.idx=[];} tri(a,b,c,n,ua,ub,uc){for(const [p,u] of [[a,ua],[b,ub],[c,uc]]){this.idx.push(this.pos.length/3);this.pos.push(...p);this.norm.push(...n);this.uv.push(...u);}} quad(a,b,c,d,n,uv=[ [0,0],[1,0],[1,1],[0,1] ]){this.tri(a,b,c,n,uv[0],uv[1],uv[2]);this.tri(a,c,d,n,uv[0],uv[2],uv[3]);}}
const objs=new Map();
function builder(object,material){if(!objs.has(object))objs.set(object,new Map());const m=objs.get(object);if(!m.has(material))m.set(material,new Builder(`${object}_${material}`));return m.get(material);}
function quad(o,m,a,b,c,d,n,uv){builder(o,m).quad(a,b,c,d,n,uv);}
function planeX(o,m,x,y0,y1,z0,z1,n,uvScaleU=1,uvScaleV=1){const uv=[[0,0],[uvScaleU,0],[uvScaleU,uvScaleV],[0,uvScaleV]];if(n[0]>0)quad(o,m,[x,y0,z1],[x,y0,z0],[x,y1,z0],[x,y1,z1],n,[uv[1],uv[0],uv[3],uv[2]]);else quad(o,m,[x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0],n,uv);}
function planeZ(o,m,z,x0,x1,y0,y1,n,uvScaleU=1,uvScaleV=1){const uv=[[0,0],[uvScaleU,0],[uvScaleU,uvScaleV],[0,uvScaleV]];if(n[2]<0)quad(o,m,[x1,y0,z],[x0,y0,z],[x0,y1,z],[x1,y1,z],n,[uv[1],uv[0],uv[3],uv[2]]);else quad(o,m,[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],n,uv);}
function box(o,m,cx,cy,cz,sx,sy,sz,uvScale=1){const x=sx/2,y=sy/2,z=sz/2;const v=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]].map(q=>[q[0]+cx,q[1]+cy,q[2]+cz]);const f=[[0,3,2,1,[0,0,-1]],[4,5,6,7,[0,0,1]],[0,1,5,4,[0,-1,0]],[1,2,6,5,[1,0,0]],[2,3,7,6,[0,1,0]],[3,0,4,7,[-1,0,0]]];for(const [a,b,c,d,n] of f)builder(o,m).quad(v[a],v[b],v[c],v[d],n,[[0,0],[sx*uvScale,0],[sx*uvScale,sy*uvScale],[0,sy*uvScale]]);}
function cylinderY(o,m,cx,y0,cz,y1,r,seg=10){const g=builder(o,m);for(let k=0;k<seg;k++){const a=2*Math.PI*k/seg,b=2*Math.PI*(k+1)/seg;const p0=[cx+r*Math.cos(a),y0,cz+r*Math.sin(a)],p1=[cx+r*Math.cos(b),y0,cz+r*Math.sin(b)],p2=[cx+r*Math.cos(b),y1,cz+r*Math.sin(b)],p3=[cx+r*Math.cos(a),y1,cz+r*Math.sin(a)],n=[Math.cos((a+b)/2),0,Math.sin((a+b)/2)];g.quad(p0,p1,p2,p3,n);g.tri([cx,y0,cz],p1,p0,[0,-1,0],[.5,.5],[1,1],[0,1]);g.tri([cx,y1,cz],p3,p2,[0,1,0],[.5,.5],[0,0],[1,0]);}}
// Floor: exactly 12 x 10 m, one metre per UV repeat; Y=0.
quad('floor','floor',[-6,0,-5],[-6,0,5],[6,0,5],[6,0,-5],[0,1,0],[[0,0],[0,10],[12,10],[12,0]]);
// Dance mat is a distinct, swappable node and image map (the full 6 x 6 m mat is one UV tile).
quad('mat','mat',[-3,.012,-3],[-3,.012,3],[3,.012,3],[3,.012,-3],[0,1,0],[[0,0],[0,1],[1,1],[1,0]]);
// Closed interior shell: only room-facing surfaces; there is deliberately no outside world/windows.
planeZ('walls','wall',-5,-6,6,0,H,[0,0,1],12,H);planeZ('walls','wall',5,-6,6,0,H,[0,0,-1],12,H);
planeX('walls','wall',-6,0,H,-5,5,[1,0,0],10,H);planeX('walls','wall',6,0,H,-5,5,[-1,0,0],10,H);
quad('ceiling','ceiling',[-6,H,-5],[6,H,-5],[6,H,5],[-6,H,5],[0,-1,0],[[0,0],[12,0],[12,10],[0,10]]);
// Steel perimeter rails, corner guards, wall-panel seams, and kick plates.
for(const x of [-5.94,0,5.94]){box('trim','trim',x,2.25,-4.94,.09,4.38,.1);box('trim','trim',x,2.25,4.94,.09,4.38,.1);}
for(const z of [-4.94,0,4.94]){box('trim','trim',-5.94,2.25,z,.1,4.38,.09);box('trim','trim',5.94,2.25,z,.1,4.38,.09);}
for(const z of [-4.94,4.94]){box('trim','trim',0,.18,z,11.88,.36,.11);box('trim','trim',0,4.38,z,11.88,.12,.12);box('trim','trim',0,2.5,z,11.88,.045,.08);}
for(const x of [-5.94,5.94]){box('trim','trim',x,.18,0,.11,.36,9.88);box('trim','trim',x,4.38,0,.12,.12,9.88);box('trim','trim',x,2.5,0,.08,.045,9.88);}
// Mirror wall on the north end: a reflective trim-metal sheet, framed; separate semantic node.
box('mirror','trim',0,2.15,-4.885,8.8,2.25,.035);
for(const x of [-4.45,4.45])box('mirror','trim',x,2.15,-4.83,.10,2.42,.12);
for(const y of [1.0,3.30])box('mirror','trim',0,y,-4.83,8.95,.09,.12);
// Ballet barre: two feet and a continuous horizontal rail in front of mirror.
for(const x of [-3.85,3.85]){box('mirror','trim',x,1.06,-4.1,.07,.74,.07);cylinderY('mirror','trim',x,.72,-4.1,1.43,.045,12);}
// LED strips around the lower perimeter and in roof fixtures (emissive mesh; no point lights).
for(const z of [-4.82,4.82])box('led','led',0,.26,z,11.55,.075,.035);
for(const x of [-5.82,5.82])box('led','led',x,.26,0,.035,.075,9.55);
// Ceiling trusses and tube-lamp housings.
for(const z of [-3.6,0,3.6]){box('ceiling','trim',0,4.19,z,11.6,.16,.17);box('ceiling','led',0,4.04,z,8.6,.045,.075);}
for(const x of [-4.7,4.7])box('ceiling','trim',x,4.18,0,.15,.16,9.3);
for(const z of [-2.2,2.2])for(const x of [-4.5,0,4.5])box('ceiling','led',x,4.02,z,1.3,.04,.045);
// Wooden benches, slatted tops and legs.
function bench(cx,cz,len){for(let k=0;k<4;k++)box('props','wood',cx,0.49,cz+(k-1.5)*.115,len,.085,.095);for(const x of [cx-len*.39,cx+len*.39]){box('props','trim',x,.25,cz,.11,.48,.43);box('props','wood',x,.43,cz,.24,.08,.55);}}
bench(-3.7,-1.2,2.25);bench(3.7,-1.2,2.25);
// Three road cases: rigid corners, handles and lid seams.
function crate(x,z,w=1.0,h=.82,d=.72){box('props','wall',x,h/2+.025,z,w,h,d);for(const sx of [-1,1])for(const sz of [-1,1])box('props','trim',x+sx*(w/2-.045),h/2+.025,z+sz*(d/2-.045),.07,h+.02,.07);box('props','trim',x,h+.05,z,w+.03,.07,d+.03);box('props','trim',x,h*.59,z-d/2-.012,.34,.10,.04);box('props','wood',x,h*.80,z,w*.58,.035,.035);}
crate(-4.55,2.9,.95,.82,.75);crate(4.55,2.9,.95,.82,.75);crate(4.9,-1.4,.85,.65,.65);
// Speaker props, two stacks; stylized grilles, no audio source.
function speaker(x,z,y=0){for(let level=0;level<2;level++){const cy=y+level*.92+.46;box('props','ceiling',x,cy,z,.72,.88,.55);for(const r of [.19,.105])cylinderY('props','trim',x,cy-.03,z+.281,cy+.03,r,16);box('props','trim',x,cy-.35,z+.286,.48,.035,.025);}}
speaker(-5.15,1.55);speaker(5.15,1.55);
// DJ booth and console on a low podium against the south wall.
box('props','trim',0,.18,4.12,3.9,.36,1.25);box('props','wood',0,.62,4.0,3.55,.52,.75);box('props','trim',0,.93,3.90,3.65,.12,.88);
box('props','wall',0,1.14,3.92,3.25,.27,.62);box('props','trim',0,1.30,3.92,3.12,.045,.52);
for(let k=0;k<8;k++){const x=-1.32+k*.38;cylinderY('props','trim',x,1.325,3.76,1.39,.085,10);box('props','led',x,1.34,4.09,.12,.025,.08);}
for(const x of [-1.35,1.35])box('props','wall',x,1.49,4.03,.68,.10,.42);
// Four separate sticker panels, each points at a tile in the 4x2 1024x512 atlas.
function stickerPanel(o,cx,cy,cz,axis,index,w=1.42,h=1.27){const col=index%4,row=Math.floor(index/4),u0=col/4,u1=(col+1)/4,vTop=1-row/2,vBot=1-(row+1)/2;const uv=[[u0,vBot],[u1,vBot],[u1,vTop],[u0,vTop]];let a,b,c,d,n;if(axis==='z'){a=[cx-w/2,cy-h/2,cz];b=[cx+w/2,cy-h/2,cz];c=[cx+w/2,cy+h/2,cz];d=[cx-w/2,cy+h/2,cz];n=[0,0,1];}else{a=[cx,cy-h/2,cz-w/2];b=[cx,cy-h/2,cz+w/2];c=[cx,cy+h/2,cz+w/2];d=[cx,cy+h/2,cz-w/2];n=[-1,0,0];}quad(o,'stickers',a,b,c,d,n,uv);if(axis==='z'){for(const sy of [-1,1])box(o,'trim',cx,cy+sy*(h/2+.025),cz+.035,w+.07,.05,.06);for(const sx of [-1,1])box(o,'trim',cx+sx*(w/2+.025),cy,cz+.035,.05,h,.06);}else{const ix=cx-.035;for(const sy of [-1,1])box(o,'trim',ix,cy+sy*(h/2+.025),cz,.06,.05,w+.07);for(const sz of [-1,1])box(o,'trim',ix,cy,cz+sz*(w/2+.025),.06,h,.05);}}
stickerPanel('sticker_panels',-3.7,2.95,-4.89,'z',0);stickerPanel('sticker_panels',-1.75,2.95,-4.89,'z',1);stickerPanel('sticker_panels',5.89,2.9,-2.0,'x',2);stickerPanel('sticker_panels',5.89,2.9,1.0,'x',3);
// A little wall-mounted bench-side equipment, kept below ceiling and inside bounds.
for(const x of [-5.88,5.88]){box('props','wall',x,1.95,-1.0,.10,.45,.72);box('props','led',x+(x<0?.06:-.06),2.12,-1.0,.025,.06,.26);}

// Convert object/material builders to GLB buffers.
const binary=[],views=[],accessors=[],meshes=[],nodes=[];let byteOffset=0;
function addView(b,target){const pad=(4-b.length%4)%4;if(pad)b=Buffer.concat([b,Buffer.alloc(pad)]);const view={buffer:0,byteOffset,byteLength:b.length,...(target?{target}:{})};views.push(view);binary.push(b);byteOffset+=b.length;return views.length-1;}
function addFloat(values,type,size,bounds=false){const b=Buffer.alloc(values.length*4);values.forEach((x,i)=>b.writeFloatLE(x,i*4));const v=addView(b,34962),a={bufferView:v,componentType:5126,count:values.length/size,type};if(bounds){a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);values.forEach((x,i)=>{const k=i%size;a.min[k]=Math.min(a.min[k],x);a.max[k]=Math.max(a.max[k],x);});}accessors.push(a);return accessors.length-1;}
function addIndices(values){const use16=values.length?Math.max(...values)<65536:true,b=Buffer.alloc(values.length*(use16?2:4));values.forEach((x,i)=>use16?b.writeUInt16LE(x,i*2):b.writeUInt32LE(x,i*4));const v=addView(b,34963);accessors.push({bufferView:v,componentType:use16?5123:5125,count:values.length,type:'SCALAR'});return accessors.length-1;}
for(const [object,byMat] of objs){const primitives=[];let triCount=0;for(const [mat,g] of byMat){if(!g.idx.length)continue;const pos=addFloat(g.pos,'VEC3',3,true),nor=addFloat(g.norm,'VEC3',3),uv=addFloat(g.uv,'VEC2',2),ind=addIndices(g.idx);primitives.push({attributes:{POSITION:pos,NORMAL:nor,TEXCOORD_0:uv},indices:ind,material:Object.keys(MAT).indexOf(mat),mode:4});triCount+=g.idx.length/3;}if(!primitives.length)continue;const mesh=meshes.push({name:object,primitives})-1;nodes.push({name:object,mesh,children:[]});}
// Material and node order: one room root, with swappable mat and mirror child nodes.
const rootNode={name:'bboy_room',children:[]};nodes.unshift(rootNode);rootNode.children=nodes.slice(1).map((_,i)=>i+1);
const materials=Object.entries(MAT).map(([name,m])=>{const out={name,pbrMetallicRoughness:{baseColorFactor:m.base,metallicFactor:m.metal,roughnessFactor:m.rough}};if(m.em){out.emissiveFactor=m.em;out.extensions={'KHR_materials_emissive_strength':{emissiveStrength:m.strength}};}return out;});
const doc={asset:{version:'2.0',generator:'BBoy Hall procedural room · pure Node.js'},extensionsUsed:['KHR_materials_emissive_strength'],scene:0,scenes:[{name:'bboy_hall',nodes:[0]}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:byteOffset}]};
const json=Buffer.from(JSON.stringify(doc)),jp=json.length%4?Buffer.concat([json,Buffer.alloc(4-json.length%4,32)]):json,bin=Buffer.concat(binary),bp=bin.length%4?Buffer.concat([bin,Buffer.alloc(4-bin.length%4)]):bin,total=12+8+jp.length+8+bp.length,glb=Buffer.alloc(total);glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(total,8);glb.writeUInt32LE(jp.length,12);glb.writeUInt32LE(0x4e4f534a,16);jp.copy(glb,20);let at=20+jp.length;glb.writeUInt32LE(bp.length,at);glb.writeUInt32LE(0x004e4942,at+4);bp.copy(glb,at+8);
fs.mkdirSync(path.dirname(outPath),{recursive:true});fs.writeFileSync(outPath,glb);
const triangles=accessors.filter(a=>a.type==='SCALAR').reduce((sum,a)=>sum+a.count/3,0);
console.log(`Wrote ${outPath}`);console.log(`Room ${W} × ${D} × ${H} m; material names: ${Object.keys(MAT).join(', ')}; triangles: ${triangles}; GLB bytes: ${glb.length}`);
