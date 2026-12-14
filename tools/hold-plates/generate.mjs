#!/usr/bin/env node
/** Deterministic seamless hold-kit plates. Pure Node.js; no packages or network.
 * Usage: node generate.mjs [output-root] [seed]
 */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';
import {shrink} from '../stock-textures/resize-png.mjs';
// Reproduce the shipped 0.17.26 cabin plates with the original stock optimizer.
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||path.join(ROOT,'output')),SEED=Number(process.argv[3]||20261116)>>>0;
const kits={
 common:{base:'#59616b',mid:'#39424c',dark:'#202a34',light:'#89949d',accent:'#47c89a',accent2:'#70d8c4'},
 fighter:{base:'#3b536a',mid:'#26394e',dark:'#172532',light:'#778fa3',accent:'#ff9b34',accent2:'#d9533f'},
 cargo:{base:'#704d35',mid:'#4a3326',dark:'#281f1a',light:'#a98255',accent:'#e4a32f',accent2:'#c95531'},
 science:{base:'#aeb9b7',mid:'#667a7c',dark:'#344348',light:'#d6d9d3',accent:'#37c7d3',accent2:'#62cc8d'},
 alien:{base:'#59416d',mid:'#352744',dark:'#20182b',light:'#9570a7',accent:'#75d34e',accent2:'#dc5ca1'},
 stealth:{base:'#343b45',mid:'#252b35',dark:'#111720',light:'#626e7c',accent:'#e34c52',accent2:'#943440'}
};
const rgb=s=>[parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)];
function fnv(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h;}
function hash(x,y,s){let n=(Math.imul(x+17,0x45d9f3b)^Math.imul(y+31,0x119de1f3)^s)>>>0;n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;return((n^(n>>>16))>>>0)/4294967295;}
function noise(x,y,s){const a=Math.sin((x/128)*Math.PI*2+(s%997)*.001)*.42+Math.sin((y/96)*Math.PI*2+(s%233)*.002)*.28+Math.sin(((x+y)/64)*Math.PI*2+(s%421)*.001)*.18+(hash(x,y,s)-.5)*.45;return a;}
function blend(a,b,t){t=Math.max(0,Math.min(1,t));return a.map((v,i)=>Math.round(v*(1-t)+b[i]*t));}
function png(img){const {width:w,height:h,pixels:p}=img,stride=w*4,raw=Buffer.alloc(h*(stride+1));for(let y=0;y<h;y++){const o=y*(stride+1);raw[o]=0;p.copy(raw,o+1,y*stride,(y+1)*stride);}const chunks=[];const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};function chunk(type,data){const t=Buffer.from(type),b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length,0);t.copy(b,4);data.copy(b,8);b.writeUInt32BE(crc(Buffer.concat([t,data])),8+data.length);chunks.push(b);}const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;chunk('IHDR',ih);chunk('IDAT',zlib.deflateSync(raw,{level:9}));chunk('IEND',Buffer.alloc(0));return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),...chunks]);}
function make(kit,type,seed){const W=512,H=type==='trim'?64:512,P=Buffer.alloc(W*H*4),pal=Object.fromEntries(Object.entries(kits[kit]).map(([k,v])=>[k,rgb(v)]));const cell=128;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const mx=x%cell,my=y%cell,n=noise(x,y,seed),j=(hash(x,y,seed)-.5)*9,grain=Math.round(n*8+j);let c=pal.base;
  if(type==='floor'){
   const edge=Math.min(mx,127-mx,my,127-my);
   if(edge<2)c=pal.dark;else if(edge<5)c=pal.light;else if(edge<8)c=pal.mid;else c=blend(pal.base,pal.mid,(hash(Math.floor(x/128),Math.floor(y/128),seed)*.22));
   const ix=Math.min(mx,127-mx),iy=Math.min(my,127-my);
   if(ix>14&&ix<113&&iy>14&&iy<113)c=blend(c,pal.base,.35);
   if((mx>29&&mx<99&&my>29&&my<99)){if(Math.min(mx-30,98-mx,my-30,98-my)<2)c=pal.dark;else if(Math.min(mx-34,94-mx,my-34,94-my)<2)c=pal.light;}
   // segmented service hatch / deck ribs
   if((my===63||my===64)&&mx>13&&mx<114)c=pal.dark;
   if((mx===63||mx===64)&&my>13&&my<114)c=pal.mid;
   if((mx>40&&mx<88)&&(my>40&&my<88)&&((mx%16)<2||(my%16)<2))c=blend(c,pal.mid,.42);
   const boltPts=[[10,10],[117,10],[10,117],[117,117],[64,10],[64,117],[10,64],[117,64]];
   for(const [bx,by]of boltPts){const d=Math.hypot(mx-bx,my-by);if(d<3)c=pal.dark;else if(d<4)c=pal.light;}
   if(kit==='cargo'&&((mx+my)%64<3||((mx-my+128)%64)<3))c=blend(c,pal.accent,.38);
   if(kit==='science'&&mx>54&&mx<74&&my>54&&my<74)c=blend(c,pal.accent,.32);
   if(kit==='alien'&&Math.abs(mx-64)+Math.abs(my-64)<13)c=blend(c,pal.accent2,.45);
   if(kit==='stealth'&&(mx<4||my<4))c=blend(c,pal.accent,.3);
  }else if(type==='wall'){
   const xEdge=Math.min(mx,127-mx),yEdge=Math.min(y%256,255-(y%256));
   if(xEdge<2||yEdge<2)c=pal.dark;else if(xEdge<5||yEdge<5)c=pal.light;else if(xEdge<8||yEdge<8)c=pal.mid;else c=blend(pal.base,pal.mid,hash(Math.floor(x/128),Math.floor(y/256),seed)*.16);
   const a=Math.min(mx-11,116-mx,y%256-13,242-(y%256));
   if(a>=0&&a<2)c=pal.dark;else if(a>=2&&a<4)c=blend(pal.light,pal.base,.3);
   // vertical ribs and framed access panels
   if(mx===22||mx===23||mx===104||mx===105)c=blend(c,pal.dark,.35);
   if(my>=44&&my<212&&mx>=34&&mx<94){if(mx===34||mx===93||my===44||my===211)c=pal.dark;else if(mx===36||mx===91||my===46||my===209)c=pal.light;}
   if(my>75&&my<178&&mx>45&&mx<83&&((my%18)<2))c=blend(c,pal.mid,.4);
   // status lamps and conduit, repeated with the 128x256 panel cadence
   if((my>27&&my<34)&&(mx>78&&mx<97))c=pal.dark;
   if((my>28&&my<32)&&(mx>82&&mx<87))c=pal.accent;
   if((my>28&&my<32)&&(mx>90&&mx<95))c=pal.accent2;
   if(kit==='fighter'&&mx>60&&mx<66&&my>185&&my<202)c=pal.accent;
   if(kit==='cargo'&&(mx<8||mx>119)&&my%16<4)c=pal.accent;
   if(kit==='science'&&mx>50&&mx<78&&my>108&&my<145)c=blend(pal.accent,pal.base,.65);
   if(kit==='alien'&&Math.abs(mx-64)<3&&my>66&&my<188)c=blend(pal.accent2,pal.dark,.25);
   if(kit==='stealth'&&(mx===10||mx===117)&&my%32<5)c=pal.accent;
  }else{
   const yy=y%64,xx=x%128;
   if(yy<3||yy>60)c=pal.dark;else if(yy<7||yy>56)c=pal.light;else if(yy<11||yy>52)c=pal.mid;else c=pal.base;
   if(yy>=17&&yy<=46){const d=Math.min(xx,127-xx);if(d<2)c=pal.dark;else if(d<4)c=pal.light;}
   if(yy>=22&&yy<=41&&xx>=12&&xx<=115){if(yy===22||yy===41)c=pal.dark;else if(yy===24||yy===39)c=pal.light;}
   // an uninterrupted repeating signal strip with kit color coding
   if(yy>=29&&yy<=34){const p=xx%32;if(p<3)c=pal.dark;else if(p<11)c=pal.accent;else if(p<14)c=pal.dark;else if(p<21)c=pal.accent2;else c=blend(pal.mid,pal.dark,.45);}
   if((xx%32===3||xx%32===20)&&yy>26&&yy<37)c=pal.light;
   if(kit==='cargo'&&yy>44&&yy<51&&((xx+yy)%16<8))c=pal.accent;
   if(kit==='fighter'&&yy>11&&yy<15)c=pal.accent;
   if(kit==='science'&&yy>48&&yy<52)c=pal.accent;
   if(kit==='alien'&&yy>11&&yy<16)c=pal.accent2;
   if(kit==='stealth'&&yy>48&&yy<51)c=pal.accent;
  }
  const k=(y*W+x)*4,delta=grain;c=[0,1,2].map(i=>Math.max(0,Math.min(255,c[i]+delta)));P[k]=c[0];P[k+1]=c[1];P[k+2]=c[2];P[k+3]=255;
 }
 // Lock opposite borders to identical pixels: exact repeated edges, including corner.
 for(let y=0;y<H;y++)P.copy(P,(y*W+W-1)*4,(y*W)*4,(y*W+1)*4);
 for(let x=0;x<W;x++)P.copy(P,((H-1)*W+x)*4,x*4,(x+1)*4);
 return {width:W,height:H,pixels:P};}
const rows=[];for(const kit of Object.keys(kits))for(const type of ['floor','wall','trim']){const img=make(kit,type,(SEED^fnv(kit+type))>>>0),bytes=shrink(png(img),false).result,file=`${type}.png`,dir=path.join(OUT,'mini-sim/assets/hold-kits/plates',kit);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,file),bytes);rows.push({kit,file,width:img.width/2,height:img.height/2,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}
const manifest={seed:SEED,format:'PNG RGBA; 256x256 / trim 256x32; box-downsampled periodic source',files:rows};fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(`T-03: ${rows.length} PNG, ${rows.reduce((s,r)=>s+r.bytes,0)} bytes`);
