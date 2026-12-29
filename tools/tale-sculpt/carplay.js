// The game of the carriage before the eyes: SCENE_FILE=carplay.js node carfilm.mjs out.png "0.1" 3 … : every camera has its own moment.
const V=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z)),K=Object.values(kids);car.group.updateMatrixWorld();
const t=window.train=BCMTaleTrain.build({car,spin:V,kids:()=>K,say(){},bed(){},loud:x=>.4+.4*Math.sin(x*5)});t.enter();t.draw(.03);
const go=(u,x,z)=>{for(let i=0;i<6000&&!u(t.state);i++)t.step(1/30,x,z,0);for(let i=0;i<40;i++){t.state.act==="beasts"||t.step(1/30,x,z,0);t.draw(1/30)}};
const show=()=>{for(let i=0;i<60&&t.state.act==="question";i++){t.step(1/30,0,9.6,0);t.show()}};
window.moments=[()=>{},()=>go(s=>s.act==="question",0,9.6),()=>{show();go(s=>s.act==="after"&&s.t>4,0,9.6)},()=>go(s=>s.act==="beasts"&&s.t>1&&s.beasts[1].z>3.5&&s.beasts[1].way>0,0,10.6),()=>{t.state.low=1;go(s=>s.beasts[1].z<1.5&&s.beasts[1].way<0,-.95,1.2)},()=>{go(s=>s.act==="hare",-.85,-6);for(let i=0;i<60;i++){t.step(1/30,-.85,-6,0);t.draw(1/30)}}];
