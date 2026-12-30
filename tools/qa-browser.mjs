// Which browser a local check opens. Owner 25.12.2026: never Microsoft Edge; Brave, the browser the owner runs.
//   BCM_QA_BROWSER_CHANNEL=brave  the installed Brave, with Playwright's own temporary profile (the owner's windows stay as they are)
//   not set                       Playwright's own Chromium (GitHub Actions)
//   BCM_QA_CHROMIUM_EXECUTABLE    a path to any other Chromium
import { existsSync } from "node:fs";

export function bravePath(env = process.env, exists = existsSync) {
  const tail = "/BraveSoftware/Brave-Browser/Application/brave.exe";
  const places = [env.BCM_QA_BRAVE_EXECUTABLE, ...[env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].map((d) => d && d + tail),
    "/usr/bin/brave-browser", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"];
  const found = places.find((p) => p && exists(p));
  if (!found) throw new Error("Brave is not installed here: set BCM_QA_BRAVE_EXECUTABLE to its path");
  return found;
}

// Spread into chromium.launch({ ...qaBrowser(), ... }).
export function qaBrowser(env = process.env, exists = existsSync) {
  const channel = env.BCM_QA_BROWSER_CHANNEL || "";
  if (/edge/i.test(channel)) throw new Error("Microsoft Edge is not used in this project (owner 25.12.2026): BCM_QA_BROWSER_CHANNEL=brave");
  if (env.BCM_QA_CHROMIUM_EXECUTABLE) return { executablePath: env.BCM_QA_CHROMIUM_EXECUTABLE };
  if (channel === "brave") return { executablePath: bravePath(env, exists) };
  return channel ? { channel } : {};
}

// BUG-111: neighbouring sectors are in the map's disclosure. A second jump
// can reuse an already expanded map. Use the same summary as the player.
export async function openWarpNeighbours(page) {
  const more = page.locator('.bcm-warp-overlay:not([hidden]) details.bcm-warp-more');
  await more.waitFor({ state: "visible" });
  if (!await more.evaluate(node => node.open)) await more.locator("[data-warp-more]").click();
  await more.locator("[data-warp-grid]").waitFor({ state: "visible" });
}

// Owner 27.12.2026 (0.17.841): K in flight opens the deck, which turns into the section by itself; the second K is the deck again.
// A probe that needs the deck goes the same way: a click in the 0.9 s before the turn is a matter of luck on a slow machine.
// open: another way in that ends the same (the "flight" button).
export async function openDeckFromFlight(page, open = () => page.keyboard.press("k")) {
  const section = page.locator("#bcm-hull-dive");
  await open();
  await section.waitFor();
  await page.waitForTimeout(300);
  await page.keyboard.press("k");
  await section.waitFor({ state: "detached" });
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors?.length);
}

// From the asteroid into the Ring, the way a player goes: to the beacon, then the "enter the Ring" button of the intro clip.
// Waiting for the clip to play out took more than 90 s on the CI machine. A slow frame can carry the ship past the beacon: park again.
export async function enterRingFromAsteroid(page, timeout = 120000) {
  const until = Date.now() + timeout;
  const level = page.locator("#bcm-ring-platformer");
  const skip = page.locator('#bcm-ring-transition button[aria-label="Start the Ring level"]');
  while (!await level.count()) {
    if (Date.now() > until) throw new Error("The Ring did not open: " + JSON.stringify(await page.evaluate(() => {
      // How far the parked ship is: the Ring opens within 2.6 of the beacon.
      const runtime = window.BCMiniSimAPI?.getRuntime();
      let beacon = null;
      runtime?.scene.traverse((object) => { if (object.name === "return-warp-beacon") beacon = object; });
      const gap = beacon ? runtime.ship.position.distanceTo(beacon.getWorldPosition(new runtime.ship.position.constructor())) : null;
      return { ...window.BCMDeepSpaceWarpState?.(), beaconGap: gap };
    })));
    if (await skip.isVisible()) { await skip.click({ timeout: 5000 }).catch(async (error) => { if (await skip.count()) throw error; }); }
    else if (!await page.locator("#bcm-ring-transition").count()) {
      const found = await page.evaluate(() => {
        const runtime = window.BCMiniSimAPI.getRuntime();
        let beacon = null;
        runtime.scene.traverse((object) => { if (object.name === "return-warp-beacon") beacon = object; });
        if (beacon) runtime.ship.position.copy(beacon.getWorldPosition(new runtime.ship.position.constructor()));
        return !!beacon;
      });
      if (!found && !await level.count()) throw new Error("Asteroid return-warp beacon not found");
    }
    await page.waitForTimeout(1000);
  }
}
