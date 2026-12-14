#!/usr/bin/env node
/** Planet cloud / nebula sky layers, seamless in X; pure Node built-ins. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';
import {shrink} from '../stock-textures/resize-png.mjs';
// Reproduce the shipped 0.17.25 half-resolution sky, preserving horizontal repeat.
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||path.join(ROOT,'output')),SEED=Number(process.argv[3]||20261116)>>>0,W=1024,H=512;
const SKY={first:['#3d245c','#ff7a3a','#ffc48a'],akenat:['#140a33','#3a2a7a','#2fb7a6'],ioki:['#2a1a20','#c4875a','#e9c79c'],pearce:['#173a7a','#6aa6e6','#dcebf5'],fable:['#2f6fc0','#6fa8e0','#cfe2f0'],opus:['#2b3f63','#d8b77a','#f4e3bd']};
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function hash(x,y,s){let v=(Math.imul((x+8192)|0,0x45d9f3b)^Math.imul((y+16384)|0,0x119de1f3)^s)>>>0;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;v=Math.imul(v^(v>>>16),0x45d9f3b)>>>0;return((v^(v>>>16))>>>0)/4294967295;}
function sm(t){return t*t*(3-2*t)}function noise(x,y,period,s){let fx=x/W*period,fy=y/H*period,ix=Math.floor(fx),iy=Math.floor(fy),tx=sm(fx-ix),ty=sm(fy-iy);const h=(a,b)=>hash((a%period+period)%period,b,s);let a=h(ix,iy),b=h(ix+1,iy),c=h(ix,iy+1),d=h(ix+1,iy+1);return(a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;}
function mix(a,b,t){return a.map((v,i)=>Math.round(v*(1-t)+b[i]*t));}
function make(id,hex){const top=rgb(hex[0]),mid=rgb(hex[1]),low=rgb(hex[2]),seed=(SEED^id.charCodeAt(0)^Math.imul(id.length,0x9e3779b1))>>>0;
 // 16 carefully sampled sky/nebula tints × 16 alpha steps = compact indexed RGBA palette.
 const colors=[];for(let i=0;i<4;i++)colors.push(mix(top,mid,i/3));for(let i=0;i<4;i++)colors.push(mix(mid,low,i/3));const cloud=mix(low,[245,245,255],.48);for(let i=0;i<8;i++)colors.push(mix(low,cloud,i/7));
 const buf=Buffer.alloc(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const u=y/(H-1),n1=noise(x,y,4,seed),n2=noise(x,y,8,seed^0x9e3779b9),n3=noise(x,y,16,seed^0x85ebca6b),n4=noise(x,y,32,seed^0xc2b2ae35);let base=u<.52?mix(top,mid,u/.52):mix(mid,low,(u-.52)/.48);
 const band=.5+.5*Math.sin(2*Math.PI*(x*3/W+y*1.8/H)+2*(n2-.5)),cloudField=.58*n1+.27*n2+.15*n3,threshold=.43+.055*Math.sin(2*Math.PI*(x*2/W+y*.55/H));let density=Math.max(0,Math.min(1,(cloudField-threshold)*4.2))*(.55+.45*band);
 const wisps=Math.max(0,Math.sin(2*Math.PI*(x*11/W-y*2.3/H)+2.2*(n1-.5))-.75)*.65;density=Math.max(density,wisps*(.35+.65*n3));
 const neb=Math.max(0,Math.min(1,((.55*n2+.3*n3+.15*n4)-.58)*3.3))*(.35+.65*(.5+.5*Math.sin(2*Math.PI*(x*2/W-y*.8/H)+1.7*(n3-.5))));let col=mix(base,mix(mid,top,.24),neb*.72);col=mix(col,cloud,density*.82);let alpha=Math.max(0,Math.min(.9,Math.max(density*.9,neb*.68)));
 let ci=0,best=Infinity;for(let k=0;k<16;k++){let dr=col[0]-colors[k][0],dg=col[1]-colors[k][1],db=col[2]-colors[k][2],dd=dr*dr+dg*dg+db*db;if(dd<best){best=dd;ci=k;}}
 const ai=Math.round(alpha*15);buf[y*W+x]=ci*16+ai;
 }
 for(let y=0;y<H;y++)buf[y*W+W-1]=buf[y*W];return{buf,colors};}
function png({buf,colors}){const rows=Buffer.alloc(H*(W+1));for(let y=0;y<H;y++){const o=y*(W+1);rows[o]=1;for(let x=0;x<W;x++)rows[o+1+x]=(buf[y*W+x]-(x?buf[y*W+x-1]:0))&255;}const chunks=[];function crc(b){let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}function chunk(t,d){const tt=Buffer.from(t),b=Buffer.alloc(d.length+12);b.writeUInt32BE(d.length,0);tt.copy(b,4);d.copy(b,8);b.writeUInt32BE(crc(Buffer.concat([tt,d])),8+d.length);chunks.push(b);}const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=3;chunk('IHDR',ih);const palette=[];for(const c of colors)for(let a=0;a<16;a++)palette.push(...c);chunk('PLTE',Buffer.from(palette));const trns=Buffer.alloc(256);for(let c=0;c<16;c++)for(let a=0;a<16;a++)trns[c*16+a]=Math.round(a/15*230);chunk('tRNS',trns);chunk('IDAT',zlib.deflateSync(rows,{level:9,strategy:zlib.constants.Z_FILTERED}));chunk('IEND',Buffer.alloc(0));return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),...chunks]);}
const files=[];for(const [id,hex] of Object.entries(SKY)){const bytes=shrink(png(make(id,hex)),'horizontal').result;if(bytes.length>120000)throw Error(`${id}: ${bytes.length} exceeds 120000 bytes`);const rel=`mini-sim/first-planet/mesh/library/sky/${id}.png`,full=path.join(OUT,rel);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,bytes);files.push({planet:id,file:rel,width:W/2,height:H/2,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),palette:{top:hex[0],mid:hex[1],low:hex[2]}});}
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify({seed:SEED,format:'indexed RGBA PNG cloud / nebula overlay, horizontal repeat',files},null,2)+'\n');console.log(`T-10: ${files.length} sky textures`);for(const f of files)console.log(`${f.planet}.png\t${f.bytes}\t${f.sha256}`);
