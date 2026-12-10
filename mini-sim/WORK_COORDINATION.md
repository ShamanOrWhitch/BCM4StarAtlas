# Рабочие правила линии 0.17 — 6 декабря 2026

## Приоритетное указание владельца от 10.12.2026 — применять, а не складировать

- Все агенты с доступом на запись могут самостоятельно публиковать готовые улучшения прямо в `main`. Не требуется разрешение другого инженера или ожидание окончания его несвязанной задачи. Не создавать ветки. Глобальное правило «один writer на весь репозиторий» и назначения остальных агентов только читателями отменены этим указанием.
- WORK LOCK — только обозначение конкретных пересекающихся файлов, рабочего состояния или контрактов. Перед публикацией сверить свежий HEAD и дифф; при изменении HEAD перенести свой небольшой пакет поверх актуального состояния без потери чужого кода. Не force-push и не перезаписывать чужую работу. Если пересечение реально, согласовать именно его, а тем временем работать в независимой области. Старый открытый Issue, отсутствие связного или незаконченный CI чужого направления не замораживают разработку.
- **Готовый результат включает его подключение в игру.** Модель/текстура/анимация → действующий загрузчик и сцена; найденный воспроизводимый баг → исправление и повторное прохождение. Не считать поставку на склад, отчёт или запись в журнале выполненной интеграцией. Для нового ассета запас допускается лишь по конкретной технической причине с ID следующей задачи. Готовые пакеты применять постепенно, без нового разрешения на каждое подключение. Переход из stock в consumer подтверждать фактической загрузкой, кадром, бюджетом и тестом. Не подменять число подключений числом регистраций.
- Начальная очередь — ASSET_CONSUMERS.json и AUDIT-LOSS: 956 без регистрации на RED, 878 stock/review после регистрации; это не 956 отдельных улучшений и не доказательство отсутствия всех потребителей. Перепроверять каждый комплект на свежем main, не повторять уже работающие подключения. Отчёт: что было, что изменилось в игре, SHA, действительные RED/GREEN, сборка, что ещё не подтверждено. Не объявлять склад выполненным.
- Сборка First Planet и проверки Package/regression на собственном SHA обязательны; при собственной поломке сборки немедленно исправить её. Тесты могут идти параллельно, их незавершённость не мешает независимому пакету. Указание владельца 10.12 02:15: Dr GPT повышает числовую версию каждого самостоятельного runtime-пакета синхронно в PHP и JS. Production-доставка отдельно, не считать номер main фактом выкладки. Не утверждать, что исходник уже на сайте. Облегчать ассеты (текстуры ≤1024 px, лучше меньше), не вводить HD. AUDIO FREEZE, защищённые зоны, отключённый live-QA и конкретные ограничения владельца сохраняются.


- **Dr Sol** ведёт сетевую игру BCM Mini-Sim, её производительность и интеграцию локаций. Первый транспортный стенд входит в пакет `0.17.1`. [#236](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/236) · [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48)
- Работаем прямо в `main`. Номер версии каждого runtime-пакета повышает его исполнитель по указанию владельца 10.12 02:15. Каждый writer сверяет актуальный SHA и только реально пересекающиеся WORK LOCK перед записью.
- Каждый пилот начинает при входе, ведёт свой корабль и продолжает свой маршрут в своём темпе. Пилоты встречаются после подтверждённого прибытия в одну локацию. Переход одного пилота оставляет второго на месте.
- После стенда подключаем игровые адаптеры. Первый — полёт и прибытие из Warp. Затем Tower, поверхности планет и механики Orbis, Ring, Hull Dive и остальные режимы. Одиночная игра и локальный режим двух игроков работают офлайн. [Сетевой контракт](NETWORK_MULTIPLAYER_DESIGN.md)
- Сохраняются AUDIO FREEZE, защищённые зоны и отключённый live QA WordPress. В журнале проверок указываем среду, версию и фактическое поведение.

---

## Completed WORK LOCK #227 — Ring HARD-004 phase catalog (4 December 2026)

- Scope was limited to `ring-boss-moves.js`, its focused test and the Ring boss script cache marker. No edits to `ring-platformer.js`, `crew-core.js`, `deep-space-warp.js`, Hull Dive, Tower or Orbis.
- Runtime commit [`c33043c`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/c33043c7a007e595dbf182bc86b6a699d8aa80ae); cache commit [`7a82bd5`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/7a82bd58e94c0a9b209f13f07173e2fba4600e3b); final test commit [`00792fe`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/00792fe0eb4cc06500c7562df66b74e01424efb4).
- **TESTED-CODE:** Mini-Sim regression 561/561 PASS [run #47344178370](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47344178370); Tower source-contract PASS [run #47344178169](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47344178169); package/First Planet bundle/single-level artifact PASS [run #47343623792](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47343623792).
- Standalone Chromium run [#47343623645](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47343623645) passed its initial smoke and Tower → First Planet → same-seed return cycle; other long scenarios were still running at time of this note. It is not a Ring device-playtest.
- #140 (Crew Core), #43 (Hull Dive/Ring), #226 (Orbis) were not modified. HARD-004 remains DESIGN; phase-transition graph and combat design are not complete.

---

## Дополнение — 24 ноября 2026: Tower gamepad dead-zone hotfix

- WORK LOCK [#170](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/170), Decision D-105.
- В Tower один порог `0.22` теперь используется аналоговой кривой и цифровыми направлениями. Это устраняет резкий полный ход при слабом наклоне 0.16–0.22.
- Tower asset/cache version: `0.2.91`; Mini-Sim остаётся `0.16.28`.
- Изменения ограничены Tower, его PHP cache marker и focused test. Warp (#142), Ring/Crew Core (#140), Race (#143), local Fleet (#144) и AUDIO FREEZE остаются отдельными областями.
- Итоговый CI/physical gamepad/live WordPress ещё не подтверждены.

---

# Дополнение владельца — 20 ноября 2026: единый выбор гонки и движение кораблей

## Shoal Race — общий выбор режима для всех планет

- WORK LOCK [#143](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/143): сейчас `raceModeFor(planet, level)` автоматически назначает laps для Twinsun, slalom для Fable и elimination для Opus; игрок не выбирает режим.
- Требование владельца: один и тот же простой selector и одна функция выбора для всех гонок на всех поддерживаемых планетах. Три существующих режима (laps / slalom / elimination) доступны везде.
- Планета остаётся источником ландшафта, поверхности дороги, декораций и локальных численных настроек; выбранный режим отдельно задаёт правила заезда. Первоначальный режим по планете сохраняется как default, но не ограничивает выбор игрока.
- Сохранение сложности — отдельно по паре planet + mode. Не менять race AI, геометрию и физику ради интерфейса.

## Space / Fleet — первые движения неигровых кораблей

- WORK LOCK [#144](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/144), уточнение IDEA-018: начать с 2–3 уже имеющихся non-player кораблей, а не оживлять весь флот сразу.
- Первый прототип: formation/escort (держать относительное смещение от ведущего) и waypoint patrol (плавно проходить 2–4 точки). Для видимости добавить мягкий разворот/крен и небольшое вертикальное движение; обновление по dt и повторяемый seed.
- Это локальная симуляция. Не выдавать её за положение/перелёт реального SAGE-флота, не добавлять wallet writes или on-chain commands.
- Соперники Shoal Race уже имеют AI-управление и перемещение по трассе; их движение не дублировать. Это требование относится к неигровым кораблям Space/Fleet.
- Интеграцию в `assets/js/mini-sim.js` начинать только после освобождения этого файла из WORK LOCK #142. Не писать в `deep-space-warp.js`, пока действует #140. Не менять физику игрока и гоночный AI.

---

# Дополнение владельца — 20 ноября 2026: Deep Space, планеты и Ring

Это дополнение новее исторических правил ниже. Зафиксировано по последней проверке владельца.

## Deep Space / геймпад и Warp

- WORK LOCK [#142](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/142): навигация карты Warp должна быть пространственной, а не просто линейным перелистыванием DOM-кнопок. D-pad и левый стик перемещают заметный фокус по ближайшим доступным соседним секторам; A подтверждает выбор; физическая Back/Select возвращает из меню в текущий полёт.
- Действия B и Back/Select меняются местами. В текущем коде B вызывает returnToStart, Back/Select — resetCurrentRoom; после изменения Back/Select возвращает, B получает прежнее действие Back/Select. Подсказки геймпада должны это отражать.
- WORK LOCK #142 ограничен mini-sim.js и тестами. Не писать в deep-space-warp.js, пока активен #140; если потребуется менять разметку карты, согласовать последовательность после #140.

## Планетные сектора — отдельная среда, а не только фон

- Владелец повторно сообщил, что Opus в Deep Space выглядит как ONI CSS. Наличие отдельного planetLook(opus), ролика посадки или картинки Tower не доказывает самостоятельность сектора в Deep Space.
- Приёмка будущей реализации должна проверять узнаваемую среду каждой локации: геометрию/ориентиры/окружение и переход на нужную планету. Простая замена одного изображения заднего фона не считается отдельной реализацией сектора.

## Ring / Crew Core

- WORK LOCK [#140](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/140) дополнен требованием владельца: Crew Core владеет общей раскладкой/нормализацией ввода, состояниями locomotion и анимацией Crew (idle/walk/run/jump/fall/land/hang/climb), направлением, фазой шага и позой. Уровень передаёт состояние движения и dt; геометрия, коллизии, гравитация и численные параметры прыжка остаются у уровня. Tower — эталонный потребитель; Ring подключает тот же контракт без копии кода анимации.
- Прыжок Ring по оценке владельца слишком высокий и заторможенный. Нужна отдельная настройка физики Ring: более низкая дуга и более отзывчивый набор/возврат. Физику Tower не менять ради Ring.
- Визуальные изменения и новые текстуры замечены владельцем, но они не заменяют проверку ходьбы, анимации и игрового отклика.

## Правило приёмки Race / Tower

- Когда меняется только изображение заднего фона, достаточно focused visual QA: правильный фон на каждой целевой планете, загрузка без ошибок и корректный переход туда/обратно. Полный забег Tower или гонки только ради подтверждения одной картинки не требуется.
- Полная игровая проверка обязательна, когда меняются правила гонки, физика, столкновения, управление, модели или переходы. Для Race проверять отдельные режимы планет, если задача касается их механики, а не ограничиваться фоном.

---
# Актуальное дополнение владельца — 15 ноября 2026

Это дополнение имеет приоритет над историческими записями ниже, когда они противоречат более поздним прямым указаниям владельца.

## Текущий пакет Ring Maze — 16 ноября 2026

Рабочий scope команды для следующей интеграции собран в [`RING_MAZE_WORK_LOCK_PACKET.md`](RING_MAZE_WORK_LOCK_PACKET.md). Это copy-ready **DRAFT**, а не созданный GitHub Issue и не разрешение править игровой код. Он фиксирует неизменную фазу 1-свинью, дальнейшие фазы 2–7, модели/риги, Hydrogen, Balloon-полёт, хват за уступы, тесты, структуру ZIP и границы команды. Перед первой правкой кода владелец должен открыть WORK LOCK Issue и сообщить номер; затем один writer работает только в его scope. Старые записи ниже остаются историей и не расширяют этот новый scope.

## Направления работ (секторы) — карта от 16 ноября 2026

Владелец 16.11.2026: «оптимизируй производство по секторам внутри описанной системы для облегчения задач по репозиторию». Одна задача — одно направление; у направления свои файлы, свой тест и свой стенд. Writer берёт WORK LOCK на направление, а не на «всё».

| Направление | Файлы | Тест (в CI) | Стенд глазами | Открыто |
|---|---|---|---|---|
| **Космос** (Space Labyrinth, полёт, мышь, флот) | `assets/js/mini-sim.js` | `minisim-local-qa`, `galia-fleet-and-tower-crew` | `npm run qa:minisim:transitions:standalone` | IDEA-018 флот с интеллектом |
| **Warp и карта** | `deep-space-warp.js`, `warp-sector-*.js`, `sage-map*.js` | `warp-sector-core`, `sage-map-galia`, `asteroid-field-open-space` | тот же браузерный QA | IDEA-011, IDEA-012, IDEA-017 |
| **Экипаж** (вырезка NFT, шаг, имена) | `crew-core.js`, `crew-rig.js`, `bcm-mini-sim.php` (скан) | `crew-core-*`, `wallet-crew-names` | `tools/crew-lab/shoot.mjs` | IDEA-016 анимации режимов |
| **Tower** | `tower/assets/js/tower.js`, `tower/bcm-tower.php`, `planet-landing.js` | Tower top cap, `tower-planet-landing-clip` | браузерный QA переходов | IDEA-005 сцена посадки, IDEA-015 |
| **First Planet** (остров, планеты, корабли, гонка) | `first-planet/src/**`, `assets/mesh/ships/catalog.json` | `first-planet-*`, `ship-nose`, `ship-hull-states` | `tools/planet-lab/shoot.mjs`, `ships.mjs` | IDEA-002, IDEA-006 крабы, IDEA-019 трасса |
| **Galia** (Render) | `src/**` | `wallet-crew-names`, `tsc` | `npm run dev` | #120 Render не выкладывает; BUG-010 |
| **Galia Desk** (WordPress, защищённая зона) | `wordpress/galia-desk/**` | — | только пакетом для владельца | #125, BUG-008 |
| **Комплектация** (GLB, текстуры, видео) | `assets/mesh/**`, `assets/*.mp4` | проверки каталога | Planet Lab | Др Арена; ролики посадки Ioki и пустыни |

- **Баг с сайта** → запись в `JOURNAL_BUGS.md` с направлением → красный тест в файле этого направления → правка → стенд направления → один выпуск на пачку.
- **Тесты острова по клавишам:** `scripts/lib/first-planet-sim.mjs` (симуляция в node). Новый корабль: поле `nose` в каталоге, если у GLB нет именованных деталей носа и кормы.
- **Защищённые зоны и AUDIO FREEZE** — без изменений; Desk правится только с разрешения владельца.

## Правила линии 0.15 (15 ноября 2026, WORK LOCK #118)

Линия `0.15` открыта выпуском Mini-Sim `0.15.0` / Tower `0.2.83`. Всё ниже из линии `0.14` действует, если здесь не сказано иначе.

- **Экипаж собирает ядро.** `crew-core.js` (с `crew-rig.js`) вырезает фон NFT, решает отражение по расе, шаг и ноги (D-055, D-056, D-057). Уровни (Tower, Ring, Hull Dive, будущие) передают только позицию, направление на экране и `dt` и показывают то, что вернуло ядро. Своих копий вырезки, таблиц движения или правил отражения в уровнях не заводить.
- **Шаг от `dt`, не от часов.** Позу экипажа не считать от `performance.now()`. Одна поза на игрока за кадр.
- **Приёмка вида экипажа — глазами.** Любая правка, меняющая вид экипажа, сопровождается кадрами Crew Lab (`tools/crew-lab`, реальные NFT всех рас) до и после. Числа тестов вид не доказывают.
- **Версия — после зелёного.** Патч `0.15.x` поднимается коммитом, в котором тесты уже прошли; откат «к 0.15.x» означает рабочую сборку.
- **Writer'ы.** Claude Code пишет в `main` наравне с прежними исполнителями (роль из директивы 15.11). Один writer на одни файлы одновременно, WORK LOCK до правки.
- **Dr Fable ↔ репозиторий.** Задания Fable оформляются WORK LOCK Issue (`/packet`), код из чата SYNTX попадает в репозиторий только целиком прочитанным и проверенным (`/fable`), отчёт Fable — с доказательствами (`/accept`). Отправка сообщений в SYNTX и генерация там — только с согласия владельца.
- **Без изменений:** AUDIO FREEZE, только `main`, защищённые зоны, live-QA выключен, BUG-004 ждёт выбора рамки D-054.

- **Единая память команды:** `mini-sim/DR_FABLE_PLAYBOOK.md` задаёт рабочий цикл Lead Orchestrator → специалисты → Repo Operator → CI → приёмка. Все агенты используют одну и ту же память проекта.
- **Claude Code (Opus) — главный инженер-механик, read + write в `main`** (указание владельца 15.11.2026, WORK LOCK [#115](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/115)). Shell и GitHub write подтверждены на машине владельца. Роли DR GPT, Dr Fable, Grok и других помощников **не отменяются и не сужаются**: Claude Code не переписывает их коммиты без нового свидетельства и не пишет поверх активного чужого WORK LOCK на те же файлы, а согласует в Issue. Вход для Claude Code — корневой `CLAUDE.md`; инструменты — `.claude/` (сверка при старте, `/reconcile`, `/bug`, `/idea`, `/kit`, `/ci`).

- **Git:** только `main`. Отдельные ветки и новые PR не создавать. Старые рабочие ветки не источник правды: игра правится в `main`. Каталоги `backup/` — архив, не место работы.
- **Три журнала, не один список задач:** `JOURNAL_IDEAS.md` (хотелки), `JOURNAL_BUGS.md` (только поломка с воспроизведением), `JOURNAL_KIT.md` (что есть / что проверить / чего нет у мини-игры). Идея, баг и нехватка ресурса не смешиваются. Запись привязана к мини-игре, версии и категории из списка в комплектации. Категория `зависимости` — про поломку стыка, когда одна мини-игра не загружена. При подъёме версии строки «проверить» у затронутых игр перечитываются или помечаются `stale`.
- **Исполнение кода:** техническую правку поведения игры пишет подключающий инженер (DR GPT). Его коммиты не переписывать из журнала. Журнал пополняется по подтверждённому полёту и чтению кода. Grok к игре подключается редко.
- **Интеграционный тест — по умолчанию.** Изолированный тест менеджера допускается, только если рядом есть интеграционный на тот же путь, либо в описании прямо сказано, что гейт им не покрывается. Красный обязан падать по состоянию, не по отсутствию функции. Отчёт — текст ассерты до и после, не «тест проходит». Подробности в `AGENTS.md`. Гейт поля (BUG-004, D-054) не менять, пока не выбрана одна рамка Asteroid.
- **Проверка не замораживает правки.** Пока идёт тест или сборка, writer сам решает: остановить прогон, писать следующий коммит или публиковать пакет. Нельзя назвать прогон зелёным без результата. Нельзя держать `main` только потому, что предыдущий прогон ещё идёт.
- **Версия `0.n.0`:** вторая цифра — линия правил. Текущая линия — `0.15` (с 15.11.2026, WORK LOCK #118). Когда вторая цифра меняется, в том же обновлении `main` переписываются рабочие правила под новую линию. Прямое указание владельца выполняется сразу и на патче `0.n.x`; само по себе патч линию правил не отменяет.
- **Leadership:** Dr Fable — Lead Orchestrator / технический руководитель: архитектура, декомпозиция, приоритеты, раздача work packets и приёмка результатов. Он координирует всю команду, а не является обычным исполнителем.
- **Repository execution:** DR GPT — текущий Repo Operator и единственный writer в `main`, потому что его GitHub write доступ подтверждён, а Shell Dr Fable ранее блокировался. Fable руководит; DR GPT записывает одобренные work packets через GitHub API и возвращает CI evidence. Если у Fable будут подтверждены Shell + GitHub write и владелец явно передаст ему запись, назначение writer меняется; два writers одновременно запрещены.
- **Concurrency:** один writer одновременно; остальные агенты — read-only reviewer/tester. До записи сверить текущий HEAD, Issues/PR и пересечения файлов.
- **AUDIO FREEZE:** никакой новой работы со звуком, музыкой, OST, эффектами, голосами или аудиосистемой. Существующие файлы/код не удалять; аудио-части старых задач исключать из scope.
- **Protected scope:** не менять wordpress/galia-desk, scanner/pricing, firewall/security, production WordPress, wallet writes и SAGE transactions без отдельного прямого разрешения.
- **Live QA:** automatic live WordPress test для walkingyog.com/bcm4sa отключён владельцем. Не восстанавливать, не обходить защиту и не повторять 403 URL. Source/regression и standalone local browser QA сохранить.
- **Baseline при сверке:** линия правил `0.15`; Mini-Sim `0.15.0`; Tower `0.2.83`. Записи про 0.14.x ниже — история той волны, не потолок версии. Перед записью всегда сверять актуальный `main` HEAD.
- **Render:** корневой render.yaml использует main и autoDeployTrigger: commit; commit в main может запустить деплой, в том числе документационный.

## Completed — WORK LOCK #114: Mini-Sim 0.14.6 volumetric Warp asteroid field (15 November 2026)

- Runtime implementation [bfe7486](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/bfe7486b9b2e02beaf700a70c3956e2e37922b86); broadphase offset-rock fix [7d2bdfc](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/7d2bdfc79c2ad86c39a2f3fbe57b535faa432e15); standalone First Planet path fix [3f9eecb](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/3f9eecb0660705cbbba028997e14e673a3e0849e); GLB scene QA [7431360](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/74313602ee3368857f800187c5276541d60fbe3a); shell module dependency fix [73c540c](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/73c540c161b9ec1a1c8a7dd0d9c251f9eb9bff9c).
- Mini-Sim 0.14.6; Tower 0.2.80. 0.14.5 odometer, signed absolute sector index, fixed 8 slots, modulo and 5% hysteresis unchanged. Window is 3 trailing/current/4 leading. Eight deterministic volumetric cluster instances per sector, with per-rock collision proxies.
- **PASS:** Mini-Sim regression 139/139 [#43709102788]; Tower source-contract 34/34 [#43709102843]; standalone Chromium source assertions 62/62, real GLB/InstancedMesh scene probe and Tower → First Planet → same-seed ascent → return cycle [#43709102790]. The browser smoke confirms six templates loaded, all eight slots READY, eight InstancedMesh nodes, eight instances per slot, and at least seven collision spheres per slot. No plugin HTTP errors, serious browser errors or failed requests.
- **PACKAGE PASS:** run [#43708447649](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43708447649), artifact [#14159361983](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43708447649/artifacts/14159361983), SHA-256 `ce7c8f53760f852ff798a834adcf5dd3ae718511b90a3019be91040c53057b3d`.
- No Canvas Warp `tubeTravel`/course changes, no Three.js update, no Tower gameplay/audio or protected-scope edits. Browser verifies scene construction, not manual player-ship collision feel; leave #114 open for owner flight feedback. No live WordPress deploy is claimed.

---

## Completed — WORK LOCK #113: Mini-Sim 0.14.5 CPU Warp sector ring (15 November 2026)

- Runtime commit [a179209](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/a179209e89466e73d6170f62b1a0f2f089fd2530); follow-up version-test correction [5531d75](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/5531d75995ac618038ba87bf1ac26607036cb22e).
- Added a THREE-independent CPU odometer/planner and an r128 scene manager. Eight fixed slots, two trailing/five leading, signed sector numbers, deterministic layouts, 5% cache-anchor hysteresis. Sampling uses the real post-physics ship position and ONICSS station origin. CPU handles all sector math and instance matrices; GPU only renders.
- Six existing asteroid cluster GLBs are loaded once and shared across slots. Evicting a slot disposes only its owned InstancedMesh buffers; shared template geometry/material/texture resources remain alive.
- Mini-Sim version 0.14.5; Tower remains 0.2.80. No edits to Tube timing, controls, audio, Tower gameplay, wallet/SAGE, Galia Desk, firewall or production WordPress.
- **PASS:** Mini-Sim regression 132/132 [#43706031614](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43706031614); Tower source-contract 34/34 [#43706031601](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43706031601); UI Layer [#43705950468](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950468); Tower top-cap [#43705950444](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950444); package/First Planet build [#43705950523](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950523), artifact #14158154252.
- **Browser limitation:** standalone Chromium [#43705950483](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950483) marked FAIL from one HTTP 500 console resource error despite 24/24 functional assertions returning true and no page errors/failed requests. It did not exercise the new sector manager in a 3D Deep Space flight. No live WP/manual play test is claimed.

---

## Completed — WORK LOCK #112: Mini-Sim 0.14.0 first gameplay corrections (14 November 2026)

- **Baseline:** Mini-Sim 0.12.13 (played by owner); starting main SHA `7cb00b4870a18f805883cc00569e8598d8bb90b4`. Tower stays at `0.2.79`.
- **Warp feel:** 12× speed ramp now uses exponent 0.60 (more speed in the opening phase), corridor roll restored from 45% to 72%, axial sway widened from 0.126 to 0.20, and hazard count increased from 22 to 24 without narrowing the safe gate.
- **Class II:** reverse sign now applies to visible corridor travel, roll and surface shimmer, not just the colour pulse. Course/collision timing is unchanged and still advances forward.
- **Arrival:** successful Warp automatically enters the selected destination after a 700 ms arrival beat. Removed the Continue control. Retry remains on failure; Cancel remains available.
- **Flight overview:** existing ship systems panels now start collapsed behind a small gear toggle. Existing panel controls and callbacks are retained.
- **Version:** PHP plugin header/constant, visible PHP title, RU/EN runtime titles and runtime fallback advanced to `0.14.0`. Tower not bumped because Tower code was not changed.
- **AUDIO FREEZE:** no audio source, asset or playback code was edited. Galia Desk, scanner/pricing, firewall/security, wallet writes, SAGE transactions and production WordPress were not touched. Live QA was not run.
- **Next:** integrate the already-uploaded asteroid GLB packs into a bounded, seeded sector field; develop Ring 2.5D section prototype; then landing cutscene and First Planet desert/crab/crystal loop. User does not need to re-upload asteroid GLBs already in this repo. Blender GUI is not installed in this environment; scriptable Three.js integration and Blender Python scripts remain possible.
- **Final 0.14.0 verification (14 Nov 2026):** Mini-Sim source/regression PASS [run #43582745712](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745712); Tower top-cap source-contract PASS [#43582745636](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745636); standalone Chromium smoke plus Tower → First Planet → same-seed ascent → return-state cycle PASS [#43582745647](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745647). Browser report/screenshots artifact: [#14109426036](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745647/artifacts/14109426036). PHP/First Planet package build PASS [#43582543868](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582543868); UI Layer Regression PASS [#43582173529](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582173529). Package and UI tests ran on the same 0.14.0 runtime source tree; later commits only adjusted test expectations, test slogan, and documentation. All checks are repository/local only; production WordPress/live URL was not accessed and deployment status is not claimed.


---

- **Verification after follow-up assertion updates (14 Nov 2026):** Mini-Sim regression PASS, 118 tests / 0 failures, [run #43582405254](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582405254); Tower top-cap source-contract PASS, [run #43582405244](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582405244). UI Layer Regression PASS [#43582173529](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582173529); First Planet/package build PASS [#43582173546](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582173546) on runtime source commit `784be9d`. Standalone browser QA is triggered again by this documentation sync; no production/live-page QA has run.

## Completed — WORK LOCK #111: BCM4SA DOS attract mode + read-only product copy (14 November 2026)

- **Issue:** [#111](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/111). Main implementation commit [a592211](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/a59221169eea1a4a02d5114813fb049905adc73f); browser assertion case correction [827b794](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/827b7940f5c6b9b78a75bfbcb93849ddacc364b7); standalone push-filter correction [3a32edf](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/3a32edf26bb33d0c301d5f3301008d1d0a58cc1e).
- **UI:** DOS/arcade attract marquee reads `INSPIRED BY STAR ATLAS // POWERED FOR ALL CREATURES // BCM4SA`; Crew preflight has a read-only product explanation, explicit no-signature / no-transaction status, and restrained card/slot entrance animation. CSS supports reduced-motion preferences.
- **Product boundary:** manual public-address scan or optional Phantom public-key retrieval; no signing or transaction is needed. Current scanner reads Crew and recognized NFT inventory. Market-price valuation and automatic guild-join/member-event monitoring are future read-only modules, not live features. “Cartridge” is a product metaphor, not a separately issued NFT. BCM4SA is an independent Star Atlas-inspired community project, not an official client.
- **CI PASS on final HEAD `3a32edf`:** Mini-Sim regression [#43540219879](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219879), Tower top cap [#43540219904](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219904), and standalone Chromium [#43540219884](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219884). The same standalone run passed ticker visibility/animation, Crew copy/entrance animation, existing local smoke and the local Tower → First Planet → same-seed ascent → reload/restore cycle. Browser screenshots + reports: artifact [#14092040539](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219884/artifacts/14092040539). UI Layer [#43539971584](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43539971584) and package / First Planet bundle [#43539971511](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43539971511) passed on the UI implementation commit `a592211`; subsequent commits changed only test matching and workflow paths.
- **Exclusions:** no audio source/assets, Crew scanning, RPC/DAS, market/pricing, guild tracking, gameplay physics, Tower/First Planet logic, wallet-write paths, Galia Desk, firewall or production WordPress were changed. New transition QA recorded zero audio requests/play attempts and zero external responses; portrait CDN requests were blocked in the local fixture.
- **Verification boundary:** all browser results use localhost repository fixtures. No live WordPress deployment, production-page rendering, market quote feed, guild event feed, or physical-device playtest is claimed. A main commit may trigger the configured Render auto-deploy; deployment status was not inspected.

---

## Merged — WORK LOCK #107: ship parked/flight forms (11 November 2026)

- **Merged:** [PR #108](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/108), main commit [`c4754e019dc4a45a00aa26a4b0c3675c11d77931`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/c4754e019dc4a45a00aa26a4b0c3675c11d77931). Mini-Sim `0.12.10`.
- Shared `mini-sim/assets/mesh/ships/catalog.json` covers 37 families / 240 existing GLB files. Mini-Sim first-person selection and deep-space display use flight/parked variants. First Planet uses the same catalog for 26 island craft plus 11 orbital-showcase families; boarded hulls switch to a flight GLB while moving. Old ship IDs map to the new catalog IDs.
- **Checks PASS:** Mini-Sim regression including the new ship path/state test [#43036179836](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036179836); UI Layer, Tower top cap, Warp and Hull Dive RU/EN checks on PR head `13f0d764`; First Planet WordPress bundle build/package verification [#43036179805](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036179805). Test artifact: `bcm-mini-sim-0.12.10-test` (ID `13862878299`).
- Browser smoke checks were still running after merge: [standalone Chromium](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036180023) and [GitHub browser QA](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036180029). Live WordPress/device playtest is separate and not claimed.
- Keep Packlite, Mamba, Mamba EX and Pearce F4 controllers/panels intact. Rainbow camouflage remains unchanged until separately specified. No 2D work.
- **Overlap boundary:** PR [#105](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/105) / issue [#104](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/104) handles desert/coastal scenery. Keep ship code separate from scenery RNG, decoration, route and race physics. No Galia Desk, scanner/pricing, firewall, wallet write or SAGE transaction changes.

---

## Active — WORK LOCK #107: connect ship parked/flight states (11 November 2026)

- **Issue:** [#107](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/107). **Branch:** `feat/minisim-ship-hull-states`. **Base:** main `a7d6d6918c06818a1e8a968fb940d19ed0333042`.
- **Implementation:** shared catalog `mini-sim/assets/mesh/ships/catalog.json` covers all 37 families / 240 GLBs. Mini-Sim first-person selection and deep-space display use flight/parked variants. First Planet uses the same catalog for 26 island craft plus 11 orbital-showcase families; boarded hulls switch to a flight GLB while moving when a pair exists.
- Keep the four medium demo controllers/panels intact. Do not modify Rainbow camouflage until the user provides separate direction. No 2D work.
- **CI:** focused catalog/path test has been added to `.github/workflows/minisim-regression.yml`; PR regression + First Planet WordPress bundle/package verification are pending. Browser/live WordPress/device checks remain separate.
- **Overlap boundary:** PR [#105](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/105) / issue [#104](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/104) handles desert/coastal scenery. Keep ship patches out of scenery RNG, placement-decoration, route and physics hunks. No Galia Desk, scanner/pricing, firewall, wallet write or SAGE transaction changes.

---

## Completed — WORK LOCK #101: Mini-Sim single-level artifact packaging (6 November 2026)

- **Merged:** [PR #102](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/102), main commit [`f6903fcb7b67663b8bece272baafd78a230ebb74`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/f6903fcb7b67663b8bece272baafd78a230ebb74). Mini-Sim remains `0.12.2`; Tower remains `0.2.71`.
- The package workflow no longer creates a plugin ZIP before uploading. It uploads the `mini-sim/` directory directly with `actions/upload-artifact`; GitHub creates the single downloadable ZIP and preserves `mini-sim/` as the top-level plugin folder.
- The workflow verifies the First Planet WordPress bundle (`wp-dist/first-planet.js` + `.css`) and rejects any `.zip` inside `mini-sim/`. No intermediate archive extraction or user-machine `%TEMP%` / `C:\\Temp` staging is used.
- **PR checks:** Mini-Sim regression, standalone Chromium browser smoke, Tower top cap, Hull Dive RU/EN copy, and package workflow all PASS on PR head `528152ca3887c3f9884e1f497736d4db0874a68e`.
- **Main verification:** [package run #42226266489](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266489) PASS; artifact [`bcm-mini-sim-0.12.2-test`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266489/artifacts/13505538107), 336,967,592 bytes. Main Mini-Sim regression [#42226266351](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266351) and Tower top cap [#42226266396](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266396) also PASS.
- CI exposed two stale version literals in `scripts/asteroid-tower-hull-controls.test.mjs`; these now derive versions from PHP headers and verify UI/JS version synchronization.
- **Scope:** packaging, agent instructions and version-aware tests only. No gameplay changes, WordPress deployment or manual end-to-end game confirmation are claimed.
---

## Active — WORK LOCK #97: Mini-Sim 0.12.1 local transition loop (5 November 2026)

- **Branch:** `feat/minisim-0.12.1-planet-bundle`. **Base:** `main` plus the 0.12.0 local-transition branch. Supersedes draft [#98](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/98).
- Local Single and local split-screen Multi only. Do not enable remote networking here; keep Issue #48 open for later whole-Mini-Sim remote-session work.
- Scope: stable local session + per-location seeds; existing ONICSS → Tower descent; First Planet WordPress bundle and visible portal; same-seed Tower ascent; reverse ONICSS clip; restore Space Labyrinth ship, Crew, mission, repair and Warp navigation state; optional `FP.mp3`; focused regression/build/standalone QA.
- Preserve existing Starbase/Labyrinth physics, Tower route generator/physics, current split-screen semantics, and user-confirmed earlier paths. New asset variation must use independent salted seed streams. Do not mix future asset-library ingestion with this code lock.
- Do not edit `wordpress/galia-desk`, scanner/pricing, firewall, SAGE writes, or deploy to WordPress.
- Source/regression checks on `b6aa387` are green. First Planet ZIP and standalone browser checks are running; live-page smoke is separate and has been blocked by HTTP 403 before the Mini-Sim shortcode. The full new journey is not yet browser- or user-verified.
- Do not close #97 or mark PR #98 ready until current bundle/standalone CI completes and the user reports a full manual local journey. The PR remains draft.

---

## Completed — Mini-Sim 0.11.22 Twinsun crystal wall integration (1 November 2026)

- **Merged to main:** [PR #94](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/94), commit [`6d5d475`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/6d5d4757d30e5f21a2e1e1046756db939e469e33). Work lock [#93](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/93) closed.
- Mini-Sim 0.11.22, Tower 0.2.67 unchanged. Each deposit is assembled from separate rock + main/side/small crystal GLBs from `twinsun_pack01`; cyan/violet/amber/green all appear in a complete four-deposit run.
- Up to four deposits attach to existing closed vertical panels in the middle layer, preferentially near the start of the established route. Separate deterministic decoration RNG; no mutation of wall panels/list, maze topology, Hydrogen cells, collisions, flight physics or global light. Crystal parts keep their own child roots and receive a modest local emissive tint.
- **Source/regression CI:** 9/9 workflows PASS. **Our own standalone Chromium:** [41349618593](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/41349618593) PASS, 19/19 checks; 4 deposits, 36 meshes, 3,144 triangles, all four colours, no serious console/page errors or local plugin 4xx. Report + screenshots are in the run artifact.
- **Live WordPress path:** [41349618506](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/41349618506) BLOCKED-ENVIRONMENT by HTTP 403 before Mini-Sim markup. This is separate from and does not negate the standalone browser pass.
- **Deployment:** not uploaded to WordPress; no verified production browser or physical device result. Do not modify firewall or Galia Desk/scanner/pricing to work around this test.

---

## Completed code change — Warp reverse flow + Tower P2 Right Ctrl (27 October 2026)

- **Merged:** [PR #88](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/88), main commit [`dee7ae3`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/dee7ae399c3023dd3f3861e3414f185ee5550e67). Code change originated at [`196dddb`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/196dddb345ba04a53b2d3e3ef24689b2744d1953).
- Warp: the extra short axial streak overlay stays removed. The existing 14 circumferential wall bands are brighter and travel faster; Class II moves from the ship into depth, Classes I/III move toward the ship. Preserve 12 longitudinal surface seams, all 22 course layers, hazard placements, course progress and collision timing.
- Tower P2 keyboard: arrows = movement, Right Ctrl = jump, Right Shift = action. X no longer jumps for P2. Tower physics remains unchanged.
- The coordinate-based SAGE X/Y galaxy map and sector-local location layer from PR #85 remain unchanged. No missing sector coordinates are invented.
- **Source CI:** 8/8 source/regression workflows passed on code/docs tree [`2b71e3b`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/2b71e3b601a12477aa8dd4a6ed0a29149d3b2838): Warp visual tiers, Warp route/return, Tower top cap, Warp portal first-frame, Mini-Sim UI layer, Mini-Sim regression, Ring controls, and UI/weapons/cabin.
- **Live status:** browser smoke run [40575342708](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342708) failed at its browser-smoke step. It is not a gameplay visual pass. WordPress has not been deployed by this change; issue [#70](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/70) remains open for live verification after the updated plugin is available.

## Active — WORK LOCK #84: stabilize Mini-Sim after the user's playtest (26 October 2026)

- Branch `fix/minisim-0.11.21-playtest-stability`; baseline `73ba0cc1f772d73155a093382fce051e1e2843ae`; candidate Mini-Sim 0.11.21 / Tower 0.2.67; draft PR [#85](https://github.com/ShamanOrWitch/BCM4StarAtlas/pull/85).
- Scope: Ring Hydrogen count and explicit door/floor controls; Room 2 central return; restore 22-layer randomized Warp with faster 12x ramp and Class II reversed streaks; mouse/keyboard/gamepad-accessible Warp menu and a true X/Y sector coordinate map, with an adapter-backed full-point layer when available and a distinct per-sector location layer for asteroid/planet/Tower/Deep Space mechanics; Tower Panda copy; focused regression tests and documentation.
- Preserve USER-CONFIRMED Ring entry and external backside doors. Keep Tower physics, Galia Desk, scanner/pricing, SAGE adapter, planet placement and firewall unchanged.
- Do not implement network mode in this lock. Local gameplay and ship/reference identity come first. The map is a coordinate plane, not a spiral illustration. Use adapter coordinates for sectors; the static snapshot's 54 stars and 3 CSS positions are references only, not a complete 8,177-sector dump. Keep local asteroid, planet/Tower and Deep Space locations as a separate sector-level layer, and don't assign unknown coordinates. Do not claim live verification; browser/device QA remains separate from source CI.

---

## Active — Mini-Sim 0.11.20 landing clip, Warp after screens, walkable asteroid (26 October 2026)

- 0.11.19 is already merged (PR #82). This pass puts the Warp button in the second Panda line, restores the landing clip before the Ring menu, skins the side view with this asteroid's textures, and keeps every seed finishable: Hydrogen, then back to the landing. Bosses are occasional, not a gate on every room.
- Not a WordPress upload. Tower stays 0.2.66. flyRadius stays 160. Do not rewrite the maze generator or Room 2 walls.

---

## Active — Mini-Sim 0.11.19 Ring level, asteroid place, orbit radius (26 October 2026)

- 0.11.18 is already merged (PR #81). This pass fixes the ring level that aborted at 2 seconds, Warp cancel dropping the pilot into a Room 1 label, and the asteroid flight envelope (now 160). V is not the hold.
- Not a WordPress upload. Tower stays 0.2.66. Do not rewrite the maze generator or Room 2 walls.

---

## Completed — Mini-Sim 0.11.18 Ring door and phone Panda controls (26 October 2026)

- Not deployed. Builds on main `0.11.17` / Tower `0.2.66`. Do not rewrite asteroid physics, backside doors, or Tower physics.
- Ring entrance sits above Panda and can be tapped; the cell maze uses the flight canvas. Phone start copy is tilt, calibration reset, and tap-to-fix music screens. Keyboard Warp is a V button; phones get WARP.

---

## Completed Work Lock — Ring handoff recovery + Tower control copy (26 October 2026)

- Merged PR [#80](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/80), commit `d821764610890e84970ba20b354e90e41d1cc6cf`; Mini-Sim `0.11.17`, Tower `0.2.66`.
- Ring setup is transactional: snapshot previous scene/visibilities/background; build full Ring world, controls, renderer and cleanup; only then hide asteroid/ship. Failure removes partial Ring scene additions, restores the old asteroid view and leaves a manual retry.
- Tower: separate concise instructions for keyboard/mouse, touch/tilt and gamepad. Gamepad instructions update by mode and controller count. Mission copy shortened; five-landing fall reset called out persistently.
- Source regression workflows PASS on tested PR head `1097fe4b528cfc7695e4df85b76812f545e00803`. Browser smoke was still running at note time. No WordPress deployment or manual live-device verification.
- Scope exclusions remain: no changes to the 0.11.2 asteroid physics rollback, backside door behavior, Tower physics, market/scanner, Galia desk, planet placement or OST mixer.

---

## Completed Work Lock — Mini-Sim 0.11.16: asteroid 0.11.2 rollback + triggered backside doors (25 October 2026)

- Merged via [PR #79](https://github.com/ShamanOrWitch/BCM4StarAtlas/pull/79), commit `07ed389df12a491d987d47507bc42a1d97559af5`.
- Base branch main; tested PR head `a0049580e560babea5d9284ccafbc73e55574e48`.
- Scope files: `mini-sim/assets/js/deep-space-warp.js`, `mini-sim/assets/js/mini-sim.js`, `mini-sim/bcm-mini-sim.php`, affected regression tests.
- Asteroid physics block restored to 0.11.2 without replacing newer Warp/Ring/Hydrogen code. Flight radius 43.2; original overlap collision and 0.15 wall-contact damping.
- Door contract: every exterior `backside*` shell tile responds to approach; neighboring tiles open for ship clearance; both directions across Room 2 rear cap require an open matching door. Room 2 side/front corridor walls remain solid.
- Source CI: nine regression workflows PASS on the PR head. Browser smoke is not a pass: HTTP 403 from the site and timeout waiting for `.bcm-mini-sim`. No manual device test. No WordPress deployment.
- Do not reopen unrelated Tower, Galia/market, SAGE adapter, OST mixer, or planet placement.

---

## Completed Work Lock — Mini-Sim 0.11.15: backside-only Photoli doors, asteroid collision feel and Hydrogen feedback (25 October 2026)

- Merged via [PR #78](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/78) as `1b00a801f62506917f533ead12d0524f06159802`; issue [#77](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/77) is closed.
- **Scope correction from user:** auto-opening/closing doors apply only to external starbase-shell panels carrying `backside*` textures. The Room 2 corridor remains solid; do not make all of Room 2 passable. Do not put doors into the asteroid maze's wall topology.
- Selected exterior panels get staggered randomized cycles using Room 1's slide / wipe / iris technique. The matching collision aperture is enabled only while its selected panel is fully open.
- Asteroid wall hits cancel inward normal velocity only and preserve tangential movement. Increase the flight envelope to radius 58 while removing the old all-velocity damping at its cap, so an exit through the intended start opening can lead to exterior orbit.
- Hydrogen pickups add a floating `H +1` visual and a stronger light/ring. The mission counter/event and duplicate-ID guard must remain the source of truth.
- Preserve the 0.11.14 finite Room 2 fix, Warp visuals/depth, Ring entry and Tower. Do not touch `wordpress/galia-desk`, scanner, pricing, shared artworks or firewall.
- Source regression suites passed on the merged PR head. The GitHub browser smoke had not reached the site because the isolated Playwright dependency was still installing; earlier browser probes hit HTTP 403 before the game UI. No live visual/device PASS and no WordPress deployment are claimed.

---

## Completed Work Lock — Mini-Sim 0.11.14: finite space boundaries + asteroid Warp handoff (25 October 2026)

- Merged via [PR #76](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/76) to `main` as `65df7b29b7e0ab7a139cbf691f41ad103b0d8ba2`; tracked issue [#74](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/74) is closed.
- Keep the accepted 0.11.13 Warp depth staging, readable obstacles, collision sweeps, Ring entry guards, and Panda UI unchanged.
- This patch restricts Room 1/Room 2 side walls and caps to their finite cross-section and prevents the Room 1 Z-band fallback from clamping ships far outside the shell. Real corridor collisions and Room 2's intended rear exit must remain functional.
- Asteroid-to-map handoff captures the current live position + full quaternion, does not teleport to the old pre-Warp launch pose, and maps V to the next-destination UI during ordinary asteroid flight (not Ring/Hull modes).
- Owned scope: Mini-Sim source, asset cache version, focused Warp/room regression tests and these state docs. Do not touch `wordpress/galia-desk`, scanner, market/pricing data, Tower physics, shared artwork or the firewall.
- Verification must distinguish source tests from actual browser/device testing. GitHub's browser runner previously received HTTP 403 before the game root; report as BLOCKED, not a visual pass/fail. No production deployment performed.

---

## Active Work Lock — Mini-Sim 0.11.13 (25 October 2026)

- Branch: `fix/minisim-0.11.13-warp-depth-room-collision-ring-entry`; base main `ab7c3d91c9932d3363375036bb07bbcbd6ad67ad`.
- Owned paths: Warp renderer/entry, Mini-Sim frame collision, Panda CSS, focused regression tests and state/handoff notes.
- Do not touch `wordpress/galia-desk`, scanner, pricing data, or firewall. No production deployment without evidence the live package is updated.
- Key regression: the 0.11.11 visual patch expanded the obstacle draw horizon to 0.68 and crowded hazards. The old code also cloned `before` after integration inside `collide()`, so Room 1/2 crossing checks were ineffective. Fix with pre-integration snapshot and preserve the separate attempted position.
- A transient Warp frame exception must not uninstall the callback that handles asteroid wall collision. Ring initialization should fail recoverably and offer manual retry.
- CI/source tests pending. Live browser QA remains blocked by HTTP 403 before the game container; no firewall bypass or visual PASS.

## Historical Work Lock — Mini-Sim 0.11.12 repair candidate (25 October 2026)

- Branch: `fix/minisim-0.11.12-warp-speed-collision-ring`; base main `9caba968636610a2413a23177bd9d64f20fe0900`.
- Scope: Warp speed/HUD, Panda prompt/legibility, asteroid swept collision, Ring entry guard, focused tests and state/handoff notes. Do not touch `wordpress/galia-desk`, scanner, pricing data, or site firewall.
- User reports 0.11.8 remains the best-feeling build; keep this patch narrow and do not claim later features are visually verified.
- CI pending. Live browser QA is blocked by HTTP 403 before the Mini-Sim container, not a playable test. Do not bypass the firewall or claim WordPress deployment.

## Historical Work Lock — Mini-Sim 0.11.11 Warp/Panda regression (PR #71 merged; not live-deployed)

- Issue: [#70](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/70); branch: `fix/minisim-0.11.11-warp-panda-prompt`.
- Baseline main SHA: `bc77614564aa7bf1f2a211c945006fc258d6aeff` (Mini-Sim 0.11.10 / Tower 0.2.65).
- Owned paths: `mini-sim/assets/js/deep-space-warp.js`, `mini-sim/assets/js/mini-sim.js`, `mini-sim/assets/css/mini-sim.css`, `mini-sim/bcm-mini-sim.php`, focused Warp/dialogue/QA tests and Mini-Sim state/handoff/decision docs.
- Keep the patch limited to Warp drawing readability and Panda controls presentation. Preserve collision formulas, speed/shimmer timing, audio, navigation, Tower physics and all Galia Desk/scanner/pricing data.
- Issue #43's older `feat/hull-ring-repair-loop` branch also touched Warp but is 187 commits behind main; do not merge it wholesale. Test and browser status are recorded in the candidate handoff; browser HTTP 403 is BLOCKED, not visual PASS.

## Кандидат — Mini-Sim 0.11.5 Astral phase
- Branch: minisim-0.11.5-astral-phase, stacked on PR #66 / 0.11.4 and PR #65 / 0.11.3. Not merged or deployed.
- Y-layer cells select deterministic Drift/Flux/Dense gravity from asteroid seed + cell coordinates. Keep maze topology/crystal RNG unchanged and preserve existing texture assets/rotations.
- 0.11.4 Hydrogen objective uses actual screen playback + the original cell graph.
- Tower handoff now saves the arriving ship state before velocity freeze and stores the active Tower seed in the mission session. Tower version/cache is 0.2.65. City below Tower and same-seed return remains issue #67; actual restore is not yet wired. Deeper astral rules remain issue #68; current implementation is a modest first step, not a full astral-dimension implementation.
- Explicit cinema focus stays on the chosen panel until unavailable/out of its radius; nearer media doesn't steal it. Mission HUD reports screen progress and Hydrogen completion.
- Workflow CI reports source checks; production browser requests get 403 from firewall. Do not bypass the firewall, and do not claim a visual phone test. wordpress/galia-desk remains off-limits.

## Current main state — Mini-Sim 0.11.8 (24 October 2026)

This entry supersedes the older 0.11.3–0.11.5 candidate notes below; those sections remain as history, not as the current state. Current code is on `main`; Tower remains `0.2.65`. **Nothing has been deployed to the website.**

- Warp: Class II has subdued visuals; Class III has a distinct purple shell and ribs; Class IV is disabled. Solid circular obstacle hoops were removed, along with the extra `>` chevron and launcher loop marker. Tube collision and steering should remain independent of visual class.
- Ring: the room graph has a BFS route to the large arena. At blocked doorways a transition selects an available step toward the arena; the action control uses the route hint. Each player retains a separate logical room, with split-screen when they occupy different cells.
- All three bosses now have recognisable pig silhouettes built from existing Three.js primitives (body, snout, ears, nostrils, tusks, legs and tail); no new image or texture assets were added. The weakpoint is in front of the head so the snout does not hide it.
- Source/regression checks, UI-layer checks, Tower top-cap checks, and the test ZIP build passed on the current code. Browser QA did not verify rendering: `https://walkingyog.com/bcm4sa/` returns HTTP 403 before the game container appears. Do not bypass the firewall or report this run as a visual test.
- `wordpress/galia-desk` is untouched. No production deployment was made.

## Previous candidate — Mini-Sim 0.11.4 Hydrogen mission
- Branch: `minisim-0.11.4-hydrogen-mission`, stacked on candidate 0.11.3 / PR #65. Not merged or deployed.
- Screen progress counts a configured screen only after video `playing`. Once all required screens are visited, operator requests Hydrogen; pickup belongs to the first small cell from `maze.startCell` and shows H on the chart.
- Leave Bearhead optional pending upload. Don't create separate maze textures or regenerate a different cell map for Ring.
- City under Tower and return to the arriving ship need a separate architecture change: Tower entry disposes Mini-Sim scene/renderer. Preserve same Tower seed and ship state intentionally before building the city route.
- Production browser QA is blocked by 403 firewall; do not bypass firewall. `wordpress/galia-desk` remains locked and untouched.

## Предыдущая кандидатная база — Mini-Sim 0.11.3
- Branch: `minisim-0.11.3-ring-texture-focus`, based on main SHA `424394e`. Not merged or deployed.
- Исправляются: facing не-Mierese в shared CrewCore; реальное назначение текстуры/четверть-поворота per asteroid cell; ONICSS poster/preload fallback; explicit X-release camera focus; optional Bearhead avatar video.
- Держать отдельными будущими задачами: Hydrogen, once-only mission after screen discovery, true astral phase mechanics, Tower city below + return to original ship via same seed.
- Обновление production требует deployment вручную. Remote browser QA не стартует, потому что URL получает 403 от firewall. Не обходить защиту и не делать выводов о рендере по статическим тестам.
- Не трогать `wordpress/galia-desk`; Tower остается 0.2.64; Room 1 остается стартом; снаружи V = Warp / U = трюм; внутри X = штурвал; не путать с X камеры, которая работает только в обычном полёте.

## Предыдущая база — Mini-Sim 0.11.1

- Room 1 остаётся стартом. 0.9.114 и 0.9.115 не продолжать.
- Снаружи: V = Warp, U = трюм. В трюме X = штурвал. Это единственное переназначение, его просил заказчик для 0.11.1.
- Кольцо: клетки seed астероида; арена — одна большая клетка; спрайты через `BCMCrewCutout`.
- Пушить ветку в репозиторий в том же заходе. galia-desk не трогать. PR #14 и #18 не сливать.

## Предыдущая база — Mini-Sim 0.11.0
- Код 0.9.113 плюс старт в Room 1. В main как 0.11.0.

## Candidate work — Mini-Sim 0.9.114 — закрыт как база

- Main baseline: 0.9.113 / Tower 0.2.64. Branch: fix/minisim-0.9.114-ring-cutaway-controls.
- Scope: restore same-maze Ring cutaway with original asteroid textures, keep collect-three-and-return objective, add minor mobs, move fire to X, move full return to Back, restore mouse access in Hull Dive.
- Shared changes require branch commits and a PR; GitHub merge does not deploy WordPress.
- Preserve SAGE navigation and wordpress/galia-desk. Do not merge stale PR #14 or #18 wholesale.

# Параллельная работа агентов — BCM4StarAtlas / Mini-Sim

> Это постоянный протокол координации, а не журнал игровых багов. Прочитать **до любой правки** вместе с `AGENTS.md`, `PROJECT_STATE.md` и `DECISIONS.md`.

## Главный принцип

Git — память выполненной работы; журнал решений — память того, почему решение принято и насколько оно проверено; GitHub Issues — общий видимый реестр активных задач. Отдельных рабочих веток нет (D-118, D-126): незавершённое не уходит в свою ветку, а дорабатывается поверх свежего `main` маленькими коммитами.

Разные модели могут работать в разных лабораториях и не видеть незакоммиченный код друг друга. Изменение становится доступным другим агентам только после коммита в `main` или обновления общего Issue. Сообщение «сейчас исправляю» не заменяет общую запись, а незакоммиченный код не может считаться частью синхронизированного контекста.

## Синхронизированный runtime baseline — 2026-10-21

- Mini-Sim 0.9.112 / Tower 0.2.64 is on main at merge commit 443cd4f1cd388d020f1811908f1d31ad53809334 (PR #57).
- PR #57 keeps the pilot view alive during Hull Dive; starts at active helm; stabilizes controller assignment; adds a high-layer Ring entry control and Ctrl+Alt+U UI hit-test auditor.
- Verification is recorded in PROJECT_STATE.md, HANDOFF.md and decision D-022. Passing CI/synthetic browser QA is not hardware verification and does not deploy assets to WordPress.
- PR #14 and #18 remain open but GitHub reports both unmergeable with current main. Both touch mini-sim/assets/js/mini-sim.js; #14 also touches PHP/Tower files and #18 adds QA runner/tests plus a runtime lookYaw fragment. Do not merge either stale branch wholesale. Reconcile only independent useful changes on the newest main and rerun regressions.

## Обязательный стартовый reconcile

1. Прочитай `AGENTS.md`, `PROJECT_STATE.md`, `DECISIONS.md` и этот файл.
2. Проверь текущий `main`/HEAD и последние коммиты; сравни их с baseline из `PROJECT_STATE.md`. Открой diff только релевантных коммитов.
3. Просмотри открытые GitHub Issues и Pull Requests. Найди активные `WORK LOCK`-задачи и проверь ветки и изменённые файлы открытых PR. Открытый PR не блокирует весь проект автоматически, но может пересекаться с файлами или общим API.
4. Сверь текущие исходники, тесты и журнал решений. Отсутствие свежей жалобы не означает подтверждение, но и не является доказательством, что исправление не сделано.
5. Классифицируй исходный статус до новых изменений: `IMPLEMENTED`, `TESTED-CODE`, `VERIFIED-LIVE`, `USER-CONFIRMED`, `OPEN`, `NEEDS-USER-STATUS`, `BLOCKED`, `REOPENED` или `SUPERSEDED`.

## Как резервировать задачу

До первой записи кода создай GitHub Issue с заголовком `WORK LOCK: [этап] — [одна конкретная задача]`. В Issue укажи:

- агента/сессию и статус `IN PROGRESS`;
- исходный `main` SHA (ветка всегда `main`);
- цель и конкретный воспроизводимый симптом;
- область файлов и затрагиваемые общие API/подсистемы;
- критерии приёмки, нужные проверки и зависимости;
- ссылку на последний коммит/PR и статус передачи.

Перед созданием брони проверь открытые WORK LOCK Issues на пересечение файлов или подсистем. Если пересечение найдено, не начинай изменять код: договорись с владельцем через Issue о разделении или последовательности. Если ответа пока нет, можно продолжить чтение и анализ, но не совершай конфликтующих записей.

Публикуй контрольные коммиты в `main`, когда появляется самостоятельный полезный результат. Обновляй Issue после существенного шага, смены объёма, паузы или передачи. Закрывай бронь после интеграции либо явного отказа от задачи, а не только после написания кода.

**GitHub Issues не являются атомарным mutex.** Если два агента создали бронь почти одновременно, повторно сверь открытые Issues непосредственно перед первым коммитом и перед интеграцией. При обнаружении конфликта остановись и согласуй границы. Не затирай чужую работу и не используй force-push.

Не считай бронь свободной автоматически только из-за её возраста. Если нет обновлений 24 часа, сначала проверь последние коммиты/PR и запроси статус владельца, если это возможно. До выяснения не меняй ту же область.

## Правила параллельной работы

- Работай только в `main`: перед каждой правкой `git pull --ff-only` и сверка с `origin/main`. Не заливай в `main` целые файлы из старой копии, своей ветки или песочницы (так 27.11.2026 загрузка `abd560b` вернула 0.15.25 поверх 0.16.45, D-126). Переноси только свой дифф поверх текущего файла.
- Разные файлы могут иметь общий контракт: аудио, ввод, переходы, система координат, загрузка ресурсов. Если несколько задач касаются такого API, сначала согласуй интерфейс и назначь владельца интеграции.
- Если несколько агентов должны менять один файл, назначь одного владельца или раздели изменения на последовательные маленькие патчи. Никогда не переписывай большой файл целиком только из-за локального исправления.
- Перед коммитом подтяни последний `origin/main`, прочитай свой diff и убедись, что он не удаляет чужие строки, которых ты не менял.
- После мержа другой задачи повтори reconcile: её коммит мог изменить предположения о твоей области, даже если прямого пересечения файлов не было.

## Память выполненного и статус пользователя

После существенной работы каждый агент обновляет:
1. `PROJECT_STATE.md` — этап, baseline SHA, итоговый статус и следующий шаг;
2. `DECISIONS.md` — что сделано, какие коммиты и тесты это подтверждают, неизвестные условия и критерии повторного открытия;
3. свою WORK LOCK Issue — ссылки, результаты, пауза/передача или закрытие.

Не удаляй старые решения: отмечай их `SUPERSEDED` или `REOPENED` и связывай с новой записью. Не трать большие вычисления на повтор уже выполненной работы, пока нет нового свидетельства регрессии.

Сохраняй различия:
- `IMPLEMENTED`: изменение находится в коде;
- `TESTED-CODE`: автоматические проверки прошли на конкретном SHA;
- `VERIFIED-LIVE`: браузер проверен на названной версии/окружении;
- `USER-CONFIRMED`: пользователь подтвердил определённый сценарий.

Browser QA с подменой ассетов не доказывает, что production отдаёт те же файлы. Зелёный CI не подтверждает ручное поведение игры. Молчание пользователя не является подтверждением или провалом. Если живой статус влияет на следующий шаг и его невозможно выяснить из Git/тестов, задай один узкий вопрос; иначе зафиксируй неизвестность и продолжай доступную проверку.

## Шаблон WORK LOCK Issue

```text
WORK LOCK: [stage] — [one concrete task]
Agent/session:
Status: IN PROGRESS / PAUSED / BLOCKED
Base SHA:
Branch:
Scope files:
Shared APIs/surfaces:
Goal and observed symptom:
Acceptance criteria:
Checks:
Known unknowns / user question:
Latest commit / PR:
Handoff / close reason:
```

## Состояние после 21 октября 2026 — reconciled

- Current main SHA: `51553e78bec6c7ecfb20cc69610c89d9225222c7`; Mini-Sim **0.9.111**, Tower 0.2.64.
- Merged: #46 Ring menu activation; #49 Warp visual tiers; #51 RU/EN dialogs, Ring weapons, inset Hull Dive and long QA budgets; #52 bounded network room registry/design; #55 Hull Dive RU/EN copy completion/cache bump.
- PR #55 CI: Mini-Sim regression [39567055498](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055498) PASS; Tower [39567055392](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055392) PASS; Warp [39567055312](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055312) PASS; UI/weapons/cabin [39567055331](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055331) PASS; Hull RU/EN [39567055354](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055354) PASS; browser smoke [39567055334](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055334) PASS. Video media step was skipped. Physical Android/gamepad playtest and production WordPress plugin confirmation remain unverified.
- Network co-op is still only `mini-sim/network/room-registry.mjs`, a tested in-memory registry. No live WebSocket/session auth/authoritative scheduler/RTT/reconnect. Next work remains Issue #48.
- Full SAGE map is Issue #28; do not represent local Warp navigation as real SAGE topology or fleet movement.
- Remaining hands-on checks: Ring menu on real keyboard/gamepad/touch, RU/EN selector, Warp I–IV at phone width, Hull visibility and controls, weapon feel/damage/cadence, live plugin asset cache update.
- Strict exclusion: no edits to `wordpress/galia-desk`, scanner, pricing/marketplace shared assets, planet placement, SAGE navigation adapter, global OST mixer or Tower physics.



## Завершённый WORK LOCK — PR #85 / 2026-10-27

- **Статус:** PR [#85](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/85) merged в main; commit [fa88cb0](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/fa88cb0ae06ab0d534994cc3df6420075db902e9).
- **Сделано:** Ring Maze objective guard; обратный поток Warp Class II; 22 препятствия и разгон до 12×; выбор Warp без Escape; координатная SAGE карта с 8 направлениями локального preview; merge/dedup адаптерных локальных массивов. Tower physics и Galia Desk/scanner/pricing не менялись.
- **Source CI:** 9/9 workflow PASS на PR code head [4e4841a](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/4e4841a912377856a274eb089e9965e7e6c79996).
- **Browser QA:** [run 40488604679](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40488604679) — BLOCKED-ENVIRONMENT, HTTP 403 до .bcm-mini-sim. Не блокирует завершение исходников, но и не подтверждает визуальную проверку. Firewall не обходить.
- **Граница карты:** отсутствующие координаты/связи не выдумывать. Число 8,177 не является полным списком координат; дальнейшее полное покрытие зависит от навигационного адаптера.
- **Not VERIFIED-LIVE:** WordPress этим merge не обновлён; нет подтверждения production-браузера или физического устройства.

## Протокол отсечения ложных путей

1. До теста определить, какой факт он должен подтвердить и что считается достаточным результатом.
2. После детерминированного HTTP 403 на одном URL классифицировать путь как BLOCKED-ENVIRONMENT и не повторять его без изменения доступа или тестового маршрута.
3. После 404 один раз сверить repository owner/name, branch и path; исправить установленную опечатку и продолжить. Не делать вывод о недоступности репозитория по неправильному адресу.
4. При timeout записать TIMEOUT и перейти к независимой проверке. Не ждать агента-рецензента сверх рабочего лимита; результат отмечать SKIPPED/TIMEOUT, а не PASS.
5. Не передавать работу в новый чат как стандартный обход ограничений. Перед handoff фиксировать фактические изменения, проверенные факты и единственный следующий шаг.
6. Разделять IMPLEMENTED, TESTED-CODE, BLOCKED-ENVIRONMENT, VERIFIED-LIVE и USER-CONFIRMED. Source CI не доказывает WordPress deployment или проверку на устройстве.


## Completed follow-up — Mini-Sim 0.11.22 Warp wall-flow cue (27 October 2026)

- **Status:** PR [#87](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/87) merged to main at [204636e72b94df954829fd739d050434e22ba28b](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/204636e72b94df954829fd739d050434e22ba28b).
- **Change:** 14 horizontal/circumferential bands traverse the full tube wall. Class II recedes into the tunnel; Classes I/III move toward the ship. The extra axial streak overlay was removed; original longitudinal seams remain.
- **Source CI:** 8/8 source workflows PASS on tested PR head `b4ec426`: Warp visual tiers, Warp course/portal first frame, Warp maze return, Ring menu controls, Mini-Sim regression, UI layer, Tower top cap and UI/weapons/cabin.
- **Browser QA:** [40501631745](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631745) is BLOCKED-ENVIRONMENT (HTTP 403 before `.bcm-mini-sim` appears). No WordPress deployment or live/device verification is claimed.
- **Preserved boundaries:** no SAGE adapter, map data, Ring logic, Tower physics, Galia Desk/scanner/pricing, planet placement, or firewall changes. The existing map's unknown sector coordinates remain unknown rather than fabricated.


## Direct-main update — vehicle behavior and visual test path (12 November 2026)

- Current source target: `main`. No feature branch or PR created for this change. Mini-Sim version `0.12.11`.
- Added a First Planet Ground / Flight toggle (T + HUD button), terrain-following ground motion, and gravity-driven return to ground. Max Hog receives rig-specific wheel spin, ground flame-off and thrust-vector pod movement using its four existing wheel pivots / flame nodes.
- Space remains first person by default; F8 enables a temporary rear camera only for the ordinary ship renderer. Removed manual sliders from medium demo panels while retaining discrete mechanical modes and cargo / ramp actions. Demo thrusters are tied to ship speed.
- Rainbow camouflage, scanner / pricing, Galia Desk, wallets, SAGE, Warp physics, island scenery and Shoal Race logic are not part of this change.
- CI and live-site testing remain pending until their actual results are read; do not claim deployment to WordPress.

---



## Direct-main update — shared vehicles, media inventory and ship transfer (12 November 2026)

- Main target, Mini-Sim `0.12.12`; no feature branch or PR. Shared Max Hog controls sidecar is used by space and First Planet. First Planet sends ground speed and flight direction to that sidecar; ground and space movement physics remain separate.
- Repaired ship controller reattachment after repeated script loads. Transfer parks the active hull at its current position/orientation and adds it to the available ship list before mounting the destination hull.
- TV sound uses player position and stronger proximity attenuation. Fullscreen tape playback gets exclusive audio focus and mutes island/race ambience. Escape/close restores ambience.
- Save schema v2 keeps a cassette collection; chest adds Invaders 10 and migrates old saves with an already-open chest. TV selection is driven by the player's owned tapes.
- Rainbow camouflage and the Galia Desk / scanner / pricing surfaces are not part of this change. CI and live WordPress deployment are tracked separately.

---


## Completed — retire live WordPress browser QA (12 November 2026)

- User requested removal of the automated browser test targeting `https://walkingyog.com/bcm4sa/`; automated traffic is blocked by the site's protections and the long wait does not verify gameplay.
- Disabled `.github/workflows/minisim-browser-qa.yml` on branch `chore/disable-live-wordpress-minisim-qa-20261112` (initial commit `c3786109c2988269d30b7edb363bf6ebe7a40a95`): workflow has no triggers and an inert job condition. It cannot run on push, PR, or manual dispatch.
- Preserved local-only browser coverage (`minisim-standalone-browser-qa.yml` / local fixture), JS/source regression checks, and the gameplay modules. Do not modify the shared Playwright runner as part of this change.
- Remote website QA WORK LOCK #17 is retired at the user's direction. No anti-bot bypass and no live WordPress probe were performed for this change.

## First Planet directory contract — 15 November 2026

- Canonical root: `mini-sim/first-planet/`; do not create `mini-sim/tower/first-planet/` or `mini-sim/assets/first-planet/` again.
- First Planet-only models and scenery belong under `mini-sim/first-planet/mesh/`; nested packs belong under `mesh/library/`; First Planet audio belongs under `audio/`.
- Tower remains a separate integration module. It may reference First Planet URLs, but must not own copies of its code, bundle, models or audio.
- Shared ships/Crew and other shared Mini-Sim resources remain in `mini-sim/assets/mesh/`; reference them instead of duplicating them.
- Implemented by main commit [`2ada830`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/2ada830da0e9eeeb25ed418d137e75db13e22376). CI was pending at the time of this entry; update status only from results for that SHA.

## Verification record — First Planet standalone folder

Latest implementation head at this note: `7d0bb646a9126ba21bbf96406363aa7c20eec7e2`.

- Mini-Sim regression: PASS, run #43648574782.
- Tower top-cap regression: PASS, run #43648574834.
- First Planet WordPress bundle build + package-content verification: PASS steps, run #43648574879; artifact upload pending.
- Standalone Chromium source assertions: PASS, run #43648574823; browser smoke and transition-cycle steps pending.
- Keep one writer at a time. Do not merge path-stale PR #105 without reworking it against `mini-sim/first-planet/`.


## Active WORK LOCK #131 — separate Warp bridge and asteroid-maze location (17 November 2026)

- **Writer:** DR GPT, single writer on `main`. **Status:** COMPLETE (17 November 2026).
- **Baseline:** `a4bf459659555b33ab5c0852f811fbd518cd36cc` (Mini-Sim `0.15.9`). **Target:** Mini-Sim `0.15.10`.
- **Scope:** `deep-space-warp.js`, new `warp-bridge.js`, new `asteroid-maze-location.js`, Mini-Sim PHP enqueue/version, source tests, local standalone QA fixture, project records.
- **Goal:** keep Warp as transit, transfer the selected SAGE node through an explicit bridge, and treat the seeded asteroid maze as its own location.
- **Shared contracts:** menu hover preview is read-only; confirmation sets `destination`; successful arrival commits `currentLocation`; SAGE coordinates remain X/Y; local ship coordinates remain 3D; `BCMiniSimAPI.setPlace/getPlace` remains compatible; map-return preserves the active maze.
- **Preserve:** existing Warp tube, controls, courses, assets/audio; existing seeded maze algorithm, collisions, wall crystals, Hydrogen and Ring entry; separate `warp-sector-core.js` / `warp-sector-scene.js` and the BUG-004 location gate.
- **Exclude:** Tower, First Planet, Galia Desk, scanner/pricing, firewall, wallet writes, SAGE transactions, production WordPress and live-site browser tests.
- **Acceptance:** `npm run test:minisim`, standalone Mini-Sim Chromium QA and package contents; report each result at its exact tested SHA. No live WordPress or device verification is inferred.
- **Latest commit / CI:** pending atomic `main` commit and GitHub Actions.


### Final verification — WORK LOCK #131

- Final test head: `6443827c239b231af8d1f4c83e3dd8ce79de5250`.
- Mini-Sim regression 213/213 PASS: https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44038525359
- Tower top-cap/source-contract 34/34 PASS: https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44038525312
- Standalone Chromium PASS: https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44038525455
- Package test build PASS on the same runtime source: https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44001852425
- The browser suite proves route selection, cancel, Asteroid module entry and return-to-map state; a full successful Tube arrival is not claimed in browser QA. The bridge commit contract is covered by its unit test.
- No production WordPress deploy/live QA or physical-device test was performed.

- Указание владельца 10.12 02:15: перед подключением складских текстур проверять реальные размеры и облегчать. Обычные повторяющиеся карты — целевой максимум 256×256, панорамное небо — 512×256; исключения только обоснованные. Не увеличивать разрешение существующего ресурса ради качества. Проверять фактические байты, размеры и расход GPU, сохранять исходный вид и швы. Новые тяжёлые ассеты не подключать.

- Указание владельца 10.12.2026 после 0.17.79: [#348](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/348), IDEA-082 / BUG-083 и IDEA-083 — **следующая фаза после реального завершения склада автопилота 9 декабря**, не активный WORK LOCK. Постоянное назначение устройств игрокам, один общий штурвал с передачей, P2 поддержка; затем Orbis кооперативный взлом и защита. Уточнение владельца после 0.17.84 отменяет ограничение Orbis: обслуживание и реализация #348 разрешены сразу по готовности; очередность автопилота — не запрет. Документация не меняет runtime, версию и текущую очередь.

- Указание владельца 10.12 после 0.17.81: #351 / IDEA-084–087 — записать бот-проходчик Tower, Warp-мониторы с фактическим видом прибытия, dev travel и устойчивую собственную карту с адаптером SAGE. Не менять runtime в документальном пакете, не переключать склад, не обходить защиту Galia/Orbis. Приёмка — настоящий ввод и игровое состояние, не teleport/синтетический PASS. Ответы владельцу текстом, без изображений.

- Уточнение владельца после 0.17.100: продолжать реальное внедрение склада на `0.17.x`, увеличивать третью цифру при самостоятельном изменении. `0.18.0` — только завершение этапа склада; не считать число записей равным числу задач, не маскировать незавершённые проверки.
