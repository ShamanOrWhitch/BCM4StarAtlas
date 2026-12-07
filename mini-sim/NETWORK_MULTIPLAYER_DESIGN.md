# Networked Co-op — staged architecture

**Status (Mini-Sim 0.17.3):** local WebSocket lab with an independent pilot per connection and server-driven 2D markers. The standalone Mini-Sim fixture can also open a server-owned Calico deck per pilot. Dr Sol owns network gameplay and location integration. [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48) · [#236](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/236)
**Owner target:** Mini-Sim / Render. Local co-op and remote co-op remain independent options.

## Goal

A pilot starts on joining, with their own ship, input and route. One pilot's committed arrival changes only their location. Pilots see each other after both independently arrive in the same location and can keep playing when they separate. The client should see connection state and a measured round-trip latency (RTT).

## Location and arrival contract

- Derive room identity from the committed sector and scene type, with a canonical instance key when geometry differs. A local session ID, a local seed or a selected Warp preview target does not identify a shared location.
- The flight adapter uses the committed navigation snapshot after Warp arrival. It clears peer markers from the previous scene during transition. A later arrival to the same room reveals both pilots.
- Attach Tower and planet adapters using their coordinate frames and entry details. Orbis needs spherical positions and authoritative gameplay events. Scope Ring to its asteroid instance and Hull Dive to the ship being boarded.
- Verify staggered entry, independent departure, reunion and shared gameplay in two clients. Cover supported Warp sectors, Tower, First Planet including Orbis, Ring, Hull Dive and remaining modes.

## Local WebSocket lab

Run `npm ci --prefix tools/minisim-network` and `npm start --prefix tools/minisim-network` from the repository root. Open `http://127.0.0.1:8090` in two tabs. Move one pilot to a test location, then let the other follow independently. Snapshots contain pilots in the receiving client's current room. Named destinations exercise room boundaries with 2D markers. Flight and arrival adapters remain in the networking task. [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48)

## Local Calico deck fixture

Run `npm ci --prefix tools/minisim-network` and `node scripts/minisim-standalone-qa.mjs --calico-network --serve` from the repository root. Open the printed URL in two windows and choose the online deck in each one. The local server stores a separate deck per connection, checks the expected revision before applying a command, and shows peers the pilot readiness status in the same room. Disconnecting ends that deck session. [#238](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/238)

## Production protocol target

Transport target: WebSocket over WSS, subject to a server-entry/runtime spike. The repository currently starts TanStack Start via `node .output/server/index.mjs`; its documented server entry is Fetch-handler based. Do not assume it already supports HTTP Upgrade without a dedicated Node HTTP integration or separate service.

Client-to-server messages (validate every field; reject unknown message kinds):
- `join`: protocol version, session token, `sessionId`, `locationId`, requested seed (only accepted for creating a new room under server policy).
- `input`: `roomId`, monotonic per-client `sequence`, current input axes in [-1, 1], a small allowlisted button set; do not send claimed positions, item pickups, health or boss results.
- `ping`: a random nonce and client-local monotonic timestamp. Server echoes the nonce and its own timestamp; the client measures RTT with `performance.now()`, so wall-clock differences cannot forge the measurement.
- `leave`: room ID and current session token.

Server-to-client messages:
- `welcome`: canonical room ID/seed, tick and protocol version.
- `snapshot`: canonical server tick/revision, authoritative location state and player roster.
- `pong`: matching nonce and server timestamp.
- `resync`, `capacity`, `reconnecting`, `stale`, `server-restarting`: explicit status messages, never silent failure.

## Simulation and memory model

- Key each location instance by `sessionId::locationId`; different locations in one session are distinct state machines and can tick concurrently.
- The server owns positions, collision outcomes, player status, NPC/boss brains, pickups, timers, hazards, checkpoints and transitions. Clients only send input intent.
- Initial target: server simulation at 20 Hz, latest-input sampling each tick, snapshots around 10 Hz. These are tuning targets, not latency/performance claims; measure CPU, serialized bytes and RTT before setting final rates.
- Render interpolation uses server tick/revision; input has an acknowledged sequence number. Duplicate/old input sequences are rejected. Clamp movement axes and cap input message rate per connection.
- Initially cap at 16 simultaneous in-memory location instances and 4 clients per room; monitor state bytes, tick time and outgoing bandwidth. Change caps only after measured tests.
- Tick rooms with attached clients. When a room becomes empty, preserve its serialized state for a 3-minute grace window, then evict it; important durable session state must eventually move to a shared database, not untrusted browser storage or process-local memory.
- Seed is fixed for an instance and server-owned after room creation. All random gameplay decisions must be derived from a server-owned seeded PRNG to keep location state reproducible.
- Local split-screen does not require a network connection. Remote players may each own a different location instance; co-op events and location transfers need explicit server messages.

## Latency and reconnect policy

Initial UI interpretation (tune after collecting measurements): under 120 ms = good; 120–200 ms = playable with interpolation; 201–300 ms = degraded warning; over 300 ms or repeated missed heartbeats = reconnect/degraded state. These are product targets, not promises.
- Send heartbeat every 5 seconds and close a stale connection after a bounded timeout (initial target: 15 seconds without pong).
- Reconnect with exponential backoff plus jitter (for example 1, 2, 4, 8 seconds, capped at 30–60 seconds).
- Rejoin using a short-lived session token and recover the last acknowledged tick/revision; never accept client state as an authoritative restore.
- On deploy/shutdown, stop admitting new sessions, send a restart warning where possible, save appropriate state to shared storage, and close sockets gracefully.
- Never publish a fixed ping value: display measured RTT plus connection status and sample age.

## Render realities and hosting plan

The current `render.yaml` defines one Frankfurt **Free** Node web service. Current Render documentation says Free web services spin down after 15 minutes without inbound HTTP/WebSocket traffic, take about a minute to wake, can be restarted at any time, cannot scale past one instance, and have an ephemeral filesystem. WebSocket connections can be interrupted, and after reconnect the load balancer may route the client to another instance, so an in-memory-only world cannot promise recovery. Sources: <https://render.com/docs/free> and <https://render.com/docs/websocket>.
- The registry in `mini-sim/network/room-registry.mjs` handles state isolation, capacity limits, input validation and server-side transfer within one session.
- The registry retains its tests for atomic group transfer. With independent arrival, the lab applies a transfer only to the requesting connection's pilot. Upcoming work includes authenticated game transport and a two-device test with disconnect, reconnect and RTT samples.
- For persistent recovery / horizontally scaled deployment, evaluate shared storage such as Postgres or a shared key-value service. Do not present ephemeral in-memory rooms as durable sessions.

## Security, stability and acceptance

- Validate origin, authentication, session membership, protocol version, input size/rate and all IDs before message dispatch. Never trust client-reported ping, position, resources or event outcomes.
- Add bounded JSON state size, per-room and global client caps, idle cleanup and metrics (active rooms, clients, tick duration, state bytes, outbound bytes).
- Tests must cover separate locations ticking simultaneously, sequence replay, clamping, seed mismatch, caps, inactive retention, oversized state and reconnect semantics.
- On the game server, validate each pilot's route and membership before recording their arrival. Authentication, persistence and synchronization of Mini-Sim scenes remain future work.
