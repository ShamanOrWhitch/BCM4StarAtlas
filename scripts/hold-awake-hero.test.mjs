// BUG-110 (owner 26.12.2026): with an unconscious pilot no key and no pad did anything in the hold of any ship but the Calico.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (f) => readFileSync(new URL("../mini-sim/assets/js/" + f, import.meta.url), "utf8");
const src = read("hull-dive.js"), cut = (name) => { const start = src.indexOf("function " + name + "("); let depth = 0, end = src.indexOf("{", start); for (let i = end; ; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) { end = i + 1; break; } } return src.slice(start, end); };
const wakeSeat = vm.runInNewContext("(" + cut("wakeSeat") + ")"), crew = (name, down, recovering = false) => ({ name, recovering, survival: { read: () => ({ incapacitated: down }) } });
test("alone, the player is the Crew who can walk, and posts go with their holders", () => {
  const p = [crew("pilot", true), crew("navigator", false)], posts = { gun: 1, radar: -1, helm: 0 };
  assert.equal(wakeSeat(p, posts), true); assert.deepEqual(p.map((x) => x.name), ["navigator", "pilot"]); assert.deepEqual(posts, { gun: 0, radar: -1, helm: 1 });
  assert.equal(wakeSeat(p, posts), false, "they change places for ever");
  for (const q of [[crew("a", false), crew("b", true)], [crew("a", true), crew("b", true)], [crew("a", true)], [crew("a", true), crew("b", false, true)]]) assert.equal(wakeSeat(q, {}), false);
  const back = [crew("pilot", false, true), crew("navigator", false)]; assert.equal(wakeSeat(back, {}), true, "a pilot who is still coming round holds the controls");
});
test("nobody left to help: the suit's kit wakes him once, with air to get away, and heals nobody who stands", () => {
  const store = new Map(), w = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, addEventListener() {}, console }; w.window = w;
  const ctx = vm.createContext(w); store.set("bcm-ship-damage-v1", JSON.stringify({ version: 1, shipId: "pearce-f4", crewSurvival: { pilot: { reserveMs: 0, hpMilli: 0 }, navigator: { reserveMs: 9000, hpMilli: 50000 } } }));
  vm.runInContext(read("ship-damage-core.js"), ctx); const D = ctx.BCMShipDamage; D.setShip?.({ id: "pearce-f4" });
  if (D.shipInfo?.().id !== "pearce-f4") return assert.fail("the ship was not chosen: " + JSON.stringify(D.shipInfo?.()));
  const pilot = D.claimCrewSurvival("pilot"), other = D.claimCrewSurvival("navigator"); assert.equal(pilot.read().incapacitated, true);
  assert.equal(pilot.firstAid(), true); assert.equal(pilot.read().health, 25); assert.ok(pilot.read().airSeconds >= 30); assert.equal(pilot.firstAid(), false); assert.equal(other.firstAid(), false); assert.equal(other.read().health, 50);
});
