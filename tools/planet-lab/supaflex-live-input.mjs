// A visible current-room snapshot; no level certificates or solution access.
// This function is serialized by Playwright into the page, so it is self-contained.
export function readLiveRoom() {
  const h = window.__BCM_ORBIS_QA__.game.state.hack;
  if (!h) return null;
  const b = h.board, r = b.rooms, g = r.order[r.at], x0 = (g % r.cols) * r.rw, y0 = Math.floor(g / r.cols) * r.rh;
  const [width, height] = r.sizes?.[r.at] ?? [r.rw, r.rh];
  const inRoom = (x, y) => x >= x0 && x < x0 + width && y >= y0 && y < y0 + height;
  const crop = rows => rows?.slice(y0, y0 + height).map(row => row.slice(x0, x0 + width));
  const sides = b.sides.map(s => ({
    cells: crop(s.cells).map(row => row.map(c => c === 'G' ? 'E' : c)),
    plates: crop(s.plates), doors: crop(s.doors), relayPlates: crop(s.relayPlates), relayDoors: crop(s.relayDoors),
  }));
  const falling = [...b.falling].map(k => k.split(':').map(Number)).filter(([, x, y]) => inRoom(x, y)).map(([s, x, y]) => `${s}:${x-x0}:${y-y0}`);
  const local = m => ({...m, x: m.x-x0, y: m.y-y0});
  return { k: r.at+1, wavePending: h.wavePending, wavePaused: h.wavePaused,
    board: {w: width, h: height, sides, player: local(b.player), cores: r.got[r.at], need: r.need[r.at],
      state: b.state, cause: b.cause, falling, ticks: b.ticks, rollRight: r.roll[r.at], moved: [], rooms: null, theme: b.theme,
      mobs: b.mobs.filter(m => inRoom(m.x, m.y)).map(local), phase: b.phase, ballMoved: b.ballMoved,
      power: b.power, disks: b.disks, bombs: b.bombs.filter(m => inRoom(m.x, m.y)).map(local), blasts: []} };
}
// Local QA only: observe the real game input path, never issue a game move.
// This is serialized by Playwright. The wrapper leaves the original receiver,
// arguments, return value and exceptions intact.
export function installMoveObserver() {
  const game = window.__BCM_ORBIS_QA__?.game;
  if (!game || typeof game.hackMove !== 'function') throw Error('Missing live hackMove');
  if (window.__BCM_QA_HACK_MOVES?.game === game) return;
  const moves = {game, counts: {U:0,D:0,L:0,R:0,B:0,W:0}};
  const original = game.hackMove;
  game.hackMove = function(dir, ...args) {
    const h = game.state.hack;
    const active = h && h.board.state === 'play' && !h.wavePending && !h.wavePaused;
    const result = original.call(this, dir, ...args);
    if (active && Object.hasOwn(moves.counts, dir)) moves.counts[dir]++;
    return result;
  };
  window.__BCM_QA_HACK_MOVES = moves;
}

// A gravity tick is not evidence that an arrow was processed. Count only
// the requested direction through the actual game method; wait commands
// likewise wait for a real idle step without holding a key.
export async function pressObserved(page, key, snapshot, dir) {
  const fresh = await page.evaluate(dir => {
    const h = window.__BCM_ORBIS_QA__?.game?.state?.hack;
    const moves = window.__BCM_QA_HACK_MOVES;
    return h && moves && h.board.state === 'play' && !h.wavePending && !h.wavePaused
      ? {ticks: h.board.ticks, room: h.board.rooms.at+1, count: moves.counts[dir]} : null;
  }, dir);
  if (!fresh || fresh.ticks !== snapshot.board.ticks || fresh.room !== snapshot.k) return false;
  if (key) await page.keyboard.down(key);
  try {
    await page.waitForFunction(({count, room, dir}) => {
      const h = window.__BCM_ORBIS_QA__?.game?.state?.hack;
      // The real game stops stepHack once its deadlock monitor proves
      // no continuation; this is a visible restart state, not a move.
      const warning=window.document?.querySelector('[data-supaflex-stuck]');
      const proved=warning?.textContent?.includes('Тупик:')&&warning.getClientRects().length>0;
      return window.__BCM_QA_HACK_MOVES.counts[dir] > count || proved || !h ||
        h.board.rooms.at+1 !== room || h.board.state !== 'play' || !!h.wavePending || !!h.wavePaused;
    }, {count: fresh.count, room: snapshot.k, dir}, {timeout: 1500});
  } finally { if (key) await page.keyboard.up(key); }
  return await page.evaluate(({dir,count}) => window.__BCM_QA_HACK_MOVES.counts[dir] > count, {dir,count:fresh.count});
}
