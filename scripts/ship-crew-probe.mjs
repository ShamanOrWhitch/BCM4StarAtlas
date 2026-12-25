import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const address = new URL(process.argv[process.argv.indexOf("--url") + 1]);
assert.equal(address.hostname, "127.0.0.1");
// Seats follow Star Atlas crewSlots (catalog.json crewPosts, #266); the menu shows the first twelve as pickers.
const catalog = JSON.parse(readFileSync(new URL("../mini-sim/assets/mesh/ships/catalog.json", import.meta.url), "utf8"));
const postsOf = (id) => catalog.families.find((ship) => ship.id === id).crewPosts;
const SEAT_CARDS = 12;
const browser = await chromium.launch({ ...qaBrowser() });

async function checkShip(ship, category, stations) {
  const profile = postsOf(ship);
  const shown = profile.slice(0, SEAT_CARDS);
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  // The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
  await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.route("**/*", (route) => new URL(route.request().url()).origin !== address.origin ||
      route.request().resourceType() === "media" ? route.abort() : route.continue());
    await page.goto(address.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.BCMiniSimAPI?.getRuntime()?.scene);
    await page.locator(".bcm-mini-sim-start").first().click();
    const picker = page.locator("[data-flight-ships] select");
    const seats = page.locator("[data-crew-slot]");
    await picker.waitFor();
    await picker.selectOption(ship);
    assert.deepEqual(await seats.evaluateAll((nodes) => nodes.map((node) => node.dataset.crewPost)), shown);
    assert.ok((await page.locator("[data-flight-crew-briefing]").innerText()).includes(category));
    const crewIds = await seats.evaluateAll((nodes) => nodes.map((node) => node.value));
    assert.equal(new Set(crewIds).size, shown.length);
    assert.ok(crewIds.every(Boolean), "The local test roster should fill every seat.");

    if (ship === "calico-evac") {
      const originalPilot = crewIds[0];
      await seats.nth(2).selectOption("");
      await picker.selectOption("pearce-x4");
      assert.equal(await seats.count(), 1);
      await picker.selectOption("calico-evac");
      assert.equal(await seats.first().inputValue(), originalPilot);
      assert.equal(await seats.nth(2).inputValue(), "", "A deliberately vacant seat should stay vacant.");
      await seats.nth(2).selectOption(crewIds[2]);
    }

    await page.locator("[data-crew-start]").click();
    await page.waitForFunction((id) => window.BCMiniSimAPI?.getRuntime()?.running &&
      window.BCMShipDamage?.shipInfo().id === id, ship);
    const manifest = await page.evaluate(() => {
      const crew = window.BCMMiniCrewSelection;
      return {
        capacity: crew.maxPlayers, category: crew.shipCategory, ship: crew.shipId,
        crew: crew.players.map(({ id, shipSeat, shipDuty }) => [id, shipSeat, shipDuty])
      };
    });
    assert.deepEqual({ ...manifest, crew: manifest.crew.slice(0, shown.length) }, {
      capacity: profile.length, category, ship,
      crew: crewIds.map((id, seat) => [id, seat, profile[seat]])
    });
    // Seats past the twelve pickers are filled from the roster; each keeps its Star Atlas duty.
    assert.ok(manifest.crew.length <= profile.length, "more crew than seats");
    manifest.crew.forEach(([, seat, duty]) => assert.equal(duty, profile[seat], "duty of seat " + seat));

    if (stations) {
      await page.keyboard.press("u");
      await page.locator("#bcm-hull-dive").waitFor();
      await page.waitForFunction(() => typeof window.BCMHullDive?.crew === "function");
      assert.deepEqual(await page.evaluate(() => window.BCMHullDive.crew().map((crew) => crew.station)), stations);
    }
    // BUG-066: release an older flight GLB only after the newer selection mounted.
    if (ship === "calico-evac") {
      await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().ship.visual?.userData.flightShipId==="calico-evac");
      const oldFile=catalog.families.find(s=>s.id==="opal").flight;
      let unlock, seen;
      const hold=new Promise(resolve=>{unlock=resolve;});
      const requested=new Promise(resolve=>{seen=resolve;});
      await page.route(url=>url.pathname.endsWith("/mesh/ships/"+oldFile),async route=>{if(route.request().resourceType()!=="fetch"&&route.request().resourceType()!=="xhr"){await route.continue();return;}seen();await hold;await route.continue();});
      try {
        const select=id=>page.evaluate(id=>document.dispatchEvent(new CustomEvent("galia-fleet-config",{detail:{ships:[{name:id,quantity:1}]}})),id);
        await select("opal");
        await Promise.race([requested,new Promise((_,reject)=>setTimeout(()=>reject(Error("old flight GLB not requested")),20000))]);
        await select("jetjet");
        await page.waitForFunction(()=>window.BCMiniSimAPI.getRuntime().ship.visual?.userData.flightShipId==="jetjet",null,{timeout:30000});
        const response=page.waitForResponse(res=>new URL(res.url()).pathname.endsWith("/mesh/ships/"+oldFile),{timeout:30000});
        unlock();await response;
        await page.waitForTimeout(1200);
        const visual=await page.evaluate(()=>{
          const {ship,scene}=window.BCMiniSimAPI.getRuntime();
          return {id:ship.visual?.userData.flightShipId,rigs:scene.children.filter(c=>c.name==="flight-hull").length,placeholder:scene.children.some(c=>c.name==="player-ship-visual")};
        });
        assert.deepEqual(visual,{id:"jetjet",rigs:1,placeholder:false});
        console.log("BUG-066 PASS",JSON.stringify(visual));
      } finally {unlock();}
    }
    assert.deepEqual(errors, []);
    console.log(ship, "PASS", profile.join(", "));
  } finally {
    await page.close();
  }
}

try {
  assert.deepEqual(postsOf("calico-evac"), ["pilot", "navigator", "medical", "medical", "rig", "weapons", "weapons"]);
  await checkShip("pearce-x4", "Fighter", ["helm"]);
  await checkShip("pearce-x6", "Fighter", ["helm", "radar"]);
  await checkShip("calico-evac", "Transport / rescue");
  await checkShip("armstrong", "Mining");
} finally {
  await browser.close();
}
