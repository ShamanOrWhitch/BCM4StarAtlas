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
// Wait for the game's frame to consume the real held input, not an arbitrary
// 80ms sleep which may fall entirely between two slow browser frames.
export async function pressObserved(page, key, snapshot) {
  const fresh = await page.evaluate(() => {
    const h = window.__BCM_ORBIS_QA__?.game?.state?.hack;
    return h && h.board.state === 'play' && !h.wavePending && !h.wavePaused
      ? {ticks: h.board.ticks, room: h.board.rooms.at+1} : null;
  });
  if (!fresh || fresh.ticks !== snapshot.board.ticks || fresh.room !== snapshot.k) return false;
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ticks, room}) => {
      const h = window.__BCM_ORBIS_QA__?.game?.state?.hack;
      return !h || h.board.ticks !== ticks || h.board.rooms.at+1 !== room || h.board.state !== 'play';
    }, {ticks: snapshot.board.ticks, room: snapshot.k}, {timeout: 1000});
  } finally { await page.keyboard.up(key); }
  return true;
}
