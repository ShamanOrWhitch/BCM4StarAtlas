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

export function isHoldPeople(people) {
  return Array.isArray(people) && people.length <= 2 && people.every((one) => numbers(one, 3));
}

export function isHoldActs(acts) {
  return Array.isArray(acts) && acts.length <= 12 && acts.every((act) => Array.isArray(act) && act.length === 3 && WORKS.has(act[0]) &&
    (word(act[1], 20) || Number.isInteger(act[1])) && Number.isFinite(act[2]));
}
