#!/usr/bin/env node
// Planet Lab, Orbis exits (owner 09.12.2026: "нужна кнопка взлёта с Orbis в космос иначе мы там застряваем", "отмена
// взлома в supaflex"). In a real browser on the built bundle: the flight HUD shows "Взлёт в космос"; by a pirate tower
// the hack starts, the "Отменить взлом" button ends it and the flight HUD is back; the takeoff click sends
// bcm:planet:space-return (the loader's road from there to space is checked in scripts/orbis-takeoff.test.mjs).
// Output: .qa-artifacts/planet-lab/orbis-takeoff/   (needs a fresh `npm run build:wordpress` in mini-sim/first-planet)
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/orbis-takeoff.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/orbis-takeoff");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { pageErrors: [], checks: {} };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  await page.addInitScript(() => {
    window.__spaceReturn = [];
    window.addEventListener("bcm:planet:space-return", (e) => window.__spaceReturn.push(e.detail));
  });
  await page.goto(`${base}?planet=orbis&species=Human`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 });
  const start = page.getByRole("button", { name: "Start" });
  if (await start.count()) await start.click().catch(() => {});
  await page.locator("[data-orbis-briefing]").waitFor({ timeout: 30000 });
  await page.locator('[data-orbis-ship="lancer"]').click();
  await page.waitForTimeout(800);
  report.checks.takeoffShown = await page.locator("[data-orbis-takeoff]").isVisible();
  await page.screenshot({ path: resolve(out, "01-flight-takeoff.png") });
  await page.evaluate(() => {
    const g = window.__BCM_ORBIS_QA__.game, s = g.state, t = s.towers[0];
    const l = Math.hypot(t.at.x, t.at.y, t.at.z), n = { x: t.at.x / l, y: t.at.y / l, z: t.at.z / l };
    const d = { x: n.x + 16.8 / l, y: n.y, z: n.z }, dl = Math.hypot(d.x, d.y, d.z);
    s.ship.hold = 3;
    s.ship.position = s.ground({ x: d.x / dl, y: d.y / dl, z: d.z / dl }, 3);
    s.ship.velocity = { x: 0, y: 0, z: 0 };
  });
  await page.waitForTimeout(800);
  await page.keyboard.press("KeyH");
  await page.waitForTimeout(600);
  report.checks.hackStarted = await page.evaluate(() => !!window.__BCM_ORBIS_QA__.game.state.hack);
  report.checks.cancelShown = await page.locator("[data-supaflex-leave]").isVisible();
  await page.screenshot({ path: resolve(out, "02-hack-cancel.png") });
  await page.locator("[data-supaflex-leave]").click();
  await page.waitForTimeout(500);
  report.checks.hackCancelled = await page.evaluate(() => !window.__BCM_ORBIS_QA__.game.state.hack);
  report.checks.flightHudBack = await page.locator("[data-orbis-hud]").isVisible();
  await page.locator("[data-orbis-takeoff]").click();
  await page.waitForTimeout(300);
  report.spaceReturn = await page.evaluate(() => window.__spaceReturn);
  report.checks.takeoffAsksForSpace = report.spaceReturn.length === 1 && report.spaceReturn[0]?.planet === "orbis";
  // Atmospheric mount, phone and physical pad edges.
  const catalog=JSON.parse(await readFile(resolve(root,"mini-sim/assets/mesh/ships/catalog.json"),"utf8"));
  const calico=catalog.families.find(s=>s.id==="calico-evac");
  if(!calico?.flight)throw Error("Calico Evac missing from catalog");
  const arrival={id:calico.id,name:calico.name,file:"mesh/ships/"+calico.flight,length:calico.seatLength,nose:calico.nose||""};
  await readFile(resolve(root,"mini-sim/assets",arrival.file));
  for(const device of ["phone","pad"]){
    const p=await browser.newPage(device==="phone"?{viewport:{width:375,height:812},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:720}});
    try{
      p.on("pageerror",e=>report.pageErrors.push(e.message));
      await p.addInitScript(()=>{
        window.__spaceReturn=[];
        window.addEventListener("bcm:planet:space-return",e=>window.__spaceReturn.push(e.detail));
        const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
        const pad={id:"qa",index:0,connected:true,mapping:"standard",axes:[0,0,0,0],buttons};
        window.__qaPress=(i,on)=>{buttons[i].pressed=on;buttons[i].value=on?1:0;};
        navigator.getGamepads=()=>[pad];
      });
      await p.goto(`${base}?planet=orbis`);
      await p.waitForFunction(()=>window.__planetLab.ready,null,{timeout:60000});
      const modelResponse=p.waitForResponse(r=>new URL(r.url()).pathname.endsWith("/"+arrival.file),{timeout:60000});
      await p.evaluate(async arrivalShip=>{
        const mount=document.getElementById("planet"),api=window.BCMFirstPlanet;
        api.unmount(mount);window.BCMMiniSimSession={};
        await api.mount(mount,{planet:"orbis",entryMode:"atmosphere",arrivalShip,planetSeed:7,live:true});
      },arrival);
      const button=p.locator("[data-orbis-takeoff]");await button.waitFor();
      const model=await modelResponse;
      report.checks[device+"ArrivalGLBResponse"]=model.ok();
      report[device+"ArrivalGLBStatus"]=model.status();
      if(device==="phone"){
        const rect=await button.boundingBox();
        report.phoneTakeoffRect=rect;
        report.phoneRootFont=await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize);
        report.checks.phoneTakeoffVisible=!!rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=375&&rect.y+rect.height<=812&&rect.height>=44;
        const controls=p.locator("[data-orbis-touch-flight]");
        const lower=await controls.count()?await controls.boundingBox():null;
        report.checks.phoneTakeoffClearOfFlightControls=!!rect&&!!lower&&rect.y+rect.height<=lower.y;
        await button.tap();
      }else{
        const press=async i=>{await p.evaluate(i=>window.__qaPress(i,true),i);await p.waitForTimeout(120);await p.evaluate(i=>window.__qaPress(i,false),i);await p.waitForTimeout(120);};
        await press(9);report.checks.padTakeoffFocus=await button.evaluate(b=>document.activeElement===b);
        await press(0);
      }
      report.checks[device+"ArrivalReturn"]=await p.evaluate(a=>window.__spaceReturn.length===1&&window.__spaceReturn[0].arrivalShip?.id===a.id&&window.__spaceReturn[0].arrivalShip?.file===a.file,arrival);
    }finally{await p.close();}
  }
  report.checks.noPageErrors = report.pageErrors.length === 0;
} finally {
  await browser.close();
  server.close();
}
const ok = Object.values(report.checks).every(Boolean);
await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.checks, null, 2));
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
