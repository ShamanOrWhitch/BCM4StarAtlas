/** Kinematic arm figures, scored at the actual end of the preparation.
 * 120 BPM visual exercise grid only; no audio access or claims of track analysis. */
export type Axis=[number,number,number];
export type ArmFigure={upper:Axis;fore:Axis};
export type Figure={left:ArmFigure;right:ArmFigure};
export const TUT_BEAT=.5;
export const TUT_PREP=.18;
export const FIGURES:Figure[]=[
 {left:{upper:[1,0,0],fore:[0,1,0]},right:{upper:[-1,0,0],fore:[0,1,0]}},
 {left:{upper:[0,0,1],fore:[-1,0,0]},right:{upper:[0,0,1],fore:[1,0,0]}},
 {left:{upper:[1,0,0],fore:[0,-1,0]},right:{upper:[0,0,1],fore:[1,0,0]}},
 {left:{upper:[0,0,1],fore:[-1,0,0]},right:{upper:[-1,0,0],fore:[0,-1,0]}}
];
export type TutFlow={from:number;to:number;elapsed:number;active:boolean;settled:boolean;queued:number;last:number|null;hits:number;attempts:number;combo:number};
export function createTut():TutFlow{return {from:0,to:0,elapsed:0,active:false,settled:false,queued:0,last:null,hits:0,attempts:0,combo:0};}
export function requestTut(f:TutFlow,dir:number){
  if(!dir)return;
  const d=dir<0?-1:1;
  if(f.active&&!f.settled){f.queued=d;return;}
  f.from=f.to;f.to=(f.to+d+FIGURES.length)%FIGURES.length;f.elapsed=0;f.active=true;f.settled=false;f.queued=0;
}
export function tutPose(f:TutFlow){
  const t=Math.min(1,f.elapsed/TUT_PREP),k=t*t*(3-2*t);
  return {from:f.from,to:f.to,mix:k};
}
export function tickTut(f:TutFlow,dt:number,clock:number){
  if(!f.active||dt<=0)return 0;
  const previous=f.elapsed;f.elapsed+=dt;
  let points=0;
  if(!f.settled&&f.elapsed>=TUT_PREP){
    const actual=clock+Math.max(0,TUT_PREP-previous);
    const error=actual-Math.round(actual/TUT_BEAT)*TUT_BEAT;
    f.last=error;f.attempts++;f.settled=true;
    const good=Math.abs(error)<=.105;
    f.combo=good?f.combo+1:0;if(good)f.hits++;
    points=good?1.5+Math.min(5,f.combo-1)*.15:.25;
    if(f.queued){const d=f.queued,rest=f.elapsed-TUT_PREP;requestTut(f,d);return points+tickTut(f,rest,actual); }
  }
  if(f.settled&&f.elapsed>=TUT_PREP+.38){f.active=false;}
  return points;
}
export function cancelTut(f:TutFlow){f.active=false;f.queued=0;f.settled=true;}
