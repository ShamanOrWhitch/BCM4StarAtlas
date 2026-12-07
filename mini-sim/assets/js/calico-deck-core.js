(function (root) {
  "use strict";

  const SIZE = 5;
  const DECK = ["..B..", ".###.", "#####", "#####", ".###."];
  const MODULES = Object.freeze({
    power: Object.freeze({ id: "power", limit: 1 }),
    storage: Object.freeze({ id: "storage", limit: 1 }),
    relay: Object.freeze({ id: "relay", limit: 2 })
  });

  const CELLS = Object.freeze(DECK.flatMap((line, row) =>
    [...line].flatMap((tile, col) => tile === "." ? [] : [
      Object.freeze({ id: "r" + row + "c" + col, row, col, kind: tile === "B" ? "bridge" : "bay" })
    ])
  ));
  const bays = new Map(CELLS.filter((cell) => cell.kind === "bay").map((cell) => [cell.id, cell]));

  function wrapRotation(turns) {
    return ((turns % 4) + 4) % 4;
  }

  function stateWith(layout, crewCell, rotation, prepared) {
    return Object.freeze({ layout: Object.freeze(layout), crewCell, rotation, prepared });
  }

  function createState() {
    return stateWith({}, null, 0, false);
  }

  function adjacent(firstId, secondId) {
    const first = bays.get(firstId);
    const second = bays.get(secondId);
    return Math.abs(first.row - second.row) + Math.abs(first.col - second.col) === 1;
  }

  function readiness({ layout, crewCell }) {
    const installed = Object.keys(layout).filter((id) => bays.has(id));
    const generator = installed.find((id) => layout[id] === "power");
    const storage = installed.find((id) => layout[id] === "storage");
    const staffed = !!generator && generator === crewCell;
    const missing = [];
    if (!generator) missing.push("power");
    if (!storage) missing.push("storage");
    if (!staffed) missing.push("crew");

    const poweredCells = [];
    if (staffed) {
      const reachable = new Set([generator]);
      const relays = installed.filter((id) => layout[id] === "relay");
      // Newly reached relays are visited in the same pass. Storage only receives power.
      for (const source of reachable) {
        for (const relay of relays) {
          if (adjacent(source, relay)) reachable.add(relay);
        }
      }
      poweredCells.push(...reachable);
      if (storage) {
        if (poweredCells.some((source) => adjacent(source, storage))) poweredCells.push(storage);
        else missing.push("connection");
      }
    }
    return { ready: missing.length === 0, missing, poweredCells };
  }

  function normalizeState(value) {
    if (!value || typeof value !== "object") return createState();
    const layout = {};
    const saved = value.layout;
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      const counts = new Map();
      for (const bay of bays.keys()) {
        if (!Object.hasOwn(saved, bay)) continue;
        const part = saved[bay];
        if (typeof part !== "string" || !Object.hasOwn(MODULES, part)) continue;
        const count = counts.get(part) ?? 0;
        if (count >= MODULES[part].limit) continue;
        layout[bay] = part;
        counts.set(part, count + 1);
      }
    }
    const crewCell = typeof value.crewCell === "string" && layout[value.crewCell] === "power"
      ? value.crewCell : null;
    const rotation = Number.isSafeInteger(value.rotation) ? wrapRotation(value.rotation) : 0;
    const prepared = value.prepared === true && readiness({ layout, crewCell }).ready;
    return stateWith(layout, crewCell, rotation, prepared);
  }

  function place(state, cellId, part) {
    if (!bays.has(cellId)) return state;
    const current = state.layout[cellId];
    const layout = { ...state.layout };
    if (part === null) {
      if (!current) return state;
      delete layout[cellId];
    } else {
      if (typeof part !== "string" || !Object.hasOwn(MODULES, part) || current) return state;
      const count = Object.values(state.layout).filter((installed) => installed === part).length;
      if (count >= MODULES[part].limit) return state;
      layout[cellId] = part;
    }
    const crewCell = state.crewCell === cellId ? null : state.crewCell;
    return stateWith(layout, crewCell, state.rotation, false);
  }

  function assignCrew(state, cellId) {
    if (cellId === state.crewCell || (cellId !== null && state.layout[cellId] !== "power")) return state;
    return stateWith(state.layout, cellId, state.rotation, false);
  }

  function rotate(state, quarterTurns) {
    if (!Number.isSafeInteger(quarterTurns)) return state;
    const rotation = wrapRotation(state.rotation + wrapRotation(quarterTurns));
    return rotation === state.rotation ? state : stateWith(state.layout, state.crewCell, rotation, state.prepared);
  }

  function viewPosition({ row, col }, rotation) {
    const last = SIZE - 1;
    switch (rotation) {
      case 1: return { row: col, col: last - row };
      case 2: return { row: last - row, col: last - col };
      case 3: return { row: last - col, col: row };
      default: return { row, col };
    }
  }

  function prepare(state) {
    if (state.prepared || !readiness(state).ready) return state;
    return stateWith(state.layout, state.crewCell, state.rotation, true);
  }

  root.BCMCalicoDeckCore = Object.freeze({
    SIZE, CELLS, MODULES, createState, normalizeState, place, assignCrew, rotate, viewPosition, readiness, prepare
  });
})(typeof window !== "undefined" ? window : globalThis);
