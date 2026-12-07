import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import { createNetworkLabServer } from "./server.mjs";

function pilot(origin, cleanup) {
  const endpoint = new URL("/ws", origin);
  endpoint.protocol = "ws:";
  const socket = new WebSocket(endpoint, { origin });
  cleanup.push(socket);
  const inbox = [];
  const signals = new Set();
  socket.on("message", (buffer) => {
    inbox.push(JSON.parse(buffer));
    for (const notify of signals) notify();
  });
  async function next(predicate) {
    return new Promise((resolve, reject) => {
      const read = () => {
        const index = inbox.findIndex(predicate);
        if (index === -1) return;
        clearTimeout(timeout);
        signals.delete(read);
        resolve(inbox.splice(0, index + 1)[index]);
      };
      const timeout = setTimeout(() => {
        signals.delete(read);
        reject(new Error("Expected a WebSocket message; last messages: " +
          JSON.stringify(inbox.slice(-3))));
      }, 3000);
      signals.add(read);
      read();
    });
  }
  return {
    socket,
    next,
    send(message) { socket.send(JSON.stringify(message)); },
    snapshot(locationId, count) {
      return next((message) => message.type === "snapshot" && message.locationId === locationId &&
        message.pilots.length === count);
    }
  };
}

async function withLab(options, verify) {
  const server = createNetworkLabServer(options);
  const cleanup = [];
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
    await verify(origin, cleanup, server);
  } finally {
    for (const socket of cleanup) socket.terminate();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("two WebSocket pilots launch at different times and meet after independent arrivals", () =>
  withLab(undefined, async (origin, cleanup) => {
    const a = pilot(origin, cleanup);
    const { pilotId: aId } = await a.next(({ type }) => type === "welcome");
    await a.snapshot("starbase", 1);
    a.send({ type: "travel", locationId: "warp-orbis" });
    await a.snapshot("warp-orbis", 1);

    const b = pilot(origin, cleanup);
    const { pilotId: bId } = await b.next(({ type }) => type === "welcome");
    assert.notEqual(aId, bId);
    assert.deepEqual((await b.snapshot("starbase", 1)).pilots.map(({ id }) => id), [bId]);
    a.send({ type: "travel", locationId: "orbis" });
    await a.snapshot("orbis", 1);
    b.send({ type: "travel", locationId: "warp-orbis" });
    assert.deepEqual((await b.snapshot("warp-orbis", 1)).pilots.map(({ id }) => id), [bId]);
    b.send({ type: "travel", locationId: "orbis" });

    const aAtOrbis = await a.snapshot("orbis", 2);
    const bAtOrbis = await b.snapshot("orbis", 2);
    assert.deepEqual(new Set(aAtOrbis.pilots.map(({ id }) => id)), new Set([aId, bId]));
    assert.deepEqual(bAtOrbis.pilots, aAtOrbis.pilots);
    const aStart = aAtOrbis.pilots.find(({ id }) => id === aId);
    const bStart = aAtOrbis.pilots.find(({ id }) => id === bId);
    a.send({ type: "input", sequence: 0, moveX: 1, moveY: 0 });
    const moved = await b.next((message) => message.type === "snapshot" && message.locationId === "orbis" &&
      message.pilots.some(({ id, x }) => id === aId && x > aStart.x));
    assert.deepEqual(moved.pilots.find(({ id }) => id === bId), bStart);

    a.send({ type: "travel", locationId: "not-a-location" });
    await a.next(({ type }) => type === "error");
    await a.snapshot("orbis", 2);
    a.send({ type: "travel", locationId: "tower" });
    await a.snapshot("tower", 1);
    await b.snapshot("orbis", 1);
    b.send({ type: "travel", locationId: "ring" });
    await b.snapshot("ring", 1);
    a.send({ type: "travel", locationId: "ring" });
    await b.snapshot("ring", 2);
    a.socket.close();
    await b.snapshot("ring", 1);
  }));

function deckCommand(client, revision, action, cellId = null, module = null) {
  client.send({ type: "deck:command", revision, action, cellId, module });
  return client.next(({ type, ack }) => type === "deck:state" && ack === true);
}

function deckUpdate(client) {
  return client.next(({ type, ack }) => type === "deck:state" && ack === undefined);
}

test("the default lab does not accept deck subscriptions", () =>
  withLab(undefined, async (origin, cleanup) => {
    const a = pilot(origin, cleanup);
    await a.next(({ type }) => type === "welcome");
    a.send({ type: "deck:get" });
    assert.equal((await a.next(({ type }) => type === "error")).code, "DECK_DISABLED");
  }));

test("closing the network lab can disconnect live browsers before HTTP shutdown", { timeout: 4000 }, () =>
  withLab({ enableDeck: true }, async (origin, cleanup, server) => {
    const a = pilot(origin, cleanup);
    await a.next(({ type }) => type === "welcome");
    const disconnected = once(a.socket, "close");
    server.closeWebSockets();
    await disconnected;
    assert.equal(a.socket.readyState, WebSocket.CLOSED);
  }));

test("network deck validates readiness and preserves independent ships through travel and relay loss", () =>
  withLab({ enableDeck: true }, async (origin, cleanup) => {
    const a = pilot(origin, cleanup);
    const { pilotId: aId } = await a.next(({ type }) => type === "welcome");
    a.send({ type: "deck:command", revision: 0, action: "prepare", cellId: null, module: null });
    assert.equal((await a.next(({ type }) => type === "error")).code, "DECK_NOT_SUBSCRIBED");
    a.send({ type: "deck:get" });
    assert.deepEqual(await deckUpdate(a), {
      type: "deck:state", revision: 0, peers: [],
      state: { layout: {}, crewCell: null, rotation: 0, prepared: false }
    });

    const tooEarly = await deckCommand(a, 0, "prepare");
    assert.equal(tooEarly.code, "DECK_NO_CHANGE");
    assert.equal(tooEarly.revision, 0);
    assert.equal(tooEarly.state.prepared, false);
    assert.equal((await deckCommand(a, 0, "place", "r0c2", "power")).code, "INVALID_DECK_COMMAND");
    const powered = await deckCommand(a, 0, "place", "r1c2", "power");
    assert.equal(powered.revision, 1);
    assert.deepEqual(powered.state.layout, { r1c2: "power" });

    const stale = await deckCommand(a, 0, "place", "r2c1", "storage");
    assert.equal(stale.code, "STALE_DECK_REVISION");
    assert.equal(stale.revision, 1);
    assert.deepEqual(stale.state, powered.state);
    assert.equal((await deckCommand(a, 1, "place", "r2c1", "storage")).revision, 2);
    const wrongStation = await deckCommand(a, 2, "crew", "r2c1");
    assert.equal(wrongStation.code, "DECK_NO_CHANGE");
    assert.equal(wrongStation.revision, 2);
    assert.equal((await deckCommand(a, 2, "crew", "r1c2")).revision, 3);
    const unpowered = await deckCommand(a, 3, "prepare");
    assert.equal(unpowered.code, "DECK_NO_CHANGE");
    assert.equal(unpowered.revision, 3);
    assert.equal(unpowered.state.prepared, false);
    assert.equal((await deckCommand(a, 3, "place", "r1c1", "relay")).revision, 4);
    const prepared = await deckCommand(a, 4, "prepare");
    assert.equal(prepared.revision, 5);
    assert.equal(prepared.state.prepared, true);

    const b = pilot(origin, cleanup);
    const { pilotId: bId } = await b.next(({ type }) => type === "welcome");
    a.send({ type: "deck:get" });
    assert.deepEqual((await deckUpdate(a)).peers, []);
    b.send({ type: "deck:get" });
    const lateJoin = await deckUpdate(b);
    assert.equal(lateJoin.revision, 0);
    assert.deepEqual(lateJoin.state.layout, {});
    assert.deepEqual(lateJoin.peers, [{ id: aId, prepared: true }]);
    const aWithPeer = await deckUpdate(a);
    assert.deepEqual(aWithPeer.state, prepared.state);
    assert.deepEqual(aWithPeer.peers, [{ id: bId, prepared: false }]);

    b.send({
      type: "deck:command", revision: 0, action: "place", cellId: "r2c0", module: "power",
      pilotId: aId, state: prepared.state
    });
    const injected = await b.next(({ type, ack }) => type === "deck:state" && ack === true);
    assert.equal(injected.code, "INVALID_DECK_COMMAND");
    assert.equal(injected.revision, 0);
    assert.deepEqual(injected.state.layout, {});
    const bPower = await deckCommand(b, 0, "place", "r2c0", "power");
    assert.equal(bPower.revision, 1);
    assert.deepEqual(bPower.state.layout, { r2c0: "power" });

    a.send({ type: "travel", locationId: "ring" });
    assert.deepEqual((await deckUpdate(b)).peers, []);
    const aInRing = await deckUpdate(a);
    assert.deepEqual(aInRing.peers, []);
    assert.equal(aInRing.revision, 5);
    assert.deepEqual(aInRing.state, prepared.state);

    b.send({ type: "travel", locationId: "ring" });
    const bInRing = await deckUpdate(b);
    assert.deepEqual(bInRing.peers, [{ id: aId, prepared: true }]);
    assert.deepEqual(bInRing.state, bPower.state);
    assert.deepEqual((await deckUpdate(a)).peers, [{ id: bId, prepared: false }]);
    const afterRemoval = await deckCommand(a, 5, "place", "r1c1");
    assert.equal(afterRemoval.revision, 6);
    assert.equal(afterRemoval.state.layout.r2c1, "storage");
    assert.equal(afterRemoval.state.prepared, false);
    assert.deepEqual((await deckUpdate(b)).peers, [{ id: aId, prepared: false }]);

    a.socket.close();
    const remaining = await deckUpdate(b);
    assert.deepEqual(remaining.peers, []);
    assert.equal(remaining.revision, 1);
    assert.deepEqual(remaining.state, bPower.state);
    const c = pilot(origin, cleanup);
    const { pilotId: cId } = await c.next(({ type }) => type === "welcome");
    assert.notEqual(cId, aId);
    c.send({ type: "deck:get" });
    assert.deepEqual((await deckUpdate(c)).state.layout, {});
  }));
