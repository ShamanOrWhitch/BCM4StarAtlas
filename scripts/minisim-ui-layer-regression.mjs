import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFileSync(resolve(root, name), "utf8");
const php = read("mini-sim/bcm-mini-sim.php");
const flight = read("mini-sim/assets/js/mini-sim.js");
const hull = read("mini-sim/assets/js/hull-dive.js");
// 0.16.x: the Ring runtime moved to ring-platformer.js (Dr Arena); its UI contracts are read with Warp.
const warp = read("mini-sim/assets/js/deep-space-warp.js") + "\n" + read("mini-sim/assets/js/ring-platformer.js");
const audit = read("mini-sim/assets/js/ui-layer-audit.js");
const css = read("mini-sim/assets/css/mini-sim.css");

const miniVersion = php.match(/Version:\s+([0-9.]+)/)?.[1];
assert.ok(miniVersion, "Mini-Sim PHP header exposes a version");
assert.ok(php.includes(`define('BCM_MINI_SIM_VERSION', '${miniVersion}')`));
assert.ok(php.includes(`SPACE LABYRINTH — ${miniVersion}`));
assert.match(php, /bcm-ui-layer-audit/);
assert.match(flight, /showUnderlyingScene = !externalPause[\s\S]{0,180}bcm-hull-interior-active/);
assert.match(hull, /let pilotMode = true/);
assert.match(hull, /\.sort\(\(a, b\) => a\.index - b\.index\)/);
// BUG-071: keep the inset width, reduce its height and give more of the view to the actual deck.
// Actual desktop bounds and the visible repair bar are checked in scripts/hold-repair-probe.mjs.
assert.match(hull, /position:fixed;left:auto;top:auto;right:max\([^;]+\);bottom:max\([^;]+\);width:min\(720px,58vw\);height:min\(365px,56vh\)/);
assert.match(hull, /const TOP_PX = Math\.max\(24, header\.bottom - bounds\.top \+ 4\)/);
assert.match(hull, /<progress data-hull-repair-progress max="1" value="0" hidden/);
assert.match(hull, /progressEl\.hidden = !mending\.length/);
assert.match(warp, /document\.body\.appendChild\(hullEnterButton\)/);
assert.match(warp, /document\.body\.appendChild\(ringEnterButton\)/);
assert.doesNotMatch(warp, /root\.appendChild\(hullEnterButton\)/);
assert.match(warp, /z-index:1001200[\s\S]{0,150}pointer-events:auto/);
assert.match(warp, /data-ring-single/);
assert.match(warp, /button\.style\.pointerEvents = "auto"/);
assert.match(warp, /ENTER RING LABYRINTH/);
assert.match(warp, /ringDistance >= 18/);
assert.match(warp, /ringPressed && state\.mode === "maze"/);
assert.match(warp, /attemptOpenRingPlatformer\(maze, true\)/);
assert.doesNotMatch(warp, /transitionWatchdog = window\.setTimeout/);
assert.match(audit, /document\.elementFromPoint/);
assert.match(audit, /partially-covered/);
assert.match(audit, /getLastReport/);
assert.match(php, /bcm-mini-sim-attract-marquee/);
assert.match(php, /bcm-mini-sim-readonly-stamp/);
assert.match(css, /@keyframes bcm4sa-marquee-scroll/);
assert.match(css, /@keyframes bcm4sa-preflight-enter/);
assert.ok(css.includes("prefers-reduced-motion: reduce"));
assert.match(flight, /productNote\.textContent = textForLanguage\("productNote"\)/);
assert.match(audit, /event\.ctrlKey[\s\S]{0,80}event\.altKey[\s\S]{0,80}KeyU/);

console.log("PASS Mini-Sim 0.11.23 UI layer regressions: pilot view, helm default, gamepad assignment, Ring entry and hit testing.");
assert.match(flight, /function minimizeShipPanel\(panel\)/);
assert.match(flight, /element\.hidden = true/);
assert.match(flight, /data-ship-panel-toggle/);
