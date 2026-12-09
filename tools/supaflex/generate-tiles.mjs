#!/usr/bin/env node
/** Six deterministic 512px seamless SupaFlex side-tile textures. Pure Node.js, no packages/network. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const OUT=path.resolve(process.argv[2]||path.join(here,'../../mini-sim/first-planet/mesh/library/supaflex/tiles'));
const SIZE=512;
function rgb(h){h=h.replace('#','');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),255];}
function mix(a,b,t){return a.map((v,i)=>Math.round(v*(1-t)+b[i]*t));}
function rng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)|0;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function encodePng(w,h,p){const chunk=(tag,data)=>{const t=Buffer.from(tag),o=Buffer.alloc(12+data.length);o.writeUInt32BE(data.length,0);t.copy(o,4);data.copy(o,8);o.writeUInt32BE(crc32(o.subarray(4,8+data.length)),8+data.length);return o;};const raw=Buffer.alloc(h*(w*4+1));for(let y=0;y<h;y++){const o=y*(w*4+1);raw[o]=0;p.copy(raw,o+1,y*w*4,(y+1)*w*4);}const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);}
function put(p,x,y,c){x=(x%SIZE+SIZE)%SIZE;y=(y%SIZE+SIZE)%SIZE;const i=(y*SIZE+x)*4;for(let k=0;k<4;k++)p[i+k]=c[k];}
function disk(p,cx,cy,r,c,stroke=null,sw=1){for(let y=Math.floor(cy-r-sw);y<=Math.ceil(cy+r+sw);y++)for(let x=Math.floor(cx-r-sw);x<=Math.ceil(cx+r+sw);x++){const d=Math.hypot(x-cx,y-cy);if(d<=r)put(p,x,y,c);else if(stroke&&d<=r+sw)put(p,x,y,stroke);}}
function line(p,x0,y0,x1,y1,c,width=1){const n=Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0)));for(let i=0;i<=n;i++){const t=n?i/n:0,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t,r=Math.max(0,width/2);for(let yy=Math.floor(y-r);yy<=Math.ceil(y+r);yy++)for(let xx=Math.floor(x-r);xx<=Math.ceil(x+r);xx++)if(Math.hypot(xx-x,yy-y)<=r+.35)put(p,xx,yy,c);}}
function seal(p){for(let x=0;x<SIZE;x++)for(let k=0;k<4;k++){p[((SIZE-1)*SIZE+x)*4+k]=p[x*4+k];p[(x*SIZE+SIZE-1)*4+k]=p[x*SIZE*4+k];}}
function base(hex){const c=rgb(hex),p=Buffer.alloc(SIZE*SIZE*4);for(let i=0;i<SIZE*SIZE;i++)for(let k=0;k<4;k++)p[i*4+k]=c[k];return p;}
function noise(p,seed,amp=5){const phase=(seed%997)/997*6.28318530718;for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const v=(Math.sin(x*.035+Math.sin(y*.017+phase)*2)+Math.cos(y*.031-x*.013+phase))*.5;const d=Math.round(v*amp);const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=Math.max(0,Math.min(255,p[i+k]+d));}return p;}
function grass(){const p=noise(base('#244a31'),0x51A55,5),dark=rgb('#172f22'),blade=rgb('#4b8050'),pale=rgb('#72955a'),soil=rgb('#483e2d'),r=rng(0x51A55);for(let i=0;i<1600;i++){const x=Math.floor(r()*SIZE),y=Math.floor(r()*SIZE),h=3+Math.floor(r()*11),dx=Math.floor((r()-.5)*7),c=i%7===0?soil:i%3===0?pale:blade;line(p,x,y,x+dx,y-h,c,1+r()*2);if(i%13===0)disk(p,x,y,1,dark); }seal(p);return p;}
function glass(){const p=noise(base('#10467a'),0xB1A55,4),dark=rgb('#082b52'),edge=rgb('#4e94c4'),shine=rgb('#a4e5ff'),tile=128;for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const u=x%tile,v=y%tile;if(u<4||v<4){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=dark[k];}else if(u<10||v<10){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=edge[k];}}
 for(let yy=9;yy<SIZE;yy+=tile)for(let xx=9;xx<SIZE;xx+=tile){disk(p,xx,yy,2,shine);line(p,xx+14,yy+18,xx+96,yy+9,mix(rgb('#367bb3'),shine,.35),2);}seal(p);return p;}
function masonry(){const p=noise(base('#737980'),0x6A4D,5),mortar=rgb('#343a3e'),light=rgb('#a2a8ad'),bh=64,bw=128;for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const row=Math.floor(y/bh),shift=(row%2)*64,u=((x+shift)%bw),v=y%bh;if(u<4||v<4||v>bh-4){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=mortar[k];}else if(v<8||u<8){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=light[k];}}
 seal(p);return p;}
function distanceSegment(px,py,a,b){const vx=b[0]-a[0],vy=b[1]-a[1],den=vx*vx+vy*vy||1,t=Math.max(0,Math.min(1,((px-a[0])*vx+(py-a[1])*vy)/den));return Math.hypot(px-a[0]-t*vx,py-a[1]-t*vy);}
function cracked(seed,ice){const p=noise(base(ice?'#8ec5dd':'#656a6b'),seed,ice?5:7),linecol=rgb(ice?'#e4fbff':'#292d2c'),glow=rgb(ice?'#58b8e2':'#a8aaa4'),dark=rgb(ice?'#4e94b9':'#414545'),r=rng(seed),segs=[];for(let i=0;i<18;i++){const x=r()*SIZE,y=r()*SIZE,a=r()*Math.PI*2,len=35+r()*110,b=[x+Math.cos(a)*len,y+Math.sin(a)*len];segs.push([[x,y],b]);for(let branch=0;branch<2;branch++){const t=.25+r()*.55,bx=x+(b[0]-x)*t,by=y+(b[1]-y)*t,aa=a+(r()-.5)*1.65,ll=18+r()*56;segs.push([[bx,by],[bx+Math.cos(aa)*ll,by+Math.sin(aa)*ll]]);}}
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){let d=99;for(const [a,b] of segs)for(const ox of [-SIZE,0,SIZE])for(const oy of [-SIZE,0,SIZE])d=Math.min(d,distanceSegment(x,y,[a[0]+ox,a[1]+oy],[b[0]+ox,b[1]+oy]));if(d<1.2){const c=d<.45?linecol:glow;const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=c[k];}else if(d<2.6){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=dark[k];}}
 // subtle frozen crystalline facets or stone grain across each repeat.
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const v=(Math.sin(x*.07+y*.022)+Math.cos(y*.06-x*.018))*.5;if(v>.83){const i=(y*SIZE+x)*4;p[i]=Math.min(255,p[i]+(ice?18:7));p[i+1]=Math.min(255,p[i+1]+(ice?23:8));p[i+2]=Math.min(255,p[i+2]+(ice?26:9));}}
 seal(p);return p;}
function metal(){const p=noise(base('#48515a'),0x4E7A1,4),dark=rgb('#242b32'),light=rgb('#89949d'),rivet=rgb('#bac1c5');for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const rib=x%32;if(rib<4){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=dark[k];}else if(rib<8){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=light[k];}}
 for(let y=12;y<SIZE;y+=128)for(let x=12;x<SIZE;x+=128){disk(p,x,y,5,rivet,dark,2);disk(p,x,y,1,dark);}
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const u=x%128,v=y%128;if(u<3||v<3){const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)p[i+k]=dark[k];}}
 seal(p);return p;}
const files=[['grass',grass],['blue_glass',glass],['gray_masonry',masonry],['ice_cracks',()=>cracked(0x1CE5,true)],['cracked_stone',()=>cracked(0x57A0E,false)],['riveted_metal',metal]];
fs.mkdirSync(OUT,{recursive:true});const report=[];
for(const [name,build] of files){const p=build(),bytes=encodePng(SIZE,SIZE,p),file=path.join(OUT,`supaflex_tile_${name}.png`);if(bytes.length>120*1024)throw Error(`${name} texture exceeds 120 KiB (${bytes.length})`);fs.writeFileSync(file,bytes);report.push({file:path.basename(file),size_px:'512×512',bytes:bytes.length});console.log(`${path.basename(file)} 512×512 ${bytes.length} bytes`);}
fs.writeFileSync(path.join(OUT,'tiles-report.json'),JSON.stringify({status:'PASS',format:'PNG RGBA; 512×512; seamless edges; deterministic seeded procedural patterns',files:report},null,2)+'\n');
