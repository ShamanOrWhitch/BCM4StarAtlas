# BCM Mini-Sim 0.17.19

> **Новый сеанс / краткая передача:** [HANDOFF.md](HANDOFF.md). Сверяйся с ним вместе с AGENTS, PROJECT_STATE и DECISIONS перед продолжением работы.

> **Описание продукта и read-only границы:** [PRODUCT.md](PRODUCT.md).  
> **Рабочий порядок:** [AGENTS.md](AGENTS.md) · [PROJECT_STATE.md](PROJECT_STATE.md) · [DECISIONS.md](DECISIONS.md).  
> Первым делом сверить коммиты и журнал решений. Старые bug reports не должны автоматически превращаться в новые задачи, если исправление уже есть в коде.


## Mini-Sim 0.17.19 — суточный пакет на сайт

Все изменения после выкладки 0.17.16 на сайт: кассеты за квесты (0.17.18), независимые пилоты в полёте и Warp (NET-1), правки геймпада и тача (BUG-077…081), труба Warp Arena, таймер волны SupaFlex, платформы Tower из GLB, места экипажа по Star Atlas, библиотека моделей Арены и разрезанные фигуры рас (в игре пока не подключены).

## Mini-Sim 0.17.18 — сказки на кассетах за квесты

Сдай «Карту горы» на Fable, «Куб данных» на Ioki, «Ключ архива» на Akenat или «Осколки линзы» на Opus, чтобы получить кассету. У телевизора выбери её в списке и нажми E. Заработанные сюжетные кассеты доступны и на других планетах. [IDEA-072](JOURNAL_IDEAS.md#idea-072--охота-за-кассетами-сказок-собрать-все-на-разных-планетах-подсказки-в-сюжетных-квестах)

## Mini-Sim 0.17.16 — поле камней Warp без провала кадров

Камни Warp снова стоят на мировой сетке от сида сектора: при возврате на то же место те же камни. В станции поле не рисуется. После вылета кадр держит потолок 120 000 треугольников: дальние камни упрощённые, детальные — только рядом. Новый вид сектора «Астероидное поле». Подсказки управления следуют за последним устройством ввода (клавиатура, мышь, геймпад, касание). Гонка не стартует до загрузки машин. У Akenat свой базальтовый рельеф. В зале B-boy — модель зала Dr Arena с темой планеты.

## Mini-Sim 0.17.15 — экипаж выбранного корабля

В меню вылета число мест и должности меняются при выборе корабля. Pearce X4 стартует с пилотом, у Pearce X6 есть оператор орудия, у Calico Evac — пилот, инженер и спасатель. Назначения сохраняются при переключении кораблей в меню и передаются в полёт. [#257](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/257)

## Mini-Sim 0.17.14 — Ring без залипания, брейк и меню Орбиса с геймпада (8 декабря 2026)

По живому отчёту владельца на сайте (0.17.13):
- **Ring:** ударная волна Свиньи больше не ломает кадр. Из-за неё «залипал лазер»: лучи и всё после волны в кадре стояли (BUG-061). Проба `scripts/ring-shockwave-probe.mjs`.
- **First Planet, зал b-boy (BUG-067, Dr GPT):** вход и танец с геймпада. A — соло, Y — баттл, LB — фриз, X — передача хода, B — выход. Есть кнопки касанием; связка не обрывается на переходе; первый пад — первый игрок.
- **First Planet, меню капитана Орбиса (BUG-069, Dr GPT):** выбор корабля стиком и A.
- **Supaflex (BUG-070a, Dr GPT):** моб больше не прыгает вперёд с отскоком при смене движения.
- **Проверка Warp:** строгий тест Opus → дом → Twinsun → дом впервые с 20.11 проходит в CI (BUG-073, BUG-019). Чинили саму пробу, игру не трогали.
- Камни по мировой сетке (#248) в этот номер не вошли: в станции они рисовали в 28 раз больше треугольников. Вернутся после оптимизации.
- Не проверено: сайт (будет после заливки), живой геймпад, телефон.

## Mini-Sim 0.17.13 — камни трубы стоят на месте, когда корабль крутится (8 декабря 2026)

- Крен и поворот носа больше не уносят камни трубы Warp вместе с кораблём (BUG-074, D-189). Сечение трубы задаётся при её постройке из оси и мирового «верха».
- Камень трубы при рождении проверяется по свежей камере, а не по прошлому кадру (D-188).
- Проверено: `scripts/tube-world-anchor-probe.mjs` в CI — PASS (крен 60°, поворот 54°, сдвиг 0 у 47 камней). Не проверено: сайт, геймпад.

## Mini-Sim 0.17.12 — лазер разбивает камни (8 декабря 2026)

Выстрел пилота (T) теперь разбивает камни:
- в первом космосе, у планет, у баз и звёзд — камни трубы Warp: мелкий (до 3 м) с одного попадания, крупнее — с двух-трёх. Камень разлетается на куски, в строке состояния — «КАМЕНЬ РАЗБИТ»;
- в открытых секторах — камни до 12 м (один–три попадания по размеру). Большие глыбы, расписанные валуны, обломки кораблей и скрытые Tufa выстрел не разбивает: «ГЛЫБА · ЛАЗЕРУ НЕ ПО СИЛАМ»;
- в астероидном лабиринте четыре прохода завалены кучей мелких камней, один из них — на пути к золотому кольцу. Сквозь завал не пролететь; два попадания — «ЗАВАЛ РАЗБИТ · ПРОХОД ОТКРЫТ».

Короткие сообщения пилоту («ПОПАДАНИЕ ПО ЖАНЖАК», «КАМЕНЬ РАЗБИТ») держатся в строке состояния пару секунд, а не один кадр. IDEA-068, D-187, [#243](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/243).

## Mini-Sim 0.17.11 — камни больше не появляются прямо перед носом (7 декабря 2026)

В первом космосе, у планет, у баз и звёзд камни трубы Warp больше не рождаются внутри кадра. Раньше при вылете из станции и каждый раз, когда корабль уходил с оси трубы, новые камни возникали прямо перед носом, в 20–40 м. Теперь камень появляется только вне поля зрения, а в кадр входит, когда к нему подлетаешь или поворачиваешь. BUG-057, D-186, [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242).

## Mini-Sim 0.17.10 — карта Warp и радар берут планету станции из той же таблицы (7 декабря 2026)

Подпись станции на карте Warp («Akenat · ONI Central Space Station») и цвет станции на радаре соседних секторов теперь берутся из `planet-ids.js`, той же таблицы, что и посадка. Своих копий у карты и радара больше нет. Для игрока ничего не меняется: подписи и цвета у всех трёх станций те же. Тест `scripts/station-planet-alias-parity.test.mjs` проверяет, что карта, радар и посадка называют одну планету. D-185, [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242).

## Mini-Sim 0.17.9 — одна таблица «имя → планета» (7 декабря 2026)

Какой планете соответствует имя или станция (ONI CSS → Akenat, MUD → Pearce, Ustur → Ioki и остальные), теперь записано в одном файле `assets/js/planet-ids.js`. Его подключают и страница мини-сима, и Tower, раньше модуля посадки, карты и вида секторов. Для игрока ничего не меняется. Проверки: `scripts/planet-ids.test.mjs`, `scripts/planet-ids-probe.mjs`, `scripts/station-planet-alias-parity.test.mjs`. D-185, [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242).

## Mini-Sim 0.17.8 — свой задник Tower у каждой планеты (7 декабря 2026)

У каждой планеты свой задник в Tower:
- Fable — зелёное сияние над горами с голубыми реками, которое раньше стояло на ONI CSS;
- ONI CSS (Akenat) — фиолетовый портал с деревом на горе из арта владельца (`art/space/kalpavriksha.jpg`);
- Pearce — осенняя ферма у гор, Ioki — степь на закате (`art/planets disign`);
- Opus и Twinsun — как были.

На карте Warp станция называется «Akenat · ONI Central Space Station», без Fable. BUG-063, [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242).

## Mini-Sim 0.17.7 — трюм закрывается той же кнопкой (7 декабря 2026)

Трюм открывается и закрывается одной кнопкой: **U** на клавиатуре, **R3** на геймпаде. Esc и кнопка «НАЗАД В ПОЛЁТ · U / R3» тоже выводят в полёт. Живой отчёт владельца от 7 декабря разобран по журналам: BUG-061…072, IDEA-064…067. BUG-062, [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242).

## Mini-Sim 0.17.6 — карта Warp с геймпада (7 декабря 2026)

Открой карту Warp кнопкой **Y**. Стик или крестовина выбирают сектор на карте: влево — сектор к западу, вверх — к северу, и так далее от текущего выбора. Выбранный сектор подсвечен в сетке и в списке и прокручен в кадр. **A** запускает Warp, **B** — отмена. **LB / RB** перебирают остальные кнопки (приближение, тестовая клетка, отмена), после них A нажимает выбранную кнопку. Подсказка с кнопками стоит под строкой назначения. BUG-039, BUG-025, [#241](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/241).

## Mini-Sim 0.17.5 — рейс Calico Evac (7 декабря 2026)

Выбери «Рейс Calico Evac». В тактическом виде выбери члена экипажа и кликни по отсеку. «Взять штурвал» возвращает управление в штатный 3D Mini-Sim. **K** снова открывает рейс. Оснащение доступно на второй вкладке.

1. Начни полёт у ONI CSS и купи руду по 3 кредита. К торговле готовы оборудованный трюм, работающий генератор и экипаж на постах.
2. Отправь стрелка к турели. Открой Warp и прыгни к Opus `(-41, 30)`. Запись сектора меняется после прибытия.
3. На палубе отбей перехват. Турель заряжается, пока есть питание и стрелок на месте. При необходимости отправь человека в мастерскую.
4. Продай груз по 7 кредитов за единицу. Рейс сохраняет состояние в браузере.

В локальном стенде `--calico-network --serve` пункт «Сетевая игра» открывает подключение к сетевой палубе. Текущий совместный режим передаёт готовность кораблей в комнате. Торговый рейс и его бой выполняются в одиночном режиме. [#240](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/240)

---

## Mini-Sim 0.17.4 — тренировочный зал B-boy (7 декабря 2026)

На каждой планете в поселении стоит тренировочный зал. Зайди внутрь и встань на пол: **1** — соло на 30 секунд, **2** — баттл двоих за одной клавиатурой по очереди (2 раунда по 20 секунд). **W** — топрок, **Space** — 99, **Q** в стойке — фриз, **E** — передать ход, **R** — выйти. Движения взяты из записи владельца через DeepMotion. [#239](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/239)

---

## Mini-Sim 0.17.3 — питание и сетевая палуба Calico Evac (7 декабря 2026)

Назначь члена экипажа на генератор и поставь склад в соседнюю клетку по стороне. Чтобы подать питание дальше, установи до двух реле между генератором и складом. Клетки с питанием подсвечиваются. Демонтаж звена цепи прерывает питание и снимает готовность к вылету. В одиночной игре старые сохранения сохраняют оснащение, назначение экипажа и ракурс, а готовность пересчитывается. [#238](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/238)

Для двух пилотов запусти из корня репозитория локальный стенд.

```sh
npm ci --prefix tools/minisim-network
node scripts/minisim-standalone-qa.mjs --calico-network --serve
```

Открой адрес из вывода команды в двух окнах и выбери **«Сетевая палуба»**. У каждого пилота своя планировка. Готовность второго пилота видна в общей комнате. При новом подключении создаётся новая палуба.

---

## Mini-Sim 0.17.2 — палуба Calico Evac (7 декабря 2026)

Открой **«Палуба Calico Evac»** из стартового меню, с панели в полёте (клавиша **K**) или из меню Warp. Выбери инструмент генератора или склада и нажми на свободную клетку. Выбери инструмент экипажа и нажми на генератор. Когда все три условия готовы, подтверди подготовку и перейди к обычному старту полёта. [#237](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/237)

Поворот вида на 90° позволяет осмотреть корабль с четырёх сторон. Команда демонтажа освобождает клетку. Планировка, назначение экипажа и ракурс сохраняются в браузере.

---

## Mini-Sim 0.17.1 — локальный сетевой стенд (6 декабря 2026)

Стенд проверяет соединение двух пилотов через WebSocket, независимый старт и видимость в одной тестовой локации. Сервер управляет движением 2D-маркеров. Игровые сцены и механики Mini-Sim подключаются отдельными адаптерами. Сетевой пункт игры пока сообщает о статусе разработки. [#236](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/236)

Команды для запуска стенда из корня репозитория.

```sh
npm ci --prefix tools/minisim-network
npm start --prefix tools/minisim-network
```

Открой [локальный стенд](http://127.0.0.1:8090) в двух вкладках. Переведи первого пилота в другую локацию. Второй остаётся на месте. Выбери ту же локацию во второй вкладке, чтобы увидеть обоих пилотов.

Следующий этап сетевых перелётов связывает игровые корабли с прибытием из Warp. Дальше в списке Tower, First Planet, Orbis, Ring, Hull Dive и остальные режимы. [Сетевой контракт](NETWORK_MULTIPLAYER_DESIGN.md)

---

## Mini-Sim 0.17.0 — старт сетевого направления (6 декабря 2026)

- При входе в Mini-Sim выбери **Одиночная игра**, чтобы перейти к подготовке экипажа. **Сетевая игра** показывает статус разработки.
- Dr Sol ведёт сетевую игру для двух пилотов на отдельных кораблях. Реестр комнат поддерживает совместный переход, раздельное путешествие и встречу в рамках одной сессии. На этом этапе сетевой транспорт был запланирован для следующего пакета. [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48)
- Прогресс выпуска и результаты проверок — в [PROJECT_STATE.md](PROJECT_STATE.md). Рабочий порядок линии 0.17 — в [WORK_COORDINATION.md](WORK_COORDINATION.md).

---

## Историческая версия Mini-Sim 0.16.97 (5 декабря 2026)

- This development version was recorded on `main` with Tower 0.2.94.
- Crew Core now resets the shared air-jump budget on landing; Ring reads its displayed HP from the shared Crew Core combat state instead of duplicate local HP fields.
- Ring's current player-mechanics work remains an interim prototype under #229. Player gameplay has not been accepted by a manual keyboard/gamepad/touch playtest.
- New owner proposals are recorded as IDEA-058…063 and HARD-009…013: larger explorable planets and controllable landing, climate/day-night/night horror, connected city/track roads and junction physics, dynamic world events, Identity Director adaptive horror SFX, cross-form Crew/ship weapons, and Phatoli Rainbow attention-triggered camouflage.
- Orbis weapon spells remain an open implementation task under [#226](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/226). No new spell implementation is claimed by this version note.
- **Verified on runtime SHA `9cf9654fc0d715b278fd7768d0838e73c05c60a8`:** Mini-Sim regression 594/594 PASS ([run 47558790749](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790749)); Tower source-contract 34/34 PASS ([47558790655](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790655)); UI Layer PASS ([47558790652](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790652)); package build/artifact PASS ([47558790669](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790669)). Standalone browser smoke and Tower → First Planet → same-seed ascent → return-state cycle PASS ([47558790702](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790702)); additional browser scenarios were still running at this note.
- No live WordPress deployment or live-site cache/version verification is claimed. Updating GitHub `main` does not itself install the plugin on walkingyog.com. Audio remains frozen; no sound/music assets or playback were changed.

---

### Historical baseline: 0.9.92 — 2026-10-16

- Integrated the Grok Warp/Room 2 line from `fix/warp-angle-and-room2-view` (previously 0.9.91) directly into `main`.
- Warp Tube keeps the course and obstacles aligned with the ring, keeps steering on one angle, and requires an explicit Continue after successful arrival.
- Restores planet radius 11 at `(-26, 9, -190)`; it stays outside Room 2 and is visible from Room 2 and Deep Space.
- Mobile Warp canvas pacing: 30 FPS and DPR capped at 1 on coarse/touch screens; desktop capped at 60 FPS. This is a load-reduction measure, not yet Android battery verification.
- Tower displayed JS version synced to existing PHP/cache version 0.2.57.
- Source release commit: [46dea0e](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/46dea0ed32cebac7636f8c2522ccb6fe4348ddda). Regression checks [38841425206](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/38841425206) passed; browser smoke [38841425219](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/38841425219) passed with video media disabled (video-enabled test skipped).
- This repository update does not deploy files to WordPress. Android Warp/battery, physical touch/gamepad and Tower jump/door behavior still need live-device testing.

### Historical baseline: 0.9.83

- PHP cache/plugin version: Mini-Sim 0.9.83; Tower 0.2.54. The bump commits are 4030d30 and e0a9e21.
- Relevant current implementations are tracked in [DECISIONS.md](DECISIONS.md): shared OST/Home reset, global mute indicator, and 48-second rolling Tube.
- Those commits and source tests do not establish that the same files are deployed or verified on the live WordPress page.

### 0.9.82 Runtime stability

- Warp OST starts with the map, plays once without resetting at Tube, continues through the asteroid maze and yields back to the regular OST only when exiting Warp.
- Tube is now a forward track with a visible floor, lane marks, fixed rails, overhead arches, approaching barrier gates and a foreground craft. Keyboard, touch, gamepad stick and D-pad steering are supported.
- Back/Backspace restarts only the current area without stopping music or clearing already loaded sources; H remains the full-home command.
- Starbase wall materials no longer randomise; four sorted texture variants are requested to reduce transfers and decoding.

### 0.9.81 Tube and input fixes

- Replaced sparse ellipse animation with a curved, paneled Tube tunnel, perspective ribs, moving obstacles and a foreground craft.
- Expanded Tube run from 6.2 to 24 seconds; Warp OST now runs exclusively while the Tube stage is active and is switched off before regular level OST resumes in the asteroid maze.
- Added V (keyboard) and Y (gamepad) to open WARP. L3 remains manual portal; Backspace/Back-Select returns from active Room 0 race/maze, otherwise it opens/closes settings.
- Existing SAGE state is not changed by this local test prototype.

### 0.9.81 ONI CSS Warp test point

- Sets the offline Warp test origin to ONI CSS in NEUNO at X -40, Y 30.
- Shows a lightweight 3x3 grid with only four selectable adjacent test cells; no galaxy-wide coordinates or fleet payloads are loaded.
- This tests the local WARP/Tube/asteroid-maze sequence only; it does not move a Star Atlas fleet or mutate SAGE state.

### 0.9.79 Warp soundtrack

- The Warp screen reads the optional soundtrack from `mini-sim/assets/warp.mp3`. WordPress exposes it through `warpMusicUrl`.
- Playback starts only when the user presses **START WARP**, loops for the tunnel run, and stops when the tunnel ends, is cancelled, or the pilot exits the asteroid expedition.
- No extra image assets are required; the starfield, tube rings, asteroid interior shell, wall tile, crystals, and return beacon are generated locally.

### 0.9.78 Warp / asteroid maze prototype

- Adds a **WARP** control after the existing 6DOF flight has started. Select a destination, complete a short original high-speed tunnel mini-game, then enter a generated multi-level asteroid maze.
- The maze is a seeded 7 × 3 × 7 3D cell graph with a guaranteed connected route, a few extra loops, three local core shards and a return beacon. The wall panel uses one generated 64 × 64 tile texture and an InstancedMesh; the feature reuses the existing bundled Three.js r128 renderer and does not create a second WebGL context.
- All Warp and asteroid interactions are **local arcade simulation only**. They do not initiate a real SAGE fleet movement, send a transaction, or change a wallet or in-game inventory.
- Current Galia/SAGE code reads profile records and fleet names, but does not yet expose the current sector and connected sector accounts to Mini-Sim. Until a live navigation adapter supplies them, the Warp screen explicitly displays a local coordinate preview rather than pretending the preview is live SAGE data.
- Optional integration contract: set `window.BCM_SAGE_NAVIGATION` before opening Warp, with `source`, `currentSector` (object with `id`, optional `name`, `coordinates: [x, y]`), and `connectedSectors` (array of similarly shaped connected sector objects). The module accepts `window.GALIA_SAGE_NAVIGATION` and `GALIA_PLAY_STATE.sageNavigation` as alternate providers.
- Controls in the tunnel: WASD / arrow keys, touch buttons, or pointer/touch drag. In the maze, use the existing 6DOF flight controls, collect three shards, then reach the gold return beacon. **RETURN TO DEEP SPACE** is an emergency local exit.
- This prototype lives on branch `feat/deep-space-warp-asteroid-maze`; it has not been merged to `main` or deployed to WordPress.

### 0.9.17 corridor vs exterior physics
- Room confinement is now 3D-footprint based, not Z-only.
- Inside Room 1/2 the corridor walls remain hard and prevent escape except through the intended openings.
- Outside those corridor footprints, including Deep Space aligned with the same Z ranges, the ship is not pulled/clamped back into the corridor.
- The physical starbase shell remains the only exterior solid boundary.
- Exterior `back*.png` visibility is no longer incorrectly tied to Room 1/2 Z bands.


### 0.9.16 final control / Deep Space collision pass
- Standard gamepad mapping is explicit: LT = button 6, RT = button 7; the requested swap is now **LT = DOWN**, **RT = UP**.
- Deep Space still has no rectangular navigation box.
- Starbase shell collision is now proximity-gated to the real base, so the shell cannot behave like a far-away invisible space wall.


### 0.9.14–0.9.15 movement cleanup
- Speed 1 forward/back thrust reduced from 15.5 to 11.5 and max speed from 32 to 24.
- Removed the obsolete `DEEP_SPACE_MIN_Z` constant.
- Deep Space keeps no artificial X/Y/Z map walls.
- Starbase collision now matches the visible `back*.png` planes at X ±16 and Y ±12 instead of stopping the ship 0.25 units early.


### 0.9.13 Deep Space map cleanup
- Removed the artificial Deep Space navigation box at X ±72, Y ±46, Z -160..46.
- BLACK HOLE and DEEP SPACE are now open volumes without hidden rectangular map walls.
- Physical collision with the actual starbase exterior shell remains active, so this does not restore global noclip.


## STOP — read this before another GPT rewrite

### 0.9.12 corrections
- Door is one stretched full-width textured leaf again; no split left/right door leaves.
- Corridor collision is tied to the actual ROOM 1 / ROOM 2 zone, so entering a corridor re-enables its rigid boundaries even after exterior flight.
- LT/RT vertical controls are explicitly swapped relative to the original mapping: LT uses the former RT action and RT uses the former LT action.
- `back*.png` panels are denser (4×4 across side/top surfaces and caps), use all available back textures on desktop, have no intentional gaps between texture cells, and retain only the main structural rings/corner rails.

### 0.9.10 gamepad + back* horizontal/vertical panel grid
- LT and RT are swapped in the vertical-flight control: LT is now the positive vertical input, RT the negative input.
- Exterior `back*.png` skins are split in two dimensions: longitudinal sections are subdivided across the wall/roof width as well, so the camouflage consists of many smaller panels rather than only long strips.
- The original strong structural rings and corner/longitudinal ribs remain; added cross-ribs only mark the new panel seams.
- Rear caps use a 3x3 texture grid too, while the BLACK HOLE-facing ends remain open.
- The existing per-panel asynchronous texture switching is preserved.


### 0.9.2 Deep Space / speed matrix
### 0.9.3 exterior flight / satellite
- The decorative deep-space object is now named **SATELLITE**; approaching within about 34 units reports **SATELLITE REACHED**.
- Room 1 and Room 2 remain bounded while the ship is inside their corridor, but the boundary no longer forcibly drags an exterior flight back into the room.
- The starbase can therefore be inspected from above, below, and both sides in open space.

- Version is explicitly **0.9.2** in PHP, HUD, and this README.
- Default flight mode is **Speed 1**: forward/back thrust is slightly reduced to make normal exploration slower.
- **Speed 2** preserves the previous 0.9.0 thrust/max-speed values for the future fast-flight switch.
- Deep Space has no enclosing visual shell. The player can fly above, below, beside, and around the external starbase and inspect it from open space.
- The exterior starbase is separate from the interior/backside texture layers. Nothing from that exterior structure is rendered in the BLACK HOLE transition volume.
- Collision limits remain the navigation boundary only; the starbase itself has no collision yet.
- Boundary impacts use a temporary red visual pulse that fades over about 1.5 seconds.

Live site: https://walkingyog.com/bcm4sa/
Repo: ShamanOrWhitch/BCM4StarAtlas / mini-sim
Engine: **bundled Three.js r128 only** (`assets/js/three.min.js`, 603445 bytes). Do not upgrade to r159. No jsDelivr, no unpkg.

### Why 0.4.1 looked “not applied”
- PHP was updated to 0.4.1 (`?ver=0.4.1`).
- **JS on the server stayed the old 48890-byte 0.4.0 file.**
- Always check file size / first comment / HUD title `SPACE LABYRINTH — 0.6.1`.
- After upload purge LiteSpeed **and** Autoptimize. Exclude `mini-sim.js` and `three.min.js` from Autoptimize JS.

### Asset URLs (the real 404 bug)
Files live in `wp-content/plugins/mini-sim/assets/`.
PHP **must** build:
`plugin_dir_url + 'assets/' + rawurlencode(filename)`
Wrong: `.../mini-sim/wall1.png` (404)
Right: `.../mini-sim/assets/wall1.png` (200)

Registry is `BCMMiniSimConfig.assets[]` with `{name, url, type}`.
JS must resolve by lowercase basename (`wall1.png`, `roof.png`, `door1.png`, `portal2.mp4`).
Do **not** hardcode plugin-root paths.

### Current media map
Walls: wall1–wall5.png
Ceilings: roof.png, roof1.png, roof3.png
Ceiling corner joints: roofa.png, roofa1.png, roofa2.png
Doors: door1.png is **first door**. Also door.png, door2–door5.png
Portals still: portal.png / portal2.png / portal3.png
Videos: portal1.mp4, portal2.mp4, portal3.mp4
Music: `starbase ost.mp3` (space in the name)
Menu bg: `perference bg.png` (filename typo is real, do not rename unless you change PHP+JS together)
Old root `mini-sim/door.png` is leftover. Prefer `assets/door1.png`.

### Rules the owner already confirmed
1. Music starts **only** on button «Играть». Never on page load / pointerdown / engine init.
2. Esc must **release pointer lock** and leave the browser usable. Do not freeze the rAF loop if a gamepad is connected. Wrap pad + physics in try/catch.
3. Gamepad: left stick move, right stick look (yoke). Start/Select = settings. Do not invert yaw unless the settings checkbox is on.
4. Phone tilt = look, not thrust. Calibrate **current pose as neutral**. Default pitch: device down = look up (aviation). Left/right not reversed.
5. Portal: play the **mp4 overlay**, then teleport ship to room 2 (`z ≈ -52`). If the portal quad covers ~69% of view, auto-start the cutscene.
6. Door: first door uses door1.png. Random open style (slide/wipe/iris). If player range > 5 for 4 seconds, close.
7. Between rooms is open space + starfield. White cube there is the future docking trainer target. Do not delete it.
8. Keep r128 APIs: MeshBasicMaterial + Texture from Image is safest. ClampToEdge, no mipmaps on NPOT art.

### What to replace on WordPress

For build 0.9.78, include the new lightweight Warp script as well as the existing runtime files. Do not re-upload 3–6 MB PNG/MP4 assets unless they are missing:
- `mini-sim/bcm-mini-sim.php`
- `mini-sim/assets/js/mini-sim.js`
- `mini-sim/assets/js/deep-space-warp.js` (new)
- `mini-sim/assets/css/mini-sim.css`

Shortcode: `[bcm_mini_sim]`

### Verify after deploy
Network tab:
- 200 `.../mini-sim/assets/js/mini-sim.js?ver=0.6.1` (about 24KB, not 48890)
- 200 `.../assets/wall1.png`, `roof.png`, `door1.png`, `portal2.mp4`
- HUD: `ENGINE READY · LOCAL r128 · 0.6.1`
- Click ИГРАТЬ → OST starts. Refresh page → OST silent until click.

### Do not
- Rewrite the whole engine to r159 / modules / React.
- Point textures at Star Atlas CDN from this plugin.
- Autostart music.
- Capture Esc for the menu only (Esc = unlock mouse first).
- Assume GitHub JS is what the site runs. The site copies files manually.

Crew/mission UI is a **separate** plugin `bcm4staratlas`. Do not merge them into one JS file.


### Portal travel 0.6.1
- Forward: Room 1 → Room 2 uses `portal2.mp4`.
- Return: Room 2 → Room 1 uses `portal1.mp4` from the back side of the portal.
- Return teleport lands at the original start position `(0, 0, 2)` facing the initial door.
- The back-side trigger has priority in Room 2 and cannot accidentally use the forward portal trigger.


### 0.6.5 scene/media additions
- Live wall: `wall.mp4` is used as a full wall panel with `wall1.png` as a first-frame fallback until the video is decoded.
- Cinema clips now use `i-dance-fin.mp4` and `Reshade-Rasta-Dance3.mp4` in place of the older clips.
- Exterior starbase: a lightweight skeleton surrounds the open-space departure path with segmented outer panels using `back*.png` textures.
- The exterior panels reuse a small set of loaded textures and periodically shuffle their assignments to create a camouflage effect.
- The six backside PNGs belong in `mini-sim/assets/`; the root copies are not used.

### 0.6.5
- The portal remains on the r128 implementation.
- Front portal face: `portal.png`; rear portal face: `portal2.png`.
- The first and return gates keep the existing door logic.
- Exterior structure is deliberately lightweight so it does not replace the free-flight space with a heavy model.


### 0.6.6 geometry rollback
- Restored the 0.6.5 scene/controls/doors/portal logic.
- Exterior `back*.png` skeleton now wraps only Room 1 and Room 2.
- The central black `voidBox` remains black and completely untextured.
- Exterior skeleton is offset outward from the inner room surfaces by roughly 1–1.6 scene units.
- No extended hull corridor is generated beyond Room 2.

### 0.6.9 live layout correction
- `capdoor.mp4` is a single full rear-wall video panel in Room 1. It is warmed quietly shortly after the player starts, while playback waits until it is actually visible.
- `wall.mp4` is used exactly once on the right wall of Room 2, on the panel closest to the portal exit.
- `door-wallbotright.mp4` is used exactly once as the smaller lower-right panel farther along the same Room 2 wall; existing `wall1.png` remains visible in the unfilled areas.
- Portal videos keep the higher fetch priority. Room 2 textures, exterior `back*.png`, and the two Room 2 live panels warm in the low-priority background queue during portal travel.
- The background queue no longer starts at spawn.
- The exterior truss remains only the two short Room 1 / Room 2 tubes and stays slightly outside the interior surfaces.

### 0.6.9 exterior-only visibility fix
- The uploaded Room 2 lower-right video is resolved as doorwallbotright.mp4; the old hyphenated spelling remains a fallback.
- Wall.mp4 remains the single near-exit Room 2 video and is mounted on the interior side of the right wall.
- Room 2 live videos are distance-driven inside the room, so they can play while the player is in the room instead of waiting for a precise camera angle.
- Exterior back*.png materials use outward-facing FrontSide normals, preventing the external skin from appearing inside the rooms.
- The two exterior skins are pulled farther away on X/Y and slightly past the tube ends on Z. The central black void remains untouched.


## 0.6.10 geometry/media correction
- Exterior `back*.png` panels are moved farther away on X/Y and beyond the room ends on Z; the left/right panel normals are corrected so the outside skin faces outward and cannot visually form an interior wall.
- The background image queue de-duplicates each `back*.png` URL, so one file is decoded once even though several exterior panels reuse it.
- `Wall.mp4` is restored to the Room 1 right wall, with `wall1.png` visible as the immediate fallback while the video decodes.
- `doorwallbotright.mp4` remains only on the Room 2 bottom-right panel; its filename is treated as the placement indicator.
- The existing Room 1 rear `capdoor.mp4` panel and portal/control logic are unchanged.


## 0.7.0 live-wall/exterior correction
- `Wall.mp4` now fills the entire Room 1 right-side opening at the Room 1 wall dimensions (12×8), with `wall1.png` remaining the immediate fallback.
- `doorwallbotright.mp4` remains the lower-right Room 2 clip, but is moved forward to approximately z=-56.8 so it sits much closer to the dark portal-transition area instead of being stranded in the middle of the wall.
- The exterior `back*.png` skeleton is pulled substantially farther away again on X/Y and beyond both room tube ends on Z. The interior room dimensions and collision corridor are unchanged.


## 0.7.1 wall/exterior visibility correction
- `Wall.mp4` uses the exact full-wall Room 1 geometry from the earlier working build: x=5.96, z=-10, 28×8, rotated -90° around Y.
- `doorwallbotright.mp4` is moved to z=-51.95. With its 5.9-unit Z span, its near edge is approximately flush with the Room 2 entrance at z=-49, directly against the dark intermediate/portal side.
- Exterior `back*.png` panels remain pulled far outside the rooms and use outward-facing `FrontSide` normals plus disabled depth testing. The latter prevents the black `voidBox` from hiding the exterior skin, while backface culling keeps the skin out of the interior view.


## 0.7.2 polish
- `doorwallbotright.mp4` is reduced by about 3.5% to 5.6935×2.94325 and nudged farther down/right so it sits tighter in the Room 2 lower-right corner.
- Exterior `back*.png` texture shuffling now occurs about three times as often (roughly every 3.3–6.3 seconds instead of 10–19 seconds).
- Exterior tube ends are pulled back out of the central dark inter-portal room, removing the visible gray ribs there while keeping the outer Room 1 / Room 2 shell.


## 0.7.3 controls / HUD cleanup
- Keyboard vertical down control is now **C** instead of Ctrl; Space remains vertical up.
- Gamepad mapping: **A = door**, **B = return home**, **X = lock/focus nearest screen**, **Y = portal**, **LB/RB = roll**, **LT/RT = vertical movement**, **Start/Select = menu**.
- When a gamepad is connected, the HUD control legend switches to the gamepad mapping; keyboard help returns after disconnect.
- The continuous HUD status no longer appends the stale `DOOR CLOSED/OPEN` state; it shows only room and speed.


## 0.7.4 mobile controls
- Mobile edge zones no longer intercept touches; visible movement buttons have priority for movement.
- Swipe/drag directly on the game canvas remains the mobile screen-look control.
- Device tilt is requested automatically when the game starts in landscape on a touch device and controls camera rotation. The `TILT` button recalibrates the current pose.
- Pressing `Играть` recenters the mini-sim vertically in the phone viewport.


## 0.7.5 mobile look sensitivity
- Mobile canvas drag sensitivity is reduced from 0.012/0.010 to 0.0025/0.0022 to prevent a small swipe from spinning the ship.
- Tilt calibration now averages sensor samples for about 0.8 seconds before establishing the neutral pose.
- Tilt dead zone is increased to 5°, response span to 38°, and the resulting look input is reduced to 34% of the previous range.
- Movement buttons and desktop/gamepad controls are unchanged.


## 0.7.6 mobile control correction
- Tilt is now a **direct slow look rate** rather than accumulated angular acceleration, eliminating the tendency to drift or spin away.
- Phone tilt now has filtered sensor data, a 7° dead zone, a 45° response span, and 18% gain. Default left/right tilt direction is corrected.
- Mobile screen-drag sensitivity is reduced again to 0.0011/0.0010.
- Pressing the mobile portal button near the portal (within 14 scene units) launches the portal transition without requiring 69% visual coverage.
- The mini-sim enters browser fullscreen on mobile when `Играть` is pressed and uses `100dvh`/fixed positioning as the fallback. Mobile control buttons are enlarged and kept inside the safe area.
- A central `◎` button performs nearest-screen focus/lock.


## 0.7.7 mobile tilt / UI polish
- Tilt uses a linear response after a 4° dead zone, with a 30° response span and 34% gain, so small physical tilts produce visible camera rotation without accumulated spin.
- Tilt permission is requested before fullscreen on mobile.
- Cosmic space videos preload on touch landscape devices; their displayed size is increased by 45% only on mobile to remain visible.
- Mobile side controls are moved inward from the browser edge and suppress long-press/context-menu handling.
- The central screen-focus control is functionally present but completely invisible, with a 64×64 touch target.
- `back*.png` shuffle now runs roughly twice as fast again, about every 0.8–1.6 seconds.


## 0.7.8 direction/video check
- Верх HUD подписан как **BCM 4 STAR ATLAS**, версия мини-приложения — **0.7.8**.
- На телефоне **↟/↡** обозначены как вертикаль вверх/вниз; **◀/▶** — поворот влево/вправо.
- Исправлено направление экранных кнопок **◀/▶**.
- В SETTINGS добавлена проверка всех зарегистрированных видео: 3 локальных интерьерных ролика, 4 `spaceVideoZones` и 3 portal-видео — 10 уникальных источников.
- Проверка использует `preload=metadata` и запускается после «Играть», а также вручную из SETTINGS.


## 0.7.9 tilt-axis correction
- Исправлены оси мобильного наклона для горизонтальной ориентации экрана: вертикальный наклон телефона управляет вертикальным обзором, горизонтальный — горизонтальным поворотом.
- Учтён угол ориентации экрана 90°/270°, чтобы оси не перекручивались крест-накрест.
- Возвращено абсолютное позиционирование мобильных кнопок; предыдущая подпись групп больше не сжимает и не смещает блоки управления.
- Функции экранных кнопок сохранены: ▲/▼ — вертикаль, ◀/▶ — поворот.


## 0.8.0 mobile video optimization / mission
- Правая панель мобильных кнопок переставлена: ↡ выше ↟, ▶ выше ◀.
- Фиксация экрана теперь ищет ближайшее активное видео среди внешних `spaceVideoZones`, интерьерных видео и Wall.mp4.
- В HUD добавлена миссия: проверить внешние экраны.
- На телефоне удалено одновременное `preload=auto` для всех удалённых внешних роликов. С повышенным приоритетом загружается только ближайший активный экран.
- Удалённые видео и интерьерные видео освобождают источник раньше после ухода на достаточное расстояние, чтобы не держать несколько декодеров одновременно.


## 0.8.1 focus / mobile network correction
- Автоматический полный тест всех видеозаписей после запуска убран: он создавал лишнюю сетевую нагрузку на телефоне. Полная проверка видео остаётся ручной через SETTINGS.
- Фиксация выбранного экрана больше не сбрасывается каждым обновлением `cinema.nearest`; она сохраняется до выхода выбранного видео из его собственной рабочей зоны.


## 0.8.2 mobile network guard
- Полностью удалён автоматический полный скан 10 видео после запуска. Проверка всех видео запускается только вручную из SETTINGS.


## 0.8.3 tilt / center-focus correction
- Вертикальное направление наклона телефона инвертировано относительно 0.8.2.
- Чувствительность наклона увеличена с 34% до 40%; dead zone и диапазон реакции оставлены прежними.
- Центральная невидимая кнопка на экране вызывает ту же `toggleCinemaFocus()`, что и клавиша `F`: фиксация ближайшего активного ролика и повторное нажатие для снятия.
- Подпись настройки `invertPitch` обновлена на «Инверсия вертикального наклона».


## 0.8.4 back-texture/video layering
- `back*.png` внешней оболочки оставлены без изменения геометрии и находятся в нижнем render layer (`renderOrder=1`).
- Интерьерные видео (`20`), `Wall.mp4` (`21`) и космические видеозоны (`22`) теперь рисуются поверх `back*`, чтобы внешние текстуры не просвечивали через видеопанели.
- Управление, наклон и мобильная раскладка в этой версии не менялись.


## 0.8.5 screen interaction / mobile visibility
- Короткий тап прямо по загруженному видеопанелю на телефоне включает фиксацию этого ролика; повторный тап по нему снимает фиксацию.
- В режиме фиксации кнопки ◀/▶ переходят в режим горизонтального облёта выбранного ролика, сохраняя взгляд на нём.
- Добавлена подсказка TAP VIDEO · FOCUS · ◀ ▶ и SCREEN LOCK · ... ORBIT.
- Космические видеопанели на телефоне увеличены до 1.80× базового размера.
- Кнопки mute и звёздочка на мобильном экране сдвинуты левее.
- Оси наклона и чувствительность из 0.8.3 не менялись.


## 0.8.6 tap vs swipe guard
- Тап по видеопанели определяется по общей длине движения менее 9 px, поэтому медленный свайп больше не должен случайно включать фиксацию.


## 0.8.7 mobile memory reduction test
- На touch-landscape телефонах локальные PNG уменьшаются до максимум **1024 px** по длинной стороне перед созданием Three.js texture.
- Внешняя `back*` оболочка на телефоне использует максимум **4** фоновые текстуры вместо всего набора.
- Pixel Ratio мобильного рендера ограничен **1.0**; desktop остаётся с прежним пределом 1.5.
- Исходные файлы не перекодируются и desktop quality не меняется.


## 0.8.8 mobile texture reduction test
- Максимальный размер локальной текстуры на touch-landscape телефонах снижен с **1024 px** до **640 px** по длинной стороне перед созданием Three.js texture.
- Остальные ограничения 0.8.7 не менялись: максимум 4 фоновые `back*` текстуры, mobile Pixel Ratio 1.0, desktop без изменений.


## 0.8.9 mobile texture orientation fix
- При использовании уменьшенных `ImageBitmap` текстуры на телефоне больше не переворачиваются по вертикали.
- Наклон и его настройки не изменялись.


## 0.9.0 mobile PNG orientation / portal focus safety
- Для уменьшенных `ImageBitmap` добавлен `imageOrientation: "flipY"`, чтобы PNG на телефоне сохраняли нормальную ориентацию.
- Автоматический переход через портал временно блокируется, пока активен `SCREEN FOCUS`; ручной `G`/кнопка портала не менялись.
- Первый космический экран в портальной зоне перенесён с `z=-38.5` на `z=-42.0`, а безопасная дистанция видео от портала увеличена с `12` до `16`.
- Наклон и его параметры не изменялись.

### 0.9.4 sealed exterior hull
- The visible `back*.png` exterior shell is now treated as the starbase hull envelope: outer X/Y = ±16 / ±12 for Room 1 and Room 2.
- Texture gaps between shell bands are filled with additional back-texture panels; end caps close the Room 1/Room 2 outer shells.
- Structural rails are aligned directly along the textured shell edges.
- Exterior collision is one-way: approaching the back-texture shell from open space cannot pass through it, while leaving an interior/existing hull volume outward remains possible.
- The BLACK HOLE gap stays open; it does not receive the Room 1/Room 2 outer shell.

### 0.9.5 panel visibility / corridor collision
- Exterior `back*.png` panels now use normal depth testing and stay hidden until the ship is actually in Deep Space, preventing them from appearing as a screen overlay at launch.
- BLACK HOLE has no textured end caps; the gap between Room 1 and Room 2 remains visually open.
- Room 1 / Room 2 / BLACK HOLE corridor bounds are restored as physical interior limits; exterior flight begins in Deep Space through the portal.
- Re-entry from Deep Space into the back-texture hull is blocked by the external shell envelope.
- Default Speed 1 is reduced to thrust 15.5 and max speed 32; Speed 2 remains the stored fast mode.

### 0.9.6 full exterior inspection layer
- The player switches from INSIDE to OUTSIDE after crossing the rear opening of Room 2 at z < -84.5.
- OUTSIDE is now a single large open flight volume around the complete Room 1 + BLACK HOLE + Room 2 structure.
- The player can fly around the front, rear, top, bottom and sides of the starbase and inspect the back*.png exterior from all directions.
- back*.png collision acts only as an exterior hull barrier against re-entry; BLACK HOLE has no back-texture shell.
- Returning home or using either portal resets the layer to INSIDE.

### 0.9.7 rigid back texture collision
- Exterior collision now uses the ship's movement segment, preventing tunneling through the back*.png hull at higher speed.
- Boundary checks handle exact contact with the shell and side/top/bottom edges.
- The collision envelope is slightly outside the texture plane so the ship cannot visibly clip into the shell.
- BLACK HOLE remains open and has no back-texture cap.

### 0.9.8 iOS / portal / hull polish
- iOS/iPadOS startup no longer requests motion permission or fullscreen automatically; the `TILT` button remains the explicit gesture for sensor permission. The mini-sim also waits for DOM ready before booting, avoiding early Safari/WordPress script timing failures.
- Local and transition videos explicitly set muted + playsinline/`webkit-playsinline` attributes for iOS video playback.
- The portal surface now fills the corridor wall at approximately 11.8×7.0 scene units.
- Door and return-door geometry are widened and resized to fit the 12-unit corridor more accurately.
- Exterior back textures are divided into smaller ~4.5-unit bands, with each panel changing independently on a staggered roughly 0.8–3.0 second timer.
- Only the true outer rear ends of Room 1 and Room 2 receive `back*.png` caps; BLACK HOLE-facing ends remain open.
- Room 1's rear cap surrounds/backs the exterior side of `capdoor.mp4` with the back-texture shell.

### 0.9.9 BLACK HOLE open volume / physical exterior hull
- Removed the finite black-hole `voidBox`; BLACK HOLE is now a true open 3D volume with no rectangular visual boundary.
- INSIDE, BLACK HOLE, and OUTSIDE are treated as separate spatial zones instead of switching the whole game into noclip.
- BLACK HOLE allows free X/Y flight; entering/leaving Room 1 and Room 2 is through the actual corridor openings.
- OUTSIDE keeps real movement limits plus rigid collision against the external back-texture hull; it is not global noclip.
- The Room 2 rear cap remains a one-way exit from INSIDE to OUTSIDE; re-entry through that back-texture cap is blocked.
- back*.png exterior textures are hidden while in BLACK HOLE and shown again only in DEEP SPACE.


## Local browser testing without uploading each edit

The Playwright smoke test overrides requests for `/wp-content/plugins/mini-sim/` with matching files from this checkout. The PHP page/config still comes from the selected WordPress URL, while plugin JS/CSS and local assets are served directly from disk. The runner itself never uploads files to WordPress.

1. Install only the small QA dependency set once: `cd tools/minisim-qa`, then `npm install` and `npx playwright install chromium`. You do not need to install the root React-app dependencies just to run this tester.
2. From the repository root, run source regression checks using `npm run test:minisim`.
3. Run the browser smoke test against a WordPress page rendering `[bcm_mini_sim]`: `npm run qa:minisim -- --url "https://your-wordpress-page/"`. A localhost WordPress URL works too. Add `--headed` to watch the run or `--full-media` to allow video assets; the default blocks video streams to save bandwidth.

Screenshots and browser diagnostics are saved under `.qa-artifacts/`.
