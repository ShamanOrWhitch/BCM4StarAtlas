/* Ревизия 39: «убрать у самолётика стрелочки <>» и «чтобы щит слетал, если
 * кораблик налетает на астероид».
 *
 * Проверяем поведение, а не текст: поднимаем игру в фейковом DOM, стартуем
 * переход и посылаем ровно то событие, которое шлёт мост (bcm:warp:asteroid-hit),
 * глядя на щит в HUD и в QA-хуке. Плюс сверяем, что разметка руления больше не
 * содержит текстовых стрелок ◀ ▶, но сами кнопки и их data-атрибуты целы —
 * панель управления обязательна.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHarness } from "./warp-harness.mjs";

const src = readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");

// Мост шлёт именно такое событие: window.dispatchEvent(new CustomEvent(...)).
// В стенде window.addEventListener — заглушка, поэтому здесь свой слушатель.
function bus(harness) {
  const handlers = {};
  harness.sandbox.addEventListener = (type, fn) => { (handlers[type] = handlers[type] || []).push(fn); };
  return (type, detail) => {
    (handlers[type] || []).forEach((fn) => fn({ type, detail: detail || {} }));
    return (handlers[type] || []).length;
  };
}

// 20 frames a second in the tunnel: these tests check the shield and the
// controls, and one drawn tunnel frame costs 60-200 ms of real time.
const TUBE_STEP = 50;

function startWarp() {
  const h = createHarness({ strict: true, record: false });
  const fire = bus(h);
  // Прилёт на астероид: из него карта открывается (ревизия 35) — как в бою.
  h.sandbox.BCMDeepSpaceWarpForceArrival({ id: "fable", name: "Fable", x: -39, y: 31 });
  h.openMap();
  h.pump(0.5);
  h.selectTarget("coord--41-31");
  h.pump(0.3);
  h.start();
  h.pump(1.5, TUBE_STEP);
  return { h, fire };
}

const mode = (h) => String(h.sandbox.BCMDeepSpaceWarpState().mode || "");
const shields = (h) => h.sandbox.BCMDeepSpaceWarpDevice(1440, 900).shields;
const shieldHits = (h) => h.sandbox.BCMDeepSpaceWarpDevice(1440, 900).asteroidShieldHits;

test("рев. 39: попадание астероида снимает щит и это видно в HUD и в хуке", () => {
  const { h, fire } = startWarp();
  assert.equal(mode(h), "tube", "переход идёт: " + mode(h));
  assert.equal(shields(h), 100, "в начале перехода щит полный: " + shields(h));

  // Камень попал: мост шлёт событие, игра обязана снять щит.
  const delivered = fire("bcm:warp:asteroid-hit", { damage: 8, size: "medium" });
  assert.ok(delivered > 0, "игра не подписалась на bcm:warp:asteroid-hit");
  h.pump(0.05);
  assert.equal(shields(h), 75, "щит после попадания: " + shields(h));
  assert.equal(shieldHits(h), 1, "попадание записано: " + shieldHits(h));
  // Полоска щита в HUD тянется из того же state.shields (текстовая сверка ниже),
  // а сам счётчик читаем через QA-хук — это один и тот же источник.
  assert.match(src, /tubeShield\.style\.width = state\.shields \+ "%"/,
    "полоска щита в HUD должна идти от state.shields");

  // Второй камень сразу — не двойной удар: страховка 400 мс.
  fire("bcm:warp:asteroid-hit", {});
  assert.equal(shields(h), 75, "двойное событие в один кадр не должно бить дважды: " + shields(h));

  // Через полсекунды — снова бьёт.
  h.pump(0.5, TUBE_STEP);
  fire("bcm:warp:asteroid-hit", {});
  assert.equal(shields(h), 50, "второе попадание через 0.5 с: " + shields(h));
});

test("рев. 39: четыре камня — щит слетел и переход сорван", () => {
  const { h, fire } = startWarp();
  for (let i = 0; i < 4; i += 1) {
    fire("bcm:warp:asteroid-hit", {});
    h.pump(0.5, TUBE_STEP);
  }
  assert.equal(shields(h), 0, "щит должен дойти до нуля: " + shields(h));
  assert.equal(mode(h), "result", "при нуле щита переход прерывается: " + mode(h));
  // Текст заголовка живёт в узле оверлея; здесь важен факт: переход сорван,
  // и это именно finishTube(false) — «Переход прерван», а не успех.
  assert.match(src, /tubeTitle\.textContent = success \? "WARP STABLE" : "WARP DISTURBED"/,
    "провал перехода должен показывать WARP DISTURBED");
  assert.equal(shieldHits(h), 4, "все четыре попадания записаны: " + shieldHits(h));
});

test("рев. 39: вне перехода событие камня ничего не снимает", () => {
  const h = createHarness({ strict: true, record: false });
  const fire = bus(h);
  fire("bcm:warp:asteroid-hit", {});
  assert.notEqual(mode(h), "tube");
  assert.equal(shields(h), 100, "щит не тронут вне перехода: " + shields(h));
  assert.equal(shieldHits(h), 0, "попаданий вне перехода нет: " + shieldHits(h));
});

test("рев. 39: стрелок ◀ ▶ в разметке руления нет, кнопки и обработчики целы", () => {
  // Текстовые стрелки больше не рисуются в разметке панели.
  const controls = src.slice(src.indexOf("bcm-warp-touch-controls"), src.indexOf("bcm-warp-touch-controls") + 1200);
  assert.doesNotMatch(controls, /◀|▶/, "в панели руления остались текстовые стрелки");
  assert.match(controls, /warpSteerChevron\(-1\)/, "левая кнопка должна рисовать шеврон");
  assert.match(controls, /warpSteerChevron\(1\)/, "правая кнопка должна рисовать шеврон");
  // data-атрибуты и aria на месте: обработчики и доступность не сломаны.
  ["data-warp-control=\"left\"", "data-warp-control=\"right\"", "data-warp-control=\"tilt\""].forEach((mark) => {
    assert.ok(controls.includes(mark), "в панели нет " + mark);
  });
  assert.match(controls, /aria-label="Рулить влево"/);
  assert.match(controls, /aria-label="Рулить вправо"/);
  // Слово TILT с кнопки убрано (остался значок), шеврон — вектор, а не глиф.
  assert.doesNotMatch(controls, /↻ TILT/, "надпись TILT должна уйти с кнопки");
  assert.match(src, /function warpSteerChevron\(dir\)/);
  assert.match(src, /<svg viewBox="0 0 24 24"/);

  // Панель управления остаётся: виджет в разметке и подписка на кнопки живы.
  assert.match(src, /overlay\.querySelector\("\.bcm-warp-touch-controls"\)/);
});

// #406: restore the owner's D-135 visual acceptance, without changing steering or collisions.
test("owner D-135: rejected decorative stripe modes cannot be activated", () => {
  const { h } = startWarp();
  const bridge = h.sandbox.BCMWarpBridge.flight;
  assert.equal(bridge.defaults.stripes, "off");
  for (const mode of ["wave", "braid", "ring", "auto"]) {
    assert.equal(bridge.setStripes(mode), "off");
    assert.equal(bridge.stripes().mode, "off");
  }
});

test("owner 0.17.138: touch arrows only for the active touch device", () => {
  const { h } = startWarp();
  const overlay = h.root.children.find(el => el.className === "bcm-warp-overlay");
  assert.ok(overlay);
  const panel = overlay.querySelector(".bcm-warp-touch-controls");
  assert.equal(panel.hidden, true, "desktop must not see touch arrows");
  h.sandbox.BCMInputDevice = { kind: "touch" };
  h.pump(0.1);
  assert.equal(panel.hidden, false, "touch controls must remain usable");
  h.sandbox.BCMInputDevice.kind = "pad";
  h.pump(0.1);
  assert.equal(panel.hidden, true, "gamepad must not see touch arrows");
});
