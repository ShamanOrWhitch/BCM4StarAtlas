import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {chromium} = createRequire(new URL('../tools/minisim-qa/package.json', import.meta.url))('playwright');
const url = new URL(process.argv[process.argv.indexOf('--url') + 1]);
assert.equal(url.hostname, '127.0.0.1');
const browser = await chromium.launch({channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined, args: ['--enable-unsafe-swiftshader']});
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
  await page.evaluate(() => { window.BCMMiniSimSession.mode = 'multi'; });
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);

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
  const before = await snapshot();
  const crew = [before.actors.find(actor => actor.id === before.selected[0]), before.actors.find(actor => actor.id !== before.selected[0])];
  await page.evaluate(() => window.deckPad(0, true, 1, 0));
  await page.keyboard.down('KeyS');
  await expectBothMoving(crew, 'Keyboard and one gamepad');
  await page.keyboard.up('KeyS');
  await page.evaluate(() => { window.deckPad(0, true); window.deckPad(1, true); });
  await page.waitForFunction(() => window.BCMCalicoLivingQA().actors.every(actor => !actor.moving));
  const settled = await snapshot();
  await page.evaluate(() => { window.deckPad(0, true, 0, -1); window.deckPad(1, true, -1, 0); });
  await expectBothMoving(settled.selected.map(id => settled.actors.find(actor => actor.id === id)), 'Two gamepads');
  await page.evaluate(() => { window.deckPad(0, true); window.deckPad(1, false); });
  await page.waitForFunction(() => window.BCMCalicoLivingQA().actors.every(actor => !actor.moving));
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[2] = {pressed: true, value: 1}; });
  const hold = page.locator('#bcm-hull-dive[data-calico-repair]');
  await hold.waitFor({timeout: 30000});
  assert.equal(await hold.getAttribute('data-calico-crew'), settled.selected[1], 'P2 enters the hold as their own crew member');
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[2] = {pressed: false, value: 0}; });
  await hold.locator('[data-hull-exit]').click();
  await page.waitForFunction(() => !document.querySelector('#bcm-hull-dive, [data-calico-transition]') && window.BCMCalicoLivingQA()?.transition === null);
  assert.deepEqual((await snapshot()).selected, settled.selected, 'The hold round trip keeps P1 and P2 assigned to their own crew');
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[8] = {pressed: true, value: 1}; });
  await page.locator('[data-calico-living-canvas]').waitFor({state: 'detached'});
  await page.evaluate(() => { navigator.getGamepads()[0].buttons[8] = {pressed: false, value: 0}; });
  await page.locator('[data-calico-entry="start"]').click();
  await page.waitForFunction(() => window.BCMCalicoLivingQA?.()?.actors.length >= 2);
  assert.deepEqual((await snapshot()).selected, settled.selected, 'Reboarding the same ship restores both crew assignments');
  assert.deepEqual(errors, []);
  console.log('PASS living Calico deck: two independent crew members keep their roles on the P2 hold round trip');
} finally {
  await browser.close();
}
