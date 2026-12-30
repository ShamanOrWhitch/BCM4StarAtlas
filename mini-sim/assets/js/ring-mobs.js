/*
 * BCMRingMobs — the pig mobs of the Ring cells. Owner 24.11.2026 (BUG-028): "мобы не проработаны";
 * the cells held 0.7 x 0.9 m boxes that all walked the same way. The looks are the owner's sheet
 * art/ring-bosses/pig-mobs-sheet.png (cut into assets/ring-bosses/mobs.webp by tools/ring-mobs/cut.mjs),
 * and each look moves its own way.
 *
 * Pure maths, no THREE: ring-platformer.js draws the mob and applies the damage.
 *
 *   const mob = BCMRingMobs.create(kind, { offset, dir, limit, astral });
 *   const out = mob.step(dt, { targetOffset, targetY, near });   // offsets from the cell centre, metres
 *   out = { kind, state, offset, y, facing, flash, hurts, box: { x0, x1, y0, y1 } }  (y from the floor)
 *   out.hazards = [{ kind: "puddle" | "shell", x0, x1, y0, y1 }] — what hurts besides the body.
 *   mob.hit(fromOffset) — one laser hit from that side; true when the mob is down.
 *
 * Attacks (owner 25.11.2026 "Атаки мобов"), each after a tell, in a bounded zone, with an answer:
 *   toxic  — leaves poison puddles (ankle high, about a metre; they dry up): jump over them. Wounded or in sight
 *            of a pilot it dives into its own pool (IDEA-155), swims under the floor as a trail of bubbles, and
 *            leaps out of a new pool that boils for 0.8 s first: step off the bubbles, then shoot.
 *            Its weapon is a lobbed glob of acid: it swells for 0.6 s, spits where the pilot stands, the glob leaves a
 *            puddle: walk out from under the arc. With nobody in sight it idles: breathes, looks round, bubbles.
 *   tank   — stops and aims 0.6 s, then a shell flies along the floor: jump it.
 *   spiky  — the back is all spikes: a shot from behind glances off; shoot it in the face.
 *   angel  — hovers 0.5 s over a pilot below, swoops to the floor, climbs back: step aside.
 *
 * Kinds, in the order of the sheet (row by row):
 *   base     — walks.                          spiky    — walks slowly, two hits.
 *   ice      — slides fast, glides past a turn. toxic    — waddles, two laser shots.
 *   drill    — revs when the pilot is ahead, then charges across the cell and sticks.
 *   tank     — crawls, three hits.             spider   — hangs under the ceiling, drops on the pilot.
 *   angel    — flies in waves.                 amethyst — walks, three hits.
 * Numbers are first-pass values for playtest, not final tuning.
 */
(function (root) {
  "use strict";

  var KINDS = ["base", "spiky", "ice", "toxic", "drill", "tank", "spider", "angel", "amethyst"];
  var SPEC = {
    base: { speed: 1.7, hp: 1, height: 1.0 },
    spiky: { speed: 1.3, hp: 2, height: 1.05 },
    ice: { speed: 3.0, hp: 1, height: 1.0, slide: true },
    toxic: { speed: 1.1, hp: 4, height: 1.1 },
    drill: { speed: 1.0, hp: 2, height: 1.0, charge: 5.4 },
    tank: { speed: 0.7, hp: 3, height: 1.1 },
    spider: { speed: 1.4, hp: 1, height: 1.0, hang: 3.6 },
    angel: { speed: 1.5, hp: 1, height: 1.0, fly: true },
    amethyst: { speed: 1.2, hp: 3, height: 1.05 }
  };
  // Each pig's rectangle in assets/ring-bosses/mobs.webp, [x0, y0, x1, y1] with y from the top
  // (printed by tools/ring-mobs/cut.mjs); the feet stand on the rectangle's bottom edge.
  var ART = [
    [0.006, 0.0247, 0.3273, 0.3275],
    [0.3398, 0.0062, 0.6602, 0.3275],
    [0.6781, 0.0062, 0.9886, 0.3275],
    [0.0099, 0.3395, 0.3234, 0.6608],
    [0.3394, 0.3551, 0.6606, 0.6608],
    [0.6727, 0.3405, 0.994, 0.6608],
    [0.006, 0.6992, 0.3273, 0.9941],
    [0.3394, 0.6895, 0.6606, 0.9941],
    [0.6834, 0.6729, 0.9832, 0.9941]
  ];
  var ASPECT = ART.map(function (r) { return (r[2] - r[0]) / (r[3] - r[1]); });

  var ACID_FALL = 14;

  function kindAt(index) {
    var n = Math.abs(Math.floor(Number(index) || 0)) % KINDS.length;
    return KINDS[n];
  }

  // Swept local body/line tests shared by all creatures and shells.
  function clearBody(solid,x,y,half,height){
    if(typeof solid!=="function")return true;
    for(var i=-1;i<=1;i++)if(solid(x+i*half,y+.04,y+height*.85-.02))return false;
    return true;
  }
  function sweepBody(solid,x0,y0,x1,y1,half,height){
    var steps=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/.12)),x=x0,y=y0;
    for(var i=1;i<=steps;i++){
      var nx=x0+(x1-x0)*i/steps,ny=y0+(y1-y0)*i/steps;
      if(!clearBody(solid,nx,ny,half,height))return {x:x,y:y,blocked:true};
      x=nx;y=ny;
    }
    return {x:x,y:y,blocked:false};
  }
  function lineClear(solid,x0,y0,x1,y1){
    return !sweepBody(solid,x0,y0-.04,x1,y1-.04,.03,.1).blocked;
  }
  function create(kind, opts) {
    if (KINDS.indexOf(kind) < 0) kind = "base";
    var o = opts || {};
    var spec = SPEC[kind];
    var limit = Number(o.limit) || 2.15;
    var chargeLimit = Math.max(limit, Number(o.chargeLimit) || 6.5);
    var astral = !!o.astral;
    // The acid lob needs a floor all round: the Ring rooms ask for it, a Tower ledge does not.
    var spits = !!o.spit;
    var s = {
      kind: kind, hp: spec.hp, state: kind === "spider" ? "hang" : kind === "angel" ? "fly" : "walk",
      offset: Number(o.offset) || 0, dir: Number(o.dir) < 0 ? -1 : 1, v: 0,
      y: kind === "spider" ? spec.hang : 0, t: 0, clock: 0, flash: 0, phase: (Number(o.phase) || 0),
      puddles: [], shells: [], nextPuddle: 1.0, cooldown: 1.0, glance: 0, stagger: 0, recoil: 0, sink: 0, diveCooldown: 2.5, spitCooldown: 0.9, calm: 0, diveTo: 0, wantDive: false,
      home: Number(o.offset)||0, alert:0, rest:0, lastSeen:null, pursuitAge:0, shellId:0, placed:false
    };
    var height = spec.height;
    var width = height * ASPECT[KINDS.indexOf(kind)];

    function go(state) { s.state = state; s.t = 0; }
    function patrol(speed, d, lim) {
      var before=s.offset;
      s.offset += s.dir * speed * d;
      if (s.offset > lim && s.dir>0) { s.offset = Math.max(lim,before); s.dir = -1; }
      if (s.offset < -lim && s.dir<0) { s.offset = Math.min(-lim,before); s.dir = 1; }
    }

    // IDEA-155, owner 26.12.2026: "чтобы нырнул в лужу с зелёной кислотой с пузыриками".
    function pour(x) {
      s.puddles.push({ x: x, age: 0, pool: true });
      if (s.puddles.length > 3) s.puddles.shift();
    }
    // Where it comes up: at the pilot if he is in reach along this floor, else away from its own pool.
    function diveGoal(solid, tx, known) {
      var reach = function (x) {
        x = Math.max(-chargeLimit, Math.min(chargeLimit, x));
        return sweepBody(solid, s.offset, 0, x, 0, width * .4, height).x;
      };
      var best = known ? reach(Math.max(s.offset - 4.5, Math.min(s.offset + 4.5, tx))) : s.offset;
      if (Math.abs(best - s.offset) >= 1.15) return best;
      var a = reach(s.offset + s.dir * 2.6), b = reach(s.offset - s.dir * 2.6);
      return Math.abs(a - s.offset) >= Math.abs(b - s.offset) ? a : b;
    }

    function step(dt, input) {
      var d = Math.max(0, Math.min(0.1, Number(dt) || 0));
      var inp = input || {};
      var near = !!inp.near && Number.isFinite(inp.targetOffset);
      var tx = Number(inp.targetOffset) || 0;
      var ty = Number(inp.targetY) || 0;
      var solid=inp.solidAt,half=width*.4;
      var lift=astral&&kind!=="spider"&&kind!=="angel"?.65+Math.sin(s.clock*1.3+s.phase)*.12:0;
      // Correct embedded spawns once before the first active frame.
      if(!s.placed&&typeof solid==="function"){
        s.placed=true;
        if(!clearBody(solid,s.offset,s.y+lift,half,height)){
          var found=false;
          for(var radius=.25;radius<=chargeLimit*2&&!found;radius+=.25){
            for(var sign of [-1,1]){
              var x=s.offset+radius*sign;
              if(Math.abs(x)>chargeLimit||!clearBody(solid,x,s.y+lift,half,height))continue;
              s.offset=x;s.home=x;found=true;break;
            }
          }
        }
      }
      var oldX=s.offset,oldY=s.y;
      var sight=near&&lineClear(solid,s.offset,s.y+lift+height*.5,tx,ty+.65);
      var noticed=sight&&Math.abs(tx-s.offset)<6.5&&Math.abs(ty)<2.4;
      s.rest=Math.max(0,s.rest-d);
      s.t += d;
      s.clock += d;
      s.flash = Math.max(0, s.flash - d);
      s.glance = Math.max(0, s.glance - d);
      s.cooldown = Math.max(0, s.cooldown - d);
      s.stagger = Math.max(0, s.stagger - d);
      var hurts = true, dropPoison=false, splashes=[];
      if (s.stagger > 0) { s.t = Math.max(0, s.t-d); hurts=false; }
      else if (kind === "ice") {
        // Slides: speeds up and glides a little past the turn.
        s.v += (s.dir * spec.speed - s.v) * Math.min(1, d * 1.4);
        s.offset += s.v * d;
        if (s.offset > limit) s.dir = -1;
        if (s.offset < -limit) s.dir = 1;
        s.offset = Math.max(-limit - 0.8, Math.min(limit + 0.8, s.offset));
        s.y = 0;
      } else if (kind === "drill") {
        if (s.state === "walk") {
          patrol(spec.speed, d, limit);
          s.y = 0;
          var ahead = (tx - s.offset) * s.dir;
          if (sight && ahead > 0.6 && ahead < 6 && Math.abs(ty) < 1.2 && !s.cooldown) go("rev");
        } else if (s.state === "rev") {
          // The tell: it stops and revs before it goes.
          if (s.t >= 0.55) go("charge");
        } else if (s.state === "charge") {
          s.offset += s.dir * spec.charge * d;
          if (Math.abs(s.offset) >= chargeLimit) { s.offset = Math.sign(s.offset) * chargeLimit; go("stuck"); }
        } else if (s.state === "stuck") {
          if (s.t >= 0.9) { s.dir *= -1; s.cooldown=1.2;go("walk"); }
        }
      } else if (kind === "spider") {
        var top = spec.hang;
        if (s.state === "hang") {
          patrol(spec.speed, d, limit);
          s.y = top;
          hurts = false;
          if (sight && !s.cooldown && Math.abs(tx - s.offset) < 1.0 && ty < 1.5) go("drop-tell");
        } else if (s.state === "drop-tell") {
          if (s.t >= .38) go("drop");
        } else if (s.state === "drop") {
          s.y = Math.max(0, s.y - 9 * d);
          if (s.y <= 0) go("ground");
        } else if (s.state === "ground") {
          if (s.t >= 1.2) go("climb");
        } else if (s.state === "climb") {
          s.y = Math.min(top, s.y + 2.2 * d);
          if (s.y >= top) {s.cooldown=1.25;go("hang");}
        }
      } else if (kind === "angel") {
        var wave = 1.25 + Math.sin(s.clock * 1.7 + s.phase) * 0.9;
        if (s.state === "fly") {
          patrol(spec.speed, d, limit + 1.2);
          s.y = wave;
          if (sight && !s.cooldown && Math.abs(tx - s.offset) < 1.2 && ty < 1) go("swoop-tell");
        } else if (s.state === "swoop-tell") {
          // The tell: it stops over the pilot and hangs there half a second.
          if (s.t >= 0.5) go("swoop");
        } else if (s.state === "swoop") {
          s.y = Math.max(0.2, s.y - 6 * d);
          if (s.y <= 0.2 && s.t > 0.1) go("rise");
        } else if (s.state === "rise") {
          s.y += 2.4 * d;
          if (s.y >= wave) { s.y = wave; s.cooldown = 3; go("fly"); }
        }
      } else if (kind === "toxic") {
        s.y = 0;
        if (s.state === "dive-tell") {
          // The tell: it squats while the pool spreads under it. The opening for a second hit.
          if (s.t >= .5) { s.diveTo = diveGoal(solid, tx, sight); go("dive"); }
        } else if (s.state === "dive") {
          s.y = .55 * Math.sin(Math.PI * Math.min(1, s.t / .34));
          s.sink = Math.max(0, Math.min(1, (s.t - .24) / .3));
          if (s.t >= .54) { s.y = 0; s.sink = 1; go("under"); }
        } else if (s.state === "under") {
          var way = s.diveTo - s.offset;
          s.dir = way < 0 ? -1 : way > 0 ? 1 : s.dir;
          s.offset += s.dir * Math.min(Math.abs(way), 3.4 * d);
          if (Math.abs(way) < .02 || s.t >= 2) { pour(s.offset); go("boil"); }
        } else if (s.state === "boil") {
          if (s.t >= .8) go("leap");
        } else if (s.state === "leap") {
          s.sink = Math.max(0, 1 - s.t / .16);
          s.y = 1.15 * Math.sin(Math.PI * Math.min(1, s.t / .62));
          if (s.t >= .62) { s.y = 0; s.sink = 0; s.home = s.offset; s.diveCooldown = 5; s.nextPuddle = 1.6; go("walk"); }
        } else if (s.state === "idle") {
          // IDEA-155, owner: "анимация АФК". Nobody to hunt: it stops, breathes and looks round.
          s.dir = Math.floor(s.t / .9) % 2 ? -s.idleDir : s.idleDir;
          if (noticed || s.wantDive || s.t >= 2.7) { s.dir = s.idleDir; s.calm = 0; go("walk"); }
        } else if (s.state === "spit-tell") {
          // The tell: it swells and a glob grows at its mouth; the aim is taken as it lets go.
          if (s.t >= .6) {
            var mouthX = s.offset + s.dir * width * .3, mouthY = lift + height * .58;
            var goalX = sight ? tx : s.spitX, goalY = Math.max(.05, sight ? ty + .3 : .05);
            goalX = Math.max(mouthX - 6.5, Math.min(mouthX + 6.5, goalX));
            var flight = .6 + Math.abs(goalX - mouthX) * .08;
            s.shells.push({ x: mouthX, y: mouthY, vx: (goalX - mouthX) / flight, vy: (goalY - mouthY) / flight + ACID_FALL * flight / 2,
              dir: s.dir, id: ++s.shellId, style: "acid" });
            s.spitCooldown = 3.4;
            go("spit-rest");
          }
        } else if (s.state === "spit-rest") {
          if (s.t >= .45) go("walk");
        } else {
          patrol(spec.speed, d, limit);
          s.spitCooldown = Math.max(0, s.spitCooldown - d);
          s.calm = noticed ? 0 : s.calm + d;
          var reach = Math.abs(tx - s.offset);
          s.diveCooldown = Math.max(0, s.diveCooldown - d);
          s.nextPuddle -= d;
          var prey = sight && Math.abs(tx - s.offset) > 1.2 && Math.abs(tx - s.offset) < 5 && Math.abs(ty) < 1.4 && !s.diveCooldown;
          // In a purple cell it floats above the floor and cannot dive.
          // A sound one spits first and dives next; a wounded one dives at once.
          var spitNow = spits && noticed && !s.spitCooldown && reach > 2.2 && !(s.wantDive && !astral);
          if (!astral && !spitNow && (s.wantDive || prey)) { pour(s.offset); go("dive-tell"); }
          else if (spitNow) {
            s.dir = tx < s.offset ? -1 : 1; s.spitX = tx; go("spit-tell");
          } else if (s.calm >= 3.5) { s.idleDir = s.dir; go("idle"); }
          else if (s.nextPuddle <= 0) {
            s.nextPuddle = 1.6;
            dropPoison=true;
          }
          s.wantDive = false;
        }
      } else if (kind === "tank") {
        s.y = 0;
        if (s.state === "walk") {
          patrol(spec.speed, d, limit);
          var ahead2 = (tx - s.offset) * (tx < s.offset ? -1 : 1);
          if (sight && !s.cooldown && ahead2 > 1 && ahead2 < 7.5 && Math.abs(ty) < 1.2) { s.dir = tx < s.offset ? -1 : 1; go("aim"); }
        } else if (s.state === "aim") {
          // The tell: it stops, turret on the pilot, for 0.6 s.
          if (s.t >= 0.6) {
            s.shells.push({ x: s.offset + s.dir * width * 0.5, dir: s.dir,id:++s.shellId });
            s.cooldown = 2.6;
            go("recoil");
          }
        } else if (s.state === "recoil") {
          if (s.t >= 0.3) go("walk");
        }
      } else if(kind==="amethyst"&&(s.state==="pulse-tell"||s.state==="pulse-rest"||sight&&!s.cooldown&&Math.abs(tx-s.offset)<3.4&&Math.abs(ty-s.y)<1.25)){
        // The crystal guardian gives a long readable warning, then sends
        // two low, independently swept waves. Jump or leave its range.
        s.y=0;
        if(s.state==="pulse-tell"){
          if(s.t>=.75){
            for(var dir of [-1,1])s.shells.push({x:s.offset+dir*width*.5,dir,id:++s.shellId,style:"crystal",travel:0});
            s.cooldown=3.8;go("pulse-rest");
          }
        }else if(s.state==="pulse-rest"){
          if(s.t>=.85)go("walk");
        }else {s.dir=tx<s.offset?-1:1;go("pulse-tell");}
      } else {
        if(typeof solid==="function"){
          // Infantry only reacts to observed positions within perception range.
          // A hidden pilot never updates the remembered location.
          var observed=sight&&Math.abs(tx-s.offset)<4.2&&Math.abs(ty-s.y)<1.4;
          var chasing=s.state==="pursue"||s.state==="search";
          var low=Math.max(-chargeLimit,s.home-4.5),high=Math.min(chargeLimit,s.home+4.5);
          if(chasing)s.pursuitAge+=d;
          if(observed&&!s.rest&&(chasing||s.state==="walk")&&Math.abs(s.offset-s.home)<4.5){
            s.lastSeen=Math.max(low,Math.min(high,tx));s.alert=1.5;
            if(s.state==="walk"){s.pursuitAge=0;go("pursue");}
            else if(s.state==="search")go("pursue");
          }else s.alert=Math.max(0,s.alert-d);
          chasing=s.state==="pursue"||s.state==="search";
          if(chasing&&(s.pursuitAge>=3.5||s.alert<=0||Math.abs(s.offset-s.home)>=4.5-.001)){
            go("return");s.rest=2;s.alert=0;s.lastSeen=null;
          }
          if(s.state==="pursue"){
            var delta=s.lastSeen===null?0:s.lastSeen-s.offset;
            if(Math.abs(delta)>.55){
              s.dir=delta<0?-1:1;
              s.offset+=s.dir*Math.min(Math.abs(delta)-.5,spec.speed*1.18*d);
              s.offset=Math.max(low,Math.min(high,s.offset));
            }else if(!observed)go("search");
          }else if(s.state==="search"){
            // Stop at the last sighting and look around; do not follow the
            // hidden target's coordinates or restart the pursuit deadline.
            if(s.t>=.25&&Math.floor((s.t-d)/.25)!==Math.floor(s.t/.25))s.dir*=-1;
            if(s.t>=.65){go("return");s.alert=0;s.lastSeen=null;s.rest=2;}
          }else if(s.state==="return"){
            var back=s.home-s.offset;
            if(Math.abs(back)<.15){go("walk");s.alert=0;s.lastSeen=null;s.rest=2;s.pursuitAge=0;}
            else {s.dir=back<0?-1:1;s.offset+=s.dir*Math.min(Math.abs(back),spec.speed*d);}
          }else patrol(spec.speed, d, limit);
        }else patrol(spec.speed, d, limit);
        s.y = 0;
      }
      // A physical melee impulse carries the body during stagger. Sweep the
      // displacement through the same collision geometry as enemy movement.
      // Larger armoured enemies resist throws; a committed charge is immune.
      if(Math.abs(s.recoil)>.01){
        var decay=Math.exp(-7*d);
        s.offset=Math.max(-chargeLimit,Math.min(chargeLimit,s.offset+s.recoil*(1-decay)/7));
        s.recoil*=decay;
      }else s.recoil=0;
      if(typeof solid==="function"){
        var travel=sweepBody(solid,oldX,oldY+lift,s.offset,s.y+lift,half,height);
        s.offset=travel.x;s.y=travel.y-lift;
        if(travel.blocked){
          s.recoil=0;
          if(s.state==="charge"){go("stuck");}
          else if(s.state==="drop"||s.state==="swoop"){
            go(kind==="spider"?"climb":"rise");s.cooldown=1.5;
          }else if(s.state==="pursue"){go("search");s.dir*=-1;}
          else if(s.state==="return"){go("walk");s.alert=0;s.lastSeen=null;s.pursuitAge=0;s.rest=2;s.dir*=-1;}
          else if(s.state==="walk"||s.state==="fly"||s.state==="hang"||kind==="ice"){s.dir*=-1;s.v=0;}
        }
      }
      // Telegraphs and recovery windows are real opportunities, not contact damage.
      var tell = s.state === "rev" || s.state === "aim" || s.state === "swoop-tell" || s.state === "drop-tell" || s.state==="pulse-tell" || s.state==="dive-tell" || s.state==="spit-tell";
      var recovering = s.state === "stuck" || s.state === "recoil" || s.state === "climb" || s.state === "rise" || s.state==="pulse-rest" || s.state==="spit-rest";
      if (tell || recovering || s.stagger>0 || s.hp<=0 || s.sink>=.5) hurts=false;
      // A purple (astral) cell lifts the walkers a little; the lift is drawn, never added to s.y
      // (a revving drill keeps s.y and would climb away frame by frame).
      var moving = s.state === "walk" || s.state === "pursue" || s.state === "return" || s.state === "fly" || s.state === "charge" || s.state === "hang" || kind === "ice";
      var facing = kind === "ice" ? (s.v < 0 ? -1 : 1) : s.dir;
      // A small step hop while it walks on the floor; nothing in the air.
      var bob = moving && s.y < 0.05 && kind !== "ice" && kind !== "tank" ? Math.abs(Math.sin(s.clock * spec.speed * 4)) * 0.05 : 0;
      var hazards = [];
      // Deposit on the resolved side of a wall. A puddle spreads only across
      // clear ground, flashes harmlessly before activation and then evaporates.
      if(dropPoison&&clearBody(solid,s.offset,0,.02,.3)){
        s.puddles.push({x:s.offset,age:0});if(s.puddles.length>3)s.puddles.shift();
      }
      s.puddles=s.puddles.filter(function(p){p.age+=d;return p.age<3.2;});
      s.puddles.forEach(function(p){
        var armAt=p.pool?.8:.55;
        if(!clearBody(solid,p.x,0,.02,.3))return;
        var radius=.18+(p.pool?.44:.32)*Math.min(1,p.age/.55);
        var left=sweepBody(solid,p.x,0,p.x-radius,0,.02,.3).x;
        var right=sweepBody(solid,p.x,0,p.x+radius,0,.02,.3).x;
        if(right-left>.04)hazards.push({kind:"puddle",x0:left,x1:right,y0:0,y1:.3,age:p.age,armed:p.age>=armAt,pool:!!p.pool});
      });
      s.shells = s.shells.filter(function (sh) {
        if(sh.style==="acid"){
          // A lob: it falls, breaks on the first solid thing, and on the floor leaves an ordinary puddle.
          var ax=sh.x,ay=sh.y;
          sh.vy-=ACID_FALL*d;
          var lob=sweepBody(solid,ax,ay,ax+sh.vx*d,Math.max(0,ay+sh.vy*d),.1,.3);
          sh.x=lob.x;sh.y=lob.y;
          var floor=!lob.blocked&&sh.y<=0;
          if(floor){s.puddles.push({x:sh.x,age:0});if(s.puddles.length>3)s.puddles.shift();}
          if(floor||lob.blocked||Math.abs(sh.x)>chargeLimit+1.5){splashes.push({x:sh.x,y:Math.max(.1,sh.y),dir:sh.dir});return false;}
          hazards.push({kind:"shell",style:"acid",id:sh.id,x:sh.x,y:sh.y+.15,x0:Math.min(ax,sh.x)-.16,x1:Math.max(ax,sh.x)+.16,
            y0:Math.min(ay,sh.y),y1:Math.max(ay,sh.y)+.3,dir:sh.dir});
          return true;
        }
        var crystal=sh.style==="crystal";
        var from=sh.x,to=sh.x+sh.dir*(crystal?4.4:5.5)*d;
        if(!clearBody(solid,from,lift+.15,.25,.65))return false;
        var path=sweepBody(solid,from,lift+.15,to,lift+.15,.25,.65);
        sh.x=path.x;
        if(crystal)sh.travel+=Math.abs(sh.x-from);
        hazards.push({kind:"shell",style:sh.style,id:sh.id,x:sh.x,x0:Math.min(from,sh.x)-.25,x1:Math.max(from,sh.x)+.25,
          y0:lift+.15,y1:lift+.7,dir:sh.dir});
        return !path.blocked&&Math.abs(sh.x)<chargeLimit+1.5&&(!crystal||sh.travel<4.6);
      });
      // How the body is squeezed: above 0 it is wide and low, below 0 tall. The drawing only, never the box.
      var pose = s.state === "idle" ? .09 * Math.sin(s.t * 4.65) : s.state === "spit-tell" ? .24 * Math.min(1, s.t / .5)
        : s.state === "spit-rest" ? -.2 * Math.max(0, 1 - s.t / .4) : 0;
      var charge = s.state === "spit-tell" && !s.stagger ? { x: s.offset + s.dir * width * .3, y: lift + height * .58, r: Math.min(1, s.t / .55) } : null;
      // Under the floor its body goes with it: nothing to hit and nothing that hits.
      var low = s.sink * (height + .15);
      return {
        sink: s.sink, swimming: s.state === "under",
        pose: pose, charge: charge, splashes: splashes,
        hazards: hazards, glance: s.glance, tell:tell, recovering:recovering, stagger:s.stagger,
        kind: kind, state: s.state, offset: s.offset, y: s.y + lift + bob - low, facing: facing, flash: s.flash, hp: s.hp,
        width: width, height: height, hurts: hurts,
        box: { x0: s.offset - half, x1: s.offset + half, y0: s.y + lift - low, y1: s.y + lift + height * 0.85 - low }
      };
    }

    function hit(fromOffset, impulse=0) {
      // The spiky pig's back is all spikes: a shot from behind glances off.
      if (kind === "spiky" && Number.isFinite(fromOffset) && (fromOffset - s.offset) * s.dir < 0) {
        s.glance = 0.3;
        return false;
      }
      if(s.hp<=0)return true;
      if(s.sink>=.5)return false;
      s.hp -= 1;
      if(kind==="toxic"&&(s.state==="walk"||s.state==="idle"||s.state==="spit-tell"))s.wantDive=true;
      s.flash = 0.16;
      // Heavy committed attacks cannot be stun-locked. Ordinary patrols and
      // recovery windows give the player a short opening after a successful hit.
      if(s.state!=="charge"&&s.state!=="drop"&&s.state!=="swoop"&&s.state!=="dive"&&s.state!=="leap"){
        s.stagger=.24;
        if(Number.isFinite(impulse)&&impulse>0&&Number.isFinite(fromOffset)){
          var mass=kind==="tank"?2.1:kind==="amethyst"?1.35:1;
          var away=fromOffset<s.offset?1:-1;
          s.recoil=away*Math.min(7,impulse)/mass;
          if(impulse>=5)s.stagger=.45;
        }
      }
      if (kind === "spider" && s.state === "hang") go("drop");
      return s.hp <= 0;
    }

    return { kind: kind, step: step, hit: hit,
      consumeShell(id){s.shells=s.shells.filter(sh=>sh.id!==id);},
      get hp() { return s.hp; }, width: width, height: height };
  }

  function artUV(kindIndex,u,v) {
    var r=ART[kindIndex];
    return r?[r[0]+u*(r[2]-r[0]),1-r[3]+v*(r[3]-r[1])]:[u,v];
  }
  function artSize(w,h){
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1||w>1024||h>1024)return null;
    var scale=Math.min(1,512/w,512/h);
    return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale))];
  }
  // T34: keep the established physical body, scale the authored model
  // uniformly into its actual collision envelope, never stretch the legs.
  function crabFit(size,box,maxDepth=.8){
    const width=box?.x1-box?.x0,height=box?.y1-box?.y0;
    if(![size?.x,size?.y,size?.z,width,height,maxDepth].every(v=>Number.isFinite(v)&&v>0))return null;
    // Leave clearance for the joint gait at full stride.
    return Math.min(width/(size.x*1.16),height/size.y,maxDepth/(size.z*1.16));
  }
  function crabVariant(kind,astral,seed){
    if(astral||!["base","amethyst"].includes(kind)||!Number.isSafeInteger(seed))return null;
    const n=seed>>>0;
    return n%2===0?["teal","blue","violet"][Math.floor(n/2)%3]:null;
  }
  function slimeVariant(kind,astral,seed){
    return kind==="toxic"&&!astral&&Number.isSafeInteger(seed)&&(seed>>>0)%3!==1;
  }
  // Foot contact is visual only: no extra damage and no splash while flying
  // above a puddle. Independent per pilot, reset on room change.
  function poisonFootstep(prev,x,y,grounded,puddles,dt){
    const wet=!!grounded&&y<=.12&&puddles.some(p=>p.kind==="puddle"&&x+.16>p.x0&&x-.16<p.x1);
    const old=prev||{x,wet:false,travel:0,trail:0,air:false};
    const delta=x-old.x,move=Math.abs(delta);
    const travel=wet?old.travel+Math.min(move,1):0;
    const trail=wet?.65:Math.max(0,old.trail-dt);
    const jump=old.wet&&!grounded;
    const splash=wet&&(!old.wet||travel>=.42)||jump;
    const print=!wet&&grounded&&trail>0&&move>.08&&(old.printClock||0)<=0;
    return {x,wet,travel:splash?0:travel,trail,printClock:print?.13:Math.max(0,(old.printClock||0)-dt),
      splash,print,strength:jump?1.4:Math.min(1.2,.55+move/Math.max(dt,.001)*.1),dir:Math.sign(delta)||1};
  }
  // IDEA-155 (owner 26.12.2026): "пролетала кровь на стенах, сзади него появлялась, и чтобы выстрелы было
  // видно в стене, в монстре". A hit throws drops along the shot and towards the wall behind the mob; where a
  // drop lands it leaves a mark. Seeded: the same hit always sprays the same way. Visual only, never damage.
  const GORE={
    base:[0xb3121f,0xd9707c],spiky:[0xa80f2c,0xd9707c],drill:[0xa31a14,0xc86a5c],tank:[0x8f1a12,0xb8604c],
    spider:[0x7a1030,0xb04a78],angel:[0xd01c3c,0xf0a0ac],ice:[0x3f9fd0,0xb4e6f8],toxic:[0x5fb51e,0xb8e86a],amethyst:[0x8a35c8,0xd0a0f0]
  };
  function goreLook(kind,crabColor){
    const own=GORE[kind]||GORE.base;
    // The T34 crabs bleed the colour of their crystal, not the pig's red.
    const crab={teal:[0x1fa99a,0x8ff0e0],blue:[0x2f6fd8,0xa0c8ff],violet:[0x8a35c8,0xd0a0f0]}[crabColor];
    const pair=crab||own;
    return {blood:pair[0],flesh:pair[1]};
  }
  function goreRandom(seed){
    let a=seed>>>0;
    return ()=>{a=(a+0x6d2b79f5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
  }
  // from: the point of the hit; dir: where the shot flies, -1 or 1; down: the mob dies of it.
  // big: a boss. More of it, thrown harder, in larger drops: its wall is farther away than a room's.
  function goreBurst({x,y,z=0,dir=1,down=false,seed=1,big=false}){
    const more=big?1.4:1,far=big?1.6:1,fat=big?1.2:1;
    const rnd=goreRandom(seed),side=dir<0?-1:1,list=[];
    for(let i=0;i<Math.round((down?26:9)*more);i++){
      const spread=down&&i%3===0?-.6:1;
      list.push({x,y,z,vx:side*spread*(1+rnd()*4.4)*(big?1.25:1),vy:(rnd()-.28)*4.6,vz:-(1.6+rnd()*5)*far,r:(.035+rnd()*rnd()*(down?.11:.07))*fat,spin:rnd()*6.28,chunk:false});
    }
    // What falls out of a dead one stays by the body, in front of the wall.
    if(down)for(let i=0;i<Math.round(8*more);i++)list.push({x:x+(rnd()-.5)*.4,y:y+(rnd()-.4)*.3,z:z+(rnd()-.5)*.3,
      vx:side*(.2+rnd()*2.2)*(i%4===3?-1:1),vy:1.6+rnd()*2.6,vz:(rnd()-.5)*.9,r:(.07+rnd()*.07)*fat,spin:rnd()*6.28,chunk:true,bounces:0});
    return list;
  }
  // A wound on a boss, in shares of its body from the middle (u) and from the feet (v). The laser always aims at the
  // same height, so the seed spreads the marks; the side is the one the shot came from.
  function bossWound(dir,seed){
    const rnd=goreRandom(seed);
    return {u:-(dir<0?-1:1)*(.06+rnd()*.24),v:.34+rnd()*.34,r:.26+rnd()*.16};
  }
  // One drop, dt seconds. Returns null while it flies, else {surface:"wall"|"floor",x,y,z,r,angle,stretch} or {surface:"gone"}.
  // A chunk never returns a mark: it bounces, then lies still (rest = true).
  function goreStep(p,dt,{wallZ=-1.5,solid=null}={}){
    if(p.rest)return null;
    const steps=Math.max(1,Math.min(20,Math.ceil(dt*120))),d=Math.min(dt,.17)/steps;
    for(let i=0;i<steps;i++){
      const x=p.x,y=p.y;
      p.vy-=9.8*d;p.x+=p.vx*d;p.y+=p.vy*d;p.z+=p.vz*d;
      if(p.chunk){
        p.spin+=p.vx*d*3;
        const low=p.r*.6;
        const side=typeof solid==="function"&&solid(p.x,y);
        if(side){p.x=x;p.vx*=-.3;}
        if(p.y<=low||typeof solid==="function"&&p.vy<0&&solid(p.x,p.y-low)){
          p.y=p.y<=low?low:y;p.vy=Math.abs(p.vy)*.3;p.vx*=.5;p.vz*=.5;
          if(++p.bounces>=3||p.vy<.5){p.rest=true;p.vx=p.vy=p.vz=0;return null;}
        }
        continue;
      }
      if(p.y<=0)return {surface:"floor",x:p.x,y:0,z:Math.max(p.z,wallZ+.05),r:p.r*2.6,angle:p.spin,stretch:1.2};
      if(p.z<=wallZ){
        const speed=Math.hypot(p.vx,p.vy);
        return {surface:"wall",x:p.x,y:p.y,z:wallZ,r:p.r*3.2,angle:Math.atan2(p.vy,p.vx),stretch:1+Math.min(1.4,speed*.2)};
      }
      if(typeof solid==="function"&&solid(p.x,p.y)){
        return p.vy<0&&!solid(p.x,y)?{surface:"floor",x:p.x,y,z:p.z,r:p.r*2.2,angle:p.spin,stretch:1.2}:{surface:"gone"};
      }
    }
    return null;
  }
  var api = { goreLook,goreBurst,bossWound,goreStep,poisonFootstep,slimeVariant,crabFit,crabVariant,KINDS: KINDS, SPEC: SPEC, ART: ART, ASPECT: ASPECT, create: create, kindAt: kindAt, artUV:artUV, artSize:artSize,clearBody:clearBody,sweepBody:sweepBody,lineClear:lineClear };
  root.BCMRingMobs = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
