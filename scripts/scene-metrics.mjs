// Installed before any renderer boots. Count submitted WebGL work across all
// contexts and passes, including both viewports. A DOM/2D frame can have zero.
export function installMeter() {
  let active = false, calls = 0, triangles = 0, canvasDraws = 0;
  const wrapped = new WeakSet();
  function wrap(proto, name, countIndex, instancesIndex) {
    const draw = proto?.[name];
    if (!draw || wrapped.has(draw)) return;
    const counted = function (...args) {
      const result = draw.apply(this, args);
      if (active) {
        calls++;
        const count = args[countIndex], mode = args[0];
        const faces = mode === 4 ? Math.floor(count / 3) :
          mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
        triangles += faces * (instancesIndex == null ? 1 : args[instancesIndex]);
      }
      return result;
    };
    wrapped.add(counted);
    proto[name] = counted;
  }
  for (const type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    const proto = type?.prototype;
    if (!proto) continue;
    wrap(proto, "drawArrays", 2);
    wrap(proto, "drawElements", 1);
    wrap(proto, "drawArraysInstanced", 2, 3);
    wrap(proto, "drawElementsInstanced", 1, 4);
    const get = proto.getExtension;
    proto.getExtension = function(name) {
      const ext = get.call(this,name);
      if (ext && name.toLowerCase() === "angle_instanced_arrays") {
        wrap(ext, "drawArraysInstancedANGLE", 2, 3);
        wrap(ext, "drawElementsInstancedANGLE", 1, 4);
      }
      return ext;
    };
  }
  // Drawing primitives, not state changes, transforms or DOM compositing.
  const canvas = window.CanvasRenderingContext2D?.prototype;
  for (const key of ["drawImage","fill","stroke","fillRect","strokeRect","clearRect","fillText","strokeText","putImageData"]) {
    const draw = canvas?.[key];
    if (draw) canvas[key] = function(...args) {
      const result = draw.apply(this,args);
      if (active) canvasDraws++;
      return result;
    };
  }
  window.measureScene = count => new Promise((resolve, reject) => {
    const rows = [];
    let previous;
    function tick(now) {
      if (document.hidden) { active = false; reject(new Error("background tab")); return; }
      if (previous !== undefined) {
        const row={ms: now - previous, calls, triangles, canvasDraws};
        if (window.recordOperations) {
          row.stamp=now;
          row.callback=performance.now();
        }
        rows.push(row);
      }
      previous = now;
      calls = triangles = canvasDraws = 0;
      active = rows.length < count;
      if (active) requestAnimationFrame(tick);
      else resolve(rows);
    }
    requestAnimationFrame(tick);
  });
}

export function summarize(rows) {
  if (!rows.length || rows.some(r => ![r.ms,r.calls,r.triangles,r.canvasDraws].every(n => Number.isFinite(n) && n >= 0)))
    throw new Error("invalid frame sample");
  const times = rows.map(r=>r.ms).sort((a,b)=>a-b);
  const mean = k => rows.reduce((sum,r)=>sum+r[k],0)/rows.length;
  return {frameMs:mean("ms"), p95Ms:times[Math.ceil(.95*times.length)-1],
    calls:mean("calls"), triangles:mean("triangles"), canvasDraws:mean("canvasDraws")};
}

// Use all contiguous windows. One slow window widens the range even if
// the median looks good. A single run cannot establish repeatability.
export function windowTiming({rows}, {frames,windows}) {
  if (!Number.isInteger(frames) || frames<1 || !Number.isInteger(windows) || windows<1 ||
      !Array.isArray(rows) || rows.length!==frames*windows) throw Error("incomplete timing windows");
  const means = Array.from({length:windows},(_,i)=>summarize(rows.slice(i*frames,(i+1)*frames)).frameMs);
  const sorted = [...means].sort((a,b)=>a-b);
  const medianMs = (sorted[Math.floor((windows-1)/2)] + sorted[Math.floor(windows/2)])/2;
  return {means,medianMs,rangeMs:sorted[windows-1]-sorted[0]};
}

function signal(before,after,config) {
  const a=windowTiming(before,config), b=windowTiming(after,config);
  const savedMs=a.medianMs-b.medianMs, rangeMs=Math.max(a.rangeMs,b.rangeMs);
  const verdict=config.windows<3 ? "repeat" : Math.abs(savedMs)<=rangeMs ? "noise" :
    savedMs>0 ? "faster" : "slower";
  return {before:a,after:b,savedMs,rangeMs,verdict};
}

export function compare(previous, current) {
  if (JSON.stringify(previous.config) !== JSON.stringify(current.config))
    throw new Error("different browser or sampling parameters");
  const expected = (previous.config.routes || []).flatMap(route=>checkpoints[route] ?? isolated[route]);
  const names = new Set([...expected, ...Object.keys(previous.scenes), ...Object.keys(current.scenes)]);
  return [...names].map(scene=>{
    const before = previous.scenes[scene]?.stats, after = current.scenes[scene]?.stats;
    const delta = before && after ? Object.fromEntries(Object.keys(after).map(k=>[k,after[k]-before[k]])) : null;
    const timing = delta && previous.config.windows != null
      ? signal(previous.scenes[scene],current.scenes[scene],previous.config) : null;
    return {scene,before,after,delta,timing};
  });
}

// Keep a missing checkpoint visible even if both builds skipped it.
export const checkpoints = {
  deck:["calico"], tower:["tower"], orbis:["orbit","orbis","supaflex"], race:["shoal"],
  akenat:["akenat"], twinsun:["twinsun"], fable:["fable","bboy"],
  opus:["opus"], pearce:["pearce"], ioki:["ioki"],
  flight:["labyrinth","strategy","hold"], room0:["room0"],
  sectors:["oni","space","sirius","sirius-school"],
  warp:["warp-map","warp-tube","asteroid","ring"], battle:["battle"], sector:["sector"]
};

// Optional independent entry points. Never replace a checkpoint on the normal path.
export const isolated = {"asteroid-entry":["asteroid-entry"]};
// Wall time includes delays between RAF delivery and the actual callback.
// Keep diagnostic overhead out of ordinary comparisons.
export function installDiagnostics() {
  const operations = [];
  window.sceneOperations = operations;
  for (const type of [window.WebGLRenderingContext,window.WebGL2RenderingContext]) {
    const proto=type?.prototype;
    for (const key of ["texImage2D","texSubImage2D","generateMipmap","compileShader","linkProgram","readPixels","finish"]) {
      const fn=proto?.[key];
      if (!fn) continue;
      proto[key]=function(...args) {
        if (!window.recordOperations) return fn.apply(this,args);
        const start=performance.now();
        try { return fn.apply(this,args); }
        finally { operations.push({key,start,ms:performance.now()-start}); }
      };
    }
  }
}

export function stalls(rows,operations) {
  return rows.flatMap(({ms,stamp,callback},index)=>{
    if (ms<250) return [];
    return [{index,ms,dispatchMs:callback-stamp,
      operations:operations.filter(o=>o.start+o.ms>=stamp-ms && o.start<=callback)}];
  });
}
