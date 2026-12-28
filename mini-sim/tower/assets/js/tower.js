(() => {
  "use strict";

  const CONFIG = window.BCMTowerConfig || {};
  if (!Array.isArray(CONFIG.assets) && Array.isArray(window.BCMMiniSimConfig?.assets)) CONFIG.assets = window.BCMMiniSimConfig.assets;
  const TOWER_VERSION = CONFIG.version || window.BCMMiniSimConfig?.towerVersion || "unknown";
  // The owner rejected the Arena replacement in the live playtest. Keep it
  // available for isolated comparison, never silently replace the playable art.
  const towerKitPreview = new URLSearchParams(location.search).get("bcm_tower_kit_preview") === "1";
  const THREE_URL = CONFIG.threeUrl || "";

  function loadScript(src, ready = () => !!window.THREE) {
    return new Promise((resolve, reject) => {
      if (ready()) return resolve();
      if (!src) return reject(new Error("Three.js URL missing"));
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Three.js load failed"));
      document.head.appendChild(script);
    });
  }

  function mulberry32(seed) {
    return function () {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeSeed() {
    const a = new Uint32Array(3);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(a);
      return (a[0] ^ a[1] ^ a[2]) >>> 0;
    }
    return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function wrapSector(s, count) {
    return ((s % count) + count) % count;
  }

  function configAssets() {
    const list = Array.isArray(CONFIG.assets)
      ? CONFIG.assets
      : Array.isArray(CONFIG.assetList)
        ? CONFIG.assetList
        : [];
    return list.filter((item) => item && typeof item === "object");
  }

  function assetPool(name) {
    const explicit = Array.isArray(CONFIG[name]) ? CONFIG[name].filter(Boolean) : [];
    if (explicit.length) return explicit;

    const aliases = {
      upperPlatformPool: /(^|\/)upperplatform(?:\d+)?\.(?:jpe?g|png)$/i,
      hMarkerPool: /(^|\/)H1?(?:\d*)\.png$/i,
      landingPool: /(^|\/)H1?(?:\d*)\.png$/i
    };
    const re = aliases[name];
    if (!re) return [];
    return configAssets()
      .filter((item) => re.test(String(item.name || item.url || "")))
      .map((item) => String(item.url || ""))
      .filter(Boolean);
  }

  function rasterUrl(url) {
    return /\.(?:png|jpe?g|webp)(?:[?#].*)?$/i.test(String(url || ""));
  }

  function pick(pool, rand) {
    if (!pool.length) return "";
    return pool[Math.floor(rand() * pool.length)];
  }

  function angleDelta(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }



  // Crew background cutout lives in crew-core.js (BCMCrewCore.requestCrewTexture).
  // Tower only displays the texture it returns.

  function assetTexture(url, renderer, options = {}) {
    if (!url || !window.THREE) return null;
    options = options && typeof options === "object" ? options : {};

    const cleanKey = (options.cutout ? "|cutout" : (options.removeWhite ? "|whitekey" : "") + (options.removeBlack ? "|black" : "")) + (options.mirror ? "|mirror" : "");
    const cacheKey = String(url) + cleanKey;
    const cache = assetTexture.cache || (assetTexture.cache = new Map());
    if (cache.has(cacheKey)) return cache.get(cacheKey);

    // Crew characters are cut out and assembled by crew-core.js. Tower only
    // displays the returned texture and reads its pending/ready/failed flags.
    if (options.cutout) {
      const crewTex = window.BCMCrewCore && window.BCMCrewCore.requestCrewTexture
        ? window.BCMCrewCore.requestCrewTexture(THREE, String(url))
        : null;
      if (!crewTex) console.error("Tower: BCMCrewCore is not loaded; Crew sprite replaced by marker", url);
      else cache.set(cacheKey, crewTex);
      return crewTex;
    }

    let tex;

    if ((options.removeWhite || options.removeBlack) && (rasterUrl(url) || /^https?:/i.test(String(url)))) {
      // Some of the supplied PNG cards contain an opaque white matte instead
      // of real alpha. Remove only near-white pixels and preserve antialiased
      // edges so doors, NPCs and landing cards behave as cut-outs.
      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;
      tex = new THREE.CanvasTexture(canvas);

      const image = new Image();
      image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.onerror = () => {
        tex.needsUpdate = true;
      };
      image.onload = () => {
        try {
          canvas.width = Math.max(1, image.naturalWidth || image.width || 1);
          canvas.height = Math.max(1, image.naturalHeight || image.height || 1);
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const pixels = frame.data;
          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];
            const a = pixels[i + 3];
            if (!a) continue;
            const nearWhite = options.removeWhite && Math.min(r, g, b) >= 246 && Math.max(r, g, b) <= 255;
            const softWhite = options.removeWhite && Math.min(r, g, b) >= 232;
            const nearBlack = options.removeBlack && Math.max(r, g, b) <= 18;
            const softBlack = options.removeBlack && Math.max(r, g, b) <= 40;
            if (nearWhite || nearBlack) {
              pixels[i + 3] = 0;
            } else if (softWhite) {
              const fade = Math.max(0, Math.min(1, (246 - Math.min(r, g, b)) / 14));
              pixels[i + 3] = Math.round(a * fade);
            } else if (softBlack) {
              const fade = Math.max(0, Math.min(1, (Math.max(r, g, b) - 18) / 22));
              pixels[i + 3] = Math.round(a * fade);
            }
          }
          ctx.putImageData(frame, 0, 0);
          tex.needsUpdate = true;
        } catch (error) {
          console.warn("Tower PNG alpha cleanup failed", url, error);
          tex.needsUpdate = true;
        }
      };
      image.src = url;
    } else {
      tex = new THREE.TextureLoader().load(url);
    }

    if ("colorSpace" in tex && THREE.SRGBColorSpace !== undefined) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }

    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    // Mirrored repeat hides the seams of tiles cut from the owner's concept sheets.
    const wrap = options.repeat ? (options.mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping) : THREE.ClampToEdgeWrapping;
    tex.wrapS = wrap;
    tex.wrapT = wrap;

    if (options.repeat) {
      tex.repeat.set(options.repeatX || 1, options.repeatY || 1);
    }

    cache.set(cacheKey, tex);
    return tex;
  }

  function makeMaterial(tex, color = 0xffffff, transparent = false, alphaTest = 0.0) {
    return new THREE.MeshStandardMaterial({
      map: tex || null,
      color: tex ? 0xffffff : color,
      roughness: 0.84,
      metalness: 0.08,
      transparent,
      alphaTest,
      depthWrite: !transparent,
      side: transparent ? THREE.DoubleSide : THREE.FrontSide
    });
  }

  function makeJetFlameTexture(color) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 144;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const glow = ctx.createRadialGradient(64, 76, 3, 64, 76, 74);
    glow.addColorStop(0, "rgba(255,255,255,0.75)");
    glow.addColorStop(0.28, color);
    glow.addColorStop(0.7, "rgba(75,184,255,0.45)");
    glow.addColorStop(1, "rgba(30,90,140,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const x of [43, 85]) {
      const flame = ctx.createLinearGradient(x, 20, x, 132);
      flame.addColorStop(0, "rgba(255,255,255,0)");
      flame.addColorStop(0.18, color);
      flame.addColorStop(0.55, "rgba(110,225,255,0.9)");
      flame.addColorStop(1, "rgba(70,155,255,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(x - 13, 16);
      ctx.quadraticCurveTo(x - 12, 58, x, 132);
      ctx.quadraticCurveTo(x + 12, 58, x + 13, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(x - 3, 18, 6, 38);
    }
    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  /* The shield oval by the race's stature (owner 04.12.2026: "уменьшить щит ещё немного для Пунааб рас в Tower"):
     a human's is 1.72 × 2.42 round a 2.15 figure, its middle 1.07 over the feet; a Punaab, drawn at 0.48 of a human
     (crew-core crewSize), gets the same oval at its own size. */
  function crewShieldSize(profile) {
    const core = window.BCMCrewCore;
    const k = core && core.crewSize ? Number(core.crewSize(profile && profile.species)) || 1 : 1;
    return { w: 1.72 * k, h: 2.42 * k, mid: 1.07 * k };
  }

  // A separate shield oval keeps the Crew readable without baking card background
  // into the cutout. The AI mask never touches this layer and it never clips the feet.
  function makePlayerHaloTexture(colorHex) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 192;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const r = (colorHex >> 16) & 255;
    const g = (colorHex >> 8) & 255;
    const b = colorHex & 255;
    const rgb = "rgba(" + r + "," + g + "," + b + ",";
    const fill = ctx.createRadialGradient(64, 96, 8, 64, 96, 96);
    fill.addColorStop(0, "rgba(10,24,35,0.82)");
    fill.addColorStop(0.52, "rgba(10,32,45,0.58)");
    fill.addColorStop(0.84, "rgba(8,20,31,0.22)");
    fill.addColorStop(1, "rgba(4,12,20,0)");

    // Rounded capsule instead of a pointed ellipse. The sides stay wide near
    // the ankles, so the full-body Crew sprite remains inside its shield.
    const traceCapsule = (inset) => {
      const left = 22 + inset;
      const right = 106 - inset;
      const top = 10 + inset;
      const bottom = 182 - inset;
      const rx = (right - left) / 2;
      const ry = (bottom - top) / 2;
      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.closePath();
    };

    ctx.fillStyle = fill;
    traceCapsule(0);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = "rgb(" + r + "," + g + "," + b + ")";
    ctx.shadowBlur = 11;
    ctx.strokeStyle = rgb + "0.88)";
    ctx.lineWidth = 3;
    traceCapsule(1.5);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgb + "0.32)";
    ctx.lineWidth = 1;
    traceCapsule(7);
    ctx.stroke();
    ctx.restore();

    const texture = new THREE.CanvasTexture(canvas);
    if ("colorSpace" in texture && THREE.SRGBColorSpace !== undefined) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    texture.needsUpdate = true;
    return texture;
  }
  function generateTower(seed, options = {}) {
    // A second, static maintenance route links the opposite sides of the
    // real door pairs. Search in floor order; each edge is an ordinary jump
    // or walk-off. The route is deterministic and does not need a new seed.
    function buildServiceRoute(cells,path,levels,sectors,doorLevels) {
      if(sectors<12||sectors%2||doorLevels.length<2)return [];
      const key=(l,s)=>l+":"+wrapSector(s,sectors);
      const primary=l=>path[levels-1-l];
      const opposite=l=>wrapSector(primary(l)+sectors/2,sectors);
      const distance=(a,b)=>Math.min(wrapSector(a-b,sectors),wrapSector(b-a,sectors));
      const result=[];
      for(let i=1;i<doorLevels.length;i++){
        const start=doorLevels[i-1],end=doorLevels[i];
        let previous=new Map([[opposite(start),{cost:0,trail:[opposite(start)]}]]);
        for(let level=start+1;level<=end;level++){
          const next=new Map();
          for(let s=0;s<sectors;s++){
            const endpoint=level===end;
            if(endpoint?s!==opposite(level):distance(s,primary(level))<4)continue;
            const cell=cells.get(key(level,s));
            if(!endpoint&&(cell?.object==="door"||cell?.object==="landing"))continue;
            for(const [from,record] of previous){
              const delta=distance(from,s);
              if(delta<1||delta>2)continue;
              const cost=record.cost+distance(s,opposite(level))*3+(delta===2?2:0)+(cell?.object?1:0);
              if(cost>=(next.get(s)?.cost??Infinity))continue;
              next.set(s,{cost,trail:[...record.trail,s]});
            }
          }
          previous=next;
        }
        const found=previous.get(opposite(end));
        if(!found)return [];
        for(let j=i===1?0:1;j<found.trail.length;j++)result.push({level:start+j,sector:found.trail[j]});
      }
      return result;
    }

    const rand = mulberry32(seed);
    const sectors = options.sectors || 18;
    const levels = options.levels || 46;
    const stepY = options.stepY || 4;
    const cells = new Map();
    const path = [];
    const doors = [];

    function key(level, sector) {
      return level + ":" + wrapSector(sector, sectors);
    }

    function setCell(level, sector, patch) {
      const s = wrapSector(sector, sectors);
      const k = key(level, s);
      const old = cells.get(k) || {
        level,
        sector: s,
        surface: "platform",
        object: null,
        phase: rand() * Math.PI * 2
      };
      const next = Object.assign(old, patch);
      cells.set(k, next);
      return next;
    }

    let sector = Math.floor(rand() * sectors);
    path.push(sector);
    setCell(levels - 1, sector, {
      surface: "upper",
      route: true,
      object: "landing"
    });

    const temperament = rand();
    let turnBias = rand() < 0.5 ? -1 : 1;
    let biasLeft = 2 + Math.floor(rand() * 6);
    for (let level = levels - 2; level >= 0; level--) {
      const wide = temperament > 0.62;
      // Shorter route jumps and fewer sharp switches make random seeds fairer
      // without changing the tower's dimensions or its guaranteed landing path.
      const maxDelta = wide ? Math.min(2, 1 + Math.floor(rand() * 3)) : (level % 4 === 0 ? 2 : 1);
      let delta = 0;
      if (rand() < (temperament < 0.28 ? 0.87 : 0.78)) {
        if (biasLeft <= 0) {
          turnBias *= -1;
          biasLeft = 3 + Math.floor(rand() * 5);
        }
        biasLeft -= 1;
        delta = turnBias * (1 + Math.floor(rand() * maxDelta));
      }
      // The two-floor approaches to the service doors must have a real
      // edge to walk off on descent (a same-column platform would block it).
      if(!delta&&(level<=1||level>=levels-3))delta=turnBias;
      sector = wrapSector(sector + delta, sectors);
      path.push(sector);

      let routeSurface = "platform";
      const surfaceRoll = rand();
      const routeIceChance = temperament > 0.45 ? 0.15 : 0.08;
      if (level < 2) routeSurface = "upper";
      else if (surfaceRoll < routeIceChance) routeSurface = "ice";
      else if (surfaceRoll < routeIceChance + 0.10) routeSurface = "lift";
      setCell(level, sector, {
        surface: routeSurface,
        route: true,
        object: level === 0 ? "landing" : null
      });
    }

    const forcedDoorLevels = [...new Set([2,8,18,28,38,levels-3])]
      .filter(level=>level>0&&level<levels-1).sort((a,b)=>a-b);
    for (let level = 0; level < levels; level++) {
      const routeSector = path[levels - 1 - level];
      const sideCount = 1 + Math.floor(rand() * 2);

      for (let i = 0; i < sideCount; i++) {
        const delta = (rand() < 0.5 ? -1 : 1) * (1 + Math.floor(rand() * 3));
        const s = wrapSector(routeSector + delta, sectors);
        const k = key(level, s);
        if (cells.has(k)) continue;

        const roll = rand();
        let surface = "platform";
        if (roll < 0.10) surface = "rock";
        else if (roll < 0.19) surface = "ice";
        else if (roll < 0.26) surface = "hot";
        else if (roll < 0.30) surface = "lava";
        else if (roll < 0.42) surface = "lift";

        setCell(level, s, { surface });
      }

      // Boxes, doors and test NPCs are objects placed on existing surfaces.
      const objectRoll = rand();
      if (level > 2 && level < levels - 3 && objectRoll < 0.22) {
        const objectSector = wrapSector(routeSector + (rand() < 0.5 ? -2 : 2), sectors);
        const target = cells.get(key(level, objectSector));
        if (target) {
          if (objectRoll < 0.09) target.object = "dangerbox";
          else if (objectRoll < 0.18) target.object = "safebox";
          else if (objectRoll < 0.24) target.object = "fire";
          else target.object = "npc";
        }
      }

      if (level > 4 && level < levels - 6 && rand() < 0.055 && !forcedDoorLevels.includes(level)) {
        // Each door is paired with a real door on the opposite side of the
        // tower at the same level, creating a passage through the cylinder.
        const doorSector = wrapSector(
          routeSector + (rand() < 0.5 ? -3 : 3),
          sectors
        );
        const oppositeSector = wrapSector(
          doorSector + Math.floor(sectors / 2),
          sectors
        );
        const target = cells.get(key(level, doorSector));
        let opposite = cells.get(key(level, oppositeSector));
        if (!opposite) {
          opposite = setCell(level, oppositeSector, { surface: "platform" });
        }
        if (target && !target.object && opposite && !opposite.object) {
          target.surface = opposite.surface = "platform";
          target.object = opposite.object = "door";
          target.doorPair = opposite;
          opposite.doorPair = target;
          doors.push(target, opposite);
        }
      }

      if (level > 5 && level < levels - 5 && rand() < 0.04) {
        const wallDoorSector = wrapSector(routeSector + (rand() < 0.5 ? -4 : 4), sectors);
        const target = cells.get(key(level, wallDoorSector));
        if (target && !target.object) target.object = "walldoor";
      }
    }

    // Guarantee visible, reachable opposite doors at several depths.
    // They sit on the generated safe path, so the player can actually discover
    // the passage instead of waiting for a rare side-cell roll.
    for (const forcedLevel of forcedDoorLevels) {
      if (forcedLevel <= 0 || forcedLevel >= levels - 1) continue;

      const routeSector = path[levels - 1 - forcedLevel];
      if (routeSector == null) continue;

      const oppositeSector = wrapSector(routeSector + Math.floor(sectors / 2), sectors);
      const from = setCell(forcedLevel, routeSector, {
        surface: "platform",
        object: "door"
      });
      const to = setCell(forcedLevel, oppositeSector, {
        surface: "platform",
        object: "door"
      });

      from.doorPair = to;
      to.doorPair = from;
      if (!doors.includes(from)) doors.push(from);
      if (!doors.includes(to)) doors.push(to);
    }

    // Every pair is established atomically at placement; no later pairing by array order.

    // Optional boost crates appear on nearby side platforms while the guaranteed route stays intact.
    const boostTypes = ["jet", "shield", "spring"];
    const boostOffsets = [1, -1, 2, -2, 3, -3];
    let boostIndex = 0;
    for (let level = 4; level < levels - 4; level += 5) {
      const routeSector = path[levels - 1 - level];
      if (routeSector == null) continue;
      let boostCell = null;
      for (const delta of boostOffsets) {
        const targetSector = wrapSector(routeSector + delta, sectors);
        let candidate = cells.get(key(level, targetSector));
        if (!candidate) {
          candidate = setCell(level, targetSector, { surface: "platform", object: "safebox" });
          boostCell = candidate;
          break;
        }
        if (
          (!candidate.object || candidate.object === "safebox" || candidate.object === "box") &&
          candidate.surface !== "rock" &&
          candidate.surface !== "hot" &&
          candidate.surface !== "lava"
        ) {
          boostCell = candidate;
          break;
        }
      }
      if (!boostCell) continue;
      boostCell.object = "safebox";
      boostCell.boostType = boostTypes[boostIndex % boostTypes.length];
      boostCell.collected = false;
      boostIndex += 1;
    }

    const planetMap = Array.isArray(CONFIG.planetMaps) && CONFIG.planetMaps.length
      ? CONFIG.planetMaps[Math.floor(rand() * CONFIG.planetMaps.length)]
      : "";

    // Endpoints and their approach floors stay stable for both directions.
    // The intermediate main route retains ice, lifts and optional hazards.
    for(const level of [1,levels-2])if(level>0&&level<levels-1){
      const cell=cells.get(key(level,path[levels-1-level]));
      if(cell&&["lift","ice"].includes(cell.surface))cell.surface="platform";
    }
    // Rare seeds can lose every route ice slab to the stable door/landing approaches.
    // Preserve the original layout and RNG; only replace an ordinary interior slab.
    if (![...cells.values()].some(cell => cell.route && cell.surface === "ice")) {
      const candidates = [...cells.values()].filter(cell => cell.route &&
        cell.level > 2 && cell.level < levels - 2 &&
        cell.surface === "platform" && !cell.object);
      candidates.sort((a,b) => Math.abs(a.level - levels / 2) - Math.abs(b.level - levels / 2));
      if (candidates.length) candidates[0].surface = "ice";
    }
    const servicePath=buildServiceRoute(cells,path,levels,sectors,forcedDoorLevels);
    for(const {level,sector} of servicePath){
      const old=cells.get(key(level,sector));
      const door=old?.object==="door";
      setCell(level,sector,{surface:"platform",serviceRoute:true,
        object:door?"door":old?.object==="safebox"?"safebox":null});
    }

    // Keep the short entry/exit paths physically open. Side scaffolding
    // next to a departure floor must not bridge the intended drop.
    if(servicePath.length)for(const level of [1,2,levels-2,levels-1]){
      if(level<=0||level>=levels)continue;
      const from=path[levels-1-level],to=path[levels-level];
      const positive=wrapSector(to-from,sectors),negative=wrapSector(from-to,sectors);
      const direction=positive<=negative?1:-1;
      for(let d=1;d<=Math.min(positive,negative);d++){
        const k=key(level,from+d*direction),cell=cells.get(k);
        if(cell&&!cell.route&&!cell.serviceRoute&&cell.object!=="door")cells.delete(k);
      }
    }

    // Keep the level-indexed spine for endpoints and service doors. Add an
    // occasional physical up/down detour after all legacy RNG consumers.
    const route = path.map((sector,i)=>({level:levels-1-i,sector}));
    if (seed % 4 === 0 && stepY <= 4 && sectors === 18) {
      const distance=(a,b)=>Math.min(wrapSector(a-b,sectors),wrapSector(b-a,sectors));
      for(let i=5;i<route.length-5;i++){
        const a=route[i],b=route[i+1];
        const from=cells.get(key(a.level,a.sector)),to=cells.get(key(b.level,b.sector));
        if(from.surface!=="platform"||from.object||to.surface!=="platform"||to.object)continue;
        let inserted=false;
        for(const rise of [2,1]){
          for(const direction of [-1,1]){
            const nodes=[];
            for(let j=1;j<=rise;j++)nodes.push({level:a.level+j,sector:wrapSector(a.sector+direction*j,sectors)});
            for(let j=rise-1;j>=0;j--)nodes.push({level:a.level+j,sector:wrapSector(a.sector+direction*(2*rise-j),sectors)});
            const last=nodes[nodes.length-1];
            if(distance(last.sector,b.sector)!==1 || nodes.some(node=>cells.has(key(node.level,node.sector))))continue;
            for(const node of nodes)cells.set(key(node.level,node.sector),{...node,surface:"platform",object:null,phase:0,route:true,stair:true});
            route.splice(i+1,0,...nodes);
            inserted=true;
            break;
          }
          if(inserted)break;
        }
        if(inserted)break;
      }
    }

    return {
      seed,
      sectors,
      levels,
      stepY,
      cells,
      path,
      route,
      doors,
      servicePath,
      planetMap
    };
  }

  function boot(root) {
    if (root.dataset.bcmTowerBooted === "1") return;
    root.dataset.bcmTowerBooted = "1";
    root.dataset.bcmTowerVersion = TOWER_VERSION;

    const canvas = root.querySelector(".bcm-tower-canvas");
    const menu = root.querySelector(".bcm-tower-menu");
    const modeButtons = [...root.querySelectorAll("[data-tower-mode]")];
    const status = root.querySelector(".bcm-tower-status");
    const levelEl = root.querySelector(".bcm-tower-level");
    const modeEl = root.querySelector(".bcm-tower-mode");
    const crewEl = root.querySelector(".bcm-tower-crew");
    const restartButton = root.querySelector(".bcm-tower-restart");
    const transition = root.querySelector(".bcm-tower-transition");
    const transitionVideo = root.querySelector(".bcm-tower-transition-video");
    const transitionClose = root.querySelector(".bcm-tower-transition-close");
    const mobile = root.querySelector(".bcm-tower-mobile");
    // Owner 09.12.2026: the on-screen ПРЫЖОК / JET buttons are for touch play only. A narrow window played with
    // keyboard + mouse or a gamepad hides them; the first touch brings them back. Without the shared input-device
    // tracker the old rule stays (narrow window or a coarse pointer). Checked in scripts/tower-touch-buttons-probe.mjs.
    // Only the passive change event: onChange() would start the tracker's 10 Hz pad poll for the whole page life
    // (active-input-hints A6). The game's frame loop already polls through BCMInputDevice.now().
    const inputDevice = window.BCMInputDevice;
    if (inputDevice) {
      const syncTouchButtons = (kind) => {
        root.classList.add("bcm-tower-input-known");
        root.classList.toggle("is-touch-input", kind === "touch");
      };
      syncTouchButtons(inputDevice.kind);
      window.addEventListener("bcm:input-device", (event) => syncTouchButtons(event.detail && event.detail.kind), { passive: true });
    }
    const divider = root.querySelector(".bcm-tower-split-divider");
    const p1Label = root.querySelector(".bcm-tower-split-p1");
    const p2Label = root.querySelector(".bcm-tower-split-p2");
    const inline = root.querySelector(".bcm-tower-inline-config");

    if (!canvas || !window.THREE) return;

    let doorTransitLayers = [0, 1].map((index) => {
      const layer = document.createElement("div");
      layer.className = "bcm-tower-door-transition bcm-tower-door-p" + (index + 1);
      layer.hidden = true;
      layer.innerHTML = '<div class="bcm-tower-door-transition-card"></div><div class="bcm-tower-door-transition-text">ПЕРЕХОД</div>';
      root.appendChild(layer);
      return layer;
    });

    let inlineConfig = {};
    try {
      inlineConfig = JSON.parse(inline?.textContent || "{}");
    } catch (e) {}

    function towerCrewDisplayName(crew) {
      const row = crew && typeof crew === "object" ? crew : {};
      const raw = row.raw && typeof row.raw === "object" ? row.raw : {};
      const validName = (candidate) => {
        const original = String(candidate || "").trim();
        if (!original) return "";
        const stripped = original.replace(/^crew(?:[\s_:#-]*(?:(?:#|no\.?|number)?[\s_:#-]*\d+))\s*(?:[-:|–—·]\s*)?/i, "").trim();
        if (stripped) return stripped;
        if (/^crew(?:[\s_:#-]*(?:(?:#|no\.?|number)?[\s_:#-]*\d+))?$/i.test(original)) return "";
        return original;
      };
      const attributes = [
        row.traits, row.attributes, raw.traits, raw.attributes,
        row.metadata?.attributes, row.content?.metadata?.attributes,
        row.metadata?.properties?.attributes, row.content?.metadata?.properties?.attributes,
        raw.metadata?.attributes, raw.content?.metadata?.attributes,
        raw.metadata?.properties?.attributes, raw.content?.metadata?.properties?.attributes
      ].filter(Array.isArray).flat();
      const nameTrait = attributes.find((item) => {
        const key = String(item?.trait || item?.trait_type || item?.traitType || item?.key || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
        return ["name", "crewname", "displayname", "personname"].includes(key);
      });
      const namedValue = nameTrait?.value ?? nameTrait?.Value ?? nameTrait?.val ?? "";
      const direct = [
        row.displayName, row.crewName, row.personName, row.name,
        raw.displayName, raw.crewName, raw.name, namedValue
      ].map(validName).find(Boolean);
      if (direct) return direct;
      const given = String(row.given || row.givenName || raw.given || "").trim();
      const family = String(row.family || row.familyName || raw.family || "").trim();
      const ustur = String(row.ustur || raw.ustur || "").trim();
      return validName(ustur ? [given, ustur].filter(Boolean).join(" ") : [given, family].filter(Boolean).join(" "))
        || "Без имени";
    }

    // BUG-012: Tower inside Galia showed a blue ball. The crew was taken only
    // from Mini-Sim's committed selection and only when it held two people.
    // One chosen crew member is enough, and a Galia launch carries its own crew.
    function towerCrewSource() {
      const mini = window.BCMMiniCrewSelection && window.BCMMiniCrewSelection.players;
      if (Array.isArray(mini) && mini.length) return mini;
      const galia = window.GALIA_PLAY_STATE && window.GALIA_PLAY_STATE.crew;
      if (Array.isArray(galia) && galia.length) return galia;
      return null;
    }
    // Nobody chose a Crew: the first two of the game's default Crew play (IDEA-160), not two nameless figures.
    let defaultPeople = null;

    function syncCrewSelectionFromMiniSim() {
      const selected = towerCrewSource() || defaultPeople;
      if (!selected) return false;

      const standIn = crewRoster[1] || { id: "default-crew-2", name: "Default Crew 2", source: "fallback" };
      crewRoster = selected.slice(0, 2).map((crew, index) => ({
        id: String(crew.id || crew.mint || ("crew-" + index)),
        mint: String(crew.mint || ""),
        name: towerCrewDisplayName(crew),
        image: String(crew.image || ""),
        species: String(crew.species || crew.spec || ""),
        sex: String(crew.sex || ""),
        source: crew.source || "mini-sim",
        traits: Array.isArray(crew.traits) ? crew.traits : [],
        characteristics: crew.characteristics && typeof crew.characteristics === "object" ? crew.characteristics : {},
        raw: crew.raw && typeof crew.raw === "object" ? crew.raw : null,
        seats: String(crew.seats || ""),
        ocean: String(crew.ocean || ""),
        mission: String(crew.mission || "")
      }));
      if (crewRoster.length < 2) crewRoster.push(standIn.id === crewRoster[0].id ? { id: "default-crew-2", name: "Default Crew 2", source: "fallback" } : standIn);

      for (let i = 0; i < 2; i++) {
        if (crewRoster[i]) crewSlots[i].crewId = crewRoster[i].id;
      }

      return true;
    }

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: "high-performance"
    });

    // The Tower backdrop is the planet's (Fable: green aurora, Akenat: violet portal, Opus: snowy
    // mountain, Twinsun: desert tower). A planet without one keeps the menu art.
    function applyPlanetBackground() {
      const own = CONFIG.towerBackgrounds && CONFIG.towerBackgrounds[landingPlanet()];
      const url = String(own || CONFIG.backgroundMenu || "");
      if (!url) return "";
      root.style.setProperty("--bcm-tower-background-image", 'url("' + url.replace(/"/g, "\\\"") + '")');
      root.dataset.bcmTowerPlanet = landingPlanet();
      return url;
    }
    // The menu art right away; the planet is known once the landing state below exists.
    if (CONFIG.backgroundMenu) root.style.setProperty("--bcm-tower-background-image", 'url("' + String(CONFIG.backgroundMenu).replace(/"/g, "\\\"") + '")');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.autoClear = false;

    if ("outputColorSpace" in renderer && THREE.SRGBColorSpace !== undefined) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ("outputEncoding" in renderer && THREE.sRGBEncoding !== undefined) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }

    const scene = new THREE.Scene();
    // Transparent WebGL clear lets the diagnostic CSS background remain visible
    // even when Tower geometry/textures fail.
    scene.background = null;
    scene.fog = new THREE.Fog(0x02050a, 70, 190);

    scene.add(new THREE.HemisphereLight(0xaad8ff, 0x061018, 1.25));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(5, 22, 12);
    scene.add(keyLight);

    let towerRoot = new THREE.Group();
    scene.add(towerRoot);

    let tower = null;
    let seed = null;
    let mode = null;
    let gameStarted = false;
    let transitionStarted = false;
    let planetHandoffStarted = false;
    // Planet landing clips (owner 16.11.2026, "по примеру посадки на OniCSS"):
    // the bridge plays the clip of the planet the ship lands on. The choice
    // comes from planet-landing.js, which mirrors First Planet's planet.ts, and
    // is handed to First Planet in the detail, so clip and island match.
    const PLANET_TITLES = { first: "FIRST PLANET", pearce: "PEARCE", ioki: "IOKI", fable: "FABLE", opus: "OPUS" };
    let landedPlanet = null;
    function landingPlanet() {
      if (landedPlanet) return landedPlanet;
      const picker = window.BCMPlanetLanding;
      try {
        return picker && typeof picker.planetId === "function" ? picker.planetId() : "first";
      } catch (e) {
        return "first";
      }
    }
    // The planet of a tale has its own ground in the space scene (planet-landing.js): no First Planet below this Tower.
    function landingGround() {
      try { return window.BCMPlanetLanding?.ground?.() || null; } catch (e) { return null; }
    }
    /** The planet's own departure film (Tower -> space), or "". Owner 19.11.2026: Opus. */
    function departureClip() {
      const id = landingPlanet();
      return String((CONFIG.planetAscents && CONFIG.planetAscents[id]) || "");
    }
    function landingClip() {
      const id = landingPlanet();
      const picker = window.BCMPlanetLanding;
      if (picker && typeof picker.clipFor === "function") return picker.clipFor(CONFIG, id);
      return String((CONFIG.planetTransitions && CONFIG.planetTransitions[id]) || CONFIG.planetTransition || "");
    }
    let planetPreloadQueued = false;
    let planetPreloadGeneration = 0;
    let planetHandoffFailed = false;

    let planetWarmSent = false;
    function resetPlanetPreload() {
      planetPreloadGeneration += 1;
      planetPreloadQueued = false;
      planetWarmSent = false;
    }
    // Owner 17.12: «спустился вниз — зависло, потом всё лагает: прогрузка уровня не была произведена во время
    // движения вниз». Past the middle of the descent the planet is mounted hidden (preload:true); its loop
    // uploads meshes and compiles shaders twice a second while the Tower is still played. The landing then
    // reuses the same mount (same context key) and only switches it live.
    function warmPlanetDuringDescent(p) {
      if (planetWarmSent || ascentMode || planetHandoffStarted || !gameStarted || !tower) return;
      const bottomY = -((tower.levels - 1) * tower.stepY);
      if (!(p.y < bottomY * 0.55)) return;
      planetWarmSent = true;
      if (!landingGround()) root.dispatchEvent(new CustomEvent("bcm:tower:planet-preload", { detail: currentPlanetDetail(true) }));
    }
    let ascentMode = false;
    let frameHandle = 0;
    let towerAudio = null;
    let landingFirstFrameCallback = null;
    let landingHandoffPending = false;
    let landingFrameNotified = false;

    let wallMesh = null;
    let platformMeshes = [];
    let liftClock = 0;
    let objectMeshes = [];
    let wallCapMeshes = [];
    // TOWER-GLB: session-owned templates/atlas; static visuals are batched, physics
    // continues to use the original platformMeshes and cell references.
    let kitEpoch = 0, kitPromise = null, kitSettled = false, kitApplied = false;
    let kitAtlas = null, kitMaterial = null;
    const kitTemplates = new Map(), kitBatches = [], kitFailures = {}, kitSourceAudit = new Map();
    const towerCanvasTextures = new Map();
    let kitSuspended = false;
    let kitWallCount = 0;
    let playerMarkers = [];
    let playerHalos = [];
    let playerSprites = [];
    let playerLegSprites = [];
    // The 3D figures from the NFT pictures, one per pilot (IDEA-160, D5): {card, body}; body is null until it is built.
    const playerSolids = [null, null];
    let playerJetEffects = [];
    let playerTextures = [null, null];
    // Mierese art uses the current facing; most other races need the reverse.
    // Facing and walk come from crew-core; Tower keeps only the Crew profile it selected.
    let playerCrewProfiles = [null, null];
    let birds = [];

    const radius = 8.4;
    // Tower gameplay is on the OUTSIDE skin of the cylinder. The player stays
    // on the circumference while the camera follows just outside it.
    const playerWallRadius = radius + 1.05;
    const cameraRadius = radius + 8.0;
    const gravity = 28;
    // A tap must clear the next 4-unit platform in either direction of travel.
    const jumpVelocity = 17.4;
    const ascentJumpVelocity = 18.8;
    const firstJumpCut = 0.92;
    const doubleJumpVelocity = 11.25;
    const ascentDoubleJumpVelocity = 13.6;
    const fallResetLevels = 5;
    const baseTurnSpeed = 2.2;
    const trimPower = 10.5;
    const sectorWidth = () => tower ? Math.PI * 2 / tower.sectors : Math.PI / 9;
    // Reduce platform width by about 3.5%; expanded foot-contact reach keeps adjacent landings forgiving.
    const platformWidth = 3.23;
    const rockPlatformWidth = 2.1; // Shared physical contact width, independent of the visual kit.
    const footContactReach = 0.32;

    const controls = [0, 1].map((playerIndex) => window.BCMCrewCore?.createCrewControls
      ? window.BCMCrewCore.createCrewControls({
          playerIndex,
          replaceBindings: true,
          keyBindings: playerIndex === 0
            ? { KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down", Space: "jump", KeyE: "activate" }
            : { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", ControlRight: "jump", ShiftRight: "activate" },
          extraActions: {
            restart: { keys: playerIndex === 0 ? ["KeyR"] : [], buttons: [3], output: "restartEdge" }
          },
          axisDeadZone: 0.22,
          axisExponent: 2
        })
      : null);

    const edgeState = [
      { jump: false, interact: false, restart: false, menuUp: false, menuDown: false, menuLeft: false, menuRight: false },
      { jump: false, interact: false, restart: false, menuUp: false, menuDown: false, menuLeft: false, menuRight: false }
    ];
    let towerMenuCursor = 0;
    let towerMenuNavAt = 0;

    const players = [
      {
        y: 0, vy: 0, angle: 0, radial: 0, grounded: false,
        parkour: window.BCMCrewCore?.motion?.state ? window.BCMCrewCore.motion.state() : null,
        lastInput: null,
        currentCell: null, liftRide: null, hazard: 0, finished: false,
        doorCooldown: 0, collected: 0, fallStartY: null,
        maxFallSpeed: 0, birdHitCooldown: 0, creatureHitCooldown: 0, visualFacing: 1, visualAngle: 0,
        shieldDownUntil: 0, shieldBlinkUntil: 0, knockUntil: 0, lavaGrace: 0,
        jetCharges: 0, springCharges: 0, jetFxUntil: 0, jetFxPower: 1
      },
      {
        y: 0, vy: 0, angle: 0, radial: 0, grounded: false,
        parkour: window.BCMCrewCore?.motion?.state ? window.BCMCrewCore.motion.state() : null,
        lastInput: null,
        currentCell: null, liftRide: null, hazard: 0, finished: false,
        doorCooldown: 0, collected: 0, fallStartY: null,
        maxFallSpeed: 0, birdHitCooldown: 0, creatureHitCooldown: 0, visualFacing: 1, visualAngle: 0,
        shieldDownUntil: 0, shieldBlinkUntil: 0, knockUntil: 0, lavaGrace: 0,
        jetCharges: 0, springCharges: 0, jetFxUntil: 0, jetFxPower: 1
      }
    ];

    const cameras = [
      new THREE.PerspectiveCamera(62, 1, 0.1, 260),
      new THREE.PerspectiveCamera(62, 1, 0.1, 260)
    ];

    // Normalized crew state shared by the game and future wallet/JSON loaders.
    // The first prototype keeps the requested default pair.
    let crewRoster = [
      { id: "default-crew-1", name: "Default Crew 1", source: "fallback" },
      { id: "default-crew-2", name: "Default Crew 2", source: "fallback" }
    ];
    const crewSlots = [
      { slot: 0, crewId: crewRoster[0].id, location: "ship", level: null },
      { slot: 1, crewId: crewRoster[1].id, location: "ship", level: null }
    ];
    const doorTransit = [null, null];

    function crewById(id) {
      return crewRoster.find((crew) => crew.id === id) || null;
    }

    function updateCrewMatrix() {
      crewSlots.forEach((slot, i) => {
        const p = players[i];
        if (!p || !gameStarted) {
          slot.location = "ship";
          slot.level = null;
          return;
        }
        slot.location = "tower";
        const bottomY = -((tower.levels - 1) * tower.stepY);
        slot.level = clamp(
          Math.round((p.y - bottomY) / tower.stepY),
          0,
          tower.levels - 1
        );
      });
    }

    function exposeCrewMatrix() {
      window.BCMTowerCrewMatrix = {
        mode,
        crew: crewSlots.map((slot) => ({
          slot: slot.slot,
          crewId: slot.crewId,
          crew: crewById(slot.crewId),
          location: slot.location,
          level: slot.level,
          finished: !!players[slot.slot]?.finished
        }))
      };
    }

    function safeDispose(obj) {
      if (!obj) return;
      // Sprite geometry belongs to Three, not to this individual sprite.
      if (!obj.isSprite && obj.geometry?.dispose) obj.geometry.dispose();
      for (const material of new Set(Array.isArray(obj.material) ? obj.material : [obj.material])) material?.dispose?.();
    }


    // scaleX is the full physical contact width (the old rock half-width was 1.05).
    const kitVariants = { platform:{count:4}, ice:{count:2}, lava:{count:2}, hot:{count:1},
      lift:{count:4}, upper:{count:2}, rock:{count:3,scaleX:rockPlatformWidth} };
    const kitWall = ["cornice_01","pipes_01","porthole_01","platform-brackets_01"];
    const kitPaths = Object.entries(kitVariants).flatMap(([kind,{count}]) =>
      Array.from({length:count},(_,i)=>"platforms/"+kind+"_"+(i+1)+".glb"))
      .concat(kitWall.map(name=>"wall/"+name+".glb"));

    function kitVariant(cell) {
      const kind = kitVariants[cell.surface] ? cell.surface : "platform";
      const key = kind === "rock" ? seed ^ cell.level ^ cell.sector
        : kind === "lava" ? seed ^ 0x5511 ^ cell.level
        : kind === "hot" ? seed ^ 0x5522 ^ cell.level
        : kind === "ice" ? seed ^ 0x9922 ^ cell.level
        : kind === "lift" ? seed ^ 0x7744 ^ cell.sector
        : kind === "upper" ? seed ^ 0x3344 ^ cell.sector
        : seed ^ (cell.level * 31 + cell.sector);
      return "platforms/"+kind+"_"+(1+Math.floor(mulberry32(key)()*kitVariants[kind].count))+".glb";
    }

    // Flatten indexed GLB primitives into one atlas material and a single mesh.
    // Bake original material base tint into vertex colour; preserve authored UV,
    // normal, transform and top height. No geometry work in the render loop.
    function mergeKitParts(parts) {
      const pos=[],norm=[],uv=[],col=[];
      const v=new THREE.Vector3(),n=new THREE.Vector3(),nm=new THREE.Matrix3();
      for(const part of parts){
        const g=part.geometry, a=g.attributes, index=g.index, count=index?index.count:a.position.count;
        nm.getNormalMatrix(part.matrix);
        for(let k=0;k<count;k++){
          const i=index?index.getX(k):k;
          v.fromBufferAttribute(a.position,i).applyMatrix4(part.matrix); pos.push(v.x,v.y,v.z);
          n.fromBufferAttribute(a.normal,i).applyMatrix3(nm).normalize(); norm.push(n.x,n.y,n.z);
          uv.push(a.uv.getX(i),a.uv.getY(i));
          const tint=part.tint, c=a.color;
          col.push((c?c.getX(i):1)*(tint?tint.r:1),(c?c.getY(i):1)*(tint?tint.g:1),(c?c.getZ(i):1)*(tint?tint.b:1));
        }
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
      geo.setAttribute("normal",new THREE.Float32BufferAttribute(norm,3));
      geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
      geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
      geo.computeBoundingBox();geo.computeBoundingSphere();
      return geo;
    }

    function disposeKitSource(scene) {
      const geometries=new Set(),materials=new Set();
      scene?.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
      geometries.forEach(g=>g?.dispose());materials.forEach(m=>m?.dispose());
      // Every source material refers to the single session atlas, disposed only by releaseTowerKit.
    }

    function flattenKit(gltf,path) {
      const parts=[];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(o=>{
        if(o.isMesh && o.geometry?.attributes?.position && o.geometry.attributes.normal && o.geometry.attributes.uv)
          parts.push({geometry:o.geometry,matrix:o.matrixWorld,tint:o.material.color});
      });
      if(!parts.length)throw Error("empty Tower kit model "+path);
      const g=mergeKitParts(parts);
      if(path.startsWith("platforms/")){
        const box=g.boundingBox, size=box.max.x-box.min.x;
        if(!Number.isFinite(size)||size<=0||Math.abs(box.max.y-.23)>.01){g.dispose();throw Error("invalid platform bounds "+path);}
        // Rock has a deliberately narrower existing contact envelope; all other
        // platform models match platformWidth. Never scale Y (top is +0.23).
        const kind=path.slice("platforms/".length).split("_")[0];
        g.scale((kitVariants[kind]?.scaleX ?? platformWidth)/size,1,1);
        g.computeBoundingBox();g.computeBoundingSphere();
      }
      g.userData.towerGLB=path;
      return g;
    }

    function undoTowerKit() {
      for(const batch of kitBatches.splice(0)){
        // Bundled Three predates Object3D.removeFromParent(); detach through parent.
        if(batch.parent)batch.parent.remove(batch);
        batch.geometry.dispose();
      }
      for(const m of platformMeshes){
        const old=m.userData.kitFallback;
        if(!old)continue;
        m.geometry=old.geometry;m.material=old.material;m.scale.copy(old.scale);m.visible=old.visible;
        m.matrixAutoUpdate=old.matrixAutoUpdate;m.raycast=old.raycast;m.updateMatrix();
        delete m.userData.kitFallback;delete m.userData.towerGLB;
      }
      kitApplied=false;kitWallCount=0;
    }

    function releaseTowerKit() {
      ++kitEpoch;
      undoTowerKit();
      kitTemplates.forEach(g=>g.dispose());kitTemplates.clear();kitSourceAudit.clear();kitSuspended=false;
      kitMaterial?.dispose();kitMaterial=null;
      kitAtlas?.dispose();kitAtlas=null;
      kitPromise=null;kitSettled=false;
      for(const path of Object.keys(kitFailures))delete kitFailures[path];
    }

    // CPU template arrays and decoded atlas stay in this page session. dispose()
    // drops renderer buffers/textures; Three re-uploads the same JS objects on use.
    // Crew cutouts are this Tower's own texture objects, so their uploads go too.
    // Lift GLB textures are owned by the Tower, not by assetTexture.cache.
    // Collect them at load time so changing seeds cannot orphan a GPU upload.
    const liftTextures=new Set();
    function collectLiftTextures(scene,owned=liftTextures){
      scene?.traverse(o=>{
        if(!o.isMesh)return;
        for(const m of (Array.isArray(o.material)?o.material:[o.material]))
          for(const value of Object.values(m||{}))if(value?.isTexture)owned.add(value);
      });
      return owned;
    }
    function evictTowerTextures() {
      const owned=new Set([...towerCanvasTextures.values(),...liftTextures]);
      for(const tex of (assetTexture.cache || new Map()).values()){
        owned.add(tex);
        // A Crew cutout is several uploads: the body, the shins and the arms. The pictures stay in memory for the return.
        const parts=tex?.userData?.bcmLegParts;
        if(parts)for(const part of [parts.bodyTexture,...(parts.shinTextures||[]),...(parts.arms||[]).map(arm=>arm?.texture)])owned.add(part);
      }
      for(const tex of owned) tex?.dispose();
    }
    function cachedTowerTexture(key,make) {
      if(!towerCanvasTextures.has(key)){const tex=make();if(tex)towerCanvasTextures.set(key,tex);return tex;}
      return towerCanvasTextures.get(key);
    }
    function suspendTowerKit() {
      undoTowerKit();
      const geometries=new Set(kitTemplates.values());
      towerRoot.traverse(o=>{if(o.isMesh&&o.geometry)geometries.add(o.geometry);});
      for(const marker of playerMarkers) if(marker?.geometry)geometries.add(marker.geometry);
      // The figures of the pilots stay for the return; only their uploads go.
      for(const solid of playerSolids)solid?.body?.model.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);o.material.map?.dispose();}});
      geometries.forEach(g=>g.dispose());
      kitAtlas?.dispose();
      kitSuspended=true;
      evictTowerTextures();
    }

    function applyTowerKit() {
      if(!towerKitPreview)return;
      if(kitApplied||!kitSettled||!kitMaterial||!tower||root.hidden)return;
      if(kitSuspended){kitAtlas.needsUpdate=true;kitSuspended=false;}
      const chunks=new Map();
      const add=(level,geometry,matrix)=>{
        const key=Math.floor(level/4);
        if(!chunks.has(key))chunks.set(key,[]);
        chunks.get(key).push({geometry,matrix:matrix.clone()});
      };
      try{
        for(const m of platformMeshes){
          const cell=m.userData.cell, path=kitVariant(cell), geo=kitTemplates.get(path);
          if(!geo)continue; // individual failed GLB keeps its old visual
          m.userData.kitFallback={geometry:m.geometry,material:m.material,scale:m.scale.clone(),visible:m.visible,matrixAutoUpdate:m.matrixAutoUpdate,raycast:m.raycast};
          m.geometry=geo;m.material=kitMaterial;m.scale.set(1,1,1);
          m.userData.towerGLB=path;
          if(cell.surface!=="lift"){
            m.updateMatrix();add(cell.level,geo,m.matrix);m.visible=false;
            m.matrixAutoUpdate=false;m.raycast=()=>{};
          }
        }
        // Sparse decorative wall modules: three distinct sectors per floor,
        // not one per platform/cell. Same static atlas batches as the floors.
        const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),quat=new THREE.Quaternion();
        const axis=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1);
        for(let level=0;level<tower.levels;level++){
          const random=mulberry32(seed ^ 0x71a11 ^ Math.imul(level+1,0x9e3779b1));
          const offset=Math.floor(random()*tower.sectors);
          for(let k=0;k<3;k++){
            const sector=(offset+Math.floor(k*tower.sectors/3))%tower.sectors;
            const path="wall/"+kitWall[Math.floor(random()*kitWall.length)]+".glb";
            const geo=kitTemplates.get(path);if(!geo)continue;
            position.set(0,cellBaseY({level}),0);quat.setFromAxisAngle(axis,sector*sectorWidth());
            matrix.compose(position,quat,one);add(level,geo,matrix);kitWallCount++;
          }
        }
        for(const [chunk,parts] of chunks){
          const geo=mergeKitParts(parts);
          geo.userData.towerGLB=true;
          const mesh=new THREE.Mesh(geo,kitMaterial);
          mesh.name="tower-glb-batch-"+chunk;mesh.userData.towerKitBatch=true;
          towerRoot.add(mesh);kitBatches.push(mesh);
        }
        kitApplied=true;
      }catch(error){
        undoTowerKit();
        kitFailures.apply=String(error.message||error);
        console.warn("Tower kit fallback:",error.message||error);
      }
    }

    // Three r128 exposes sRGBEncoding (lower-case s); newer Three uses colorSpace.
    function towerAtlasSRGB(texture) {
      if ("colorSpace" in texture && THREE.SRGBColorSpace !== undefined)
        return texture.colorSpace === THREE.SRGBColorSpace;
      return THREE.sRGBEncoding !== undefined && texture.encoding === THREE.sRGBEncoding;
    }
    function towerAtlasSampler(texture) {
      return texture.magFilter === THREE.LinearFilter &&
        texture.minFilter === THREE.LinearMipmapLinearFilter &&
        texture.wrapS === THREE.RepeatWrapping && texture.wrapT === THREE.RepeatWrapping;
    }
    function configureTowerAtlas(texture) {
      texture.flipY = false;
      if ("colorSpace" in texture && THREE.SRGBColorSpace !== undefined)
        texture.colorSpace = THREE.SRGBColorSpace;
      else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
      // Both Arena kit generators declare this same sampler.
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.needsUpdate = true;
    }

    function ensureTowerKit() {
      if(!towerKitPreview){kitSettled=true;return;}
      if(root.hidden||!tower)return;
      if(kitSettled){applyTowerKit();return;}
      if(kitPromise)return;
      if(!THREE.GLTFLoader||!CONFIG.towerMeshBase){kitSettled=true;return;}
      const epoch=kitEpoch, base=String(CONFIG.towerMeshBase).replace(/\/?$/,"/");
      const active=()=>epoch===kitEpoch;
      const loadAtlas=()=>new Promise(resolve=>{
        let done=false;
        const timer=setTimeout(()=>{done=true;resolve(null);},12000);
        try{
          new THREE.TextureLoader().load(base+"platforms/tower-platforms-atlas.webp",tex=>{
            if(done||!active()){tex.dispose();return;}
            done=true;clearTimeout(timer);resolve(tex);
          },undefined,()=>{if(!done){done=true;clearTimeout(timer);resolve(null);}});
        }catch(error){done=true;clearTimeout(timer);resolve(null);}
      });
      kitPromise=(async()=>{
        const atlas=await loadAtlas();
        if(!active()){atlas?.dispose();return;}
        if(!atlas){kitFailures.atlas="atlas unavailable";kitSettled=true;return;}
        // Configure once, before the shared atlas is passed into the loader.
        configureTowerAtlas(atlas);
        kitAtlas=atlas;
        // GLTFLoader calls this handler for the relative image URI in all 22
        // GLBs. One GPU texture and one HTTP atlas request, not 22 copies.
        const manager=new THREE.LoadingManager();
        manager.addHandler(/tower-platforms-atlas\.webp$/i,{load(_url,ok){ok(atlas);return atlas;}});
        const loader=new THREE.GLTFLoader(manager);
        const load=path=>new Promise(resolve=>{
          let done=false;
          const timer=setTimeout(()=>{done=true;if(active())kitFailures[path]="load timeout";resolve(null);},15000);
          const fail=error=>{if(!done){done=true;clearTimeout(timer);if(active())kitFailures[path]=String(error?.message||error?.target?.status||"load failed");resolve(null);}};
          try{
            loader.load(base+path,gltf=>{
              if(done||!active()){disposeKitSource(gltf.scene);return;}
              done=true;clearTimeout(timer);
              try{
                let mapped=0,shared=true,flipY=true,srgb=true,sampler=true,uv=true;
                gltf.scene.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
                  if(m?.map){
                    mapped++;
                    shared=shared&&m.map===atlas;
                    flipY=flipY&&m.map.flipY===false;
                    srgb=srgb&&towerAtlasSRGB(m.map);
                    sampler=sampler&&towerAtlasSampler(m.map);
                    const attr=o.geometry?.attributes?.uv;
                    uv=uv&&!!attr&&attr.itemSize===2&&attr.count===o.geometry.attributes.position.count&&Array.from(attr.array).every(Number.isFinite);
                  }
                }});
                kitSourceAudit.set(path,{mapped,shared,flipY,srgb,sampler,uv,valid:mapped>0&&shared&&flipY&&srgb&&sampler&&uv});
                resolve(flattenKit(gltf,path));
              }catch(error){kitFailures[path]=String(error.message||error);resolve(null);}
              finally{disposeKitSource(gltf.scene);}
            },undefined,fail);
          }catch(error){fail();}
        });
        // Small batches avoid flooding weak clients with parsing and network IO.
        for(let i=0;i<kitPaths.length;i+=6){
          if(!active())return;
          const slice=kitPaths.slice(i,i+6),loaded=await Promise.all(slice.map(load));
          if(!active()){loaded.forEach(g=>g?.dispose());return;}
          loaded.forEach((g,k)=>{if(g)kitTemplates.set(slice[k],g);});
        }
        if(!active())return;
        if(!kitTemplates.size){atlas.dispose();kitAtlas=null;kitSettled=true;return;}
        kitMaterial=new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.82,metalness:.18});
        kitSettled=true;applyTowerKit();
      })().catch(error=>{
        if(!active())return;
        releaseTowerKit();kitSettled=true;
        console.warn("Tower kit unavailable:",error.message||error);
      });
    }

    function replaceTowerRoot() {
      undoTowerKit();
      // A new seed can reference different textures. Drop prior GPU uploads,
      // retaining the bounded CPU asset cache for the next visible scene.
      evictTowerTextures();
      kitTemplates.forEach(g=>g.dispose());
      towerRoot.traverse((obj) => {
        if (obj.isMesh) safeDispose(obj);
      });
      scene.remove(towerRoot);
      towerRoot = new THREE.Group();
      scene.add(towerRoot);
      wallMesh = null;
      wallCapMeshes = [];
      platformMeshes = [];
      objectMeshes = [];
    }

    function cellBaseY(cell) {
      return cell.level * tower.stepY - ((tower.levels - 1) * tower.stepY);
    }

    function cellWorldY(cell) {
      if (cell.runtimeY !== undefined) return cell.runtimeY;
      return cellBaseY(cell);
    }

    function cellWorldPosition(cell, extraRadius = 0) {
      const angle = (cell.sector / tower.sectors) * Math.PI * 2;
      const r = radius + extraRadius;
      return new THREE.Vector3(Math.sin(angle) * r, cellWorldY(cell), Math.cos(angle) * r);
    }

    const stonePalettes = {
      platform: { seam: "#252b26", edge: "#565d4e", faces: ["#74796a", "#626759", "#848776"] },
      upper: { seam: "#332d24", edge: "#756652", faces: ["#9f9278", "#84755e", "#91836b"] },
      ice: { seam: "#d2f1fb", edge: "#a3dce9", faces: ["#6c9fb9", "#8fc4d4", "#a1cedd"] },
      lava: { seam: "#ff8c19", edge: "#9d3919", faces: ["#302524", "#47332c", "#56403a"] },
      hot: { seam: "#c76231", edge: "#894b30", faces: ["#493832", "#634b3d", "#523f38"] }
    };

    function iceFaces() {
      const all = assetPool("platformIcePool");
      const byNumber = (numbers) => all.filter((url) => {
        const m = /platformice(\d*)\.[a-z]+(?:[?#].*)?$/i.exec(String(url));
        return m && numbers.includes(m[1]);
      });
      const side = byNumber(["4", "6", "7", "8", "11", "12"]), top = byNumber(["", "1", "3", "9", "10"]);
      return { side: side.length ? side : all, top: top.length ? top : all };
    }

    function lavaFaces() {
      const all = assetPool("platformLavaPool");
      const byNumber = (numbers) => all.filter((url) => {
        const m = /paltformlava(\d*)\.[a-z]+(?:[?#].*)?$/i.exec(String(url));
        return m && numbers.includes(m[1]);
      });
      const side = byNumber(["1", "4", "5", "7"]), top = byNumber(["2", "3", "12"]);
      return { side: side.length ? side : all, top: top.length ? top : all };
    }

    function platformTop(surface) {
      return cachedTowerTexture("walkable-top:" + surface, () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 128;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        const palette = stonePalettes[surface];
        if (!palette) {
          // The moving lift keeps a manufactured deck.
          ctx.fillStyle = "#575a53";
          ctx.fillRect(0, 0, 128, 128);
          ctx.fillStyle = "#82857b";
          for (let y = 6; y < 128; y += 9) ctx.fillRect(4, y, 120, 2);
        } else {
          const random = mulberry32(0x56e341);
          const grid = Array.from({ length: 6 }, (_, row) =>
            Array.from({ length: 7 }, (_, column) => [
              (column - 1) * 26 + (row % 2) * 12 + (random() - 0.5) * 17,
              (row - 1) * 33 + (random() - 0.5) * 23
            ]));
          ctx.fillStyle = palette.seam;
          ctx.fillRect(0, 0, 128, 128);
          ctx.lineJoin = "round";
          for (let row = 0; row < grid.length - 1; row++) {
            for (let column = 0; column < grid[row].length - 1; column++) {
              const corners = [grid[row][column], grid[row][column + 1], grid[row + 1][column + 1], grid[row + 1][column]];
              ctx.beginPath();
              ctx.moveTo(...corners[0]);
              corners.slice(1).forEach(point => ctx.lineTo(...point));
              ctx.closePath();
              ctx.fillStyle = pick(palette.faces, random);
              ctx.fill();
              ctx.lineWidth = 4;
              ctx.strokeStyle = palette.edge;
              ctx.stroke();
              ctx.lineWidth = surface === "ice" ? 0.8 : 1.7;
              ctx.strokeStyle = palette.seam;
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(...corners[0]);
              ctx.lineTo((corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2);
              ctx.lineTo(...corners[3]);
              ctx.closePath();
              ctx.fillStyle = surface === "ice" ? "rgba(236,252,255,.24)" : "rgba(0,0,0,.14)";
              ctx.fill();
            }
          }
        }
        const texture = new THREE.CanvasTexture(canvas);
        if (THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
        else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
        texture.name = palette ? "tower-stone-" + surface : "tower-tread-lift";
        return texture;
      });
    }

    // Owner 14.12: lifts are GLB models (T37) with a real top and their own sides.
    // The old lift wrapped the whole isometric sprite around all six faces.
    const LIFT_MODELS = { ice: ["lift_ice_1", "lift_ice_2", "lift_ice_3"], lava: ["lift_lava_1", "lift_lava_2", "lift_lava_3"], plain: ["lift_wood_1"] };
    const liftModelCache = new Map();
    function liftHazardFor(cell) {
      // A tower has only a few lifts: alternate so ice, lava and plain all appear.
      const index = platformMeshes.filter((m) => m.userData.cell?.surface === "lift").length;
      const turn = (index + (seed >>> 0)) % 3;
      return turn === 0 ? "ice" : turn === 1 ? "lava" : null;
    }
    function liftModelName(cell) {
      const list = LIFT_MODELS[cell.liftHazard || "plain"];
      return list[(cell.level * 7 + cell.sector) % list.length];
    }
    function loadLiftModel(name) {
      if (liftModelCache.has(name)) return liftModelCache.get(name);
      const base = String(CONFIG.towerMeshBase || "").replace(/\/?$/, "/");
      const promise = !THREE.GLTFLoader || !CONFIG.towerMeshBase ? Promise.resolve(null)
        : new Promise((resolve) => new THREE.GLTFLoader().load(base + "lifts/" + name + ".glb", (g) => {collectLiftTextures(g.scene);resolve(g.scene);}, undefined, () => resolve(null)));
      liftModelCache.set(name, promise);
      return promise;
    }
    function attachLiftModel(mesh, cell, width, height) {
      const name = liftModelName(cell);
      mesh.userData.liftModel = name;
      loadLiftModel(name).then((scene) => {
        if (!scene || !mesh.parent || mesh.parent!==towerRoot) return; // no late attachment to a retired seed
        const model = scene.clone(true);
        // T37 pivot: centre of the deck bottom, deck 2.4 x 0.46 x 1.9 m.
        model.scale.set(width / 2.4, height / 0.46, 1);
        model.position.y = -height / 2;
        model.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
        const hidden = new THREE.MeshBasicMaterial({ visible: false });
        mesh.material = hidden; // the box stays the collider
        mesh.add(model);
        mesh.userData.liftModelLoaded = true;
      });
    }

    function makeSurface(cell) {
      const p = cellWorldPosition(cell, 0.85);
      let geometry;
      let texUrl = "";
      let color = 0x8eb0c9;
      let height = 0.46;
      let depth = 1.9;
      let width = platformWidth;
      let lavaTopUrl = null;

      if (cell.surface === "rock") {
        geometry = new THREE.DodecahedronGeometry(1.0, 0);
        texUrl = pick(assetPool("rockPool"), mulberry32(seed ^ cell.level ^ cell.sector));
        color = 0x7d8790;
        height = 1.1;
      } else {
        geometry = new THREE.BoxGeometry(width, height, depth);
        if (cell.surface === "lava" || cell.surface === "hot") {
          // Owner 13.12: the paltformlava set has wide strips for the sides (1,4,5,7) and
          // square slabs seen from above (2,3,12). Narrow tall ones are pillars, not faces.
          const lavaSet = lavaFaces();
          texUrl = pick(lavaSet.side, mulberry32(seed ^ 0x5511 ^ cell.level ^ cell.sector));
          lavaTopUrl = pick(lavaSet.top, mulberry32(seed ^ 0x5522 ^ cell.level ^ cell.sector));
          color = cell.surface === "lava" ? 0xd63b27 : 0xb54628;
        } else if (cell.surface === "ice") {
          // Owner 14.12: the cracked overlay hid the ice. Top = ice slabs, sides = icicles.
          const iceSet = iceFaces();
          texUrl = pick(iceSet.side, mulberry32(seed ^ 0x9922 ^ cell.level ^ cell.sector));
          lavaTopUrl = pick(iceSet.top, mulberry32(seed ^ 0x9933 ^ cell.level ^ cell.sector));
          color = 0x9ddcff;
        } else if (cell.surface === "lift") {
          texUrl = pick(assetPool("liftPool"), mulberry32(seed ^ 0x7744 ^ cell.sector));
          color = 0x9a8e75;
        } else if (cell.surface === "upper") {
          texUrl = pick(assetPool("upperPlatformPool"), mulberry32(seed ^ 0x3344 ^ cell.sector));
          color = 0xaaa078;
        } else {
          texUrl = pick(assetPool("platformPool"), mulberry32(seed ^ cell.level * 31 + cell.sector));
        }
      }

      const topTexture = cell.surface === "rock" ? null : lavaTopUrl
        ? assetTexture(lavaTopUrl, renderer, { removeWhite: false, repeat: true, repeatX: 1, repeatY: 1 })
        : platformTop(cell.surface);
      const cliffLedge = tower.mountain && topTexture && cell.surface !== "lift";
      const tex = cliffLedge ? topTexture : assetTexture(texUrl, renderer, {
        removeWhite: rasterUrl(texUrl),
        repeat: cell.surface === "platform" || cell.surface === "ice" || cell.surface === "lava",
        repeatX: 1,
        repeatY: 1
      });

      const transparentSurface =
        !cliffLedge && (cell.surface === "lift" || /\.png(?:[?#].*)?$/i.test(String(texUrl)));
      const sideMaterial=makeMaterial(tex,color,transparentSurface,transparentSurface?0.04:0);
      // BoxGeometry groups: +X,-X,+Y,-Y,+Z,-Z. Only +Y is the tread.
      const topMaterial = topTexture ? makeMaterial(topTexture, color) : null;
      const bottomMaterial=cell.surface==="rock"?null:makeMaterial(null,0x35434c);
      const mesh = new THREE.Mesh(geometry,topMaterial?
        [sideMaterial,sideMaterial,topMaterial,bottomMaterial,sideMaterial,sideMaterial]:sideMaterial);
      mesh.position.copy(p);
      mesh.rotation.y = (cell.sector / tower.sectors) * Math.PI * 2;
      mesh.userData.cell = cell;
      mesh.userData.baseX = p.x;
      mesh.userData.baseZ = p.z;

      if (cell.surface === "rock") {
        mesh.scale.set(1.0, 0.72, 1.15);
      }

      if (cell.surface === "lift") {
        cell.motion = cell.route ? (cell.sector % 2 ? "orbit" : "vertical") : ["vertical", "radial", "orbit", "retract"][cell.sector % 4];
        cell.motionSpeed = 0.55 + ((cell.level + cell.sector) % 3) * 0.15;
        cell.motionAmp = 0.8 + ((cell.level + cell.sector) % 2) * 0.7;
        cell.carryPlayer = cell.motion !== "retract";
        cell.liftHazard = liftHazardFor(cell);
        attachLiftModel(mesh, cell, width, height);
      }

      towerRoot.add(mesh);
      platformMeshes.push(mesh);
      (tower.meshByCell ||= new Map()).set(cell,mesh);
      return mesh;
    }

    function makeBoostCrateSideTexture(boostType) {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const color = boostType === "jet" ? "#59d8ee" : boostType === "shield" ? "#83e0a0" : "#ffbd69";
      ctx.fillStyle = "#152733";
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#263f4d";
      ctx.fillRect(10, 10, 236, 236);
      ctx.strokeStyle = "#607e8c";
      ctx.lineWidth = 7;
      ctx.strokeRect(13, 13, 230, 230);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.strokeRect(28, 30, 200, 196);
      ctx.fillStyle = "#0a1822";
      ctx.fillRect(38, 78, 180, 96);
      ctx.fillStyle = color;
      ctx.font = "bold 31px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(boostType.toUpperCase(), 128, 126);
      ctx.fillStyle = "#9db7c2";
      for (let i = 0; i < 5; i += 1) ctx.fillRect(48 + i * 40, 191, 22, 5);
      const texture = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
      else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
      return texture;
    }

    function makeBoostCrateLidTexture(boostType) {
      const canvas = document.createElement("canvas");
      canvas.width = 280;
      canvas.height = 200;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const color = boostType === "jet" ? "#6de7ff" : boostType === "shield" ? "#8be7a8" : "#ffd080";
      const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
      };
      ctx.fillStyle = "#132632";
      roundRect(8, 8, 264, 184, 16);
      ctx.fill();
      ctx.strokeStyle = "#839daa";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      roundRect(22, 20, 236, 160, 12);
      ctx.stroke();
      ctx.fillStyle = "#0b1a24";
      roundRect(64, 62, 152, 76, 12);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
      if (boostType === "jet") {
        // Twin nozzle/flame markings echo the requested JET crate lid.
        for (const x of [111, 169]) {
          ctx.fillStyle = "#a1c1cd";
          roundRect(x - 15, 28, 30, 42, 8);
          ctx.fill();
          ctx.strokeStyle = "#d4e5eb";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = "#0b1c26";
          roundRect(x - 9, 34, 18, 22, 4);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(x - 8, 71);
          ctx.lineTo(x, 94);
          ctx.lineTo(x + 8, 71);
          ctx.closePath();
          ctx.fill();
        }
      } else if (boostType === "shield") {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(140, 30);
        ctx.lineTo(170, 42);
        ctx.lineTo(165, 67);
        ctx.quadraticCurveTo(140, 91, 115, 67);
        ctx.lineTo(110, 42);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(116, 32);
        ctx.lineTo(164, 43);
        ctx.lineTo(116, 54);
        ctx.lineTo(164, 65);
        ctx.lineTo(116, 76);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.font = "bold 25px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(boostType.toUpperCase(), 140, 156);
      const texture = new THREE.CanvasTexture(canvas);
      if (THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
      else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
      return texture;
    }

    function makeSpaceExit(cell) {
      const sectorAngle = (cell.sector / tower.sectors) * Math.PI * 2;
      const url = helipadMarkerUrl();
      const tex = url ? assetTexture(url, renderer, { removeWhite: true }) : null;
      const material = tex
        ? new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            alphaTest: 0.04,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        : new THREE.MeshBasicMaterial({
            color: 0x8fe7ff,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide
          });
      const radial = radius + 0.85;
      const y = cellWorldY(cell);
      const pad = new THREE.Mesh(new THREE.CircleGeometry(1.55, 28), material);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(Math.sin(sectorAngle) * radial, y + 0.34, Math.cos(sectorAngle) * radial);
      // Owner 14.12: the upright marker card read as a door. The exit is the pad on the floor.
      for (const mesh of [pad]) {
        mesh.userData.cell = cell;
        mesh.userData.objectType = "landing";
        mesh.userData.assetUrl = url || "";
        mesh.userData.spaceExit = true;
        towerRoot.add(mesh);
        objectMeshes.push(mesh);
      }
      return pad;
    }

    function makeObject(cell) {
      if (!cell.object) return null;
      if (cell.object === "landing" && cell.level === tower.levels - 1) {
        return makeSpaceExit(cell);
      }

      const objectRandom = mulberry32(seed ^ 0x6f41 ^ (cell.level * 97) ^ cell.sector);
      let url = "";
      let w = 1.9;
      let h = 2.2;

      const isBoxObject =
        cell.object === "safebox" ||
        cell.object === "box" ||
        cell.object === "dangerbox";

      if (cell.object === "landing") {
        url = pick(assetPool("landingPool"), objectRandom);
        w = 2.2; h = 2.2;
      } else if (isBoxObject) {
        url = pick(
          cell.object === "dangerbox"
            ? assetPool("dangerBoxPool")
            : assetPool("safeBoxPool").concat(assetPool("boxPool")),
          objectRandom
        );
        w = 1.6; h = 1.4;
      } else if (cell.object === "fire") {
        url = pick(assetPool("firePool"), objectRandom);
        w = 1.45; h = 1.75;
      } else if (cell.object === "door") {
        url = pick(assetPool("doorPool"), objectRandom);
        w = 2.0; h = 3.0;
      } else if (cell.object === "walldoor") {
        url = pick(assetPool("wallDoorPool"), objectRandom);
        w = 2.35; h = 3.25;
      } else if (cell.object === "npc") {
        url = pick(assetPool("npcPool"), objectRandom);
        w = 2.0; h = 2.7;
      }

      if (!url && !cell.boostType) return null;
      const keyedDark = cell.object === "door" || cell.object === "walldoor";
      const tex = url
        ? assetTexture(url, renderer, { removeWhite: true, removeBlack: keyedDark })
        : cachedTowerTexture("crate-side:"+cell.boostType,()=>makeBoostCrateSideTexture(cell.boostType));
      if (!tex) return null;

      const sectorAngle = (cell.sector / tower.sectors) * Math.PI * 2;

      if (isBoxObject) {
        // Real 3D crate/container instead of a flat PNG card.
        const depth = 1.15;
        const radial = radius + depth * 0.5;
        const material = makeMaterial(tex, 0xffffff, true, 0.02);
        const lidTexture = cell.boostType ? cachedTowerTexture("crate-lid:"+cell.boostType,()=>makeBoostCrateLidTexture(cell.boostType)) : null;
        const lidMaterial = lidTexture
          ? new THREE.MeshStandardMaterial({
              map: lidTexture,
              roughness: 0.66,
              metalness: 0.28,
              side: THREE.DoubleSide
            })
          : material;
        // BoxGeometry material order: +X, -X, +Y (lid), -Y, +Z, -Z.
        const materials = [material, material, lidMaterial, material, material, material];
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, depth),
          materials
        );
        mesh.position.set(
          Math.sin(sectorAngle) * radial,
          cellWorldY(cell) + h * 0.5,
          Math.cos(sectorAngle) * radial
        );
        mesh.rotation.y = sectorAngle;
        mesh.userData.cell = cell;
        mesh.userData.objectType = cell.object;
        mesh.userData.assetUrl = url;
        mesh.userData.liftBound = cell.surface === "lift";
        towerRoot.add(mesh);
        objectMeshes.push(mesh);
        return mesh;
      }

      if (cell.object === "landing") {
        // Owner 14.12: an upright H card read as a door. The landing is a pad lying on the floor.
        const pad = new THREE.Mesh(new THREE.CircleGeometry(1.0, 28), new THREE.MeshBasicMaterial({
          map: tex, transparent: true, alphaTest: 0.04, depthWrite: false, side: THREE.DoubleSide
        }));
        const radial = radius + 0.85;
        // Lay the star along the platform: rotate with the sector so it follows the
        // tower's curve, slightly wider along the wall than outward.
        pad.rotation.set(-Math.PI / 2, sectorAngle, 0, "YXZ");
        pad.scale.set(1.12, 0.86, 1);
        pad.position.set(Math.sin(sectorAngle) * radial, cellWorldY(cell) + 0.34, Math.cos(sectorAngle) * radial);
        pad.userData.cell = cell;
        pad.userData.objectType = cell.object;
        pad.userData.assetUrl = url;
        pad.userData.liftBound = cell.surface === "lift";
        towerRoot.add(pad);
        objectMeshes.push(pad);
        return pad;
      }

      const extraRadius =
        cell.object === "fire" ? 0.10 :
        cell.object === "walldoor" ? 0.30 :
        0.85;

      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.06,
          depthWrite: false,
          roughness: 0.92,
          metalness: 0.04,
          side: THREE.DoubleSide
        })
      );

      // Face each card outward from the cylindrical wall. Fire is deliberately
      // almost flush with the tower skin instead of floating in front of it.
      mesh.position.set(
        Math.sin(sectorAngle) * (radius + extraRadius),
        cellWorldY(cell) + h * 0.45,
        Math.cos(sectorAngle) * (radius + extraRadius)
      );
      mesh.rotation.y = sectorAngle;
      mesh.userData.cell = cell;
      mesh.userData.objectType = cell.object;
      mesh.userData.assetUrl = url;
      mesh.userData.liftBound = cell.surface === "lift";
      towerRoot.add(mesh);
      objectMeshes.push(mesh);
      return mesh;
    }

    function shieldActive(player) {
      return !player.shieldDownUntil || performance.now() >= player.shieldDownUntil;
    }

    function breakShield(player) {
      const now = performance.now();
      player.shieldDownUntil = now + 30000;
      player.shieldBlinkUntil = now + 480;
    }

    // Each planet has a distinct, deterministic airborne hazard. Keep the
    // existing Twinsun gull pattern; other worlds change the silhouette,
    // movement cadence and collision response, not just the tint.
    function towerFauna(planet) {
      const count = 38;
      const profiles={
        first:{name:"Чайка",count,colors:[0xe6d7a8,0xf2f2f2,0x8fd0ff,0xffb0c8,0xb7f0a8,0xffd27a],speed:1,flap:1,bob:.22,frequency:1.4,span:1,body:1,pass:8000,knock:5.2,reach:.38},
        pearce:{name:"Планёр",count:26,colors:[0xf1c487,0xa1a7af,0xedd5b3],speed:.78,flap:.55,bob:.45,frequency:.8,span:1.38,body:1.1,pass:10000,knock:5.8,reach:.44},
        ioki:{name:"Крылатый жук",count:32,colors:[0x74be83,0xd5bf5d,0x2a946f],speed:1.2,flap:1.7,bob:.48,frequency:3.1,span:.72,body:.78,pass:8500,knock:4.7,reach:.30},
        fable:{name:"Пещерный нетопырь",count:30,colors:[0x7467a1,0xb295c1,0x493e68],speed:.92,flap:1.3,bob:.8,frequency:1.9,span:1.22,body:.85,pass:9500,knock:5.2,reach:.34},
        opus:{name:"Ледяной буревестник",count:24,colors:[0xb6e5f8,0xf4f8fc,0x7aabda],speed:1.1,flap:.8,bob:.65,frequency:1.15,span:1.28,body:1.06,pass:11000,knock:6.0,reach:.40}
      };
      return profiles[planet]||profiles.first;
    }
    function towerFaunaHeight(bird,t) {
      return bird.baseY+Math.sin(t*bird.fauna.frequency+bird.phase)*bird.fauna.bob;
    }
    function buildBirds() {
      birds = [];
      nextBirdPassAt=0;
      const rand = mulberry32(seed ^ 0xB17D5EED);
      const fauna=towerFauna(landingPlanet());
      const count=fauna.count,colors=fauna.colors;

      for (let i = 0; i < count; i++) {
        const group = new THREE.Group();
        const tint = colors[i % colors.length];
        const bodyMat = new THREE.MeshStandardMaterial({
          color: tint,
          roughness: 0.55,
          metalness: 0.08,
          emissive: 0x221c10
        });
        const beakMat = new THREE.MeshBasicMaterial({ color: 0xd7b35a });

        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 7, 5),
          bodyMat
        );
        body.scale.set(1.35*fauna.body, 0.48*fauna.body, 0.78*fauna.body);
        group.add(body);

        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.19, 7, 5),
          bodyMat
        );
        head.position.set(0, 0.08, -0.23);
        group.add(head);

        const beak = new THREE.Mesh(
          new THREE.ConeGeometry(0.07, 0.22, 5),
          beakMat
        );
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 0.05, -0.42);
        group.add(beak);

        const wingGeo = new THREE.BoxGeometry(0.95*fauna.span, 0.05, 0.28*fauna.body);
        const leftWing = new THREE.Mesh(wingGeo, bodyMat);
        const rightWing = new THREE.Mesh(wingGeo, bodyMat);
        leftWing.position.set(-0.34, 0.02, 0);
        rightWing.position.set(0.34, 0.02, 0);
        group.add(leftWing, rightWing);

        const centerAngle = rand() * Math.PI * 2;
        const playableLevels = Math.max(2, (tower && tower.levels) || 40);
        const level = 1 + Math.floor(rand() * (playableLevels - 1));
        const levelY = level * (tower ? tower.stepY : 4) - ((playableLevels - 1) * (tower ? tower.stepY : 4));
        const state = {
          group,
          leftWing,
          rightWing,
          fauna,
          angle: centerAngle,
          baseY: levelY + 1.15,
          radius: playerWallRadius,
          speed: (i === 0 ? 0.33 : 1) * (i % 3 === 0 ? -1 : 1) * (0.78 + rand() * 0.9)*fauna.speed,
          phase: rand() * Math.PI * 2,
          flap: (7.5 + rand() * 3.5)*fauna.flap,
          dir: i % 3 === 0 ? -1 : 1,
          homeY: levelY + 1.15,
          aimed: i === 0
        };

        group.userData.bird = true;
        if (i === 0) group.scale.setScalar(1.18);
        towerRoot.add(group);
        birds.push(state);
      }
    }

    let nextBirdPassAt = 0;

    function updateBirds(time,dt) {
      if (!birds.length) return;
      const t = time * 0.001;
      const now = performance.now();
      const activeCount=mode==="multi"?2:1;
      const alive=players.slice(0,activeCount).filter((p,i)=>!p.finished&&!doorTransit[i]);
      const blend=rate=>1-Math.pow(1-rate,dt*60);
      for (let i = 0; i < activeCount; i++) {
        const p = players[i];
        p.birdHitCooldown = Math.max(0, (p.birdHitCooldown || 0) - dt);
      }
      const passInterval=birds[0].fauna.pass;
      if (!nextBirdPassAt) nextBirdPassAt = now + passInterval;
      for(const bird of birds)if(bird.passing&&(!alive.includes(bird.passTarget)||now>=bird.passUntil)){
        bird.passing=false;bird.passTarget=null;nextBirdPassAt=now+passInterval;
      }
      const passer = birds.find((bird) => bird.passing);
      if (!passer && alive.length && now >= nextBirdPassAt) {
        const choice = birds.find((bird) => !bird.aimed && !bird.passing) || null;
        if (choice) {
          choice.passing = true;
          choice.passUntil = now + 3600;
          choice.passTarget = alive[Math.floor(now / passInterval) % alive.length];
        }
      }

      for (const bird of birds) {
        let a = bird.angle + t * bird.speed;
        if (bird.aimed && alive.length) {
          if (!bird.aimSwitchAt || now >= bird.aimSwitchAt) {
            bird.aimIndex = ((bird.aimIndex || 0) + 1) % alive.length;
            bird.aimSwitchAt = now + 6500;
          }
          const target = alive[(bird.aimIndex || 0) % alive.length];
          bird.baseY += ((target.y + 0.9) - bird.baseY) * blend(.035);
          a = bird.angle + t * bird.speed;
        } else if (bird.passing && bird.passTarget && !bird.passTarget.finished) {
          bird.baseY += ((bird.passTarget.y + 0.85) - bird.baseY) * blend(.18);
          if (now >= bird.passUntil) {
            bird.passing = false;
            nextBirdPassAt = now + passInterval;
          }
        } else {
          bird.baseY += ((bird.homeY || bird.baseY) - bird.baseY) * blend(.06);
        }
        const y = towerFaunaHeight(bird,t);
        const r = bird.radius;

        bird.group.position.set(
          Math.sin(a) * r,
          y,
          Math.cos(a) * r
        );
        bird.group.rotation.y = a + (bird.dir < 0 ? 0 : Math.PI);
        const flap = Math.sin(t * bird.flap + bird.phase) * 0.72;
        bird.leftWing.rotation.z = flap;
        bird.rightWing.rotation.z = -flap;

        for (let i = 0; i < activeCount; i++) {
          const p = players[i];
          if (p.finished || doorTransit[i] || p.birdHitCooldown > 0) continue;
          if (Math.abs(angleDelta(p.angle, a)) > bird.fauna.reach) continue;
          if (Math.abs((p.y + 0.45) - y) > 1.25) continue;

          p.birdHitCooldown = 0.7;
          if (shieldActive(p)) {
            breakShield(p);
            status.textContent = bird.fauna.name.toUpperCase()+" · ЩИТ · ВОССТАНОВЛЕНИЕ 30 С";
            continue;
          }

          // Drop far enough that the same platform cannot catch the player
          // on the next physics step. Tower Toppler knocks downward, it does
          // not send the player back to the roof.
          p.knockUntil = now + 520;
          p.grounded = false;
          p.liftRide = null;
          p.currentCell = null;

          if(p.fallStartY===null) p.fallStartY=p.y;
          p.y -= 0.9;
          p.vy = -bird.fauna.knock;
          p.angle += bird.dir * sectorWidth() * 0.28;
          status.textContent = bird.fauna.name.toUpperCase()+" · СБИТ ИГРОК " + (i + 1);
        }
      }
    }

    // Ring pig mobs on the descent route (tower-creatures.js + ring-mobs.js). Owner 16.12.2026:
    // «существа, которые у нас в суперфлексе и в ринге, могут использоваться и в тауэре тоже со своими
    // механиками». A hit throws the Crew off the platform edge; a stomp from above knocks the pig down.
    let creatures = [];
    let creatureTexture = null;
    let creatureScriptsTried = false;
    const creatureAssetUrl = (key, path) => CONFIG[key] || (THREE_URL ? THREE_URL.replace(/assets\/js\/three(?:\.min)?\.js.*$/, path) : "");
    function ensureCreatureScripts() {
      if (window.BCMRingMobs && window.BCMTowerCreatures) return true;
      if (creatureScriptsTried) return false;
      creatureScriptsTried = true;
      const towerJs = document.querySelector('script[src*="tower/assets/js/tower.js"]')?.src || "";
      const creaturesUrl = CONFIG.towerCreaturesUrl || towerJs.replace(/tower\.js(\?.*)?$/, "tower-creatures.js");
      loadScript(creatureAssetUrl("ringMobsUrl", "assets/js/ring-mobs.js"), () => !!window.BCMRingMobs)
        .then(() => loadScript(creaturesUrl, () => !!window.BCMTowerCreatures))
        .then(() => { if (tower) buildCreatures(); })
        .catch(() => {});
      return false;
    }
    function creatureArt() {
      if (creatureTexture) return creatureTexture;
      const url = creatureAssetUrl("ringMobsArt", "assets/ring-bosses/mobs.webp");
      if (!url || !THREE.TextureLoader) return null;
      creatureTexture = new THREE.TextureLoader().load(url, (tex) => {
        if ("colorSpace" in tex && THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
        else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
        tex.needsUpdate = true;
        for (const c of creatures) c.mesh.material.needsUpdate = true;
      });
      return creatureTexture;
    }
    function creatureFrame(cell) {
      const mesh = tower.meshByCell?.get(cell);
      const a0 = cell.sector * sectorWidth();
      const x = mesh ? mesh.position.x : Math.sin(a0) * (radius + 1.2);
      const z = mesh ? mesh.position.z : Math.cos(a0) * (radius + 1.2);
      return { angle: Math.atan2(x, z), r: Math.hypot(x, z) + 0.65, floor: (mesh ? mesh.position.y : cellWorldY(cell)) + 0.72,
        half: (cell.surface === "rock" ? rockPlatformWidth : platformWidth) / 2 };
    }
    function spawnCreatureMob(c) {
      const half = (c.cell.surface === "rock" ? rockPlatformWidth : platformWidth) / 2;
      c.mob = window.BCMRingMobs.create(c.kind, { offset: c.offset, dir: c.dir, limit: Math.max(0.35, half - 0.6), chargeLimit: Math.max(0.5, half - 0.35) });
      c.out = null;
    }
    function buildCreatures() {
      for (const c of creatures) { c.mesh.parent?.remove(c.mesh); c.hazards.forEach((h) => h.parent?.remove(h)); }
      creatures = [];
      if (!tower || !towerRoot || !ensureCreatureScripts()) return;
      const M = window.BCMRingMobs, T = window.BCMTowerCreatures;
      const planned = T.plan([...tower.cells.values()], { levels: tower.levels, seed, planet: landingPlanet() });
      const map = creatureArt();
      for (const spot of planned) {
        const cell = tower.cells.get(spot.level + ":" + spot.sector);
        if (!cell) continue;
        const kindIndex = M.KINDS.indexOf(spot.kind);
        const geometry = new THREE.PlaneGeometry(1, 1);
        if (M.artUV) {
          const uv = geometry.attributes.uv;
          for (let i = 0; i < uv.count; i++) { const [u, v] = M.artUV(kindIndex, uv.getX(i), uv.getY(i)); uv.setXY(i, u, v); }
        }
        const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, depthWrite: true }));
        mesh.name = "tower-creature-" + spot.kind;
        mesh.userData.creature = spot.kind;
        towerRoot.add(mesh);
        const c = { cell, kind: spot.kind, offset: spot.offset, dir: spot.dir, mesh, hazards: [], down: 0, mob: null, out: null };
        spawnCreatureMob(c);
        creatures.push(c);
      }
    }
    const creaturePuddleGeo = () => (creaturePuddleGeo.g ||= new THREE.CylinderGeometry(0.5, 0.5, 0.04, 10));
    const creatureShellGeo = () => (creatureShellGeo.g ||= new THREE.SphereGeometry(0.2, 8, 6));
    function drawCreatureHazards(c, f, out) {
      const list = out ? out.hazards || [] : [];
      while (c.hazards.length < list.length) {
        const puddle = list[c.hazards.length].kind === "puddle";
        const m = new THREE.Mesh(puddle ? creaturePuddleGeo() : creatureShellGeo(),
          new THREE.MeshBasicMaterial({ color: puddle ? 0x7cd640 : list[c.hazards.length].style === "crystal" ? 0xb57cff : 0x3d3a36, transparent: puddle, opacity: puddle ? 0.8 : 1 }));
        towerRoot.add(m);
        c.hazards.push(m);
      }
      c.hazards.forEach((m, i) => {
        const h = list[i];
        m.visible = !!h;
        if (!h) return;
        const mid = (h.x0 + h.x1) / 2, a = f.angle + mid / f.r;
        if (h.kind === "puddle") {
          m.scale.set(Math.max(0.3, (h.x1 - h.x0) / 2 / 0.5), 1, 0.7);
          m.position.set(Math.sin(a) * f.r, f.floor + 0.03, Math.cos(a) * f.r);
          m.rotation.y = a;
        } else {
          const x = h.x !== undefined ? h.x : mid, as = f.angle + x / f.r;
          m.position.set(Math.sin(as) * f.r, f.floor + (h.y0 + h.y1) / 2, Math.cos(as) * f.r);
        }
      });
    }
    function throwCrewOff(p, i, c, f, dir, now) {
      p.creatureHitCooldown = 0.8;
      const name = window.BCMTowerCreatures.label(c.kind).toUpperCase();
      if (shieldActive(p)) {
        breakShield(p);
        status.textContent = name + " · ЩИТ · ВОССТАНОВЛЕНИЕ 30 С";
        return;
      }
      // Over the edge, outward along the arc, with a little hop: the next physics steps cannot catch
      // this platform again (landingContact is off while knockUntil runs).
      p.knockUntil = now + 520;
      p.grounded = false;
      p.liftRide = null;
      p.currentCell = null;
      if (p.fallStartY === null) p.fallStartY = p.y;
      p.vy = 4.2;
      p.angle = f.angle + dir * (f.half + 0.7) / f.r;
      status.textContent = name + " · СБРОСИЛ ИГРОКА " + (i + 1);
    }
    function updateCreatures(dt) {
      if (!creatures.length || !tower) return;
      const now = performance.now();
      const active = mode === "multi" ? 2 : 1;
      for (let i = 0; i < active; i++) players[i].creatureHitCooldown = Math.max(0, (players[i].creatureHitCooldown || 0) - dt);
      for (const c of creatures) {
        const f = creatureFrame(c.cell);
        if (c.down > 0) {
          c.down -= dt;
          c.mesh.visible = false;
          drawCreatureHazards(c, f, null);
          if (c.down <= 0) {
            const near = [];
            for (let i = 0; i < active; i++) {
              const p = players[i];
              if (!p.finished && !doorTransit[i]) near.push({ offset: angleDelta(p.angle, f.angle) * f.r, y: p.y - f.floor });
            }
            // The spot is taken by a Crew: look again shortly instead of throwing them off from nowhere.
            if (window.BCMTowerCreatures.mayReturn(c.offset, near)) spawnCreatureMob(c);
            else c.down = 0.25;
          }
          continue;
        }
        let target = null;
        for (let i = 0; i < active; i++) {
          const p = players[i];
          if (p.finished || doorTransit[i]) continue;
          const off = angleDelta(p.angle, f.angle) * f.r, dy = p.y - f.floor;
          if (Math.abs(dy) < 3 && Math.abs(off) < 5 && (!target || Math.abs(off) < Math.abs(target.off))) target = { off, dy };
        }
        // Far from every Crew the pig rests: the update is the sim's only cost.
        if (!target && c.out) { c.mesh.visible = true; continue; }
        const out = c.mob.step(dt, target ? { targetOffset: target.off, targetY: target.dy, near: true } : {});
        c.out = out;
        const a = f.angle + out.offset / f.r;
        c.mesh.visible = true;
        c.mesh.position.set(Math.sin(a) * f.r, f.floor + out.y + out.height / 2, Math.cos(a) * f.r);
        c.mesh.rotation.y = a;
        c.mesh.scale.set(out.width * (out.facing < 0 ? -1 : 1), out.height, 1);
        c.mesh.material.opacity = out.flash > 0 && Math.floor(now / 60) % 2 ? 0.45 : 1;
        drawCreatureHazards(c, f, out);
        for (let i = 0; i < active; i++) {
          const p = players[i];
          if (p.finished || doorTransit[i] || p.creatureHitCooldown > 0) continue;
          const off = angleDelta(p.angle, f.angle) * f.r;
          const hit = window.BCMTowerCreatures.contact(out, { offset: off, y: p.y - f.floor, vy: p.vy });
          if (!hit) continue;
          if (hit.type === "stomp") {
            p.creatureHitCooldown = 0.35;
            p.vy = 9.5;
            p.grounded = false;
            if (c.mob.hit(off)) {
              c.down = 7;
              status.textContent = window.BCMTowerCreatures.label(c.kind).toUpperCase() + " СБИТ · ИГРОК " + (i + 1);
            }
          } else throwCrewOff(p, i, c, f, hit.dir, now);
        }
      }
    }

    // Owner 16.12.2026: «как сделать тауры разными? Да оболочку поменять и башни, вокруг которой крутится
    // камера … не обязательно это кирпичная кладка … мы иногда приземляемся сверху на гору и по ней спускаемся».
    // Each planet wears its own shell; the textures are cut from art/tower-ring-kits (textures-a/-c).
    const TOWER_SHELLS = {
      first: { kind: "brick" },
      pearce: { kind: "mountain", texture: "rockBeige", shadow: 0x5a4a38, ridge: 0xfff1d8 },
      ioki: { kind: "mountain", texture: "rockDark", shadow: 0x3a4a36, ridge: 0xd8ecc8 },
      fable: { kind: "mountain", texture: "rockDark", shadow: 0x3a3450, ridge: 0xd8ccf0 },
      opus: { kind: "mountain", texture: "ice", shadow: 0x6a7e98, ridge: 0xffffff },
      akenat: { kind: "wall", texture: "metal" }
    };
    function towerShell(planet) {
      return TOWER_SHELLS[planet] || TOWER_SHELLS.first;
    }
    function towerShellUrl(shell) {
      const urls = CONFIG.towerShellTextures || {};
      return shell && shell.texture ? String(urls[shell.texture] || "") : "";
    }

    function makeMountainCliff(planet, height) {
      const shell = towerShell(planet);
      const shellUrl = towerShellUrl(shell);
      // Keep rock inside the original wall radius so it cannot cover ledges.
      const foothillDepth = 38;
      const cliffHeight = height + foothillDepth;
      const geometry = new THREE.CylinderGeometry(radius, radius, cliffHeight, 24, 20);
      const vertices = geometry.attributes.position;
      const colors = new Float32Array(vertices.count * 3);
      const snowy = planet === "opus";
      // A real rock/ice tile is tinted lightly; the procedural strata keep the old darker tones.
      const shadow = new THREE.Color(shellUrl ? shell.shadow : (snowy ? 0x404f62 : 0x1d2824));
      const ridge = new THREE.Color(shellUrl ? shell.ridge : (snowy ? 0xe1ecf4 : 0x626552));
      const color = new THREE.Color();
      for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i), z = vertices.getZ(i);
        const groundOffset = vertices.getY(i) + cliffHeight * 0.5 - foothillDepth;
        const altitude = clamp(groundOffset / height, 0, 1);
        const foothill = clamp((-groundOffset - 5) / (foothillDepth - 5), 0, 1);
        const angle = Math.atan2(x, z);
        const ledge = 0.5 + 0.5 * Math.sin(angle * 5 + altitude * 24);
        const seam = 0.5 + 0.5 * Math.cos(angle * 9 - altitude * 43);
        const inset = altitude * 0.12 + ledge * 0.17 + seam * 0.12;
        const breadth = 1 - inset + foothill * (1.6 + 0.6 * ledge);
        vertices.setX(i, x * breadth);
        vertices.setZ(i, z * breadth);
        const tone = snowy ? clamp(altitude * 0.38 + ledge * 0.52 + seam * 0.19, 0, 1) : ledge * 0.55 + seam * 0.3;
        color.copy(shadow).lerp(ridge, tone).toArray(colors, i * 3);
      }
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      const map = shellUrl ? assetTexture(shellUrl, renderer, {
        repeat: true, mirror: true, repeatX: 6, repeatY: Math.max(5, cliffHeight / 9)
      }) : cachedTowerTexture("cliff-strata", () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 128;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        const pixels = ctx.createImageData(128, 128);
        const random = mulberry32(0x517a7a);
        for (let y = 0; y < 128; y++) {
          for (let x = 0; x < 128; x++) {
            const bend = Math.sin(x * Math.PI / 32) + Math.sin(x * Math.PI / 16) * 0.45;
            const band = Math.sin(y * Math.PI / 8 + bend);
            const shade = 222 + band * 17 - Math.max(0, band - 0.74) * 150 - random() * 28;
            const pixel = (y * 128 + x) * 4;
            pixels.data[pixel] = pixels.data[pixel + 1] = pixels.data[pixel + 2] = shade;
            pixels.data[pixel + 3] = 255;
          }
        }
        ctx.putImageData(pixels, 0, 0);
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(5, 24);
        return texture;
      });
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        map, vertexColors: true, flatShading: true, roughness: 1
      }));
      mesh.position.y = -foothillDepth / 2;
      mesh.name = "tower-cliff-" + planet;
      mesh.userData.shellUrl = shellUrl;
      return mesh;
    }

    function buildTower(nextSeed) {
      seed = nextSeed >>> 0;
      tower = generateTower(seed);
      tower.sceneryPlanet = landingPlanet();
      const shell = towerShell(tower.sceneryPlanet);
      const mountain = shell.kind === "mountain";
      tower.shell = shell.texture || shell.kind;
      tower.mountain = mountain;
      liftClock = 0;
      // Keep the exact geometry seed in the session so a future city exit can
      // rebuild this same tower rather than silently creating a new route.
      if (window.BCMMiniSimSession) {
        window.BCMMiniSimSession.locationSeeds = window.BCMMiniSimSession.locationSeeds || {};
        window.BCMMiniSimSession.locationSeeds.tower = seed;
      }
      if (window.BCMWorldMission) {
        window.BCMWorldMission.towerSeed = seed;
        if (window.BCMWorldMission.originShipSnapshot &&
            window.BCMWorldMission.originShipSnapshot.sessionSeed === window.BCMWorldMission.sessionSeed) {
          window.BCMWorldMission.originShipSnapshot.towerSeed = seed;
        }
      }
      replaceTowerRoot();

      const shellWallUrl = shell.kind === "wall" ? towerShellUrl(shell) : "";
      const wallUrl = mountain ? "" : shellWallUrl || pick(assetPool("towerWallJpgPool"), mulberry32(seed ^ 0x7891));
      const wallTex = assetTexture(wallUrl, renderer, {
        repeat: true,
        mirror: !!shellWallUrl,
        repeatX: 6,
        repeatY: Math.max(5, towerHeight() / 10)
      });

      wallMesh = mountain ? makeMountainCliff(tower.sceneryPlanet, towerHeight()) : new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, towerHeight(), 48, 1, true),
        new THREE.MeshStandardMaterial({
          map: wallTex || null,
          color: wallTex ? 0xffffff : 0x29445c,
          roughness: 0.92,
          metalness: 0.08,
          side: THREE.DoubleSide
        })
      );
      if (!mountain) wallMesh.userData.shellUrl = shellWallUrl;
      // Levels run from roughly Y=0 down to -180. Center the shell over the
      // complete playable shaft instead of leaving its lower half outside it.
      const towerBottomY = -((tower.levels - 1) * tower.stepY);
      const towerTopY = 6;
      wallMesh.position.y = (towerBottomY + towerTopY) * 0.5 + (mountain ? wallMesh.position.y : 0);
      towerRoot.add(wallMesh);

      // H1 is the original Tower top/bottom cylinder texture. Keep its
      // existing door/landing use, but also use the same artwork to close the
      // actual top and bottom of the cylindrical shaft.
      const h1Url = assetPool("landingPool").find((url) => /(?:^|\/)H1\.png(?:[?#].*)?$/i.test(String(url || "")))
        || assetPool("landingPool").find((url) => /(?:^|\/)H1/i.test(String(url || "")))
        || "";
      if (h1Url && !mountain) {
        const h1Tex = assetTexture(h1Url, renderer, { removeWhite: true });
        if (h1Tex) {
          const capMaterial = new THREE.MeshStandardMaterial({
            map: h1Tex,
            transparent: h1Tex.format === THREE.RGBAFormat,
            alphaTest: 0.02,
            roughness: 0.92,
            metalness: 0.05,
            side: THREE.DoubleSide
          });

          const topCap = new THREE.Mesh(
            new THREE.CircleGeometry(radius, 48),
            capMaterial
          );
          topCap.rotation.x = -Math.PI / 2;
          // Lift the H1 cap just above the open cylinder rim so it is not z-fighting/recessed.
          topCap.position.y = towerTopY + 0.2;
          topCap.userData.towerCap = "top";
          towerRoot.add(topCap);
          wallCapMeshes.push(topCap);

          const bottomCap = new THREE.Mesh(
            new THREE.CircleGeometry(radius, 48),
            capMaterial.clone()
          );
          bottomCap.rotation.x = Math.PI / 2;
          bottomCap.position.y = towerBottomY;
          bottomCap.userData.towerCap = "bottom";
          towerRoot.add(bottomCap);
          wallCapMeshes.push(bottomCap);
        }
      }

      for (const cell of tower.cells.values()) {
        makeSurface(cell);
        makeObject(cell);
      }
      // One instanced draw call marks the alternate route independently of
      // the GLB platform atlas. No per-floor texture or material allocation.
      if(tower.servicePath.length){
        const marker=new THREE.InstancedMesh(new THREE.BoxGeometry(2.45,.055,.12),
          new THREE.MeshBasicMaterial({color:0x42d6c2}),tower.servicePath.length);
        marker.name="tower-service-route-treads";
        const dummy=new THREE.Object3D();
        tower.servicePath.forEach(({level,sector},i)=>{
          const angle=sector*sectorWidth(),r=radius+1.73;
          dummy.position.set(Math.sin(angle)*r,cellBaseY({level})+.265,Math.cos(angle)*r);
          dummy.rotation.y=angle;dummy.updateMatrix();marker.setMatrixAt(i,dummy.matrix);
        });
        marker.instanceMatrix.needsUpdate=true;marker.frustumCulled=false;towerRoot.add(marker);
      }
      updateLiftMotion(liftClock);
      ensureTowerKit();

      buildBirds();
      buildCreatures();

      playerTextures = [null, null];
      syncCrewSelectionFromMiniSim();

      // The embedded mini-sim supplies the two selected Crew before Tower starts.
      // Direct Tower pages retain a small visual fallback.
      const fallbackCrewImage = inlineConfig.crewImage
        ? String(inlineConfig.crewImage)
        : "";

      let fallbackPlayerTexture = null;
      if (fallbackCrewImage) {
        fallbackPlayerTexture = assetTexture(fallbackCrewImage, renderer, {});
      } else {
        fallbackPlayerTexture = cachedTowerTexture("fallback-pilot",()=>{
        const canvas2d = document.createElement("canvas");
        canvas2d.width = 128;
        canvas2d.height = 128;
        const ctx = canvas2d.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, 128, 128);
          ctx.fillStyle = "#202833";
          ctx.beginPath();
          ctx.arc(64, 32, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#73d6ff";
          ctx.fillRect(42, 51, 44, 42);
          ctx.fillStyle = "#202833";
          ctx.fillRect(44, 91, 14, 25);
          ctx.fillRect(70, 91, 14, 25);
          ctx.fillStyle = "#ffe6c7";
          ctx.beginPath();
          ctx.arc(58, 28, 3, 0, Math.PI * 2);
          ctx.arc(70, 28, 3, 0, Math.PI * 2);
          ctx.fill();
          fallbackPlayerTexture = new THREE.CanvasTexture(canvas2d);
          if ("colorSpace" in fallbackPlayerTexture && THREE.SRGBColorSpace !== undefined) {
            fallbackPlayerTexture.colorSpace = THREE.SRGBColorSpace;
          } else if (THREE.sRGBEncoding !== undefined) {
            fallbackPlayerTexture.encoding = THREE.sRGBEncoding;
          }
          fallbackPlayerTexture.needsUpdate = true;
        }
        return fallbackPlayerTexture;
        });
      }

      for (let i = 0; i < 2; i++) {
        const selectedCrew = crewById(crewSlots[i].crewId);
        const traitSpecies = Array.isArray(selectedCrew?.traits)
          ? selectedCrew.traits.find((item) => /^(species|race)$/i.test(String(item?.trait || item?.trait_type || "")))?.value
          : "";
        const species = String(selectedCrew?.species || selectedCrew?.spec || traitSpecies || "");
        const sex = String(selectedCrew?.sex || "");
        playerCrewProfiles[i] = window.BCMCrewCore ? window.BCMCrewCore.readCrewProfile({ species, sex }) : null;
        const imageUrl = selectedCrew?.image || "";
        // crew-core picks the official alpha PNG first and falls back to the card.
        playerTextures[i] = imageUrl
          ? assetTexture(imageUrl, renderer, { cutout: true })
          : fallbackPlayerTexture;
      }

      while (playerMarkers.length) {
        const oldMarker = playerMarkers.pop();
        scene.remove(oldMarker);
        safeDispose(oldMarker);
      }
      while (playerHalos.length) {
        const oldHalo = playerHalos.pop();
        scene.remove(oldHalo);
        safeDispose(oldHalo);
      }
      while (playerLegSprites.length) {
        const oldLegs = playerLegSprites.pop();
        for (const oldLeg of oldLegs || []) {
          scene.remove(oldLeg);
          safeDispose(oldLeg);
        }
      }
      while (playerSprites.length) {
        const old = playerSprites.pop();
        if (old) {
          scene.remove(old);
          safeDispose(old);
        }
      }
      while (playerJetEffects.length) {
        const oldJet = playerJetEffects.pop();
        if (oldJet) {
          scene.remove(oldJet);
          safeDispose(oldJet);
        }
      }

      for (let i = 0; i < 2; i++) {
        const haloTexture = cachedTowerTexture("halo:"+i,()=>makePlayerHaloTexture(i === 0 ? 0x74d7ff : 0xffbf6d));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: haloTexture,
          transparent: true,
          opacity: 0.98,
          depthWrite: false,
          depthTest: true,
          sizeAttenuation: true
        }));
        halo.center.set(0.5, 0.5);
        const shieldAt = crewShieldSize(playerCrewProfiles[i]);
        halo.scale.set(shieldAt.w, shieldAt.h, 1);
        halo.renderOrder = 2;
        halo.visible = !!playerTextures[i];
        scene.add(halo);
        playerHalos.push(halo);

        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(0.48, 10, 8),
          new THREE.MeshStandardMaterial({
            color: i === 0 ? 0x74d7ff : 0xffbf6d,
            emissive: i === 0 ? 0x103a55 : 0x50310d,
            roughness: 0.7,
            metalness: 0.18
          })
        );
        marker.visible = !playerTextures[i];
        scene.add(marker);
        playerMarkers.push(marker);
        if (playerTextures[i]) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
            map: playerTextures[i],
            transparent: true,
            depthWrite: false,
            sizeAttenuation: true
          }));
          sprite.visible = !playerTextures[i].userData?.bcmCutoutPending;
          sprite.scale.set(1.45, 2.05, 1);
          sprite.renderOrder = 3;
          scene.add(sprite);
          playerSprites.push(sprite);
          // Two shins hang from the knee; crew-core cuts them from the Crew
          // and steps them with the walking rig (BUG-003). Hidden until ready.
          const legs = [0, 1].map(() => {
            const shin = new THREE.Sprite(new THREE.SpriteMaterial({
              transparent: true,
              depthWrite: false,
              sizeAttenuation: true
            }));
            shin.visible = false;
            shin.center.set(0.5, 1);
            shin.renderOrder = 4;
            scene.add(shin);
            return shin;
          });
          playerLegSprites.push(legs);
        } else {
          playerSprites.push(null);
          playerLegSprites.push(null);
        }

        const jetTexture = cachedTowerTexture("jet:"+i,()=>makeJetFlameTexture(i === 0 ? "#6de7ff" : "#ffd080"));
        const jetFx = new THREE.Sprite(new THREE.SpriteMaterial({
          map: jetTexture,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: true,
          sizeAttenuation: true
        }));
        jetFx.center.set(0.5, 0.5);
        jetFx.scale.set(0.58, 0.86, 1);
        jetFx.renderOrder = 5;
        jetFx.visible = false;
        scene.add(jetFx);
        playerJetEffects.push(jetFx);
      }

      for (let i = 0; i < 2; i++) {
        players[i].firstLanding = null;
        resetPlayer(i, i === 0 ? -0.075 : 0.075);
        doorTransit[i] = null;
        if (doorTransitLayers[i]) doorTransitLayers[i].hidden = true;
      }
      updateCrewMatrix();
      exposeCrewMatrix();
      status.textContent = "TOWER v" + TOWER_VERSION + " READY";
      restartButton.hidden = true;
    }

    function towerHeight() {
      return tower ? ((tower.levels - 1) * tower.stepY + 12) : 196;
    }

    function resetPlayer(index, angleOffset) {
      const p = players[index];
      const startLevel = ascentMode ? 0 : tower.levels - 1;
      const topSector = ascentMode ? tower.path[tower.path.length - 1] : tower.path[0];
      const cell = tower.cells.get(startLevel + ":" + topSector);
      const startY = cell ? cellWorldY(cell) + 0.72 : 0;
      p.y = startY;
      p.vy = 0;
      p.parkour = window.BCMCrewCore?.motion?.state ? window.BCMCrewCore.motion.state() : null;
      if (p.parkour) p.parkour.horizontalVelocity = 0;
      p.lastInput = null;
      p.angle = topSector * sectorWidth() + angleOffset;
      p.radial = playerWallRadius;

      p.grounded = true;
      p.currentCell = cell || null;
      p.liftRide = null;
      p.hazard = 0;
      p.finished = false;
      p.doorCooldown = 0;

      p.fallStartY = null;
      p.maxFallSpeed = 0;
      p.birdHitCooldown = 0;
      p.knockUntil = 0;
      p.lavaGrace = 0;
      p.jetCharges = 0;
      p.springCharges = 0;
      p.jetFxUntil = 0;
      p.jetFxPower = 1;
      p.visualFacing = 1;
      p.visualAngle = p.angle;
    }

    function surfaceCandidates(player, previousY = player.y, previousPose = null) {
      const approximate = Math.round(
        (player.y + ((tower.levels - 1) * tower.stepY)) / tower.stepY
      );
      const candidates = [];

      const previousLevel = Math.round((previousY + ((tower.levels - 1) * tower.stepY)) / tower.stepY);
      for (let level = Math.min(approximate,previousLevel) - 2; level <= Math.max(approximate,previousLevel) + 2; level++) {
        if (level < 0 || level >= tower.levels) continue;

        const centerSector = wrapSector(
          Math.round(player.angle / sectorWidth()),
          tower.sectors
        );

        for (let d = -2; d <= 2; d++) {
          const sector = wrapSector(centerSector + d, tower.sectors);
          const cell = tower.cells.get(level + ":" + sector);
          if (!cell) continue;

          const mesh = tower.meshByCell?.get(cell) || platformMeshes.find(m => m.userData.cell === cell);
          const meshX = mesh ? mesh.position.x : Math.sin(sector * sectorWidth()) * (radius + 1.2);
          const meshZ = mesh ? mesh.position.z : Math.cos(sector * sectorWidth()) * (radius + 1.2);
          const surfaceAngle = Math.atan2(meshX, meshZ);
          const surfaceRadius = Math.hypot(meshX, meshZ);

          // A retracting platform is not a floor once it has gone through the
          // cylinder wall. It may visually enter the tower, but the player
          // cannot follow it through the solid shell.
          if (
            cell.surface === "lift" &&
            cell.motion === "retract" &&
            surfaceRadius + 0.65 < playerWallRadius - 0.08
          ) {
            continue;
          }

          const da = Math.abs(angleDelta(player.angle, surfaceAngle));
          const platformHalfWidth = (cell.surface === "rock" ? rockPlatformWidth : platformWidth) / 2;
          const angularReach = Math.atan2(platformHalfWidth + footContactReach, Math.max(1, surfaceRadius));
          const priorX=mesh?.userData.liftPreviousX??meshX,priorZ=mesh?.userData.liftPreviousZ??meshZ;
          const priorAngle=Math.atan2(priorX,priorZ),priorRadial=Math.hypot(priorX,priorZ)+.65;
          const targetRadial = surfaceRadius + 0.65;
          const travelAngle=previousPose?Math.abs(angleDelta(player.angle,previousPose.angle))+Math.abs(angleDelta(surfaceAngle,priorAngle)):0;
          const travelRadial=previousPose?Math.abs(player.radial-previousPose.radial)+Math.abs(targetRadial-priorRadial):0;
          if(da>angularReach+travelAngle||Math.abs(player.radial-targetRadial)>.88+travelRadial)continue;

          const y = mesh ? mesh.position.y : cellWorldY(cell);
          const priorY = mesh?.userData.liftPreviousY ?? y;
          const dy = player.y - (y + 0.72);
          candidates.push({
            cell,
            y,
            priorY,
            dy,
            da,
            angle: surfaceAngle,
            radial: targetRadial,
            priorAngle,priorRadial,angularReach
          });
        }
      }

      candidates.sort((a, b) => Math.abs(a.dy) - Math.abs(b.dy));
      return candidates;
    }

    function landingContact(candidates, previousY, currentY, grounded, currentCell, sweep) {
      // Evaluate the relative horizontal footprint at the actual crossing,
      // not at the final rendered position of a moving lift or fast pilot.
      const footprint=(c,t)=>{
        if(!sweep||!Number.isFinite(c.angularReach))return true;
        const angle=sweep.from.angle+angleDelta(sweep.to.angle,sweep.from.angle)*t;
        const surface=(c.priorAngle??c.angle)+angleDelta(c.angle,c.priorAngle??c.angle)*t;
        const radial=sweep.from.radial+(sweep.to.radial-sweep.from.radial)*t;
        const support=(c.priorRadial??c.radial)+(c.radial-(c.priorRadial??c.radial))*t;
        return Math.abs(angleDelta(angle,surface))<=c.angularReach&&Math.abs(radial-support)<=.88;
      };
      // Stay attached to a surface only while the horizontal footprint is valid.
      if(grounded){
        const support=candidates.find(c=>c.cell===currentCell && Math.abs(currentY-(c.y+.72))<=.35&&footprint(c,1));
        if(support)return support;
      }
      // Resolve the first contact from above. Never pull a descending character
      // upward through the underside of a higher platform.
      let hit=null, first=Infinity;
      for(const c of candidates){
        if(grounded&&c.cell===currentCell)continue;
        const before=previousY-((c.priorY ?? c.y)+.72);
        const after=currentY-(c.y+.72);
        // Relative motion matters: a rising lift can catch a descending or
        // slower ascending pilot, while a retreating floor cannot pull one down.
        if(before<-.035 || after>.035 || after>before+1e-7)continue;
        const closing=before-after;
        const t=closing>1e-7?Math.max(0,Math.min(1,before/closing)):1;
        if(!footprint(c,t))continue;
        if(t<first-1e-7 || (Math.abs(t-first)<=1e-7&&(!hit||c.y>hit.y))){
          first=t;hit=c;
        }
      }
      return hit;
    }
    function findLanding(player, previousY = player.y, previousPose = null) {
      if (player.knockUntil && performance.now() < player.knockUntil) return null;
      const sweep=previousPose?{from:previousPose,to:player}:null;
      return landingContact(surfaceCandidates(player,previousY,previousPose),previousY,player.y,player.grounded,player.currentCell,sweep);
    }

    // Owner 12.12.2026: an accepted second jump brakes the fall and
    // starts a NEW five-floor budget at that exact world height. Neither
    // holding the button nor an attempted third jump refreshes it.
    function beginFallBudget(player) {
      player.fallStartY=player.y;
      player.maxFallSpeed=0;
    }
    function fallBudgetExceeded(player,footY,stepY) {
      return Number.isFinite(player.fallStartY)&&player.fallStartY-footY>=fallResetLevels*stepY;
    }

    function triggerDoubleJump(player, powered = false) {
      beginFallBudget(player);
      if (powered) player.jetCharges = Math.max(0, Number(player.jetCharges || 0) - 1);
      const base = ascentMode ? ascentDoubleJumpVelocity : doubleJumpVelocity;
      player.vy = base * (powered ? 1.42 : 1);
      player.jetFxUntil = performance.now() + (powered ? 650 : 390);
      player.jetFxPower = powered ? 1.32 : 1;
    }

    function doJump(index, sharedFirstJump = false) {
      const p = players[index];
      if (p.finished || doorTransit[index]) return false;
      const motionState = p.parkour;

      if (p.grounded || sharedFirstJump) {
        const springBoosted = Number(p.springCharges || 0) > 0;
        if (springBoosted) p.springCharges -= 1;
        const launch = ascentMode ? ascentJumpVelocity : jumpVelocity;
        p.vy = launch * (springBoosted ? 1.27 : 1);
        if (springBoosted) status.textContent = "SPRING BOOST · УСИЛЕННЫЙ ПРЫЖОК";
        p.grounded = false;

        beginFallBudget(p);
        return true;
      }

      // Crew Core owns the air-jump count and transition. Tower supplies only
      // its powered launch impulse and visual effect.
      // Owner 14.12: a jet barrel adds extra flame jumps in the air on top of the
      // normal double jump (jump, double jump, then one flame jump per charge).
      const jetJumps = Math.max(0, Math.floor(Number(p.jetCharges || 0)));
      const nextJump = window.BCMCrewCore?.motion?.airJump
        ? window.BCMCrewCore.motion.airJump(motionState,
          Math.max(2, Number(motionState?.airJumpsUsed) || 0) + (jetJumps > 0 ? 1 : 0))
        : 0;
      if (nextJump) {
        triggerDoubleJump(p, nextJump > 2);

        return true;
      }
      return false;
    }

    function resetAfterHazard(index, message) {
      resetPlayer(index, index === 0 ? -0.075 : 0.075);
      status.textContent = message;
    }

    function collectObject(cell, objectMesh, player, index) {
      if (!cell || cell.collected) return false;
      cell.collected = true;
      if (objectMesh) objectMesh.visible = false;

      if(player)player.collected=(Number(player.collected)||0)+1;
      if (player && cell.boostType) {
        if (cell.boostType === "jet") {
          player.jetCharges = Math.min(2, Number(player.jetCharges || 0) + 2);
          status.textContent = "JET · +2 ПРЫЖКА С ОГНЁМ В ВОЗДУХЕ" + (index === 1 ? " · P2" : " · P1");
        } else if (cell.boostType === "shield") {
          player.shieldDownUntil = 0;
          player.shieldBlinkUntil = performance.now() + 1800;
          status.textContent = "SHIELD BOOST · ЗАЩИТА ВОССТАНОВЛЕНА" + (index === 1 ? " · P2" : " · P1");
        } else if (cell.boostType === "spring") {
          player.springCharges = Math.min(2, Number(player.springCharges || 0) + 1);
          status.textContent = "SPRING BOOST · СЛЕДУЮЩИЙ ПРЫЖОК УСИЛЕН" + (index === 1 ? " · P2" : " · P1");
        }
      }
      return true;
    }

    function findObjectMesh(cell) {
      return objectMeshes.find(m => m.userData.cell === cell && m.visible !== false) || null;
    }

    function interact(index) {
      const p = players[index];
      if (!p.grounded || !p.currentCell || p.doorCooldown > 0) return;
      const cell = p.currentCell;

      if (cell.object === "door" && cell.doorPair) {
        if (doorTransit[index]) return;
        const destination = cell.doorPair;
        const doorMesh = findObjectMesh(cell);
        const layer = doorTransitLayers[index];
        const imageUrl = doorMesh?.userData?.assetUrl || "";

        clearControls(index);
        doorTransit[index] = {
          destination,
          until: performance.now() + 1500
        };
        p.doorCooldown = 1.65;
        p.grounded = false;
        p.liftRide = null;
        p.currentCell = null;
        p.vy = 0;

        if (layer) {
          const card = layer.querySelector(".bcm-tower-door-transition-card");
          if (card) card.style.backgroundImage = imageUrl ? 'url("' + imageUrl.replace(/"/g, "\"") + '")' : "none";
          layer.hidden = false;
        }
        status.textContent = "ДВЕРЬ: ПРОХОД СКВОЗЬ ВЫШКУ · 1.5 s";
        return;
      }

      if (cell.object === "safebox" || cell.object === "box") {
        const collectedNow = collectObject(cell, findObjectMesh(cell), p, index);
        if (collectedNow) {
          if (!cell.boostType) status.textContent = "ЯЩИК ОТКРЫТ";
        }
      }

      if (cell.object === "dangerbox") {
        resetAfterHazard(index, "ОПАСНЫЙ ЯЩИК: СПУСК ПЕРЕЗАПУЩЕН");
      }
    }

    function updateLiftMotion(time) {
      // Walk the physical meshes once, rather than scanning all meshes for
      // every lift and all objects for every moving platform.
      const boundObjects = new Map();
      for (const objectMesh of objectMeshes) {
        const cell = objectMesh.userData.cell;
        if (cell?.surface !== "lift" || !objectMesh.userData.liftBound) continue;
        if (!boundObjects.has(cell)) boundObjects.set(cell, []);
        boundObjects.get(cell).push(objectMesh);
      }
      for (const mesh of platformMeshes) {
        const cell = mesh.userData.cell;
        if (cell.surface !== "lift") continue;
        mesh.userData.liftPreviousY = mesh.position.y;
        mesh.userData.liftPreviousX = mesh.position.x;
        mesh.userData.liftPreviousZ = mesh.position.z;
        const t = time * 0.001 * cell.motionSpeed + cell.phase;
        const base = cellBaseY(cell);

        if (cell.motion === "vertical") {
          cell.runtimeY = base + Math.sin(t) * cell.motionAmp;
          mesh.position.y = cell.runtimeY;
        } else if (cell.motion === "radial") {
          cell.runtimeY = base + Math.sin(t * 0.9) * 0.35;
          const r = radius + 0.4 + Math.sin(t) * cell.motionAmp;
          const a = cell.sector * sectorWidth();
          mesh.position.x = Math.sin(a) * r;
          mesh.position.z = Math.cos(a) * r;
          mesh.position.y = cell.runtimeY;
        } else if (cell.motion === "orbit") {
          cell.runtimeY = base + Math.sin(t) * 0.4;
          const a = cell.sector * sectorWidth() + Math.sin(t) * 0.22;
          const r = radius + 0.4;
          mesh.position.x = Math.sin(a) * r;
          mesh.position.z = Math.cos(a) * r;
          mesh.position.y = cell.runtimeY;
        } else {
          // Retracting lift: starts inside the tower and periodically extends
          // through the cylindrical wall. Once it retracts beyond the player's
          // radial reach, the player loses the surface and falls.
          cell.runtimeY = base + Math.sin(t * 0.9) * 0.25;
          const travel = 4.8;
          const r = radius - 2.0 + (Math.sin(t) + 1) * 0.5 * travel;
          const a = cell.sector * sectorWidth();
          mesh.position.x = Math.sin(a) * r;
          mesh.position.z = Math.cos(a) * r;
          mesh.position.y = cell.runtimeY;
        }

        // Objects sitting on a lift belong to that lift's moving layer too.
        // This keeps box*/dangerbox* aligned with a retracting platform instead
        // of leaving the object suspended in world space.
        const liftR = Math.hypot(mesh.position.x, mesh.position.z);
        const liftA = Math.atan2(mesh.position.x, mesh.position.z);
        mesh.rotation.y = liftA;
        (boundObjects.get(cell) || []).forEach((objectMesh) => {
          const objectType = objectMesh.userData.objectType;
          const radialOffset = objectType === "dangerbox" || objectType === "safebox" || objectType === "box"
            ? 0.55
            : 0.35;
          objectMesh.position.set(
            Math.sin(liftA) * (liftR + radialOffset),
            mesh.position.y + ((objectMesh.geometry.parameters?.height || 1.4) * 0.5),
            Math.cos(liftA) * (liftR + radialOffset)
          );
          objectMesh.rotation.y = liftA;
        });
      }
    }

    function syncLiftRide(p) {
      if (
        !p.grounded ||
        p.currentCell?.surface !== "lift" ||
        p.currentCell.motion === "retract" ||
        p.currentCell.carryPlayer === false
      ) {
        p.liftRide = null;
        return;
      }

      const mesh = (typeof tower!=="undefined"&&tower.meshByCell?.get(p.currentCell)) || platformMeshes.find(m => m.userData.cell === p.currentCell);
      if (!mesh) {
        p.liftRide = null;
        return;
      }

      const state = {
        cell: p.currentCell,
        y: mesh.position.y,
        radial: Math.hypot(mesh.position.x, mesh.position.z) + 0.65,
        angle: Math.atan2(mesh.position.x, mesh.position.z)
      };

      if (p.liftRide && p.liftRide.cell === state.cell) {
        p.y += state.y - p.liftRide.y;
        p.radial += state.radial - p.liftRide.radial;
        p.angle += angleDelta(state.angle, p.liftRide.angle);
      }
      // First contact records the reference without teleporting a player who
      // landed on the edge. The next tick carries the original local offset.
      p.liftRide = state;
    }

    // IDEA-152: hands on the edge of a slab. The grab and the pull-up are crew-core's (the same as in Ring);
    // Tower only unrolls its round wall into a flat side view: x = angle * wall radius, y = feet height.
    const ledgeFeet = 0.12;     // the drawn feet are this much below p.y
    const ledgeTop = 0.6;       // the walking surface above a slab's centre
    const ledgeSeam = 0.1;      // neighbouring slabs almost touch: a seam between them is not an edge
    const ledgeFallMax = 14;    // a faster fall tears the hands off
    function towerLedgePlatform(p, cell) {
      if (tower.cells.get(cell.level + ":" + cell.sector) !== cell) return null;
      const mesh = tower.meshByCell?.get(cell) || platformMeshes.find((m) => m.userData.cell === cell);
      const angle = mesh ? Math.atan2(mesh.position.x, mesh.position.z) : cell.sector * sectorWidth();
      const wall = mesh ? Math.hypot(mesh.position.x, mesh.position.z) : radius + 1.2;
      // A slab that went into the wall, or too far from it, is out of reach (as in surfaceCandidates).
      if (wall + 0.65 < playerWallRadius - 0.08 || Math.abs(p.radial - wall - 0.65) > 0.88) return null;
      const width = cell.surface === "rock" ? rockPlatformWidth : platformWidth;
      const at = (p.angle + angleDelta(angle, p.angle)) * playerWallRadius;
      const half = Math.atan2(width / 2, wall) * playerWallRadius + ledgeSeam;
      return { cell, y: (mesh ? mesh.position.y : cellWorldY(cell)) + ledgeTop, minX: at - half, maxX: at + half };
    }
    function towerLedgePlatforms(p) {
      const level = Math.round((p.y + (tower.levels - 1) * tower.stepY) / tower.stepY);
      const sector = Math.round(p.angle / sectorWidth());
      const list = [];
      for (let l = level - 1; l <= level + 1; l++) for (let d = -2; d <= 2; d++) {
        const cell = tower.cells.get(l + ":" + wrapSector(sector + d, tower.sectors));
        const platform = cell && towerLedgePlatform(p, cell);
        if (platform) list.push(platform);
      }
      return list;
    }
    // Hands never pull the pilot onto a slab that sends them back to the start.
    function towerLedgeSafe(cell) {
      return cell.surface !== "lava" && cell.liftHazard !== "lava" && cell.object !== "dangerbox" && cell.object !== "fire";
    }
    // Returns true while the ledge owns the pilot's movement in this frame.
    function stepTowerLedge(index, c, dt, fromAngle) {
      const p = players[index], core = window.BCMCrewCore;
      p.ledgeRegrab = Math.max(0, (p.ledgeRegrab || 0) - dt);
      const release = () => { p.hang = null; p.ledgeRegrab = 0.3; return false; };
      if (!core?.crewLedgeStep || !core.crewFindLedge) return p.hang ? release() : false;
      const knocked = p.knockUntil && performance.now() < p.knockUntil;
      // A bird, a reset, a door or a new tower moved the pilot: the grip is over, their position stays.
      if (p.hang && (knocked || p.vy !== 0 || p.angle !== p.hang.atAngle || p.y !== p.hang.atY)) return release();
      if (!p.hang && (knocked || p.vy < -ledgeFallMax)) return false;
      let turn = Number(c.moveX) || 0;
      if (index === 0) {
        const tilt = towerTiltTurn();
        if (Math.abs(tilt) > Math.abs(turn)) turn = tilt;
      }
      const dir = Math.abs(turn) < 0.25 ? 0 : turn > 0 ? 1 : -1;
      const moveY = Number(c.moveY) || 0;
      let cell = p.hang?.cell || null;
      let hang = p.hang || null;
      if (hang) {
        // The slab may be a moving lift: the edge under the hands moves with it.
        const slab = towerLedgePlatform(p, cell);
        if (!slab) { release(); p.fallStartY = p.y; p.maxFallSpeed = 0; return false; }
        hang = { ...hang, top: slab.y, edgeX: hang.dir > 0 ? slab.minX + ledgeSeam : slab.maxX - ledgeSeam };
      } else if (!dir) return false;
      const grip = (angle) => core.crewLedgeStep(
        { x: angle * playerWallRadius, y: p.y - ledgeFeet, vy: p.vy, facing: dir, grounded: false,
          hang, regrab: p.ledgeRegrab,
          // The Tower figure is 2.15 high where Ring draws 1.8, so the arms are longer by the same factor.
          bodyScale: (core.crewSize?.(playerCrewProfiles[index]?.species) || 1) * 2.15 / 1.8 },
        { jumpEdge: !!c.jumpEdge, dir, climb: moveY < -0.5, drop: moveY > 0.5 },
        (x, footY, way, scale) => {
          const slabs = towerLedgePlatforms(p);
          const found = core.crewFindLedge(slabs, x - way * 0.5 * scale, footY, way, scale);
          if (!found) return null;
          cell = slabs.find((s) => s.y === found.top && (way > 0 ? s.minX : s.maxX) === found.edgeX).cell;
          return towerLedgeSafe(cell) ? { top: found.top, edgeX: found.edgeX + way * ledgeSeam } : null;
        }, dt);
      // A run covers half a metre in a slow frame, more than a small Crew's reach: look along the whole path.
      const travel = hang || !Number.isFinite(fromAngle) ? 0 : p.angle - fromAngle;
      const looks = Math.max(1, Math.ceil(Math.abs(travel) * playerWallRadius / 0.12));
      let step = null;
      for (let n = 1; n <= looks && !step; n++) step = grip(p.angle - travel * (1 - n / looks));
      if (!step) return false;
      p.angle = step.x / playerWallRadius;
      p.y = step.y + ledgeFeet;
      p.vy = step.vy;
      if (p.parkour) p.parkour.horizontalVelocity = 0;
      p.hang = step.hang ? { ...step.hang, cell, atAngle: p.angle, atY: p.y } : null;
      p.liftRide = null;
      p.fallStartY = step.climbed ? null : p.y;
      p.maxFallSpeed = 0;
      if (step.dropped) p.ledgeRegrab = 0.3;
      if (step.climbed) {
        p.grounded = true;
        p.currentCell = cell;
        if (p.parkour) core.motion?.land?.(p.parkour);
      }
      return true;
    }

    // Ice is low traction, not an extra steering input. The same shared
    // motion state carries momentum from the slab onto the next surface.
    function towerTraction(cell, grounded, speed) {
      const ice=grounded && (cell?.surface==="ice" || cell?.liftHazard==="ice");
      return {run:speed*(ice?1.52:1),accelGround:ice?7:60,
        decelGround:ice?2.8:75,accelAir:22,decelAir:10};
    }

    function updatePlayer(index, dt) {
      const p = players[index];
      const adapter = controls[index];
      const c = adapter ? adapter.intent() : {
        moveX: 0, moveY: 0, stickX: 0, stickY: 0, gamepad: false,
        jump: false, jumpEdge: false, activate: false, restartEdge: false
      };
      if (adapter) adapter.analog(0, 0);
      // Successive gamepad polls of the same press must leave the air jump available.
      const jumpEdge = c.jumpEdge && !(c.gamepad && p.lastInput?.jump);
      p.lastInput = c;

      if (doorTransit[index]) {
        if (performance.now() < doorTransit[index].until) return;
        const destination = doorTransit[index].destination;
        doorTransit[index] = null;
        if (doorTransitLayers[index]) doorTransitLayers[index].hidden = true;

        p.y = cellWorldY(destination) + 0.72;
        p.vy = 0;
        p.grounded = true;
        p.parkour = window.BCMCrewCore?.motion?.state ? window.BCMCrewCore.motion.state() : p.parkour;
        if (p.parkour) p.parkour.horizontalVelocity = 0;

        p.fallStartY = null;
        p.currentCell = destination;
        p.radial = playerWallRadius;
        p.angle = destination.sector * sectorWidth();
        status.textContent = destination.serviceRoute
          ? "ДВЕРЬ: БИРЮЗОВЫЙ СЕРВИСНЫЙ МАРШРУТ"
          : "ДВЕРЬ: ВЫХОД НА ОСНОВНОЙ МАРШРУТ";
        return;
      }

      if (p.finished) return;

      syncLiftRide(p);

      // The tower cylinder is a hard radial wall, exactly like Room 1's
      // corridor walls. A moving platform can never pull the player through it.
      if (p.radial < playerWallRadius) {
        p.radial = playerWallRadius;
        p.liftRide = null;
      }

      p.doorCooldown = Math.max(0, p.doorCooldown - dt);
      const motion = window.BCMCrewCore?.motion;
      if (!p.parkour && motion) p.parkour = motion.state();
      if (p.grounded) p.maxFallSpeed = 0;

      if (c.restartEdge) {startNewTower();return;}
      if (c.activate) {interact(index);if(doorTransit[index])return;}
      if (p.hang && stepTowerLedge(index, c, dt)) return;

      if (motion && p.parkour) {
        if (jumpEdge) {
          const sharedFirstJump = motion.jumpNow(p.parkour, true, p.grounded, dt, { coyote: 0.1, buffer: 0.13 });
          if (sharedFirstJump) doJump(index, true);
          else if (doJump(index, false)) p.parkour.buffered = 0;
        } else {
          const bufferedJump = motion.jumpNow(p.parkour, false, p.grounded, dt, { coyote: 0.1, buffer: 0.13 });
          if (bufferedJump) doJump(index, true);
        }
      } else if (jumpEdge) {
        doJump(index);
      }

      let turn = Number(c.moveX) || 0;
      if (index === 0) {
        const tiltTurn = towerTiltTurn();
        if (Math.abs(tiltTurn) > Math.abs(turn)) turn = tiltTurn;
      }
      const trim = -(Number(c.moveY) || 0);
      // Crew Core shapes the stick curve; Tower retains only its wall-speed scale.
      const manualInputScale = c.gamepad ? 0.78 : 0.84;
      turn *= manualInputScale;
      const verticalInput = trim * manualInputScale;
      const traction = towerTraction(p.currentCell,p.grounded,baseTurnSpeed);

      if (motion && p.parkour) {
        p.parkour.horizontalVelocity = motion.horizontal(p.parkour.horizontalVelocity || 0, turn, dt, p.grounded, traction);
        if (p.grounded) p.vy = 0;
        else p.vy = motion.fall(p.parkour, p.vy, !!c.jump, gravity, dt, {
          fallMax: 23,
          cut: p.parkour.airJumpsUsed === 1 ? firstJumpCut : undefined
        });
      } else {
        p.parkour ||= {horizontalVelocity:0};
        p.parkour.horizontalVelocity = turn * traction.run;
        if(p.grounded)p.vy=0;else p.vy -= gravity * dt;
      }

      const previousPose={angle:p.angle,radial:p.radial};
      p.angle += (p.parkour?.horizontalVelocity || 0) * dt;
      if (!p.grounded) p.vy += verticalInput * trimPower * dt;
      if (!p.grounded && p.vy < 0) {
        if(p.fallStartY===null)beginFallBudget(p);
        p.maxFallSpeed = Math.max(p.maxFallSpeed, -p.vy);
      }
      const previousY = p.y;
      p.y += p.vy * dt;
      if (typeof warmPlanetDuringDescent === "function") warmPlanetDuringDescent(p);

      const bottomY = -((tower.levels - 1) * tower.stepY);
      // The exit is a real landing platform, not empty space below the tower.
      // Missing it is a fall in either direction, never a successful descent.
      if(p.y<bottomY-4.2){
        resetAfterHazard(index,"ПРОМАХ МИМО ОСНОВАНИЯ · ВОЗВРАТ");
        return;
      }
      const wasGrounded = p.grounded;
      const previousCell = p.currentCell;
      const landing = findLanding(p, previousY, previousPose);

      if (landing) {
        p.y = landing.y + 0.72;
        p.vy = 0;
        p.grounded = true;

        p.currentCell = landing.cell;
        // Keep the player's own angular position. Landing no longer snaps the
        // character to the visual center of the platform.
        p.radial = Math.max(playerWallRadius, p.radial);
        if (Math.abs(p.radial - landing.radial) > 1.0) {
          p.radial = landing.radial;
        }

        if (!wasGrounded && fallBudgetExceeded(p,landing.y+.72,tower.stepY)) {
          resetAfterHazard(index,"ОСТОРОЖНО: ПАДЕНИЕ НА 5 ПРОЛЁТОВ — ВОЗВРАТ В НАЧАЛО");
          return;
        }
        p.fallStartY=null;
        p.maxFallSpeed=0;

        if (landing.cell.object === "dangerbox") {
          resetAfterHazard(index, "DANGERBOX: ВОЗВРАТ В НАЧАЛО");
          return;
        }

        if (landing.cell.surface === "lift") {
          if (!wasGrounded || previousCell !== landing.cell || !p.liftRide) {
            p.liftRide = {
              cell: landing.cell,
              y: landing.y,
              radial: landing.radial,
              angle: landing.angle
            };
          } else {
            // Keep the lift's previous frame as the motion reference. The
            // player may rotate independently on the lift surface.
            p.liftRide.cell = landing.cell;
            p.liftRide.y = landing.y;
            p.liftRide.radial = landing.radial;
          }
        } else {
          p.liftRide = null;
        }
        if (motion && p.parkour) {
          motion.land(p.parkour);
          if (motion.jumpNow(p.parkour, false, true, 0, { coyote: 0.1, buffer: 0.13 })) doJump(index, true);
        }
      } else {
        if (wasGrounded) {

          p.fallStartY = p.y;
          p.maxFallSpeed = 0;
        }
        p.grounded = false;
        p.liftRide = null;
        p.currentCell = null;
      }

      if (!p.grounded) {
        if (fallBudgetExceeded(p,p.y,tower.stepY)) {
          resetAfterHazard(index,"ОСТОРОЖНО: ПАДЕНИЕ НА 5 ПРОЛЁТОВ — ВОЗВРАТ В НАЧАЛО");
          return;
        }
        stepTowerLedge(index, c, dt, previousPose.angle);
        return;
      }

      const reachedExit = p.grounded && p.currentCell?.object==="landing"
        && p.currentCell.level === (ascentMode ? tower.levels-1 : 0);
      if (reachedExit) {
        p.finished = true;
        p.vy = 0;
        p.grounded = false;
        status.textContent = ascentMode
          ? (mode === "multi" ? "ИГРОК ДОСТИГ ВЕРХНЕЙ ДВЕРИ" : "ВОСХОЖДЕНИЕ ЗАВЕРШЕНО")
          : (mode === "multi" ? "ИГРОК ДОШЁЛ ДО ОСНОВАНИЯ" : "СПУСК ЗАВЕРШЁН");
        if (mode !== "multi" || players.slice(0, 2).every((candidate) => candidate.finished)) {
          showEndLevelMarker();
        }
        return;
      }

      const surface = p.currentCell?.surface;
      const onLava = surface === "lava" || p.currentCell?.liftHazard === "lava";
      const onHot = surface === "hot" || p.currentCell?.liftHazard === "hot";
      if (onLava) {
        if (shieldActive(p)) {
          breakShield(p);
          p.lavaGrace = 1;
          status.textContent = "ЩИТ СГОРЕЛ НА ЛАВЕ · 1 СЕК УЙТИ";
          return;
        }
        p.lavaGrace = (p.lavaGrace || 0) - dt;
        if (p.lavaGrace <= 0) {
          resetAfterHazard(index, "ЛАВА: ОПАСНАЯ ЗОНА");
          return;
        }
        return;
      }
      p.lavaGrace = 0;
      if (onHot) {
        p.hazard += dt;
        if (p.hazard > 1.15) {
          resetAfterHazard(index, "ГОРЯЧАЯ ПЛАТФОРМА: НЕЛЬЗЯ ЗАДЕРЖИВАТЬСЯ");
          return;
        }
      } else if (p.currentCell?.object === "fire") {
        p.hazard += dt;
        if (p.hazard > 0.75) {
          resetAfterHazard(index, "ОГОНЬ: ПЕРЕЗАПУСК ПОЗИЦИИ");
          return;
        }
      } else {
        p.hazard = Math.max(0, p.hazard - dt * 2.5);
      }

      if (p.currentCell?.object === "dangerbox") {
        p.hazard += dt;
        if (p.hazard > 0.32) {
          resetAfterHazard(index, "ОПАСНЫЙ ЯЩИК");
          return;
        }
      }

      if (p.currentCell?.object === "safebox" || p.currentCell?.object === "box") {
        if (!p.currentCell.collected) collectObject(p.currentCell, findObjectMesh(p.currentCell), p, index);
      }
    }

    function updatePlayerVisual(index, dt) {
      const p = players[index];
      // Only a pilot who plays is built: in a single game nobody waits for the second one.
      if (p.dressedFor !== tower) { p.dressedFor = tower; dressTowerPilot(index); }
      const a = p.angle;
      const r = Math.max(p.radial || playerWallRadius, playerWallRadius);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;

      const marker = playerMarkers[index];
      const halo = playerHalos[index];
      const sprite = playerSprites[index];
      const texture = playerTextures[index];
      const cutoutFailed = texture?.userData?.bcmCutoutFailed === true;
      const cutoutReady = !cutoutFailed && (!texture || texture.userData?.bcmCutoutPending !== true);
      const feetOffset = 0.42;
      const footLift = 0.30;

      if (marker) {
        marker.position.set(x, p.y + 0.35, z);
        marker.visible = !sprite || !cutoutReady;
      }
      const shieldOn = shieldActive(p);
      const shieldBlink = p.shieldBlinkUntil && performance.now() < p.shieldBlinkUntil;
      if (halo) {
        const haloRadius = Math.max(0.1, r - 0.045);
        const shieldAt = crewShieldSize(playerCrewProfiles[index]);
        halo.position.set(Math.sin(a) * haloRadius, p.y - feetOffset + footLift + shieldAt.mid, Math.cos(a) * haloRadius);
        halo.scale.set(shieldAt.w, shieldAt.h, 1);
        halo.visible = !!sprite && (shieldOn || shieldBlink);
        if (halo.material) {
          halo.material.opacity = shieldBlink && (Math.floor(performance.now() / 80) % 2) ? 0.2 : 0.98;
        }
      }
      const jetFx = playerJetEffects[index];
      if (jetFx) {
        const now = performance.now();
        const remaining = Number(p.jetFxUntil || 0) - now;
        jetFx.visible = remaining > 0 && !p.finished;
        if (jetFx.visible) {
          const pulse = 0.86 + Math.sin(now * 0.055 + index) * 0.14;
          const power = Number(p.jetFxPower || 1);
          const jetRadius = r + 0.035;
          jetFx.position.set(
            Math.sin(a) * jetRadius,
            p.y - feetOffset + footLift - 0.18,
            Math.cos(a) * jetRadius
          );
          jetFx.scale.set(0.58 * power * pulse, 0.86 * power * pulse, 1);
          jetFx.material.opacity = Math.min(0.98, Math.max(0, remaining / 100)) * pulse;
          jetFx.material.rotation = Math.sin(now * 0.04 + index) * 0.08;
        }
      }
      if (playerSolids[index]?.body) playerSolids[index].body.model.visible = false;
      if (!sprite) return;
      sprite.visible = cutoutReady;
      if (!cutoutReady) return;

      const delta = angleDelta(a, p.visualAngle ?? a);
      const turnInput = Number(p.lastInput?.moveX) || 0;
      // Tower reports only where the Crew moves on screen; crew-core decides the
      // mirror for the race and the walk pose (phase advanced by dt).
      if (turnInput !== 0) p.walkDirection = turnInput > 0 ? 1 : -1;
      else if (Math.abs(delta) > 0.001) p.walkDirection = delta > 0 ? 1 : -1;
      if (p.hang) p.walkDirection = p.hang.dir;
      p.visualAngle = a;
      // Drive the gait by displacement, not by holding a stick against a wall.
      const walkSpeed=dt>0?Math.abs(delta)*r/dt:0;
      const moving = !p.finished && p.grounded && walkSpeed>.025;
      const crewPose = window.BCMCrewCore && window.BCMCrewCore.crewSpritePose
        ? window.BCMCrewCore.crewSpritePose({
            profile: playerCrewProfiles[index] || undefined,
            crew: {},
            direction: p.walkDirection || 1,
            moving,
            speed:walkSpeed,
            grounded: p.grounded,
            vy: p.vy,
            hanging: !!p.hang,
            climbing: !!p.hang?.pulling,
            grip: p.hang || null,
            index
          }, dt, p)
        : { face: 1, bob: 0, scaleX: 1, scaleY: 1, rotation: 0 };
      p.visualFacing = crewPose.face;
      const bob = crewPose.bob;
      if (halo) {
        const haloRadius = Math.max(0.1, r - 0.045);
        const shieldAt = crewShieldSize(playerCrewProfiles[index]);
        halo.position.set(Math.sin(a) * haloRadius, p.y - feetOffset + footLift + shieldAt.mid + bob, Math.cos(a) * haloRadius);
        halo.scale.set(shieldAt.w, shieldAt.h, 1);
        halo.visible = !!sprite && (shieldOn || shieldBlink);
      }

      // crew-core assembles the figure (owner 24.11.2026: one place for rig and animation):
      // body without shins and two stepping shins. Tower says where the feet are on the wall;
      // screen-right on the wall is the direction of growing angle.
      const feetBase = p.y - feetOffset + footLift;
      const body = playerSolids[index]?.body;
      if (body) {
        poseTowerPilot(body, p, dt, walkSpeed, { x, y: feetBase, z });
        body.model.visible = true;
        sprite.visible = false;
        for (const leg of playerLegSprites[index] || []) leg.visible = false;
        return;
      }
      if (window.BCMCrewCore && window.BCMCrewCore.applyCrewFigure) {
        window.BCMCrewCore.applyCrewFigure(THREE, sprite, playerLegSprites[index], {
          crew: playerCrewProfiles[index], profile: playerCrewProfiles[index], index
        }, dt, {
          texture,
          pose: crewPose,
          height: 2.15,
          feetY: feetBase,
          rotationScale: 0.35,
          place: (along, y) => ({ x: x + Math.cos(a) * along, y, z: z - Math.sin(a) * along, along: a * playerWallRadius + along })
        });
      } else {
        sprite.center.set(0.5, 0);
        sprite.position.set(x, feetBase + bob, z);
      }
    }
    // Until the figure is built, and for a Crew without a transparent card, the flat cutout plays on.
    async function dressTowerPilot(index) {
      const core = window.BCMCrewCore, rig = window.BCMCrewRig;
      if (!core?.crewSolid || !core.crewSolidModel || !rig?.walkPose) return;
      const crew = crewById(crewSlots[index].crewId), source = core.crewSolidSource(crew);
      const card = source.number && source.species ? source.number : "";
      // A new tower with the same people keeps their figures.
      if (playerSolids[index]?.card === card) return;
      const old = playerSolids[index]?.body;
      if (old) { scene.remove(old.model); core.disposeCrewSolid(old.model); }
      const own = playerSolids[index] = card ? { card, body: null } : null;
      if (!own) return;
      try {
        const figure = await core.crewSolid(crew, { lite: true, priority: true });
        if (playerSolids[index] !== own) return;
        const model = core.crewSolidModel(THREE, figure), joints = {};
        model.name = "tower-crew-solid-" + (index + 1);
        model.userData.card = card;
        model.scale.setScalar(2.15 * core.crewSize(source.species) / figure.height);
        model.traverse((node) => { if (node.isMesh) joints[node.name] = node; });
        model.visible = false;
        scene.add(model);
        own.body = { model, joints, profile: rig.rigProfile(source.species, source.sex), phase: 0, stride: 0 };
      } catch (error) {
        if (playerSolids[index] !== own) return;
        playerSolids[index] = null;
        console.warn("Tower Crew stays flat", error);
      }
    }

    // The same steps, jump and grip as in Ring (animateRingPilot), on a round wall: at the angle a
    // the figure turned by a looks out at the camera, by a quarter more it looks along the wall.
    function poseTowerPilot(body, p, dt, speed, feet) {
      const { model, joints, profile } = body, rig = window.BCMCrewRig;
      const dir = p.walkDirection < 0 ? -1 : 1, hang = p.hang || null, air = !p.grounded;
      const drop = hang ? 0 : Math.min(1, Math.max(0, -(p.vy || 0) / 10));
      const bend = 1 - 0.78 * drop * drop * (3 - 2 * drop);
      const target = air || hang ? 0 : Math.min(1, speed / 4);
      body.stride += (target - body.stride) * (1 - Math.exp(-dt * 15));
      body.phase = rig.stepPhase(body.phase, dt, profile, body.stride);
      const pose = rig.walkPose(body.phase, profile, body.stride);
      // Standing still, the pilot turns half to the player; the face is then seen.
      const side = hang ? Math.PI / 2 : air ? 1.12 : 0.55 + 0.57 * body.stride;
      const turn = p.angle + dir * side;
      body.turn = Number.isFinite(body.turn) && !hang ? body.turn + angleDelta(turn, body.turn) * (1 - Math.exp(-dt * 14)) : turn;
      model.position.set(feet.x, feet.y + (air ? 0 : pose.bob), feet.z);
      model.rotation.y = body.turn;
      for (const s of ["R", "L"]) {
        const lead = s === (dir > 0 ? "R" : "L");
        const set = (part, x) => { const bone = joints[part + "_" + s]; if (bone) bone.rotation.x = x; };
        // Hanging, the knees stay this side of the slab.
        set("thigh", hang ? (lead ? -0.3 : -0.08) : air ? bend * (lead ? -0.89 : -0.23) : -pose["hip" + s]);
        set("shin", hang ? (lead ? 0.62 : 0.34) : air ? bend * (lead ? 0.85 : 1.1) : -pose["knee" + s]);
        set("foot", air ? 0.24 * bend : pose["foot" + s]);
        set("upper_arm", hang ? -2.85 : air ? (lead ? 0.6 : -0.8) : -pose["arm" + s]);
        set("forearm", hang ? -0.22 : -0.18 - 0.24 * body.stride);
      }
      // Both hands on the lip: the two links of the arm are solved from the figure's own joints.
      if (hang) for (const s of ["R", "L"]) {
        const shoulder = joints["upper_arm_" + s], elbow = joints["forearm_" + s], hand = joints["hand_" + s];
        if (!shoulder || !elbow || !hand) continue;
        const y = (hang.top - model.position.y) / model.scale.y - shoulder.position.y;
        const z = dir * (hang.edgeX - p.angle * playerWallRadius) / model.scale.z - shoulder.position.z;
        const a = elbow.position, b = hand.position, upper = Math.hypot(a.y, a.z), lower = Math.hypot(b.y, b.z);
        if (!Number.isFinite(y + z) || upper * lower < 1e-6) continue;
        const cosine = (y * y + z * z - upper * upper - lower * lower) / (2 * upper * lower);
        const flex = -Math.acos(Math.max(-1, Math.min(1, cosine)));
        shoulder.rotation.x = Math.atan2(z, y) - Math.atan2(lower * Math.sin(flex), upper + lower * Math.cos(flex)) - Math.atan2(a.z, a.y);
        elbow.rotation.x = flex + Math.atan2(a.z, a.y) - Math.atan2(b.z, b.y);
      }
      window.BCMCrewCore.poseCrewSolid(model);
    }
    function updateCamera(index, viewport) {
      const p = players[index];
      const a = p.angle;
      const x = Math.sin(a) * cameraRadius;
      const z = Math.cos(a) * cameraRadius;
      const camera = cameras[index];
      const playerRadius = p.radial || (radius + 1.05);
      const followRadius = playerRadius + 7.5;

      // Follow from outside the cylinder and keep the character centered.
      camera.position.set(
        Math.sin(a) * followRadius,
        p.y + 4.0,
        Math.cos(a) * followRadius
      );
      camera.lookAt(new THREE.Vector3(
        Math.sin(a) * playerRadius,
        p.y + 0.9,
        Math.cos(a) * playerRadius
      ));
      camera.aspect = viewport.w / Math.max(1, viewport.h);
      camera.updateProjectionMatrix();
    }

    function currentLevelText(p) {
      const bottomY = -((tower.levels - 1) * tower.stepY);
      const level = clamp(
        Math.round((p.y - bottomY) / tower.stepY),
        0,
        tower.levels - 1
      );
      return (ascentMode ? level : tower.levels - 1 - level) + "/" + (tower.levels - 1);
    }


    function playDecodedReverseClip(video, show, finish) {
      const duration = Number(video.duration);
      if (!Number.isFinite(duration) || duration <= 0) { finish(); return; }
      const started = performance.now();
      const deadline = Math.min(40000, Math.max(16000, duration * 500 + 8000));
      let target = Math.max(0, duration - 0.04);
      let seekAt = started;
      let displayedAt = null;
      // Chromium rejects negative playbackRate. Drive real decoded seeks at
      // about 2x instead, without overwriting an outstanding decoder request.
      video.pause();
      try { video.playbackRate = 1; } catch (e) {}
      const seek = (next, now) => {
        target = next;
        seekAt = now;
        displayedAt = null;
        try { video.currentTime = next; } catch (e) { finish(); }
      };
      seek(target, started);
      const step = (now) => {
        if (finish.done) return;
        if (now - started >= deadline) { finish(); return; }
        if (video.seeking || video.readyState < 2 || Math.abs(video.currentTime - target) > 0.09) {
          requestAnimationFrame(step);
          return;
        }
        if (displayedAt === null) {
          displayedAt = now;
          show();
        }
        // Let the decoded frame actually reach the screen, including the last
        // frame, before seeking again or allowing the loader to remove src.
        if (now - displayedAt < 80) { requestAnimationFrame(step); return; }
        if (target <= 0.04) { finish(); return; }
        const stride = Math.min(0.75, Math.max(0.16, (now - seekAt) / 500));
        seek(Math.max(0, target - stride), now);
        if (!finish.done) requestAnimationFrame(step);
      };
      if (!finish.done) requestAnimationFrame(step);
    }

    function beginReverseSpaceLabyrinthReturn() {
      if (planetHandoffStarted) return;
      planetHandoffStarted = true;
      if (restartButton) restartButton.hidden = true;
      if (transitionClose) transitionClose.hidden = true;
      stopTowerAudio();

      const detail = {
        mode: mode || window.BCMWorldMission?.towerMode || "single",
        seed: Number(window.BCMWorldMission?.towerSeed ?? tower?.seed) >>> 0,
        sessionSeed: Number(window.BCMWorldMission?.sessionSeed) >>> 0
      };
      const finish = () => {
        if (finish.done) return;
        finish.done = true;
        if (transitionVideo) {
          transitionVideo.pause();
          transitionVideo.onended = null;
          transitionVideo.onerror = null;
          transitionVideo.onloadedmetadata = null;
          transitionVideo.onloadeddata = null;
          transitionVideo.oncanplay = null;
          transitionVideo.onplaying = null;
          transitionVideo.onseeked = null;
          transitionVideo.removeAttribute("src");
          transitionVideo.load();
          transitionVideo.style.opacity = "0";
        }
        if (transition) {
          transition.hidden = true;
          transition.style.backgroundImage = "";
        }
        status.textContent = "ВОЗВРАЩЕНИЕ В SPACE LABYRINTH…";
        root.dispatchEvent(new CustomEvent("bcm:tower:space-return", { detail }));
      };
      finish.done = false;

      // A planet with its own departure film plays it forward; others reverse the landing clip.
      const departure = departureClip();
      const url = departure || landingClip();
      const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!url || !transitionVideo || reduceMotion) {
        finish();
        return;
      }

      if (transition) {
        transition.hidden = false;
        transition.style.backgroundImage = "";
      }
      const label = root.querySelector(".bcm-tower-transition-label");
      if (label) label.textContent = departure ? "ОТЛЁТ · " + (PLANET_TITLES[landingPlanet()] || "") : "ВОЗВРАТ · ONICSS";

      transitionVideo.pause();
      transitionVideo.muted = true;
      transitionVideo.defaultMuted = true;
      transitionVideo.setAttribute("muted", "");
      transitionVideo.setAttribute("playsinline", "");
      transitionVideo.setAttribute("webkit-playsinline", "");
      transitionVideo.playsInline = true;
      transitionVideo.preload = "auto";
      transitionVideo.style.opacity = "0";

      let fallbackStarted = false;
      const showClip = () => {
        transitionVideo.style.opacity = "1";
      };
      const playReverse = () => {
        if (fallbackStarted || finish.done) return;
        fallbackStarted = true;
        playDecodedReverseClip(transitionVideo, showClip, finish);
      };

      const playForward = () => {
        if (fallbackStarted || finish.done) return;
        fallbackStarted = true;
        showClip();
        try { transitionVideo.playbackRate = 1; transitionVideo.currentTime = 0; } catch (e) {}
        transitionVideo.onended = finish;
        const result = transitionVideo.play();
        if (result && typeof result.catch === "function") result.catch(finish);
        // Never strand the player if the film stalls.
        const limit = (Number(transitionVideo.duration) || 8) + 3;
        window.setTimeout(() => { if (!finish.done) finish(); }, limit * 1000);
      };
      const play = departure ? playForward : playReverse;
      transitionVideo.onloadedmetadata = () => {
        if (departure) showClip();
        play();
      };
      transitionVideo.onloadeddata = departure ? showClip : null;
      transitionVideo.onplaying = departure ? showClip : null;
      transitionVideo.onerror = finish;
      window.setTimeout(() => { if (!fallbackStarted && !finish.done) finish(); }, 15000);
      transitionVideo.src = url;
      if (!(transitionVideo.readyState >= 1 && Number(transitionVideo.duration) > 0.5)) {
        transitionVideo.load();
      } else {
        play();
      }
    }

    function currentPlanetDetail(preload) {
      const activePlayers = players.slice(0, mode === "multi" ? 2 : 1);
      const sessionSeed = Number(window.BCMWorldMission?.sessionSeed) >>> 0;
      return {
        mode: mode || "single",
        planet: landingPlanet(),
        entryMode: "tower",
        seed: tower ? tower.seed : null,
        sessionSeed,
        planetSeed: Number(window.BCMMiniSimSession?.locationSeeds?.firstPlanet) >>> 0,
        raceSeed: Number(window.BCMMiniSimSession?.locationSeeds?.shoalRace) >>> 0,
        sessionId: String(window.BCMMiniSimSession?.sessionId || ("local-" + sessionSeed.toString(16))),
        crew: Array.isArray(window.BCMMiniCrewSelection?.players) ? window.BCMMiniCrewSelection.players : [],
        players: activePlayers.map((player, index) => ({
          player: index + 1,
          finished: !!player.finished,
          collected: Number(player.collected || 0)
        })),
        preload: !!preload
      };
    }

    function queuePlanetPreload() {
      if (planetPreloadQueued || ascentMode || landingGround()) return;
      planetPreloadQueued = true;
      const generation = planetPreloadGeneration;
      // Fetch the code during play. Create the surface renderer at the landing cover.
      window.setTimeout(() => {
        if (generation !== planetPreloadGeneration) return;
        if (!gameStarted || ascentMode || planetHandoffStarted) {
          planetPreloadQueued = false;
          return;
        }
        root.dispatchEvent(new CustomEvent("bcm:tower:planet-preload", {
          detail: { ...currentPlanetDetail(true), assetsOnly: true }
        }));
      }, 700);
    }

    function beginFirstPlanetHandoff() {
      if (ascentMode) {
        beginReverseSpaceLabyrinthReturn();
        return;
      }
      if (planetHandoffStarted) return;
      const activePlayers = players.slice(0, mode === "multi" ? 2 : 1);
      if (!activePlayers.length || !activePlayers.every((player) => player.finished)) return;

      if (activePlayers.length === (mode === "multi" ? 2 : 1)) {
        window.BCMCalicoVoyageCore?.recordFirstWin?.("tower");
      }
      planetHandoffStarted = true;
      if (restartButton) restartButton.hidden = true;
      if (transitionClose) transitionClose.hidden = true;
      stopTowerAudio();

      const ground = landingGround();
      if (ground) {
        if (transition) { transition.hidden = false; transition.style.backgroundImage = ""; }
        const words = root.querySelector(".bcm-tower-transition-label");
        if (words) words.textContent = "СПУСК НА ПОВЕРХНОСТЬ · " + String(ground.title).toUpperCase();
        // The space scene comes back from the saved session, with the pilot on foot below (mini-sim.js, surface).
        if (window.BCMMiniSimSession) window.BCMMiniSimSession.surface = ground.id;
        window.setTimeout(() => root.dispatchEvent(new CustomEvent("bcm:tower:space-return", { detail: { from: "tower", surface: ground.id } })), 350);
        return;
      }
      landedPlanet = landingPlanet();
      const detail = currentPlanetDetail(false);

      root.dispatchEvent(new CustomEvent("bcm:tower:planet-preload", { detail }));

      let completed = false;
      const finish = () => {
        if (completed) return;
        completed = true;
        window.clearTimeout(showEndLevelMarker.timer);
        if (transitionVideo) {
          transitionVideo.pause();
          transitionVideo.onended = null;
          transitionVideo.onerror = null;
          transitionVideo.onloadeddata = null;
          transitionVideo.oncanplay = null;
          transitionVideo.onplaying = null;
          transitionVideo.removeAttribute("src");
          transitionVideo.load();
          transitionVideo.style.opacity = "0";
        }
        // The cover stays: First Planet hides the whole Tower root once it is live (loader.js).
        if (status) status.textContent = "ПОДГОТОВКА FIRST PLANET…";
        root.dispatchEvent(new CustomEvent("bcm:tower:planet-ready", { detail }));
      };

      // Owner 24.11.2026: the landing film belongs to the Tower entry (before the single / multi
      // menu); after the descent we are already on the planet, coming down the mountain. No film
      // here: a cover with the planet's name stays up until First Planet is live, so the pilot is
      // never seen stuck at the bottom while the island loads.
      if (transition) {
        transition.hidden = false;
        transition.style.backgroundImage = "";
      }
      const label = root.querySelector(".bcm-tower-transition-label");
      if (label) label.textContent = "СПУСК НА ПОВЕРХНОСТЬ · " + (PLANET_TITLES[landingPlanet()] || "FIRST PLANET");
      window.setTimeout(finish, 350);
    }

    function awardFirstLanding(p) {
      // First safe touchdown below the cap. A hazard reset cannot farm charges.
      if (!ascentMode && mode === "single" && !p.firstLanding && p.grounded &&
          p.currentCell?.level < tower.levels - 1 && !["lava","hot"].includes(p.currentCell.surface) &&
          !["lava","hot"].includes(p.currentCell.liftHazard) &&
          !["fire", "dangerbox"].includes(p.currentCell.object) && p.jetCharges < 2) {
        p.jetCharges += 1;
        p.firstLanding = { depth: tower.levels - 1 - p.currentCell.level, charges: p.jetCharges };
        status.textContent = "+1 РЕАКТИВНЫЙ ПРЫЖОК";
      }
    }

    function updateHud() {
      if (!tower || !gameStarted) return;
      if (mode === "single") {
        levelEl.textContent =
          (ascentMode ? "ВОСХОЖДЕНИЕ: " : "СПУСК: ") + currentLevelText(players[0]) +
          " · SECTOR " + wrapSector(Math.round(players[0].angle / sectorWidth()), tower.sectors) +
          " · SEED " + tower.seed;
        if (modeEl) {
          const cell=players[0].currentCell;
          modeEl.textContent = cell?.object==="door"&&cell.doorPair?.serviceRoute
            ? "ДВЕРЬ · БИРЮЗОВЫЙ СЕРВИСНЫЙ МАРШРУТ"
            : cell?.object==="door"&&cell.serviceRoute
              ? "ДВЕРЬ · ВОЗВРАТ НА ОСНОВНОЙ МАРШРУТ"
              : cell?.serviceRoute
                ? "СЕРВИСНЫЙ МАРШРУТ · БИРЮЗОВЫЕ ПЛОЩАДКИ"
                : ascentMode ? "ВСТАНЬ НА H1 · ВЫХОД В КОСМОС"
                : players[0].firstLanding ? "К ОСНОВАНИЮ · ПРЫЖКОВ С ОГНЁМ: " + players[0].jetCharges
                : "ПОРА СПУСТИТЬСЯ ВНИЗ";
        }
      } else {
        levelEl.textContent =
          (ascentMode ? "ВОСХОЖДЕНИЕ · P1: " : "P1: ") + currentLevelText(players[0]) +
          " · P2: " + currentLevelText(players[1]) +
          " · SEED " + tower.seed;
        if (modeEl) {
          modeEl.textContent = ascentMode ? "КОМАНДА ВОСХОДИТ ПО ТОМУ ЖЕ МАРШРУТУ" : "КТО ПЕРВЫМ СПУСТИТСЯ ВНИЗ?";
        }
      }

      // The opening objective already appears in status. Keep the other route and jet updates.
      if (modeEl && modeEl.textContent === status.textContent) modeEl.textContent = "";
      const crewLabel = inlineConfig.crewName ? "CREW: " + inlineConfig.crewName : "";
      if (crewEl.textContent !== crewLabel) crewEl.textContent = crewLabel;

      const activePlayers = players.slice(0, mode === "multi" ? 2 : 1);
      if (activePlayers.length && activePlayers.every((player) => player.finished)) {
        beginFirstPlanetHandoff();
      }
      updateCrewMatrix();
      exposeCrewMatrix();
    }

    function renderViews() {
      if(root.hidden)return;
      const w = Math.max(1, root.clientWidth);
      const h = Math.max(1, root.clientHeight);
      renderer.setSize(w, h, false);
      renderer.setScissorTest(true);

      if (mode === "multi") {
        const landscape = w >= h;
        let rects;
        if (landscape) {
          const half = Math.floor(w / 2);
          rects = [
            { x: 0, y: 0, w: half, h },
            { x: half, y: 0, w: w - half, h }
          ];
        } else {
          const half = Math.floor(h / 2);
          rects = [
            { x: 0, y: 0, w, h: half },
            { x: 0, y: half, w, h: h - half }
          ];
        }

        divider.hidden = false;
        p1Label.hidden = false;
        p2Label.hidden = false;

        rects.forEach((r, i) => {
          renderer.setViewport(r.x, r.y, r.w, r.h);
          renderer.setScissor(r.x, r.y, r.w, r.h);
          renderer.clear(true, true, true);
          updateCamera(i, r);
          renderer.render(scene, cameras[i]);
        });
      } else {
        divider.hidden = true;
        p1Label.hidden = true;
        p2Label.hidden = true;
        renderer.setViewport(0, 0, w, h);
        renderer.setScissor(0, 0, w, h);
        renderer.clear(true, true, true);
        updateCamera(0, { w, h });
        renderer.render(scene, cameras[0]);
      }

      renderer.setScissorTest(false);
    }

    function resize() {
      const w = Math.max(1, root.clientWidth);
      const h = Math.max(1, root.clientHeight);
      renderer.setSize(w, h, false);
      // The embedded Tower is initialized while its root is hidden, so the
      // first resize can legitimately be 1x1. Recalculate camera/viewport
      // after the root becomes visible as well.
      if (renderer.domElement && w > 1 && h > 1) {
        renderer.setViewport(0, 0, w, h);
      }
    }

    const resizeObserver = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => resize())
      : null;
    resizeObserver?.observe(root);

    function ensureTowerAudio() {
      if (towerAudio || !CONFIG.towerAudio) return towerAudio;

      towerAudio = document.createElement("audio");
      towerAudio.src = CONFIG.towerAudio;
      towerAudio.preload = "auto";
      towerAudio.loop = true;
      towerAudio.volume = 0.48;
      towerAudio.setAttribute("playsinline", "");
      towerAudio.setAttribute("aria-hidden", "true");
      towerAudio.style.display = "none";
      document.body.appendChild(towerAudio);
      return towerAudio;
    }

    function stopOtherGameAudio() {
      try { window.BCMMiniSimAPI?.stopAudio?.(); } catch (e) {}
      document.querySelectorAll(".bcm-mini-sim-music-audio").forEach((audio) => {
        if (audio === towerAudio) return;
        try { audio.pause(); } catch (e) {}
      });
    }

    function playTowerAudio() {
      const audio = ensureTowerAudio();
      if (!audio) return;
      if (!audio.paused && !audio.ended) return;
      audio.loop = true;
      audio.volume = 0.48;
      if (window.BCMGameAudio?.playExclusive) {
        const promise = window.BCMGameAudio.playExclusive(audio, "tower");
        if (promise && promise.catch) promise.catch(() => {});
        return;
      }
      stopOtherGameAudio();
      audio.muted = !!window.BCMGameAudio?.isMuted?.();
      const promise = audio.play();
      if (promise && promise.catch) promise.catch(() => {});
    }

    function stopTowerAudio() {
      if (!towerAudio) return;
      try {
        towerAudio.pause();
        towerAudio.currentTime = 0;
      } catch (e) {}
    }

    function getSessionTowerSeed() {
      const candidate = Number(window.BCMWorldMission?.towerSeed ??
        window.BCMMiniSimSession?.locationSeeds?.tower);
      return Number.isSafeInteger(candidate) && candidate >= 0 && candidate <= 0xffffffff
        ? candidate >>> 0
        : makeSeed();
    }

    const localPair = document.createElement("label");
    localPair.className = "bcm-tower-local-pair";
    const join = document.createElement("input");
    join.type = "checkbox";
    localPair.append(join, " Второй игрок на этом экране");
    menu.querySelector(".bcm-tower-mode-buttons").after(localPair);
    let arrivalMode = null;
    function showArrivalMode() {
      if (!arrivalMode) return;
      arrivalMode = join.checked ? "multi" : "single";
      for (const button of modeButtons) button.hidden = button.dataset.towerMode !== arrivalMode;
      focusTowerMode(0);
    }
    join.addEventListener("change", showArrivalMode);
    function startMode(nextMode) {
      if (arrivalMode && arrivalMode !== nextMode) {
        join.checked = nextMode === "multi";
        showArrivalMode();
      }
      resetPlanetPreload();
      planetHandoffStarted = false;
      planetHandoffFailed = false;
      if (!frameHandle) frameHandle = requestAnimationFrame(frame);
      mode = nextMode === "multi" ? "multi" : "single";
      enableTowerTilt();
      // The OST normally started on tower.mp4's first actual playback frame.
      // Keep this as a fallback, but never restart an already playing track.
      if (!towerAudio || towerAudio.paused || towerAudio.ended) playTowerAudio();
      menu.hidden = true;
      mobile?.setAttribute("aria-hidden", "false");
      mobile?.querySelector(".bcm-tower-mobile-p2")?.toggleAttribute("hidden", mode !== "multi");
      root.classList.toggle("is-multi", mode === "multi");
      mobile?.classList.toggle("is-multi", mode === "multi");
      syncTowerInputHelp();

      try {
        buildTower(getSessionTowerSeed());
        gameStarted = true;
        requestAnimationFrame(() => {
          resize();
          renderViews();
        });
      } catch (error) {
        gameStarted = false;
        menu.hidden = false;
        status.textContent = "TOWER ERROR: " + (error?.message || "BUILD FAILED");
        console.error("BCM Tower startMode failed", error);
        return;
      }

      ascentMode = false;
      if (window.BCMMiniSimSession) window.BCMMiniSimSession.mode = mode;
      if (window.BCMWorldMission) window.BCMWorldMission.towerMode = mode;
      if (mode === "multi") {
        mobile?.classList.add("is-multi");
        status.textContent = "КТО ПЕРВЫМ СПУСТИТСЯ ВНИЗ?";
      } else {
        mobile?.classList.remove("is-multi");
        status.textContent = "ПОРА СПУСТИТЬСЯ ВНИЗ";
      }
      queuePlanetPreload();
    }

    function showMenu() {
      gameStarted = false;
      // Reuse the flight handoff. A standalone Tower still offers both modes.
      const mission = window.BCMWorldMission;
      const requested = mission?.towerMode || mission?.originShipSnapshot?.towerMode;
      arrivalMode = requested === "single" || requested === "multi" ? requested : null;
      localPair.hidden = !arrivalMode;
      join.checked = arrivalMode === "multi";
      for (const button of modeButtons) {
        const choice = button.dataset.towerMode;
        button.hidden = !!arrivalMode && choice !== arrivalMode;
        button.textContent = arrivalMode
          ? (choice === "multi" ? "НАЧАТЬ СПУСК ВДВОЁМ" : "НАЧАТЬ СПУСК")
          : choice.toUpperCase();
      }
      if (transition) transition.hidden = true;
      menu.hidden = false;
      restartButton.hidden = true;
      focusTowerMode(0);
      status.textContent = arrivalMode ? "ГОТОВ К СПУСКУ" : "ВЫБЕРИТЕ РЕЖИМ";
      if (modeEl) modeEl.textContent = "";

      // Build a preview behind the menu. This also starts loading the Tower
      // textures before SINGLE/MULTI is selected, so the handoff is visibly alive.
      if (!tower) {
        buildTower(getSessionTowerSeed());
      }
      requestAnimationFrame(() => {
        resize();
        renderViews();
      });
    }

    function stopTransition() {
      transition.hidden = true;
      transition.style.backgroundImage = "";
      transitionVideo.pause();
      transitionVideo.removeAttribute("src");
      transitionVideo.load();
      transitionVideo.style.opacity = "0";
      transitionStarted = false;
    }

    function helipadMarkerUrl() {
      const pool = assetPool("hMarkerPool");
      const first = pool.find((url) => /(?:^|\/)H1(?:\d*)\.png(?:[?#].*)?$/i.test(url));
      if (first) return first;
      if (pool.length) return pool[0];
      const landing = assetPool("landingPool");
      return landing.find((url) => /(?:^|\/)H1(?:\d*)\.png(?:[?#].*)?$/i.test(url)) || "";
    }

    function showEndLevelMarker() {
      const markerUrl = helipadMarkerUrl();
      if (!markerUrl) return;
      transition.hidden = false;
      transition.style.backgroundImage = 'url("' + markerUrl.replace(/"/g, '\\"') + '")';
      transition.style.backgroundPosition = "center";
      transition.style.backgroundSize = "contain";
      transition.style.backgroundRepeat = "no-repeat";
      transitionVideo.style.opacity = "0";
      window.clearTimeout(showEndLevelMarker.timer);
      showEndLevelMarker.timer = window.setTimeout(() => {
        transition.hidden = true;
        transition.style.backgroundImage = "";
      }, 2200);
    }

    function transitionUrl() {
      // Owner 24.11.2026: the landing plays at the Tower entry, before the menu. ONI CSS (Akenat since 30.11.2026,
      // the start) lands with tower.mp4 as before; a planet with its own landing film (Opus) plays
      // it here instead of a copy of the ONI CSS landing. Never a Mini-Sim portal clip.
      const id = landingPlanet();
      const own = id !== "akenat" && CONFIG.planetTransitions ? CONFIG.planetTransitions[id] : "";
      return String(own || CONFIG.transition || "");
    }

    function primeTransitionVideo() {
      const url = transitionUrl();
      if (!url || !transitionVideo) return false;
      const absolute = (value) => {
        try { return new URL(value, document.baseURI).href; } catch (e) { return String(value || ""); }
      };
      if (transitionVideo.getAttribute("src") && absolute(transitionVideo.getAttribute("src")) === absolute(url)) {
        return transitionVideo.readyState >= 2;
      }

      transitionVideo.muted = true;
      transitionVideo.defaultMuted = true;
      transitionVideo.setAttribute("muted", "");
      transitionVideo.setAttribute("playsinline", "");
      transitionVideo.setAttribute("webkit-playsinline", "");
      transitionVideo.playsInline = true;
      transitionVideo.preload = "auto";
      try { transitionVideo.fetchPriority = "high"; } catch (e) {}
      transitionVideo.src = url;
      transitionVideo.load();
      return transitionVideo.readyState >= 2;
    }

    function resolveLandingFirstFrame(success) {
      const callback = landingFirstFrameCallback;
      landingFirstFrameCallback = null;
      landingHandoffPending = false;
      if (typeof callback === "function") {
        try { callback(!!success); } catch (e) {}
      }
    }

    function triggerTransition() {
      if (transitionStarted) return false;
      const url = transitionUrl();
      if (!url) {
        status.textContent = "TOWER LANDING VIDEO MISSING · tower.mp4";
        transition.hidden = true;
        transition.style.backgroundImage = "";
        transitionVideo.style.opacity = "0";
        if (landingFirstFrameCallback) resolveLandingFirstFrame(false);
        return false;
      }

      transitionStarted = true;
      window.clearTimeout(showEndLevelMarker.timer);
      transition.hidden = true;
      transition.style.backgroundImage = "";
      transition.style.backgroundPosition = "";
      transition.style.backgroundSize = "";
      transition.style.backgroundRepeat = "no-repeat";
      transitionVideo.style.opacity = "0";
      transitionVideo.muted = true;
      transitionVideo.defaultMuted = true;
      transitionVideo.setAttribute("muted", "");
      transitionVideo.setAttribute("playsinline", "");
      transitionVideo.setAttribute("webkit-playsinline", "");
      transitionVideo.playsInline = true;
      transitionVideo.preload = "auto";
      try { transitionVideo.fetchPriority = "high"; } catch (e) {}

      let playRequested = false;
      const requestPlayback = () => {
        if (playRequested || !transitionStarted || transitionVideo.readyState < 2) return;
        playRequested = true;
        try { transitionVideo.currentTime = 0; } catch (e) {}
        const result = transitionVideo.play();
        if (result && result.catch) {
          result.catch(() => {
            playRequested = false;
            if (landingFirstFrameCallback) resolveLandingFirstFrame(false);
            transitionStarted = false;
            transition.hidden = true;
            transitionVideo.style.opacity = "0";
            status.textContent = "TOWER LANDING VIDEO READY · PLAY BLOCKED";
          });
        }
      };

      transitionVideo.onloadedmetadata = () => {
        try { transitionVideo.currentTime = 0; } catch (e) {}
      };
      transitionVideo.onloadeddata = requestPlayback;
      transitionVideo.oncanplay = requestPlayback;
      transitionVideo.onplaying = () => {
        if (!playRequested || !transitionStarted) return;

        // Both the transition and the Tower OST are tied to actual playback,
        // not merely loadeddata or the old H1 end-level marker.
        transition.style.backgroundImage = "";
        transition.hidden = false;
        transitionVideo.style.opacity = "1";
        playTowerAudio();

        if (landingHandoffPending && !landingFrameNotified) {
          landingFrameNotified = true;
          canvas.style.visibility = "";
          root.style.background = "";
          root.style.pointerEvents = "";
          document.querySelectorAll(".bcm-mini-sim").forEach((el) => {
            el.style.pointerEvents = "none";
          });
          resolveLandingFirstFrame(true);
        }
      };
      transitionVideo.onended = () => {
        stopTransition();
        showMenu();
      };
      transitionVideo.onerror = () => {
        stopTransition();
        if (landingFirstFrameCallback) resolveLandingFirstFrame(false);
        landingFrameNotified = false;
        landingHandoffPending = false;
        status.textContent = "TOWER LANDING VIDEO ERROR · tower.mp4";
        if (root) root.hidden = true;
      };

      const absolute = (value) => {
        try { return new URL(value, document.baseURI).href; }
        catch (e) { return String(value || ""); }
      };
      const currentSrc = transitionVideo.getAttribute("src");
      if (!currentSrc || absolute(currentSrc) !== absolute(url)) {
        transitionVideo.src = url;
        transitionVideo.load();
      }

      // If the first frame is already decoded, ask for playback now. The
      // overlay remains hidden until onplaying confirms the frame has started.
      if (transitionVideo.readyState >= 2) requestPlayback();
      return true;
    }

    function startNewTower() {
      if (!gameStarted) return;
      if (planetHandoffFailed && !ascentMode) {
        planetHandoffFailed = false;
        planetHandoffStarted = false;
        beginFirstPlanetHandoff();
        return;
      }
      resetPlanetPreload();
      ascentMode = false;
      planetHandoffStarted = false;
      if (transitionClose) transitionClose.hidden = false;
      buildTower(makeSeed());
      queuePlanetPreload();
      status.textContent = mode === "multi" ? "НОВАЯ ОБЩАЯ БАШНЯ" : "НОВЫЙ SEED";
      if (!frameHandle) frameHandle = requestAnimationFrame(frame);
    }

    function setAction(index, action, value) {
      if (!controls[index]) return false;
      return controls[index].touch(action === "interact" ? "activate" : action, value);
    }

    function clearControls(index) {
      if (controls[index]) controls[index].clear();
    }

    function towerInputSuppressed() {
      return planetHandoffStarted || !!root.hidden || !!root.closest("[hidden]") ||
        !!document.getElementById("bcm-hull-dive") ||
        !!document.getElementById("bcm-ring-platformer") ||
        !!document.getElementById("bcm-ring-transition");
    }

    window.addEventListener("keydown", (event) => {
      if (towerInputSuppressed()) {
        clearControls(0);
        clearControls(1);
        return;
      }
      if (event.code === "Escape") {
        clearControls(0);
        clearControls(1);
        mouseDown = false;
        if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
        return;
      }
      if (!gameStarted) {
        if (event.code === "Digit1") startMode("single");
        if (event.code === "Digit2") startMode("multi");
        return;
      }

      let handled = false;
      const indices = mode === "multi" ? [0, 1] : [0];
      indices.forEach((index) => {
        if (controls[index]?.key(event.code, true, event.repeat)) handled = true;
      });
      if (handled) event.preventDefault();
    });
    window.addEventListener("keyup", (event) => {
      if (towerInputSuppressed()) {
        clearControls(0);
        clearControls(1);
        return;
      }
      let handled = false;
      const indices = mode === "multi" ? [0, 1] : [0];
      indices.forEach((index) => {
        if (controls[index]?.key(event.code, false, false)) handled = true;
      });
      if (handled) event.preventDefault();
    });
    window.addEventListener("blur", () => {
      clearControls(0);
      clearControls(1);
      mouseDown = false;
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      clearControls(0);
      clearControls(1);
      mouseDown = false;
    });

    let mouseDown = false;
    let mousePlayer = 0;
    let dragPointer = null;
    const towerTilt = {
      enabled: false,
      bound: false,
      ready: false,
      calibrate: false,
      filtered: 0,
      neutral: 0,
      horizontal: 0
    };

    function towerTiltTurn() {
      return towerTilt.enabled ? towerTilt.horizontal : 0;
    }

    function bindTowerTilt() {
      towerTilt.calibrate = true;
      towerTilt.enabled = true;
      if (towerTilt.bound) return;
      window.addEventListener("deviceorientation", (event) => {
        const angleRaw = screen.orientation && typeof screen.orientation.angle === "number"
          ? screen.orientation.angle
          : (typeof window.orientation === "number" ? window.orientation : 0);
        const angle = ((angleRaw % 360) + 360) % 360;
        const beta = event.beta || 0;
        const gamma = event.gamma || 0;
        let horizontal = gamma;
        if (angle === 90) horizontal = -beta;
        else if (angle === 270) horizontal = beta;
        else if (angle === 180) horizontal = -gamma;
        towerTilt.filtered += (horizontal - towerTilt.filtered) * 0.34;
        if (!towerTilt.ready || towerTilt.calibrate) {
          towerTilt.neutral = towerTilt.filtered;
          towerTilt.ready = true;
          towerTilt.calibrate = false;
        }
        const delta = towerTilt.filtered - towerTilt.neutral;
        const dead = 2.0;
        const shaped = Math.abs(delta) <= dead ? 0 : clamp((delta - Math.sign(delta) * dead) / 11, -1, 1);
        towerTilt.horizontal = -shaped;
      }, true);
      towerTilt.bound = true;
    }

    function enableTowerTilt() {
      const orientation = window.DeviceOrientationEvent;
      if (orientation && typeof orientation.requestPermission === "function") {
        orientation.requestPermission().then((state) => {
          if (state === "granted") bindTowerTilt();
        }).catch(() => {});
        return;
      }
      bindTowerTilt();
    }

    root.addEventListener("pointerdown", (event) => {
      if (!gameStarted || event.pointerType !== "mouse" || event.target.closest("button, .bcm-tower-mobile")) return;
      mouseDown = true;
      dragPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, x0: event.clientX, y0: event.clientY };

      if (mode === "multi") {
        const rect = root.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        if (rect.width >= rect.height) mousePlayer = x > rect.width / 2 ? 1 : 0;
        else mousePlayer = y > rect.height / 2 ? 1 : 0;
      } else {
        mousePlayer = 0;
      }

      if (event.pointerType === "mouse") canvas.setPointerCapture?.(event.pointerId);
    });

    root.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "mouse") {
        mouseDown = false;
        dragPointer = null;
        return;
      }
      if (mouseDown && gameStarted && dragPointer && event.pointerId === dragPointer.id) {
        const dist = Math.hypot(event.clientX - dragPointer.x0, event.clientY - dragPointer.y0);
        if (dist < 16 && !event.target.closest("button, .bcm-tower-mobile")) {
          setAction(mousePlayer, "jump", true);
          setAction(mousePlayer, "jump", false);
        }
      }
      mouseDown = false;
      dragPointer = null;
    });

    root.addEventListener("pointercancel", () => {
      mouseDown = false;
      dragPointer = null;
    });

    root.addEventListener("pointermove", (event) => {
      if (!mouseDown || !gameStarted || !dragPointer || event.pointerId !== dragPointer.id) return;
      const dx = event.clientX - dragPointer.x;
      const dy = event.clientY - dragPointer.y;
      dragPointer.x = event.clientX;
      dragPointer.y = event.clientY;
      if (!dx && !dy) return;
      // Crew Core uses positive moveY for down; dragging up has a negative dy.
      controls[mousePlayer]?.analog(dx * 0.0065, dy * 0.015);
    });

    const pointerEventsAvailable = typeof window.PointerEvent === "function";
    mobile?.querySelectorAll("[data-tower-control]").forEach((button) => {
      if (!pointerEventsAvailable) return;
      const index = Number(button.dataset.towerPlayer || 0);
      const action = button.dataset.towerControl;
      const down = (event) => {
        event.preventDefault();
        event.stopPropagation();
        setAction(index, action, true);
      };
      const up = (event) => {
        event.preventDefault();
        event.stopPropagation();
        setAction(index, action, false);
      };
      button.addEventListener("pointerdown", down);
      button.addEventListener("pointerup", up);
      button.addEventListener("pointercancel", up);
      button.addEventListener("lostpointercapture", up);
      button.addEventListener("pointerleave", up);
    });

    function towerButtonAt(x, y) {
      const buttons = root.querySelectorAll("[data-tower-control]");
      for (const button of buttons) {
        if (button.closest("[hidden]")) continue;
        const rect = button.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;
        if (x >= rect.left - 16 && x <= rect.right + 16 && y >= rect.top - 16 && y <= rect.bottom + 16) return button;
      }
      return null;
    }

    const heldTowerTouches = new Map();
    // Old-browser fallback only. Modern Android/iOS use Pointer Events, so the
    // same finger no longer triggers both pointerdown and touchstart (two jumps).
    if (!pointerEventsAvailable) {
      root.addEventListener("touchstart", (event) => {
        if (!gameStarted) return;
        let used = false;
        for (const touch of event.changedTouches) {
          if (heldTowerTouches.size >= 3) break;
          const button = towerButtonAt(touch.clientX, touch.clientY);
          if (!button) continue;
          const index = Number(button.dataset.towerPlayer || 0);
          const action = button.dataset.towerControl;
          heldTowerTouches.set(touch.identifier, { index, action });
          setAction(index, action, true);
          used = true;
        }
        if (used) event.preventDefault();
      }, { capture: true, passive: false });
      const releaseTowerTouch = (event) => {
        for (const touch of event.changedTouches) {
          const held = heldTowerTouches.get(touch.identifier);
          heldTowerTouches.delete(touch.identifier);
          if (held) setAction(held.index, held.action, false);
        }
      };
      root.addEventListener("touchend", releaseTowerTouch, { capture: true });
      root.addEventListener("touchcancel", releaseTowerTouch, { capture: true });
    }

    // Mini Sim commits its Crew selection only when the player starts.
    // Refresh the Tower preview then, because boot() may already have built it
    // with fallback Crew before the selection existed.
    const refreshCrewPreview = () => {
      const synced = syncCrewSelectionFromMiniSim();
      if (!synced || !tower || gameStarted) return;
      try {
        buildTower(getSessionTowerSeed());
        requestAnimationFrame(() => {
          resize();
          renderViews();
        });
      } catch (error) {
        console.warn("Tower Crew preview refresh failed", error);
      }
    };
    window.addEventListener("bcm:minicrew-selection-changed", refreshCrewPreview);
    if (!inlineConfig.crewImage && !towerCrewSource()) window.BCMCrewCore?.defaultCrew?.().then((rows) => {
      if (!rows.length || towerCrewSource()) return;
      defaultPeople = rows.slice(0, 2);
      refreshCrewPreview();
    });

    let modeStartLock = 0;
    function focusTowerMode(index) {
      if (!modeButtons.length) return;
      if (arrivalMode) index = modeButtons.findIndex(b => b.dataset.towerMode === arrivalMode);
      towerMenuCursor=(index+modeButtons.length)%modeButtons.length;
      modeButtons.forEach((b,i)=>{const active=i===towerMenuCursor;b.classList.toggle("bcm-gamepad-focused",active);b.setAttribute("aria-current",active?"true":"false");});
      const c=modeButtons[towerMenuCursor];if(c&&typeof c.focus==="function"){try{c.focus({preventScroll:true});}catch(e){c.focus();}}
    }

    function pressTowerMode(nextMode) {
      const now = performance.now();
      if (now - modeStartLock < 700) return;
      modeStartLock = now;
      syncCrewSelectionFromMiniSim();
      startMode(nextMode);
    }
    function towerModeAt(x, y) {
      if (!menu || menu.hidden) return null;
      for (const button of modeButtons) {
        const rect = button.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 &&
            x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return button;
      }
      return null;
    }
    document.addEventListener("touchend", (event) => {
      const touch = event.changedTouches && event.changedTouches[0];
      if (!touch || gameStarted) return;
      const button = towerModeAt(touch.clientX, touch.clientY);
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      pressTowerMode(button.dataset.towerMode);
    }, true);
    document.addEventListener("click", (event) => {
      if (gameStarted) return;
      const button = towerModeAt(event.clientX, event.clientY);
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      pressTowerMode(button.dataset.towerMode);
    }, true);

    restartButton.addEventListener("click", startNewTower);

    transitionClose.addEventListener("click", () => {
      stopTransition();
      showMenu();
    });

    let lastInputHelpSignature = "";

    function syncTowerInputHelp(padCount) {
      let count=Math.max(0,Number(padCount)||0);
      if(padCount==null){try{count=[...(navigator.getGamepads?.()||[])].filter(p=>p&&p.connected).length;}catch(e){count=0;}}
      const coarse=!!window.matchMedia?.("(pointer: coarse)").matches;
      const kind=inputDevice?.now?.()?.kind ?? (count>0?"pad":coarse?"touch":"pointer");
      const activeKind=kind==="touch"&&!coarse?"pointer":kind;
      root.classList.toggle("has-gamepad", activeKind==="pad");
      root.dataset.towerHintKind=activeKind;
      const signature = (mode || "menu") + ":" + count + ":" + activeKind;
      if (signature === lastInputHelpSignature) return;
      lastInputHelpSignature = signature;

      const gamepadHelp = root.querySelector(".bcm-tower-help-gamepad");
      const menuGamepadHelp = root.querySelector(".bcm-tower-menu-help-gamepad");
      const touchHelp = root.querySelector(".bcm-tower-help-touch");

      const multiHelp = root.querySelector(".bcm-tower-help-multi");
      if (multiHelp && mode === "multi") {
        multiHelp.textContent = "Управление · P1: A/D + W/S + Space + E · P2: ←/→ + ↑/↓ + Right Ctrl + Right Shift";
      }
      let gamepadLine;
      if (mode === "multi") {
        if (count === 1) {
          gamepadLine = "Управление · P1: A/D + W/S + Space + E · P2 (геймпад): левый стик · A — прыжок · X — действие · Y — новый спуск";
        } else if (count >= 2) {
          gamepadLine = "Управление · P1/P2: левый стик — поворот/высота · A — прыжок · X — действие · Y — новый спуск";
        } else {
          gamepadLine = "Управление · P1: A/D + W/S + Space + E · P2: ←/→ + ↑/↓ + Right Ctrl + Shift";
        }
      } else {
        gamepadLine = "Управление · левый стик — поворот/высота · A — прыжок · X — действие · Y — новый спуск";
      }
      if (gamepadHelp) {
        gamepadHelp.textContent = gamepadLine;
        if(activeKind==="pad")flashControlHelp(gamepadHelp);
      }

      if(activeKind==="pointer")flashControlHelp(root.querySelector(mode==="multi"?".bcm-tower-help-multi":".bcm-tower-help-single"));
      if (menuGamepadHelp) {
        menuGamepadHelp.textContent = "Геймпад: левый стик — поворот/высота · A — прыжок · X — действие · Y — новый спуск. В MULTI: один геймпад — P2, два — P1/P2.";
      }
      if (touchHelp) {
        if(activeKind==="touch")flashControlHelp(touchHelp);
        touchHelp.textContent = mode === "multi"
          ? "Управление · P1: ◀ ▶ или наклон + ПРЫЖОК · P2: ◀ / ▶ + JET. Кто первым спустится вниз?"
          : "Управление · ◀ ▶ или наклон — поворот башни · ПРЫЖОК — джетпак";
      }
    }

    // Owner 24.11.2026: "информация по управлению, буквы забивают экран; достаточно дать время рассказать
    // по управлению, не надо постоянно". The control line shows for a few seconds, then fades.
    function flashControlHelp(el) {
      if (!el) return;
      el.style.transition = "opacity .6s ease";
      el.style.opacity = "1";
      window.clearTimeout(el.__bcmHelpTimer);
      el.__bcmHelpTimer = window.setTimeout(() => { el.style.opacity = "0"; }, 6000);
    }

    function pollGamepads() {
      // Menu navigation belongs to the Tower interface; character input is
      // normalized centrally by Crew Core below.
      const inputSuppressed = planetHandoffStarted || !!root.hidden || !!root.closest("[hidden]") ||
        !!document.getElementById("bcm-hull-dive") ||
        !!document.getElementById("bcm-ring-platformer") ||
        !!document.getElementById("bcm-ring-transition");
      if (inputSuppressed) {
        if (towerAudio && !towerAudio.paused) stopTowerAudio();
        clearControls(0);
        clearControls(1);
        edgeState.forEach((state) => {
          state.jump = false;
          state.interact = false;
          state.restart = false;
          state.menuUp = false;
          state.menuDown = false;
          state.menuLeft = false;
          state.menuRight = false;
        });
        return;
      }

      let pads=[];try{pads=[...(navigator.getGamepads?.()||[])];}catch(e){}
      const connectedPads = pads.filter((pad) => pad && pad.connected);
      syncTowerInputHelp(connectedPads.length);

      // Preserve Tower's established assignment: one pad in MULTI belongs to P2.
      const assignedPads = mode === "multi"
        ? (connectedPads.length > 1 ? [connectedPads[0], connectedPads[1]] : [null, connectedPads[0] || null])
        : [connectedPads[0] || null, null];

      if (!gameStarted) {
        controls.forEach((adapter) => adapter?.gamepad(null));
        const pad = connectedPads[0] || null;
        if (!pad) return;
        const axes = pad.axes || [];
        const button = (index) => !!(pad.buttons && pad.buttons[index] && pad.buttons[index].pressed);
        const up = button(12) || (axes[1] || 0) < -0.55;
        const down = button(13) || (axes[1] || 0) > 0.55;
        const left = button(14) || (axes[0] || 0) < -0.55;
        const right = button(15) || (axes[0] || 0) > 0.55;
        const now = performance.now();
        if (now - towerMenuNavAt > 180) {
          if (up && !edgeState[0].menuUp) { focusTowerMode(towerMenuCursor - 1); towerMenuNavAt = now; }
          else if (down && !edgeState[0].menuDown) { focusTowerMode(towerMenuCursor + 1); towerMenuNavAt = now; }
          else if (left && !edgeState[0].menuLeft) { focusTowerMode(towerMenuCursor - 1); towerMenuNavAt = now; }
          else if (right && !edgeState[0].menuRight) { focusTowerMode(towerMenuCursor + 1); towerMenuNavAt = now; }
        }
        const confirm = button(0), multiShortcut = button(1);
        if (confirm && !edgeState[0].jump) { const choice = modeButtons[towerMenuCursor]; if (choice) pressTowerMode(choice.dataset.towerMode); }
        if (multiShortcut && !edgeState[0].interact) pressTowerMode("multi");
        edgeState[0].jump = confirm;
        edgeState[0].interact = multiShortcut;
        edgeState[0].menuUp = up;
        edgeState[0].menuDown = down;
        edgeState[0].menuLeft = left;
        edgeState[0].menuRight = right;
        controls.forEach((adapter) => adapter?.gamepad(null));
        return;
      }

      for (let i = 0; i < 2; i += 1) {
        if (controls[i]) controls[i].gamepad(assignedPads[i] || null);
      }
    }
    let previousTime = performance.now();

    function frame(now) {
      frameHandle = 0;
      const dt = Math.min(0.034, Math.max(0.001, (now - previousTime) / 1000));
      previousTime = now;

      if (tower && !root.hidden) {
        if (gameStarted) {
          liftClock += dt * 1000;
          updateLiftMotion(liftClock);
          updateBirds(liftClock,dt);
          updateCreatures(dt);

          for (let i = 0; i < (mode === "multi" ? 2 : 1); i++) {
            updatePlayer(i, dt);
            awardFirstLanding(players[i]);
            updatePlayerVisual(i, dt);
          }

          updateHud();
        }

        renderViews();
      }

      if (!planetHandoffStarted) frameHandle = requestAnimationFrame(frame);
    }

    window.BCMTowerAPI = window.BCMTowerAPI || {};
    window.BCMTowerAPI.getFirstLanding = () => gameStarted && !ascentMode && mode === "single" &&
      players[0].firstLanding ? { ...players[0].firstLanding } : null;
    window.BCMTowerAPI.getNetPresence = () => {
      if (!gameStarted || !tower || towerInputSuppressed()) return null;
      const { x, y } = window.BCMDeepSpaceWarpGetNetFlightSector?.() || {};
      if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
      const player = players[0];
      const radial = player.radial || playerWallRadius;
      return {
        room: `tower-${x}-${y}-${tower.seed}`, scene, THREE,
        position: [Math.sin(player.angle) * radial, player.y + 1.2, Math.cos(player.angle) * radial],
        quaternion: [0, Math.sin(player.angle / 2), 0, Math.cos(player.angle / 2)]
      };
    };
    window.BCMTowerAPI.getCrewMatrix = () => window.BCMTowerCrewMatrix || null;
    // A local transition probe reads the actual handoff contract, never
    // invents the planet, seed or crew and never marks a player finished.
    if (["127.0.0.1", "localhost"].includes(location.hostname) &&
        new URLSearchParams(location.search).get("bcm_qa_transition_cycle") === "1") {
      window.BCMTowerAPI.getPlanetHandoffDetail = () => gameStarted && !ascentMode
        ? currentPlanetDetail(false) : null;
      // Stage only the final 0.68m of a fall; actual collision and finish run in frame().
      window.BCMTowerAPI.stageTransitionFinalDrop = (index, expectedAscent = false) => {
        if (!gameStarted || ascentMode !== expectedAscent || towerInputSuppressed() || !tower ||
            !Number.isInteger(index) || index < 0 || index >= (mode === "multi" ? 2 : 1)) return false;
        const exitLevel = ascentMode ? tower.levels - 1 : 0;
        const landing = [...tower.cells.values()].find(cell => cell.level === exitLevel && cell.object === "landing");
        const p = players[index];
        if (!landing || !p || p.finished || doorTransit[index]) return false;
        clearControls(index);
        p.angle = landing.sector * sectorWidth();
        p.radial = playerWallRadius;
        p.y = cellWorldY(landing) + 1.4;
        p.vy = 0;
        p.currentCell = null;
        p.liftRide = null;
        p.grounded = false;
        p.fallStartY = p.y;
        p.maxFallSpeed = 0;
        if (window.BCMCrewCore?.motion) p.parkour = window.BCMCrewCore.motion.state();
        return true;
      };
      window.BCMTowerAPI.getTransitionState = () => ({
        handoff: planetHandoffStarted, framePending: !!frameHandle,
        ascent: ascentMode, seed: tower?.seed, mode, levels: tower?.levels,
        finished: players.slice(0, mode === "multi" ? 2 : 1).map(p => !!p.finished),
        exitLevels: players.slice(0, mode === "multi" ? 2 : 1).map(p => p.finished ? p.currentCell?.level ?? null : null)
      });
    }
    window.BCMTowerAPI.getWallet = () => window.BCMiniCrewWallet || null;
    window.BCMTowerAPI.stopAudio = () => stopTowerAudio();
    // Ring reuses Tower's cached, alpha-cleaned Crew texture pipeline for its
    // 2D characters; it falls back to the source image if this texture is unavailable.
    window.BCMTowerAPI.makeCrewSpriteTexture = (url) =>
      assetTexture(String(url || ""), renderer, { cutout: true });
    // Called by Mini-Sim only when the ship approaches ONICSS. Do not fetch
    // tower.mp4 during the initial Starbase load.
    window.BCMTowerAPI.preloadLanding = () => primeTransitionVideo();
    window.BCMTowerAPI.planetLoadFailed = () => {
      if (!planetHandoffStarted || ascentMode) return false;
      planetHandoffFailed = true;
      return true;
    };
    window.BCMTowerAPI.enter = (options) => {
      // A hold left open on the flight would keep Tower's controls dead (towerInputSuppressed): close it first.
      try { if (window.BCMHullDive && typeof window.BCMHullDive.close === "function") window.BCMHullDive.close(); } catch (e) {}
      const deferHandoff = !!(options && options.deferHandoff);
      landedPlanet = null;
      applyPlanetBackground();
      root.hidden = false;
      root.style.zIndex = "1000001";
      if (deferHandoff) {
        // Tower remains visually and interactively transparent while the live
        // Mini-Sim scene keeps flying underneath the unready landing clip.
        root.style.pointerEvents = "none";
        root.style.background = "transparent";
        canvas.style.visibility = "hidden";
        transition.hidden = true;
        transitionVideo.style.opacity = "0";
      } else {
        root.style.pointerEvents = "";
        root.style.background = "";
        canvas.style.visibility = "";
        document.querySelectorAll(".bcm-mini-sim").forEach((el) => {
          el.style.pointerEvents = "none";
        });
      }
      menu.hidden = true;
      status.textContent = "LANDING VIDEO · PREPARING TOWER...";
      try {
        if (!tower || tower.sceneryPlanet !== landingPlanet()) buildTower(getSessionTowerSeed());
        else ensureTowerKit();
      } catch (error) {
        gameStarted = false;
        status.textContent = "TOWER ERROR: " + (error?.message || "BUILD FAILED");
        console.error("BCM Tower entry build failed", error);
        if (landingFirstFrameCallback) resolveLandingFirstFrame(false);
        if (deferHandoff) root.hidden = true;
        return false;
      }
      resize();
      renderViews();
      const started = triggerTransition();
      if (!started) {
        status.textContent = "tower.mp4 не найден рядом с ассетами башни";
        if (landingFirstFrameCallback) resolveLandingFirstFrame(false);
        if (deferHandoff) root.hidden = true;
        return false;
      }
      return true;
    };
    window.BCMTowerAPI.beginLanding = (onFirstFrame) => {
      landingFirstFrameCallback = typeof onFirstFrame === "function" ? onFirstFrame : null;
      landingHandoffPending = !!landingFirstFrameCallback;
      landingFrameNotified = false;
      return window.BCMTowerAPI.enter({ deferHandoff: landingHandoffPending });
    };
    window.BCMTowerAPI.beginAscent = (options = {}) => {
      applyPlanetBackground();
      const wantedSeed = Number(options.seed ?? window.BCMWorldMission?.towerSeed ?? seed);
      if (!Number.isSafeInteger(wantedSeed) || wantedSeed < 0 || wantedSeed > 0xffffffff) {
        status.textContent = "НЕ УДАЛОСЬ ВОССТАНОВИТЬ SEED TOWER";
        return false;
      }
      const requestedMode = options.mode || window.BCMWorldMission?.towerMode || window.BCMMiniSimSession?.mode;
      mode = requestedMode === "multi" ? "multi" : "single";
      ascentMode = true;
      resetPlanetPreload();
      planetHandoffFailed = false;
      planetHandoffStarted = false;
      transitionStarted = false;
      root.hidden = false;
      root.style.zIndex = "1000001";
      root.style.pointerEvents = "";
      root.style.background = "";
      canvas.style.visibility = "";
      menu.hidden = true;
      if (transition) transition.hidden = true;
      if (transitionVideo) transitionVideo.style.opacity = "0";
      mobile?.setAttribute("aria-hidden", "false");
      mobile?.querySelector(".bcm-tower-mobile-p2")?.toggleAttribute("hidden", mode !== "multi");
      root.classList.toggle("is-multi", mode === "multi");
      mobile?.classList.toggle("is-multi", mode === "multi");
      if (window.BCMWorldMission) window.BCMWorldMission.towerMode = mode;
      if (window.BCMMiniSimSession) {
        window.BCMMiniSimSession.mode = mode;
        window.BCMMiniSimSession.currentLocation = "tower-ascent";
        window.BCMMiniSimSession.locationSeeds = window.BCMMiniSimSession.locationSeeds || {};
        window.BCMMiniSimSession.locationSeeds.tower = wantedSeed >>> 0;
      }
      try {
        buildTower(wantedSeed >>> 0);
        for (let i = 0; i < 2; i += 1) {
          clearControls(i);
          doorTransit[i] = null;
          if (doorTransitLayers[i]) doorTransitLayers[i].hidden = true;
          if (i < (mode === "multi" ? 2 : 1)) resetPlayer(i, i === 0 ? -0.075 : 0.075);
          else players[i].finished = true;
        }
        gameStarted = true;
        restartButton.hidden = true;
        if (modeEl) modeEl.textContent = mode === "multi"
          ? "КОМАНДА ВОСХОДИТ ПО ТОМУ ЖЕ МАРШРУТУ"
          : "ВСТАНЬ НА H1 · ВЫХОД В КОСМОС";
        status.textContent = "ВОСХОЖДЕНИЕ · ТОТ ЖЕ SEED " + wantedSeed;
        const ascentClip = landingClip();
        if (transitionVideo && ascentClip) {
          const absolute = (value) => {
            try { return new URL(value, document.baseURI).href; } catch (e) { return String(value || ""); }
          };
          if (absolute(transitionVideo.getAttribute("src") || "") !== absolute(ascentClip)) {
            transitionVideo.preload = "auto";
            transitionVideo.src = ascentClip;
            transitionVideo.load();
          }
        }
        updateCrewMatrix();
        exposeCrewMatrix();
        resize();
        renderViews();
        playTowerAudio();
        if (!frameHandle) frameHandle = requestAnimationFrame(frame);
        return true;
      } catch (error) {
        gameStarted = false;
        status.textContent = "ОШИБКА ВОСХОЖДЕНИЯ: " + (error?.message || "TOWER BUILD FAILED");
        console.error("BCM Tower ascent failed", error);
        return false;
      }
    };
    // The embedding loader hides Tower on handoff. Evict GPU uploads and
    // batches, preserve the decoded session kit for zero-request reentry.
    new MutationObserver(() => {
      if(root.hidden)suspendTowerKit();
      else ensureTowerKit();
    }).observe(root,{attributes:true,attributeFilter:["hidden"]});

    if (new URLSearchParams(location.search).get("bcm_qa_tower_final_drop") === "1") {
      window.BCMTowerAPI.stageFinalDrop = () => {
        if (!gameStarted || ascentMode || towerInputSuppressed() || mode !== "single") return false;
        const landing = [...tower.cells.values()].find(cell => cell.level === 0 && cell.object === "landing");
        if (!landing) return false;
        const player = players[0];
        player.angle = landing.sector * sectorWidth();
        player.radial = playerWallRadius;
        player.y = cellWorldY(landing) + 1.4;
        player.vy = 0;
        player.currentCell = null;
        player.liftRide = null;
        player.grounded = false;
        player.fallStartY = player.y;
        return true;
      };
    }
    // Read-only QA snapshot and same-renderer PNG, enabled only for the probe.
    if(new URLSearchParams(location.search).get("bcm_qa_tower_glb")==="1"){
      // QA-only atlas contact sheet: one renderer, no cloned textures or geometry.
      window.BCMTowerAPI.glbContactSheet = () => {
        if(!kitMaterial||root.hidden)return null;
        const review=new THREE.Scene();
        review.background=new THREE.Color(0x050b14);
        review.add(new THREE.HemisphereLight(0xffffff,0x61778b,1.3));
        const lamp=new THREE.DirectionalLight(0xffffff,1.6);lamp.position.set(3,6,10);review.add(lamp);
        const camera=new THREE.OrthographicCamera(-6,6,4,-4,.1,40);
        camera.position.set(0,0,15);camera.lookAt(0,0,0);
        const paths=[];
        for(const [path,geometry] of kitTemplates){
          const i=paths.length;paths.push(path);
          const size=geometry.boundingBox.getSize(new THREE.Vector3());
          const center=geometry.boundingBox.getCenter(new THREE.Vector3());
          const group=new THREE.Group(),mesh=new THREE.Mesh(geometry,kitMaterial);
          mesh.position.copy(center).multiplyScalar(-1);group.add(mesh);
          group.scale.setScalar(1.45/Math.max(size.x,size.y,size.z,1e-6));
          group.rotation.set(.55,.32,0);
          group.position.set(-5+(i%6)*2,3-Math.floor(i/6)*2,0);review.add(group);
        }
        try{
          renderer.setScissorTest(false);
          renderer.setViewport(0,0,Math.max(1,root.clientWidth),Math.max(1,root.clientHeight));
          renderer.clear(true,true,true);renderer.render(review,camera);
          return {paths,png:renderer.domElement.toDataURL("image/png")};
        }finally{renderViews();}
      };
      // The 3D pilots; stage = side of a slab (1 or -1) puts player 1 in the air beside its edge, ready to grab it.
      window.BCMTowerAPI.crewEvidence = (stage = 0) => {
        if (stage) {
          const p = players[0];
          const slab = [...tower.cells.values()].filter((c) => c.surface === "platform" && c.object === "none" || c.surface === "platform" && !c.object)
            .find((c) => c.level > 4 && c.level < tower.levels - 4 && [0, 1, 2].every((d) => [-1, 0, 1].every((l) => (!d && !l) || !tower.cells.get((c.level + l) + ":" + wrapSector(c.sector - stage * d, tower.sectors)))));
          if (!slab) return null;
          p.radial = playerWallRadius; p.hang = null; p.ledgeRegrab = 0; p.knockUntil = 0;
          p.angle = slab.sector * sectorWidth(); // the ledge is read from the slab itself, below
          const ledge = towerLedgePlatform(p, slab), scale = (window.BCMCrewCore.crewSize(playerCrewProfiles[0]?.species) || 1) * 2.15 / 1.8;
          p.angle = ((stage > 0 ? ledge.minX : ledge.maxX) - stage * 0.4 * scale) / playerWallRadius;
          p.y = ledge.y + ledgeFeet - 1.1 * scale; p.vy = -0.5; p.grounded = false; p.currentCell = null;
          p.fallStartY = p.y; p.maxFallSpeed = 0;
        }
        return [0, 1].map((i) => {
          const p = players[i], body = playerSolids[i]?.body, model = body?.model;
          const out = { card: playerSolids[i]?.card || "", solid: !!model?.visible, flat: !!playerSprites[i]?.visible, grounded: p.grounded, hang: !!p.hang, pulling: !!p.hang?.pulling };
          if (!model) return out;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          out.height = box.max.y - box.min.y; out.feet = box.min.y - (p.y - 0.12);
          out.knee = body.joints.shin_L?.rotation.x; out.turn = angleDelta(model.rotation.y, p.angle);
          if (p.hang) out.wrists = ["R", "L"].map((s) => {
            const at = body.joints["hand_" + s].getWorldPosition(new THREE.Vector3());
            const along = angleDelta(Math.atan2(at.x, at.z), p.hang.edgeX / playerWallRadius) * playerWallRadius;
            return [along, at.y - p.hang.top];
          });
          return out;
        });
      };
      window.BCMTowerAPI.jetEvidence = (give = 0) => {
        const p = players[0];
        if (give) p.jetCharges = give;
        return { jetCharges: p.jetCharges, airJumpsUsed: p.parkour?.airJumpsUsed || 0, vy: p.vy, grounded: p.grounded };
      };
      window.BCMTowerAPI.liftEvidence = () => {
        const lifts = platformMeshes.filter((m) => m.userData.cell?.surface === "lift");
        const hazards = { ice: 0, lava: 0, plain: 0 };
        for (const m of lifts) hazards[m.userData.cell.liftHazard || "plain"]++;
        return { total: lifts.length, loaded: lifts.filter((m) => m.userData.liftModelLoaded).length, hazards,
          models: [...new Set(lifts.map((m) => m.userData.liftModel))].sort() };
      };
      // Creatures on the route; meet(i) puts player 1 beside creature i (probe only).
      window.BCMTowerAPI.creatureEvidence = (meet = -1) => {
        if (meet >= 0 && creatures[meet]) {
          const c = creatures[meet], f = creatureFrame(c.cell), p = players[0];
          p.angle = f.angle; p.y = f.floor + 0.02; p.vy = 0; p.grounded = true; p.currentCell = c.cell; p.knockUntil = 0;
        }
        return { planet: landingPlanet(), total: creatures.length,
          kinds: creatures.map((c) => c.kind), levels: creatures.map((c) => c.cell.level),
          textured: !!creatureTexture?.image, visible: creatures.filter((c) => c.mesh.visible).length,
          down: creatures.filter((c) => c.down > 0).length, status: status.textContent,
          player: { y: players[0].y, grounded: players[0].grounded, knocked: performance.now() < (players[0].knockUntil || 0) } };
      };
      window.BCMTowerAPI.surfaceEvidence = () => {
        const surfaces = {};
        for (const mesh of platformMeshes) {
          const kind = mesh.userData.cell.surface;
          const top = mesh.material?.[2]?.map;
          if (!top || surfaces[kind]) continue;
          surfaces[kind] = { name: top.name, side: mesh.material?.[0]?.map?.name, width: top.image?.width, height: top.image?.height,
            png: top.image?.toDataURL?.("image/png") };
        }
        const { calls, triangles, textureMemory } = window.BCMTowerAPI.glbEvidence();
        const vertices = wallMesh.geometry.attributes.position;
        const ridgeRadii = [];
        for (let i = 0; i < vertices.count; i++) {
          const distance = Math.hypot(vertices.getX(i), vertices.getZ(i));
          if (distance > 0.01) ridgeRadii.push(distance);
        }
        return { surfaces, calls, triangles, textureMemory,
          wall: { name: wallMesh.name, shell: tower.shell, map: String(wallMesh.userData.shellUrl || ""), minRadius: Math.min(...ridgeRadii), maxRadius: Math.max(...ridgeRadii),
            caps: wallCapMeshes.length } };
      };
      window.BCMTowerAPI.glbEvidence = (capture=false) => {
        renderViews();
        const p=players[0], m=platformMeshes.find(m=>m.userData.cell===p.currentCell);
        const models=platformMeshes.filter(m=>m.geometry.userData.towerGLB);
        const visibleBatches=kitBatches.filter(m=>m.visible);
        const staticModels=models.filter(m=>m.userData.cell.surface!=="lift");
        const noRaycast=staticModels.every(m=>{const hits=[];m.raycast({},hits);return hits.length===0;});
        const bytes=[...kitTemplates.values()].reduce((sum,g)=>sum+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0),0);
        return {seed,settled:kitSettled,kitPreview:towerKitPreview,templates:kitTemplates.size,models:models.length,
          distinctTreads:platformMeshes.filter(m=>Array.isArray(m.material)&&m.material[2]?.map!==m.material[0]?.map&&m.material[2]!==m.material[3]).length,
          boxes:platformMeshes.filter(m=>!m.geometry.userData.towerGLB).length,
          hidden:root.hidden,kitSuspended,templateBytes:bytes,proceduralTextures:towerCanvasTextures.size,liftTextures:liftTextures.size,
          atlasSource:[...kitSourceAudit.entries()].map(([path,a])=>({path,...a})),
          atlasFlags:kitAtlas?{flipY:kitAtlas.flipY,srgb:towerAtlasSRGB(kitAtlas),encoding:kitAtlas.encoding??null,colorSpace:kitAtlas.colorSpace??null,threeRevision:THREE.REVISION,sampler:towerAtlasSampler(kitAtlas),materialShared:kitMaterial?kitMaterial.map===kitAtlas:null,width:kitAtlas.image?.width,height:kitAtlas.image?.height}:null,
          staticCount:staticModels.length,staticHidden:staticModels.every(m=>!m.visible&&!m.matrixAutoUpdate),staticNoRaycast:noRaycast,
          restored:platformMeshes.filter(m=>!m.geometry.userData.towerGLB).every(m=>m.matrixAutoUpdate&&m.visible),
          batches:visibleBatches.length,wallModules:kitWallCount,failures:{...kitFailures},atlas:kitAtlas?1:0, calls:renderer.info.render.calls,
          triangles:renderer.info.render.triangles,geometryMemory:renderer.info.memory.geometries,
          textureMemory:renderer.info.memory.textures,player:{y:p.y,grounded:p.grounded,cellY:m?.position.y,
            top:m?.geometry.boundingBox?.max.y,level:p.currentCell?.level,sector:p.currentCell?.sector},
          sample:models.slice(0,10).map(m=>({path:m.geometry.userData.towerGLB,type:m.geometry.type,top:m.geometry.boundingBox.max.y})),
          png:capture&&!root.hidden?renderer.domElement.toDataURL("image/png"):undefined};
      };
    }
    window.BCMTowerAPI.mount = (targetRoot) => {
      if (targetRoot && targetRoot !== root) {
        root.hidden = false;
      }
      requestAnimationFrame(() => {
        resize();
        renderViews();
      });
      return root;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);

    // The landing clip is deliberately not fetched on page boot. Mini-Sim calls
    // preloadLanding() when the ship enters the ONICSS approach radius.
    const autostart = root.dataset.bcmTowerAutostart !== "0";
    if (autostart) {
      status.textContent = "LANDING VIDEO...";
      menu.hidden = true;
      triggerTransition();
    } else {
      status.textContent = "TOWER STANDBY";
      // The embedded Tower sits hidden behind Starbase. Building its preview
      // here would start many texture requests and compete with startup media.
      // Mini-Sim opens it only when the ship approaches ONICSS.
      if (!root.classList.contains("bcm-tower-embedded")) showMenu();
    }
    setInterval(pollGamepads, 60);
    frameHandle = requestAnimationFrame(frame);
  }

  function bootAll() {
    document.querySelectorAll(".bcm-tower").forEach(boot);
  }

  function waitForThree() {
    loadScript(THREE_URL).then(() => {
      // Optional visual kit: a failed/missing loader never blocks the original Tower.
      if (window.THREE.GLTFLoader || !CONFIG.gltfLoaderUrl) return;
      let timer;
      return Promise.race([
        loadScript(CONFIG.gltfLoaderUrl, () => !!window.THREE.GLTFLoader),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Tower GLTF loader timeout")), 5000); })
      ]).catch(() => {}).finally(() => clearTimeout(timer));
    }).then(bootAll).catch((error) => {
      document.querySelectorAll(".bcm-tower-status").forEach((el) => {
        el.textContent = "ERROR: " + error.message;
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", waitForThree, { once: true });
  } else {
    waitForThree();
  }
})();
