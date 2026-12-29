#!/usr/bin/env node
/** Deterministic seamless B-boy room texture/theme generator. Built-in Node only. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const here=path.dirname(fileURLToPath(import.meta.url));
const outRoot=path.resolve(process.argv[2]||path.join(here,'../../mini-sim/first-planet/mesh/library/bboy_hall/themes'));
const TAU=Math.PI*2;
const THEMES={
 base:{seed:0xB00B01,description:'Industrial DJ practice room; concrete, gunmetal and cool cyan LED.',colors:{floor:'#414a50',wall:'#606970',mat:'#101e2b',trim:'#34424b',wood:'#805a38',ceiling:'#1c252d',led:'#43d8ff',stickers:'#d9f2f5'},lighting:{ambient:'#a6b4bd',ambientIntensity:.72,directional:'#e7f3f7',directionalIntensity:1.05},fog:{color:'#101923',near:9,far:38},roomBackground:'#101923',worldPalette:null},
 first:{seed:0xF1A57,description:'Twinsun sunset: sandstone pavers, cracked clay, terracotta mat, amber LED and violet sunset accents.',colors:{floor:'#e3924e',wall:'#a95c48',mat:'#a74435',trim:'#6b425d',wood:'#7d492e',ceiling:'#382537',led:'#ffae45',stickers:'#f2a06c'},lighting:{ambient:'#ffc4a0',ambientIntensity:.95,directional:'#ffb15a',directionalIntensity:1.35},fog:{color:'#e56a3a',near:48,far:200},roomBackground:'#ff7a3c',worldPalette:{sky:{top:'#3d245c',mid:'#ff7a3a',low:'#ffc48a'},ground:{sand:'#e3924e',wet:'#c46a45',rock:'#8a4038',grass:'#3f7d68'}}},
 akenat:{seed:0xA4EAA7,description:'Akenat / ONI CSS alias for Fable in planet.ts: violet night stone, teal luminous veins and indigo dance floor.',colors:{floor:'#292044',wall:'#302653',mat:'#202855',trim:'#57d9cf',wood:'#604b47',ceiling:'#17142e',led:'#3affc0',stickers:'#a9fff0'},lighting:{ambient:'#9fb4ff',ambientIntensity:1.05,directional:'#cfd6ff',directionalIntensity:1.05},fog:{color:'#2a2f6e',near:42,far:210},roomBackground:'#1b1446',worldPalette:{sourcePlanetId:'fable (alias akenat/oni)',sky:{top:'#140a33',mid:'#3a2a7a',low:'#2fb7a6'},ground:{sand:'#4a5f7a',wet:'#2c8f8a',rock:'#3a2f63',grass:'#2f9c7c'}}},
 fable:{seed:0xFA8E,description:'Storybook garden hall: light parquet, painted book-like panels, cream-and-blue mat and soft blue light; world lighting follows planet.ts Fable palette.',colors:{floor:'#d2bd8a',wall:'#e4dfc2',mat:'#e7dfc1',trim:'#82a8c4',wood:'#8e6b3c',ceiling:'#d6e4e9',led:'#91dfff',stickers:'#397e9a'},lighting:{ambient:'#9fb4ff',ambientIntensity:1.05,directional:'#cfd6ff',directionalIntensity:1.05},fog:{color:'#2a2f6e',near:42,far:210},roomBackground:'#1b1446',worldPalette:{sourcePlanetId:'fable',sky:{top:'#140a33',mid:'#3a2a7a',low:'#2fb7a6'},ground:{sand:'#4a5f7a',wet:'#2c8f8a',rock:'#3a2f63',grass:'#2f9c7c'}}},
 opus:{seed:0x0F05,description:'Quiet limestone focus room: polished pale stone, restrained slate mat and warm white LED.',colors:{floor:'#d9cbb0',wall:'#d8c9a7',mat:'#596879',trim:'#aaa18e',wood:'#9b815c',ceiling:'#c7b995',led:'#fff0cf',stickers:'#a69d8c'},lighting:{ambient:'#fff1d6',ambientIntensity:.98,directional:'#fff4e0',directionalIntensity:1.4},fog:{color:'#e8d5ab',near:70,far:260},roomBackground:'#e2c793',worldPalette:{sky:{top:'#2b3f63',mid:'#d8b77a',low:'#f4e3bd'},ground:{sand:'#d9cbb0',wet:'#8e8f86',rock:'#6d675c',grass:'#35523d'}}},
 pearce:{seed:0x0EA2CE,description:'Earth-like Pearce gym: spring wood floor, white brick, blue mat, sea teal LED and outdoor graffiti.',colors:{floor:'#ae814d',wall:'#e7e9e7',mat:'#145fa8',trim:'#5a747e',wood:'#a87845',ceiling:'#35444d',led:'#36d7cf',stickers:'#1e64a1'},lighting:{ambient:'#d4e8ff',ambientIntensity:.92,directional:'#fff1d6',directionalIntensity:1.3},fog:{color:'#b4d0e4',near:60,far:240},roomBackground:'#8dbde6',worldPalette:{sky:{top:'#173a7a',mid:'#6aa6e6',low:'#dcebf5'},ground:{sand:'#dac89c',wet:'#9c8c6a',rock:'#707066',grass:'#4c8a3a'}}},
 ioki:{seed:0x10A1,description:'Ioki under Tufa invasion: ribbed steel floor, rust plates and rivets, hazard yellow/black, black rubber mat and orange LED.',colors:{floor:'#57433a',wall:'#784637',mat:'#171719',trim:'#d3952e',wood:'#765340',ceiling:'#30221d',led:'#ff7a25',stickers:'#e7a03b'},lighting:{ambient:'#f0c9a2',ambientIntensity:.86,directional:'#ffe0b4',directionalIntensity:1.22},fog:{color:'#b37249',near:34,far:160},roomBackground:'#c4875a',worldPalette:{sky:{top:'#2a1a20',mid:'#c4875a',low:'#e9c79c'},ground:{sand:'#b4552f',wet:'#7a3322',rock:'#5a2a20',grass:'#8a5c3c'}}},
};
THEMES['studio'] = {
 seed:0x2701,description:'Warm brick rehearsal studio, bamboo boards and soft grey linoleum.',
 colors:{floor:'#e5bd89',wall:'#b56848',mat:'#989796',trim:'#362e2a',wood:'#e5bd89',ceiling:'#302d30',led:'#ffe5b0',stickers:'#ffbe70'},
 lighting:{ambient:'#fff4ed',ambientIntensity:1.42,directional:'#ffe8cd',directionalIntensity:1.6},
 fog:{color:'#b56848',near:18,far:35},roomBackground:'#362e2a',worldPalette:null,studio:true
};
THEMES['street'] = {
 seed:0x2805,description:'Ioki underground, painted brick, scratched floor and red corner lights.',
 colors:{floor:'#967252',wall:'#714541',mat:'#282429',trim:'#393537',wood:'#967252',ceiling:'#302d30',led:'#ff344a',stickers:'#5eead6'},
 lighting:{ambient:'#fff4ed',ambientIntensity:1.42,directional:'#ffe8cd',directionalIntensity:1.6},
 fog:{color:'#714541',near:18,far:35},roomBackground:'#393537',worldPalette:null,studio:true
};
THEMES['loft'] = {
 seed:0x2803,description:'Dark loft with brass barre, steel lockers and ivy.',
 colors:{floor:'#79513a',wall:'#583835',mat:'#302e31',trim:'#403c39',wood:'#79513a',ceiling:'#302d30',led:'#f9edda',stickers:'#b4884b'},
 lighting:{ambient:'#fff4ed',ambientIntensity:1.42,directional:'#ffe8cd',directionalIntensity:1.6},
 fog:{color:'#583835',near:18,far:35},roomBackground:'#403c39',worldPalette:null,studio:true
};
THEMES['gallery'] = {
 seed:0x2804,description:'Pearce gallery: linen panels, gold rails, navy velvet and pale oak.',
 colors:{floor:'#ead1a2',wall:'#aaa7a1',mat:'#376499',trim:'#72675a',wood:'#ead1a2',ceiling:'#302d30',led:'#ffebba',stickers:'#ebc374'},
 lighting:{ambient:'#fff4ed',ambientIntensity:1.42,directional:'#ffe8cd',directionalIntensity:1.6},
 fog:{color:'#aaa7a1',near:18,far:35},roomBackground:'#72675a',worldPalette:null,studio:true
};
function rgba(hex,a=255){const s=hex.replace('#','');return [parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16),a];}
function parse(hex){return rgba(hex);}
function blend(a,b,t){return a.map((x,i)=>Math.round(x*(1-t)+b[i]*t));}
function hash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function rng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)|0;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function png(width,height,pixels){const chunk=(tag,data)=>{const t=Buffer.from(tag),b=Buffer.alloc(12+data.length);b.writeUInt32BE(data.length,0);t.copy(b,4);data.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,8+data.length)),8+data.length);return b;};const rows=Buffer.alloc(height*(width*4+1));for(let y=0;y<height;y++){const o=y*(width*4+1);rows[o]=0;pixels.copy(rows,o+1,y*width*4,(y+1)*width*4);}const ih=Buffer.alloc(13);ih.writeUInt32BE(width,0);ih.writeUInt32BE(height,4);ih[8]=8;ih[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))]);}
function newPix(w,h,color){const a=Buffer.alloc(w*h*4);for(let i=0;i<w*h;i++)for(let k=0;k<4;k++)a[i*4+k]=color[k];return a;}
function set(p,w,x,y,c){if(x<0||y<0||x>=w)return;const i=(y*w+x)*4;for(let k=0;k<4;k++)p[i+k]=c[k];}
function rect(p,w,h,x0,y0,x1,y1,c){x0=Math.max(0,Math.floor(x0));x1=Math.min(w,Math.ceil(x1));y0=Math.max(0,Math.floor(y0));y1=Math.min(h,Math.ceil(y1));for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)set(p,w,x,y,c);}
function circle(p,w,h,cx,cy,r,c,stroke=null,sw=1){const x0=Math.max(0,Math.floor(cx-r-sw)),x1=Math.min(w,Math.ceil(cx+r+sw)),y0=Math.max(0,Math.floor(cy-r-sw)),y1=Math.min(h,Math.ceil(cy+r+sw));for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const d=Math.hypot(x-cx,y-cy);if(d<=r)set(p,w,x,y,c);else if(stroke&&d<=r+sw)set(p,w,x,y,stroke);}}
function line(p,w,h,x0,y0,x1,y1,c,th=1){const n=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))));for(let i=0;i<=n;i++){const t=i/n;circle(p,w,h,x0+(x1-x0)*t,y0+(y1-y0)*t,th/2,c);}}
function seal(p,w,h){for(let x=0;x<w;x++)for(let k=0;k<4;k++){p[((h-1)*w+x)*4+k]=p[x*4+k];p[(x*w+w-1)*4+k]=p[x*w*4+k];}}
function tileTex(t,kind){const w=512,h=512,p=newPix(w,h,parse(t.colors[kind]));const rand=rng(t.seed+(kind==='floor'?1:2));const base=parse(t.colors[kind]);const dark=blend(base,[10,11,18,255],kind==='floor'?.23:.18),light=blend(base,[255,255,255,255],.12);let tile=128;
 if(t.id==='pearce'&&kind==='floor')tile=64;
 if(t.id==='fable'&&kind==='floor')tile=40;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let c=base.slice(),u=x%tile,v=y%tile;
  if(t.studio){
   if(t.id==='gallery'&&kind==='wall'){
    // Padded fabric panels, fine warp and weft, recessed seams.
    const edge=Math.min(x%256,255-x%256,y,511-y);
    const shade=edge<4?-38:edge<10?7:(x%4<2?2:-2)+(y%4<2?2:-2);
    set(p,w,x,y,base.map((v,k)=>k===3?255:v+shade));
    continue;
   }
   // One metre. Stagger board ends and alternate brick courses at the tile edge.
   const floor=kind==='floor', row=y>>6, col=(x+row*128)%(floor?512:256);
   const tone=(((row*7+Math.floor((x+row*128)/256)%2*3)%11)-5)*3;
   const grain=floor?Math.round(3*Math.sin(y*1.7+Math.sin(TAU*x/512)*2)):0;
   const light=floor?0:Math.round(21*Math.sin(Math.PI*x/512)**4*Math.sin(Math.PI*y/512)**2);
   const delta=col<4||y%64<4?(floor?-45:43):tone+grain+light;
   c=base.map((v,k)=>k===3?255:Math.max(0,Math.min(255,v+delta)));
  }
  else if(t.id==='fable'&&kind==='floor'){const plank=(Math.floor(y/40)+Math.floor(x/128))%2;c=blend(base,plank?[122,83,48,255]:[245,225,174,255],.26);if(v<3)c=dark;else if(u<2)c=dark;const grain=(Math.sin(x*.16+Math.floor(y/40)*1.7)+Math.sin(x*.038+y*.31))*.025;c=blend(c,grain>0?light:dark,Math.abs(grain));}
  else if(t.id==='fable'&&kind==='wall'){const col=Math.floor(x/128)%4,book=[parse('#d8d0ab'),parse('#c7d8d7'),parse('#d9c9ac'),parse('#c7d5bd')][col],uu=x%128,vv=y%256;c=blend(base,book,.38);if(uu<4||vv<4||vv>251)c=dark;else if(uu<8||uu>119)c=parse(t.colors.trim);const spine=(uu<17||uu>110);if(spine)c=blend(book,parse(t.colors.wood),.25);const vineX=64+12*Math.sin(vv*.018+col*1.3),dx=uu-vineX,phase=vv%52,leaf=(Math.abs(Math.abs(dx)-8)<7&&Math.abs(phase-26)<4);if(vv>20&&vv<238&&Math.abs(dx)<1.7)c=parse(t.colors.led);else if(vv>20&&vv<238&&leaf)c=parse('#5e9270');else if(Math.abs(dx)<2&&phase<2)c=parse(t.colors.trim);}
  else if(t.id==='pearce'&&kind==='floor'){const plank=Math.floor(y/tile)%2;c=blend(base,plank?[115,75,42,255]:[244,211,152,255],.26);if(v<4)c=dark;if((x+Math.floor(y/tile)*32)%tile<2)c=dark;const grain=(Math.sin(x*.09+y*.04)+Math.sin(x*.035+y*.19))*.035;c=blend(c,grain>0?light:dark,Math.abs(grain));}
  else if(t.id==='ioki'&&kind==='floor'){const rib=(x%32);if(rib<4)c=dark;else if(rib<8)c=blend(base,light,.22);const panelx=x%128,panely=y%128;if(panelx<3||panely<3)c=dark;if((panelx<8&&panely<8)||((127-panelx)<8&&panely<8))circle(p,w,h,x,y,2,parse(t.colors.trim));}
  else{const grout=(u<4||v<4);if(grout)c=dark;else{const shade=(Math.sin((x%tile)*.055+Math.floor(y/tile))*.045+Math.cos((y%tile)*.06+Math.floor(x/tile))*.04);c=blend(base,shade>0?light:dark,Math.abs(shade));}
   if(t.id==='ioki'&&kind==='wall'&&((u<5&&v<5)||((tile-u)<5&&v<5)))c=parse(t.colors.trim);
   if(t.id==='first'&&kind==='wall'){const crack=Math.abs(((x*7+y*11+(Math.floor(x/tile)*13))%97)-48);if(crack<1&&u>10&&v>10)c=dark;}
   if((t.id==='akenat'&&kind==='wall')||(t.id==='akenat'&&kind==='floor')){const vein=Math.abs(Math.sin(x*.035+Math.sin(y*.018)*2)+Math.sin(y*.032+x*.011));if(vein<.035&&u>7&&v>7)c=parse(t.colors.led);}
   if(t.id==='ioki'&&kind==='floor'&&((u<5&&v<5)||((tile-u)<5&&(tile-v)<5)))c=parse(t.colors.trim);
  }
  set(p,w,x,y,c);
 }
 // Add corner rivets/fasteners at every repeating panel intersection, keeping exact tile periodicity.
 if(t.id==='ioki'||t.id==='base'||t.id==='opus')for(let y=8;y<h;y+=tile)for(let x=8;x<w;x+=tile)circle(p,w,h,x,y,3,t.id==='ioki'?parse('#d7a24a'):blend(base,[215,223,227,255],.28),dark,1);
 // Ioki hazard stripes are a tileable border detail, not a room-wide distracting checker.
 if(t.id==='ioki'&&kind==='floor')for(let y=tile-16;y<tile;y++)for(let x=0;x<tile;x++)if((x%24)<11)set(p,w,x,y,parse('#e8ae37'));
 seal(p,w,h);return png(w,h,p);}
function matTex(t){const w=512,h=512,p=newPix(w,h,parse(t.colors.mat)),base=parse(t.colors.mat),accent=parse(t.colors.led),trim=parse(t.colors.trim),rngf=rng(t.seed+7);const s=8;
 if(t.studio){
  for(let i=0;i<50;i++){
   const x=25+randInt(432),y=24+randInt(464);
   line(p,w,h,x,y,x+randInt(25),y+2,blend(base,accent,.09),1);
  }
  function randInt(n){return Math.floor(rngf()*n);}
  for(const x of [12,498])rect(p,w,h,x,12,x+2,500,trim);
  for(const y of [12,498])rect(p,w,h,12,y,500,y+2,trim);
  return png(w,h,p);
 }
 // Inner border, octagonal corner marks, central ring, crosshair and four quadrant marks.
 rect(p,w,h,18,18,494,24,trim);rect(p,w,h,18,488,494,494,trim);rect(p,w,h,18,24,24,488,trim);rect(p,w,h,488,24,494,488,trim);
 const cx=256,cy=256;for(const r of [170,174])for(let a=0;a<2048;a++){const ang=TAU*a/2048;circle(p,w,h,cx+Math.cos(ang)*r,cy+Math.sin(ang)*r,2,accent);}
 for(let k=-1;k<=1;k++)if(k!==0){rect(p,w,h,22,cy+k*22-1,490,cy+k*22+1,trim);rect(p,w,h,cx+k*22-1,22,cx+k*22+1,490,trim);}
 circle(p,w,h,cx,cy,13,accent,trim,3);circle(p,w,h,cx,cy,5,parse('#ffffff'));
 // Soft sparse flecks provide rubber/fabric grain without breaking the theme seed.
 for(let i=0;i<420;i++){const x=28+Math.floor(rngf()*456),y=28+Math.floor(rngf()*456);if(Math.abs(Math.hypot(x-cx,y-cy)-172)>8)set(p,w,x,y,blend(base,[255,255,255,255],.045));}
 return png(w,h,p);}
const POSES=[
 [128,55,128,91,128,140,90,111,65,154,166,111,191,151,100,174,76,208,155,174,184,207],
 [99,95,126,116,151,145,82,94,48,123,170,91,213,65,106,181,55,208,185,166,220,181],
 [144,65,146,102,117,145,105,126,63,177,190,87,213,45,98,175,72,204,166,143,216,165],
 [109,105,133,117,156,138,82,90,53,55,182,93,218,144,118,170,78,198,179,173,218,211],
 [129,73,130,108,128,151,95,96,65,76,165,98,192,66,108,165,91,188,151,158,174,188],
 [128,54,128,90,128,138,91,101,64,132,166,101,192,133,105,177,77,212,152,177,180,210],
 [145,89,137,121,111,151,95,103,67,78,178,103,216,86,93,172,61,205,151,171,200,196],
 [128,92,140,119,111,150,101,104,78,77,175,103,205,67,98,179,68,212,154,176,198,209],
];
function stickerAtlas(t){const w=1024,h=512,p=newPix(w,h,[0,0,0,0]),accent=parse(t.colors.stickers),led=parse(t.colors.led),dark=parse(t.colors.ceiling),wood=parse(t.colors.wood);
 for(let k=0;k<8;k++){const ox=(k%4)*256,oy=Math.floor(k/4)*256;const [hx,hy,sx,sy,px,py,lex,ley,lwx,lwy,rex,rey,rwx,rwy,lkx,lky,lwx2,lwy2,rkx,rky,rwx2,rwy2]=POSES[k];
  // A break-dance pose is a readable articulated silhouette: neck, torso, paired arms and split legs.
  const tx=x=>ox+22+x*.82,ty=y=>oy+12+y*.9;
  const segments=[
   [sx,sy,px,py,25],[hx,hy+12,sx,sy,12],
   [sx,sy,lex,ley,16],[lex,ley,lwx,lwy,13],[sx,sy,rex,rey,16],[rex,rey,rwx,rwy,13],
   [px,py,lkx,lky,18],[lkx,lky,lwx2,lwy2,15],[px,py,rkx,rky,18],[rkx,rky,rwx2,rwy2,15],
  ];
  for(const [x0,y0,x1,y1,th] of segments)line(p,w,h,tx(x0),ty(y0),tx(x1),ty(y1),dark,th+9);
  for(const [x0,y0,x1,y1,th] of segments)line(p,w,h,tx(x0),ty(y0),tx(x1),ty(y1),accent,th);
  // Joints, a vivid head/helmet, a shirt stripe and sneaker soles read at thumbnail scale.
  for(const [x,y] of [[lex,ley],[rex,rey],[lkx,lky],[rkx,rky]])circle(p,w,h,tx(x),ty(y),6,wood,dark,3);
  circle(p,w,h,tx(hx),ty(hy),12,accent,dark,5);
  line(p,w,h,tx(sx),ty(sy),tx(px),ty(py),led,4);
  for(const [x,y] of [[lwx,lwy],[rwx,rwy],[lwx2,lwy2],[rwx2,rwy2]])line(p,w,h,tx(x)-4,ty(y)+2,tx(x)+5,ty(y)+2,dark,4);
  // Tiny theme-specific glints (kept transparent outside the sticker art).
  if(t.id==='akenat'||t.id==='ioki'||t.id==='base')for(const [dx,dy] of [[34,38],[218,50],[211,209],[42,215]]){circle(p,w,h,ox+dx,oy+dy,2,led);}
 }
 return png(w,h,p);}
const limit=120*1024,all=[];
for(const [id,theme] of Object.entries(THEMES)){
 theme.id=id;const folder=path.join(outRoot,id);fs.mkdirSync(folder,{recursive:true});const files={floor:tileTex(theme,'floor'),wall:tileTex(theme,'wall'),mat:matTex(theme),stickers:stickerAtlas(theme)};const rows=[];
 for(const [name,buf] of Object.entries(files)){if(buf.length>limit)throw Error(`${id}/${name}.png is ${buf.length} bytes; limit ${limit}`);const file=path.join(folder,`${name}.png`);fs.writeFileSync(file,buf);rows.push({file:`${name}.png`,px:name==='stickers'?'1024×512':'512×512',bytes:buf.length});}
 const config={id,seed:`0x${theme.seed.toString(16).toUpperCase()}`,description:theme.description,units:'1 UV repeat = 1 metre on floor and wall; mat.png covers the complete 6×6 m dance mat.',materials:{floor:{map:'floor.png'},mat:{map:'mat.png'},wall:{map:'wall.png'},trim:{color:theme.colors.trim},wood:{color:theme.colors.wood},led:{color:theme.colors.led,emissive:theme.colors.led,intensity:id==='opus'?.72:1.8},ceiling:{color:theme.colors.ceiling},stickers:{map:'stickers.png',alpha:true}},colors:theme.colors,lighting:theme.lighting,fog:theme.fog,roomBackground:theme.roomBackground,worldPalette:theme.worldPalette,textureFormat:'PNG RGBA, generated deterministically; WebP omitted because built-in Node has no encoder.',files:rows};
 const json=Buffer.from(JSON.stringify(config,null,2)+'\n');if(json.length>limit)throw Error(`${id}/theme.json exceeds per-file limit`);fs.writeFileSync(path.join(folder,'theme.json'),json);rows.push({file:'theme.json',px:'—',bytes:json.length});const total=rows.reduce((s,x)=>s+x.bytes,0);if(total>400*1024)throw Error(`${id} totals ${total} bytes; limit 409600`);all.push({theme:id,total,files:rows});console.log(`${id}: ${total} bytes`);for(const r of rows)console.log(`  ${r.file.padEnd(14)} ${String(r.px).padEnd(10)} ${r.bytes}`);
}
fs.writeFileSync(path.join(outRoot,'textures-report.json'),JSON.stringify({status:'PASS',themes:all},null,2)+'\n');
