#!/usr/bin/env node
/** T-17 Warp atmosphere RGBA overlays. Pure Node.js built-ins; deterministic by seed. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0,N=512;
const TYPES=[
 {name:'dust_plume_rust',low:'#321e19',high:'#c17a4a',kind:'dust'},
 {name:'dust_plume_ice',low:'#20272d',high:'#8eb2b6',kind:'dust2'},
 {name:'nebula_ribbon',low:'#43232c',high:'#d68a54',kind:'ribbon'},
 {name:'star_glint',low:'#273448',high:'#fff0c8',kind:'star'},
 {name:'debris_sparks',low:'#4c2718',high:'#ffc46c',kind:'sparks'},
 {name:'ion_mist',low:'#202d39',high:'#77b6ae',kind:'mist'}
];
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function rng(s){let a=s>>>0;return()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function hash(x,y,s){let v=(Math.imul((x+8192)|0,0x45d9f3b)^Math.imul((y+16384)|0,0x119de1f3)^s)>>>0;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;return((v^(v>>>16))>>>0)/4294967295}
const smooth=t=>t*t*(3-2*t),mix=(a,b,t)=>a.map((v,i)=>Math.round(v*(1-t)+b[i]*t));
function noise(x,y,p,s){const fx=x/N*p,fy=y/N*p,ix=Math.floor(fx),iy=Math.floor(fy),tx=smooth(fx-ix),ty=smooth(fy-iy),h=(a,b)=>hash(a,b,s),a=h(ix,iy),b=h(ix+1,iy),c=h(ix,iy+1),d=h(ix+1,iy+1);return(a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty}
function palette(low,high){const a=rgb(low),b=rgb(high),colors=[];for(let c=0;c<16;c++){const t=c/15,col=mix(a,b,t);for(let k=0;k<16;k++)colors.push(col)}return colors}
function edgeFade(x,y){const d=Math.min(x,y,N-1-x,N-1-y);return smooth(Math.max(0,Math.min(1,d/52)))}
function pixelField(kind,x,y,seed,R,sparks){const n4=noise(x,y,4,seed),n8=noise(x,y,8,seed^0x9e3779b9),n16=noise(x,y,16,seed^0x85ebca6b),n32=noise(x,y,32,seed^0xc2b2ae35);let a=0,t=.5;if(kind==='dust'||kind==='dust2'){const f=kind==='dust'?.55*n4+.3*n8+.15*n16:.48*n4+.35*n16+.17*n32,threshold=kind==='dust'?.39:.43;let cloud=Math.max(0,Math.min(1,(f-threshold)*3.5));const wisps=Math.max(0,Math.sin(2*Math.PI*(x*(kind==='dust'?.012:.009)+y*.004)+2*(n8-.5))-.68)*.28;a=Math.max(cloud,wisps*(.3+.7*n16));t=Math.min(1,Math.max(0,.15+.65*n8+.2*n16));}
 else if(kind==='ribbon'){const cy=256+76*Math.sin(2*Math.PI*x/N+1.1)+28*Math.sin(4*Math.PI*x/N+2.2),dy=y-cy,width=24+26*n8;const band=Math.exp(-(dy*dy)/(width*width*1.7)),filament=Math.exp(-((dy+18*Math.sin(x*.035))**2)/(12*12));a=Math.max(band*.72,filament*.38)*(0.35+.65*n4);t=Math.min(1,.12+.75*n16);}
 else if(kind==='star'){const dx=x-256,dy=y-256,r=Math.hypot(dx,dy),ang=Math.atan2(dy,dx),halo=Math.exp(-(r*r)/(2*92*92))*.46,ray=Math.pow(Math.abs(Math.cos(ang*2.5)),20)*Math.exp(-r/125)*.7,core=Math.exp(-(r*r)/(2*10*10));a=Math.min(1,halo+ray+core);t=Math.max(0,Math.min(1,.25+.7*Math.exp(-r/110)));}
 else if(kind==='sparks'){let best=0,bright=0;for(const q of sparks){const dx=x-q.x,dy=y-q.y,along=dx*q.dx+dy*q.dy,perp=Math.abs(dx*q.dy-dy*q.dx);if(along>=-q.len*.5&&along<=q.len*.5&&perp<q.w){const z=(1-perp/q.w)*Math.exp(-Math.abs(along)/(q.len*.9));if(z>best){best=z;bright=q.t}}const d2=dx*dx+dy*dy;if(d2<q.r*q.r*6){const z=Math.exp(-d2/(q.r*q.r*1.7));if(z>best){best=z;bright=q.t}}}a=best*.92;t=bright;}
 else {const phase=2*Math.PI*(x*3/N-y*1.5/N)+1.6*(n8-.5),wave=.5+.5*Math.sin(phase),f=.55*n4+.3*n8+.15*n16;a=Math.max(0,Math.min(1,(f-.43)*3.2))*(.48+.52*wave);a=Math.max(a,Math.max(0,Math.sin(phase*2+3*(n16-.5))-.86)*.5);t=Math.min(1,.1+.68*n8+.22*wave)}
 return [Math.max(0,Math.min(1,a*edgeFade(x,y))),t]}
function make(type){const low=rgb(type.low),high=rgb(type.high),colors=palette(type.low,type.high),idx=Buffer.alloc(N*N),R=rng(SEED^type.name.charCodeAt(0)^Math.imul(type.name.length,0x9e3779b1)),sparks=[];if(type.kind==='sparks')for(let i=0;i<40;i++){const a=R()*Math.PI*2;sparks.push({x:94+R()*324,y:92+R()*328,dx:Math.cos(a),dy:Math.sin(a),len:4+R()*16,w:1+R()*2,r:1.4+R()*3,t:.3+R()*.7})}for(let y=0;y<N;y++)for(let x=0;x<N;x++){let[a,t]=pixelField(type.kind,x,y,SEED^type.name.charCodeAt(0),R,sparks);if(x===0||y===0||x===N-1||y===N-1)a=0;const ci=Math.max(0,Math.min(15,Math.round(t*15))),ai=Math.max(0,Math.min(15,Math.round(a*15)));idx[y*N+x]=ci*16+ai}return{idx,colors:palette(type.low,type.high)}}
// Runtime T17 uses 256px indexed PNGs (0.17.32). Reproduce that exact
// optimization, including deterministic fixed-Huffman compression independent of zlib version.
const SIZE=N/2;
function downsample({idx,colors}){
 const out=Buffer.alloc(SIZE*SIZE),alpha=Array.from({length:16},(_,i)=>Math.round(i/15*230));
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const p=2*y*N+2*x, samples=[idx[p],idx[p+1],idx[p+N],idx[p+N+1]];
  const sums=[0,0,0,0];for(const s of samples){for(let k=0;k<3;k++)sums[k]+=colors[s][k];sums[3]+=alpha[s%16];}
  let best=Infinity,ci=0,ai=0;
  for(let c=0;c<16;c++){let d=0;for(let k=0;k<3;k++)d+=(4*colors[c*16][k]-sums[k])**2;if(d<best){best=d;ci=c;}}
  best=Infinity;for(let a=0;a<16;a++){const d=Math.abs(4*alpha[a]-sums[3]);if(d<best){best=d;ai=a;}}
  if(x===0||y===0||x===SIZE-1||y===SIZE-1)ai=0;
  out[y*SIZE+x]=ci*16+ai;
 }return out;
}
function filtered(idx){
 const raw=Buffer.alloc(SIZE*(SIZE+1));
 for(let y=0;y<SIZE;y++){
  let best=Infinity,row;
  for(let f=0;f<5;f++){
   const b=Buffer.alloc(SIZE+1);b[0]=f;let score=0;
   for(let x=0;x<SIZE;x++){
    const i=y*SIZE+x,l=x?idx[i-1]:0,u=y?idx[i-SIZE]:0,ul=x&&y?idx[i-SIZE-1]:0,p=l+u-ul;
    const a=Math.abs(p-l),c=Math.abs(p-u),d=Math.abs(p-ul),paeth=a<=c&&a<=d?l:c<=d?u:ul;
    const pred=[0,l,u,(l+u)>>1,paeth][f],v=(idx[i]-pred)&255;b[x+1]=v;score+=Math.min(v,256-v);
   }if(score<best){best=score;row=b;}
  }row.copy(raw,y*(SIZE+1));
 }return raw;
}
function fixedDeflate(raw){
 const lb=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],le=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
 const db=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],de=db.map((_,i)=>Math.max(0,(i>>1)-1));
 const bytes=[0x78,0x01];let bits=0,n=0;
 function put(v,k){bits|=v<<n;n+=k;while(n>=8){bytes.push(bits&255);bits>>>=8;n-=8;}}
 function reverse(v,k){let r=0;while(k--){r=(r<<1)|(v&1);v>>>=1;}return r;}
 function symbol(s){const [v,k]=s<144?[s+48,8]:s<256?[s-144+400,9]:s<280?[s-256,7]:[s-280+192,8];put(reverse(v,k),k);}
 function slot(v,bases){let i=bases.length-1;while(bases[i]>v)i--;return i;}
 const dict=new Map();function key(p){return(raw[p]<<16)|(raw[p+1]<<8)|raw[p+2];}
 function add(p){if(p+2>=raw.length)return;const k=key(p);let list=dict.get(k);if(!list)dict.set(k,list=[]);list.push(p);if(list.length>48)list.shift();}
 put(1,1);put(1,2);
 for(let p=0;p<raw.length;){let len=2,dist=0;
  if(p+2<raw.length){const list=dict.get(key(p))||[];for(let i=list.length-1;i>=0;i--){const q=list[i],d=p-q;if(d>32768)break;let k=3;while(k<258&&p+k<raw.length&&raw[q+k]===raw[p+k])k++;if(k>len){len=k;dist=d;}if(k===258)break;}}
  if(len>=3){const l=slot(len,lb),d=slot(dist,db);symbol(257+l);put(len-lb[l],le[l]);put(reverse(d,5),5);put(dist-db[d],de[d]);}else{len=1;symbol(raw[p]);}
  for(let j=0;j<len;j++)add(p+j);p+=len;
 }symbol(256);if(n)bytes.push(bits&255);
 let a=1,b=0;for(const v of raw){a=(a+v)%65521;b=(b+a)%65521;}bytes.push(b>>>8,b&255,a>>>8,a&255);
 const result=Buffer.from(bytes);if(!zlib.inflateSync(result).equals(raw))throw Error('T17 deflate roundtrip failed');return result;
}
function pngIndexed({idx,colors}){const raw=filtered(downsample({idx,colors}));const chunks=[];function crc(d){let c=0xffffffff;for(const z of d){c^=z;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}function chunk(t,d){const tt=Buffer.from(t),o=Buffer.alloc(d.length+12);o.writeUInt32BE(d.length,0);tt.copy(o,4);d.copy(o,8);o.writeUInt32BE(crc(Buffer.concat([tt,d])),d.length+8);chunks.push(o)}const ih=Buffer.alloc(13);ih.writeUInt32BE(SIZE,0);ih.writeUInt32BE(SIZE,4);ih[8]=8;ih[9]=3;chunk('IHDR',ih);chunk('PLTE',Buffer.from(colors.flatMap(c=>c)));const alpha=Buffer.alloc(256);for(let c=0;c<16;c++)for(let a=0;a<16;a++)alpha[c*16+a]=Math.round(a/15*230);chunk('tRNS',alpha);chunk('IDAT',fixedDeflate(raw));chunk('IEND',Buffer.alloc(0));return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),...chunks])}
const base='mini-sim/assets/textures/warp_atmo/';fs.mkdirSync(path.join(OUT,base),{recursive:true});const files=[];for(const t of TYPES){const bytes=pngIndexed(make(t));if(bytes.length>20000)throw Error(`${t.name} exceeds 20 KB: ${bytes.length}`);const rel=base+t.name+'.png';fs.writeFileSync(path.join(OUT,rel),bytes);files.push({file:rel,width:SIZE,height:SIZE,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),colors:{low:t.low,high:t.high},alpha:'transparent edges with 26px fade after 2x2 downsample'})}const manifest={task:'T17-warp-atmo',seed:SEED,format:'indexed PNG RGBA palette with tRNS alpha',paletteSource:['mini-sim/assets/textures/ring-tiles.webp','art/oni-asteroids/oni-asteroids-a.webp','art/oni-asteroids/oni-asteroids-c.webp','art/oni-asteroids/oni-asteroids-d.webp'],files};fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(`T17: ${files.length} textures`);for(const f of files)console.log(`${f.file}\t${f.width}x${f.height} px\t${f.bytes}\t${f.sha256}`);
