// BUG-093, second part: "оружие никак не приспособлено к рукам". A shot pushes the gun and both
// hands back, a reload takes the second hand to the belt and returns it. Aim must not change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const ctx = vm.createContext({ console });
ctx.window = ctx;
for (const f of ["crew-rig.js", "crew-core.js"]) vm.runInContext(read("mini-sim/assets/js/" + f), ctx);
const C = ctx.BCMCrewCore;

class V {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z = this.z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { return this.set(v.x, v.y, v.z); }
  clone() { return new V(this.x, this.y, this.z); }
  add(v) { return this.set(this.x + v.x, this.y + v.y, this.z + v.z); }
}
const sprite = () => ({ position: new V(), scale: new V(1, 1, 1), center: new V(), visible: true, renderOrder: 8, userData: {}, material: { map: null, rotation: 0 } });
const THREE = {
  Vector3: V,
  Sprite: class { constructor(m) { Object.assign(this, sprite()); this.material = m; } },
  SpriteMaterial: class { constructor(o) { Object.assign(this, { map: null, rotation: 0 }, o); } }
};
const tex = (w, h) => ({ image: { width: w, height: h }, repeat: { x: 1 }, offset: { x: 0 }, userData: {} });

const ring = read("mini-sim/assets/js/ring-platformer.js").replace(/\r\n/g, "\n");
const fn = (name) => { const a = ring.indexOf(`      function ${name}(`); return ring.slice(a, ring.indexOf("\n      }\n", a) + 9); };
const { updateHeldWeapon, heldHandTint } = new Function("window", "THREE", "crewSelection", "heldWeaponTexture", "heldHandTexture",
  ["updateHeldWeapon", "updateHeldMagazine", "updateHeldHands", "heldHandTint", "armHandPoint", "playerWeaponHand", "playerWeaponGrip"].map(fn).join("") + "return {updateHeldWeapon, heldHandTint};")(ctx, THREE, [{ species: "Human" }], (type, face, part) => ({ part }), () => ({ hand: true }));

const leading = (hands, facing) => (hands[1].x - hands[0].x) * facing > 0 ? 1 : 0;

function pilot(facing, arms) {
  const full = tex(200, 400); full.image.getContext = () => null;
  const arm = (center, pivotX) => ({ texture: tex(20, 100), center, width: .1, top: .3, height: .26, pivotX });
  full.userData = { bcmCutoutReady: true, bcmLegParts: { image: full.image, splittable: true, kneeY: .73, shinTop: .7,
    bodyTexture: tex(200, 400), shinTextures: [tex(100, 120), tex(100, 120)], shinWidths: [.5, .5], shinCenters: [-.25, .25], shinHeight: .3,
    arms: arms && [arm(-.36, .7), arm(.36, .3)] } };
  const combat = C.createCrewCombatState ? C.createCrewCombatState() : {};
  Object.assign(combat, { time: 10, facing, beamVisualImpulse: null });
  C.crewSetBeamWeapon(combat, "pulse", 1, true);
  const p = { index: 0, worldX: 5, worldY: 0, facing, combat, sprite: sprite(), legs: [sprite(), sprite()], heldWeapon: sprite(), heldMagazine: sprite(), heldHands: [sprite(), sprite()], crewTexture: full };
  p.heldHands.forEach((h) => { h.material.color = { setStyle(v) { this.style = v; } }; });
  return { p, combat, draw(time) {
    combat.time = time;
    C.applyCrewFigure(THREE, p.sprite, p.legs, { crew: { species: "Human" }, facing, moving: false, grounded: true, vy: 0, speed: 0, index: 0, beamCombat: combat, holding: true },
      0, { texture: full, height: 1.78, feetY: 0, place: (along, y) => ({ x: 5 + along, y, z: .45 }) });
    updateHeldWeapon(p);
    const hands = p.legs.slice(2).filter((l) => l.visible).map((l) => ({ x: l.position.x, turn: l.material.rotation }));
    return { hands, mag: p.heldMagazine.visible && { x: p.heldMagazine.position.x, y: p.heldMagazine.position.y, turn: p.heldMagazine.material.rotation },
      gunY: p.heldWeapon.position.y, size: p.heldWeapon.scale.x, part: p.heldWeapon.material.map.part, gun: p.heldWeapon.position.x, turn: p.heldWeapon.material.rotation, muzzle: p.weaponMuzzle.clone() };
  } };
}

for (const facing of [1, -1]) for (const arms of [true, false]) {
  const who = `${facing > 0 ? "right" : "left"}, ${arms ? "two arms" : "no separate arms"}`;
  test("a shot kicks the gun back and up, then it settles: " + who, () => {
    const { combat, draw } = pilot(facing, arms), rest = draw(10);
    assert.equal(rest.hands.length, arms ? 2 : 0);
    assert.ok(Math.abs(rest.turn) < 1e-9);
    combat.beamVisualImpulse = { at: 10, strength: C.crewBeamWeaponProfile(combat).recoil, facing };
    let back = 0, up = 0;
    for (let t = 10; t < 10.3; t += 1 / 60) {
      const now = draw(t);
      back = Math.max(back, (rest.gun - now.gun) * facing);
      up = Math.max(up, now.turn * facing);
      if (arms) {
        const lead = leading(rest.hands, facing);
        assert.ok(Math.abs((now.gun - now.hands[lead].x) - (rest.gun - rest.hands[lead].x)) < 1e-9, "the gun leaves the hand");
      }
    }
    assert.ok(back > .04 && back < .3, `the gun moves back ${back.toFixed(3)} m`);
    assert.ok(up > .08 && up < .25, `the muzzle rises ${up.toFixed(3)} rad`);
    const after = draw(10.4);
    assert.ok(Math.abs(after.gun - rest.gun) < 1e-9 && Math.abs(after.turn) < 1e-9, "the gun does not come back");
  });

  test("a reload takes the second hand to the belt and back: " + who, () => {
    const { combat, draw } = pilot(facing, arms), rest = draw(10), length = C.crewBeamWeaponProfile(combat).reload;
    combat.beamWeaponState.reloadUntil = 10 + length;
    const start = draw(10), mid = draw(10 + length * .4), end = draw(10 + length * .999);
    assert.ok(Math.abs(start.turn) < .01 && Math.abs(end.turn) < .01, "the gun jumps at the start or the end");
    assert.ok(mid.turn * facing > .3, "the gun does not tip up");
    assert.ok(Math.abs(mid.muzzle.x - rest.muzzle.x) < 1e-9 && Math.abs(mid.muzzle.y - rest.muzzle.y) < 1e-9, "a drawn tilt moves the shot");
    if (!arms) return;
    const lead = leading(rest.hands, facing), second = 1 - lead;
    assert.equal(mid.hands[lead].turn, rest.hands[lead].turn, "the leading hand lets go");
    assert.ok(Math.abs(mid.hands[second].turn) < .1 && Math.abs(rest.hands[second].turn) > 1, "the second hand stays on the gun");
    assert.ok(Math.abs(end.hands[second].turn - rest.hands[second].turn) < .02, "the second hand does not return");
  });
}

for (const facing of [1, -1]) for (const arms of [true, false]) test(`a reload carries the magazine to the belt and a new one back: ${facing}, ${arms ? "two arms" : "no separate arms"}`, () => {
  const { p, combat, draw } = pilot(facing, arms), rest = draw(10), length = C.crewBeamWeaponProfile(combat).reload;
  assert.equal(rest.mag, false); assert.equal(rest.part, "loaded");
  combat.beamWeaponState.reloadUntil = 10 + length;
  const at = (q) => draw(10 + length * q);
  // Where the magazine is drawn on the gun: canvas 60,43 against the grip at 43.5,40.96.
  const well = (d) => { const x = facing * d.size * 16.5 / 128, y = -d.size * .5 * 2.04 / 64;
    return { x: d.gun + x * Math.cos(d.turn) - y * Math.sin(d.turn), y: d.gunY + x * Math.sin(d.turn) + y * Math.cos(d.turn) }; };
  const off = (d) => Math.hypot(d.mag.x - well(d).x, d.mag.y - well(d).y);
  const start = at(.001), out = at(.28), belt = at(.4), back = at(.52), end = at(.779), done = at(.8);
  assert.ok(start.mag && off(start) < .005, "the magazine jumps out of the gun");
  assert.ok(end.mag && off(end) < .005, "the magazine does not reach the gun");
  assert.equal(done.mag, false); assert.equal(done.part, "loaded");
  assert.equal(belt.mag, false, "the magazine hangs in the air while the hand is at the belt");
  for (const d of [start, out, belt, back, end]) assert.equal(d.part, "empty", "two magazines at once");
  assert.ok(off(out) > .15 && out.mag.y < well(out).y && back.mag.y < well(back).y, "the magazine does not go down to the belt");
  let last = start.mag;
  for (let q = .005; q < .28; q += .005) { const m = at(q).mag; assert.ok(Math.hypot(m.x - last.x, m.y - last.y) < .06, "the magazine jumps"); last = m; }
  if (arms) { const arm = p.legs.slice(2).find((l) => Math.abs(l.material.rotation) < .1); at(.28);
    assert.ok(arm && Math.abs(p.heldMagazine.position.x - arm.position.x) < .03 && p.heldMagazine.position.y < arm.position.y, "the second hand does not hold it"); }
  p.sprite.visible = false; assert.equal(at(.1).mag, false, "a blinking pilot leaves the magazine behind"); p.sprite.visible = true;
  p.hang = {}; updateHeldWeapon(p); assert.equal(p.heldMagazine.visible, false);
});

test("a pilot without combat holds the gun still", () => {
  const player = { time: 1.04, beamVisualImpulse: { at: 1, strength: .5 } };
  assert.ok(C.crewHeldWeaponPose(player).back > 0);
  assert.deepEqual({ ...C.crewHeldWeaponPose(null) }, { back: 0, tilt: 0, support: 1, reloading: false, magazine: "gun" });
});

// The rest of BUG-093: a mantle has no separate arms, so the gun hung in the air beside it.
for (const facing of [1, -1]) test("a cutout without arms gets two hands on the gun: " + facing, () => {
  const { p, combat, draw } = pilot(facing, false), length = C.crewBeamWeaponProfile(combat).reload;
  const rest = draw(10), [lead, second] = p.heldHands, at = (h) => ({ x: h.position.x, y: h.position.y });
  assert.ok(lead.visible && second.visible, "no hands on the gun");
  assert.ok(Math.hypot(lead.position.x - rest.gun, lead.position.y - rest.gunY) < .06, "the leading fist is off the grip");
  assert.ok((second.position.x - lead.position.x) * facing > .1, "the second hand is not in front of the first");
  for (const h of p.heldHands) {
    const tail = { x: h.position.x - Math.cos(h.material.rotation) * h.scale.x * h.center.x, y: h.position.y - Math.sin(h.material.rotation) * h.scale.x * h.center.x };
    assert.ok(Math.abs(tail.x - p.worldX) < .25, "the sleeve starts away from the body");
    assert.ok(h.renderOrder >= 0 && h.material.map.hand && /^rgb\(/.test(h.material.color.style));
  }
  const hold = at(second);
  combat.beamWeaponState.reloadUntil = 10 + length;
  draw(10 + length * .4);
  assert.ok(second.position.y < hold.y - .15 && Math.abs(second.position.x - p.worldX) < .2, "the second hand does not go to the belt");
  assert.ok(lead.visible, "the leading hand lets go");
  let last = null;
  for (let q = .001; q < 1.05; q += .005) { draw(10 + length * q); const now = at(second);
    assert.ok(!last || Math.hypot(now.x - last.x, now.y - last.y) < .06, "the hand jumps at " + q.toFixed(3)); last = now; }
  assert.ok(Math.hypot(last.x - hold.x, last.y - hold.y) < .01, "the second hand does not return");
  p.sprite.visible = false; draw(12); assert.ok(!lead.visible && !second.visible, "a blinking pilot leaves the hands behind"); p.sprite.visible = true;
  draw(12); assert.ok(lead.visible); p.hang = {}; updateHeldWeapon(p); assert.ok(!lead.visible && !second.visible, "a hanging pilot has extra hands");
});

test("a cutout with its own arms gets no extra hands", () => {
  const { p, draw } = pilot(1, true); draw(10);
  assert.ok(p.heldHands.every((h) => !h.visible));
});

test("the sleeve takes the colour of the clothes and never goes black", () => {
  const cut = (r, g, b, a = 255) => ({ image: { width: 40, height: 80, getContext: () => ({ getImageData: (x, y, w, h) => ({ data: Array.from({ length: w * h * 4 }, (_, i) => [r, g, b, a][i % 4]) }) }) } });
  assert.equal(heldHandTint(cut(200, 40, 20)), "rgb(200,40,20)");
  assert.equal(heldHandTint(cut(22, 11, 0)), "rgb(110,55,0)");
  assert.equal(heldHandTint(cut(9, 9, 9, 0)), "rgb(150,164,176)");
  assert.equal(heldHandTint({ image: {} }), "rgb(150,164,176)");
});
