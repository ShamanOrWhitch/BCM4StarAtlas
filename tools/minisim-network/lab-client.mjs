const connection = document.querySelector("#connection");
const travel = document.querySelector("#travel");
const destination = document.querySelector("#destination");
const travelButton = travel.querySelector("button");
const locationHeading = document.querySelector("#location");
const scene = document.querySelector("#scene");
const occupancy = document.querySelector("#occupancy");

const endpoint = new URL("/ws", window.location.href);
endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
const socket = new WebSocket(endpoint);
const keys = new Set();
const movement = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyS", "KeyA", "KeyD"]);
const markers = new Map();
let pilotId;
let locations;
let sequence = 0;

function send(message) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function sendMovement() {
  if (!pilotId) return;
  const horizontal = Number(keys.has("ArrowRight") || keys.has("KeyD")) -
    Number(keys.has("ArrowLeft") || keys.has("KeyA"));
  const vertical = Number(keys.has("ArrowDown") || keys.has("KeyS")) -
    Number(keys.has("ArrowUp") || keys.has("KeyW"));
  send({ type: "input", sequence: sequence++, moveX: horizontal, moveY: vertical });
}

function clearKeys() {
  if (!keys.size) return;
  keys.clear();
  sendMovement();
}

window.addEventListener("keydown", (event) => {
  if (event.target.closest?.("button, select, input, textarea") || !movement.has(event.code)) return;
  event.preventDefault();
  if (keys.has(event.code)) return;
  keys.add(event.code);
  sendMovement();
});

window.addEventListener("keyup", (event) => {
  if (!keys.delete(event.code)) return;
  event.preventDefault();
  sendMovement();
});
window.addEventListener("blur", clearKeys);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearKeys();
});
const holdTimer = setInterval(() => {
  if (keys.size) sendMovement();
}, 150);

travel.addEventListener("submit", (event) => {
  event.preventDefault();
  clearKeys();
  send({ type: "travel", locationId: destination.value });
  scene.focus({ preventScroll: true });
});

function render(message) {
  const location = locations[message.locationId];
  if (!location) return;
  locationHeading.textContent = location.label;
  scene.dataset.location = message.locationId;
  const ids = new Set(message.pilots.map(({ id }) => id));
  for (const [id, marker] of markers) {
    if (ids.has(id)) continue;
    marker.remove();
    markers.delete(id);
  }
  for (const { id, x, y } of message.pilots) {
    let marker = markers.get(id);
    if (!marker) {
      marker = document.createElement("span");
      marker.className = id === pilotId ? "pilot self" : "pilot";
      marker.dataset.pilotId = id;
      marker.textContent = id === pilotId ? "Ты" : "Пилот " + id.slice(0, 4);
      scene.append(marker);
      markers.set(id, marker);
    }
    marker.style.left = 8 + 84 * x + "%";
    marker.style.top = 8 + 84 * y + "%";
  }
  if (occupancy.dataset.count !== String(message.pilots.length)) {
    occupancy.dataset.count = String(message.pilots.length);
    occupancy.textContent = "Пилоты в локации: " + message.pilots.length;
  }
}

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.type === "welcome") {
    pilotId = message.pilotId;
    locations = message.locations;
    scene.dataset.self = pilotId;
    for (const [id, location] of Object.entries(locations)) destination.add(new Option(location.label, id));
    destination.disabled = false;
    travelButton.disabled = false;
    connection.textContent = "В сети · пилот " + pilotId.slice(0, 4);
  } else if (message.type === "snapshot" && locations) {
    render(message);
  } else if (message.type === "error") {
    connection.textContent = "Сервер отклонил действие: " + message.code;
  }
});

socket.addEventListener("close", () => {
  clearInterval(holdTimer);
  keys.clear();
  markers.clear();
  scene.replaceChildren();
  occupancy.textContent = "";
  destination.disabled = true;
  travelButton.disabled = true;
  connection.textContent = "Соединение закрыто. Обнови страницу для нового входа.";
});
