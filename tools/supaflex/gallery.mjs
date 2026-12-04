#!/usr/bin/env node
// SupaFlex board gallery (owner 03.12.2026: "хотелось бы самому посмотреть сначала, что там получается"): every board of
// levels.ts (hand-made and generated) drawn as the game shows it, both sides, with its stage and solution length.
//   node tools/supaflex/gallery.mjs   →  .qa-artifacts/supaflex/gallery.html
import "../../scripts/lib/first-planet-sim.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const lv = await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");
const out = fileURLToPath(new URL("../../.qa-artifacts/supaflex/", import.meta.url));
mkdirSync(out, { recursive: true });
const boards = lv.TEMPLATES.map((t) => ({ id: t.id, stage: t.stage, title: t.title, moves: t.solution.length, sides: t.sides.filter(Boolean), hand: !/^g/.test(t.id) && !/-[bdskrwpf]$/.test(t.id) }));
// The boards a tower gives (0.16.89): 25 rooms of the templates above, one per stage for a few seeds.
for (const seed of [7, 2026]) for (let st = 0; st < 3; st += 1) {
  const b = lv.levelFor(seed, st);
  boards.push({ id: b.id, stage: 4, title: "Плата " + (st + 1) + " · " + b.title + " · зерно " + seed, moves: b.solution.length, sides: b.sides.filter(Boolean), hand: false, big: true });
}

const html = `<title>SupaFlex boards</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;700&family=IBM+Plex+Sans:wght@400;500&display=swap" rel="stylesheet">
<style>
/* VOICE everyday, a level designer's sheet
   IDEA the boards themselves, laid out like a circuit board catalogue
   PICTURE every board drawn as the game draws it, both sides
   COLOUR deep board black, circuit green and blue, chip cyan, plate red
   TYPE Chakra Petch + IBM Plex Sans
   LAYOUT stage tabs over a wrapping grid of board cards; one column on a phone */
:root{color-scheme:dark;--bg:#070a10;--panel:#0e131c;--ink:#e6eef5;--muted:#93a4b5;--line:#1e2938;--green:#1f7a3a;--blue:#1f4f9a;--chip:#2fd0ee;--plate:#d03030;--wall:#4a4f58;--rock:#8a8f98;--exit:#ffb040;--door:#c08a30}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 "IBM Plex Sans",system-ui,sans-serif;overflow-x:clip}
.band{padding-block:clamp(20px,3vw,40px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
h1{font:700 clamp(32px,5vw,48px)/1.05 "Chakra Petch",sans-serif;letter-spacing:-.02em;margin:0 0 6px}
.lead{color:var(--muted);margin:0 0 18px;max-width:70ch}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}
.tabs button{font:500 15px "Chakra Petch",sans-serif;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 14px;min-height:44px;cursor:pointer}
.tabs button[aria-pressed=true]{border-color:var(--chip);color:var(--chip)}
.grid.big{grid-template-columns:1fr}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:14px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px}
.card h2{font:700 17px "Chakra Petch",sans-serif;margin:0}
.meta{color:var(--muted);font-size:13px;margin:2px 0 8px}
.sides{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px}
.side svg{display:block;width:100%;height:auto;border-radius:6px}
.side p{margin:4px 0 0;font-size:13px;color:var(--muted)}
.key{display:flex;flex-wrap:wrap;gap:12px;font-size:13px;color:var(--muted);margin-bottom:16px}
.key span{display:inline-flex;align-items:center;gap:6px}
.key i{width:14px;height:14px;border-radius:3px;display:inline-block}
</style>
<div class="band">
<h1>SupaFlex: платы для взлома</h1>
<p class="lead">Все платы, из которых башня Орбиса выбирает три по своему зерну: ручные и сгенерированные. Каждую решатель прошёл; число ходов — длина кратчайшего решения. В игре плата ещё бывает отражена зеркально и со сторонами наоборот.</p>
<div class="key">
<span><i style="background:var(--green)"></i>плата (ест колобок)</span><span><i style="background:var(--wall)"></i>стенка</span><span><i style="background:var(--rock);border-radius:50%"></i>камень</span><span><i style="background:var(--chip)"></i>чип</span><span><i style="border:3px solid var(--exit);border-radius:50%"></i>выход</span><span><i style="background:#000;border:2px solid var(--chip);border-radius:50%"></i>дырка</span><span><i style="background:var(--plate)"></i>платформа</span><span><i style="background:var(--door)"></i>дверца</span><span><i style="border:3px solid #40e0ff;border-radius:50%"></i>шлюз комнаты</span><span><i style="background:#c8261e;border-radius:50%"></i>жук (вдоль стены)</span><span><i style="background:#2a6adf;border-radius:50%"></i>дрон (по ряду)</span><span><i style="background:#3ad04a;border-radius:50%"></i>слизень (к колобку)</span><span><i style="background:#c8d0dc"></i>кусач (видит впереди)</span><span><i style="background:#4a525e;border:2px solid #40e0ff;border-radius:50%"></i>шар-бот (до стены)</span><span><i style="background:#d8a070;border-radius:50%"></i>червь (выныривает)</span><span><i style="background:#ff5ad8;border-radius:4px"></i>пилюля (ешь мобов)</span><span><i style="background:#c8262a"></i>дискета (взрыв 3×3)</span><span><i style="background:#4a4038;border:2px dashed #ff9a40"></i>треснувший чип (ломает взрыв)</span><span><i style="background:#ffd84a;border-radius:50%"></i>колобок</span>
</div>
<div class="tabs" id="tabs"></div>
<div class="grid" id="grid"></div>
</div>
<script>{
const BOARDS=${JSON.stringify(boards)};
const STAGES=["Ступень 1 · плата и камнепад","Ступень 2 · две стороны","Ступень 3 · платформы и дверцы","Ступень 4 · бафы: пилюля и дискета","Большие платы башни · 25 комнат"];
const esc=(s)=>String(s).replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function draw(rows,side){
  const h=rows.length,w=rows[0].length,c=20,base=side?"#0d1a33":"#0d2a18",board=side?"#1f4f9a":"#1f7a3a";
  let s='<svg viewBox="0 0 '+w*c+' '+h*c+'" role="img" aria-label="board side"><rect width="'+w*c+'" height="'+h*c+'" fill="'+base+'"/>';
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const ch=rows[y][x],X=x*c,Y=y*c,m=X+c/2,n=Y+c/2;
    if(ch==="#")s+='<rect x="'+X+'" y="'+Y+'" width="'+c+'" height="'+c+'" fill="#1a1d22" stroke="#c9cfd8" stroke-dasharray="2 3"/>';
    else if(ch==="%")s+='<rect x="'+(X+1)+'" y="'+(Y+1)+'" width="'+(c-2)+'" height="'+(c-2)+'" fill="#4a4038" stroke="#9aa2ac" stroke-dasharray="2 3"/><path d="M'+(X+4)+' '+(Y+5)+'L'+m+' '+n+'L'+(X+c-5)+' '+(Y+c-4)+'" stroke="#ff9a40" fill="none"/>';
    else if(ch==="p")s+='<rect x="'+(m-7)+'" y="'+(n-3.5)+'" width="14" height="7" rx="3.5" fill="#ff5ad8" transform="rotate(-30 '+m+' '+n+')"/>';
    else if(ch==="f")s+='<rect x="'+(m-7)+'" y="'+(n-7)+'" width="14" height="14" fill="#c8262a"/><rect x="'+(m-3)+'" y="'+(n-7)+'" width="7" height="5" fill="#b8c0cc"/><rect x="'+(m-5)+'" y="'+(n)+'" width="10" height="6" fill="#f2efe6"/>';
    else if(ch===".")s+='<rect x="'+(X+1)+'" y="'+(Y+1)+'" width="'+(c-2)+'" height="'+(c-2)+'" fill="'+board+'"/><path d="M'+(X+4)+' '+(Y+5)+'h6v8" stroke="#8fe8b0" stroke-opacity=".5" fill="none"/>';
    else if(ch==="o")s+='<circle cx="'+m+'" cy="'+n+'" r="8" fill="#8a8f98" stroke="#5c6068"/>';
    else if(ch==="*")s+='<rect x="'+(m-5)+'" y="'+(n-5)+'" width="10" height="10" fill="#2fd0ee" transform="rotate(45 '+m+' '+n+')"/>';
    else if(ch==="b")s+='<ellipse cx="'+m+'" cy="'+n+'" rx="7" ry="6" fill="#c8261e"/><circle cx="'+m+'" cy="'+(n-5)+'" r="3" fill="#16181c"/>';
    else if(ch==="d")s+='<circle cx="'+m+'" cy="'+n+'" r="5" fill="#2a6adf"/><circle cx="'+(m-6)+'" cy="'+n+'" r="3" fill="#8a96a8"/><circle cx="'+(m+6)+'" cy="'+n+'" r="3" fill="#8a96a8"/>';
    else if(ch==="s")s+='<ellipse cx="'+m+'" cy="'+(n+2)+'" rx="8" ry="6" fill="#3ad04a"/><circle cx="'+(m-2)+'" cy="'+n+'" r="1.4" fill="#111"/><circle cx="'+(m+2)+'" cy="'+n+'" r="1.4" fill="#111"/>';
    else if(ch==="k")s+='<path d="M'+(m-7)+' '+(n-4)+'L'+(m+7)+' '+(n+4)+'M'+(m-7)+' '+(n+4)+'L'+(m+7)+' '+(n-4)+'" stroke="#c8d0dc" stroke-width="3"/><circle cx="'+m+'" cy="'+n+'" r="2.5" fill="#d02a2a"/>';
    else if(ch==="r")s+='<circle cx="'+m+'" cy="'+n+'" r="7" fill="#4a525e" stroke="#40e0ff" stroke-width="1.5"/><circle cx="'+m+'" cy="'+(n-2)+'" r="1.8" fill="#40e0ff"/>';
    else if(ch==="w")s+='<ellipse cx="'+m+'" cy="'+(n+3)+'" rx="7" ry="4" fill="#6a4a2a"/><circle cx="'+m+'" cy="'+(n-2)+'" r="3.5" fill="#d8a070"/>';
    else if(ch==="G")s+='<circle cx="'+m+'" cy="'+n+'" r="6.5" fill="none" stroke="#40e0ff" stroke-width="3"/>';
    else if(ch==="E")s+='<circle cx="'+m+'" cy="'+n+'" r="6.5" fill="none" stroke="#ffb040" stroke-width="3"/>';
    else if(ch==="O")s+='<circle cx="'+m+'" cy="'+n+'" r="7" fill="#020305" stroke="#2fd0ee" stroke-width="1.5"/>';
    else if(ch==="_")s+='<rect x="'+(X+3)+'" y="'+(Y+12)+'" width="'+(c-6)+'" height="5" fill="#d03030"/>';
    else if(ch==="D")s+='<rect x="'+(X+2)+'" y="'+(Y+2)+'" width="'+(c-4)+'" height="'+(c-4)+'" fill="#c08a30" stroke="#7a5418"/>';
    else if(ch==="@")s+='<circle cx="'+m+'" cy="'+n+'" r="8" fill="#ffd84a"/><circle cx="'+(m+3)+'" cy="'+(n-2)+'" r="1.6" fill="#111"/>';
  }
  return s+'</svg>';
}
let stage=0;
function render(){
  document.getElementById("tabs").innerHTML=STAGES.map((t,i)=>'<button type="button" data-s="'+i+'" aria-pressed="'+(i===stage)+'">'+esc(t)+' · '+BOARDS.filter(b=>b.stage===i).length+'</button>').join("");
  document.getElementById("grid").className="grid"+(stage===4?" big":"");document.getElementById("grid").innerHTML=BOARDS.filter(b=>b.stage===stage).map(b=>'<article class="card"><h2>'+esc(b.title)+'</h2><p class="meta">'+esc(b.id)+' · решение '+b.moves+' ходов · '+(b.big?"25 комнат, шлюзы между ними":/-[bdskrwpf]$/.test(b.id)?(/-[pf]$/.test(b.id)?(/-p$/.test(b.id)?"с пилюлей":"с дискетой"):"с мобом"):b.hand?"ручная":"сгенерирована")+'</p><div class="sides">'+b.sides.map((rows,i)=>'<div class="side">'+draw(rows,i)+'<p>'+(i?"синяя сторона":"зелёная сторона")+'</p></div>').join("")+'</div></article>').join("");
}
document.getElementById("tabs").addEventListener("click",(e)=>{const b=e.target.closest("button");if(!b)return;stage=Number(b.dataset.s);render();});
render();
}</script>
`;
writeFileSync(out + "gallery.html", html);
console.log("gallery:", boards.length, "boards →", out + "gallery.html");
