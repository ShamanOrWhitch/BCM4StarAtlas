// Ded Moroz under the sack, step by step: SCENE_FILE=carhaul.js node carfilm.mjs out.png "0.1" 4 "eye/at/fov" × 8
const V=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));car.group.updateMatrixWorld();const t=BCMTaleTrain.build({car,spin:V,kids:()=>[],say(){},bed(){}});t.enter();t.draw(.03);t.state.kinds=[];
const go=(n)=>{for(let i=0;i<n*30;i++){t.step(1/30,0,10,0);t.draw(1/30)}};let first=true;window.moments=Array.from({length:8},(_,i)=>()=>{if(first){while(t.state.act!=="after")t.step(1/30,0,10,0);go(1.2);first=false}else go(i===3?1.0:.24)});
