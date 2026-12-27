// IDEA-159, N2: «play together» from the menu. One pilot creates a room and reads out six signs,
// the friend types them. The room itself lives in net-adapter.js, which the page loads with ?bcm_net=CODE.
(() => {
  "use strict";
  const SIGNS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
  // N6: the last room of this browser. The light goes out, the game is opened anew, and the menu offers the way back.
  const LAST = "bcm-net-last", LAST_MS = 24 * 3600 * 1000;
  const last = {
    read() {
      try {
        const { code, at } = JSON.parse(localStorage.getItem(LAST)) || {};
        return CODE.test(code) && Math.abs(Date.now() - at) < LAST_MS ? code : null;
      } catch { return null; }
    },
    write(code) { try { localStorage.setItem(LAST, JSON.stringify({ code, at: Date.now() })); } catch {} },
    forget() { try { localStorage.removeItem(LAST); } catch {} }
  };
  const words = {
    ru: { back: (code) => "ВЕРНУТЬСЯ В " + code, lastRoom: (code) => `Ты играл в комнате ${code}. Можно вернуться к друзьям.`, create: "СОЗДАТЬ КОМНАТУ", join: "ВОЙТИ", field: "КОД ДРУГА", copy: "СКОПИРОВАТЬ ССЫЛКУ", leave: "ВЫЙТИ ИЗ КОМНАТЫ",
      fly: "ЛЕТЕТЬ ВМЕСТЕ", ask: "Создай комнату и передай код другу или введи его код.",
      wrong: "В коде 6 знаков: латинские буквы и цифры 2–9. Букв I и O нет.",
      copied: "Ссылка скопирована. Отправь её другу.", notCopied: "Ссылка не скопировалась. Передай другу код.",
      wait: "Соединяемся. Если сервер спал, это займёт до минуты.", offline: "Нет связи. Пробуем снова.",
      alone: "Комната открыта. Ждём друга.", friends: (n) => `В комнате игроков: ${n}. Можно лететь.`,
      full: "Мест нет: в комнате уже четверо или сервер занят.", unavailable: "Сервер для игры вдвоём ещё не включён." },
    en: { back: (code) => "RETURN TO " + code, lastRoom: (code) => `You played in room ${code}. You can go back to your friends.`, create: "CREATE A ROOM", join: "JOIN", field: "FRIEND'S CODE", copy: "COPY LINK", leave: "LEAVE THE ROOM",
      fly: "FLY TOGETHER", ask: "Create a room and pass its code to a friend, or type theirs.",
      wrong: "A code has 6 signs: letters and digits 2–9. There is no I and no O.",
      copied: "Link copied. Send it to your friend.", notCopied: "The link was not copied. Pass the code instead.",
      wait: "Connecting. A sleeping server needs up to a minute.", offline: "No connection. Trying again.",
      alone: "The room is open. Waiting for your friend.", friends: (n) => `Pilots in the room: ${n}. Ready to fly.`,
      full: "No places left: four pilots are in the room or the server is busy.", unavailable: "The server for playing together is not on yet." }
  };
  let language = "ru", details, panel, line, note = "", room = null, before = null, savedAt = -Infinity;

  const clean = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const current = () => {
    const code = (new URLSearchParams(location.search).get("bcm_net") || "").toUpperCase();
    return CODE.test(code) ? code : null;
  };
  function newCode() {
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => SIGNS[n & 31]).join("");
  }
  function address(code) {
    const url = new URL(location.href);
    // Everyone in a room flies the same labyrinth, so a private seed must not come along.
    url.searchParams.delete("seed");
    if (code) url.searchParams.set("bcm_net", code);
    else url.searchParams.delete("bcm_net");
    url.hash = "";
    return url.href;
  }

  function build(menu) {
    details = menu.querySelector(".bcm-mini-sim-network-option");
    line = details?.querySelector(".bcm-mini-sim-network-status");
    if (!line) return false;
    panel = document.createElement("div");
    panel.className = "bcm-net-lobby";
    const code = current();
    before = code ? null : last.read();
    panel.innerHTML = code
      ? `<output class="bcm-net-code">${code}</output><button type="button" data-net-copy></button><button type="button" data-net-leave></button>`
      : (before ? '<button type="button" data-net-back></button>' : "") + '<button type="button" data-net-create></button><form><input data-net-code maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="submit" data-net-join></button></form>';
    line.setAttribute("aria-live", "polite");
    line.replaceWith(panel);
    panel.prepend(line);
    // The pad walks every control that is not inside [hidden]; a closed panel must not catch it.
    const sync = () => { panel.hidden = !details.open; };
    details.addEventListener("toggle", sync);
    if (code || before) details.open = true;
    sync();
    // Flight keys (Enter, C, V…) must not fire while a code is typed.
    for (const type of ["keydown", "keyup"]) panel.addEventListener(type, (event) => event.stopPropagation());
    panel.querySelector("[data-net-create]")?.addEventListener("click", () => location.assign(address(newCode())));
    panel.querySelector("[data-net-back]")?.addEventListener("click", () => location.assign(address(before)));
    panel.querySelector("[data-net-leave]")?.addEventListener("click", () => { last.forget(); location.assign(address(null)); });
    panel.querySelector("[data-net-copy]")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(address(code)); note = "copied"; }
      catch { note = "notCopied"; }
      paint();
    });
    const input = panel.querySelector("[data-net-code]");
    input?.addEventListener("input", () => { input.value = clean(input.value); note = ""; paint(); });
    panel.querySelector("form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const typed = clean(input.value);
      if (CODE.test(typed)) location.assign(address(typed));
      else { note = "wrong"; paint(); input.focus(); }
    });
    return true;
  }

  function message(text) {
    if (note) return text[note];
    if (!current()) return before ? text.lastRoom(before) : text.ask;
    if (room?.status === "connected") return room.pilots > 1 ? text.friends(room.pilots) : text.alone;
    if (room?.status === "full" || room?.status === "unavailable") return text[room.status];
    return room?.status === "reconnecting" || !navigator.onLine ? text.offline : text.wait;
  }

  function paint() {
    if (!panel) return;
    const text = words[language];
    const say = (selector, value) => { const node = panel.querySelector(selector); if (node) node.textContent = value; };
    say("[data-net-back]", text.back(before));
    say("[data-net-create]", text.create);
    say("[data-net-join]", text.join);
    say("[data-net-copy]", text.copy);
    say("[data-net-leave]", text.leave);
    const input = panel.querySelector("[data-net-code]");
    if (input) { input.placeholder = text.field; input.setAttribute("aria-label", text.field); }
    const next = message(text);
    if (line.textContent !== next) line.textContent = next;
  }

  window.BCMNetLobby = {
    clean, newCode, address,
    // Called by the menu with every language change. Without a server the menu keeps its own honest line.
    render(menu, nextLanguage) {
      language = words[nextLanguage] ? nextLanguage : "ru";
      if (!menu || (!window.BCMMiniSimConfig?.netServer && !current())) return;
      if (!panel && !build(menu)) return;
      const start = menu.querySelector(".bcm-mini-sim-start");
      if (start && current()) start.textContent = words[language].fly;
      paint();
    },
    // Called by net-adapter.js: { status, pilots }.
    room(state) {
      room = state;
      if (state.status === "connected" && performance.now() - savedAt > 60000) {
        savedAt = performance.now();
        last.write(current());
      }
      paint();
    },
    // The code from a gamepad: left / right turn the last sign, A adds one, B takes one back.
    // true: handled here; "next": the code is whole, the focus may go on; false: the menu's own business.
    pad(input, held, previous, now) {
      const turn = held.right ? 1 : held.left ? -1 : 0;
      const pressed = (name) => held[name] && !previous[name];
      const value = clean(input.value);
      if (turn) {
        const fresh = pressed(turn > 0 ? "right" : "left");
        if (fresh || now >= this.repeatAt) {
          this.repeatAt = now + (fresh ? 380 : 90);
          const at = SIGNS.indexOf(value.at(-1) ?? "");
          input.value = value ? value.slice(0, -1) + SIGNS[(at + turn + SIGNS.length) % SIGNS.length] : "A";
        }
      } else if (pressed("confirm")) {
        if (value.length >= 6) return "next";
        input.value = value + "A";
      } else if (pressed("back") && value) input.value = value.slice(0, -1);
      else return false;
      note = "";
      paint();
      return true;
    },
    repeatAt: 0
  };
})();
