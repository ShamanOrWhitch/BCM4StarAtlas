(function (root) {
  "use strict";

  const NODES = Object.freeze({
    bridge: Object.freeze({ x: 50, y: 12, kind: "room" }),
    spine: Object.freeze({ x: 50, y: 30, kind: "corridor" }),
    port: Object.freeze({ x: 30, y: 43, kind: "corridor" }),
    starboard: Object.freeze({ x: 70, y: 43, kind: "corridor" }),
    turret: Object.freeze({ x: 70, y: 19, kind: "room" }),
    medbay: Object.freeze({ x: 30, y: 19, kind: "room" }),
    central: Object.freeze({ x: 50, y: 54, kind: "corridor" }),
    power: Object.freeze({ x: 30, y: 66, kind: "room" }),
    workshop: Object.freeze({ x: 70, y: 66, kind: "room" }),
    aft: Object.freeze({ x: 50, y: 74, kind: "corridor" }),
    cargo: Object.freeze({ x: 50, y: 90, kind: "room" })
  });
  const LINKS = Object.freeze([
    ["bridge", "spine"], ["spine", "port"], ["spine", "starboard"],
    ["spine", "central"], ["port", "power"], ["port", "medbay"], ["starboard", "turret"],
    ["starboard", "workshop"], ["central", "aft"], ["power", "aft"],
    ["workshop", "aft"], ["aft", "cargo"]
  ].map((edge) => Object.freeze(edge)));
  const CREW = Object.freeze([
    Object.freeze({ id: "engineer", room: "power" }),
    Object.freeze({ id: "quartermaster", room: "cargo" }),
    Object.freeze({ id: "gunner", room: "bridge" })
  ]);
  const PORTS = Object.freeze({
    oni: Object.freeze({ x: -40, y: 30 }),
    opus: Object.freeze({ x: -41, y: 30 })
  });
  const RULES = Object.freeze({
    maxHull: 8, maxCharge: 3, maxOre: 4, buyPrice: 3, sellPrice: 7, repairCost: 2,
    pirateHull: 4, shotDamage: 2, pirateInterval: 4
  });
  // IDEA-148: the same ore has its own price in each port. ONI mines it from a
  // vein that runs dry, Opus uses it up; a delivery moves the price at both ends.
  const MARKET = Object.freeze({
    dockMax: 8, vein: 24, opusMax: 12, mineTicks: 35, useTicks: 47, surveySteps: 12, buyMax: 5, sellMin: 3
  });
  const freshMarket = () => ({ oni: MARKET.dockMax, opus: 0, vein: MARKET.vein, survey: 0, veins: 1 });
  function normalizeMarket(value) {
    const fresh = freshMarket();
    if (!value || typeof value !== "object") return fresh;
    const vein = bounded(value.vein, MARKET.vein, fresh.vein);
    return {
      oni: bounded(value.oni, MARKET.dockMax, fresh.oni),
      opus: bounded(value.opus, MARKET.opusMax, fresh.opus),
      vein, survey: vein > 0 ? 0 : bounded(value.survey, MARKET.surveySteps - 1, 0),
      veins: Math.max(1, bounded(value.veins, 1_000_000, 1))
    };
  }
  // A full dock sells at the base price, an emptying one asks more.
  const buyPriceOf = (market) => Math.min(MARKET.buyMax, RULES.buyPrice + Math.ceil(Math.max(0, 5 - market.oni) / 2));
  // A hungry port pays the full price, every second delivery takes one credit off.
  const sellPriceOf = (market) => Math.max(MARKET.sellMin, RULES.sellPrice - Math.floor(market.opus / 2));
  // The clock is the session's own active tick; the market holds no time of its own.
  function marketTick(state, tick) {
    const market = state.market;
    let { oni, opus, vein, survey, veins } = market;
    if (tick % MARKET.useTicks === 0 && opus > 0) opus--;
    if (tick % MARKET.mineTicks === 0) {
      if (vein > 0) { if (oni < MARKET.dockMax) { vein--; oni++; } }
      // Nothing is mined while the prospectors look for the next vein.
      else if (++survey >= MARKET.surveySteps) { vein = MARKET.vein; survey = 0; veins++; }
    }
    return oni === market.oni && opus === market.opus && vein === market.vein && survey === market.survey
      ? state : { ...state, market: { oni, opus, vein, survey, veins } };
  }
  const ADJACENCY = new Map(Object.keys(NODES).map((id) => [id, []]));
  for (const [from, to] of LINKS) {
    ADJACENCY.get(from).push(to);
    ADJACENCY.get(to).push(from);
  }
  // The historical roster is only the no-catalog compatibility fallback.
  const POST_ROOMS = Object.freeze({
    pilot:"bridge", navigator:"bridge", captain:"bridge", admiral:"bridge", commander:"bridge",
    weapons:"turret", security:"turret", engineer:"power", rig:"power", operations:"power",
    cargo:"cargo", mining:"cargo", retail:"cargo", medical:"medbay", rescue:"medbay",
    science:"workshop", drone:"workshop", service:"workshop", clerical:"bridge",
    chef:"cargo", janitor:"workshop", mixologist:"cargo", hospitality:"medbay",
    recreation:"medbay", cultural:"medbay"
  });
  function rosterFor(shipId, catalog = root.BCMMiniSimConfig?.shipCatalog) {
    const posts = Array.isArray(catalog) ? catalog.find(s => s.id === shipId)?.crewPosts : null;
    if (!Array.isArray(posts) || !posts.length || !posts.every(p=>Object.hasOwn(POST_ROOMS,p))) return CREW;
    const counts = Object.create(null), totals = Object.create(null);
    for (const post of posts) totals[post] = (totals[post] || 0) + 1;
    return posts.map(post => {
      const n = counts[post] = (counts[post] || 0) + 1;
      return Object.freeze({ id: totals[post]>1 ? post+"-"+n : post, post, room:POST_ROOMS[post] });
    });
  }
  function crewSeatId(shipId,seat,post,catalog=root.BCMMiniSimConfig?.shipCatalog){
    if(!Number.isInteger(seat)||seat<0||!Array.isArray(catalog))return null;
    const posts=catalog.find(s=>s.id===shipId)?.crewPosts;
    if(!Array.isArray(posts)||!posts.length||!posts.every(p=>Object.hasOwn(POST_ROOMS,p))||!posts[seat]||(post&&post!==posts[seat]))return null;
    return rosterFor(shipId,catalog)[seat]?.id??null;
  }
  const LEGACY_IDS = Object.freeze({ rig:"engineer", navigator:"quartermaster", "weapons-1":"gunner" });

  function isRoom(id) {
    return typeof id === "string" && Object.hasOwn(NODES, id) && NODES[id].kind === "room";
  }

  function createState(roster = CREW) {
    return {
      sector: null,
      crew: Object.fromEntries(roster.map(({ id, room, post }) => [id, { at: room, target: room, ...(post ? {post} : {}) }])),
      emergencyRepairs: 0,
      credits: 12, ore: 0, hull: RULES.maxHull, charge: 0,
      pirate: null, convoy: "pending", deliveries: 0, market: freshMarket()
    };
  }

  function sectorOf(value) {
    if (!Number.isSafeInteger(value?.x) || !Number.isSafeInteger(value?.y) ||
        Math.abs(value.x) > 4096 || Math.abs(value.y) > 4096) return null;
    return { x: value.x, y: value.y };
  }

  function portOf(sector) {
    return Object.keys(PORTS).find((port) => {
      const { x, y } = PORTS[port];
      return sector?.x === x && sector?.y === y;
    }) ?? null;
  }

  function bounded(value, max, fallback) {
    return Number.isSafeInteger(value) ? Math.max(0, Math.min(max, value)) : fallback;
  }

  function normalizeState(value, roster = CREW) {
    const initial = createState(roster);
    if (!value || typeof value !== "object") return initial;
    const crew = Object.fromEntries(roster.map(({ id, room, post }) => {
      const saved = value.crew?.[id] ?? value.crew?.[LEGACY_IDS[id]];
      return [id, {
        at: typeof saved?.at === "string" && ADJACENCY.has(saved.at) ? saved.at : room,
        target: isRoom(saved?.target) ? saved.target : room,
        ...(post ? {post} : {})
      }];
    }));
    const sector = sectorOf(value.sector);
    const convoy = ["pending", "repelled", "lost"].includes(value.convoy) ? value.convoy : initial.convoy;
    const hull = bounded(value.hull, RULES.maxHull, initial.hull);
    const ore = bounded(value.ore, RULES.maxOre, initial.ore);
    const hp = bounded(value.pirate?.hp, RULES.pirateHull, 0);
    const pirate = convoy === "pending" && hull > 0 && ore > 0 && hp > 0
      ? { hp, turn: bounded(value.pirate?.turn, RULES.pirateInterval - 1, 0) }
      : null;
    return {
      sector, crew, convoy, hull, ore, pirate,
      emergencyRepairs: bounded(value.emergencyRepairs, 2, 0),
      credits: bounded(value.credits, 1_000_000, initial.credits),
      charge: bounded(value.charge, RULES.maxCharge, initial.charge),
      deliveries: bounded(value.deliveries, 1_000_000, initial.deliveries),
      market: normalizeMarket(value.market)
    };
  }

  function locate(state, value) {
    const sector = sectorOf(value);
    if (!sector || (sector.x === state.sector?.x && sector.y === state.sector?.y)) return state;
    const startEncounter = portOf(sector) === "opus" && state.convoy === "pending" &&
      !state.pirate && state.ore > 0 && state.hull > 0;
    return {
      ...state, sector,
      pirate: startEncounter ? { hp: RULES.pirateHull, turn: 0 } : state.pirate
    };
  }

  function order(state, crewId, roomId) {
    if (!Object.hasOwn(state.crew, crewId) || !isRoom(roomId) || state.crew[crewId].target === roomId) return state;
    return {
      ...state,
      crew: { ...state.crew, [crewId]: { ...state.crew[crewId], target: roomId } }
    };
  }

  // Travel cost includes live exposure, not just the number of corridor edges.
  // There is no second air/fire model and no teleport when the route changes.
  function nextNode(start, target, damage = null) {
    const costs = new Map([[start,0]]);
    const firstSteps = new Map([[start,start]]);
    const pending = new Set([start]);
    const settled = new Set();
    const hazard = new Map(Object.keys(NODES).map(id=>[id,compartmentConditions(id,damage)]));
    while(pending.size) {
      const id=[...pending].reduce((a,b)=>costs.get(a)<=costs.get(b)?a:b);
      pending.delete(id); settled.add(id);
      if(id===target)return firstSteps.get(id);
      for(const neighbour of ADJACENCY.get(id)||[]) {
        if(settled.has(neighbour)||!passageOpen(id,neighbour,damage))continue;
        const room=hazard.get(neighbour);
        const exposure=room ? (room.air<MIN_BREATHABLE_AIR?8:0)+(room.smoke>.65||room.co2>=.03||room.gasUnsafe?6:0)+room.fire*12+room.water*8+thermalExposure(room) : 0;
        const cost=costs.get(id)+1+exposure;
        if(cost >= (costs.get(neighbour)??Infinity))continue;
        costs.set(neighbour,cost);
        firstSteps.set(neighbour,id===start?neighbour:firstSteps.get(id));
        pending.add(neighbour);
      }
    }
    return start;
  }

  // Project the schematic onto the existing three physical Hull Dive compartments.
  // Turret follows the physical gun in hold, power follows engine in stern.
  const DECK_COMPARTMENTS = Object.freeze({
    bridge:"nose", spine:"nose", medbay:"nose", port:"hold", starboard:"hold",
    turret:"hold", central:"hold", workshop:"hold", power:"stern", aft:"stern", cargo:"hold"
  });
  // Both representations use the same physical bulkheads; schematic edges
  // between different compartments must cross every intervening hatch.
  const COMPARTMENT_ORDER=["nose","hold","stern"];
  function passageOpen(from,to,damage){
    const a=COMPARTMENT_ORDER.indexOf(DECK_COMPARTMENTS[from]),b=COMPARTMENT_ORDER.indexOf(DECK_COMPARTMENTS[to]);
    const doors=damage?.ship?.()?.bulkheads;
    if(a<0||b<0||!doors)return true;
    for(let i=Math.min(a,b);i<Math.max(a,b);i++)if(doors[i]?.open===false)return false;
    return true;
  }
  const MIN_BREATHABLE_AIR = 0.3; // same threshold as BCMShipDamage.postPower
  function compartmentConditions(node, damage) {
    if (!Object.hasOwn(DECK_COMPARTMENTS,node)) return null;
    const room=damage?.ship?.()?.rooms?.find(r=>r.id===DECK_COMPARTMENTS[node]);
    if(!room||!Number.isFinite(room.air))return null;
    const ratio=(n,fallback=0)=>Number.isFinite(n)?Math.min(1,Math.max(0,n)):fallback;
    const gas=damage?.gasAt?.(COMPARTMENT_ORDER.indexOf(room.id),.65);
    return {air:ratio(room.air),fire:ratio(room.fire),smoke:ratio(room.smoke),water:ratio(room.water),...(Number.isFinite(room.temperatureC)?{temperatureC:room.temperatureC}:{}),...(Number.isFinite(room.co2)?{co2:room.co2}:{}),...(typeof room.ventOpen==="boolean"?{ventOpen:room.ventOpen}:{}),...(gas?{pressureKPa:gas.pressureKPa,gasFractions:gas.fractions,gasUnsafe:gas.unsafe}:{})};
  }
  function thermalExposure(room){
    const t=room?.temperatureC;
    return Number.isFinite(t)?Math.min(20,Math.max(0,(t-45)/5,(5-t)/5)*3):0;
  }
  function breathableRoom(condition){
    return !condition||(condition.air>=MIN_BREATHABLE_AIR&&condition.smoke<=.65&&condition.gasUnsafe!==true&&!(condition.co2>=.03)&&condition.water<=.6);
  }
  function habitableRoom(condition){
    return breathableRoom(condition)&&(!condition||(condition.fire<=.2&&thermalExposure(condition)===0));
  }
  function compartmentAir(node, damage) {
    return compartmentConditions(node,damage)?.air??null;
  }
  function staffed(crew, room, damage = null) {
    const condition = compartmentConditions(room, damage);
    return habitableRoom(condition) &&
      Object.entries(crew).some(([id,{ at, target }]) => at === room && target === room && !damage?.isCrewSurvivalClaimed?.(id) && !damage?.crewSurvival?.(id)?.incapacitated);
  }

  // The eight-unit hull is a compatibility projection; actual HP is owned by BCMShipDamage.
  function projectDamage(state, damage) {
    if (!damage) return state;
    const hull = Math.ceil(Math.max(0, Math.min(100, damage.effects().hull)) * RULES.maxHull / 100);
    return hull === state.hull ? state : { ...state, hull };
  }
  function status(state, { powered = false, damage = null } = {}) {
    state = projectDamage(state, damage);
    const port = portOf(state.sector);
    const combat = port === "opus" ? state.pirate : null;
    const powerStaffed = staffed(state.crew, "power", damage);
    const online = powered && powerStaffed;
    const cargoStaffed = staffed(state.crew, "cargo", damage);
    const turretStaffed = staffed(state.crew, "turret", damage);
    const workshopStaffed = staffed(state.crew, "workshop", damage);
    const readyToTrade = online && cargoStaffed && !combat && state.hull > 0;
    const buyPrice = buyPriceOf(state.market), sellPrice = sellPriceOf(state.market);
    return {
      buyPrice, sellPrice,
      port, combat, online, powerStaffed, cargoStaffed, turretStaffed, workshopStaffed,
      canBuy: readyToTrade && port === "oni" &&
        state.market.oni > 0 && state.credits >= buyPrice && state.ore < RULES.maxOre,
      canSell: readyToTrade && port === "opus" && state.ore > 0 && state.market.opus < MARKET.opusMax,
      canFire: !!combat && online && turretStaffed &&
        state.hull > 0 && state.charge === RULES.maxCharge,
      canRepair: workshopStaffed && state.hull > 0 && (damage ? damage.hp() > 0 && damage.hp() < damage.maxHp() - 1e-6 : state.hull < RULES.maxHull) && state.credits >= RULES.repairCost,
      canEmergencyRepair: !damage && workshopStaffed && state.hull === 0 && (state.emergencyRepairs || 0) < 2
    };
  }

  function step(state, { powered = false, damage = null, encounterActive = true, canMove = () => true } = {}) {
    state = projectDamage(state, damage);
    const movements = Object.keys(state.crew).filter(id => state.crew[id].at !== state.crew[id].target && !damage?.isCrewSurvivalClaimed?.(id) && canMove(id));
    const crew = movements.length ? { ...state.crew } : state.crew;
    for (const id of movements) {
      const { at, target } = crew[id];
      crew[id] = { ...crew[id], at: nextNode(at, target, damage), target };
    }

    const charge = powered && state.hull > 0 && staffed(crew, "power", damage) && staffed(crew, "turret", damage)
      ? Math.min(RULES.maxCharge, state.charge + 1) : state.charge;
    let { hull, ore, pirate, convoy } = state;
    if (pirate && encounterActive && portOf(state.sector) === "opus") {
      const hit = pirate.turn + 1 === RULES.pirateInterval;
      pirate = { hp: pirate.hp, turn: hit ? 0 : pirate.turn + 1 };
      if (hit && damage) {
        const plate = damage.ship().parts.filter(p => p.kind === "plate" && p.condition > 0).sort((a,b) => b.condition-a.condition)[0];
        if (plate) damage.hit({ z: plate.room - 1, x: 0, side: plate.id.endsWith("-high") ? "high" : "low", power: 37.5 });
        hull = projectDamage(state, damage).hull;
      } else if (hit) hull = Math.max(0, hull - 1);
      if (hull === 0) {
        convoy = "lost";
        ore = Math.max(0, ore - 1);
        pirate = null;
      }
    }

    if (crew === state.crew && charge === state.charge && pirate === state.pirate) return state;
    return { ...state, crew, charge, hull, ore, pirate, convoy };
  }

  function trade(state, direction, options) {
    const access = status(state, options);
    if (direction === "buy" && access.canBuy) {
      return { ...state, credits: state.credits - access.buyPrice, ore: state.ore + 1,
        market: { ...state.market, oni: state.market.oni - 1 } };
    }
    if (direction === "sell" && access.canSell) {
      return {
        ...state, credits: state.credits + access.sellPrice, ore: state.ore - 1,
        deliveries: state.deliveries + 1,
        market: { ...state.market, opus: state.market.opus + 1 }
      };
    }
    return state;
  }

  function fire(state, options) {
    if (!status(state, options).canFire) return state;
    if (options?.hit === false) return { ...state, charge:0 };
    const hp = state.pirate.hp - RULES.shotDamage;
    return hp > 0
      ? { ...state, charge: 0, pirate: { ...state.pirate, hp } }
      : { ...state, charge: 0, pirate: null, convoy: "repelled" };
  }

  function repair(state, options) {
    const damage = options?.damage;
    state = projectDamage(state, damage);
    if (!status(state, options).canRepair) return state;
    if (damage) {
      const plate = damage.ship().parts.filter(p => p.kind === "plate" && p.condition < 100).sort((a,b) => a.condition-b.condition)[0];
      if (!plate) return state;
      const before = plate.condition, patched = plate.patched;
      // Workshop uses the same physical toolkit accounting as Hull Dive.
      damage.repair(plate.id, 4); // One exact workshop interval: avoid 80 × .05 rounding below CLOSE_TIME.
      damage.save();
      if (plate.condition === before && plate.patched === patched) return state;
      return { ...projectDamage(state, damage), credits: state.credits - RULES.repairCost };
    }
    return {
      ...state,
      hull: Math.min(RULES.maxHull, state.hull + 2),
      credits: state.credits - RULES.repairCost
    };
  }

  // Emergency recovery is a separate, bounded fallback-only action, never a physical hull write.
  function emergencyRepair(state, options) {
    if (!status(state, options).canEmergencyRepair) return state;
    return { ...state, hull: 2, emergencyRepairs: (state.emergencyRepairs || 0) + 1 };
  }

  const VOYAGE_TICK_MS=850, MAX_ADVANCE_MS=300000;
  const NEED_PERIOD_SECONDS=Object.freeze({satiety:90,water:60,energy:45});
  // Provisional, tunable ship-local ration balance; no real wallet or new damage owner.
  const SUPPLY_RULES=Object.freeze({restorePoints:25,price:1,initialPerCrew:1,capacityPerCrew:2});
  const debtCap=period=>Math.ceil(100*period*1000/VOYAGE_TICK_MS);
  const EXHAUSTION=Object.freeze({threshold:10,moveNumerator:7,moveDenominator:10,hitEvery:2});
  const lossPoints=(ticks,period)=>Math.min(100,Math.floor(Math.max(0,ticks)*VOYAGE_TICK_MS/(period*1000)));
  const restoreDebt=(ticks,period)=>Math.ceil(Math.max(0,lossPoints(ticks,period)-SUPPLY_RULES.restorePoints)*period*1000/VOYAGE_TICK_MS);
  function crewNeeds(foodTicks,workTicks,waterTicks=foodTicks){
    const points=(ticks,period)=>100-lossPoints(ticks,period);
    return {satiety:points(foodTicks,NEED_PERIOD_SECONDS.satiety),
      water:points(waterTicks,NEED_PERIOD_SECONDS.water),
      energy:points(workTicks,NEED_PERIOD_SECONDS.energy)};
  }
  const AUTO_NEEDS=Object.freeze({rationAt:75,restAt:65,restUntil:80});
  const RESCUE=Object.freeze({recoveryHealth:25,carryTicks:2,airMargin:2});
  const SUIT_AIR_MAX=3;
  const WRECK_LAYERS=Object.freeze(["fittings","systems","plates"]);
  const PHASES=Object.freeze(["docked","voyage","encounter","planet","suit","disabled"]);
  function voyagePhase(state,{running=false,sector=null}={}){
    if(state.hull<=0)return "disabled";
    if(running&&sector&&portOf(sector)==="opus"&&state.pirate)return "encounter";
    return running?"voyage":"docked";
  }

  // One session owns fitting and voyage independently of dialog visibility.
  // IDEA-153 И2. ONI's supply shuttle is distinct from the player's Opus encounter.
  // The serial fixes the manifest, guard and ambush roll across save/reload.
  const ROUTE_TICKS = 24;
  function supplyRun(serial, escort) {
    const crates = 2 + serial % 3, guard = 4 + serial % 2 + (escort ? 3 : 0);
    const surprise = serial % 3 !== 1;
    const strength = 3 + (surprise ? 4 : 0);
    const chance = strength / (strength + guard);
    const profit = crates * chance - 3 * (1 - chance);
    const attack = profit > 0;
    const roll = ((Math.imul(serial + 1, 2654435761) >>> 0) / 4294967296);
    return { crates, guard, surprise, chance, attack, seized: attack && roll < chance };
  }
  function trafficState(saved) {
    return { serial: bounded(saved?.serial, 1e9, 0), step: bounded(saved?.step, ROUTE_TICKS-1, 0),
      escort: saved?.escort === true, delivered: bounded(saved?.delivered, 4e9, 0),
      stolen: bounded(saved?.stolen, 4e9, 0) };
  }
  function advanceTraffic(route, escort) {
    if (!route.step) route.escort = escort;
    if (++route.step < ROUTE_TICKS) return;
    const run = supplyRun(route.serial, route.escort);
    route[run.seized ? "stolen" : "delivered"] += run.crates;
    route.step = 0;
    route.serial++;
  }

  // И3. ONI salvage shift. One crate contains one meal and one water ration.
  // Use the same active ticks as the ship, never elapsed wall time on a reload.
  const SORT_TICKS = 12, BIN_CAPACITY = 6;
  function restoreShift(saved, delivered) {
    const jobs=bounded(saved?.jobs,delivered,0);
    return { jobs, bin:bounded(saved?.bin,Math.min(BIN_CAPACITY,jobs),0),
      progress:bounded(saved?.progress,SORT_TICKS-1,0), away:saved?.away===true,
      start:bounded(saved?.start,jobs,jobs), elapsed:bounded(saved?.elapsed,1e9,0) };
  }
  function advanceShift(shift,traffic,port,inTransit) {
    if (!inTransit && port==="oni") { shift.away=false; return; }
    if (!shift.away) {
      shift.away=true;
      shift.start=shift.jobs;
      shift.elapsed=0;
    }
    shift.elapsed++;
    if (shift.jobs>=traffic.delivered || shift.bin>=BIN_CAPACITY) return;
    if (++shift.progress===SORT_TICKS) {
      shift.progress=0;
      shift.jobs++;
      shift.bin++;
    }
  }

  // The weapon counter resets on navigation. Only export its new successes,
  // leaving weapon upgrades and the next run's difficulty entirely local.
  const rewardKey = "bcm-calico-ring-1";
  const countOK = n => Number.isSafeInteger(n) && n >= 0;
  function recordRingRuns(progress, storage) {
    try {
      storage ??= root.localStorage;
      const ledger = JSON.parse(storage.getItem(rewardKey) || '{"earned":0,"paid":0}');
      if (!countOK(ledger.earned) || !countOK(ledger.paid) || ledger.paid > ledger.earned) return null;
      const completed = progress?.completedRuns ?? 0;
      const recorded = progress?.recordedRuns ?? progress?.paidRuns ?? 0;
      if (!countOK(completed) || !countOK(recorded) || recorded > completed) return null;
      if (completed > recorded) {
        ledger.earned += completed - recorded;
        if (!countOK(ledger.earned)) return null;
        storage.setItem(rewardKey, JSON.stringify(ledger));
        progress.recordedRuns = completed;
      }
      return ledger;
    } catch { return null; }
  }

  // First victories belong to the local crew. Bind each to one hull before
  // crediting it. Reload can retry that hull, but cannot pay a second hull.
  const firstWins = ["tower", "shoal", "room0"];
  const firstKey = id => "bcm-calico-first-1:" + id;
  function recordFirstWin(id, storage) {
    if (!firstWins.includes(id)) return false;
    try {
      storage ??= root.localStorage;
      if (storage.getItem(firstKey(id)) != null) return false;
      storage.setItem(firstKey(id), "ready");
      return true;
    } catch { return false; }
  }

  function createSession(storage, shipId, deckCore) {
    const key = "bcm-calico-ship-1:" + encodeURIComponent(shipId);
    const read = k => { try { const raw = storage?.getItem(k); return raw ? JSON.parse(raw) : null; } catch { return null; } };
    const saved = read(key), migrate = shipId === "calico-evac";
    const roster = rosterFor(shipId);
    const fallbackDeck = { layout: { r1c1:"power", r1c2:"storage" }, crewCell:"r1c1" };
    let fit = deckCore.normalizeState(saved?.fit ?? (migrate ? read("bcm-mini-sim-calico-deck-1") : null) ?? fallbackDeck);
    const trip = saved?.voyage ?? (migrate && !saved ? read("bcm-mini-sim-calico-voyage-1") : null);
    let voyage = normalizeState({ ...trip, hull: saved ? (saved.version === 2 ? saved.lastKnownHull : saved.fallbackHull ?? trip?.hull) : trip?.hull }, roster);
    const pilotIds=roster.filter(p=>p.post==="pilot"||p.id==="pilot").map(p=>p.id);
    const atBridge=id=>voyage.crew[id]?.at==="bridge"&&voyage.crew[id]?.target==="bridge";
    // Legacy cockpit starts with its assigned, living bridge pilot in place.
    // Explicit null is persisted and must never be mistaken for a fresh ship.
    let helmCrew=Object.hasOwn(saved||{},"helmCrew")?(pilotIds.includes(saved.helmCrew)?saved.helmCrew:null):(pilotIds.find(atBridge)??null);
    const helmCrewId=()=>helmCrew&&atBridge(helmCrew)?helmCrew:null;
    const helmReady=damage=>{const id=helmCrewId();return !!id&&!damage?.isCrewSurvivalClaimed?.(id)&&!damage?.crewSurvival?.(id)?.incapacitated&&(damage?.systemPower?.("helm")??1)>0;};
    const traffic = trafficState(saved?.traffic);
    const shift = restoreShift(saved?.shift,traffic.delivered);
    let ticks = bounded(saved?.ticks, Number.MAX_SAFE_INTEGER, 0), started = saved?.started === true;
    // Monotonic browser time is never persisted as a wall-clock timestamp.
    // Only completed active ticks survive reload, with no offline catch-up.
    let anchor=null,carry=0;
    // Persist elapsed exposure, never a second mutable set of need values.
    // Older saves begin at full needs: no retroactive hunger or offline catch-up.
    let needsTicks=bounded(saved?.needsTicks,ticks,0);
    const debts=(key,period,fallback)=>Object.fromEntries(roster.map(({id})=>{
      const max=Math.min(needsTicks,debtCap(period));
      return [id,bounded(saved?.[key]?.[id],max,Math.min(max,fallback))];
    }));
    const workTicks=debts("workTicks",NEED_PERIOD_SECONDS.energy,0);
    const foodTicks=debts("foodTicks",NEED_PERIOD_SECONDS.satiety,needsTicks);
    const waterTicks=debts("waterTicks",NEED_PERIOD_SECONDS.water,needsTicks);
    const moveProgress=Object.fromEntries(roster.map(({id})=>[id,bounded(saved?.moveProgress?.[id],EXHAUSTION.moveDenominator-1,0)]));
    let fatigueShots=bounded(saved?.fatigueShots,EXHAUSTION.hitEvery-1,0);
    const supplyCapacity=roster.length*SUPPLY_RULES.capacityPerCrew;
    const initialSupplies=roster.length*SUPPLY_RULES.initialPerCrew;
    const supplies={food:bounded(saved?.supplies?.food,supplyCapacity,initialSupplies),
      water:bounded(saved?.supplies?.water,supplyCapacity,initialSupplies)};
    const workshopStock={scrap:bounded(saved?.workshopStock?.scrap,supplyCapacity,0),filter:bounded(saved?.workshopStock?.filter,supplyCapacity,0),
      // R7 step 1: last open-space sector already stripped by an EVA haul (one scrap per sector visit).
      salvaged:typeof saved?.workshopStock?.salvaged==="string"?saved.workshopStock.salvaged:null,
      // R7 layers (IDEA-144): each wreck strips fittings -> systems -> hull plates, one layer per visit.
      wrecks:Object.fromEntries(Object.entries(saved?.workshopStock?.wrecks??{}).filter(([k,v])=>/^-?\d+,-?\d+$/.test(k)&&Number.isSafeInteger(v)&&v>0).slice(-64).map(([k,v])=>[k,Math.min(v,WRECK_LAYERS.length)])),
      // R7 step 2: suit air tanks; each EVA haul spends one, refilled only in port.
      suitAir:bounded(saved?.workshopStock?.suitAir,SUIT_AIR_MAX,SUIT_AIR_MAX)};
    const needs=id=>Object.hasOwn(workTicks,id)?crewNeeds(foodTicks[id],workTicks[id],waterTicks[id]):null;
    // One persistent assignment per actual crew slot, independent of panel visibility.
    // Older saves keep their manual orders; the UI opts new expeditions into auto.
    const jobs=Object.fromEntries(roster.map(({id,room})=>{
      const job=saved?.jobs?.[id];
      return [id,{auto:job?.auto===true,duty:isRoom(job?.duty)?job.duty:(voyage.crew[id]?.target||room),
        task:(job?.auto===true||job?.manualNeed===true)&&["food","water","rest","return"].includes(job.task)?job.task:"duty",
        manualNeed:job?.manualNeed===true&&["food","water","rest","return"].includes(job.task)}];
    }));
    // Temporary safety orders are saved separately from regular duty, repair
    // and direct-control orders. The only atmosphere owner is ShipDamage.
    const emergencies=Object.fromEntries(Object.entries(saved?.emergencies??{}).filter(([id,e])=>
      Object.hasOwn(jobs,id)&&isRoom(e?.returnTarget)&&isRoom(e?.shelter)).map(([id,e])=>[id,{
      returnTarget:e.returnTarget,shelter:e.shelter,stable:bounded(e.stable,3,0)}]));
    // Rescue assignments belong to the same roster and survive a reload.
    const savedRescue=saved?.rescue;
    let rescue=savedRescue&&savedRescue.patient!==savedRescue.helper&&
      Object.hasOwn(jobs,savedRescue.patient)&&Object.hasOwn(jobs,savedRescue.helper)&&
      isRoom(savedRescue.helperDuty)&&isRoom(savedRescue.patientDuty)?
      {patient:savedRescue.patient,helper:savedRescue.helper,helperDuty:savedRescue.helperDuty,
        patientDuty:savedRescue.patientDuty,destination:isRoom(savedRescue.destination)?savedRescue.destination:null,phase:["approach","carry","aid","blocked"].includes(savedRescue.phase)?savedRescue.phase:"approach",carry:bounded(savedRescue.carry,RESCUE.carryTicks-1,0)}:null;
    const involved=id=>!!rescue&&(rescue.patient===id||rescue.helper===id);
    function safeRoom(room,damage){
      const condition=compartmentConditions(room,damage);
      return habitableRoom(condition);
    }
    function nearestShelter(at,damage) {
      let best=null,score=Infinity;
      for(const room of Object.keys(NODES)){
        if(!isRoom(room)||!safeRoom(room,damage))continue;
        let node=at,cost=0;
        for(let i=0;i<Object.keys(NODES).length&&node!==room;i++){
          const next=nextNode(node,room,damage);
          if(next===node){cost=Infinity;break;}
          node=next;
          cost+=safeRoom(node,damage)?1:9;
        }
        if(node===room&&cost<score){score=cost;best=room;}
      }
      return best;
    }
    function routeNodes(from,to,damage){
      const route=[];
      for(let i=0;i<Object.keys(NODES).length&&from!==to;i++){
        const next=nextNode(from,to,damage);
        if(next===from)return null;
        route.push(next);from=next;
      }
      return from===to?route:null;
    }
    function rescuePlan(helper,patient,damage,airSeconds,carryProgress=0,preferred=null){
      const approach=routeNodes(helper.at,patient.at,damage);
      if(!approach)return null;
      const available=Math.max(0,(Number(airSeconds)||0)-RESCUE.airMargin);
      const needsReserve=n=>!breathableRoom(compartmentConditions(n,damage));
      const approachTicks=[helper.at,...approach].slice(0,-1).filter(needsReserve).length;
      const options=[];
      for(const destination of Object.keys(NODES)){
        if(!isRoom(destination)||!safeRoom(destination,damage))continue;
        const carry=routeNodes(patient.at,destination,damage);
        if(!carry)continue;
        // Survival advances before movement; count unsafe origins, including
        // the patient's room where the rescuer waits during the carry.
        const origins=[patient.at,...carry].slice(0,-1);
        let carryTicks=origins.filter(needsReserve).length*RESCUE.carryTicks;
        if(!approach.length&&origins.length&&needsReserve(patient.at))
          carryTicks-=Math.min(RESCUE.carryTicks-1,Math.max(0,carryProgress));
        const exposure=(approachTicks+carryTicks)*VOYAGE_TICK_MS/1000;
        const heatRisk=[helper.at,...approach,...origins].reduce((sum,n)=>sum+thermalExposure(compartmentConditions(n,damage)),0);
        if(exposure>available+1e-9)continue;
        options.push({approach,carry,destination,exposure,heatRisk});
      }
      // Keep the assigned refuge unless it becomes unsafe or inaccessible.
      // Prefer medical care when initially feasible, otherwise stabilize locally.
      return options.find(p=>p.destination===preferred)||options.find(p=>p.destination==="medbay")||
        options.sort((a,b)=>(a.exposure*8+a.carry.length+a.heatRisk)-(b.exposure*8+b.carry.length+b.heatRisk))[0]||null;
    }
    function setCrewTarget(id,node){
      const m=voyage.crew[id];
      if(!m||!ADJACENCY.has(node)||m.target===node)return;
      voyage={...voyage,crew:{...voyage.crew,[id]:{...m,target:node}}};
    }
    function moveCrewNode(id,node){
      const m=voyage.crew[id];
      if(!m||!ADJACENCY.get(m.at)?.includes(node))return;
      voyage={...voyage,crew:{...voyage.crew,[id]:{...m,at:node,target:node}}};
    }
    function finishRescue(){
      if(!rescue)return;
      const {helper,patient,helperDuty,patientDuty}=rescue;rescue=null;
      for(const [id,duty] of [[helper,helperDuty],[patient,patientDuty]]){
        if(emergencies[id])emergencies[id].returnTarget=duty;
        else voyage=order(voyage,id,duty);
      }
    }
    function planRescue(options){
      const D=options?.damage;
      if(!D?.crewSurvival)return;
      const health=id=>D.crewSurvival(id);
      const unavailable=id=>isControlled(id)||D.isCrewSurvivalClaimed?.(id);
      function findRescue(patientId) {
        const patients=Object.entries(voyage.crew).filter(([id,m])=>{
          const condition=health(id);
          return (patientId?id===patientId&&condition?.health<RESCUE.recoveryHealth:condition?.incapacitated)&&
            !unavailable(id)&&!(m.at==="medbay"&&safeRoom(m.at,D));
        });
        let best=null;
        for(const [patient,pm] of patients)for(const [helper,hm] of Object.entries(voyage.crew)){
          const h=health(helper);
          if(helper===patient||helper===rescue?.helper||!jobs[helper].auto||jobs[helper].task!=="duty"||
            maintenance?.id===helper||emergencies[helper]||unavailable(helper)||
            !h||h.incapacitated||needs(helper).energy<EXHAUSTION.threshold)continue;
          // A lone reactor/turret operator is not reassigned during combat.
          if(options.encounterActive&&voyage.pirate&&["power","turret"].includes(jobs[helper].duty)&&
             !Object.entries(voyage.crew).some(([id,m])=>id!==helper&&m.at===hm.at&&m.target===hm.at&&
              !unavailable(id)&&!health(id)?.incapacitated))continue;
          const route=rescuePlan(hm,pm,D,h.airSeconds);
          if(!route)continue;
          const score=route.approach.length+route.carry.length*RESCUE.carryTicks+route.exposure;
          if(!best||score<best.score)best={patient,helper,score,destination:route.destination};
        }
        return best?{patient:best.patient,helper:best.helper,helperDuty:jobs[best.helper].duty,
          patientDuty:jobs[best.patient].duty,destination:best.destination,phase:"approach",carry:0}:null;
      }
      if(rescue){
        const h=health(rescue.helper),p=health(rescue.patient);
        if(!h||h.incapacitated||unavailable(rescue.helper)||unavailable(rescue.patient)||
          !p||p.health>=RESCUE.recoveryHealth){finishRescue();}
      }
      if(!rescue)rescue=findRescue();
      if(!rescue)return;
      const h=voyage.crew[rescue.helper],p=voyage.crew[rescue.patient];
      if(rescue.phase==="aid"&&h.at===p.at&&safeRoom(p.at,D)){
        setCrewTarget(rescue.helper,h.at);setCrewTarget(rescue.patient,p.at);return;
      }
      const plan=rescuePlan(h,p,D,health(rescue.helper)?.airSeconds,rescue.phase==="carry"?rescue.carry:0,rescue.destination);
      if(!plan){
        // The original rescuer can be cut off while another still has a safe route.
        const replacement=findRescue(rescue.patient);
        if(replacement||!safeRoom(h.at,D)){
          finishRescue();
          rescue=replacement;
          return;
        }
        rescue.phase="blocked";rescue.carry=0;
        setCrewTarget(rescue.helper,h.at);setCrewTarget(rescue.patient,p.at);
        return;
      }
      rescue.destination=plan.destination;
      if(h.at!==p.at){
        rescue.phase="approach";rescue.carry=0;
        setCrewTarget(rescue.helper,p.at);setCrewTarget(rescue.patient,p.at);return;
      }
      if(p.at===plan.destination){
        rescue.phase="aid";rescue.carry=0;
        setCrewTarget(rescue.helper,p.at);setCrewTarget(rescue.patient,p.at);return;
      }
      rescue.phase="carry";
      setCrewTarget(rescue.helper,plan.destination);setCrewTarget(rescue.patient,plan.destination);
    }
    function performRescue(options){
      if(!rescue||!options.damage)return;
      const D=options.damage,h=voyage.crew[rescue.helper],p=voyage.crew[rescue.patient];
      if(rescue.phase==="approach"){
        const next=nextNode(h.at,p.at,D);
        if(next!==h.at&&passageOpen(h.at,next,D))moveCrewNode(rescue.helper,next);
      }else if(rescue.phase==="carry"&&h.at===p.at){
        if(++rescue.carry<RESCUE.carryTicks)return;
        rescue.carry=0;
        const next=nextNode(p.at,p.target,D);
        if(next!==p.at&&passageOpen(p.at,next,D)){
          moveCrewNode(rescue.helper,next);moveCrewNode(rescue.patient,next);
        }
      }
    }
    function planEmergencies(damage){
      if(!damage)return;
      for(const [id,member] of Object.entries(voyage.crew)){
        if(involved(id)||isControlled(id)||damage.isCrewSurvivalClaimed?.(id)||damage.crewSurvival?.(id)?.incapacitated)continue;
        let e=emergencies[id];
        if(!e&&(!safeRoom(member.at,damage)||!safeRoom(member.target,damage))){
          const shelter=nearestShelter(member.at,damage);
          if(!shelter)continue;
          e=emergencies[id]={returnTarget:isRoom(member.target)?member.target:jobs[id].duty,shelter,stable:0};
        }
        if(!e)continue;
        // A second breach can invalidate a refuge before the crew gets there.
        if(!safeRoom(e.shelter,damage)||(member.at!==e.shelter&&nextNode(member.at,e.shelter,damage)===member.at)){
          const shelter=nearestShelter(member.at,damage);
          if(shelter)e.shelter=shelter;
          e.stable=0;
        }
        if(safeRoom(e.returnTarget,damage)&&safeRoom(member.at,damage)&&(member.at===e.returnTarget||nextNode(member.at,e.returnTarget,damage)!==member.at))e.stable=Math.min(3,e.stable+1);
        else e.stable=0;
        if(e.stable>=3){
          delete emergencies[id];voyage=order(voyage,id,e.returnTarget);
        }else voyage=order(voyage,id,e.shelter);
      }
    }
    const validSupply=kind=>kind==="food"||kind==="water";
    const hasSupplyNeed=(id,kind)=>started&&voyage.hull>0&&validSupply(kind)&&supplies[kind]>0&&!!needs(id)&&
      needs(id)[kind==="food"?"satiety":"water"]<100;
    const reachable=(at,to,damage)=>at===to||nextNode(at,to,damage)!==at;
    const freeRations=(kind,except)=>supplies[kind]-Object.entries(jobs).filter(([id,j])=>id!==except&&j.task===kind).length-(kind==="water"&&production&&!production.loaded?1:0);
    // The larder is short below half of its starting rations; meals cooked on the deck fill it up to there.
    const larderShort=()=>started&&voyage.hull>0&&supplies.food*2<initialSupplies;
    function canUseSupply(id,kind,damage){
      const m=voyage.crew[id],job=jobs[id];
      return hasSupplyNeed(id,kind)&&!!m&&job.task==="duty"&&freeRations(kind,id)>0&&
        !involved(id)&&!emergencies[id]&&maintenance?.id!==id&&production?.id!==id&&!isControlled(id)&&
        !damage?.isCrewSurvivalClaimed?.(id)&&!damage?.crewSurvival?.(id)?.incapacitated&&
        safeRoom("cargo",damage)&&reachable(m.at,"cargo",damage);
    }
    function consumeSupply(id,kind,damage){
      if(!hasSupplyNeed(id,kind)||voyage.crew[id]?.at!=="cargo"||!safeRoom("cargo",damage))return false;
      if(kind==="water"&&production&&!production.loaded&&supplies.water<=1)return false;
      const debt=kind==="food"?foodTicks:waterTicks;
      const period=kind==="food"?NEED_PERIOD_SECONDS.satiety:NEED_PERIOD_SECONDS.water;
      debt[id]=restoreDebt(debt[id],period);
      supplies[kind]--;return true;
    }
    const REPAIR_TICKS=5, PRODUCTION_TICKS=8;
    const savedProduction=saved?.production;
    let production=savedProduction&&Object.hasOwn(jobs,savedProduction.id)&&isRoom(savedProduction.returnTarget)?
      {id:savedProduction.id,returnTarget:savedProduction.returnTarget,loaded:savedProduction.loaded===true,
        cancel:savedProduction.cancel===true,progress:bounded(savedProduction.progress,PRODUCTION_TICKS-1,0),phase:"travel"}:null;
    function productionWorker(id,options){
      const D=options?.damage,m=voyage.crew[id];
      if(!m||involved(id)||emergencies[id]||isControlled(id)||maintenance?.id===id||
         jobs[id].task!=="duty"||D?.isCrewSurvivalClaimed?.(id)||D?.crewSurvival?.(id)?.incapacitated)return false;
      // Production must not shut down the only reactor operator.
      if(jobs[id].duty==="power"&&!Object.entries(voyage.crew).some(([other,c])=>other!==id&&
        c.at==="power"&&c.target==="power"&&!involved(other)&&!emergencies[other]&&!D?.crewSurvival?.(other)?.incapacitated&&!D?.isCrewSurvivalClaimed?.(other)))return false;
      if(options?.encounterActive&&voyage.pirate&&jobs[id].duty==="turret")return false;
      return safeRoom("cargo",D)&&safeRoom("workshop",D)&&reachable(m.at,"cargo",D)&&reachable("cargo","workshop",D);
    }
    function finishProduction(){
      if(!production)return false;
      const {id,returnTarget}=production;production=null;
      if(emergencies[id])emergencies[id].returnTarget=returnTarget;
      else if(isControlled(id))controls[controlSlot(id)].target=returnTarget;
      else if(involved(id)){if(rescue.helper===id)rescue.helperDuty=returnTarget;else rescue.patientDuty=returnTarget;}
      else voyage=order(voyage,id,returnTarget);
      return true;
    }
    function cancelProduction(){
      if(!production||production.cancel)return false;
      if(!production.loaded)return finishProduction();
      production.cancel=true;production.phase="return";return true;
    }
    function productionDestination(){return production?.cancel||!production?.loaded?"cargo":"workshop";}
    function planProduction(options){
      if(!production)return;
      const {id}=production,D=options?.damage;
      if(voyage.hull<=0||involved(id)||emergencies[id]||isControlled(id)||D?.isCrewSurvivalClaimed?.(id)||D?.crewSurvival?.(id)?.incapacitated){production.phase="paused";return;}
      if(options?.encounterActive&&voyage.pirate&&jobs[id].duty==="turret"){
        voyage=order(voyage,id,"turret");
        production.phase="paused";
        return;
      }
      const room=productionDestination(),m=voyage.crew[id];
      if(!safeRoom(room,D)||!reachable(m.at,room,D)){production.phase="blocked";setCrewTarget(id,m.at);return;}
      voyage=order(voyage,id,room);production.phase=production.cancel?"return":production.loaded?"travel":"fetch";
    }
    function workProduction(options,wasAtWork){
      if(!production||!wasAtWork||["paused","blocked"].includes(production.phase))return;
      const {id}=production,D=options?.damage,room=productionDestination(),m=voyage.crew[id];
      if(m.at!==room||m.target!==room||!safeRoom(room,D)||involved(id)||emergencies[id]||isControlled(id)||D?.crewSurvival?.(id)?.incapacitated||D?.isCrewSurvivalClaimed?.(id))return;
      if(production.cancel){
        if(workshopStock.scrap>=supplyCapacity||supplies.water>=supplyCapacity){production.phase="blocked";return;}
        workshopStock.scrap++;supplies.water++;finishProduction();return;
      }
      if(!production.loaded){
        if(workshopStock.scrap<1||supplies.water<1){finishProduction();return;}
        workshopStock.scrap--;supplies.water--;production.loaded=true;production.phase="travel";
        voyage=order(voyage,id,"workshop");return;
      }
      if(!status(voyage,options).online||workshopStock.filter>=supplyCapacity){production.phase="paused";return;}
      production.phase="work";
      if(++production.progress<PRODUCTION_TICKS)return;
      workshopStock.filter++;finishProduction();
    }
    let maintenance=saved?.maintenance&&Object.hasOwn(jobs,saved.maintenance.id)&&isRoom(saved.maintenance.returnTarget)?
      {id:saved.maintenance.id,returnTarget:saved.maintenance.returnTarget,progress:bounded(saved.maintenance.progress,REPAIR_TICKS-1,0),phase:"travel"}:null;
    const controls=[null,null];
    const controlSlot=id=>controls.findIndex(control=>control?.id===id);
    const isControlled=id=>controlSlot(id)>=0;
    function canOrderRepair(id,options){
      const D=options?.damage;
      return started&&!maintenance&&production?.id!==id&&!involved(id)&&!emergencies[id]&&Object.hasOwn(jobs,id)&&voyage.hull>0&&voyage.credits>=RULES.repairCost&&
        !D?.isCrewSurvivalClaimed?.(id)&&!D?.crewSurvival?.(id)?.incapacitated&&
        (D?D.hp()>0&&D.hp()<D.maxHp()-1e-6:voyage.hull<RULES.maxHull);
    }
    function finishMaintenance(){
      if(!maintenance)return false;
      const {id,returnTarget}=maintenance;maintenance=null;
      if(emergencies[id])emergencies[id].returnTarget=returnTarget;
      else if(isControlled(id))controls[controlSlot(id)].target=returnTarget;
      else voyage=order(voyage,id,returnTarget);
      return true;
    }
    // Resume the physical journey after evacuation or direct control.
    function planMaintenance(options){
      if(!maintenance)return;
      const {id}=maintenance,D=options?.damage,m=voyage.crew[id];
      if(!m||voyage.hull<=0||involved(id)||emergencies[id]||isControlled(id)||
         D?.isCrewSurvivalClaimed?.(id)||D?.crewSurvival?.(id)?.incapacitated){
        maintenance.phase="paused";return;
      }
      if(!safeRoom("workshop",D)||!reachable(m.at,"workshop",D)){
        maintenance.phase="blocked";setCrewTarget(id,m.at);return;
      }
      voyage=order(voyage,id,"workshop");
      if(maintenance.phase==="blocked")maintenance.phase="travel";
    }
    function workMaintenance(options,wasAtWork){
      if(!maintenance)return;
      const {id}=maintenance,D=options?.damage,m=voyage.crew[id];
      if(!m||voyage.hull<=0||voyage.credits<RULES.repairCost||
         (D?D.hp()>=D.maxHp()-1e-6:voyage.hull>=RULES.maxHull)){finishMaintenance();return;}
      if(involved(id)||emergencies[id]||isControlled(id)||D?.isCrewSurvivalClaimed?.(id)||D?.crewSurvival?.(id)?.incapacitated){maintenance.phase="paused";return;}
      if(maintenance.phase==="blocked")return;
      if(m.at!=="workshop"||m.target!=="workshop"||!wasAtWork){maintenance.phase="travel";return;}
      if(!safeRoom("workshop",D)||!status(voyage,options).canRepair){maintenance.phase="paused";return;}
      maintenance.phase="work";maintenance.progress++;
      if(maintenance.progress<REPAIR_TICKS)return;
      // The existing repair applies one completed workshop interval to BCMShipDamage.
      // Credit is debited only if the physical repair succeeds.
      voyage=repair(voyage,options);finishMaintenance();
    }
    function releaseControl(slot=0){
      const control=controls[slot];
      if(!control)return false;
      const {id,target}=control;controls[slot]=null;
      if(voyage.crew[id])voyage=order(voyage,id,target);
      save();return true;
    }
    function planJobs(options){
      const damage=options?.damage;
      for(const [id,job] of Object.entries(jobs)){
        if(involved(id)||emergencies[id]||isControlled(id)||maintenance?.id===id||production?.id===id||(!job.auto&&!job.manualNeed)||damage?.isCrewSurvivalClaimed?.(id)||damage?.crewSurvival?.(id)?.incapacitated)continue;
        const member=voyage.crew[id], values=needs(id);
        if(job.task==="food"||job.task==="water"){
          const kind=job.task;
          if(supplies[kind]<=0||!safeRoom("cargo",damage)||!reachable(member.at,"cargo",damage))job.task="return";
          else if(member.at==="cargo"){
            consumeSupply(id,kind,damage);job.task="return";
          }else {voyage=order(voyage,id,"cargo");continue;}
        }
        if(job.task==="rest"){
          if(values.energy>=AUTO_NEEDS.restUntil||!safeRoom("medbay",damage)||!reachable(member.at,"medbay",damage))job.task="return";
          else {voyage=order(voyage,id,"medbay");continue;}
        }
        // Do not abandon the only reactor or turret operator for ordinary
        // needs in the middle of an encounter, unless severely depleted.
        const relief=Object.entries(voyage.crew).some(([other,m])=>other!==id&&
          m.at===job.duty&&m.target===job.duty&&!emergencies[other]&&
          !isControlled(other)&&maintenance?.id!==other&&
          !damage?.isCrewSurvivalClaimed?.(other)&&!damage?.crewSurvival?.(other)?.incapacitated&&
          needs(other).energy>=EXHAUSTION.threshold);
        const critical=options?.encounterActive&&voyage.pirate&&
          ["power","turret"].includes(job.duty)&&!relief&&values.energy>10&&values.satiety>10&&values.water>10;
        if(job.auto&&job.task==="duty"&&!critical){
          if(values.water<=AUTO_NEEDS.rationAt&&freeRations("water",id)>0&&safeRoom("cargo",damage)&&reachable(member.at,"cargo",damage))job.task="water";
          else if(values.satiety<=AUTO_NEEDS.rationAt&&freeRations("food",id)>0&&safeRoom("cargo",damage)&&reachable(member.at,"cargo",damage))job.task="food";
          else if(values.energy<=AUTO_NEEDS.restAt&&safeRoom("medbay",damage)&&reachable(member.at,"medbay",damage))job.task="rest";
        }
        if(job.task==="return"&&member.at===job.duty){job.task="duty";job.manualNeed=false;}
        const target=job.task==="food"||job.task==="water"?"cargo":job.task==="rest"?"medbay":job.duty;
        voyage=order(voyage,id,target);
      }
    }
    const canBuySupply=(kind,options)=>started&&validSupply(kind)&&supplies[kind]<supplyCapacity-(kind==="water"&&production?.loaded?1:0)&&
      voyage.credits>=SUPPLY_RULES.price&&voyage.hull>0&&portOf(voyage.sector)==="oni"&&
      status(voyage,options).online&&staffed(voyage.crew,"cargo",options?.damage)&&!voyage.pirate;
    const canBuyScrap=options=>started&&voyage.hull>0&&portOf(voyage.sector)==="oni"&&
      workshopStock.scrap<supplyCapacity-(production?.loaded?1:0)&&voyage.credits>=SUPPLY_RULES.price&&
      status(voyage,options).online&&staffed(voyage.crew,"cargo",options?.damage)&&!voyage.pirate;
    const sectorKey=sector=>sector?sector.x+","+sector.y:null;
    const salvageAvailable=options=>started&&voyage.hull>0&&!!voyage.sector&&portOf(voyage.sector)===null&&!voyage.pirate&&
      workshopStock.suitAir>0&&workshopStock.salvaged!==sectorKey(voyage.sector)&&(workshopStock.wrecks[sectorKey(voyage.sector)]??0)<WRECK_LAYERS.length&&workshopStock.scrap<supplyCapacity-(production?.loaded?1:0)&&status(voyage,options).online;
    const canSalvageScrap=options=>salvageAvailable(options)&&staffed(voyage.crew,"cargo",options?.damage);
    // The deck checks the actual airlock cell; do not require the schematic
    // cargo operator to be present while that same operator is outside.
    const canPhysicalSalvage=(id,options)=>salvageAvailable(options)&&Object.hasOwn(jobs,id)&&
      options?.sectorKey===sectorKey(voyage.sector)&&Number.isSafeInteger(options?.physicalScrap)&&options.physicalScrap>=0&&options.physicalScrap<supplyCapacity&&
      !options.damage?.crewSurvival?.(id)?.incapacitated;
    function creditSalvage(){const key=sectorKey(voyage.sector);workshopStock.scrap++;workshopStock.suitAir--;workshopStock.salvaged=key;
      const{[key]:taken=0,...rest}=workshopStock.wrecks;workshopStock.wrecks={...rest,[key]:taken+1};save();return true;}
    const chooseProducer=(options,id)=>id!==undefined?(productionWorker(id,options)?id:null):
      Object.keys(jobs).filter(id=>productionWorker(id,options)).sort((a,b)=>(voyage.crew[a].at==="workshop"?0:1)-(voyage.crew[b].at==="workshop"?0:1))[0]??null;
    const canCraftFilter=(options,id)=>started&&!production&&voyage.hull>0&&workshopStock.scrap>0&&freeRations("water",null)>0&&
      workshopStock.filter<supplyCapacity&&status(voyage,options).online&&!!chooseProducer(options,id);
    const canInstallFilter=options=>started&&voyage.hull>0&&workshopStock.filter>0&&
      options?.damage?.shipInfo?.().id===shipId&&options.damage.canInstallFilter?.()===true&&
      status(voyage,options).online&&staffed(Object.fromEntries(Object.entries(voyage.crew).filter(([id])=>production?.id!==id&&maintenance?.id!==id&&!involved(id))),"workshop",options.damage);
    function advanceTick(options){
      controls.forEach((control,slot)=>{
        if(control&&(voyage.hull<=0||options?.damage?.isCrewSurvivalClaimed?.(control.id)||options?.damage?.crewSurvival?.(control.id)?.incapacitated))releaseControl(slot);
      });
      const deckRest=Object.fromEntries(Object.entries(options?.deckRest||{}).filter(([id,room])=>
        Object.hasOwn(voyage.crew,id)&&Object.hasOwn(DECK_COMPARTMENTS,room)&&!options.damage?.isCrewSurvivalClaimed?.(id)));
      if((options?.crewActive===true||Object.keys(deckRest).length)&&voyage.hull>0){
        needsTicks++;
        let physicalChanged=false;
        for(const [id,member] of Object.entries(voyage.crew)){
          const bunkRoom=deckRest[id];
          if(options.crewActive!==true&&!bunkRoom)continue;
          foodTicks[id]=Math.min(debtCap(NEED_PERIOD_SECONDS.satiety),foodTicks[id]+1);
          waterTicks[id]=Math.min(debtCap(NEED_PERIOD_SECONDS.water),waterTicks[id]+1);
          // Stationary medbay rest restores work debt at the same active-time rate.
          const room=bunkRoom||member.at;
          const condition=compartmentConditions(room,options.damage);
          const firstAid=rescue?.patient===id&&rescue.phase==="aid"&&
            voyage.crew[rescue.helper]?.at===member.at&&!options.damage?.isCrewSurvivalClaimed?.(rescue.helper)&&
            !options.damage?.crewSurvival?.(rescue.helper)?.incapacitated;
          const resting=(bunkRoom?!!condition:(firstAid||(member.at==="medbay"&&member.target==="medbay")))&&safeRoom(room,options.damage);
          if(!options.damage?.isCrewSurvivalClaimed?.(id)){
            physicalChanged=!!options.damage?.advanceCrewSurvival?.(id,VOYAGE_TICK_MS,DECK_COMPARTMENTS[room],resting,undefined,(condition?.water??0)>.6)||physicalChanged;
            if(options.damage?.crewSurvival?.(id)?.incapacitated&&!involved(id))setCrewTarget(id,member.at);
          }
          workTicks[id]=Math.max(0,Math.min(debtCap(NEED_PERIOD_SECONDS.energy),workTicks[id]+(resting?-1:1)));
        }
        if(physicalChanged)options.damage.save();
        if(options.crewActive===true){
          planRescue(options);
          planEmergencies(options.damage);
          planJobs(options);
          planMaintenance(options);
          planProduction(options);
        }
      }
      const producer=production&&voyage.crew[production.id],destination=productionDestination();
      const wasAtProduction=producer?.at===destination&&producer?.target===destination;
      const worker=maintenance&&voyage.crew[maintenance.id];
      const wasAtWork=worker?.at==="workshop"&&worker?.target==="workshop";
      ticks++;
      voyage=marketTick(voyage,ticks);
      if(options?.crewActive===true){
        const atHome = options.encounterActive !== false && portOf(voyage.sector)==="oni";
        const watch = atHome && status(voyage,options);
        advanceTraffic(traffic, !!(watch && watch.online && watch.turretStaffed && voyage.hull>0));
        // An open map has no sector, but is not a departure.
        if (options.inTransit || (voyage.sector && options.encounterActive!==false))
          advanceShift(shift,traffic,portOf(voyage.sector),!!options.inTransit);
      }
      if(options?.crewActive===true){
        for(const [id,member] of Object.entries(voyage.crew)){
          if(member.at===member.target||needs(id).energy>=EXHAUSTION.threshold)moveProgress[id]=0;
        }
        voyage=step(voyage,{...options,canMove(id){
          if(involved(id)||options.damage?.crewSurvival?.(id)?.incapacitated)return false;
          if(needs(id).energy>=EXHAUSTION.threshold)return true;
          moveProgress[id]+=EXHAUSTION.moveNumerator;
          if(moveProgress[id]<EXHAUSTION.moveDenominator)return false;
          moveProgress[id]-=EXHAUSTION.moveDenominator;return true;
        }});
        performRescue(options);
      }else voyage=step(voyage,{...options,canMove:id=>!involved(id)&&!options?.damage?.crewSurvival?.(id)?.incapacitated});
      if(options?.crewActive===true){workMaintenance(options,wasAtWork);workProduction(options,wasAtProduction);}
      if(helmCrew&&!atBridge(helmCrew))helmCrew=null;
    }
    const awards = firstWins.filter(id => Array.isArray(saved?.awards) && saved.awards.includes(id));
    function claimFirstWins() {
      let total = 0;
      for (const id of firstWins) {
        if (awards.includes(id) || voyage.credits > 999998) continue;
        try {
          const owner = storage.getItem(firstKey(id));
          if (owner === "ready") storage.setItem(firstKey(id), key);
          else if (owner !== key) continue;
          // Balance and receipt are a single localStorage write.
          if (read(key)?.awards?.includes?.(id)) continue;
          const before = voyage;
          voyage = { ...voyage, credits: voyage.credits + 2 };
          awards.push(id);
          if (save()) total += 2;
          else { awards.pop(); voyage = before; }
        } catch { /* Storage unavailable: leave the victory unclaimed. */ }
      }
      return total;
    }
    let ringEarnings = bounded(saved?.ringEarnings, 1_000_000, 0);
    let ringReceipt = countOK(saved?.ringReceipt) ? saved.ringReceipt : 0;
    function claimRingReward(progress) {
      const ledger = recordRingRuns(progress, storage);
      if (!ledger || ledger.paid === ledger.earned) return 0;
      const write = () => storage.setItem(rewardKey, JSON.stringify(ledger));
      try {
        // If navigation interrupted a payout, the receipt and balance were
        // either saved together or neither was written. Check even across hulls.
        if (ledger.pending) {
          const {ship, end} = ledger.pending;
          if (!countOK(end) || end <= ledger.paid || end > ledger.earned ||
              typeof ship !== "string" || !ship.startsWith("bcm-calico-ship-1:")) return 0;
          const receipt = JSON.parse(storage.getItem(ship) || "null")?.ringReceipt;
          if (receipt === end) ledger.paid = end;
          delete ledger.pending;
          write();
        }
        const runs = Math.min(ledger.earned - ledger.paid, Math.floor((1_000_000 - voyage.credits) / 2));
        if (runs <= 0) return 0;
        const amount = 2 * runs;
        ledger.pending = {ship:key, end:ledger.paid + runs};
        write();
        const old = {voyage, ringEarnings, ringReceipt};
        ringReceipt = ledger.pending.end;
        voyage = { ...voyage, credits: voyage.credits + amount };
        ringEarnings = Math.min(1_000_000, ringEarnings + amount);
        if (!save()) {
          ({voyage, ringEarnings, ringReceipt} = old);
          return 0;
        }
        ledger.paid = ringReceipt;
        delete ledger.pending;
        try { write(); } catch { /* The next claim reconciles the saved receipt. */ }
        return amount;
      } catch { return 0; }
    }
    function save() {
      const { hull, ...trip } = voyage;
      for(const control of controls)if(control&&trip.crew[control.id])trip.crew={...trip.crew,[control.id]:{...trip.crew[control.id],target:control.target}};
      try { storage?.setItem(key, JSON.stringify({ version:2, shipId, fit, helmCrew, awards, ringEarnings, ringReceipt, voyage:trip, lastKnownHull:hull, traffic, shift, ticks, started, needsTicks, workTicks, foodTicks, waterTicks, supplies, workshopStock, moveProgress, fatigueShots, jobs, maintenance, emergencies, rescue, production })); return !!storage; } catch { return false; }
    }
    if (saved?.version !== 2 && (saved || trip)) save();
    return {
      claimFirstWins, awards: () => awards.slice(),
      claimRingReward, ringEarnings: () => ringEarnings,
      key, shipId, roster: () => roster, fit: () => fit, voyage: () => voyage, started: () => started, ticks: () => ticks,
      start(options) { if (!started) { started=true;if(options?.auto===true)for(const job of Object.values(jobs))job.auto=true;save(); } },
      helmCrewId,helmReady,
      /** Who can take the empty helm now: { id } or why nobody can. A pilot in the hold keeps to that work. */
      /** BUG-116: the suit's kit raises the unconscious pilot when nobody else is at the helm. */
      aidPilot(damage){return pilotIds.some(id=>!!damage?.crewSurvival?.(id)?.incapacitated&&!!damage.aidCrew?.(id));},
      pilotForHelm(damage){
        const alive=pilotIds.filter(id=>!damage?.crewSurvival?.(id)?.incapacitated);
        if(!alive.length)return {id:null,reason:"down"};
        const id=alive.find(id=>!damage?.isCrewSurvivalClaimed?.(id));
        return id?{id,reason:null}:{id:null,reason:"busy"};
      },
      setPhysicalHelm(id,damage){
        if(id!==null&&(!pilotIds.includes(id)||damage?.isCrewSurvivalClaimed?.(id)||damage?.crewSurvival?.(id)?.incapacitated))return false;
        if(helmCrew===id&&(id===null||atBridge(id)))return true;
        // The actual walking cell next to the console is authoritative.
        // Synchronize the schematic only on physical arrival, never on an order.
        if(id!==null){
          if(involved(id))finishRescue();
          if(isControlled(id))releaseControl(controlSlot(id));
          if(maintenance?.id===id)finishMaintenance();
          if(production?.id===id)cancelProduction();
          jobs[id]={auto:false,duty:"bridge",task:"duty"};
          voyage={...voyage,crew:{...voyage.crew,[id]:{...voyage.crew[id],at:"bridge",target:"bridge"}}};
        }
        helmCrew=id;save();return true;
      },
      job(id){return Object.hasOwn(jobs,id)?{...jobs[id]}:null;},
      controlled:(slot=0)=>controls[slot]?.id??null,
      emergency:id=>emergencies[id]?{...emergencies[id]}:null,
      rescue:id=>involved(id)?{...rescue,role:rescue.patient===id?"patient":"helper"}:null,
      maintenance:()=>maintenance?{...maintenance,total:REPAIR_TICKS}:null,
      production:()=>production?{...production,total:PRODUCTION_TICKS}:null,
      cancelProduction(){if(!cancelProduction())return false;save();return true;},
      canOrderRepair,
      orderRepair(id,options){
        if(!canOrderRepair(id,options))return false;
        if(isControlled(id))releaseControl(controlSlot(id));
        maintenance={id,returnTarget:isRoom(voyage.crew[id].target)?voyage.crew[id].target:jobs[id].duty,progress:0,phase:"travel"};
        voyage=order(voyage,id,"workshop");save();return true;
      },
      cancelRepair(){if(!finishMaintenance())return false;save();return true;},
      beginControl(id,damage,slot=0){
        if(slot!==0&&slot!==1)return false;
        if(!started||voyage.hull<=0||!voyage.crew[id]||damage?.isCrewSurvivalClaimed?.(id)||damage?.crewSurvival?.(id)?.incapacitated)return false;
        if(isControlled(id))return controlSlot(id)===slot;
        if(involved(id))finishRescue();
        releaseControl(slot);
        const member=voyage.crew[id];
        controls[slot]={id,target:emergencies[id]?.returnTarget??(maintenance?.id===id?maintenance.returnTarget:production?.id===id?production.returnTarget:(isRoom(member.target)?member.target:jobs[id].duty))};
        voyage={...voyage,crew:{...voyage.crew,[id]:{...member,target:member.at}}};
        save();return true;
      },
      moveControlled(node,damage,slot=0){
        const id=controls[slot]?.id,m=voyage.crew[id];
        if(!m||m.at!==m.target||!ADJACENCY.get(m.at)?.includes(node)||!passageOpen(m.at,node,damage)||damage?.isCrewSurvivalClaimed?.(id)||damage?.crewSurvival?.(id)?.incapacitated)return false;
        voyage={...voyage,crew:{...voyage.crew,[id]:{...m,target:node}}};
        save();return true;
      },
      endControl:releaseControl,
      neighbours(id,damage){const at=voyage.crew[id]?.at;return [...(ADJACENCY.get(at)||[])].filter(node=>passageOpen(at,node,damage));},
      setAuto(id,on){
        if(!Object.hasOwn(jobs,id))return false;
        if(involved(id))finishRescue();
        if(isControlled(id))releaseControl(controlSlot(id));
        if(maintenance?.id===id)finishMaintenance();
        if(production?.id===id)cancelProduction();
        const job=jobs[id];job.auto=on===true;job.task="duty";job.manualNeed=false;
        if(emergencies[id])emergencies[id].returnTarget=job.duty;
        else if(production?.id!==id)voyage=order(voyage,id,job.duty);
        save();return true;
      },
      command(id,room){
        if(!Object.hasOwn(jobs,id)||!isRoom(room))return false;
        if(involved(id))finishRescue();
        if(isControlled(id))releaseControl(controlSlot(id));
        if(maintenance?.id===id)finishMaintenance();
        if(production?.id===id){production.returnTarget=room;cancelProduction();}
        if(id===helmCrew&&room!=="bridge")helmCrew=null;
        jobs[id]={auto:false,duty:room,task:"duty"};
        if(emergencies[id])emergencies[id].returnTarget=room;
        else if(production?.id!==id)voyage=order(voyage,id,room);save();return true;
      },
      setFit(next) { if (next !== fit) { fit=next; save(); } },
      setVoyage(next) { if (next !== voyage) { voyage=next; save(); } },
      tick(options) { if (!started) return voyage; advanceTick(options); save(); return voyage; },
      needs,
      supplies:()=>({...supplies,capacity:supplyCapacity}),
      canUseSupply,canBuySupply,larderShort,
      addMeal(){if(!larderShort())return false;supplies.food++;save();return true;},
      workshopStock:()=>{const taken=workshopStock.wrecks[sectorKey(voyage.sector)]??0;return{...workshopStock,wrecks:{...workshopStock.wrecks},capacity:supplyCapacity,wreckLayer:WRECK_LAYERS[taken]??null};},
      canBuyScrap,canSalvageScrap,canPhysicalSalvage,canCraftFilter,canInstallFilter,
      installFilter(options){
        if(!canInstallFilter(options))return false;
        // Debit before installing: a reload cannot reuse a successfully installed cartridge.
        workshopStock.filter--;save();
        if(!options.damage.installFilter()){workshopStock.filter++;save();return false;}
        return true;
      },
      buyScrap(options){if(!canBuyScrap(options))return false;workshopStock.scrap++;voyage={...voyage,credits:voyage.credits-SUPPLY_RULES.price};save();return true;},
      refillSuit(){if(!started||!voyage.sector||portOf(voyage.sector)===null||workshopStock.suitAir>=SUIT_AIR_MAX)return false;workshopStock.suitAir=SUIT_AIR_MAX;save();return true;},
      salvageScrap(options){return canSalvageScrap(options)&&creditSalvage();},
      completePhysicalSalvage(id,options){return canPhysicalSalvage(id,options)&&creditSalvage();},
      craftFilter(options,id){
        if(!canCraftFilter(options,id))return false;
        id=chooseProducer(options,id);
        production={id,returnTarget:jobs[id].duty,loaded:false,cancel:false,progress:0,phase:"fetch"};
        voyage=order(voyage,id,"cargo");save();return true;
      },
      useSupply(id,kind,damage){
        if(!canUseSupply(id,kind,damage))return false;
        const job=jobs[id];job.manualNeed=true;job.task=kind;
        voyage=order(voyage,id,"cargo");
        save();return true;
      },
      buySupply(kind,options){
        if(!canBuySupply(kind,options))return false;
        supplies[kind]++;
        voyage={...voyage,credits:voyage.credits-SUPPLY_RULES.price};save();return true;
      },
      fire(options){
        if(!started||!status(voyage,options).canFire)return {fired:false,hit:false};
        const turret=Object.entries(voyage.crew).filter(([id,member])=>member.at==="turret"&&member.target==="turret"&&!options?.damage?.isCrewSurvivalClaimed?.(id)&&!options?.damage?.crewSurvival?.(id)?.incapacitated);
        const exhausted=turret.length>0&&turret.every(([id])=>needs(id).energy<EXHAUSTION.threshold);
        let hit=true;
        if(exhausted){
          // The turn-based turret has no aiming simulation; alternate hits
          // and misses to implement 50% accuracy without random test outcomes.
          hit=fatigueShots===0;
          fatigueShots=(fatigueShots+1)%EXHAUSTION.hitEvery;
        }
        const previous=voyage.convoy;
        voyage=fire(voyage,{...options,hit});
        if(previous!=="repelled"&&voyage.convoy==="repelled")workshopStock.scrap=Math.min(supplyCapacity,workshopStock.scrap+1);
        save();return {fired:true,hit};
      },
      stationShift:()=>({
        ...shift, completed:shift.jobs-shift.start, kits:traffic.delivered-shift.jobs,
        capacity:BIN_CAPACITY, required:SORT_TICKS, seconds:Math.floor(shift.elapsed*VOYAGE_TICK_MS/1000)
      }),
      collectStationScrap(){
        if(shift.away || portOf(voyage.sector)!=="oni" || !started || !voyage.hull)return 0;
        const count=Math.min(shift.bin,supplyCapacity-workshopStock.scrap);
        if(count<=0)return 0;
        workshopStock.scrap+=count;
        shift.bin-=count;
        save();
        return count;
      },
      traffic:()=>({...traffic, ...supplyRun(traffic.serial,traffic.escort), duration:ROUTE_TICKS}),
      activeSeconds:()=>ticks*VOYAGE_TICK_MS/1000,
      phase:(context)=>voyagePhase(voyage,context),
      suspend(){anchor=null;},
      advanceTo(now,options){
        if(!started||!Number.isFinite(now))return voyage;
        if(anchor===null){anchor=now;return voyage;}
        if(now<anchor)return voyage;
        carry+=Math.min(MAX_ADVANCE_MS,now-anchor);anchor=now;
        const count=Math.floor(carry/VOYAGE_TICK_MS);
        carry-=count*VOYAGE_TICK_MS;
        for(let i=0;i<count;i++){
          options?.beforeTick?.();
          advanceTick(options);
        }
        if(count)save();
        return voyage;
      }
    };
  }

  root.BCMCalicoVoyageCore = Object.freeze({
    NODES, LINKS, CREW, PORTS, RULES, MARKET, marketTick, supplyRun, PHASES, nextNode, VOYAGE_TICK_MS, MAX_ADVANCE_MS, voyagePhase, NEED_PERIOD_SECONDS, SUPPLY_RULES, WRECK_LAYERS, EXHAUSTION, AUTO_NEEDS, RESCUE, crewNeeds,
    DECK_COMPARTMENTS, MIN_BREATHABLE_AIR, passageOpen, compartmentAir, compartmentConditions, habitableRoom, breathableRoom, thermalExposure, staffed, createState, normalizeState, locate, order, step, status, trade, fire, repair, projectDamage, recordFirstWin, recordRingRuns, createSession, rosterFor, crewSeatId, emergencyRepair
  });
})(typeof window !== "undefined" ? window : globalThis);
