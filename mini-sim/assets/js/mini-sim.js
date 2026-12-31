(() => {
  "use strict";

  function bootMiniSim() {
  const root = document.querySelector(".bcm-mini-sim");
  if (!root) return;
  try { quietPage(root); } catch (e) { /* the page simply does not sleep */ }

  const canvas = root.querySelector(".bcm-mini-sim-canvas");
  const startButton = root.querySelector(".bcm-mini-sim-start");
  const modeMenu = startButton?.closest(".bcm-mini-sim-mode-menu");
  const networkSummary = modeMenu?.querySelector(".bcm-mini-sim-network");
  const networkStatus = modeMenu?.querySelector(".bcm-mini-sim-network-status");
  const status = root.querySelector(".bcm-mini-sim-status");
  const assetStatus = root.querySelector(".bcm-mini-sim-asset-status");
  const interaction = root.querySelector(".bcm-mini-sim-interaction");
  const menuBackdrop = root.querySelector(".bcm-mini-sim-menu-backdrop");
  const musicButton = root.querySelector(".bcm-mini-sim-music");
  const musicAudio = root.querySelector(".bcm-mini-sim-music-audio");
  const tiltButton = root.querySelector('[data-control="tilt"]');
  const settingsRoot = root.querySelector(".bcm-mini-sim-settings");
  const videoCheckButton = settingsRoot ? settingsRoot.querySelector('[data-setting="checkVideos"]') : null;
  const videoCheckStatus = settingsRoot ? settingsRoot.querySelector('[data-setting="videoCheckStatus"]') : null;
  const transitionRoot = root.querySelector(".bcm-mini-sim-transition");
  const transitionVideo = root.querySelector(".bcm-mini-sim-transition-video");
  const transitionLabel = root.querySelector(".bcm-mini-sim-transition-label");
  const crewPreflight = root.querySelector(".bcm-mini-sim-crew-preflight");
  const crewSlotContainer = crewPreflight
    ? crewPreflight.querySelector("[data-crew-slots]")
    : null;
  const crewConnectButton = crewPreflight
    ? crewPreflight.querySelector("[data-crew-connect]")
    : null;
  const crewScanButton = crewPreflight
    ? crewPreflight.querySelector("[data-crew-scan]")
    : null;
  const crewAddressInput = crewPreflight
    ? crewPreflight.querySelector("[data-crew-address]")
    : null;
  const crewDiag = crewPreflight
    ? crewPreflight.querySelector("[data-crew-diag]")
    : null;
  const crewStartButton = crewPreflight
    ? crewPreflight.querySelector("[data-crew-start]")
    : null;
  const crewPreflightStatus = crewPreflight
    ? crewPreflight.querySelector(".bcm-mini-sim-crew-preflight-status")
    : null;
  const config = window.BCMMiniSimConfig || {};
  if (musicAudio && config.musicUrl) {
    musicAudio.preload = "auto";
    try { musicAudio.fetchPriority = "high"; } catch (e) {}
    if (!musicAudio.getAttribute("src")) {
      musicAudio.src = config.musicUrl;
      musicAudio.load();
    }
  }
  let miniSimReleased = false;
  // Queue O1: the space scene sleeps while the pilot is on Orbis, so takeoff needs no page reload.
  let flightSuspended = false;
  let flightLoopParked = false;

  const towerPreload = {
    started: false,
    landingVideo: null,
    fallbackVideo: null,
    jsPromise: null,
    cssLoaded: false,
    distance: Infinity
  };

  if (!canvas || !startButton || !status) return;

  const uiText = {
    ru: {
      play: "ОДИНОЧНАЯ ИГРА",
      network: "СЕТЕВАЯ ИГРА",
      networkStatus: "Для сетевой сессии нужен сервер Mini-Sim. Одиночный рейс доступен из меню.",
      title: "КОСМИЧЕСКИЙ ЛАБИРИНТ — 0.17.954",
      mission: "МИССИЯ: ДОБРАТЬСЯ ДО ONICSS",
      crewTitle: "ЭКИПАЖ ПЕРЕД ВЫЛЕТОМ",
      crewNote: "Выбери корабль и назначь экипаж на его посты. Можно лететь с экипажем из локальной базы без кошелька.",
      productNote: "BCM4SA — независимый цифровой бортовой аркадный картридж-компаньон по Crew и кораблям Star Atlas. Он читает публичный адрес и показывает Crew, характеристики и распознанный NFT-инвентарь. Адрес можно вставить вручную — подпись и транзакции не нужны.",
      address: "Публичный адрес",
      scan: "СКАН",
      connect: "PHANTOM",
      crewStart: "ВЫЛЕТ",
      language: "ЯЗЫК",
      languageHint: "Enter — сменить язык",
      volume: "Громкость",
      close: "Закрыть",
      welcome: "Корабль готов. Оператор будет подсказывать только важное.",
      controlsKeyboard: "ПК: клавиатура + мышь. WASD — полёт, Space/C — вверх/вниз, V — Warp, Enter — меню и язык.",
      controlsTouch: "Телефон: наклон летает. TILT ещё раз сбрасывает калибровку. Музыкальный экран чинится тапом.",
      controlsGamepad: "Геймпад: левый стик — движение, правый — обзор, A / RT — лазер, ↑ / LT — вверх / вниз, LB / RB — крен, L3 — пересесть / портал, R3 — трюм, X — экран крупно, Y — Warp, Back — заново, Start — меню.",
      operator: "ОПЕРАТОР"
    },
    en: {
      play: "SINGLE PLAYER",
      network: "ONLINE CO-OP",
      networkStatus: "A Mini-Sim server is required for a network session. Solo voyages are available from the menu.",
      title: "SPACE LABYRINTH — 0.17.954",
      mission: "MISSION: REACH ONICSS",
      crewTitle: "CREW CHECK",
      crewNote: "Choose a ship and assign its crew. You can launch with the local roster without a wallet.",
      productNote: "BCM4SA is an independent Star Atlas-inspired arcade cartridge companion for Crew and ships. It reads a public address and lists Crew, traits and recognized NFT inventory. Paste the address manually — no signature or transaction is required.",
      address: "Public address",
      scan: "SCAN",
      connect: "PHANTOM",
      crewStart: "LAUNCH",
      language: "LANGUAGE",
      languageHint: "Enter — switch language",
      volume: "Volume",
      close: "Close",
      welcome: "Ship systems are ready. The operator will only interrupt with useful information.",
      controlsKeyboard: "PC: keyboard + mouse. WASD to fly, Space/C up/down, V for Warp, Enter for menu/language.",
      controlsTouch: "Phone: tilt to fly. Tap TILT again to reset calibration. Tap a music screen to fix it.",
      controlsGamepad: "Gamepad: left stick moves, right stick looks, A / RT fire, D-pad up / LT rise / descend, LB / RB roll, L3 swaps craft / portal, R3 opens the hold, X enlarges the screen, Y opens Warp, Back restarts, Start opens the menu.",
      operator: "OPERATOR"
    }
  };

  let interfaceLanguage = "ru";
  try {
    const savedLanguage = localStorage.getItem("bcm-mini-sim-language");
    if (savedLanguage === "ru" || savedLanguage === "en") interfaceLanguage = savedLanguage;
  } catch (e) {}

  const languageBox = document.createElement("div");
  languageBox.className = "bcm-mini-sim-language";
  languageBox.setAttribute("aria-label", "Language");
  languageBox.innerHTML =
    '<span data-language-label>ЯЗЫК</span>' +
    '<button type="button" data-language-option="ru" aria-label="Русский">RU</button>' +
    '<button type="button" data-language-option="en" aria-label="English">EN</button>' +
    '<span class="bcm-mini-sim-language-hint" data-language-hint>Enter — сменить язык</span>';
  root.appendChild(languageBox);

  let dialogueRoot = document.getElementById("bcm-comic-dialogs");
  if (dialogueRoot) dialogueRoot.remove();
  dialogueRoot = document.createElement("div");
  dialogueRoot.id = "bcm-comic-dialogs";
  dialogueRoot.className = "bcm-comic-dialogs";
  dialogueRoot.innerHTML =
    '<section class="bcm-comic-dialog bcm-comic-dialog-operator" data-dialog-box="operator" hidden aria-live="polite">' +
      '<div class="bcm-comic-dialog-avatar" aria-hidden="true"><span data-operator-avatar-fallback>✦</span><video data-operator-avatar-video hidden muted autoplay playsinline loop preload="auto"></video></div>' +
      '<div class="bcm-comic-dialog-copy"><strong data-dialog-speaker>ОПЕРАТОР</strong><p data-dialog-message></p><div class="bcm-comic-dialog-choices" data-dialog-choices></div></div>' +
      '<button type="button" class="bcm-comic-dialog-close" data-dialog-close="operator" aria-label="Close">×</button>' +
    '</section>';

  document.body.appendChild(dialogueRoot);

  const operatorDialog = dialogueRoot.querySelector('[data-dialog-box="operator"]');
  const operatorSpeaker = dialogueRoot.querySelector("[data-dialog-speaker]");
  const operatorMessage = dialogueRoot.querySelector("[data-dialog-message]");
  const operatorChoices = dialogueRoot.querySelector("[data-dialog-choices]");
  const operatorAvatar = dialogueRoot.querySelector(".bcm-comic-dialog-operator .bcm-comic-dialog-avatar");
  const operatorAvatarFallback = operatorAvatar?.querySelector("[data-operator-avatar-fallback]");
  const operatorAvatarVideo = operatorAvatar?.querySelector("[data-operator-avatar-video]");
  let safeModeEnabled = false;
  try { safeModeEnabled = localStorage.getItem("bcm-mini-sim-safe-mode") === "1"; } catch (e) {}
  let activeOperatorAvatarAsset = "panda.mp4";
  let operatorTextOnly = false;
  let operatorDialogTimer = 0;
  let stopWatchingControls = null;
  let updateControlsCopy = null;
  let activeControlsLevel = null;
  let refreshSettingsControls = null;
  let stopSettingsControls = null;

  function textForLanguage(key) {
    return uiText[interfaceLanguage]?.[key] || uiText.ru[key] || key;
  }

  function applyLanguage() {
    startButton.textContent = textForLanguage("play");
    if (networkSummary) networkSummary.textContent = textForLanguage("network");
    if (networkStatus) networkStatus.textContent = textForLanguage("networkStatus");
    window.BCMNetLobby?.render(modeMenu, interfaceLanguage);
    const title = root.querySelector(".bcm-mini-sim-title");
    const mission = root.querySelector(".bcm-mini-sim-mission");
    if (title) title.textContent = textForLanguage("title");
    if (mission) mission.textContent = textForLanguage("mission");
    const crewTitle = root.querySelector(".bcm-mini-sim-crew-preflight-card h2");
    const crewNote = root.querySelector(".bcm-mini-sim-crew-preflight-note");
    const productNote = root.querySelector("[data-product-note]");
    if (crewTitle) crewTitle.textContent = textForLanguage("crewTitle");
    if (crewNote) crewNote.textContent = textForLanguage("crewNote");
    if (productNote) productNote.textContent = textForLanguage("productNote");
    const address = root.querySelector(".bcm-mini-sim-crew-address");
    if (address && address.firstChild && address.firstChild.nodeType === Node.TEXT_NODE) {
      address.firstChild.nodeValue = textForLanguage("address") + " ";
    }
    const scanButton = root.querySelector("[data-crew-scan]");
    const connectButton = root.querySelector("[data-crew-connect]");
    const crewStart = root.querySelector("[data-crew-start]");
    if (scanButton) scanButton.textContent = textForLanguage("scan");
    if (connectButton) connectButton.textContent = textForLanguage("connect");
    if (crewStart) crewStart.textContent = textForLanguage("crewStart");
    const volumeLabel = root.querySelector('[data-setting="volume"]')?.parentElement;
    if (volumeLabel && volumeLabel.firstChild?.nodeType === Node.TEXT_NODE) {
      volumeLabel.firstChild.nodeValue = textForLanguage("volume") + " ";
    }
    const settingsTitle = settingsRoot?.querySelector("h2");
    if (settingsTitle) settingsTitle.textContent = interfaceLanguage === "ru" ? "НАСТРОЙКИ" : "SETTINGS";
    const settingsClose = settingsRoot?.querySelector('[data-setting="close"]');
    if (settingsClose) settingsClose.textContent = textForLanguage("close");
    refreshSettingsControls?.();
    languageBox.querySelector("[data-language-label]").textContent = textForLanguage("language");
    languageBox.querySelector("[data-language-hint]").textContent = textForLanguage("languageHint");
    languageBox.querySelectorAll("[data-language-option]").forEach((button) => {
      const selected = button.getAttribute("data-language-option") === interfaceLanguage;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.classList.toggle("is-selected", selected);
    });
    if (operatorDialog && !operatorDialog.hidden && operatorSpeaker.dataset.autoSpeaker === "1") {
      operatorSpeaker.textContent = textForLanguage("operator");
    }
  }

  function setInterfaceLanguage(language) {
    if (language !== "ru" && language !== "en") return interfaceLanguage;
    interfaceLanguage = language;
    try { localStorage.setItem("bcm-mini-sim-language", language); } catch (e) {}
    applyLanguage();
    window.dispatchEvent(new CustomEvent("bcm:flight-language"));
    if (crewPreflight && !crewPreflight.hidden && crewRoster.length) renderCrewPreflight();
    if (operatorDialog && !operatorDialog.hidden) {
      const key = operatorMessage.dataset.textKey;
      if (key && textForLanguage(key)) operatorMessage.textContent = textForLanguage(key);
      updateControlsCopy?.();
    }
    return interfaceLanguage;
  }

  // IDEA-079-SPRING: the operator bubble arrives with push -> dip -> rebound;
  // its scale lags behind the lift (secondary motion). Pure spring-core.js, no CSS keyframes.
  let operatorPopFrame = 0;
  function stopOperatorPop() {
    if (operatorPopFrame) window.cancelAnimationFrame(operatorPopFrame);
    operatorPopFrame = 0;
    if (operatorDialog) { operatorDialog.style.translate = ""; operatorDialog.style.scale = ""; }
  }

  function popOperatorDialog() {
    stopOperatorPop();
    const springs = window.BCMSpringCore;
    if (!operatorDialog || !springs || safeModeEnabled) return;
    try { if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
    const lift = springs.create({ value: 1, target: 0, stiffness: 220, damping: 14 });
    springs.setTarget(lift, 0);
    const size = springs.create({ value: 1, target: 1, stiffness: 160, damping: 13 });
    const started = performance.now();
    let last = started;
    const tick = (now) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      springs.step(lift, dt);
      springs.follow(size, lift, dt);
      operatorDialog.style.translate = "0 " + (lift.value * 16).toFixed(2) + "px";
      operatorDialog.style.scale = String((1 - size.value * 0.08).toFixed(4));
      operatorDialog.dataset.springPop = lift.atRest && size.atRest ? "rest" : "moving";
      if ((lift.atRest && size.atRest) || now - started > 1000 || operatorDialog.hidden) { stopOperatorPop(); return; }
      operatorPopFrame = window.requestAnimationFrame(tick);
    };
    operatorDialog.style.transformOrigin = "100% 100%";
    operatorDialog.dataset.springPop = "moving";
    tick(started);
  }

  function hideOperatorDialog() {
    hideControlsDialog();
    if (operatorDialogTimer) window.clearTimeout(operatorDialogTimer);
    operatorDialogTimer = 0;
    if (operatorAvatarVideo) operatorAvatarVideo.pause();
    stopOperatorPop();
    if (operatorDialog) {
      operatorDialog.hidden = true;
      delete operatorDialog.dataset.controlsLevel;
    }
  }

  function prepareOperatorAvatar(avatarAsset) {
    if (!operatorAvatarVideo || typeof assetUrl !== "function") return;
    operatorTextOnly = false;
    activeOperatorAvatarAsset = String(avatarAsset || activeOperatorAvatarAsset || "panda.mp4");
    if (safeModeEnabled) {
      try { operatorAvatarVideo.pause(); } catch (e) {}
      operatorAvatarVideo.hidden = true;
      if (operatorAvatarFallback) operatorAvatarFallback.hidden = false;
      return;
    }
    const url = assetUrl(activeOperatorAvatarAsset) || assetUrl("panda.mp4");
    if (!url) {
      operatorAvatarVideo.hidden = true;
      if (operatorAvatarFallback) operatorAvatarFallback.hidden = false;
      return;
    }
    // The face of the one before must not speak for the new one; until the first frame the place is dark, not a star.
    if (operatorAvatarVideo.dataset.assetUrl !== url) operatorAvatarVideo.hidden = true;
    if (operatorAvatarFallback) operatorAvatarFallback.hidden = true;
    operatorAvatarVideo.muted = true;
    operatorAvatarVideo.loop = true;
    operatorAvatarVideo.playsInline = true;
    operatorAvatarVideo.preload = "auto";
    if (operatorAvatarVideo.dataset.assetUrl !== url) {
      operatorAvatarVideo.dataset.assetUrl = url;
      operatorAvatarVideo.src = url;
      operatorAvatarVideo.load();
    }
    const playback = operatorAvatarVideo.play();
    if (playback && typeof playback.catch === "function") playback.catch(() => {
      operatorAvatarVideo.hidden = true;
      if (operatorAvatarFallback) operatorAvatarFallback.hidden = false;
    });
  }

  if (operatorAvatarVideo) {
    operatorAvatarVideo.addEventListener("playing", () => {
      if (operatorTextOnly || operatorDialog.hidden) { operatorAvatarVideo.pause(); return; }
      operatorAvatarVideo.hidden = false;
      if (operatorAvatarFallback) operatorAvatarFallback.hidden = true;
    });
    operatorAvatarVideo.addEventListener("error", () => {
      operatorAvatarVideo.hidden = true;
      if (operatorAvatarFallback) operatorAvatarFallback.hidden = false;
    });
  }

  function hideControlsDialog() {
    stopWatchingControls?.();
    stopWatchingControls = null;
    updateControlsCopy = null;
    activeControlsLevel = null;
  }

  function hideControlsFor(level) {
    if (activeControlsLevel === level) hideOperatorDialog();
  }

  function renderOperatorCopy(message, choices) {
    operatorMessage.textContent = String(message || "");
    operatorMessage.dataset.textKey = typeof message === "string" && uiText[interfaceLanguage]?.[message] ? message : "";
    operatorChoices.replaceChildren();
    (Array.isArray(choices) ? choices : []).forEach((choice) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "bcm-comic-dialog-choice";
      if (choice?.className) button.classList.add(choice.className);
      button.textContent = String(choice?.label || "");
      button.addEventListener("click", () => {
        try { if (typeof choice?.onSelect === "function") choice.onSelect(); }
        finally { if (choice?.keepOpen !== true) hideOperatorDialog(); }
      });
      operatorChoices.appendChild(button);
    });
  }

  function showOperatorDialog(speaker, message, choices, avatarAsset, durationMs) {
    if (!operatorDialog) return;
    hideOperatorDialog();
    operatorSpeaker.textContent = String(speaker || textForLanguage("operator"));
    operatorSpeaker.dataset.autoSpeaker = speaker ? "0" : "1";
    renderOperatorCopy(message, choices);
    operatorDialog.hidden = false;
    popOperatorDialog();
    const faceAsset = avatarAsset || faceFor(speaker);
    prepareOperatorAvatar(faceAsset);
    const duration = Number(durationMs);
    const defaultDuration = /(?:^|\/)panda\.mp4$/i.test(faceAsset) ? 6500 : 13000;
    operatorDialogTimer = window.setTimeout(hideOperatorDialog, Number.isFinite(duration) && duration > 0
      ? Math.max(1200, Math.min(13000, duration)) : defaultDuration);
  }

  // BUG-121 (owner 26.12.2026): the owner drew who speaks: the panda, the medusa and the zombie. A star stands there only
  // when the video itself cannot be shown.
  function faceFor(speaker) {
    const name = String(speaker || "").toLowerCase();
    return /medusa|медуз|проводник|guide|школ|school|маг|сириус|sirius/.test(name) ? "medusa.mp4" :
      /zombie|зомби|пират|pirate|тревог|alarm|враг|enemy|босс|boss/.test(name) ? "zombie.mp4" : "panda.mp4";
  }

  // Routine transition messages are lightweight radio text, not Panda cutscenes.
  // They must never replace the first-run/manual control reference or a story choice.
  function showTransitNotice(speaker, message) {
    if (!operatorDialog || (!operatorDialog.hidden && (activeControlsLevel || operatorChoices.childElementCount))) return false;
    hideOperatorDialog();
    operatorSpeaker.textContent = String(speaker || textForLanguage("operator"));
    operatorSpeaker.dataset.autoSpeaker = "0";
    renderOperatorCopy(message, []);
    operatorDialog.hidden = false;
    prepareOperatorAvatar(faceFor(speaker));
    // BUG-085: a short line stays 3 s, a long one (the way to the Sirius lessons, 118 signs) long enough to be read.
    const readMs = Math.min(9000, Math.max(3000, String(message || "").length * 65));
    operatorDialogTimer = window.setTimeout(hideOperatorDialog, readMs);
    return true;
  }

  function phonePrimaryControls() {
    return (window.BCMInputDevice?.kind ?? (window.matchMedia?.("(pointer: coarse)").matches ? "touch" : "pointer")) === "touch";
  }

  function warpControlChoice(label) {
    return {
      label: label,
      className: "bcm-comic-dialog-choice-warp",
      onSelect: () => {
        if (typeof window.BCMDeepSpaceWarpToggle === "function") window.BCMDeepSpaceWarpToggle();
      }
    };
  }

  function controlsCopy(level, assignedKind) {
    const phone = assignedKind ? assignedKind === "touch" : phonePrimaryControls();
    const pad = assignedKind ? assignedKind === "pad" : window.BCMInputDevice?.kind === "pad";
    const key = phone ? "controlsTouch" : pad ? "controlsGamepad" : "controlsKeyboard";
    const normalizedLevel = String(level || "").toLowerCase();
    const levelText = {
      orbis: {"ru":{"controlsKeyboard":"Клик — захват мыши. Веди нос мышью, W/S — тяга, ЛКМ — огонь, Esc — курсор.","controlsGamepad":"Орбис: левый стик — тяга и сдвиг, правый — поворот и нос (на себя — вверх), A или RT — огонь, LT — вниз, B — взлом, RB — форсаж, крестовина — заклинания.","controlsTouch":"Орбис: экранный стик — полёт, «Вверх»/«Вниз» — высота, «Огонь», «Форсаж», «Взломать терминал», выбери и примени заклинание."},"en":{"controlsKeyboard":"Click to capture. Mouse to aim, W/S thrust, left click to fire, Esc for cursor.","controlsGamepad":"Orbis: left stick thrust and slip, right stick turn and nose (pull back to climb), A or RT fire, LT down, B hack, RB boost, D-pad spells.","controlsTouch":"Orbis: onscreen stick flies, Up/Down altitude, Fire, Boost, Hack Terminal, select and cast spells."}},
      supaflex: {"ru":{"controlsKeyboard":"SupaFlex: WASD — ход, пробел — дискета, R — комната заново, Backspace — плата сначала, Esc — выйти.","controlsGamepad":"SupaFlex: стик или крестовина — ход, RB — дискета, Y — комната заново, Back — плата сначала, Start — выйти, R3 — правила.","controlsTouch":"SupaFlex: экранный стик — ход, «Дискета» — установить, «Комната заново» — рестарт, «Отменить взлом» — выход."},"en":{"controlsKeyboard":"SupaFlex: WASD moves, Space drops disk, R retries room, Backspace resets board, Esc exits.","controlsGamepad":"SupaFlex: stick or D-pad moves, RB disk, Y retries room, Back resets board, Start exits, R3 rules.","controlsTouch":"SupaFlex: onscreen stick moves, Disk places disk, Retry Room restarts, Cancel Hack exits."}},
      island: {"ru":{"controlsKeyboard":"Остров: WASD — ходьба, пробел — прыжок, C — настроение, E — взаимодействие, F — сесть в корабль.","controlsGamepad":"Остров: стик — ходьба, A — прыжок, Back — настроение, X — взаимодействие, Y — сесть в корабль.","controlsTouch":"Остров: экранный стик — ходьба, «Прыжок», «Настроение», «Взять», «Сесть»."},"en":{"controlsKeyboard":"Island: WASD walk, Space jump, C mood, E interact, F board.","controlsGamepad":"Island: stick walks, A jumps, Back mood, X interacts, Y boards.","controlsTouch":"Island: onscreen stick walks; Jump, Mood, Take, Board."}},
      bike: {"ru":{"controlsKeyboard":"Байк: WASD — движение, T — полёт/земля, пробел — вверх, Q — вниз, F — спешиться.","controlsGamepad":"Байк: стик — движение, R3 — полёт/земля, A — вверх, LB — вниз, RB — форсаж, Y — спешиться.","controlsTouch":"Байк: экранный стик, «Полёт»/«Земля», «Выше» и «Ниже» в полёте, «Форсаж», «Выйти»."},"en":{"controlsKeyboard":"Bike: WASD drive, T flight/ground, Space rise, Q descend, F dismount.","controlsGamepad":"Bike: stick drives, R3 flight/ground, A rises, LB descends, RB boosts, Y dismounts.","controlsTouch":"Bike: onscreen stick, Flight/Ground, Rise and Lower in flight, Boost, Exit."}},
      dance: {"ru":{"controlsKeyboard":"Танец: W — топрок, пробел — 99, Q — фриз, E — передать ход, R — выход.","controlsGamepad":"Танец: стик вверх — топрок, A — 99, LB — фриз, X — передать ход, B — выход.","controlsTouch":"Танец: «Топрок», «99», «Фриз», «Ход» — передать ход, «Выход»."},"en":{"controlsKeyboard":"Dance: W toprock, Space 99, Q freeze, E pass turn, R exit.","controlsGamepad":"Dance: stick up toprock, A 99, LB freeze, X pass turn, B exit.","controlsTouch":"Dance: Toprock, 99, Freeze, Turn passes, Exit."}},
      race: {"ru":{"controlsKeyboard":"Гонка: WASD — газ, тормоз и руль, Shift — дрифт, Z — ручник, E — предмет, V — камера, R — на трассу, Esc — пауза.","controlsGamepad":"Гонка: стик — руль, RT — газ, LT — тормоз, A/RB — дрифт, B — ручник, X — предмет, Y — камера, R3 — на трассу, Start — пауза.","controlsTouch":"Гонка: стик — руль, TILT — наклоны. «Ручник» — резкий поворот, «На трассу» — возврат."},"en":{"controlsKeyboard":"Race: WASD throttle, brake and steer; Shift drift, Z handbrake, E item, V camera, R recover, Esc pause.","controlsGamepad":"Race: stick steers, RT throttle, LT brake, A/RB drift, B handbrake, X item, Y camera, R3 recover, Start pause.","controlsTouch":"Race: steer with the stick or TILT. Use the handbrake for sharp turns. Tap «На трассу» to recover."}},
      ring: {
        ru: {controlsKeyboard:"Ring: A/D — бег; ↑/↓ — вертикаль в астральных полях; Space/W — прыжок; в фиолетовом поле держи — джетпак летит, пока жмёшь, и тратит заряд ранца; E — дверь; R — этаж; Q — лазер; Shift/C — рывок.",controlsTouch:"Ring: ◄ ► — бег, ↑ ↓ — вертикаль; ПРЫЖОК — прыжок, держи — джетпак; ЭТАЖ — сменить этаж; ДВЕРЬ — пройти; ЛАЗЕР — выстрел; РЫВОК — ускорение.",controlsGamepad:"Ring: стик — бег/вертикаль; A — прыжок, держи — джетпак; X — дверь; LB — этаж; Y — лазер; RB — перезарядка; RT — удар; B — рывок."},
        en: {controlsKeyboard:"Ring: A/D move; Up/Down steer in astral fields; Space/W jumps and pulses the jetpack in purple fields; E uses the door; R changes floor; Q fires; Shift/C dashes.",controlsTouch:"Ring: ◄ ► move, ↑ ↓ steer; JUMP jumps/pulses; FLOOR changes levels; DOOR enters; LASER fires; DASH dodges.",controlsGamepad:"Ring: stick moves/steers; A jumps/pulses; X door; LB floor; Y fire; RB reload; RT melee; B dash."}
      },
      hull: {
        ru: {controlsKeyboard:"Трюм: A/D — идти, F — чинить, X — занять или отпустить пост, E — насос и огнетушитель. У орудия: Space — огонь, R — боезапас. U — выйти.",controlsTouch:"Трюм: ◄ ► — идти, ⌖ — занять пост, ✚ у детали — чинить, ◐ — насос, ● — огонь. Тащи Crew пальцем.",controlsGamepad:"Трюм: стик — ходьба, у штурвала — курс. X — занять или отпустить пост, A — ремонт, B — насос, RT — огонь, Y — перезарядка, R3 — выйти. Груз: A — взять или положить, LB — выбрать, RB — взять или положить рядом с поломкой."},
        en: {controlsKeyboard:"Hold: A/D walk, F repairs, X takes or leaves a post, E pumps and puts out fire. At the gun: Space fires, R reloads. U leaves.",controlsTouch:"Hold: ◄ ► walk, ⌖ takes a post, ✚ at a part repairs, ◐ pumps, ● fires. Drag Crew with a finger.",controlsGamepad:"Hold: stick walks and steers at the helm. X takes or leaves a post; A repairs; B pumps; RT fires; Y reloads; R3 leaves. Cargo: A takes or drops, LB selects, RB takes or drops next to damage."}
      },
      tower: {
        ru: {
          controlsKeyboard:"Башня: A/D — движение по площадке; W/S — смещение; Space — прыжок; E — действие; R — новый спуск. Цель — добраться до низа. Падение на 5 пролётов вернёт в начало; Esc — выйти.",
          controlsTouch:"Башня: наклон — поворот; кнопки направления — движение; ПРЫЖОК — джетпак. Цель — добраться до низа. Падение на 5 пролётов вернёт в начало.",
          controlsGamepad:"Башня: левый стик — движение/смещение; A — прыжок; X — действие; Y — новый спуск. Цель — добраться до низа; падение на 5 пролётов возвращает в начало."
        },
        en: {
          controlsKeyboard:"Tower: A/D move around the platform; W/S shift; Space jumps; E acts; R starts a new descent. Reach the bottom. Falling 5 landings returns to start; Esc exits.",
          controlsTouch:"Tower: tilt rotates; direction buttons move; JUMP activates the jetpack. Reach the bottom. Falling 5 landings returns to start.",
          controlsGamepad:"Tower: left stick moves/shifts; A jumps; X acts; Y starts a new descent. Reach the bottom; falling 5 landings returns to start."
        }
      }
    };

    let message = null;
    let choices = null;
    if (normalizedLevel === "flight") {
      if (phone) {
        message = interfaceLanguage === "en"
          ? "Phone: tilt the device to fly. TILT resets tilt calibration. Hold still for 1 s. Tap a silent music screen."
          : "Поворот — наклоном. TILT сбрасывает калибровку, держи ровно 1 с. Звук экрана чинится тапом.";
        choices = [{
          label: interfaceLanguage === "en" ? "TILT · RESET" : "TILT · СБРОС",
          className: "bcm-comic-dialog-choice-warp",
          onSelect: () => { enableTilt(); }
        }];
      } else if (pad) {
        message = interfaceLanguage === "en"
          ? "Gamepad: the left stick flies, the right stick looks, A / RT fire, R3 opens the hold, Y opens Warp, Back restarts, and Start opens the menu."
          : "Геймпад: левый стик — полёт, правый — обзор, A / RT — лазер, R3 — трюм, Y — Warp, Back — заново, Start — меню.";
      } else {
        message = interfaceLanguage === "en"
          ? "Welcome, pilot. WASD flies the ship; U opens the hold. Mouse looks around; press the mouse wheel (middle-click) to release the cursor. If capture is denied, click the flight view, then move the mouse over it without holding a button; Esc releases look. Screens turn on when you fly up to them — not with a key."
          : "Привет, пилот! WASD — полёт; U — трюм. Мышь — обзор; нажми колёсико (среднюю кнопку), чтобы освободить курсор. Если захват запрещён, кликни по полю полёта и двигай мышью без ЛКМ; Esc отключает обзор. Экраны включаются подлётом к ним — не клавишей.";
        choices = null;
      }
    } else if (normalizedLevel === "warp") {
      if (phone) {
        message = interfaceLanguage === "en"
          ? "Tap WARP, choose a sector, then START WARP. In the tunnel, tilt steers; tap TILT again to reset calibration."
          : "Нажми WARP, выбери сектор и START WARP. В тоннеле рулит наклон; TILT ещё раз сбрасывает калибровку.";
        choices = [warpControlChoice("WARP")];
      } else if (pad) {
        message = interfaceLanguage === "en"
          ? "Warp: Y opens the map. Choose a sector and press START WARP. Steer with the left stick in the tunnel."
          : "Warp: Y — карта. Выбери сектор и нажми START WARP. В тоннеле управляй левым стиком.";
        choices = [warpControlChoice("Y")];
      } else {
        message = interfaceLanguage === "en"
          ? "Warp: press V to open the map. Choose a sector and press START WARP. In the tunnel, hold and move the mouse or steer with A/D / ← →."
          : "Warp: V — открыть карту. Выбери сектор и нажми START WARP. В тоннеле удерживай и веди мышь или управляй A/D / ← →.";
        choices = [warpControlChoice("V")];
      }
    } else {
      // The hall publishes the active mode before it requests its one-time hint.
      if (normalizedLevel === "dance" && window.document?.querySelector('[data-bcm-bboy="solo"]')) {
        const solo = interfaceLanguage === "en"
          ? {controlsTouch:"Solo: Toprock, 99, Freeze. Move the stick sideways for tutting. Exit leaves the hall.",
             controlsKeyboard:"Solo: W toprock, A/D tutting, Space 99, Q freeze, R exit.",
             controlsGamepad:"Solo: stick up for toprock, sideways for tutting, A 99, LB freeze, B exit."}
          : {controlsTouch:"Соло: «Топрок», «99», «Фриз». Стик в стороны — туттинг. «Выход» — из зала.",
             controlsKeyboard:"Соло: W — топрок, A/D — туттинг, пробел — 99, Q — фриз, R — выход.",
             controlsGamepad:"Соло: стик вверх — топрок, в стороны — туттинг, A — 99, LB — фриз, B — выход."};
        message = solo[key];
      } else message = levelText[normalizedLevel]?.[interfaceLanguage]?.[key] || textForLanguage(key);
    }
    return { message, choices };
  }

  const CONTROL_INTRO_LEVELS = ["flight", "warp", "hull", "ring", "tower", "island", "bike", "dance", "race", "supaflex", "orbis"];
  function createControlIntroGate(storage) {
    const seen = new Set();
    const key = "bcm-mini-sim-control-intros-v1";
    return level => {
      if (!CONTROL_INTRO_LEVELS.includes(level)) return false;
      try {
        const saved = JSON.parse(storage?.getItem(key) || "[]");
        if (Array.isArray(saved)) saved.forEach(id => seen.add(id));
      } catch (_) {}
      if (seen.has(level)) return false;
      seen.add(level);
      try { storage?.setItem(key, JSON.stringify([...seen])); } catch (_) {}
      return true;
    };
  }
  let controlIntroStorage;
  try { controlIntroStorage = window.localStorage; } catch (_) {}
  const claimControlIntro = createControlIntroGate(controlIntroStorage);
  function controlIntroDuration(message) {
    const n = String(message || "").trim().split(/\s+/).length;
    return n <= 10 ? 3000 : n <= 24 ? 5000 : 8000;
  }

  function showControlsDialog(level, assignedKind) {
    level = String(level || "").toLowerCase();
    if (!operatorDialog || !claimControlIntro(level)) return false;
    return presentControlsDialog(level, assignedKind);
  }

  // Manual reference from Settings is deliberate, not a repeat automatic intro.
  function presentControlsDialog(level, assignedKind) {
    if (!operatorDialog || !CONTROL_INTRO_LEVELS.includes(level)) return false;
    const device = window.BCMInputDevice;
    device?.now();
    const { message, choices } = controlsCopy(level, assignedKind);
    // Keep all control prompts next to Panda's face. Never open a second panel on the right.
    showOperatorDialog("ПАНДА", message, choices, "panda.mp4", controlIntroDuration(message));
    operatorDialog.dataset.controlsLevel = level;
    activeControlsLevel = level;
    updateControlsCopy = () => {
      const next = controlsCopy(level, assignedKind);
      if (operatorMessage.textContent === next.message) return;
      const choice = operatorChoices.firstElementChild;
      if (choice && next.choices?.length === 1) {
        // Warp shows the same action under each device label. Keep a mouse click in progress.
        operatorMessage.textContent = next.message;
        choice.textContent = next.choices[0].label;
      } else {
        renderOperatorCopy(next.message, next.choices);
      }
    };
    stopWatchingControls = device?.onChange(updateControlsCopy) || null;
    return true;
  }
  dialogueRoot.querySelectorAll("[data-dialog-close]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.getAttribute("data-dialog-close") === "operator") hideOperatorDialog();
      else hideControlsDialog();
    });
  });
  languageBox.querySelectorAll("[data-language-option]").forEach((button) => {
    button.addEventListener("click", () => setInterfaceLanguage(button.getAttribute("data-language-option")));
  });

  window.BCMDialogue = {
    get language() { return interfaceLanguage; },
    setLanguage: setInterfaceLanguage,
    showOperator: showOperatorDialog,
    transit: showTransitNotice,
    hideOperator: hideOperatorDialog,
    showControls: showControlsDialog,
    hideControls: hideControlsDialog,
    hideControlsFor
  };
  applyLanguage();

  const assets = Array.isArray(config.assets) ? config.assets : [];
  let crewRoster = [];
  let crewRosterPromise = null;
  const crewDrafts = new Map();
  let playerCapacity = 2;
  let fleetCapacityData = { capacity: 2, ships: [] };
  const DEFAULT_CREW_POSTS = ["pilot", "navigator"];
  const CREW_POST_LABELS = {
    pilot: ["Пилот", "Pilot"],
    navigator: ["Штурман", "Navigator"],
    captain: ["Капитан", "Captain"],
    engineer: ["Инженер", "Engineer"],
    weapons: ["Оператор орудий", "Weapons operator"],
    rescue: ["Спасатель", "Rescue specialist"],
    cargo: ["Грузовой оператор", "Cargo operator"],
    mining: ["Оператор добычи", "Mining operator"],
    medical: ["Медик", "Medic"],
    security: ["Охрана", "Security"],
    rig: ["Оператор оборудования", "Rig operator"],
    operations: ["Координатор работ", "Operations foreman"],
    service: ["Обслуживание", "Service"],
    // Owner 09.12.2026 "Да, как в Star Atlas": the duties of the ship's crewSlots in Star Atlas
    // (catalog.json crewPosts, checked in scripts/ship-crew-star-atlas.test.mjs).
    science: ["Учёный", "Science officer"],
    drone: ["Оператор дронов", "Drone operator"],
    admiral: ["Адмирал", "Admiral"],
    commander: ["Коммандер", "Commander"],
    clerical: ["Делопроизводитель", "Clerical officer"],
    chef: ["Повар", "Chef"],
    janitor: ["Уборщик", "Janitor"],
    mixologist: ["Бармен", "Mixologist"],
    hospitality: ["Управляющий гостеприимством", "Hospitality manager"],
    recreation: ["Управляющий досугом", "Recreation manager"],
    retail: ["Управляющий торговлей", "Retail manager"],
    cultural: ["Управляющий культурой", "Cultural manager"]
  };
  // A Star Atlas crew can be 255 seats (Rainbow Phi). The flight menu draws a picker for the first seats only and sums
  // up the rest by duty; every seat still gets its crew member (flightCrewDraft).
  const CREW_SEAT_CARDS = 12;

  const PROFESSION_LABELS = {
    Command: "Командир",
    Flight: "Пилот",
    Operator: "Оператор",
    Engineering: "Инженер",
    Medical: "Медик",
    Science: "Учёный",
    Fitness: "Боец",
    Hospitality: "Обслуживание"
  };

  function professionList(value) {
    const out = [];
    const add = (name) => {
      const raw = String(name || "").trim();
      if (!raw) return;
      const canonical = Object.keys(PROFESSION_LABELS).find(
        (key) => key.toLowerCase() === raw.toLowerCase()
      );
      const label = canonical ? PROFESSION_LABELS[canonical] : raw;
      if (!out.includes(label)) out.push(label);
    };

    if (value && value.aptitudes && typeof value.aptitudes === "object") {
      // The default roster lists {name, xp}, a wallet read in the browser gives {name: level} (DATA_SOURCES.md).
      (Array.isArray(value.aptitudes) ? value.aptitudes.map((row) => row?.name) : Object.keys(value.aptitudes)).forEach(add);
    }
    const aptitudeNames = Object.keys(PROFESSION_LABELS).map((key) => key.toLowerCase());
    if (Array.isArray(value?.traits)) {
      value.traits.forEach((trait) => {
        if (!trait || typeof trait !== "object") return;
        const raw = String(trait.trait || "").trim();
        if (aptitudeNames.includes(raw.toLowerCase())) add(raw);
      });
    }
    return out;
  }

  function crewPersonName(value) {
    const row = value && typeof value === "object" ? value : {};
    const raw = row.raw && typeof row.raw === "object" ? row.raw : {};
    const validName = (candidate) => {
      const original = String(candidate || "").trim();
      if (!original) return "";
      const stripped = original.replace(/^crew(?:[\s_:#-]*(?:(?:#|no\.?|number)?[\s_:#-]*\d+))\s*(?:[-:|–—·]\s*)?/i, "").trim();
      if (stripped) return stripped;
      if (/^crew(?:[\s_:#-]*(?:(?:#|no\.?|number)?[\s_:#-]*\d+))?$/i.test(original)) return "";
      return original;
    };

    const traitSources = [
      row.traits, row.attributes, raw.traits, raw.attributes,
      row.metadata?.attributes, row.content?.metadata?.attributes,
      raw.metadata?.attributes, raw.content?.metadata?.attributes,
      row.metadata?.properties?.attributes, raw.metadata?.properties?.attributes,
      raw.content?.metadata?.properties?.attributes
    ];
    const traits = traitSources.filter(Array.isArray).flat().filter((item) => item && typeof item === "object");
    const normalizeKey = (item) => String(
      item?.trait || item?.trait_type || item?.traitType || item?.key || ""
    ).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const nameTrait = traits.find((item) =>
      ["name", "crewname", "displayname", "personname"].includes(normalizeKey(item))
    );
    const traitName = nameTrait?.value ?? nameTrait?.Value ?? nameTrait?.val ?? "";

    const given = String(
      row.given || row.givenName || row.firstName ||
      raw.given || raw.givenName || raw.firstName || ""
    ).trim();
    const family = String(
      row.family || row.familyName || row.lastName ||
      raw.family || raw.familyName || raw.lastName || ""
    ).trim();
    const ustur = String(row.ustur || raw.ustur || "").trim();
    const person = ustur
      ? [given, ustur].filter(Boolean).join(" ")
      : [given, family].filter(Boolean).join(" ");

    const direct = [
      row.displayName, row.crewName, row.personName,
      raw.displayName, raw.crewName, raw.personName,
      traitName, person, row.name, raw.name
    ].map(validName).find(Boolean);
    return direct || "Без имени";
  }
  function crewPortraitFallback(value) {
    const base = String(config.galiaAssetBase || "").replace(/\/+$/, "");
    if (!base) return "";
    const species = String(value?.species || value?.spec || "Human").trim().toLowerCase();
    const sex = String(value?.sex || "Male").trim().toLowerCase();
    const slug = species.replace(/\s+/g, "-");
    let suffix = sex === "female" ? "female" : sex === "body 1" ? "body1" : sex === "body 2" ? "body2" : "male";
    if (slug === "ustur") suffix = suffix === "body1" ? "body1" : suffix === "body2" ? "body2" : "body1";
    return base + "/portraits/" + slug + "-" + suffix + ".jpg";
  }

  function normalizeCrewRow(row, index) {
    const value = row && typeof row === "object" ? row : {};
    const name = crewPersonName(value, index);
    const species = String(value.species || value.spec || "").trim();
    const traits = Array.isArray(value.traits) ? value.traits : [];
    const image = String(value.image || "").trim() || crewPortraitFallback(value);
    return {
      id: String(value.id || value.mint || name || ("crew-" + index)),
      mint: String(value.mint || ""),
      name,
      species,
      sex: String(value.sex || ""),
      profession: professionList(value),
      rarity: String(value.rarity || ""),
      image,
      seats: String(value.seats || ""),
      ocean: String(value.ocean || ""),
      mission: String(value.mission || ""),
      source: value.source || "default",
      traits,
      characteristics: value.characteristics && typeof value.characteristics === "object" ? value.characteristics : {},
      raw: value.raw && typeof value.raw === "object" ? value.raw : value
    };
  }

  function crewLabel(crew) {
    const professions = Array.isArray(crew.profession) && crew.profession.length
      ? crew.profession.join(", ")
      : "Профессия не указана";
    return [
      crew.name || "Без имени",
      crew.species || "Раса не указана",
      professions
    ].join(" · ");
  }

  function calculateFleetCapacity(scan) {
    const inventory = Array.isArray(scan?.inventory) ? scan.inventory : [];
    const ships = inventory.filter((item) =>
      item && item.kind === "ship" && item.spec !== "мой ордер"
    );
    let capacity = 0;
    const rows = [];

    ships.forEach((ship) => {
      const quantity = Math.max(1, Math.floor(Number(ship.amount || 1)));
      const crew = Math.max(0, Math.floor(Number(ship.crew || 0)));
      if (crew <= 0) return;
      capacity += quantity * crew;
      rows.push({
        mint: String(ship.mint || ""),
        name: String(ship.name || "Корабль"),
        quantity,
        crew,
        capacity: quantity * crew
      });
    });

    // Fallback for the fleet availability summary when the scan has no ship seats.
    if (capacity <= 0) capacity = 2;
    return { capacity, ships: rows };
  }

  function flightCrewPosts() {
    return chosenFlight.crewPosts || DEFAULT_CREW_POSTS;
  }

  function flightCrewDraft() {
    const previous = crewDrafts.get(chosenFlight.id) || [];
    const known = new Set(crewRoster.map((crew) => crew.id));
    const taken = new Set();
    const draft = flightCrewPosts().map((_, index) => {
      const id = previous[index];
      if (id === "") return id;
      if (!known.has(id) || taken.has(id)) return undefined;
      taken.add(id);
      return id;
    });
    const available = [...known].filter((id) => !taken.has(id));
    let next = 0;
    const assigned = draft.map((id) => id === undefined ? available[next++] : id);
    crewDrafts.set(chosenFlight.id, assigned);
    return assigned;
  }

  function crewPostLabel(post) {
    return CREW_POST_LABELS[post][interfaceLanguage === "en" ? 1 : 0];
  }

  function renderCrewSlots() {
    if (!crewSlotContainer) return;

    const draft = flightCrewDraft();
    const empty = interfaceLanguage === "en" ? "Vacant" : "Место свободно";
    const allPosts = flightCrewPosts();
    const restPosts = allPosts.slice(CREW_SEAT_CARDS);
    const restCounts = new Map();
    restPosts.forEach((post) => restCounts.set(post, (restCounts.get(post) || 0) + 1));
    const restLine = restPosts.length
      ? '<p class="bcm-mini-sim-crew-seat-rest" data-crew-seat-rest="' + restPosts.length + '">' +
        escapeHtml((interfaceLanguage === "en" ? "More seats: " : "Ещё мест: ") + restPosts.length + " · " +
          [...restCounts].map(([post, n]) => crewPostLabel(post) + " ×" + n).join(", ")) +
        '</p>'
      : "";
    crewSlotContainer.innerHTML = allPosts.slice(0, CREW_SEAT_CARDS).map((post, index) => {
      const wanted = draft[index];
      const options = ['<option value="">— ' + empty + ' —</option>'].concat(
        crewRoster
          .filter((crew) => !draft.includes(crew.id) || crew.id === wanted)
          .map((crew) => {
            const selected = wanted === crew.id ? " selected" : "";
            return '<option value="' + escapeHtml(crew.id) + '"' + selected + '>' +
              escapeHtml(crewLabel(crew)) +
              '</option>';
          })
      ).join("");
      const crew = crewById(wanted);
      const rarity = String(crew?.rarity || "common").toLowerCase().replace(/[^a-z]/g, "");
      const image = crew?.image
        ? '<img class="bcm-mini-sim-crew-slot-image" src="' + escapeHtml(crew.image) + '" alt="">'
        : '<span class="bcm-mini-sim-crew-slot-image bcm-mini-sim-crew-slot-empty">CREW</span>';
      const meta = crew
        ? escapeHtml((crew.species || "Раса —") + " · " + (Array.isArray(crew.profession) && crew.profession.length ? crew.profession.join(", ") : "Профессия —"))
        : "";
      return '<label class="bcm-mini-sim-crew-slot-card rarity-' + rarity + '" style="--bcm-slot-order:' + Math.min(index, 8) + ';">' +
        image +
        '<span class="bcm-mini-sim-crew-slot-main">' +
          '<strong>' + escapeHtml(crew?.name || empty) + '</strong>' +
          '<span class="bcm-mini-sim-crew-slot-player">P' + (index + 1) + ' · ' + crewPostLabel(post) + '</span>' +
          '<span>' + meta + '</span>' +
          '<select data-crew-slot="' + index + '" data-crew-post="' + post + '">' + options + '</select>' +
        '</span>' +
      '</label>';
    }).join("") + restLine;

    crewSlotContainer.querySelectorAll("[data-crew-slot]").forEach((select, index) => {
      select.addEventListener("change", () => {
        draft[index] = select.value;
        renderCrewSlots();
        const chosen = crewById(draft[index]);
        crewSetStatus(chosen
          ? "P" + (index + 1) + " · " + chosen.name + " · " + (chosen.species || "Раса не указана")
          : "P" + (index + 1) + " · Crew не выбран"
        );
      });
    });
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function crewById(id) {
    return crewRoster.find((crew) => crew.id === id) || null;
  }

  function crewSetStatus(message) {
    if (crewPreflightStatus) crewPreflightStatus.textContent = message;
  }

  function renderCrewPreflight() {
    renderFlightPicker();
    renderCrewSlots();
  }

  async function loadCrewRoster() {
    if (crewRoster.length) return crewRoster;
    if (crewRosterPromise) return crewRosterPromise;
    const url = String(config.crewRosterUrl || "");
    if (!url) {
      crewSetStatus("База Crew не настроена · можно подключить Phantom.");
      return [];
    }

    crewRosterPromise = fetch(url, { credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error("Не удалось загрузить базу Crew");
        return response.json();
      })
      .then((rows) => {
        crewRoster = Array.isArray(rows) ? rows.map(normalizeCrewRow) : [];
        renderCrewPreflight();
        crewSetStatus(
          "Локальная база Crew: " +
          crewRoster.length +
          " · можно играть без кошелька."
        );
        return crewRoster;
      })
      .catch((error) => {
        crewRoster = [];
        crewSetStatus(error?.message || "Ошибка загрузки Crew");
        return crewRoster;
      });

    return crewRosterPromise;
  }

  function openCrewPreflight() {
    if (!crewPreflight) {
      beginFlight();
      return;
    }

    startButton.classList.add("hidden");
    crewPreflight.hidden = false;
    crewSetStatus("Загрузка Crew из встроенной базы…");
    if (crewStartButton) crewStartButton.disabled = true;
    loadCrewRoster().then(() => {
      if (crewStartButton) crewStartButton.disabled = false;
      if (!crewRoster.length) {
        crewSetStatus("Crew база не загрузилась · можно подключить Phantom.");
      }
    });
  }

  /** What the wallet holds, apart from what the game holds: two lists, two labels, never one sum (IDEA-160, D3). */
  function renderWalletStock(scan) {
    const box = crewPreflight?.querySelector("[data-crew-stock]");
    if (!box) return;
    const rows = scan && window.BCMCrewWallet?.stockOf ? window.BCMCrewWallet.stockOf(scan.inventory) : null;
    box.hidden = !rows;
    if (!rows) return;
    const en = interfaceLanguage === "en";
    const hold = window.BCMShipDamage?.cargo?.().toolkits;
    box.innerHTML = '<p data-stock="wallet"><strong>' + (en ? "Wallet · Star Atlas tokens" : "Кошелёк · токены Star Atlas") + '</strong>' +
      rows.map((row) => '<span data-stock-item="' + row.id + '">' + escapeHtml(row.name[en ? 1 : 0]) + ' <b>' + row.amount.toLocaleString(en ? "en-US" : "ru-RU") + '</b></span>').join("") +
      '<em>' + (en ? "Read only. The game never spends them; Toolkits only add to its own repair count." : "Только чтение. Игра их не тратит; Toolkit лишь прибавляются к её счёту ремонта.") + '</em></p>' +
      '<p data-stock="game"><strong>' + (en ? "Game · the ship's own stock" : "Игра · запасы корабля") + '</strong>' +
      (Number.isFinite(hold) ? '<span data-stock-item="hold">' + (en ? "Toolkits in the hold" : "Toolkits в трюме") + ' <b>' + hold + '</b></span>' : "") +
      '<em>' + (en ? "Food, water, ammo and warp charge in flight belong to the game, not to the wallet." : "Еда, вода, боезапас и заряд Warp в рейсе игровые, к кошельку не относятся.") + '</em></p>';
  }

  function applyWalletScan(scan) {
    renderWalletStock(scan);
    const found = Array.isArray(scan?.crew) ? scan.crew : [];
    fleetCapacityData = calculateFleetCapacity(scan);
    playerCapacity = fleetCapacityData.capacity;

    if (crewDiag && window.BCMCrewWallet?.formatDiagnostic) {
      const base = window.BCMCrewWallet.formatDiagnostic(scan);
      const fleetLines = fleetCapacityData.ships.length
        ? fleetCapacityData.ships.map((ship) =>
          ship.name + " · ×" + ship.quantity + " · crew " + ship.crew
        )
        : ["Opal Jetjet · 2 места по умолчанию"];
      crewDiag.textContent =
        base +
        "\nFleet capacity: " + playerCapacity + " players" +
        "\n" + fleetLines.join("\n");
    }
    window.BCMiniCrewWallet = {
      provider: scan?.provider ? "Phantom" : "address",
      publicKey: scan?.owner || "",
      crewCount: found.length,
      demo: false
    };
    if (!found.length) {
      window.BCMiniCrewWallet = {
        provider: scan?.provider ? "Phantom" : "address",
        publicKey: "",
        scanned: scan?.owner || "",
        crewCount: 0,
        demo: true
      };
      crewSetStatus("На этом кошельке нет Crew. Играет экипаж по умолчанию.");
      return;
    }
    crewRoster = found.map(normalizeCrewRow);
    crewDrafts.clear();
    renderCrewPreflight();
    const fleetText = fleetCapacityData.ships.length
      ? fleetCapacityData.ships.map((ship) => ship.name + " ×" + ship.quantity + " / " + ship.crew + " мест").join(" · ")
      : "Opal Jetjet · 2 места";
    crewSetStatus(
      "Кошелёк " + String(scan.owner || "").slice(0, 6) + "… · Crew " + found.length +
      " · игроков по флоту " + playerCapacity + " · " + fleetText
    );
  }

  async function scanCrewAddress() {
    const owner = String(crewAddressInput?.value || "").trim();
    if (!window.BCMCrewWallet?.scanWallet) {
      crewSetStatus("Wallet-модуль не загружен.");
      return;
    }
    if (crewScanButton) crewScanButton.disabled = true;
    crewSetStatus("Разбудим Render… первый запуск может занять 1–3 минуты.");
    try {
      const scan = await window.BCMCrewWallet.scanWallet(owner);
      applyWalletScan(scan);
    } catch (error) {
      if (crewDiag) crewDiag.textContent = "";
      crewSetStatus("Render просыпается. Повторите через 1–3 минуты.");
    } finally {
      if (crewScanButton) crewScanButton.disabled = false;
    }
  }

  function mouseSteers(locked, leftHeld, overGame, fallback = false) {
    return !!locked || (!!overGame && (!!leftHeld || !!fallback));
  }

  // BUG-011: the ship chosen in the Galia fleet is the ship the player flies.
  function shipKey(name) {
    return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }
  // First fleet ship (list order is the priority) that has a model in the catalogue.
  // A ship with quantity 0 is owned but not taken into the fleet.
  function pickFleetFlight(ships, flightShips) {
    const list = Array.isArray(ships) ? ships : [];
    for (const ship of list) {
      if (!ship || (ship.quantity != null && !(Number(ship.quantity) > 0))) continue;
      const key = shipKey(ship.name);
      if (!key) continue;
      const hit = (flightShips || []).find((spec) => shipKey(spec.name) === key || shipKey(spec.id) === key);
      if (hit) return hit;
    }
    return null;
  }
  function applyFleetShip(ships) {
    let hit = null;
    try {
      hit = pickFleetFlight(ships, FLIGHT_SHIPS);
    } catch (e) {
      return false; // the catalogue is not built yet; the boot pick below reads GALIA_FLEET
    }
    if (!hit || hit === chosenFlight) return !!hit;
    chosenFlight = hit;
    if (window.BCMMiniCrewSelection) publishCrewSelection(window.BCMMiniCrewSelection.players || []);
    renderCrewPreflight();
    crewSetStatus("Корабль флота: " + chosenFlight.name);
    if (running) {
      try { mountFlightHull(chosenFlight); } catch (e) { console.warn("Fleet ship could not be mounted", chosenFlight.id, e); }
    }
    return true;
  }
  function handleFleetConfig(event) {
    const detail = event && event.detail && typeof event.detail === "object" ? event.detail : window.GALIA_FLEET;
    if (detail && Array.isArray(detail.ships)) applyFleetShip(detail.ships);
  }

  function handleGaliaPlayRequest(event) {
    const detail = event?.detail && typeof event.detail === "object" ? event.detail : null;
    if (!detail) return;

    const incomingCrew = Array.isArray(detail.crew) ? detail.crew.map(normalizeCrewRow) : [];
    if (incomingCrew.length) {
      crewRoster = incomingCrew;
      crewDrafts.clear();
    }

    // Galia read the wallet itself: its Toolkits reach the hold the same way as after a scan here. An older Galia sends
    // no inventory; then another wallet's count must not stay.
    if (detail.source === "wallet" && detail.owner && window.BCMShipDamage?.setWalletToolkits) {
      const ship = window.BCMShipDamage;
      if (Array.isArray(detail.inventory)) ship.setWalletToolkits(ship.toolkitsFromInventory(detail.inventory), detail.owner);
      else if (!ship.isWallet(detail.owner)) ship.setWalletToolkits(0, detail.owner);
    }

    const requestedCapacity = Math.max(2, Math.floor(Number(detail.maxPlayers || 2)));
    playerCapacity = requestedCapacity;

    fleetCapacityData = {
      capacity: requestedCapacity,
      ships: Array.isArray(detail.ships)
        ? detail.ships.map((ship) => ({
            mint: String(ship.mint || ""),
            name: String(ship.name || "Корабль"),
            quantity: Math.max(1, Math.floor(Number(ship.quantity || 1))),
            crew: Math.max(0, Math.floor(Number(ship.crew || 0))),
            capacity: Math.max(0, Math.floor(Number(ship.quantity || 1))) * Math.max(0, Math.floor(Number(ship.crew || 0)))
          }))
        : []
    };

    window.BCMiniCrewWallet = {
      provider: detail.source === "wallet" ? "galia" : "default",
      publicKey: String(detail.owner || ""),
      crewCount: crewRoster.length,
      demo: detail.source !== "wallet"
    };

    // The fleet built in Galia Desk is the player's choice; the launch itself
    // lists the whole wallet.
    applyFleetShip(window.GALIA_FLEET && Array.isArray(window.GALIA_FLEET.ships) && window.GALIA_FLEET.ships.length
      ? window.GALIA_FLEET.ships
      : detail.ships);

    renderCrewPreflight();
    crewSetStatus(
      (detail.source === "wallet" ? "Galia · " : "Играть · ") +
      "Crew " + crewRoster.length +
      " · игроков по флоту " + playerCapacity
    );

    // Galia is the launcher: the separate preflight is no longer required here.
    if (crewRoster.length >= Math.min(2, flightCrewPosts().length)) {
      if (crewPreflight) crewPreflight.hidden = true;
      startButton.classList.add("hidden");
      beginFlight();
    } else {
      if (crewPreflight) crewPreflight.hidden = false;
    }
  }

  async function connectCrewWallet() {
    if (!crewConnectButton) return;
    if (!window.BCMCrewWallet?.connectAndScan) {
      crewSetStatus("Wallet-модуль не загружен.");
      return;
    }

    crewConnectButton.disabled = true;
    crewSetStatus("Открываю Phantom…");

    try {
      const result = await window.BCMCrewWallet.connectAndScan();
      if (crewAddressInput && result.owner) crewAddressInput.value = result.owner;
      applyWalletScan({ ...result, provider: result.provider });
    } catch (error) {
      crewSetStatus(error?.message || "Phantom не подключился.");
    } finally {
      crewConnectButton.disabled = false;
    }
  }

  function publishCrewSelection(players) {
    const posts = flightCrewPosts();
    window.BCMMiniCrewSelection = {
      source: window.BCMiniCrewWallet?.publicKey ? "wallet" : "default",
      wallet: window.BCMiniCrewWallet?.publicKey || "",
      players: players.flatMap((crew, index) => crew && index < posts.length
        ? [{ ...crew, shipSeat: index, shipDuty: posts[index] }]
        : []),
      maxPlayers: posts.length,
      fleet: fleetCapacityData,
      shipId: chosenFlight.id,
      shipFile: chosenFlight.file,
      shipParkedFile: chosenFlight.parkedFile || chosenFlight.file,
      shipName: chosenFlight.name,
      shipLength: chosenFlight.length,
      shipCategory: chosenFlight.category,
      shipCrewPosts: posts.slice()
    };
    window.dispatchEvent(new CustomEvent("bcm:minicrew-selection-changed", {
      detail: window.BCMMiniCrewSelection
    }));
  }

  // Left button with the cursor captured: the pilot's shot (not over the hold's window).
  document.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || !document.pointerLockElement || !root.contains(document.pointerLockElement)) return;
    if (event.target && event.target.closest && event.target.closest("#bcm-hull-dive")) return;
    if (typeof window.BCMiniSimPilotTrigger === "function") window.BCMiniSimPilotTrigger();
  });
  document.addEventListener("mousedown", (event) => {
    if (event.button !== 1 || !root.contains(event.target)) return;
    event.preventDefault();
    disarmPointerFallback();
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }, true);
  document.addEventListener("auxclick", (event) => {
    if (event.button !== 1 || !root.contains(event.target)) return;
    event.preventDefault();
    disarmPointerFallback();
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }, true);

  function beginFlight() {
    if (!renderer) return;
    const picked = flightCrewDraft().map(crewById);
    const required = Math.min(2, flightCrewPosts().length);
    if (!picked[0] || picked.filter(Boolean).length < required) {
      const english = interfaceLanguage === "en";
      crewSetStatus(required === 1
        ? (english ? "Assign a pilot." : "Назначь пилота.")
        : (english ? "Assign a pilot and one crewmate." : "Назначь пилота и ещё одного члена экипажа."));
      if (crewPreflight) crewPreflight.hidden = false;
      return;
    }

    publishCrewSelection(picked);
    if (crewPreflight) crewPreflight.hidden = true;
    running = true;
    mountFlightHull(chosenFlight);
    musicAllowed = true;
    startMusic();

    if (window.matchMedia && window.matchMedia("(pointer: coarse) and (orientation: landscape)").matches && !isIOSDevice()) {
      enableTilt();
    }

    enterMobileFullscreen();

    const centerSim = () => {
      const rect = root.getBoundingClientRect();
      const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
      const targetTop = window.scrollY + rect.top - Math.max(0, (viewportH - rect.height) * 0.5);
      window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    };
    if ("requestAnimationFrame" in window) {
      requestAnimationFrame(() => {
        centerSim();
        setTimeout(centerSim, 120);
      });
    } else {
      setTimeout(centerSim, 0);
    }

    let levelMediaArmed = false;
    const armLevelMedia = () => {
      if (levelMediaArmed) return;
      levelMediaArmed = true;

      // First issue the nearest Room 1 wall requests. Critical wall textures
      // use the highest queue/fetch priority; this never pauses flight or controls.
      startBackgroundTextureLoading();

      // Next request the live right-wall video, after local wall textures have
      // already been queued and dispatched.
      const room1RightWall = liveInterior.find((item) => item.mesh && item.mesh.name === "room1-right-wall-live");
      if (room1RightWall) {
        try {
          room1RightWall.el.preload = "auto";
          room1RightWall.el.fetchPriority = "high";
        } catch (e) {}
        warmInteriorVideo(room1RightWall);
      }

      // Queue the actual portal transition after the right-wall video request.
      // If the player reaches it earlier, the transition code still loads it on demand.
      window.setTimeout(() => primePortalVideo("FORWARD", "high"), 250);

      // Only after critical startup requests, warm the rear cap / Room 2 video
      // and the portal-return clip. Decorative and exterior PNGs stay low priority.
      window.setTimeout(() => {
        const capdoor = liveInterior.find((item) => item.mesh && item.mesh.name === "room1-rear-capdoor");
        const room2Corridor = liveInterior.find((item) => item.mesh && item.mesh.name === "room2-right-wall-live-bottom-right");
        if (capdoor) warmInteriorVideo(capdoor);
        if (room2Corridor) {
          try {
            room2Corridor.el.preload = "auto";
            room2Corridor.el.fetchPriority = "auto";
          } catch (e) {}
          warmInteriorVideo(room2Corridor);
        }
        const portalBackUrl = assetUrl("portal1.mp4");
        if (portalBackUrl && !completedPortalRoutes.has("BACK") && !transitionVideo.getAttribute("src")) {
          const prime = document.createElement("video");
          prime.muted = true;
          prime.preload = "auto";
          prime.playsInline = true;
          try { prime.fetchPriority = "low"; } catch (e) {}
          prime.src = portalBackUrl;
          prime.load();
        }
        if (liveWall.el && liveWall.ready) {
          const wallPlay = liveWall.el.play();
          if (wallPlay && wallPlay.catch) wallPlay.catch(() => {});
        }
      }, 650);
    };
    armLevelMedia();

    updateLiveWall();
    root.classList.add("game-active");
    startButton.classList.add("hidden");
    languageBox.hidden = true;
    canvas.focus();
    if (!worldMission.introShown) worldMission.introShown = true;
    window.BCMDialogue?.showControls("flight");

    // Start stays Room 1 at (0, 0, 2). Do not teleport into the asteroid:
    // the first location test needs the site objects that live here.

    requestPointerFlight(true);

    setStatus(
      "FLIGHT ACTIVE · CREW " +
      // A Star Atlas crew can outnumber the roster (Rainbow Phi: 255 seats): empty seats stay empty, the line stays short.
      picked.filter(Boolean).slice(0, 4).map((crew) => crew.name).join(" / ") +
      (picked.filter(Boolean).length > 4 ? " +" + (picked.filter(Boolean).length - 4) : "")
    );
  }

  const byName = Object.create(null);
  const byBasename = Object.create(null);
  function normalizedAssetName(name) {
    return String(name || "").replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  }
  assets.forEach((a) => {
    if (!a || !a.name || !a.url) return;
    const key = normalizedAssetName(a.name);
    byName[key] = a.url;
    const base = key.split("/").pop();
    if (!Object.hasOwn(byBasename, base)) byBasename[base] = key;
    else if (byBasename[base] !== key) byBasename[base] = null;
  });

  function assetUrl(name) {
    const wanted = normalizedAssetName(name);
    if (byName[wanted]) return byName[wanted];
    // Explicit paths are authoritative. A missing hull must not become a
    // similarly named hull in a different family; let the caller fall back.
    if (wanted.includes("/")) return "";
    const key = byBasename[wanted];
    return key ? byName[key] : "";
  }
  function parseLabyrinthSeed(value) {
    const textValue = String(value ?? "").trim();
    if (!textValue) return 0;
    if (/^0x[0-9a-f]+$/i.test(textValue)) return parseInt(textValue, 16) >>> 0;
    if (/^\d+$/.test(textValue)) return Number(textValue) >>> 0;

    let hash = 2166136261 >>> 0;
    for (let i = 0; i < textValue.length; i++) {
      hash ^= textValue.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  const LOCAL_RETURN_STORAGE_KEY = "bcm-minisim-local-return-v1";
  function readPendingLocalReturn() {
    try {
      const value = JSON.parse(sessionStorage.getItem(LOCAL_RETURN_STORAGE_KEY) || "null");
      return value && value.version === 1 ? value : null;
    } catch (error) {
      return null;
    }
  }
  const pendingLocalReturn = readPendingLocalReturn();

  function makeLabyrinthSeed() {
    // A return token represents the active local session and outranks any
    // static URL/config seed. URL seed is only for a fresh standalone run.
    const fromReturn = parseLabyrinthSeed(pendingLocalReturn?.sessionSeed ?? pendingLocalReturn?.mission?.sessionSeed);
    if (fromReturn) return fromReturn;

    const query = new URLSearchParams(window.location.search || "");
    const fromUrl = parseLabyrinthSeed(query.get("seed"));
    if (fromUrl) return fromUrl;

    const fromConfig = parseLabyrinthSeed(config.labyrinthSeed);
    if (fromConfig) return fromConfig;
    // Opt-in peers use the same layout unless the caller supplies a world seed.
    if (query.get("bcm_net")) return 1;

    const a = new Uint32Array(2);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(a);
      return (a[0] ^ a[1]) >>> 0;
    }
    return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  const labyrinthSeed = makeLabyrinthSeed();

  // Mission state is local to this game session. Screen video counts only after
  // actual playback; three distinct Hydrogen shard IDs unlock Medusa and the return trip.
  const previousMission = window.BCMWorldMission || pendingLocalReturn?.mission || null;
  const worldMission = previousMission && previousMission.sessionSeed === labyrinthSeed
    ? previousMission
    : {
        sessionSeed: labyrinthSeed,
        requiredScreens: {},
        screenVisited: {},
        hydrogenUnlocked: false,
        hydrogenCollected: false,
        hydrogenCount: 0,
        hydrogenRequired: 3,
        hydrogenCollectedIds: {},
        medusaUnlocked: false,
        introShown: false,
        asteroidSeed: null,
        screenDiscoveryAnnounced: false,
        towerSeed: null,
        cityEntered: false,
        cityReturnedToTower: false
      };
  worldMission.requiredScreens = worldMission.requiredScreens || {};
  worldMission.screenVisited = worldMission.screenVisited || {};
  worldMission.hydrogenCollectedIds = worldMission.hydrogenCollectedIds || {};
  worldMission.hydrogenRequired = 3;
  worldMission.hydrogenCount = Math.max(0, Math.min(3, Number(worldMission.hydrogenCount) || 0));
  worldMission.hydrogenCollected = worldMission.hydrogenCount >= 3;
  worldMission.medusaUnlocked = !!worldMission.medusaUnlocked && worldMission.hydrogenCollected;
  worldMission.introShown = !!worldMission.introShown;
  window.BCMWorldMission = worldMission;

  function deriveLocalLocationSeed(baseSeed, label) {
    let hash = 2166136261 >>> 0;
    const input = String(baseSeed >>> 0) + "|" + String(label || "");
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  const restoredLocalSession = pendingLocalReturn?.session &&
    Number(pendingLocalReturn.session.sessionSeed) === labyrinthSeed
      ? pendingLocalReturn.session
      : {};
  const locationSeeds = Object.assign({
    spaceLabyrinth: labyrinthSeed,
    warp: deriveLocalLocationSeed(labyrinthSeed, "warp"),
    asteroid: deriveLocalLocationSeed(labyrinthSeed, "asteroid"),
    ring: deriveLocalLocationSeed(labyrinthSeed, "ring"),
    tower: Number(worldMission.towerSeed) >>> 0 || deriveLocalLocationSeed(labyrinthSeed, "tower"),
    firstPlanet: deriveLocalLocationSeed(labyrinthSeed, "first-planet"),
    shoalRace: deriveLocalLocationSeed(labyrinthSeed, "first-planet|shoal-race")
  }, restoredLocalSession.locationSeeds || {});
  window.BCMMiniSimSession = {
    version: 1,
    localOnly: true,
    sessionId: restoredLocalSession.sessionId || ("local-" + labyrinthSeed.toString(16).padStart(8, "0")),
    sessionSeed: labyrinthSeed,
    mode: restoredLocalSession.mode || worldMission.towerMode || "single",
    currentLocation: "space-labyrinth",
    orbisColony: restoredLocalSession.orbisColony || null,
    sectorSalvage: restoredLocalSession.sectorSalvage && typeof restoredLocalSession.sectorSalvage==="object" && !Array.isArray(restoredLocalSession.sectorSalvage) ? restoredLocalSession.sectorSalvage : {},
    locationSeeds
  };

  function registerMissionScreen(screenId, required = true) {
    const id = String(screenId || "").trim();
    if (!id) return;
    worldMission.requiredScreens[id] = !!required;
    if (!(id in worldMission.screenVisited)) worldMission.screenVisited[id] = false;
  }

  function updateHydrogenMissionLabel() {
    const label = root.querySelector(".bcm-mini-sim-mission");
    if (!label) return;
    if (worldMission.medusaUnlocked) {
      label.textContent = interfaceLanguage === "en"
        ? "RETURN TO ONI CSS · X -40 / Y 30"
        : "ВОЗВРАЩЕНИЕ В ONI CSS · X -40 / Y 30";
    } else if (worldMission.hydrogenUnlocked) {
      const remaining = Math.max(0, 3 - worldMission.hydrogenCount);
      label.textContent = interfaceLanguage === "en"
        ? "HYDROGEN " + worldMission.hydrogenCount + "/3 · " + remaining + " LEFT"
        : "HYDROGEN " + worldMission.hydrogenCount + "/3 · ОСТАЛОСЬ ЕЩЁ " + remaining;
    } else {
      const required = Object.keys(worldMission.requiredScreens).filter((id) => worldMission.requiredScreens[id]);
      const visited = required.filter((id) => worldMission.screenVisited[id]).length;
      label.textContent = interfaceLanguage === "en"
        ? "SCREENS ONLINE: " + visited + "/" + required.length + " · ACTIVATE ALL"
        : "ЭКРАНЫ АКТИВНЫ: " + visited + "/" + required.length + " · АКТИВИРУЙ ВСЕ";
    }
  }

  function evaluateMissionScreens() {
    const required = Object.keys(worldMission.requiredScreens).filter((id) => worldMission.requiredScreens[id]);
    worldMission.screenProgress = {
      visited: required.filter((id) => worldMission.screenVisited[id]).length,
      total: required.length
    };
    updateHydrogenMissionLabel();
    if (!required.length || worldMission.hydrogenUnlocked ||
        !required.every((id) => worldMission.screenVisited[id])) return;
    worldMission.hydrogenUnlocked = true;
    worldMission.screenDiscoveryAnnounced = true;
    window.dispatchEvent(new CustomEvent("bcm:mission:hydrogen-unlocked", {
      detail: { sessionSeed: labyrinthSeed, screenIds: required.slice() }
    }));
    updateHydrogenMissionLabel();
    showOperatorDialog("ПАНДА", interfaceLanguage === "en"
      ? "All music screens have played. V — Warp map. The button below opens it. In any asteroid, collect three glowing Hydrogen crystals, then return to where you landed. I'll count how many remain."
      : "Все музыкальные экраны включились. V — карта Warp. Кнопка ниже открывает её. В любом астероиде собери три светящихся кристалла Hydrogen и вернись к месту высадки. Я буду считать, сколько ещё осталось.",
      [warpControlChoice(phonePrimaryControls() ? "WARP" : "V")], "panda.mp4");
  }

  function markMissionScreenActive(screenId) {
    const id = String(screenId || "").trim();
    if (!id || !worldMission.requiredScreens[id] || worldMission.screenVisited[id]) return;
    worldMission.screenVisited[id] = true;
    evaluateMissionScreens();
  }

  function recordHydrogenShard(detail) {
    if (!worldMission.hydrogenUnlocked || worldMission.medusaUnlocked) return;
    const cell = detail && detail.cell && typeof detail.cell === "object" ? detail.cell : {};
    const seed = detail && detail.asteroidSeed != null ? String(detail.asteroidSeed) : "unknown";
    const fallbackId = seed + ":" + [cell.x ?? "?", cell.y ?? "?", cell.z ?? "?"].join(",");
    const id = String(detail && detail.crystalId || fallbackId);
    if (!id || worldMission.hydrogenCollectedIds[id]) return;
    worldMission.hydrogenCollectedIds[id] = true;
    worldMission.hydrogenCount = Math.min(3, worldMission.hydrogenCount + 1);
    worldMission.hydrogenCollected = worldMission.hydrogenCount >= 3;
    updateHydrogenMissionLabel();
    if (worldMission.hydrogenCount < 3) {
      const remaining = 3 - worldMission.hydrogenCount;
      const noun = interfaceLanguage === "en" ? (remaining === 1 ? "shard" : "shards") :
        (remaining === 1 ? "кристалл" : remaining < 5 ? "кристалла" : "кристаллов");
      showOperatorDialog("ПАНДА", interfaceLanguage === "en"
        ? "Hydrogen collected. " + remaining + " more " + noun + " remaining."
        : "Hydrogen получен. Осталось ещё " + remaining + " " + noun + ".",
        null, "panda.mp4");
      return;
    }
    worldMission.medusaUnlocked = true;
    worldMission.hydrogenCollected = true;
    updateHydrogenMissionLabel();
    window.dispatchEvent(new CustomEvent("bcm:mission:medusa-unlocked", {
      detail: { sessionSeed: labyrinthSeed, hydrogenCount: worldMission.hydrogenCount }
    }));
    showOperatorDialog("МЕДУЗА", interfaceLanguage === "en"
      ? "An alien dimension has been detected at the far end of the Ring, but its anomalies are too strong. Return through Warp to ONICSS at X -40, Y 30. We will be waiting at the ONI home."
      : "На другом конце Кольца обнаружено другое измерение, но оно слишком аномальное. Возвращайся через Warp к ONICSS: координаты X -40, Y 30. Ждём в доме ONI.",
      null, "medusa.mp4");
  }

  window.BCMWorldMissionAPI = {
    getState: () => worldMission,
    registerScreen: registerMissionScreen,
    markScreenActive: markMissionScreenActive,
    addHydrogenShard: recordHydrogenShard
  };
  window.addEventListener("bcm:mission:hydrogen-shard-collected", (event) => {
    recordHydrogenShard(event.detail || {});
  });
  window.addEventListener("bcm:mission:hydrogen-collected", (event) => {
    const detail = event.detail || {};
    recordHydrogenShard({
      ...detail,
      crystalId: detail.crystalId || ("legacy-ring:" + String(detail.asteroidSeed || labyrinthSeed)),
      type: "ring"
    });
  });

  function seedRandom(salt = 0) {
    let state = (labyrinthSeed ^ Number(salt || 0) ^ 0x9e3779b9) >>> 0;
    return function () {
      let t = state += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededVariant(names, salt, fallback) {
    const pool = Array.isArray(names) ? names.filter(Boolean) : [];
    if (!pool.length) return fallback || "";
    return pool[Math.floor(seedRandom(salt)() * pool.length)] || fallback || "";
  }

  function getVideoCheckEntries() {
    const seen = Object.create(null);
    const entries = [];
    const add = (label, url) => {
      if (!url || seen[url]) return;
      seen[url] = true;
      entries.push({ label, url });
    };
    add("Room 1 · capdoor.mp4", config.capdoorVideo);
    add("Room 1 · Wall.mp4", config.room1WallVideo);
    add("Room 2 · doorwallbotright.mp4", config.room2RightVideo);
    const zones = Array.isArray(config.spaceVideoZones) ? config.spaceVideoZones : [];
    zones.forEach((zone, index) => add("Space video " + (index + 1), zone && zone.url));
    add("Portal · portal1.mp4", assetUrl("portal1.mp4"));
    add("Portal · portal2.mp4", assetUrl("portal2.mp4"));
    add("Portal · portal3.mp4", assetUrl("portal3.mp4"));
    return entries;
  }

  let videoCheckToken = 0;

  function checkAllVideoSources() {
    const entries = getVideoCheckEntries();
    if (!entries.length) {
      if (videoCheckStatus) videoCheckStatus.textContent = "Видео: источники не найдены.";
      return;
    }
    const token = ++videoCheckToken;
    let ok = 0;
    let failed = 0;
    let index = 0;
    const render = (label) => {
      if (videoCheckStatus) videoCheckStatus.textContent = "Видео: " + index + "/" + entries.length + " · " + label;
    };
    const next = () => {
      if (token !== videoCheckToken) return;
      if (index >= entries.length) {
        if (videoCheckStatus) videoCheckStatus.textContent = "Видео: " + ok + "/" + entries.length + " работают" + (failed ? " · ошибок " + failed : " · без ошибок");
        return;
      }
      const entry = entries[index];
      render("проверка " + (index + 1) + " — " + entry.label);
      const video = document.createElement("video");
      let done = false;
      let timer = null;
      const finish = (success) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        video.pause();
        video.removeAttribute("src");
        video.load();
        if (success) ok++; else failed++;
        index++;
        setTimeout(next, 80);
      };
      timer = setTimeout(() => finish(false), 12000);
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.addEventListener("loadedmetadata", () => finish(!!video.videoWidth && !!video.videoHeight), { once: true });
      video.addEventListener("error", () => finish(false), { once: true });
      video.src = entry.url;
      video.load();
    };
    next();
  }


  const settings = {
    open: false,
    volume: 0.42,
    invertPitch: true,
    invertYaw: false,
    safeMode: safeModeEnabled
  };
  // The inversion boxes outlive a reload (a weak phone reloads the page when it leaves Orbis).
  const INVERT_KEYS = { invertPitch: "bcm-mini-sim-invert-pitch", invertYaw: "bcm-mini-sim-invert-yaw" };
  for (const name in INVERT_KEYS) {
    try { const saved = localStorage.getItem(INVERT_KEYS[name]); if (saved !== null) settings[name] = saved === "1"; } catch (e) {}
  }
  function bindInvertBox(name, box) {
    if (!box) return;
    box.checked = settings[name];
    box.addEventListener("change", () => {
      settings[name] = box.checked;
      try { localStorage.setItem(INVERT_KEYS[name], box.checked ? "1" : "0"); } catch (e) {}
    });
  }
  let tapePlaybackNear = 0;
  let tapePlaybackFocused = false;
  let cinemaMusicGain = 1;
  function syncMiniSimMusic() {
    const silentFor = (audio) => window.BCMGameAudio?.isMuted?.(audio) || cinema.mute || tapePlaybackFocused, silent = silentFor(null);
    if (musicAudio) {
      musicAudio.volume = settings.volume * cinemaMusicGain * (1 - 0.985 * tapePlaybackNear);
      musicAudio.muted = silentFor(musicAudio);
    }
    gameOstTracks.forEach((audio) => {
      if (audio && audio !== musicAudio) audio.muted = silentFor(audio);
    });
    cinema.zones.forEach((zone) => {
      if (zone.el) zone.el.muted = silent || !!zone.towerGate;
    });
  }
  window.addEventListener("bcm:tape-near", (event) => {
    tapePlaybackNear = Math.max(0, Math.min(1, Number(event.detail) || 0));
    syncMiniSimMusic();
  });
  window.addEventListener("bcm:tape-focus", (event) => {
    tapePlaybackFocused = Boolean(event.detail);
    syncMiniSimMusic();
  });

  const keys = Object.create(null);
  const touch = Object.create(null);
  const stats = { total: 0, loaded: 0, failed: 0, last: "" };
  const backgroundTextureQueue = {
    jobs: [],
    active: 0,
    running: false,
    seen: Object.create(null),
    sequence: 0
  };

  function textureRequestPriority(name) {
    const base = String(name || "").split(/[\\/]/).pop().toLowerCase();
    if (/^wall[1-5]\.png$/.test(base)) return 1;
    if (/^roof[0-9]*\.png$/.test(base)) return 2;
    if (/^(door[0-9]*|portal[0-9]*)\.png$/.test(base)) return 4;
    if (/^roofa[0-9]*\.png$/.test(base)) return 4;
    if (/^back.*\.png$/.test(base)) return 9;
    return 3;
  }

  function queueLowPriorityImage(url, onload, onerror, priority) {
    if (!url) return;
    const existing = backgroundTextureQueue.seen[url];
    if (existing) {
      existing.listeners.push({ onload, onerror });
      if (existing.done) deliverTextureRecord(existing);
      return;
    }
    const record = {
      listeners: [{ onload, onerror }],
      done: false,
      ok: false,
      image: null
    };
    backgroundTextureQueue.seen[url] = record;
    const job = {
      url,
      record,
      priority: Number.isFinite(Number(priority)) ? Number(priority) : 5,
      sequence: backgroundTextureQueue.sequence++
    };
    let index = backgroundTextureQueue.jobs.findIndex((row) =>
      row.priority > job.priority ||
      (row.priority === job.priority && row.sequence > job.sequence)
    );
    if (index < 0) index = backgroundTextureQueue.jobs.length;
    backgroundTextureQueue.jobs.splice(index, 0, job);
    if (backgroundTextureQueue.running) pumpBackgroundTextures();
  }

  function deliverTextureRecord(record) {
    const pending = record.listeners.splice(0);
    pending.forEach((listener) => {
      try {
        if (record.ok && listener.onload) listener.onload(record.image);
        else if (listener.onerror) listener.onerror();
      } catch (e) {}
    });
  }

  function pumpBackgroundTextures() {
    if (!backgroundTextureQueue.running) return;
    while (backgroundTextureQueue.active < 2 && backgroundTextureQueue.jobs.length) {
      const job = backgroundTextureQueue.jobs.shift();
      const record = job.record;
      backgroundTextureQueue.active++;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      try { img.fetchPriority = job.priority <= 1 ? "high" : (job.priority <= 4 ? "auto" : "low"); } catch (e) {}
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        backgroundTextureQueue.active--;
        if (miniSimReleased) return;
        record.done = true;
        record.ok = ok;
        record.image = ok ? img : null;
        deliverTextureRecord(record);
        setTimeout(pumpBackgroundTextures, 25);
      };
      const timer = setTimeout(() => finish(false), 20000);
      img.onload = () => finish(true);
      img.onerror = () => finish(false);
      img.src = job.url;
    }
  }

  function startBackgroundTextureLoading() {
    if (backgroundTextureQueue.running) {
      pumpBackgroundTextures();
      return;
    }
    backgroundTextureQueue.running = true;
    pumpBackgroundTextures();
  }

  // Speed matrix: mode 2 keeps the previous 0.9.0 flight values.
  // Mode 1 is the new default: slightly slower forward/back flight.
  // Gentle opening flight: each selectable mode keeps its relative step but
  // uses a lower thrust/top-speed pair so the ship is controllable from spawn.
  const speedMatrix = {
    1: { thrust: 8.5, maxSpeed: 18 },
    2: { thrust: 13.5, maxSpeed: 31 },
    3: { thrust: 18, maxSpeed: 45 }
  };
  let speedMode = 1;

  const ship = {
    position: null,
    velocity: null,
    angularVelocity: null,
    quaternion: null,
    visual: null,
    thrust: speedMatrix[speedMode].thrust,
    strafeThrust: 12,
    verticalThrust: 12,
    linearDrag: 0.1,
    angularDrag: 0.55,
    maxSpeed: speedMatrix[speedMode].maxSpeed
  };
  const door = {
    state: "CLOSED",
    progress: 0,
    speed: 1.7,
    mesh: null,
    left: null,
    right: null,
    leaf: null,
    away: 0,
    style: "slide"
  };
  const DEEP_SPACE_Z = -83;
  const portal = { mesh: null, backMesh: null, coverage: 0, z: -24.2, triggerFrontZ: -22.8, triggerBackZ: -25.8, direction: "FORWARD" };
  const returnDoor = {
    state: "CLOSED",
    progress: 0,
    speed: 1.7,
    mesh: null,
    left: null,
    right: null,
    leaf: null,
    away: 0,
    style: "slide"
  };
  const cinema = {
    zones: [],
    nearest: null,
    focus: null,
    mute: false,
    portalSafeRadius: 16
  };
  // One shared soundtrack registry prevents Starbase, Warp and Tower OSTs
  // from playing on top of one another and gives the note button one mute state.
  const gameOstTracks = new Map();
  if (musicAudio) {
    gameOstTracks.set("starbase", musicAudio);
    musicAudio.dataset.bcmGameOst = "starbase";
  }
  const liveWall = {
    el: null,
    texture: null,
    mesh: null,
    material: null,
    url: "",
    fallbackUrl: "",
    radius: 24,
    distance: 99,
    ready: false,
    primed: false,
    active: false,
    error: false
  };
  const liveInterior = [];
  const backside = {
    urls: Array.isArray(config.backsideTextures) ? config.backsideTextures.slice() : [],
    panels: [],
    materials: [],
    group: null,
    nextAt: 0
  };
  const spaceSatellite = {
    group: null,
    stationMesh: null,
    stars: null,
    visible: false
  };
  const spacePlanet = {
    mesh: null,
    visible: false
  };
  const race = {
    active: false,
    busy: false,
    laps: 0,
    needed: 2,
    nextGate: 1,
    segments: [],
    gates: [],
    group: null,
    prev: null,
    savedSpeedMode: null
  };
  const room0Labyrinth = {
    group: null,
    walls: [],
    active: false,
    // Keep the seeded labyrinth behind the original Room 1 start.
    // The former -1..-23 placement put invisible collision walls directly
    // in front of the player while moving forward.
    startZ: 7.0,
    endZ: 29.0
  };
  // Only the two visible starbase corridor shells are collision geometry.
  // Deep Space itself has no map boundary.
  const starbaseHull = [
    // Match the actual back*.png skin planes exactly: no extra invisible shell gap.
    { zMin: -25.5, zMax: 5.5, outerX: 16.0, outerY: 12.0 },
    { zMin: -84.5, zMax: -47.5, outerX: 16.0, outerY: 12.0 }
  ];
  let exteriorFlight = false;
  const impact = {
    overlay: null,
    light: null,
    strength: 0,
    cooldown: 0
  };
  const tilt = {
    enabled: false,
    available: false,
    bound: false,
    calibrating: false,
    samples: 0,
    sumB: 0,
    sumG: 0,
    filteredB: 0,
    filteredG: 0,
    filterReady: false,
    a: 0, b: 0, g: 0,
    na: 0, nb: 0, ng: 0,
    neutralB: 0, neutralG: 0
  };
  const pad = { index: -1, lx: 0, ly: 0, rx: 0, ry: 0, roll: 0, vert: 0, prev: [] };
  const gamepadMenuNav = { container: null, index: 0, previous: Object.create(null), lastMove: 0 };
  let keepLoadedMedia = false;

  let renderer, scene, camera, light;
  let running = false;
  let pointerLocked = false;
  let pointerLockBlocked = false;
  let pointerFallbackArmed = false;
  let pointerLockPending = false;
  // BUG-138: one refusal used to end the capture of the mouse for good, and after a warp the ship was flown like a window. A browser refuses for
  // a second after Escape; that is not a sandbox. Only three refusals without one success are.
  let pointerLockOnce = false, pointerLockRefused = 0, pointerLockRefusedAt = -1e9;
  function pointerLockRefusal() { if (navigator.userActivation?.isActive !== false) pointerLockRefused += 1; pointerLockRefusedAt = performance.now(); pointerLockBlocked = pointerLockOnce || pointerLockRefused < 3 ? "slow" : true; }
  // A denied sandbox/API is a capability result, not a reason to retry on
  // every key or mouse event. Explicit canvas focus arms hover flight.
  function requestPointerFlight(arm = false, explicitHandoff = false, gesture = false) {
    if (tactics.active || !running || settings.open || root.classList.contains("bcm-warp-open") ||
        (!explicitHandoff && (externalPause || transitionBusy || holdHasFlight() ||
          document.getElementById("bcm-ring-platformer") || document.getElementById("bcm-ring-transition"))) ||
        ("ontouchstart" in window) || navigator.maxTouchPoints > 0) return false;
    if (arm) pointerFallbackArmed = true;
    if (document.pointerLockElement === canvas || pointerLockPending) return true;
    // "slow": the browser never answered the last request; a canvas click asks again.
    // A press of the hand on the picture always asks again: nobody shall fly or walk with a loose cursor because of what was refused long ago (BUG-143).
    if (pointerLockBlocked && pointerLockBlocked !== "slow" && !(gesture && performance.now() - pointerLockRefusedAt > 1500)) return pointerFallbackArmed;
    if (!canvas.requestPointerLock) {
      pointerLockBlocked = true;
      return pointerFallbackArmed;
    }
    const ticket = pointerLockPending = {};
    const denied = () => {
      if (pointerLockPending !== ticket) return;
      pointerLockPending = false;
      pointerLockRefusal();
    };
    // Without an answer the keys would stay dead: after a second fly as with a refusal (BUG-104).
    setTimeout(() => {
      if (pointerLockPending !== ticket) return;
      pointerLockPending = false;
      pointerLockBlocked = "slow";
    }, 1000);
    try {
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === "function") {
        // Only the promise identifies which request failed.
        ticket.promise = true;
        request.catch(denied);
      }
      return true;
    } catch (e) { denied(); return pointerFallbackArmed; }
  }
  function disarmPointerFallback() {
    pointerLockPending = false;
    pointerFallbackArmed = false;
    ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyC", "Space"].forEach(code => { keys[code] = false; });
  }
  let last = performance.now();
  let transitionBusy = false;
  let transitionLoading = false;
  let musicAllowed = false;
  // External Warp/tunnel overlay may pause 6DOF physics without destroying this renderer.
  let externalPause = false;
  let externalHud = null;
  // Deep-space locales are not a Z band. The asteroid sits at z ≈ 150, which
  // getSpaceZone would otherwise call Room 1.
  let simPlace = null;

  function clearStoredInputState() {
    Object.keys(keys).forEach((code) => { keys[code] = false; });
    Object.keys(touch).forEach((control) => { touch[control] = false; });
    pad.lx = 0;
    pad.ly = 0;
    pad.rx = 0;
    pad.ry = 0;
    pad.roll = 0;
    pad.vert = 0;
  }

  function setSpeedMode(mode) {
    const next = speedMatrix[Number(mode)] ? Number(mode) : 1;
    speedMode = next;
    ship.thrust = speedMatrix[next].thrust;
    ship.maxSpeed = speedMatrix[next].maxSpeed;
    return speedMode;
  }

  const missionEl = root.querySelector(".bcm-mini-sim-mission");
  function showMission(text) {
    if (externalHud) return;
    if (missionEl) missionEl.textContent = text;
  }

  // A short word for the pilot (IDEA-068: "КАМЕНЬ РАЗБИТ"; sector-space.js: a pirate hit) stays on the status line for
  // a moment: the line is rewritten every frame, and a message written once was gone the next frame.
  let pilotNotice = null;
  window.addEventListener("bcm:pilot-notice", (event) => {
    const d = event && event.detail;
    if (!d || !d.text) return;
    pilotNotice = { text: String(d.text), until: performance.now() + Math.max(0.5, Math.min(6, Number(d.seconds) || 2.5)) * 1000 };
    // Under an external HUD (the asteroid maze) the line is written only when it changes: the word goes straight on it.
    status.textContent = pilotNotice.text;
  });

  function setStatus(text) {
    if (externalHud) return;
    if (pilotNotice && performance.now() < pilotNotice.until) text = pilotNotice.text + " · " + text;
    else pilotNotice = null;
    status.textContent = text;
  }

  function pollGamepadMenu() {
    // The non-modal living deck owns the pad, not the menu behind it.
    if(document.querySelector("dialog[data-calico-deck][open], [data-bcm-deck-underlay]")){
      gamepadMenuNav.container=null;gamepadMenuNav.previous=Object.create(null);gamepadMenuNav.deckRelease=true;return false;
    }
    if (!navigator.getGamepads) return false;
    let list; try { list = navigator.getGamepads(); } catch (e) { return false; }
    const gp = list && [...list].find((item) => item && item.connected);
    if (!gp) { gamepadMenuNav.container = null;gamepadMenuNav.deckRelease=false;return false; }
    if(gamepadMenuNav.deckRelease){
      // A held Back/B from Calico must not also cancel the restored map.
      if(gp.buttons?.some(b=>b?.pressed||b?.value>.5))return false;
      gamepadMenuNav.deckRelease=false;
    }
    const selectors = [
      ".bcm-warp-overlay:not([hidden]) .bcm-warp-map-view:not([hidden])",
      ".bcm-warp-overlay:not([hidden]) [data-tube-result]:not([hidden])",
      ".bcm-mini-sim-crew-preflight:not([hidden])",
      ".bcm-mini-sim-settings:not([hidden])",
      ".bcm-mini-sim-transition:not([hidden])",
      ".bcm-mini-sim-mode-menu"
    ];
    let menu = null;
    for (const selector of selectors) {
      const candidate = root.querySelector(selector);
      if (candidate && candidate.getBoundingClientRect().width > 0 && candidate.getBoundingClientRect().height > 0) { menu = candidate; break; }
    }
    if (!menu) {
      if (gamepadMenuNav.container) gamepadMenuNav.container.querySelectorAll(".bcm-gamepad-focused").forEach(n => n.classList.remove("bcm-gamepad-focused"));
      gamepadMenuNav.container = null; gamepadMenuNav.previous = Object.create(null); return false;
    }
    const choices = [...menu.querySelectorAll("button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [role='button']:not([aria-disabled='true'])")].filter(n => {
      if (n.closest("[hidden]")) return false;
      const r = n.getBoundingClientRect(), style = window.getComputedStyle(n);
      return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    });
    if (!choices.length) return false;
    if (gamepadMenuNav.container !== menu) {
      const leavingModeMenu = modeMenu && gamepadMenuNav.container === modeMenu;
      if (gamepadMenuNav.container) gamepadMenuNav.container.querySelectorAll(".bcm-gamepad-focused").forEach(n => n.classList.remove("bcm-gamepad-focused"));
      gamepadMenuNav.container = menu; const active = choices.indexOf(document.activeElement);
      // Owner 09.12.2026: "меню … с gamepad … легко запускалось". The crew menu opens on ВЫЛЕТ: A launches at once.
      // Checked in scripts/ship-crew-seats-probe.mjs.
      const launch = menu.classList.contains("bcm-mini-sim-crew-preflight") ? choices.findIndex((n) => n.matches("[data-crew-start]")) : -1;
      // The address field takes the browser's focus when the menu opens; a pad pilot still starts on ВЫЛЕТ.
      gamepadMenuNav.index = launch >= 0 ? launch : active >= 0 ? active : 0;
      gamepadMenuNav.launchFocused = launch >= 0;
      if (!leavingModeMenu) gamepadMenuNav.previous = Object.create(null);
      focusGamepadMenuChoice(choices);
    }
    // ВЫЛЕТ is disabled while the crew loads: once it is enabled, the pad focus moves onto it, unless the pilot has
    // already walked the menu.
    if (!gamepadMenuNav.launchFocused && menu.classList.contains("bcm-mini-sim-crew-preflight")) {
      const launch = choices.findIndex((n) => n.matches("[data-crew-start]"));
      if (launch >= 0) { gamepadMenuNav.launchFocused = true; gamepadMenuNav.index = launch; focusGamepadMenuChoice(choices); }
    }
    const button = n => !!(gp.buttons && gp.buttons[n] && gp.buttons[n].pressed), axes = gp.axes || [];
    const up = button(12) || (axes[1] || 0) < -.55, down = button(13) || (axes[1] || 0) > .55;
    const left = button(14) || (axes[0] || 0) < -.55, right = button(15) || (axes[0] || 0) > .55;
    const confirm = button(0), back = button(1) || button(8), now = performance.now();
    const move = d => { if (now - gamepadMenuNav.lastMove < 180) return; gamepadMenuNav.lastMove = now; gamepadMenuNav.launchFocused = true; gamepadMenuNav.index = (gamepadMenuNav.index + d + choices.length) % choices.length; focusGamepadMenuChoice(choices); };
    const isWarpMapMenu = menu.classList.contains("bcm-warp-map-view");
    if (isWarpMapMenu && typeof window.BCMDeepSpaceWarpPadStep === "function") {
      // BUG-039 / BUG-025: on the Warp map the stick picks a sector on the map (north is up), A starts the
      // Warp, B cancels; LB / RB walk the remaining buttons (zoom, manual cell, cancel) one by one.
      const lb = button(4), rb = button(5), board=button(2),prev = gamepadMenuNav.previous;
      if(board&&!prev.board){const entry=menu.closest(".bcm-warp-overlay.is-map-only")?.querySelector("[data-calico-map-browse]")||menu.querySelector('[data-calico-entry="warp"]');if(entry){entry.click();return true;}}
      const dir = up ? [0, 1] : down ? [0, -1] : left ? [-1, 0] : right ? [1, 0] : null;
      const fresh = (up && !prev.up) || (down && !prev.down) || (left && !prev.left) || (right && !prev.right);
      if (dir && (fresh || now - gamepadMenuNav.lastMove > 420)) {
        gamepadMenuNav.lastMove = now;
        if (window.BCMDeepSpaceWarpPadStep(dir[0], dir[1])) gamepadMenuNav.mapShoulder = false;
      }
      if ((lb && !prev.lb) || (rb && !prev.rb)) {
        gamepadMenuNav.mapShoulder = true;
        gamepadMenuNav.lastMove = 0;
        move(rb ? 1 : -1);
        const c = choices[gamepadMenuNav.index];
        if (c && c.scrollIntoView) c.scrollIntoView({ block: "nearest" });
      }
      if (confirm && !prev.confirm) {
        const start = menu.querySelector("[data-warp-start]");
        const c = gamepadMenuNav.mapShoulder ? choices[gamepadMenuNav.index] : (start && !start.disabled ? start : null);
        if (c && typeof c.click === "function") c.click();
      }
      if (back && !prev.back) { const b = menu.querySelector("[data-warp-cancel], [data-warp-close]"); if (b && !b.disabled) b.click(); }
      gamepadMenuNav.previous = { up, down, left, right, confirm, back, lb, rb,board }; return true;
    }
    // Left / right on a focused list (the ship, a crew seat) pick its previous / next option instead of moving focus.
    const focusedList = choices[gamepadMenuNav.index];
    const stepList = (d) => {
      if (!focusedList || focusedList.tagName !== "SELECT" || focusedList.options.length < 2) return false;
      const next = Math.max(0, Math.min(focusedList.options.length - 1, focusedList.selectedIndex + d));
      if (next !== focusedList.selectedIndex) {
        focusedList.selectedIndex = next;
        focusedList.dispatchEvent(new Event("change", { bubbles: true }));
      }
      return true;
    };
    // A friend's room code (net-lobby.js): the pad turns its letters.
    const typed = focusedList?.matches?.("[data-net-code]") &&
      window.BCMNetLobby?.pad(focusedList, { left, right, confirm, back }, gamepadMenuNav.previous, now);
    if (typed) {
      if (typed === "next") move(1);
      gamepadMenuNav.previous = { up, down, left, right, confirm, back, start: button(9) }; return true;
    }
    // Start in the crew menu is ВЫЛЕТ from anywhere in it.
    const start = button(9);
    if (start && !gamepadMenuNav.previous.start && menu.classList.contains("bcm-mini-sim-crew-preflight")) {
      const launchButton = menu.querySelector("[data-crew-start]");
      if (launchButton && !launchButton.disabled) launchButton.click();
    }
    if (up && !gamepadMenuNav.previous.up) move(-1);
    else if (down && !gamepadMenuNav.previous.down) move(1);
    else if (left && !gamepadMenuNav.previous.left) { if (!stepList(-1)) move(isWarpMapMenu ? 1 : -1); }
    else if (right && !gamepadMenuNav.previous.right) { if (!stepList(1)) move(isWarpMapMenu ? -1 : 1); }
    if (confirm && !gamepadMenuNav.previous.confirm) { const c=choices[gamepadMenuNav.index]; if (c && typeof c.click==="function") c.click(); else if(c)c.focus(); }
    if (back && !gamepadMenuNav.previous.back) { const b=menu.querySelector("[data-warp-cancel], [data-warp-close], [data-setting='close'], .bcm-mini-sim-transition-close"); if(b&&!b.disabled)b.click(); }
    gamepadMenuNav.previous = { up, down, left, right, confirm, back, start }; return true;
  }
  function focusGamepadMenuChoice(choices) {
    choices.forEach((n,i)=>n.classList.toggle("bcm-gamepad-focused",i===gamepadMenuNav.index));
    const c=choices[gamepadMenuNav.index]; if(c&&typeof c.focus==="function"){try{c.focus({preventScroll:true});}catch(e){c.focus();}}
  }

  function hasConnectedGamepad() {
    if (!navigator.getGamepads) return false;
    try {
      const list = navigator.getGamepads();
      for (let i = 0; i < list.length; i++) {
        if (list[i]) return true;
      }
    } catch (e) {}
    return false;
  }

  function updateControlHelp() {
    if (!root) return;
    root.classList.toggle("gamepad-connected", hasConnectedGamepad());
  }

  function isIOSDevice() {
    const platform = String(navigator.platform || "");
    const ua = String(navigator.userAgent || "");
    return /iPhone|iPad|iPod/i.test(ua) ||
      (platform === "MacIntel" && Number(navigator.maxTouchPoints) > 1);
  }

  function mobileLandscape() {
    return !!(window.matchMedia &&
      window.matchMedia("(pointer: coarse) and (orientation: landscape)").matches);
  }

  function enterMobileFullscreen() {
    if (!mobileLandscape() || isIOSDevice()) return;

    try {
      if (root.requestFullscreen && !document.fullscreenElement) {
        const request = root.requestFullscreen({ navigationUI: "hide" });
        if (request && request.catch) request.catch(() => {});
      }
    } catch (e) {}

    try {
      if (screen.orientation && screen.orientation.lock) {
        const lock = screen.orientation.lock("landscape");
        if (lock && lock.catch) lock.catch(() => {});
      }
    } catch (e) {}
  }

  function hudAssets() {
    if (!assetStatus) return;
    assetStatus.textContent =
      "TEX " + stats.loaded + "/" + stats.total +
      (stats.failed ? " FAIL " + stats.failed + " " + stats.last : "") +
      (config.musicUrl ? " · OST" : " · NO OST");
    const bar = root.querySelector(".bcm-mini-sim-asset-bar > span");
    if (bar) {
      const pct = stats.total ? Math.round((stats.loaded / stats.total) * 100) : 0;
      bar.style.width = pct + "%";
    }
  }

  function applyTex(tex) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if ("encoding" in tex && THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
  }
  function textureFromSource(source) {
    const tex = new THREE.Texture(source);
    // ImageBitmap already carries its image orientation; avoid Three.js flipping it again.
    if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) {
      tex.flipY = false;
    }
    return tex;
  }

  function isMobileTextureMode() {
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse) and (orientation: landscape)").matches);
  }

  // Own only bitmaps created by this surface loader, not shared GLTF images.
  const ownedTextureBitmaps = new WeakSet();
  const retiredTextureMaterials = new WeakSet();
  function closeOwnedTextureBitmap(source) {
    if (source && ownedTextureBitmaps.has(source)) {
      ownedTextureBitmaps.delete(source);
      source.close();
    }
  }

  function makeTextureSource(img, callback) {
    if (!img) { callback(img); return; }
    const maxSize = isMobileTextureMode() ? 640 : 1024;
    const width = Number(img.naturalWidth || img.width || 0);
    const height = Number(img.naturalHeight || img.height || 0);
    if (!width || !height || Math.max(width, height) <= maxSize) {
      callback(img);
      return;
    }
    const scale = maxSize / Math.max(width, height);
    const resizeWidth = Math.max(1, Math.round(width * scale));
    const resizeHeight = Math.max(1, Math.round(height * scale));
    // Older browsers and rejected bitmap decodes still receive a bounded,
    // normally oriented canvas (Three flips this, unlike ImageBitmap).
    const fallback = () => {
      let source = img;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = resizeWidth;
        canvas.height = resizeHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) { ctx.drawImage(img, 0, 0, resizeWidth, resizeHeight); source = canvas; }
      } catch (e) {}
      callback(source);
    };
    if (!window.createImageBitmap) { fallback(); return; }
    try {
      window.createImageBitmap(img, {
        imageOrientation: "flipY", resizeWidth, resizeHeight, resizeQuality: "low"
      }).then(bitmap => {
        ownedTextureBitmaps.add(bitmap);
        callback(bitmap);
      }, fallback);
    } catch (e) { fallback(); }
  }

  function acceptTextureSource(material, source) {
    if (miniSimReleased || retiredTextureMaterials.has(material)) {
      closeOwnedTextureBitmap(source);
      return false;
    }
    return true;
  }


  function textured(name, fallback, side) {
    const mat = new THREE.MeshBasicMaterial({
      color: fallback || 0x66707a,
      side: side || THREE.DoubleSide,
      fog: false
    });
    const url = assetUrl(name);
    stats.total++;
    hudAssets();
    if (!url) {
      stats.failed++;
      stats.loaded++;
      stats.last = name + " missing";
      hudAssets();
      return mat;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    // Audio keeps the sole high-priority slot. Initial room-surface images
    // start at normal priority; decorative/exterior assets use the later queue.
    try { img.fetchPriority = textureRequestPriority(name) <= 1 ? "auto" : "low"; } catch (e) {}
    img.onload = () => {
      if (miniSimReleased) return;
      try {
        makeTextureSource(img, (source) => {
          if (!acceptTextureSource(mat, source)) return;
          const tex = textureFromSource(source);
          applyTex(tex);
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
          stats.loaded++;
          hudAssets();
        });
      } catch (err) {
        stats.failed++;
        stats.loaded++;
        stats.last = name;
        hudAssets();
      }
    };
    img.onerror = () => {
      if (miniSimReleased) return;
      stats.failed++;
      stats.loaded++;
      stats.last = name + " 404";
      hudAssets();
    };
    img.src = url;
    return mat;
  }

  function deferredTextured(name, fallback, side) {
    const mat = new THREE.MeshBasicMaterial({
      color: fallback || 0x66707a,
      side: side || THREE.DoubleSide,
      fog: false
    });
    const url = assetUrl(name);
    stats.total++;
    hudAssets();
    if (!url) {
      stats.failed++;
      stats.loaded++;
      stats.last = name + " missing";
      hudAssets();
      return mat;
    }

    queueLowPriorityImage(url, (img) => {
      if (miniSimReleased || retiredTextureMaterials.has(mat)) return;
      try {
        makeTextureSource(img, (source) => {
          if (!acceptTextureSource(mat, source)) return;
          const tex = textureFromSource(source);
          applyTex(tex);
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
          stats.loaded++;
          hudAssets();
        });
      } catch (err) {
        stats.failed++;
        stats.loaded++;
        stats.last = name;
        hudAssets();
      }
    }, () => {
      stats.failed++;
      stats.loaded++;
      stats.last = name + " 404";
      hudAssets();
    }, textureRequestPriority(name));

    return mat;
  }

  function plane(parent, x, y, z, w, h, rx, ry, rz, mat) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx || 0, ry || 0, rz || 0);
    parent.add(mesh);
    return mesh;
  }

  function box(parent, x, y, z, sx, sy, sz, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function addRoofCorners(parent, z, width, height, variants) {
    // Corner trims are decorative rather than route-critical surfaces, so let
    // the priority queue fetch them after the OST, nearby walls, right video,
    // and the real portal transition request have already been issued.
    const corner = deferredTextured(
      seededVariant(variants || ["roofa.png", "roofa1.png", "roofa2.png"], z * 17 + width, "roofa.png"),
      0x8a9098
    );
    const corner2 = deferredTextured(
      seededVariant(["roofa.png", "roofa1.png", "roofa2.png"], z * 31 + height, "roofa1.png"),
      0x8a9098
    );
    const s = 1.6;
    plane(parent, -width / 2 + 0.8, height / 2 - 0.05, z, s, s, Math.PI / 2, 0, 0, corner);
    plane(parent, width / 2 - 0.8, height / 2 - 0.05, z, s, s, Math.PI / 2, 0, Math.PI / 2, corner2);
    plane(parent, -width / 2 + 0.8, height / 2 - 0.05, z - 8, s, s, Math.PI / 2, 0, -Math.PI / 2, deferredTextured("roofa2.png", 0x8a9098));
    plane(parent, width / 2 - 0.8, height / 2 - 0.05, z + 8, s, s, Math.PI / 2, 0, Math.PI, deferredTextured("roofa.png", 0x8a9098));
  }

  function buildShipVisual() {
    if (ship.visual) return ship.visual;

    const group = new THREE.Group();
    group.name = "player-ship-visual";

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x7d8794,
      metalness: 0.78,
      roughness: 0.28
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x202833,
      metalness: 0.55,
      roughness: 0.24
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: 0x9fdcff
    });
    const engineMat = new THREE.MeshBasicMaterial({
      color: 0x65b9ff
    });

    // Camera sits near the nose/cockpit; the body is mostly behind the camera,
    // so looking backwards reveals the actual rear of the craft.
    const fuselage = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.78, 3.8),
      hullMat
    );
    fuselage.position.set(0, -0.05, 1.45);
    group.add(fuselage);

    const rear = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.95, 0.85),
      darkMat
    );
    rear.position.set(0, 0, 3.1);
    group.add(rear);

    const wingL = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 0.12, 1.35),
      hullMat
    );
    wingL.position.set(-1.18, -0.08, 1.35);
    group.add(wingL);

    const wingR = wingL.clone();
    wingR.position.x = 1.18;
    group.add(wingR);

    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.95, 1.15),
      darkMat
    );
    tail.position.set(0, 0.52, 2.3);
    group.add(tail);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.12, 0.95),
      darkMat
    );
    canopy.position.set(0, 0.38, 0.42);
    group.add(canopy);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.08, 2.1),
      trimMat
    );
    trim.position.set(0, 0.33, 1.55);
    group.add(trim);

    [-0.42, 0.42].forEach((x) => {
      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.23, 0.35, 8),
        darkMat
      );
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(x, -0.02, 3.48);
      group.add(nozzle);

      const glow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.15, 0.12, 8),
        engineMat
      );
      glow.rotation.x = Math.PI / 2;
      glow.position.set(x, -0.02, 3.72);
      group.add(glow);
    });

    group.renderOrder = 3;
    scene.add(group);
    ship.visual = group;
    return group;
  }

  function buildRoom(parent, opt) {
    const tex = opt.deferTextures ? deferredTextured : textured;
    const floorName = seededVariant(opt.floorVariants || [opt.floor], opt.z * 101 + 1, opt.floor);
    const ceilingName = seededVariant(opt.ceilingVariants || [opt.ceiling], opt.z * 101 + 2, opt.ceiling);
    const leftName = seededVariant(opt.leftVariants || [opt.left], opt.z * 101 + 3, opt.left);
    const floor = tex(floorName, opt.floorColor);
    const ceil = tex(ceilingName, opt.ceilingColor);
    // The left wall is the main visual boundary when entering Room 2.
    // Keep it eager-loaded so the player never reaches the room before that
    // texture has a chance to leave the deferred queue.
    const left = opt.eagerLeftTexture
      ? textured(leftName, opt.leftColor)
      : tex(leftName, opt.leftColor);
    plane(parent, 0, -3.5, opt.z, opt.w, opt.len, -Math.PI / 2, 0, 0, floor);
    plane(parent, 0, 3.5, opt.z, opt.w, opt.len, Math.PI / 2, 0, 0, ceil);
    plane(parent, -opt.w / 2, 0, opt.z, opt.len, opt.h, 0, Math.PI / 2, 0, left);
    if (opt.right !== false) {
      const rightName = seededVariant(opt.rightVariants || [opt.right], opt.z * 101 + 4, opt.right);
      const right = tex(rightName, opt.rightColor);
      plane(parent, opt.w / 2, 0, opt.z, opt.len, opt.h, 0, -Math.PI / 2, 0, right);
    }


    addRoofCorners(parent, opt.z, opt.w, opt.h, opt.cornerVariants);
  }

  function buildStarbaseExterior(parent) {
    const allUrls = Array.isArray(backside.urls) ? backside.urls.filter(Boolean) : [];
    // Preserve the full texture cycle on desktop; keep a smaller pool on touch-landscape phones.
    const urls = isMobileTextureMode() ? allUrls.slice(0, 4) : allUrls;
    if (!urls.length) return;

    const group = new THREE.Group();
    group.name = "starbase-exterior-skeleton";

    // Exact outer envelope used by the back*.png shell.
    // The BLACK HOLE gap remains open between the two room shells.
    const width = 26.0;
    const height = 18.0;
    const outerX = width / 2 + 3.0;
    const outerY = height / 2 + 3.0;

    // Primary structural frame: keep the strong corridor ribs.
    const rail = 0.42;
    const panelGap = 0.0;
    const crossGap = 0.0;
    const panelFill = 0.0;
    const sideRows = 4;
    const roofCols = 4;
    const capRows = 4;
    const capCols = 4;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x242b33,
      metalness: 0.72,
      roughness: 0.34
    });

    function makeBackMaterial(url) {
      const material = new THREE.MeshBasicMaterial({
        color: 0x303943,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: true,
        fog: false,
        toneMapped: false
      });

      const finish = (img) => {
        if (miniSimReleased || retiredTextureMaterials.has(material)) return;
        try {
          makeTextureSource(img, (source) => {
            if (!acceptTextureSource(material, source)) return;
            const tex = textureFromSource(source);
            applyTex(tex);
            material.map = tex;
            material.color.set(0xffffff);
            material.needsUpdate = true;
          });
        } catch (err) {
          material.color.set(0x303943);
          material.needsUpdate = true;
        }
      };

      queueLowPriorityImage(url, finish, () => {
        material.color.set(0x303943);
        material.needsUpdate = true;
      }, 9);
      return material;
    }

    const materials = urls.map(makeBackMaterial);
    backside.materials = materials;
    const panels = [];

    function addPanel(material, x, y, z, w, h, rx, ry, surface) {
      const mesh = plane(group, x, y, z, w, h, rx || 0, ry || 0, 0, material);
      const index = panels.length;
      mesh.name = "starbase-exterior-panel-" + index;
      mesh.renderOrder = 1;
      const surfaceInfo = {
        left:   { axis: "x", sign: -1, a: "z", b: "y" },
        right:  { axis: "x", sign:  1, a: "z", b: "y" },
        top:    { axis: "y", sign:  1, a: "x", b: "z" },
        bottom: { axis: "y", sign: -1, a: "x", b: "z" },
        front:  { axis: "z", sign:  1, a: "x", b: "y" },
        rear:   { axis: "z", sign: -1, a: "x", b: "y" }
      }[surface];
      // Only backside-textured outer-shell panels can become Photoli doors.
      // Corridor walls and asteroid-maze walls never enter this collection.
      const doorEligible = !!surfaceInfo;
      panels.push({
        mesh, material, surface, w, h,
        base: { x, y, z },
        doorEligible,
        doorState: doorEligible ? "CLOSED" : "STATIC",
        doorProgress: 0,
        doorStyle: "slide",
        doorNextAt: performance.now() + 850 + (index % 17) * 390 + Math.random() * 4200,
        doorCloseAt: 0,
        doorDuration: 0.8,
        normalAxis: surfaceInfo ? surfaceInfo.axis : "",
        normalSign: surfaceInfo ? surfaceInfo.sign : 0,
        tangentA: surfaceInfo ? surfaceInfo.a : "",
        tangentB: surfaceInfo ? surfaceInfo.b : "",
        halfA: surfaceInfo ? (surfaceInfo.a === "z" && (surface === "left" || surface === "right") ? w / 2 : w / 2) : 0,
        halfB: surfaceInfo ? h / 2 : 0
      });
    }

    function addRing(z) {
      const ring = new THREE.Group();
      ring.position.z = z;

      // Main longitudinal/corner ribs stay strong and continuous.
      const left = new THREE.Mesh(
        new THREE.BoxGeometry(rail, height + rail, rail),
        frameMat
      );
      left.position.x = -outerX - 0.18;
      ring.add(left);

      const right = left.clone();
      right.position.x = outerX + 0.18;
      ring.add(right);

      const top = new THREE.Mesh(
        new THREE.BoxGeometry(width + rail + 6.36, rail, rail),
        frameMat
      );
      top.position.y = outerY + 0.18;
      ring.add(top);

      const bottom = top.clone();
      bottom.position.y = -outerY - 0.18;
      ring.add(bottom);

      group.add(ring);
    }

    function addTube(z0, z1) {
      const length = Math.abs(z1 - z0);
      const section = 4.5;
      const count = Math.max(3, Math.ceil(length / section));
      const band = length / count;
      const panelHeight = height + 6.0 - panelFill;
      const panelWidth = width + 2.0 * 3.0 - panelFill;
      const sideCellH = (panelHeight - crossGap * (sideRows - 1)) / sideRows;
      const roofCellW = (panelWidth - crossGap * (roofCols - 1)) / roofCols;

      [
        [-outerX - 0.18, -outerY - 0.18],
        [-outerX - 0.18,  outerY + 0.18],
        [ outerX + 0.18, -outerY - 0.18],
        [ outerX + 0.18,  outerY + 0.18]
      ].forEach(([x, y]) => {
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(rail, rail, length),
          frameMat
        );
        beam.position.set(x, y, (z0 + z1) / 2);
        group.add(beam);
      });

      for (let i = 0; i <= count; i++) {
        const z = z0 - i * band;
        addRing(z);

        if (i >= count) continue;

        const center = z - band / 2;
        const segmentWidth = band - panelGap;

        // Side walls: split every back*.png band into rows as well as along Z.
        // This gives real horizontal panelization instead of only vertical strips.
        for (let row = 0; row < sideRows; row++) {
          const y = -panelHeight / 2 + sideCellH / 2 + row * (sideCellH + crossGap);
          const sideLeft = materials[(i * 7 + row * 2) % materials.length];
          const sideRight = materials[(i * 7 + row * 2 + 1) % materials.length];

          addPanel(sideLeft, -outerX, y, center, segmentWidth, sideCellH, 0, -Math.PI / 2, "left");
          addPanel(sideRight, outerX, y, center, segmentWidth, sideCellH, 0, Math.PI / 2, "right");
        }

        // Ceiling/floor: split every band across X too.
        for (let col = 0; col < roofCols; col++) {
          const x = -panelWidth / 2 + roofCellW / 2 + col * (roofCellW + crossGap);
          const top = materials[(i * 7 + 10 + col) % materials.length];
          const bottom = materials[(i * 7 + 14 + col) % materials.length];

          addPanel(top, x, outerY, center, roofCellW, segmentWidth, -Math.PI / 2, 0, "top");
          addPanel(bottom, x, -outerY, center, roofCellW, segmentWidth, Math.PI / 2, 0, "bottom");
        }

      }

      // Only the true outside-facing rear ends are capped with back*.png.
      // These caps are also 3x3, so the rear no longer looks like one giant image.
      function addCap(z, rotationY) {
        const capWidth = panelWidth;
        const capHeight = panelHeight;
        const cellW = (capWidth - crossGap * (capCols - 1)) / capCols;
        const cellH = (capHeight - crossGap * (capRows - 1)) / capRows;

        for (let row = 0; row < capRows; row++) {
          for (let col = 0; col < capCols; col++) {
            const x = -capWidth / 2 + cellW / 2 + col * (cellW + crossGap);
            const y = -capHeight / 2 + cellH / 2 + row * (cellH + crossGap);
            const material = materials[(row * capCols + col + (z > 0 ? 0 : 5)) % materials.length];
            addPanel(material, x, y, z, cellW, cellH, 0, rotationY, rotationY === 0 ? "front" : "rear");
          }
        }

      }

      if (z0 > 0) {
        addCap(z0 + 0.04, 0);
      }
      if (z1 < -80) {
        addCap(z1 - 0.04, Math.PI);
      }
    }

    // Only Room 1 and Room 2. BLACK HOLE remains open between them.
    addTube(5.5, -25.5);
    addTube(-47.5, -84.5);

    group.visible = false;
    parent.add(group);
    backside.group = group;
    backside.panels = panels;
    backside.nextAt = performance.now() + 1000;
    randomizeBackside(performance.now());
    startBackgroundTextureLoading();
  }

  function trackSurfaceName(kind, index) {
    const keys = Object.keys(byName);
    const match = keys.filter((key) => {
      const base = key.split("/").pop();
      return kind === "floor" ? /^floor.*\.png$/.test(base) : /^roof.*\.png$/.test(base);
    });
    if (!match.length) return "";
    return match[index % match.length];
  }

  function buildRoom0Labyrinth(parent, seed) {
    race.parent = parent || race.parent;
    if (race.group) {
      releaseRoom0Racers();
      // Rivals were detached above; remaining track surfaces and shared
      // pylon material belong to this retired course generation.
      disposeFlightVisual(race.group);
      race.group = null;
    }
    const parentNode = race.parent;
    if (!parentNode) return;
    const group = new THREE.Group();
    group.name = "room3-slipstream";
    group.visible = !!race.active;
    const useSeed = (seed == null ? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) : seed) >>> 0;
    const rand = seedRandom(useSeed);
    // IDEA-021 (owner 19.11.2026): a harder seeded course with pylons and rival
    // ships, from room0-race.js. The old five-corridor loop stays as a fallback.
    const course = window.BCMRoom0Race ? window.BCMRoom0Race.buildCourse(useSeed) : null;
    race.course = course;
    race.seed = useSeed;
    const kind = Math.floor(rand() * 4);
    const z0 = 24;
    const point = (x, y, z) => new THREE.Vector3(x, y, z);
    const lift = () => 10 + rand() * 14;
    let corners;
    if (kind === 0) {
      const w = 48 + rand() * 24;
      const d = 56 + rand() * 28;
      const x = -18 + rand() * 12;
      corners = [point(x, 0, z0), point(x, lift(), z0 + d * 0.5), point(x, lift() + 8, z0 + d), point(x + w, lift(), z0 + d), point(x + w, 0, z0)];
    } else if (kind === 1) {
      const w = 36 + rand() * 20;
      const d = 44 + rand() * 24;
      const jog = 18 + rand() * 16;
      corners = [point(0, 0, z0), point(0, lift(), z0 + d), point(w, lift() + 10, z0 + d), point(w + jog, lift(), z0 + d * 0.45), point(w * 0.4, 0, z0)];
    } else if (kind === 2) {
      const w = 28 + rand() * 16;
      const d = 64 + rand() * 24;
      const x = 8 + rand() * 14;
      corners = [point(x, 0, z0), point(x, lift(), z0 + d * 0.35), point(x, lift() + 12, z0 + d), point(x + w * 2.2, lift(), z0 + d * 0.6), point(x + w, 4, z0)];
    } else {
      const w = 40 + rand() * 18;
      const d = 36 + rand() * 18;
      corners = [point(-16, 0, z0), point(-16, lift(), z0 + d * 0.4), point(10, lift() + 12, z0 + d), point(10 + w, lift(), z0 + d), point(10 + w, 6, z0 + d * 0.25), point(8, 0, z0)];
    }
    race.kindLabel = ["широкий овал", "собачья нога", "длинная петля", "зигзаг"][kind];
    if (course) {
      corners = course.corners.map((c) => point(c.x, c.y, c.z));
      race.kindLabel = course.corners.length + " ПОВОРОТОВ";
    }
    let halfW = 11 + rand() * 3;
    const halfH = 2.5;
    race.segments = [];
    race.gates = [];
    const launch = corners[1].clone().sub(corners[0]);
    launch.normalize();
    race.spawn = {
      x: corners[0].x + launch.x * 4,
      y: corners[0].y,
      z: corners[0].z + launch.z * 4,
      yaw: Math.atan2(launch.x, -launch.z)
    };
    for (let i = 0; i < corners.length; i += 1) {
      if (course && course.segments[i]) halfW = course.segments[i].halfW;
      const a = corners[i];
      const b = corners[(i + 1) % corners.length];
      const dir = b.clone().sub(a);
      const len = dir.length();
      dir.normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const yaw = Math.atan2(dir.x, dir.z);
      const pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      const floorName = trackSurfaceName("floor", i) || trackSurfaceName("roof", i) || "roof.png";
      const segment = new THREE.Group();
      segment.position.copy(mid);
      segment.lookAt(b);
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(halfW * 2, 0.22, len),
        textured(floorName, 0x6d655c)
      );
      floor.position.y = -2.2;
      segment.add(floor);
      const ceiling = new THREE.Mesh(
        new THREE.BoxGeometry(halfW * 2, 0.18, len),
        textured(trackSurfaceName("roof", i + 1) || "roof.png", 0x8b9198)
      );
      ceiling.position.y = 6.2;
      segment.add(ceiling);
      const left = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 8.4, len),
        textured("wall3.png", 0x3b444f)
      );
      left.position.x = -halfW;
      segment.add(left);
      const right = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 8.4, len),
        textured("wall5.png", 0x343d47)
      );
      right.position.x = halfW;
      segment.add(right);
      group.add(segment);
      race.segments.push({ a, b, dir, side, len, halfW, halfH });
      race.gates.push({ point: mid.clone(), dir: dir.clone(), side: side.clone(), halfW: halfW - 0.3 });
    }
    race.pylons = [];
    race.rivals = [];
    race.rivalMeshes = [];
    if (course) {
      const pylonMat = new THREE.MeshStandardMaterial({ color: 0xff7a3d, emissive: 0x5a1a06, roughness: 0.5, metalness: 0.3 });
      course.pylons.forEach((p) => {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(p.radius, p.radius * 1.15, 8.2, 10), pylonMat);
        pylon.position.set(p.x, p.y + 2, p.z);
        pylon.name = "room0-pylon";
        group.add(pylon);
        race.pylons.push(p);
      });
      // Rival ships: a small hull, wings and an engine glow, each in its own colour.
      const colours = [0x5ad1ff, 0xffd166, 0xc77dff];
      race.rivals = window.BCMRoom0Race.createRivals(course, 3, useSeed);
      race.rivals.forEach((rival, i) => {
        const craft = new THREE.Group();
        craft.name = "room0-rival";
        const hullMat = new THREE.MeshStandardMaterial({ color: colours[i % colours.length], roughness: 0.45, metalness: 0.4 });
        const hull = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.2, 6), hullMat);
        hull.rotation.x = Math.PI / 2;
        const wings = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), hullMat);
        wings.position.z = -0.6;
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        glow.position.z = -1.7;
        craft.add(hull, wings, glow);
        group.add(craft);
        race.rivalMeshes.push(craft);
      });
      placeRivals();
    }
    parent.add(group);
    race.group = group;
    room0Labyrinth.group = group;
  }

  // These models belong only to this race generation. Do not retain retired
  // hulls or instantiate them while the starting station is merely loading.
  function releaseRoom0Racers() {
    (race.rivalMeshes || []).forEach(craft => disposeFlightVisual(craft));
    race.rivalMeshes = [];
  }

  function loadRoom0Racers() {
    const group = race.group;
    const api = window.BCMRoom0Race;
    const Loader = window.THREE && window.THREE.GLTFLoader;
    if (!group || !race.active || !api?.racerFleet || !Loader || group.userData.racersRequested) return;
    group.userData.racersRequested = true;
    const fleet = api.racerFleet(config.shipCatalog, race.seed);
    race.rivalMeshes.forEach((craft, i) => {
      const spec = fleet[i];
      if (!spec) return;
      craft.userData.racerId = spec.id;
      const url = assetUrl("mesh/ships/" + spec.flight);
      if (!url) return;
      new Loader().load(url, gltf => {
        const hull = gltf?.scene || gltf?.scenes?.[0];
        if (!hull) return;
        if (miniSimReleased || !race.active || race.group !== group || craft.parent !== group) {
          disposeFlightVisual(hull);
          return;
        }
        let triangles=0;
        hull.traverse(o => {
          if (o.isMesh && o.geometry) triangles += (o.geometry.index?.count ?? o.geometry.getAttribute("position")?.count ?? 0)/3;
        });
        // Bound the initial pool while preserving the old race envelope.
        if (!Number.isFinite(triangles) || triangles <= 0 || triangles > 2500) { disposeFlightVisual(hull); return; }
        aimFlightNose(hull, spec.nose || "");
        hull.updateMatrixWorld(true);
        const box=new THREE.Box3().setFromObject(hull);
        const size=box.getSize(new THREE.Vector3());
        const span=Math.max(size.x,size.y,size.z);
        if (!Number.isFinite(span) || span <= .001) { disposeFlightVisual(hull); return; }
        hull.scale.multiplyScalar(3.4/span);
        hull.updateMatrixWorld(true);
        const center=new THREE.Box3().setFromObject(hull).getCenter(new THREE.Vector3());
        hull.position.sub(center);
        // positionOf yaw follows +Z, while the shared nose helper aims -Z.
        const facing=new THREE.Group();
        facing.rotation.y=Math.PI;
        facing.add(hull);
        [...craft.children].forEach(child => disposeFlightVisual(child));
        craft.add(facing);
        craft.userData.racerModel = spec.flight;
        craft.userData.racerTriangles = triangles;
      }, undefined, () => { /* retain emergency silhouette on a failed load */ });
    });
  }

  function placeRivals() {
    if (!race.course || !race.rivals) return;
    race.rivals.forEach((rival, i) => {
      const mesh = race.rivalMeshes[i];
      if (!mesh) return;
      const at = window.BCMRoom0Race.positionOf(race.course, rival);
      mesh.position.set(at.x, at.y, at.z);
      mesh.rotation.set(0, at.yaw, 0);
    });
  }

  /** Rivals fly the loop while the race is on (IDEA-021). */
  function updateRoom0Rivals(dt) {
    if (!race.active || !race.course || !race.rivals || !race.rivals.length) return;
    window.BCMRoom0Race.stepRivals(race.rivals, race.course, dt, ship.maxSpeed);
    placeRivals();
  }

  /** The player's place among the rivals: laps first, then the way into the lap. */
  function room0Place() {
    if (!race.course || !race.rivals || !race.rivals.length || !ship.position) return 0;
    const here = window.BCMRoom0Race.progressOn(race.course, ship.position);
    return window.BCMRoom0Race.placeOf({ laps: race.laps, distance: here.distance }, race.rivals);
  }

  function updateRoom0Labyrinth() {
    if (race.group) race.group.visible = race.active;
    room0Labyrinth.active = race.active;
  }

  function constrainRace() {
    if (!race.active || !ship.position || !race.segments.length) return;
    let best = null;
    let bestDist = Infinity;
    race.segments.forEach((seg) => {
      const rel = ship.position.clone().sub(seg.a);
      const t = Math.max(0, Math.min(seg.len, rel.dot(seg.dir)));
      const point = seg.a.clone().add(seg.dir.clone().multiplyScalar(t));
      const dist = point.distanceTo(ship.position);
      if (dist < bestDist) {
        bestDist = dist;
        best = { seg, point, t };
      }
    });
    if (!best) return;
    if (bestDist > best.seg.halfW + 8) {
      ship.position.set(race.spawn.x, race.spawn.y || 0, race.spawn.z);
      ship.velocity.set(0, 0, 0);
      race.nextGate = 1;
      race.prev = null;
      setStatus("ВЫЛЕТ В КОСМОС · КРУГ СНОВА · 2 КРУГА БЕЗ ВЫЛЕТА");
      return;
    }
    const offset = ship.position.clone().sub(best.point);
    const sideAmt = offset.dot(best.seg.side);
    const y = ship.position.y;
    const limit = best.seg.halfW - 0.55;
    if (Math.abs(sideAmt) > limit) {
      ship.position.copy(best.point).add(best.seg.side.clone().multiplyScalar(Math.sign(sideAmt) * limit));
      ship.position.y = y;
      ship.velocity.multiplyScalar(0.4);
    }
    const roadY = best.point.y;
    if (ship.position.y > roadY + 4.2) ship.position.y = roadY + 4.2;
    if (ship.position.y < roadY - 1.4) ship.position.y = roadY - 1.4;

    // Pylons are solid: bounce off and lose speed.
    (race.pylons || []).forEach((p) => {
      const dx = ship.position.x - p.x;
      const dz = ship.position.z - p.z;
      const dist = Math.hypot(dx, dz);
      const reach = p.radius + 0.7;
      if (dist >= reach || Math.abs(ship.position.y - (p.y + 2)) > 4.4) return;
      const k = reach / Math.max(0.001, dist);
      ship.position.x = p.x + dx * k;
      ship.position.z = p.z + dz * k;
      const speed = ship.velocity.length();
      ship.velocity.multiplyScalar(0.35);
      if (speed > 1.0) triggerCollisionImpact(Math.min(0.55, speed / Math.max(1, ship.maxSpeed)));
    });

    const gate = race.gates[race.nextGate];
    if (gate && race.prev) {
      const along = ship.position.clone().sub(gate.point).dot(gate.dir);
      const prevAlong = race.prev.clone().sub(gate.point).dot(gate.dir);
      const lateral = Math.abs(ship.position.clone().sub(gate.point).dot(gate.side));
      if (prevAlong < 0.35 && along >= 0.35 && lateral < gate.halfW) {
        const hit = race.nextGate;
        race.nextGate = (race.nextGate + 1) % race.gates.length;
        if (hit === 0) {
          race.laps += 1;
          setStatus("SLIPSTREAM · КРУГ " + race.laps + "/2 · БЕЗ ВЫЛЕТА В КОСМОС");
          if (race.laps >= race.needed) finishRace();
        } else {
          setStatus("ОТСЕЧКА " + hit + " · КРУГ " + (race.laps + 1) + "/2 · НЕ ВЫЛЕТАТЬ В КОСМОС");
        }
      }
    }
    race.prev = ship.position.clone();
  }

  function beginRoom0Speed() {
    if (race.savedSpeedMode === null) race.savedSpeedMode = speedMode;
    setSpeedMode(3);
  }

  function restoreRoom0Speed() {
    if (race.savedSpeedMode !== null) setSpeedMode(race.savedSpeedMode);
    race.savedSpeedMode = null;
  }

  function placeOnSlipstream() {
    race.active = true;
    beginRoom0Speed();
    race.busy = false;
    race.laps = 0;
    race.nextGate = 1;
    race.prev = null;
    exteriorFlight = true;
    ship.position.set(race.spawn.x, race.spawn.y || 0, race.spawn.z);
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    ship.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), race.spawn.yaw || Math.PI);
    if (ship.visual) {
      ship.visual.position.copy(ship.position);
      ship.visual.quaternion.copy(ship.quaternion);
    }
    camera.position.copy(ship.position);
    camera.quaternion.copy(ship.quaternion);
    if (race.group) race.group.visible = true;
    loadRoom0Racers();
    showMission("МИССИЯ: 2 КРУГА ПО ТРАССЕ, НИ РАЗУ НЕ ВЫЛЕТАЯ В КОСМОС");
    setStatus("ROOM 0 · SPEED 3 · " + (race.kindLabel || "ТРАССА") + " · КРУГ 1/2");
  }

  function returnFromSlipstream() {
    race.active = false;
    restoreRoom0Speed();
    race.busy = false;
    race.laps = 0;
    race.nextGate = 1;
    if (race.group) race.group.visible = false;
    releaseRoom0Racers();
    exteriorFlight = false;
    ship.position.set(0, 0, 2);
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    ship.quaternion.set(0, 0, 0, 1);
    if (ship.visual) {
      ship.visual.position.copy(ship.position);
      ship.visual.quaternion.copy(ship.quaternion);
    }
    camera.position.copy(ship.position);
    camera.quaternion.copy(ship.quaternion);
    showMission("МИССИЯ: ПРОВЕРИТЬ ЭКРАНЫ И ПРИЗЕМЛИТЬСЯ НА ONICSS");
    setStatus("ROOM 1 · ДВА КРУГА ЗАКРЫТЫ");
  }

  function playRaceCutscene(mode) {
    const url = mode === "enter"
      ? (config.capdoorVideo || assetUrl("capdoor.mp4") || assetUrl("portal2.mp4"))
      : (assetUrl("portal1.mp4") || assetUrl("portal2.mp4") || config.capdoorVideo);
    const finish = () => {
      transitionBusy = false;
      transitionLoading = false;
      if (transitionRoot) {
        transitionRoot.classList.remove("ready");
        transitionRoot.hidden = true;
      }
      if (transitionVideo) {
        transitionVideo.onended = null;
        transitionVideo.onerror = null;
        transitionVideo.pause();
        transitionVideo.removeAttribute("src");
        transitionVideo.load();
      }
      if (mode === "enter") placeOnSlipstream();
      else returnFromSlipstream();
    };
    if (!url || !transitionVideo || !transitionRoot) {
      finish();
      return;
    }
    transitionBusy = true;
    transitionLoading = true;
    race.busy = true;
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    transitionRoot.hidden = true;
    transitionVideo.style.opacity = "0";
    transitionVideo.muted = true;
    transitionVideo.playsInline = true;
    transitionVideo.onended = finish;
    transitionVideo.onerror = finish;
    transitionVideo.onloadeddata = () => {
      transitionLoading = false;
      transitionRoot.hidden = false;
      transitionRoot.classList.add("ready");
      transitionVideo.style.opacity = "1";
      const play = transitionVideo.play();
      if (play && play.catch) play.catch(() => finish());
    };
    if (transitionLabel) {
      transitionLabel.textContent = mode === "enter" ? "CAPDOOR · SLIPSTREAM" : "SLIPSTREAM · ROOM 1";
    }
    transitionVideo.src = url;
    transitionVideo.load();
  }

  function beginRaceCutscene() {
    if (race.active || race.busy || transitionBusy) return;
    if (race.parent) buildRoom0Labyrinth(race.parent);
    playRaceCutscene("enter");
  }

  function finishRace() {
    if (!race.active || race.busy) return;
    if (race.laps >= race.needed) window.BCMCalicoVoyageCore?.recordFirstWin?.("room0");
    playRaceCutscene("return");
  }

  function collideRoom0Labyrinth() {
    if (race.active) constrainRace();
    return false;
  }

  function isInsideCorridor(position) {
    if (!position) return false;
    const inCorridorXY =
      Math.abs(position.x) <= 5.3 &&
      Math.abs(position.y) <= 3.2;
    if (!inCorridorXY) return false;

    const room1 = position.z > -24.5 && position.z <= 5.45;
    const room2 = position.z >= -84.5 && position.z < -47.46;
    return room1 || room2;
  }

  function updateBacksideVisibility() {
    // The photoli shell stays hidden only inside a corridor. Outside, in the
    // cavity between that corridor and the shell, and in open space, it shows.
    const exterior = !!(ship.position) && !isInsideCorridor(ship.position);

    if (backside.group) {
      const wasVisible = backside.group.visible;
      backside.group.visible = exterior;

      // The shell may stay hidden for minutes while the player is inside.
      // Re-stagger the timers on entry so every overdue panel does not change at once.
      if (exterior && !wasVisible) {
        const now = performance.now();
        backside.panels.forEach((item, index) => {
          item.nextAt = now + 800 + (index % 16) * 35 + Math.random() * 1600;
        });
      }
    }
  }

  function randomizeBackside(now) {
    const materials = backside.materials || [];
    if (!backside.panels.length || !materials.length) return;

    backside.panels.forEach((item) => {
      const material = materials[Math.floor(Math.random() * materials.length)];
      item.mesh.material = material;
      item.material = material;
      item.nextAt = now + 800 + Math.random() * 2200;
    });

    backside.nextAt = now + 250;
  }

  function applyBacksideDoorPose(panel) {
    const mesh = panel && panel.mesh;
    if (!mesh || !panel.doorEligible) return;
    const p = Math.max(0, Math.min(1, panel.doorProgress || 0));
    mesh.position.set(panel.base.x, panel.base.y, panel.base.z);
    mesh.scale.set(1, 1, 1);
    if (panel.doorStyle === "slide") {
      mesh.position[panel.normalAxis] += panel.normalSign * 7.2 * p;
    } else if (panel.doorStyle === "wipe") {
      // Retract the leaf while wiping it toward the outside of the hull.
      mesh.scale.y = Math.max(0.025, 1 - p);
      mesh.position[panel.normalAxis] += panel.normalSign * 3.8 * p;
    } else {
      // Photoli iris: contract the panel in both dimensions and pull it off-plane.
      const scale = Math.max(0.018, 1 - p);
      mesh.scale.set(scale, scale, 1);
      mesh.position[panel.normalAxis] += panel.normalSign * 0.65 * p;
    }
  }

  function updateBacksideDoors(dt, now) {
    const styles = ["slide", "wipe", "iris"];
    const openRange = 12.0;
    const closeRange = 14.5;
    const footprintPadding = 0.9;

    backside.panels.forEach((panel) => {
      if (!panel.doorEligible) return;
      const axis = panel.normalAxis;
      const tangentA = panel.tangentA;
      const tangentB = panel.tangentB;
      if (!axis || !tangentA || !tangentB) return;

      // Every backside* shell tile is a real proximity door. Open neighboring
      // tiles too, so a ship can pass a seam between texture panels.
      const position = ship.position;
      const distance = Math.abs(position[axis] - panel.base[axis]);
      const footprint =
        Math.abs(position[tangentA] - panel.base[tangentA]) <= panel.halfA + footprintPadding &&
        Math.abs(position[tangentB] - panel.base[tangentB]) <= panel.halfB + footprintPadding;
      // Hysteresis: an open leaf stays open through the wider exit band.
      // A closing leaf still reverses immediately at the entry threshold.
      const heldOpen = panel.doorState === "OPEN" || panel.doorState === "OPENING";
      const wantsOpen = distance <= (heldOpen ? closeRange : openRange) && footprint;

      if (wantsOpen && panel.doorState === "CLOSED") {
        panel.doorStyle = styles[Math.floor(Math.random() * styles.length)];
        panel.doorDuration = 0.24;
        panel.doorState = "OPENING";
      } else if (wantsOpen && panel.doorState === "CLOSING") {
        // Reverse the same door animation if the ship turns back toward it.
        panel.doorDuration = 0.24;
        panel.doorState = "OPENING";
      } else if (!wantsOpen && (panel.doorState === "OPEN" || panel.doorState === "OPENING")) {
        panel.doorDuration = 0.28;
        panel.doorState = "CLOSING";
      }

      if (panel.doorState === "OPENING") {
        panel.doorProgress = Math.min(1, panel.doorProgress + dt / panel.doorDuration);
        if (panel.doorProgress >= 1) panel.doorState = "OPEN";
      } else if (panel.doorState === "CLOSING") {
        panel.doorProgress = Math.max(0, panel.doorProgress - dt / panel.doorDuration);
        if (panel.doorProgress <= 0) panel.doorState = "CLOSED";
      }
      applyBacksideDoorPose(panel);
    });
  }

  function updateBacksideCamouflage(now) {
    const materials = backside.materials || [];
    if (!backside.group || !backside.group.visible ||
        !backside.panels.length || !materials.length) return;

    backside.panels.forEach((item) => {
      if (!item.nextAt || now < item.nextAt) return;

      // Choose a different loaded-pool entry whenever possible so a timer tick
      // actually changes the panel instead of occasionally reselecting its texture.
      let material = materials[Math.floor(Math.random() * materials.length)];
      if (materials.length > 1 && material === item.material) {
        const current = materials.indexOf(item.material);
        let offset = 1 + Math.floor(Math.random() * (materials.length - 1));
        if (current < 0) offset = 1;
        material = materials[(Math.max(0, current) + offset) % materials.length];
      }
      if (item.mesh.material !== material) item.mesh.material = material;
      item.material = material;
      item.nextAt = now + 800 + Math.random() * 2200;
    });
  }

  function buildSpaceSatellite(parent) {
    const group = new THREE.Group();
    group.name = "space-satellite";
    group.position.set(0, 0, -155);
    group.visible = false;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x4b5662,
      metalness: 0.82,
      roughness: 0.3
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x18212b,
      metalness: 0.72,
      roughness: 0.26
    });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0x9bd9ff });
    const beaconRed = new THREE.MeshBasicMaterial({ color: 0xff3344 });
    const dockingMat = new THREE.MeshBasicMaterial({ color: 0xdbeeff });

    // Existing docking sphere: keep the geometry and station placement unchanged.
    // Only replace its material with the newly added OniStation.png texture.
    const stationMaterial = textured("OniStation.png", 0x18212b);
    const stationSphere = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 24, 16),
      stationMaterial
    );
    stationSphere.name = "oni-station-docking-sphere";
    stationSphere.userData.dockingRadius = 4.4;
    group.add(stationSphere);
    spaceSatellite.stationMesh = stationSphere;

    const spine = new THREE.Mesh(
      new THREE.CylinderGeometry(2.25, 2.7, 18, 12),
      frameMat
    );
    spine.rotation.x = Math.PI / 2;
    group.add(spine);

    group.add(new THREE.Mesh(
      new THREE.TorusGeometry(9.5, 0.55, 8, 36),
      frameMat
    ));
    group.add(new THREE.Mesh(
      new THREE.TorusGeometry(24, 0.8, 8, 56),
      frameMat
    ));

    [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((angle, index) => {
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 2.0, 12),
        frameMat
      );
      arm.position.set(Math.cos(angle) * 8.8, Math.sin(angle) * 8.8, 0);
      arm.rotation.z = angle + Math.PI / 2;
      group.add(arm);

      const bay = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 3.4, 4.5),
        darkMat
      );
      bay.position.set(Math.cos(angle) * 15.5, Math.sin(angle) * 15.5, 0);
      bay.rotation.z = angle;
      group.add(bay);

      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.22, 0.22),
        dockingMat
      );
      marker.position.set(Math.cos(angle) * 18.0, Math.sin(angle) * 18.0, 0);
      marker.rotation.z = angle;
      group.add(marker);

      const nav = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 8, 6),
        index % 2 ? beaconRed : lightMat
      );
      nav.position.set(Math.cos(angle) * 25.1, Math.sin(angle) * 25.1, 0);
      group.add(nav);
    });

    [-1, 1].forEach((side) => {
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 4.6, 8.5),
        darkMat
      );
      tower.position.set(0, 0, side * 11.5);
      group.add(tower);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 8, 6),
        beaconRed
      );
      beacon.position.set(0, 0, side * 16.2);
      group.add(beacon);
    });

    const namePlate = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 0.28, 0.22),
      lightMat
    );
    namePlate.position.set(0, -5.4, 0);
    group.add(namePlate);

    // Keep the distant ONICSS as its real onicss.mp4 video plane.
    // Do not draw a duplicate static OniStation.png sphere.
    spacePlanet.mesh = null;

    parent.add(group);
    spaceSatellite.group = group;
    buildSpaceTraffic(group);
    // Owner 24.11.2026: "у ONI CSS опять кто-то испортил спутник текстурой фиолетовой планеты… ONI CSS как
    // планета со станцией была самодостаточна" — the start sector keeps its own look (no sector dress).

    const starGeometry = new THREE.BufferGeometry();
    const starPoints = [];
    for (let i = 0; i < 420; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 55 + Math.random() * 150;
      const z = -70 - Math.random() * 220;
      starPoints.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
    }
    starGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(starPoints, 3)
    );
    const starField = new THREE.Points(
      starGeometry,
      new THREE.PointsMaterial({
        color: 0xbcd8ff,
        size: 0.55,
        transparent: true,
        opacity: 0.7
      })
    );
    starField.name = "deep-space-starfield";
    starField.visible = false;
    parent.add(starField);
    spaceSatellite.stars = starField;
  }

  // Space traffic around ONI CSS (owner 23.11.2026: "в космосе у некоторых кораблей должна
  // быть жизнь, ну кто-то прилетает, кто-то улетает"; WORK LOCK #144). fleet-motion.js moves
  // a few non-player ships: they arrive from the edge, hold at a berth by the station and
  // depart. A LOCAL SIMULATION for the look of space — never a real SAGE fleet movement.
  const spaceTraffic = { fleet: null, group: null, pivots: [] };
  const TRAFFIC_SHIP_IDS = ["opal", "solos", "scud", "mik"];

  function buildSpaceTraffic(stationGroup) {
    if (!window.BCMFleetMotion || !stationGroup || spaceTraffic.fleet) return;
    const trafficGroup = new THREE.Group();
    trafficGroup.name = "space-traffic";
    trafficGroup.userData.localSimulation = true;
    stationGroup.add(trafficGroup);
    const seed = (Number(window.BCMMiniSimSession && window.BCMMiniSimSession.sessionSeed) >>> 0) || 7;
    spaceTraffic.fleet = window.BCMFleetMotion.create({ seed, count: TRAFFIC_SHIP_IDS.length, spawnRadius: 150, maxSpeed: 20 });
    spaceTraffic.group = trafficGroup;
    spaceTraffic.pivots = TRAFFIC_SHIP_IDS.map((id, index) => {
      const pivot = new THREE.Group();
      pivot.name = "space-traffic-" + id;
      pivot.visible = false;
      pivot.userData.loaded = false;
      trafficGroup.add(pivot);
      return pivot;
    });
    const load = (Loader) => {
      TRAFFIC_SHIP_IDS.forEach((id, index) => {
        const spec = FLIGHT_SHIPS.find((item) => item.id === id);
        const url = spec && assetUrl(spec.file);
        if (!url) return;
        new Loader().load(url, (gltf) => {
          const hull = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
          const pivot = spaceTraffic.pivots[index];
          if (!hull || !pivot || spaceTraffic.group !== trafficGroup) return;
          aimFlightNose(hull, catalogNose(spec.file));
          hull.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(hull);
          const size = box.getSize(new THREE.Vector3());
          hull.scale.multiplyScalar((spec.length || 12) * 0.7 / Math.max(size.x, size.z, 0.001));
          hull.updateMatrixWorld(true);
          const centre = new THREE.Box3().setFromObject(hull).getCenter(new THREE.Vector3());
          hull.position.sub(centre);
          pivot.add(hull);
          pivot.userData.loaded = true;
        }, undefined, () => console.warn("BCM space traffic: ship model failed", spec.file));
      });
    };
    // The GLTF loader is shared with the ship yard; wait for it if it is not there yet.
    let tries = 0;
    const waitLoader = () => {
      if (spaceTraffic.group !== trafficGroup) return;
      if (window.THREE && window.THREE.GLTFLoader) { load(window.THREE.GLTFLoader); return; }
      tries += 1;
      if (tries < 60) window.setTimeout(waitLoader, 500);
    };
    waitLoader();
  }

  function updateSpaceTraffic(dt) {
    const fleet = spaceTraffic.fleet;
    const group = spaceTraffic.group;
    if (!fleet || !group || !group.parent) return;
    const local = group.worldToLocal(ship.position.clone());
    const poses = fleet.step(dt, { avoid: { x: local.x, y: local.y, z: local.z, r: 14 } });
    poses.forEach((pose, index) => {
      const pivot = spaceTraffic.pivots[index];
      if (!pivot) return;
      pivot.visible = !!(pose.visible && pivot.userData.loaded);
      pivot.position.set(pose.x, pose.y, pose.z);
      pivot.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
      pivot.userData.trafficState = pose.state;
    });
  }

  // Station contracts (galia-quests.js): how far the ship is from this sector's star base.
  const contractBases = { id: null, list: [] };
  function updateGaliaContracts() {
    const quests = window.BCMGaliaQuests;
    if (!quests || !scene || !ship.position) return;
    const lookId = window.BCMSectorLook ? window.BCMSectorLook.current() : null;
    if (contractBases.id !== lookId) {
      contractBases.id = lookId;
      contractBases.list = [];
      if (lookId) scene.traverse((obj) => { if (obj.name === "star-base") contractBases.list.push(obj); });
    }
    let baseDistance = Infinity;
    const p = new THREE.Vector3();
    contractBases.list.forEach((base) => {
      base.getWorldPosition(p);
      baseDistance = Math.min(baseDistance, p.distanceTo(ship.position));
    });
    window.BCMGaliaQuests.tick({ sector: lookId, baseDistance });
  }

  function updateSpaceSatelliteVisibility() {
    const zone = ship.position ? getSpaceZone(ship.position.z) : "ROOM1";
    const visible = zone === "ROOM2" || zone === "DEEP_SPACE";
    if (spaceSatellite.group) spaceSatellite.group.visible = visible;
    if (spaceSatellite.stars) spaceSatellite.stars.visible = visible;
    if (spacePlanet.mesh) spacePlanet.mesh.visible = visible;
    spaceSatellite.visible = visible;
    spacePlanet.visible = visible;
  }

  function buildWorld() {
    const world = new THREE.Group();
    world.userData.labyrinthSeed = labyrinthSeed;

    buildRoom(world, {
      z: -10, w: 12, len: 28, h: 8,
      floor: "wall1.png",
      floorVariants: ["wall1.png", "wall2.png"],
      ceiling: "roof.png",
      ceilingVariants: ["roof.png", "roof1.png", "roof3.png"],
      left: "wall3.png",
      leftVariants: ["wall3.png", "wall4.png", "wall5.png"],
      right: false,
      cornerVariants: ["roofa.png", "roofa1.png", "roofa2.png"],
      floorColor: 0x46505b, ceilingColor: 0x8b9198,
      leftColor: 0x3b444f, rightColor: 0x343d47
    });
    buildRoom(world, {
      z: -66, w: 12, len: 34, h: 8,
      floor: "wall2.png",
      ceiling: "roof1.png",
      left: "wall5.png",
      right: "wall1.png",
      cornerVariants: ["roofa.png", "roofa1.png", "roofa2.png"],
      deferTextures: true,
      eagerLeftTexture: true,
      floorColor: 0x343d48, ceilingColor: 0x7c838c,
      leftColor: 0x48535e, rightColor: 0x3a444f
    });

    // Room 1 stays unchanged. Room 0 is a separate seeded labyrinth that starts
    // behind the capdoor area at z=-1 and continues toward negative Z.
    buildRoom0Labyrinth(world);

    // BLACK HOLE and Deep Space are real open 3D volumes.
    // There is no finite black-hole box and no hidden visual boundary.
    buildStarbaseExterior(world);
    buildSpaceSatellite(world);

    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.4, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xf4f4f4 })
    );
    dock.position.set(0, 0, -36);
    dock.name = "dock-target";
    world.add(dock);
    portal.dock = dock;

    const frame = new THREE.MeshStandardMaterial({ color: 0x242a32, metalness: 0.7, roughness: 0.4 });

    const group = new THREE.Group();
    group.position.set(0, 0, -22);
    box(group, 0, 3.45, 0, 11.8, 0.45, 0.7, frame);
    box(group, 0, -3.45, 0, 11.8, 0.45, 0.7, frame);
    box(group, -5.9, 0, 0, 0.45, 6.8, 0.7, frame);
    box(group, 5.9, 0, 0, 0.45, 6.8, 0.7, frame);
    const dmat = textured("door2.png", 0xffffff);
    door.leaf = plane(group, 0, 0, -0.35, 11.6, 6.8, 0, 0, 0, dmat);
    door.left = door.leaf;
    door.right = null;
    scene.add(group);
    door.mesh = group;

    const returnGroup = new THREE.Group();
    returnGroup.position.set(0, 0, -27.2);
    box(returnGroup, 0, 3.45, 0, 11.8, 0.45, 0.7, frame);
    box(returnGroup, 0, -3.45, 0, 11.8, 0.45, 0.7, frame);
    box(returnGroup, -5.9, 0, 0, 0.45, 6.8, 0.7, frame);
    box(returnGroup, 5.9, 0, 0, 0.45, 6.8, 0.7, frame);
    const rmat = textured("door3.png", 0xffffff);
    returnDoor.leaf = plane(returnGroup, 0, 0, 0.35, 11.6, 6.8, 0, Math.PI, 0, rmat);
    returnDoor.left = returnDoor.leaf;
    returnDoor.right = null;
    scene.add(returnGroup);
    returnDoor.mesh = returnGroup;

    const pgroup = new THREE.Group();
    pgroup.position.set(0, 0, portal.z);
    const pmatFront = textured("portal.png", 0x88aacc, THREE.FrontSide);
    const pmatBack = textured("portal2.png", 0x88aacc, THREE.FrontSide);
    portal.mesh = plane(pgroup, 0, 0, 0.01, 11.8, 7.0, 0, 0, 0, pmatFront);
    portal.backMesh = plane(pgroup, 0, 0, -0.01, 11.8, 7.0, 0, Math.PI, 0, pmatBack);
    scene.add(pgroup);

    const videoZones = Array.isArray(config.spaceVideoZones) ? config.spaceVideoZones : [];
    videoZones.forEach((zone, index) => {
      if (!zone || !zone.url) return;
      const video = document.createElement("video");
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.defaultMuted = true;
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      video.loop = true;
      video.playsInline = true;
      video.preload = "none";
      try { video.fetchPriority = "low"; } catch (e) {}
      video.volume = 0;

      const texture = new THREE.VideoTexture(video);
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      if ("encoding" in texture && THREE.sRGBEncoding !== undefined) {
        texture.encoding = THREE.sRGBEncoding;
      }

      const material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false
      });
      material.color.setRGB(1.14, 1.14, 1.14);
      // ONICSS keeps a real station image under its video until a decoded frame
      // is actually playing, so slow media or an error never exposes a black orb.
      // ONICSS displays its actual paused video frame at distance.
      const posterMaterial = null;

      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(zone.width || 5.8, zone.height || 3.4),
        material
      );
      mesh.position.set(zone.x || 0, zone.y || 0, zone.z || -36);
      mesh.name = "space-video-zone-" + index;
      // The ONICSS picture is a flat video. Turn it toward the ship so a
      // side approach still shows the face, and keep a real sphere beside it.
      if (zone.towerGate) {
        mesh.userData.facePlayer = true;
        const companion = new THREE.Mesh(
          new THREE.SphereGeometry(3.15, 28, 20),
          textured("OniStation.png", 0x9ec4d4)
        );
        companion.name = "onicss-companion-sphere";
        companion.position.set((zone.x || 0) + 5.6, (zone.y || 0) + 1.4, (Number(zone.z) || -260) + 8);
        // Cold limb light keeps the dark station texture legible against space.
        // Both the shell and docking bands travel and hide with the ONI sphere.
        const limb = new THREE.Mesh(companion.geometry, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          vertexShader: `
            varying float rim;
            void main() {
              vec4 eye = modelViewMatrix * vec4(position, 1.0);
              rim = 1.0 - clamp(dot(normalize(normalMatrix * normal), normalize(-eye.xyz)), 0.0, 1.0);
              gl_Position = projectionMatrix * eye;
            }`,
          fragmentShader: `
            varying float rim;
            void main() {
              gl_FragColor = vec4(mix(vec3(0.16,0.24,0.68), vec3(0.2,1.,1.), rim), 0.20 + rim * rim);
            }`
        }));
        limb.name = "onicss-limb";
        companion.add(limb);
        companion.rotation.z = -0.38;
        for (const sign of [-1, 1]) {
          const band = new THREE.Mesh(
            new THREE.TorusGeometry(3.15, 0.085, 6, 48),
            new THREE.MeshBasicMaterial({ color: sign > 0 ? 0x79fff7 : 0x9586ff, fog: false })
          );
          band.rotation.x = Math.PI / 2;
          band.position.y = sign * 0.72;
          companion.add(band);
        }
        scene.add(companion);
        spacePlanet.mesh = companion;
        spacePlanet.visible = true;
      }
      mesh.renderOrder = 22;
      scene.add(mesh);

      // Keep video requests lazy, but honor the configured approach preload radius.
      const item = {
        el: video,
        texture,
        videoMaterial: material,
        posterMaterial,
        mesh,
        url: zone.url,
        screenId: "space:" + index,
        radius: Number(zone.radius) || 16,
        preloadRadius: Number(zone.preloadRadius) || 0,
        firstFrame: false,
        maxVolume: 1,
        active: false,
        visible: false,
        loaded: false,
        keepLoaded: !!zone.preloadWhenStarted,
        towerGate: !!zone.towerGate,
        distance: 99
      };

      video.addEventListener("loadeddata", () => {
        // A loaded paused frame may show at distance; only "playing" counts
        // as actually visiting the mission screen.
        if (item.towerGate && item.videoMaterial && item.mesh && !item.active) {
          item.mesh.material = item.videoMaterial;
          try { video.pause(); } catch (e) {}
        }
      });
      video.addEventListener("playing", () => {
        item.firstFrame = true;
        markMissionScreenActive(item.screenId);
        if (item.videoMaterial && item.mesh) item.mesh.material = item.videoMaterial;
      });
      registerMissionScreen(item.screenId, !item.towerGate);
      video.addEventListener("loadedmetadata", () => {
        if (!item.mesh || !video.videoWidth || !video.videoHeight) return;
        const mobileSize = window.matchMedia && window.matchMedia("(pointer: coarse) and (orientation: landscape)").matches
          ? 1.80
          : 1;
        const maxW = (zone.maxWidth || 6.8) * mobileSize;
        const maxH = (zone.maxHeight || 4.4) * mobileSize;
        const aspect = video.videoWidth / video.videoHeight;
        let w = maxW;
        let h = w / aspect;
        if (h > maxH) {
          h = maxH;
          w = h * aspect;
        }
        item.mesh.geometry.dispose();
        item.mesh.geometry = new THREE.PlaneGeometry(w, h);
      });

      video.addEventListener("error", () => {
        item.active = false;
        item.visible = false;
        item.firstFrame = false;
        if (item.posterMaterial && item.mesh) item.mesh.material = item.posterMaterial;
      });

      cinema.zones.push(item);
      if (item.towerGate && item.url) {
        // Preload the genuine ONICSS clip early, but leave it paused until the
        // existing proximity/focus logic requests playback.
        video.preload = "auto";
        video.src = item.url;
        video.load();
        item.loaded = true;
      }
    });

    // Room 1 rear wall: personnel animation loads in the background while the player flies around.
    createInteriorVideoPanel({
      url: config.capdoorVideo,
      fallback: "wall1.png",
      x: 0,
      y: 0,
      z: 3.94,
      width: 11.8,
      height: 7.8,
      ry: 0,
      radius: 60,
      preloadRadius: 60,
      preloadWhenStarted: true,
      name: "room1-rear-capdoor"
    });

    // Room 1 right wall: restore the old Wall.mp4 placement.
    // wall1.png is used immediately as the closed-wall fallback while the video decodes.
    createInteriorVideoPanel({
      url: config.room1WallVideo,
      fallback: "wall1.png",
      x: 5.96,
      y: 0,
      z: -10,
      width: 28,
      height: 8,
      ry: -Math.PI / 2,
      radius: 32,
      preloadRadius: 38,
      name: "room1-right-wall-live"
    });

    // Room 2: the filename itself is the placement instruction — doorwallbotright.mp4 stays bottom-right.
    createInteriorVideoPanel({
      url: config.room2RightVideo,
      fallback: "wall1.png",
      x: 5.91,
      y: -2.02,
      z: -52.05,
      width: 5.6935,
      height: 2.94325,
      ry: -Math.PI / 2,
      radius: 24,
      preloadRadius: 420,
      preloadWhenStarted: true,
      name: "room2-right-wall-live-bottom-right"
    });

    scene.add(world);
    markOniHome(world);
    updateRoom0Labyrinth();
    if (status) {
      status.textContent = "LABYRINTH · SCREENS → LAND ON ONICSS · " + labyrinthSeed;
    }
  }

  // BUG-055 (owner 30.11.2026: "есть визуальные баги в соседних системах"): the start rooms, their doors and portal,
  // the station shell, the video panels and the parked yard are ONI CSS's own place. They stand around the origin,
  // where every Warp arrival puts the ship, so the sector look of any other sector hides what carries this mark
  // (sector-look.js). The stars and the ONI station (hidden on its own) are not marked.
  function markOniHome(world) {
    const mark = (obj) => { if (obj) obj.userData.bcmOniHome = true; };
    world.children.forEach((child) => {
      if (child.name !== "deep-space-starfield" && child.name !== "space-satellite") mark(child);
    });
    mark(door.mesh);
    mark(returnDoor.mesh);
    mark(portal.mesh && portal.mesh.parent);
    scene.children.forEach((child) => {
      if (/^(space-video-zone-|room\d|live-wall-video|interior-video-panel)/.test(child.name || "")) mark(child);
    });
  }

  function createInteriorVideoPanel(options) {
    if (!options || !options.url) return null;

    const material = textured(options.fallback || "wall1.png", options.color || 0x46505b, THREE.DoubleSide);
    material.depthTest = true;
    material.depthWrite = false;
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    video.volume = 0;
    try { video.fetchPriority = "low"; } catch (e) {}

    const texture = new THREE.VideoTexture(video);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    if ("encoding" in texture && THREE.sRGBEncoding !== undefined) {
      texture.encoding = THREE.sRGBEncoding;
    }

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(Number(options.width) || 6, Number(options.height) || 4),
      material
    );
    mesh.position.set(
      Number(options.x) || 0,
      Number(options.y) || 0,
      Number(options.z) || 0
    );
    mesh.rotation.set(
      Number(options.rx) || 0,
      Number(options.ry) || 0,
      Number(options.rz) || 0
    );
    mesh.name = options.name || "interior-video-panel";
    mesh.renderOrder = Number(options.renderOrder) || 20;
    scene.add(mesh);

    const item = {
      el: video,
      texture,
      material,
      mesh,
      screenId: "interior:" + String(options.name || mesh.name),
      url: options.url,
      radius: Number(options.radius) || 20,
      preloadRadius: Number(options.preloadRadius) || 99,
      preloadWhenStarted: !!options.preloadWhenStarted,
      // The panel's own picture (wall1.png etc.), put back when the video is unloaded (owner 30.11.2026: a black
      // square on the screen after flying away).
      fallbackMap: material.map,
      fallbackColor: material.color.getHex(),
      loaded: false,
      ready: false,
      active: false,
      error: false,
      distance: 99
    };

    const reveal = () => {
      if (item.ready || item.error) return;
      item.ready = true;
      // The picture may have loaded after the panel was made: remember the one shown now.
      if (material.map !== texture) { item.fallbackMap = material.map; item.fallbackColor = material.color.getHex(); }
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    };

    video.addEventListener("loadeddata", reveal);
    video.addEventListener("canplay", reveal);
    video.addEventListener("error", () => {
      item.error = true;
      item.active = false;
    });

    liveInterior.push(item);
    registerMissionScreen(item.screenId, true);
    video.addEventListener("playing", () => markMissionScreenActive(item.screenId));
    return item;
  }

  function preloadInteriorVideo(item) {
    if (!item || !item.el || item.loaded || !item.url) return;
    item.el.src = item.url;
    item.el.load();
    item.loaded = true;
  }

  function updateLiveInterior() {
    liveInterior.forEach((item) => {
      if (!item.el || !item.mesh) return;

      item.distance = item.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(ship.position);
      const visible = running &&
        !transitionBusy &&
        !settings.open &&
        item.distance <= item.radius;

      if (visible) {
        preloadInteriorVideo(item);
        if (item.el.paused) {
          const p = item.el.play();
          if (p && p.catch) p.catch(() => {});
        }
        item.active = true;
      } else {
        if (!item.el.paused) item.el.pause();
        item.active = false;

        if (!keepLoadedMedia && item.loaded && item.distance > Math.max(item.radius * 1.35, item.preloadRadius)) {
          item.el.pause();
          item.el.removeAttribute("src");
          item.el.load();
          item.loaded = false;
          item.ready = false;
          // Without its video the panel shows its own picture again, not an empty (black) video.
          item.material.map = item.fallbackMap || null;
          item.material.color.setHex(item.fallbackColor != null ? item.fallbackColor : 0x46505b);
          item.material.needsUpdate = true;
        }
      }
    });
  }

  function warmInteriorVideo(item) {
    if (!item || !item.url) return;
    // Warm only the decoder/source. It stays paused until visible.
    preloadInteriorVideo(item);
  }

  function pauseInteriorVideos() {
    liveInterior.forEach((item) => {
      if (!item.el) return;
      item.el.pause();
      item.active = false;
    });
  }

  function createLiveWall() {
    if (liveWall.mesh) return;
    const cfg = config.liveWall || {};
    if (!cfg.url) return;

    const fallbackUrl = cfg.fallback || assetUrl("wall1.png");
    const fallbackMaterial = new THREE.MeshBasicMaterial({
      color: 0x46505b,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false
    });

    if (fallbackUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const tex = new THREE.Texture(img);
        applyTex(tex);
        fallbackMaterial.map = tex;
        fallbackMaterial.color.set(0xffffff);
        fallbackMaterial.needsUpdate = true;
      };
      img.src = fallbackUrl;
    }

    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.volume = 0;
    video.src = cfg.url;

    const texture = new THREE.VideoTexture(video);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    if ("encoding" in texture && THREE.sRGBEncoding !== undefined) {
      texture.encoding = THREE.sRGBEncoding;
    }

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(Number(cfg.width) || 28, Number(cfg.height) || 8),
      fallbackMaterial
    );
    mesh.position.set(
      Number(cfg.x) || 6.01,
      Number(cfg.y) || 0,
      Number(cfg.z) || -10
    );
    mesh.rotation.y = Number(cfg.rotationY) || 0;
    mesh.name = "live-wall-video";
    mesh.renderOrder = 21;
    scene.add(mesh);

    liveWall.el = video;
    liveWall.screenId = "live-wall";
    registerMissionScreen(liveWall.screenId, true);
    video.addEventListener("playing", () => markMissionScreenActive(liveWall.screenId));
    liveWall.texture = texture;
    liveWall.mesh = mesh;
    liveWall.material = fallbackMaterial;
    liveWall.url = cfg.url;
    liveWall.fallbackUrl = fallbackUrl || "";
    liveWall.radius = Number(cfg.radius) || 24;

    const revealFirstFrame = () => {
      if (liveWall.ready || liveWall.error) return;
      liveWall.ready = true;
      fallbackMaterial.map = texture;
      fallbackMaterial.color.set(0xffffff);
      fallbackMaterial.needsUpdate = true;
      liveWall.active = !video.paused;
      if (!running) {
        video.pause();
        liveWall.primed = true;
      }
    };

    video.addEventListener("loadeddata", revealFirstFrame);
    video.addEventListener("canplay", revealFirstFrame);
    video.addEventListener("error", () => {
      liveWall.error = true;
      liveWall.active = false;
    });

    // Prime decoding early; until the first decoded frame the fallback image remains visible.
    video.load();
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  function liveWallOnScreen() {
    if (!liveWall.mesh || !camera) return false;

    const wallPos = liveWall.mesh.getWorldPosition(new THREE.Vector3());
    const toCamera = camera.position.clone().sub(wallPos).normalize();
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(liveWall.mesh.quaternion);
    const facingWall = normal.dot(toCamera);

    const viewDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const toWall = wallPos.clone().sub(camera.position).normalize();
    const lookAtWall = viewDir.dot(toWall);

    return facingWall > 0.12 && lookAtWall > 0.12 && zoneIsOnScreen({ mesh: liveWall.mesh });
  }

  function updateLiveWall() {
    if (!liveWall.el || !liveWall.mesh) return;

    liveWall.distance = liveWall.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(ship.position);
    const visible = running &&
      !transitionBusy &&
      !settings.open &&
      liveWall.distance <= liveWall.radius &&
      liveWallOnScreen();

    if (visible) {
      if (liveWall.ready && liveWall.el.paused) {
        const p = liveWall.el.play();
        if (p && p.catch) p.catch(() => {});
      }
      liveWall.active = true;
    } else {
      if (!liveWall.el.paused) liveWall.el.pause();
      liveWall.active = false;
    }

    if (interaction && liveWall.ready && visible) {
      interaction.textContent = "LIVE WALL · " + Math.round(Math.max(0, 100 - (liveWall.distance / liveWall.radius) * 100)) + "%";
    }
  }

  function applyDoorUnit(unit, p) {
    const leaf = unit.leaf || unit.left;
    if (!leaf) return;
    const t = Math.max(0, Math.min(1, p));
    const baseZ = unit === returnDoor ? 0.35 : -0.35;
    leaf.position.set(0, 0, baseZ);
    leaf.scale.set(1, 1, 1);

    // One full-width textured door leaf. It can slide, wipe upward, or disappear
    // toward the center, but it is never split into two visible doors.
    if (unit.style === "iris") {
      const sc = Math.max(0.02, 1 - t);
      leaf.scale.set(sc, sc, 1);
    } else if (unit.style === "wipe") {
      leaf.position.y = 6.8 * t;
    } else {
      leaf.position.x = -11.8 * t;
    }
  }

  function openDoor(reason) {
    if (door.state !== "CLOSED" && door.state !== "CLOSING") return;
    if (door.state === "CLOSED") door.style = ["slide", "wipe", "iris"][Math.floor(Math.random() * 3)];
    door.state = "OPENING";
    door.away = 0;
    setStatus((reason === "REMOTE" ? "DOOR REMOTE · " : "DOOR OPEN · ") + door.style);
  }

  function updateDoorUnit(unit, dt, label) {
    if (!unit.mesh) return;
    const dist = unit.mesh.position.distanceTo(ship.position);
    const to = unit.mesh.position.clone().sub(ship.position);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
    const facing = to.length() ? fwd.dot(to.normalize()) : -1;

    let shouldOpen = false;
    if (unit === returnDoor) {
      // Return gate opens only when approached from Room 2 / back side.
      shouldOpen = ship.position.z < unit.mesh.position.z + 0.5 && dist < 8;
    } else {
      // First gate keeps the original facing requirement.
      shouldOpen = dist < 8 && facing > 0.7;
    }

    if (unit.state === "CLOSED" && shouldOpen) {
      unit.style = ["slide", "wipe", "iris"][Math.floor(Math.random() * 3)];
      unit.state = "OPENING";
      unit.progress = 0;
      unit.away = 0;
      setStatus(label + " · " + unit.style);
    }

    if (unit.state === "CLOSING" && (shouldOpen || dist <= 5)) {
      // Preserve the current style and progress; do not snap or close on a ship.
      unit.state = "OPENING";
      unit.away = 0;
    }

    if (unit.state === "OPENING") {
      unit.progress = Math.min(1, unit.progress + dt * unit.speed);
      applyDoorUnit(unit, unit.progress);
      if (unit.progress >= 1) unit.state = "OPEN";
    }

    if (unit.state === "OPEN") {
      if (!shouldOpen && dist > 5) {
        unit.away += dt;
        if (unit.away >= 4) unit.state = "CLOSING";
      } else {
        unit.away = 0;
      }
    }

    if (unit.state === "CLOSING") {
      unit.progress = Math.max(0, unit.progress - dt * unit.speed);
      applyDoorUnit(unit, unit.progress);
      if (unit.progress <= 0) {
        unit.state = "CLOSED";
        unit.away = 0;
      }
    }
  }

  function updateDoor(dt) {
    updateDoorUnit(door, dt, "DOOR OPEN");
    updateDoorUnit(returnDoor, dt, "RETURN GATE");
  }

  function ensureTowerCssLoaded() {
    if (towerPreload.cssLoaded || !config.towerCssUrl) return;
    if (document.querySelector('link[data-bcm-tower-preload-css="1"]')) {
      towerPreload.cssLoaded = true;
      return;
    }
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "style";
    link.href = config.towerCssUrl;
    link.dataset.bcmTowerPreloadCss = "1";
    document.head.appendChild(link);
    towerPreload.cssLoaded = true;
  }

  function ensureTowerJsLoaded() {
    if (window.BCMTowerAPI && typeof window.BCMTowerAPI.beginLanding === "function") return Promise.resolve(true);
    if (towerPreload.jsPromise) return towerPreload.jsPromise;
    if (!config.towerJsUrl) return Promise.resolve(false);

    // WordPress may already have inserted Tower.js but its async request may
    // not have executed yet. Do not mistake the presence of a script element
    // for a usable Tower API; leave the Mini-Sim live while it finishes.
    const wanted = new URL(config.towerJsUrl, document.baseURI);
    const existing = [...document.scripts].find((script) => {
      try { return new URL(script.src, document.baseURI).pathname === wanted.pathname; }
      catch (e) { return false; }
    });

    towerPreload.jsPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        resolve(!!ok);
      };
      const pollApi = () => {
        if (window.BCMTowerAPI && typeof window.BCMTowerAPI.beginLanding === "function") {
          finish(true);
          return;
        }
        if (performance.now() >= deadline) {
          finish(false);
          return;
        }
        window.setTimeout(pollApi, 100);
      };
      const deadline = performance.now() + 7000;

      if (existing) {
        existing.addEventListener("load", pollApi, { once: true });
        existing.addEventListener("error", () => finish(false), { once: true });
        pollApi();
        return;
      }

      const script = document.createElement("script");
      script.src = config.towerJsUrl;
      script.async = true;
      script.onload = pollApi;
      script.onerror = () => finish(false);
      document.head.appendChild(script);
      pollApi();
    });
    return towerPreload.jsPromise;
  }

  function preloadTowerApproach() {
    if (towerPreload.started) return;
    towerPreload.started = true;
    ensureTowerCssLoaded();

    // ONICSS is intentionally loaded only as the player approaches it, not
    // while building Room 1. Reuse the actual video zone element.
    const gate = getTowerGateZone();
    if (gate && gate.el && !gate.loaded && gate.url) {
      try {
        gate.el.preload = "auto";
        gate.el.fetchPriority = "auto";
      } catch (e) {}
      gate.el.src = gate.url;
      gate.el.load();
      gate.loaded = true;
    }

    const scriptReady = ensureTowerJsLoaded();
    if (window.BCMTowerAPI && typeof window.BCMTowerAPI.preloadLanding === "function") {
      window.BCMTowerAPI.preloadLanding();
    } else {
      Promise.resolve(scriptReady).then((ready) => {
        if (ready && window.BCMTowerAPI && typeof window.BCMTowerAPI.preloadLanding === "function") {
          window.BCMTowerAPI.preloadLanding();
        }
      });
    }
    if (status) setStatus("DEEP SPACE · TOWER PRELOAD");
  }

  function updateTowerApproachPreload() {
    if (!ship.position || !config.towerApproach) return;
    const target = config.towerApproach;
    const dx = ship.position.x - Number(target.x || 0);
    const dy = ship.position.y - Number(target.y || 0);
    const dz = ship.position.z - Number(target.z || 0);
    towerPreload.distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const radius = Number(target.preloadRadius) || 120;
    if (towerPreload.distance <= radius) {
      preloadTowerApproach();
    }
  }

  function getTowerGateZone() {
    return cinema.zones.find((zone) => zone && zone.towerGate) || null;
  }

  function meshCoverage(mesh) {
    if (!mesh || !camera) return 0;

    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    center.project(camera);
    if (center.z > 1) return 0;

    const min = new THREE.Vector2(Infinity, Infinity);
    const max = new THREE.Vector2(-Infinity, -Infinity);

    for (let xi = 0; xi <= 1; xi++) {
      for (let yi = 0; yi <= 1; yi++) {
        for (let zi = 0; zi <= 1; zi++) {
          const p = new THREE.Vector3(
            xi ? box.max.x : box.min.x,
            yi ? box.max.y : box.min.y,
            zi ? box.max.z : box.min.z
          );
          p.project(camera);
          min.x = Math.min(min.x, p.x);
          min.y = Math.min(min.y, p.y);
          max.x = Math.max(max.x, p.x);
          max.y = Math.max(max.y, p.y);
        }
      }
    }

    if (!Number.isFinite(min.x) || !Number.isFinite(min.y)) return 0;
    const width = Math.max(0, Math.min(2, max.x) - Math.max(-2, min.x));
    const height = Math.max(0, Math.min(2, max.y) - Math.max(-2, min.y));
    return Math.max(0, Math.min(1, (width * height) / 4));
  }

  function towerGateCoverage() {
    const gate = getTowerGateZone();
    if (!gate || !gate.mesh) return 0;
    return meshCoverage(gate.mesh);
  }

  function towerGateDistance() {
    const gate = getTowerGateZone();
    if (!gate || !gate.mesh || !ship.position) return Infinity;
    return gate.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(ship.position);
  }

  // IDEA-153 A2: one visible next goal in flight. The mission line of the HUD is hidden while flying, so a newcomer saw
  // neither where to go nor how far. The mark stands on the landing; off the frame it waits at the edge with an arrow.
  // x, y: the goal in camera clip space; behind: the goal is behind the camera. Returns pixels and the arrow's turn.
  function goalMarkPlace(x, y, behind, width, height) {
    if (behind) { x = -x; y = -y; }
    const side = Math.min(90, width * 0.24), top = Math.min(170, height * 0.3), bottom = Math.min(110, height * 0.2);
    const px = (x + 1) * width / 2, py = (1 - y) * height / 2;
    if (!behind && px >= side && px <= width - side && py >= top && py <= height - bottom) return { x: px, y: py, off: false, turn: 0 };
    let dx = px - width / 2, dy = py - height / 2;
    if (Math.hypot(dx, dy) < 1) dy = 1;
    const k = Math.min((width / 2 - side) / Math.max(1e-6, Math.abs(dx)),
      (dy < 0 ? height / 2 - top : height / 2 - bottom) / Math.max(1e-6, Math.abs(dy)));
    return { x: width / 2 + dx * k, y: height / 2 + dy * k, off: true, turn: Math.atan2(dy, dx) * 180 / Math.PI };
  }

  // The words of the goal. at: "landing" puts the mark on the landing gate, otherwise the line stands under the top edge.
  function flightGoal(mission, home, landingName, english) {
    if (mission && mission.medusaUnlocked && !home) {
      return { at: "warp", text: english ? "HOME: ONI CSS · WARP" : "ДОМОЙ: ONI CSS · WARP" };
    }
    if (mission && mission.hydrogenUnlocked && !mission.medusaUnlocked) {
      return { at: "warp", text: "HYDROGEN " + (mission.hydrogenCount || 0) + "/3 · WARP" };
    }
    return { at: "landing", text: (english ? "LAND: " : "ПОСАДКА: ") + (landingName || "ONI CSS") };
  }

  // Owner 30.12.2026: "switch these yellow goals off, they annoy me wildly; we have no such importunate, advertising 'go there', least of all yellow ones". Nobody is told where to fly.
  const GOAL_MARKS = false;
  const goalMark = { node: null, arrow: null, label: null, point: null, key: "" };
  function updateGoalMark(gate, distance, hide) {
    if (!GOAL_MARKS) return;
    if (!goalMark.node) {
      const node = document.createElement("div");
      node.className = "bcm-flight-goal";
      node.hidden = true;
      node.innerHTML = '<i class="bcm-flight-goal-ring"></i><i class="bcm-flight-goal-arrow">➤</i><span></span>';
      root.appendChild(node);
      goalMark.node = node;
      goalMark.arrow = node.querySelector(".bcm-flight-goal-arrow");
      goalMark.label = node.querySelector("span");
      goalMark.point = new THREE.Vector3();
    }
    const node = goalMark.node;
    const sector = window.BCMDeepSpaceWarpGetNetFlightSector?.();
    const home = !sector || (sector.x === -40 && sector.y === 30);
    const pad = window.BCMSectorSpace?.landingPad?.();
    const goal = flightGoal(window.BCMWorldMission || worldMission, home, pad?.name?.toUpperCase() || window.BCMSectorLook?.landingLabel?.(), interfaceLanguage === "en");
    if (hide || (goal.at === "landing" && (pad ? pad.landed : !gate?.mesh))) { node.hidden = true; return; }
    const width = root.clientWidth, height = root.clientHeight;
    let place = { x: width / 2, y: Math.min(170, height * 0.3), off: false, turn: 0 }, text = goal.text;
    if (goal.at === "landing") {
      camera.updateMatrixWorld();
      const point = pad ? goalMark.point.copy(pad) : gate.mesh.getWorldPosition(goalMark.point);
      if (pad) distance = point.distanceTo(ship.position);
      point.applyMatrix4(camera.matrixWorldInverse);
      const behind = point.z >= 0;
      point.applyMatrix4(camera.projectionMatrix);
      place = goalMarkPlace(point.x, point.y, behind, width, height);
      text += " · " + Math.round(distance) + (interfaceLanguage === "en" ? " m" : " м");
    }
    node.hidden = false;
    node.dataset.goal = goal.at;
    node.classList.toggle("is-off", place.off);
    node.style.transform = "translate(" + place.x.toFixed(1) + "px," + place.y.toFixed(1) + "px)";
    goalMark.arrow.style.transform = "rotate(" + place.turn.toFixed(0) + "deg)";
    if (text !== goalMark.key) { goalMark.key = text; goalMark.label.textContent = text; }
  }

  function captureArrivalShipSnapshot() {
    const mission = window.BCMWorldMission;
    if (!mission || !ship || !ship.position || !ship.quaternion) return null;
    const vec3 = (v) => v ? {
      x: Number(v.x) || 0, y: Number(v.y) || 0, z: Number(v.z) || 0
    } : null;
    const quat = (q) => q ? {
      x: Number(q.x) || 0, y: Number(q.y) || 0,
      z: Number(q.z) || 0, w: Number.isFinite(Number(q.w)) ? Number(q.w) : 1
    } : null;
    const snapshot = {
      sessionSeed: mission.sessionSeed,
      capturedAt: Date.now(),
      exteriorFlight,
      ship: {
        position: vec3(ship.position),
        quaternion: quat(ship.quaternion),
        velocity: vec3(ship.velocity),
        angularVelocity: vec3(ship.angularVelocity)
      },
      navigation: typeof window.BCMDeepSpaceWarpGetReturnSnapshot === "function"
        ? window.BCMDeepSpaceWarpGetReturnSnapshot()
        : null,
      speedMode: Number(window.BCMDeepSpaceWarpGetSpeedMode?.()) || null,
      towerSeed: Number.isFinite(Number(mission.towerSeed)) ? Number(mission.towerSeed) >>> 0 : null,
      towerMode: window.BCMMiniSimSession?.mode || mission.towerMode || "single",
      crew: Array.isArray(window.BCMMiniCrewSelection?.players)
        ? window.BCMMiniCrewSelection.players.map((crew) => ({
            id: String(crew.id || crew.mint || ""),
            mint: String(crew.mint || ""),
            name: String(crew.name || ""),
            species: String(crew.species || crew.spec || ""),
            sex: String(crew.sex || ""),
            image: String(crew.image || ""),
            profession: Array.isArray(crew.profession) ? crew.profession.slice() : [],
            traits: Array.isArray(crew.traits) ? crew.traits : [],
            characteristics: crew.characteristics && typeof crew.characteristics === "object" ? crew.characteristics : {},
            seats: String(crew.seats || ""),
            ocean: String(crew.ocean || ""),
            mission: String(crew.mission || ""),
            source: String(crew.source || "restored")
          }))
        : []
    };
    mission.originShipSnapshot = snapshot;
    mission.returnShipAvailable = true;
    if (window.BCMMiniSimSession) {
      window.BCMMiniSimSession.locationSeeds.tower = Number(mission.towerSeed) >>> 0 || window.BCMMiniSimSession.locationSeeds.tower;
      window.BCMMiniSimSession.mode = mission.towerMode || window.BCMMiniSimSession.mode;
    }
    window.dispatchEvent(new CustomEvent("bcm:tower:arrival-ship-saved", {
      detail: { sessionSeed: mission.sessionSeed, capturedAt: snapshot.capturedAt }
    }));
    return snapshot;
  }

  window.BCMPrepareMiniSimReturn = (arrivalShip) => {
    try {
      const selection = { ...window.BCMMiniCrewSelection };
      // Direct Orbis visits cannot change hull; ignore stale solid-planet selections.
      if (arrivalShip && (arrivalShip.id !== chosenFlight.id || arrivalShip.file !== chosenFlight.file)) return false;
      const returnFlight = arrivalShip ? chosenFlight : surfaceFlight;
      if (returnFlight) Object.assign(selection, {
        shipId: returnFlight.id,
        shipFile: returnFlight.file,
        shipParkedFile: returnFlight.parkedFile,
        shipName: returnFlight.name,
        shipLength: returnFlight.length,
        shipCategory: returnFlight.category
      });
      const payload = {
        version: 1,
        sessionSeed: labyrinthSeed,
        mission: JSON.parse(JSON.stringify(window.BCMWorldMission || worldMission)),
        session: JSON.parse(JSON.stringify(window.BCMMiniSimSession || {})),
        crewSelection: JSON.parse(JSON.stringify(selection)),
        wallet: JSON.parse(JSON.stringify(window.BCMiniCrewWallet || {})),
        hullRepair: {
          compartments: Array.isArray(window.BCMHullRepairState?.compartments)
            ? JSON.parse(JSON.stringify(window.BCMHullRepairState.compartments))
            : []
        },
        savedAt: Date.now()
      };
      sessionStorage.setItem(LOCAL_RETURN_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (error) {
      try { console.error("Could not save local Mini-Sim return state", error); } catch (e) {}
      return false;
    }
  };

  function restoreShipFromLocalReturn() {
    const snapshot = pendingLocalReturn?.mission?.originShipSnapshot;
    const saved = snapshot?.ship;
    if (!saved?.position || !saved?.quaternion || !ship.position || !ship.quaternion) return false;
    const setVector = (target, value) => {
      if (!target || !value) return;
      target.set(Number(value.x) || 0, Number(value.y) || 0, Number(value.z) || 0);
    };
    setVector(ship.position, saved.position);
    exteriorFlight = typeof snapshot.exteriorFlight === "boolean"
      ? snapshot.exteriorFlight : getSpaceZone(ship.position.z) === "DEEP_SPACE";
    ship.quaternion.set(
      Number(saved.quaternion.x) || 0,
      Number(saved.quaternion.y) || 0,
      Number(saved.quaternion.z) || 0,
      Number.isFinite(Number(saved.quaternion.w)) ? Number(saved.quaternion.w) : 1
    );
    setVector(ship.velocity, saved.velocity);
    setVector(ship.angularVelocity, saved.angularVelocity);
    if (camera) {
      camera.position.copy(ship.position);
      camera.quaternion.copy(ship.quaternion);
    }
    if (ship.visual) {
      ship.visual.position.copy(ship.position);
      ship.visual.quaternion.copy(ship.quaternion);
    }
    pushShipOffTowerGate();
    if (snapshot.speedMode) setSpeedMode(snapshot.speedMode);
    return true;
  }

  let returnGateGraceUntil = 0;
  // Owner 19.12 (live): after Orbis takeoff the restored ship sat on the entry gate and was pulled back
  // into the planet. After any return the gate re-arms only once the ship has really left it.
  let returnGateNeedsExit = false;

  function pushShipOffTowerGate() {
    returnGateNeedsExit = true;
    const gate = getTowerGateZone();
    if (!gate || !gate.mesh || !ship.position) return;
    const gatePosition = gate.mesh.getWorldPosition(new THREE.Vector3());
    const dx = ship.position.x - gatePosition.x;
    const dy = ship.position.y - gatePosition.y;
    const dz = ship.position.z - gatePosition.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const hold = 52;
    if (dist < hold) {
      ship.position.set(
        gatePosition.x + (dx / dist) * hold,
        gatePosition.y + (dy / dist) * hold,
        gatePosition.z + (dz / dist) * hold
      );
    }
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    if (camera) {
      camera.position.copy(ship.position);
      camera.quaternion.copy(ship.quaternion);
    }
    if (ship.visual) {
      ship.visual.position.copy(ship.position);
      ship.visual.quaternion.copy(ship.quaternion);
    }
    returnGateGraceUntil = performance.now() + 8000;
  }

  function resumeLocalSessionAfterReturn() {
    const snapshot = pendingLocalReturn?.mission?.originShipSnapshot;
    const savedSelection = pendingLocalReturn?.crewSelection || {};
    const savedCrew = Array.isArray(savedSelection.players) && savedSelection.players.length
      ? savedSelection.players
      : Array.isArray(snapshot?.crew) ? snapshot.crew : [];
    loadCrewRoster().then(() => {
      if (Array.isArray(pendingLocalReturn?.hullRepair?.compartments)) {
        const currentRepair = window.BCMHullRepairState || (window.BCMHullRepairState = {});
        currentRepair.compartments = JSON.parse(JSON.stringify(pendingLocalReturn.hullRepair.compartments));
      }
      if (savedCrew.length) {
        const restoredRows = savedCrew.map((crew) => normalizeCrewRow(crew));
        const ids = new Set(restoredRows.map((crew) => crew.id));
        crewRoster = restoredRows.concat(crewRoster.filter((crew) => !ids.has(crew.id)));
        if (savedSelection.fleet && typeof savedSelection.fleet === "object") {
          fleetCapacityData = savedSelection.fleet;
          playerCapacity = Number(fleetCapacityData.capacity) || 2;
        }
        const draft = flightCrewPosts().map(() => "");
        restoredRows.forEach((crew, index) => {
          const savedSeat = savedCrew[index].shipSeat;
          const seat = Number.isInteger(savedSeat) ? savedSeat : index;
          if (seat >= 0 && seat < draft.length) draft[seat] = crew.id;
        });
        crewDrafts.set(chosenFlight.id, draft);
      }
      renderCrewPreflight();
      if (pendingLocalReturn.wallet) window.BCMiniCrewWallet = pendingLocalReturn.wallet;
      if (crewPreflight) crewPreflight.hidden = true;
      beginFlight();
      if (running && snapshot?.navigation &&
          typeof window.BCMDeepSpaceWarpRestoreReturnSnapshot === "function") {
        window.BCMDeepSpaceWarpRestoreReturnSnapshot(snapshot.navigation);
        if (window.BCMStarbaseMusicHere?.() === false) { try { musicAudio?.pause(); } catch (error) {} }
        // Owner 19.12 (live, queue O2): after Orbis takeoff the ship looked "broken" — the restored sector moves
        // its gate onto the planet only now, after the first push measured the default ONI CSS gate, so the ship
        // stayed 14 m off Orbis nose-first into a screen of green. A planet's gate rides its surface on the line to
        // the ship (sector-look update); place it there now, then push again from the gate this sector really has.
        try { window.BCMSectorLook?.update?.(0); } catch (error) {}
        pushShipOffTowerGate();
        // Down through Tower to a planet with its own ground (Free Harbors): the ship stands on its pad, the pilot on foot.
        if (restoredLocalSession.surface) { try { window.BCMSectorSpace?.touchDown?.(); } catch (error) { console.warn("BCM touch down", error); } }
      }
      if (running) {
        try { sessionStorage.removeItem(LOCAL_RETURN_STORAGE_KEY); } catch (error) {}
        worldMission.returnShipAvailable = false;
        worldMission.returnedToSpaceLabyrinth = true;
        window.BCMMiniSimSession.currentLocation = "space-labyrinth";
        setStatus("SPACE LABYRINTH · СЕССИЯ ВОССТАНОВЛЕНА");
      } else {
        if (crewPreflight) crewPreflight.hidden = false;
        crewSetStatus("Не удалось автоматически восстановить Crew · выбери экипаж и нажми Играть.");
      }
    }).catch((error) => {
      if (crewPreflight) crewPreflight.hidden = false;
      crewSetStatus(error?.message || "Не удалось восстановить Crew после возвращения.");
    });
  }

  let towerGateTriggered = false;

  function resetPendingTowerHandoff(message) {
    towerGateTriggered = false;
    transitionLoading = false;
    transitionBusy = false;
    if (status && message) setStatus(message);
  }

  function handoffToTower() {
    const root = document.querySelector(".bcm-tower-embedded");
    if (!root) {
      resetPendingTowerHandoff("TOWER OVERLAY MISSING · SCENE CONTINUES");
      return;
    }

    // Show device-specific controls as a dismissible comic bubble, never as a wall of HUD text.
    window.BCMDialogue?.showControls("tower");
    // Keep the live scene, controls, onicss video and renderer untouched while
    // Tower.js initializes and tower.mp4 gets its first playable frame.
    preloadTowerApproach();
    Promise.resolve(ensureTowerJsLoaded()).then((ready) => {
      const api = window.BCMTowerAPI;
      if (!ready || !api || typeof api.beginLanding !== "function") {
        resetPendingTowerHandoff("TOWER ENGINE NOT READY · FLIGHT CONTINUES");
        return;
      }
      root.hidden = false;
      const started = api.beginLanding((success) => {
        if (miniSimReleased) return;
        if (!success) {
          resetPendingTowerHandoff("TOWER VIDEO NOT READY · FLIGHT CONTINUES");
          root.hidden = true;
          return;
        }
        // Take over only once tower.mp4 is really playing, never at the H1
        // trigger or when the async Tower script/video merely starts loading.
        transitionLoading = false;
        transitionBusy = true;
        if (window.BCMMiniSimSession) window.BCMMiniSimSession.currentLocation = "tower";
        // Store the actual arrival pose before freezing it for Tower's handoff.
        captureArrivalShipSnapshot();
        ship.velocity.set(0, 0, 0);
        ship.angularVelocity.set(0, 0, 0);
        pauseAllCinemaVideos();
        disposeMiniSimResources();
      });
      if (started === false) {
        resetPendingTowerHandoff("TOWER LANDING START FAILED · FLIGHT CONTINUES");
        root.hidden = true;
      }
    }).catch(() => {
      resetPendingTowerHandoff("TOWER PRELOAD FAILED · FLIGHT CONTINUES");
      if (root) root.hidden = true;
    });
  }

  // Two WebGL scenes at once cost video memory: phones and small machines still release space and reload on takeoff.
  function canKeepFlightAsleep() {
    if (!renderer || !scene) return false;
    const memory = Number(navigator.deviceMemory);
    if (Number.isFinite(memory) && memory > 0 && memory < 8) return false;
    return !window.matchMedia?.("(pointer: coarse)")?.matches;
  }

  // A phone flies with this root in fullscreen. The planet and the Tower live outside it, and the browser gives no touches
  // to anything outside a fullscreen element, even a hidden one: let go of it when the next place takes over.
  function leaveFlightFullscreen() {
    if (!document.fullscreenElement || document.fullscreenElement !== root) return;
    try { document.exitFullscreen()?.catch?.(() => {}); } catch (e) {}
  }

  function suspendFlight() {
    flightSuspended = true;
    running = false;
    transitionBusy = true;
    transitionLoading = false;
    tacticalClose();
    hideControlsDialog();
    if (document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (e) {}
    }
    clearStoredInputState();
    try { musicAudio?.pause(); } catch (e) {}
    leaveFlightFullscreen();
    root.style.display = "none";
    root.classList.remove("game-active");
  }

  // Takeoff from Orbis: wake the same scene. False means "reload from the saved return" (first-planet/loader.js).
  function canResumeFlight(arrivalShip) {
    if (!flightSuspended || miniSimReleased || !renderer || !scene) return false;
    if (arrivalShip && (arrivalShip.id !== chosenFlight.id || arrivalShip.file !== chosenFlight.file)) return false;
    try { return !renderer.getContext().isContextLost(); } catch (e) { return false; }
  }

  function resumeFlight(arrivalShip) {
    if (!canResumeFlight(arrivalShip)) return false;
    root.style.display = "";
    root.style.pointerEvents = "";
    root.classList.add("game-active");
    resize();
    clearStoredInputState();
    try {
      window.BCMSectorLook?.refreshColony?.(THREE);
      window.BCMSectorLook?.update?.(0);
    } catch (e) {}
    pushShipOffTowerGate();
    resetPendingTowerHandoff();
    flightSuspended = false;
    running = true;
    last = performance.now();
    if (flightLoopParked) {
      flightLoopParked = false;
      requestAnimationFrame(render);
    }
    startMusic();
    try { sessionStorage.removeItem(LOCAL_RETURN_STORAGE_KEY); } catch (e) {}
    const mission = window.BCMWorldMission || worldMission;
    mission.returnShipAvailable = false;
    mission.returnedToSpaceLabyrinth = true;
    setStatus("SPACE LABYRINTH · ВЗЛЁТ С ОРБИСА");
    return true;
  }
  window.BCMSpaceFlightSleep = { canResume: canResumeFlight, resume: resumeFlight };

  function handoffToAtmosphere(planet) {
    const enter = window.BCMEnterPlanetDirect;
    const recover = (message) => {
      if (miniSimReleased) return;
      returnGateGraceUntil = performance.now() + 2000;
      resetPendingTowerHandoff(message);
    };
    if (typeof enter !== "function") {
      recover("PLANET ENGINE NOT READY · FLIGHT CONTINUES");
      return;
    }
    const session = window.BCMMiniSimSession || {};
    const detail = {
      planet, entryMode: "atmosphere",
      sessionSeed: labyrinthSeed, sessionId: session.sessionId,
      planetSeed: session.locationSeeds?.firstPlanet,
      mode: session.mode || worldMission.towerMode || "single",
      arrivalShip: { id: chosenFlight.id, name: chosenFlight.name, file: chosenFlight.file,
        nose: chosenFlight.nose || "", length: chosenFlight.length }
    };
    transitionLoading = true;
    Promise.resolve().then(() => enter(detail, () => {
      if (miniSimReleased || !captureArrivalShipSnapshot()) return false;
      transitionLoading = false;
      transitionBusy = true;
      ship.velocity.set(0, 0, 0);
      ship.angularVelocity.set(0, 0, 0);
      pauseAllCinemaVideos();
      if (canKeepFlightAsleep()) suspendFlight();
      else disposeMiniSimResources();
      return true;
    })).then(ok => {
      if (!ok) recover("ATMOSPHERE NOT READY · FLIGHT CONTINUES");
    }).catch(() => recover("ATMOSPHERE LOAD FAILED · FLIGHT CONTINUES"));
  }

  function beginTowerLanding() {
    if (towerGateTriggered || transitionBusy) return;
    towerGateTriggered = true;
    tacticalClose();
    const picker = window.BCMPlanetLanding;
    const planet = picker?.planetId?.();
    if (picker?.entryMode?.(planet) === "atmosphere") {
      handoffToAtmosphere(planet);
      return;
    }
    // Do not pause screens or dispose Mini-Sim while the transition is only
    // buffering. handoffToTower owns the first-frame takeover callback.
    handoffToTower();
  }

  function enterTowerFromGate() {
    if (towerGateTriggered || transitionBusy) return;
    if (!document.querySelector(".bcm-tower-embedded")) {
      setStatus("TOWER OVERLAY MISSING");
      return;
    }
    beginTowerLanding();
  }

  function portalCoverage() {
    if (!portal.mesh || !camera || !renderer) return 0;
    const box = new THREE.Box3().setFromObject(portal.mesh);
    const c = box.getCenter(new THREE.Vector3());
    c.project(camera);
    if (c.z > 1) return 0;
    const size = box.getSize(new THREE.Vector3());
    const dist = camera.position.distanceTo(portal.mesh.getWorldPosition(new THREE.Vector3()));
    if (dist < 0.2) return 1;
    const approx = (6 / dist) * (6 / dist);
    return Math.max(0, Math.min(1, approx));
  }

  function portalSide() {
    if (!portal.mesh) return "UNKNOWN";
    const z = ship.position.z;
    const frontDistance = Math.abs(z - portal.triggerFrontZ);
    const backDistance = Math.abs(z - portal.triggerBackZ);
    if (z > portal.z + 0.45) return "FRONT";
    if (z < portal.z - 0.45) return "BACK";
    return backDistance < frontDistance ? "BACK" : "FRONT";
  }

  function portalTriggerDistance(side) {
    const targetZ = side === "BACK" ? portal.triggerBackZ : portal.triggerFrontZ;
    return Math.sqrt(
      ship.position.x * ship.position.x +
      ship.position.y * ship.position.y +
      (ship.position.z - targetZ) * (ship.position.z - targetZ)
    );
  }

  function returnToStart() {
    tacticalClose();
    if (!running || transitionBusy || !ship.position) return;
    pauseAllCinemaVideos();
    stopMiniSimAudio();
    try { window.BCMTowerAPI?.stopAudio?.(); } catch (e) {}

    // Home is Room 1 at ONI CSS, never the active Room 0 race spawn.
    // Disable Room 0 constraints before moving the ship so the next physics
    // frame cannot pull it back into the labyrinth.
    race.active = false;
    restoreRoom0Speed();
    race.busy = false;
    race.laps = 0;
    race.nextGate = 1;
    race.prev = null;
    if (race.group) race.group.visible = false;
    updateRoom0Labyrinth();

    exteriorFlight = false;
    ship.position.set(0, 0, 2);
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    ship.quaternion.set(0, 0, 0, 1);
    door.state = "CLOSED"; door.progress = 0; door.away = 0; applyDoorUnit(door, 0);
    returnDoor.state = "CLOSED"; returnDoor.progress = 0; returnDoor.away = 0; applyDoorUnit(returnDoor, 0);
    updateBacksideVisibility();
    updateCinemaZones();
    updateLiveWall();
    if (ship.visual) {
      ship.visual.position.copy(ship.position);
      ship.visual.quaternion.copy(ship.quaternion);
    }
    camera.position.copy(ship.position);
    camera.quaternion.copy(ship.quaternion);

    // Restart the correct Starbase soundtrack from the Home state. The shared
    // mute setting remains authoritative and other OSTs are stopped by the mixer.
    startMusic();
    setStatus("ROOM 1 · HOME · ONI CSS");
  }

  // Back/Backspace restarts only the current area; loaded media and OST are preserved.
  function resetCurrentRoom() {
    tacticalClose();
    if (!running || transitionBusy || !ship.position) return;
    keepLoadedMedia = true;
    const zone = getSpaceZone(ship.position.z);
    if (race.active && race.spawn) {
      race.laps = 0; race.nextGate = 1; race.prev = null;
      ship.position.set(race.spawn.x, race.spawn.y || 0, race.spawn.z);
      ship.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), race.spawn.yaw || Math.PI);
      if (race.group) race.group.visible = true;
      updateRoom0Labyrinth();
      showMission("ROOM 0 · ПЕРЕЗАПУСК ТЕКУЩЕЙ ТРАССЫ");
      setStatus("ROOM 0 · RESTARTED · LOADED ASSETS RETAINED");
    } else {
      const anchorZ = zone === "ROOM1" ? 2.0 : zone === "BLACK_HOLE" ? -26.0 : zone === "ROOM2" ? -50.0 : -88.0;
      ship.position.set(0, 0, anchorZ);
      ship.quaternion.set(0, 0, 0, 1);
      showMission("МИССИЯ: ТЕКУЩАЯ ЗОНА ПЕРЕЗАПУЩЕНА · РЕСУРСЫ СОХРАНЕНЫ");
      setStatus(zone + " · RESTARTED · LOADED ASSETS RETAINED");
    }
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    if (ship.visual) { ship.visual.position.copy(ship.position); ship.visual.quaternion.copy(ship.quaternion); }
    camera.position.copy(ship.position);
    camera.quaternion.copy(ship.quaternion);
    updateCinemaZones();
    updateLiveWall();
    updateLiveInterior();
    updateBacksideVisibility();
  }

  // Cinematics introduce a route once; routine transit is an actual arrival, not a replay.
  const completedPortalRoutes = new Set();
  const portalRouteStorageKey = "bcm-portal-introduced-v1";
  try {
    const saved = JSON.parse(sessionStorage.getItem(portalRouteStorageKey) || "[]");
    if (Array.isArray(saved)) for (const route of saved) {
      if (route === "BACK" || route === "FORWARD") completedPortalRoutes.add(route);
    }
  } catch (e) {}
  function rememberPortalRoute(direction) {
    completedPortalRoutes.add(direction);
    try { sessionStorage.setItem(portalRouteStorageKey, JSON.stringify([...completedPortalRoutes])); } catch (e) {}
  }
  function portalArrivalCopy(direction, language) {
    if (direction === "BACK") return language === "en"
      ? "ONI CSS · Room 1. Station approach complete."
      : "ONI CSS · Зал 1. Возвращение на станцию завершено.";
    return language === "en"
      ? "Room 2 · Passage clear. Continue your flight."
      : "Зал 2 · Проход свободен. Продолжайте полёт.";
  }

  function finishTeleport() {
    const direction = portal.direction;
    rememberPortalRoute(direction);
    transitionBusy = false;
    transitionLoading = false;
    if (transitionRoot) {
      transitionRoot.classList.remove("ready");
      transitionRoot.hidden = true;
    }
    if (transitionVideo) {
      transitionVideo.onloadedmetadata = transitionVideo.onloadeddata = transitionVideo.oncanplay = transitionVideo.onplaying = transitionVideo.onended = transitionVideo.onerror = null;
      transitionVideo.style.opacity = "0";
      transitionVideo.pause();
      transitionVideo.removeAttribute("src");
      transitionVideo.load();
    }

    if (direction === "BACK") {
      exteriorFlight = false;
      ship.position.set(0, 0, 2);
      ship.velocity.set(0, 0, 0);
      ship.angularVelocity.set(0, 0, 0);
      ship.quaternion.set(0, 0, 0, 1);
      updateCinemaZones();
      setStatus("ROOM 1 · RETURN COMPLETE");
    } else {
      exteriorFlight = false;
      ship.position.set(0, 0, -52);
      ship.velocity.set(0, 0, 0);
      ship.angularVelocity.set(0, 0, 0);
      ship.quaternion.set(0, 0, 0, 1);
      updateCinemaZones();
      setStatus("ROOM 2 · TELEPORT COMPLETE");
    }
    if (ship.visual) { ship.visual.position.copy(ship.position); ship.visual.quaternion.copy(ship.quaternion); }
    camera.position.copy(ship.position);
    camera.quaternion.copy(ship.quaternion);
    updateBacksideVisibility();
    updateLiveWall();
    updateLiveInterior();
    const message = portalArrivalCopy(direction, interfaceLanguage);
    showMission(message);
    showTransitNotice(interfaceLanguage === "en" ? "STATION" : "СТАНЦИЯ", message);
  }

  function portalVideoUrl(direction) {
    return direction === "BACK"
      ? (assetUrl("portal1.mp4") || assetUrl("portal3.mp4") || assetUrl("portal2.mp4"))
      : (assetUrl("portal2.mp4") || assetUrl("portal3.mp4") || assetUrl("portal1.mp4"));
  }

  function primePortalVideo(direction, priority) {
    if (!transitionVideo || completedPortalRoutes.has(direction)) return false;
    const url = portalVideoUrl(direction);
    if (!url) return false;
    const absolute = (value) => {
      try { return new URL(value, document.baseURI).href; }
      catch (e) { return String(value || ""); }
    };
    const current = transitionVideo.getAttribute("src");
    if (current && absolute(current) === absolute(url)) {
      return transitionVideo.readyState >= 2;
    }
    transitionVideo.muted = true;
    transitionVideo.defaultMuted = true;
    transitionVideo.playsInline = true;
    transitionVideo.setAttribute("muted", "");
    transitionVideo.setAttribute("playsinline", "");
    transitionVideo.setAttribute("webkit-playsinline", "");
    transitionVideo.preload = "auto";
    try { transitionVideo.fetchPriority = priority || "high"; } catch (e) {}
    transitionVideo.src = url;
    transitionVideo.load();
    return transitionVideo.readyState >= 2;
  }

  function playPortalVideo(direction) {
    if (transitionBusy || transitionLoading) return;

    portal.direction = direction === "BACK" ? "BACK" : "FORWARD";
    if (completedPortalRoutes.has(portal.direction)) {
      finishTeleport();
      return;
    }
    const url = portalVideoUrl(portal.direction);
    if (!url || !transitionVideo || !transitionRoot) {
      setStatus("PORTAL VIDEO MISSING · CONTROLS RESTORED");
      return;
    }

    // Buffer in the background without stopping the ship, simulation, camera,
    // or input. The lock begins only from the video element's onplaying event.
    transitionLoading = true;
    if (transitionRoot) {
      transitionRoot.classList.remove("ready");
      transitionRoot.hidden = true;
    }
    transitionVideo.style.opacity = "0";
    transitionVideo.muted = true;
    transitionVideo.defaultMuted = true;
    transitionVideo.setAttribute("muted", "");
    transitionVideo.setAttribute("playsinline", "");
    transitionVideo.setAttribute("webkit-playsinline", "");
    transitionVideo.playsInline = true;
    transitionVideo.preload = "auto";
    try { transitionVideo.fetchPriority = "high"; } catch (e) {}

    let playRequested = false;
    let activated = false;
    const activateTransition = () => {
      if (activated || !transitionLoading || transitionVideo.readyState < 2) return;
      activated = true;
      transitionLoading = false;
      transitionBusy = true;
      ship.velocity.set(0, 0, 0);
      ship.angularVelocity.set(0, 0, 0);
      pauseAllCinemaVideos();
      if (transitionRoot) {
        transitionRoot.hidden = false;
        transitionRoot.classList.add("ready");
      }
      transitionVideo.style.opacity = "1";
    };
    const requestPlayback = () => {
      if (playRequested || !transitionLoading || transitionVideo.readyState < 2) return;
      playRequested = true;
      const result = transitionVideo.play();
      if (result && result.catch) {
        result.catch(() => {
          // Do not freeze or teleport on an autoplay rejection; controls remain live.
          playRequested = false;
          transitionLoading = false;
          transitionBusy = false;
          if (transitionRoot) {
            transitionRoot.classList.remove("ready");
            transitionRoot.hidden = true;
          }
          setStatus("PORTAL VIDEO READY · PRESS G / Y AGAIN");
        });
      }
    };

    transitionVideo.onloadedmetadata = () => {
      try { transitionVideo.currentTime = 0; } catch (e) {}
    };
    transitionVideo.onloadeddata = requestPlayback;
    transitionVideo.oncanplay = requestPlayback;
    transitionVideo.onplaying = activateTransition;
    transitionVideo.onended = finishTeleport;
    transitionVideo.onerror = () => {
      transitionLoading = false;
      transitionBusy = false;
      if (transitionRoot) {
        transitionRoot.classList.remove("ready");
        transitionRoot.hidden = true;
      }
      setStatus("PORTAL MP4 ERROR · CONTROLS RESTORED");
    };

    if (transitionLabel) {
      transitionLabel.textContent = portal.direction === "BACK"
        ? "CUTSCENE · ROOM 2 → ROOM 1"
        : "CUTSCENE · ROOM 1 → ROOM 2";
    }

    const current = transitionVideo.getAttribute("src");
    const absolute = (value) => {
      try { return new URL(value, document.baseURI).href; }
      catch (e) { return String(value || ""); }
    };
    if (!current || absolute(current) !== absolute(url)) {
      transitionVideo.src = url;
      transitionVideo.load();
    }
    if (transitionVideo.readyState >= 2) requestPlayback();
  }

  function tryPortal() {
    if (!running || transitionBusy || transitionLoading) return;

    const side = portalSide();
    const triggerDistance = portalTriggerDistance(side);
    const isBack = side === "BACK";

    if (isBack) {
      const backTrigger = Number(config.towerApproach?.backPortalDistance) || 8.5;
      if (triggerDistance > backTrigger) {
        setStatus("PORTAL RETURN · APPROACH");
        return;
      }
      playPortalVideo("BACK");
      return;
    }

    const dist = portal.mesh
      ? portal.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(ship.position)
      : 99;

    const portalCoverageThreshold = Number(config.towerApproach?.portalCoverageThreshold) || 0.60;
    if (portal.coverage < portalCoverageThreshold) {
      setStatus("PORTAL · " + Math.round(portal.coverage * 100) + "% / NEED " + Math.round(portalCoverageThreshold * 100) + "%");
      return;
    }
    playPortalVideo("FORWARD");
  }

  function dz(v, d) {
    if (Math.abs(v) <= d) return 0;
    const s = v < 0 ? -1 : 1;
    return s * Math.min(1, (Math.abs(v) - d) / (1 - d));
  }

  /** The open hold that takes the ship's controls. In a game for two its window belongs to the second player only. */
  function holdHasFlight() {
    const hold = document.getElementById("bcm-hull-dive");
    return hold && hold.dataset?.hullSeat !== "companion" ? hold : null;
  }
  function readPad() {
    if (!navigator.getGamepads) return;
    let list;
    try { list = navigator.getGamepads(); } catch (e) { return; }
    const lent = window.BCMHoldSeat && document.getElementById("bcm-hull-dive") ? window.BCMHoldSeat.padIndex : null; // the second player's pad
    if (pad.index >= 0 && pad.index === lent) pad.index = -1;
    let gp = pad.index >= 0 ? list[pad.index] : null;
    if (!gp) {
      pad.index = -1;
      for (let i = 0; i < list.length; i++) if (list[i] && i !== lent) { pad.index = i; gp = list[i]; break; }
    }
    if (!gp) {
      pad.lx = pad.ly = pad.rx = pad.ry = pad.roll = pad.vert = 0;
      return;
    }
    const ax = gp.axes || [];
    pad.lx = dz(ax[0] || 0, 0.16);
    pad.ly = dz(ax[1] || 0, 0.16);
    pad.rx = dz(ax[2] || 0, 0.14);
    pad.ry = dz(ax[3] || 0, 0.14);
    const btn = (n) => !!(gp.buttons && gp.buttons[n] && (gp.buttons[n].pressed || gp.buttons[n].value > 0.5));
    if(tactics.padBlocked){pad.prev[0]=btn(0);pad.prev[7]=btn(7);}
    // On exit from overhead control the held command buttons are consumed,
    // including analog RT. Never let a strategy stop become a pilot shot.
    if(tactics.active){for(let i=0;i<(gp.buttons?.length||0);i++)pad.prev[i]=btn(i);return;}
    pad.roll = (btn(5) ? 1 : 0) - (btn(4) ? 1 : 0);
    pad.vert = (btn(12) ? 1 : 0) - (btn(6) ? 1 : 0); // RT now fires; D-pad up takes its former vertical thrust.
    const edge = (n, fn) => {
      const on = btn(n);
      if (on && !pad.prev[n] && running) fn();
      pad.prev[n] = on;
    };
    // BUG-103: the pad of a crew member in the open hold must not also work the cockpit: BACK resized the window and sent the
    // ship back to its start, X at a post turned the ship to a screen. Pressed there, a button is spent there.
    const below = holdHasFlight();
    const fly = (n, fn) => { if (below) pad.prev[n] = btn(n); else edge(n, fn); };
    // Owner 09.12.2026 (live, 0.17.16): A fires (RT still does), B no longer sends the ship home - only Back restarts,
    // and a press of the left stick swaps into a parked craft nearby (keyboard F), else the portal as before.
    // The door remote moves from A to D-pad down. Checked in scripts/gamepad-fire.test.mjs.
    fly(13, () => openDoor("REMOTE"));
    fly(2, toggleCinemaFocus);
    // Y reloads the gun in the plain hold; the Calico hold has no use for it, so there it stays Warp.
    (below && below.dataset?.calicoRepair !== undefined ? edge : fly)(3, () => { if (typeof window.BCMDeepSpaceWarpToggle === "function") window.BCMDeepSpaceWarpToggle(); else tryPortal(); });
    fly(10, () => { if (!tryTransferDock()) tryPortal(); });
    // A on the open Warp map is START WARP (deep-space-warp.js), not a shot.
    const fire = (btn(7) || (btn(0) && !root.classList.contains("bcm-warp-open"))) && !below;
    if (fire) (pad.fire ? pilotShot : pilotTrigger)(); // shared 0.35 s cooldown; a new press during it is remembered
    pad.fire = fire;
    edge(9, toggleSettings);
    fly(8, resetCurrentRoom);
  }

  function tiltLook() {
    if (!tilt.enabled || !tilt.available) return { pitch: 0, yaw: 0 };

    const beta = tilt.filteredB - tilt.neutralB;
    const gamma = tilt.filteredG - tilt.neutralG;
    const angleRaw = screen.orientation && typeof screen.orientation.angle === "number"
      ? screen.orientation.angle
      : (typeof window.orientation === "number" ? window.orientation : 90);
    const angle = ((angleRaw % 360) + 360) % 360;

    // Landscape rotates the deviceorientation axes relative to the screen.
    // 90°: screen vertical comes from gamma; screen horizontal comes from beta.
    // 270°: both axes reverse.
    let screenVertical = beta;
    let screenHorizontal = gamma;
    if (angle === 90) {
      screenVertical = -gamma;
      screenHorizontal = -beta;
    } else if (angle === 270) {
      screenVertical = gamma;
      screenHorizontal = beta;
    } else if (angle === 180) {
      screenVertical = -beta;
      screenHorizontal = -gamma;
    }

    const pitchOffset = Math.max(-35, Math.min(35, screenVertical));
    const yawOffset = Math.max(-35, Math.min(35, screenHorizontal));
    // Owner 23.11.2026 "у андроид чуть больше чувствительности": smaller dead zone, full
    // turn by 24° (was 30°), gain 0.55 (was 0.40) — 12° of tilt now turns about twice as much.
    const dead = 3.0;
    const response = 24.0;
    const gain = 0.55;

    const shape = (offset) => {
      if (Math.abs(offset) <= dead) return 0;
      const t = Math.max(0, Math.min(1, (Math.abs(offset) - dead) / (response - dead)));
      return Math.sign(offset) * t;
    };

    return {
      pitch: (settings.invertPitch ? 1 : -1) * shape(pitchOffset) * gain,
      yaw: (settings.invertYaw ? 1 : -1) * shape(yawOffset) * gain
    };
  }

  function pauseAllCinemaVideos() {
    cinema.zones.forEach((zone) => {
      if (zone.el) {
        zone.el.pause();
        zone.el.volume = 0;
      }
      zone.active = false;
      zone.visible = false;
    });
    if (liveWall.el) {
      liveWall.el.pause();
      liveWall.active = false;
    }
    pauseInteriorVideos();
    cinema.nearest = null;
  }

  function disposeMiniSimResources() {
    if (miniSimReleased) return;
    miniSimReleased = true;
    tacticalClose();
    tactics.button?.remove();tactics.panel?.remove();tactics.overlay?.remove();
    tactics.button=tactics.panel=tactics.overlay=null;
    hideControlsDialog();

    running = false;
    transitionBusy = true;
    transitionLoading = false;

    if (document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (e) {}
    }

    // Stop every HTML video/audio source owned by the first game.
    try { pauseAllCinemaVideos(); } catch (e) {}
    if (transitionVideo) {
      try {
        transitionVideo.pause();
        transitionVideo.removeAttribute("src");
        transitionVideo.load();
      } catch (e) {}
    }
    if (musicAudio) {
      try {
        musicAudio.pause();
        musicAudio.removeAttribute("src");
        musicAudio.load();
      } catch (e) {}
    }

    // Do not let the low-priority image queue continue after handoff.
    backgroundTextureQueue.jobs.length = 0;
    backgroundTextureQueue.running = false;
    backgroundTextureQueue.seen = Object.create(null);

    // Release video elements and VideoTextures held by the cinema/interior systems.
    cinema.zones.forEach((zone) => {
      if (!zone) return;
      if (zone.el) {
        try {
          zone.el.pause();
          zone.el.removeAttribute("src");
          zone.el.load();
        } catch (e) {}
      }
      if (zone.texture?.dispose) {
        try { zone.texture.dispose(); } catch (e) {}
      }
    });
    liveInterior.forEach((item) => {
      if (!item) return;
      if (item.el) {
        try {
          item.el.pause();
          item.el.removeAttribute("src");
          item.el.load();
        } catch (e) {}
      }
      if (item.texture?.dispose) {
        try { item.texture.dispose(); } catch (e) {}
      }
    });
    if (liveWall.el) {
      try {
        liveWall.el.pause();
        liveWall.el.removeAttribute("src");
        liveWall.el.load();
      } catch (e) {}
    }
    if (liveWall.texture?.dispose) {
      try { liveWall.texture.dispose(); } catch (e) {}
    }

    // Remove the bounded Warp sector manager before the generic scene disposer;
    // its GLB templates are shared by all eight slots and have their own owner.
    if (typeof window.BCMWarpSectorSceneDestroy === "function") {
      try { window.BCMWarpSectorSceneDestroy(); } catch (e) {}
    }

    // SectorSpace owns shared GLB sources and ONI atlas maps; retire them
    // before the generic scene traversal so they are not disposed twice.
    if (window.BCMSectorSpace?.clear) {
      try { window.BCMSectorSpace.clear(); } catch (e) {}
    }

    disposeAllGunFx();

    const seenTextures = new Set();
    const seenMaterials = new Set();
    const seenGeometries = new Set();

    const disposeTexture = (texture) => {
      if (!texture || !texture.dispose || seenTextures.has(texture)) return;
      seenTextures.add(texture);
      try { texture.dispose(); } catch (e) {}
      closeOwnedTextureBitmap(texture.image);
    };

    const disposeMaterial = (material) => {
      if (!material || seenMaterials.has(material)) return;
      seenMaterials.add(material);

      const maps = [
        "map", "alphaMap", "aoMap", "bumpMap", "displacementMap",
        "emissiveMap", "envMap", "lightMap", "metalnessMap",
        "normalMap", "roughnessMap"
      ];
      maps.forEach((key) => disposeTexture(material[key]));
      try { material.dispose(); } catch (e) {}
    };

    const disposeObject = (object) => {
      if (!object) return;
      if (object.geometry && !seenGeometries.has(object.geometry)) {
        seenGeometries.add(object.geometry);
        try { object.geometry.dispose(); } catch (e) {}
      }

      if (object.material) {
        if (Array.isArray(object.material)) {
          object.material.forEach(disposeMaterial);
        } else {
          disposeMaterial(object.material);
        }
      }

      if (object.children) {
        object.children.forEach(disposeObject);
      }
    };

    if (scene) {
      try { scene.traverse(disposeObject); } catch (e) {}
      try { scene.clear(); } catch (e) {
        while (scene.children.length) scene.remove(scene.children[scene.children.length - 1]);
      }
    }

    if (renderer) {
      try {
        if (renderer.renderLists?.dispose) renderer.renderLists.dispose();
      } catch (e) {}
      try { renderer.dispose(); } catch (e) {}
      // renderer.dispose() releases the first simulation's GL resources.
      // Do not force a context loss here: Tower already owns a separate WebGL
      // renderer, and a forced GPU context reset can leave its canvas blank.
    }

    ship.visual = null;
    cinema.zones.length = 0;
    liveInterior.length = 0;
    backside.panels.length = 0;
    backside.materials.length = 0;
    backside.group = null;
    spaceSatellite.group = null;
    spaceSatellite.stationMesh = null;
    spaceTraffic.fleet = null;
    spaceTraffic.group = null;
    spaceTraffic.pivots = [];
    spaceSatellite.stars = null;
    towerPreload.landingVideo = null;
    towerPreload.fallbackVideo = null;

    // The Tower overlay is now the active application; remove the first game's
    // DOM/render surface from layout as well.
    leaveFlightFullscreen();
    root.style.display = "none";
    root.classList.remove("game-active");
  }

  // Owner 27.12.2026: a registered track brings a streamer a claim, whoever plays it. In the streamer mode the game sounds as before, but
  // its music and the films are silent. STREAM_SAFE: files the owner has named as free for streams, by the end of the address; none yet.
  const STREAM_KEY = "bcm-mini-sim-streamer", STREAM_SAFE = [];
  let streamerMode = false;
  try { streamerMode = localStorage.getItem(STREAM_KEY) === "1"; } catch (e) {}
  const streamSafe = (audio) => STREAM_SAFE.some((name) => decodeURIComponent(String(audio?.currentSrc || audio?.src || "").split(/[?#]/)[0]).endsWith("/" + name));
  const musicSilent = (audio) => cinema.mute || (streamerMode && !streamSafe(audio));
  function setStreamerMode(value) {
    streamerMode = !!value;
    try { localStorage.setItem(STREAM_KEY, streamerMode ? "1" : "0"); } catch (e) {}
    setAudioMute(cinema.mute);
    return streamerMode;
  }

  function registerGameOst(audio, channel) {
    if (!audio) return null;
    const key = String(channel || "other");
    gameOstTracks.set(key, audio);
    audio.dataset.bcmGameOst = key;
    audio.muted = musicSilent(audio);
    return audio;
  }

  function playExclusiveGameOst(audio, channel) {
    registerGameOst(audio, channel);
    if (!audio) return null;
    gameOstTracks.forEach((other) => {
      if (other && other !== audio) {
        try { other.pause(); } catch (e) {}
      }
    });
    if (String(channel) === "starbase") audio.volume = settings.volume;
    audio.muted = musicSilent(audio);
    try {
      return audio.play();
    } catch (e) {
      return null;
    }
  }

  function syncMusicButton() {
    if (!musicButton) return;
    musicButton.classList.toggle("is-muted", cinema.mute);
    musicButton.setAttribute("aria-pressed", cinema.mute ? "true" : "false");
    musicButton.setAttribute("aria-label", cinema.mute ? "Включить музыку" : "Выключить музыку");
    musicButton.title = streamerMode ? "Режим стримера: музыка молчит, выключается в настройках" : cinema.mute ? "Музыка выключена · нажмите, чтобы включить" : "Музыка включена · нажмите, чтобы выключить";
  }

  function setAudioMute(value) {
    cinema.mute = !!value;
    gameOstTracks.forEach((audio) => {
      if (audio) audio.muted = musicSilent(audio) || tapePlaybackFocused;
    });
    cinema.zones.forEach((zone) => {
      if (zone.el) zone.el.muted = musicSilent();
    });
    syncMiniSimMusic();
    syncMusicButton();
    window.dispatchEvent(new CustomEvent("bcm:game-music-mute", {
      detail: { muted: musicSilent() }
    }));
  }

  window.BCMGameAudio = Object.assign(window.BCMGameAudio || {}, {
    register: registerGameOst,
    playExclusive: playExclusiveGameOst,
    setMuted: setAudioMute,
    isMuted: (audio) => musicSilent(audio),
    volume: () => settings.volume,
    streamer: () => streamerMode,
    setStreamer: setStreamerMode,
    stop: (audio, reset) => {
      if (!audio) return;
      try {
        audio.pause();
        if (reset) audio.currentTime = 0;
      } catch (e) {}
    }
  });
  setAudioMute(cinema.mute);

  function zoneIsOnScreen(zone) {
    if (!camera || !zone.mesh) return false;

    const sphere = new THREE.Sphere(
      zone.mesh.getWorldPosition(new THREE.Vector3()),
      Math.max(zone.mesh.geometry.parameters.width || 6, zone.mesh.geometry.parameters.height || 3) * 0.8
    );
    const frustum = new THREE.Frustum();
    camera.updateMatrixWorld(true);
    const projection = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    );
    frustum.setFromProjectionMatrix(projection);
    return frustum.intersectsSphere(sphere);
  }

  function updateCinemaZones() {
    if (!cinema.zones.length) {
      cinemaMusicGain = 1;
      syncMiniSimMusic();
      cinema.nearest = null;
      // Interior panels and the live wall can remain focused without any
      // external space-video zone. updateCinemaFocus validates them later
      // in this frame, after their own visibility/active state has refreshed.
      return;
    }

    const candidates = [];

    if (spacePlanet.mesh) spacePlanet.mesh.rotation.y += 0.004;
    cinema.zones.forEach((zone) => {
      if (zone.mesh && zone.mesh.userData.facePlayer && camera) {
        zone.mesh.lookAt(camera.position);
      }
      zone.distance = zone.mesh.position.distanceTo(ship.position);
      if (zone.preloadRadius > 0 && zone.distance <= zone.preloadRadius &&
          running && !transitionBusy && !settings.open && !zone.loaded && zone.url) {
        zone.el.preload = mobileLandscape() ? "auto" : "metadata";
        try { zone.el.fetchPriority = "low"; } catch (e) {}
        zone.el.src = zone.url;
        zone.el.load();
        zone.loaded = true;
      }
      const portalDistance = zone.mesh.position.distanceTo(
        portal.mesh ? portal.mesh.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0, portal.z)
      );
      const portalSafe = portalDistance >= cinema.portalSafeRadius;

      zone.visible = portalSafe &&
        zone.distance <= zone.radius &&
        zoneIsOnScreen(zone) &&
        running &&
        !transitionBusy &&
        !settings.open;

      if (zone.visible) candidates.push(zone);
    });

    candidates.sort((a, b) => a.distance - b.distance);
    const focusedZone = cinema.focus && cinema.zones.includes(cinema.focus) &&
      cinema.focus.mesh && cinema.focus.distance <= cinema.focus.radius
      ? cinema.focus
      : null;
    const focusedPanel = cinema.focus && !cinema.zones.includes(cinema.focus) &&
      cinema.focus.mesh && cinema.focus.active &&
      Number(cinema.focus.distance) <= Number(cinema.focus.radius);
    // F/X explicitly selects a screen: keep it the playback owner until it
    // leaves its own radius. A nearby different video must not steal focus.
    const nearest = focusedZone || (focusedPanel ? null : (candidates.length ? candidates[0] : null));
    cinema.nearest = nearest;

    // Only the nearest visible zone is allowed to decode/play.
    cinema.zones.forEach((zone) => {
      if (!zone.el) return;

      if (zone === nearest) {
        if (!zone.loaded && zone.url) {
          zone.el.preload = mobileLandscape() ? "auto" : "metadata";
          try { zone.el.fetchPriority = mobileLandscape() ? "high" : "auto"; } catch (e) {}
          zone.el.src = zone.url;
          zone.el.load();
          zone.loaded = true;
        }

        if (!zone.active) {
          zone.active = true;
          zone.el.loop = zone.towerGate ? false : true;
          zone.el.muted = zone.towerGate ? true : cinema.mute || !!window.BCMGameAudio?.streamer?.() || tapePlaybackFocused;
          const p = zone.el.play();
          if (p && p.catch) {
            p.catch(() => {
              zone.el.muted = true;
            });
          }
        }
      } else {
        if (zone.active) zone.el.pause();
        zone.el.volume = 0;
        zone.active = false;

        // Release the decoder/source when the screen is far outside its useful radius.
        const retentionRadius = Math.max(zone.radius * 1.35, Number(zone.preloadRadius) || 0);
        if (zone.loaded && !zone.keepLoaded && zone.distance > retentionRadius) {
          zone.el.pause();
          if (zone.posterMaterial && zone.mesh) zone.mesh.material = zone.posterMaterial;
          zone.firstFrame = false;
          zone.el.removeAttribute("src");
          zone.el.preload = "none";
          try { zone.el.fetchPriority = "low"; } catch (e) {}
          zone.el.load();
          zone.loaded = false;
        }
      }
    });

    if (!nearest) {
      cinemaMusicGain = 1;
      syncMiniSimMusic();
      // A focused interior panel/live wall is managed by its own video loop.
      // Do not drop that focus simply because no exterior zone is nearest.
      return;
    }

    const radius = nearest.radius;
    const near = 2.5;
    const d = Math.max(near, Math.min(radius, nearest.distance));
    const t = (d - near) / (radius - near);
    const filmGain = Math.pow(1 - t, 0.5);
    const ostGain = Math.pow(t, 2.6);

    // The planet and the onicss approach stay silent. Other space clips
    // still take the soundtrack as the ship gets close.
    if (nearest.towerGate) {
      nearest.el.muted = true;
      nearest.el.volume = 0;
      cinemaMusicGain = 1;
    } else {
      if (!cinema.mute) nearest.el.volume = Math.max(0, Math.min(1, settings.volume * filmGain));
      cinemaMusicGain = ostGain;
    }
    syncMiniSimMusic();

    // Keep an explicitly selected focus target until it leaves its own active radius.
    if (interaction) {
      interaction.textContent = nearest.distance <= near
        ? "CINEMA · 100% · PLACE AUDIO"
        : "CINEMA · " + Math.round(filmGain * 100) + "% · PLACE AUDIO";
    }
  }

  function getNearestVideoTarget() {
    const targets = [];
    if (cinema.nearest) targets.push(cinema.nearest);
    liveInterior.forEach((item) => {
      if (item && item.mesh && item.active && item.distance <= item.radius) targets.push(item);
    });
    if (liveWall && liveWall.mesh && liveWall.active && liveWall.distance <= liveWall.radius) {
      targets.push(liveWall);
    }
    targets.sort((a, b) => (Number(a.distance) || 99) - (Number(b.distance) || 99));
    return targets.length ? targets[0] : null;
  }

  function focusVideoTarget(target) {
    if (!target || !target.mesh || !target.active) {
      setStatus("MISSION · CHECK SCREENS → LAND ON ONICSS");
      return;
    }
    if (cinema.focus === target) {
      cinema.focus = null;
      setStatus("MISSION · SCREENS → LAND ON ONICSS");
      return;
    }
    cinema.focus = target;
    setStatus("MISSION · SCREENS → LAND ON ONICSS · F / X RELEASE");
  }

  function toggleCinemaFocus() {
    if (cinema.focus) {
      cinema.focus = null;
      setStatus("CINEMA FOCUS OFF");
      return;
    }
    focusVideoTarget(getNearestVideoTarget());
  }

  function orbitFocusedScreenByDrag(dx, dy) {
    if (!mobileLandscape() || !cinema.focus || !cinema.focus.mesh) return false;
    const target = cinema.focus.mesh.getWorldPosition(new THREE.Vector3());
    const offset = ship.position.clone().sub(target);
    const distance = offset.length();
    if (distance < 2.5) return false;

    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -dx * 0.006);
    const currentPitch = Math.asin(Math.max(-1, Math.min(1, offset.y / distance)));
    const nextPitch = Math.max(-0.9, Math.min(0.9, currentPitch + dy * 0.004));
    const horizontal = Math.hypot(offset.x, offset.z);
    const nextHorizontal = Math.cos(nextPitch) * distance;
    if (horizontal > 1e-6) {
      offset.x = offset.x / horizontal * nextHorizontal;
      offset.z = offset.z / horizontal * nextHorizontal;
    }
    offset.y = Math.sin(nextPitch) * distance;

    ship.position.copy(target).add(offset);
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    collide();
    return true;
  }

  function orbitFocusedScreen(dt) {
    if (!mobileLandscape() || !cinema.focus || !cinema.focus.mesh) return false;
    const orbitDir = touch.yawLeft ? -1 : (touch.yawRight ? 1 : 0);
    if (!orbitDir) return false;
    const target = cinema.focus.mesh.getWorldPosition(new THREE.Vector3());
    const offset = ship.position.clone().sub(target);
    const distance = offset.length();
    if (distance < 2.5) return false;
    const step = orbitDir * 1.65 * Math.min(dt, 0.033);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), step);
    ship.position.copy(target).add(offset);
    ship.velocity.set(0, 0, 0);
    collide();
    return true;
  }

  function findVideoTargetAtPoint(clientX, clientY) {
    if (!camera || !scene) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const candidates = [];
    cinema.zones.forEach((item) => {
      if (item && item.mesh && item.active && item.visible && item.mesh.visible !== false) candidates.push(item);
    });
    liveInterior.forEach((item) => {
      if (item && item.mesh && item.active && item.ready && item.mesh.visible !== false) candidates.push(item);
    });
    if (liveWall && liveWall.mesh && liveWall.active && liveWall.ready && liveWall.mesh.visible !== false) candidates.push(liveWall);
    if (!candidates.length) return null;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const meshes = candidates.map((item) => item.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const mesh = hits[0].object;
    return candidates.find((item) => item.mesh === mesh) || null;
  }

  function updateCinemaFocus() {
    if (!cinema.focus) return;
    const focused = cinema.focus;
    if (!focused.mesh || !focused.active ||
        !Number.isFinite(Number(focused.distance)) ||
        Number(focused.distance) > Number(focused.radius)) {
      cinema.focus = null;
      setStatus("CINEMA FOCUS OFF");
      return;
    }

    const target = focused.mesh.getWorldPosition(new THREE.Vector3());
    const matrix = new THREE.Matrix4().lookAt(
      ship.position,
      target,
      new THREE.Vector3(0, 1, 0)
    );
    ship.quaternion.setFromRotationMatrix(matrix);
    ship.angularVelocity.multiplyScalar(0.15);
    camera.quaternion.copy(ship.quaternion);
  }

  function input() {
    readPad();
    const look = tiltLook();
    // Mouse look and the flight keys are one two-handed control. On a desktop
    // the keyboard hand does nothing until the pointer is locked with the mouse.
    // Touch and a live gamepad stay independent so a phone or pad is not stuck.
    const touchDevice = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    const padLive = Math.abs(pad.lx) + Math.abs(pad.ly) + Math.abs(pad.rx) + Math.abs(pad.ry) + Math.abs(pad.roll) + Math.abs(pad.vert) > 0.04;
    const hands = touchDevice || pointerLocked || pointerLockBlocked || padLive;
    const keyOn = (code) => !!(hands && keys[code]);
    return {
      thrust: (keyOn("KeyW") || touch.thrust ? 1 : 0) - (keyOn("KeyS") || touch.brake ? 1 : 0) - pad.ly,
      strafe: (keyOn("KeyD") || touch.right ? 1 : 0) - (keyOn("KeyA") || touch.left ? 1 : 0) + pad.lx,
      vertical: (keyOn("Space") || touch.up ? 1 : 0) - (keyOn("KeyC") || touch.down ? 1 : 0) + pad.vert,
      roll: (keyOn("KeyE") || touch.rollRight ? 1 : 0) - (keyOn("KeyQ") || touch.rollLeft ? 1 : 0) + pad.roll,
      yaw: (mobileLandscape() && cinema.focus ? 0 : ((touch.yawLeft ? 1 : 0) - (touch.yawRight ? 1 : 0) + look.yaw + pad.rx * (settings.invertYaw ? 1 : -1))),
      lookYaw: look.yaw,
      pitch: look.pitch
    };
  }

  function triggerCollisionImpact(force) {
    const now = performance.now();
    if (now < impact.cooldown) return;
    impact.cooldown = now + 260;
    impact.strength = Math.max(impact.strength, Math.max(0.24, Math.min(0.62, force)));
  }

  // Tube contacts are de-bounced by the sector manager. This host owns the actual ship damage.
  function applyTubeCollisionDamage(contact, before) {
    if (!contact || !(Number(contact.force) > 0)) return null;
    triggerCollisionImpact(contact.force);
    const D = window.BCMShipDamage;
    if (!D) return null;
    // Correction points away from the rock; reverse it into the ship's own frame.
    const local = ship.position.clone().sub(before).applyQuaternion(ship.quaternion.clone().invert()).negate();
    if (local.lengthSq() > 1e-8) local.normalize();
    else local.set(0, -1, -1);
    const hit = D.hit({ z: local.z, x: local.x, side: local.y > 0 ? "high" : "low",
      power: Math.min(40, Number(contact.force) * 65) });
    window.BCMHullRepairState?.sync?.();
    return hit;
  }

  // Posts in the hold (IDEA-032): manned shields show as a bubble round the ship; the hold's gun fires out of its nose.
  let shieldBubble = null;
  const gunBolts = [];
  const gunFxFree = { tracer: [], flash: [] };
  const gunFxLimit = 12;

  function acquireGunFx(kind, color, opacity) {
    const free = gunFxFree[kind];
    let mesh = free.pop();
    if (!mesh) {
      const geometry = kind === "tracer"
        ? new THREE.CylinderGeometry(0.20, 0.20, 14, 6, 1, true)
        : new THREE.SphereGeometry(0.42, 8, 6);
      mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      if (kind === "tracer") {
        // Narrow hot core inside a coloured halo; no extra dynamic light or postprocessing.
        const halo = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        }));
        halo.scale.set(2.3, 1, 2.3);
        mesh.add(halo);
      }
    }
    mesh.material.color.setHex(color);
    mesh.material.opacity = opacity;
    if (kind === "tracer") {
      mesh.children[0].material.color.setHex(color);
      mesh.children[0].material.opacity = opacity * 0.18;
      mesh.material.color.lerp(new THREE.Color(0xffffff), 0.65);
    }
    return mesh;
  }
  function disposeGunFx(mesh) {
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.children.forEach(child => child.material.dispose()); // halo shares the core geometry
  }
  function retireGunFx(mesh, kind) {
    scene.remove(mesh);
    const free = gunFxFree[kind];
    if (free.length < gunFxLimit) free.push(mesh);
    else disposeGunFx(mesh);
  }
  function disposeAllGunFx() {
    gunBolts.forEach(b => { scene.remove(b.mesh); disposeGunFx(b.mesh); });
    gunBolts.length = 0;
    Object.values(gunFxFree).forEach(free => {
      free.forEach(disposeGunFx);
      free.length = 0;
    });
  }

  /** A bolt out of the ship: straight ahead, or turned by an aim of -1..1 (±60° across and up). */
  // The hull's nose in the world: the front of the flown hull (ship.visual), at its middle height. Measured once per hull,
  // in its own frame, so a turned ship keeps its muzzle.
  function shipMuzzle() {
    const rig = ship && ship.visual;
    if (!rig || !rig.children || !rig.children.length) return null;
    if (!rig.userData.bcmMuzzle) {
      rig.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(rig.matrixWorld).invert();
      const box = new THREE.Box3();
      rig.traverse((m) => {
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      });
      if (box.isEmpty()) return null;
      rig.userData.bcmMuzzle = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z);
    }
    return rig.localToWorld(rig.userData.bcmMuzzle.clone());
  }

  function shipBolt(aim, power, color, name) {
    if (!ship || !ship.position || !scene) return null;
    const dir = new THREE.Vector3(0, 0, -1);
    const yaw = Math.max(-1, Math.min(1, Number(aim && aim.yaw) || 0)) * (Math.PI / 3);
    const pitch = Math.max(-1, Math.min(1, Number(aim && aim.pitch) || 0)) * (Math.PI / 3);
    dir.applyEuler(new THREE.Euler(pitch, -yaw, 0, "YXZ")).applyQuaternion(ship.quaternion);
    // The aim line runs from the eye (the camera sits in the cockpit); the hit is counted along it (sector-space.js).
    const from = ship.position.clone().addScaledVector(dir, 3);
    // Owner 01.12.2026 (live): "выстрелы отдельно от корабля происходят где-то вдалеке". A line from the eye straight
    // ahead is a dot at the crosshair. The shot now leaves the hull's nose, below the eye, and flies as a tracer to the
    // point the crosshair shows 180 m out.
    const muzzle = shipMuzzle() || from.clone();
    const aimAt = ship.position.clone().addScaledVector(dir, 180);
    const way = aimAt.clone().sub(muzzle).normalize();
    const tracer = acquireGunFx("tracer", color, 0.55 + Math.max(0.2, Math.min(1, power)) * 0.45);
    tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way);
    tracer.position.copy(muzzle).addScaledVector(way, 7);
    tracer.name = name;
    scene.add(tracer);
    gunBolts.push({ mesh: tracer, kind: "tracer", life: 260 / 170, vel: way.clone().multiplyScalar(170) });
    // A flash at the nose: the player sees which ship fired.
    const flash = acquireGunFx("flash", color, 0.9);
    flash.position.copy(muzzle);
    flash.name = name + "-flash";
    scene.add(flash);
    gunBolts.push({ mesh: flash, kind: "flash", life: 0.1 });
    const bolt = tracer;
    // Whoever is out there (sector-space.js pirates) learns of the shot.
    window.dispatchEvent(new CustomEvent("bcm:ship-shot", { detail: { from: { x: from.x, y: from.y, z: from.z }, dir: { x: dir.x, y: dir.y, z: dir.z }, power } }));
    return bolt;
  }
  // The gunner in the hold (IDEA-032): the shot goes where the gunner aims (owner 30.11.2026: "второй пилот, вставший
  // за пушки, чтобы имел возможность управлять прицельно, куда стрелять").
  function gunnerShot(aim, power) {
    if (!running || !(Number(power) > 0.15)) return false;
    return !!shipBolt(aim, Math.max(0.2, Math.min(1, Number(power))), 0x74efff, "ship-gun-bolt");
  }
  window.BCMiniSimGunShot = gunnerShot;
  window.addEventListener("bcm:ship-gun", (event) => {
    gunnerShot(event.detail?.aim, event.detail?.power ?? 1);
  });
  // The pilot's own gun (owner 30.11.2026: "пилот корабля имеет простой выстрел перед собой по прямой"):
  // T, the left mouse button with the cursor captured, or held RT. As strong as the ship's gun system.
  let pilotShotCd = 0;
  function pilotShot() {
    if (tactics.active || tactics.padBlocked || pilotShotCd > 0 || !running) return false;
    // On the pad A is the door of the ship, and nobody shoots at a school.
    if (window.BCMSectorSpace?.footReady?.() || window.BCMSectorSpace?.onFoot?.()) return false;
    const D = window.BCMShipDamage;
    const guns = D && typeof D.effects === "function" ? D.effects().guns * (D.electricalPower?.() ?? 1) : 1;
    if(guns<=.15)return false;
    pilotShotCd = 0.35;
    return !!shipBolt({ yaw: 0, pitch: 0 }, guns, 0xffd27a, "ship-pilot-bolt");
  }
  // BUG-128: one press is one shot. A press while the gun rests waits for it, up to these seconds of flight time.
  // The hold keeps its own wait (hull-dive.js fireTaps), so it calls pilotShot, not this.
  let pilotShotWait = 0;
  function pilotTrigger() {
    const fired = pilotShot();
    pilotShotWait = !fired && pilotShotCd > 0 && !holdHasFlight() ? 0.45 : 0;
    return fired;
  }
  function stepPilotGun(dt) {
    pilotShotCd = Math.max(0, pilotShotCd - dt);
    if (pilotShotWait <= 0) return;
    pilotShotWait = Math.max(0, pilotShotWait - dt);
    // The press belongs to the flight it was made in: the hold, the Warp map or strategy opened since then drop it.
    if (holdHasFlight() || tactics.active || root.classList.contains("bcm-warp-open")) pilotShotWait = 0;
    else if (pilotShotCd <= 0) { pilotShotWait = 0; pilotShot(); }
  }
  window.BCMiniSimPilotShot = pilotShot;
  window.BCMiniSimPilotTrigger = pilotTrigger;
  let shipClassShared = "";
  // The hold owns the damage clock while it pauses flight. Render the current
  // shield state independently of physics, including the exterior behind it.
  function updateShipShieldVisual() {
    const D = window.BCMShipDamage;
    const p = D && typeof D.postPower === "function" ? D.postPower("shields") : 0;
    if (!shieldBubble && p > 0 && ship && ship.position) {
      shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 16),
        new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      shieldBubble.name = "ship-shields";
      scene.add(shieldBubble);
    }
    if (shieldBubble) {
      shieldBubble.visible = p > 0;
      shieldBubble.position.copy(ship.position);
      shieldBubble.material.opacity = 0.05 + p * 0.13;
    }
  }

  // The living deck can be opened before flight starts. Bind the very same
  // physical hull there, with the catalogue class and hold kit intact.
  function bindVoyageDamage(expectedId = chosenFlight?.id) {
    const D = window.BCMShipDamage;
    if (!D || typeof D.setShip !== "function" || !chosenFlight || chosenFlight.id !== expectedId) return null;
    if (shipClassShared !== chosenFlight.id || D.shipInfo?.().id !== chosenFlight.id) {
      D.setShip({ id: chosenFlight.id, name: chosenFlight.name, size: chosenFlight.size || "", category: chosenFlight.category || "",
        holdKit: (new URLSearchParams(location.search).get("bcm_hold_kit") || "") });
      shipClassShared = chosenFlight.id;
    }
    return D;
  }
  function updateShipPosts(dt) {
    const D = bindVoyageDamage();
    stepPilotGun(dt);
    // Bind identity before ticking; Hull Dive owns its own tick when open.
    if (D && !document.getElementById("bcm-hull-dive")) { D.step(dt, "space"); careShip(D); }
    for (let i = gunBolts.length - 1; i >= 0; i -= 1) {
      const b = gunBolts[i];
      b.life -= dt;
      if (b.vel) b.mesh.position.addScaledVector(b.vel, dt);
      else b.mesh.material.opacity *= Math.pow(0.82, dt * 60);
      if (b.life > 0) continue;
      retireGunFx(b.mesh, b.kind);
      gunBolts.splice(i, 1);
    }
  }

  function updateCollisionImpact(dt) {
    if (impact.strength <= 0) return;
    impact.strength = Math.max(0, impact.strength - dt / 1.5);
    if (impact.overlay) {
      const pulse = impact.strength * (0.78 + 0.22 * Math.sin(impact.strength * 24));
      impact.overlay.material.opacity = Math.max(0, pulse);
    }
    if (impact.light) {
      impact.light.intensity = impact.strength * 3.5;
      impact.light.position.copy(camera.position);
    }
  }

  function getSpaceZone(z) {
    if (z > -24.5) return "ROOM1";
    if (z >= -48.5) return "BLACK_HOLE";
    if (z >= -84.5) return "ROOM2";
    return "DEEP_SPACE";
  }

  function shellCrossed(before, after, edge) {
    return (before >= edge && after < edge) || (before <= edge && after > edge);
  }

  function hasOpenBacksideDoor(axis, edge, before, after) {
    if (!before || !after || !shellCrossed(before[axis], after[axis], edge)) return false;
    const delta = after[axis] - before[axis];
    if (Math.abs(delta) < 1e-9) return false;
    const t = (edge - before[axis]) / delta;
    if (t < 0 || t > 1) return false;
    const point = {
      x: before.x + (after.x - before.x) * t,
      y: before.y + (after.y - before.y) * t,
      z: before.z + (after.z - before.z) * t
    };

    // The craft has a nonzero radius. At panel seams, require every tile that
    // intersects its clearance envelope to be open, rather than a random tile
    // far away or a single tile that leaves a solid sliver in the doorway.
    const overlappingPanels = backside.panels.filter((panel) => {
      if (!panel.doorEligible || panel.normalAxis !== axis ||
          Math.abs(panel.base[axis] - edge) > 0.16) return false;
      return Math.abs(point[panel.tangentA] - panel.base[panel.tangentA]) <= panel.halfA + 0.82 &&
        Math.abs(point[panel.tangentB] - panel.base[panel.tangentB]) <= panel.halfB + 0.82;
    });
    return overlappingPanels.length > 0 &&
      overlappingPanels.every((panel) => panel.doorState === "OPEN");
  }

  function collideStarbaseShell(before, allowInteriorOpenings) {
    let blocked = false;
    const shellPadding = 1.2;

    starbaseHull.forEach((hull, index) => {
      // Collision is only for the physical starbase shell itself.
      // A small proximity envelope avoids treating the base collider as a
      // global Deep Space navigation wall.
      const nearX = Math.abs(ship.position.x) <= hull.outerX + shellPadding ||
        Math.abs(before.x) <= hull.outerX + shellPadding;
      const nearY = Math.abs(ship.position.y) <= hull.outerY + shellPadding ||
        Math.abs(before.y) <= hull.outerY + shellPadding;
      const nearZ = (
        Math.min(before.z, ship.position.z) <= hull.zMax + shellPadding &&
        Math.max(before.z, ship.position.z) >= hull.zMin - shellPadding
      );
      if (!(nearX && nearY && nearZ)) return;

      const zMin = hull.zMin;
      const zMax = hull.zMax;

      const zRelevant =
        (before.z >= zMin && before.z <= zMax) ||
        (ship.position.z >= zMin && ship.position.z <= zMax) ||
        (before.z < zMin && ship.position.z > zMax) ||
        (before.z > zMax && ship.position.z < zMin);

      if (!zRelevant) return;

      const room1 = index === 0;
      const frontOpeningZ = room1 ? -25.5 : -47.5;
      const rearCapZ = room1 ? 5.5 : -84.5;

      // The corridor mouth stays solid after a portal teleport. The ring between
      // that mouth and the photoli shell is the flyable cavity, so it may cross
      // the open front. Ships outside the shell are not grabbed by this Z plane.
      const inCorridorMouth =
        (Math.abs(before.x) <= 6.2 && Math.abs(before.y) <= 3.7) ||
        (Math.abs(ship.position.x) <= 6.2 && Math.abs(ship.position.y) <= 3.7);
      const crossedFront = shellCrossed(before.z, ship.position.z, frontOpeningZ);
      const frontDelta = ship.position.z - before.z;
      const frontT = Math.abs(frontDelta) > 1e-9 ? (frontOpeningZ - before.z) / frontDelta : -1;
      const frontX = before.x + (ship.position.x - before.x) * frontT;
      const frontY = before.y + (ship.position.y - before.y) * frontT;
      const centralFrontOpening = frontT >= 0 && frontT <= 1 &&
        Math.abs(frontX) <= 5.85 && Math.abs(frontY) <= 3.45;
      if (crossedFront && inCorridorMouth && !centralFrontOpening) {
        ship.position.z = before.z < frontOpeningZ
          ? frontOpeningZ - 0.06
          : frontOpeningZ + 0.06;
        ship.velocity.z = 0;
        blocked = true;
      }

      // Block crossing the visible outer shell in BOTH directions.
      // The old check only stopped outside -> inside, which made the hull noclip
      // when the ship tried to leave the room through a side wall.
      if (before.x < hull.outerX && ship.position.x >= hull.outerX &&
          !hasOpenBacksideDoor("x", hull.outerX, before, ship.position)) {
        ship.position.x = hull.outerX - 0.06;
        blocked = true;
      } else if (before.x > hull.outerX && ship.position.x <= hull.outerX &&
          !hasOpenBacksideDoor("x", hull.outerX, before, ship.position)) {
        ship.position.x = hull.outerX + 0.06;
        blocked = true;
      } else if (before.x > -hull.outerX && ship.position.x <= -hull.outerX &&
          !hasOpenBacksideDoor("x", -hull.outerX, before, ship.position)) {
        ship.position.x = -hull.outerX + 0.06;
        blocked = true;
      } else if (before.x < -hull.outerX && ship.position.x >= -hull.outerX &&
          !hasOpenBacksideDoor("x", -hull.outerX, before, ship.position)) {
        ship.position.x = -hull.outerX - 0.06;
        blocked = true;
      }

      if (before.y < hull.outerY && ship.position.y >= hull.outerY &&
          !hasOpenBacksideDoor("y", hull.outerY, before, ship.position)) {
        ship.position.y = hull.outerY - 0.06;
        blocked = true;
      } else if (before.y > hull.outerY && ship.position.y <= hull.outerY &&
          !hasOpenBacksideDoor("y", hull.outerY, before, ship.position)) {
        ship.position.y = hull.outerY + 0.06;
        blocked = true;
      } else if (before.y > -hull.outerY && ship.position.y <= -hull.outerY &&
          !hasOpenBacksideDoor("y", -hull.outerY, before, ship.position)) {
        ship.position.y = -hull.outerY + 0.06;
        blocked = true;
      } else if (before.y < -hull.outerY && ship.position.y >= -hull.outerY &&
          !hasOpenBacksideDoor("y", -hull.outerY, before, ship.position)) {
        ship.position.y = -hull.outerY - 0.06;
        blocked = true;
      }

      // Room 2's rear cap is solid except the corridor-sized exit. The old
      // check let the whole rear face, including the cavity, noclip outward.
      if (shellCrossed(before.z, ship.position.z, rearCapZ)) {
        const leavingThroughCorridor = !room1 && inCorridorMouth &&
          before.z > rearCapZ && ship.position.z < rearCapZ;
        const openBacksidePassage = hasOpenBacksideDoor("z", rearCapZ, before, ship.position);
        if (openBacksidePassage) {
          if (leavingThroughCorridor) exteriorFlight = true;
        } else {
          ship.position.z = before.z < rearCapZ ? rearCapZ - 0.06 : rearCapZ + 0.06;
          ship.velocity.z = 0;
          blocked = true;
        }
      }
    });

    return blocked;
  }

  function collideCorridorShell(before) {
    if (!before || !ship.position) return false;

    let blocked = false;
    const after = { x: ship.position.x, y: ship.position.y, z: ship.position.z };
    const rooms = [
      { zMin: -24.5, zMax: 5.45, xEdge: 6.0, yEdge: 3.5, frontZ: -25.5, rearZ: 5.5, room1: true },
      { zMin: -84.5, zMax: -47.46, xEdge: 6.0, yEdge: 3.5, frontZ: -47.5, rearZ: -84.5, room1: false }
    ];

    function crossingPoint(axis, edge) {
      if (!shellCrossed(before[axis], after[axis], edge)) return null;
      const delta = after[axis] - before[axis];
      if (Math.abs(delta) < 1e-9) return null;
      const t = (edge - before[axis]) / delta;
      if (t < 0 || t > 1) return null;
      return {
        t,
        x: before.x + (after.x - before.x) * t,
        y: before.y + (after.y - before.y) * t,
        z: before.z + (after.z - before.z) * t
      };
    }

    function pointOnSideWall(point, room) {
      return !!point && point.z >= room.zMin - 0.06 && point.z <= room.zMax + 0.06;
    }

    function pointOnCap(point, room) {
      return !!point && Math.abs(point.x) <= room.xEdge + 0.06 && Math.abs(point.y) <= room.yEdge + 0.06;
    }

    function collideSide(axis, edges, acrossAxis, acrossLimit, room) {
      const candidates = [];
      edges.forEach((edge) => {
        const point = crossingPoint(axis, edge);
        if (!point || !pointOnSideWall(point, room) || Math.abs(point[acrossAxis]) > acrossLimit + 0.06) return;
        candidates.push({ edge, t: point.t });
      });
      if (!candidates.length) return;
      candidates.sort((a, b) => a.t - b.t);
      const edge = candidates[0].edge;
      ship.position[axis] = before[axis] < edge ? edge - 0.06 : edge + 0.06;
      ship.velocity[axis] = 0;
      blocked = true;
    }

    rooms.forEach((room) => {
      // Side walls are finite surfaces; their infinite extensions remain open space.
      collideSide("x", [room.xEdge, -room.xEdge], "y", room.yEdge, room);
      collideSide("y", [room.yEdge, -room.yEdge], "x", room.xEdge, room);

      // Front caps occupy only the corridor cross-section.
      const frontPoint = crossingPoint("z", room.frontZ);
      const centralFrontOpening = !!frontPoint &&
        Math.abs(frontPoint.x) <= room.xEdge - 0.15 &&
        Math.abs(frontPoint.y) <= room.yEdge - 0.05;
      if (pointOnCap(frontPoint, room) && !centralFrontOpening) {
        ship.position.z = before.z < room.frontZ ? room.frontZ - 0.06 : room.frontZ + 0.06;
        ship.velocity.z = 0;
        blocked = true;
      }

      // Room 1 stays sealed. Room 2 retains its intended inside-to-space rear exit.
      const rearPoint = crossingPoint("z", room.rearZ);
      if (!pointOnCap(rearPoint, room)) return;
      if (room.room1) {
        ship.position.z = before.z < room.rearZ ? room.rearZ - 0.06 : room.rearZ + 0.06;
        ship.velocity.z = 0;
        blocked = true;
      } else {
        const rearPassageOpen = hasOpenBacksideDoor("z", room.rearZ, before, after);
        const leavingThroughRear = before.z > room.rearZ && after.z < room.rearZ;
        if (rearPassageOpen) {
          if (leavingThroughRear) exteriorFlight = true;
        } else {
          ship.position.z = before.z > room.rearZ ? room.rearZ + 0.06 : room.rearZ - 0.06;
          ship.velocity.z = 0;
          blocked = true;
        }
      }
    });

    // Z overlap alone must never drag a freely flying ship back into Room 1.
    if (!exteriorFlight) {
      const room1ZSpan =
        (before.z >= -25.5 && before.z <= 5.5) ||
        (after.z >= -25.5 && after.z <= 5.5);
      const nearRoom1CrossSection =
        (Math.abs(before.x) <= 6.05 && Math.abs(before.y) <= 3.6) ||
        (Math.abs(ship.position.x) <= 6.05 && Math.abs(ship.position.y) <= 3.6);

      if (room1ZSpan && nearRoom1CrossSection) {
        const room1X = 5.94;
        const room1Y = 3.44;
        const room1ZMin = -25.44;
        const room1ZMax = 5.44;
        if (ship.position.x > room1X) {
          ship.position.x = room1X;
          ship.velocity.x = 0;
          blocked = true;
        } else if (ship.position.x < -room1X) {
          ship.position.x = -room1X;
          ship.velocity.x = 0;
          blocked = true;
        }
        if (ship.position.y > room1Y) {
          ship.position.y = room1Y;
          ship.velocity.y = 0;
          blocked = true;
        } else if (ship.position.y < -room1Y) {
          ship.position.y = -room1Y;
          ship.velocity.y = 0;
          blocked = true;
        }
        if (ship.position.z > room1ZMax) {
          ship.position.z = room1ZMax;
          ship.velocity.z = 0;
          blocked = true;
        } else if (ship.position.z < room1ZMin) {
          ship.position.z = room1ZMin;
          ship.velocity.z = 0;
          blocked = true;
        }
      }
    }

    return blocked;
  }
  function collide(previousPosition) {
    if (race.active) {
      constrainRace();
      return;
    }
    // This is the position before velocity integration, passed in by updatePhysics.
    // The old local clone happened after integration and compared the new position
    // with itself, so wall-crossing checks silently became no-ops.
    const before = previousPosition && typeof previousPosition.clone === "function"
      ? previousPosition.clone()
      : ship.position.clone();
    const attempted = ship.position.clone();

    // A room exists in 3D, not just on the Z axis.
    // Being outside the corridor envelope means free space, even when the
    // ship's Z happens to overlap the room's longitudinal range.
    const room1Interior =
      before.z > -24.5 && before.z <= 5.45 &&
      Math.abs(before.x) <= 5.3 &&
      Math.abs(before.y) <= 3.2;

    const room2Interior =
      before.z >= -84.5 && before.z < -47.46 &&
      Math.abs(before.x) <= 5.3 &&
      Math.abs(before.y) <= 3.2;

    if (room1Interior) {
      exteriorFlight = false;

      // Hard labyrinth walls while actually inside Room 1.
      ship.position.x = Math.max(-5.3, Math.min(5.3, ship.position.x));
      ship.position.y = Math.max(-3.2, Math.min(3.2, ship.position.y));

      // Rear cap stays closed except the capdoor opening, which starts the track.
      if (ship.position.z > 5.2 && Math.abs(ship.position.x) < 2.15 && Math.abs(ship.position.y) < 1.7) {
        ship.position.z = 5.2;
        ship.velocity.z = 0;
        beginRaceCutscene();
      } else if (ship.position.z > 5.45) {
        ship.position.z = 5.45;
      }

      // Front opens only through the central corridor-sized opening.
      if (before.z < -24.5 && ship.position.z >= -24.5 &&
          (Math.abs(before.x) > 5.85 || Math.abs(before.y) > 3.45)) {
        ship.position.z = -24.46;
      }
    } else if (room2Interior) {
      exteriorFlight = false;

      // Hard labyrinth walls while actually inside Room 2.
      ship.position.x = Math.max(-5.3, Math.min(5.3, ship.position.x));
      ship.position.y = Math.max(-3.2, Math.min(3.2, ship.position.y));

      // Rear end is the deliberate exit to the exterior.
      if (ship.position.z < -84.5) {
        exteriorFlight = true;
      }

      // Return through the central front opening into the black-hole volume.
      // The unconditional clamp made the visible opening an invisible wall.
      if (!exteriorFlight && ship.position.z > -47.46) {
        const deltaZ = ship.position.z - before.z;
        const crossingT = Math.abs(deltaZ) > 1e-9 ? (-47.46 - before.z) / deltaZ : -1;
        const crossingX = before.x + (ship.position.x - before.x) * crossingT;
        const crossingY = before.y + (ship.position.y - before.y) * crossingT;
        const throughCentralReturn = crossingT >= 0 && crossingT <= 1 &&
          Math.abs(crossingX) <= 5.85 && Math.abs(crossingY) <= 3.45;
        if (throughCentralReturn) {
          exteriorFlight = true;
        } else {
          ship.position.z = -47.46;
        }
      }
    } else {
      // Outside both corridor footprints: free flight.
      // BLACK HOLE and DEEP SPACE do not impose room-style X/Y clamps.
      if (getSpaceZone(before.z) === "BLACK_HOLE" &&
          (Math.abs(before.x) > 6.0 || Math.abs(before.y) > 4.0)) {
        exteriorFlight = true;
      }

      // The ONLY remaining solid object here is the physical starbase shell.
      collideStarbaseShell(before, true);
    }

    // Enforce the visible corridor shell even when the previous frame
    // started just outside the old inner clamp. This closes the small "ghost"
    // penetration through Room 1/2 side walls.
    collideCorridorShell(before);

    // Compare against the post-integration position to detect only corrections,
    // not ordinary motion from the previous frame.
    const blockedX = attempted.x !== ship.position.x;
    const blockedY = attempted.y !== ship.position.y;
    const blockedZ = attempted.z !== ship.position.z;

    if (room0Labyrinth.active) {
      collideRoom0Labyrinth(before);
    }

    if (blockedX || blockedY || blockedZ) {
      const speed = ship.velocity.length();
      if (speed > 1.0) {
        triggerCollisionImpact(Math.min(0.62, speed / Math.max(1, ship.maxSpeed)));
      }
      if (blockedX) ship.velocity.x = 0;
      if (blockedY) ship.velocity.y = 0;
      if (blockedZ) ship.velocity.z = 0;
    }
  }

  // Exact constant-acceleration / linear-damping coefficients (ordinary mechanics, independent JS implementation).
  // Preserve 6DOF input and the existing per-ship speed cap. No extra physics substeps or allocations.
  function flightCoefficients(drag, dt) {
    const k = Math.max(0, drag);
    const x = k * dt;
    if (x < 1e-4) return { decay: 1 - x + x*x/2, impulse: dt*(1 - x/2 + x*x/6),
      distance: dt*dt*(0.5 - x/6 + x*x/24) };
    const impulse = -Math.expm1(-x) / k;
    return { decay: Math.exp(-x), impulse, distance: (dt - impulse) / k };
  }

  // Tactical sector view: one scene, one ship and the existing flight integrator.
  // The cockpit camera remains the reference for streaming and physical triggers.
  const tactics = { active:false, camera:null, focus:null, span:150, selected:null, target:null, course:null,
    waypoint:null, route:[], orders:[], appendOrder:false, approachId:null, followId:null,
    waiting:false, snapshot:null, sampled:0, button:null, panel:null, overlay:null, cursor:null,
    padA:false, padB:false, padX:false, padY:false, padL3:false, padRT:false, padBlocked:false, cameraReady:false, state:"", progress:0, best:Infinity, planAfter:0, drag:null, suppressClick:false };
  function tacticalAvailable() {
    return running && !miniSimReleased && !settings.open && !transitionBusy && !externalPause &&
      !race.active && !root.classList.contains("bcm-warp-open") &&
      !holdHasFlight() && !document.getElementById("bcm-ring-platformer") &&
      !document.getElementById("bcm-ring-transition") && !root.classList.contains("bcm-warp-maze-active") && !!scene && !!ship.position;
  }
  // Allocate existing hulls, not invented copies or wallet entitlements.
  function tacticalFleetEligible(docks,configured,current){
    const remaining=new Map();
    for(const item of configured||[]){
      const key=shipKey(item?.name);
      if(!key)continue;
      const n=item.quantity==null?1:Math.max(0,Math.floor(Number(item.quantity)||0));
      remaining.set(key,(remaining.get(key)||0)+n);
    }
    function take(unit){
      const key=[shipKey(unit?.name),shipKey(unit?.id)].find(k=>(remaining.get(k)||0)>0);
      if(!key)return false;
      remaining.set(key,remaining.get(key)-1);return true;
    }
    take(current);
    const result=new Set();
    const visible=docks.filter(d=>d.pivot&&d.pivot.visible!==false&&!d.pivot.userData?.bcmSectorHidden);
    for(const d of visible)if(d.pivot.userData?.playerParked){result.add(d);take(d);}
    for(const d of visible)if(!result.has(d)&&take(d))result.add(d);
    return result;
  }
  function tacticalFleetSelection(){
    const id=tactics.selected;
    if(!tactics.snapshot?.objects.some(o=>o.id===id&&o.commandable))return null;
    return dockedShips.find(d=>d.pivot?.uuid===id)||null;
  }
  function tacticalFleetOrder(d,point,append=false){
    if(!d||![point.x,point.y,point.z].every(Number.isFinite))return false;
    const pos=d.pivot.position;
    if(Math.hypot(point.x-pos.x,point.y-pos.y,point.z-pos.z)>450)return false;
    const f=d.fleetOrder||(d.fleetOrder={velocity:{x:0,y:0,z:0},target:null,queue:[],route:[],retry:0,state:"Стоянка"});
    if(append&&f.target){
      if(f.queue.length>=8)return false;
      f.queue.push({...point});
    }else{f.target={...point};f.queue=[];f.route=[];f.retry=0;f.waiting=false;}
    f.state="Выполняю приказ";return true;
  }
  function tacticalFleetStop(d){
    if(!d?.fleetOrder)return false;
    const f=d.fleetOrder;f.target=null;f.queue=[];f.route=[];f.retry=0;f.waiting=false;f.state="Торможение";return true;
  }
  function tacticalSnapshotNow() {
    if(!tacticalAvailable())return null;
    const open=window.BCMSectorSpace?.tacticalSnapshot?.();
    const lookId=window.BCMSectorLook?.current?.()||"oni-home";
    const at=window.BCMSectorLook?.neighboursAt?.()||[];
    const objects=(open?.objects||[]).filter(o=>o.kind!=="player");
    const ownId="player:"+chosenFlight.id;
    objects.unshift({id:ownId,kind:"player",name:chosenFlight.name,x:ship.position.x,y:ship.position.y,z:ship.position.z,radius:3});
    const scratch=new THREE.Vector3();
    function append(obj,kind,name,radius,extras={},viewOverride=null){
      if(!obj?.parent)return;
      // Honour ancestor visibility as well as the object's own flag.
      for(let node=obj;node;node=node.parent)if(node.userData?.bcmSectorHidden||(node.visible===false&&node!==viewOverride))return;
      const p=obj.getWorldPosition(scratch);
      objects.push({id:obj.uuid,kind,name,x:p.x,y:p.y,z:p.z,radius,...extras});
    }
    const home=lookId==="oni-home"||lookId==="akenat";
    if(home){
      append(spaceSatellite.stationMesh,"station","ONI CSS",10,{approachable:true},spaceSatellite.group);
      append(spacePlanet.mesh,"planet","ONICSS",3.15,{},spacePlanet.mesh);
      const gate=getTowerGateZone();
      // The existing approach trigger is also the strategic arrival point.
      if(gate?.mesh)append(gate.mesh,"landing","ONICSS · посадка",8,{approachable:true});
      const eligible=tacticalFleetEligible(dockedShips,window.GALIA_FLEET?.ships,chosenFlight);
      dockedShips.forEach(d=>append(d.pivot,"docked",d.name,Math.max(3,(d.length||12)*.5),
        {approachable:true,dock:true,commandable:eligible.has(d)}));
      spaceTraffic.pivots.forEach(p=>append(p,"traffic",p.name.replace("space-traffic-",""),5));
    }
    const extra=window.BCMSectorLook?.tacticalObjects?.()||[];
    objects.push(...extra);
    return {id:(open?.id||"sector")+":"+lookId+":"+at.join(","),kind:open?.kind||lookId,objects};
  }
  function tacticalClose() {
    if (!tactics.active) return;
    tactics.active=false; tacticalClearOrders(); tactics.snapshot=null; tactics.course=null; hideTow();
    if (ship.quaternion) {
      // The pilot gets the same course back, without a half-finished bank.
      const at=new THREE.Euler().setFromQuaternion(ship.quaternion,"YXZ");
      ship.quaternion.setFromEuler(new THREE.Euler(at.x,at.y,0,"YXZ"));
    }
    tactics.selected=null; tactics.padBlocked=true; tactics.cameraReady=false; tactics.drag=null; clearStoredInputState();
    if (tactics.panel) tactics.panel.hidden=true;
    if (tactics.overlay) tactics.overlay.hidden=true;
    syncStrategyLabel();
    root.classList.remove("bcm-tactical-active");
  }
  function tacticalToggle() {
    if(tactics.active){tacticalClose();return true;}
    const snap=tacticalSnapshotNow();
    if(!snap || !ship.position || !snap.objects.some(o=>o.kind==="player")) return false;
    clearStoredInputState(); disarmPointerFallback();
    if(document.pointerLockElement===canvas && document.exitPointerLock) document.exitPointerLock();
    tactics.active=true; tactics.snapshot=snap; tactics.sampled=performance.now();
    tactics.focus=ship.position.clone(); tactics.selected=snap.objects.find(o=>o.kind==="player").id;
    const station=snap.objects.find(o=>o.kind==="station"&&o.name==="ONI CSS");
    if(station&&ship.position.z>-84.5){
      tactics.span=Math.max(tactics.span,Math.min(420,Math.hypot(station.x-ship.position.x,station.z-ship.position.z)*1.35+40));
      tactics.focus.x=(ship.position.x+station.x)/2;tactics.focus.z=(ship.position.z+station.z)/2;
    }
    hideTow();
    tacticalClearOrders(); tactics.cameraReady=false; tactics.state="Готов к приказу";
    if(!tactics.camera) tactics.camera=new THREE.OrthographicCamera(-100,100,100,-100,0.1,2400);
    tactics.camera.up.set(0,0,-1);
    if(tactics.panel)tactics.panel.hidden=false;
    if(tactics.overlay)tactics.overlay.hidden=false;
    syncStrategyLabel();
    root.classList.add("bcm-tactical-active");
    return true;
  }
  function tacticalClearOrders() {
    tactics.target=null;tactics.waypoint=null;tactics.route=[];tactics.orders=[];
    tactics.appendOrder=false;tactics.approachId=null;tactics.followId=null;tactics.waiting=false;tactics.planAfter=0;
    tactics.progress=0;tactics.best=Infinity;
  }
  function tacticalStartOrder(order) {
    tactics.target={x:order.x,y:order.y,z:order.z};
    tactics.approachId=order.approachId||null;
    tactics.followId=order.followId||null;tactics.waiting=false;
    tactics.waypoint=null;tactics.route=[];tactics.planAfter=0;
    tactics.progress=0;tactics.best=Infinity;tactics.state="Выполняю приказ";
  }
  function tacticalPoint(x,z,y=ship.position.y,contextOrder=false,append=false,approachId=null,followId=null) {
    if(!tactics.active || ![x,y,z].every(Number.isFinite))return false;
    const own=tactics.snapshot?.objects.find(o=>o.kind==="player");
    const fleet=!contextOrder&&tacticalFleetSelection();
    if(fleet){
      if(Math.hypot(x-ship.position.x,y-ship.position.y,z-ship.position.z)>550)return false;
      const ok=tacticalFleetOrder(fleet,{x,y,z},append||tactics.appendOrder);
      tactics.state=ok?"Приказ кораблю · "+fleet.name:"Приказ недоступен";tactics.appendOrder=false;return ok;
    }
    if(!own || (!contextOrder&&tactics.selected!==own.id))return false;
    // Limit one order to the streamed local sector; do not jump beyond the loaded world.
    if(Math.hypot(x-ship.position.x,y-ship.position.y,z-ship.position.z)>650){tactics.state="Цель за пределами участка";return false;}
    const order={x,y,z,approachId,followId};
    if((append||tactics.appendOrder)&&tactics.target){
      if(tactics.orders.length>=8){tactics.state="Очередь заполнена";return false;}
      tactics.orders.push(order);tactics.state="Приказ добавлен · "+tactics.orders.length;
    }else{
      tacticalClearOrders();tacticalStartOrder(order);
    }
    tactics.appendOrder=false;
    return true;
  }
  function tacticalAdvanceOrder(message) {
    if(tactics.orders.length){tacticalStartOrder(tactics.orders.shift());return true;}
    tacticalClearOrders();tactics.state=message;return false;
  }
  function tacticalWait(message,now) {
    // The queue belongs to the player, not to a temporary obstruction.
    tactics.waiting=true;tactics.route=[];tactics.waypoint=null;
    tactics.best=Infinity;tactics.progress=0;tactics.planAfter=now+900;
    tactics.state=message;
  }
  // Segment/sphere clearance in real XYZ. Hidden Tufa remain anonymous rocks.
  function tacticalBlock(a,b,objects) {
    let hit=null, first=Infinity;
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=dx*dx+dy*dy+dz*dz;
    if(len<1e-8)return null;
    for(const o of objects){
      if(!o.solid||!Number.isFinite(o.radius))continue;
      const r=o.radius+5,ox=a.x-o.x,oy=a.y-o.y,oz=a.z-o.z;
      const c=ox*ox+oy*oy+oz*oz-r*r,dot=ox*dx+oy*dy+oz*dz;
      // Already in the margin: allow an outward escape, never an inward leg.
      if(c<0&&dot>=0)continue;
      const disc=dot*dot-len*c;
      if(disc<=0)continue;
      const enter=(-dot-Math.sqrt(disc))/len,leave=(-dot+Math.sqrt(disc))/len;
      if(leave<=0||enter>=1)continue;
      const t=Math.max(0,enter);
      if(t<first){first=t;hit=o;}
    }
    return hit;
  }
  function tacticalRoute(a,b,objects,budget=32) {
    const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
    const solid=objects.filter(o=>o.solid&&Number.isFinite(o.radius));
    if(solid.some(o=>dist(b,o)<o.radius+5))return null;
    // A bounded best-first search, returning only a COMPLETE clear route.
    // Expand the first obstruction from each candidate, not every rock in
    // the sector. Never chase a partial route into a blind pocket.
    const queue=[{p:a,path:[],cost:0,score:dist(a,b)}],seen=new Map();
    for(let n=0;n<budget&&queue.length;n++){
      queue.sort((x,y)=>x.score-y.score);
      const node=queue.shift(),p=node.p,o=tacticalBlock(p,b,solid);
      if(!o)return [...node.path,b];
      if(node.path.length>=5)continue;
      const dx=b.x-p.x,dz=b.z-p.z,len=Math.hypot(dx,dz);
      const ux=len<1e-6?1:-dz/len,uz=len<1e-6?0:dx/len;
      for(const factor of [1.35,1.8,2.5,3.4])for(const sign of [-1,1]){
        const r=(o.radius+8)*factor;
        for(const q of [{x:o.x+ux*r*sign,y:(p.y+b.y)*.5,z:o.z+uz*r*sign},{x:o.x,y:o.y+r*sign,z:o.z}]){
          if(dist(p,q)<3||dist(a,q)>800||solid.some(ob=>dist(q,ob)<ob.radius+5)||tacticalBlock(p,q,solid))continue;
          const cost=node.cost+dist(p,q),key=[q.x,q.y,q.z].map(v=>Math.round(v/2)).join(":");
          if((seen.get(key)??Infinity)<=cost)continue;
          seen.set(key,cost);
          queue.push({p:q,path:[...node.path,q],cost,score:cost+dist(q,b)});
        }
      }
    }
    return null;
  }
  function tacticalDetour(a,b,objects) {
    return tacticalRoute(a,b,objects)?.[0]||null;
  }
  function tacticalApproachPoint(p,target) {
    if(target.entry)return {...target.entry};
    const dx=p.x-target.x,dy=p.y-target.y,dz=p.z-target.z;
    const d=Math.hypot(dx,dy,dz);
    const radius=target.dock?Math.min(18,Math.max(8,target.radius+4)):
      target.kind==="station"?target.radius+10:0;
    if(!radius)return {x:target.x,y:target.y,z:target.z};
    if(d<=radius)return {x:p.x,y:p.y,z:p.z};
    return {x:target.x+dx/d*radius,y:target.y+dy/d*radius,z:target.z+dz/d*radius};
  }
  function tacticalDesired(p,v,target,limit,drag) {
    const dx=target.x-p.x,dy=target.y-p.y,dz=target.z-p.z,d=Math.hypot(dx,dy,dz);
    const speed=Math.min(limit*.8,d*1.4,Math.sqrt(12*d));
    const k=d>0.3?speed/d:0;
    return {x:(dx*k-v.x)*3+v.x*drag,y:(dy*k-v.y)*3+v.y*drag,z:(dz*k-v.z)*3+v.z*drag};
  }
  function tacticalFollowable(o) {
    return !!o&&["traffic","pirate","tufa"].includes(o.kind);
  }
  function tacticalTrackMotion(previous,next,seconds) {
    if(!previous||previous.id!==next.id||!Number.isFinite(seconds)||seconds<=0||seconds>1)return next;
    const old=new Map(previous.objects.map(o=>[o.id,o]));
    for(const o of next.objects){
      if(!tacticalFollowable(o))continue;
      const p=old.get(o.id);
      if(!p)continue;
      const vx=(o.x-p.x)/seconds,vy=(o.y-p.y)/seconds,vz=(o.z-p.z)/seconds;
      if(![vx,vy,vz].every(Number.isFinite)||Math.hypot(vx,vy,vz)>160)continue;
      const prior=p.motion;
      o.motion=prior?{x:prior.x*.35+vx*.65,y:prior.y*.35+vy*.65,z:prior.z*.35+vz*.65}:{x:vx,y:vy,z:vz};
    }
    return next;
  }
  function tacticalFollowGoal(p,target,limit) {
    const velocity=target.motion||{x:0,y:0,z:0};
    const speed=Math.hypot(velocity.x,velocity.y,velocity.z);
    const clearance=Math.max(24,(target.radius||0)+18);
    let dx=p.x-target.x,dy=p.y-target.y,dz=p.z-target.z;
    if(speed>1){dx=-velocity.x;dy=-velocity.y;dz=-velocity.z;}
    let d=Math.hypot(dx,dy,dz);
    if(d<1e-6){dx=1;dy=0;dz=0;d=1;}
    const k=clearance/d;
    const scale=speed>0?Math.min(1,Math.max(0,limit)*.7/speed):0;
    return {point:{x:target.x+dx*k,y:target.y+dy*k,z:target.z+dz*k},
      velocity:{x:velocity.x*scale,y:velocity.y*scale,z:velocity.z*scale},clearance};
  }
  function tacticalFollowDesired(p,v,goal,limit,drag) {
    const relative={x:v.x-goal.velocity.x,y:v.y-goal.velocity.y,z:v.z-goal.velocity.z};
    const acc=tacticalDesired(p,relative,goal.point,limit,drag);
    return {x:acc.x+goal.velocity.x*drag,y:acc.y+goal.velocity.y*drag,z:acc.z+goal.velocity.z*drag};
  }
  // Same continuous drag and obstacle planner as the occupied hull.
  function tacticalHeading(heading, vector, dt) {
    const h=Math.hypot(vector.x,vector.z), length=Math.hypot(h,vector.y);
    if(length<.03)return {yaw:heading.yaw,pitch:heading.pitch,aligned:true};
    const yaw=h>1e-6?Math.atan2(-vector.x,-vector.z):heading.yaw;
    const pitch=Math.atan2(vector.y,h);
    const delta=Math.atan2(Math.sin(yaw-heading.yaw),Math.cos(yaw-heading.yaw));
    const max=2.4*Math.max(0,Math.min(.1,dt));
    const nextYaw=heading.yaw+Math.max(-max,Math.min(max,delta));
    const nextPitch=heading.pitch+Math.max(-max,Math.min(max,pitch-heading.pitch));
    return {yaw:nextYaw,pitch:nextPitch,aligned:Math.abs(Math.atan2(Math.sin(yaw-nextYaw),Math.cos(yaw-nextYaw)))<.18&&Math.abs(pitch-nextPitch)<.18};
  }
  // The flown hull in the strategy view: nose to the ordered point, then along its own motion.
  // A climb keeps its yaw and never stands the hull on its tail; the bank follows the turn and levels out.
  function tacticalOwnHeading(heading,course,velocity,dt){
    const far=course&&Math.hypot(course.x,course.y,course.z)>3;
    const moving=Math.hypot(velocity.x,velocity.y,velocity.z)>.65;
    const to=far?course:moving?velocity:null, step=Math.max(0,Math.min(.1,dt));
    let next=heading;
    if(to){
      const h=Math.hypot(to.x,to.z), steep=h<Math.abs(to.y)*.05, rise=Math.max(.65,h*.68);
      next=tacticalHeading(heading,steep?{x:0,y:0,z:0}:{x:to.x,y:Math.max(-rise,Math.min(rise,to.y)),z:to.z},step);
    }
    const turn=Math.atan2(Math.sin(next.yaw-heading.yaw),Math.cos(next.yaw-heading.yaw));
    const bank=step>0?Math.max(-.42,Math.min(.42,turn/step*.18)):0;
    return {yaw:next.yaw,pitch:next.pitch,roll:heading.roll+(bank-heading.roll)*(1-Math.exp(-5*step))};
  }
  function tacticalFleetStep(f,p,objects,dt,radius,limit=16){
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    const solids=objects.filter(o=>o.solid).map(o=>({...o,radius:o.radius+Math.max(0,radius-5)}));
    f.retry=Math.max(0,f.retry-dt);
    if(f.target&&distance(p,f.target)<1.2&&Math.hypot(f.velocity.x,f.velocity.y,f.velocity.z)<.65){
      f.target=f.queue.shift()||null;f.route=[];f.retry=0;f.waiting=false;
    }
    if(f.route.length&&distance(p,f.route[0])<1.5)f.route.shift();
    if(f.target&&f.retry<=0){
      f.retry=.5;
      const legs=[p,...f.route,f.target];
      if(!f.route.length||legs.slice(1).some((q,i)=>tacticalBlock(legs[i],q,solids))){
        const route=tacticalRoute(p,f.target,solids,24);
        f.route=route?route.slice(0,-1):[];f.waiting=!route;
      }
    }
    let goal=f.target&&!f.waiting?(f.route[0]||f.target):p;
    if(tacticalBlock(p,goal,solids)){f.waiting=true;f.route=[];goal=p;}
    if(!f.target)f.waiting=false;
    const course={x:goal.x-p.x,y:goal.y-p.y,z:goal.z-p.z};
    const speed=Math.hypot(f.velocity.x,f.velocity.y,f.velocity.z);
    if(f.heading){
      const courseLength=Math.hypot(course.x,course.y,course.z);
      const moving=speed>.65;
      // Turn toward motion while braking; at rest turn toward the next waypoint before departure.
      const direction=moving?f.velocity:course;
      f.heading=tacticalHeading(f.heading,direction,dt);
      if(courseLength>1.2){
        const dot=moving?(course.x*f.velocity.x+course.y*f.velocity.y+course.z*f.velocity.z)/(speed*courseLength):1;
        if((moving&&dot<.35)||(!moving&&!f.heading.aligned))goal=p;
      }
    }
    const a=tacticalDesired(p,f.velocity,goal,limit,.4),m=flightCoefficients(.4,dt);
    const next={},velocity={};
    for(const k of ["x","y","z"]){
      const acc=Math.max(-10,Math.min(10,a[k]));
      next[k]=p[k]+f.velocity[k]*m.impulse+acc*m.distance;
      velocity[k]=f.velocity[k]*m.decay+acc*m.impulse;
    }
    if(tacticalBlock(p,next,solids)){
      f.velocity={x:0,y:0,z:0};f.waiting=true;f.route=[];f.retry=.25;f.state="Ожидаю проход";return {x:p.x,y:p.y,z:p.z};
    }
    f.velocity=velocity;
    f.state=f.waiting?"Ожидаю проход":f.target?"Выполняю приказ":Math.hypot(velocity.x,velocity.y,velocity.z)>.65?"Торможение":"Стоянка";
    return next;
  }
  function updateTacticalFleet(dt){
    if(!dockedShips.some(d=>d.fleetOrder))return;
    const look=window.BCMSectorLook?.current?.()||"oni-home";
    if(look!=="oni-home"&&look!=="akenat")return;
    const eligible=tacticalFleetEligible(dockedShips,window.GALIA_FLEET?.ships,chosenFlight);
    const open=window.BCMSectorSpace?.tacticalSnapshot?.();
    const solids=(open?.objects||[]).filter(o=>o.solid&&o.kind!=="player");
    const station=spaceSatellite.stationMesh;
    if(station?.parent){
      const q=station.getWorldPosition(new THREE.Vector3());solids.push({x:q.x,y:q.y,z:q.z,radius:12,solid:true});
    }
    solids.push({x:ship.position.x,y:ship.position.y,z:ship.position.z,radius:4,solid:true});
    for(const d of dockedShips){
      if(!d.pivot||d.pivot.visible===false||d.pivot.userData?.bcmSectorHidden)continue;
      const p=d.pivot.position;
      solids.push({id:d.pivot.uuid,x:p.x,y:p.y,z:p.z,radius:Math.max(3,(d.length||12)*.5),solid:true});
    }
    for(const d of dockedShips){
      const f=d.fleetOrder;if(!f||!d.pivot||d.pivot.visible===false||d.pivot.userData?.bcmSectorHidden)continue;
      const p=d.pivot.position;
      if(!eligible.has(d)||Math.hypot(p.x-ship.position.x,p.y-ship.position.y,p.z-ship.position.z)>600)tacticalFleetStop(d);
      if(!f.target&&Math.hypot(f.velocity.x,f.velocity.y,f.velocity.z)<.03)continue;
      const radius=Math.max(3,(d.length||12)*.5);
      if(!f.heading)f.heading={yaw:d.pivot.rotation.y,pitch:d.pivot.rotation.x};
      const next=tacticalFleetStep(f,p,solids.filter(o=>o.id!==d.pivot.uuid),dt,radius);
      p.set(next.x,next.y,next.z);
      const slot=solids.find(o=>o.id===d.pivot.uuid);if(slot)Object.assign(slot,next);
      d.pivot.rotation.set(f.heading.pitch,f.heading.yaw,0,"YXZ");
    }
  }
  function tacticalAcceleration(dt) {
    const p=ship.position,v=ship.velocity,now=performance.now();
    let goal=p,follow=null,followTarget=null;
    // On a disappeared target, finish this frame by braking. The next
    // queued order is resolved against its own live target on the next tick.
    let advanced=false;
    if(tactics.target&&tactics.followId){
      const selected=tactics.snapshot?.objects.find(o=>o.id===tactics.followId);
      if(!tacticalFollowable(selected)){tacticalAdvanceOrder("Сопровождаемый корабль потерян");advanced=true;}
      else {
        followTarget=selected;
        follow=tacticalFollowGoal(p,selected,ship.maxSpeed);
        tactics.target=follow.point;
      }
    }else if(tactics.target&&tactics.approachId){
      const selected=tactics.snapshot?.objects.find(o=>o.id===tactics.approachId&&o.approachable);
      if(!selected){tacticalAdvanceOrder("Цель больше недоступна");advanced=true;}
      else {
        const next=tacticalApproachPoint(p,selected);
        if(Math.hypot(next.x-tactics.target.x,next.y-tactics.target.y,next.z-tactics.target.z)>4){
          tactics.target=next;tactics.route=[];tactics.waypoint=null;
          if(!tactics.waiting)tactics.planAfter=0;
          tactics.best=Infinity;tactics.progress=0;
        }
      }
    }
    const target=advanced?null:tactics.target;
    const snapshot=tactics.snapshot?.objects||[];
    const objects=followTarget?[...snapshot.filter(o=>o.id!==followTarget.id),{...followTarget,solid:true}]:snapshot;
    if(target){
      const distance=Math.hypot(target.x-p.x,target.y-p.y,target.z-p.z);
      if(!follow&&distance<1.2&&v.length()<.65){
        tacticalAdvanceOrder("Прибыл");
      }else{
        if(tactics.waypoint&&Math.hypot(tactics.waypoint.x-p.x,tactics.waypoint.y-p.y,tactics.waypoint.z-p.z)<2){
          tactics.route.shift();tactics.waypoint=tactics.route[0]||null;
          tactics.best=Infinity;tactics.progress=0;tactics.planAfter=0;
        }
        if(now>=tactics.planAfter){
          tactics.planAfter=now+200;
          const legs=[p,...tactics.route,target];
          const blocked=legs.slice(1).some((q,i)=>tacticalBlock(legs[i],q,objects));
          if(blocked||tactics.waiting){
            const route=tacticalRoute(p,target,objects);
            if(!route)tacticalWait("Ожидаю свободный проход",now);
            else {
              tactics.route=route.slice(0,-1);tactics.waypoint=tactics.route[0]||null;
              tactics.best=Infinity;tactics.progress=0;tactics.waiting=false;
              tactics.state=follow?"Сопровождение":"Выполняю приказ";
            }
          }else if(objects.some(o=>o.solid&&Math.hypot(target.x-o.x,target.y-o.y,target.z-o.z)<o.radius+5)){
            tacticalWait("Цель внутри препятствия · ожидание",now);
          }
        }
        if(!tactics.waiting){
          goal=tactics.waypoint||target;
          if(tacticalBlock(p,goal,objects)){
            tacticalWait("Торможение перед препятствием",now);goal=p;
          }else{
            const remaining=Math.hypot(goal.x-p.x,goal.y-p.y,goal.z-p.z);
            if(remaining<tactics.best-.35){tactics.best=remaining;tactics.progress=0;}
            // With nobody at the helm the way is not blocked: the order waits for the pilot.
            else if(!calicoHelmNote&&(!follow||tactics.waypoint))tactics.progress+=dt;
            if(tactics.progress>14){tacticalWait("Перестраиваю заблокированный маршрут",now);goal=p;}
            else if(follow&&!tactics.waypoint)tactics.state=remaining<4?"Держу дистанцию":"Сопровождение";
          }
        }
      }
    }
    tactics.course={x:goal.x-p.x,y:goal.y-p.y,z:goal.z-p.z};
    const a=follow&&!tactics.waiting&&!tactics.waypoint&&goal===target
      ?tacticalFollowDesired(p,v,follow,ship.maxSpeed,ship.linearDrag)
      :tacticalDesired(p,v,goal,ship.maxSpeed,ship.linearDrag);
    const acc=new THREE.Vector3(a.x,a.y,a.z).applyQuaternion(ship.quaternion.clone().invert());
    acc.x=Math.max(-ship.strafeThrust,Math.min(ship.strafeThrust,acc.x));
    acc.y=Math.max(-ship.verticalThrust,Math.min(ship.verticalThrust,acc.y));
    acc.z=Math.max(-ship.thrust,Math.min(ship.thrust,acc.z));
    return acc.applyQuaternion(ship.quaternion);
  }
  function tacticalApproach() {
    const selected=tactics.snapshot?.objects.find(o=>o.id===tactics.selected);
    if(!selected||!selected.approachable){tactics.state="Выбери станцию, посадку или корабль";return false;}
    const p=tacticalApproachPoint(ship.position,selected);
    if(selected.dock&&dockInReach(dockedShips.find(d=>d.pivot?.uuid===selected.id))){
      tacticalClearOrders();tactics.state="Корабль рядом · можно пересесть";return true;
    }
    return tacticalPoint(p.x,p.z,p.y,true,false,selected.id);
  }
  function tacticalBoard() {
    const selected=tactics.snapshot?.objects.find(o=>o.id===tactics.selected);
    const dock=selected?.dock?dockedShips.find(d=>d.pivot?.uuid===selected.id):null;
    if(!dockInReach(dock)){tactics.state="Выбери корабль в радиусе пересадки";return false;}
    return tryTransferDock(dock);
  }
  function tacticalFollow() {
    const selected=tactics.snapshot?.objects.find(o=>o.id===tactics.selected);
    if(!tacticalFollowable(selected)){tactics.state="Выбери движущийся корабль";return false;}
    const goal=tacticalFollowGoal(ship.position,selected,ship.maxSpeed).point;
    return tacticalPoint(goal.x,goal.z,goal.y,true,false,null,selected.id);
  }
  function tacticalContextAction() {
    const selected=tactics.snapshot?.objects.find(o=>o.id===tactics.selected);
    if(tacticalFollowable(selected))return tacticalFollow();
    if(selected?.dock&&dockInReach(dockedShips.find(d=>d.pivot?.uuid===selected.id)))return tacticalBoard();
    return tacticalApproach();
  }
  function tacticalFocusShip() {
    if(!tactics.active)return;
    tactics.focus.copy(ship.position);
    tactics.selected=tactics.snapshot.objects.find(o=>o.kind==="player")?.id;
  }
  function tacticalStop() {
    const fleet=tacticalFleetSelection();if(fleet){tacticalFleetStop(fleet);tactics.state="Торможение · "+fleet.name;return;}
    tacticalClearOrders();tactics.state="Торможение";
  }
  function tacticalScreenPoint(cx,cy) {
    const rect=canvas.getBoundingClientRect(),cam=tactics.camera;
    if(!cam||!tactics.cameraReady||!rect.width||!rect.height)return null;
    const ndc=new THREE.Vector2((cx-rect.left)/rect.width*2-1,1-(cy-rect.top)/rect.height*2);
    const ray=new THREE.Raycaster();ray.setFromCamera(ndc,cam);
    const p=new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-ship.position.y),p);
  }
  function tacticalClick(cx,cy,forceMove=false,append=false) {
    const p=tacticalScreenPoint(cx,cy);
    if(!p)return;
    const rect=canvas.getBoundingClientRect(),cam=tactics.camera;
    let chosen=null,best=20;
    if(!forceMove) for(const o of tactics.snapshot?.objects||[]){
      const q=new THREE.Vector3(o.x,o.y,o.z).project(cam);
      if(q.z<-1||q.z>1)continue;
      const d=Math.hypot(cx-(rect.left+(q.x+1)*rect.width/2),cy-(rect.top+(1-q.y)*rect.height/2));
      if(d<best){best=d;chosen=o;}
    }
    if(chosen){tactics.selected=chosen.id;return;}
    const fleet=tacticalFleetSelection();
    tacticalPoint(p.x,p.z,fleet?fleet.pivot.position.y:ship.position.y,false,append);
  }
  function tacticalPoll(dt,now,menuOwnsPad=false) {
    let gp=null;
    try{gp=Array.from(navigator.getGamepads?.()||[]).find(g=>g&&g.connected);}catch(e){}
    const on=n=>!!(gp?.buttons?.[n]?.pressed||gp?.buttons?.[n]?.value>.5), a=on(0), b=on(1), x=on(2), y=on(3), l3=on(10), rt=on(7);
    // Consume edges while Calico owns input; preserve tactical selection and
    // route, rather than closing strategy because its flight clock is paused.
    if(menuOwnsPad||document.querySelector?.("dialog[data-calico-deck][open], [data-bcm-deck-underlay]")){
      tactics.padA=a;tactics.padB=b;tactics.padX=x;tactics.padY=y;tactics.padL3=l3;tactics.padRT=rt;return;
    }
    if(tactics.active&&y&&!tactics.padY){
      tactics.padY=true;const board=tactics.panel?.querySelector('[data-calico-entry="strategy"]');
      if(board){board.click();return;}
    }
    // R3 is already reserved by Hull Dive. B toggles strategy only in the flight context.
    if(b&&!tactics.padB)tacticalToggle();
    if(tactics.active && gp)for(let i=0;i<gp.buttons.length;i++)pad.prev[i]=on(i);
    if(tactics.padBlocked && !a&&!on(7))tactics.padBlocked=false;
    if(tactics.active){
      if(!tacticalAvailable()){tacticalClose();}
      else if(now-tactics.sampled>120){
        const snap=tacticalSnapshotNow();
        if(!snap||snap.id!==tactics.snapshot.id||snap.objects.find(o=>o.kind==="player")?.id!==tactics.snapshot.objects.find(o=>o.kind==="player")?.id)tacticalClose();
        else{tactics.snapshot=tacticalTrackMotion(tactics.snapshot,snap,(now-tactics.sampled)/1000);tactics.sampled=now;}
      }
    }
    if(tactics.button && !tactics.active && now-tactics.sampled>250){
      tactics.button.hidden=!tacticalAvailable();tactics.sampled=now;
    }
    if(tactics.active){
      {
        const ax=gp?.axes||[], dead=v=>Math.abs(v||0)>.18?v:0;
        const panX=(keys.KeyD?1:0)-(keys.KeyA?1:0)+dead(ax[0]);
        const panZ=(keys.KeyS?1:0)-(keys.KeyW?1:0)+dead(ax[1]);
        tactics.focus.x+=panX*tactics.span*dt*.8;tactics.focus.z+=panZ*tactics.span*dt*.8;
        const offX=tactics.focus.x-ship.position.x,offZ=tactics.focus.z-ship.position.z,off=Math.hypot(offX,offZ);
        if(off>550){tactics.focus.x=ship.position.x+offX*550/off;tactics.focus.z=ship.position.z+offZ*550/off;}
        const zoom=(on(5)?1:0)-(on(4)?1:0);
        tactics.span=Math.max(35,Math.min(420,tactics.span*Math.exp(zoom*dt*1.8)));
        if(a&&!tactics.padA){const r=canvas.getBoundingClientRect();tacticalClick(r.left+r.width/2,r.top+r.height/2,tactics.appendOrder);}
        if(l3&&!tactics.padL3)tacticalFocusShip();
        if(rt&&!tactics.padRT)tacticalStop();
        if(x&&!tactics.padX)tacticalContextAction();
      }
    }
    tactics.padA=a;tactics.padB=b;tactics.padX=x;tactics.padY=y;tactics.padL3=l3;tactics.padRT=rt;
  }
  function tacticalRender() {
    const cam=tactics.camera,rect=canvas.getBoundingClientRect(), aspect=(rect.width||1)/(rect.height||1);
    cam.left=-tactics.span*aspect/2;cam.right=-cam.left;cam.top=tactics.span/2;cam.bottom=-cam.top;
    cam.position.set(tactics.focus.x,ship.position.y+800,tactics.focus.z);
    cam.lookAt(tactics.focus.x,ship.position.y,tactics.focus.z);cam.updateProjectionMatrix();cam.updateMatrixWorld();tactics.cameraReady=true;
    // Render the existing scene. Distant neighbour markers are camera-relative sky decorations, not selectable places.
    const neighbours=scene.getObjectByName("sector-neighbours");const wasVisible=neighbours?.visible;
    const lookId=window.BCMSectorLook?.current?.()||"oni-home";
    const temporary=[];
    // The pilot's zone culling must not hide ONI CSS in the overhead view.
    if(lookId==="oni-home"||lookId==="akenat"){
      for(const obj of [spaceSatellite.group,spacePlanet.mesh]){
        if(obj&&!obj.visible&&!obj.userData?.bcmSectorHidden){obj.visible=true;temporary.push(obj);}
      }
    }
    if(neighbours)neighbours.visible=false;
    try{renderer.render(scene,cam);}finally{
      if(neighbours)neighbours.visible=wasVisible;
      for(const obj of temporary)obj.visible=false;
    }
    const ctx=tactics.overlay.getContext("2d"),w=Math.round(rect.width),h=Math.round(rect.height);
    if(!ctx||!w||!h)return;
    const rr=root.getBoundingClientRect();
    const css= tactics.overlay.style;
    css.left=(rect.left-rr.left)+"px";css.top=(rect.top-rr.top)+"px";css.width=w+"px";css.height=h+"px";
    if(tactics.overlay.width!==w)tactics.overlay.width=w;if(tactics.overlay.height!==h)tactics.overlay.height=h;
    ctx.clearRect(0,0,w,h);
    const project=o=>{const q=new THREE.Vector3(o.x,o.y,o.z).project(cam);return {x:(q.x+1)*w/2,y:(1-q.y)*h/2,visible:Math.abs(q.x)<=1&&Math.abs(q.y)<=1&&Math.abs(q.z)<=1};};
    const own=tactics.snapshot?.objects.find(o=>o.kind==="player"), selected=tactics.snapshot?.objects.find(o=>o.id===tactics.selected);
    ctx.font="12px system-ui";ctx.lineWidth=1.5;
    for(const o of tactics.snapshot?.objects||[]){
      const p=project(o);if(!p.visible)continue;
      if(o.kind==="obstacle"&&o.id!==tactics.selected)continue;
      const color=o.kind==="player"||o.commandable?"#8fffd2":o.kind==="pirate"||o.kind==="tufa"?"#ff856f":"#c8d8ff";
      ctx.strokeStyle=color;ctx.fillStyle=color;
      const radius=Math.max(7,Math.min(38,o.radius*h/tactics.span+3));
      ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.stroke();
      if(o.id===tactics.selected||o.kind==="player"||o.kind==="station"||o.kind==="landing"){ctx.fillText(o.kind==="player"?"СВОЙ КОРАБЛЬ":(o.name||o.kind.toUpperCase()),p.x+radius+3,p.y-3);}
    }
    // BUG-116: a ship that cannot fly says so beside itself, not only in the panel.
    if(calicoHelmNote&&own){
      const p=project(own);
      ctx.save();ctx.font="700 15px system-ui";ctx.textAlign="center";
      const half=ctx.measureText(calicoHelmNote).width/2+8,x=Math.max(half+4,Math.min(w-half-4,p.x)),y=p.y-34;
      ctx.fillStyle="#2a1206e6";ctx.fillRect(x-half,y-17,half*2,25);ctx.fillStyle="#ffc95c";ctx.fillText(calicoHelmNote,x,y);ctx.restore();
    }
    if(tactics.target&&own){
      const p=project(ship.position),q=project(tactics.target);
      ctx.strokeStyle="#8fffd2";ctx.setLineDash([6,5]);ctx.beginPath();ctx.moveTo(p.x,p.y);
      for(const waypoint of tactics.route){const t=project(waypoint);ctx.lineTo(t.x,t.y);}
      ctx.lineTo(q.x,q.y);for(const order of tactics.orders){const t=project(order);ctx.lineTo(t.x,t.y);}ctx.stroke();ctx.setLineDash([]);ctx.strokeRect(q.x-5,q.y-5,10,10);
      tactics.orders.forEach((order,i)=>{const t=project(order);if(t.visible){ctx.strokeRect(t.x-4,t.y-4,8,8);ctx.fillText(String(i+2),t.x+6,t.y-4);}});
    }
    for(const d of dockedShips){
      const f=d.fleetOrder;if(!f?.target||!tactics.snapshot?.objects.some(o=>o.id===d.pivot.uuid&&o.commandable))continue;
      const p=project(d.pivot.position);ctx.strokeStyle=d.pivot.uuid===tactics.selected?"#8fffd2":"#64b9d5";
      ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(p.x,p.y);
      for(const leg of [...f.route,f.target,...f.queue]){const q=project(leg);ctx.lineTo(q.x,q.y);}
      ctx.stroke();ctx.setLineDash([]);
    }
    ctx.strokeStyle="#c8d8ff88";ctx.beginPath();ctx.moveTo(w/2-8,h/2);ctx.lineTo(w/2+8,h/2);ctx.moveTo(w/2,h/2-8);ctx.lineTo(w/2,h/2+8);ctx.stroke();
    tacticalHelp();
    const label=(selected?.kind==="player"?"Свой корабль":selected?.name||selected?.kind||"Нет выбора")+
      " · "+(calicoHelmNote||tactics.state)+" · "+Math.round(ship.velocity.length())+" м/с"+
      (tactics.target?" · "+Math.round(Math.hypot(ship.position.x-tactics.target.x,ship.position.y-tactics.target.y,ship.position.z-tactics.target.z))+" м":"")+
      (tactics.orders.length?" · очередь "+tactics.orders.length:"")+(tactics.appendOrder?" · добавление точки":"");
    const fleet=tacticalFleetSelection(),f=fleet?.fleetOrder;
    const display=fleet?fleet.name+" · "+(f?.state||"Стоянка")+" · "+Math.round(Math.hypot(f?.velocity.x||0,f?.velocity.y||0,f?.velocity.z||0))+" м/с · очередь "+(f?.queue.length||0):label;
    if(tactics.cursor.textContent!==display)tactics.cursor.textContent=display;
  }
  // IDEA-151: the line names the controls of the device in hand; scripts/gamepad-labels.test.mjs presses each named button.
  function tacticalHelp() {
    const kind=window.BCMInputDevice?.kind||"pointer";
    if(!tactics.help||tactics.helpKind===kind)return;
    tactics.helpKind=kind;
    tactics.help.textContent=kind==="pad"
      ? "Геймпад: стик — обзор, A — выбор или приказ, X — к цели, Y — на борт, L3 — свой корабль, RT — стоп, LB / RB — масштаб, B — пилот, R3 — трюм."
      : kind==="touch"
        ? "Касание — выбор или приказ, тяни — обзор, + и − — масштаб."
        : "Клик — выбор или приказ, правая кнопка — добавить точку, WASD или тяни — обзор, колесо — масштаб, M / Esc — пилот, U — трюм.";
  }
  function syncStrategyLabel() {
    if (!tactics.button) return;
    const kind = window.BCMInputDevice?.kind || "pointer";
    const label = interfaceLanguage === "en"
      ? (tactics.active ? "PILOT" : "STRATEGY")
      : (tactics.active ? "ПИЛОТ" : "СТРАТЕГИЯ");
    tactics.button.textContent = label + (kind === "touch" ? "" : kind === "pad" ? " · B" : " · M");
  }
  function bindTactics() {
    const button=document.createElement("button"),panel=document.createElement("div"),overlay=document.createElement("canvas");
    tactics.button=button;tactics.panel=panel;tactics.overlay=overlay;
    button.type="button";button.dataset.tacticalToggle="";button.hidden=true;
    syncStrategyLabel();
    window.addEventListener("bcm:input-device", syncStrategyLabel);
    window.addEventListener("bcm:flight-language", syncStrategyLabel);
    button.style.cssText="position:absolute;z-index:24;padding:8px;color:#d9f7ff;background:#102333;border:1px solid #7bb8cd;border-radius:4px;cursor:pointer";
    panel.dataset.tacticalPanel="";panel.hidden=true;panel.style.cssText="position:absolute;z-index:24;max-width:min(280px,45%);padding:9px;background:#0a1926e8;color:#def5ff;font:12px system-ui;border:1px solid #7bb8cd";
    const info=document.createElement("div");tactics.cursor=info;panel.append(info);
    const help=tactics.help=document.createElement("div");help.dataset.tacticalHelp="";panel.append(help);tacticalHelp();
    const control=(label,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.style.margin="5px 4px 0 0";b.addEventListener("click",fn);panel.append(b);};
    control("К кораблю",tacticalFocusShip);
    control("К цели",tacticalContextAction);control("Пересесть",tacticalBoard);
    control("Сопровождать",tacticalFollow);
    control("След. приказ",()=>tacticalAdvanceOrder("Очередь завершена"));
    control("Стоп",tacticalStop);
    control("+ приказ",()=>{tactics.appendOrder=!tactics.appendOrder;});
    control("+",()=>{tactics.span=Math.max(35,tactics.span/1.3);});
    control("−",()=>{tactics.span=Math.min(420,tactics.span*1.3);});
    overlay.hidden=true;overlay.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:12";
    root.append(overlay,button,panel);button.addEventListener("click",tacticalToggle);
    canvas.addEventListener("click",e=>{if(tactics.active&&!tactics.suppressClick)tacticalClick(e.clientX,e.clientY,tactics.appendOrder||e.shiftKey,e.shiftKey);tactics.suppressClick=false;});
    canvas.addEventListener("pointerdown",e=>{
      if(!tactics.active||e.button!==0)return;
      tactics.suppressClick=false;tactics.drag={id:e.pointerId,x:e.clientX,y:e.clientY,total:0};
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener("pointermove",e=>{
      const d=tactics.drag;if(!tactics.active||!d||d.id!==e.pointerId)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;d.total+=Math.hypot(dx,dy);d.x=e.clientX;d.y=e.clientY;
      if(d.total>7){const h=canvas.getBoundingClientRect().height||1;tactics.focus.x-=dx*tactics.span/h;tactics.focus.z-=dy*tactics.span/h;tactics.suppressClick=true;}
    });
    const end=e=>{if(tactics.drag?.id===e.pointerId)tactics.drag=null;};
    canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",end);
    canvas.addEventListener("contextmenu",e=>{if(tactics.active){e.preventDefault();tacticalClick(e.clientX,e.clientY,true,e.shiftKey);}});
    canvas.addEventListener("wheel",e=>{if(tactics.active){e.preventDefault();tactics.span=Math.max(35,Math.min(420,tactics.span*Math.exp(e.deltaY*.001)));}},{passive:false});
  }

  // BUG-096: a wrecked ship was saved wrecked, and the flight only stood still. When thrust is asked for and cannot come, the
  // reason and one button stay on the screen; the same button is in the settings.
  const tow={button:null,since:0,padWas:true,aid:false,aidedAt:-Infinity};
  function refitShip() {
    const D=bindVoyageDamage();if(!D?.refit)return false;
    if(!window.BCMCalicoVoyageHost?.refit?.(chosenFlight.id))D.refit();
    hideTow();setStatus(window.BCMDialogue?.language==="en"?"SHIP REFITTED · READY TO FLY":"КОРАБЛЬ ПОЧИНЕН · МОЖНО ЛЕТЕТЬ");
    return true;
  }
  // BUG-116: an unconscious pilot needs first aid, not a new ship. Down again within 90 s (no air): the whole refit is offered.
  function towPress() {
    // BUG-140: raised on a ship without air he fell again a minute later, and the button came back for ever. The ship is mended first.
    if(tow.aid){window.BCMCalicoVoyageHost?.aidPilot?.(chosenFlight.id);tow.aidedAt=performance.now();}
    return refitShip();
  }
  /* BUG-140 (owner 30.12.2026: "the ship does not fly, all the time it asks me to raise the pilot… it breaks again and again"). While one simply flies
     and nobody has hit the ship for a while, the Crew keeps it able to fly by itself. In a fight, and when the player is in the hold, nothing is mended for him. */
  const CARE={calm:12000,thrust:.4},care={at:0,hits:-1,quiet:0};
  function careShip(D,now=performance.now()) {
    if(now<care.at)return false;care.at=now+1000;
    const hits=Number(D.ship?.()?.hits)||0;if(hits!==care.hits){if(care.hits>=0)care.quiet=now;care.hits=hits;}
    if(now-care.quiet<CARE.calm||D.visiting?.()||document.getElementById("bcm-hull-dive")||document.querySelector("dialog[data-calico-deck][open]"))return false;
    const helm=chosenFlight.id==="calico-evac"?window.BCMCalicoVoyageHost?.helmStatus?.(chosenFlight.id,{peek:true}):null;
    if((D.effects?.().thrust??1)>=CARE.thrust&&helm?.reason!=="down"&&helm?.reason!=="power")return false;
    return refitShip();
  }
  function hideTow(){tow.since=0;tow.padWas=true;if(tow.button)tow.button.hidden=true;}
  function offerTow(reason,now=performance.now(),down=false) {
    tow.since||=now;
    if(now-tow.since<1500)return;
    const en=window.BCMDialogue?.language==="en";
    if(!tow.button){
      const b=tow.button=document.createElement("button");b.type="button";b.dataset.shipRefit="";
      b.style.cssText="position:absolute;left:50%;bottom:16%;transform:translateX(-50%);z-index:30;min-height:52px;max-width:88vw;padding:10px 22px;border:2px solid #ffc95c;border-radius:12px;background:#0d2230f2;color:#fff3d6;font:700 17px/1.3 system-ui;cursor:pointer";
      b.addEventListener("click",towPress);root.append(b);
    }
    tow.aid=down&&now-tow.aidedAt>90000;
    const text=reason+" — "+(tow.aid?(en?"MEND THE SHIP AND RAISE THE PILOT · A / Enter":"ПОЧИНИТЬ КОРАБЛЬ И ПОДНЯТЬ ПИЛОТА · A / Enter"):en?"REPAIR THE SHIP · A / Enter":"ПОЧИНИТЬ КОРАБЛЬ · A / Enter");
    if(tow.button.textContent!==text)tow.button.textContent=text;
    if(tow.button.hidden)tow.padWas=true;
    tow.button.hidden=false;
    let press=false;try{press=!!navigator.getGamepads?.()?.[pad.index]?.buttons?.[0]?.pressed;}catch(e){}
    if(press&&!tow.padWas)towPress();
    tow.padWas=press;
  }
  window.addEventListener("keydown",e=>{if(e.code==="Enter"&&tow.button&&!tow.button.hidden&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();towPress();}},true);

  // BUG-085: out of a landed ship and back into it. One button for a finger, a mouse, Enter and A.
  const foot={button:null,padWas:true};
  function footCan() {
    const S=window.BCMSectorSpace;
    if(!S?.footReady||!running||settings.open||tactics.active||transitionBusy||externalPause||holdHasFlight()||
      root.classList.contains("bcm-warp-open")||(tow.button&&!tow.button.hidden))return "";
    return S.footReady()?"out":S.canBoard()?"in":"";
  }
  function footPress() {
    const can=footCan(),S=window.BCMSectorSpace;
    if(!can||!(can==="out"?S.stepOut():S.board()))return false;
    ship.angularVelocity.set(0,0,0);foot.padWas=true;
    return true;
  }
  function footButton() {
    const can=footCan();
    if(!can){if(foot.button)foot.button.hidden=true;foot.padWas=true;return;}
    if(!foot.button){
      const b=foot.button=document.createElement("button");b.type="button";b.dataset.shipFoot="";
      b.style.cssText="position:absolute;left:50%;bottom:16%;transform:translateX(-50%);z-index:23;min-height:52px;max-width:60vw;padding:10px 22px;border:2px solid #ffe08a;border-radius:12px;background:#0d2230e0;color:#fff3d6;font:700 17px/1.3 system-ui;cursor:pointer";
      b.addEventListener("click",()=>{footPress();b.blur();});root.append(b);
    }
    const en=window.BCMDialogue?.language==="en",kind=window.BCMInputDevice?.kind||"pointer";
    const text=(can==="out"?(en?"LEAVE THE SHIP":"ВЫЙТИ ИЗ КОРАБЛЯ"):(en?"BOARD THE SHIP":"СЕСТЬ В КОРАБЛЬ"))+(kind==="pad"?" · A":kind==="touch"?"":" · Enter");
    if(foot.button.textContent!==text)foot.button.textContent=text;
    foot.button.hidden=false;
    let down=false;try{down=!!navigator.getGamepads?.()?.[pad.index]?.buttons?.[0]?.pressed;}catch(e){}
    if(down&&!foot.padWas)footPress();else foot.padWas=down;
  }
  window.addEventListener("keydown",e=>{
    if(e.code!=="Enter"||e.repeat||!foot.button||foot.button.hidden||e.target?.matches?.("input,textarea,select,[contenteditable=true]"))return;
    if(footPress()){e.preventDefault();e.stopImmediatePropagation();}
  },true);

  let calicoHelmNote=""; // why Calico does not answer the thrust, for the strategy panel
  let plateHud;
  function updateYardHud() {
    const info = running && !settings.open && !tactics.active && !transitionBusy && !externalPause &&
      !root.classList.contains("bcm-warp-open") && window.BCMSectorSpace?.yardGuide?.();
    if (!info) {
      if (plateHud) plateHud.hidden = true;
      return;
    }
    if (!plateHud) {
      plateHud = document.createElement("div");
      plateHud.className = "bcm-plate-guide";
      plateHud.innerHTML = '<i aria-hidden="true"></i><span></span>';
      root.appendChild(plateHud);
    }
    const en = interfaceLanguage === "en";
    const count = info.step + "/" + info.total;
    const target = info.herd === "circle" ? (en ? "Violet circle" : "Лиловый круг") :
      info.herd === "stray" ? (en ? "Pink light" : "Розовый огонёк") : (en ? "Lights" : "Огоньки");
    const bonus = info.kit ? (en ? " · +1 repair kit" : " · +1 ремкомплект") : "";
    const text = info.herd === "home" ? (en ? "All home · " : "Все дома · ") + count + bonus :
      info.finished ? count + " · " + info.seconds + (en ? " s" : " с") + bonus
      : target + " " + count + " · " + info.metres + (en ? " m" : " м");
    plateHud.hidden = false;
    plateHud.classList.toggle("is-herd", !!info.herd);
    plateHud.firstChild.hidden = !!info.finished;
    if (!info.finished) plateHud.firstChild.style.transform = "rotate(" + info.angle + "rad)";
    if (plateHud.lastChild.textContent !== text) plateHud.lastChild.textContent = text;
  }
  function updatePhysics(dt) {
    footButton();
    updateYardHud();
    if (transitionBusy || externalPause) return;
    updateDoor(dt);
    updateBacksideDoors(dt, performance.now());
    const inn = tactics.active ? {thrust:0,strafe:0,vertical:0,roll:0,pitch:0,lookYaw:0,yaw:0} : input();
    // While the hold is open, flight comes only from the crew at the helm.
    const hullHelm = holdHasFlight() ? (window.BCMHullHelmState || null) : null;
    if (hullHelm) {
      inn.thrust = hullHelm.engaged ? Number(hullHelm.thrust) || 0 : 0;
      inn.strafe = 0;
      inn.vertical = 0;
      inn.roll = 0;
      inn.pitch = 0;
      inn.lookYaw = 0;
      inn.yaw = hullHelm.engaged ? Number(hullHelm.yaw) || 0 : 0;
    }
    // The legs of a pilot on foot take the sticks; the ship stands.
    if (window.BCMSectorSpace?.onFoot?.() && (hullHelm || tactics.active)) window.BCMSectorSpace.board(true);
    const steps = window.BCMSectorSpace?.onFoot?.() ? { ahead: inn.thrust, side: inn.strafe, jump: inn.vertical > 0.5 } : null;
    if (steps) inn.thrust = inn.strafe = inn.vertical = inn.roll = 0;
    const localAcc = tactics.active ? tacticalAcceleration(dt) : new THREE.Vector3(
      inn.strafe * ship.strafeThrust,
      inn.vertical * ship.verticalThrust,
      -inn.thrust * ship.thrust
    ).applyQuaternion(ship.quaternion);
    const wantsThrust=localAcc.lengthSq()>1e-9,thrustLeft=window.BCMShipDamage?.effects?.().thrust ?? 1;
    localAcc.multiplyScalar(thrustLeft);
    // IDEA-160, D4: a pilot with the Flight ability speeds up quicker, the top speed is the ship's. A race and the strategy give nobody an edge.
    if(wantsThrust&&!tactics.active&&!race.active){
      const flier=hullHelm?.skill ?? window.BCMCalicoVoyageHost?.helmSkill?.(chosenFlight.id) ?? 0;
      localAcc.multiplyScalar(1+.15*flier);
    }
    calicoHelmNote="";
    if(chosenFlight.id==="calico-evac"){
      if(hullHelm){if(hullHelm.pilotReady===false)localAcc.set(0,0,0);}
      else if(wantsThrust){
        const helm=window.BCMCalicoVoyageHost?.helmStatus?.(chosenFlight.id,{english:window.BCMDialogue?.language==="en",
          deckOpen:!!document.querySelector("dialog[data-calico-deck][open]")});
        if(helm&&!helm.ready){
          localAcc.set(0,0,0);calicoHelmNote=helm.text;
          if(!externalHud&&status.textContent!==helm.text){pilotNotice={text:helm.text,until:performance.now()+600};status.textContent=helm.text;}
          if(helm.reason!=="walking"&&helm.reason!=="deck"&&helm.reason!=="busy")offerTow(helm.text,undefined,helm.reason==="down");
        }else if(thrustLeft>.02)hideTow();
      }else if(tactics.active){
        // BUG-116: the strategy said «ready for an order» over an unconscious pilot. It looks before the order too.
        const helm=window.BCMCalicoVoyageHost?.helmStatus?.(chosenFlight.id,{english:window.BCMDialogue?.language==="en",peek:true});
        if(helm&&!helm.ready&&(helm.reason==="down"||helm.reason==="power")){
          calicoHelmNote=helm.text;offerTow(helm.text,undefined,helm.reason==="down");
        }else if(thrustLeft>.02)hideTow();
      }
    }
    if((wantsThrust||tactics.active)&&!hullHelm&&!calicoHelmNote&&thrustLeft<=.02){calicoHelmNote=window.BCMDialogue?.language==="en"?"The engine is flooded":"Двигатель залит водой";offerTow(calicoHelmNote);}
    const motion = flightCoefficients(ship.linearDrag, dt);
    const collisionStart = ship.position.clone();
    // Integrate the displacement from the OLD velocity before updating it.
    const displacement = localAcc.clone().multiplyScalar(motion.distance).addScaledVector(ship.velocity, motion.impulse);
    ship.velocity.multiplyScalar(motion.decay).addScaledVector(localAcc, motion.impulse);
    const speedLimit = ship.maxSpeed;
    if (ship.velocity.lengthSq() > speedLimit * speedLimit) ship.velocity.setLength(speedLimit);
    if (displacement.lengthSq() > speedLimit * speedLimit * dt * dt) displacement.setLength(speedLimit * dt);
    ship.position.add(displacement);
    updateRoom0Labyrinth();
    updateRoom0Rivals(dt);
    collide(collisionStart);
    updateSpaceSatelliteVisibility();
    updateSpaceTraffic(dt);
    updateTacticalFleet(dt);
    updateYardLods(dt);
    if (window.BCMSectorLook) window.BCMSectorLook.update(dt);
    if (window.BCMSectorSpace) window.BCMSectorSpace.update(dt, collisionStart, triggerCollisionImpact);
    updateShipPosts(dt);
    updateGaliaContracts();
    updateCollisionImpact(dt);

    const focusedOrbit = orbitFocusedScreen(dt);
    const mobileTiltMode = mobileLandscape() && tilt.enabled;
    if (tactics.active) {
      ship.angularVelocity.set(0,0,0);
      // Without a pilot at the helm the Calico does not turn either.
      if (!calicoHelmNote) {
        const now = new THREE.Euler().setFromQuaternion(ship.quaternion, "YXZ");
        const next = tacticalOwnHeading({yaw:now.y,pitch:now.x,roll:now.z}, tactics.course, ship.velocity, dt);
        ship.quaternion.setFromEuler(new THREE.Euler(next.pitch, next.yaw, next.roll, "YXZ"));
      }
    } else if (hullHelm) {
      // Keyboard yaw stays a steady rate. Mouse look is a separate impulse so
      // the helm does not wipe the right hand every frame.
      if (!hullHelm.engaged) {
        ship.angularVelocity.set(0, 0, 0);
        ship._helmMouseX = 0;
        ship._helmMouseY = 0;
      } else {
        const drag = Math.max(0, 1 - ship.angularDrag * dt);
        ship._helmMouseX = (ship._helmMouseX || 0) * drag;
        ship._helmMouseY = (ship._helmMouseY || 0) * drag;
        ship.angularVelocity.x = ship._helmMouseX;
        ship.angularVelocity.y = ship._helmMouseY - inn.yaw * 1.85;
        ship.angularVelocity.z = 0;
      }
    } else if (mobileTiltMode) {
      const manualPitch = pad.ry * (settings.invertPitch ? 1 : -1);
      ship.angularVelocity.x = manualPitch * 0.85 + inn.pitch * 0.85;
      ship.angularVelocity.y = focusedOrbit ? 0 : inn.yaw * 0.85;
      ship.angularVelocity.z = inn.roll * 2.6;
    } else {
      const psign = settings.invertPitch ? 1 : -1;
      ship.angularVelocity.x += pad.ry * psign * 4.2 * dt + inn.pitch * 2.4 * dt;
      ship.angularVelocity.y += pad.rx * (settings.invertYaw ? 1 : -1) * 4.4 * dt +
        ((mobileLandscape() && cinema.focus) ? 0 : ((touch.yawLeft ? 1 : 0) - (touch.yawRight ? 1 : 0) + inn.lookYaw)) * 2.2 * dt;
      ship.angularVelocity.z += inn.roll * 2.6 * dt;
      ship.angularVelocity.multiplyScalar(Math.exp(-ship.angularDrag * dt));
    }
    if (steps) {
      window.BCMSectorSpace.walk(dt, steps, ship.angularVelocity.y, ship.angularVelocity.x);
    } else if (ship.angularVelocity.lengthSq() > 1e-8) {
      const ang = ship.angularVelocity.length() * dt;
      const q = new THREE.Quaternion().setFromAxisAngle(ship.angularVelocity.clone().normalize(), ang);
      ship.quaternion.multiply(q).normalize();
    }
    camera.position.copy(ship.position);
    camera.quaternion.copy(ship.quaternion);
    if (window.BCMHelmInstruments) window.BCMHelmInstruments.update(hullHelm);
    light.position.copy(ship.position);
    updateTowerApproachPreload();
    updateCinemaZones();
    updateLiveWall();
    updateLiveInterior();
    updateCinemaFocus();
    if (ship.visual) {
      ship.visual.position.copy(ship.position);
      ship.visual.quaternion.copy(ship.quaternion);
    }
    // IDEA-079: the ship gives on its legs after a landing; the flight itself does not move.
    const landingDip = window.BCMSectorSpace?.landingDip?.();
    if (landingDip) {
      const padUp = new THREE.Vector3(landingDip.x, landingDip.y, landingDip.z);
      camera.position.addScaledVector(padUp, landingDip.eye);
      if (ship.visual) ship.visual.position.addScaledVector(padUp, landingDip.hull);
    }
    window.BCMSectorSpace?.footView?.(camera);

    portal.coverage = portalCoverage();
    const gate = getTowerGateZone();
    const gateDistance = towerGateDistance();
    const gateCoverage = towerGateCoverage();
    const gateUiRadius = config.towerApproach && Number(config.towerApproach.uiRadius)
      ? Number(config.towerApproach.uiRadius)
      : 200;

    // The already-built Oni station sphere is also an immediate landing trigger.
    // This does not create a new object and does not change its geometry/placement.
    const stationSphereDistance = spaceSatellite.stationMesh && ship.position
      ? spaceSatellite.stationMesh.getWorldPosition(new THREE.Vector3()).distanceTo(ship.position)
      : Infinity;
    const stationSphereEntryRadius = 5.6;

    if (interaction) {
      if (gate && gateDistance <= gateUiRadius) {
        // Outside ONI CSS the gate is the sector planet's own landing (sector-look.js).
        const landingName = (window.BCMSectorLook && window.BCMSectorLook.landingLabel()) || "ONICSS";
        interaction.textContent = landingName + " · " +
          Math.max(0, Math.round(100 - (gateDistance / Math.max(1, gate.radius)) * 100)) + "%";
      } else {
        const portalUiThreshold = Number(config.towerApproach?.portalCoverageThreshold) || 0.60;
        interaction.textContent = portal.coverage >= portalUiThreshold
          ? "PORTAL LOCK · CUTSCENE"
          : "PORTAL " + Math.round(portal.coverage * 100) + "%";
      }
    }

    // The ship of a pilot on foot stands below the gate: it opens again only after the ship has flown away.
    if (window.BCMSectorSpace?.onFoot?.()) returnGateNeedsExit = true;
    if (returnGateNeedsExit && gate && gateDistance > 30) returnGateNeedsExit = false;
    if (gate && gateDistance <= 14 && !returnGateNeedsExit && performance.now() > returnGateGraceUntil) beginTowerLanding();
    updateGoalMark(gate, gateDistance, !!(steps || race.active || cinema.focus || tactics.active || externalHud || hullHelm ||
      transitionBusy || towerGateTriggered || (simPlace && simPlace.id === "asteroid")));

    if (!cinema.focus) {
      const portalCoverageThreshold = Number(config.towerApproach?.portalCoverageThreshold) || 0.60;
      const backTrigger = Number(config.towerApproach?.backPortalDistance) || 8.5;
      if (portalSide() === "FRONT" && portal.coverage >= portalCoverageThreshold) tryPortal();
      if (portalSide() === "BACK" && portalTriggerDistance("BACK") <= backTrigger) tryPortal();
    }

    if (mobileLandscape() && interaction && !transitionBusy && !towerGateTriggered && gateDistance > gateUiRadius) {
      if (cinema.focus) interaction.textContent = "SCREEN LOCK · TAP VIDEO OFF · ◄ ► ORBIT";
      else if (getNearestVideoTarget()) interaction.textContent = "TAP VIDEO · FOCUS · ◄ ►";
    }

    const zoneNow = getSpaceZone(ship.position.z);
    let room;
    const dock = nearestDock();
    if (steps) {
      room = window.BCMDialogue?.language === "en" ? "ON FOOT" : "ПЕШКОМ";
    } else if (dock && !race.active) {
      room = "E — ПЕРЕСЕСТЬ · " + dock.name;
    } else if (simPlace && simPlace.id === "asteroid" && simPlace.label) {
      room = simPlace.label;
    } else if (zoneNow === "DEEP_SPACE") {
      const sector = window.BCMDeepSpaceWarpGetNetFlightSector?.();
      const satelliteDistance = spaceSatellite.group
        ? spaceSatellite.group.getWorldPosition(new THREE.Vector3()).distanceTo(ship.position)
        : 999;
      room = sector && (sector.x !== -40 || sector.y !== 30)
        ? `DEEP SPACE · СЕКТОР (${sector.x}, ${sector.y})`
        : satelliteDistance < 34
        ? "DEEP SPACE · SATELLITE REACHED"
        : "DEEP SPACE · STARBASE EXTERIOR";
    } else if (zoneNow === "BLACK_HOLE") {
      room = "BLACK HOLE · OPEN VOLUME";
    } else if (zoneNow === "ROOM2") {
      room = "ROOM 2";
    } else {
      room = "ROOM 1";
    }
    if (race.active) {
      showMission("МИССИЯ: 2 КРУГА ПО ТРАССЕ, НИ РАЗУ НЕ ВЫЛЕТАЯ В КОСМОС");
      const place = room0Place();
      setStatus("ТРАССА · КРУГ " + Math.min(race.needed, race.laps + 1) + "/2" +
        (place ? " · МЕСТО " + place + "/" + (race.rivals.length + 1) : "") +
        " · НЕ ВЫЛЕТАТЬ В КОСМОС · SPD " + ship.velocity.length().toFixed(1));
    } else {
      showMission("МИССИЯ: ПРОВЕРИТЬ ЭКРАНЫ И ПРИЗЕМЛИТЬСЯ НА ONICSS");
      const damage = window.BCMShipDamage;
      setStatus(room + " · SPD " + ship.velocity.length().toFixed(1) +
        (damage ? " · HULL " + Math.round(damage.effects().hull) + "% (" + Math.round(damage.hp()) + "/" + Math.round(damage.maxHp()) + " HP)" : ""));
    }
  }

  let lastDeepSpaceCallbackErrorAt = 0;

  function reportDeepSpaceCallbackError(label, error) {
    const now = performance.now();
    if (now - lastDeepSpaceCallbackErrorAt < 1200) return;
    lastDeepSpaceCallbackErrorAt = now;
    const detail = error && error.message ? error.message : "frame";
    if (!externalHud) setStatus(label + " · " + detail);
    try { console.error(label, error); } catch (e) {}
  }

  // The station corridor can see the external ship yard through openings.
  // Do not allow a newly decoded high-poly GLB to spike a station frame before
  // its authored LOD arrives. This is render-only: berth/transfer, fleet state,
  // collision and the overhead camera keep the original models and visibility.
  function planStationHullDraw(base, candidates, limit = 38000) {
    let used = base;
    return candidates.slice().sort((a,b) => Number(b.near)-Number(a.near) || Number(!!b.focused)-Number(!!a.focused) || a.distance-b.distance)
      .map(entry => {
        const selected = entry.options.find(option => used + option.cost <= limit) ||
          (entry.near ? entry.options[entry.options.length-1] : null);
        if (selected) used += selected.cost;
        return { entry, selected };
      });
  }

  function stationHullDrawCost(object, frustum, excluded) {
    if (!object.visible || excluded?.has(object)) return 0;
    let cost = 0;
    const g = object.geometry;
    if (object.isMesh && g && (!object.frustumCulled || frustum.intersectsObject(object))) {
      const n = g.index?.count ?? g.attributes.position?.count ?? 0;
      const count = Array.isArray(object.material) && g.groups.length
        ? g.groups.reduce((sum,group) => sum + (object.material[group.materialIndex]?.visible !== false ? group.count : 0),0)
        : object.material?.visible === false ? 0 : n;
      cost += count / 3 * (object.isInstancedMesh ? object.count : 1);
    }
    for (const child of object.children) cost += stationHullDrawCost(child,frustum,excluded);
    return cost;
  }

  function renderStationFlight() {
    if (exteriorFlight || race.active || !isInsideCorridor(ship.position)) {
      renderer.render(scene,camera);
      return;
    }
    const entries = [];
    // Keep a deliberately inspected far hull ahead of peripheral distant
    // traffic, without taking precedence over near interactable hulls.
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const add = (pivot, length, lod) => {
      if (!pivot?.visible) return;
      // Respect hidden ancestors, especially a sector-hidden station.
      for (let p=pivot.parent;p;p=p.parent) if (!p.visible) return;
      const offset = pivot.getWorldPosition(new THREE.Vector3()).sub(camera.position);
      const distance = offset.length();
      const focused = distance>0 && offset.dot(forward)/distance>=0.9986;
      entries.push({pivot,distance,near:distance<Math.max(22,(length||12)*.7+14),focused,lod});
    };
    for (const dock of dockedShips) {
      if (!dock.pivot.userData.playerParked && !dock.fleetOrder) add(dock.pivot,dock.length,dock.yardLod);
    }
    for (const pivot of spaceTraffic.pivots) add(pivot,12,null);
    if (!entries.length) { renderer.render(scene,camera); return; }
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const base = stationHullDrawCost(scene,frustum,new Set(entries.map(e=>e.pivot)));
    const saved = [];
    const setVisible = (obj,visible) => {
      if (obj.visible===visible) return;
      saved.push([obj,obj.visible]);obj.visible=visible;
    };
    try {
      for (const entry of entries) {
        const lod = entry.lod;
        const current = lod?.levels.findIndex(model=>model?.visible) ?? -1;
        entry.options = [{level:current,cost:stationHullDrawCost(entry.pivot,frustum)}];
        if (current>=0) for (let level=current+1;level<lod.levels.length;level++) {
          const model=lod.levels[level];if(!model)continue;
          // Evaluate the real authored lower-detail model without committing visibility.
          const was=model.visible;model.visible=true;
          try { entry.options.push({level,cost:stationHullDrawCost(model,frustum)}); }
          finally { model.visible=was; }
        }
      }
      const plan=planStationHullDraw(base,entries);
      for (const {entry,selected} of plan) {
        if (!selected) { setVisible(entry.pivot,false);continue; }
        if (entry.lod && selected.level>=0) entry.lod.levels.forEach((model,level)=>{
          if(model)setVisible(model,level===selected.level);
        });
      }
      renderer.render(scene,camera);
    } finally {
      for (let i=saved.length-1;i>=0;i--) saved[i][0].visible=saved[i][1];
    }
  }

  function render(now) {
    if (miniSimReleased) return;
    if (flightSuspended) { flightLoopParked = true; return; }

    window.BCMInputDevice?.now();
    updateBacksideVisibility();
    updateBacksideCamouflage(now);
    // Warp Back can close its menu synchronously. Retain ownership for
    // this frame so the same B edge cannot also toggle strategy.
    const menuOwnsPad=pollGamepadMenu();
    const dt = Math.max(0,Math.min((now - last) / 1000, 0.033));
    last = now;
    tacticalPoll(dt,now,menuOwnsPad);
    if (running && !settings.open) {
      try { updatePhysics(dt); } catch (err) {
        setStatus("LOOP ERR " + (err && err.message ? err.message : "pad"));
      }
    }
    // CPU-only sector math samples the final ship pose after physics and collisions.
    // The renderer below only draws the InstancedMesh buffers built by this manager.
    if (typeof window.BCMWarpSectorSceneFrame === "function") {
      try {
        const positionBeforeSectorCollision = ship.position.clone();
        // Open sectors with their own layout use sector-space.js.
        const spaceNow = window.BCMSectorSpace && window.BCMSectorSpace.current();
        const openSector = !!(spaceNow && !spaceNow.near);
        const rockSector = window.BCMDeepSpaceWarpGetRockSector?.();
        const sectorFrameResult = window.BCMWarpSectorSceneFrame({
          dt,
          running,
          // BUG-004: rocks in open space. Arrival at the asteroid does not set
          // exteriorFlight (the maze is not a room exit), so the place owns it too.
          // The Room 0 course is a closed corridor: the rocks of the sector stand in it and throw the ship off the track.
          active: !!(running && ship.position && !race.active && (exteriorFlight || rockSector?.exterior || (simPlace && simPlace.id === "asteroid")) && !openSector),
          paused: externalPause || settings.open,
          scene, camera, ship, THREE: window.THREE, root, renderer,
          sectorId: rockSector?.id,
          sectorX: rockSector?.x,
          sectorY: rockSector?.y,
          onCollision: (contact) => {
            applyTubeCollisionDamage(contact, positionBeforeSectorCollision);
          }
        });
        if (sectorFrameResult && sectorFrameResult.collision && ship.position) {
          const correction = ship.position.clone().sub(positionBeforeSectorCollision);
          if (camera && camera.position) camera.position.add(correction);
          if (ship.visual) {
            ship.visual.position.copy(ship.position);
            ship.visual.quaternion.copy(ship.quaternion);
          }
        }
      } catch (err) {
        reportDeepSpaceCallbackError("WARP SECTOR STREAM ERROR", err);
      }
    }
    // A separate lightweight module can add a Warp tunnel or asteroid maze to this same scene.
    // It receives the existing r128 runtime; no second WebGL context is created.
    if (typeof window.BCMDeepSpaceWarpFrame === "function") {
      try {
        window.BCMDeepSpaceWarpFrame({ dt, running, paused: externalPause, scene, camera, ship, THREE: window.THREE, root, renderer });
      } catch (err) {
        // Keep the module installed: dropping this callback permanently also
        // disables asteroid wall collision until a full page reload.
        reportDeepSpaceCallbackError("WARP MODULE ERROR", err);
      }
    }
    if (typeof window.BCMDeepSpaceWarpPoll === "function") {
      try { window.BCMDeepSpaceWarpPoll({ dt, running, paused: externalPause, root }); }
      catch (err) { reportDeepSpaceCallbackError("WARP INPUT ERROR", err); }
    }
    if (running) updateShipShieldVisual();
    // Ring's room view reuses the existing WebGL context (as Tower does), including
    // optional two-viewport split-screen. If it handled this frame, don't draw the
    // ordinary ship camera over its result.
    let deepSpaceCustomRendered = false;
    if (typeof window.BCMDeepSpaceWarpRender === "function") {
      try {
        deepSpaceCustomRendered = window.BCMDeepSpaceWarpRender({
          dt, running, paused: externalPause, scene, camera, ship,
          THREE: window.THREE, root, renderer
        }) === true;
      } catch (err) {
        reportDeepSpaceCallbackError("RING RENDER ERROR", err);
      }
    }
    // The Warp map/Tube overlays hide the scene. Ring handles its own views through
    // the same renderer; all other states keep the ordinary single-camera render.
    const showUnderlyingScene = !externalPause || root.classList.contains("bcm-warp-maze-active") || root.classList.contains("bcm-hull-interior-active");
    if (!deepSpaceCustomRendered && renderer && scene && camera && showUnderlyingScene) {
      rainbowHulls.forEach(hull=>updateHullCamo(hull,dt,now));
      if (shipRig && shipRig.api) {
        if (typeof shipRig.api.setThrust === "function") {
          const mode = typeof shipRig.api.getMode === "function" ? shipRig.api.getMode() : "flight";
          const parkedMode = mode === "pad" || mode === "load";
          const velocity = ship.velocity && typeof ship.velocity.clone === "function" ? ship.velocity.clone() : new THREE.Vector3();
          if (ship.quaternion && velocity.applyQuaternion) velocity.applyQuaternion(ship.quaternion.clone().invert());
          if (typeof shipRig.api.setFlightMotion === "function") {
            shipRig.api.setFlightMotion(Math.max(-1, Math.min(1, -velocity.z / 22)), Math.max(-1, Math.min(1, velocity.y / 22)));
          }
          const speed = velocity.length();
          shipRig.api.setThrust(parkedMode ? 0 : Math.max(0, Math.min(1, speed / 22)));
        }
        if (shipRig.api.update) shipRig.api.update((typeof now === "number" ? now : performance.now()) / 1000, camera);
      }
      if(activeCamoHull&&camoPanel&&!camoPanel.hidden){
        const state=activeCamoHull.userData.bcmCamo;
        const label=camoPanel.querySelector("[data-camo-level]");
        const value=Math.round(state.level*100)+"%";
        if(label.textContent!==value)label.textContent=value;
      }
      if (testRearCamera && ship && ship.position && ship.quaternion) {
        const rearOffset = new THREE.Vector3(0, testRearHeight, testRearDistance).applyQuaternion(ship.quaternion);
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
        const target = ship.position.clone().addScaledVector(forward, Math.max(2, testRearDistance * 0.12));
        camera.position.copy(ship.position).add(rearOffset);
        camera.up.set(0, 1, 0);
        camera.lookAt(target);
      }
      if(tactics.active && tacticalAvailable()) tacticalRender();
      else renderStationFlight();
    }
    requestAnimationFrame(render);
  }

  function settingMatches(query, text) {
    const words=String(query||"").toLowerCase().trim().split(/\s+/).filter(Boolean);
    const hay=String(text||"").toLowerCase();
    return words.every(word=>hay.includes(word));
  }

  function toggleSettings() {
    settings.open = !settings.open;
    if (settingsRoot) settingsRoot.hidden = !settings.open;
    root.classList.toggle("menu-open", settings.open);
    if (settings.open) {
      clearStoredInputState();
      if (pointerLockPending) disarmPointerFallback();
      refreshSettingsControls?.();
      stopSettingsControls = window.BCMInputDevice?.onChange(() => refreshSettingsControls?.()) || null;
      if (document.exitPointerLock) document.exitPointerLock();
      if (liveWall.el) {
        liveWall.el.pause();
        liveWall.active = false;
      }
      pauseInteriorVideos();
    } else {
      stopSettingsControls?.();
      stopSettingsControls = null;
      updateLiveWall();
      updateLiveInterior();
      if (running) window.BCMiniSimAPI?.resumeFlightInput?.();
    }
  }

  function stopMiniSimAudio() {
    if (!musicAudio) return;
    try {
      musicAudio.pause();
      musicAudio.currentTime = 0;
      // Do not set volume to zero: a later return to Starbase must be audible
      // unless the user explicitly muted all OSTs with the note button.
    } catch (e) {}
  }

  function startMusic() {
    if (!musicAllowed || !musicAudio || !config.musicUrl || window.BCMStarbaseMusicHere?.() === false) return;
    if (!musicAudio.src) {
      musicAudio.preload = "auto";
      try { musicAudio.fetchPriority = "high"; } catch (e) {}
      musicAudio.src = config.musicUrl;
    }
    musicAudio.loop = true;
    syncMiniSimMusic();
    if (window.BCMGameAudio?.playExclusive) {
      const playing = window.BCMGameAudio.playExclusive(musicAudio, "starbase");
      if (playing && typeof playing.catch === "function") playing.catch(() => {});
    } else {
      musicAudio.play().catch(() => {});
    }
    if (musicButton) musicButton.hidden = false;
    syncMusicButton();
  }

  function enableTilt() {
    const beginCalibration = () => {
      tilt.calibrating = true;
      tilt.samples = 0;
      tilt.sumB = 0;
      tilt.sumG = 0;
      tilt.enabled = false;

      setTimeout(() => {
        tilt.calibrating = false;
        if (tilt.samples >= 8) {
          tilt.neutralB = tilt.sumB / tilt.samples;
          tilt.neutralG = tilt.sumG / tilt.samples;
          tilt.enabled = true;
          if (tiltButton) tiltButton.classList.add("active");
          setStatus("TILT CALIBRATED · HOLD STILL");
        } else if (tilt.available) {
          tilt.neutralB = tilt.filteredB;
          tilt.neutralG = tilt.filteredG;
          tilt.enabled = true;
          if (tiltButton) tiltButton.classList.add("active");
          setStatus("TILT CALIBRATED");
        } else {
          setStatus("TILT · NO SENSOR");
        }
      }, 1000);
    };

    const on = (ev) => {
      if (typeof ev.beta !== "number") return;
      tilt.available = true;
      tilt.a = ev.alpha || 0;
      tilt.b = ev.beta;
      tilt.g = ev.gamma || 0;

      if (!tilt.filterReady) {
        tilt.filteredB = tilt.b;
        tilt.filteredG = tilt.g;
        tilt.filterReady = true;
      } else {
        tilt.filteredB += (tilt.b - tilt.filteredB) * 0.14;
        tilt.filteredG += (tilt.g - tilt.filteredG) * 0.14;
      }

      if (tilt.calibrating) {
        tilt.sumB += tilt.filteredB;
        tilt.sumG += tilt.filteredG;
        tilt.samples++;
      }
    };

    const boot = () => {
      if (!tilt.bound) {
        window.addEventListener("deviceorientation", on, true);
        tilt.bound = true;
      }
      beginCalibration();
    };

    if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) {
      DeviceOrientationEvent.requestPermission().then((p) => {
        if (p === "granted") boot();
        else setStatus("TILT DENIED");
      }).catch(() => setStatus("TILT ERROR"));
    } else {
      boot();
    }
  }

  function applySafeModeQuality() {
    if (!renderer) return;
    const maxRatio = isMobileTextureMode()
      ? (safeModeEnabled ? 0.8 : 1.0)
      : (safeModeEnabled ? 0.85 : 1.5);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxRatio));
    resize();
  }

  function resize() {
    if (!renderer || !camera) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || root.clientWidth || 800;
    const h = rect.height || root.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function bind() {
    bindTactics();
    window.addEventListener("keydown", (e) => {
      if (window.BCMMiniSimSession?.currentLocation === "first-planet") return;
      if (settings.open && e.target?.matches?.("input,textarea,select,[contenteditable=true]") && e.code !== "Escape") return;
      if(e.code==="KeyM" && !e.repeat && !e.target?.matches?.("input,textarea,select,[contenteditable=true]") && tacticalToggle()){e.preventDefault();return;}
      if(tactics.active){
        if(e.code==="KeyK")return;
        if(e.code==="Escape"||e.code==="KeyV"||e.code==="KeyU"){tacticalClose();if(e.code==="Escape"){e.preventDefault();return;}}
        else {if(["KeyW","KeyA","KeyS","KeyD"].includes(e.code))keys[e.code]=true;e.preventDefault();return;}
      }
      // V is always Warp, even while the hold is open. Helm is X inside the hold.
      if (e.code === "KeyV" && !root.classList.contains("bcm-warp-open") &&
          !document.getElementById("bcm-ring-platformer") && !document.getElementById("bcm-ring-transition")) {
        e.preventDefault();
        if (typeof window.BCMDeepSpaceWarpToggle === "function") window.BCMDeepSpaceWarpToggle();
        return;
      }
      // Warp owns keyboard focus while its destination map is open. The Warp
      // module's capture-phase handler gets navigation keys first; flight keys
      // must not reopen Warp or alter the ship underneath the map.
      if (root.classList.contains("bcm-warp-open")) {
        if (e.code !== "Escape") e.preventDefault();
        return;
      }
      // Hull Dive owns keyboard input while its overlay is open. Do not let
      // this earlier global handler retain ship input.
      if (holdHasFlight()) {
        if (e.code !== "Escape") e.preventDefault();
        return;
      }
      if (e.code === "F8" && running && !settings.open &&
          !document.getElementById("bcm-ring-platformer") && !document.getElementById("bcm-ring-transition")) {
        e.preventDefault();
        testRearCamera = !testRearCamera;
        if (testRearCamera && ship.visual) {
          const bounds = new THREE.Box3().setFromObject(ship.visual);
          const size = bounds.getSize(new THREE.Vector3());
          const length = Math.max(size.x, size.y, size.z, 1);
          testRearDistance = Math.max(8, length * 1.35 + 3);
          testRearHeight = Math.max(2.5, size.y * 0.55);
        }
        setStatus(testRearCamera ? "TEST REAR CAMERA · F8 OFF" : "COCKPIT CAMERA · F8 REAR TEST");
        return;
      }
      if (e.code === "Escape") {
        disarmPointerFallback();
        if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
        return;
      }
      if (e.code === "Backspace") {
        e.preventDefault();
        if (settings.open) toggleSettings();
        else resetCurrentRoom();
        return;
      }
      if (e.code === "Enter") {
        if (modeMenu?.contains(document.activeElement)) return;
        e.preventDefault();
        if (!running) {
          setInterfaceLanguage(interfaceLanguage === "ru" ? "en" : "ru");
          showOperatorDialog("", interfaceLanguage === "ru" ? "Язык: русский." : "Language: English.");
        } else if (!root.classList.contains("bcm-tale-scene")) {   // a scene is looked at, Enter does not hang the settings over it (BUG-139)
          toggleSettings();
        }
        return;
      }
      if (settings.open) return;
      if (running && /^(Arrow|Page|Home$|End$|Space$)/.test(e.code) && !e.target?.matches?.("input,textarea,select,[contenteditable=true]")) e.preventDefault();
      const flightCodes = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyQ: 1, KeyE: 1, KeyC: 1, Space: 1 };
      // Held movement is sampled from keys every frame. OS repeats must not
      // restore a cleared key or recapture the mouse after Escape or blur.
      if (flightCodes[e.code] && e.repeat) return;
      if (flightCodes[e.code] && running && !root.classList.contains("bcm-warp-open") && !pointerLocked && !("ontouchstart" in window) && !(navigator.maxTouchPoints > 0)) {
        if (!pointerLockBlocked || pointerLockBlocked === "slow" && performance.now() - pointerLockRefusedAt > 1400) requestPointerFlight(true);
      }
      const alreadyDown = keys[e.code] === true;
      keys[e.code] = true;
      const inTower = window.BCMMiniSimSession?.currentLocation === "tower";
      if (e.code === "KeyF" && !inTower && !alreadyDown && !e.repeat && tryTransferDock()) {
        keys[e.code] = false;
        e.preventDefault();
        return;
      }
      if (e.code === "KeyG") { e.preventDefault(); tryPortal(); }
      if (e.code === "KeyT" && !inTower && !e.repeat) { e.preventDefault(); pilotTrigger(); }
      if (e.code === "KeyF" && !inTower) { e.preventDefault(); toggleCinemaFocus(); }
      if (e.code === "KeyX" && cinema.focus && !document.getElementById("bcm-hull-dive") &&
          !document.getElementById("bcm-ring-platformer") && !document.getElementById("bcm-ring-transition")) {
        e.preventDefault();
        cinema.focus = null;
        setStatus("CINEMA FOCUS OFF");
      }
      if (e.code === "KeyH") { e.preventDefault(); returnToStart(); }
      if (e.code === "KeyR") { e.preventDefault(); openDoor("REMOTE"); }

    });
    window.addEventListener("keyup", (e) => { keys[e.code] = false; });
    window.addEventListener("resize", resize);
    window.addEventListener("gamepadconnected", (e) => {
      if (pad.index < 0) pad.index = e.gamepad.index;
      updateControlHelp();
      setStatus("GAMEPAD CONNECTED");
    });
    window.addEventListener("gamepaddisconnected", (e) => {
      if (pad.index === e.gamepad.index) pad.index = -1;
      updateControlHelp();
    });
    updateControlHelp();
    canvas.addEventListener("click", () => { requestPointerFlight(true, false, true); });
    document.addEventListener("pointerlockchange", () => {
      pointerLockPending = false;
      pointerLocked = document.pointerLockElement === canvas;
      if (pointerLocked && !pointerFallbackArmed) {
        // Escape, blur or another scene took focus before the browser replied.
        pointerLocked = false;
        document.exitPointerLock?.();
        return;
      }
      if (pointerLocked) { pointerLockBlocked = false; pointerLockOnce = true; pointerLockRefused = 0; }
      if (!pointerLocked) {
        ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "KeyC", "Space"].forEach((code) => { keys[code] = false; });
      }
    });
    document.addEventListener("pointerlockerror", () => {
      if (!pointerLockPending || pointerLockPending.promise) return;
      pointerLockPending = false;
      pointerLockRefusal();
    });
    window.addEventListener("blur", disarmPointerFallback);
    document.addEventListener("mousemove", (e) => {
      if (settings.open || tactics.active) return;
      const hullOpen = holdHasFlight();
      const helmOn = hullOpen && window.BCMHullHelmState && window.BCMHullHelmState.engaged;
      if (helmOn) {
        const overHold = e.target && e.target.closest && e.target.closest("#bcm-hull-dive");
        if (overHold) return;
        ship._helmMouseX = (ship._helmMouseX || 0) - e.movementY * 0.0036;
        ship._helmMouseY = (ship._helmMouseY || 0) - e.movementX * 0.0032;
        return;
      }
      // BUG-021a: a sandbox that denies pointer lock supports button-free
      // mouse look over the actual flight canvas. UI and other views own their input.
      if (!running || externalPause || transitionBusy || hullOpen ||
          root.classList.contains("bcm-warp-open") || document.getElementById("bcm-ring-platformer") ||
          document.getElementById("bcm-ring-transition")) return;
      const overGame = e.target === canvas;
      const fallback = pointerLockBlocked && pointerFallbackArmed;
      if (pointerLockBlocked && !pointerFallbackArmed && !pointerLocked) return;
      if (!mouseSteers(pointerLocked, e.buttons & 1, overGame, fallback)) return;
      const dx = Number(e.movementX) || 0, dy = Number(e.movementY) || 0;
      if (window.BCMSectorSpace?.look?.(dx, dy)) return;
      ship.angularVelocity.y -= (fallback ? Math.max(-80, Math.min(80, dx)) : dx) * 0.0032;
      ship.angularVelocity.x -= (fallback ? Math.max(-80, Math.min(80, dy)) : dy) * 0.0036;
    });
    const helmPanel = document.createElement("div");
    helmPanel.className = "bcm-helm-instruments";
    helmPanel.innerHTML = '<div><b>SPD</b><strong data-helm-speed>0</strong></div><div><b>THR</b><strong data-helm-thrust>0%</strong></div><div><b>HDG</b><strong data-helm-head>0°</strong></div><canvas data-helm-horizon width="84" height="42" aria-hidden="true"></canvas>';
    root.appendChild(helmPanel);
    const helmSpeed = helmPanel.querySelector("[data-helm-speed]");
    const helmThrust = helmPanel.querySelector("[data-helm-thrust]");
    const helmHead = helmPanel.querySelector("[data-helm-head]");
    const helmHorizon = helmPanel.querySelector("[data-helm-horizon]");
    window.BCMHelmInstruments = {
      update(helm) {
        const open = !!document.getElementById("bcm-hull-dive");
        helmPanel.style.display = open ? "flex" : "none";
        if (!open) return;
        const speed = ship.velocity ? ship.velocity.length() : 0;
        const thrust = helm && helm.engaged ? Math.round((Number(helm.thrust) || 0) * 100) : 0;
        const toDeg = (THREE.MathUtils && THREE.MathUtils.radToDeg) || ((rad) => rad * 180 / Math.PI);
        const euler = new THREE.Euler().setFromQuaternion(ship.quaternion, "YXZ");
        if (helmSpeed) helmSpeed.textContent = speed.toFixed(1);
        if (helmThrust) helmThrust.textContent = thrust + "%";
        if (helmHead) helmHead.textContent = Math.round(toDeg(euler.y)) + "°";
        const ctx = helmHorizon && helmHorizon.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, 84, 42);
        ctx.fillStyle = "#07141e";
        ctx.fillRect(0, 0, 84, 42);
        ctx.strokeStyle = "#6fd7ea";
        ctx.beginPath();
        ctx.moveTo(6, 21 - euler.x * 18);
        ctx.lineTo(78, 21 + euler.x * 18);
        ctx.stroke();
        ctx.fillStyle = "#d7b15a";
        ctx.fillRect(40, 19, 4, 4);
      }
    };
    root.querySelectorAll(".bcm-mini-sim-mobile button").forEach((btn) => {
      const id = btn.dataset.control;
      const down = (ev) => {
        ev.preventDefault();
        if(tactics.active)return;
        if (id === "tilt") { enableTilt(); return; }
        if (id === "focus") { toggleCinemaFocus(); return; }
        if (id === "portal") { tryPortal(); return; }
        if (id === "home") { returnToStart(); return; }
        if (running) touch[id] = true;
      };
      const up = (ev) => { ev.preventDefault(); touch[id] = false; };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("contextmenu", (ev) => ev.preventDefault());
      btn.addEventListener("selectstart", (ev) => ev.preventDefault());
    });

    // Edge zones are intentionally passive on mobile: movement is handled by the visible buttons,
    // while swipe/drag on the canvas remains the screen-look control.

    let dragPointerId = null;
    let dragX = 0, dragY = 0;
    let dragStartX = 0, dragStartY = 0;
    let dragMoved = false;
    canvas.addEventListener("pointerdown", (ev) => {
      if (tactics.active || !running || ev.pointerType === "mouse") return;
      dragPointerId = ev.pointerId;
      dragX = ev.clientX; dragY = ev.clientY;
      dragStartX = ev.clientX; dragStartY = ev.clientY;
      dragMoved = false;
      canvas.setPointerCapture?.(ev.pointerId);
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (tactics.active || !running || dragPointerId !== ev.pointerId || ev.pointerType === "mouse" || settings.open) return;
      const prevX = dragX, prevY = dragY;
      const dx = ev.clientX - prevX, dy = ev.clientY - prevY;
      if (Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY) > 9) dragMoved = true;
      dragX = ev.clientX; dragY = ev.clientY;
      if (cinema.focus && mobileLandscape()) {
        orbitFocusedScreenByDrag(dx, dy);
      } else {
        ship.angularVelocity.y -= dx * 0.0011;
        ship.angularVelocity.x -= dy * 0.0010;
      }
    });
    const endDrag = (ev) => {
      if (dragPointerId !== ev.pointerId) return;
      if (!dragMoved && ev.pointerType !== "mouse" && !settings.open) {
        const target = findVideoTargetAtPoint(ev.clientX, ev.clientY);
        if (target) focusVideoTarget(target);
      }
      dragPointerId = null;
      dragMoved = false;
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    const crystal = root.querySelector(".bcm-mini-sim-crystal-main");
    if (crystal) crystal.addEventListener("click", () => openDoor("REMOTE"));
    if (musicButton) musicButton.addEventListener("click", () => {
      setAudioMute(!cinema.mute);
    });
    if (transitionRoot) {
      const close = transitionRoot.querySelector(".bcm-mini-sim-transition-close");
      if (close) close.addEventListener("click", finishTeleport);
    }
    if (settingsRoot) {
      // Reference only: opening or changing the list never runs a gameplay action.
      const controls = document.createElement("div");
      controls.setAttribute("data-setting", "controls");
      const label = document.createElement("label");
      const heading = document.createElement("span");
      const select = document.createElement("select");
      const copy = document.createElement("p");
      copy.setAttribute("aria-live", "polite");
      select.setAttribute("data-setting", "controlLevel");
      for (const id of CONTROL_INTRO_LEVELS) {
        const option = document.createElement("option");
        option.value = id;
        select.appendChild(option);
      }
      label.append(heading, select);
      const show = document.createElement("button");
      show.type = "button";
      show.setAttribute("data-setting", "showControlHint");
      const mend=document.createElement("button");mend.type="button";mend.dataset.setting="refitShip";mend.className=show.className;
      mend.textContent=window.BCMDialogue?.language==="en"?"Repair the ship":"Починить корабль";mend.addEventListener("click",refitShip);
      queueMicrotask(()=>{if(show.parentNode){mend.style.cssText=show.style.cssText;show.after(mend);}});
      show.addEventListener("click", () => {
        const level = select.value;
        if (settings.open) toggleSettings();
        presentControlsDialog(level);
      });
      controls.append(label, copy, show);
      const anchor = settingsRoot.querySelector('[data-setting="checkVideos"]');
      if (anchor) anchor.before(controls);
      else settingsRoot.querySelector(".bcm-mini-sim-settings-card")?.appendChild(controls);
      const search = document.createElement("input");
      search.type = "search";
      search.setAttribute("data-setting", "filter");
      search.setAttribute("autocomplete", "off");
      const empty = document.createElement("p");
      empty.setAttribute("aria-live", "polite");
      const card = settingsRoot.querySelector(".bcm-mini-sim-settings-card");
      const groups = [
        ["volume", "audio sound громкость звук", true],
        ["invertPitch", "controls flight управление наклон инверсия", true],
        ["invertYaw", "controls flight управление реверс", true],
        ["streamer", "audio sound stream copyright music стример музыка авторские права трек", true],
        ["safeMode", "graphics performance графика оптимизация нагрузка", true],
        ["controls", "controls keyboard gamepad touch flight warp hold ring tower island bike dance race supaflex orbis управление клавиатура геймпад телефон полёт трюм башня остров гонка", false],
        ["checkVideos", "diagnostics video проверка видео диагностика", false],
        ["videoCheckStatus", "diagnostics video проверка видео диагностика", false]
      ].map(([key, keywords, label]) => {
        const node = settingsRoot.querySelector('[data-setting="'+key+'"]');
        return {node:label ? node?.closest("label") : node,keywords};
      }).filter(item => item.node);
      function filterSettings() {
        let visible=0;
        for(const item of groups){
          const match=settingMatches(search.value,item.keywords+" "+item.node.textContent);
          item.node.hidden=!match;
          if(match)visible++;
        }
        empty.hidden=visible>0;
        empty.textContent=interfaceLanguage==="en"?"No matching settings":"Настройки не найдены";
      }
      card?.querySelector("h2")?.after(search,empty);
      search.addEventListener("input",filterSettings);
      search.addEventListener("keydown",e=>{if(e.code!=="Escape")e.stopPropagation();});
      refreshSettingsControls = () => {
        const en = interfaceLanguage === "en";
        search.placeholder=en?"Find settings…":"Найти настройку…";
        search.setAttribute("aria-label",search.placeholder);
        heading.textContent = en ? "Controls · " : "Управление · ";
        show.textContent = en ? "Show hint" : "Показать подсказку";
        const names = en ? ["Flight", "Warp", "Hold", "Ring", "Tower", "Island", "Bike", "Dance", "Race", "SupaFlex", "Orbis"] : ["Полёт", "Warp", "Трюм", "Ring", "Башня", "Остров", "Байк", "Танец", "Гонка", "SupaFlex", "Орбис"];
        Array.from(select.options).forEach((option, i) => { option.textContent = names[i]; });
        copy.textContent = controlsCopy(select.value).message;
        filterSettings();
      };
      select.addEventListener("change", refreshSettingsControls);
      refreshSettingsControls();
      const vol = settingsRoot.querySelector('[data-setting="volume"]');
      const ip = settingsRoot.querySelector('[data-setting="invertPitch"]');
      const iy = settingsRoot.querySelector('[data-setting="invertYaw"]');
      const safeModeInput = settingsRoot.querySelector('[data-setting="safeMode"]');
      const cl = settingsRoot.querySelector('[data-setting="close"]');
      if (vol) vol.addEventListener("input", () => {
        settings.volume = Number(vol.value) / 100;
        syncMiniSimMusic();
      });
      bindInvertBox("invertPitch", ip);
      bindInvertBox("invertYaw", iy);
      if (safeModeInput) {
        safeModeInput.checked = safeModeEnabled;
        safeModeInput.addEventListener("change", () => {
          safeModeEnabled = !!safeModeInput.checked;
          settings.safeMode = safeModeEnabled;
          try { localStorage.setItem("bcm-mini-sim-safe-mode", safeModeEnabled ? "1" : "0"); } catch (e) {}
          if (operatorDialog && !operatorDialog.hidden && !operatorTextOnly) prepareOperatorAvatar(activeOperatorAvatarAsset);
          applySafeModeQuality();
        });
      }
      const streamerInput = settingsRoot.querySelector('[data-setting="streamer"]');
      if (streamerInput) {
        streamerInput.checked = streamerMode;
        streamerInput.addEventListener("change", () => setStreamerMode(streamerInput.checked));
      }
      if (videoCheckButton) videoCheckButton.addEventListener("click", checkAllVideoSources);
      if (cl) cl.addEventListener("click", toggleSettings);
    }
    window.BCMiniSimAPI = window.BCMiniSimAPI || {};
    window.BCMiniSimAPI.stopAudio = stopMiniSimAudio;
    window.BCMiniSimAPI.getSpeedMode = () => speedMode;
    window.BCMiniSimAPI.setSpeedMode = (mode) => setSpeedMode(mode);
    window.BCMiniSimAPI.pauseForWarp = (value) => {
      if(value)tacticalClose();
      externalPause = !!value;
      if (externalPause) clearStoredInputState();
      if (externalPause && ship.velocity && ship.angularVelocity) {
        ship.velocity.set(0, 0, 0);
        ship.angularVelocity.set(0, 0, 0);
      }
    };
    // Calico is a retained view, not Warp cancellation. Its lease restores
    // the previous pause state without erasing tactical orders or velocity.
    window.BCMiniSimAPI.claimDeckPause = () => {
      const before=externalPause;let active=true;
      externalPause=true;clearStoredInputState();
      return ()=>{if(active){active=false;externalPause=before;clearStoredInputState();tactics.sampled=performance.now();}};
    };
    window.BCMiniSimAPI.getRuntime = () => ({ renderer, scene, camera, ship, THREE: window.THREE, root, running,
      yardLoad: { ...yardLoadState, failed: yardLoadState.failed.slice() },
      damageClockActive: !!document.getElementById("bcm-hull-dive") || (running && !externalPause && !settings.open && !transitionBusy) });
    window.BCMiniSimAPI.getTacticalState = () => ({active:tactics.active,selected:tactics.selected,target:tactics.target?{...tactics.target}:null,state:tactics.state,route:tactics.route.map(o=>({...o})),orders:tactics.orders.map(o=>({...o})),objects:tactics.snapshot?.objects.map(o=>({...o}))||[]});
    window.BCMiniSimAPI.getFlightPadIndex = () => pad.index;
    // IDEA-159, N3: a friend's ship by the same catalogue and with the same seat as one's own.
    // false: the model loader is not here yet, ask again later; null: there is no such ship.
    window.BCMiniSimAPI.loadPeerHull = (shipId, shipFile, done) => {
      const spec = resolveFlightHull({ shipId, shipFile }), url = spec && assetUrl(spec.file);
      if (!url) return null;
      if (!window.THREE?.GLTFLoader) return false;
      new window.THREE.GLTFLoader().load(url, (gltf) => {
        const hull = gltf?.scene || gltf?.scenes?.[0];
        if (hull) {
          hull.name = spec.name;
          seatCockpit(hull, spec.length || 12, spec.id);
        }
        done(hull || null, spec);
      }, undefined, () => done(null, spec));
      return spec;
    };
    window.BCMiniSimAPI.disposePeerHull = disposeFlightVisual;
    window.BCMiniSimAPI.getFlightHull = () => ({ id: chosenFlight.id, file: chosenFlight.file, length: chosenFlight.length || 12 });
    // Where a point of the scene stands on the screen, or on its edge with the arrow's turn.
    window.BCMiniSimAPI.placeFlightMark = (point) => {
      camera.updateMatrixWorld();
      const p = point.clone().applyMatrix4(camera.matrixWorldInverse), behind = p.z >= 0;
      p.applyMatrix4(camera.projectionMatrix);
      return goalMarkPlace(p.x, p.y, behind, root.clientWidth, root.clientHeight);
    };
    window.BCMiniSimAPI.getVoyageShip = () => ({ id: chosenFlight.id, name: chosenFlight.name });
    window.BCMiniSimAPI.getFlightInversion = () => ({ pitch: settings.invertPitch, yaw: settings.invertYaw }); // Orbis flies with the same boxes
    window.BCMiniSimAPI.bindVoyageDamage = bindVoyageDamage;
    window.BCMiniSimAPI.getCrewPostLabel = (post, english) => CREW_POST_LABELS[post]?.[english ? 1 : 0];
    window.BCMiniSimAPI.getNetFlightMode = () => {
      if (!running || transitionBusy || race.active || simPlace ||
          (externalPause && !root.classList.contains("bcm-warp-open"))) return null;
      return exteriorFlight ? "exterior" : "station";
    };
    window.BCMiniSimAPI.getFlightPointerState = () => ({ locked: pointerLocked, blocked: pointerLockBlocked, pending: !!pointerLockPending, armed: pointerFallbackArmed });
    window.BCMiniSimAPI.requestFlightPointerLock = () => requestPointerFlight(true, true);
    // After the map of warps and every other window over the flight: the keys and the mouse are the ship's again. With the focus left on the
    // page Space and the arrows scrolled the site away under the pilot.
    window.BCMiniSimAPI.resumeFlightInput = () => { try { canvas.focus({ preventScroll: true }); } catch (e) {} return requestPointerFlight(true, true); };
    window.BCMiniSimAPI.releaseFlightPointerLock = () => {
      const wasArmed = pointerFallbackArmed;
      disarmPointerFallback();
      if (document.pointerLockElement !== canvas || !document.exitPointerLock) return wasArmed;
      try { document.exitPointerLock(); return true; } catch (e) { return false; }
    };
    window.BCMiniSimAPI.teleport = (position, quaternion) => {
      tacticalClose();
      if (!position || !ship.position || !ship.quaternion) return false;
      clearStoredInputState();
      ship.position.set(Number(position.x) || 0, Number(position.y) || 0, Number(position.z) || 0);
      ship.teleports = (ship.teleports || 0) + 1; // a jump, not a flight: swept collisions start again from here
      ship.velocity.set(0, 0, 0);
      ship.angularVelocity.set(0, 0, 0);
      if (quaternion && quaternion.isQuaternion) ship.quaternion.copy(quaternion);
      else ship.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Number(position.yaw) || 0);
      if (camera) {
        camera.position.copy(ship.position);
        camera.quaternion.copy(ship.quaternion);
      }
      if (ship.visual) {
        ship.visual.position.copy(ship.position);
        ship.visual.quaternion.copy(ship.quaternion);
      }
      return true;
    };
    window.BCMiniSimAPI.setExternalHUD = (mission, message) => {
      externalHud = { mission: String(mission || "DEEP SPACE"), status: String(message || "WARP SYSTEM") };
      if (missionEl) missionEl.textContent = externalHud.mission;
      if (status) status.textContent = externalHud.status;
    };
    window.BCMiniSimAPI.clearExternalHUD = () => { externalHud = null; };
    window.BCMiniSimAPI.setPlace = (place) => { simPlace = place && place.id ? place : null; };
    window.BCMiniSimAPI.getPlace = () => simPlace;

    window.addEventListener("galia-play-request", handleGaliaPlayRequest);
    document.addEventListener("galia-fleet-config", handleFleetConfig);

    if (window.GALIA_PLAY_STATE) {
      handleGaliaPlayRequest({ detail: window.GALIA_PLAY_STATE });
    }

    if (crewConnectButton) {
      crewConnectButton.addEventListener("click", () => {
        void connectCrewWallet();
      });
    }
    if (crewScanButton) {
      crewScanButton.addEventListener("click", () => {
        void scanCrewAddress();
      });
    }

    if (crewStartButton) {
      crewStartButton.addEventListener("click", () => {
        beginFlight();
      });
    }

    startButton.addEventListener("click", () => {
      openCrewPreflight();
    });
    // The on-screen language choices are part of the menu; Enter cycles RU/EN
    // before flight and continues to open Settings once flight has started.
    languageBox.hidden = false;
    if (menuBackdrop && config.menuBackgroundUrl) {
      menuBackdrop.style.backgroundImage = 'url("' + config.menuBackgroundUrl.replace(/"/g, "") + '")';
    }
  }

  const asteroidBerths = [];
  const dockedShips = [];
  const yardLoadState = {total:0,loaded:0,failed:[],done:false};
  const rainbowHulls = [];
  let activeCamoHull = null;
  let shipRig = null;
  let testRearCamera = false;
  let testRearDistance = 12;
  let testRearHeight = 3.2;
  const legacyFlightShips = [
    { id: "opal", name: "Opal Jet", category: "Racer", file: "mesh/ships/xxsmall/opal_jet/opal_jet_teal_flight.glb", parkedFile: "mesh/ships/xxsmall/opal_jet/opal_jet_teal_off.glb", length: 12, yardLength: 8 },
    { id: "mik", name: "Mik Ogrika", category: "Fighter", file: "mesh/ships/small/mik/mik_pearl_flight.glb", parkedFile: "mesh/ships/small/mik/mik_pearl_off.glb", length: 16, yardLength: 12 },
    { id: "solos", name: "Solos", category: "Racer", file: "mesh/ships/xxsmall/solos/solos_blue_flight.glb", parkedFile: "mesh/ships/xxsmall/solos/solos_blue_off.glb", length: 11, yardLength: 8 },
    { id: "feist", name: "Feist Tufa", category: "Fighter", file: "mesh/ships/small/feist_darker_gray/feist_gray_flight.glb", parkedFile: "mesh/ships/small/feist_darker_gray/feist_gray_parked.glb", length: 16, yardLength: 12 },
    { id: "busan-pulse", name: "Busan Pulse", category: "Racer", file: "mesh/ships/xxsmall/busan_pulse/busan_pulse_blue_flight.glb", parkedFile: "mesh/ships/xxsmall/busan_pulse/busan_pulse_blue_folded.glb", length: 12, yardLength: 9 },
    { id: "scud", name: "Scud", category: "Racer", file: "mesh/ships/xsmall/scud/scud_orange_flight.glb", parkedFile: "mesh/ships/xsmall/scud/scud_orange_off.glb", length: 14, yardLength: 10 },
    { id: "pearce-x5", name: "Pearce X5", category: "Fighter / racer", file: "mesh/ships/xsmall/pearce_x5/x5_blue_compact_flight.glb", parkedFile: "mesh/ships/xsmall/pearce_x5/x5_blue_compact_off.glb", length: 13, yardLength: 10 },
    { id: "arma", name: "VZUS Arma", category: "Fighter", file: "mesh/ships/small/arma/arma_teal_flight.glb", parkedFile: "mesh/ships/small/arma/arma_teal_landed.glb", length: 16, yardLength: 12 },
    { id: "ambwe", name: "VZUS Ambwe", category: "Fighter", file: "mesh/ships/small/ambwe/ambwe_black_flight.glb", parkedFile: "mesh/ships/small/ambwe/ambwe_black_off.glb", length: 16, yardLength: 12 }
  ];
  const catalogShips = Array.isArray(config.shipCatalog) ? config.shipCatalog : [];
  const FLIGHT_SHIPS = catalogShips.length
    ? catalogShips.filter((ship) => ship && ship.id && ship.flight).map((ship) => ({
        id: String(ship.id),
        name: String(ship.name || ship.id),
        category: String(ship.category || "Прочие"),
        crewPosts: Array.isArray(ship.crewPosts) && ship.crewPosts[0] === "pilot" &&
          ship.crewPosts.every((post) => Object.hasOwn(CREW_POST_LABELS, post))
          ? ship.crewPosts : DEFAULT_CREW_POSTS,
        size: String(ship.size || ""),
        nose: String(ship.nose || ""),
        file: "mesh/ships/" + String(ship.flight),
        parkedFile: "mesh/ships/" + String(ship.parked || ship.flight),
        length: Number(ship.seatLength) || 12,
        yardLength: Number(ship.yardLength) || 12,
        controlsFile: ship.id === "maxhog" ? "mesh/ships/xsmall/maxhog/maxhog_controls.js" : ""
      }))
    : legacyFlightShips;
  function resolveFlightHull(selection) {
    const base = FLIGHT_SHIPS.find(ship => ship.id === selection?.shipId);
    if (!base) return null;
    const family = catalogShips.find(ship => ship.id === base.id);
    const knownFile = (file, fallback) => {
      const files = family?.variants;
      return Array.isArray(files) && files.some(path => "mesh/ships/" + path === file) ? file : fallback;
    };
    return {
      ...base,
      file: knownFile(selection.shipFile, base.file),
      parkedFile: knownFile(selection.shipParkedFile, base.parkedFile)
    };
  }

  let surfaceFlight = null;
  window.BCMRecordSurfaceFlight = (shipId, flightFile, parkedFile) => {
    const hull = resolveFlightHull({ shipId, shipFile: "mesh/" + flightFile, shipParkedFile: "mesh/" + parkedFile });
    if (!hull) return false;
    surfaceFlight = hull;
    return true;
  };

  let chosenFlight = resolveFlightHull(pendingLocalReturn?.crewSelection || window.BCMMiniCrewSelection)
    // Owner 26.11.2026: "По Умолчанию дай нам Calico Evac" — the default ship of the flight and Warp.
    || FLIGHT_SHIPS.find((ship) => ship.id === "calico-evac")
    || FLIGHT_SHIPS.find((ship) => ship.id === "opal")
    || FLIGHT_SHIPS[0];
  // A fleet chosen in Galia Desk before Mini-Sim booted.
  if (!pendingLocalReturn) chosenFlight = pickFleetFlight(window.GALIA_FLEET && window.GALIA_FLEET.ships, FLIGHT_SHIPS) || chosenFlight;

  // BUG-015: the catalogue says where an unnamed hull's nose is; the guess
  // from the bounding box flew the small-ship family sideways.
  function catalogNose(idOrFile) {
    const key = String(idOrFile || "");
    const spec = FLIGHT_SHIPS.find((ship) => ship.id === key || ship.file === key || ship.parkedFile === key);
    return spec ? String(spec.nose || "") : "";
  }
  function aimFlightNose(root, nose) {
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const told = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] }[String(nose || "")];
    if (told) {
      root.rotation.y = Math.atan2(told[0], -told[1]);
      return;
    }
    const sample = (pattern) => {
      const v = new THREE.Vector3();
      const sum = new THREE.Vector3();
      let n = 0;
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry || !pattern.test(obj.name || "")) return;
        const pos = obj.geometry.getAttribute("position");
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 30));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i);
          obj.localToWorld(v);
          sum.add(v);
          n += 1;
        }
      });
      return n ? sum.multiplyScalar(1 / n) : null;
    };
    const front = sample(/front|nose|grille|hood|fork|headlamp|needle/i);
    const rear = sample(/rear|tail|aft|exhaust|flame/i);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const size = new THREE.Vector3();
    box.getSize(size);
    let x = 1;
    let z = 0;
    if (front && rear) {
      x = front.x - rear.x;
      z = front.z - rear.z;
    } else if (front) {
      x = front.x - center.x;
      z = front.z - center.z;
    } else if (rear) {
      x = center.x - rear.x;
      z = center.z - rear.z;
    } else if (size.z > size.x * 1.2) {
      x = 0;
      z = 1;
    }
    if (x * x + z * z < 1e-6) {
      x = 1;
      z = 0;
    }
    let opal = false;
    root.traverse((obj) => {
      if (/forward_pods|folded_pods/i.test(obj.name || "")) opal = true;
    });
    if (opal) {
      x = -x;
      z = -z;
    }
    root.rotation.y = Math.atan2(x, -z);
  }

  // Camouflage changes the actual render materials, not the collision object.
  // One snapshot per loaded hull, captured on activation, restored on release.
  function camoAdvance(current, target, dt) {
    const clamp = n => Math.max(0,Math.min(1,Number(n)||0));
    const from=clamp(current), to=clamp(target);
    const step=Math.max(0,Math.min(.1,Number(dt)||0))/0.85;
    return from<to?Math.min(to,from+step):Math.max(to,from-step);
  }
  function camoCapture(hull) {
    const snapshots=new Map();
    hull.traverse(obj=>{
      if(!obj.isMesh&&!obj.isSprite&&!obj.isLine&&!obj.isPoints)return;
      for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]){
        if(!mat||snapshots.has(mat))continue;
        snapshots.set(mat,{opacity:mat.opacity,transparent:mat.transparent,depthWrite:mat.depthWrite,
          visible:mat.visible,emissive:mat.emissive?.clone(),emissiveIntensity:mat.emissiveIntensity});
      }
    });
    return snapshots;
  }
  function camoMaterials(snapshots, level) {
    const n=Math.max(0,Math.min(1,Number(level)||0));
    for(const [mat,base] of snapshots){
      const transparent=n>0?true:base.transparent;
      const depthWrite=n>0?false:base.depthWrite;
      if(mat.transparent!==transparent||mat.depthWrite!==depthWrite){
        mat.transparent=transparent;mat.depthWrite=depthWrite;mat.needsUpdate=true;
      }
      mat.opacity=base.opacity*(1-n);
      // Fully concealed materials do not render at all; collision and rig stay intact.
      mat.visible=n<1&&base.visible!==false;
      if(n===0)mat.visible=base.visible;
    }
  }
  function camoRestore(snapshots) {
    camoMaterials(snapshots,0);
    for(const [mat,base] of snapshots){
      if(base.emissive&&mat.emissive)mat.emissive.copy(base.emissive);
      if(base.emissiveIntensity!==undefined)mat.emissiveIntensity=base.emissiveIntensity;
    }
  }
  function updateHullCamo(hull,dt,now) {
    const state=hull.userData.bcmCamo;
    if(!state)return;
    const target=state.on?state.strength:0;
    const next=camoAdvance(state.level,target,dt);
    if(!hull.userData.rainbow&&shipRig?.hull===hull&&typeof shipRig.api?.setCloak==="function"){
      if(state.snapshot){camoRestore(state.snapshot);state.snapshot=null;}
      shipRig.api.setCloak(next);state.level=next;return;
    }
    const coloring=state.test||state.on||next>0;
    if(!state.snapshot&&(coloring||next>0))state.snapshot=camoCapture(hull);
    if(state.snapshot){
      // A static hue is uploaded only when it changes, not each animation frame.
      const hue=state.test?(now/3200)%1:state.hue;
      if(hull.userData.rainbow&&coloring&&
          (state.lastHue!==hue||state.lastGlow!==state.glow)){
        paintRainbow(hull,hue,state.glow);
        state.lastHue=hue;state.lastGlow=state.glow;
      }
      camoMaterials(state.snapshot,next);
      if(!coloring&&next===0){
        restoreRainbow(hull);camoRestore(state.snapshot);
        state.snapshot=null;state.lastHue=null;state.lastGlow=null;
      }
    }
    state.level=next;
  }

  function tagRainbow(root, file) {
    const rainbow=/rainbow/i.test(file||root.name||"");
    // Explicit catalogue hull paths, not a global Fimbul ability.
    const bounty=/\/medium\/(?:mamba\/fimbul_mamba|mamba_ex\/fimbul_mamba_ex)\.glb(?:[?#].*)?$/i.test(String(file||""));
    if(!rainbow&&!bounty)return;
    root.userData.rainbow=rainbow;
    root.userData.bcmCamo = root.userData.bcmCamo || {
      on: false, hue: 0.08, glow: 0.35, test: false,
      strength: 1, level: 0, snapshot: null, lastHue: null, lastGlow: null
    };
    root.traverse((obj) => {
      if (!rainbow || !obj.isMesh || !obj.geometry || !obj.geometry.getAttribute("color")) return;
      if (obj.geometry.userData && obj.geometry.userData.baseColor) return;
      const geometry = obj.geometry.clone();
      const color = geometry.getAttribute("color");
      geometry.userData.baseColor = new Float32Array(color.array);
      obj.geometry = geometry;
    });
    if (!rainbowHulls.includes(root)) rainbowHulls.push(root);
  }

  function paintRainbow(root, t, glow) {
    if (!root || !root.userData || !root.userData.rainbow) return;
    const shift = t % 1;
    const tint = new THREE.Color();
    const hsl = { h: 0, s: 0, l: 0 };
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      const base = obj.geometry && obj.geometry.userData && obj.geometry.userData.baseColor;
      const attr = obj.geometry && obj.geometry.getAttribute("color");
      if (!base || !attr) return;
      const arr = attr.array;
      for (let i = 0; i < base.length; i += 3) {
        tint.setRGB(base[i], base[i + 1], base[i + 2]);
        tint.getHSL(hsl);
        tint.setHSL((hsl.h + shift) % 1, Math.max(hsl.s, 0.35), hsl.l);
        arr[i] = tint.r;
        arr[i + 1] = tint.g;
        arr[i + 2] = tint.b;
      }
      attr.needsUpdate = true;
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      mats.forEach((mat) => {
        if (!mat || !mat.emissive) return;
        mat.emissive.setHSL(shift, 0.65, 0.5);
        mat.emissiveIntensity = glow;
      });
    });
  }

  function restoreRainbow(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      const base = obj.geometry && obj.geometry.userData && obj.geometry.userData.baseColor;
      const attr = obj.geometry && obj.geometry.getAttribute("color");
      if (!base || !attr) return;
      attr.array.set(base);
      attr.needsUpdate = true;
    });
  }

  function eyeIsClear(root, eye) {
    const ray = new THREE.Raycaster();
    ray.near = 0.05;
    ray.far = 4;
    ray.set(eye, new THREE.Vector3(0, 0, -1));
    if (ray.intersectObject(root, true).length) return false;
    ray.far = 0.55;
    ray.set(eye, new THREE.Vector3(0, 1, 0));
    if (ray.intersectObject(root, true).length) return false;
    return true;
  }

  function seatCockpit(root, length, shipId) {
    aimFlightNose(root, catalogNose(shipId));
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const span = Math.max(size.x, size.z, 0.001);
    root.scale.multiplyScalar(length / span);
    root.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(root);
    const fittedSize = new THREE.Vector3();
    fitted.getSize(fittedSize);
    const center = fitted.getCenter(new THREE.Vector3());
    // Open bikes stay in the seat. A closed shell puts the eye inside the
    // ceiling, so step up onto the hull, then just ahead of the nose.
    const candidates = [
      new THREE.Vector3(center.x, fitted.min.y + fittedSize.y * 0.64, fitted.min.z + Math.max(0.35, fittedSize.z * 0.12)),
      new THREE.Vector3(center.x, fitted.max.y + 0.32, fitted.min.z + fittedSize.z * 0.22),
      new THREE.Vector3(center.x, fitted.min.y + fittedSize.y * 0.55, fitted.min.z - 0.55)
    ];
    const cockpit = candidates.find((eye) => eyeIsClear(root, eye)) || candidates[2];
    root.position.sub(cockpit);
    // Move the Opal hull slightly behind the first-person eye to clear its two nose pods.
    if (shipId === "opal") root.translateZ(0.55);
  }

  let shipRigGeneration = 0;
  const shipScriptLoads = new Map();
  const shipControllerFactories = {
    "ca_enforcer_controls.js": { controls: "createEnforcerControls", panel: "createEnforcerPanel" },
    "packlite_controls.js": { controls: "createPackliteControls", panel: "createPacklitePanel" },
    "fimbul_mamba_controls.js": { controls: "createFimbulMambaControls", panel: "createFimbulMambaPanel" },
    "fimbul_mamba_ex_controls.js": { controls: "createFimbulMambaControls", panel: "createFimbulMambaPanel" },
    "pearce_f4_controls.js": { controls: "createPearceF4Controls", panel: "createPearceF4Panel" },
    "maxhog_controls.js": { controls: "createMaxhogControls", panel: "" }
  };

  function clearShipRig() {
    shipRigGeneration += 1;
    if (shipRig && shipRig.api) {
      try { if (shipRig.api.setThrust) shipRig.api.setThrust(0); } catch (e) {}
      try { if (shipRig.api.setMode) shipRig.api.setMode("pad"); } catch (e) {}
      if (shipRig.api.update) {
        const start = performance.now() / 1000;
        for (let i = 1; i <= 30; i++) {
          try { shipRig.api.update(start + i * 0.12, camera); } catch (e) { break; }
        }
      }
      try { if (shipRig.api.dispose) shipRig.api.dispose(); } catch (e) {}
    }
    if (shipRig && shipRig.panel && shipRig.panel.destroy) shipRig.panel.destroy();
    shipRig = null;
  }

  function loadScript(url) {
    if (!url) return Promise.resolve();
    if (shipScriptLoads.has(url)) return shipScriptLoads.get(url);
    const promise = new Promise((resolve, reject) => {
      let script = document.querySelector('script[data-ship-script="' + url + '"]');
      if (script && script.dataset.loaded === "true") {
        resolve();
        return;
      }
      const loaded = () => {
        if (script) script.dataset.loaded = "true";
        resolve();
      };
      const failed = () => reject(new Error(url));
      if (script) {
        script.addEventListener("load", loaded, { once: true });
        script.addEventListener("error", failed, { once: true });
        return;
      }
      script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.setAttribute("data-ship-script", url);
      script.addEventListener("load", loaded, { once: true });
      script.addEventListener("error", failed, { once: true });
      document.head.appendChild(script);
    });
    shipScriptLoads.set(url, promise);
    promise.catch(() => shipScriptLoads.delete(url));
    return promise;
  }

  function besideGlb(file, suffix) {
    const glb = assetUrl(file);
    if (!glb) return "";
    return glb.replace(/[^/?#]+(?=($|\?))/, (leaf) => {
      const base = leaf.replace(/\.glb$/i, "");
      return encodeURIComponent(base + suffix);
    });
  }

  function createGenericShipControls(hull) {
    const effects = [];
    const effectName = /flame|thruster|exhaust|plume|jet[_ -]?fx|engine[_ -]?(glow|flame|light)/i;
    hull.traverse((node) => {
      if (effectName.test(node.name || "")) effects.push({ node });
    });
    let mode = "flight", thrust = 0, forward = 0, vertical = 0, disposed = false;
    const sync = () => effects.forEach(({ node }) => {
      node.visible = !disposed && mode === "flight" && thrust > 0.02;
    });
    const api = {
      setMode(name) {
        mode = name === "flight" ? "flight" : "pad";
        if (mode !== "flight") thrust = 0;
        sync();
        return api;
      },
      getMode: () => mode,
      setThrust(value) {
        thrust = mode === "flight" ? Math.max(0, Math.min(1, Number(value) || 0)) : 0;
        sync();
        return api;
      },
      getThrust: () => thrust,
      setFlightMotion(a, b) { forward = Number(a) || 0; vertical = Number(b) || 0; return api; },
      update: sync,
      getState: () => ({ mode, thrust, forward, vertical, generic: true }),
      dispose() {
        disposed = true;
        effects.forEach(({ node }) => { node.visible = false; });
      }
    };
    sync();
    return api;
  }

  function createGenericShipPanel(api) {
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;top:68px;left:12px;z-index:9999;min-width:190px;padding:10px 12px;border-radius:10px;background:rgba(13,17,24,.93);color:#eef1f6;border:1px solid rgba(150,165,190,.35);font:13px/1.45 system-ui,sans-serif";
    const title = document.createElement("div");
    title.textContent = "КОРАБЛЬ · СИСТЕМЫ";
    title.style.cssText = "font-weight:600;margin-bottom:8px";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:6px";
    const status = document.createElement("div");
    status.style.cssText = "margin-top:7px;color:#9eacbf;font-size:11px";
    const buttons = [];
    [["pad", "Площадка"], ["flight", "Полёт"]].forEach(([mode, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.style.cssText = "flex:1;padding:6px 8px;border:1px solid #46566a;border-radius:6px;background:#1a2634;color:#eef1f6;cursor:pointer";
      button.addEventListener("click", () => { api.setMode(mode); refresh(); });
      buttons.push({ button, mode });
      row.appendChild(button);
    });
    function refresh() {
      const current = api.getMode();
      buttons.forEach(({ button, mode }) => {
        button.style.borderColor = current === mode ? "#e4a322" : "#46566a";
        button.style.background = current === mode ? "#35404b" : "#1a2634";
      });
      status.textContent = current === "flight" ? "Сопла следуют за тягой" : "Тяга отключена";
    }
    box.append(title, row, status);
    (root || document.body).appendChild(box);
    refresh();
    return { element: box, refresh, destroy: () => box.remove() };
  }

  function minimizeShipPanel(panel) {
    const element = panel && panel.element;
    if (!element) return panel;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.textContent = "⚙";
    toggle.setAttribute("data-ship-panel-toggle", "");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Показать панель корабля");
    toggle.title = "Показать панель корабля";
    toggle.style.cssText = [
      "position:fixed", "top:14px", "left:14px", "z-index:1001300",
      "width:34px", "height:34px", "padding:0", "border-radius:50%",
      "border:1px solid rgba(150,190,210,.55)", "background:rgba(5,13,22,.72)",
      "color:#e7faff", "font:18px/1 system-ui,sans-serif", "cursor:pointer",
      "box-shadow:0 2px 12px rgba(0,0,0,.3)"
    ].join(";");
    element.hidden = true;
    element.setAttribute("data-ship-panel", "");
    toggle.addEventListener("click", () => {
      const open = element.hidden;
      element.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Скрыть панель корабля" : "Показать панель корабля");
      toggle.title = open ? "Скрыть панель корабля" : "Показать панель корабля";
    });
    (root || document.body).appendChild(toggle);

    const destroy = panel.destroy;
    panel.destroy = function () {
      toggle.remove();
      if (typeof destroy === "function") destroy.call(panel);
    };
    return panel;
  }

  function attachShipScripts(hull, file, controlsFile) {
    const generation = shipRigGeneration;
    const controlsUrl = controlsFile ? assetUrl(controlsFile) : besideGlb(file, "_controls.js");
    const leaf = (controlsFile || controlsUrl || "").split(/[/?#]/).filter(Boolean).pop() || "";
    const factories = shipControllerFactories[leaf] || null;
    const panelUrl = factories && factories.panel
      ? controlsUrl.replace(/_controls\.js(?=($|[?#]))/, "_panel.js")
      : "";
    const controlsReady = factories
      ? (typeof window[factories.controls] === "function" ? Promise.resolve() : loadScript(controlsUrl).catch(() => {}))
      : Promise.resolve();
    controlsReady
      .then(() => factories && factories.panel && typeof window[factories.panel] !== "function"
        ? loadScript(panelUrl).catch(() => {})
        : undefined)
      .then(() => {
        if (miniSimReleased || generation !== shipRigGeneration || !hull.parent || !ship.visual ||
            ship.visual.getObjectById(hull.id) !== hull) return;
        const createControls = factories && window[factories.controls];
        const camo=hull.userData.bcmCamo;
        if(camo?.snapshot&&!hull.userData.rainbow){camoRestore(camo.snapshot);camo.snapshot=null;}
        const api = typeof createControls === "function"
          ? createControls(hull, { mode: "flight" })
          : createGenericShipControls(hull);
        const createPanel = factories && factories.panel ? window[factories.panel] : null;
        const panel = minimizeShipPanel(typeof createPanel === "function"
          ? createPanel(api, { parent: root, position: "fixed", top: 68, left: 12 })
          : createGenericShipPanel(api));
        if (miniSimReleased || generation !== shipRigGeneration || !hull.parent) {
          try { api.dispose && api.dispose(); } catch (e) {}
          if (panel && panel.destroy) panel.destroy();
          return;
        }
        shipRig = { api, panel, hull };
        if (api.setMode) api.setMode("flight");
      })
      .catch((err) => {
        if (generation === shipRigGeneration) setStatus("Скрипт корабля не встал");
        console.warn("BCM ship controller:", file, err);
      });
  }

  let camoPanel = null;
  function ensureCamoPanel() {
    if (camoPanel) return camoPanel;
    const box = document.createElement("div");
    box.setAttribute("data-camo-panel", "");
    box.style.cssText = "position:fixed;top:68px;right:12px;z-index:40;width:240px;padding:10px 12px;border-radius:12px;background:rgba(8,14,20,.88);color:#f4efe4;border:1px solid rgba(228,163,34,.45);font:13px/1.4 sans-serif";
    box.innerHTML = '<div style="font-weight:600;margin-bottom:6px">Маскировка · этот корабль</div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:4px 0"><input data-camo-on type="checkbox"> Включить</label>' +
      '<label style="display:block;margin:6px 0">Маскировка · <output data-camo-level>0%</output><input data-camo-strength type="range" min="0" max="100" value="100" style="width:100%"></label>' +
      '<label style="display:block;margin:6px 0">Оттенок <input data-camo-hue type="range" min="0" max="360" value="29" style="width:100%"></label>' +
      '<label style="display:block;margin:6px 0">Свечение <input data-camo-glow type="range" min="0" max="100" value="35" style="width:100%"></label>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:4px 0"><input data-camo-test type="checkbox"> Тест перелива</label>';
    root.appendChild(box);
    const on = box.querySelector("[data-camo-on]");
    const strength = box.querySelector("[data-camo-strength]");
    const hue = box.querySelector("[data-camo-hue]");
    const glow = box.querySelector("[data-camo-glow]");
    const test = box.querySelector("[data-camo-test]");
    const read = () => {
      const state = activeCamoHull && activeCamoHull.userData && activeCamoHull.userData.bcmCamo;
      if (!state) return;
      // The activation switch always requests full concealment. The slider
      // subsequently permits a deliberate partial setting.
      if(on.checked&&!state.on)strength.value="100";
      state.on = on.checked;
      state.strength=Number(strength.value)/100;
      state.test = test.checked;
      state.hue = Number(hue.value) / 360;
      state.glow = Number(glow.value) / 100;
    };
    box.addEventListener("input", read);
    box.addEventListener("change", read);
    camoPanel = box;
    return box;
  }

  function syncCamoPanel(hull) {
    activeCamoHull = hull?.userData?.bcmCamo ? hull : null;
    const box = ensureCamoPanel();
    box.hidden = !activeCamoHull;
    if (!activeCamoHull) return;
    const state = activeCamoHull.userData.bcmCamo;
    box.querySelector("[data-camo-on]").checked = !!state.on;
    box.querySelector("[data-camo-strength]").value=String(Math.round(state.strength*100));
    box.querySelector("[data-camo-level]").textContent=Math.round(state.level*100)+"%";
    box.querySelector("[data-camo-hue]").value = String(Math.round(state.hue * 360));
    box.querySelector("[data-camo-glow]").value = String(Math.round(state.glow * 100));
    box.querySelector("[data-camo-test]").checked = !!state.test;
    for(const selector of ["[data-camo-hue]","[data-camo-glow]","[data-camo-test]"]){
      const label=box.querySelector(selector).closest("label");
      label.style.display=activeCamoHull.userData.rainbow?(selector==="[data-camo-test]"?"flex":"block"):"none";
    }
  }

  // BUG-066: these are exclusively owned flight GLTFs (or the primitive
  // placeholder), not parked/yard templates or shared sector assets.
  function disposeFlightVisual(visual) {
    if (!visual) return;
    if (visual.parent) visual.parent.remove(visual);
    const geometries = new Set(), materials = new Set(), textures = new Set(), nodes = new Set();
    visual.traverse(obj => {
      nodes.add(obj);
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => { if (m) materials.add(m); });
    });
    materials.forEach(m => {
      Object.values(m).forEach(value => { if (value && value.isTexture) textures.add(value); });
    });
    textures.forEach(t => { t.dispose(); closeOwnedTextureBitmap(t.image); });
    materials.forEach(m => { retiredTextureMaterials.add(m); m.dispose(); });
    geometries.forEach(g => g.dispose());
    for (let i = rainbowHulls.length - 1; i >= 0; i--) {
      if (nodes.has(rainbowHulls[i])) rainbowHulls.splice(i, 1);
    }
    if (nodes.has(activeCamoHull)) activeCamoHull = null;
  }

  function mountFlightHull(spec) {
    const Loader = window.THREE && window.THREE.GLTFLoader;
    const url = spec && assetUrl(spec.file);
    if (!Loader || !url || !scene || miniSimReleased) return;
    clearShipRig();
    const generation = shipRigGeneration;
    const targetScene = scene;
    new Loader().load(url, (gltf) => {
      const hull = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
      if (!hull) return;
      if (miniSimReleased || scene !== targetScene || generation !== shipRigGeneration) {
        disposeFlightVisual(hull);
        return;
      }
      hull.name = spec.name || spec.id || "hull";
      tagRainbow(hull, spec.file);
      seatCockpit(hull, spec.length || 12, spec.id);
      const rig = new THREE.Group();
      rig.name = "flight-hull";
      rig.userData.flightShipId = spec.id;
      rig.add(hull);
      rig.position.copy(ship.position);
      rig.quaternion.copy(ship.quaternion);
      // Transfer-to-dock clears ship.visual separately; never retire a parked ship here.
      if (ship.visual && ship.visual !== rig) disposeFlightVisual(ship.visual);
      targetScene.add(rig);
      ship.visual = rig;
      syncCamoPanel(hull);
      attachShipScripts(hull, spec.file, spec.controlsFile);
      setStatus((spec.name || "Корабль") + " · КАБИНА");
    });
  }

  function dockInReach(dock) {
    if(!ship?.position||!dock?.pivot||dock.pivot.visible===false)return false;
    const v=dock.fleetOrder?.velocity;
    if(v&&Math.hypot(v.x,v.y,v.z)>.65)return false;
    return dock.pivot.position.distanceTo(ship.position)<Math.max(22,(dock.length||12)*0.7+14);
  }

  function nearestDock() {
    if (!ship || !ship.position) return null;
    let best = null;
    let bestD = Infinity;
    dockedShips.forEach((dock) => {
      if (!dockInReach(dock)) return;
      const distance = dock.pivot.position.distanceTo(ship.position);
      if (distance < bestD) {
        best = dock;
        bestD = distance;
      }
    });
    return best;
  }

  function parkCurrentFlightHull() {
    const current = ship.visual;
    const currentSpec = chosenFlight;
    // Disembarking releases cloak on the parked ship, so it remains findable.
    if(activeCamoHull){
      const state=activeCamoHull.userData.bcmCamo;
      state.on=false;state.test=false;state.level=0;
      if(shipRig?.hull===activeCamoHull)shipRig.api?.setCloak?.(0);
      if(state.snapshot){restoreRainbow(activeCamoHull);camoRestore(state.snapshot);state.snapshot=null;}
      state.lastHue=null;state.lastGlow=null;
    }
    syncCamoPanel(null);
    clearShipRig();
    if (!current) return;
    current.position.copy(ship.position);
    current.quaternion.copy(ship.quaternion);
    current.name = "parked-player-ship-" + (currentSpec && currentSpec.id || "previous");
    current.userData.playerParked = true;
    scene.add(current);
    dockedShips.push({
      pivot: current,
      id: currentSpec && currentSpec.id || "previous",
      file: currentSpec && currentSpec.file || "",
      parkedFile: currentSpec?.parkedFile || currentSpec?.file || "",
      controlsFile: currentSpec && currentSpec.controlsFile || "",
      length: currentSpec && currentSpec.length || 12,
      name: currentSpec && currentSpec.name || "Оставленный корабль"
    });
    ship.visual = null;
  }

  function tryTransferDock(dock = nearestDock()) {
    if(!dockInReach(dock))return false;
    tacticalClose();
    if (!dock || !running) return false;
    const transfer = {
      id: dock.id,
      name: dock.name,
      file: dock.file,
      parkedFile: dock.parkedFile,
      controlsFile: dock.controlsFile || "",
      length: dock.length,
      position: dock.pivot.position.clone(),
      quaternion: dock.pivot.quaternion.clone()
    };
    // Keep the active hull exactly where the player left it.
    parkCurrentFlightHull();
    tacticalFleetStop(dock);dock.fleetOrder=null;
    dock.pivot.visible = false;
    ship.position.copy(transfer.position);
    ship.position.y += 2.2;
    ship.velocity.set(0, 0, 0);
    ship.angularVelocity.set(0, 0, 0);
    ship.quaternion.copy(transfer.quaternion);
    if (camera) {
      camera.position.copy(ship.position);
      camera.quaternion.copy(ship.quaternion);
    }
    const family = FLIGHT_SHIPS.find(spec => spec.id === transfer.id);
    chosenFlight = {
      ...family,
      id: transfer.id, name: transfer.name, file: transfer.file,
      parkedFile: transfer.parkedFile || family?.parkedFile || transfer.file,
      controlsFile: transfer.controlsFile, length: transfer.length
    };
    mountFlightHull(transfer);
    if (window.BCMMiniCrewSelection) publishCrewSelection(window.BCMMiniCrewSelection.players || []);
    setStatus("ПЕРЕСЕЛ · " + transfer.name);
    return true;
  }

  // Only a catalogue preview may represent this hull; never borrow an
  // unrelated basename from the general asset index.
  function renderShipPreview(preview, ship, english) {
    const url = byName[("mesh/ships/previews/" + ship.id + ".webp").toLowerCase()];
    const fallback = ship.name + (english ? " · No preview" : " · нет превью");
    preview.textContent = "";
    if (!url) { preview.textContent = fallback; return; }
    const img = document.createElement("img");
    img.alt = ship.name;
    img.width = 192;
    img.height = 108;
    img.decoding = "async";
    img.style.cssText = "display:block;width:192px;height:108px;object-fit:cover";
    img.addEventListener("error", () => {
      if (img.parentNode === preview) preview.textContent = fallback;
    }, { once: true });
    preview.appendChild(img);
    img.src = url;
  }

  function renderFlightPicker() {
    if (!crewPreflight) return;
    const english = interfaceLanguage === "en";
    let box = crewPreflight.querySelector("[data-flight-ships]");
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("data-flight-ships", "");
      box.style.cssText = "margin:0 0 12px";
      const note = crewPreflight.querySelector(".bcm-mini-sim-crew-preflight-note");
      const card = note ? note.parentNode : crewPreflight.querySelector(".bcm-mini-sim-crew-preflight-card");
      if (card) card.insertBefore(box, note?.nextSibling || card.firstChild);
    }
    box.innerHTML = "";
    const select = document.createElement("select");
    select.setAttribute("aria-label", english ? "Flight ship" : "Корабль вылета");
    select.style.cssText = "width:100%;min-height:42px;padding:9px 12px;border-radius:9px;border:1px solid rgba(228,163,34,.55);background:#101923;color:#f4efe4;font:inherit";
    const groups = new Map();
    FLIGHT_SHIPS.forEach((ship) => {
      const category = ship.category || "Прочие";
      if (!groups.has(category)) {
        const group = document.createElement("optgroup");
        group.label = category;
        groups.set(category, group);
        select.appendChild(group);
      }
      const option = document.createElement("option");
      option.value = ship.id;
      option.textContent = ship.name + (ship.size ? " · " + ship.size : "");
      groups.get(category).appendChild(option);
    });
    select.value = chosenFlight.id;
    // Owner 26.11.2026: "к выбору нужно справа бы ещё модельку отобразить". A 3/4 picture of the
    // chosen hull beside the list (tools/ship-previews/render.mjs; no second WebGL context).
    const preview = document.createElement("figure");
    preview.setAttribute("data-flight-ship-preview", "");
    preview.style.cssText = "margin:0;flex:0 0 192px;width:192px;height:108px;border-radius:9px;overflow:hidden;" +
      "border:1px solid rgba(228,163,34,.35);background:#1c2633;display:flex;align-items:center;justify-content:center;" +
      "color:#9fb0c2;font:12px/1.3 sans-serif;text-align:center";
    const showPreview = () => renderShipPreview(preview, chosenFlight, english);
    showPreview();
    const briefing = document.createElement("p");
    briefing.setAttribute("data-flight-crew-briefing", "");
    briefing.style.cssText = "font-size:13px;margin:8px 0 0";
    const showBriefing = () => {
      const capacity = flightCrewPosts().length;
      briefing.textContent = [chosenFlight.category, (english ? "Crew seats " : "Мест экипажа ") + capacity].join(" · ");
    };
    showBriefing();
    select.addEventListener("change", () => {
      chosenFlight = FLIGHT_SHIPS.find((ship) => ship.id === select.value) || chosenFlight;
      showPreview();
      showBriefing();
      renderCrewSlots();
      crewSetStatus("Корабль: " + chosenFlight.name);
    });
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;align-items:center;flex-wrap:wrap";
    select.style.flex = "1 1 220px";
    select.style.width = "auto";
    row.append(select, preview);
    box.appendChild(row);
    box.appendChild(briefing);
  }

  // T19/T21: these authored LODs share the raw coordinates of their catalogue hulls.
  // Only the static yard uses them; boarding still loads the original flight GLB.
  const YARD_LOD_MODELS = Object.freeze({
    armstrong: "armstrong_imp", "calico-evac": "calico_evac",
    "calico-hero": "calico_hero", mamba: "fimbul_mamba",
    "mamba-ex": "fimbul_mamba_ex", "imp-tap": "imp_tap", "pearce-f4": "pearce_f4",
    // Mik sweep passed exact-blob Chromium 36-frame acceptance (0.17.408).
    unibomba: "unibomba_blue_off", mik: "mik_emerald_off"
  });
  let yardLodPending = false;
  let yardLodClock = 0;
  function yardLodTier(distance, previous, length) {
    const near = Math.max(65, 2 * length);
    const far = Math.max(150, 4 * length);
    // Hysteresis avoids a pair of repeated swaps around either boundary.
    if (previous === 2 && distance >= far - 12) return 2;
    if (distance > far + 12) return 2;
    if (previous >= 1 && distance >= near - 8) return 1;
    return distance > near + 8 ? 1 : 0;
  }
  function yardModelCost(root) {
    let triangles = 0, calls = 0;
    root.traverse(obj => {
      if (!obj.isMesh || !obj.geometry || !obj.material) return;
      const g = obj.geometry;
      const count = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
      triangles += count / 3;
      calls += Array.isArray(obj.material) ? Math.max(1, g.groups.length) : 1;
    });
    return { triangles, calls };
  }
  function disposeYardLod(model) {
    const geometries = new Set(), materials = new Set();
    model.traverse(obj => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => materials.add(m));
    });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
  }
  function showYardLod(entry) {
    const preferred = entry.tier;
    const chosen = preferred === 2 && entry.levels[2] ? 2 :
      preferred >= 1 && entry.levels[1] ? 1 : 0;
    entry.levels.forEach((model, level) => { if (model) model.visible = level === chosen; });
    entry.pivot.userData.yardLod = chosen;
  }
  function singleYardLod(stem) {
    return stem === "unibomba_blue_off" || stem === "mik_emerald_off";
  }
  function yardMikLodFile(stem, level) {
    return stem === "mik_emerald_off" && level === 1 ? "mesh/ships/lod/" + stem + "_sweep_candidate.glb" : "";
  }
  function attachYardLod(entry, model, level) {
    const cost = yardModelCost(model);
    if (!cost.triangles || cost.triangles >= entry.cost.triangles ||
        cost.calls > entry.cost.calls || cost.triangles > (level === 1 ? 3000 : 800)) {
      disposeYardLod(model);
      return false;
    }
    const original = entry.levels[0];
    model.position.copy(original.position);
    model.quaternion.copy(original.quaternion);
    model.scale.copy(original.scale);
    model.visible = false;
    entry.pivot.add(model);
    entry.levels[level] = model;
    showYardLod(entry);
    return true;
  }
  // For the visually reviewed coloured hull, settle the small genuine LOD before
  // admission to the scene. Failure is bounded and leaves the original intact.
  function preloadHeavyYardLod(Loader, stem, done) {
    if (!singleYardLod(stem)) { done(null); return; }
    const url = stem === "mik_emerald_off" ? assetUrl(yardMikLodFile(stem,1)) : assetUrl("mesh/ships/lod/" + stem + "_lod1.glb");
    if (!url) { done(null); return; }
    let settled = false;
    const timer = window.setTimeout(() => finish(null), 8000);
    function finish(model) {
      if (settled) { if (model) disposeYardLod(model); return; }
      settled = true;
      window.clearTimeout(timer);
      if (miniSimReleased) { if (model) disposeYardLod(model); return; }
      done(model);
    }
    try {
      new Loader().load(url, gltf => finish(gltf?.scene || gltf?.scenes?.[0] || null),
        undefined, () => finish(null));
    } catch (error) { finish(null); }
  }
  function updateYardLods(dt) {
    yardLodClock += dt;
    if (yardLodClock < 0.2 || miniSimReleased || !scene || !ship.position) return;
    yardLodClock = 0;
    const Loader = window.THREE && window.THREE.GLTFLoader;
    for (const dock of dockedShips) {
      const entry = dock.yardLod;
      if (!entry || !entry.pivot.visible || entry.pivot.parent !== scene) continue;
      const distance = entry.pivot.position.distanceTo(ship.position);
      entry.tier = yardLodTier(distance, entry.tier, entry.length);
      showYardLod(entry);
      if (!Loader || yardLodPending || entry.tier === 0 || distance > 400 + entry.length) continue;
      const onlyLod1 = singleYardLod(entry.stem);
      const level = entry.tier === 2 && (onlyLod1 || entry.failed.has(2)) ? 1 : entry.tier;
      if (entry.levels[level] || entry.failed.has(level)) continue;
      yardLodPending = true;
      const release = () => { yardLodPending = false; };
      const fail = () => { entry.failed.add(level); release(); };
      const url = entry.stem === "mik_emerald_off" ? assetUrl(yardMikLodFile(entry.stem,level)) : assetUrl("mesh/ships/lod/" + entry.stem + "_lod" + level + ".glb");
      if (!url) { fail(); continue; }
      try {
        new Loader().load(url, gltf => {
          const model = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
          if (!model) { fail(); return; }
          if (miniSimReleased || entry.pivot.parent !== scene || !entry.pivot.visible) {
            disposeYardLod(model); release(); return;
          }
          if (!attachYardLod(entry, model, level)) { fail(); return; }
          release();
        }, undefined, fail);
      } catch (error) { fail(); }
    }
  }

  function parkDeepSpaceFleet() {
    // Every catalog family gets a real parked mesh. Boarding loads the same
    // hull's flight file; the cockpit and flight physics remain shared.
    const yard = FLIGHT_SHIPS.map((spec, index) => ({
      id: spec.id,
      name: spec.name,
      file: spec.file,
      parkedFile: spec.parkedFile || spec.file,
      length: spec.length || 12,
      displayLength: spec.yardLength || spec.length || 12,
      controlsFile: spec.controlsFile || "",
      index
    }));
    yardLoadState.total=yard.length;
    yardLoadState.loaded=0;
    yardLoadState.failed=[];
    yardLoadState.done=false;
    const ensureLoader = () => new Promise((resolve, reject) => {
      if (window.THREE && window.THREE.GLTFLoader) {
        resolve(window.THREE.GLTFLoader);
        return;
      }
      const script = document.createElement("script");
      script.src = String(config.gltfLoaderUrl || "");
      script.onload = () => {
        if (window.THREE && window.THREE.GLTFLoader) resolve(window.THREE.GLTFLoader);
        else reject(new Error("GLTFLoader"));
      };
      script.onerror = () => reject(new Error("GLTFLoader"));
      document.head.appendChild(script);
    });
    const fit = (root, target, file) => {
      aimFlightNose(root, catalogNose(file));
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const span = Math.max(size.x, size.z, 0.001);
      root.scale.multiplyScalar(target / span);
      root.updateMatrixWorld(true);
      const fitted = new THREE.Box3().setFromObject(root);
      root.position.y -= fitted.min.y;
      tagRainbow(root, file);
    };
    ensureLoader().then((Loader) => {
      let index = 0;
      const next = () => {
        if (miniSimReleased) return;
        if (index >= yard.length) { yardLoadState.done=true; return; }
        const spec = yard[index];
        index += 1;
        const place = spec.index;
        const url = assetUrl(spec.parkedFile);
        if (!url) {
          yardLoadState.failed.push(spec.id);
          console.warn("BCM parked ship asset missing:", spec.parkedFile);
          next();
          return;
        }
        const stem = YARD_LOD_MODELS[spec.id];
        const matchedStem = stem && spec.parkedFile.endsWith("/" + stem + ".glb") ? stem : "";
        preloadHeavyYardLod(Loader, matchedStem, preloaded => {
        const loader = new Loader();
        loader.load(url, (gltf) => {
          const hull = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
          if (miniSimReleased) { if (hull) disposeFlightVisual(hull); if (preloaded) disposeYardLod(preloaded); return; }
          if (hull && scene) {
            fit(hull, spec.displayLength, spec.parkedFile);
            const pivot = new THREE.Group();
            pivot.name = "docked-" + spec.id;
            pivot.userData.bcmOniHome = true; // BUG-055: the parked yard is ONI CSS's own place
            pivot.add(hull);
            const columns = 6;
            const col = place % columns;
            const row = Math.floor(place / columns);
            // The open Deep Space volume is a display yard; larger hulls get
            // enough room to read without overlapping neighboring models.
            pivot.position.set(22 + col * 64, -3.5, 26 - row * 76);
            pivot.rotation.y = 0.35 + (place % 3) * 0.15;
            pivot.userData.berth = true;
            asteroidBerths.push(pivot);
            scene.add(pivot);
            if (window.BCMSectorLook && window.BCMSectorLook.adoptHome) window.BCMSectorLook.adoptHome(pivot);
            // The source must be the corresponding default GLB, not a different colour/flight form.
            const yardLod = matchedStem ? {
              stem: matchedStem, pivot, length: spec.displayLength,
              tier: yardLodTier(pivot.position.distanceTo(ship.position), 0, spec.displayLength),
              levels: [hull, null, null], failed: new Set(), cost: yardModelCost(hull)
            } : null;
            if (preloaded && yardLod) attachYardLod(yardLod, preloaded, 1);
            else if (preloaded) disposeYardLod(preloaded);
            dockedShips.push({
              pivot,
              id: spec.id,
              file: spec.file,
              parkedFile: spec.parkedFile,
              length: spec.length,
              name: spec.name,
              controlsFile: spec.controlsFile || "",
              yardLod
            });
            yardLoadState.loaded++;
          } else { if (preloaded) disposeYardLod(preloaded); yardLoadState.failed.push(spec.id); }
          window.setTimeout(next, 120);
        }, undefined, () => {
          if (preloaded) disposeYardLod(preloaded);
          if (miniSimReleased) return;
          yardLoadState.failed.push(spec.id);
          console.warn("BCM parked ship load failed:", spec.parkedFile);
          window.setTimeout(next, 40);
        });
        });
      };
      next();
    }).catch((error) => {
      yardLoadState.failed.push(...yard.map(spec=>spec.id));
      yardLoadState.done=true;
      console.warn("BCM ship yard skipped:", error);
    });
  }

  function startSim() {
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,
        isMobileTextureMode() ? (safeModeEnabled ? 0.8 : 1.0) : (safeModeEnabled ? 0.85 : 1.5)));
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x020308);
      camera = new THREE.PerspectiveCamera(70, 1, 0.08, 400);

      const impactOverlayMaterial = new THREE.MeshBasicMaterial({
        color: 0xff1528,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      impact.overlay = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), impactOverlayMaterial);
      impact.overlay.position.set(0, 0, -1.2);
      impact.overlay.renderOrder = 100;
      camera.add(impact.overlay);

      impact.light = new THREE.PointLight(0xff1428, 0, 24);
      scene.add(impact.light);

      light = new THREE.PointLight(0xffffff, 1.1, 80);
      scene.add(light);
      scene.add(new THREE.AmbientLight(0x8899aa, 0.35));
      ship.position = new THREE.Vector3(0, 0, 2);
      ship.velocity = new THREE.Vector3();
      ship.angularVelocity = new THREE.Vector3();
      ship.quaternion = new THREE.Quaternion();
      buildShipVisual();
      const stars = new THREE.BufferGeometry();
      const pts = [];
      for (let i = 0; i < 700; i++) pts.push((Math.random() - 0.5) * 500, (Math.random() - 0.5) * 320, (Math.random() - 0.5) * 520);
      stars.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      scene.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6 })));
      buildWorld();
      parkDeepSpaceFleet();
      bind();
      resize();
      setSpeedMode(1);
      const restored = restoreShipFromLocalReturn();
      setStatus(restored
        ? "SPACE LABYRINTH · ВОССТАНОВЛЕНИЕ ПОСЛЕ TOWER"
        : "ENGINE READY · LOCAL r128 · " + (config.version || "0.17.954") + " · SPEED 1");
      hudAssets();
      requestAnimationFrame(render);
      if (restored) resumeLocalSessionAfterReturn();
    } catch (err) {
      setStatus("ERROR: " + (err && err.message ? err.message : "start"));
    }
  }

  if (window.THREE) startSim();
  else {
    setStatus("ENGINE LOADING LOCAL r128...");
    const s = document.createElement("script");
    s.src = config.threeUrl || "";
    s.onload = () => { if (window.THREE) startSim(); else setStatus("ERROR: THREE missing"); };
    s.onerror = () => setStatus("ERROR: three.min.js");
    document.head.appendChild(s);
  }
  }

  /* BUG-146: while one plays, the page round the game sleeps. Its thousands of pieces, a floating chest and running lines took more than half of the frames on the owner's
     card (29 a second with them, 76 without). Nothing moves: every part keeps its place and its height, only it is not drawn. It wakes at once when the game is left or
     scrolled away. */
  function quietPage(root) {
    if (!root || !root.parentElement || !window.MutationObserver || !window.IntersectionObserver || !("contentVisibility" in document.documentElement.style)) return null;
    let seen = false, asleep = null;
    function wake() { if (!asleep) return; asleep.forEach(([el, was]) => { Object.keys(was).forEach((k) => { el.style[k] = was[k]; }); }); asleep = null; }
    function put(el, style) { const was = {}; Object.keys(style).forEach((k) => { was[k] = el.style[k]; el.style[k] = style[k]; }); asleep.push([el, was]); }
    function sleep() {
      if (asleep) return; asleep = []; const plan = [];
      for (let e = root; e && e !== document.body && e.parentElement; e = e.parentElement) for (const x of e.parentElement.children) {
        if (x === e || /^(SCRIPT|STYLE|LINK|TEMPLATE|DIALOG|NOSCRIPT)$/.test(x.tagName) || /^bcm-(?!4sa)/.test(x.id || "") || x.contains(document.fullscreenElement)) continue;
        const c = getComputedStyle(x), h = x.getBoundingClientRect().height; if (c.display === "none") continue;
        // What floats over the page floats over the game too, on its words.
        if (c.position === "fixed" || c.position === "sticky") { if (c.position === "fixed" && h < innerHeight * 0.5) plan.push([x, { visibility: "hidden", animation: "none" }]); continue; }
        if (h >= 40 && c.display !== "inline" && c.display !== "contents") plan.push([x, { height: h + "px", boxSizing: "border-box", contentVisibility: "hidden" }]);
      }
      plan.forEach(([el, style]) => put(el, style));
    }
    function look() { if (seen && root.classList.contains("game-active")) sleep(); else wake(); }
    new MutationObserver(look).observe(root, { attributes: true, attributeFilter: ["class"] });
    new IntersectionObserver((l) => { const e = l[l.length - 1]; seen = e.isIntersecting && e.intersectionRect.height > Math.min(innerHeight, e.boundingClientRect.height) * 0.45; look(); }, { threshold: [0, 0.25, 0.45, 0.6, 0.8] }).observe(root);
    // Another width of the window gives other heights.
    let later = 0; window.addEventListener("resize", () => { if (!asleep) return; wake(); clearTimeout(later); later = setTimeout(look, 400); });
    return { look, asleep: () => !!asleep };
  }
  window.BCMQuietPage = quietPage;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootMiniSim, { once: true });
  } else {
    bootMiniSim();
  }
})();
