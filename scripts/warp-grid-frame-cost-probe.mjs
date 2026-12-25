#!/usr/bin/env node
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const root = new URL("../", import.meta.url);
const { chromium } = createRequire(new URL("tools/minisim-qa/package.json", root))("playwright");
const target = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(target.hostname, "127.0.0.1");
target.searchParams.set("bcm_qa_warp_nodamage", "1");
const mode = process.env.BCM_QA_GRID_FRAME_MODE || "live";
assert.ok(["live", "baseline", "historical"].includes(mode));
const archived = new Map();
if (mode === "historical") {
  for (const file of ["mini-sim.js", "deep-space-warp.js", "warp-sector-core.js",
    "warp-sector-scene.js", "sector-kinds.js", "memory-guard.js"]) {
    archived.set(file, execFileSync("git", ["show", "81e34375:mini-sim/assets/js/" + file],
      { cwd: root, encoding: "utf8" }));
  }
}
const FIELD_LIMIT = 120000;
const STATION_LIMIT = 40000;
const DENSE_SECTOR = { x: -19, y: -25, name: "Frame cost probe" };
const report = { mode, viewport: [1280, 720], scenes: {}, checks: [], errors: [] };
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const rockRequests = new Set();
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (/\/asteroid_(clusters_v2|variety|strange_shapes(?:_2)?)\/[^/]+\.glb$/.test(path)) rockRequests.add(path);
});
page.on("pageerror", (error) => report.errors.push(error.message));

async function frames(auditDraws = false, waitYard = false) {
  return page.evaluate(({auditDraws,waitYard}) => new Promise((resolve, reject) => {
    const { renderer, scene, camera } = window.BCMiniSimAPI.getRuntime();
    const render = renderer.render;
    const totals = [];
    const field = [];
    let start = 0;
    let peak = -1, peakDraws = [], peakAttributed = 0, peakYard = null;
    let mikDrawFrames=0,mikPeak=0,mikLodDrawFrames=0,mikOriginalDrawFrames=0;
    const yardAtStart=window.BCMiniSimAPI.getRuntime().yardLoad;
    let yardCompleteAt=null;
    const timeout = setTimeout(() => {
      renderer.render = render;
      reject(new Error(`Scene sampler timeout: ${totals.length} frames; yard=${JSON.stringify(window.BCMiniSimAPI.getRuntime().yardLoad)}`));
    }, waitYard ? 150000 : 90000);
    renderer.render = function (s, c) {
      if (s !== scene || c !== camera) return render.call(renderer,s,c);
      // Attribute the actual renderer triangle deltas during this station
      // frame, including async GLBs and whichever authored LOD is drawn.
      // This is QA-only; no render limit, visibility or model is changed.
      const costs = new Map(), saved = [];
      const label = (obj) => {
        let fallback = obj.name || "(unnamed)";
        for (let p=obj;p&&p!==scene;p=p.parent) {
          if (/^(docked-|space-traffic-|parked-player-ship-|flight-hull$|player-ship-visual$|starbase-exterior-skeleton$|space-satellite$)/.test(p.name)) return p.name;
          if (p.name) fallback=p.name;
        }
        return fallback;
      };
      if (auditDraws) s.traverseVisible(obj=>{
        if (!obj.isMesh) return;
        const before=obj.onBeforeRender, after=obj.onAfterRender, name=label(obj);
        let startTriangles=0;
        saved.push([obj,before,after]);
        obj.onBeforeRender=function(...args){
          before?.apply(this,args);
          startTriangles=renderer.info.render.triangles;
        };
        obj.onAfterRender=function(...args){
          const n=renderer.info.render.triangles-startTriangles;
          if(n>0)costs.set(name,(costs.get(name)||0)+n);
          after?.apply(this,args);
        };
      });
      try { render.call(renderer,s,c); }
      finally { for(const [obj,before,after] of saved){obj.onBeforeRender=before;obj.onAfterRender=after;} }
      if(auditDraws){
        const mik=scene.getObjectByName("docked-mik"),drawn=costs.get("docked-mik")||0;
        if(drawn>0){
          mikDrawFrames++;mikPeak=Math.max(mikPeak,drawn);
          // Observe per-frame submission, not post-render restored visibility.
          if(mik?.children[1]?.visible&&!mik.children[0]?.visible)mikLodDrawFrames++;
          if(mik?.children[0]?.visible&&!mik.children[1]?.visible)mikOriginalDrawFrames++;
        }
      }
      if(auditDraws&&renderer.info.render.triangles>peak){
        peak=renderer.info.render.triangles;
        peakYard=window.BCMiniSimAPI.getRuntime().yardLoad ?? null;
        const sorted=[...costs].sort((a,b)=>b[1]-a[1]);
        peakAttributed=sorted.reduce((n,x)=>n+x[1],0);
        peakDraws=sorted.slice(0,12).map(([name,triangles])=>({name,triangles}));
      }
      const now = performance.now();
      if (!totals.length) start = now;
      totals.push(renderer.info.render.triangles);
      let triangles = 0;
      const group = scene.getObjectByName("bcm-warp-sector-window");
      group?.traverseVisible((mesh) => {
        if (!mesh.isMesh || !mesh.geometry) return;
        const count = mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0;
        triangles += count / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
      });
      field.push(triangles);
      const yardAtEnd=window.BCMiniSimAPI.getRuntime().yardLoad;
      if (waitYard && yardAtEnd?.done && yardCompleteAt===null) yardCompleteAt=now;
      if (totals.length < 8 || now - start < 1600 ||
          (waitYard && (yardCompleteAt===null || now-yardCompleteAt<1600))) return;
      clearTimeout(timeout);
      renderer.render = render;
      const sorted = totals.slice().sort((a, b) => a - b);
      resolve({
        triangles: sorted[Math.floor(sorted.length / 2)],
        maxTriangles: Math.max(...totals),
        fieldTriangles: Math.max(...field),
        fps: +((totals.length - 1) * 1000 / (now - start)).toFixed(2),
        frames: totals.length,
        ...(auditDraws ? { peakDraws, peakAttributed, peakUnattributed: Math.max(0,peak-peakAttributed),mikDrawFrames,mikPeak,mikLodDrawFrames,mikOriginalDrawFrames } : {}),
        ...(waitYard ? {yardAtStart,yardAtEnd,peakYard} : {})
      });
    };
  }), {auditDraws,waitYard});
}

const check = (label, ok, actual) => report.checks.push({ label, ok: Boolean(ok), actual });
const waitGrid = () => page.waitForFunction(() => {
  const grid = window.BCMWarpSectorSceneManager?.snapshot();
  return grid && (grid.ready || grid.slots?.filter((slot) => slot.status === "READY").length >= 6);
}, null, { polling: 250, timeout: 90000 });

try {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== target.origin || route.request().resourceType() === "media") return route.abort();
    if (archived.size && url.pathname === "/") {
      const response = await route.fetch();
      const html = (await response.text())
        .replace(/("warpSectorAssetBase"\s*:\s*"[^"]*)asteroid_clusters_v2\//, "$1");
      return route.fulfill({ response, body: html });
    }
    const file = url.pathname.split("/").at(-1);
    if (archived.has(file) && url.pathname.includes("/mini-sim/assets/js/")) {
      return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: archived.get(file) });
    }
    return route.continue();
  });
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime()?.renderer);
  await page.locator(".bcm-mini-sim-start").first().click();
  await page.locator("[data-crew-start]").first().click();
  await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().running && window.BCMDeepSpaceWarpForceArrival);
  if (mode === "historical") {
    await page.waitForFunction(() => (window.BCMWarpSectorSceneManager?.snapshot()?.loadedCells || 0) > 0,
      null, { polling: 250, timeout: 90000 });
  }
  // Observe asynchronous catalogue admission and at least 1.6 s after the
  // last model settles, rather than sampling an arbitrary quiet window.
  if (mode !== "live") await page.waitForTimeout(1600);
  report.scenes.station = { ...(await frames(true,mode === "live")), rockRequests: rockRequests.size };
  if (mode === "live") {
    const yard=report.scenes.station.yardAtEnd;
    check("station samples a fully loaded real ship catalogue", !!yard?.done && yard.total>0 &&
      yard.loaded===yard.total && yard.failed.length===0, yard);
  }
  check("station submits no field triangles and requests no field GLBs", report.scenes.station.fieldTriangles === 0 &&
    report.scenes.station.rockRequests === 0, report.scenes.station);
  check("station stays within 40000 triangles per frame", report.scenes.station.maxTriangles <= STATION_LIMIT, report.scenes.station);

  if(mode==="live"){
    // Aim at the actual parked Mik while remaining inside Room 1. No visibility
    // overrides or extra renderer calls: the normal station planner draws it.
    const fixture=await page.evaluate(()=>{
      const api=window.BCMiniSimAPI,{scene,THREE}=api.getRuntime(),mik=scene.getObjectByName("docked-mik");
      if(!mik||mik.children.length!==2)throw Error("accepted Mik LOD is not attached");
      const at=new THREE.Vector3(0,0,2),target=mik.getWorldPosition(new THREE.Vector3());
      const aim=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(at,target,new THREE.Vector3(0,1,0)));
      const triangles=model=>{let total=0;model.traverse(o=>{if(o.isMesh&&o.geometry)total+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});return total};
      api.teleport(at,aim);
      return {distance:at.distanceTo(target),original:triangles(mik.children[0]),lod:triangles(mik.children[1])};
    });
    check("real Mik original and exact accepted LOD attached",fixture.original===27208&&fixture.lod===2965&&fixture.distance>73,fixture);
    report.scenes.stationMik={...(await frames(true)),fixture};
    const m=report.scenes.stationMik;
    check("station actually submits Mik LOD in normal flight frames",m.mikDrawFrames>0&&m.mikLodDrawFrames===m.mikDrawFrames&&m.mikOriginalDrawFrames===0&&m.mikPeak>0&&m.mikPeak<=2965,m);
    check("station with visible Mik remains within 40000 triangles",m.mikLodDrawFrames>0&&m.maxTriangles<=STATION_LIMIT&&m.peakUnattributed===0&&m.fieldTriangles===0,m);
  }
  await page.evaluate(() => window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -82 }));
  await page.keyboard.down("w");
  await page.waitForFunction(() => window.BCMiniSimAPI.getRuntime().ship.position.z < -94,
    null, { polling: 200, timeout: 120000 });
  await page.keyboard.up("w");
  await page.evaluate(() => {
    const { ship, THREE } = window.BCMiniSimAPI.getRuntime();
    window.BCMiniSimAPI.teleport({ x: 0, y: 0, z: -145 }, new THREE.Quaternion());
    ship.velocity.set(0, 0, 0);
  });
  await waitGrid();
  report.scenes.open = await frames();
  check("open sector field renders within 120000 triangles", report.scenes.open.fieldTriangles > 0 &&
    report.scenes.open.fieldTriangles <= FIELD_LIMIT, report.scenes.open);

  await page.evaluate((sector) => window.BCMDeepSpaceWarpForceArrival(sector), DENSE_SECTOR);
  if (mode === "baseline") {
    await page.waitForFunction(() => (window.BCMSectorSpace.current()?.placed || 0) > 0,
      null, { polling: 250, timeout: 90000 });
  } else {
    await page.waitForFunction(() => {
      const grid = window.BCMWarpSectorSceneManager?.snapshot();
      return grid?.sectorKind === "asteroid-field" && grid.ready;
    }, null, { polling: 250, timeout: 120000 });
  }
  report.scenes.dense = {
    ...(await frames()),
    kind: await page.evaluate(() => window.BCMSectorKinds.kindAt(-19, -25)),
    lod: await page.evaluate(() => window.BCMWarpSectorSceneManager?.snapshot()?.lodInstances ?? 0)
  };
  if (mode !== "baseline") {
    check("dense asteroid field renders within 120000 triangles", report.scenes.dense.fieldTriangles > 0 &&
      report.scenes.dense.fieldTriangles <= FIELD_LIMIT, report.scenes.dense);
    check("dense asteroid field submits simplified distant rocks", report.scenes.dense.lod > 0, report.scenes.dense);
  }
  check("no page errors", report.errors.length === 0, report.errors);
} catch (error) {
  check("all three flight scenes reached the sampling state", false, String(error));
} finally {
  await browser.close();
  const directory = new URL(".qa-artifacts/warp-grid-frame-cost/", root);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL(mode + ".json", directory), JSON.stringify(report, null, 2));
  for (const item of report.checks) console.log(item.ok ? "PASS" : "FAIL", item.label, JSON.stringify(item.actual));
  console.log(JSON.stringify(report.scenes));
  console.log("# pass", report.checks.filter((item) => item.ok).length, "/ # fail", report.checks.filter((item) => !item.ok).length);
  if (report.checks.some((item) => !item.ok)) process.exitCode = 1;
}
