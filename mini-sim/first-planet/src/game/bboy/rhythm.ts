/** Read-only transient analysis. No synthesized beat grid or playback changes.
 * The melodic lane estimates mid-band attacks, not notes or source separation. */
export type Lane="kick"|"percussion"|"melody";
export type Accent={time:number;strength:number};
export type RhythmChart={name:string;duration:number;bpm?:number;lanes:Record<Lane,Accent[]>};
export const LANES:Lane[]=["kick","percussion","melody"];
export function nearestAccent(chart:RhythmChart|null,lane:Lane,time:number){
  if(!chart){const index=Math.round(time/.5);return {index,error:time-index*.5,strength:1};}
  const events=chart.lanes[lane];
  if(!events.length)return {index:-1,error:Infinity,strength:0};
  let lo=0,hi=events.length;
  while(lo<hi){const m=(lo+hi)>>1;if(events[m].time<time)lo=m+1;else hi=m;}
  const a=Math.max(0,lo-1),b=Math.min(events.length-1,lo);
  const index=Math.abs(events[a].time-time)<=Math.abs(events[b].time-time)?a:b;
  return {index,error:time-events[index].time,strength:events[index].strength};
}
export function upcomingAccent(chart:RhythmChart|null,lane:Lane,time:number){
  if(!chart)return (.5-time%.5)%.5;
  const events=chart.lanes[lane];
  let lo=0,hi=events.length;
  while(lo<hi){const m=(lo+hi)>>1;if(events[m].time<time)lo=m+1;else hi=m;}
  return lo<events.length?events[lo].time-time:null;
}
export function analyzeRhythm(pcm:Float32Array,rate:number,name:string,seconds=180):RhythmChart|null{
  if(!Number.isFinite(rate)||rate<8000||rate>192000||pcm.length<rate*.5)return null;
  const length=Math.min(pcm.length,Math.floor(rate*seconds)),hop=Math.round(rate*.01);
  const lowK=1-Math.exp(-2*Math.PI*120/rate),midK=1-Math.exp(-2*Math.PI*1600/rate);
  let low=0,mid=0;
  const frames:number[][]=[];
  let sum=[0,0,0],count=0;
  for(let i=0;i<length;i++){
    const x=Number.isFinite(pcm[i])?pcm[i]:0;
    low+=lowK*(x-low);mid+=midK*(x-mid);
    sum[0]+=low*low;sum[1]+=(x-mid)**2;sum[2]+=(mid-low)**2;count++;
    if(count===hop){frames.push(sum.map(v=>Math.sqrt(v/count)));sum=[0,0,0];count=0;}
  }
  const lanes:Record<Lane,Accent[]>={kick:[],percussion:[],melody:[]};
  for(let band=0;band<3;band++){
    const lane=LANES[band],values=frames.map(f=>f[band]);
    const flux=values.map((v,i)=>Math.max(0,v-(values[Math.max(0,i-3)]||0)));
    let max=0;for(const v of flux)max=Math.max(max,v);
    if(max<.001)continue;
    let last=-Infinity;
    for(let i=1;i<flux.length-1;i++){
      const f=flux[i],window=flux.slice(Math.max(0,i-35),i);
      const avg=window.reduce((s,v)=>s+v,0)/Math.max(1,window.length);
      if(f<Math.max(.001,max*.065,avg*2.8)||f<flux[i-1]||f<=flux[i+1]||values[i]<.002)continue;
      const time=i*hop/rate;
      if(time-last<(band===0?.14:band===1?.075:.12))continue;
      lanes[lane].push({time,strength:Math.min(1,Math.max(.1,f/max))});last=time;
    }
  }
  return {name:name.slice(0,120),duration:length/rate,lanes};
}
