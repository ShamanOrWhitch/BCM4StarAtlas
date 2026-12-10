/** IDEA-079: analytic damped impulse, in seconds. No frame integration, DOM or THREE.
 * Absolute response is useful for a contact rebound which cannot sink into the floor.
 * At rest the result is exactly zero; no accumulated drift or frame-rate dependency.
 */
export function dampedImpulse(age:number, velocity:number, frequency:number, damping:number, duration:number):number {
  if(!Number.isFinite(age)||age<=0||age>=duration||frequency<=0||damping<0)return 0;
  const w=2*Math.PI*frequency;
  const envelope=Math.exp(-damping*age);
  // Fade the last 20% to rest without a discontinuous cut.
  const tail=Math.min(1,(duration-age)/(duration*.2));
  return velocity/w*Math.sin(w*age)*envelope*tail;
}

/** IDEA-079: an existing touchdown gives a short, nonpenetrating visual rebound.
 * No contact changes simulation height, velocity or collision. */
export function shipLandingBounce(contact:{at:number;speed:number}|null,now:number):number {
  if(!contact || !Number.isFinite(contact.speed) || contact.speed<=0.5)return 0;
  return Math.min(.18,Math.abs(dampedImpulse(now-contact.at,Math.min(3,contact.speed*.35),2.6,5.8,.85)));
}

/** Visual-only death impact; a dead mob never becomes a gameplay obstacle again.
 * Weak ownership by mob object prevents replay after the room snapshot is restored. */
export function createMobImpactTracker() {
  let seen=new WeakMap<object,{alive:boolean;inView:boolean;at:number|null}>();
  return {
    reset(){seen=new WeakMap();},
    sample(mob:object,alive:boolean,inView:boolean,now:number) {
      const prev=seen.get(mob);
      let at=prev?.at??null;
      if(alive||!inView)at=null;
      else if(prev?.alive&&prev.inView)at=now;
      const age=at===null?Infinity:(now-at)/1000;
      if(age<0||age>=.24)at=null;
      seen.set(mob,{alive,inView,at});
      if(at===null)return 0;
      const spring=dampedImpulse(age,2,6,9,.24);
      return Math.max(0,Math.min(.9,(.9+spring)*(1-age/.24)));
    }
  };
}
