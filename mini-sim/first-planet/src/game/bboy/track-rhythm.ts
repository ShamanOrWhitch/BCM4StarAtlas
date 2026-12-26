/** IDEA-156: the hall follows the track that is playing, not a constant. Never changes playback.
 * The music is studied once by tools/bboy-hall/beats.mjs; the game reads the small finished chart, because
 * decoding a ten-minute track in the page takes hundreds of megabytes a phone does not have. */
import {LANES,type Accent,type Lane,type RhythmChart} from "./rhythm";

/** How strongly the accents repeat at this tempo, and where in the beat they fall. */
function pulse(events:Accent[],bpm:number){
  let sum=0,phase=0;
  for(const [harmonic,weight] of [[1,1],[2,.7],[4,.5]]){
    const w=bpm/60*harmonic*2*Math.PI;let x=0,y=0;
    for(const e of events){x+=e.strength*Math.cos(w*e.time);y+=e.strength*Math.sin(w*e.time);}
    if(harmonic===1)phase=Math.atan2(y,x);
    sum+=weight*Math.hypot(x,y);
  }
  return {sum,phase};
}
function windows(events:Accent[],seconds:number){
  const out:Accent[][]=[];
  for(const e of events)(out[Math.floor(e.time/seconds)]??=[]).push(e);
  return out;
}
/** Beats per minute of the whole track, or null when no tempo stands out (a pause, noise, free time). */
export function estimateTempo(chart:RhythmChart):number|null{
  const events=[...chart.lanes.kick,...chart.lanes.percussion,...chart.lanes.melody];
  if(events.length<24)return null;
  const best=(from:number,to:number,step:number,parts:Accent[][])=>{
    let top=0,at=0,sum=0,n=0;
    for(let bpm=from;bpm<=to+1e-9;bpm+=step){
      let s=0;for(const part of parts)if(part)s+=pulse(part,bpm).sum;
      sum+=s;n++;if(s>top){top=s;at=bpm;}
    }
    return {at,clear:top/(sum/n||1)};
  };
  const coarse=best(70,190,.5,windows(events,20));
  if(coarse.clear<2.5)return null;
  return Math.round((best(coarse.at-1,coarse.at+1,.1,windows(events,60))).at*10)/10;
}
/** Real accents only, at most about one a beat: the strong ones, those on the pulse first.
 * Nothing is added where the music is silent, and no accent is moved to the grid. */
export function followChart(chart:RhythmChart):RhythmChart|null{
  const bpm=estimateTempo(chart);
  if(!bpm)return null;
  const beat=60/bpm,span=20;
  const phases=windows([...chart.lanes.kick,...chart.lanes.percussion,...chart.lanes.melody],span).map(part=>pulse(part,bpm).phase);
  const thin=(events:Accent[])=>{
    const weigh=(e:Accent)=>e.strength*(1+.7*Math.cos(2*Math.PI*e.time/beat-(phases[Math.floor(e.time/span)]??0)));
    const slots=new Map<number,Accent[]>(),kept:Accent[]=[];
    for(const {e} of events.map(e=>({e,w:weigh(e)})).sort((a,b)=>b.w-a.w)){
      const slot=Math.floor(e.time/beat);
      if([slot-1,slot,slot+1].some(s=>slots.get(s)?.some(k=>Math.abs(k.time-e.time)<beat*.8)))continue;
      const list=slots.get(slot);if(list)list.push(e);else slots.set(slot,[e]);
      kept.push(e);
    }
    return kept.sort((a,b)=>a.time-b.time);
  };
  return {...chart,bpm,lanes:{...chart.lanes,kick:thin(chart.lanes.kick),melody:thin(chart.lanes.melody)}};
}

/** The finished chart as a file: milliseconds and hundredths, about 30 KB for ten minutes. */
export const packChart=(c:RhythmChart)=>({v:1,name:c.name,duration:Math.round(c.duration*100)/100,bpm:c.bpm,
  lanes:Object.fromEntries(LANES.map(l=>[l,c.lanes[l].flatMap(e=>[Math.round(e.time*1000),Math.round(e.strength*100)])]))});
export function unpackChart(value:unknown):RhythmChart|null{
  const v=value as {v?:number;name?:string;duration?:number;bpm?:number;lanes?:Record<Lane,number[]>}|null;
  if(v?.v!==1||!(Number(v.duration)>0)||!(Number(v.bpm)>0)||!v.lanes)return null;
  const lane=(l:Lane)=>{const n=v.lanes![l]??[],out:Accent[]=[];for(let i=0;i+1<n.length;i+=2)out.push({time:n[i]/1000,strength:n[i+1]/100});return out;};
  return {name:String(v.name??""),duration:v.duration!,bpm:v.bpm!,lanes:{kick:lane("kick"),percussion:lane("percussion"),melody:lane("melody")}};
}
/** Tracks of the hall that have a chart in first-planet/beats. Any other track keeps the practice grid. */
export const CHARTED=["supaflex","tower","fp","desertrace"];
export function chartName(url:string){
  let file=url.split(/[?#]/)[0].split("/").pop()??"";
  try{file=decodeURIComponent(file);}catch{/* a stray percent sign */}
  const name=file.replace(/\.mp3$/i,"").toLowerCase();
  return CHARTED.includes(name)?name:null;
}
export function createTrackRhythm(load:(name:string)=>Promise<unknown>=loadChart){
  const known=new Map<string,RhythmChart|null>();
  return {
    /** The length tells another recording under the same name: its accents would be wrong. */
    chart(url:string,duration:number){
      const chart=known.get(chartName(url)??"")??null;
      return chart&&Math.abs(chart.duration-duration)<.5?chart:null;
    },
    async request(url:string){
      const name=chartName(url);
      if(!name||known.has(name))return;
      known.set(name,null);
      try{known.set(name,unpackChart(await load(name)));}
      catch{known.delete(name);/* offline: ask again at the next visit; the practice grid stays */}
    },
  };
}
async function loadChart(name:string){
  const base=(globalThis as {BCMFirstPlanetConfig?:{meshBase?:string}}).BCMFirstPlanetConfig?.meshBase;
  if(!base)throw new Error("no planet folder");
  const reply=await fetch(new URL("../beats/"+name+".json",new URL(base,location.href)));
  if(!reply.ok)throw new Error("no chart");
  return reply.json();
}
