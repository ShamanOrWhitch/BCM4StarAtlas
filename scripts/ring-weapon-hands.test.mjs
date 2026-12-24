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
const { updateHeldWeapon } = new Function("window", "THREE", "crewSelection", "heldWeaponTexture",
  fn("updateHeldWeapon") + fn("playerWeaponGrip") + "return {updateHeldWeapon};")(ctx, THREE, [{ species: "Human" }], () => ({}));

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
  const p = { index: 0, worldX: 5, worldY: 0, facing, combat, sprite: sprite(), legs: [sprite(), sprite()], heldWeapon: sprite() };
  return { p, combat, draw(time) {
    combat.time = time;
    C.applyCrewFigure(THREE, p.sprite, p.legs, { crew: { species: "Human" }, facing, moving: false, grounded: true, vy: 0, speed: 0, index: 0, beamCombat: combat, holding: true },
      0, { texture: full, height: 1.78, feetY: 0, place: (along, y) => ({ x: 5 + along, y, z: .45 }) });
    updateHeldWeapon(p);
    const hands = p.legs.slice(2).filter((l) => l.visible).map((l) => ({ x: l.position.x, turn: l.material.rotation }));
    return { hands, gun: p.heldWeapon.position.x, turn: p.heldWeapon.material.rotation, muzzle: p.weaponMuzzle.clone() };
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

test("a pilot without combat holds the gun still", () => {
  const player = { time: 1.04, beamVisualImpulse: { at: 1, strength: .5 } };
  assert.ok(C.crewHeldWeaponPose(player).back > 0);
  assert.deepEqual({ ...C.crewHeldWeaponPose(null) }, { back: 0, tilt: 0, support: 1, reloading: false });
});
