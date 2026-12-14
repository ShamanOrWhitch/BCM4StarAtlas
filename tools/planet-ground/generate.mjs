#!/usr/bin/env node
/** Planet ground tiles. Pure Node.js built-ins, seamless 256px indexed PNG.
 * Palette values are from PLANETS.ground in mini-sim/first-planet/src/game/island/planet.ts.
 * Usage: node generate.mjs [output-root] [seed]
 */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||path.join(ROOT,'output')),SEED=Number(process.argv[3]||20261116)>>>0,N=512;
const HEX={first:{sand:'#e3924e',wet:'#c46a45',rock:'#8a4038',grass:'#3f7d68'},akenat:{sand:'#4a5f7a',wet:'#2c8f8a',rock:'#3a2f63',grass:'#2f9c7c'},ioki:{sand:'#b4552f',wet:'#7a3322',rock:'#5a2a20',grass:'#8a5c3c'},pearce:{sand:'#dac89c',wet:'#9c8c6a',rock:'#707066',grass:'#4c8a3a'},fable:{sand:'#cbbf8a',wet:'#3f8f86',rock:'#6b6458',grass:'#4f8f45'},opus:{sand:'#d9cbb0',wet:'#8e8f86',rock:'#6d675c',grass:'#35523d'}};
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function hash(x,y,s){let v=(Math.imul((x+8192)|0,0x45d9f3b)^Math.imul((y+16384)|0,0x119de1f3)^s)>>>0;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;return((v^(v>>>16))>>>0)/4294967295;}
function smooth(t){return t*t*(3-2*t);}
function lattice(ix,iy,s){return hash((ix%32+32)%32,(iy%32+32)%32,s);}
function valueNoise(x,y,period,s){const fx=x/512*period,fy=y/512*period,ix=Math.floor(fx),iy=Math.floor(fy),tx=smooth(fx-ix),ty=smooth(fy-iy),a=lattice(ix,iy,s),b=lattice(ix+1,iy,s),c=lattice(ix,iy+1,s),d=lattice(ix+1,iy+1,s),u=a*(1-tx)+b*tx,v=c*(1-tx)+d*tx;return u*(1-ty)+v*ty;}
function colorPalette(base,accent){const dark=base.map(v=>Math.round(v*.78)),light=base.map(v=>Math.min(255,Math.round(v*1.16+5))),ad=base.map((v,k)=>Math.round(v*.72+accent[k]*.28)),al=base.map((v,k)=>Math.min(255,Math.round(v*.35+accent[k]*.65)) ),p=[];for(let i=0;i<64;i++){const t=i/63;p.push(dark.map((v,k)=>Math.round(v*(1-t)+light[k]*t)));}for(let i=0;i<64;i++){const t=i/63;p.push(ad.map((v,k)=>Math.round(v*(1-t)+al[k]*t)));}return p;}
function getAccent(base,type){if(type==='sand')return [Math.min(255,base[0]+24),Math.min(255,base[1]+16),Math.max(0,base[2]-4)];if(type==='wet')return [Math.min(255,base[0]+12),Math.min(255,base[1]+24),Math.min(255,base[2]+30)];if(type==='rock')return [Math.min(255,base[0]+24),Math.min(255,base[1]+20),Math.min(255,base[2]+16)];return [Math.min(255,base[0]+18),Math.min(255,base[1]+28),Math.min(255,base[2]+10)];}
function texture(id,type,base,seed){const pixels=Buffer.alloc(N*N),accent=getAccent(base,type),pal=colorPalette(base,accent);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const n1=valueNoise(x,y,4,seed),n2=valueNoise(x,y,8,seed^0x9e3779b9),n3=valueNoise(x,y,16,seed^0x85ebca6b),n4=valueNoise(x,y,32,seed^0xc2b2ae35);let value=.55*n1+.27*n2+.13*n3+.05*n4,accented=false;
 if(type==='sand'){const phase=2*Math.PI*(x*5/512+y*3/512)+2.2*(n2-.5);const wave=.5+.5*Math.sin(phase);value=value*.72+wave*.28;accented=wave>.83&&n3>.36||n4>.985;}
 else if(type==='wet'){const phase=2*Math.PI*(x*9/512-y*4/512)+1.4*(n1-.5);const ripple=.5+.5*Math.sin(phase);value=value*.58+ripple*.42;accented=ripple>.91&&n3>.4||n4>.992;}
 else if(type==='rock'){const cx=x>>5,cy=y>>5;let a=2,b=4;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const gx=(cx+ox+16)%16,gy=(cy+oy+16)%16,px=(gx+.18+.64*hash(gx,gy,seed))*32,py=(gy+.18+.64*hash(gx,gy,seed^17))*32,dx=Math.abs(x-px),dy=Math.abs(y-py),d=Math.hypot(Math.min(dx,512-dx),Math.min(dy,512-dy));if(d<a){b=a;a=d;}else if(d<b)b=d;}const boundary=Math.max(0,Math.min(1,(b-a)/6));value=value*.65+valueNoise(x,y,8,seed^31)*.35;accented=boundary>.65&&n4>.42;value=value*.86+boundary*.14;}
 else {const phase=2*Math.PI*(x*7/512+y*3/512)+3*(n1-.5);const patch=.5+.5*Math.sin(phase);value=value*.72+patch*.28;const blade=Math.abs(Math.sin(phase*3+2.5*(n2-.5)));accented=blade<.10&&n4>.48||patch>.90&&n3>.45;}
 const grain=(n4-.5)*.12;value=Math.max(0,Math.min(1,value+grain));const idx=Math.max(0,Math.min(63,Math.round(value*63)));pixels[y*N+x]=accented?64+idx:idx;}
 // Copy border texels to guarantee exact repeat on both axes and at the corner.
 for(let y=0;y<N;y++)pixels[y*N+N-1]=pixels[y*N];for(let x=0;x<N;x++)pixels[(N-1)*N+x]=pixels[x];return {pixels,palette:pal};}
// Runtime T08 256px tiles (0.17.27): preserve the palette and both-axis repeat.
const SIZE=N/2;
function downsample(pixels,palette){
 const out=Buffer.alloc(SIZE*SIZE);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const p=2*y*N+2*x,samples=[pixels[p],pixels[p+1],pixels[p+N],pixels[p+N+1]],sum=[0,0,0];
  for(const v of samples)for(let k=0;k<3;k++)sum[k]+=palette[v][k];
  let best=Infinity,idx=0;for(let c=0;c<palette.length;c++){let d=0;for(let k=0;k<3;k++)d+=(4*palette[c][k]-sum[k])**2;if(d<best){best=d;idx=c;}}
  out[y*SIZE+x]=idx;
 }
 for(let y=0;y<SIZE;y++)out[y*SIZE+SIZE-1]=out[y*SIZE];for(let x=0;x<SIZE;x++)out[(SIZE-1)*SIZE+x]=out[x];
 return out;
}
function fixedDeflate(raw){
 const lb=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],le=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
 const db=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],de=db.map((_,i)=>Math.max(0,(i>>1)-1));
 const bytes=[0x78,0x01];let bits=0,n=0;
 function put(v,k){bits|=v<<n;n+=k;while(n>=8){bytes.push(bits&255);bits>>>=8;n-=8;}}
 function reverse(v,k){let r=0;while(k--){r=(r<<1)|(v&1);v>>>=1;}return r;}
 function symbol(s){const [v,k]=s<144?[s+48,8]:s<256?[s-144+400,9]:s<280?[s-256,7]:[s-280+192,8];put(reverse(v,k),k);}
 function slot(v,bases){let i=bases.length-1;while(bases[i]>v)i--;return i;}
 const dict=new Map();function key(p){return((raw[p]*251+raw[p+1])*251+raw[p+2])&65535;}
 function add(p){if(p+2>=raw.length)return;const k=key(p);let list=dict.get(k);if(!list)dict.set(k,list=[]);list.push(p);if(list.length>48)list.shift();}
 put(1,1);put(1,2);
 for(let p=0;p<raw.length;){let len=2,dist=0;
  if(p+2<raw.length){const list=dict.get(key(p))||[];for(let i=list.length-1;i>=0;i--){const q=list[i],d=p-q;if(d>32768)break;if(raw[p]!==raw[q]||raw[p+1]!==raw[q+1]||raw[p+2]!==raw[q+2])continue;let k=3;while(k<258&&p+k<raw.length&&raw[q+k]===raw[p+k])k++;if(k>len){len=k;dist=d;}if(k===258)break;}}
  if(len>=3){const l=slot(len,lb),d=slot(dist,db);symbol(257+l);put(len-lb[l],le[l]);put(reverse(d,5),5);put(dist-db[d],de[d]);}else{len=1;symbol(raw[p]);}
  for(let j=0;j<len;j++)add(p+j);p+=len;
 }symbol(256);if(n)bytes.push(bits&255);
 let a=1,b=0;for(const v of raw){a=(a+v)%65521;b=(b+a)%65521;}bytes.push(b>>>8,b&255,a>>>8,a&255);
 const result=Buffer.from(bytes);if(!zlib.inflateSync(result).equals(raw))throw Error('T17 deflate roundtrip failed');return result;
}
function pngIndexed({pixels,palette}){pixels=downsample(pixels,palette);const stride=SIZE,rows=Buffer.alloc(SIZE*(stride+1));let prev=Buffer.alloc(stride);for(let y=0;y<SIZE;y++){const raw=pixels.subarray(y*stride,(y+1)*stride);let best=null,scoreBest=Infinity,typeBest=0;for(let type=0;type<=4;type++){const f=Buffer.alloc(stride);let score=0;for(let x=0;x<SIZE;x++){const a=x?raw[x-1]:0,b=prev[x],c=x?prev[x-1]:0;let pr=0;if(type===1)pr=a;else if(type===2)pr=b;else if(type===3)pr=(a+b)>>1;else if(type===4){const q=a+b-c,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-c);pr=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}const v=(raw[x]-pr)&255;f[x]=v;score+=Math.min(v,256-v);}if(score<scoreBest){best=f;scoreBest=score;typeBest=type;}}const o=y*(stride+1);rows[o]=typeBest;best.copy(rows,o+1);prev=raw;}
 const chunks=[];function crc(b){let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}function chunk(t,d){const tt=Buffer.from(t),b=Buffer.alloc(d.length+12);b.writeUInt32BE(d.length,0);tt.copy(b,4);d.copy(b,8);b.writeUInt32BE(crc(Buffer.concat([tt,d])),8+d.length);chunks.push(b);}const ih=Buffer.alloc(13);ih.writeUInt32BE(SIZE,0);ih.writeUInt32BE(SIZE,4);ih[8]=8;ih[9]=3;chunk('IHDR',ih);chunk('PLTE',Buffer.from(palette.flatMap(c=>c)));chunk('IDAT',fixedDeflate(rows));chunk('IEND',Buffer.alloc(0));return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),...chunks]);}
const rows=[];for(const id of Object.keys(HEX))for(const type of ['sand','wet','rock','grass']){const base=rgb(HEX[id][type]),seed=(SEED^Math.imul(id.length+type.length,0x9e3779b1)^id.charCodeAt(0)^type.charCodeAt(0))>>>0,img=texture(id,type,base,seed),bytes=pngIndexed(img);if(bytes.length>35000)throw Error(`${id}/${type} ${bytes.length} >35000`);const file=`${type}.png`,dir=path.join(OUT,'mini-sim/first-planet/mesh/library/ground',id);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,file),bytes);rows.push({planet:id,file,width:SIZE,height:SIZE,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify({seed:SEED,format:'indexed PNG, seamless repeat',files:rows},null,2)+'\n');console.log(`T-08: ${rows.length} textures, ${rows.reduce((a,x)=>a+x.bytes,0)} bytes`);for(const r of rows)console.log(`${r.planet}/${r.file}\t${r.bytes}\t${r.sha256}`);
