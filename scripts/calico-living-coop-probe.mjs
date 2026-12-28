import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {chromium} = createRequire(new URL('../tools/minisim-qa/package.json', import.meta.url))('playwright');
const url = new URL(process.argv[process.argv.indexOf('--url') + 1]);
assert.equal(url.hostname, '127.0.0.1');
const browser = await chromium.launch({...qaBrowser(), args: ['--enable-unsafe-swiftshader']});
const started = Date.now();
let stage = 'open deck';
function checkpoint(name) {
  deadline.refresh();
  stage = name;
  console.log('[coop]', Date.now() - started, 'ms:', stage);
}
const deadline = setTimeout(() => {
  console.error('[coop] 240s without a checkpoint during', stage);
  process.exitCode = 1;
  void browser.close();
}, 240000);
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 820}});
  page.setDefaultTimeout(90000);
  await page.route('**/*', route => new URL(route.request().url()).origin !== url.origin ||
    route.request().resourceType() === 'media' ? route.abort() : route.continue());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const pads = [0, 1].map(index => ({index, connected: false, axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0}))}));
    navigator.getGamepads = () => pads.map(pad => pad.connected ? pad : null);
    window.deckPad = (index, connected, x = 0, y = 0) => Object.assign(pads[index], {connected, axes: [x, y, 0, 0]});
  });
  await page.goto(url.href);
  await page.evaluate(() => {
    window.BCMMiniSimSession.mode = 'multi';
    const items = window.BCMCalicoDeckItems.initialItems({food: 7, water: 7, scrap: 3});
    const saved = window.BCMCalicoDeckCore.migratePhysicalDeck({rowScale: 1, items, sites: []}, 3);
    saved.items.find(item => item.id === 'crate-1').cell = {x: 7, y: 2};
    localStorage.setItem('bcm-calico-ship-1:calico-evac:physical-deck-v1', JSON.stringify(saved));
  });
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);

  await page.screenshot({path:'.qa-artifacts/calico-coop/01-entry.png'});
  async function checkBuffer(locator, scene) {
    const buffer = await locator.evaluate(canvas => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return {width: canvas.width, height: canvas.height, driver: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)};
    });
    console.log('[coop] buffer', scene, buffer);
    if (/SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(buffer.driver)) {
      assert.ok(buffer.width * buffer.height > 0 && buffer.width * buffer.height <= 832 * 468, 'Software ' + scene + ' pixel budget');
    }
  }
  await checkBuffer(page.locator('[data-calico-living-canvas]'), 'deck');
  const snapshot = () => page.evaluate(() => window.BCMCalicoLivingQA());
  const expectBothMoving = async (before, label) => {
    try {
      await page.waitForFunction(actors => {
        const state = window.BCMCalicoLivingQA();
        return state.selected.every((id, slot) => id === actors[slot].id && state.actors.some(actor =>
          actor.id === id && (actor.cell.x !== actors[slot].cell.x || actor.cell.y !== actors[slot].cell.y)));
      }, before, {timeout: 30000, polling: 100});
    } catch {
      const state = await snapshot();
      const cells = actors => actors.map(({id, cell}) => [id, cell.x, cell.y]);
      assert.fail(`${label}: expected both crew members to change cells; before ${JSON.stringify(cells(before))}, after ${JSON.stringify(cells(state.actors))}, selected ${state.selected}`);
    }
  };
  checkpoint('keyboard + pad');
  const before = await snapshot();
  const crew = [before.actors.find(actor => actor.id === before.selected[0]), before.actors.find(actor => actor.id !== before.selected[0])];
  await page.evaluate(() => window.deckPad(0, true, 1, 0));
  await page.keyboard.down('KeyS');
  await expectBothMoving(crew, 'Keyboard and one gamepad');
  await page.keyboard.up('KeyS');
  await page.evaluate(() => { window.deckPad(0, true); window.deckPad(1, true); });
  await page.waitForFunction(() => window.BCMCalicoLivingQA().actors.every(actor => !actor.moving));
  checkpoint('two pads');
  const settled = await snapshot();
  await page.evaluate(() => { window.deckPad(0, true, 0, -1); window.deckPad(1, true, -1, 0); });
  await expectBothMoving(settled.selected.map(id => settled.actors.find(actor => actor.id === id)), 'Two gamepads');
  // P2 walks to the crate with the stick along the real deck path: the starting seat may be in any row.
  await page.evaluate(() => { window.deckPad(0, true); window.deckPad(1, true); });
  await page.evaluate(async crewId => {
    const D = window.BCMCalicoDeckCore, C = window.BCMCalicoDeckItems, same = (a, b) => a.x === b.x && a.y === b.y;
    const until = performance.now() + 20000;
    while (performance.now() < until) {
      const state = window.BCMCalicoLivingQA(), crew = state.actors.find(actor => actor.id === crewId);
      const crate = state.items.find(item => item.id === 'crate-1').cell;
      const near = cell => Math.abs(cell.x - crate.x) + Math.abs(cell.y - crate.y) <= 1;
      if (near(crew.cell)) break;
      const blocked = cell => C.fixedBlocked(cell) || state.items.some(item => item.cell && same(item.cell, cell)) ||
        state.actors.some(actor => actor.id !== crewId && same(actor.cell, cell));
      const next = crew.moving ? null : D.WALK_CELLS.filter(cell => near(cell) && !blocked(cell))
        .map(cell => D.walkPath(crew.cell, cell, blocked)).filter(path => path?.length).sort((a, b) => a.length - b.length)[0]?.[0];
      if (next) window.deckPad(1, true, next.x - crew.cell.x, next.y - crew.cell.y);
      else window.deckPad(1, true);
      await new Promise(requestAnimationFrame);
    }
    window.deckPad(1, true);
  }, settled.selected[1]);
  await page.waitForFunction(crewId => {
    const state = window.BCMCalicoLivingQA();
    const crew = state.actors.find(actor => actor.id === crewId);
    const crate = state.items.find(item => item.id === 'crate-1');
    return !crew.moving && Math.abs(crew.cell.x - crate.cell.x) + Math.abs(crew.cell.y - crate.cell.y) <= 1;
  }, settled.selected[1], {timeout: 5000}).catch(async () => {
    const state = await snapshot();
    assert.fail(`P2 must reach the test crate: ${JSON.stringify({crew: state.actors.find(actor => actor.id === settled.selected[1]).cell, crate: state.items.find(item => item.id === 'crate-1').cell})}`);
  });
  await page.evaluate(() => window.deckPad(1, true));
  await page.waitForFunction(id => !window.BCMCalicoLivingQA().actors.find(actor => actor.id === id).moving, settled.selected[1]);
  await page.evaluate(() => { navigator.getGamepads()[1].buttons[0] = {pressed: true, value: 1}; });
  const carried = await page.waitForFunction(() => window.BCMCalicoLivingQA().items.find(item => item.id === 'crate-1').carriedBy,
    null, {timeout: 8000}).then(result => result.jsonValue()).catch(() => null);
  checkpoint('crate attached');
  assert.equal(carried, settled.selected[1], 'P2 gamepad A attaches the crate to P2, while P1 stays unladen');
  assert.equal((await snapshot()).actors.find(actor => actor.id === settled.selected[0]).carrying, null);
  await page.evaluate(() => { navigator.getGamepads()[1].buttons[0] = {pressed: false, value: 0}; });
  await page.evaluate(() => { window.deckPad(0, true); window.deckPad(1, false); });
  await page.waitForFunction(() => window.BCMCalicoLivingQA().actors.every(actor => !actor.moving));
  checkpoint('disconnect');
  const beforeUnplug = (await snapshot()).actors;
  await page.evaluate(() => window.deckPad(0, true, 0, 1));
  const pilotMoved = await page.waitForFunction(({id,cell}) => window.BCMCalicoLivingQA().actors.some(actor =>
    actor.id === id && (actor.cell.x !== cell.x || actor.cell.y !== cell.y)),
    beforeUnplug.find(actor => actor.id === settled.selected[0]), {timeout: 10000}).then(() => true).catch(() => false);
  assert.equal(pilotMoved, true, 'Unplugging P2 does not transfer the remaining gamepad from P1 to P2');
  assert.deepEqual((await snapshot()).actors.find(actor => actor.id === settled.selected[1]).cell,
    beforeUnplug.find(actor => actor.id === settled.selected[1]).cell, 'The disconnected P2 stays in place');
  await page.evaluate(() => { window.deckPad(0, false); window.deckPad(1, true); });
  await page.waitForFunction(() => window.BCMCalicoLivingQA().actors.every(actor => !actor.moving));
  await page.evaluate(() => window.deckPad(0, true));
  await page.evaluate(() => { navigator.getGamepads()[1].buttons[2] = {pressed: true, value: 1}; });
  const hold = page.locator('#bcm-hull-dive[data-calico-repair]');
  await hold.waitFor({timeout: 20000}).catch(() => assert.fail('P2 X opens the hold with both gamepads still connected'));
  await checkBuffer(hold.locator('canvas').first(), 'hold');
  assert.equal(await hold.getAttribute('data-calico-crew'), settled.selected[1], 'P2 enters the hold as their own crew member');
  await page.evaluate(() => { navigator.getGamepads()[1].buttons[2] = {pressed: false, value: 0}; });
  const initialHoldX = await page.evaluate(() => window.BCMHullDive.crew()[0].x);
  const afterOtherPadX = await page.evaluate(async () => {
    window.deckPad(0, true, 1, 0);
    for (let frame = 0; frame < 12; frame++) await new Promise(requestAnimationFrame);
    window.deckPad(0, true);
    return window.BCMHullDive.crew()[0].x;
  });
  assert.equal(afterOtherPadX, initialHoldX, 'P1 gamepad does not steer the P2 hold occupant');
  await page.evaluate(() => window.deckPad(1, true, 1, 0));
  await page.waitForFunction(x => Math.abs(window.BCMHullDive.crew()[0].x-x)>.15, initialHoldX);
  await page.evaluate(() => {
    window.deckPad(1, true);
    navigator.getGamepads()[1].buttons[11] = {pressed: true, value: 1};
  });
  await hold.waitFor({state: 'detached'});
  await page.waitForFunction(() => !document.querySelector('#bcm-hull-dive, [data-calico-transition]') && window.BCMCalicoLivingQA()?.transition === null);
  // P2 still holds the stick click that closed the hold. P1 must be able to act immediately.
  await page.evaluate(async () => {
    for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
    navigator.getGamepads()[0].buttons[3]={pressed:true,value:1};
  });
  await page.waitForFunction(()=>window.BCMCalicoLivingQA()?.buildMenuOpen,null,{timeout:8000})
    .catch(()=>assert.fail('P1 can open construction while P2 still holds R3 after returning from the hold'));
  await page.evaluate(() => {
    navigator.getGamepads()[0].buttons[3]={pressed:false,value:0};
    navigator.getGamepads()[0].buttons[1]={pressed:true,value:1};
  });
  await page.waitForFunction(()=>!window.BCMCalicoLivingQA().buildMenuOpen);
  await page.evaluate(() => {
    navigator.getGamepads()[0].buttons[1]={pressed:false,value:0};
    navigator.getGamepads()[1].buttons[11]={pressed:false,value:0};
  });
  assert.equal((await snapshot()).direct,true,'Held R3 did not switch to colony mode');
  assert.deepEqual((await snapshot()).selected, settled.selected, 'The hold round trip keeps P1 and P2 assigned to their own crew');
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[8] = {pressed: true, value: 1}; });
  await page.locator('[data-calico-living-canvas]').waitFor({state: 'detached'});
  // Keep P1 View down during reboarding. P2 should already be able to steer.
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
  assert.deepEqual((await snapshot()).selected, settled.selected, 'Reboarding the same ship restores both crew assignments');
  await page.locator('[data-calico-direct-toggle]').click();
  await page.evaluate(() => { window.deckPad(0, true); window.deckPad(1, true, 1, 0); });
  checkpoint('reboard');
  const initialCursor = (await snapshot()).cursor;
  const partnerMoved = await page.waitForFunction(() => {
    const {cursor, partnerCursor} = window.BCMCalicoLivingQA();
    return !!partnerCursor && partnerCursor.x > cursor.x + 20;
  }, null, {timeout: 8000}).then(() => true).catch(() => false);
  assert.equal(partnerMoved, true, 'P2 can move a separate cursor while P1 still holds View after reboarding');
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[8] = {pressed: false, value: 0}; });
  await page.evaluate(() => window.deckPad(1, true));
  assert.deepEqual((await snapshot()).cursor, initialCursor, 'P2 input leaves the primary cursor stationary');
  checkpoint('aim at bridge');
  const colony = await snapshot();
  const otherCrew = colony.actors.find(actor => actor.id === settled.selected[0]);
  const target = colony.cells.find(cell => cell.room === 'bridge' && cell.x === 6 && cell.y === 8);
  assert.ok(target, 'Walkable bridge target for P2');
  const aimCursor = (index, target, precision=3) => page.evaluate(async ({index,target,precision}) => {
    const axis = delta => Math.abs(delta) < precision/2 ? 0 : Math.sign(delta) * Math.min(0.7, 0.18 + Math.abs(delta) / 180);
    for (let step = 0; step < 240; step++) {
      await new Promise(requestAnimationFrame);
      const state = window.BCMCalicoLivingQA();
      const position = index === 0 ? state.cursor : state.partnerCursor;
      const dx = target.x - position.x, dy = target.y - position.y;
      if (Math.hypot(dx, dy) < precision) {
        window.deckPad(index, true);
        return true;
      }
      window.deckPad(index, true, axis(dx), axis(dy));
    }
    return false;
  }, {index,target,precision});
  assert.ok(await aimCursor(1, target.screen), 'P2 can aim at the bridge cell');
  await page.evaluate(() => window.deckPad(0,false));
  await page.waitForFunction(() => !window.BCMCalicoLivingQA().partnerCursor);
  await page.evaluate(() => { navigator.getGamepads()[1].buttons[0] = {pressed: true, value: 1}; });
  // Cancel on the first observed delivery frame, before a browser round trip can finish it.
  await page.waitForFunction(id => {
    if (!window.BCMCalicoLivingQA().jobs.some(job => job.id === id && job.transport === 'drop')) return false;
    const {buttons} = navigator.getGamepads()[1];
    buttons[0] = {pressed: false, value: 0};
    buttons[1] = {pressed: true, value: 1};
    return true;
  }, settled.selected[1]);
  await page.waitForFunction(id => {
    const current = window.BCMCalicoLivingQA();
    return current.items.find(item => item.id === 'crate-1')?.carriedBy === id &&
      current.jobs.find(job => job.id === id)?.transport === null && !current.actors.find(actor => actor.id === id)?.moving;
  }, settled.selected[1], {timeout: 8000}).catch(async () => {
    const q=await snapshot(),id=settled.selected[1];
    assert.fail('P2 B cancels its delivery and keeps the cargo in its hands '+JSON.stringify({selected:q.selected,crate:q.items.find(i=>i.id==='crate-1'),job:q.jobs.find(j=>j.id===id),actor:q.actors.find(a=>a.id===id)?.cell}));
  });
  assert.deepEqual((await snapshot()).selected, settled.selected, 'P2 cancel keeps both crew selections');
  await page.evaluate(() => {
    const {buttons} = navigator.getGamepads()[1];
    buttons[1] = {pressed: false, value: 0};
    buttons[0] = {pressed: true, value: 1};
  });
  await page.waitForFunction(({x,y}) => {
    const crate = window.BCMCalicoLivingQA().items.find(item => item.id === 'crate-1');
    return !crate.carriedBy && crate.cell.x === x && crate.cell.y === y;
  }, {x: target.x, y: target.y}, {timeout: 30000});
  assert.deepEqual((await snapshot()).actors.find(actor => actor.id === otherCrew.id).cell, otherCrew.cell, 'P2 order leaves P1 in place');
  const buildPad = (button, pressed) => page.evaluate(({button,pressed}) => {
    navigator.getGamepads()[1].buttons[button] = {pressed, value: Number(pressed)};
  }, {button,pressed});
  await buildPad(0, false);
  await page.evaluate(() => window.deckPad(0,true));
  await page.waitForFunction(() => !!window.BCMCalicoLivingQA().partnerCursor);
  await buildPad(3, true);
  await page.waitForFunction(() => window.BCMCalicoLivingQA()?.buildMenuOpen, null, {timeout: 8000})
    .catch(() => assert.fail('P2 Y opens the shared build catalog for its own crew'));
  await buildPad(3, false);
  await buildPad(0, true);
  await page.waitForFunction(() => window.BCMCalicoLivingQA()?.buildType === 'hydro_bed');
  await buildPad(0, false);
  checkpoint('construction');
  const building = await snapshot();
  const sameCell = (a, b) => a && a.x === b.x && a.y === b.y;
  const pilotGoal = building.cells.find(cell => cell.room === 'bridge' && cell.x === 3 && cell.y === 5 && !sameCell(otherCrew.cell, cell)) ||
    building.cells.find(cell => cell.room === 'bridge' && cell.x === 3 && cell.y === 4 && !sameCell(otherCrew.cell, cell));
  assert.ok(pilotGoal, 'Distinct walkable bridge target for P1');
  assert.ok(await aimCursor(0, pilotGoal.screen, .75), 'P1 can aim while P2 owns the blueprint');
  const anchor = building.cells.find(cell => cell.x === 7 && cell.y === 11 * building.rowScale);
  assert.ok(await aimCursor(1, anchor.screen), 'P2 can aim the hydroponics blueprint');
  await buildPad(0, true);
  await page.waitForFunction(() => window.BCMCalicoLivingQA()?.buildPlan?.valid);
  await buildPad(0, false);
  await page.evaluate(async () => { for (let frame=0;frame<3;frame++) await new Promise(requestAnimationFrame); });
  await buildPad(0, true);
  await page.waitForFunction(id => {
    const state = window.BCMCalicoLivingQA();
    return state.sites.some(site => site.type === 'hydro_bed' && site.status === 'blueprint') &&
      state.jobs.some(job => job.id === id && job.phase !== null);
  }, settled.selected[1]);
  await buildPad(0, false);
  checkpoint('joint orders');
  // Observe inside the page so the screenshot and P1 input cannot hide a short build.
  await page.evaluate(() => {
    requestAnimationFrame(function observeBed() {
      const bed = window.BCMCalicoLivingQA()?.sites.find(site => site.type === 'hydro_bed');
      if (!bed || bed.status === 'built') return;
      if (bed.assembly && bed.visualProgress > .1 && bed.visualProgress < .9) {
        window.__bedSample = {id:bed.id, progress:bed.visualProgress, ghost:bed.ghost, ...bed.assembly};
      } else requestAnimationFrame(observeBed);
    });
  });
  const working = await snapshot();
  assert.deepEqual(working.actors.find(actor => actor.id === otherCrew.id).cell, otherCrew.cell, 'P2 blueprint dispatch does not move P1');
  // Observe from the very frame of the press. A protocol round trip can miss a one-cell walk.
  await page.waitForFunction(([pilotId,builderId]) => {
    navigator.getGamepads()[0].buttons[0] = {pressed: true, value: 1};
    const state = window.BCMCalicoLivingQA();
    return state.actors.find(actor => actor.id === pilotId)?.moving &&
      state.jobs.some(job => job.id === builderId && job.phase !== null);
  }, settled.selected, {timeout: 10000}).catch(async () => {
    const q=await snapshot();
    assert.fail('P1 walking and P2 construction run in the same frame '+JSON.stringify({goal:pilotGoal,cursor:q.cursor,selected:q.selected,actors:q.actors.map(a=>[a.id,a.cell,a.moving]),jobs:q.jobs}));
  });
  await page.screenshot({path:'.qa-artifacts/calico-coop/02-joint-orders.png'});
  await page.waitForFunction(({id,x,y}) => window.BCMCalicoLivingQA().actors.some(actor =>
    actor.id === id && actor.cell.x === x && actor.cell.y === y && !actor.moving),
    {id: otherCrew.id, x: pilotGoal.x, y: pilotGoal.y}, {timeout: 30000});
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[0] = {pressed: false, value: 0}; });
  await page.waitForFunction(() => window.BCMCalicoLivingQA()?.sites.some(site => site.type === 'hydro_bed' && site.status === 'built'), null, {timeout: 90000});
  assert.equal((await snapshot()).stock.scrap, building.stock.scrap - 3);
  const sample = await page.evaluate(() => window.__bedSample);
  assert.ok(sample?.ghost && sample.scaleY === 1 && Math.abs(sample.fraction - sample.progress) < 1e-5,
    'P2 hydroponics must assemble at full scale below the blueprint: ' + JSON.stringify(sample));
  console.log('[coop] hydroponics', sample);
  checkpoint('reload');
  await page.reload({waitUntil: 'domcontentloaded'});
  await page.evaluate(() => { window.BCMMiniSimSession.mode = 'multi'; });
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
  await page.waitForFunction(id => window.BCMCalicoLivingQA()?.sites.some(site =>
    site.id === id && site.type === 'hydro_bed' && !site.ghost &&
    site.assembly?.scaleY === 1 && site.assembly.fraction === 1), sample.id);
  const restored = await snapshot();
  assert.deepEqual(restored.selected, settled.selected, 'Reloading and reboarding the same ship restores both local crew assignments');
  assert.ok(restored.sites.some(site => site.type === 'hydro_bed' && site.status === 'built'), 'The same completed build is still on the deck');
  assert.deepEqual(errors, []);
  console.log('PASS living Calico deck: P1 follows a bridge order while P2 builds hydroponics');
} finally {
  clearTimeout(deadline);
  await browser.close();
}
