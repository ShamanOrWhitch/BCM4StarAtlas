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
