// Independent arcade contact solver. Car frame: nose=-Z, right=+X.
// Contact response uses normal impulse and capped tangential friction, not a scalar speed cut.
export type ContactBody={yaw:number;speed:number;lat:number};
export function velocity(c:ContactBody){
  const s=Math.sin(c.yaw),k=Math.cos(c.yaw);
  return{x:-s*c.speed+k*c.lat,z:-k*c.speed-s*c.lat};
}
export function setVelocity(c:ContactBody,x:number,z:number){
  const s=Math.sin(c.yaw),k=Math.cos(c.yaw);
  c.speed=-s*x-k*z;c.lat=k*x-s*z;
}
export function pairImpulse(a:ContactBody,b:ContactBody,nx:number,nz:number,ma=1,mb=1){
  const av=velocity(a),bv=velocity(b),rx=av.x-bv.x,rz=av.z-bv.z;
  const closing=rx*nx+rz*nz;
  if(closing<=0)return 0;
  const inverse=1/ma+1/mb,j=closing*1.18/inverse;
  const tx=-nz,tz=nx,slip=rx*tx+rz*tz;
  const friction=Math.max(-j*.24,Math.min(j*.24,slip/inverse));
  const ix=j*nx+friction*tx,iz=j*nz+friction*tz;
  setVelocity(a,av.x-ix/ma,av.z-iz/ma);setVelocity(b,bv.x+ix/mb,bv.z+iz/mb);
  return closing;
}
export function wallImpulse(a:ContactBody,nx:number,nz:number){
  const v=velocity(a),into=-(v.x*nx+v.z*nz);
  if(into<=0)return 0;
  const tx=-nz,tz=nx,slip=(v.x*tx+v.z*tz)*.86;
  setVelocity(a,tx*slip+nx*into*.22,tz*slip+nz*into*.22);
  return into;
}
export type DriveSystems={left:number;right:number;brake:number;engine:number};
export function damageSystems(c:DriveSystems,localX:number,localZ:number,power:number){
  const dmg=Math.max(0,power-5);
  if(localZ>.35)c.engine=Math.max(0,c.engine-dmg*.28);
  if(localZ<-.35)c.brake=Math.max(0,c.brake-dmg*.42);
  if(localX<-.25)c.left=Math.max(0,c.left-dmg*.56);
  if(localX>.25)c.right=Math.max(0,c.right-dmg*.56);
}

/** Continuous circle contact in the relative frame. Returns the first
 * entry, even if the two endpoints have already passed one another.
 * A pair starting overlapped and moving apart is not rewound. */
export type ContactPoint={x:number;z:number};
export function sweptContact(a0:ContactPoint,a1:ContactPoint,b0:ContactPoint,b1:ContactPoint,r:number){
  const x=b0.x-a0.x,z=b0.z-a0.z,dx=b1.x-a1.x-x,dz=b1.z-a1.z-z;
  const endX=x+dx,endZ=z+dz,end=Math.hypot(endX,endZ);
  const c=x*x+z*z-r*r,A=dx*dx+dz*dz,B=x*dx+z*dz;
  let t=1;
  if(c>=0&&A>1e-10&&B<0){
    const disc=B*B-A*c;
    if(disc>=0){const entry=(-B-Math.sqrt(disc))/A;if(entry>=0&&entry<=1)t=entry;}
  }
  if(t===1&&end>=r)return null;
  let nx=x+dx*t,nz=z+dz*t;
  const len=Math.hypot(nx,nz);
  if(len<1e-8){const original=Math.hypot(x,z);nx=original>1e-8?x/original:1;nz=original>1e-8?z/original:0;}
  else{nx/=len;nz/=len;}
  return {t,nx,nz,depth:t<1?0:Math.max(0,r-end)};
}
/** Angle of the actual impact, not the assumed nose of the faster car. */
export function ramContactScale(localZ:number){return .58+.42*Math.max(0,Math.min(1,-localZ));}
export function restoreSystems(c:DriveSystems,amount:number){
  c.engine=Math.min(100,c.engine+amount);c.left=Math.min(100,c.left+amount);
  c.right=Math.min(100,c.right+amount);c.brake=Math.min(100,c.brake+amount);
}
