// node build.mjs OUT… : records.js out of the measured records (measure.mjs). First what the owner puts first: G:/remaster/acid and its voices without music.
import {readFileSync,writeFileSync} from "fs";
const all=process.argv.slice(2).flatMap(f=>JSON.parse(readFileSync(f,"utf8"))),by=n=>all.find(r=>r.name===n),src=readFileSync("records.js","utf8"),old=JSON.parse(src.slice(src.indexOf("=")+1).replace(/;\s*$/,"")).filter(r=>!r.group||r.group===3);
const smooth=(l,n)=>l.map((_,i)=>{let a=0,c=0;for(let j=Math.max(0,i-n);j<=Math.min(l.length-1,i+n);j++){a+=l[j];c++}return a/c});
function phrases(r){const top=[...r.p].sort((a,b)=>a-b)[Math.floor(r.p.length*.9)],on=smooth(r.p,1).map(x=>x>Math.max(3,top*.10)),l=[];let a=-1,q=0;for(let i=0;i<=on.length;i++){if(on[i]){if(a<0)a=i;q=0}else if(a>=0&&(++q>=5||i===on.length)){const b=i-q+1;if(b-a>=6)l.push([a,b]);a=-1;q=0}}
 // a long run is cut where it is quietest, until a piece is no longer than nine seconds
 const s=smooth(r.p,1);for(let n=0;n<l.length;){const[a,b]=l[n];if(b-a<=90){n++;continue}let m=-1;for(let i=a+Math.max(20,Math.round((b-a)*.2));i<=b-Math.max(20,Math.round((b-a)*.2));i++)if(m<0||s[i]<s[m])m=i;l.splice(n,1,[a,m],[m,b])}
 return l.map(([a,b])=>{const h=r.h.slice(a,b).filter(Boolean).sort((x,y)=>x-y);return[+Math.max(0,a/10-.1).toFixed(1),+Math.min(r.dur,b/10+.1).toFixed(1),h.length>2?h[h.length>>1]:0]})}
// a voice counts as high when the middle of a second is above 235 Hz
const high=(h,v,clean)=>h.map((_,i)=>{const w=[];for(let j=Math.max(0,i-5);j<=Math.min(h.length-1,i+5);j++)if(h[j]&&(clean||v[j]>10))w.push(h[j]);w.sort((a,b)=>a-b);return w.length>3?(w[w.length>>1]>=235?2:1):0});
const make=(n,title,group,clean)=>{const r=by(n);if(!r)throw Error(n);const o={f:r.f,name:title,dur:r.dur,p:r.p,k:high(r.h,r.v,clean),group};if(clean)o.phrases=phrases(r);return o};
const out=[make("0 глава Stems/0 Lead Vocals","0 глава, голос без музыки",1,true),make("0 глава Stems (1)/0 Lead Vocals","0 глава, голос без музыки, второй вариант",1,true),
 make("remaster 0 глава","0 глава, ремастер",2),make("0 глава","0 глава",2),make("0 глава 2 reshade","0 глава 2 reshade",2),make("Девочка1","Девочка 1",2),make("Девочка2","Девочка 2",2),make("Девочка3","Девочка 3",2),make("сказки30","сказки30",2),...old.map(r=>({f:r.f,name:r.name,dur:r.dur,p:r.p,k:r.k||(r.v?r.v.map(v=>v>19?1:0):null),group:3}))];
writeFileSync("records.js","// Built from the owner's records by build.mjs; only loudness and pitch, no sound. Ten numbers a second.\nwindow.RECORDS="+JSON.stringify(out)+";\n");
for(const r of out)if(r.phrases)console.log(r.name,r.phrases.length,"phrases, high",r.phrases.filter(q=>q[2]>=235).length,r.phrases.slice(0,60).map(q=>q[0]+"-"+q[1]+"/"+q[2]).join(" "));
