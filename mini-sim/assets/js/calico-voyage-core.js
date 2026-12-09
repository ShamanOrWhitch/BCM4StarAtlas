(function (root) {
  "use strict";

  const NODES = Object.freeze({
    bridge: Object.freeze({ x: 50, y: 12, kind: "room" }),
    spine: Object.freeze({ x: 50, y: 30, kind: "corridor" }),
    port: Object.freeze({ x: 30, y: 43, kind: "corridor" }),
    starboard: Object.freeze({ x: 70, y: 43, kind: "corridor" }),
    turret: Object.freeze({ x: 70, y: 19, kind: "room" }),
    central: Object.freeze({ x: 50, y: 54, kind: "corridor" }),
    power: Object.freeze({ x: 30, y: 66, kind: "room" }),
    workshop: Object.freeze({ x: 70, y: 66, kind: "room" }),
    aft: Object.freeze({ x: 50, y: 74, kind: "corridor" }),
    cargo: Object.freeze({ x: 50, y: 90, kind: "room" })
  });
  const LINKS = Object.freeze([
    ["bridge", "spine"], ["spine", "port"], ["spine", "starboard"],
    ["spine", "central"], ["port", "power"], ["starboard", "turret"],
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
  const ADJACENCY = new Map(Object.keys(NODES).map((id) => [id, []]));
  for (const [from, to] of LINKS) {
    ADJACENCY.get(from).push(to);
    ADJACENCY.get(to).push(from);
  }
  const CREW_IDS = new Set(CREW.map(({ id }) => id));

  function isRoom(id) {
    return typeof id === "string" && Object.hasOwn(NODES, id) && NODES[id].kind === "room";
  }

  function createState() {
    return {
      sector: null,
      crew: Object.fromEntries(CREW.map(({ id, room }) => [id, { at: room, target: room }])),
      credits: 12, ore: 0, hull: RULES.maxHull, charge: 0,
      pirate: null, convoy: "pending", deliveries: 0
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

  function normalizeState(value) {
    const initial = createState();
    if (!value || typeof value !== "object") return initial;
    const crew = Object.fromEntries(CREW.map(({ id, room }) => {
      const saved = value.crew?.[id];
      return [id, {
        at: typeof saved?.at === "string" && ADJACENCY.has(saved.at) ? saved.at : room,
        target: isRoom(saved?.target) ? saved.target : room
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
      credits: bounded(value.credits, 1_000_000, initial.credits),
      charge: bounded(value.charge, RULES.maxCharge, initial.charge),
      deliveries: bounded(value.deliveries, 1_000_000, initial.deliveries)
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
    if (!CREW_IDS.has(crewId) || !isRoom(roomId) || state.crew[crewId].target === roomId) return state;
    return {
      ...state,
      crew: { ...state.crew, [crewId]: { ...state.crew[crewId], target: roomId } }
    };
  }

  function nextNode(start, target) {
    const queue = [{ id: start, first: start }];
    const visited = new Set([start]);
    for (const { id, first } of queue) {
      if (id === target) return first;
      for (const neighbour of ADJACENCY.get(id)) {
        if (visited.has(neighbour)) continue;
        visited.add(neighbour);
        queue.push({ id: neighbour, first: id === start ? neighbour : first });
      }
    }
    return start;
  }

  function staffed(crew, room) {
    return Object.values(crew).some(({ at, target }) => at === room && target === room);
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
    const powerStaffed = staffed(state.crew, "power");
    const online = powered && powerStaffed;
    const cargoStaffed = staffed(state.crew, "cargo");
    const turretStaffed = staffed(state.crew, "turret");
    const workshopStaffed = staffed(state.crew, "workshop");
    const readyToTrade = online && cargoStaffed && !combat && state.hull > 0;
    return {
      port, combat, online, powerStaffed, cargoStaffed, turretStaffed, workshopStaffed,
      canBuy: readyToTrade && port === "oni" &&
        state.credits >= RULES.buyPrice && state.ore < RULES.maxOre,
      canSell: readyToTrade && port === "opus" && state.ore > 0,
      canFire: !!combat && online && turretStaffed &&
        state.hull > 0 && state.charge === RULES.maxCharge,
      canRepair: workshopStaffed && (damage ? damage.hp() < damage.maxHp() - 1e-6 : state.hull < RULES.maxHull) &&
        (state.hull === 0 || state.credits >= RULES.repairCost)
    };
  }

  function step(state, { powered = false, damage = null, encounterActive = true } = {}) {
    state = projectDamage(state, damage);
    const movements = CREW.filter(({ id }) => state.crew[id].at !== state.crew[id].target);
    const crew = movements.length ? { ...state.crew } : state.crew;
    for (const { id } of movements) {
      const { at, target } = crew[id];
      crew[id] = { at: nextNode(at, target), target };
    }

    const charge = powered && state.hull > 0 && staffed(crew, "power") && staffed(crew, "turret")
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
      return { ...state, credits: state.credits - RULES.buyPrice, ore: state.ore + 1 };
    }
    if (direction === "sell" && access.canSell) {
      return {
        ...state, credits: state.credits + RULES.sellPrice, ore: state.ore - 1,
        deliveries: state.deliveries + 1
      };
    }
    return state;
  }

  function fire(state, options) {
    if (!status(state, options).canFire) return state;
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
      return { ...projectDamage(state, damage), credits: state.hull === 0 ? state.credits : state.credits - RULES.repairCost };
    }
    return {
      ...state,
      hull: Math.min(RULES.maxHull, state.hull + 2),
      credits: state.hull === 0 ? state.credits : state.credits - RULES.repairCost
    };
  }

  // One session owns fitting and voyage independently of dialog visibility.
  function createSession(storage, shipId, deckCore) {
    const key = "bcm-calico-ship-1:" + encodeURIComponent(shipId);
    const read = k => { try { const raw = storage?.getItem(k); return raw ? JSON.parse(raw) : null; } catch { return null; } };
    const saved = read(key), migrate = shipId === "calico-evac";
    const fallbackDeck = { layout: { r1c1:"power", r1c2:"storage" }, crewCell:"r1c1" };
    let fit = deckCore.normalizeState(saved?.fit ?? (migrate ? read("bcm-mini-sim-calico-deck-1") : null) ?? fallbackDeck);
    const trip = saved?.voyage ?? (migrate && !saved ? read("bcm-mini-sim-calico-voyage-1") : null);
    let voyage = normalizeState({ ...trip, hull: saved ? saved.fallbackHull : trip?.hull });
    let ticks = bounded(saved?.ticks, Number.MAX_SAFE_INTEGER, 0), started = saved?.started === true;
    function save() {
      const { hull, ...trip } = voyage;
      try { storage?.setItem(key, JSON.stringify({ version:1, shipId, fit, voyage:trip, fallbackHull:hull, ticks, started })); } catch {}
    }
    return {
      key, shipId, fit: () => fit, voyage: () => voyage, started: () => started, ticks: () => ticks,
      start() { if (!started) { started=true; save(); } },
      setFit(next) { if (next !== fit) { fit=next; save(); } },
      setVoyage(next) { if (next !== voyage) { voyage=next; save(); } },
      tick(options) { if (!started) return voyage; ticks++; voyage=step(voyage,options); save(); return voyage; }
    };
  }

  root.BCMCalicoVoyageCore = Object.freeze({
    NODES, LINKS, CREW, PORTS, RULES,
    createState, normalizeState, locate, order, step, status, trade, fire, repair, projectDamage, createSession
  });
})(typeof window !== "undefined" ? window : globalThis);
