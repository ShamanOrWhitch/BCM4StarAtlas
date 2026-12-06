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

test("two WebSocket pilots launch at different times and meet after independent arrivals", async () => {
  const server = createNetworkLabServer();
  const cleanup = [];
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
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
  } finally {
    for (const socket of cleanup) socket.terminate();
    await new Promise((resolve) => server.close(resolve));
  }
});
