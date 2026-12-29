const b=(n,x,z,h,y)=>car.borrow(kids[n].head,kids[n].body,kids[n].spec,x,z,h,y),g=car.who("girl",-1.24,-1.60,0.045,0.12);
const r=b("ryzhik",-1.36,-2.70,0.46,0.18),d=b("dreda",-0.86,-2.72,0.34,0.10),za=b("zara",-1.40,-0.60,0.40,1.05),m=b("mishka",-0.92,-0.52,0.44,1.35);const man=car.who("man",1.16,-1.62,-0.03,0),lady=car.who("lady",1.16,-0.78,-0.03,Math.PI);
const t0=car.ticket();t0.visible=true;t0.position.set(-1.21,0.885,-1.265);t0.rotation.set(-0.35,0.30,0.03);
car.page.value.set(1.0,.72,.28).multiplyScalar(1.7);car.pageAt.value.set(-1.20,0.90,-1.20);
window.act=(dt,t)=>{for(const o of [r,d,m,za])o.k.step(dt,.35+.35*Math.sin(t*5+o.x*9));r.k.turnTo=.15;d.k.turnTo=-.1;m.k.turnTo=-.5;za.k.turnTo=.55;g.k.turnTo=0.05;g.k.nodTo=0.16;g.k.step(dt,.16);man.k.step(dt,0);lady.k.step(dt,0)};
