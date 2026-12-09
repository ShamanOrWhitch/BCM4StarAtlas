#!/usr/bin/env node
/** Deterministic low-poly planet foliage/landmark GLBs. Pure Node.js, no packages/network.
 * Usage: node tools/planet-props/generate.mjs <id> [seed] [output-dir]
 * ids: first, akenat, ioki, pearce, fable, opus. Default output: mesh/library/planet_<id>.
 * Y-up; floor y=0. Every exported object uses a single mesh with primitives merged by material.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=path.resolve(HERE,'../..');
const id=(process.argv[2]||'').toLowerCase();
const allowed=['first','akenat','ioki','pearce','fable','opus'];
if(!allowed.includes(id)){console.error(`Usage: node tools/planet-props/generate.mjs <${allowed.join('|')}> [seed] [output-dir]`);process.exit(2);}
const seedArg=process.argv[3]||id;let seed=2166136261;for(const c of seedArg){seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;}
function rand(){seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
const palettes={
 first:{stone:'#8a4038',dark:'#56302d',sand:'#e3924e',green:'#3f7d68',leaf:'#577c51',accent:'#ffbd55',glow:'#ff7a3a',trim:'#5d3532'},
 akenat:{stone:'#493b75',dark:'#211b42',sand:'#32275d',green:'#3d9e9c',leaf:'#6356a1',accent:'#4df6dc',glow:'#8e5aff',trim:'#211d49'},
 ioki:{stone:'#81452f',dark:'#3d2724',sand:'#b4552f',green:'#7d5b45',leaf:'#835037',accent:'#d8874f',glow:'#ef7138',trim:'#302525'},
 pearce:{stone:'#707066',dark:'#45483d',sand:'#dac89c',green:'#4c8a3a',leaf:'#3c7336',accent:'#9cbf5a',glow:'#e9be62',trim:'#74644b'},
 fable:{stone:'#3a2f63',dark:'#242043',sand:'#4a5f7a',green:'#2f9c7c',leaf:'#4db57b',accent:'#83eed0',glow:'#c19bff',trim:'#d6c3a1'},
 opus:{stone:'#a79d89',dark:'#4a5148',sand:'#d9cbb0',green:'#35523d',leaf:'#274331',accent:'#bd9356',glow:'#d8b77a',trim:'#7e766a'}
};
const P=palettes[id];
const C={};for(const [k,v]of Object.entries(P))C[k]=hex(v);
function hex(s){return [parseInt(s.slice(1,3),16)/255,parseInt(s.slice(3,5),16)/255,parseInt(s.slice(5,7),16)/255,1];}
const mats={};for(const [k,color]of Object.entries(C)){mats[k]={name:k,color,rough:k==='glow'?.27:.78,metal:k==='trim'?.42:.04,emissive:k==='glow'?color.slice(0,3).map(x=>x*.55):[0,0,0]};}
const TAU=Math.PI*2;
class Geo{
 constructor(){this.p=[];this.n=[];this.i=[];}
 tri(a,b,c){let u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;n=n.map(x=>x/l);let i=this.p.length/3;for(const q of [a,b,c]){this.p.push(...q);this.n.push(...n);}this.i.push(i,i+1,i+2);}
 quad(a,b,c,d){this.tri(a,b,c);this.tri(a,c,d);}
 box(cx,cy,cz,sx,sy,sz){let x=sx/2,y=sy/2,z=sz/2,v=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]].map(q=>[q[0]+cx,q[1]+cy,q[2]+cz]);[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].forEach(f=>this.quad(...f.map(j=>v[j])));}
 sphere(cx,cy,cz,rx,ry,rz,seg=10,rings=6){let rows=[];for(let j=0;j<=rings;j++){let v=-Math.PI/2+Math.PI*j/rings,row=[];for(let k=0;k<=seg;k++){let u=TAU*k/seg;row.push([cx+rx*Math.cos(v)*Math.cos(u),cy+ry*Math.sin(v),cz+rz*Math.cos(v)*Math.sin(u)]);}rows.push(row);}for(let j=0;j<rings;j++)for(let k=0;k<seg;k++)this.quad(rows[j][k],rows[j][k+1],rows[j+1][k+1],rows[j+1][k]);}
 cylinder(a,b,r1,r2=r1,seg=8){let d=b.map((x,i)=>x-a[i]),l=Math.hypot(...d)||1,w=d.map(x=>x/l),h=Math.abs(w[1])<.9?[0,1,0]:[1,0,0],u=[w[1]*h[2]-w[2]*h[1],w[2]*h[0]-w[0]*h[2],w[0]*h[1]-w[1]*h[0]],ul=Math.hypot(...u)||1;u=u.map(x=>x/ul);let v=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]],lo=[],hi=[];for(let k=0;k<seg;k++){let t=TAU*k/seg,off=u.map((x,i)=>r1*(x*Math.cos(t)+v[i]*Math.sin(t))),off2=u.map((x,i)=>r2*(x*Math.cos(t)+v[i]*Math.sin(t)));lo.push(a.map((x,i)=>x+off[i]));hi.push(b.map((x,i)=>x+off2[i]));}for(let k=0;k<seg;k++)this.quad(lo[k],lo[(k+1)%seg],hi[(k+1)%seg],hi[k]);for(let k=1;k<seg-1;k++){this.tri(a,lo[k+1],lo[k]);this.tri(b,hi[k],hi[k+1]);}}
 cone(cx,cy,cz,r,h,seg=8,axis=[0,1,0]){let len=Math.hypot(...axis)||1,w=axis.map(x=>x/len),helper=Math.abs(w[1])<.9?[0,1,0]:[1,0,0],u=[w[1]*helper[2]-w[2]*helper[1],w[2]*helper[0]-w[0]*helper[2],w[0]*helper[1]-w[1]*helper[0]],ul=Math.hypot(...u)||1;u=u.map(x=>x/ul);let v=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]],center=[cx,cy,cz],base=center.map((x,i)=>x-w[i]*h/2),tip=center.map((x,i)=>x+w[i]*h/2),ring=[];for(let k=0;k<seg;k++){let a=TAU*k/seg;ring.push(base.map((x,i)=>x+r*(u[i]*Math.cos(a)+v[i]*Math.sin(a))));}for(let k=0;k<seg;k++){this.tri(ring[k],ring[(k+1)%seg],tip);this.tri(base,ring[(k+1)%seg],ring[k]);}}
 torus(cx,cy,cz,R,r,seg=14,tube=5){let rows=[];for(let j=0;j<=tube;j++){let v=TAU*j/tube,row=[];for(let k=0;k<=seg;k++){let u=TAU*k/seg;row.push([cx+(R+r*Math.cos(v))*Math.cos(u),cy+r*Math.sin(v),cz+(R+r*Math.cos(v))*Math.sin(u)]);}rows.push(row);}for(let j=0;j<tube;j++)for(let k=0;k<seg;k++)this.quad(rows[j][k],rows[j][k+1],rows[j+1][k+1],rows[j+1][k]);}
}
class Model{constructor(name,height){this.name=name;this.height=height;this.parts={};}g(mat){return this.parts[mat]||(this.parts[mat]=new Geo());}box(m,...a){this.g(m).box(...a);}sphere(m,...a){this.g(m).sphere(...a);}cyl(m,...a){this.g(m).cylinder(...a);}cylinder(a,b,r1,r2=r1,seg=8,mat='trim'){this.g(mat).cylinder(a,b,r1,r2,seg);}cone(m,...a){this.g(m).cone(...a);}torus(m,...a){this.g(m).torus(...a);}triangles(){return Object.values(this.parts).reduce((s,g)=>s+g.i.length/3,0);}bounds(){let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const g of Object.values(this.parts))for(let k=0;k<g.p.length;k+=3)for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],g.p[k+a]);hi[a]=Math.max(hi[a],g.p[k+a]);}return {lo,hi};}}
const seg=(m,a,b,r,mat='trim',r2=r)=>m.cyl(mat,a,b,r,r2,7);
function plant(typ,h){const m=new Model(typ,h),R=rand;
 const crystal=(x,z,hh,r,mat='glow')=>m.cone(mat,x,hh/2,z,r,hh,6);
 if(id==='akenat'){
  if(typ==='tall'){seg(m,[0,.04,0],[0,1.62,0],.16,'dark',.09);m.sphere('stone',0,1.58,0,.19,.13,.19,9,5);m.sphere('glow',0,2.02,0,.78,.58,.74,12,7);m.torus('accent',0,1.78,0,.62,.032,14,4);for(let i=0;i<9;i++){let a=TAU*i/9,r=.48*R();m.sphere('accent',Math.cos(a)*r,2.2+R()*.25,Math.sin(a)*r,.052,.032,.052,6,4);}}
  if(typ==='rock'){m.sphere('stone',0,.54,0,.67,.52,.62,9,5);for(let i=0;i<5;i++){let a=TAU*i/5;seg(m,[.58*Math.cos(a),.38,.54*Math.sin(a)],[.36*Math.cos(a+.24),.73,.34*Math.sin(a+.24)],.025,'glow',.012);}}
  if(typ==='small'){crystal(-.23,-.08,.79,.18,'glow');crystal(.08,.11,1.15,.17,'accent');crystal(.27,-.12,.64,.13,'leaf');crystal(-.02,-.3,.48,.11,'glow');}
  if(typ==='shrub'){for(let i=0;i<7;i++){let a=TAU*i/7,r=.23+R()*.12,x=Math.cos(a)*r,z=Math.sin(a)*r;seg(m,[0,.08,0],[x,.56+R()*.2,z],.018,'leaf',.009);m.sphere(i%2?'accent':'glow',x,.55+R()*.2,z,.17,.055,.075,7,4);}}
 }
 if(id==='ioki'){
  if(typ==='tall'){m.cylinder([0,.03,0],[0,2.42,0],.13,.064,7);m.cylinder([0,.24,0],[0,.24,0],.34,.34,8);for(let y of [.52,1.05,1.57,2.12])m.torus('trim',0,y,0,.13,.025,8,3);seg(m,[-.42,2.27,0],[.42,2.27,0],.035,'trim');seg(m,[0,2.45,0],[0,2.59,0],.025,'accent');m.sphere('glow',0,2.6,0,.045,.045,.045,6,4);}
  if(typ==='rock'){m.sphere('stone',0,.57,0,.69,.53,.6,8,5);for(let i=0;i<4;i++){let a=TAU*i/4;seg(m,[.5*Math.cos(a),.25,.48*Math.sin(a)],[.25*Math.cos(a+.5),.86,.22*Math.sin(a+.5)],.018,'accent',.009);}}
  if(typ==='small'){for(let i=0;i<7;i++){let a=TAU*i/7,x=Math.cos(a)*(.15+R()*.18),z=Math.sin(a)*(.15+R()*.18);let sx=.13+R()*.14,sy=.12+R()*.1;m.box('trim',x,.22+R()*.16,z,sx,sy,.16+R()*.08);}}
  if(typ==='shrub'){for(let i=0;i<9;i++){let a=TAU*i/9,r=.23+R()*.1,x=Math.cos(a)*r,z=Math.sin(a)*r,hh=.48+R()*.3;seg(m,[0,.06,0],[x,hh,z],.014,'dark',.007);seg(m,[x*.65,hh*.65,z*.65],[x*1.28,hh*.56,z*1.28],.012,'trim',.006);m.sphere('accent',x,hh,z,.035,.025,.035,5,3);}}
 }
 if(id==='pearce'){
  if(typ==='tall'){m.cylinder([0,.02,0],[0,2.55,0],.11,.035,7);for(let i=0;i<4;i++){let y=.54+i*.51,r=.61-i*.125;m.cone('green',0,y+r/2,0,r,y,9);}}
  if(typ==='rock'){m.sphere('stone',0,.55,0,.68,.53,.63,8,5);m.sphere('dark',-.13,.85,.08,.32,.15,.27,7,4);}
  if(typ==='small'){m.sphere('green',0,.24,0,.49,.23,.4,9,5);for(let i=0;i<5;i++){let a=TAU*i/5,x=Math.cos(a)*(.22+R()*.1),z=Math.sin(a)*(.22+R()*.1);m.sphere('leaf',x,.42,z,.16,.12,.15,7,4);m.sphere('accent',x,.52,z,.055,.055,.055,6,4);}}
  if(typ==='shrub'){for(const [x,z,s] of [[0,0,.30],[-.22,.03,.22],[.2,-.05,.23],[.04,.21,.2]])m.sphere('green',x,.28,z,s,.28,s*.85,8,5);}
 }
 if(id==='fable'){
  if(typ==='tall'){m.cylinder([0,.03,0],[0,1.48,0],.12,.16,7);for(const [x,z] of [[-.28,0],[.25,.08],[0,-.24]])seg(m,[0,1.1,0],[x,1.64,z],.07,'trim',.04);for(const [x,y,z,r] of [[0,1.9,0,.52],[-.38,1.94,.04,.39],[.34,2.06,-.06,.41],[.03,2.27,.25,.32],[.12,2.31,-.25,.31]])m.sphere('leaf',x,y,z,r,r*.74,r,9,5);m.sphere('glow',-.2,2.14,.28,.06,.06,.06,6,4);}
  if(typ==='rock'){m.sphere('stone',0,.5,0,.62,.48,.56,8,5);for(const [x,z] of [[-.22,.12],[.23,-.17],[.08,.28]])m.sphere('green',x,.82,z,.22,.08,.18,7,4);}
  if(typ==='small'){seg(m,[0,.04,0],[0,.52,0],.045,'green',.025);for(let i=0;i<7;i++){let a=TAU*i/7;m.sphere(i%2?'accent':'glow',Math.cos(a)*.24,.78,Math.sin(a)*.24,.16,.065,.11,7,4);}m.sphere('accent',0,.78,0,.15,.15,.15,8,5);m.sphere('glow',0,.81,.01,.055,.055,.055,6,4);}
  if(typ==='shrub'){for(let i=0;i<8;i++){let a=TAU*i/8,x=Math.cos(a)*.32,z=Math.sin(a)*.32;m.cone('stone',x,.28,z,.09,.48,6);m.sphere('accent',x,.43,z,.075,.08,.075,6,4);}m.sphere('green',0,.08,0,.47,.08,.47,10,4);}
 }
 if(id==='opus'){
  if(typ==='tall'){m.cylinder([0,.02,0],[0,2.57,0],.09,.025,6);for(let i=0;i<5;i++){let y=.45+i*.42,r=.49-i*.082;m.cone('dark',0,y+r*.9,0,r,y+r*.9,8);}}
  if(typ==='rock'){m.box('stone',0,.46,0,1.15,.92,.86);m.box('sand',-.05,.91,.04,.82,.14,.7);m.box('dark',.1,.16,.04,1.03,.12,.78);}
  if(typ==='small'){for(const [x,z,s]of [[0,0,.4],[-.28,.07,.25],[.25,-.12,.27]])m.sphere('green',x,.17,z,s,.16,s*.85,8,4);for(let i=0;i<6;i++){let a=TAU*i/6;m.sphere('leaf',Math.cos(a)*.22,.35,Math.sin(a)*.19,.07,.07,.065,5,3);}}
  if(typ==='shrub'){for(let i=0;i<12;i++){let a=TAU*i/12,x=Math.cos(a)*(.17+R()*.13),z=Math.sin(a)*(.17+R()*.13);seg(m,[0,.04,0],[x,.56+R()*.25,z],.017,'sand',.006);}}
 }
 if(id==='first'){
  if(typ==='tall'){m.cylinder([0,.03,0],[0,2.58,0],.23,.20,8);for(const s of [-1,1]){let y=1.2+(s+1)*.28,x=s*.33;m.cylinder([0,y,0],[x,y+.18,0],.13,.12,7);m.cylinder([x,y+.18,0],[x,y+.82,0],.12,.09,7);}}
  if(typ==='rock'){m.sphere('stone',0,.52,0,.67,.48,.62,8,5);m.sphere('dark',.12,.82,-.12,.28,.11,.24,7,4);}
  if(typ==='small'){for(let i=0;i<5;i++){let a=TAU*i/5,x=Math.cos(a)*.22,z=Math.sin(a)*.22;m.cylinder([x,.05,z],[x,.64+R()*.3,z],.065,.055,6);m.sphere('accent',x,.76,z,.045,.045,.045,5,3);}}
  if(typ==='shrub'){for(let i=0;i<7;i++){let a=TAU*i/7,x=Math.cos(a)*.25,z=Math.sin(a)*.25;m.cone('leaf',x,.34,z,.13,.65,6);}}
 }
 return m;
}
function landmark(name){
 const specs={akenat:{crystal_arch:4.8,mushroom_tree:5.6},ioki:{tufa_drop_pod:4.6,ustur_robot_head:3.8,dormant_pylon:6.2},pearce:{stone_well:3.2,old_oak:6.4,wood_windmill:7.2},fable:{fork_signpost:3.3,tower_cottage:5.4},opus:{broken_limestone_column:3.7},first:{sun_obelisk:5.4,desert_water_tower:4.2}};
 const h=specs[id][name],m=new Model('landmark_'+name,h),R=rand;
 if(id==='akenat'&&name==='crystal_arch'){for(const x of [-1.05,1.05]){m.cone('stone',x,1.9,0,.38,3.8,7);for(let i=0;i<3;i++)m.cone(i%2?'glow':'accent',x+(i-1)*.1,.8+i*.6,.15,.12,.65,6);}for(let i=0;i<=12;i++){let a=Math.PI-i*Math.PI/12,x=1.05*Math.cos(a),y=2.95+1.05*Math.sin(a);if(i<12){let b=Math.PI-(i+1)*Math.PI/12;m.cylinder([x,y,0],[1.05*Math.cos(b),2.95+1.05*Math.sin(b),0],.22,.22,6);}}}
 if(id==='akenat'&&name==='mushroom_tree'){m.cylinder([0,.05,0],[0,3.1,0],.42,.28,8);for(let i=0;i<4;i++){let a=TAU*i/4,x=Math.cos(a)*.7,z=Math.sin(a)*.7;m.cylinder([0,2.1,0],[x,3.5,z],.18,.1,7);m.sphere('glow',x,4.15,z,.75,.47,.72,8,5);m.torus('accent',x,3.9,z,.57,.025,12,4);for(let j=0;j<3;j++)m.sphere('accent',x+(R()-.5)*.8,4.2+(R()-.5)*.4,z+(R()-.5)*.8,.055,.055,.055,5,3);}}
 if(id==='ioki'&&name==='tufa_drop_pod'){m.cylinder([0,.06,0],[0,2.8,0],.85,.53,9);m.cone('dark',0,3.38,0,.53,1.16,9);for(let y=.7;y<2.6;y+=.55)m.torus('trim',0,y,0,.62,.055,10,3);for(let s of [-1,1])m.box('dark',s*.72,1.25,0,.24,1.5,.2);m.box('dark',0,1.1,.55,.7,.72,.08);m.cylinder([0,.1,0],[0,.5,0],.91,.91,9);}
 if(id==='ioki'&&name==='ustur_robot_head'){m.box('stone',0,2.1,0,2.5,2.8,1.65);m.box('trim',0,1.75,.85,1.45,.65,.12);for(let s of [-1,1]){m.sphere('dark',s*.53,2.35,.88,.22,.22,.1,8,5);m.box('dark',s*.53,2.8,.86,.58,.13,.1);m.box('trim',s*1.18,1.65,0,.42,.28,.5);}m.box('dark',0,1.1,.86,.75,.38,.16);m.cylinder([-.7,.85,0],[-.85,.15,0],.17,.22,7);m.cylinder([.7,.85,0],[.85,.15,0],.17,.22,7);}
 if(id==='ioki'&&name==='dormant_pylon'){m.cylinder([0,.05,0],[0,5.8,0],.38,.22,8);for(let y=.6;y<5.5;y+=.9){m.torus('trim',0,y,0,.44,.07,8,3);m.box('dark',0,y+.25,0,.85,.12,.85);}m.box('dark',0,5.9,0,.72,.34,.72);}
 if(id==='pearce'&&name==='stone_well'){m.cylinder([0,.12,0],[0,1.25,0],1.1,1.0,12);for(let y of [.18,.57,.96,1.22])m.torus('trim',0,y,0,1.03,.09,12,4);for(let a=0;a<8;a++){let x=Math.cos(TAU*a/8),z=Math.sin(TAU*a/8);m.box('sand',x,1.65,z,.27,.72,.28);}m.box('dark',0,2.15,0,2.7,.2,.32);m.cylinder([0,1.5,0],[0,3.1,0],.06,.06,7);}
 if(id==='pearce'&&name==='old_oak'){m.cylinder([0,.04,0],[0,3.6,0],.48,.34,9);for(let i=0;i<5;i++){let a=TAU*i/5,x=Math.cos(a)*1.25,z=Math.sin(a)*1.25;m.cylinder([0,2.55,0],[x,4.05,z],.24,.12,7);m.sphere('green',x,4.65,z,.95,.84,.94,10,6);}m.sphere('green',0,5.05,0,1.08,.98,1.02,11,7);m.sphere('leaf',-.45,5.65,.15,.42,.55,.42,8,5);}
 if(id==='pearce'&&name==='wood_windmill'){m.cone('sand',0,2.45,0,.95,4.9,8);m.cylinder([0,4.1,0],[0,4.55,0],.32,.22,8);m.sphere('trim',0,4.55,0,.27,.27,.27,8,5);m.cylinder([0,4.55,0],[0,4.55,0],.06,.06,6);for(let k=0;k<4;k++){let a=TAU*k/4,x=Math.cos(a),y=Math.sin(a);m.cylinder([x*.15,4.55+y*.15,0],[x*2.35,4.55+y*2.35,0],.08,.045,5);m.box('trim',x*1.28,4.55+y*1.28,0,.23,1.45,.07);}}
 if(id==='fable'&&name==='fork_signpost'){m.cylinder([0,.04,0],[0,2.8,0],.12,.09,7);for(let s of [-1,1]){m.box('trim',s*.83,2.18,0,1.38,.38,.15);m.cone('accent',s*1.55,2.18,0,.21,.42,4,[1,0,0]);}m.sphere('glow',0,2.9,0,.12,.12,.12,7,4);m.box('dark',0,.1,0,.72,.18,.72);}
 if(id==='fable'&&name==='tower_cottage'){m.box('sand',0,1.55,0,1.8,3.1,1.65);m.cone('glow',0,3.75,0,1.45,1.5,8);m.cylinder([0,3.3,0],[0,5.05,0],.46,.33,8);m.cone('accent',0,5.1,0,.42,.6,8);m.box('dark',0,1.1,.85,.53,.95,.12);for(let y of [1.75,2.55]){m.box('glow',-.42,y,.84,.24,.35,.08);m.box('glow',.42,y,.84,.24,.35,.08);}}
 if(id==='opus'&&name==='broken_limestone_column'){m.cylinder([0,.05,0],[0,2.65,0],.75,.57,10);for(let y of [.25,.54,1.65,2.0])m.torus('trim',0,y,0,.62,.11,10,4);m.box('sand',0,2.8,0,1.38,.34,1.28);m.box('stone',.14,3.18,-.1,.75,.48,.72);m.box('dark',-.14,3.45,.08,.38,.2,.42);}
 if(id==='first'&&name==='sun_obelisk'){m.cone('stone',0,2.45,0,.7,4.9,7);m.cone('accent',0,5.05,0,.32,.7,7);for(let y=1;y<4.6;y+=.8)m.torus('glow',0,y,0,.43,.045,8,3);}
 if(id==='first'&&name==='desert_water_tower'){for(let x of [-.8,.8])m.cylinder([x,.08,0],[x,2.9,0],.13,.09,7);m.box('dark',0,3.08,0,2.3,.4,1.6);m.cone('stone',0,3.55,0,1.3,.65,8);m.cylinder([0,3.72,0],[0,4.06,0],.32,.32,8);m.torus('accent',0,3.8,0,.35,.035,10,3);}
 return m;
}
function glb(model){
 const buf=[],views=[],accessors=[];let offset=0;
 function view(b,target){let pad=(4-b.length%4)%4;if(pad)b=Buffer.concat([b,Buffer.alloc(pad)]);let q={buffer:0,byteOffset:offset,byteLength:b.length};if(target)q.target=target;views.push(q);buf.push(b);offset+=b.length;return views.length-1;}
 function acc(a,type,comp,target,bounds=false,normalized=false){let bytes=comp===2?Buffer.alloc(a.length*2):Buffer.alloc(a.length*4);a.forEach((v,i)=>comp===2?bytes.writeUInt16LE(v,i*2):bytes.writeFloatLE(v,i*4));let vi=view(bytes,target),o={bufferView:vi,componentType:comp===2?5123:5126,count:a.length/({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type]||1),type};if(normalized)o.normalized=true;if(bounds){o.min=[0,1,2].map(k=>Math.min(...Array.from({length:a.length/3},(_,i)=>a[i*3+k])));o.max=[0,1,2].map(k=>Math.max(...Array.from({length:a.length/3},(_,i)=>a[i*3+k])));}accessors.push(o);return accessors.length-1;}
 const meshes=[],materials=Object.values(mats),matKeys=Object.keys(mats),prim=[];
 for(const key of matKeys){const g=model.parts[key];if(!g||!g.i.length)continue;const dedup=new Map(),p=[],n=[],ix=[];for(const src of g.i){const q=src*3,vals=[g.p[q],g.p[q+1],g.p[q+2],g.n[q],g.n[q+1],g.n[q+2]],k=vals.map(x=>Math.round(x*1e6)).join(',');let dst=dedup.get(k);if(dst===undefined){dst=p.length/3;dedup.set(k,dst);p.push(...vals.slice(0,3));n.push(...vals.slice(3));}ix.push(dst);}const pos=acc(p,'VEC3',4,34962,true),nb=Buffer.alloc(n.length*2);n.forEach((x,i)=>nb.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(x*32767))),i*2));const ni=accessors.push({bufferView:view(nb,34962),componentType:5122,normalized:true,count:n.length/3,type:'VEC3'})-1;const color=Array.from({length:p.length/3},()=>mats[key].color).flat(),ci=acc(color,'VEC4',4,34962);const ixA=acc(ix,'SCALAR',2,34963);prim.push({attributes:{POSITION:pos,NORMAL:ni,COLOR_0:ci},indices:ixA,material:matKeys.indexOf(key),mode:4});}
 meshes.push({name:model.name,primitives:prim});
 const nodes=[{name:model.name,mesh:0}];const materialsOut=materials.map(x=>({name:x.name,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:x.metal,roughnessFactor:x.rough},...(x.emissive.some(v=>v>0)?{emissiveFactor:x.emissive}: {})}));
 let binary=Buffer.concat(buf),json=Buffer.from(JSON.stringify({asset:{version:'2.0',generator:'Planet props deterministic pure Node.js'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,materials:materialsOut,accessors,bufferViews:views,buffers:[{byteLength:offset}]}));let jp=(4-json.length%4)%4;if(jp)json=Buffer.concat([json,Buffer.alloc(jp,32)]);let bp=(4-binary.length%4)%4;if(bp)binary=Buffer.concat([binary,Buffer.alloc(bp)]);let total=12+8+json.length+8+binary.length,out=Buffer.alloc(total);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(total,8);out.writeUInt32LE(json.length,12);out.writeUInt32LE(0x4e4f534a,16);json.copy(out,20);let off=20+json.length;out.writeUInt32LE(binary.length,off);out.writeUInt32LE(0x004e4942,off+4);binary.copy(out,off+8);return out;
}
const roles=[['tall',2.6],['rock',1.5],['small',1.15],['shrub',.85]];
const land={akenat:['crystal_arch','mushroom_tree'],ioki:['tufa_drop_pod','ustur_robot_head','dormant_pylon'],pearce:['stone_well','old_oak','wood_windmill'],fable:['fork_signpost','tower_cottage'],opus:['broken_limestone_column'],first:['sun_obelisk','desert_water_tower']}[id];
const models=[...roles.map(([n,h])=>plant(n,h)),...land.map(n=>landmark(n))];
for(const model of models){const floor=model.bounds().lo[1];for(const geo of Object.values(model.parts))for(let i=1;i<geo.p.length;i+=3)geo.p[i]-=floor;const current=model.bounds().hi[1]||1,scale=model.height/current;for(const geo of Object.values(model.parts))for(let i=1;i<geo.p.length;i+=3)geo.p[i]*=scale;}
const outDir=path.resolve(process.argv[4]||path.join(ROOT,'mini-sim/first-planet/mesh/library',`planet_${id}`));fs.mkdirSync(outDir,{recursive:true});
const manifest={};for(const model of models){const b=glb(model),file=`${model.name}.glb`,bounds=model.bounds(),height=Number((bounds.hi[1]-bounds.lo[1]).toFixed(3)),tris=model.triangles();if(tris>1500)throw Error(`${file}: ${tris} triangles exceeds 1500`);if(b.length>100*1024)throw Error(`${file}: ${b.length} bytes exceeds 100 KiB`);if(Math.abs(bounds.lo[1])>.002)throw Error(`${file}: floor minimum Y ${bounds.lo[1]}`);if(height<.8)throw Error(`${file}: height ${height} below expected`);fs.writeFileSync(path.join(outDir,file),b);manifest[model.name]={triangles:tris,height,bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')};}
fs.writeFileSync(path.join(outDir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(`${id}: ${models.length} GLBs -> ${outDir}`);for(const [name,v]of Object.entries(manifest))console.log(`${name}\t${v.triangles}\t${v.height}\t${v.bytes}`);

