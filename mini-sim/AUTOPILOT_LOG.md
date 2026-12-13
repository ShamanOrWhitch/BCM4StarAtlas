# Журнал автопилота (Dr Sol, Dr GPT) — каждая смена пишет сюда строку

> **История, не поручение. Последнее уточнение FLOW 11.12.2026:** никакие прежние назначения, роли, ограничения, очереди, статусы или указания перечитывать все журналы не имеют силы организационных правил. Владелец сам запускает инженеров; обычная работа последовательно в main, отдельные лаборатории/тесты по его поручению. Никаких закреплённых или рекомендованных назначений игр по моделям. Fable сейчас отсутствует как инженер; записи ниже о нём относятся к истории. Продолжать фактическую полноценную игру, не превращать handoff в обязательный конвейер. Действуют [AGENTS](AGENTS.md), [FLOW](WORK_COORDINATION.md), [приёмка](OWNER_ACCEPTANCE_2026-12-11.md). AUDIO FREEZE.

> **FLOW, 11.12.2026:** редактируемая память и исторические свидетельства, не действующая система ограничений. Владелец разрешил полную переработку всех игровых исходников, сцен, моделей, текстур, объектов, тестов и записей. Старые статусы, роли, очереди, блокировки и требования разрешения не действуют как запреты. Актуальная инструкция: [AGENTS.md](AGENTS.md). AUDIO FREEZE сохраняется. Цитаты, SHA и факты прошлого сохраняются.

Текущая пользовательская приёмка: [OWNER_ACCEPTANCE_2026-12-11.md](OWNER_ACCEPTANCE_2026-12-11.md). Рабочие направления: [WORK_COORDINATION.md](WORK_COORDINATION.md). Эти записи не требуют отдельного разрешения, назначения, отчёта или завершения других работ; использовать их для разработки целых игр, не упрощать поставленную цель. Исторические правила ниже не имеют нормативной силы.


Формат: дата время — кто — пункт — SHA — ассерты до/после — что видно в игре — дальше.

- 2026-12-10 01:45 — Claude — журнал заведён; промпт автопилота mini-sim/AUTOPILOT_SOL.md; сайт 0.17.21.

- 2026-12-10 — Dr GPT — A1 PROCESS-GATES #287 — 5cd2ad68 RED: T27 unregistered, 956 незарегистрированных; 3a51717f GREEN: 129 literal + 78 dynamic + 878 stock/review = 1085, 0 unregistered, gate 3/3, regression 787/787, Package success (48421068039/48421067913). Сцены/версия не изменены. Далее A2.

- 2026-12-10 — Dr GPT — A2 PROCESS-GATES #288 — cde435df RED actual [SUPAFLEX-WARNING-LATENCY] vs []; e91f4b87 gate success and Package, report hooks / BUG dispositions. Игра не изменена; задержка OPEN. Далее A3.

- 2026-12-10 00:25 — Claude (связной) — сверка 818c984a/e3904b28 (только .md, CI зелёный); d41584a5 SUPAFLEX-PASS принят (regression 787/787, critic 21,5/25), standalone красный: Orbis геймпад-возврат #282 и установка Chromium в race-kits — GPT получил п.2 «процесс в CI» → починка двух джобов → HANDOFF §4.

- 2026-12-10 00:36 — Claude (связной) — сверка 5cd2ad68/3a51717f/cde435df (GPT, процесс A1/A2: реестр ASSET_CONSUMERS 1 085 файлов + гейт в regression, правило «видно в игре» в AGENTS.md, RED гейта находок бота; удалений нет). CI: 5cd2ad68 regression red (намеренный RED), 3a51717f regression/Package/Tower success, cde435df идёт. GPT пишет GREEN A2 — не трогал.

- 2026-12-10 00:50 — Claude (связной, часовая) — сверка e91f4b87 (A2 GREEN, regression success) и 3f050ae6 (#290 RED: живой бот только реальным вводом, peek удалён — строже; regression/Package/Tower success). Фактический RED: предупреждение тупика g3-26036 29–30 с (порог 20 с), живой бот мир 1 и 2 — 12/25 (порог 15), standalone-orbit B #282 красный, standalone-browser BUG-065 step 8 failure (лог ещё не выгружен). GPT отправлен: GREEN 3774aef2 → разбор застреваний бота → A4 → B → C. Grok ждёт подтверждения карточки IDEA-078 владельцем; Fable — лимит до ≈14.12.

- 2026-12-10 00:57 — Claude (связной, короткая) — сверка 1204a8e2 (GPT, #290 RED: живой бот не засчитывает прогресс плит — тест на реальных комнатах g3-26036m/g3-26041m/g3-26036-wm, три фактических провала бота записаны в BUG-070 BOT-FINDING; порог 15/25 не тронут). CI: regression failure (намеренный RED), Package/Tower success, standalone в очереди. Чат GPT не открылся (ChatGPT 429 «временное ограничение»), GPT 5 мин назад запушил RED — работает над GREEN; ничего не отправлял.
- 2026-12-10 — Dr GPT — IDEA-077-2 #326 / 0.17.58, base 8297884b — восстановлена часть решения 03030e51 (нужды экипажа, прежний roster и физический hull сохранены); тесты добавлены, CI ожидается. Следующий ID: IDEA-077-2 восстановление ресурсов/штрафы или независимый BUG-065.

- 2026-12-10 — Dr GPT — BUG-065/BUG-021a #327 / 0.17.59, base 0d5a5874: адаптирован показ Панды трюма к текущему runtime, сохранили трекер Sol и короткий таймер. R2 RED на .53, новый тест порядка/устаревшего callback, CI pending. Следующий: BUG-065 шаг 3 или IDEA-077 дальнейшие нужды.

- 2026-12-10 — Dr GPT — IDEA-059b #328 / 0.17.60, base 2b4c0f5b — исходный 6f702670: Pearce 24 местных часа, реальный диск и свет; облегчённые sky maps/таймер груза сохранены, другие миры не тронуты. CI pending. Следующий: IDEA-077-2 ресурсы/пополнение или BUG-065 шаг 3.

- 2026-12-10 — Dr GPT — BUG-065 шаг 3 #329 / 0.17.61, base 95e72daa — адаптация проекта INPUT_DEVICE.md и d20b033b Sol к живому острову, без изменения привязок/Orbis; unit+browser проба добавлены, CI pending. Следующий ID: IDEA-077-2 пополнение потребностей либо IDEA-080-BOW.

- 2026-12-10 — Dr GPT — BUG-066 #330 / 0.17.62, base c2a80394 — реальный callback загрузчика защищён от старого поколения, заменённые ресурсы освобождаются; сохранены fleet/yard/parked, проверка обратного порядка добавлена. CI pending. Следующий ID: IDEA-077-2 пополнение или IDEA-080-BOW.

- 2026-12-10 — Dr GPT — IDEA-080-4 #331 / 0.17.63, base 74ec8927 — исходная запись 09.12, Bow на текущих jointed GLB и 99 версии 3, сохраняет управление Sol, spring из .56; проверка церемонии, реального рига и браузера добавлены, CI pending. Следующий ID: IDEA-081-1 индивидуальная внешность или IDEA-077-2 пополнение.

- 2026-12-10 — Dr GPT — IDEA-077-2 #332 / 0.17.64, base 8a4b03dc — оригинальный проект 09.12: еда/вода и отдых реально работают в текущем keyed рейсе, сохранена физическая модель Sol. Временный баланс явно указан. CI pending; следующий ID: IDEA-081-1 или IDEA-077-2 штрафы.

- 2026-12-10 — Dr GPT — IDEA-077-2 #333 / 0.17.65, base ab27b14f — оригинальные штрафы за истощение в текущем Calico и точное пополнение. Сохранены состояние корпуса/воздуха, roster и цены тестового баланса. CI pending; следующий ID: IDEA-081-1 (внешность) или IDEA-077-3 (воздух).

- 2026-12-10 — Dr GPT — IDEA-077-3 #334 / 0.17.66, base bffc8b46 — отображение реального воздуха и отключение непригодных постов Calico, без второго физического авторитета. Focused test, CI pending; дальше скафандр/HP либо IDEA-081-1.

- 2026-12-10 — Dr GPT — IDEA-077-3 #335 / 0.17.67, base c5faad37 — резерв/HP keyed физики, активное время и эвакуация Calico, UI и unit tests. CI pending; следующий независимый ID IDEA-081-1, либо стык кислорода аватара Hull Dive.

- 2026-12-10 — Dr GPT — IDEA-081-1 #336 / 0.17.68, base 66b4ecd8 — существующий Crew Core cutout на голове 3D-экипажа острова/B-boy; бюджет ≤512, один plane, fallback и отмена устаревшего запроса. CI/кадры pending; следующий ID IDEA-081-2 палитра.

- 2026-12-10 — Dr GPT — IDEA-081-2 #337 / 0.17.69, base f5feebc4 — региональная палитра общего cutout, реальное изменение vertex colors/материалов экипажа, без новых draw calls; focused test, CI pending. Следующий ID: IDEA-077-4 температура или IDEA-081 визуальная приёмка.

- 2026-12-10 — Dr GPT — IDEA-077-4 #338 / 0.17.70, base b5b8fb80 — холод Pearce, реальное движение/вода/тепло, единые солнечные часы, HUD; HP/фильтр отдельно, CI pending. Следующий ID: IDEA-077-5 карточки квестов или связка общей шкалы здоровья.

- 2026-12-10 — Dr GPT — IDEA-077-5 #339 / 0.17.71, base 93cc77a — пять live quest cards из действующих заданий и кассет, без второго save/reward; интеграционные проверки, CI pending. Следующий ID: IDEA-077 стык Hull Dive или следующий независимый пункт исходной очереди.

- 2026-12-10 — Dr GPT — IDEA-077-3 #340 / 0.17.72, base 31c88f5f — Hull Dive и Calico общий физический резерв/HP с exclusive seat lease, flood exposure, эвакуация, исправление id турели. CI pending; следующий ID IDEA-077-4 общий HP поверхности или независимая задача склада.

- 2026-12-10 — Dr GPT — IDEA-077-4 #341 / 0.17.73, base cba9296a — общий thermal HP на острове, lease, recovery, HUD, fix Tower red obsolete repair-loop boundary. CI pending; следующий ID IDEA-077 ресурсный рецепт или независимый склад.

- 2026-12-10 — Dr GPT — IDEA-077-4 #342 / 0.17.74, base efe0e836 — рецепт лом + вода → фильтр, реальная покупка/победа, работающая мастерская, keyed save/HUD. CI pending; далее установка фильтра в физический life support.

- 2026-12-10 — Dr GPT — IDEA-077-4 #343 / 0.17.75, base 39ad86e2 — filter consumer physical life support, +50%/60s, keyed persistence, HUD, tests. CI pending. Далее независимый BUG-065/BUG-071 или склад ассетов.

- 2026-12-10 — Dr GPT — BUG-071 #344 / 0.17.76, base 51cbd340 — реальный solo pad, X/RT fire and Y reload, preserved split and repair; focused behavior test, CI pending. Далее T03 procedural hull texture budget.

- 2026-12-10 — Dr GPT — T03 #345 / 0.17.77, base e709bdd2 — procedural wall 768×192, −75% pixels/RGBA8, same logical paint, no mipmaps; test. CI pending. Далее BUG-065 оставшиеся device hints или следующий consumer склада.

- 2026-12-10 — Dr GPT — CI-BBOY/HULL #346 / 0.17.78, base 22c77284 — 48612018580 RED actual; repair frame clock test host, hidden-tab assertion, real bow resolver and restored runtime depleted-O2 warning. CI pending; далее проверка реального regression или independent stock.

- 2026-12-10 — Dr GPT — BUG-065 step4 #347 / 0.17.79 (Tower 0.2.96), base d3781a3f — shared last-input hint selector, no new polling, preserve pad allocation, standalone dependency, behavior tests; CI pending. Далее шаг 5 Crew Core / оставшиеся stock consumers.

- 2026-12-10 — Dr GPT — owner backlog #348 / IDEA-082 + BUG-083 + IDEA-083, base 395bc43c — записано указание владельца для этапа после склада 9 декабря; только журналы/HANDOFF/координация, runtime и 0.17.79 не менялись. Текущая очередь продолжается с BUG-065 Crew Core / складских потребителей, Orbis не трогать до новой фазы.

- 2026-12-10 — Dr GPT — BUG-065 step5 / input edge #349 / 0.17.80, base 6868cc0 — true pad edge latch, separate hintKind, RU Hull copy, actual RED Tower version equality; focused tests. No player reassignment/Orbis; CI pending. Далее потребители hintKind или stock.

- 2026-12-10 — Dr GPT — Ring tiles #350 / 0.17.81, base 1cf7ad41 — existing stock consumer audited, 64px cutouts, −75% pixels, disposed guard and malformed fallback, test; CI pending. Далее независимый stock group.

- 2026-12-10 — Dr GPT — owner backlog #351 / IDEA-084–087, base a7f455b6 — Tower gamepad bot + геометрия, Warp monitors, dev travel, стабильная карта и SAGE mapping; только журналы/HANDOFF/координация, runtime/0.17.81 не менялись. Склад 9 декабря сохраняет приоритет.

- 2026-12-10 — Dr GPT — stock NPC aliases / baked lifecycle #352 / 0.17.82, base 75aed50e — exact three GLB aliases, remove 4 unused requests, raw baked source disposal, guard closed scene. CI pending. Далее независимая защита пропсов при 404.

- 2026-12-10 — Dr GPT — island prop isolation #353 / 0.17.83, base f1925ef4 — per-asset fallback for 25 base props, retain remaining models and quest anchors after 404, no fallback when closed, bridge deck parity, tests. CI pending.

- 2026-12-10 — Dr GPT — RING-BOSS-PHASES #354 / 0.17.84, base d3983f9b — six actual consumers, per-world raw GLTF ownership/cache, release on exit/late callback, mixer and chase cleanup. CI pending. Remaining ring source art/rear forms review separate.

- 2026-12-10 — Dr GPT — #282 / 0.17.85, base b1f0a9b0 — прямое разрешение владельца возобновить Orbis и #348, исправлен потерянный фронт A/B/Start/LB/RB в орбитальном меню; прежний browser RED #282 сохранён, Package пересобирает wp-dist; CI/browser pending, локальный Git NETWORK-BLOCKED. IDEA-088 записана как DESIGN, не реализация.

- 2026-12-10 — Dr GPT — #355 / 0.17.86, base e6f7229d — Orbis flight form separates spell d-pad from WASD, A fire unchanged, right-stick height, raw Start hack edge and independent A/Start; focused tests + stock reconcile IDEA-088, CI pending. Local git DNS github.com unavailable; Package builds wp-dist in runner.

- 2026-12-10 — Dr GPT — #356 / 0.17.87 (24e4e839): new assisted atmosphere profile and incoming hull context, stable seed, legacy hover remains. 0.17.88: actual gate dispatch bypasses Tower, loader commit only after ready, saved original space session, both loader mirrors. Focused tests added; local git NETWORK-BLOCKED (DNS), Package/CI pending. No actual browser acceptance, no complete physical gas world, no real shared HP or bases yet.

- 2026-12-10 — Dr GPT — #357 / 0.17.89, base 48e8b26d — four Twinsun stock cairn/shrub GLBs verified by actual headers, deterministic existing-slot variants, actual triangle budget, tests and registry. Package/CI pending, no live proof.

- 2026-12-10 — Dr GPT — #284 / 0.17.90, base 126dda6a — exact runtime deadlock scan canonicalizes redundant previous motion and parity in rooms without living slime; independent solver unchanged, focused differential test, actual proof states logged on CI; latency/browser pending.

- 2026-12-10 — #357 follow-up: regression 48630086885 RED on stale STOCK-TWINSUN-SCATTER-VARIANTS anchor after adding planetSeed; corrected exact call and both groups point to actual load/placement source. No runtime or gate weakening. Runner shutdown interrupted later tests; recheck current SHA.

- 2026-12-10 — Dr GPT — #358 / 0.17.91, base 0c412792 — island world AABB placement audit and actual instance rejection before render, landmark priority, quest anchor clearance, diagnostic coordinates, focused test. No ship/roof coplanar proof; CI pending.

- 2026-12-10 — #358 diagnostic-only: tools/geometry-audit/glb.mjs reports transformed duplicate triangle candidates (not arbitrary coplanar intersections), synthetic test and three actual sample GLBs inspected via GitHub bytes: [{"path":"mini-sim/assets/mesh/ships/xxsmall/opal_jet/opal_jet_teal_flight.glb","triangles":900,"duplicates":0,"skipped":0,"first":null},{"path":"mini-sim/assets/mesh/ships/small/calico_shipit/shipit_black_flight.glb","triangles":1288,"duplicates":0,"skipped":0,"first":null},{"path":"mini-sim/first-planet/mesh/library/desert_details/cairn_low.glb","triangles":240,"duplicates":0,"skipped":0,"first":null}]. No model deletion or runtime version bump.

- 2026-12-10 — Dr GPT — #359 / 0.17.92, base 3b8c8a31 — Room0 real catalog Opal, Jetjet, Solos replace cone placeholders on race entry, 96968 bytes, 4180 triangles, zero embedded images; release on return/rebuild/late callback. Two laps/track/controls preserved. Browser probe now requires all 3 actual GLBs, CI pending; no FPS claim.

- 2026-12-10 — #359 / IDEA-090 — pure station portal topology (40s epoch, stable IDs, connected directed cycle, frozen transit) + tests; direct JS check 4200 route edges across 3–32 rooms passed in tool. No live portal wiring or network. PLANET_CORE §11 / NETWORK_MULTIPLAYER_DESIGN: measured 14 FPS target on owner's PC, adjacent-sector interest, persistent orbit base proxy; DESIGN. No runtime version bump for this unconnected foundation.

- 2026-12-10 — Dr GPT #360 / 0.17.93 — stock coastal finish gate actual consumer, no duplicate checker, asset geometry verified, test and registry. No live/browser claim.

- 2026-12-10 — Dr GPT #361 / 0.17.94 — shared device hints Orbis/SupaFlex and island; hidden/preload spell/hack guard. BUG-065 partial, CI/browser pending.

- 2026-12-10 — #362 / 0.17.95 — real context-separated puzzle input and board/HUD dock, source tests updated to test raw edges and preserve prior bindings where applicable. No broad level rewrite. CI pending.

- 2026-12-10 — #362 / 0.17.96 — stock diskette tutorial exposed in room 3 using existing verified template library, renderer resize parity on repeat entry, test seeds 1–10; CI pending.

- 2026-12-10 — Dr GPT #363 / 0.17.97 — existing stock lighthouse wired into coast shore pipeline, actual asset budget checked; late road skin refresh no longer recreates decor; two old consumers reconciled. 647 stock / 438 consumer formal entries. Regression 0.17.96 runner shutdown, not assertion RED; fresh CI pending. No live deployment.

- 2026-12-10 — Dr GPT #364 / 0.17.98 — 33 existing ship menu previews verified against catalogue and reconciled; fix exact path, stale/error fallback, async decode. 614 stock / 471 consumer; CI pending. Previous 0.17.97 Package/Tower/UI passed, regression runner shutdown again.

- 2026-12-10 — Dr GPT #366 / 0.17.99 — owner Panda once-per-mechanic, active input only, settings reference for five current entry hooks; no invented remap. Focused tests, CI pending. Stock unchanged at 614.

- 2026-12-10 — Dr GPT #365 / 0.17.100 — 31 proven existing wreck consumers, battle view/cache resource lifetime fix; 583 stock / 502 consumer. Focused behavior test, CI/browser pending; no new ship models.

- 2026-12-10 — Dr GPT #367 / 0.17.101 — Airbike 12 GLBs wired into existing berth color pairs, identical triangle/primitive budgets vs black originals; 571 stock / 514 consumer. Owner release rule recorded: 0.18.0 only after warehouse resolved, patch counter until then. Unibomba variants deferred for budget review. CI/browser pending. Previous 0.17.100 Tower/UI green, regression runner shutdown (143).

- 2026-12-10 — Dr GPT #368 / 0.17.102 — 14 stock GLBs connected through existing X4 and Scud berth selector, exact original geometry/primitive budgets, unchanged selected pilot and race. 557 stock / 528 consumer. CI/browser pending.

- 2026-12-10 — Dr GPT #369 / 0.17.103 — BUG-075 shared 3D/Ring rock plug state, two-hit existing laser, actual transition gate and map parity. No asset count change. Focused behavior test executed; CI/browser pending.

- 2026-12-10 — Dr GPT #370 / 0.17.104 — 10 stock GLBs connected through existing berth selector (Ruch, Jetjet teal, Thrill), identical original geometry/primitive budgets. 547 stock / 538 consumer. Ambwe heavy variants deferred. CI/browser pending. 0.17.102 Package/UI/Tower PASS; regression interrupted by runner shutdown (143).

- 2026-12-10 — Dr GPT #371 / 0.17.105 — BUG-065/IDEA-091 four more Panda contexts (island foot, bike, dance, race), race HUD no mixed device labels; persistent gate and settings extended. Focused behavior tests passed in tool; browser/CI pending. 547 stock unchanged.

- 2026-12-10 — Dr GPT #372 / 0.17.106 — two authored race road skins actual loader integration (desert/ice), lazy numeric cache, stale guard, mapped fallback neutral. 545 stock / 540 consumer. Targeted selector and binary inspection passed, full CI/browser pending.

- #372 verification follow-up: actual decoded desert RGB 200/151/85, ice slab 81/141/177 and ice kerb 188/218/226, both no line, kerb width .06 and height .045. Corrected test expectation for ice slab from measured raw GLB, runtime unchanged (0.17.106).

- 2026-12-10 — Dr GPT #373 / 0.17.107 — actual pad menu intent before Panda, synthetic Escape no longer overrides device, hybrid touch accepted. Focused detector behavior test PASS. Stock unchanged (545); CI/browser pending.

- 2026-12-10 — Dr GPT #374 / 0.17.108 — separate touch ownership, physical keyboard remains held after same-code touch release, stale owner safe, clear on blur/hidden. Targeted behavior test PASS; stock 545 unchanged; CI/browser pending.

- 2026-12-10 — Dr GPT #375 / 0.17.109 — SupaFlex mobile movement + disk, active context gate and first-entry Panda. Source checks pass; browser touch/layout pending. Stock 545 unchanged.

- 2026-12-10 — Dr GPT #376 / 0.17.110 — 30 stock GLBs connected through five existing berth families, matching original budgets, no added hulls. 515 stock / 570 consumer. Mik heavy colorways deferred for optimization. Focused selection/binary checks passed, CI/browser pending.

- 2026-12-10 — Dr GPT #377 / 0.17.111 — battle hull damage scratch geometry/respawn/late GLB lifecycle, expired fragments released immediately, deduped texture/material/geometry. Targeted tests PASS, no stock change (515). CI/browser pending.

- 2026-12-10 — Dr GPT #378 / 0.17.112 — 12 stock GLBs connected through existing X5 compact, Lowbie and Imp berths; original geometry/primitive budgets, no added hulls. 503 stock / 582 consumer (registry previous report minus 12). Extracted selector RED 0/42, GREEN 42/42, GLB header/JSON inspection passed. Full CI/browser and package pending; local clone DNS blocked.

- 2026-12-10 — Dr GPT #379 / 0.17.113 — island hull lifetime all parked/flight/pilot forms, late/failed load cleanup, controller teardown, Lowbie evidence. Extracted ownership helper 8/8; full CI/browser pending. 503 stock unchanged. IDEA-092 recorded separately at 4068104b. Shell git DNS blocked, no local bundle.

- 2026-12-10 — Dr GPT #380 / 0.17.114 — green assembled Twinsun crystal wired to existing decorative slot on odd seeds; 3 byte-identical aliases and 23 assembly parts reviewed, no redundant loads. Selector 35/35 and GLB headers verified. Registry 502 stock / 583 consumer. Full CI/browser pending.

- 2026-12-10 — Dr GPT #381 / 0.17.115 — Orbis Maxhog antipodal cargo navigation; exact glide RED stalled, GREEN 3/3 (including radial heading and near antipode), actual cargo round-trip test added. Stock count unchanged; full CI/browser pending. AUDIO FREEZE preserved.

- 2026-12-10 — Dr GPT #382 / 0.17.116 — Orbis owned GLTF retirement on collected drop, cargo swap, hull swap and teardown; shared fallback mats, stale load disposal, 9/9 helper checks. No stock status change; full CI and browser/GPU pending.


### 0.17.117 — Orbis: hostile tower count and pirate dispatch (#383)
IDEA-057/083, parent `105068d4`: destroyed last hostile tower now announces shield collapse even if captured towers remain; outbound pirate hauler drops its pickup reservation and returns empty after last hostile tower falls/is captured. Cargo already aboard still delivered. No physics, input, asset or audio changes. Exact extracted `hurtTower`/`haul` with isolated fixtures: both checks RED before / GREEN after; full new behavior tests in `scripts/orbis-combat.test.mjs` and `scripts/orbis-haulers.test.mjs`, CI/browser/build pending; network DNS prevents local clone. No site deployment or stock-count reduction claimed.


### 0.17.118 — Orbis phone flight and Panda (#384)
BUG-065 / IDEA-091, parent `3782d176`: existing TouchPad now drives flight through the same real KeyW/S/A/D, R/F, Space, Shift and Q/E input boundary; spell select/cast taps check live, visibility and flight context. Phone HUD has separate bounded top/bottom flow groups; touch dock absent in orbit/briefing/hack; existing context change releases held touch. Panda and read-only settings include Orbis, one per actual live flight. No physical binding/tilt/multi/audio changes. Existing touch gap verified from source, new gate/copy/connection tests added; full CI/browser/mobile layout pending; no site deployment.


### 0.17.119 — Dec09 IDEA-079 ship touchdown (#385)
Original `3f3f45d0` (09.12 15:30 UTC) explicitly requested spring on ship landing. Previous #324 / `0c4fc3a4` only wired cargo. Actual non-carpet ground contact now records transient impact speed/time before resetting vertical velocity; existing island bike visual consumes the shared analytic damped spring, capped 0.18 m above unchanged collision height, settles within 0.85 active seconds. No new mesh, draw call, physics, audio, or event clock change. Clear contact on takeoff, dismount and respawn. Full sim test added to `scripts/island-event.test.mjs`; CI/build/browser pending. No stock asset reclassification. Restore Dec09 work before new phase.


### 0.17.120 — Dec09 IDEA-079 SupaFlex impact spring (#386)
Original `3f3f45d0` (09.12 15:30 UTC), remaining real consumer. Actual mob alive→dead transition drives a ≤240 ms shrinking spring on its existing visual group, only in current room/side. No new mesh/material or game rule, core/solver/ticks/audio unchanged. Dead mesh briefly renders then disappears; no stale impacts after room/side change, reset, late model replacement or old dead state. Full runtime test uses existing powered-ball hit, focused tracker tests; CI/browser pending. No new roadmap or asset reclassification.


### 0.17.121 — Dec09 Twinsun original desert details (#387)
AUTOPILOT_REPORT_2026-12-09 §4 planet props / AUDIT-LOSS: original cactus_branching (412 triangles / 27888 B), rocks_gray (400 / 25888 B), shrub_dry (360 / 37236 B), zero embedded images. Now selected by actual seed-driven existing scatter loader on alternating 32-seed blocks (seeds 0–31 unchanged); no new sites. If alternate placement rejected, attempt original at same slot. Existing ≤4500 triangles/role, ≤1500/variant, original collision/quest anchors retained. Three new normal consumers, not mere fallback registration. 499 stock / 586 consumer. Extracted selector and raw GLB metadata verified; CI/build/browser pending.


### 0.17.122 — Dec09 IDEA-079 cargo pickup spring (#388)
Original `3f3f45d0` 09.12 explicitly lists pickup cargo. Previous #324 only animated landing; T24 had static opened GLB, no collection feedback if open GLB failed. Existing anchor now gives a bounded spring on collection; normal open model remains for the original 2 active seconds, fallback reuses the existing crate and shrinks/lifts over .55 s. Freeze open model choice for this event so late loads do not replay pickup; reset scale on next event. No new meshes, rewards, gameplay timers, collision or audio. Existing actual event reward test extended; extracted math checks passed; CI/browser pending. Stock count unchanged (499).


### 0.17.123 — Dec09 coastal dock stock (#389)
HANDOFF §2 / T18 original coastal pack: 3 authored models connected to existing flat coast shore generation with lighthouse preserved. Dock, platform and boat 492 triangles / 48344 bytes combined, zero embedded images; node matrices already convert Z-up to Y-up. Four shore meshes total, existing loader, deterministic shore/road clearance; no map, collision, physics or audio changes. New tests and extracted plan checks; browser/CI pending. 496 stock / 589 consumer.


### 0.17.124 — Dec09 IDEA-077 Opus canyon oxygen (#390)
Original `03030e51` (09.12 Fable survival). Real OPUS_CANYON deep floor foot exposure now consumes the same keyed leased suit reserve used by Calico/Hull Dive, 1s/s then 5 HP/s beyond zero; ordinary surface does not replenish it, only the existing OPUS_BASE near ground or active med evacuation. HUD O2 and canyon warning, unknown seat shows no invented state. No ship atmosphere mutation, second HP, offline charge, thermal or carpet flight change. Exposure depth threshold 2.5m and base replenishment 1s/s are provisional gameplay tuning; no new terrain. Actual core/planet tests added; CI/browser pending, no stock reclassification.

- #388/#389 follow-up: actual regression 48663749648 job 149571263943 RED `consumer evidence missing: T24`; 0.17.122 changed cargo visibility selector. Restore stricter exact runtime anchors for model phase registration, frozen open choice and actual visibility guard. All T24 anchors matched current source; no runtime/version/count change, fresh CI pending.

- 11.12 — BUG-066 #330 browser probe repair: standalone 48664625315 job 149574297820 `old flight GLB not requested`. Actual runtime listens on document; test incorrectly dispatched to window. Send the original fleet event to document, match path independent of query string, hold only the actual loader fetch/XHR, retain delayed response/one rig/no placeholder assertions. No Galia/runtime changes, no version bump. Browser evidence pending.


### 0.17.125 — Dec09 original desert_pack01 scatter (#391)
Original HANDOFF §2: cactus_tall 404 tris/27508 bytes, cactus_cluster 888/57140, sandstone_boulders 240/14944, no embedded images. Three models now normal seed-selected replacements in existing Twinsun scatter slots; higher 128-seed blocks with bit32 clear, no change to earlier low-seed rotation, no extra positions, batch or collision logic. Existing 4500 tris per role and 1500 per variant plus placement fallback. Actual GLB metadata checked, selector test added; CI/browser pending. Registry 493 stock / 592 consumer.


### 0.17.126 — Dec09 IDEA-079 Ring visual recoil (#392)
Original `3f3f45d0` explicitly requested Ring recoil. Actual successful Crew Core beam shot stores impulse time, strength and shot-facing. Shared JavaScript figure pose uses bounded ±.16 rad damped body roll for ≤.26 active seconds; stronger weapon has stronger feedback, mirrored, no wall clock, clears on respawn/weapon change. Existing physics recoil, cadence, ammo, forearm socket/hit geometry, draw calls and audio unchanged. TypeScript spring.ts is still a separate bundle implementation; cross-bundle consolidation and live frames remain pending. Actual core pose regression test added, CI/browser pending.


### 0.17.127 — BUG-070 first fairness / seed repair (#394)

- **0.17.127 / #394 — FIXED_SOURCE (first fairness pass):** 11.12 owner reports endless pursuit, extreme mob speed and one-frame finish traps. `biter` calm increments on ANY unseen tick, exits hunt at 3; roller no extra step per 33 ticks, max one cell/tick. 234/234 existing template variants replay on extracted actual rules; wall fixture confirms hunt ends despite moving player. Half-rate experiment failed old certificates in 7 templates, not published. Need re-prove actual cadence and timing tolerance, autonomous browser >=15/25, latency <=20s, no silent deadlocks. No simplification of chip/door/rock rules or reset scope.
- **BOT-FINDING restart-failure-7d886955a5f2** — #394, run 48668344141 job 149587384966 expected seed 3041674257 got 1401212384. Explicit requested world seed now passed to mount; no clock mock. Browser pending.
- **BOT-FINDING browser-bot-failure-e8946e81a5b8** — #394, same run jobs 149587385464/713/788 all used fixed world 7, reached 0 rooms. Planet Lab reads explicit query seed; strict seed and win assertions retained. Browser pending.


### 0.17.128 — Dec09 IDEA-079 Calico tab spring (#395)
Original 3f3f45d0 (09.12, menu panels). Actual user tab switch now consumes the same analytic JS impulse as Ring recoil, 320 ms, max 4 px, one compositor animation, no state/layout delay; cancels on switch/close/reopen, no replay for same tab, reduced-motion respected. PHP explicitly loads the Crew Core dependency. Ring formula preserved; TS bundle implementation still separate. Extracted original handler RED 0 animations vs 1; patched handler GREEN for bounds, repeat, switch, reduced motion and cancellation in Node fixtures. Real browser click probe and core formula regression added; full CI/Package/browser pending, local clone blocked by DNS. No audio, physical doors, network or stock changes. No deployment. Previous 0.17.127 regression runner shutdown exit 143 retried, no test weakened.


### 0.17.129 — existing station texture budget and Room0 retirement (#396)
Dec09 IDEA-079 optimization / AUDIT-LOSS: no replacement models or art. Existing room/portal/exterior texture decode now caps desktop 1024, touch landscape 640, with canvas fallback when bitmap unsupported/rejected. Original image preserved if canvas unavailable. Late bitmap after global release or retired course is closed; shared GLTF images never closed by this owner. Room0 rebuild disposes remaining track/pylon geometry, materials and maps after detaching racers. Actual extracted loader desktop RED 2048×1024; GREEN 1024×512, phone 640×320, rejected bitmap fallback 1024×512, retired owned bitmap closed once, small image unchanged. 28 already-existing consumers reconciled, not 28 new art integrations: 465 stock / 620 consumer. Existing browser paths and visual quality still require full QA; no site deploy. No audio/input changes.


### 0.17.130 — Dec09 exact Warp sketch paths / existing ONI and Calico assets (#397)
Duplicate basenames under assets/js/scetchs no longer override canonical assets/scetchs; explicit configured sketch base remains usable, procedural fallback unchanged. Extracted actual resolver RED wrong duplicate URL, GREEN 5 cases (order, missing canonical, custom base, full URL). Six already-active sketch files, five existing ONI texture atlases (exact generated file fields checked), three already-active Calico portraits moved from stock to verified source consumers; no new model/art. 451 stock / 634 consumer. Remaining duplicate/reference files retained. Full CI and browser frames pending; no deploy.


### 0.17.131 — Dec09 asteroid wall texture lifetime (#398)
18 existing asterwall maps and eight already-selected variety GLBs verified as source consumers (not new models). Keep all seeded wall variants, cap oversized decoded image at 512 pixels via one shared canvas per source, no topology/RNG/physics changes. Success and error callbacks stop after maze retirement; no late fallback clones. Actual extracted callback RED late copy/fallback mutation; GREEN retired no mutation and active 2048×1024 -> 512×256, fallback still works. Browser/visual acceptance and full CI pending. 425 stock / 660 consumer. No deployment.


### 0.17.132 — Dec09 deterministic asset resolver (#399)
Exact qualified paths no longer silently load unrelated basenames. Root exact names retain precedence, unique basename aliases indexed once, ambiguous names fail closed, slash/case normalized. Existing assets lookup is O(1) instead of scanning all keys on fallback. Actual extracted resolver RED missing qualified hull returned /alpha; GREEN 16 checks across both catalogue orders. Verified one existing main-menu backdrop, stock 424 / consumer 661. No new model, no changes to catalog or protected systems. Full CI/browser pending; no site deployment.


### 0.17.133 — ONI atlas lifecycle (#400)
Five already-used atlas sources now share one request per sector; late success after sector retirement releases its texture, failed decode can retry on next sector, anisotropy follows GPU limits. SectorSpace clear releases its own atlas maps after material cleanup and is called before final Mini-Sim scene release. Extracted new loader tests verified shared promise, one disposal per texture, late result null, retry across sector, anisotropy cap. No additional model or art. Full browser/CI pending; no deployment.


### #400 — exact existing consumers and duplicate evidence (audit-only after .133)
Seven existing crew fallback paths, six catalogue wreck consumers and one existing JahMan mobile path reconciled against real source loaders. 15 stock files proven byte-identical to registered consumer files using exact Git blob SHA at 1a8f32b0; kept stock, with explicit alias mapping and gate checks for drift, invalid canonical and no fake runtime consumer. Updated ONI anchor after loader refactor. 410 stock / 675 consumer. Source evidence only, not browser frames; no model replacement. No version bump for audit-only followup.


### 0.17.134 — IDEA-064 JahMan teacher / DJ (#401)
Owner explicitly corrected role: master dancer and yoga/dance teacher, not confined to DJ desk; authorized existing MP3 only. Seven MP3 in tree. Playlist from installed Mini-Sim/Tower and First Planet audio; one lazy channel, L3 track cycling, buttons and Play retry, pause on background/exit. Actual source moves the existing JahMan pivot onto dance-floor edge and restores it; no extra GLB. Static mesh per optimized README: demonstration uses explicitly labelled existing learner rig until articulated JahMan is supplied; three finite lesson sequences, no scoring ticks during demo, R3 cycles in Solo. 6 extracted audio and 8 extracted lesson cases passed; actual regression tests added. No claims of visual/audio verification, full body rig, complete dance library or deployment. Package must rebuild First Planet wp-dist. Crab IDEA-006 Arena #393 remains independent, no crab model path in current tree. Stock count unchanged (410). 


### 0.17.135 — Dec09 original landmark fallback and rejected placements (#402)
Eight actual original landmark GLBs retained as default/fallback with original height; nonexistent preview paths removed (tree has no eight desert preview GLBs), single low-poly fallback on source failure, no new textures. Rejected placement geometry disposed immediately, shared material retained. Five exact legacy ship fallback files reconciled (not new model integration). Registry 397 stock / 688 consumer. Added real geometry/failure/disposal regression; full build/browser pending. No audio changes, no deployment.


### 0.17.136 — Dec09 Ring phase loading budget (#403)
Keep all six existing GLB phases and transitions; cap concurrent decodes to two, FIFO, continue after a missing asset, never start a queued request after retirement. Deduplicate cloned materials within each form (not across phases); preserve group alpha if model arrives during crossfade. Extracted runtime tests: initial two requests, next in FIFO, retire stops further requests, all six continue across rejection, original opacity/depthWrite restored. No additional model choices, combat changes or audio changes. Stock remains 397; browser/CI pending, no deployment.


### 0.17.137 — Dec09 station gate hysteresis and CI fixture repair (#404)
Backside leaf stays open through the 12–14.5m exit band; approach reverses closing station gates at existing progress/style, proximity keeps open, remote reopen supported. Extracted old RED closes at 13m; GREEN holds, exits at 15m, reverses at 11m. Added real gate regression. CI .135 showed frameClock missing teacherDemo, queued Calico close missing spring dependency, hybrid touch expectation superseded by f4cede08. Updated fixtures with actual extracted code and added lesson pause and close cancellation assertions. No reduction of existing timing/close requirements. Stock unchanged 397; full CI/browser pending. No new models/audio/deployment.


### 0.17.138 — Dec09 inventory cache and authoring preview disposition (#405)
Two PHP asset scanners cache successful results per request (no persistent stale cache, no URL/selection/OST changes). Gate unique basename index avoids full inventory scans per literal. 64 exact authoring preview images across 11 packs verified by local README wording, classified separately as reference, not consumer; no models removed or changed. Gate checks exact source evidence and refuses reference with executable literal; extracted actual gate passed five fixture checks, repository tests also cover stale evidence, GLB misclassification, ambiguous names. Registry: 333 stock / 688 consumer / 64 reference. Original 878 backlog: 481 consumer reconciliations + 64 authoring dispositions; do not present these 64 as runtime integration. Full CI pending, no deployment.

- 2026-12-12 — Dr Sol, [#289](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/289), база `29717732`. Старый `regression.mjs` возвращал 0 после 6 тестов и пропускал три группы CI. Новый запускает все четыре. Проба с ошибкой только во второй группе дала код 1. На 0.17.186 основная группа выявила 37 падений из 910, а отдельная проверка Tower прошла 3/3 с локальным PHP. First Planet собран и проверен в Edge: SupaFlex стартует, три способа рестарта после предупреждения срабатывают за 11,0–11,8 с. Обновлённый игровой бандл пока в рабочей копии для отдельной проверки и публикации.

- 2026-12-12 — Dr Sol, [#286](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/286). Опубликована пересборка First Planet 0.17.186 из исходников `29717732`. Старый `wp-dist` не содержал загрузчик `landing_pad/` и текст «Тупик:», свежий содержит. Edge подтвердил GLB площадки Fable в (0,4; 38) без подстановки и перезапуск комнаты SupaFlex тапом, A, Start с сигналом за 10,96–11,85 с. Проверки PHP-ключей кеша и версии Tower прошли 4/4. Основная регрессия при одинаковом PHP: 888/926 до, 891/926 после, новых падений по именам нет. Отдельное ожидание пяти объектов `desert_settle` на Twinsun истекло за 45 с. Это отдельная незакрытая проверка. Сайт не обновлялся.

- 2026-12-12 — Dr Sol — Twinsun, набор T-20, основа `5bca465a`. Защищённая исходная точка раньше пропускала обелиск до запроса GLB. Теперь поиск берёт допустимую точку в пределах 14 м, подтверждает резерв коллизий и отказывается от установки, если места нет. На сиде 7 Edge: 4 → 5 объектов, обелиск запрошен с HTTP 200 и стоит в (−32, −24) без пересечения. Сопоставимый кадр: 442 → 445 вызовов отрисовки, 198960 → 198997 треугольников. 49 профильных тестов PASS, сборка First Planet PASS. В расширенной пробе прошли Fable и Twinsun, переход к Pearce истёк по таймауту навигации. Сайт не обновлялся.

### 0.17.240 — Dr Sol, синхронизация First Planet и дерби

Сведены локальные изменения с `9552ae4a`. First Planet пересобран из текущих исходников. В дерби уровня 1 после сильного тарана соперники на 4 секунды прекращают целенаправленное преследование пилота. Контакты и урон продолжают действовать. На штатных трассах Twinsun, Fable, Akenat и Ioki, 16 прогонов на 60 Гц, число уничтоженных кораблей 14 → 0, у Ioki seed 7 остаётся 0,69% корпуса. В Edge кандидат на короткой трассе Twinsun сохранил 47% корпуса через 20,2 секунды игрового времени. Проба декора в Edge прошла на четырёх планетах, включая процедурную арку Akenat при недопустимом перепаде для GLB.

Регрессия гонок 74/74. Расширенная проверка 204/209: те же пять падений воспроизведены на исходном `9552ae4a` — перехват груза после захвата башни, ввод заклинаний с D-pad, запуск взлома с H, установка дискеты Space/RB и подсказки управления Orbis. Сетевой сценарий двух пилотов на исходном main 13/13 в Edge. Отдельный широкий набор Warp/сеть на исходном main 93/106, падения в проверках Warp и Ring остаются открыты. Прямое подключение к сайту и реальная производительность игрока этой проверкой не подтверждены.

Смены автопилота завершаются проверкой опубликованного SHA или видимым блокером в общей записи. Игровой снимок владельца не обновлялся.

### Сверка локальных работ Dr Sol после 0.17.240

- В main уже вошли исправления проверок Tower (`247a8ba1`), решателя и критика SupaFlex (`543470d8`, `057a0fd8`) и WebP-задники Ring (`9552ae4a`). Гонки и сгенерированный пакет First Planet опубликованы в `30eebfd8`. Перед публикацией собранный из тех же игровых исходников Twinsun прошёл 34 из 34 шагов браузерного квеста с крабами, включая поимку через E и сохранение.
- Эксперимент с памятью повторов браузерного игрока SupaFlex снят. На seed 1 и интервале 250 мс результат остался 12 побед и остановка в комнате 13. Три обычных браузерных прогона в Actions дали 12, 13 и 13 побед. Следующая проверка — оценка вертикального освобождения падающего камня обычным вводом в комнате 13.
- При сетевой пробе два пилота прошли 13 из 13 проверок. Внешняя обёртка standalone пыталась аннотировать общий JSON, которого этот дочерний сценарий не пишет. Дочерний отчёт сохранён в net-two-pilots/report.json, отсутствие общего файла не прервало сетевой сценарий.

### Сверка рабочих копий и QA за 11–12 декабря

- В истории main на момент сверки было 177 коммитов с датами 11–12 декабря (88 и 89 по местному времени). Это число коммитов всех участников. Для Dr Sol подтверждены публикации BUG-065 (`d20b033b`), #248 (`4dd8ba0d`), сетевого полёта NET-1 (`71c07bc0`), а также регрессии, упаковки и Twinsun (`c1111fd8`, `f2da49fe`, `5bca465a`, `9da5a250`). Более поздние публикации перечислены выше.
- В fixA сверены 21 изменённый файл и незакоммиченная на тот момент проба сетки. 19 файлов и проба совпадают с публикацией #248. Два отличия относятся к старому CI и журналу BUG-065. Их актуальные версии в main уже содержат последующие правки. Старый патч перемещения группы от 6 декабря присутствует в main как `b3e91ff8`. Сетевая серия реестра и WebSocket-стенда 15/15.
- Браузерные сценарии мастерской Calico Voyager и квеста крабов Twinsun перенесены в штатные пробы. Стенд связывает отчёт с запущенной пробой. У Voyager появились ассерты на путь медика, расход лома и сохранение фильтра при переключении в 3D-кабину. Проверка Twinsun запускается на собранном First Planet и читает сохранение фактического seed.
- Edge на текущей сборке: Twinsun 34/34, 8 кадров, поимка через E и сохранение; Voyager PASS от обычного вылета до фильтра в инвентаре после возврата в кабину. Модульный набор 27/30 на исходном игровом коде: открыты три проверки Voyager по эвакуации, условиям производства и установке картриджа.

### 0.17.241 — передача эвакуации экипажа Calico

Если переборка отрезала назначенного спасателя, Voyager проверяет доступный маршрут и запас воздуха других свободных членов экипажа на том же корабле. Прежний спасатель освобождается, когда найден сменщик. При двух закрытых переборках пострадавший остаётся на месте. В проверке после открытия передней переборки стрелок забирает пострадавшего, доставляет в лазарет и проводит первую помощь; инженер возвращается к реактору. RED на `47ee1075`: назначение застревало на инженере после появления доступного пути для стрелка. GREEN: передача, движение носилок по рёбрам схемы и лечение до порога восстановления.

Модульная серия Calico и корабельных повреждений 56/56. Обновлены три устаревших сценария под физический перенос пострадавшего, доставку лома и рациона, производство и установку фильтра. Проверка остатка фильтра учитывает погрешность вычисления с плавающей точкой. Edge standalone прошёл обычную игру с движением экипажа при закрытом планшете и пополнением припасов. Закрытие переборки в середине эвакуации проверено через тики симуляции. Сайт и снимок владельца не обновлялись.

### 0.17.242 — стрельба прерывает работу в мастерской Voyager

Если оператор турели несёт материалы или делает фильтр, при нападении он возвращается к орудию. После боя экипаж продолжает тот же заказ с оставшимися материалами и прогрессом. RED: при прибытии в Opus стрелок продолжал идти в мастерскую. GREEN: занял турель, отбил нападение двумя выстрелами и закончил один фильтр без повторного расхода воды или лома. Связанная серия 57/57. Edge standalone подтвердил обычное движение экипажа и пополнение припасов. Переключение с работы на бой проверено в симуляции. Сайт не обновлялся.

### 0.17.243 — NET-2, видимость пилотов в Tower

Сетевой клиент берёт позицию первого игрока из активной сцены Tower. Идентификатор комнаты содержит сектор и seed башни. Маркеры появляются только в такой же комнате. Первый вход с bcm_net получает общий seed при отсутствии занесённого сохранения, seed в URL или seed из конфига. В Edge два независимых пилота запустили реальную сцену башни из входа подъёма. Второй увидел маркер первого и изменение позиции после игрового прыжка. Стартовый переход из кабины в башню и полное прохождение башни этой пробой не принимались. Сетевой набор 16/16. Наблюдения владельца по снимку около 0.17.238 записаны в JOURNAL_BUGS.md. Следующий шаг — два браузера в сценах Twinsun и Orbis, проверка исчезновения при смене комнаты и публикация пересобранного First Planet.

### 0.17.244 — NET-2, присутствие на поверхности

Активный First Planet передаёт позу локального игрока и использует тот же WebGL-контекст для маркеров. Комнаты различаются планетой, сектором и seed. Предзагрузка, меню, полёт между секторами и взлом SupaFlex сами по себе не публикуют позу поверхности. Orbis передаёт свою позу во время активного полёта над планетой. Сборка First Planet пересобрана.

Edge на локальном сервере: два независимых пилота последовательно вошли на Twinsun через тестовый вызов реального обработчика посадки, начали игру, увидели друг друга. После закрытия одного окна его маркер исчез у второго. Проверки Node 43/43. В GitHub Actions добавлен прогон Twinsun. Полный проход Tower → поверхность обычным маршрутом и двухпилотная проверка Orbis ещё открыты. Ретранслятор остаётся локальным, сайт не обновлялся.

- NET-2, проверка Orbis на 0.17.244: два независимых окна Edge вошли в сцену Орбиса через тестовый вызов штатного обработчика посадки. После входа первого второй ещё оставался в полёте. После старта обоих над Орбисом маркеры видны взаимно. Закрытие первого окна убирает его маркер у второго. Проба активирует кнопку выбора корабля программно: в окне 800×480 Playwright зафиксировал, что текст подсказки перекрывает цель указателя. Это оставлено как воспроизводимая проблема интерфейса. Прибытие в атмосферу из Warp, вылет и пользы от сетевого режима вне localhost этой пробой не проверены.

### 0.17.245 — направление вращения Warp

Осевое вращение трубы чередуется между прыжками с тем же визуальным классом и профилем. Работающий ранее реверс класса сохранён. Поступательное движение, длительность и тайминг препятствий не изменены. В извлечённом игровом тике первый, второй и третий запуск дают +0,72 / −0,72 / +0,72 вместо одинаковых +0,72. Проверка направления и существующая проверка темпа/42 секунд проходят 2/2. Визуальное сравнение двух последовательных прыжков в браузере остаётся открытым.

### 0.17.246 — кнопка вылета с Orbis

Фактически подключённый загрузчик first-planet/loader.js не обрабатывал запрос вылета. Событие с экрана Orbis теперь запускает существующее сохранение корабля и возврат в космос. RED в проверке фактического загрузчика: корабль не сохранялся, перезагрузки не было. GREEN 6/6, включая отсутствие реакции на событие при закрытой планете. Поиск причины перекрытия кнопки выбора корабля в окне 800×480 продолжается. Проверка вылета двумя пилотами в Edge запущена отдельно. Сайт не обновлялся.
- Edge 800×480: исходный сценарий дошёл до общей локации, два маркера появились. Обычный клик по кнопке вылета перехватывает плитка заклинания «2. Удар ×0», а клик по выбору корабля перехватывает панель инструктажа. Загрузчик исправлен в 0.17.246, но приёмка обычным указателем остаётся открытой. Добавление слоёв для кнопок не решило перекрытие и снято. Следующий шаг — измерить границы и hit-test элементов в масштабе 1 и 0,75; развести панели и повторить вылет без программного клика. Полный переход Tower → поверхность этой сменой не проверялся.

- NET-2, 0.17.246, повтор Orbis в Edge: два пилота увидели маркеры. После вылета A восстановил обычный полёт, а B остался на Orbis и увидел исчезновение маркера, пока окно A оставалось открытым. Стенд передаёт исходную позу кабины, которую в игре записывает атмосферный вход, и активирует кнопки через DOM. Прогон подтвердил сохранение, перезагрузку и изоляцию комнат. Обычный указатель и маршрут из Warp остаются открыты: в 800×480 с DPR 1 Playwright снова зафиксировал перехват клика, а прямой hit-test в центре кнопки вернул дочерний текст самой кнопки. Клик по вычисленному центру не запустил полёт, поэтому причина пока не подтверждена как дефект раскладки.

### 0.17.247 — клавиатура принадлежит активной сцене планеты

Обработчик космической кабины больше не перехватывает клавиши, когда текущая сцена сессии — First Planet. RED в Edge с двумя пилотами: Enter в меню Orbis отменял действие кнопки и не запускал полёт. GREEN: оба пилота выбрали корабль с Enter, увидели маркеры; A нажал Enter на кнопке вылета, восстановил полёт, а B остался на Orbis и увидел исчезновение маркера. Проба использует штатную клавиатуру и тестовый вход в сцену с сохранённой позой кабины. Физический маршрут из Warp, переход Tower → поверхность и проблема указателя в 800×480 остаются открыты.

- NET-2, физический маршрут Orbis на 0.17.247: два Edge-пилота вошли в ONI CSS, A вылетел и обычным Warp прыгнул в сектор Orbis (−39,29), B остался в станции. Показано отдельное положение пилотов и отсутствие чужих маркеров. Стенд с одной продольной тягой промахнулся: рядом с целью корабль был в (0, 0, −244,69), фактические координаты ворот (−78,05, −46,83, −273,47). Пропуск входа при таком подходе ожидаем. Это не подтверждает поломку посадки. Следующий шаг — реальными A/D, C/Space, W/S подвести корабль к фактическим воротам в радиус 14 м, проверить вход и вылет. Пробный прямой маршрут не добавлен в CI.

- NET-2, физический маршрут Orbis на 0.17.247, Edge PASS 5/5. A вылетел из ONI CSS, совершил прыжок Warp в (−39,29), клавишами A/D, C/Space и W/S подошёл к фактическим воротам, вошёл в атмосферу и нажал Enter на кнопке вылета. После восстановления кабины B остался подключённым на станции без маркера A. Повтор: BCM_NET_QA_ORBIS_ROUTE=1 и MINISIM_QA_CHILD=scripts/net-two-pilots-probe.mjs при запуске scripts/minisim-standalone-qa.mjs. Используется локальный ретранслятор и штатный QA-флаг отключения урона Warp. Оба пилота с полным маршрутом до Orbis одновременно, мышь 800×480 и физический переход Tower → поверхность остаются за рамками этой проверки.

- NET-2, мышь Orbis в Edge 800×480: выяснилось, что тестовый вход пропускал освобождение указателя из кабины. Штатный вход уже освобождает его. После добавления того же освобождения в стенд два пилота выбрали корабли обычными кликами, увидели маркеры, A нажал мышью «Взлёт в космос» и вернулся в кабину, B остался на Orbis без маркера A. При этих условиях перекрытие кнопок больше не воспроизводится. Это исправление пробы, версия 0.17.247 сохраняется. Полный обычный путь Tower → поверхность ещё не пройден.

- NET-2, полный двухпилотный маршрут Orbis на 0.17.247, Edge 800×480, PASS 7/7. Каждый пилот независимо вылетел с ONI CSS, прошёл Warp, обычными клавишами подошёл к смещённым воротам и вошёл в атмосферу. На Orbis оба увидели маркеры в комнате planet-orbis--39-29-776636311. A нажал кнопку вылета мышью, вернулся в кабину, а B сам остался в прежней комнате и увидел исчезновение маркера. Ретранслятор локальный, урон в Warp выключен штатным флагом QA. Проба не подменяет посадку вызовом обработчика и не телепортирует корабли. Переход Tower → поверхность по полному маршруту остаётся открытым.

- NET-2, Edge, непрерывный сценарий Tower → Twinsun на 0.17.247: два пилота появились в одной Tower; маркер обновился после прыжка. Затем A перешёл на Twinsun, его маркер исчез в Tower, B остался в башне. После входа B оба увидели маркеры на планете. Закрытие A убрало маркер без смены комнаты B. Полный сценарий включён в CI. Стенд входит в Tower через игровой API и вызывает штатное событие посадки. Прохождение 46 уровней от верхней двери до площадки ещё не проверялось.

### 0.17.248 — кабина защищает от жары Twinsun

Урон экипажу от жары прекращается в момент посадки в транспорт. Накопленный жар продолжает спадать, на открытом воздухе по-прежнему действует прежний порог. RED: 517 мс повреждающего воздействия после посадки. GREEN: 0 мс, пока накопленный жар выше 75. Правила планет 11/11. В Edge на пересобранном First Planet пилот подошёл к транспорту в тестовой точке и сел клавишей F: 250 мс воздействия пешком, 0 мс в кабине, жар 95,8. Браузерный стенд считал вызовы существующего интерфейса общего здоровья. Пересадка с сохранением модели корабля и проблема падения при посадке остаются открыты. Сайт не обновлялся.

### 0.17.249 — посадка в высокий корабль на Twinsun

Корабль доступен для посадки сразу после появления в сцене. Ранее Jetjet уже рисовался, но обработчик посадки возвращал false до завершения загрузки остальных моделей. При посадке в высокий корабль включается полёт и сбрасывается скорость пилота. Наземные машины продолжают начинать на земле. Edge с реальной сборкой: Jetjet на высоте 14,2 м, посадка false → true; полёт включён, высота 14,8 м совпала до и после 30 тиков без ввода, вертикальная скорость 0. Стенд поставил пилота рядом и вызвал игровой обработчик посадки. Связанные тесты 38/38, First Planet пересобран. Полный подход пешком, клавиша F у высокого корабля и сохранение выбранной модели после возврата в космос остаются отдельно открытыми.

### 0.17.250 — поздняя загрузка стартового корабля больше не сбрасывает пересадку

Обновление базовой модели меняет только её меши. Если пилот уже пересел в другой корабль, его корпус остаётся на месте, управление и режим полёта сохраняются. RED Edge: после повторной загрузки базовой модели Jetjet выбрасывал пилота пешком, высота в пробе упала с 11,7 до 2,6 м. GREEN: пилот остался в Jetjet, один видимый корпус, высота 14,8 м и вертикальная скорость 0. Проверка использует настоящий GLB и обработчик посадки, затем запускает обновление базового корабля из стенда. Повтор через MINISIM_QA_CHILD=scripts/twinsun-boarded-reload-probe.mjs. Связанные тесты 38/38, First Planet пересобран. Перенос личности корабля из планеты в космос остаётся открытым.

### 0.17.251 — подсказка посадки уходит с экрана

На поверхностях First Planet подсказка посадки появляется при подходе к доступному транспорту и исчезает через 4,5 секунды. После отхода и повторного подхода появляется снова. Для припаркованных кораблей используется фактическая дистанция посадки. RED: подсказка оставалась после 6 секунд. GREEN: тест проверяет появление, исчезновение и возвращение; связанные тесты 18/18. Edge на Twinsun подтвердил все три состояния для байка в пересобранном First Planet. Камера и радиус посадки не менялись. Сайт не обновлялся.

### 0.17.252 — отдельная отделка внутри Ring

Закрытые ячейки Ring снова используют плитку своей темы. Три изображения владельца остались на задниках открытых арен. Edge standalone, 1280×720, команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/ring-comic-separation-probe.mjs node scripts/minisim-standalone-qa.mjs. RED: «The enclosed cell must use its own wall texture», на стене было ring-comic-4.webp (1024×580). GREEN: та же видимая стена использует ring-tile-5-back (64×64), три задника по-прежнему загружаются, движение с клавиатуры и выход работают. Повтор с RING_QA_FALLBACK=1 и тремя ответами 404 тоже PASS. Выборка открытой арены: 181 вызов отрисовки и 15 234 треугольника. Набор ring-frontier-visuals/ring-menu-controls/ring-panels: 12/20 как на чистом 0.17.251, так и после правки. Сцена внешнего кольца из кабины и блокировка у первой бочки остаются открытыми. Для входа стенд размещает корабль у маяка и использует QA-переход к арене. Сайт не обновлялся.

### 0.17.253 — свободное место при появлении в Ring

Стартовая ячейка и площадки люков резервируют свободное место для двух пилотов. Раньше генератор проверял маршрут между дверями, но мог поставить ящик в точку появления либо бочку в место второго пилота. RED на seed 4: «Ring entry overlaps a solid tile at 9». Seed 11 содержит бочку в точке второго пилота у люка. GREEN: на обоих seed свободны обе позиции и вертикальный старт прыжка. Команда: node --test --test-name-pattern 'both pilot arrival|Physical panel witness|every panel can' scripts/ring-panels.test.mjs, 3/3. В Edge отдельная проба подставила seed 4 в генератор первой ячейки. Пилот обычными клавишами прошёл от x=420 до x=428,28 и появился за дверью на x=412,60 в следующей ячейке. Это воспроизведение зажатой точки появления, а исходный seed бочки из сессии владельца неизвестен. Блокировку после прыжка на первой бочке владельца и вид внешнего кольца из кабины ещё нужно проверить. Сайт не обновлялся.

### 0.17.254 — камень, лёд и лава на верхних гранях Tower

Каменные площадки и верхний ярус получили отдельную кладку, на льду видны грани и светлые трещины, у лавы и раскалённого камня разные швы. Технический настил остался у подъёмника. Используется прежний бюджет в одну общую текстуру 128×128 на тип поверхности. Боковые грани, формы и физика платформ прежние. Edge, настоящая сцена и seed 12345: RED «platform top still uses industrial tread», GREEN пять разных каменных, ледяных и лавовых покрытий плюс отдельный настил подъёмника, ноль браузерных ошибок. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/tower-surface-probe.mjs node scripts/minisim-standalone-qa.mjs. Кадр проверки: 43 вызова отрисовки, 728 треугольников, 15 текстур в памяти рендера. Тесты tower-version, tower-top-cap и tower-jump: 38/39, проверка PHP-кэша не запустилась из-за spawnSync php ENOENT. Стены горных спусков, лаги и управление после полного спуска остаются открытыми. Сайт не обновлялся.

### 0.17.255 — скальные маршруты Opus и Fable

На Opus за платформами снежная скала, на Fable тёмная. Скала сужается к вершине и расширяется ниже игрового маршрута. Каменные и ледяные уступы используют соответствующий материал и на боковых гранях. Площадки, двери и коллизии маршрута прежние. Twinsun сохраняет башню и обе её крышки. Edge, seed 12345, scripts/tower-surface-probe.mjs через standalone: RED «opus still shows the ordinary cylindrical Tower», радиус 8,4 м и две крышки. GREEN обе скалы используют собственные материалы, радиусы 5,01–25,24 м вместе с подножием, верхняя и нижняя крышки цилиндра отсутствуют. В кадре Opus 41 → 40 вызовов, 724 → 1 588 треугольников, 13 → 6 текстур в памяти рендера. Tower top cap 1/1. Проверка запускала игровой подъём из API и снимала основание. Полный спуск, задержки и передача управления поверхности остаются открытыми. Сайт не обновлялся.

### 0.17.256 — управление сразу после спуска Tower

Штатный переход Tower отмечает способ прибытия. После показа поверхности First Planet принимает управление без повторного Start. При скрытой предзагрузке поверхность не реагирует на Escape. RED в Edge на 0.17.255: после загрузки обеих сцен оставался экран входа на Twinsun, ожидание сетевого присутствия истекло через 30 с. GREEN: два независимых пилота видят движение в Tower, A переходит на Twinsun без Start, B остаётся в Tower, затем тоже переходит. Оба видят маркеры. Обычная W двигает A сразу после перехода, смещение более 0,25 м появляется и на экране B. Отключение A убирает его маркер. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/net-tower-two-pilots-probe.mjs node scripts/minisim-standalone-qa.mjs. Тесты переходов и взлёта Orbis 10/10. First Planet пересобран npm run build:wordpress. Браузерная проба нажимает обычные клавиши в обоих мирах и вызывает штатное событие прибытия, полный спуск по 46 уровням и время каждого кадра не проверены. Сайт не обновлялся.

### 0.17.257 — предзагрузка без второго рендера во время спуска

Tower заранее загружает JS и CSS поверхности, а создаёт сцену First Planet под экраном прибытия. RED Edge, реальный вход и выбор одиночного режима: «First Planet must not create a second WebGL scene during descent», обнаружен второй canvas. GREEN: пакет подгружен, скрытой сцены во время спуска нет, после штатного события прибытия поверхность открывается. Первые 6 секунд в этом стенде: 17 → 26 и 31 кадров в двух повторах, p95 интервала кадров 983 → 367 и 283 мс. Это замер локального Edge, абсолютная частота всё ещё низка. Первый прогон handoff вышел за 60 с. Повтор в пределах 145 с прошёл с обоими событиями штатной посадки. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/tower-preload-frame-probe.mjs node scripts/minisim-standalone-qa.mjs. Контракты Tower preload и Orbis takeoff 9/9. В старом наборе minisim-012-local-transitions те же 3 из 12 ошибок, что и на чистом 0.17.256. Спуск всех уровней обычным вводом и задержка холодной посадки на железе владельца остаются открытыми. Сайт не обновлялся.

### 0.17.258 — после пересадки в космос возвращается фактический корабль

При посадке First Planet запоминает семейство и пару моделей фактического корабля. При возврате в космос Mini-Sim восстанавливает эту модель из каталога и прежнюю точку возврата. Следующая посадка берёт ту же пару из выбора экипажа. RED в Edge: «the return snapshot must remember the boarded Jetjet», после посадки в снимке остался calico-evac. GREEN: Jetjet на высоте 14,2 м записался как jetjet с jetjet_blue_flight.glb. После перезагрузки Edge получил этот GLB и подтвердил активный меш кабины Jetjet. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/twinsun-ship-return-probe.mjs node scripts/minisim-standalone-qa.mjs. Переходы и Orbis 9/9. First Planet пересобран npm run build:wordpress. В пробе старт полёта обычный, подход к кораблю и поза возврата подготовлены стендом, использованы реальный обработчик посадки и восстановление снимка. Полный маршрут через верх Tower и переход с другим кораблём в сетевой сессии остаются открытыми. Сайт не обновлялся.

### 0.17.259 — NET-2 проверяет физический финиш Tower у двух пилотов

Edge 800×480, независимые сессии, локальный ретранслятор. Оба пилота видят друг друга после обычного входа в меню спуска, маркер повторяет прыжок. Стенд ставит каждого по очереди чуть выше настоящей нижней площадки. Движок сам обрабатывает падение и столкновение, завершает спуск и отправляет bcm:tower:planet-ready. В отличие от прежнего сценария, для Twinsun тест больше не отправляет это событие вручную. A выходит, B остаётся в Tower и перестаёт видеть A. После выхода B оба получают маркеры на Twinsun без дополнительного Start. Клавиша W у A двигает его маркер на экране B, отключение A его убирает. PASS с BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/net-tower-two-pilots-probe.mjs node scripts/minisim-standalone-qa.mjs, этот же сценарий уже вызывается в CI. Проверки переходов, предзагрузки и Orbis 11/11. Первый запуск застопорился на скрытой кнопке экипажа, ожидание теперь принимает и видимый старт, и уже запущенный полёт. Сорок пять пролётов до последней площадки стенд пропускает. Полный путь Warp → Orbis → вылет проверен отдельно на 0.17.247, в эту смену браузером не повторялся. Сайт не обновлялся.

### 0.17.260 — комикс на внешней стороне Ring

Лист из шести выбирается по seed астероида и виден из кабины на внешней стене над золотым входом. Проём свободен. У внутренних ячеек свои плитки, у игровых арен отдельные рисованные задники. Браузер загружает один WebP на вход вместо трёх для арен. Внешний лист добавляет один меш и два треугольника. RED «The cockpit scene must contain the outer Ring comic». GREEN Edge: вид снаружи подтвердил лист 1024×580 над кольцом, внутри работает ходьба и выход, арена сохранила 181 вызов и 15 234 треугольника в выборке. При ответе 404 лист скрывается, вход и выход работают. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/ring-comic-separation-probe.mjs node scripts/minisim-standalone-qa.mjs, повтор с RING_QA_FALLBACK=1. Тесты астероида 14/14. Стенд ставит камеру снаружи и корабль у входа. Полный подход из Warp здесь не проверялся.

Повтор NET-2 Warp → Orbis в Edge 800×480 на 0.17.259: 5 проверок прошли. A долетел обычным управлением, B оставался на станции. На втором вылете B открыл карту, но браузерный клик сектора истёк через 45 секунд при RTT около 2 с. Этот прогон не подтвердил повторную встречу и взлёт. Следующий повтор запускать отдельно от проверок Ring, с наблюдением видимого состояния карты. Сайт не обновлялся.

### NET-2 — повтор Orbis на 0.17.260

Изолированный прогон Edge 800×480 на ce3521ae, PASS 7/7. Оба пилота независимо вылетели с ONI CSS, прошли Warp по обычным кнопкам и клавишами вошли в атмосферу Orbis. На поверхности у каждого появился маркер второго пилота в комнате planet-orbis--39-29-776636311. Клик A по «Взлёт в космос» вернул его в полёт. B остался в своей комнате, маркер A исчез. Команда: BCM_QA_BROWSER_CHANNEL=msedge BCM_NET_QA_ORBIS_ROUTE=1 MINISIM_QA_CHILD=scripts/net-two-pilots-probe.mjs node scripts/minisim-standalone-qa.mjs. Локальный ретранслятор и флаг отключения урона в Warp. Прямое прибытие использует корабль из кабины, меню выбора корабля в этом маршруте не появляется. Открыты полный спуск Tower и сценарий SupaFlex с обычным вводом.

Сетевой job GitHub Actions отдельно зелёный на [0.17.259](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/49109326187/job/151065212872) и [0.17.260](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/49110431781/job/151068681951). Это штатные сетевые пробы, полный маршрут на Orbis выше проверен локально. Во всём браузерном workflow остаются ошибки других сценариев. Версия без изменения.

### 0.17.261 — крабы наклоняются по склону Twinsun

До правки Edge показал полный цикл краба, но кадр на склоне показал вертикальный панцирь и ноги, уходящие в склон. Корпус с кристаллом теперь ориентируется по наклону реального рельефа в той же точке, поверх этого сохраняются движения ног, клешней и закапывание. Edge seed 7: 35/35, включая наклон более 6,9° на склоне, бег, закапывание на 2,53 м, выход на поверхность, захват обычной E и сохранение. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/first-planet-crab-house.qa.mjs node scripts/minisim-standalone-qa.mjs. Базовые контракты краба 15/15. First Planet пересобран npm run build:wordpress. Стенд ставит пилота возле квестовых точек и ускоряет штатные тики. Индивидуальная постановка всех лап и взаимодействие с отдельными ракушками ещё открыты. Сайт не обновлялся.

- 2026-12-13 16:50 liaison-hourly (смена связного): origin/main = e4b86a97 (0.17.261). Новое за 3 ч: a1a36ca4, 4a2c8795, f350ba9e, 8c3d334c, ce3521ae, 525d978f, e4b86a97 (Tower, Twinsun, Ring, сеть). Ослаблений не нашёл: в tower-transition-preload.test.mjs ожидание дополнено assetsOnly, в ring-comic-separation-probe.mjs проверки трёх комиксов в арене заменены проверками внешнего комикса у входа. CI: Package, UI Layer и Tower зелёные на всех. Regression КРАСНЫЙ с ce3521ae (0.17.260) и на e4b86a97: падает Asset consumer inventory gate, ring-comic-1..6.webp не зарегистрированы в ASSET_CONSUMERS.json (потребитель переехал из ring-platformer.js в asteroid-maze-location.js). На f350ba9e и 8c3d334c regression оборван сигналом shutdown раннера. Standalone browser QA красный. Dr GPT и Dr Grok: во встроенном браузере нет входа, оба чата просят войти. Пароли не вводил, ничего не отправлено. Dr Fable снят с 12.12.
- 2026-12-13 17:05 — Claude — локальный main сведён с GitHub (был ahead 5 / behind 325, конфликт только в этом журнале, строки обеих сторон сохранены, 075b31b1); связной: раз в 15 мин, fetch+merge в начале смены, push в конце, без отложенных коммитов; заведена первая страница mini-sim/NOW.md.
- 2026-12-13 17:25 — Claude — найдено незакоммиченное у Sol в G:/BCM4StarAtlas-net (13.12 14:52): BUG-083, соло-пилот сохраняет геймпад при входе в трюм (hull-dive.js + строки подсказок mini-sim.js). На текущий main не накладывается. Выложено: mini-sim/wip/2026-12-13-sol-bug083-solo-pad.diff. Передано Dr GPT. Правило в AUTOPILOT_SOL.md: незаконченное — в mini-sim/wip/, не на компьютере.
- 2026-12-13 17:55 — Claude — BUG-083 (соло): правка Sol из локальной копии перенесена в main, тест scripts/hull-dive-solo-pad.test.mjs до 2/3 (solo: [null,"pad"]) → после 3/3; wip-файл удалён. Строки подсказок трюма из той же правки на текущий mini-sim.js не легли — не переносились. Dr GPT за две попытки до записи не дошёл (короткий бюджет ответа).
- 2026-12-13 17:05 liaison: новое f17b9ffa, 931b0d77, 9e011a41 (BUG-083 соло-пад, тест hull-dive-solo-pad 3/3 зелёный локально, ассерты не ослаблены; CI UI/Tower/Package зелёные, regression красный только Asset consumer gate ring-comic-1..6.webp, standalone в очереди). Вход в ChatGPT во встроенном браузере восстановлен. Dr GPT (чат «Помощь с Claude Opus», 6b1eb305) закончил прошлый ответ без коммита по Orbis — отправлено «доведи до коммита»: управление и ориентация после прибытия, кнопка вылета, тест, коммит в main. GPT думает.
- 2026-12-13 17:25 liaison: daa9d3c3 только арт-архив; Dr GPT ответил без коммита по Orbis — отправлены файлы и строки (sphere-scene.ts:515 settleNose для arrivalShip, orbis.ts:415 guard вылета, кейс в orbis-takeoff.test.mjs), GPT пишет.
- 2026-12-13 17:25 — Dr GPT — Orbis: входящий GLB через settleNose перед поворотом +Z; тест callback с вертикальным fixture RED (вертикальный корпус) → GREEN (горизонтальный, правильная ось, прикреплён). Добавлены ассерты движения на реальном enterAtmosphere в orbis-level.test.mjs (CI не проверен). Вылет/обычный ввод на живой сцене не подтверждены; NOW открыт. Версия не менялась.
- 2026-12-13 17:35 liaison: e3bddd2f (GPT, Orbis settleNose для корабля прибытия) проверен — дифф без ослаблений, orbis-takeoff+orbis-level 29/29 PASS, CI Package/Tower зелёные, regression красный только старый Asset consumer gate ring-comic-1..6.webp. GPT получил следующий пункт: вылет в космос с корабля прибытия Orbis (тест RED→GREEN, телефон+геймпад), затем ring-comic в ASSET_CONSUMERS.json.
- 2026-12-13 17:35 — Dr GPT — Orbis takeoff: RED stale surface hull → GREEN actual arrival id/file, parked, crew, colony, location, duplicate return guard (исполнен fixture реального callback/loader/save в JS). Сохранение корпуса из контекста атмосферного входа, регистрация live через layout effect; Start фокусирует вылет, A/Start подтверждает, B отменяет, обычный A стреляет; кнопка ≥44px вверху HUD. Добавлен browser probe 375×812/tap и pad Start/A, не запускался; CI не проверен, NOW открыт. Версия не менялась.
- 2026-12-13 17:50 liaison: 4c62a538 (GPT, Orbis вылет с корабля прибытия + подтверждение с пада/геймпада) проверен — дифф без ослаблений (ассерт усилен, +12 ассертов), orbis-takeoff 9/9 PASS локально, CI UI/Package/Tower зелёные, regression красный только Asset consumer gate ring-comic-1..6.webp. GPT получил пункт: регистрация ring-comic в ASSET_CONSUMERS.json (exit 0 minisim-asset-consumers). Пробы телефона/геймпада вылета GPT добавил, но не запускал — следующим пунктом.
- 2026-12-13 17:50 — Dr GPT — Asset consumer gate: RING-EXTERIOR-COMICS, 6 exact paths + 2 runtime anchors asteroid-maze-location.js, existing groups unchanged. Actual inspect() with 6 tracked paths and actual consumer: RED unregistered=6 → GREEN consumer=6, unregistered=0, errors=0. Full node gate unavailable here (GitHub DNS blocked in local runtime); CI/whole repository verification pending. Version unchanged.
- 2026-12-13 18:20 liaison-hourly: a0463f4c (ring-comic в ASSET_CONSUMERS) — asset gate exit 0, CI regression отменён раннером. Проба orbis-takeoff на свежем wp-dist: FAIL 10/11 — кнопка «Взлёт в космос» на 375×812 высотой 38,5 px (<40), остальное PASS; корабль прибытия в кадре похож на бокс. GPT: Twinsun, два корабля при посадке (без mini-sim.js/hull-dive.js, окно Sol). Grok без входа.
- 2026-12-13 18:05 — Dr GPT — WORK LOCK Twinsun player hull (first-planet island scene + scripts; mini-sim.js/hull-dive.js reserved Sol). Дисмонт после пересадки: actual B становится base hull, starter A освобождён; berth удалён, поздняя flight-модель маршрутизируется к B, старые menu loads блокируются. Реальная frame-ветка на fixture: RED visible A+B, owner A → GREEN visible B, owner B, 0 berth, 1 release, правильные файлы, hidden flight. Browser/CI не запускались; NOW открыт. Space transfer mini-sim.js 8240: chosenFlight выбирает catalog default вместо transfer.file при совпадении id; Sol должен сохранить точный вариант и parkedFile при пересадке (файл не трогал). Версия неизменна; WORK LOCK released.
- 2026-12-13 18:30 liaison: 0f8bc190 (GPT, Twinsun: убран дубль корабля после посадки) — twinsun-player-hull 1/1, bboy-hall 27/27 PASS, CI идёт. Для Sol от GPT: mini-sim.js:8240 — сохранять transfer.file/parkedFile при пересадке. GPT: кнопка вылета Orbis на телефоне ≥44 px.
- 2026-12-13 — Dr GPT — WORK LOCK Orbis takeoff phone (sphere-world + tests/probe; mini-sim.js/hull-dive.js reserved Sol). Причина: Planet Lab html font 14px, min-h-11 = 2.75rem = 38.5px. RED 38.5 → GREEN explicit 44 CSS px, font 12px; тест root 12/14/16. Browser threshold 44, rect/root font + overlap с touch controls; обнаружен несуществующий fixture mesh/ships/calico/flight.glb, исправлен на реальный catalog flight medium/calico_evac_v1/calico_evac.glb (Git tree подтверждён), добавлена проверка HTTP response на phone/pad. Это исправление пробы, не доказательство загрузки GLTF на сайте. Browser re-run/CI pending; NOW открыт, версия без изменений, WORK LOCK released.
- 2026-12-13 18:40 liaison: 51135abd (GPT, Orbis кнопка вылета 44 px + настоящий GLB Calico в пробе) — orbis-takeoff.test 10/10, wp-dist пересобран, браузерная проба orbis-takeoff.mjs PASS 14/14 (телефон 375×812 ≥44 px без перекрытия стика, GLB 200, тап/Start→A, page errors 0); CI Tower/Package зелёные, regression шёл. GPT дан Warp: смена направления вращения трубы между прыжками (deep-space-warp.js, красный тест по состоянию). Sol работает в BCM4StarAtlas-net (hull-dive.js, mini-sim.js незакоммичены, окно до 20:45).
- 2026-12-13 — Dr GPT — WORK LOCK Warp axial roll (deep-space-warp.js + warp-visual-tiers.test.mjs; mini-sim.js/hull-dive.js reserved Sol). RED two real showTube launches Class I→II: seam delta 0.4637, 0.1596 rad (same sign); GREEN 0.4551, -0.1609 rad, 0 reversed frames each over 60 updates. Axial roll independent of material flow, wobble 0.20 rad at 0.8 rad/s clock, fallback counter without session. Existing source assertion updated to enforce separated axial/flow, no assertions removed. Tested source fixture with full launch/actual update prefix/render geometry, not full browser. Orbis closed per Claude 10/10 node, build exit 0, 14/14 msedge. Warp visual browser/CI pending, NOW updated, version unchanged; WORK LOCK released.
- 2026-12-13 18:50 liaison: 413da813 (GPT, Warp axial roll отделён от flowDirection, качка на state.elapsed) — дифф принят, удалённый ассерт "tubeRoll * flowDirection" заменён тестом реального угла (прыжок 2: +9,14° → −9,22°, 0/60 обратных кадров). warp-visual-tiers локально 9/4: те же 4 теста (#2,#3,#6,#9) падали и на 413da813^ (8/4) — не регрессия коммита. CI: UI Layer/Package/Tower зелёные, regression оборван остановкой раннера (exit 143). Поручено GPT: честно вернуть warp-visual-tiers в зелёный (mini-sim.js/hull-dive.js не трогать — окно Sol).
- 2026-12-13 — Dr GPT — WORK LOCK warp-visual-tiers tests only (Sol files untouched). RED 9/4; replaced stale view selector, shared hazard geometry/collision, live/fallback map layers and click selection, pointer/key guard checks with actual runtime functions. JS fixture runner 13/13 PASS; full node --test/CI pending.  Version unchanged; WORK LOCK released.

### 0.17.262 — точный корпус при пересадке в космосе и проверка BUG-083

При пересадке у причала активный корабль теперь сохраняет точные файлы лётной и припаркованной моделей и параметры семейства, включая посты экипажа. RED: лётный синий Jetjet отрисовывался, но публикация выбора возвращала чёрную пару. GREEN: обработчик передаёт синий GLB в рендер, публикует обе синие формы и оставляет посты пилота и навигатора. Команда: node --test --test-name-pattern 'exact boarded hull variant' scripts/ship-hull-states.test.mjs, 1/1. Браузерный перелёт с пересадкой у причала остаётся открытым.

Правка привязки соло-геймпада уже была опубликована в 9e011a41. На свежем main добавил проверку Edge 800×480 с имитацией стандартного контроллера. RED на 0.17.261: тяга 0 после входа в двухместный трюм. GREEN: тяга выше 0,12, LB освобождает штурвал, стик сдвигает P1 более чем на 0,45 м, R3 закрывает трюм. Подсказка теперь поясняет переключение. BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/hold-solo-pad-probe.mjs node scripts/minisim-standalone-qa.mjs. Тесты геймпада 6/6. Физический контроллер и назначение устройств для двух игроков отдельно не проверены. Сайт не обновлялся.

### 0.17.263 — два локальных игрока на стратегической палубе Calico

В Voyage есть переключатель «Локально: 1 игрок / 2 игрока». Вдвоём P1 управляет выбранным членом экипажа, P2 получает другого. Клавиатура P1 + геймпад P2, два геймпада, одиночный геймпад. Для клавиатуры P1 использует WASD после выбора Crew и включения управления, P2 — стрелки с фокусом на палубе. Маркеры P1/P2 видны на игровом плане. Переборки и маршруты продолжают ограничивать движение, отключение контроллера освобождает только его пост. Браузерный Edge: обычный вход через кабину, включение режима в меню, независимое перемещение двух Crew и отключение P2. Геймпады имитированы стандартным Gamepad API. Node: calico-voyage-core, calico-autonomous-crew и calico-hazard-routing, 34/34. Повтор: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/calico-local-coop-probe.mjs node scripts/minisim-standalone-qa.mjs. Проба подключена к CI. Выбор состава и устройств для всех локаций и второй независимый набор стратегических команд остаются открытыми. Сайт не обновлялся.
- 2026-12-13 22:05 liaison — main 2e291809 синхронизирован (merge origin/main). Новые 2944bf91 (0.17.262, точный вариант корпуса при стыковке) и 2e291809 (0.17.263, два локальных игрока Calico): ассерты не удалены, добавлены проба hold-solo-pad и calico-local-coop, тесты дополнены; CI UI Layer/Tower/Package PASS, Regression checks — обрыв раннера (shutdown signal, exit 143), не падение тестов; standalone QA in_progress. Dr GPT: chatgpt.com во встроенном браузере открылся без входа («Войти»), сообщение НЕ отправлено — нужен вход владельца в панели браузера, GPT стоит.


### 0.17.264 — независимые приказы мышью и геймпадом на Calico

В локальной игре вдвоём правый стик двигает отдельный курсор P2, A отправляет его Crew в подсвеченный отсек. P1 продолжает отдавать приказы мышью. У каждого свой Crew и маршрут через существующие переборки. Edge подтвердил разные одновременные приказы после штатного входа через кабину: P1 отправил навигатора в медотсек, P2 отправил пилота в грузовой. После отключения P2 курсор исчез, выданный приказ сохранился. Одиночный геймпад, клавиатура с геймпадом и два стандартных имитированных контроллера проверены тем же сценарием. Команда: BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/calico-local-coop-probe.mjs node scripts/minisim-standalone-qa.mjs. Тесты логики 34/34. Две физические мыши, реальный геймпад и выдача P2 приказов ремонта или спасения остаются открытыми. Сайт не обновлялся.
- 2026-12-13 22:30 — Claude — починка своей BUG-083 (9e011a41): readAssignedGamepads обращался к window без проверки, hold-repair-state «real input functions» падал (пад null). Защита typeof window; hold-repair-state + hull-dive-solo-pad 15/15.
- 2026-12-13 22:20 liaison — main 43873420 синхронизирован. Новые 345d4e16 (0.17.264, независимые приказы P2 геймпадом на Calico, проба calico-local-coop дополнена, ассерты не удалены) и 43873420 (Claude, typeof window в BUG-083 соло-пад, hull-dive.js 1 строка). CI: UI Layer/Tower/Package PASS, Regression checks — снова обрыв раннера (shutdown signal, cancelled), standalone in_progress. Dr GPT: chatgpt.com во встроенном браузере опять без входа («Войти», Not signed in) — сообщение НЕ отправлено, GPT стоит. ВЛАДЕЛЬЦУ: войти в ChatGPT в панели браузера Claude.
- 2026-12-13 22:45 — Claude — критика владельца: трюм и Calico до сих пор меню Voyager, нет корпуса, экипажа в сцене, ящиков, построек, еды, постов. В NOW.md — главный приоритет «живой корабль изнутри» с порядком шагов; Sol и GPT переключены.
- 2026-12-13 22:37 liaison — main 440de12d синхронизирован (нового кода нет, только docs NOW.md: главный приоритет «живой корабль изнутри»). CI 43873420: UI/Tower/Package PASS; regression — обрыв раннера (shutdown signal); standalone красные SupaFlex real-input, Warp rock grid budget, island — без связи с hull-dive правкой, разбор главной сессии. Dr GPT: вход в ChatGPT вернулся; его b6e95754 (warp-visual-tiers) проверен — локально 13/13, текстовые ассерты заменены runtime-проверками → [x]. GPT простаивал с ~18:40; отправлен ШАГ 1 главного приоритета: палуба Calico из GLB корпуса + Crew ходят по приказу (поиск пути через двери, мышь/тап/геймпад, тест по состоянию + браузерная проба). GPT пишет.
- 2026-12-13 22:40 — Dr GPT — WORK LOCK Calico living deck (deck/core, voyage presentation, CSS/tests; hull-dive/protected untouched). Added physical cell BFS and ticks, actual GLB cutaway, same jointed Crew and rig math, primary deck tab, mouse/touch and pad cursor. Old voyage/fit retained. RED Error: physical deck path missing; GREEN path 13 cells, visited 14, sealed door unreachable, independent crew and continuous reorder. JS syntax checked. Browser probe added, not run; precise fit to shell and full voyage simulation synchronization pending (room command forwarded; cell clock separate). Existing tests unchanged; version unchanged; WORK LOCK released.
- 2026-12-13 22:58 liaison — main 97dc32a2 синхронизирован. Коммит Dr GPT 97dc32a2 (живая палуба Calico: GLB корпуса, 3 jointed Crew, BFS через двери): ассерты не удалены, calico-living-deck.test 1/1 PASS; браузерная проба запущена локально через minisim-standalone-qa (Edge) — PASS mouse и 375x812 tap, Crew 3, page errors 0. CI: UI/Tower/Package/Network PASS, regression — снова обрыв раннера (shutdown signal, exit 143, fail 0 до обрыва). Кадр: палуба всё ещё в модальном окне поверх старого экрана, отсеки — белые плиты поверх корпуса, Crew — точки ~8 px, пропсов нет → шаг 1 не принят. GPT отправлена доводка шага 1: полноэкранная сцена, материалы, камера/размер Crew, пропсы из GLB, проба в CI с ассертами по вьюпорту/размеру Crew. GPT пишет.
- 2026-12-13 22:55 — Dr GPT — WORK LOCK Calico fullscreen presentation/QA. Original probe Claude mouse+phone PASS; owner visual issues acknowledged. Primary nonmodal viewport, legacy modal menu on button, Start focus/A open, dark contiguous deck inside lower cut, low walls, order-only grid, adaptive projected Crew scale + roles, 12 actual GLB props across six rooms (terminal/bench/crate, not purpose-built beds), blocked prop cells. RED Error: missing actual deck furnishings; GREEN 12 props and reachable room paths + scale function. Original core test retained; legacy browser probes now enter menu explicitly, no assertions removed. New browser probe checks viewport, :modal, projected frame >=24px, furnishings, desktop/phone screenshots and menu input; workflow registered. Full browser/Node/CI not run here. Exact appearance still open. Version unchanged; WORK LOCK released.
- 2026-12-13 23:12 liaison — main 031c60aa синхронизирован. Коммит Dr GPT 031c60aa (полноэкранная живая палуба Calico, Crew 30+ px, 12 GLB-пропсов, проба в CI): ассерты не удалены (старые пробы — явный клик «Рейс / меню»), calico-living-deck.test 2/2 PASS; локально minisim-standalone-qa + calico-living-deck-probe (Edge) PASS desktop mouse+Start/A и 375x812 tap, Crew 3 по 44 px, пропсов 12, page errors 0. CI: Network/Tower/Package PASS, regression — обрыв раннера (shutdown signal). Кадр: боковые отсеки выступают за силуэт корпуса, пол светлый с постоянной сеткой, сквозь пол торчат внутренние балки корпуса, пропсы — мелкие квадраты, стены белые → вид шага 1 не принят. GPT отправлены 5 замечаний + ассерты (комнаты внутри bbox корпуса, тёмный пол, grid только при выборе, пропс ≥20 px), затем шаг 2 (ящик несут в руках). GPT пишет.
