// Stable local populations. Change the profile, not a manually edited GLB.
// All measurements are fractions of the base mesh; height is metres.
export const POPULATION = Object.freeze([
  { id:"sunkeeper", planet:"first", slot:"sera", height:2.09, width:.90, depth:.91, legs:1.07, head:.96, ear:1.14, trunk:1.06, curl:.11, outfit:"cross", robe:[112,120,76], trim:[233,173,85], headColor:[140,161,147], earColor:[191,133,117] },
  { id:"market", planet:"first", slot:"bulb", height:1.68, width:1.09, depth:.94, legs:.91, head:1.06, ear:.87, trunk:.79, curl:.19, outfit:"single", robe:[170,92,53], trim:[238,197,102], headColor:[167,151,126], earColor:[202,143,118] },
  { id:"aurora", planet:"fable", slot:"sera", height:2.22, width:.84, depth:.95, legs:1.16, head:.94, ear:1.19, trunk:1.12, curl:.06, outfit:"cross", robe:[54,79,116], trim:[103,211,197], headColor:[119,151,174], earColor:[154,125,187] },
  { id:"spore", planet:"fable", slot:"bulb", height:1.94, width:1.13, depth:1.06, legs:.96, head:1.04, ear:1.03, trunk:.92, curl:.24, outfit:"single", robe:[76,105,82], trim:[172,216,99], headColor:[136,168,145], earColor:[164,113,137] },
]);
const bounds={height:[1.15,2.85],width:[.72,1.28],depth:[.72,1.28],legs:[.78,1.25],head:[.85,1.14],ear:[.65,1.28],trunk:[.72,1.16],curl:[0,.3]};
export function validateProfile(p) {
  if(!p||!/^[-a-z0-9]{1,48}$/.test(p.id)||p.id==="base")throw Error("Invalid resident id");
  for(const [k,[lo,hi]] of Object.entries(bounds))if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi)throw Error("Invalid resident "+k);
  for(const k of ["robe","trim","headColor","earColor"])if(!Array.isArray(p[k])||p[k].length!==3||p[k].some(c=>!Number.isInteger(c)||c<0||c>255))throw Error("Invalid color "+k);
  if(!["cross","single"].includes(p.outfit))throw Error("Invalid outfit");
  return p;
}
// A seeded, climate-aware resident recipe for new settlements. No Math.random.
export function seededProfile(seed, climate="first") {
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error("Seed must be uint32");
  const base=POPULATION[climate==="fable"?2:0];
  let x=seed>>>0;
  const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
  const span=(a,b)=>Number((a+(b-a)*rand()).toFixed(3));
  const tint=c=>c.map(v=>Math.max(0,Math.min(255,Math.round(v+span(-24,24)))));
  return validateProfile({...base,id:climate+"-"+seed,slot:undefined,height:span(1.55,2.43),width:span(.82,1.19),depth:span(.83,1.16),legs:span(.86,1.2),head:span(.90,1.1),ear:span(.74,1.25),trunk:span(.75,1.15),curl:span(.02,.27),outfit:rand()>.5?"cross":"single",robe:tint(base.robe),trim:tint(base.trim),headColor:tint(base.headColor),earColor:tint(base.earColor)});
}
