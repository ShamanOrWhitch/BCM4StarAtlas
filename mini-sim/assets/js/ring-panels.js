/*
 * BCMRingPanels — a Ring cell as a comic panel: a small destructible-looking
 * mini-location (owner 19-20.11.2026, IDEA-024, mini-sim/RING_REDESIGN.md).
 *
 * Pure maths, no THREE: deep-space-warp.js draws what this returns.
 *   buildPanel(seed, cell, { half, height, run }) -> {
 *     cols, rows, grid,            // grid: rows strings, top row first; "." open,
 *                                  //   B brick, M metal, C crate, R barrel, S floor spikes
 *     chunks, kind, carved,        // chunk names; carved = the fallback was needed
 *     half, height, platforms: [{ minX, maxX, y }], spikes: [{ minX, maxX }] }
 * x runs from -half (left door) to +half (right door), y from the floor (0).
 *
 * Three 6 x 4 chunks side by side, each maybe mirrored. Every panel is checked
 * door to door with the Ring jump (walk, fall, up one block, across four open
 * columns); after 12 rerolls the lower two rows are carved open. `run` changes
 * every Ring entry, so the panels are rebuilt for each run.
 */
(function (root) {
  "use strict";

  var COLS = 18;
  var ROWS = 6;
  var SOLID = { B: true, M: true, C: true, R: true };

  // Rows top to bottom; the lowest row stands on the floor.
  var CHUNKS = {
    open: ["......", "......", "......", "......"],
    crates: ["......", "......", "....C.", "..C.CC"],
    bunker: ["......", "......", ".BBBB.", "CB..B."],
    stairs: ["......", "....MM", "...BMM", "..CBMM"],
    pit: ["......", "......", "......", "MSSSSM"],
    cage: ["......", "..MMM.", ".BM.M.", "CBMRM."],
    barrels: ["......", "......", "...R..", "..RRR."],
    ledges: ["......", "BB....", "....BB", "...C.."],
    tower: ["...M..", "..BM..", ".BBM..", "CBBMS."],
    spikes: ["......", "......", ".BB...", "CBBSS."],
    // Traps (owner 20.11, genre of precise platformers): K crumbling plates,
    // T floor spikes on a timer. The crossing never relies on them.
    crumble: ["......", "..KK..", "KK..KK", "...SS."],
    timed: ["......", "......", "......", "..TTT."],
    gauntlet: ["......", "......", ".KKKK.", "TT..TT"],
    // Slicers (owner 23.11.2026, Prince of Persia's chompers): G — jaws at floor level that
    // snap shut on a beat; you pass between snaps.
    blades: ["......", "......", "......", ".G..G."],
    mill: ["......", "..BB..", "......", "G.KK.G"]
  };
  var NAMES = Object.keys(CHUNKS);

  function seeded(seed) {
    var s = (Number(seed) >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cellSeed(seed, cell, run) {
    var c = cell || {};
    var h = (Number(seed) >>> 0) ^ 0x5bd1e995;
    [c.x, c.y, c.z, run].forEach(function (v) {
      h = Math.imul(h ^ ((Number(v) || 0) + 0x9e3779b9), 0x85ebca6b) >>> 0;
      h ^= h >>> 13;
    });
    return h >>> 0;
  }

  function mirror(rows) {
    return rows.map(function (r) { return r.split("").reverse().join(""); });
  }

  /** grid[top..bottom] -> cell char at column c, row r counted from the floor. */
  function makeAt(grid) {
    return function (c, r) {
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return ".";
      return grid[ROWS - 1 - r][c];
    };
  }

  // Body collision against solid tiles; touching an edge is not penetration.
  // Crumbling plates remain one-way surfaces, owned by the live platform list.
  function panelBodyBlocked(grid,left,x,y,body) {
    if(!grid?.length)return false;
    const eps=.00001,w=body.halfWidth,h=body.height;
    const c0=Math.max(0,Math.floor(x-left-w+eps)),c1=Math.min(grid[0].length-1,Math.floor(x-left+w-eps));
    const r0=Math.max(0,Math.floor(y+eps)),r1=Math.min(grid.length-1,Math.floor(y+h-eps));
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)
      if(SOLID[grid[grid.length-1-r][c]])return true;
    return false;
  }
  // Owner 24.12.2026: "я к нему прилипаю и всё, не могу от него отлипнуть". A body that did get into a tile must
  // always come out: the nearest free place, sideways or up before down, never through the floor or the walls.
  function freePanelBody(grid,left,x,y,body) {
    if(!panelBodyBlocked(grid,left,x,y,body))return {x,y,moved:false};
    const right=left+grid[0].length,inside=v=>v-body.halfWidth>=left-.00001&&v+body.halfWidth<=right+.00001;
    for(let d=.02;d<=3;d+=.02)
      for(const [dx,dy] of [[-d,0],[d,0],[0,d],[-d,d],[d,d],[0,-d]])
        if(inside(x+dx)&&y+dy>=0&&!panelBodyBlocked(grid,left,x+dx,y+dy,body))return {x:x+dx,y:y+dy,moved:true};
    return {x,y,moved:false};
  }
  /** Do the feet stand on this platform? The body is wider than its centre line: a pilot half over an edge still
   * stands, else he drops into the side of the block. A whisker less than the body, so a wall beside him is no floor. */
  function panelSupports(platform,x,body) {
    const pad=platform.cellPanel&&!platform.crumble&&body?Math.max(0,body.halfWidth-.002):0;
    return !platform.gone&&x>=platform.minX-pad&&x<=platform.maxX+pad;
  }
  /** The wall right beside the body: -1 left, 1 right, 0 none. It must cover the middle of the body, so a crate
   * at knee height or a ledge overhead is no wall to kick from. */
  function panelWallBeside(grid,left,x,y,body,facing) {
    const middle={halfWidth:body.halfWidth,height:body.height*.35},at=y+body.height*.35;
    const wall=side=>panelBodyBlocked(grid,left,x+side*.06,at,middle);
    const first=facing<0?-1:1;
    return wall(first)?first:wall(-first)?-first:0;
  }
  // Axis-separated sweep, refined at first contact. No tunnelling through a
  // one-tile wall on a slow frame, and no full-frame rollback at the edge.
  function sweepPanelBody(grid,left,x,y,delta,axis,body) {
    if(!Number.isFinite(delta)||!delta)return {value:axis==="x"?x:y,blocked:false};
    const from=axis==="x"?x:y;
    const blockedAt=v=>panelBodyBlocked(grid,left,axis==="x"?v:x,axis==="y"?v:y,body);
    if(blockedAt(from))return {value:from,blocked:true};
    const steps=Math.max(1,Math.ceil(Math.abs(delta)/.08));
    let last=from;
    for(let n=1;n<=steps;n++){
      const next=from+delta*n/steps;
      if(!blockedAt(next)){last=next;continue;}
      let lo=last,hi=next;
      for(let i=0;i<12;i++){const mid=(lo+hi)*.5;if(blockedAt(mid))hi=mid;else lo=mid;}
      return {value:lo,blocked:true};
    }
    return {value:from+delta,blocked:false};
  }

  // A conservative geometric witness with the tallest supported Crew body.
  // This is not a browser playthrough. It rejects nominal graph jumps whose
  // actual arc intersects a solid tile, and checks both travel directions.
  function physicalPanelRoute(grid,opts={}){
    const width=grid[0].length,rows=grid.length,body={halfWidth:.36,height:1.91};
    const g=opts.dense?27:21,v=opts.dense?8.2:8.8;
    const tile=(x,y)=>grid[rows-1-y]?.[x]||".";
    const stand=(c,h)=>c>=0&&c<width&&h>=0&&h<rows&&
      (h===0||SOLID[tile(c,h-1)])&&
      !(h===0&&"ST".includes(tile(c,0)))&&!panelBodyBlocked(grid,0,c+.5,h,body);
    const clear=(x,y)=>!panelBodyBlocked(grid,0,x,y,body);
    const jump=(c,h,nc,nh)=>{
      const disc=v*v-2*g*(nh-h);
      if(disc<0)return false;
      const duration=(v+Math.sqrt(disc))/g,dx=nc-c;
      for(const delay of [0,.12,.24]){
        if(duration-delay<.12||Math.abs(dx)/(duration-delay)>7.2)continue;
        let ok=true;
        const steps=Math.max(2,Math.ceil(duration*40));
        for(let k=1;k<steps;k++){
          const t=duration*k/steps,x=c+.5+dx*Math.max(0,(t-delay)/(duration-delay));
          const y=h+v*t-g*t*t*.5;
          if(!clear(x,y)){ok=false;break;}
        }
        if(ok)return duration;
      }
      return 0;
    };
    const targets=opts.hatch?[0,Math.floor(width/2),width-1]:[0,width-1];
    const graph=new Map(),costs=new Map(),stands=[];
    for(let c=0;c<width;c++)for(let h=0;h<rows;h++)if(stand(c,h))stands.push([c,h]);
    for(const [c,h] of stands){
      const edges=[];graph.set(c+","+h,edges);
      for(const [nc,nh] of stands){
        if(nc===c||Math.abs(nc-c)>4)continue;
        const walk=nh===h&&Math.abs(nc-c)===1&&clear((c+nc)/2+.5,h);
        const cost=walk?1/6:jump(c,h,nc,nh);
        if(cost){edges.push(nc+","+nh);costs.set(c+","+h+">"+nc+","+nh,cost);}
      }
    }
    // How long the crossing takes at an easy run: seconds from floor column a to floor column b, for each pair.
    if(opts.times)return opts.times.map(([a,b])=>{
      const best=new Map([[a+",0",0]]),queue=[a+",0"];
      for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])||[]){
        const t=best.get(queue[i])+costs.get(queue[i]+">"+next);
        if(!(best.get(next)<=t)){best.set(next,t);queue.push(next);}
      }
      return best.get(b+",0")??Infinity;
    });
    for(const start of targets){
      const key=start+",0";if(!graph.has(key))return false;
      const seen=new Set([key]),queue=[key];
      for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])||[])
        if(!seen.has(next)){seen.add(next);queue.push(next);}
      if(!targets.every(c=>seen.has(c+",0")))return false;
    }
    return true;
  }

  function crossable(grid) {
    var at = makeAt(grid);
    var solid = function (c, r) { return r < 0 ? true : !!SOLID[at(c, r)]; };
    var stand = function (c, h) {
      return c >= 0 && c < COLS && h >= 0 && h <= ROWS - 2 && solid(c, h - 1) &&
        !solid(c, h) && !solid(c, h + 1) && !(h === 0 && (at(c, 0) === "S" || at(c, 0) === "T"));
    };
    if (!stand(0, 0)) return false;
    var seen = { "0,0": true };
    var queue = [[0, 0]];
    while (queue.length) {
      var cur = queue.shift();
      var c = cur[0], h = cur[1];
      if (c === COLS - 1 && h === 0) return true;
      var push = function (nc, nh) {
        var k = nc + "," + nh;
        if (!seen[k] && stand(nc, nh)) { seen[k] = true; queue.push([nc, nh]); }
      };
      [-1, 1].forEach(function (d) {
        push(c + d, h);
        for (var nh = h - 1; nh >= 0; nh -= 1) {
          var clear = true;
          for (var r = nh; r <= h + 1; r += 1) if (solid(c + d, r)) clear = false;
          if (!clear) break;
          push(c + d, nh);
        }
        for (var dist = 1; dist <= 4; dist += 1) {
          var open = true;
          for (var k = 1; k < dist; k += 1) if (solid(c + d * k, h + 1) || solid(c + d * k, h + 2)) open = false;
          if (!open || h + 3 > ROWS) break;
          for (var th = 0; th <= h + (dist <= 2 ? 1 : 0); th += 1) push(c + d * dist, th);
        }
      });
    }
    return false;
  }

  function assemble(rand) {
    var picks = [];
    var rows = ["", "", "", ""];
    for (var i = 0; i < 3; i += 1) {
      var name = NAMES[Math.floor(rand() * NAMES.length)];
      var part = CHUNKS[name];
      if (rand() < 0.5) part = mirror(part);
      picks.push(name);
      for (var r = 0; r < 4; r += 1) rows[r] += part[r];
    }
    // Two empty rows on top (headroom under the ceiling), the chunks below.
    var grid = ["." .repeat(COLS), ".".repeat(COLS)].concat(rows);
    // The doors and the spot where the pilot steps in (1.6 m from the door): the two
    // outer columns on each side stay open for the lower two rows.
    grid = grid.map(function (row, i) {
      if (i < ROWS - 2) return row;
      return ".." + row.slice(2, COLS - 2) + "..";
    });
    return { grid: grid, chunks: picks };
  }

  function carve(grid) {
    // Fallback: clear the lower two rows (blocks and spikes) into a plain walk.
    return grid.map(function (row, i) { return i >= ROWS - 2 ? ".".repeat(COLS) : row; });
  }

  function surfaces(grid, half) {
    var at = makeAt(grid);
    var platforms = [];
    for (var r = 0; r < ROWS - 1; r += 1) {
      var start = -1;
      for (var c = 0; c <= COLS; c += 1) {
        var top = c < COLS && SOLID[at(c, r)] && !SOLID[at(c, r + 1)];
        if (top && start < 0) start = c;
        if (!top && start >= 0) {
          platforms.push({ minX: start - half, maxX: c - half, y: r + 1 });
          start = -1;
        }
      }
    }
    var runs = function (test) {
      var out = [];
      var from = -1;
      for (var x = 0; x <= COLS; x += 1) {
        var on = x < COLS && test(x);
        if (on && from < 0) from = x;
        if (!on && from >= 0) { out.push({ minX: from - half, maxX: x - half }); from = -1; }
      }
      return out;
    };
    var spikes = runs(function (x) { return at(x, 0) === "S"; });
    var traps = runs(function (x) { return at(x, 0) === "T"; }).map(function (t) {
      return { kind: "timed", minX: t.minX, maxX: t.maxX };
    });
    // Slicers: one per G column, a 2.0 s beat with a 0.4 s snap; neighbours are offset so
    // two in a row are not shut together.
    for (var gc = 0; gc < COLS; gc += 1) {
      if (at(gc, 0) !== "G") continue;
      traps.push({ kind: "slicer", minX: gc - half, maxX: gc + 1 - half, col: gc, period: 2.0, closed: 0.4, phase: (gc * 0.37) % 2.0 });
    }
    // Crumbling plates: each plate cell is its own platform, so one can fall alone.
    for (var pr = 0; pr < ROWS - 1; pr += 1) {
      for (var pc = 0; pc < COLS; pc += 1) {
        if (at(pc, pr) !== "K") continue;
        var plate = { minX: pc - half, maxX: pc + 1 - half, y: pr + 1, crumble: true, col: pc, row: pr };
        platforms.push(plate);
        traps.push({ kind: "crumble", minX: plate.minX, maxX: plate.maxX, y: plate.y, col: pc, row: pr });
      }
    }
    return { platforms: platforms, spikes: spikes, traps: traps };
  }

  var LABEL = {
    open: "ПУСТОШЬ", crates: "ЯЩИКИ", bunker: "БУНКЕР", stairs: "ЛЕСТНИЦА", pit: "ЯМА",
    cage: "КЛЕТКА", barrels: "БОЧКИ", ledges: "УСТУПЫ", tower: "ВЫШКА", spikes: "ШИПЫ",
    crumble: "ОСЫПЬ", timed: "ЗУБЬЯ", gauntlet: "ПОЛОСА", blades: "РУБИЛА", mill: "МЕЛЬНИЦА", pendulum: "МАЯТНИК", gate: "РЕШЁТКА"
  };

  /** Is a slicer shut at time t (seconds)? Shut for `closed` s at the start of each beat. */
  function slicerClosedAt(trap, t) {
    var p = ((Number(t) || 0) + trap.phase) % trap.period;
    return p < trap.closed;
  }

  // Pendulum (IDEA-056 step 5): a blade on a rod over the middle of the panel. At the ends of its swing it is
  // above a standing pilot, so you run under it; low in the middle it can be jumped. It never reaches the floor
  // of the two outer thirds, where the pilot waits.
  var PENDULUM = { pivotY: 3.8, length: 2.7, radius: 0.35, swing: 1.15, period: 2.8 };
  /** The blade at time t (seconds): its centre in panel x and y, and the angle of the rod. */
  function pendulumAt(trap, t) {
    var angle = trap.swing * Math.sin(((Number(t) || 0) + trap.phase) * Math.PI * 2 / trap.period);
    return { x: trap.x + Math.sin(angle) * trap.length, y: trap.pivotY - Math.cos(angle) * trap.length, angle: angle };
  }
  /** Does the blade touch a body standing at x, y (feet)? The rod itself does not hurt. */
  function pendulumHits(trap, t, x, y, body) {
    var at = pendulumAt(trap, t);
    var dx = at.x - Math.max(x - body.halfWidth, Math.min(x + body.halfWidth, at.x));
    var dy = at.y - Math.max(y, Math.min(y + body.height, at.y));
    return dx * dx + dy * dy < trap.radius * trap.radius;
  }
  /** Some panels without a hatch get a pendulum: the middle third is emptied for its swing. The roll has its own
   * random stream, so every other panel stays as it was. */
  function hangPendulum(built, seed, cell, o, routeOpts) {
    var rand = seeded(cellSeed(seed, cell, o.run) ^ 0x7e4d1);
    if (rand() >= 0.3) return null;
    var grid = built.grid.map(function (row) { return row.slice(0, 6) + "......" + row.slice(12); });
    if (!crossable(grid) || !physicalPanelRoute(grid, routeOpts)) return null;
    built.grid = grid;
    built.chunks = [built.chunks[0], "pendulum", built.chunks[2]];
    var reach = Math.sin(PENDULUM.swing) * PENDULUM.length + PENDULUM.radius;
    return Object.assign({ kind: "pendulum", x: 0, minX: -reach, maxX: reach, phase: rand() * PENDULUM.period }, PENDULUM);
  }

  // Gate and plates (IDEA-056 step 5): bars in the middle of the panel, a pressure plate by each door. A pilot on a
  // plate holds the bars up; once he steps off they stay up for `open` seconds and then come down. That time is
  // the panel's own route from the plate past the bars with a reserve, so the run can always be made.
  var GATE = { height: 3, halfWidth: 0.12, rise: 9, fall: 2.2, plate: 0.5 };
  function hangGate(built, seed, cell, o, routeOpts) {
    var rand = seeded(cellSeed(seed, cell, o.run) ^ 0x3c6ef);
    if (rand() >= 0.25) return null;
    var grid = built.grid.map(function (row, i) {
      return row.slice(0, 6) + (i < ROWS - GATE.height ? "..MM.." : "......") + row.slice(12);
    });
    if (!crossable(grid)) return null;
    // From either plate past the bars, and door to door both ways.
    var times = physicalPanelRoute(grid, Object.assign({}, routeOpts, { times: [[1, 10], [COLS - 2, 7], [0, COLS - 1], [COLS - 1, 0]] }));
    if (!times.every(isFinite)) return null;
    var route = Math.max(times[0], times[1]);
    built.grid = grid;
    built.chunks = [built.chunks[0], "gate", built.chunks[2]];
    var blades = grid[ROWS - 1].split("G").length - 1;
    var half = COLS / 2;
    return Object.assign({ kind: "gate", x: 0, minX: -GATE.halfWidth, maxX: GATE.halfWidth, plates: [1.5 - half, half - 1.5],
      route: route, open: 0.6 + route * 1.35 + blades * 0.6 }, GATE);
  }
  /** One frame of the bars. state: { bottom, hold } (bottom of the bars above the floor, seconds left open);
   * bodies: { x, y, grounded, halfWidth, height } in panel x. The bars never come down through a pilot. */
  function gateStep(trap, state, dt, bodies) {
    var pressed = bodies.map(function (b) {
      return b.grounded && b.y < 0.05 ? trap.plates.findIndex(function (x) { return Math.abs(b.x - x) < trap.plate + b.halfWidth * 0.5; }) : -1;
    }).filter(function (i) { return i >= 0; });
    state.hold = pressed.length ? trap.open : Math.max(0, state.hold - dt);
    if (state.hold > 0) state.bottom = Math.min(trap.height, state.bottom + trap.rise * dt);
    else {
      var floor = 0;
      bodies.forEach(function (b) {
        var top = b.y + b.height;
        if (Math.abs(b.x - trap.x) < trap.halfWidth + b.halfWidth && top <= state.bottom + 0.001) floor = Math.max(floor, top);
      });
      state.bottom = Math.max(floor, state.bottom - trap.fall * dt);
    }
    state.pressed = pressed;
    return state;
  }
  /** Where a body moving from x0 to x1 gets to: the bars stop it unless it passes under them. */
  function gateStop(trap, state, x0, x1, y, body) {
    if (y + body.height <= state.bottom + 0.001 || y >= trap.height) return x1;
    var reach = trap.halfWidth + body.halfWidth, left = trap.x - reach, right = trap.x + reach;
    if (x0 <= left) return Math.min(x1, left);
    if (x0 >= right) return Math.max(x1, right);
    return x0 < trap.x ? Math.min(x1, x0) : Math.max(x1, x0); // already in the bars: only outwards
  }

  var horizontal=["xp","xn","zp","zn"];
  var opposite={xp:"xn",xn:"xp",zp:"zn",zn:"zp"};
  function panelDoors(open,route,incoming,side){
    var dirs=horizontal.filter(d=>open&&open[d]);
    var wanted=dirs.includes(route)?route:null, back=dirs.includes(incoming)?incoming:null;
    var other=d=>dirs.find(x=>x!==d)||null;
    if(back){
      var next=wanted&&wanted!==back?wanted:other(back);
      return side==="right"?{left:next,right:back}:{left:back,right:next};
    }
    var right=wanted||dirs[0]||null;
    return {left:dirs.includes(opposite[right])?opposite[right]:other(right),right:right};
  }
  function cyclePanelDoor(open,doors,side){
    var choices=horizontal.filter(d=>open[d]&&d!==doors[side==="left"?"right":"left"]);
    if(!choices.length)return doors;
    return Object.assign({},doors,{[side]:choices[(choices.indexOf(doors[side])+1)%choices.length]});
  }
  function doorContact(x,y,half,side){
    return (side==="left"?-x:x)>=half-.4&&y>=-.08&&y<=.55;
  }
  function hatchContact(x,y,hatch,grounded){
    return !!hatch&&!!grounded&&Math.abs(x-hatch.x)<=.85&&Math.abs(y-hatch.y)<=.18;
  }
  function panelHatch(panel){
    if(panel&&panel.flight){
      var i=panel.flight.islands[0];
      return {x:(i.minX+i.maxX)/2,y:i.y};
    }
    return {x:0,y:0};
  }
  function buildPanel(seed, cell, opts) {
    var o = opts || {};
    var half = COLS / 2;
    var rand = seeded(cellSeed(seed, cell, o.run));
    var built = null;
    const centerArrival = Boolean(o.entry || cell?.open?.yp || cell?.open?.yn);
    const routeOpts = { dense: cell?.astralMode === 'dense', hatch: centerArrival };
    for (var attempt = 0; attempt < 24; attempt += 1) {
      var tryIt = assemble(rand);
      if (centerArrival) {
        // P1 starts at the hatch center and P2 starts 1.4 m to the left.
        // Keep the entire vertical shaft clear, not only the floor: an
        // arriving/jumping pilot must not hit an overhead crate or girder.
        tryIt.grid = tryIt.grid.map(row =>
          row.slice(0, half - 2) + "..." + row.slice(half + 1));
      }
      if (crossable(tryIt.grid)&&physicalPanelRoute(tryIt.grid,routeOpts)) { built = tryIt; built.carved = false; break; }
      built = tryIt;
      built.carved = true;
    }
    if (built.carved) {
      built.grid=carve(built.grid);
      // Retain overhead scenery where possible; last resort must have a
      // verified continuous ground route, including the central hatch.
      if(!physicalPanelRoute(built.grid,routeOpts))built.grid=built.grid.map(row=>row.replace(/[BMCR]/g,'.'));
    }
    const pendulum = centerArrival ? null : hangPendulum(built, seed, cell, o, routeOpts);
    var surf = surfaces(built.grid, half);
    const gate = centerArrival || pendulum ? null : hangGate(built, seed, cell, o, routeOpts);
    if (gate) surf = surfaces(built.grid, half);
    if (pendulum || gate) surf.traps.push(pendulum || gate);
    return {
      cols: COLS, rows: ROWS, grid: built.grid, chunks: built.chunks,
      kind: built.chunks.join("+"),
      label: built.chunks.map(function (n) { return LABEL[n] || n; }).join(" · "),
      carved: !!built.carved,
      half: half, height: Number(o.height) || ROWS,
      platforms: surf.platforms, spikes: surf.spikes, traps: surf.traps
    };
  }

  // ---- Flight panel (owner 23.11.2026) ------------------------------------------------
  // A purple cell is crossed on the jet, Balloon / DOS Jetpack style: a pit between two
  // door pads, energy gates whose gap drifts up and down, spikes under the ceiling, a
  // rest island and bubbles. One press (+impulse) a second about balances gravity, so the
  // crossing has a pulse (~62 BPM, RING_PIG_BOSS_ARC.md). x is panel-local (-half..+half).
  // The impulse ADDS to the vertical speed (a press while falling only slows the fall), as
  // in Balloon; the purple-cell jet (max(0, vy) + 4.1) made every press a 2 m hop.
  // Owner 24.11.2026: the jet is held, not tapped — thrust while the button is down, fuel burns
  // per second (a full tank ≈ 5 s of thrust). Holding about half the time hovers.
  var FLIGHT = { gravity: 3.0, thrust: 6.2, burn: 20, maxRise: 2.4, impulse: 3.0, cost: 12, bubble: 34, airSpeed: 3.0 };

  // Shared by live controls and the crossing search.
  function flightVelocity(v, input, dt, F) {
    var cap = F.airSpeed, target = Math.max(-1, Math.min(1, Number(input) || 0)) * cap;
    v = Math.max(-cap, Math.min(cap, Number(v) || 0));
    var delta = (Math.abs(target) < Math.abs(v) ? 7 : 9) * Math.max(0, dt);
    return v + Math.max(-delta, Math.min(delta, target - v));
  }

  // Sweep the body over the overlapping interval of a moving gate.
  function flightGateHit(gate, x0, y0, x1, y1, t0, t1, margin) {
    var half = (gate.width + 0.7) / 2, dx = x1 - x0, lo = 0, hi = 1;
    if (Math.abs(dx) < 1e-9) {
      if (Math.abs(x0 - gate.x) > half) return false;
    } else {
      var a = (gate.x - half - x0) / dx, b = (gate.x + half - x0) / dx;
      lo = Math.max(0, Math.min(a,b)); hi = Math.min(1, Math.max(a,b));
      if (lo > hi) return false;
    }
    var m = margin || 0;
    // Short physics steps need only endpoints and midpoint; subdivide long sweeps.
    var n = Math.max(2, Math.ceil(Math.abs(t1-t0)*32));
    for (var i=0;i<=n;i++) {
      var f=lo+(hi-lo)*i/n, y=y0+(y1-y0)*f;
      var gap=flightGapAt(gate,t0+(t1-t0)*f);
      if (y < gap.y0+m || y+1.7 > gap.y1-m) return true;
    }
    return false;
  }

  // A hostile balloon drifts beside one door of the pit (IDEA-056 step 6, Balloon style): feet
  // from above pop it, any other touch throws the pilot back. The way past it never needs a pop.
  function balloonAt(b, t) {
    var a = (Number(t) || 0) * Math.PI * 2 / b.period + b.phase;
    return { x: b.x + Math.sin(a) * b.ampX, y: b.y + Math.sin(a * 2) * b.ampY };
  }

  /** The body (0.7 x 1.7 m) moves from feet height y0 to x1, y1 in t0..t1: "pop", "bump" or null. */
  function balloonTouch(b, t0, t1, y0, x1, y1, margin) {
    var r = b.radius + (margin || 0);
    if (Math.abs(x1 - b.x) > b.ampX + r + 0.35) return null;
    var c = balloonAt(b, t1);
    var dx = Math.max(0, Math.abs(x1 - c.x) - 0.35);
    var dy = c.y - Math.max(y1, Math.min(y1 + 1.7, c.y));
    if (dx * dx + dy * dy >= r * r) return null;
    var was = balloonAt(b, t0);
    return y0 >= was.y + b.radius * 0.3 && y1 - y0 < c.y - was.y ? "pop" : "bump";
  }

  function makeFlight(rand, half, height, calm) {
    var pit = { minX: -half + 2.5, maxX: half - 2.5 };
    var ceilingY = height - 0.6;
    var count = rand() < 0.5 ? 2 : 3;
    var gates = [];
    var base = 2.4 + rand() * 0.6;
    for (var i = 0; i < count; i += 1) {
      var span = pit.maxX - pit.minX;
      // Gates about evenly spread, the next gap at most 0.45 m off the last one.
      var x = pit.minX + span * (i + 1) / (count + 1) + (rand() - 0.5) * 0.3;
      if (i > 0) base = Math.max(2.3, Math.min(3.1, base + (rand() - 0.5) * 0.9));
      gates.push({
        x: Math.round(x * 10) / 10, width: 0.8, gap: 3.2,
        base: calm ? 2.7 : base, amp: calm ? 0 : 0.15 + rand() * 0.25,
        period: 3.0 + rand() * 1.0, phase: rand() * Math.PI * 2,
        ceilingY: ceilingY
      });
    }
    // A rest island between the first two gates, a bubble over it and one on each pad.
    var ix = (gates[0].x + gates[1].x) / 2;
    var islands = [{ minX: ix - 0.8, maxX: ix + 0.8, y: 1.2 }];
    var bubbles = [{ x: ix, y: 2.4 }, { x: -half + 1.4, y: 1.2 }, { x: half - 1.4, y: 1.2 }];
    // The balloon keeps clear of the door pad and of the gate next to it.
    var right = rand() < 0.5, last = gates[count - 1];
    var bx0 = right ? last.x + 1.1 : pit.minX + 0.8, bx1 = right ? pit.maxX - 0.8 : gates[0].x - 1.1;
    var balloon = {
      x: (bx0 + bx1) / 2, y: 1.2 + rand() * 0.3, radius: 0.42,
      ampX: calm ? 0 : Math.max(0, Math.min(0.7, (bx1 - bx0) / 2)), ampY: calm ? 0 : 0.12,
      period: 5 + rand() * 1.5, phase: rand() * Math.PI * 2, bounce: 2.4, refill: 20, drain: 10, respawn: 8
    };
    return {
      balloon: balloon, pit: pit, gates: gates, islands: islands, bubbles: bubbles, ceilingY: ceilingY,
      gravity: FLIGHT.gravity, thrust: FLIGHT.thrust, burn: FLIGHT.burn, impulse: FLIGHT.impulse, maxRise: FLIGHT.maxRise,
      cost: FLIGHT.cost, bubble: FLIGHT.bubble, airSpeed: FLIGHT.airSpeed
    };
  }

  /**
   * Is there a clean crossing, door pad to door pad, entering at time t0? A search over
   * what a player does every 0.25 s: press the jet or not, fly at 0 / 1.5 / 3 m/s (wait on
   * the pad, hover, go). The body keeps 0.15 m off the gate edges and the ceiling spikes.
   * Returns { ok, presses } (presses of the found crossing).
   */
  function flightCrossable(panel, t0, opts) {
    var o = opts || {};
    var F = panel.flight, half = panel.half;
    var W = 0.7, H = 1.7, M = 0.15, DT = 0.25, SUB = 4, h = DT / SUB;
    var dir = o.direction < 0 ? -1 : 1;
    var frontier = [{ x: dir * (-half + 1), y: 0, vx: 0, vy: 0, fuel: o.fuel === undefined ? 100 : o.fuel, taken: 0, presses: 0 }];
    var speeds = [0, 1.5, F.airSpeed];
    var beam = o.beam || 150; // states kept per step
    for (var step = 0; step < 64; step += 1) {
      var next = new Map();
      for (var si = 0; si < frontier.length; si += 1) {
        var s0 = frontier[si];
        for (var press = 0; press < (o.noJet ? 1 : 2); press += 1) {
          for (var sp = 0; sp < speeds.length; sp += 1) {
            var s = { x: s0.x, y: s0.y, vx: s0.vx, vy: s0.vy, fuel: s0.fuel, taken: s0.taken, presses: s0.presses };
            // press = the jet held through this 0.25 s step (thrust and burn per substep).
            if (press) {
              if (s.fuel <= 0) continue;
              s.presses += 1;
            }
            var dead = false;
            for (var k = 0; k < SUB && !dead; k += 1) {
              var t = (Number(t0) || 0) + step * DT + (k + 1) * h;
              var px = s.x, py = s.y;
              s.vx = flightVelocity(s.vx, dir * speeds[sp] / F.airSpeed, h, F);
              s.x += s.vx * h;
              if (press && s.fuel > 0) {
                s.vy = Math.min(F.maxRise, s.vy + F.thrust * h);
                s.fuel = Math.max(0, s.fuel - F.burn * h);
              }
              s.vy -= F.gravity * h;
              s.y += s.vy * h;
              var inPit = s.x > F.pit.minX && s.x < F.pit.maxX;
              if (s.y <= 0 && !inPit) { s.y = 0; if (s.vy < 0) s.vy = 0; }
              for (var ii = 0; ii < F.islands.length; ii += 1) {
                var isl = F.islands[ii];
                if (s.vy <= 0 && py >= isl.y && s.y <= isl.y && s.x >= isl.minX && s.x <= isl.maxX) { s.y = isl.y; s.vy = 0; }
              }
              if (s.y < -0.5 || s.y + H > F.ceilingY - 0.05) { dead = true; break; }
              for (var gi = 0; gi < F.gates.length; gi += 1) {
                var g = F.gates[gi];
                // A step that stays clear of the gate's x range cannot touch it.
                if (Math.min(px, s.x) > g.x + (g.width + W) / 2 + 1e-6 || Math.max(px, s.x) < g.x - (g.width + W) / 2 - 1e-6) continue;
                if (flightGateHit(g, px, py, s.x, s.y, t-h, t, M)) { dead = true; break; }
              }
              if (!dead && F.balloon && balloonTouch(F.balloon, t-h, t, py, s.x, s.y, 0.1)) { dead = true; break; }
              for (var bi = 0; bi < F.bubbles.length; bi += 1) {
                var b = F.bubbles[bi];
                if (!(s.taken & (1 << bi)) && Math.abs(s.x - b.x) < 0.75 && Math.abs(s.y + 0.9 - b.y) < 0.95) {
                  s.taken |= 1 << bi; s.fuel = Math.min(100, s.fuel + F.bubble);
                }
              }
            }
            if (dead) continue;
            if (dir * s.x >= half - 1) return { ok: true, presses: s.presses };
            // One number per cell of the search; vy stays inside -32..31 cells (a fall from the ceiling is under 7 m/s).
            var key = (((Math.round(s.x / 0.4) + 64) * 128 + Math.round(s.y / 0.2) + 8) * 64 + Math.round(s.vy / 0.4) + 32) * 128
              + (Math.round(s.vx / 0.75) + 8) * 8 + s.taken;
            var known = next.get(key);
            if (!known || known.fuel < s.fuel) next.set(key, s);
          }
        }
      }
      frontier = Array.from(next.values());
      if (!frontier.length) return { ok: false, presses: 0 };
      if (frontier.length > beam) {
        frontier.sort(function (a, b) { return dir * (b.x - a.x) || (b.fuel - a.fuel); });
        frontier.length = beam;
      }
    }
    return { ok: false, presses: 0 };
  }

  var FLIGHT_ENTRIES = [0, 1.1, 2.2, 3.3]; // entry moments checked (the gates are periodic)

  // A crossing found by the narrow search is a real one, and it costs a fifth of the wide search.
  // Only a room the narrow search cannot cross is searched wide, so no good room is rerolled.
  function flightOpen(panel, t0, direction) {
    return flightCrossable(panel, t0, { direction: direction, beam: 30 }).ok || flightCrossable(panel, t0, { direction: direction }).ok;
  }

  function buildFlightPanel(seed, cell, opts) {
    var o = opts || {};
    var half = COLS / 2;
    var height = Number(o.height) || ROWS;
    var rand = seeded(cellSeed(seed, cell, o.run) ^ 0x2f1e33);
    var panel = null;
    // Like the block panels: reroll against sampled entry moments in both directions; the
    // last resort is a calm panel (gates that do not move).
    for (var attempt = 0; attempt < 6 && !panel; attempt += 1) {
      var tryIt = { half: half, flight: makeFlight(rand, half, height, attempt === 5) };
      if (FLIGHT_ENTRIES.every(function (t0) { return flightOpen(tryIt, t0, t0 < 2 ? 1 : -1); })) panel = tryIt;
    }
    if (!panel) panel = { half: half, flight: makeFlight(rand, half, height, true) };
    var F = panel.flight;
    return {
      cols: COLS, rows: ROWS, grid: null, chunks: ["flight"], kind: "flight",
      label: "ПРОПАСТЬ · ТОЛЬКО ДЖЕТПАК", carved: false, half: half, height: height,
      platforms: F.islands.map(function (s) { return { minX: s.minX, maxX: s.maxX, y: s.y, island: true }; }),
      spikes: [], traps: [], flight: F
    };
  }

  /** The open gap of a gate at time t (seconds): { y0, y1 }. */
  function flightGapAt(gate, t) {
    var c = gate.base + Math.sin((Number(t) || 0) * Math.PI * 2 / gate.period + gate.phase) * gate.amp;
    var h = gate.gap / 2;
    c = Math.max(0.4 + h, Math.min(gate.ceilingY - h, c));
    return { y0: c - h, y1: c + h };
  }

  /** True where a flight panel has no floor (panel-local x). */
  function flightPitAt(panel, x) {
    var f = panel && panel.flight;
    return !!f && x > f.pit.minX && x < f.pit.maxX;
  }

  root.BCMRingPanels = {
    buildPanel: buildPanel, cellSeed: cellSeed, crossable: crossable, CHUNKS: CHUNKS,
    panelBodyBlocked: panelBodyBlocked, sweepPanelBody: sweepPanelBody, freePanelBody, panelSupports, panelWallBeside, physicalPanelRoute:physicalPanelRoute,
    panelDoors,cyclePanelDoor,doorContact,hatchContact,panelHatch,
    slicerClosedAt: slicerClosedAt, pendulumAt: pendulumAt, pendulumHits: pendulumHits, gateStep: gateStep, gateStop: gateStop,
    buildFlightPanel: buildFlightPanel, flightGapAt: flightGapAt, flightPitAt: flightPitAt, flightCrossable: flightCrossable, flightVelocity: flightVelocity, flightGateHit: flightGateHit, balloonAt: balloonAt, balloonTouch: balloonTouch, FLIGHT: FLIGHT
  };
})(typeof window !== "undefined" ? window : globalThis);
