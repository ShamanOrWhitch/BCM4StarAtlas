// Owner 23.11.2026: "у нас нет никакого управления у телефонов ни у First Planet, ни у гонок".
// The island and the race had touch buttons gated only by CSS: `hidden` + `max-md:grid` /
// `[@media(pointer:coarse)]:grid`. A WordPress theme's `.hidden{display:none!important}`
// wins over that, and where it showed (standalone, phone emulation) it was a wall of 12 big
// tiles over the game. Now a shared TouchPad: shown by code on a touch device, a stick on
// the left, a few round action buttons on the right, rare actions small.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const ROOT = new URL("../mini-sim/first-planet/src/", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

test("a shared TouchPad: shown by code on touch devices, stick on the left, round buttons on the right", () => {
  assert.ok(existsSync(new URL("components/touch-pad.tsx", ROOT)), "no touch pad component");
  const pad = read("components/touch-pad.tsx");
  assert.match(pad, /export function isTouchDevice\(/);
  assert.match(pad, /ontouchstart/);
  assert.match(pad, /maxTouchPoints/);
  assert.match(pad, /\(pointer: coarse\)/);
  assert.match(pad, /data-bcm-touch-stick/, "no stick");
  assert.match(pad, /data-bcm-touch-button/, "no action buttons");
  assert.match(pad, /setPointerCapture/, "a finger sliding off a button leaves it held");
  assert.doesNotMatch(pad, /className="[^"]*\bhidden\b/, "the pad is gated by the `hidden` class a WordPress theme can force");
});

test("the island and the race use the TouchPad, not the CSS-gated tile wall", () => {
  for (const file of ["components/desert-island.tsx", "components/shoal-race.tsx"]) {
    const src = read(file);
    assert.match(src, /<TouchPad\b/, `${file} has no touch pad`);
    assert.match(src, /isTouchDevice\(\)|useTouchDevice\(\)/, `${file} does not decide by the device`);
    assert.doesNotMatch(src, /\[@media\(pointer:coarse\)\]:grid/, `${file} still shows its tile wall by CSS only`);
  }
  const race = read("components/shoal-race.tsx");
  assert.match(race, /code: "KeyW"[\s\S]{0,80}Газ/, "no throttle on the race pad");
});

test("a finger held still on a touch control is not a long press: no menu, no text selection", () => {
  const root = read("components/touch-pad.tsx").match(/data-bcm-touch-pad=""[\s\S]*?<Stick\b/)[0];
  assert.match(root, /onContextMenu=\{\(event\) => event\.preventDefault\(\)\}/);
  for (const rule of ["userSelect", "WebkitUserSelect", "WebkitTouchCallout"]) assert.ok(root.includes(rule + ': "none"'), rule);
});

test("BUG-065 faction flight exposes every pilot action on touch only when flying", () => {
  const view = read("components/battle-world.tsx");
  const pad = view.match(/live && touch && hud\?\.phase === "fly"[^]*?<TouchPad([^]*?)\/>/);
  assert.ok(pad);
  for (const code of ["KeyW","KeyS","KeyA","KeyD","KeyQ","KeyE","KeyR","KeyF","Space","KeyG","ShiftLeft"]) {
    assert.equal(pad[1].split('"'+code+'"').length,2,code);
    assert.ok(view.includes('has("'+code+'"'), code+" should drive a flight intent");
  }
  assert.match(view,/useTouchDevice\(\) && inputKind === "touch"/);
});

test("BUG-065 sector touch sends eight flight directions and boost through activeKeys",()=>{
  const view=read("components/sector-world.tsx");
  const pad=view.match(/touch && info && !error[^]*?<TouchPad([^]*?)\/>/);
  assert.ok(pad);
  for (const code of ["KeyW","KeyS","KeyA","KeyD","KeyR","KeyF","KeyQ","KeyE","ShiftLeft"]) {
    assert.equal(pad[1].split('"'+code+'"').length,2,code);
    assert.ok(view.includes('has("'+code+'"'));
  }
  assert.match(view,/data-sector-hint=\{kind\}/);
  assert.match(view,/bindGamepad\(window, "sector"\)/);
});

test("BUG-065 Shoal has touch camera, recovery and handbrake and device-specific pause",()=>{
  const view=read("components/shoal-race.tsx");
  assert.match(view,/touchRace && !hud.pitting/);
  assert.match(view,/code: "KeyZ", label: "Ручник"/);
  assert.match(view,/code: "KeyV", label: "Камера", onTap: .*viewRef.current/);
  assert.match(view,/code: "KeyR", label: "На трассу", onTap: .*respawnYou/);
  assert.match(view,/inputKind === "touch" \? "Нажми «Дальше»/);
});
