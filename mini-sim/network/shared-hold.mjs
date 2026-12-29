// IDEA-159, N5: one hold for the friends. The ship stays its owner's: the owner's game counts the damage and the toolkits,
// a guest sends what the hands do. The server only checks the shape of both and passes them on.
const ROOM_FIELDS = 11, PART_FIELDS = 4;
const numbers = (list, length) => Array.isArray(list) && list.length === length &&
  list.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e6);
const word = (value, most) => typeof value === "string" && value.length <= most;
const only = (value, fields) => value && typeof value === "object" && Object.keys(value).length === fields.length &&
  fields.every((field) => Object.hasOwn(value, field));

export const WORKS = new Set(["repair", "douse", "handPump", "setBulkhead", "setVent", "setEquipment", "resetBreaker"]);

export function isHoldState(state) {
  return only(state, ["id", "size", "category", "rooms", "parts", "doors", "gear", "kits"]) &&
    word(state.id, 48) && word(state.size, 20) && word(state.category, 80) &&
    Array.isArray(state.rooms) && state.rooms.length === 3 && state.rooms.every((room) => numbers(room, ROOM_FIELDS)) &&
    Array.isArray(state.parts) && state.parts.length === 13 && state.parts.every((part) => numbers(part, PART_FIELDS)) &&
    numbers(state.doors, 2) && numbers(state.gear, 2) && Number.isFinite(state.kits);
}

const text = (value, most) => word(value, most) && !/[\u0000-\u001f<>]/.test(value);
const CARD = (n) => Number.isInteger(n) && n >= 0 && n < 1e8;
const TRADES = new Set(["", "Command", "Flight", "Operator", "Engineering", "Medical", "Science", "Fitness", "Hospitality"]);
const DOINGS = new Set(["", "walk", "idle", "alarm", "wait", "toilet", "food", "rest", "plant", "water", "harvest", "clean", "mend", "unclog", "cook", "heal",
  "fuel", "load", "tune", "shield", "vent", "stow", "kit", "check", "help", "chat"]);   // the same words as WORK in hold-life.js
const ALARMS = new Set(["", "idle", "fire", "repair", "pump", "run"]);
const isCrewRow = (row) => Array.isArray(row) && row.length === 12 && CARD(row[0]) && text(row[1], 24) && text(row[2], 14) && TRADES.has(row[3]) &&
  numbers(row.slice(4, 7), 3) && DOINGS.has(row[7]) && DOINGS.has(row[8]) && numbers(row.slice(9, 11), 2) &&
  (row[11] === null || (Array.isArray(row[11]) && row[11].length === 4 && ALARMS.has(row[11][0]) && numbers(row[11].slice(1), 3)));

/** The day of the owner's Crew: who they are (the number of the NFT card, never a link), what they do, the garden, the water, the pipes. */
export function isHoldLife(life) {
  return only(life, ["place", "crew", "tanks", "pipes"]) && (life.place === "plain" || life.place === "calico") &&
    Array.isArray(life.crew) && life.crew.length <= 10 && life.crew.every(isCrewRow) &&
    numbers(life.tanks, 10) && [0, 1, 2, 3].includes(life.tanks[0]) &&
    Array.isArray(life.pipes) && life.pipes.length <= 4 && life.pipes.every((pipe) => Array.isArray(pipe) && pipe.length === 3 &&
      numbers([pipe[0], pipe[1] ?? 0, pipe[2]], 3));
}

/** Whose NFT stands for the players of one screen: [card, race]. */
export function isHoldHeroes(heroes) {
  return Array.isArray(heroes) && heroes.length <= 2 && heroes.every((one) => Array.isArray(one) && one.length === 2 && CARD(one[0]) && text(one[1], 24));
}

export function isHoldPeople(people) {
  return Array.isArray(people) && people.length <= 2 && people.every((one) => numbers(one, 3));
}

export function isHoldActs(acts) {
  return Array.isArray(acts) && acts.length <= 12 && acts.every((act) => Array.isArray(act) && act.length === 3 && WORKS.has(act[0]) &&
    (word(act[1], 20) || Number.isInteger(act[1])) && Number.isFinite(act[2]));
}
