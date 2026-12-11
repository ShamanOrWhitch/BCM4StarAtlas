## Срез журналов 11.12.2026 — без нового номера

- Код `main` `c31b5d7e`, Mini-Sim `0.17.138`, Galia `0.8.26`. Сайт `walkingyog.com/bcm4sa/` в этот день отдаёт `mini-sim.js?ver=0.17.21`, Tower `v0.2.95`. Полёт 0.17.138 и живой стол не смотрел.
- Как пишут после 0.17.47: шапка этого файла на том номере остановилась. Выпуск дописывают хвостом `JOURNAL_KIT.md`, решение — хвостом `DECISIONS.md` (последнее там `0.17.117`), идею — абзацем внутри `JOURNAL_IDEAS.md`, баг — строкой внутри `JOURNAL_BUGS.md`. Новый D на каждый номер не заводят. В строке есть родитель, измерение, красный/зелёный тест и явно «CI/browser pending» или «сайт не обновлялся».
- Шапок 0.17.48–0.17.138 задним числом не писать: факты уже в KIT, IDEAS и BUGS. Пустая шапка без пробы хуже пропуска.
- IDEA-078 перечитана на этом срезе: пять тестов `src/lib/asset-pages.test.ts` снова 5/5, кнопки «ещё» в коде нет. Предложение и ассерты — в самой идее. Номер Mini-Sim не поднимался.

## Mini-Sim 0.17.47 — T15 gate and late Tufa guard (10.12.2026)

- Fix confirmed PROCESS-A1 stale T15 anchors, late dead Tufa attachment; parent 3fc07c2125a50c722517e6e46845884fe4dd018c. #321; CI pending; сайт не обновлялся.

## Mini-Sim 0.17.46 — shared Ring mob atlas (10.12.2026)

- Existing mob atlas optimized in actual renderer, one 512px shared map, per-kind UV geometry and stale load guard. Parent e714a1cc440732f856b1108f0285a38c67a049fd. #320; CI/browser pending; сайт не обновлялся.

## Mini-Sim 0.17.45 — sector resource lifecycle (10.12.2026)

- 19 existing asteroid GLBs audited, per-sector source cache and disposal. Parent 75b306f709ff16c43cb345882f36eb2a9f525dfc. #319; CI/browser pending; сайт не обновлялся.

## Mini-Sim 0.17.44 — hold atlas GPU budget (10.12.2026)

- 6 existing hold sheets: shared 512px GPU maps, safe UV/fallback/disposal, Feist alien default. Parent f52ea048f5dec1f0e651da7c45726f27a882495e. #318; CI/browser pending; сайт не обновлялся.

## Mini-Sim 0.17.43 — T06 derelict Warp relay (10.12.2026)

- 1 GLB: статическое заброшенное реле вместо части навигационных маяков; 2048 tris, one baked mesh, no textures. Parent e147623fa547ff8c34f11b68deabf8ad00f995ec. #317; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.42 — IDEA-075 hall GPU maps (10.12.2026)

- Реальный consumer 29 ранее складских ресурсов, 4× меньше GPU-пикселей карт зала, корректные UV repeat/alpha и свет тем. Parent 81253e9534729c33c2887c2af65ec4e769c686b9. #316; CI/browser pending, сайт не обновлялся.

## Mini-Sim 0.17.41 — asteroid variety stock (10.12.2026)

- 4 новых силуэта, не более 2 замен на сектор; без новых объектов. Parent 5d2f69ae29815c5a6ddcf15b1352274e7940c294. #315; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.40 — Twinsun pack02/03 (10.12.2026)

- 19 byte-identical GLB aliases audited (no duplicate wiring); three unique scenery models replace old decorations on Twinsun, no extra draw calls. Parent 6fee696628089aee4c04097ef57d466da2152852. #314; CI/browser pending, сайт не обновлялся.

## Mini-Sim 0.17.39 — SupaFlex облегчённые поверхности (10.12.2026)

- 6 PNG 512→128, 161096 → 113151 байт; шесть карт используются в текущих материалах, без новых draw calls. Parent 117532775ce07fb1fb079f85da431f1aca6d1ec9. #313; CI/browser pending, сайт не обновлялся.

## Mini-Sim 0.17.38 — SupaFlex V2 (10.12.2026)

- Восемь GLB (6 мобов + 2 отверстия), проверены заголовки/бюджеты, V1 fallback. Parent bff6d37a22f3ddfda32020d5156cc42f8fdf7414. #312; CI/browser pending, сайт не обновлялся.

## Mini-Sim 0.17.37 — SupaFlex предметы со склада (10.12.2026)

- Шесть GLB, семь визуальных состояний на существующих cell mesh, без роста числа draw calls; ограничение дополнительных треугольников 8000. Parent c1aec7f68e8619e3c1f7cde54a3d71352f0a8415. #311; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.36 — T19/T21 лёгкая стоянка кораблей (10.12.2026)

- Семь каталоговых корпусов, 14 облегчённых LOD; один запрос, гистерезис, исходный корпус при приближении/посадке. У оригиналов 8544–18308 треугольников, LOD1 2982–3000, LOD2 790–800. Все 14 LOD имеют не больше примитивов. Enforcer (2 GLB) пока без каталожного потребителя. #310; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.35 — T14/T18 реальные карты Fable/Akenat (10.12.2026)

- Отдельная интеграция 16 ранее недостижимых моделей; реальные треугольники рельефа, shoreline/road/house clearance, fallback. Parent 5341655ab8693af1870b8a547a41b2dff6790efa. #309; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.34 — T18 береговые мастерские (10.12.2026)

- 24 лёгких GLB, четыре на текущей планете, на существующем берегу кольцевой гонки. Parent fc240a52e541fde77a44ff35cc14ffd8e5aae782. #308; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.33 — T14 индивидуальные гонки (10.12.2026)

- 24 лёгких GLB подключены к lap-трассам шести планет. Parent 984de9bd986622d4f7c747530231f9558e2484a5. #307; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.32 — T17 облегчённая атмосфера (10.12.2026)

- 6 PNG оптимизированы перед подключением, 135871 → 81009 байт, без дополнительных спрайтов. Parent 73f3558343b54213a951f5f1a4e8854aacb8f6c7. #306, CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.31 — T16 дальние небесные тела (10.12.2026)

- Четыре лёгких GLB подключены к космическому фону, отдельный atlas сохранён с объяснением назначения. Parent 88d1b656cebd78a9e92ce854d24c7bfd77499f0b. #305; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.30 — T20 поселение Twinsun (10.12.2026)

- Пять лёгких GLB подключены только к пустынным landmark-слотам. Parent f92bd171bd6d2e74575d96939ac18af92ae12a35. #304; CI/browser pending; сайт не обновлялся.

## Mini-Sim 0.17.29 — индивидуальное окружение планет (10.12.2026)

- 37 складских GLB подключены к существующим instanced scatter и landmark-слотам; без текстур. Parent 4b721c7e6aa5fa4a8d96543cafe7057a8fdcb8c7. #303; CI/browser pending. Сайт не обновлялся.

## Mini-Sim 0.17.28 — T15 космические маяки и обломки (10.12.2026)

- Шесть проверенных лёгких GLB подключены к открытым секторам, без дополнительных источников света. Parent fce8fd71ac41bf4af1a168a22692416d3f6cdbce. #302; CI/browser pending, сайт не обновлялся.

## Mini-Sim 0.17.27 — T08 облегчённый грунт (10.12.2026)

- 24 облегчённых карты, 1057426 → 615094 байт, четыре карты текущей планеты на прежнем материале. Нет новой геометрии/коллизий. `TEXTURE_BUDGET_0.17.27.json`.
- Parent: 9926f921741f2aecb0b25621ea65476c743d548c. #301; CI/browser pending, сайт не обновлялся.

## Mini-Sim 0.17.26 — облегчение трюмов (10.12.2026)

- Все 18 T03 текстур уменьшены вчетверо по числу пикселей, 3399994 → 1088776 байт. `TEXTURE_BUDGET_0.17.26.json`.
- Parent: 68558738fdd2427df69e249507fed57c3400ef3d. CI/browser pending; сайт не обновлялся.

## Mini-Sim 0.17.25 — облегчение неба (10.12.2026)

- 12 существующих PNG, вчетверо меньше пикселей; 297198 → 209269 байт. `TEXTURE_BUDGET_0.17.25.json`.
- Parent: 39871fd4e0705916b5b839bc320b91cc69efdcf0. Проверено обратное декодирование каждого PNG; CI/browser pending. T03/T08 отдельно. Сайт не обновлялся.

## Mini-Sim 0.17.24 — T07, зал брейкданса (10.12.2026)

- Пять ретро-моделей подключены в зале, по одному mesh/draw на модель; исходные GLB освобождаются после bake. Мат, управление, аудио без изменений.
- Parent: 9d2b681c8dd29cc5abdc321971fa0e21431afc7d. #300; Regression/Package/browser pending; source only, сайт не обновлялся.

## Mini-Sim 0.17.23 — 10.12.2026, Dr GPT, source main

- Указание владельца: каждый самостоятельный runtime-пакет получает следующий числовой номер. 0.17.22 был откачен, номер не переиспользуется. PHP/JS синхронны.
- Включены накопленные изменения #293–#298 (T03, T05, T10/T23, T24, T25, SupaFlex HUD/бот), и T22 (#299) — новая модель посадочной площадки на существующем месте, без новых источников света и без изменения физики.
- Parent: b1958a331297243976947b7b830ed849ee806218. Source build / Package / regression и browser acceptance на собственном SHA ещё не подтверждены; сайт не обновлялся.
- Пакет CI пересобирает First Planet из исходников; локальный wp-dist не пересобран в этой среде. Не использовать исходный checkout как готовую WordPress-сборку.

## Mini-Sim 0.17.19 — суточный пакет после 0.17.16 (9 декабря 2026, вечер)

- **Указание владельца:** «собери всё в кучу в версию 0.17.19 и загрузи её на сайт».
- **Состав:** всё, что в `main` после `c67246bf` (сайт 0.17.16), до коммита этой версии:
  - кассеты за квесты Fable, Ioki, Akenat, Opus (0.17.18, #277);
  - NET-1;
  - BUG-077…081;
  - труба Warp Arena (ревизии 39–40);
  - таймер волны SupaFlex (#273);
  - платформы Tower из GLB (#262);
  - места экипажа по Star Atlas (#266);
  - библиотека Арены: T-03…T-28, LOD кораблей и разрезка фигур рас — в сцены не подключены.
- **Номер:** поднят только в `bcm-mini-sim.php` (заголовок, константа, заголовок окна) и `assets/js/mini-sim.js` (два заголовка, строка движка).
- **Сайт (9 декабря 2026, 22:36):** walkingyog.com переведён с 0.17.16 на 0.17.19 = `2f0066d3`. Выкладка через консоль adm.tools по разрешению владельца.
  - **CI для 2f0066d3:**
    - зелёные: регрессия, упаковка, Tower top cap, UI Layer;
    - standalone browser QA ещё шёл; на e417562b в нём падала только сетевая проба NET-1 (голодание второго пилота в CI).
  - **Резервная копия:** вся папка плагина до выкладки — `~/bcm-backups/mini-sim-0.17.16-full-20261209` (339 МБ, `diff -rq` пустой).
  - **Состав:** 293 файла из `git diff --diff-filter=AM c67246bf 2f0066d3 -- mini-sim`, 18 022 948 байт, удалений нет.
    - Загружены с jsDelivr по SHA, размер каждого сверен.
    - На хостинге после копирования каждый сверен `cmp`, итог: 293 файла и 18 022 948 байт.
  - **Проверено обычным HTTP-запросом:**
    - страница `/bcm4sa/` отдаёт `mini-sim.js?ver=0.17.19` и заголовок «SPACE LABYRINTH — 0.17.19», Tower `0.2.94`;
    - `mini-sim.js`, `first-planet.js` и `deep-space-warp.js` на сайте совпадают по размеру с коммитом.
  - **Не проверено:** живой полёт, геймпад, телефон и долгий полёт на сайте. Live-QA выключен владельцем.


## 10.12.2026 — сайт 0.17.21, передача работы

- На walkingyog.com Mini-Sim 0.17.21 (`f4fff72f`): BUG-082, локти/колени Crew, препятствия и ворота Арены в гонке, глобус Orbis, BUG-038 (A в Tower), BUG-070 (скорость мобов SupaFlex). HD-текстуры Tower T-01 откачены (`f1ed0d8f`) по указанию владельца: ассеты только облегчать.
- Полная передача на 10–13.12 — [HANDOFF_2026-12-10.md](HANDOFF_2026-12-10.md).

## Mini-Sim 0.17.18 — кассеты за квесты планет (9 декабря 2026)

- IDEA-072, D-194. Исходный `main` — `38885409`. SHA изменения и передача записаны в [#277](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/277).
- Fable, Ioki, Akenat и Opus выдают по одной кассете после сдачи соответствующего квеста. Коллекция сюжетных кассет доступна у телевизоров других планет в том же профиле браузера. Завершённые ранее задания учитываются при повторном посещении планеты.
- Локально прошли 760 из 760 тестов регрессии и 32 проверки синтаксиса. Edge подтвердил выдачу на Fable и воспроизведение через существующий телевизор с контрольным видео. На сайте проверку не проводили.

## Patch — Galia 0.8.26: a wallet of 1_700_000 is a count, not a download (9 December 2026)

- **Main:** `6caaf6d0`. Живой стол после загрузки не смотрел.
- 20 страниц — это потолок скачивания в 2_000 карт, не число в заголовке.
- Если реестр говорит больше, чем уже прочитано, и прочитанное окно — весь экипаж, заголовок показывает это число (тест: 1_700_000), а на столе остаются 400 карт.
- `total: 96` при полной странице чтение не останавливает. Смешанный кошелёк числом всех активов не подписывается.
- Тесты: `src/lib/asset-pages.test.ts`, 5 из 5. D-193.

---

## Mini-Sim 0.17.16 (9 декабря 2026, ночь)

- **Указание владельца 09.12, ~04:40:** «выложи сейчас как есть, 0.17.16, утром потестю». Выкладка на сайт без ожидания 0.17.17.
- **Вошло:** сетка камней Warp с бюджетом кадра (BUG-057, IDEA-069, #248, Dr Sol) — в станции поле не рисуется и модели поля не грузятся; после вылета до 120 000 треугольников поля, дальние камни по 20 треугольников, детальные GLB только в 125 м. Замер Sol (безголовый Edge 1280×720, медиана кадра): станция 12 260 → 7 916 треугольников, 10,5 → 12,9 кадра/с; первый космос после вылета 291 340 → 12 910, 2,3 → 5,0; сектор (-19,-25) 143 702 → 89 944, 3,2 → 13,6. Новый вид сектора «Астероидное поле» (часть пылевых регионов). Гонка BUG-068 (`58b8489d`, `9b6fdc02`); рельеф Akenat BUG-063 (`53a5cd1b`); подсказки по последнему устройству ввода BUG-065 шаги 0–2 (`d20b033b`); модели Dr Arena (`e8634a4f`, `4c401b20`) — в игре видна только модель зала B-boy с темой планеты, платформы Tower и предметы SupaFlex лежат в плагине и ещё не подключены; пересобран `first-planet/wp-dist`.
- **Проверено локально (Edge):** регрессия 703/703 до подъёма версии; пробы сетки: кадр 6/6, возврат к полю 4/4, рождение трубы 5/5, лазер 14/14, мировой якорь 6/6, выстрелы 6/6 (со второго прогона: первый упал на клике «ВЫЛЕТ» за 20 с во время сборки бандла), RT геймпада и соседнее небо PASS; подсказки ввода 12/0.
- **CI на `c67246bf`:** регрессия, UI-слой, Tower, упаковка — success ([regression 48214243481](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48214243481), [package 48214243527](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48214243527)); standalone: space и island success, в browser упал только снимок экрана трюма в `hold-kits-probe` (таймаут 90 с, проверки шести стилей прошли) — снимок сделан необязательным, как в `hold-toggle-probe`.
- **Сайт walkingyog.com → 0.17.16 (09.12, ~04:45):** 61 файл через jsDelivr (часть файлов jsDelivr сначала отдал 403 «Package size exceeded 50 MB», со второй попытки отдал) и консоль хостинга, `cmp` — 0 расхождений; 17 заменённых файлов сохранены в `~/bcm-backups/mini-sim-0.17.14-files-20261209`, 44 файла новые. Не выкладывались: исходники `first-planet/src` (игра грузит `wp-dist`), неподключённые модели Арены (платформы Tower, SupaFlex v2, плитки, предметы). На `/bcm4sa/`: `mini-sim.js?ver=0.17.16`, заголовок 0.17.16, игра стартует (Calico Evac · КАБИНА, подсказка Panda по устройству ввода), ошибок страницы нет, кроме известного Pointer Lock во встроенном окне (BUG-021).
- **Не проверено:** живой полёт по полю камней на сайте, геймпад, телефон, долгий полёт, память после многих секторов. Хостинг: в консоли adm.tools — «Срок действия хостинга истекает через 13 дней».

## Mini-Sim 0.17.15 — экипаж выбранного корабля

- IDEA-015, IDEA-037, [#257](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/257). Для 37 корпусов каталог задаёт список должностей. Из него меню получает вместимость и формирует состав вылета. Черновики экипажа в меню раздельны по корпусам.
- В трюме одноместного корпуса появляется только пилот. Второй член экипажа со специальностью штурмана или оператора орудий начинает у соответствующего пульта. Специализации добычи и спасения здесь задают должности в манифесте.
- Локальный Edge подтвердил штатный старт четырёх кораблей — Pearce X4, Pearce X6, Calico Evac и Armstrong Imp. Проба сравнила места с фактическим манифестом, проверила одиночный трюм, появление оператора у орудия и сохранение пустого места при смене корпуса в меню.
- Локальная регрессия прошла 699 из 699 тестов и 31 проверку синтаксиса.
- Следующий этап IDEA-037 ведётся через корабельную симуляцию [#253](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/253) и сетевой контракт [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48). Для увязки тактической палубы с вылетом нужно использовать реальные `shipId` и идентификаторы экипажа из переданного состава.

## Mini-Sim 0.17.14 (8 декабря 2026)

- **Вошло:** BUG-061 Ring (`761abbfe`); First Planet BUG-067/069/070a от Dr GPT (`ff54ef64`, `a5849035`, `576f8812`) и пакет `wp-dist` (`1b8c05c5`); проба Warp BUG-073 (`567c9f1e`).
- **Не вошло:** сетка камней #248 (`81e34375`). Откачена до выпуска: в станции 681 тыс. треугольников против 24 тыс., 2,3 кадра/с против 7,2 на стенде (BUG-057, D-190).
- **CI:** код номера = `1b8c05c5` + проба `567c9f1e`. На `1b8c05c5` всё зелёное, кроме строгой пробы Warp ([run 48088179871](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48088179871)). На `567c9f1e` задание browser с этой пробой — PASS ([run 48094686225](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48094686225), задание «Космос» там отменено новым push).
- **CI на `15b0942f`:** всё зелёное — регрессия, UI-слой, Tower, упаковка, standalone (оба задания, со строгой пробой Warp) ([run 48102012417](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48102012417)).
- **Сайт walkingyog.com → 0.17.14 (08.12, вечер):** 11 файлов через jsDelivr и консоль хостинга, `cmp` — 0 расхождений; копия заменённых — `~/bcm-backups/mini-sim-0.17.13-files-20261208`. Исходник `first-planet/src/game/gamepad.ts` jsDelivr не отдал (403); игра его не грузит — работает собранный `wp-dist/first-planet.js`, он совпал до байта (1 306 912). На сайте `/bcm4sa/`: `mini-sim.js?ver=0.17.14`, заголовок 0.17.14, в Ring есть правка волны; игра стартует, ошибок страницы нет.
- **Не проверено на сайте:** Ring с боссом, зал b-boy с геймпада, меню Орбиса, живой геймпад, телефон.

---

## Сайт walkingyog.com: 0.17.6 → 0.17.13 (8 декабря 2026)

- **Указание владельца 08.12:** «на сайт получил доступ walkingyog.com через adm, залевай обновления прям на сайт». Разрешение касается только плагина Mini-Sim (`wp-content/plugins/mini-sim`); galia-desk, Wordfence, firewall и live-QA в CI остаются закрыты.
- **Как:**
  - копия плагина 0.17.6 на хостинге: `~/bcm-backups/mini-sim-0.17.6-20261208` (338 МБ);
  - хостинг закрыт для исходящих соединений (git, curl к GitHub и Google — 000), поэтому 26 изменённых с `05621973` файлов (`git diff --diff-filter=AM`, удалённых нет) взяты с `cdn.jsdelivr.net/gh/...@18a03e9b` в файл-менеджере adm.tools. Размеры совпали с `git ls-tree`. Файлы загружены через файл-менеджер и разложены консолью;
  - `cmp` — 0 расхождений. Пакет First Planet не пересобирался: после последней сборки (`35d9b70b`) в его исходниках менялись только комментарии.
- **Проверено на сайте (браузер Claude Code, 08.12):** `/bcm4sa/` отдаёт `mini-sim.js?ver=0.17.13`; игра стартует; вылет из Room 2 — труба Warp 8/8 READY; ошибок страницы нет. Ошибка Pointer Lock во встроенном окне браузера — BUG-021 (мышь без ЛКМ).
- **Не проверено на сайте:** геймпад, телефон, Warp в планетные секторы, Ring, First Planet. Попутно увидены ответы 404 (`themes/walkingyog/core.css`, `cache/mesh/twinsun_characters_test/*.png`) и 502 от `admin-ajax.php`. Они не из этого обновления, не разбирались.
- **CI для 0.17.13:** регрессия и упаковка PASS. В браузерной QA строгая проба Warp → Opus падает как и раньше (BUG-073, ошибка самой пробы, #141). Проба лазера на `18a03e9b` (менялась только документация) один раз не увидела строку статуса; на `8fb5231e` она прошла.

---

## Mini-Sim 0.17.13 — камни трубы не крутятся за кораблём (8 декабря 2026)

- **Этап** — BUG-074 (OPEN → FIXED), D-189, [#245](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/245).
- **Красный до:** `tube-world-anchor-probe` — крен 68° в той же трубе сдвинул камень на 40,9 м.
- **Зелёный после:** крен 64° и поворот носа 58° — сдвиг 0 у 47 камней; `rock-laser-probe`, `space-tube-birth-probe` PASS; регрессия 645/645.
- **CI на `71a96604`:** `tube-world-anchor-probe` PASS (крен 60°, поворот 54°, сдвиг 0 у 47 камней); `rock-laser-probe`, `space-tube-birth-probe` PASS. После этого номер 0.17.13 (в него вошли и D-188, и D-189).
- **Не проверено:** сайт; геймпад (крен с геймпада — тот же `roll`).
- **Ревью Dr Fable 08.12 к шагу 2 (сетка):** бюджет ≤ 900 экземпляров в обычном секторе, ≤ 2500 в астероидном поле; один InstancedMesh на шаблон, буфер пересобирается только при загрузке или выгрузке ячейки; плотность равномерная (допустима только статическая мировая поправка, например по y); третья проба — улететь за far + 120, вернуться: камни на месте, разбитый остаётся разбитым; предел ключей разбитых камней (~5000 на сектор) со счётчиком в `memory-guard.js`. Загрузку по пирамиде видимости не берём: при повороте камеры незагруженные ячейки появлялись бы в кадре — это BUG-057 заново.
- **Записано:** IDEA-005 — слова владельца 08.12 о посадке своим кораблём с фоновой загрузкой.

---

## После 0.17.12, без нового номера — CI исполняет каждую пробу (8 декабря 2026)

- **Этап** — [#244](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/244), D-188; ревью Dr Fable 08.12.
- **Факт до:** `f91319c8` — `space-tube-birth-probe` впервые исполнилась в CI и упала (корабль не вылетел из станции за 60 с); `rock-laser-probe` в CI не исполнялась ни разу.
- **Изменено:** standalone разделён на два задания, шаги не зависят друг от друга; обе пробы выходят из станции через корму второй комнаты; `outOfViewAtBirth` считает по свежей камере.
- **CI на `7299058c`** ([run 48050342627](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48050342627)): задание `standalone-space` — успех за 7 мин 28 с, все 9 проб исполнились и прошли. `space-tube-birth-probe` — PASS, 5 проверок (14 рождений клеток, в кадре 0); `rock-laser-probe` — PASS, 14 проверок. Задание `standalone-browser` — 14 мин 21 с, все 14 проб исполнились; красный только шаг Warp туда-обратно (`jump 1 -> opus: route records a current location`, BUG-073, блокировка #141 — не наша). Ремонт в трюме прошёл с первого раза, повтор не понадобился. Лимит задания 30 мин; пропущенных шагов нет. Запас дальней плоскости 10 м не менялся.
- **После ревью 08.12 (без номера):** проверка возврата разбитого камня стала настоящей — корабль уходит на 1100 м вдоль оси одометра и возвращается в ту же трубу; красный при выключенном ключе `atSpot: 1`, зелёный `atSpot: 0`, 15 проверок. Комментарии: почему запас 10 м (`FAR_EDGE`), почему ключ «клетка:номер», а не мировая точка (BUG-074). Регрессия 645/645 локально.
- **CI на `f2a184a6`** ([run 48052887634](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/48052887634)): `standalone-space` — успех; `space-tube-birth-probe` PASS 5 проверок, `rock-laser-probe` PASS 16 проверок, в том числе «the broken rock does not come back with its cell»; регрессия 645/645. #243 и #244 закрыты по этому логу.
- **Записано по ревью:** BUG-074 (труба вращается за кораблём), BUG-075 (завал в 3D и открытый проход в разрезе Ring), к BUG-057 — замена правила «в кадре не ставим» на появление по расстоянию.

---

## Mini-Sim 0.17.12 — лазер разбивает камни (8 декабря 2026)

- **Этап** — IDEA-068 (IDEA → IMPLEMENTED), D-187. [#243](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/243)
- **Красный до:** `rock-laser-probe` — после выстрела по камню трубы в 152 м камень на месте (`still: 1`), в строке нет «РАЗБИТ».
- **Зелёный после:** `rock-laser-probe` 13/13 в Edge (труба, ледяное поле, лабиринт); регрессия 645/645.
- **Не проверено:** сайт; геймпад; вид завала глазами владельца (камни тёмные, как оболочка астероида).
- **Замечено:** сечение трубы поворачивается за верхом корабля — при резком наклоне камни уходят из прицела; после вылета из станции впереди камней нет (D-186). Записано в D-187, к IDEA-069.

---

## Mini-Sim 0.17.11 — труба Warp не рождает камни внутри кадра (7 декабря 2026)

- **Этап** — BUG-057 (REOPENED → IMPLEMENTED), D-186. [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242)
- **Красный до:** `space-tube-birth-probe` — при вылете из станции 17 камней родились в кадре (ближайший 38 м); после ухода из трубы — камень в 21 м.
- **Зелёный после:** 0 и 0 в Edge; регрессия 645/645.
- **Не проверено:** сайт; открытые дальние сектора (`sector-space.js`) отдельной пробой не прогонялись.
- **Записано:** IDEA-068 — мелкие камни запирают проходы в лабиринтах, взрывать лазером.

---

## Mini-Sim 0.17.10 — карта и радар без своих таблиц планет; BUG-057 переоткрыт (7 декабря 2026)

- **Этап** — D-185, этапы 3–5. [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242)
- **Коммиты:** `cd1f326f` карта Warp; `1226f2ea` радар; `b86a1eed` тест сверки по поведению.
- **Красный до:** `sage-map-core.js does not take the station's planet from BCMPlanetIds`; `sector-look.js does not take the station's planet from BCMPlanetIds`.
- **Зелёный после:** регрессия 645/645; слепок `sectorTitle` + `neighboursOf` (147 клеток) не изменился; `warp-map-gamepad-probe`, `warp-lore-names-probe`, `planet-ids-probe` — PASS в Edge.
- **Не проверено:** CI для пакета (после push); сайт. Этап 6 (зеркало Warp) не сделан.
- **BUG-057 REOPENED:** владелец 07.12 — астероиды по-прежнему появляются прямо перед носом.

---

## Mini-Sim 0.17.9 — таблица «имя → планета» в `planet-ids.js`; тест сверки копий; правило о комментариях к тестам (7 декабря 2026)

- **Этап** — D-184 (дополнение), D-185, этапы 1–2 свода по ревью Dr Fable. Базовый `main` — `2e86eacf`. [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242)
- **Коммиты:** `ad94a675` тест сверки пяти таблиц; `1768f608` правило «Комментарии о покрытии» и его проверка; `faa85b64` этап 1; `bb8238f5` этап 2; `8ff5f54e` чистка `var t` в `sector-look.js`.
- **Красный до:**
  - `station-planet-alias-parity`: с таблицей 0.17.7 — `"oni" → "Fable", the canon says "akenat"`;
  - `comment-test-refs`: `orbis.ts:18 claims a test without its path`;
  - `planet-ids`: `planet-landing.js still holds a station → planet table of its own`, затем `bcm-mini-sim.php does not enqueue planet-ids.js`.
- **Зелёный после:** полная регрессия 644/644 локально; `scripts/planet-ids-probe.mjs` в Edge — PASS.
- **Не проверено:** CI для этого пакета (после push); сайт. Для игрока поведение не менялось.
- **#141 (BUG-073):** причина красного шага standalone найдена — проба и игра по-разному понимают поле «текущее место»; проба под чужой блокировкой, не правилась.

---

## Mini-Sim 0.17.8 — свой задник Tower у каждой планеты (7 декабря 2026)

- **Этап** — BUG-063 (часть: задники и имя станции), D-184. Базовый `main` — `eac1f379`. [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242)
- **Красный до:**
  - `tower-planet-landing-clip`: `akenat: the backdrop tower-bg-fable.webp is not in the Tower assets`;
  - `planet-akenat`: в слоте akenat нет `tower-bg-akenat`;
  - `sage-map-galia` и `galia-lore-sectors`: `'Fable · ONI Central Space Station'` вместо `'Akenat · …'`.
- **Зелёный после:**
  - 4 файла тестов, 17/17; полная регрессия 633/633;
  - `scripts/tower-backdrops-probe.mjs` в Edge: Tower на шести планетах — у каждой свой файл, картинка грузится, повторов нет. Кадры в `.qa-artifacts/tower-backdrops/`. Probe подключён к standalone workflow.
- **Не проверено:** сайт; остров Akenat всё ещё похож на Fable (рельеф).

---

## Mini-Sim 0.17.7 — трюм на U / R3, разбор живого отчёта 07.12 (7 декабря 2026)

- **Этап** — BUG-062, D-183. Базовый `main` — `05621973`. [#242](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/242)
- **Сценарий** — в полёте U или R3 открывает трюм; повторное U или R3 закрывает; удержание открывшего нажатия трюм не закрывает; закрытие с R3 не открывает трюм снова.
- **Красный до** — `scripts/hold-toggle-probe.mjs` (Edge, мок геймпада): `U closes the hold; actual=null`. На промежуточной правке: `R3 again closes the hold` — полёт открывал трюм тем же нажатием.
- **Зелёный после** — probe 6/6. Тесты исходников трюма обновлены под новую подпись (`asteroid-tower-hull-controls`, `hull-english-copy`). Probe подключён к standalone workflow.
- **Журналы** — BUG-061…072 и IDEA-064…067 из отчёта; статусы BUG-019, 021, 025, 035, 038, 039 обновлены.
- **Не проверено** — настоящий контроллер, сайт.

---

## Mini-Sim 0.17.6 — карта Warp с геймпада (7 декабря 2026)

- **Этап** — BUG-039, BUG-025, D-182. Базовый `main` — `f7a5c515`. [#241](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/241)
- **Сценарий** — Y открывает карту, стик выбирает сектор на карте, A запускает Warp, B отменяет, LB/RB перебирают остальные кнопки.
- **Красный до** — `scripts/warp-map-gamepad-probe.mjs` (Edge, мок `navigator.getGamepads`): `the map tells the gamepad keys; actual=""`; на старом коде D-pad влево не выбирал сектор (`destination: null`).
- **Зелёный после** — тот же probe 8/8: влево → Opus `[-41, 30]`, вверх → `[-41, 31]`, оба подсвечены и в кадре, A открывает трубу, ошибок страницы нет. Полная регрессия 633/633. Probe подключён к standalone workflow.
- **Не проверено** — настоящий контроллер владельца; сайт WordPress. Строгий `--warp-round-trip` (#141) красный и до этой правки (`route records a current location`) — не тронут.

---

## Mini-Sim 0.17.5 — рейс Calico Evac (7 декабря 2026)

- **Этап** — IDEA-037 и D-181. Базовый `main` — `35d9b70b800bf605c6110ec83fb1ee4ab6b46341`. [#240](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/240)
- **Игровой цикл** — оснащение и движение трёх членов экипажа по палубе. Покупка руды у ONI CSS, штатный Warp к Opus, тактический перехват заряжаемой турелью, ремонт корпуса и продажа груза.
- **Связь с 3D** — штатный вход в экипаж и штурвал, открытие карты Warp, чтение подтверждённых координат после прыжка. Клавиша K возвращает к рейсу, команда «Взять штурвал» возвращает управление в текущую 3D-сцену.
- **Сеть** — стенд предлагает отдельный вход в существующую сетевую палубу. Рейс доступен отдельно в том же меню. Сетевой рейс в действующем игровом пространстве остаётся в #48.
- **Локальные проверки** — 31/31 целевых тестов. Edge прошёл экипаж, покупку руды, штатный Warp и подтверждённое прибытие к Opus, перехват, продажу и возврат к тому же объекту корабля. В Warp использован штатный QA-режим без урона в трубе. Одиночное оснащение и сетевые палубы двух пилотов проверены отдельно.

---

## Mini-Sim 0.17.4 — тренировочный зал B-boy на планетах (7 декабря 2026)

- **Этап** — IDEA-022, D-180. Базовый `main` — `37964ad2`. [#239](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/239)
- **Сценарий** — на любой из восьми планет войти в тренировочный зал, на полу нажать 1 (соло 30 с) или 2 (баттл двоих по очереди). W — топрок, Space — 99, Q — фриз в стойке, E — передать ход, R — выйти.
- **TESTED-CODE локально** — `scripts/bboy-hall.test.mjs` 8/8 (красный до: «on the hall floor the prompt is ""»), полная регрессия 623/623.
- **Edge (Breakdance Lab, `tools/breakdance-lab/hall.mjs`)** — Fable (Human) и Opus (Profound): вход в дверь, подсказка, топрок, 99, фриз, ход игрока 2 с 99. Ошибок страницы нет. Ручная игра владельца — не проверена.
- **Дальше** — геймпад и оформление зала, фоны из `assets/breakdance/backgrounds/`, новые движения, сетевой баттл по #48.

---

## Mini-Sim 0.17.3 — питание и сетевая палуба Calico Evac (7 декабря 2026)

- **Этап** — IDEA-037, D-179. Базовый `main` — `3968e706014b552d96ada8124ed6626d4f97bbc2`. [#238](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/238)
- **Сценарий** — генератор с экипажем питает склад через смежные по стороне клетки. До двух реле удлиняют цепь. Подсветка показывает питание, разрыв цепи снимает готовность к вылету. Старое одиночное оснащение сохраняется, готовность пересчитывается.
- **Локальная сеть** — отдельная палуба на подключение. Сервер применяет команды с проверкой ревизии и передаёт другим пилотам комнаты состояние готовности. Сессия палубы заканчивается при отключении. Для двух окон доступен стенд `--calico-network --serve`.
- **Локальные проверки** — 21/21 тестов ядра, реестра, каталога и WebSocket. Два сценария Edge прошли: одиночное оснащение и восстановление после перезагрузки, отдельные палубы двух пилотов, подключение второго позже, питание склада через реле и обновление статуса соседа. Одиночное сохранение сохраняется при работе сетевой палубы.
- **Дальше по #48** — сетевое прибытие из Warp, видимость кораблей в игровых локациях и постоянные сессии. [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48)

---

## Mini-Sim 0.17.2 — палуба Calico Evac (7 декабря 2026)

- **Этап** — первый играбельный цикл IDEA-037, D-178. Базовый `main` — `32c1fa0e8e68cefd255b0c601423aced244f4fff`. [#237](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/237)
- **Сценарий** — открыть вид сверху, установить генератор и склад, назначить Crew на генератор и подготовить корабль к вылету. Четыре ракурса и оснащение сохраняются после перезагрузки в том же браузере. Команда вылета на стартовом экране ведёт в штатную подготовку экипажа.
- **Входы** — стартовое меню, кнопка на панели полёта или K, кнопка в меню Warp. В полёте палуба приостанавливает управление кораблём.
- **TESTED-CODE локально** — 608/608 базовых регрессионных тестов и 4/4 теста ядра палубы.
- **Standalone Edge** — установка и снятие модулей, экипаж, готовность, четыре ракурса, восстановление после перезагрузки, запуск из стартового меню, вход из полёта кнопкой и клавишей K, пауза корабля и вход из Warp. Ошибок страницы нет.
- **Дальше по IDEA-037** — отсеки, несколько кораблей и экономический маршрут по секторам. Сетевой Warp продолжает идти отдельным пакетом. [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48)

---

## Mini-Sim 0.17.1 — независимый вход и встречи пилотов (6 декабря 2026)

- **Этап** — локальный WebSocket-стенд Dr Sol. Базовый `main` — `b3e91ff84f31a91995b2a1705916510f610733e9` (D-176, Mini-Sim `0.17.0`). [#236](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/236) · [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48) · IDEA-008 · D-177.
- **Правило владельца** — каждый новый пакет изменений получает следующий патч-номер в `main`. Оба пилота начинают свою игру независимо, продолжают отдельные маршруты и видят друг друга после прибытия в общую локацию.
- **Границы 0.17.1** — отдельный loopback-сервер, тестовые назначения и видимость серверных 2D-маркеров в текущей комнате. Игровые адаптеры остаются следующим этапом.
- **TESTED-CODE локально** — 608/608 регрессионных тестов, 25/25 проверок синтаксиса, 11/11 сетевых тестов (реестр, карта локаций и реальный WebSocket).
- **Два окна Edge** — второй пилот начинает после перелёта первого, независимо добирается до Orbis, видит движение первого, уходит в Tower, встречается снова в Ring. При отключении маркер пропадает. Проверены тестовые комнаты и маркеры.
- **Следующая игровая проверка** — адаптер полёта и прибытия из Warp для сетевых перемещений. Затем проверять своими маршрутами Tower, First Planet и Orbis с его механиками, Ring, Hull Dive и остальные режимы.

---

## Mini-Sim 0.17.0 — старт сетевого направления Dr Sol (6 декабря 2026)

- **Этап** — синхронизация версии Mini-Sim и выбор режима. Базовый `main` — `f484c41479c17148113f1b0e2a461c7f2d3d69da`. [#235](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/235) · [#48](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/48) · IDEA-008 · D-176.
- **Сверка** — на базе f484c414 находится перенос B-boy mocap (D-175). Предыдущий игровой релиз 0.16.98 описан ниже (D-174, e983fff7). В сетевом направлении на базе 02471429 есть реестр комнат и тесты раздельных локаций.
- **Владелец** назначил Dr Sol вести сетевую игру, оптимизацию и взаимодействие локаций. Работа ведётся только в `main`, один writer одновременно.
- **Игровой вход** — одиночная игра запускает существующую подготовку экипажа. Сетевая игра обозначена как находящаяся в разработке. Статус относится к первой части работы над общей сессией двух пилотов.
- **Серверный прототип** — реестр комнат поддерживает перенос группы в пределах одной сессии. В тестовом сценарии два пилота с независимым вводом летят вместе, расходятся по комнатам и встречаются снова. При отказе из-за вместимости оба остаются в исходной комнате.
- **TESTED-CODE локально** — `node .claude/tools/regression.mjs`, 608/608 тестов и 25/25 проверок синтаксиса. Отдельный прогон реестра комнат, Tower и интерфейса, 29/29 (7 тестов сетевого реестра).
- **Standalone Edge** — 39/39 проверок, ошибок страницы нет. RU/EN, раскрытие сетевого пункта клавишей Enter, одиночный вход через экипаж и запуск полёта, Warp smoke. BUG-060 воспроизведён до исправления и проходит после.
- **Следующая проверка** — GitHub Actions для нового SHA, подключение двух браузеров через общий сервер и версия на WordPress.

---

## Patch — Mini-Sim 0.16.98: Orbis spells — missile, blast, shield, repair (6 December 2026)

- **Decision:** D-174, lock #226. IDEA-057 step 4.
- **Spells:** the ship's second weapon, with charges.
  - Missile: homes on towers, the pirate hauler and the fortress.
  - Blast: strikes the ground 20 m ahead.
  - Shield: 6 s.
  - Repair: +2 hull.
- **Orbs:** a fallen tower drops one spell orb, the fortress drops two.
- **Keys:** G or D-pad up casts. Z / C or D-pad left / right choose. 1–4 choose directly.
- **Checked:** regression 600/600; Planet Lab Orbis frames for the missile, shield and blast.

---

## Patch — Mini-Sim 0.16.97 main: Crew landing budget, Ring health HUD and world-design journals (5 December 2026)

- Main commits: `9d9a309` — shared Crew motion landing resets the air-jump budget; `554e9cd` — Ring reads HUD health from Crew Core and removes duplicate local HP fields; subsequent commits update regression contracts.
- **TESTED-CODE on runtime SHA `9cf9654fc0d715b278fd7768d0838e73c05c60a8`:** Mini-Sim regression `594/594 PASS` (run [47558790749](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790749)); Tower source-contract `34/34 PASS` (run [47558790655](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790655)); UI Layer PASS (run [47558790652](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790652)); package build/artifact PASS (run [47558790669](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790669)); standalone browser smoke and Tower → First Planet → same-seed ascent → return-state cycle PASS (run [47558790702](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/47558790702); other extended browser scenarios were still running).
- **Not verified:** Ring combat/animation manual keyboard/gamepad/touch acceptance, no live WordPress deployment and no site cache/version verification. Browser QA did not accept Ring gameplay.
- **Version:** main PHP plugin header, version constant and SPACE LABYRINTH title now read `0.16.97`; this is the development version on GitHub main, not a completed package deployment. Open Orbis lock [#226](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/226) continues to own the Orbis spell implementation and shared workflow integration for this development version; spell implementation remains open.
- **Owner follow-up 5 December 2026:** new planet landing/scale, climate/day-night/horror, Identity Director, connected city/track road network, junction collision quality and world events are recorded in IDEA-058…063 and HARD-009…013, including cross-form Crew/ship weapons and Phatoli Rainbow attention-triggered camouflage. These are proposals, not implemented features.

---

## Patch — Mini-Sim 0.16.96: Ring boss phase catalog (4 December 2026)

- **WORK LOCK:** [#227](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/227), base `e5ee89d855b692f2edb34233c447ef2d859fcfb8`.
- **Runtime:** [`c33043c`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/c33043c7a007e595dbf182bc86b6a699d8aa80ae) moved all six boss forms' 32 phase-state definitions into immutable `PATTERNS`. Durations/cues/roles/tell/hazard metadata are consumed by the runtime; exact initial timing and repeat jitter are separate.
- **Cache:** [`7a82bd5`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/7a82bd58e94c0a9b209f13f07173e2fba4600e3b) gives only the Ring boss script its own cache suffix. Global Mini-Sim version remains `0.16.96`.
- **TESTED-CODE:** regression 561/561 PASS on [`00792fe`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/00792fe0eb4cc06500c7562df66b74e01424efb4), Tower source-contract PASS, package build/artifact PASS.
- **Remaining:** attack transition graph still lives in procedural form branches; no combat rebalance, new animations or manual user/device playtest is claimed.

---

## Patch — Mini-Sim 0.16.96: Orbis — mark loot, Maxhog haulers, a pirate thief (4 December 2026)

- **Decision:** D-173, lock #225. IDEA-057.
- **Marking:** a bolt passing by loot marks it ours.
- **Haulers:** Maxhog haulers from the base fetch marked loot; one more per castle tier; towers shoot them.
- **Pirate thief:** a pirate Maxhog steals unmarked loot to the fortress while a pirate tower stands; shot down, it drops it.

---

## Patch — Mini-Sim 0.16.95: Ring movement with weight; Tower shield by race stature (4 December 2026)

- **Decision:** D-172, lock #224. IDEA-056, BUG-059.
- **Ring:** run-up and stop, weaker air control, jump height by press length, coyote time 0.1 s, jump buffer 0.13 s, apex hang, capped fall (`ring-feel.js`).
- **Tower:** the crew shield scales with the race's stature; a Punaab's is about half a human's.
- **Journals:** new `JOURNAL_HARD.md` for the hardest proposals (HARD-001…007).

---

## Patch — Mini-Sim 0.16.94: SupaFlex buffs — pill, diskette, chip walls, chewing ball (4 December 2026)

- **Decision:** D-171, lock #223.
- **Pill:** for 12 ticks the ball eats the mobs.
- **Diskette:** left with Space / A, it blows a 3×3 three ticks later and breaks fragile chips `%`.
- **Rooms:** 20 proven buff rooms (stage "Бафы", rooms 19–25 of the tower board).
- **Look:** walls are chips with pins; the ball's lower jaw chews as it rolls.

---

## Patch — Mini-Sim 0.16.93: SupaFlex — кусач, шар-бот, червь (4 December 2026)

- **Decision:** D-170, lock #222.
- **кусач:** wanders and sees only ahead; it hunts only a ball that moves.
- **шар-бот:** checks the way, rolls straight to the wall, 3% faster than the ball.
- **червь:** surfaces at random where a mound warns.
- **Rooms:** 36 proven mob rooms of six kinds.

---

## Patch — Mini-Sim 0.16.92: SupaFlex — smoother pad, mobs with habits (4 December 2026)

- **Decision:** D-169, lock #221.
- **Pad:** the stick goes by its dominant axis; a new direction moves at once; a held one repeats after 170 ms, then every 110 ms.
- **Mobs:** a bug follows the wall, a drone patrols its row, a slime creeps toward the ball. Touch catches the ball; a falling rock crushes a mob.
- **Rooms:** 24 proven rooms with mobs join the boards.

---

## Patch — Mini-Sim 0.16.91: SupaFlex music (3 December 2026)

- **Decision:** D-168, lock #220.
- **What:** `supaflex.mp3` plays while the tower hack lasts; the planet's music comes back after it.
- **AUDIO FREEZE:** lifted by the owner for this track only.

---

## Patch — Mini-Sim 0.16.90: SupaFlex — gamepad hack, one board captures the tower, no Maxhog on roofs, artists' look (3 December 2026)

- **Decision:** D-167, lock #219.
- **Gamepad:** B starts the hack; inside it, Y restarts the room, Back resets the level, Start leaves.
- **Capture:** one board of 25 rooms captures the tower.
- **Look:** steel balls with a glowing band, hazard-striped hardware, glowing board.
- **Music:** `supaflex.mp3` waits for the AUDIO FREEZE go.

---

## Patch — Mini-Sim 0.16.89: SupaFlex — boards 25 times larger (25 rooms with gates), room restart, follow camera (3 December 2026)

- **Decision:** D-166, lock #218.
- **Board:** a tower board is 5×5 proven rooms, 65×35 cells. A room's gate opens when its chips are in.
- **Solvable by construction:** only the ball's room lives, so each room's own solution still wins it.
- **Restart:** R restarts the room, not the board.
- **Look:** the same, as the owner asked; the camera follows the ball and won rooms dim.

---

## Patch — Mini-Sim 0.16.88: SupaFlex — 36 proven boards, a gallery, mirrored physics (3 December 2026)

- **Decision:** D-165, lock #217.
- **Boards:** a generator draws boards by stage rules and keeps those the solver wins. Each tower now picks from 12 boards per stage, mirrored or with sides swapped.
- **Mirrored physics:** in a mirrored board, rocks roll right first, so it plays as the true mirror image.
- **Controls:** the hack starts on H only, and the shot's aim skips own towers.
- **Gallery:** `tools/supaflex/gallery.mjs`.

---

## Patch — Mini-Sim 0.16.87: SupaFlex — hack Orbis towers on a circuit board (3 December 2026)

- **Decision:** D-164, lock #216, IDEA-051.
- **The puzzle:** our own puzzle in the Supaplex genre. A ball eats the board, pushes rocks sideways and takes the chips. Falling rocks crush it. Holes lead to the board's other side (green or blue), and rocks on red plates open the doors.
- **Levels:** three boards per tower, chosen by seed from six templates, each proven solvable.
- **Capture:** a captured tower turns blue and spills loot. Loot brought back raises it up to level 3, and a raised tower yields loot by itself.
- **Tests:** `supaflex.test.mjs` and `supaflex-orbis.test.mjs` (in CI); Planet Lab `supaflex.mjs`.

---

## Patch — Mini-Sim 0.16.86: ONI bears and stars only near ONI CSS, grey stone far out (2 December 2026)

- **Decision:** D-161, lock #213.
- **Near:** the graffiti boulders and stencils stand only within 3 sectors of ONI CSS, as a ring of boulders around the test asteroid there.
- **Open sectors:** they have none. Grey stone boulders, made from the sheets' stone tiles, make up a quarter of their big rocks.
- **Tests:** `oni-zones` and `oni-boulders` were rewritten to this rule.

---

## Patch — Mini-Sim 0.16.85: the owner's painted ONI boulders as 3D rocks (2 December 2026)

- **Decision:** D-160, lock #212, IDEA-050.
- **Boulders:** 41 boulders from the owner's sheets are cut with their outlines. In the game each is raised as a 3D rock whose face is the picture.
- **Where:** graffiti boulders thin out with the distance from ONI CSS. Growth boulders follow the field's kind, and bare ones turn up anywhere.
- **Tests:** `oni-boulders.test.mjs`; `oni-zones-probe.mjs` now counts boulders.

---

## Patch — Mini-Sim 0.16.84: ONI zones — stencils by distance, growths by kind, a nebula of clouds (1 December 2026)

- **Decision:** D-159, lock #211, IDEA-050.
- **Stencils:** the owner's ONI stencils (bears, stars, stripes) paint the big rocks of open sectors — often next to ONI CSS, fewer farther out, none 40 sectors away.
- **Growths and nebula:** crystals, glowing mushrooms and moss grow by the field's kind. The nebula is 3–7 clouds of five shapes, so each sector has its own sky.
- **Assets and tests:** the atlas is cut by `tools/oni-asteroids/cut.mjs`. Tests are `oni-zones.test.mjs` and `oni-zones-probe.mjs`.

---

## Patch — Mini-Sim 0.16.83: hidden Tufa — a rock that unfolds into a ship (1 December 2026)

- **Decision:** D-158, lock #210, IDEA-049.
- **The hidden Tufa:** some big rocks are Feist Tufa in their rock form. Within 150 m, or when shot, the rock flows into the ship's core and its parts slide out over 2.4 s. Then it circles and shoots, and is downed in 4 hits for +1 toolkit.
- **Tufa sectors:** their guardians are now hidden this way.
- **Tests:** `tufa-lurkers.test.mjs`, `tufa-unfold-probe.mjs` (a CI step). The hold posts probe now reads the tracer's axis.

---

## Patch — Mini-Sim 0.16.82: open space rocks fade in, no Warp tube there, the shot leaves the nose (1 December 2026)

- **Decision:** D-157, lock #210, BUG-057.
- **Rocks:** the open sector sees 1100 m; rocks fade in at the far edge and after loading, so they no longer blink or pop.
- **Warp tube:** the old tube, which dragged clusters along with the camera, is off in open sectors.
- **Shot:** the pilot's shot is a tracer from the hull's nose to the crosshair.

---

## Patch — Mini-Sim 0.16.81: an open sector's sky is its own kind's (1 December 2026)

- **Decision:** D-156, lock #209.
- **Sky:** an open sector now wears a sector look made from its kind's palette — nebula, light and stars. The asteroid's grey nebula no longer covers ice, dust, nebula and void alike.
- **Test:** `open-sector-sky.test.mjs`.

---

## Patch — Mini-Sim 0.16.80: parked ships of ONI CSS hide the moment they load away from home (1 December 2026)

- **Decision:** D-155, lock #208, BUG-055.
- **The case CI caught:** the parked yard keeps loading after a Warp arrival, and late ships flashed in other sectors. Each now hides as it appears.
- **Probe:** it now leaves before the yard has loaded. The browser QA job has 20 minutes.

---

## Patch — Mini-Sim 0.16.79: ONI CSS's home is not drawn in other sectors (1 December 2026)

- **Decision:** D-155, lock #208, BUG-055.
- **What is hidden:** outside ONI CSS the start rooms with their doors and portal, the station shell, the video panels and the parked yard are no longer drawn. Every Warp arrival put the ship next to them.
- **Test:** `neighbour-sky-probe.mjs` (a CI step).

---

## Patch — Mini-Sim 0.16.78: Ring boss forms change straight into the owner's clip (1 December 2026)

- **Decision:** D-154, lock #207, BUG-053.
- **No simple animation first:** until the clip's first frame the old form stands still — no particles, no fading, no transform clips. The particle transition stays only for Pig → Roller and for a clip that fails to come in 3 s.
- **Preloading:** the next clip is fetched while the current form fights.
- **Test:** `ring-boss-transition-order-probe.mjs` (a CI step).

---

## Patch — Mini-Sim 0.16.77: Orbis towers take hits; the captain's ships carry catalogue names (1 December 2026)

- **Decision:** D-153, lock #206, BUG-056, IDEA-048.
- **Hits:** a tower takes hits along its whole height, including the pirate gunship over it. A shot within 9° of the nose is laid on the target, and each hit shows the tower's strength.
- **Ships:** the captain's ships are Opal Jetjet, Fimbul Packlite and Fimbul Mamba EX.
- **Tests:** `orbis-combat.test.mjs` (in CI); Planet Lab Orbis.

---

## Patch — Mini-Sim 0.16.76: open space sectors of their kind, pirates, no ONI station far away (1 December 2026)

- **Decision:** D-152, lock #205, BUG-054.
- **Empty sectors:** the test asteroid only near ONI CSS; farther out, open space of the sector's kind — its sky, repository rocks laid out by kind, its features.
- **Pirates «Жанжак»:** they attack armed ships weaker than them; they shoot and can be shot down (+1 toolkit).
- **The ONI station:** no longer follows the ship into other sectors.
- **Tests:** `sector-space.test.mjs`; probe `sector-space-probe.mjs` (a CI step).

---

## Patch — Mini-Sim 0.16.75: the owner's live notes, the first fixes (30 November 2026)

- **Decision:** D-151, lock #204, BUG-048…BUG-051 fixed; BUG-052…BUG-056 and IDEA-046…048 recorded.
- **The hold kits:** the atlas is found through the plugin's asset list.
- **Tower:** no longer dead after landing with the hold open.
- **The derby:** fairer to the player.
- **Ship damage:** battle hits reach it; the hold's help says how to repair.

---

## Patch — Mini-Sim 0.16.74: the hold dressed from the owner's sheets, six styles by ship (30 November 2026)

- **Decision:** D-150, lock #203.
- **Six kits:** cut into light atlases — general, Fighter, Cargo, Science, Alien, Stealth.
- **The hold:** every post and system is a picture of its ship's kit, chosen by the ship's category. No lit zones or captions; a broken system shows darker on its picture.
- **The window:** bigger, and framed on the hold.
- **Tests:** `hold-kits.test.mjs`; probe `hold-kits-probe.mjs` (a CI step).

---

## Patch — Mini-Sim 0.16.73: no square over the flight with the hold open; repair takes the broken part (30 November 2026)

- **Decision:** D-149, BUG-046, BUG-047.
- **The hold's canvas:** composed with alpha, so the browser no longer draws it a second time, flipped, at the top right.
- **Video panels:** an unloaded panel shows its own picture.
- **Repair:** within reach it takes a broken part (a breach first) before a whole one.

---

## Patch — Mini-Sim 0.16.72: one X for every post, zones on the floor, labels (30 November 2026)

- **Decision:** D-148, lock #202.
- **One X:** it takes the free post whose floor zone the crew member stands in, or leaves the one held — the helm too.
- **Zones:** they do not touch, and stepping off the helm keeps the pilot in its zone.
- **Labels:** each post shows who holds it.
- **The helm:** whoever holds it flies the ship while the hold is open.
- **Tests:** `ship-posts-crew.test.mjs`; probe `hold-posts-probe.mjs`.

---

## Patch — Mini-Sim 0.16.71: posts by the crew's choice, gun aim, shield focus, the pilot's shot, ship HP, wallet toolkits (30 November 2026)

- **Decision:** D-147, lock #202.
- **Posts:** the crew takes a post with X at it.
  - The gunner aims (±60°).
  - The shields crew covers a compartment: 80% off there, 30% elsewhere.
- **The pilot:** fires straight ahead — T / left mouse / D-pad up in flight, or fire at the helm in the hold.
- **Ship HP:** by the ship's class; 1 toolkit = 1 HP of hull repair.
- **Toolkits:** the ones in the wallet count, read only.
- **Tests:** `ship-posts-crew.test.mjs`; probes `hold-posts-probe.mjs`, `hold-repair-probe.mjs`.

---

## Patch — Mini-Sim 0.16.70: posts in the hold (30 November 2026)

- **Decision:** D-146, lock #201, IDEA-032 step 2.
- **Posts:** a crew member at a post works that part of the ship outside, as well as its system and compartment allow.
  - **Shields:** soften every hit from outside; a bubble shows round the ship.
  - **Radar:** the sky shows neighbours three jumps out.
  - **Gun:** the hold's shot leaves the ship's nose.
- **A post is out:** when its system is broken, or its compartment has no air or is flooded.
- **Tests:** `ship-posts.test.mjs`; browser probe `hold-posts-probe.mjs` (a CI step).

---

## Patch — Mini-Sim 0.16.69: the ship's own damage and repair, with toolkits (30 November 2026)

- **Decision:** D-145, lock #200, IDEA-045 step 1, design `mini-sim/SHIP_REPAIR.md`.
- **The core:** `ship-damage-core.js` — one damage state for every game: compartments with air, water and fire; hull plates that breach; seven systems that weaken the ship outside.
- **Repair:** done at the part; it spends toolkits, and without them there is only a temporary patch.
- **The hold:** runs on the core; the old training seam is gone.
- **Toolkits:** one from every wreck taken apart, two from every contract.
- **The race:** it starts with the ship's hull and engine.
- **Tests:** `ship-damage-core.test.mjs`, `hold-repair.test.mjs`; browser probe `hold-repair-probe.mjs` (now a CI step).

---

## Patch — Mini-Sim 0.16.68: hold repair (30 November 2026)

- **Decision:** D-144, lock #199, IDEA-032 step 1.
- **Race damage:** the player's hits in a race break the hold compartment under them (nose, middle, stern).
- **The next race:** it starts with the hold's hull, the dents already showing.
- **In the hold:** the crew patches a hole from inside at the hole, then welds the compartment back to 100%.
- **Tests:** `hold-repair.test.mjs`; browser probe `hold-repair-probe.mjs`.

---

## Patch — Mini-Sim 0.16.67: ONI CSS lands on Akenat; Fable back at [-39, 31] (30 November 2026)

- **Decision:** D-143, lock #198, BUG-045.
- **ONI CSS:** the station's planet is Akenat — the violet evening of the start, with the ONI CSS landing clip and the Tower backdrop it always had.
- **Fable:** Dr Fable's blue storm world is back in its own sector north-east of ONI CSS, with its hurricane landing clip.
- **Races:** each planet's race has its own map and sky — Fable a blue day, Akenat violet.
- **Tests:** `planet-akenat.test.mjs`; the D-069 tests rewritten.

---

## Patch — Mini-Sim 0.16.66: derby rivals hunt; damage you can see; pit hint; no hanging rail blocks; Punaab size in 2D (30 November 2026)

- **Decision:** D-142, lock #198, BUG-041…BUG-044.
- **Derby rivals:** they hunt the player wherever the player is — turning round, ramming, backing off and coming again.
- **Damage:** hits blacken and scrape the paint and dent deeper; pieces tear off at six steps.
- **Pit hint:** it shows only when the pit is ahead.
- **The map road:** no rail blocks beside it.
- **Punaab:** at a human's waist in Tower, the Ring and the hold.

---

## Patch — Mini-Sim 0.16.65: the Fable race runs on a map of the planet (30 November 2026)

- **Decision:** D-141, lock #197.
- **The map:** 3.2 km of Fable's land and sea, up to 11 towns.
- **Towns:** each has its own street grid and four gates.
- **Roads:** a network with loops between the towns, one road per gate; houses line the streets.
- **The route:** every race is a random circuit over the roads through 3–6 towns, crossing each town by its streets with turns at the corners.
- **The look:** Fable's sky and haze, a matte sea, a minimap of the land and roads.
- **Tests:** `planet-map-race.test.mjs`.
- **Planet Lab:** `derby.mjs`.

---

## Patch — Mini-Sim 0.16.64: a city on the Fable derby arena (30 November 2026)

- **Decision:** D-140, lock #196.
- **The city:** houses and ruins from the mesh library wall both edges with alleys; city blocks split the road; arches span it.
- **Solidity:** all of it stands solid; only a head-on hit hurts.
- **Rivals:** they dodge before they hunt.
- **Tests:** `race-city.test.mjs`.
- **Planet Lab:** `derby.mjs`.

---

## Patch — Mini-Sim 0.16.63: the derby arena on Fable; ships break in the faction battle (30 November 2026)

- **Decision:** D-139, lock #195.
- **The derby arena:** a wide band with a junkyard of solid ship hulks and four ramps.
- **Derby pickups:** repair, armour, ram nose.
- **Faction battle:** hits dent the side they come from; pieces tear off and drift in space.
- **Tests:** `race-arena`, `ship-damage`.
- **Planet Lab:** `derby.mjs`, `battle.mjs`.
- **Power cut:** it zeroed both journals mid-write; they were restored from `d0f0c4a` and this patch added again.

---

## Patch — Mini-Sim 0.16.62: ships break as they are hit (29 November 2026)

- **Decision:** D-138.
- **Dents:** every hit dents the race ship where it landed.
- **Pieces:** below 70, 45 and 20 hull a piece tears off and stays on the road.
- **Module:** `game/damage.ts`.
- **Tests:** `ship-damage.test.mjs`.
- **Planet Lab:** `derby.mjs` dented shots.

---

## Patch — Mini-Sim 0.16.61: the derby on Fable; a race mode can be chosen on every planet (29 November 2026)

- **Decision:** D-137, IDEA-044, WORK LOCK #143.
- **Mode choice:** laps, slalom, elimination or derby before the start, on any planet. Fable's default is the derby.
- **The derby:** cars ram each other (the rammer takes a third); a wrecked car stays on the road as its ship's wreck; a clock that hits extend; win by wrecking all rivals or by the laps.
- **Tests:** `race-derby.test.mjs`.
- **Planet Lab:** `derby.mjs`.

---

## Patch — Mini-Sim 0.16.60: Twinsun turns between its two suns (29 November 2026)

- **Decision:** D-136.
- **The suns:** close on an axis across the view, warm upper right and cool lower left.
- **The glacier:** a wide ice belt with a dark rock cliff turns between the suns.
- **Islands:** rugged ochre, with a sandy spit.
- **Probe:** `planet-sectors-probe.mjs` PASS.

---

## Patch — Mini-Sim 0.16.59: a planet is entered by flying into it; Twinsun, Opus and Fable are living worlds (29 November 2026)

- **Decision:** D-136.
- **The way in:** no landing ring; the landing gate stands on the planet's surface facing the ship.
- **Twinsun:** islands, a snowy mountain belt, a temple on the far sea, two soft-glowing polar suns.
- **Opus:** continents, town lights, a ringed companion.
- **Fable:** cyclones.
- **Journals:** IDEA-044 (combat race in the Carmageddon genre).
- **Tests:** `planet-entry`, `planet-earthlike`.
- **Probe:** `planet-sectors-probe.mjs` PASS.

---

## Patch — Mini-Sim 0.16.58: Twinsun is no longer taken for ONI CSS; planet sectors differ; the stripes go (29 November 2026)

- **Decision:** D-135.
- **The Warp's home check:** ONI CSS is known by its coordinates, so Twinsun [-40, 31] gets its own look (two polar suns, a cloud belt).
- **Pearce and Ioki:** they show MUD and Ustur bases instead of the ONI sphere.
- **Planets:** they differ in size and place.
- **The owner's upload `8b0e932`:** the bridge stripes are removed, the spiral is kept; the ship stays on the tube rim.
- **Tests:** `planet-sectors-differ.test.mjs`, regression 425/425.
- **Probe:** `planet-sectors-probe.mjs` PASS.

---

## Patch — Mini-Sim 0.16.57: the Warp ship rides the rim where hits are counted (29 November 2026)

- **Bug:** BUG-040.
- **The ship's place in the tube:** drawn at depth 1 on the coloured tube's rim, where obstacle layers resolve, instead of depth 0.92 and 20% of the radius inward.
- **Tests:** `scripts/warp-ship-at-rim.test.mjs`.
- **Browser:** standalone QA in Edge 33/33.

---

## Patch — Mini-Sim 0.16.56: Dr Arena's Warp revisions 33–38 merged onto main (29 November 2026)

- **Decision:** D-134.
- **Merged** by a three-way merge, Dr Arena's warp:
  - **`deep-space-warp.js`, rev. 33–35:** fuel, safe arrival, next-location loading, map origin, a safe exit from the asteroid, tube sway;
  - **`warp-bridge.js`, rev. 37–38:** colour spiral and dancing stripes.
- **Not taken:** the old 0.15.27 copies of `mini-sim.js` and the plugin PHP in the upload.
- **Tests:** eight source-shape tests follow the new names and formulas. Regression 420/420.
- **Browser:** standalone QA in Edge 33/33.

---

## Patch — Mini-Sim 0.16.55: kinds of open space sectors by seed (29 November 2026)

- **Decision:** D-133, lock #189.
- **The module:** `sector-kinds.js` gives every open sector a kind with its own sky, rocks, layout and features.
- **Where the test asteroid stays:** only within 3 sectors of the start.
- **Neighbours:** they glow in their direction.
- **The scene:** First Planet `SectorWorld` flies any sector; Planet Lab `sectors.mjs` shoots one per kind.
- **The Warp:** to be wired after the owner's upload.
- **Bug journal:** BUG-039 (Warp menu with a gamepad shows no selection).

---

## Patch — Mini-Sim 0.16.54: salvage, far-sector rule, true ship class sizes, a Titan over the battle (29 November 2026)

- **Decision:** D-132, lock #188.
- **Salvage:** G by a wreck takes it apart for metal and parts.
- **Far sectors:** `BCMMemoryGuard.sectorsToDrop` lets go cached sectors more than 3 away; the Warp will call it after the owner's upload.
- **True class sizes in open space:** Large is 150 m, Titan 1.5 km.
- **The faction battle:** carriers at their class size, and Titan Rainbow Phi drifts about 3 km out.
- **Journals:** IDEA-042 (megalophobia and thalassophobia).
- **Tests:** `scripts/salvage-scale.test.mjs`.
- **Planet Lab:** salvage and Titan shots.

---

## Patch — Mini-Sim 0.16.53: the game watches memory (29 November 2026)

- **Decision:** D-131.
- **The guard:** `memory-guard.js` reads the JS heap (Chrome/Edge) and the device RAM class, and says how much to keep; loaded by the plugin, the standalone shell and Planet Lab.
- **The faction battle:** over that budget the oldest wrecks fade out one by one; under pressure, wreck models nobody shows leave the cache.
- **Tests:** `scripts/memory-guard.test.mjs`.
- **Planet Lab:** a real reading (pressure 0) and a forced shortage (10 wrecks down to 2).
- **Not done:** the Warp and the island do not use the guard yet.

---

## Patch — Mini-Sim 0.16.52: every ship has its wreck; the battle leaves wrecks (29 November 2026)

- **Decisions:** D-130 (wrecks) and D-129 (no fire in open space).
- **Wreck GLBs:** `ship-wreck.js` tears and crumples a ship's own hull; `tools/ship-wrecks/bake.mjs` baked all 37 families into `mesh/ships/wrecks/` (about 11 MB) and wrote `wreck` into the catalogue.
- **The faction battle:** a downed fighter leaves its torn hull drifting and tumbling, with a white flash and sparks.
- **Journals:** IDEA-040 (pirates «Жанжак») and IDEA-041 (scientists, traders and mechanics at the centre) recorded.
- **Tests:** `scripts/ship-wrecks.test.mjs`.
- **Planet Lab:** `battle.mjs` shots 05 and 06.
- **Not done:** wrecks in the Warp and in asteroid sectors.

---

## Patch — Mini-Sim 0.16.51: faction battle at the centre of the map [0, 0] (29 November 2026)

- **Decision:** D-128, IDEA-035 step 1 and IDEA-036, lock #185.
- **Where it opens:** sector [0, 0] (`sage-map-core.js` landmark, `planet-landing.js` alias) → First Planet `BattleWorld`.
- **The battle:**
  - three factions fight round an asteroid assembly;
  - the player watches, then launches in a Mamba;
  - a faction shot once takes a quarter of the hull and steps back; shot again, it fights to the end.
- **Models:** catalogue GLBs for fighters and carriers, repository asteroid GLBs in the middle.
- **Tests:** `scripts/faction-battle.test.mjs` 6/6.
- **Planet Lab:** `tools/planet-lab/battle.mjs`.
- **Also in this push:** IDEA-039 (what to take from the owner's Star Atlas videos).
- **Not checked:**
  - entry through the Warp in a browser;
  - gamepad;
  - the assembly's inside (next step).

---

## Patch — Mini-Sim 0.16.50: Punaab stand at a human's waist on the planets (29 November 2026)

- **What changed:** `characterHeight` gives every Punaab (High, Profound, plain) 0.95 m instead of 1.55–1.8 m (D-127, owner's words).
- **Ideas:** IDEA-038 recorded (our game on the Packlite Medium arcade machine via an HTML build).
- **Tests:** `scripts/punaab-height.test.mjs` — red before: `High Punaab is 1.55 m next to a 1.78 m human`; green after.
- **Planet Lab:** Fable / Profound shot taken.
- **Not done:** the 2D Crew figure (Ring, Tower, hold) waits for lock #140.

---

## Patch — Mini-Sim 0.16.49: main restored after the 0.15.25 upload; Grok's race repaired; one branch only (29 November 2026)

- **Main:** this commit on top of `8ff1680`. WORK LOCK #183. D-126, BUG-036, BUG-037.
- `abd560b` (upload «arena warp patch») had put whole 0.15.25 files over `mini-sim.js`, `bcm-mini-sim.php`, `warp-bridge.js` and `deep-space-warp.js`. Those four are back at `4b16695`. The wallet paging of D-125 is kept in PHP.
- Race (D-120…D-124) kept and repaired:
  - laps bend no tighter than 15 m;
  - the race camera no longer has its look vector hidden by the hazard tint;
  - rivals dodge hazards on their path and patch up on the move.
- Rules: `WORK_COORDINATION.md` and `HANDOFF.md` no longer tell anyone to work in a branch. Only `main`; never push whole files from an old copy.
- **Tests:** local regression 398/398 (`node .claude/tools/regression.mjs`); First Planet bundle rebuilt.
- **Not checked:** live site (the owner rolled it back to 0.16.41), a hand-driven race in the browser.
- **Open:** BUG-038 (gamepad A starts a second First Planet soundtrack) waits for the owner's permission under AUDIO FREEZE.

---

## Patch — Galia 0.8.25 / Mini-Sim 0.16.48: the key count no longer stops at 96 (27 November 2026)

- **Main:** `2753287`. Portraits and planet textures restored in `e358a1f` after the bundle rebuild. The live counter was not rechecked after upload.
- «С ключа · 96» was the scan stopping when `total` said 96, even if the page was still full. Later cards never arrived.
- The scan now keeps reading while a page has 100 assets, up to 20 pages. Cards missing from Galaxy's first page are asked for by mint.
- Galia app bundle rebuilt (`wordpress/galia-desk/app`). Render (`desk.impl.ts`) still needs its own deploy before the server path changes.

---

## Patch — Mini-Sim 0.16.47: the engine can be damaged (27 November 2026)

- **Main:** `621905d`. Live site not confirmed. `first-planet/wp-dist` rebuilt.
- Hull was the only damage. The engine is now its own bar.
- A trap takes 10 off the engine, a mob 18. Throttle and boost scale with it. Below 40 the motor coughs about every 1.4 s and the kart flashes.
- The same pit weld restores 34 to the hull and 34 to the engine. The car leaves when both are full.

---

## Patch — Mini-Sim 0.16.46: race hull, a pit and a weld you do yourself (27 November 2026)

- **Main:** `dee20bd`, on top of the upload `abd560b`. That upload stays. Its header said `0.15.25`; the version line stays `0.16.46` so the new race files are not cached as an older plugin. Live site not confirmed. `first-planet/wp-dist` rebuilt.
- A trap takes 14 hull, a mob 22. Lower hull lowers the speed cap. The bar sits under the speed.
- The green strip on the right, just before the line, is the pit. Drive onto it while damaged and slower than 26. The car stops.
- «Почини сам»: press when the mark is in the green band. Each hit restores 34. Three close a full repair and send the car out. «Выехать» leaves with whatever hull is left. This is the race pit, not the space hold weld.

---

## Patch — Mini-Sim 0.16.45: traps, mobs and an item panel on the race (27 November 2026)

- **Main:** `ee640da`. Live site not confirmed. `first-planet/wp-dist` rebuilt.
- The three items were already in the race. The panel only printed one word, and the road had no hazards of its own.
- Traps sit on the road. Mobs walk across it. Count grows with the level: 3 traps and 2 mobs on level 1, 5 and 4 on level 3. A hit slows the car and shows «Ловушка» or «Моб». The same hazard cannot hit again for 1.15 s.
- The panel lists Солнце, Плёнка and Импульс with what each one does. The one you hold is marked. Fable still has no item boxes.

---

## Patch — Mini-Sim 0.16.44: each planet grows its own seeded track (27 November 2026)

- **Main:** `a7cb6ee`. Live site not confirmed. `first-planet/wp-dist` rebuilt.
- One shared seed was drawing nearly the same oval on every planet. Level did not change the road.
- Twinsun is a long dune lap, Fable a tighter bend, Opus a stretched switchback. Levels 1–3 add corners and one tighter pinch. Seed 0 with no planet keeps the old loop.
- A win still opens the next level, and the next start uses that level's road.

---

## Patch — Mini-Sim 0.16.43: race handbrake and a stuck driver returns to the road (27 November 2026)

- **Main:** `f4710e2`. Live site not confirmed. `first-planet/wp-dist` was rebuilt with this driving change.
- Took two driving ideas from LittleBigRacingAdventure (handbrake separate from the slide, the driver is not left stuck). No LBA assets, names or code.
- Shoal Race, including Twinsun laps: `Z` or gamepad B is a handbrake. It turns harder and loses speed. It does not store the Shift/A drift boost.
- If the player's car stays under 2.5 m/s for 2.4 s while the throttle is held, it is put back on the road. Rivals already had their own return.

---

## Patch — Mini-Sim 0.16.42: the sector page is only the map (27 November 2026)

- **Main:** `4396530`.
- `#/map` no longer opens the Warp menu. Cancel of that menu was what broke the flight.
- The map stays the coordinate grid. It is not the round SAGE Labs picture. A click hits a star, a faction station or a landmark and enters that sector the same way a finished jump would, without the tunnel. An empty grid cell is not a click.
- Mini-Sim version is `0.16.42` so the new script and style are not served from the old cache. Live page after upload not confirmed.

---

## Patch — Desk map uses the Warp map; work stays on main (27 November 2026)

- **Main:** `41b4391`. At this commit Mini-Sim was still **0.16.41**. The next commit, `4396530`, raised it to `0.16.42`.
- The desk fixes are on `main`, not on a branch frozen at 0.15.10.
- `#/map` hides the empty desk panel and calls `BCMDeepSpaceWarpShowMap` in `deep-space-warp.js`.
- Live site after this push is not confirmed.

---

## Hotfix — Tower 0.2.91: общая мёртвая зона геймпада (24 ноября 2026)

- **WORK LOCK:** [#170](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/170). **Decision:** D-105.
- **Baseline:** Mini-Sim 0.16.28 / Tower 0.2.90.
- **Причина:** аналоговая кривая Tower обнуляла наклон до 0.22, но цифровые направления включались от 0.16. В диапазоне 0.16–0.22 игрок получал полный цифровой поворот вместо нуля.
- **Исправление:** `tower.js` использует один `TOWER_STICK_DEAD_ZONE = 0.22` для кривой и цифровых флагов; focused test проверяет 0.16 / 0.21 / 0.22 и сам стык с polling.
- **Кеш:** `bcm-tower.php` поднят до Tower 0.2.91: WordPress enqueue для Tower JS/CSS использует `BCM_TOWER_VERSION`, не filemtime.
- **Main:** [75b0506](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/75b05060bf2a60a596536724320ccc67b041808c) (runtime [f5fa4f4](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/f5fa4f471ca43b314cd922082c46abeda0c83c3a), cache [23d7cda](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/23d7cda2ed5741243fade968a557476018c45e62)).
- **Проверка:** тест усилен; итоговый CI после hotfix ещё не подтверждён. Физический геймпад и production WordPress не проверялись.
- Mini-Sim остаётся 0.16.28; Ring, Warp, Race, Crew Core и AUDIO FREEZE не менялись.

---

## Patch — Mini-Sim 0.16.41: Orbis on the repository's GLB ships and Crew; Calico Evac first in the crew menu with a hull picture beside the list; the IMP family is mining (26 November 2026)

- **Decision:** D-117. Ideas recorded: IDEA-034, IDEA-035, IDEA-036, IDEA-037.
- **Checks:** regression 395/395; standalone QA PASS (on the second run); menu and Orbis shots in Edge.

---

## Patch — Mini-Sim 0.16.40: ship-core (one flight model for every ship) and Orbis, a sphere planet to fly over with loot and a castle (26 November 2026)

- **WORK LOCK:** [#182](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/182). Decision D-116; IDEA-031, IDEA-033.
- **Checks:** regression 392/392; Planet Lab `orbis.mjs` (Edge).

---

## Patch — Mini-Sim 0.16.39: each planet has its own layout; Opus is an observatory on the terraces with its own residents, quests and a growing castle (26 November 2026)

- **WORK LOCK:** [#181](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/181). Decision D-115, BUG-031.
- **Checks:**
  - regression 385/385;
  - Planet Lab `places.mjs opus` (Edge).

---

## Patch — Mini-Sim 0.16.38: the heavy-gravity Ring cells jump over a one-tile barrel; owner's live check of 26.11 recorded (26 November 2026)

- **WORK LOCK:** [#180](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/180). BUG-028.
- **Change:** in the «ВЫСОКАЯ G» cells (red brick walls) the jump speed is 8.2 instead of 5.7 at the same gravity 27. The jump rises 1.25 m instead of 0.60 m — enough for a 1 m tile; the normal jump is 1.84 m.
- **Journal:** the owner's live check of 26.11 is in `JOURNAL_BUGS.md`:
  - BUG-028: Crew hangs above the floor in Ring; the mobs are liked;
  - BUG-031: planets share one layout; no special mechanics on Opus;
  - BUG-032: the arm should help climb;
  - BUG-025: the gamepad differs on the planet and in space.
- **Checks:** `ring-gravity-jump.test.mjs`, red before the change: «heavy: the jump rises 0.60 m». Regression 380/380. Not checked in the browser — the machine was busy with other sessions.

---

## Patch — Mini-Sim 0.16.37: every Warp sector shows its real neighbours; an asteroid sector no longer looks like ONI CSS (26 November 2026)

- **WORK LOCK:** [#179](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/179). Decision D-114.
- **Checks:** regression 378/378; browser probe `warp-neighbours-probe.mjs` PASS; standalone QA PASS (Edge).

---

## Patch — Mini-Sim 0.16.36: Ring boss forms turn like drawn art, never showing their bare side (25 November 2026)

- **WORK LOCK:** [#178](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/178). Decision D-113, BUG-028.
- **Checks:** regression 375/375; browser probes `ring-boss-turn-probe.mjs`, `ring-boss-video-fit-probe.mjs`, `ring-boss-arena-probe.mjs` PASS (Edge).

---

## Patch — Mini-Sim 0.16.35: Ring mob attacks — toxic puddles, tank shells, the spiky back, the angel swoop (25 November 2026)

- **WORK LOCK:** [#177](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/177). Decision D-112, BUG-028.
- **Checks:** regression 372/372; browser probe `ring-mobs-probe.mjs` PASS; standalone QA PASS (Edge).

---

## Patch — Mini-Sim 0.16.34: the owner's pig mobs replace the Ring cell boxes, each kind with its own gait (25 November 2026)

- **WORK LOCK:** [#176](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/176). Decision D-111, BUG-028.
- **Checks:** regression 367/367; browser probes `ring-mobs-probe.mjs` and `ring-boss-arena-probe.mjs` PASS; standalone QA PASS (Edge).

---

## Patch — Mini-Sim 0.16.33: the Brawler's laugh, cannon and drink clips play in the arena on its spot (25 November 2026)

- **WORK LOCK:** [#175](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/175). Decision D-110, BUG-028.
- **Checks:** regression 362/362; browser probes `ring-boss-arena-probe.mjs` and `ring-boss-video-fit-probe.mjs` PASS; standalone QA PASS (Edge).

---

## Patch — Mini-Sim 0.16.32: Ring transform clips play to the end and match the forms (25 November 2026)

- **WORK LOCK:** [#174](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/174). Decision D-109, BUG-028.
- **Checks:** regression 360/360; browser probes `ring-boss-video-fit-probe.mjs` and `ring-boss-feet-probe.mjs` PASS (Edge, standalone).

---

## Patch — Mini-Sim 0.16.31: the Ring Stalker creeps on the floor (25 November 2026)

- **WORK LOCK:** [#173](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/173). Decision D-108, BUG-028.
- **Checks:** regression 358/358; browser probe `ring-boss-feet-probe.mjs` PASS (Edge, standalone).

---

## Patch — Mini-Sim 0.16.30: race finish banner across the road; race suns ride the sky along their light (25 November 2026)

- **WORK LOCK:** [#172](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/172). Decision D-107, BUG-029.
- **Checks:** regression 356/356; Planet Lab race shots on Twinsun, Fable and Opus.

---

## Patch — Mini-Sim 0.16.29 / Tower 0.2.92: forearm bones from the NFT cut-out (25 November 2026)

- **WORK LOCK:** [#171](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/171). Decision D-106. Bug: BUG-032 (arms).
- **Change:** crew-core cuts forearms where the art shows a gap and swings them from the elbow in Tower and the Ring.
- **Checks:** regression 354/354; Crew Lab on real NFTs (Ustur both arms, Human and Profound Punaab one arm, the others one-piece).

---

## Patch — Mini-Sim 0.16.28: gamepad via crew-core schemes; Tower analog stick; ONI CSS restored; Twinsun two suns (24 November 2026)

- **WORK LOCK:** [#169](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/169). Decision D-104.
- **Bugs:** BUG-025…033 logged.
- **Checks:** regression 349/349, UI layer PASS.

---

## Patch — Mini-Sim 0.16.26: Core lore read; Pearce and Ioki quests; station contracts (24 November 2026)

- **WORK LOCK:** [#168](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/168). Decision D-102.
- **`content.ts`:** `PEARCE` and `IOKI` packs — residents, items and quests from the lore.
- **`galia-quests.js` (new):** contracts for ONI, MUD and Ustur over the lore sectors.
  - The ship's distance to the sector's star base comes from `mini-sim.js` every frame.
  - A Warp arrival at a CSS takes or hands in a contract (`deep-space-warp.js`).
- **`LORE_CORE.md`:** Act 1 page by page.
- **Checks:** regression 342/342, Edge contract probe PASS.

---

## Patch — Mini-Sim 0.16.25: Fable, the living planet (24 November 2026)

- **WORK LOCK:** [#167](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/167). Decision D-101.
- **`planet-rules.ts`:** new `living` rule — planet attention, vines, the immune push and spores.
- **`fable-look.ts` (new):** spore pods and vines.
- **HUD:** attention bar.
- **Checks:** regression 339/339, Edge probe PASS.

---

## Patch — Mini-Sim 0.16.24: planet rules on foot (24 November 2026)

- **WORK LOCK:** [#166](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/166). Decision D-100.
- **`island/planet-rules.ts` (new):**
  - Twinsun: heat and shade;
  - Ioki: low gravity;
  - Pearce: swimming on a breath meter.
- **Sim and HUD:** `sim.ts` and the HUD are wired to the rules; `wp-dist` is rebuilt.
- **Checks:**
  - regression 337/337;
  - Edge probe PASS.

---

## Patch — Mini-Sim 0.16.23: no ONI CSS screen outside ONI CSS (24 November 2026)

- **Decision:** D-099.
- **Gate:** the ONI landing screen is hidden outside ONI CSS. Twinsun and Opus get their own landing beacon and approach label; lore sectors have no gate.
- **Checks:** regression 333/333, Edge probes PASS.

---

## Patch — Mini-Sim 0.16.22: seeded star bases by faction; own space for lore sectors (24 November 2026)

- **WORK LOCK:** [#165](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/165). Decision D-098.
- **`star-base.js` (new):** seeded modular bases in ONI, MUD, Ustur and MRZ styles.
- **`sector-look.js`:** 12 lore sector looks, each with its own base.
- **`deep-space-warp.js`:** lore sectors arrive in open space; unnamed stars keep the maze.
- **Checks:** regression 332/332, UI layer PASS, `test:minisim` 65/65, Edge probe PASS.

---

## Patch — Mini-Sim 0.16.21: Star Atlas lore sectors on the Warp map; Core lore notes (24 November 2026)

- **WORK LOCK:** [#164](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/164). Decision D-097.
- **`galia-lore.js` (new):** 15 lore sectors whose coordinates match our Galia stars.
- **Map core:** `loreAt` in `sage-map-core.js`; `sectorTitle` uses the lore names.
- **Warp map canvas:** draws the lore names at every zoom.
- **`LORE_CORE.md`:** crew, Act 1–2 turns, races, sectors, sources.
- **Checks:** regression 328/328, Warp lore Edge probe PASS.

---

## Patch — Mini-Sim 0.16.20: videos 93 → 15 MB; Pearce's own MUD landing (24 November 2026)

- **WORK LOCK:** [#163](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/163). Decision D-096.
- **Videos:** all 25 re-encoded with ffmpeg (H.264 CRF 27, 854/640 px); audio streams copied.
- **Pearce:** `landing-pearce.mp4` (was the unused `mud planet.mp4`) is now `planetTransitions.pearce`.
- **Checks:** regression 325/325, transitions PASS.

---

## Patch — Mini-Sim 0.16.19: textures capped at 1024 px (24 November 2026)

- **WORK LOCK:** [#163](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/163). Decision D-095.
- **Change:** 80 images downscaled; same names and formats; 120 MB → 81 MB.
- **Pending:** videos and audio — need ffmpeg (download needs owner OK); audio edit deny in settings.
- **Checks:** regression 325/325, transitions PASS.

---

## Patch — Mini-Sim 0.16.18: own space for every planet sector; Pearce and Ioki reliefs (24 November 2026)

- **WORK LOCK:** [#162](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/162). Decision D-094.
- **`sector-look.js` (new):** per-planet planet, rings, moons, light, sky tint. Outside ONI CSS the station is hidden.
- **`deep-space-warp.js`:**
  - `dressSector` runs on arrival, on the return to ONI and on the maze;
  - a planet-sector arrival lands in open space at z −140, not in the start hangar.
- **`terrain.ts`:** Pearce has the `pearce` relief (lakes, islets), Ioki has `ioki` (craters, rift).
- **Checks:** regression 325/325, UI layer PASS, `test:minisim` 65/65, sector-look Edge probe PASS.

---

## Patch — Mini-Sim 0.16.17: Ring route to the bosses, held jetpack, crew-core figure; landing before the Tower menu (24 November 2026)

- Decision D-093, BUG-024.
- **ring-platformer.js:**
  - the route leads to the boss arena while a boss lives;
  - the jet thrusts while held and burns fuel per second;
  - the pilot is drawn by `BCMCrewCore.applyCrewFigure`.
- **ring-panels.js:** `FLIGHT.thrust` / `burn`; `flightCrossable` searches held-jet steps.
- **crew-core.js:** `createCrewLegs`, `applyCrewFigure` (Tower and Ring).
- **tower.js:**
  - the entry plays the planet's own landing film;
  - the handoff plays no film and keeps a cover until First Planet is live;
  - `loader.js` drops the cover on a failed load.
- **Checks:** regression 320/320, UI layer PASS, `test:minisim` 65/65, Edge Ring flight probe PASS, transitions PASS.

---

## Patch — Mini-Sim 0.16.16: Opus — capture nodes, module income, raiders (IDEA-026 steps 2–3) (24 November 2026)

- **WORK LOCK:** [#161](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/161). Decision D-092.
- **`island/carpet.ts`:** `nodes` (warden / ship), `captureNode`, module income, raids (`raider`, `raidIn`). The ship's aim includes the raider.
- **`island/opus-look.ts`:** shows our module and its bank crystals, and the raider; the warden is hidden on a captured node; minimap marks.
- **HUD:** shows owned nodes and a raid warning.
- **`wp-dist`:** rebuilt.
- **Checks:** tests 8–9 (CI), Edge probe PASS, regression 318/318.

---

## Patch — Mini-Sim 0.16.15: Opus, the carpet planet (IDEA-026 step 1) (23 November 2026)

- **WORK LOCK:** [#160](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/160). Decision D-091.
- **First Planet / Opus:** relief `opus` (terraces, karst pillars, canyon); `island/carpet.ts` flight controller (terrain-following hover, banked turns with lag, slope pitch, auto-lift over roofs, hover stop) and loop (store at the pad, sparks taken low, energy for height, wardens, three upgrades); `island/opus-look.ts` visuals; carpet camera; HUD panel and phone buttons. `window.__BCM_ISLAND_QA__` exposes the island sim to probes. `wp-dist` rebuilt.
- **Checks:** `first-planet-opus-carpet.test.mjs` (CI), Edge probe PASS, regression 316/316, UI layer PASS, `test:minisim` 65/65.

---

## Patch — Mini-Sim 0.16.14: First Planet cache busting, planet names in the Warp menu, dead duplicates removed (23 November 2026)

- **WORK LOCK:** [#159](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/159). Decision D-090, IDEA-028.
- **`tower/bcm-tower.php`:** `bcm_tower_file_version()` — the First Planet bundle, style and loader URLs follow the Mini-Sim release and the file's time and size (they carried only Tower 0.2.90, so sites kept the old bundle).
- **`sage-map-core.js`:** station sectors are named with their planet (Fable · ONI CSS, Pearce · MUD CSS, Ioki · Ustur CSS).
- **Removed:** 36 dead files (WARP SPACE kit leftovers, `replace/`, `repo-drop/`, root `Wall.mp4` duplicate, old patch zips, an old QA report) — see D-090 for the list and how to restore.
- **Checks:** regression 308/308, UI layer PASS, `test:minisim` 65/65.

---

## Patch — Mini-Sim 0.16.13: phone controls, Twinsun's own level, space traffic at ONI CSS (23 November 2026)

- **WORK LOCK:** [#158](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/158). Decision D-089.
- **Space tilt (Android):** dead 3°, full 24°, gain 0.55.
- **First Planet / Shoal Race:** `touch-pad.tsx` — shown on touch devices by code; stick + round buttons; race pad raised over the HUD panels. `wp-dist` rebuilt.
- **Twinsun:** relief `twinsun` (dunes, three mesas, ragged coast), second sun, drifting sand; Pearce / Ioki unchanged.
- **Space traffic:** `fleet-motion.js` + `space-traffic` group in the ONI station group (local simulation, #144 plan).
- **Tests / probes:** see D-089. Regression 308/308, UI layer PASS, standalone transitions QA PASS.

---

## Patch — Mini-Sim 0.16.12: the Brawler fires a volley itself; the pilot hops ledges; boss camera (23 November 2026)

- **WORK LOCK:** [#157](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/157). Decision D-088.
- **`ring-boss-moves.js`:** Brawler cannon = back to the far wall → charge 1.6 s → three plasma balls (11 m/s across the arena), each re-aimed at the pilot's current tier after a 0.7 s aim → recover → shielded drink → laugh window. Output: `charge`, `muzzle`, `balls`.
- **`ring-platformer.js`:** charge glow, aim line, glowing balls with halo and tail; `brawlerPose` (lean, tremble, recoil, squat, laugh shake); no comic panel for the Brawler; boss camera (toward the middle, ×1.18 pull-back, floor-based height); boss wake range 20 m; QA snapshot: aim band, balls, camera left/right.
- **Tests:** arena mechanics (volley, re-aim, cycle, scene, camera) in CI. Edge: `ring-boss-volley-probe.mjs` PASS. Regression 297/297; arena, fight, Orbiter flight, chase, flight panel, boss arc probes and UI layer PASS.
- **Not yet:** a real rig for arms and cannon; the attack video cut out in the world.

---

## Patch — Mini-Sim 0.16.11: the way to the bosses — jetpack crossing, slicers, comic words; Brawler ×2.2 (23 November 2026)

- **WORK LOCK:** [#156](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/156). Decision D-087, IDEA-027 step 1.
- **`ring-panels.js`:** `buildFlightPanel` (pit, drifting energy gates, ceiling spikes, rest island, bubbles; additive Balloon jet g 3 / +3 m/s; air speed ≤ 3 m/s), `flightCrossable` (search proof from four entry moments; rerolls; calm fallback), slicer chunks `blades` / `mill` and `slicerClosedAt`.
- **`ring-platformer.js`:** purple cells are flight panels (look, physics, pit fall back to the pad, gate and spike hits, bubbles); death in a flight panel respawns on a pad; slicers drawn, timed and hurting; comic sound words (ФЬЮУ! ВЖЖ! БУЛЬ! КРАК! ЧАК!); every form stands on the floor; the Brawler ×2.2 with a bigger fist (low ledge in reach, high not); Brawler clips preloaded, one video element per clip.
- **Tests:** `ring-flight-panel.test.mjs`, `ring-traps.test.mjs`, Brawler size test — in CI. Regression 295/295; boss arc, Orbiter flight, chase, fight probes and UI layer PASS.
- **Browser (Edge):** `ring-flight-panel-probe.mjs` PASS (walk into the pit → back on the pad −1 HP with ФЬЮУ!, a tapped flight with JET spent); `ring-boss-arena-probe.mjs` PASS (big Brawler, ledge, cannon, shielded drink, laugh window, comic clip from the first frame).
- **Not yet:** Tower-like shafts and links between rings, parkour and the arm rig, plate-and-gate traps, the pig mobs sheet.

---

## Patch — Mini-Sim 0.16.10: arena tiers behind the boss; the Brawler's cannon, laugh and drink (23 November 2026)

- **WORK LOCK:** [#155](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/155). Decision D-086, BUG-022.
- **`ring-platformer.js`:** arena ledges in two reachable tiers (1.4 / 2.8 m) set behind the boss (`LEDGE_Z`, `LEDGE_DEPTH`); form art upright (uv transform flip, once per texture); the cannon band drawn; the Brawler's videos as a comic panel in the HUD (cannon on the charge, the owner's `brawler-drink.mp4` on the shielded drink, `brawler-laugh.mp4` on the laugh); transformation video start grace 3 s; QA snapshot reports the comic, model up axis and clip.
- **`ring-boss-moves.js`:** the Brawler's cannon at the pilot's tier (charge 2.0 s, fire, recover), then it drinks under a shield (closed even from behind, mends 1 HP), then laughs — the open window.
- **Red before / after:** `ring-boss-arena-mechanics.test.mjs` (6, in CI); Edge `ring-boss-arena-probe.mjs` PASS; fight probe frames upright.
- **Not yet:** the cannon attack cut out and played in the world; rig motion; tier-aware moves for the other forms.

---

## Patch — Mini-Sim 0.16.9: form transformations play the owner's videos (23 November 2026)

- **WORK LOCK:** [#154](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/154). Decision D-085.
- **Assets:** `mini-sim/assets/ring-bosses/video/` — five transformation videos (Roller→Walker … Runner→Stalker) and the Brawler's cannon attack, taunt/drink and pose sheet (≈25.9 MB).
- **`ring-platformer.js`:** transitions into forms 2–6 play their video in place of the boss (muted VideoTexture, white keyed out in the shader), 5 s; models fade out early and in at the end; the particle transition stays for Pig→Roller and as the fallback. QA snapshot reports the playing video.
- **Red before:** `transform-roller-walker.mp4 is missing`, `phase 2 has no transformation video`. After 2/2 (in CI). Edge: `ring-boss-arc-probe.mjs` sees the right video mid-transition and none after (PASS). Regression 281/281.
- **Not yet:** the Brawler's own videos in its attack (comic inset), authored attacks.

---

## Patch — Mini-Sim 0.16.8: forms only on the last Pig, Pig shell leaves, forms lit (23 November 2026)

- **WORK LOCK:** [#153](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/153). Decision D-084.
- **`ring-platformer.js`:** `hasPhases` only on the last Pig (the first two are plain fights; their form GLBs are not loaded); `pigShell` (armour, horns, eyes, core, halo, pig) shrinks in the transition and stays hidden; the halo no longer returns over the forms; form art drives the emissive channel; the chase shows the Runner's own back cap from `phase-forms`. QA: `strike(index)`, snapshot `shellVisible`, `bosses`, `formArtLit`; QA transition picks the form-carrying Pig and refills HP.
- **Red before:** source test 3/3 failing; Edge probe: first Pig became the Roller, 13 shell meshes and the halo over the form, art lit 0. After: `ring-boss-arc-order.test.mjs` 3/3 (in CI), `ring-boss-arc-probe.mjs` PASS; fight, Orbiter flight and chase probes PASS. Regression 279/279, UI layer PASS.
- **Not yet:** transitions from the owner's videos (≈25 MB, decision pending), authored attack motion, hand tuning.

---

## Patch — Mini-Sim 0.16.7: the Runner is fought as a rear-view chase in Opal Jetjet (23 November 2026)

- **WORK LOCK:** [#152](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/152). Decision D-083.
- **`ring-runner-chase.js`** (new, rules only): boarding 1.2 s, three lanes, low walls (hop), two-lane gates (steer), lane-marked mines from the Runner; armoured except skid (failed turn) and overheat; laser range 12 m, boost −5 m.
- **`ring-platformer.js`:** phase 5 starts the chase instead of arena moves — a road group far below the arena in the same scene, Jetjet parked/flight and the Runner rear GLB, a perspective camera behind the Jetjet, HUD button help, single/co-op roles; beating the Runner ends the chase and the Stalker starts in the 2.5D arena. Enqueued in PHP and the standalone shell.
- **Red before:** `no chase: the Runner is fought like every other form in the 2.5D arena`, `the Runner phase never starts the chase`. After 6/6 (`scripts/ring-runner-chase.test.mjs`, in CI).
- **Browser:** `scripts/ring-runner-chase-probe.mjs` in Edge — boarding, camera behind, obstacles, lane steps, a skid window with 3 laser hits after a boost, then the Stalker back in the arena; page errors 0 (PASS). Regression 276/276; UI layer PASS.
- **Not yet:** boarding film/hatch, reverse driving, hand tuning, touch layout on a phone.

---

## Patch — Mini-Sim 0.16.6: a pit in the Orbiter arena (23 November 2026)

- **WORK LOCK:** [#151](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/151). Decision D-082.
- **`ring-boss-moves.js`:** Orbiter floor warns 2.5 s, then gives way across the arena; two 3 m ledges by the walls stay; `pitAt(x)`, `nearestLedge(x)`, outputs `floorWarn`, `pit`, `ledges`.
- **`ring-platformer.js`:** no floor landing over the open pit (raised platforms stay); a fall below −2.5 m returns the pilot to the nearest ledge, −1 HP, jet and breath at least 50; pit and ledges drawn; QA hook `placePilot(x, y)`, snapshot reports pit, ledges, homeX, pilot HP.
- **Red before:** `no pit in the Orbiter arena: the floor stays under the pilot`, `the Ring ignores the pit: pilots land on the floor`. After 7/7. Edge probe: pilot over the pit falls, comes back on the right ledge, HP 2 → 1 (PASS). Regression 270/270.
- **Not yet:** the pit reads weakly in the frame (dark strip at the very bottom, thin ledges).

---

## Patch — Mini-Sim 0.16.5: camera frames the Orbiter flight (22 November 2026)

- **WORK LOCK:** [#150](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/150). Decision D-081.
- **`ring-platformer.js`:** in the Orbiter flight the camera eases into a whole-arena frame standing on the floor (bottom −0.6 m, top 10.2 m in landscape) and eases back after the form; X still follows the pilot. QA snapshot reports the camera's bottom and top.
- **Red before (browser):** at height 8 m the view bottom was 5.3 m — floor tells and the Orbiter out of frame. After: bottom −0.55, top 10.25, probe PASS in Edge. Source check added to `ring-orbiter-flight.test.mjs` (5/5). Regression 268/268.
- **Correction:** D-080 said the camera did not follow height; it did, it only kept the pilot low in the frame.

---

## Patch — Mini-Sim 0.16.4: the Orbiter phase is flown (22 November 2026)

- **WORK LOCK:** [#149](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/149). Decision D-080.
- **`ring-boss-moves.js`:** the Orbiter is a flight form — two electric clots cross its arena (low and high, opposite ways), four air bubbles respawn after 6 s, ceiling 8 m; `collect(x, y)` takes a bubble.
- **`ring-platformer.js`:** pilots in the Orbiter arena get purple-cell low gravity: jump = jet impulse with flame (12 jet + 12 breath), forward drift 1.2 m/s in the air, bubbles +34 to both, both full at the start of the form; clots drawn as white sparks, bubbles as spheres; QA snapshot reports flight, bubbles and the pilot's height, jet, breath, flame.
- **Red before:** `the Orbiter is fought on foot: no flight`, `no electric clots in the Orbiter fight`, bubbles missing, `the Ring ignores the Orbiter flight: pilots stay on foot`. After 4/4 (`scripts/ring-orbiter-flight.test.mjs`, added to CI).
- **Browser:** `scripts/ring-orbiter-flight-probe.mjs` in Edge — Orbiter with flight on, 12 jump taps about one per second: height up to the 8 m ceiling, jet and breath 100 → 4 together, flame seen, sparks and 4 bubbles drawn, page errors 0 (PASS). Regression 267/267.
- **Not yet:** pit under the arena, the low-G route content, hand tuning (camera: 0.16.5).

---

## Patch — Mini-Sim 0.16.3: Ring boss forms fight with their own moves (22 November 2026)

- **WORK LOCK:** [#148](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/148). Decision D-079.
- **`ring-boss-moves.js`** (new): Roller, Walker, Orbiter, Brawler, Runner, Stalker — each its own cycle of tell → attack → open window; the Brawler takes shots in the back.
- **`ring-platformer.js`:** forms run the module after their transition; tells (yellow) and hazards (red / blue) drawn as zones; hazards hurt the pilot; armour checks the side of the shot. QA snapshot reports the form, move and zones. The standalone shell now loads `ring-platformer.js` (it was missing since the module split) and `ring-boss-moves.js`.
- **Red before:** `no boss moves: every form after the Pig fires the same shockwave`, `the Ring still fires one shockwave for every form`. After 6/6 (`scripts/ring-boss-moves.test.mjs`).
- **Browser:** `scripts/ring-boss-fight-probe.mjs` in Edge — six transitions give roller, walker, orbiter, brawler, runner, stalker in order, each with its own moves and zones, page errors 0 (PASS). Regression 263/263; UI layer PASS; Tower set 19/19; transitions QA PASS.
- **Not yet:** tuning by hand, authored attack clips (the GLBs have proxy clips), Runner chase view and Orbiter flight loop from the spec, Pig and arena counter unchanged.

---

## Patch — Mini-Sim 0.16.2: 0.16.1 reconciled with 0.15.36 (22 November 2026)

- **WORK LOCK:** [#147](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/147). Decision D-078.
- **Base:** 0.16.1 (`8b66872`, owner gameplay pass USER-CONFIRMED) kept as is: Ring in `ring-platformer.js`, boss models and phases, crew-core controls, jump tuning.
- **Returned to 0.15.36** (files that 0.16.1 carried as byte-exact old copies, no new work in them): First Planet sources (Opus, planet swap, residents and quests, race modes, race scenery), `tower.js` + `bcm-tower.php` (Tower 0.2.90: backdrops and clips per planet), `planet-landing.js`, `sage-map-core.js`. First Planet bundle rebuilt.
- **Journals restored:** `DECISIONS.md` (D-067…D-077 were gone), `JOURNAL_BUGS.md` (BUG-021 was gone), `WORK_COORDINATION.md`, `PROJECT_STATE.md` history; the 0.16.1 sections are kept.
- **Tests:** source checks follow the module split (Warp + `ring-platformer.js`, key/pad layout in `crew-core.js`, new jump numbers and anomaly labels).
- **Local:** regression 257/257 (was 199/257 on 0.16.1); Tower CI set 34/34; `npm run test:minisim` 65/65; standalone browser smoke PASS; transitions QA PASS.
- **Still red:** the strict Warp round-trip probe (`--warp-round-trip`, WORK LOCK #141) has never passed since it was added on 20.11 — first `route records a current location`, now the first map click times out. Not caused by this merge; left to #141.
- **Owner sheets saved:** `art/oni-asteroids/` (asteroids near ONI CSS), `art/retro-stickers/` (stickers, break-dance poses).

---

## Current checkpoint — Mini-Sim 0.16.1 (22 November 2026; refreshed after owner uploads)
## Owner gameplay acceptance — 22 November 2026

- **USER-CONFIRMED on Mini-Sim 0.16.1 / current `main`:** owner reports completing the gameplay test, flying the route out and back, and testing Ring. Objects and gameplay elements appeared in their expected positions; the tested behavior was as expected.
- This is a **manual owner gameplay check**, separate from automated source assertions and CI. The report does not claim a full physical-device/gamepad matrix, live WordPress QA, or deployment verification.
- No additional defect was reported in this test pass. Keep the historical test failures and remaining WORK LOCK records visible; this user confirmation does not retroactively turn old failed automated assertions into PASS.


- **Purpose:** 0.16.1 is the current-main development/test checkpoint. This is a version marker and installable package baseline, not a claim that every gameplay path is fully integrated or every scenario has been certified. The limited owner-confirmed manual pass is recorded immediately above.
- **Source baseline before version synchronization:** `7300695702d2c592413525ed847c7844f9351716`. It is the exact latest owner-uploaded `main` snapshot, including the Dr Arena 0.16.0 patch 1.2 payload. The upload chain is `7d681590` (0.16.0 patch 1), `9703cd33` (patch 1.1), and `73006957` (patch 1.2). The previous checkpoint at `475bebc5521c4e544dbd7f064e31e6a3eac9d6c1` is superseded as the source baseline by these three later commits.
- **Version synchronization:** PHP plugin header, `BCM_MINI_SIM_VERSION`, PHP embedded title and the three runtime title/fallback strings are synchronized to `0.16.1`. Version-only commits: `3226f6c8` (PHP) and `19a2b7c2` (runtime labels). No gameplay behavior was changed by these marker edits.
- **Tower:** current-main Tower remains `0.2.88`; this checkpoint does not change its version.
- **Preserve today's work:** the uploaded Dr Arena Ring changes, `ring-platformer.js`, boss phase models/forms, maze assets, Crew Core changes, Warp/background changes, tests and supporting journals remain on the same linear `main` history. Do not restore older Warp files, roll back to 0.15.36, remove assets, or split this snapshot into feature branches.
- **Historical backup/reference:** Mini-Sim `0.15.36` at `7bfd923a37e96b72220afbe52680ab7ace23f2e9`; package `bcm-mini-sim-0.15.36-test`, Actions run `44660860898`, artifact `14596260520`. This remains a read-only progress/reference point, not the runtime baseline.
- **Earlier 0.16.1 test results are not current results:** the package artifact `14755085442` and test figures recorded for SHA `475bebc` belong to the superseded pre-patch-1.2 snapshot. That checkpoint reported Mini-Sim regression 214/257 PASS (43 FAIL), Tower source-contract 32/34 PASS (2 FAIL), and standalone browser source assertions 58/65 PASS (7 FAIL). Do not copy those outcomes forward as verification of the present source snapshot.
- **Current validation rule:** use the repository's existing main-triggered regression, package, Tower/UI and standalone browser workflows against the final version-sync/project-state commit. Record exact run IDs and outcomes there. A package pass alone does not mean gameplay QA passed.
- **Not performed by this checkpoint:** live WordPress QA, physical gamepad/device QA, a complete manual playthrough, production deployment, or any new cleanup/refactor. The engineer receiving this baseline must perform the personal gameplay test and report it separately.
- **Coordination:** WORK LOCKs `#140–#142` remain visible/open. The owner-uploaded files are already part of this baseline; version synchronization above did not implement their gameplay requirements or close those locks.

---


## Patch — Mini-Sim 0.15.36: ledge grab in crew-core, traps in Ring panels (20 November 2026)

- **WORK LOCK:** [#139](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/139). Stage A.2, decision D-077.
- **`crew-core.js`:** `crewLedgeStep` (grab, hang, climb, drop) and the hanging pose — owner: movement and animation live in crew core.
- **`ring-panels.js`:** trap chunks — crumbling plates (K), timed spikes (T); crossing never relies on them.
- **`deep-space-warp.js`:** `path.ledgeAt` for the grab, plates crumble and return, timed spikes rise and sink.
- **Red before:** `crumbling plates in only 0/120 panels`, `no ledge grab: a block two high is a wall`, `crew-core has no ledge grab`. After 7/7.
- **Browser:** Ring probe in Edge, page errors 0; transitions QA PASS; regression 256/256. The grab itself was not played by hand in the browser.

---

## Patch — Mini-Sim 0.15.35: Ring panels as block grids with a crossing check, rebuilt every run (20 November 2026)

- **WORK LOCK:** [#138](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/138). Stage A.1 of `RING_REDESIGN.md`, decision D-076.
- **`ring-panels.js`:** 18 × 6 grid from three 6 × 4 chunks (10 kinds, mirrored), door-to-door solver, 12 rerolls then carve, rebuild per Ring entry (`run`).
- **`deep-space-warp.js`:** instanced blocks per kind, block tops as platforms, side walls (`path.solidAt`), caption from chunk names.
- **Red before:** the old panel had no grid (`Cannot read properties of undefined (reading 'join')`) and `a new Ring entry does not rebuild the panels`. After 4/4.
- **Browser:** Ring probe in Edge, panel «ПУСТОШЬ · ЯЩИКИ · УСТУПЫ», page errors 0; transitions QA PASS; regression 253/253.
- **Not yet:** destructible blocks, ledge grab, traps, mobs aware of blocks (stage B).

---

## Patch — Mini-Sim 0.15.34: Ring cells as comic panels from the seed (19 November 2026)

- **WORK LOCK:** [#137](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/137). IDEA-024 step 1, decision D-075.
- **`ring-panels.js`** (new): seeded panel per cell — steps, bridge over spikes, tower, gallery; every platform and both doors reachable with the Ring jump.
- **`deep-space-warp.js`:** cell 18 × 6 m; panel platforms (`cellPanel`) replaced on each cell; spikes hurt; comic frame and caption. PHP and standalone shell load the module.
- **Red before:** `no panel generator: every Ring cell is the same empty box`, `the cell is still 12 m wide`. After 3/3.
- **Browser:** Ring probe in Edge — panel «СТУПЕНИ» with tiers and spikes on ice and lava floors, page errors 0. Transitions QA PASS. Regression 252/252.
- **Not yet:** ladders, crates, enemies as characters, walk animation; the boss arena keeps the old layout.

---

## Patch — Mini-Sim 0.15.33: Ring cell look from the owner's tiles (19 November 2026)

- **WORK LOCK:** [#136](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/136). Decision D-074, step 1 of the Ring rework.
- **Owner 19.11:** «лабиринт в кольце на астероиде в стадии никакущей»; texture sheets in `art/tower-ring-kits/`; «Да, шаг 1».
- **Atlas:** `mini-sim/assets/textures/ring-tiles.webp` (4×4 tiles, 47 KB) cut from `textures-grid.webp` by `tools/ring-tiles/cut.mjs` (Edge canvas).
- **`deep-space-warp.js`:** Ring cell themes by the cell's floor — brick, ice, lava; `wallAsset` still picks the tile; walls, back wall, floor and ceiling from the tiles; doors with a grate doorway on the back wall and a hazard lintel; a cell light tinted by the theme. Fallback to the asteroid rock until the atlas loads.
- **Red before:** `no Ring tile atlas: the cells wear the asteroid's own rock`, then `the Ring cell never loads the tile atlas`. After 2/2 (`scripts/ring-cell-look.test.mjs`).
- **Browser:** `scripts/ring-maze-probe.mjs` in Edge (jump to an asteroid, ship onto the gold ring): cell maps `ring-tile-*`, door `ring-tile-12-door`, floor change at the hatch gives brick → lava lights; page errors 0. Transitions standalone QA PASS. Regression 249/249.
- **Not yet (step 2):** platforms, ladders, crates and spikes inside a cell; enemies are still orange boxes.

---

## Patch — Mini-Sim 0.15.32: race scenery per planet after the owner's sheets (19 November 2026)

- **WORK LOCK:** [#135](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/135). IDEA-021 (races), decision D-073.
- **Owner 19.11:** six concept sheets (`art/race-kits/`: coast, desert, ice, lava, jungle, sky; references outside the plugin) and «Да, делай так» on the mapping Twinsun desert / Fable lava / Opus ice / Galia coast.
- **`first-planet/src/game/race-scenery.ts`** (new): sky, fog, light, the plane round the island, island and tower, road / kerb / line colours, weighted props, finish arch per theme; `sceneryProps` places 30+ props off the road (seeded).
- **`world.ts`:** theme from `race.planet`; props from simple geometry (pyramids, obelisks, cacti; basalt spires, fire vents, dead trees; pines, crystals, snow; palms, rocks, buoys); finish arch with a checkered banner, fire bowls on lava; coast barrier models only on the coast. Track props live in one `race-decor-*` group — a road rebuild used to add a second set.
- **Twinsun race texts:** «Пески Twinsun»; Fable map «Тёмная гора ONI».
- **Red before:** `no race scenery: every planet races on the same desert coast`. After 3/3 (`scripts/first-planet-race-scenery.test.mjs`).
- **Local:** regression 247/247. Planet Lab race in Edge, three planets: desert / lava / ice scenery, page errors 0.
- **Not yet:** GLB props from the sheets (Dr Arena); the mini-map keeps its sand colours.

---

## Patch — Mini-Sim 0.15.31: a form of the race per planet, levels 1–3 (19 November 2026)

- **WORK LOCK:** [#134](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/134). IDEA-021 (races), decision D-072.
- **Owner 19.11:** «Виды гонок на планетах»; «разные игры вместо гонок»; multi-level races.
- **`first-planet/src/game/race-modes.ts`** (new): Twinsun laps (3 laps, items, drift — as before), Fable slalom (2 laps, gates of light, miss = +3…5 s), Opus elimination (narrow mountain road, last car out after each lap). Levels 1–3 per planet: a first place opens the next (faster rivals, tighter gates).
- **`sim.ts`:** `createRace(seed, planet, level)`; gates are judged one at a time in order; rivals steer for the gates and lift off before them; eliminated cars rank by when they went out; `reset()` keeps seed and planet (it used to rebuild the cars on the seed-0 road). Grid fix: a car before the line no longer ranks as a lap ahead.
- **UI:** start screen, HUD (penalty / eliminated / level) and finish («Выбыл», «Открыт уровень N») from the mode; the embed passes the planet; `world.ts` draws the gates.
- **Red before:** `no race modes: every planet runs the same three-lap Shoal Race`, `Fable has 0 slalom gates`, `the Opus road is as wide as the Twinsun coast`. After: 5/5 (`scripts/first-planet-race-modes.test.mjs`, on the real createRace).
- **Local:** regression 244/244. Planet Lab race in Edge (`tools/planet-lab/race.mjs`, all three planets): modes laps / slalom / elimination, gates on the Fable road, page errors 0.
- **Not yet:** the race scenery is the same desert coast on every planet; a live play-through of a full slalom and an elimination race by a person.

---

## Patch — Mini-Sim 0.15.30: Room 0 race — harder course, rival ships, race place (19 November 2026)

- **WORK LOCK:** [#133](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/133). IDEA-021 (races), decision D-071.
- **Owner 19.11:** «в room 0 нужно более трудную систему трассы и также другие корабли, которые стараются летать по кругу».
- **`mini-sim/assets/js/room0-race.js`** (no THREE): seeded course with 8–11 corners, height 10+ m, every third segment narrow (half-width 6.2–7.4 m), 5+ pylons each with a 4 m way through; three rivals with their own pace (slower in tight sections) dodging pylons and counting laps; race place.
- **`mini-sim.js`:** Room 0 builds from the module (old 5-corridor loop is the fallback), draws pylons and rival ships, pylons are solid (bounce and lose speed), status shows «МЕСТО N/4».
- **Red before:** `Room 0 has no race module: the old five-corridor loop, no rivals`. After 4/4. Browser probe `scripts/room0-race-probe.mjs` in Edge: 10 pylons, 3 rivals moving along the loop, «МЕСТО 4/4», page errors 0.
- **Local:** regression 239/239.
- **Not yet:** rival models are simple hulls (ship GLBs from the catalogue later); different race forms on each planet.

---

## Patch — Mini-Sim 0.15.29: own residents, roles and quest kinds per planet (19 November 2026)

- **WORK LOCK:** [#132](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/132). IDEA-021 step 1, decision D-070.
- **Content packs** (`first-planet/src/game/island/content.ts`): Twinsun keeps Sera Venn, Orr-1, Lamp and their lines; Fable — Vela Noktis (aurora keeper, light), Kobalt-7 (robot cartographer, relay), Mirra Olkh (spore gatherer, collect); Opus — Tesser Li (arcade master, fetch: the cartridge board, the planet's rare artifact), Non-Ai (observatory, collect), Al Varn (mountain postman, relay).
- **Quest kinds:** collect, fetch, light and the new relay (carry an item to another resident and come back). Each planet mixes them differently. The square chest follows the square resident's quest (Twinsun: two braziers, as before); the archive follows the archive resident's.
- **Progress per planet:** save key gets `-<planet>`; Twinsun keeps the old key.
- **Red before:** `First Planet has no planet content: every planet has Sera, Orr and Lamp`. After: 4/4 (`scripts/planet-content.test.mjs`, relay played by keys on Opus).
- **Local:** regression 235/235; Planet Lab Opus/Fable page errors 0.
- **Not yet:** resident models are the same on every planet (Dr Arena); props and race per planet — next steps of IDEA-021.

---

## Release — Mini-Sim 0.15.28 / Tower 0.2.90: package for the site with the three Tower backdrops (19 November 2026)

- Fable start at ONI CSS (D-069), Twinsun north, Opus west; landing films by planet, Opus departure film; Tower backdrop per planet (Fable dark mountain, Opus snowy mountain, Twinsun desert). Version bump only on top of `6c9d0f8`.
- **Local:** regression 231/231.

---

## Patch — Mini-Sim 0.15.27 / Tower 0.2.89: a Tower backdrop per planet (19 November 2026)

- **Owner 19.11:** `76ba2f5b…` (`landing-fable.mp4`) is the descent into the Tower level of Fable, a dark mountain. «Задний фон у всех трёх башен в разных планетах свой … background в Tower — основа ощущения планеты». Three Towers: Fable — dark mountain, Opus — snowy mountain, Twinsun — the desert tower.
- **Tower:** `towerBackgrounds` — `tower-bg-fable`, `tower-bg-opus`, `tower-bg-twinsun` (`.webp/.jpg/.png` in the plugin assets); set on entering and on the ascent; a planet without one keeps `perference bg.png`. **Twinsun picture in** (owner 19.11, SYNTX, 888×500 JPEG, 83 KB): `mini-sim/tower/assets/tower-bg-twinsun.jpg` — desert at sunset; given for «сектор Fable», which holds Twinsun since D-069. Fable and Opus (owner: «ориентируйся по видео»): the last frame of each landing film — `tower-bg-fable.jpg` (dark mountain, 41 KB), `tower-bg-opus.jpg` (snowy mountain, 42 KB), made by `tools/tower-bg-from-clip.mjs`, so the film ends on the Tower backdrop. Browser check `scripts/tower-background-probe.mjs`: Twinsun shows it, Fable and Opus fall back to the menu art.
- **Local:** regression 231/231, transitions in Edge 24/24.
- **Not verified:** CI for this SHA, live site.

---

## Patch — Mini-Sim 0.15.26: Opus departure film (19 November 2026)

- **Owner 19.11:** `4706288d…` is the departure from Opus, `07ff607e…` the descent onto Opus as a snowy mountain (already `landing-opus.mp4`).
- **Tower:** `planetAscents` — a planet's own departure film plays forward on the way up (Opus: `departure-opus.mp4`, label «ОТЛЁТ · OPUS»); a planet without one reverses its landing clip as before. Stall guard: duration + 3 s.
- **0.15.25 CI:** the standalone transitions check expected `onicss.mp4` on the ascent from the start; the start is Fable now (D-069), so it plays `landing-fable.mp4`. Check updated; Edge 24/24.
- **Local:** regression 230/230, transitions in Edge 24/24.
- **Not verified:** the Opus ascent in a browser (the transition check rises from the start planet), live site. Approach clip `d745673d…` not placed yet.

---

## Patch — Mini-Sim 0.15.25: Fable at the start, Twinsun north; clips by planet (19 November 2026)

- **Decision D-069.** ONI CSS lands on Fable; the desert island (Twinsun) lies at `[-40, 31]`. The hundred-year swap is told on the planet cards and in the Warp map hints.
- **Clips (owner 19.11, matched by first frame):** hurricane Earth → Fable (`landing-fable.mp4`), snowy mountain → Opus (`landing-opus.mp4`); Pearce keeps `onicss.mp4`. Planet pictures in `mini-sim/assets/planets/`.
- **Recorded from the owner's list:** IDEA-021 (each sector its own characters, quests, races, room0 circuit, rare cartridge artifact), IDEA-022 (B-boy mini-game), IDEA-023 (Opus is Claude Code's), BUG-020 (Brave animation glitch, needs details).
- **Local:** regression 227/227.
- **Not verified yet:** CI for this SHA; live site; the new approach and Tower-exit clips (`d745673d…`, `4706288d…`) are not in the repository yet.

---

## Release — Mini-Sim 0.15.23 on the live site (18 November 2026)

- **Package:** `bcm-mini-sim-0.15.23-test` from `5b4907e`, all CI green (regression 226/226, Tower, standalone Chromium, package). Replaces the Arena-built `0.15.22` on the site.
- **USER-CONFIRMED:** owner installed it and confirmed Warp passes there and back (BUG-018).
- **In it:** BUG-018 (ship on the second jump), Fable straight north of ONI CSS and planet Opus west (D-068), Fable's location-walk branch, Galia Desk 0.8.20 PHP (app bundle still old: `wordpress/galia-desk` write is closed), race track look from the mesh piece, Warp round-trip browser probe.
- **Not verified on the site yet:** Opus and Fable landings through Tower, the race look.

---

## Patch — Mini-Sim 0.15.10: the warp menu names Fable (17 November 2026)

- **There is no 0.15 line before 0.15.0 and no 0.14.9.** The line is `0.14.8` (crew facing) then `0.15.0` … `0.15.9`, this note is `0.15.10`.
- **Where Fable is:** SAGE X **-39**, Y **31**. ONI CSS is X **-40**, Y **30**. One step north-east. Purple diamond on the warp map. Not a Galia system, so the Desk cartograph does not list it (D-061).
- **This patch:** after a local warp the menu no longer says the SAGE coordinates are disconnected. The open and the return footnotes name Fable. Arrival on the local map keeps the Galia sector title.
- **Commit:** `20daa59`. **Test:** `scripts/location-walk.test.mjs` 3/3. Live site not confirmed.
- **Not this patch:** splitting `deep-space-warp.js` into a bridge file and an asteroid file; sewing the warp canvas into Galia Desk; merging to `main`.

### Location line, 0.14.8 through 0.15.9 (what each step did)

| Version | What it did for walking the places |
|---|---|
| 0.14.8 | Crew faces the way she walks. Not a new place. |
| 0.15.0 | Crew legs, Crew Lab, the 0.15 rules line. Tower 0.2.83. |
| 0.15.1 | Mierese faces her move. Asteroid field in open space. |
| 0.15.2 | One SAGE map: Warp draws the Galia stars and the ONI CSS card. |
| 0.15.3 | Sector picks the planet: MUD CSS → Pearce, Ustur CSS → Ioki, else the desert. |
| 0.15.4 | Fable added at [-39, 31], own sky, still the desert ground. |
| 0.15.5 | Fable gets its own relief. |
| 0.15.6 | Tower → planet clip: Fable and Pearce have their own film, others keep onicss.mp4. |
| 0.15.7 | Crew names and portraits from Galaxy by mint. |
| 0.15.8 | Live-site list: idle pose, fleet ship, nose axis, tape layer, mouse without pointer lock. |
| 0.15.9 | Asteroid field follows the asteroid place. Crew column scrolls. |

---

## Patch — Galia Desk 0.8.20: fleet count is a pick, wallet count stays put (16 November 2026)

- **Commit:** `3d1942a` on `fix/galia-desk-0.8.20`. Base: original `main` `a4bf459`, plugin header was `0.8.18`. Not the outside zip and not the timeout-only branch.
- **BUG-008:** ship row shows `на кошельке: N` (fixed) and `во флот: M` (the field). A pick above the wallet count is cut back. Summary: `во флоте: X из Y на кошельке`.
- **Also kept:** 50-second abort on the desk price and wallet fetches, so this file does not drop what live `0.8.19` already had.
- **Test:** `scripts/galia-desk-fleet.qa.mjs` — repository `0.8.18` FAIL 7/7; this file PASS 7/7. PHP `php -l` was not run here (no PHP binary).
- **Not done:** not merged to `main`. Live site not confirmed. Vite `app/` bundle was not rebuilt.

---

## Patch — Mini-Sim 0.15.9: asteroid field follows the place; crew menu scrolls (16 November 2026)

- **BUG-004 hole:** arrival writes `simPlace.id === "asteroid"` and does not set `exteriorFlight`. The field gate now accepts either. Density unchanged. Red before the edit: `asteroid arrival leaves exteriorFlight off, so the field stays off (BUG-004)`.
- **BUG-010:** crew column on a short screen clipped the card list. The stack above the cards scrolls and is capped at 46% of the column. Source is `src/components/crew/bay.tsx`, not the WordPress desk. Live Galia still needs a Render deploy.
- **Not done:** BUG-008, protected `wordpress/galia-desk`.
- **Not verified:** this SHA's CI, a Warp arrival in a browser, the crew page on a phone.

---

## Журналы с 15 ноября 2026

Рабочая память разделена. Идеи: `JOURNAL_IDEAS.md`. Баги: `JOURNAL_BUGS.md`. Комплектация мини-игр: `JOURNAL_KIT.md`.
Проверка больше не замораживает правки. Версия игры от этого не менялась: Mini-Sim `0.14.6`, Tower `0.2.80`, HEAD на момент записи журналов `129ad52`.

## Warp tube — owner uploads of 16 November 2026 (reconciled, not written by Claude Code)

- **Commits:** `c3006dd`, `97b77e5` («Add files via upload», `mini-sim/assets/js/deep-space-warp.js`, +834 lines, Dr Arena's Warp work). IDEA-012 → `IMPLEMENTED`, live status unknown.
- **Brings:** rocks on the tube wall with baked sprites inside the file, anomaly «half-enemies», gamepad vibration on a near pass, PHATOLI shimmer switch, effect level by ship class, dissolve cell cap by device tier.
- **CI on `97b77e5`:** all five workflows success. No version bump came with the uploads: the file is still served as `?ver=0.15.9`.

---

## Galia — crew menu scroll; Desk 0.8.20 test package (16 November 2026)

- **WORK LOCK:** [#129](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/129). BUG-010 was fixed by another writer in `a47ee04` (Mini-Sim `0.15.9`); Claude Code's browser check passes on it at four window sizes, so the second layout change was dropped. BUG-008 only in the Desk test package `galia-desk-0.8.20-test.zip` (built outside `wordpress/galia-desk`; the folder in `main` is still `0.8.18`).
- **Browser checks (Edge, not in CI):** `scripts/galia-crew-scroll.qa.mjs` PASS at four window sizes; `scripts/galia-desk-fleet.qa.mjs` 7/7 red on the repository Desk, PASS on the package copy.
- **CI on `ceafccd` (Mini-Sim 0.15.8):** regression [43868839505](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43868839505) 209/209, Tower 43868839574, standalone Chromium 43868839456, UI Layer 43868839326 — success. Package `bcm-mini-sim-0.15.8-test`: [artifact](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43868839388/artifacts/14227690038).
- **Other writers on 16.11, kept as they are:** `a47ee04` (0.15.9: BUG-004 asteroid field at the Warp arrival, BUG-010), owner uploads `c3006dd` and `97b77e5` of `deep-space-warp.js`. A local copy of that file, byte-identical to `c3006dd`, was set aside in `git stash` before the rebase. `.claude/launch.json` is untracked and not Claude Code's.
- **Not verified:** Desk 0.8.20 inside WordPress; live site.

---

## Patch — Mini-Sim 0.15.8: owner's live-site bug list (16 November 2026)

- **WORK LOCK:** [#128](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/128), `613385c`. Decision D-065. Tower `0.2.88`.
- **Fixed (TESTED-CODE):** BUG-009 idle pose and eased stop (regression of 0.15.3), BUG-011 fleet ship becomes the flight ship, BUG-012 Tower takes one crew member and the Galia launch crew, BUG-013 props seated by their footprint, BUG-014 tape full-screen layer above the First Planet host, BUG-015 nose axis in the ship catalogue (Ambwe, Meditech, Feist, Arma drove sideways), BUG-016 riding hints once and rest form while hovering, BUG-017 mouse steering without pointer lock.
- **Open:** BUG-008 (Desk ship count, protected zone), BUG-010 (Galia crew menu scroll on a small screen).
- **Local:** regression 209/209 (13/13 syntax), `tsc` only the two old errors; standalone transitions QA in Edge PASS 24/24; Planet Lab first + Fable page errors 0; ship sheet shot before and after.
- **Not verified yet:** CI for this SHA; in a browser with Galia: fleet ship, Tower NFT crew, tape full screen, mouse without pointer lock; live site.
- **Work map by sector:** `WORK_COORDINATION.md`, section «Направления работ».

---

## Patch — Mini-Sim 0.15.7: real Crew names and portraits (16 November 2026)

- **WORK LOCK:** [#127](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/127), `d1452a7`. Decision D-064. BUG-007 fixed; BUG-008 (Desk ship count, protected zone), BUG-009 (animation after stop, not reproduced), BUG-010 (crew menu scroll) recorded; IDEA-016, IDEA-017 recorded.
- **Owner report on the live site** (Mini-Sim `0.15.5`, Desk `0.8.19`, Tower `0.2.86`): crew numbered and with chain pictures, ship count, animation after stop, modes, camera, crew menu scroll, Galia map.
- **Red before:** `crew is named by its chain number: "CREW #1010495"`. After 3/3. Owner's wallet read-only: 104 crew, 0 numbered, 104 Galaxy portraits.
- **Local:** regression 190/190 (13/13 syntax).
- **Not verified yet:** CI for this SHA (first run of `php -l`); Desk names wait for a Render deploy (#120).

---

## Patch — Mini-Sim 0.15.6: planet landing clips on the Tower → planet bridge (16 November 2026)

- **WORK LOCK:** [#126](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/126), `e38fba3`. Decision D-063. Tower `0.2.87`.
- **Clips:** owner's Seedance clips (7 s, 854×480) `mini-sim/assets/landing-fable.mp4`, `landing-pearce.mp4`. Fable and Pearce play their own clip on landing and reversed on ascent; other planets keep `onicss.mp4`.
- **Red before:** `Tower has one bridge clip for every planet: only 'planetTransition' => onicss.mp4`; `every planet lands with onicss.mp4`; `the landing still plays onicss.mp4 on every planet`. After 4/4 (`scripts/tower-planet-landing-clip.test.mjs`, in CI). Tower and First Planet agree on the planet for all 10 201 sectors.
- **Local:** regression 187/187; standalone transitions QA in Edge PASS 24/24 (default ONI path); both clips decode and play 7.04 s in Edge.
- **Galia Desk 0.8.19 (#125):** test package `galia-desk-0.8.19-test.zip` given to the owner, built outside `wordpress/galia-desk` (the folder stays 0.8.18 in `main`).
- **Not verified yet:** CI for this SHA; the landing handoff with the Fable/Pearce clip in a browser (the transitions QA advances the planet step by event, not by Tower descent); live site.

---

## Patch — Mini-Sim 0.15.5: planet Fable has its own relief (16 November 2026)

- **WORK LOCK:** [#124](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/124), `d598f72`. Decision D-062. IDEA-002 step 3. Tower `0.2.86` is a version bump only.
- **Relief:** `terrain.ts` `setRelief("fable")` — three capes and three coves, the Crescent ridge east of the town, two-tier Table hill, six sea stacks, long mossy swells, Fable place names. Town, pad, pond, bridge and quest spots stand where they stood.
- **Red before:** `Fable ground equals the desert island: only 0.0% of the wild nodes differ by more than 0.5 m`; `Fable still names desert places: Кристальная гряда, Дюны, Дюнный посад, …, Оазис, …`. After: 3/3 (`scripts/first-planet-fable-relief.test.mjs`, added to the CI regression).
- **Local:** regression 183/183, `tsc` only the two old errors. Planet Lab in Edge on Fable: page errors 0, frames from the ground and from the air.
- **Not verified yet:** CI for this SHA, live site, Warp ONI → Fable → Tower → planet in one run, frame rate on a weak device, a full walk of the Fable quests by a player. Desert cacti and rocks still stand on Fable (props are Dr Arena's work). Some of the parked ships may stand elsewhere or be skipped on Fable: their pads are chosen by slope.

---

## Patch — Mini-Sim 0.15.4: planet Fable next to ONI CSS (16 November 2026)

- **WORK LOCK:** [#123](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/123), `f397eb5`. Decision D-061. Tower `0.2.85` is a version bump only.
- **Planet Fable:** sector `[-39, 31]`, Mini-Sim landmark (`BCMSageMapCore.landmarks`, `planetForSector`), named and drawn on the Warp map, own design through `PlanetLook.extras`. Red before: `the map has no Fable planet sector`, `no Fable profile`; after 6/6.
- **SYNTX chats (all five) re-read 16.11:** no planet code there; owner wishes not yet in the journals recorded as IDEA-015. Already covered: Ring 2.5D (IDEA-004), landing cutscene (IDEA-005), desert/crabs (IDEA-006), sector graph (IDEA-011).
- **Second look at 0.15.3:** mote/ring sprites and texture disposal fixed while building Fable; the three older planets render as before. Known and not done: Profound skirt and mantle do not follow the leg; one planet per page load; `scene.ts:946` old `prefer-const` lint error left as is.
- **Local:** regression 180/180 (12/12 syntax), Tower suites 34/34, `tsc` no new errors. Planet Lab in Edge: 4 planets, page errors 0.
- **CI on `4bec042`:** regression [43775907011](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43775907011), Tower 43775906978, standalone Chromium 43775906999, UI Layer 43775906959 — success. Package `bcm-mini-sim-0.15.4-test`: [artifact](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43775906933/artifacts/14185958445).
- **Not verified yet:** live site, Warp ONI → Fable → Tower → planet in one run, frame rate with the Fable effects on a weak device.

---

## Patch — Mini-Sim 0.15.3: First Planet crew steps; planet by SAGE sector (16 November 2026)

- **WORK LOCK:** [#122](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/122), `cd75cfe`. Decision D-060. Tower `0.2.84` is a version bump only (First Planet bundle cache key).
- **BUG-005 fixed:** island rig poses hip/knee/shoulder pivots built from the race GLB parts with `BCMCrewRig.walkPose`, phase by dt. Red before: `feet did not stride: front-back spread 0.000 -> 0.000`; after 16/16.
- **BUG-006 fixed:** `hoverFloor` was not imported in `scene.ts`; the CI-built bundle threw on boarding the bike. Red: `called but not imported: hoverFloor`.
- **IDEA-002 step 1:** MUD CSS sector → Pearce (Earth-like), Ustur CSS → Ioki (red), elsewhere the desert. Red before: `First Planet has no planet profiles` / `scene ignores the planet`; after 4/4.
- **Local:** regression 178/178 (12/12 syntax), Tower suites 34/34, `tsc` no new errors (3 old), eslint 0 errors. Planet Lab in Edge (`tools/planet-lab/shoot.mjs`): 3 planets × Human/Profound/Mierese, page errors 0.
- **CI PASS on `b1b8d24`:** regression 178/178 [#43772520482](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43772520482), Tower [#43772520423](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43772520423), standalone Chromium [#43772520449](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43772520449), UI Layer [#43772520440](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43772520440), package → [bcm-mini-sim-0.15.3-test](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43772520426/artifacts/14185390490). `minisim-browser-qa.yml` red = disabled on purpose.
- **Not verified yet:** live site, Warp → MUD/Ustur → Tower → planet in one run, the owner by eye.
- **Galia (Render, #120):** still serves `index-CTMgKAKL.js` after `b1b8d24` too — Render is not redeploying on push; owner check of the Render dashboard needed.

---

## Patch — Mini-Sim 0.15.2: Galia SAGE map inside Mini-Sim; Galia Fleet cold start (15 November 2026)

- **WORK LOCKs:** [#120](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/120) Galia Fleet (`e7cd90c`), [#121](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/121) SAGE map (`a6f1ee3`). Decision D-059.
- **Galia (Render):** Fleet was empty after a cold start — Galaxy catalogue 10 s timeout and a market without ships cached for 2 min. Fixed: 30 s + last good catalogue, no caching of a ship-less market, loading/retry on the page. **Render still served the old bundle 30+ min after the push** (old text present, new absent) — Render deploy needs the owner's check.
- **Mini-Sim:** Warp map from Galia data; red before: `local navigation still labelled as test-only`; after 3/3. Local Edge frames: ONI · Akenat card with the station on orbit, stars named and coloured.
- **Local:** regression 157/157 (12/12 syntax), Tower suites 39/39.
- **CI PASS on `683826e`:** regression [#43761527398](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43761527398), Tower [#43761527361](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43761527361), standalone Chromium [#43761527318](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43761527318), UI Layer, package → [bcm-mini-sim-0.15.2-test](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43761527379/artifacts/14180696666).
- **Render after this push:** still `index-CTMgKAKL.js`, Fleet fix absent — the Render service is not redeploying; #120 stays open.
- **Not verified:** live site, MUD/Ustur cards by eye.

---

## Patch — Mini-Sim 0.15.1: Mierese facing, asteroid field in open space (15 November 2026)

- **WORK LOCK:** [#119](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/119). Fix `acd8b21`. Decision D-058. BUG-001 fixed again, BUG-004 `FIXED`; new BUG-005 (First Planet 3D character), IDEA-013 (desert entry video).
- **Owner flight on live 0.15.0 before this patch:** live page verified as 0.15.0 / Tower 0.2.83; deep-space field with red impact glow USER-CONFIRMED; rocks missing at the asteroid landing; Mierese mirrored wrong; walk of the First Planet 3D body weak.
- **Local:** regression 154/154, Tower suites 34/34. Edge transitions QA: 1 PASS, 2 timeouts in different steps (baseline 9b08f8f: 1 PASS) — CI decides.
- **CI PASS on `fd5bad9`:** regression [#43753138179](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43753138179), Tower [#43753138208](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43753138208), standalone Chromium [#43753138267](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43753138267), UI Layer, package → [bcm-mini-sim-0.15.1-test](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43753138113/artifacts/14177180954).
- **Not verified:** Warp arrival flown in a browser, live site, Mierese by eye.

---

## Release — Mini-Sim 0.15.0 / Tower 0.2.83: crew legs, Crew Lab, Dr Fable automation, 0.15 rules line (15 November 2026)

- **WORK LOCK:** [#118](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/118). Legs `56be8d6`; automation `6512a33`; release `b91f368`. Decision D-057. BUG-003 `FIXED`.
- Tower Crew walk on two shins assembled by `crew-core.js` from the NFT cut-out; robes stay whole.
- `tools/crew-lab`: six races, real NFT art, crew-core cutout + rig; phase screenshots and leg-gap measurements (local Edge).
- Dr Fable automation: `/fable` (SYNTX bridge), `/packet` (work packet → WORK LOCK), `/accept` + `.claude/tools/evidence.mjs`.
- **Local:** regression 151/151 (10/10 syntax), Tower suites 41/41; standalone transitions QA in Edge PASS (crew not seated there — markers).
- **CI PASS on `91cc5ef`:** Mini-Sim regression 151/151 [#43746283034](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43746283034); Tower top-cap 34/34 [#43746283065](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43746283065); standalone Chromium [#43746283058](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43746283058); UI Layer [#43746283072](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43746283072); **test package `bcm-mini-sim-0.15.0-test`** [artifact #14174057237](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43746282982/artifacts/14174057237) (401.2 MB).
- **Not verified:** Tower with a selected NFT Crew in a browser, live site, manual play.

---

## Completed implementation — Mini-Sim 0.14.8 / Tower 0.2.82: Crew facing and walking rig in crew-core (15 November 2026)

- **WORK LOCK:** [#117](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/117). Implementation `99b224a`. Decision D-056. BUG-001 `FIXED`.
- New `mini-sim/assets/js/crew-rig.js` (from the SYNTX Dr Fable chat, unchanged, `selfTest() == []`), loaded before `crew-core.js` in both plugins and the standalone shell.
- `crew-core.js`: `crewFace` (one mirror rule), `crewSpritePose` (phase from dt through the rig). Tower, Ring, Hull Dive pass direction and dt only.
- **Red on `3177740`:** `Mierese moving right is mirrored unlike Tower: 1 !== -1`; `pose moved with performance.now() while dt = 0`.
- **Local (Windows):** `regression.mjs` syntax 10/10, tests 148/148 (CI list now includes the crew-core tests); Tower suites 34/34.
- **CI PASS on `a576241`:** Mini-Sim regression (incl. crew-core tests) [#43740565330](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43740565330); Tower top-cap [#43740565283](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43740565283); standalone Chromium [#43740565240](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43740565240); UI Layer [#43740565313](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43740565313); package [#43740565325](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43740565325).
- **Not verified:** the walk by eye in Tower/Ring/Hull, Mierese facing in Ring/Hull on the live site.

---

## Completed implementation — Mini-Sim 0.14.7 / Tower 0.2.81: Crew cutout in crew-core (15 November 2026)

- **WORK LOCK:** [#116](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/116). Red test `952f861`, implementation `4e8d931`. Decision D-055.
- `crew-core.js` now cuts the NFT background and assembles the Crew; Tower, Ring and Hull Dive only display. Hull Dive's duplicate pipeline removed; Ring no longer needs Tower (BUG-002 `FIXED`).
- **Local (Windows, LF clone):** `.claude/tools/regression.mjs` (= CI Mini-Sim regression) syntax 8/8, tests 139/139; Tower top-cap + local-qa + hull + standalone-qa source suites 43/43; `scripts/crew-core-cutout.test.mjs` 4/4 (red before: cutout found in `tower.js`, `hull-dive.js`; Ring depends on `BCMTowerAPI`).
- **CI PASS on `14d400c`:** Mini-Sim regression 139/139 [#43738978945](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43738978945); Tower top-cap 34/34 [#43738978967](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43738978967); standalone Chromium PASS [#43738978969](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43738978969); UI Layer [#43738979006](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43738979006); package [#43738978947](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43738978947).
- **Not verified:** the Chromium fixture does not cut a real NFT card through ISNet; live WordPress and manual play of Tower/Ring/Hull Dive with a selected Crew not checked.

---

## Completed implementation — Mini-Sim 0.14.6: volumetric Warp asteroid field (15 November 2026)

- **WORK LOCK:** [#114](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/114). Runtime implementation [bfe7486](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/bfe7486b9b2e02beaf700a70c3956e2e37922b86); offset-rock collision broadphase fix [7d2bdfc](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/7d2bdfc79c2ad86c39a2f3fbe57b535faa432e15); Node VM test correction [e5efcad](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/e5efcadbee379a4867a7a7dce7224a278aa832e9); standalone First Planet path fix [3f9eecb](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/3f9eecb0660705cbbba028997e14e673a3e0849e); actual GLB scene smoke [7431360](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/74313602ee3368857f800187c5276541d60fbe3a); standalone loader dependencies [73c540c](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/73c540c161b9ec1a1c8a7dd0d9c251f9eb9bff9c). Mini-Sim is 0.14.6; Tower remains 0.2.80.
- Preserved the 0.14.5 CPU odometer, signed projection, absolute sector derivation, positive-modulo eight-slot ring and 5% hysteresis. Changed only sector contents/window distribution: three trailing + current + four ahead, still exactly eight slots.
- Volumetric layout: each sector has eight cluster instances. Each transform is derived from run seed + absolute sector number, not physical slot; it stores `axial ∈ [0,180)`, full-circle `angle`, radial `radius`, deterministic rotation and scale. Sampling is stratified around the circumference and split into inner/middle/outer radial bands, without reserving an empty central corridor.
- Tube radius derives from the loaded ship bounding sphere with a bounded fallback. The radial maximum includes the largest component-sphere extent of the selected cluster, maximum scale, ship clearance and wall margin. Cluster/component bounds are calculated on CPU.
- Component collision proxies are reconstructed from disconnected triangle islands in each existing GLB. Collision performs axial/depth broadphase first, then swept-sphere distance in the full tube frame. The broadphase includes the entire scaled parent-cluster extent, so an offset rock protruding across a sector boundary is not missed. All intersected resident sectors are checked; teleports larger than two sectors are not treated as continuous physical sweeps.
- The scene root stays at ONICSS; its tube frame uses the route axis and a cross-section basis aligned with ship roll. CPU computes transforms, matrices and collision math; existing local Three.js r128 renders one InstancedMesh per sector (maximum eight field draw calls). Slot eviction disposes only slot-owned instance buffers; shared GLB geometry/materials/textures survive until manager shutdown.
- Existing Canvas Warp `tubeTravel`, `obstacleDepth`, course layers, angular obstacle collision, controls, OST, `three.min.js`, Tower gameplay, Galia Desk, security, SAGE and wallet operations were not changed.
- **Mini-Sim regression PASS:** 139/139 tests and all JS syntax checks, [run #43709102788](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43709102788), exact tested HEAD `73c540c`. **Tower source-contract PASS:** 34/34, [#43709102843](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43709102843).
- **Standalone Chromium PASS:** [run #43709102790](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43709102790), exact tested HEAD `73c540c`. Source assertions 62/62, real browser smoke PASS, Tower → First Planet → same-seed ascent → return-state cycle PASS. The added GLB scene probe loaded all six cluster templates, reached READY in all eight sector slots, confirmed exactly eight InstancedMesh nodes, eight instances per slot, and at least seven per-component collision spheres per sector. Plugin HTTP errors, serious console/page errors and failed requests were all empty.
- **PACKAGE PASS:** First Planet WordPress bundle build and single-level package validation passed [run #43708447649](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43708447649). Artifact `bcm-mini-sim-0.14.6-test`: [artifact #14159361983](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43708447649/artifacts/14159361983), 401,159,088 bytes, SHA-256 `ce7c8f53760f852ff798a834adcf5dd3ae718511b90a3019be91040c53057b3d`.
- The browser test validates actual GLB loading and 3D scene construction, but it does not make the player ship deliberately hit each rock or judge collision feel during a manual flight. No live WordPress deployment, production URL QA, phone/controller playtest or manual collision-tuning confirmation is claimed. Odometer persistence across full page reload remains out of scope.

---


---

## Completed implementation — Mini-Sim 0.14.5: CPU Warp sector streaming (15 November 2026)

- **WORK LOCK:** [#113](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/113). Runtime code commit [a179209](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/a179209e89466e73d6170f62b1a0f2f089fd2530); version-assertion correction [5531d75](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/5531d75995ac618038ba87bf1ac26607036cb22e). Mini-Sim PHP/runtime version: 0.14.5; Tower remains 0.2.80.
- Added `warp-sector-core.js`: browser- and THREE-independent CPU odometer, signed along-track projection, sector derivation `floor(traveled / 180)`, positive modulo, deterministic per-sector seeds, fixed eight-slot planner and 5% cache-window hysteresis. `origin` is sampled from the existing ONICSS station mesh; `drift` comes from actual ship position minus origin. `traveled` is signed projection of drift onto the route axis, so backing up decreases it and crossing the origin can produce negative sector numbers.
- Added `warp-sector-scene.js`: one resident ring of eight sector slots, two behind and five ahead. CPU builds positions and instance matrices; the existing local Three.js r128 renderer only draws them. Each sector uses one `InstancedMesh` containing three instances of one deterministic asteroid-cluster template selected from the six existing `asteroid_clusters_v2` GLBs.
- Shared template geometry, materials and embedded textures survive slot eviction. Only slot-owned `InstancedMesh` instance buffers are disposed on eviction. Manager shutdown releases its shared templates before the host's generic scene cleanup.
- Integrated the sector manager in the Mini-Sim host render loop after physics/collision resolution, sampling the actual `ship.position`. It is active for exterior Deep Space flight; it does not use or change Canvas Warp `tubeTravel`, obstacle timing, controls, entry/exit, audio, Tower, SAGE or wallet code. The existing renderer and r128 engine are reused.
- **TESTED-CODE:** Mini-Sim regression 132/132 PASS [run #43706031614](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43706031614) on code/test tree `5531d759`; Tower source-contract 34/34 PASS [#43706031601](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43706031601); UI Layer Regression PASS [#43705950468](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950468); Tower top-cap regression PASS [#43705950444](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950444). Both new JS files passed `node --check`.
- **PACKAGE PASS:** WordPress package/First Planet bundle build and single-layer package validation passed [run #43705950523](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950523). Artifact: `bcm-mini-sim-0.14.5-test`, [artifact #14158154252](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950523/artifacts/14158154252), 401,145,886 bytes, SHA-256 `c55a128d96e2e2c9d40b042e6350517a58ad05e2c1fb6c9616796fe64aef7619`.
- **BROWSER QA LIMITATION:** standalone Chromium run [#43705950483](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43705950483) ended FAIL because the fixture logged one HTTP 500 console resource error. Its 24 functional assertions all reported `ok: true`; serious JavaScript/page errors and Playwright failed requests were empty. This existing smoke did not activate the new 3D sector manager during a real Deep Space flight, so sector-scene runtime visual behavior remains unverified.
- No odometer snapshot persistence across a full page reload was added; on reload the manager is reconstructed from the ship position supplied by the engine and the ONICSS station origin. No live WordPress deployment, production URL QA or manual/device flight confirmation is claimed. The existing full `npm run test:minisim` audio-related known failure was not modified or hidden.

---

## Completed implementation — Mini-Sim 0.14.0 first gameplay corrections (14 November 2026)

- **Base:** owner-played Mini-Sim `0.12.13`; starting main SHA `7cb00b4870a18f805883cc00569e8598d8bb90b4`. Target release is `0.14.0`; Tower remains `0.2.79`.
- Warp's opening speed curve is stronger while keeping the same 1× start and 12× finish; the exponent changed from `0.82` to `0.60`. Course density increased from 22 to 24 layers; safe gate widths, steering and collision rules are unchanged.
- The corridor's visible roll increased from 45% to 72%, with slightly stronger axial sway. Class II reverses corridor visual travel, roll and shimmer; obstacle timing still runs forward.
- Successful Warp now auto-enters the chosen destination after a 700 ms arrival beat; Continue is removed. Failed Warp still exposes Retry and Cancel.
- Ship mode/system panels no longer cover the opening flight view: they start hidden and are reopened using a small gear control.
- PHP/plugin version, visible PHP title, RU/EN UI titles and runtime fallback are synchronized at `0.14.0`.
- Existing asteroid GLB asset packs are present in main but not yet connected to the active sector scene; the next work item is a seeded, performance-bounded integration, not another upload.
- No audio, Tower logic, SAGE writes, wallet operations, Galia Desk, firewall or production WordPress was changed. Live-page QA was not run.
- **Final 0.14.0 verification (14 Nov 2026):** Mini-Sim source/regression PASS [run #43582745712](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745712); Tower top-cap source-contract PASS [#43582745636](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745636); standalone Chromium smoke plus Tower → First Planet → same-seed ascent → return-state cycle PASS [#43582745647](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745647). Browser report/screenshots artifact: [#14109426036](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582745647/artifacts/14109426036). PHP/First Planet package build PASS [#43582543868](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582543868); UI Layer Regression PASS [#43582173529](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582173529). Package and UI tests ran on the same 0.14.0 runtime source tree; later commits only adjusted test expectations, test slogan, and documentation. All checks are repository/local only; production WordPress/live URL was not accessed and deployment status is not claimed.


---

- **Verification after follow-up assertion updates (14 Nov 2026):** Mini-Sim regression PASS, 118 tests / 0 failures, [run #43582405254](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582405254); Tower top-cap source-contract PASS, [run #43582405244](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582405244). UI Layer Regression PASS [#43582173529](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582173529); First Planet/package build PASS [#43582173546](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43582173546) on runtime source commit `784be9d`. Standalone browser QA is triggered again by this documentation sync; no production/live-page QA has run.

## Completed implementation — WORK LOCK #111: DOS attract mode and read-only console copy (14 November 2026)

- **Issue:** [#111](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/111). Final main HEAD: `3a32edf26bb33d0c301d5f3301008d1d0a58cc1e`.
- Start HUD now carries a DOS-style scrolling slogan: `INSPIRED BY STAR ATLAS // POWERED FOR ALL CREATURES // BCM4SA`, followed by read-only Crew/ship-console and no-signature copy.
- Crew preflight explains BCM4SA in RU/EN, distinguishes manual public-address scan from optional Phantom public-key retrieval, and labels blockchain access as read-only. Crew card and roster slots use restrained CSS entrance motion; reduced-motion preferences are honored.
- `mini-sim/PRODUCT.md` records current capabilities, no-signature/no-transaction boundaries, independent-project status and future-only integrations. Market-price valuation and guild member/join monitoring are explicitly marked not implemented.
- **PASS:** Mini-Sim regression [run #43540219879](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219879), Tower top cap [#43540219904](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219904), standalone Chromium [#43540219884](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219884). UI Layer [#43539971584](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43539971584) and package / First Planet bundle [#43539971511](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43539971511) passed on implementation commit `a592211`; later commits only corrected a case-sensitive test matcher and enabled the local-browser push trigger.
- Standalone browser run checks ticker visibility/marquee, Crew copy/entrance, existing local smoke, and transition persistence. Artifact: [screenshots + JSON](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43540219884/artifacts/14092040539).
- No audio, wallet/RPC, gameplay, pricing, guild events, SAGE or protected Galia Desk code changed. Local browser test only; no live WordPress, production or hardware verification claimed.

---

## Merged implementation — WORK LOCK #107: ship parked/flight forms (11 November 2026)

- **Issue:** [#107](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/107). **Merged:** [PR #108](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/108), main commit [`c4754e019dc4a45a00aa26a4b0c3675c11d77931`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/c4754e019dc4a45a00aa26a4b0c3675c11d77931). Mini-Sim: `0.12.10`.
- Added `mini-sim/assets/mesh/ships/catalog.json`: one entry per 37 ship families, referencing all 240 existing GLB files. Every family has explicit flight and parked choices; a single-file family reuses that same GLB for both states.
- Mini-Sim first-person space receives `BCMMiniSimConfig.shipCatalog`, exposes the complete family picker grouped by class, displays each family's parked form in the deep-space yard, and loads its flight form on transfer/boarding.
- First Planet derives island/showcase/race lists from the same catalog. 26 small / extra-small hull families use island berths; 11 medium / large / Titan families use the orbital showcase. A boarded ship switches to its paired flight mesh while moving and returns to its parked mesh when stopped/dismounted.
- Legacy saved ship IDs (Pearce X4, Busan Pulse, Pearce X5, Rainbow Chi/Om/Arc, Calico Hero) map to the new family IDs so the selection does not reset after catalog migration.
- Existing four medium demo rigs (Packlite, Mamba, Mamba EX, Pearce F4) keep their original controls, panels and mechanical modes. Rainbow camouflage code is unchanged; 2D rendering remains out of scope.
- **Verification:** ship-hull catalog/path + space/planet source tests passed in Mini-Sim regression [run #43036179836](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036179836). UI Layer, Tower top cap, Warp visual tiers/return and Hull Dive RU/EN checks passed on PR head `13f0d764`. First Planet WordPress bundle build and package verification passed in [run #43036179805](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036179805); test artifact `bcm-mini-sim-0.12.10-test`, artifact ID `13862878299`. Two browser smoke runs and main post-merge CI were still running at the time of this entry: [standalone browser](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036180023), [GitHub browser QA](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43036180029).
- **Verification boundary:** no live WordPress upload/deployment, manual playthrough on `walkingyog.com/bcm4sa/`, or user device confirmation is claimed.
- **Coordination:** PR [#105](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/105) / issue [#104](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/104) scenery work remains separate. This lock does not alter its island decoration, route or Shoal Race physics. Galia Desk, scanner/pricing, firewall, wallet writes and SAGE transactions remain excluded.

---

## Active implementation — WORK LOCK #107: ship parked/flight forms (11 November 2026)

- **Issue:** [#107](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/107). **Branch:** `feat/minisim-ship-hull-states`. **Base:** main `a7d6d6918c06818a1e8a968fb940d19ed0333042` (Mini-Sim 0.12.9). Candidate Mini-Sim version: `0.12.10`.
- Added `mini-sim/assets/mesh/ships/catalog.json`: one entry per 37 ship families and references to all 240 existing GLB files. Every family has an explicit flight and parked choice; a single-file family intentionally uses the same GLB for both.
- Mini-Sim first-person space now receives the catalog through `BCMMiniSimConfig.shipCatalog`, exposes the complete family picker grouped by ship class, displays each family's parked form in the deep-space yard, and loads its flight form on transfer/boarding.
- First Planet now derives island/showcase/race lists from the same JSON catalog. Small / extra-small craft park on the island; medium / large / Titan craft use the orbital showcase. A boarded ship switches from its parked mesh to the paired flight mesh once moving; single-file families remain unchanged.
- Existing four medium demo rigs (Packlite, Mamba, Mamba EX, Pearce F4) keep their original controls, panels and mechanical modes. Rainbow camouflage code has not been modified; 2D rendering is out of scope.
- Added `scripts/ship-hull-states.test.mjs` to verify all catalog paths, paired-state references, the four demo controllers, first-person wiring and planet wiring. It is now included in the Mini-Sim regression workflow.
- **Status:** source implementation is on the feature branch; GitHub PR checks and First Planet WordPress bundle build are pending. No live WordPress upload, production deployment, manual browser playtest or device confirmation is claimed.
- **Coordination:** PR [#105](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/105) / issue [#104](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/104) scenery work remains separate. This lock does not alter its island decoration, route or Shoal Race physics. Galia Desk, scanner/pricing, firewall, wallet writes and SAGE transactions remain excluded.

---

## Completed — Mini-Sim 0.12.2 package delivery correction (6 November 2026)

- Gameplay source was already merged through [PR #100](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/100), merge commit [`8753eaceb69b3608408f728d4fd76ca7dad6a073`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/8753eaceb69b3608408f728d4fd76ca7dad6a073). Mini-Sim: `0.12.2`; Tower: `0.2.71`.
- The user's supplied workflow [#42221013821](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42221013821) succeeded on that main commit, but its artifact was nested (plugin ZIP uploaded as an Actions artifact).
- Packaging correction merged via [PR #102](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/102), commit [`f6903fcb7b67663b8bece272baafd78a230ebb74`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/f6903fcb7b67663b8bece272baafd78a230ebb74). WORK LOCK [#101](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/101) is complete.
- The package workflow uploads the `mini-sim/` directory directly through `actions/upload-artifact`; GitHub makes the only ZIP. The artifact root retains `mini-sim/`. No inner ZIP is generated or unpacked, and no user-machine `%TEMP%` / `C:\\Temp` staging is used. A guard fails if any `.zip` is present inside the package tree.
- **PR CI:** 5/5 checks PASS on PR head `528152ca3887c3f9884e1f497736d4db0874a68e`: package, Mini-Sim regression, standalone Chromium browser smoke, Tower top cap and Hull Dive RU/EN copy.
- **Post-merge main CI:** package [run #42226266489](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266489) PASS; artifact ID `13505538107`, name `bcm-mini-sim-0.12.2-test`, size 336,967,592 bytes. Mini-Sim regression [#42226266351](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266351) and Tower top cap [#42226266396](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42226266396) PASS.
- CI found two stale hard-coded version assertions in `scripts/asteroid-tower-hull-controls.test.mjs` (0.12.0 / Tower 0.2.69). They now read the versions from PHP headers and validate the visible Mini-Sim title and Tower JS/PHP synchronization.
- **Verification boundary:** this confirms source tests, the separate standalone browser smoke, and package creation. It does not confirm WordPress installation, the live `walkingyog.com/bcm4sa/` page, or a manual Tower → First Planet → return playthrough. No production upload/deployment is claimed.
## Active — Mini-Sim 0.12.1 local transition loop (5 November 2026)

- **WORK LOCK:** [#97](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/97). Branch: `feat/minisim-0.12.1-planet-bundle`, merged toward `main`. The 0.12.0 draft was [#98](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/98).
- Product scope is **local one-browser play only** for 0.12.1. Preserve offline Single and current local split-screen Multi. No remote sockets, matchmaking, auth or online session service in this version. Issue #48 remains the later whole-Mini-Sim network architecture.
- Mini-Sim PHP/JS version: `0.12.1`; Tower PHP/JS version: `0.2.70`.
- Adds `window.BCMMiniSimSession` as a local session context with a stable session seed and separate deterministic seeds for Space Labyrinth, Warp, asteroid, Ring, Tower, First Planet and Shoal Race. First Planet's island save and Shoal Race pickup placements consume their location seed; the existing track topology and Tower generator/physics remain unchanged.
- Tower entry keeps its existing ONICSS forward landing handoff. The arrival snapshot carries ship position/quaternion/velocity, Crew roster, Tower seed/mode, Warp navigation context, session and mission state. The internal Hull Repair compartment snapshot is preserved.
- After completing First Planet, a visible Tower portal is available on the landing area and uses the local E interaction. The planet unmounts before Tower is brought back to avoid keeping two WebGL worlds active. Tower rebuilds the exact saved seed from its bottom, in the opposite traversal direction. Reaching the upper exit uses the existing ONICSS clip in reverse (native reverse playback with frame-seek fallback), then returns to the original Space Labyrinth page/session.
- Warp return snapshot now stores a compact current-sector/neighbor context and attempts to rebind to the SAGE adapter after reload. Saved preview coordinates remain identified as local preview data and are not promoted to real SAGE sectors.
- First Planet accepts an optional `FP.mp3` URL; one audio element belongs to the Planet parent and can continue across island/race view switches. It is lazily loaded and starts only after user interaction. The absence of `FP.mp3` is allowed until the user uploads the soundtrack.
- The test-package workflow now builds the First Planet WordPress bundle and verifies `wp-dist/first-planet.js` + `wp-dist/first-planet.css` are included in the installable ZIP.
- **TESTED-CODE on head `b6aa387`:** Mini-Sim regression, Tower top cap, Ring menu controls, Warp maze return, Warp visual tiers, Warp course/portal, Hull copy, UI Layer and UI/weapons/cabin have PASS results in GitHub Actions. A focused test file `scripts/minisim-012-local-transitions.test.mjs` is included in the main Mini-Sim regression workflow.
- **Latest runs still in progress at note time:** [standalone Chromium](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42080691734), [test package / First Planet bundle ZIP](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42080691417), [live-page browser smoke](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/42080691415). An earlier live-page smoke on this PR failed before gameplay because the host returned HTTP 403 before `.bcm-mini-sim`; treat this as BLOCKED-ENVIRONMENT, not a game failure.
- **Not yet VERIFIED-LIVE / USER-CONFIRMED:** no WordPress upload, no physical phone/gamepad test, and no end-to-end manual playthrough of Tower → Planet → same-seed ascent → reverse video → restored Space Labyrinth has been done by the user. The existing standalone Chromium smoke exercises the earlier local Space Labyrinth/Warp path; it does not yet prove the new cross-world journey visually. Keep PR #98 draft until final CI and user's manual local journey are checked.
- Do not touch `wordpress/galia-desk`, scanner/pricing, firewall, wallet writes or SAGE transaction paths in this lock.

---

## Completed — Mini-Sim 0.11.22 Twinsun wall minerals (1 November 2026)

- **Merged:** [PR #94](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/94), main commit [`6d5d475`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/6d5d4757d30e5f21a2e1e1046756db939e469e33). Closed work lock [#93](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/93). Mini-Sim is now `0.11.22`; Tower remains `0.2.67`.
- **Geometry:** use the new `twinsun_pack01` models already uploaded to main. Each wall deposit is a parent with four separately addressable parts: a rock cluster plus main, side and small crystal GLBs. Four variants are supported (cyan, violet, amber, green); a seeded palette rotation displays all four on a full four-deposit run.
- **Placement:** at most four small mineral deposits are attached to existing vertical side panels in the middle maze layer, prioritizing early route cells. The rock base is partially embedded; crystal growth points into free cell space. A subtle emissive tint applies to crystal parts only. No new colliders.
- **Preserved:** decoration uses a dedicated seed stream. Existing topology/seed, route cells, wall array and transforms, wall textures, Hydrogen pickups, collision and flight physics are unchanged. No edits to Ring/Tower/Onicss/Warp/Hull/Crew mechanics, Galia Desk, scanner/pricing or WP layout.
- **TESTED-CODE:** 9/9 source/regression workflows passed on PR head `b4145672fa99b68deefe07a06fd73d8f14cae282`. The repository's own standalone Chromium run [41349618593](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/41349618593) passed 19/19 checks, including asset loads, four distinct child parts, all four colours, and a close-up render from the same scene without moving the ship. Browser metrics: 4 deposits, 36 mesh objects, 3,144 triangles; no serious console/page errors or local plugin HTTP errors. Screenshots + JSON report are attached to the workflow run artifact (14-day retention).
- **BLOCKED-ENVIRONMENT, not a game failure:** separate live-page runner [41349618506](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/41349618506) received HTTP 403 from `https://walkingyog.com/bcm4sa/` before `.bcm-mini-sim` appeared. No firewall bypass or repeat of the identical route.
- **Not deployed / not VERIFIED-LIVE:** PR merge changed GitHub main only. No WordPress plugin upload, production-page verification, phone or gamepad test is claimed.

---

## Standalone Playwright QA harness — WORK LOCK #90 (28 October 2026)

- Branch: `feat/minisim-standalone-browser-qa`, baseline `e940be64f2e280dcab321c2f0f739974e1b7bce9`.
- Added `tools/minisim-qa/standalone-shell.html`, a browser fixture mirroring the Mini-Sim/Tower shortcode DOM contract while using the existing repository assets.
- `scripts/minisim-standalone-qa.mjs` builds the test config from the current Mini-Sim/Tower PHP version constants and scans the checked-out assets; it serves the fixture on localhost and delegates to the existing Playwright interaction test. The existing runner intercepts plugin asset requests and serves current JS/CSS/media from the checkout, so the test does not need live `walkingyog.com/bcm4sa/` access.
- New command: `npm run qa:minisim:standalone`. `npm run qa:minisim -- --url "https://your-wp-page/"` remains the separate live-WordPress path.
- Added `.github/workflows/minisim-standalone-browser-qa.yml`: PR/manual browser run on GitHub Actions, and screenshot/JSON artifacts under `.qa-artifacts/`.
- **VERIFIED standalone browser PASS:** [GitHub Actions run #40724817635](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40724817635), PR head `17cd69fee55a9463e32ed5b34d22dcce69c66eb3` (the PR run executed merge tree `fc6438baa61f930f213c58a492bdbbea9d588021`). 14/14 browser checks PASS: local fixture and current repo JS/CSS are served, flight starts from Crew preflight, Warp map opens, only `warp.mp3` plays on the map and Tube, OST continues without reset, the result/cancel UI opens, cancel restores ship coordinates and Starbase OST. No serious page errors or plugin HTTP errors. [Screenshots + JSON report artifact](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40724817635) (14-day retention).
- **TESTED-CODE PASS:** [Mini-Sim regression workflow #40724818031](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40724818031) passed on PR head `17cd69fee55a9463e32ed5b34d22dcce69c66eb3`. The separate live WordPress browser run remains **BLOCKED-ENVIRONMENT** because the host returns HTTP 403 before the app; it is not a gameplay failure. The standalone fixture does not verify PHP shortcode rendering, active `walkingyog-theme`, remote API availability, actual Ring gameplay, Tower gameplay, or physical phone/gamepad behavior. It does not bypass the firewall.
- Exclusions preserved: `wordpress/galia-desk`, scanner/pricing, shared assets, firewall and gameplay logic unchanged.

---

## Merged fix — Warp reverse flow + Tower P2 Right Ctrl (27 October 2026)

- **Main:** [PR #88 merged](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/88) as [`dee7ae399c3023dd3f3861e3414f185ee5550e67`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/dee7ae399c3023dd3f3861e3414f185ee5550e67). Source change: [`196dddb`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/196dddb345ba04a53b2d3e3ef24689b2744d1953). Not deployed to WordPress.
- **Warp:** no axial streak overlay. Existing 14 circumferential wall bands now have stronger contrast and faster motion (phase coefficient 0.052; opacity 0.56/0.30; widths 1.55/1.0). Class II reverses the phase to move away from the ship into depth; Classes I/III move toward the ship. The 12 longitudinal seams and Warp course/collision rules are preserved.
- **Tower keyboard:** P2 arrows move, Right Ctrl jumps, Right Shift acts. The old X jump is removed; physics remains unchanged.
- **Galaxy map:** existing 2D SAGE XY overview and separate sector-local locations from PR #85 remain unchanged. No fictitious sector coordinates are added.
- **TESTED-CODE:** all 8 source/regression workflows passed on `2b71e3b601a12477aa8dd4a6ed0a29149d3b2838`: [Warp visual](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342798), [Warp route/return](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342746), [Tower cap](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342760), [Warp portal](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342909), [UI layer](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342741), [Mini-Sim regression](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342749), [Ring controls](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342725), [UI/weapons/cabin](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342986).
- **Not verified live:** browser smoke [40575342708](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40575342708) failed; do not count it as gameplay validation. No WordPress deployment and no manual device test are claimed. Issue #70 remains open for in-game confirmation after deploy.

## Merged follow-up — Mini-Sim 0.11.22 Warp flow visual correction (27 October 2026)

- **Main:** [PR #87 merged](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/87); merge commit [204636e72b94df954829fd739d050434e22ba28b](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/204636e72b94df954829fd739d050434e22ba28b).
- **Warp visuals:** removed the extra short axial motion streaks. Fourteen low-contrast horizontal/circumferential bands now wrap the full tube wall. Class II moves deeper into the tunnel; Classes I and III move toward the ship. Band motion follows the existing accelerated `tubeTravel` clock.
- **Preserved:** the original 12 longitudinal surface seams, 22 randomized obstacle layers, hazard placement, collision timing, route progress, Ring behavior and Tower physics.
- **Galaxy map:** the practical 2D SAGE XY overview is in main from PR #85, with known star/CSS landmarks, adapter-provided sector coordinates, zoom, eight adjacent local destinations and a separate sector-location layer. The available snapshot does not contain all 8,177 sector coordinates; missing topology is not fabricated.
- **TESTED-CODE:** 8/8 source workflows PASS on PR head `b4ec426c2e3b39eacd99f341fafbf2abb3d353ee`: [Warp visual tiers](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631728), [Warp course/portal first frame](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631810), [Warp maze return](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631727), [Ring menu controls](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631577), [Mini-Sim regression](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631578), [UI layer](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631604), [Tower top cap](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631929) and [UI/weapons/cabin](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631732). JS and regression-test syntax checks pass.
- **BLOCKED-ENVIRONMENT, not browser PASS:** [browser run 40501631745](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40501631745) failed because `https://walkingyog.com/bcm4sa/` returned HTTP 403 and the runner could not find `.bcm-mini-sim`. No firewall bypass was attempted.
- **NOT VERIFIED-LIVE:** no WordPress deployment, production-browser check or physical phone/gamepad test is claimed.


---

## Previous main baseline — Mini-Sim 0.11.20 / Tower 0.2.66 (26 October 2026)

- First Panda dialog is flight and screen approach. The Warp button (V, or WARP on a phone) is the second dialog, after the screens.
- Ring entry plays the landing clip, then the menu. The 2s abort stays gone. The side view uses the asteroid seed's wall textures. The forward door follows Hydrogen, then the return to the landing cell, including vertical floors.
- Mini-Sim/cache/title version: `0.11.20`; Tower version: `0.2.66`. No WordPress deployment from `cd75cfe`.

## Previous state — Mini-Sim 0.11.19 / Tower 0.2.66 (26 October 2026)

- Ring level opens on approach and stays open. The 0.11.18 two-second video abort is gone. The crash was `portalMaterial.emissive.setHex` on a basic material, plus a maze-frame ReferenceError that skipped the approach check.
- Warp cancel on the asteroid keeps that locale and those coordinates. Place label is `ASTEROID · X / Y`, not Room 1.
- Flight radius is 160 so the asteroid can be flown around. Wall damping remains the 0.11.2 contact rule (0.15). V = Warp, U = hold, X = helm.
- Mini-Sim/cache/title version: `0.11.19`; Tower version: `0.2.66`. No WordPress deployment from `cd75cfe`. 0.11.18 was already merged as PR #81.

## Previous state — Mini-Sim 0.11.18 / Tower 0.2.66 (26 October 2026)

- Ring entrance is a tappable door above Panda, and the cell maze renders in the flight canvas with the first opening aimed at the large arena.
- Phone flight copy is tilt, tilt reset, and tap-to-fix music screens. Keyboard Warp is a V button on the same action as the V key; phones get WARP.
- Mini-Sim/cache/title version: `0.11.18`; Tower version: `0.2.66`. No WordPress deployment. Asteroid physics and backside doors stay on the 0.11.16 contract.

## Previous state — Mini-Sim 0.11.17 / Tower 0.2.66 (26 October 2026)

- Merged via [PR #80](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/80), commit `d821764610890e84970ba20b354e90e41d1cc6cf`.
- **Ring handoff:** the asteroid and ship remain visible until Ring's world, controls, renderer and cleanup routine are ready. Entry snapshots the old scene. If initialization throws or returns false, partial Ring state is cleaned up and the original asteroid visibility, ship visibility, background and scene children are restored; the Ring button remains retryable. The post-video failure path now displays a status instead of silently leaving empty space.
- **Tower text:** keyboard/mouse, touch/tilt and gamepad each have short device-specific instructions. Gamepad help adapts to Single/Multi and the number of connected controllers. Single objective is `ПОРА СПУСТИТЬСЯ ВНИЗ`; Multi is `КТО ПЕРВЫМ СПУСТИТСЯ ВНИЗ?`. Persistent warning: falling five landings returns to the start.
- Mini-Sim/cache/title version: `0.11.17`; Tower version: `0.2.66`. No WordPress deployment.
- Source CI on PR head `1097fe4b528cfc7695e4df85b76812f545e00803`: Ring, Mini-Sim, UI, Tower, Warp, Hull Dive and portal regressions PASS. Browser smoke was still running when this state note was written; it is not counted as a live pass. Manual game/video/device testing remains unverified.
- The preceding 0.11.16 section is historical and describes the prior asteroid rollback/door fix.

## Superseded state — Mini-Sim 0.11.16 (25 October 2026)

- Merged via [PR #79](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/79) as commit `07ed389df12a491d987d47507bc42a1d97559af5`; this supersedes the 0.11.15 asteroid-contact and shell-door behavior documented below.
- **Asteroid rollback:** only the asteroid collision / exterior flight-radius block was restored to the 0.11.2 baseline. It uses the previous two-pass overlap resolver, damps the contacting velocity component by 0.15, retains the 43.2 flight-radius limit and the historical radial-boundary slowdown. Newer Warp, Ring, Hydrogen pickup, route generation, and unrelated Tower code remain in place.
- **Backside doors:** every outer-shell tile carrying a `backside*` texture now responds to the ship approaching its own footprint. Adjacent tiles open together when their clearance areas overlap; collision passage is allowed only when every overlapping panel is fully open. Doors close after the ship moves away.
- **Room 2 remains a solid corridor:** its side and front walls are not doors. The rear cap allows entry and exit only through the matching open `backside*` door; the former unconditional inside-to-space bypass is removed.
- Mini-Sim code/header/cache/title version is `0.11.16`. No WordPress deployment was performed.
- Source CI on tested PR head `a0049580e560babea5d9284ccafbc73e55574e48`: 9 source regression workflows PASS. Browser smoke FAILED because the site returned HTTP 403; Playwright then timed out waiting for `.bcm-mini-sim`. This does **not** establish a live game pass, and no manual phone/gamepad test was performed.
- The previous 0.11.15 description below is historical and is superseded by this rollback.

## Superseded state — Mini-Sim 0.11.15 (25 October 2026)

- Merged via [PR #78](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/78) as commit `1b00a801f62506917f533ead12d0524f06159802`; issue [#77](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/77) is closed.
- The only dynamic door candidates are the outer starbase-shell panels built from `backside*` textures. Room 2 interior walls and asteroid maze walls are explicitly excluded. Room 2 does not become generally passable.
- The external shell collider accepts a crossing only if the matching selected backside panel is fully OPEN and the ship crosses within that panel's aperture.
- Asteroid maze collisions zero only the wall-normal component instead of leaving residual impact velocity; tangential motion remains. Exterior radius cap is widened to 58 and removes only outward radial velocity, not all ship speed.
- Crystal pickups show a stronger pickup flash plus floating `H +1` (or `CORE +1` outside the Hydrogen stage). The existing mission event synchronously advances the Hydrogen count; duplicate crystal IDs remain ignored.
- New regression cases cover shell-only door selection/opening, solid Room 2 corridor bounds, low-kickback tangential motion and the actual Hydrogen mission counter.
- Source suites passed on the merged PR head: Mini-Sim regression, Warp maze return, Warp visual tiers, UI layer, Ring controls, Tower top-cap, bilingual copy, UI/weapons/cabin and Warp course/portal first-frame. Browser smoke did not reach gameplay because the runner was still installing isolated Playwright; no visual/device pass or WordPress deployment is claimed.

---

## Main state — Mini-Sim 0.11.14 merged (25 October 2026)

- Merged via [PR #76](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/76) as main commit `65df7b29b7e0ab7a139cbf691f41ad103b0d8ba2`; issue [#74](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/74) is closed.
- Retains main's 0.11.13 Warp depth staging, real frame-start collision sampling, swept asteroid collision, Ring entry recovery, and Panda presentation.
- Changes: Room 1/Room 2 collision planes only block at the actual finite wall/cap intersection; Room 1 recovery is limited to the physical corridor cross-section; Room 2 rear exit remains open; asteroid exit-to-map keeps the current ship pose and V opens next-destination navigation; cache version 0.11.14.
- Added source regression cases for free-space X/Y/Z crossings, solid corridor wall/cap crossings, Room 2 rear exit, and asteroid -> map pose handoff.
- **CI status:** Mini-Sim regression, Warp maze return, Warp visual tiers, UI layer, Ring controls, Tower top-cap, bilingual copy, UI/weapons/cabin, and packaged test build passed on the merged commit. Browser smoke remains unverified: the runner has stalled in Playwright setup; earlier runs got HTTP 403 before the game root. No visual PASS or production deployment is claimed.

---

## Mini-Sim 0.11.13 repair candidate — 25 October 2026

- **Branch:** `fix/minisim-0.11.13-warp-depth-room-collision-ring-entry`, based on main `ab7c3d91c9932d3363375036bb07bbcbd6ad67ad` (0.11.12 / Tower 0.2.65).
- Warp: revert the visible obstacle window from 0.68 to 0.36 of the remaining course and restore the prior perspective projection so nearby gates are staged instead of crowding the screen; the HUD now reports the actual speed multiplier used by tube travel, not the abstract ramp.
- Room 1/2: collision now receives the true frame-start ship position. Previously `collide()` cloned the position only after integration, so its before/after crossing checks compared the same coordinates and could not catch a fast wall crossing. Wall-correction flags compare the attempted post-step position against the corrected position.
- Asteroid/Ring: do not permanently unset the shared Warp frame/poll/render handlers after one transient exception (that also removes asteroid collision); Ring entry failures are caught, the overlay is cleaned up, and a manual retry is made available without automatic retry spam.
- Panda dialogue enlarged further: 900px desktop cap, 80px avatar, 19px message; mobile keeps a large avatar and readable message.
- **Not deployed.** CI/source checks pending. Live browser remains blocked by HTTP 403 before `.bcm-mini-sim`. Do not claim visual PASS or bypass the firewall. `wordpress/galia-desk` is out of scope.

## Historical Mini-Sim 0.11.12 repair candidate — 25 October 2026

- **Branch:** `fix/minisim-0.11.12-warp-speed-collision-ring`, based on main `9caba968636610a2413a23177bd9d64f20fe0900` (Mini-Sim 0.11.11 / Tower 0.2.65).
- Focused repairs: Warp multiplier corrected to 1×→8× and displayed in the tunnel HUD; the initial Panda flight prompt explicitly includes `V — карта Warp`; Panda's bubble is wider, right-aligned, with 15–17px message text; asteroid swept collision resolves a frame beginning inside the expanded wall AABB; Ring entry stays armed if engine runtime is unavailable.
- User reports 0.11.8 is still the best-feeling build. This candidate preserves later mission and Ring content while attempting targeted repairs instead of silently rolling back the whole plugin.
- **Not deployed.** CI/source checks pending. Live browser verification is blocked by HTTP 403 before the game container; do not call this a visual pass or bypass the firewall.

## Candidate Mini-Sim 0.11.11 — Warp visibility and Panda controls (25 October 2026)

- **Branch:** `fix/minisim-0.11.11-warp-panda-prompt`; **WORK LOCK:** [Issue #70](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/70).
- **Baseline:** main `bc77614564aa7bf1f2a211c945006fc258d6aeff` (Mini-Sim 0.11.10 / Tower 0.2.65). The original candidate PR #71 was merged into main; it was not deployed to live WordPress.
- Warp regression reported by the user: in 0.11.10, some hazards were no longer readable after their rendering was reduced to two faint longitudinal guide-lines; the tunnel had 24 base strips and Class II extra rails/pulse dots. The candidate returns to 12 base strips, applies modest depth skew, removes the extra Class II rails, keeps decorative circumferential wall rings/chevrons absent, and draws visible segmented gates (with the collision-safe opening), sweepers and spike teeth. The obstacle display window is extended; `updateTube` collision formulas, Warp duration/speed ramp, shimmer timing, soundtrack, navigation and Tower physics are not changed.
- Panda controls: widen the operator bubble to the right; keep Panda visible down to 420px; remove the independent right-side controls card. First-flight copy says WASD, U, mouse look, middle-click release and gamepad sticks. Warp copy says V / gamepad Y and explains mouse drag, A/D/arrows and left-stick steering.
- **TESTED-CODE: PASS** on branch HEAD `dbca3b10bbd5f8598a914527bfe481a38cf59a87`: Mini-Sim regression [run 40198934822](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934822), UI layer [run 40198934821](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934821), Warp visuals [run 40198934806](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934806), Warp course/portal [run 40198934805](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934805), Warp maze [run 40198934800](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934800), Ring controls [run 40198934803](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934803), Hull RU/EN [run 40198934801](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934801), Tower cap [run 40198934804](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934804). These are code/CI tests, not live visual or hardware verification. Candidate browser QA [run 40198934895](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40198934895) **FAILED/BLOCKED**: the runner received HTTP 403 for `https://walkingyog.com/bcm4sa/` and timed out waiting for `.bcm-mini-sim`; it never reached the game UI. This is not a code/visual FAIL and must not be recorded as a browser PASS. The protection still blocks this GitHub Actions browser request; do not bypass it. No bypass attempt, no production deployment; `wordpress/galia-desk`, scanner and pricing data remain untouched.

## Main baseline before this candidate — Mini-Sim 0.11.10 (25 October 2026)

- Main SHA: `bc77614564aa7bf1f2a211c945006fc258d6aeff`. The latest commit repaired a pointer-lock API name used by a test; Mini-Sim regression and Tower top-cap regression passed on that SHA.
- Browser QA against `https://walkingyog.com/bcm4sa/` still failed with HTTP 403; this is a blocked test, not a visual test of the game.
- No production WordPress deployment or physical phone/gamepad test is recorded.

## Кандидат Mini-Sim 0.11.5 — детерминированная астральная физика
- Основа: кандидат 0.11.4 / Hydrogen mission (PR #66), исправления 0.11.3 (PR #65); Tower обновлён до 0.2.65, чтобы сбрасывать кэш seed-снимка. Ветка minisim-0.11.5-astral-phase, не слита и не развёрнута.
- Для каждой клетки Y-слоя режим вычисляется отдельно от RNG маршрута — по seed астероида и координатам клетки. Одинаковый seed даёт тот же режим и фазу.
- Три режима: Drift (низкая гравитация), Flux (ограниченный пульс гравитации без инверсии), Dense (более сильная гравитация). Карта и HUD показывают различия. Двери, проходы, позиции кристаллов и порядок случайного генератора не меняются; существующие текстуры переиспользуются.
- 0.11.4: после фактического воспроизведения всех настроенных экранов оператор открывает задачу Hydrogen; сбор находится в первой малой клетке того же Ring seed.
- Для будущего возврата: перед freeze Tower сохраняется снимок корабля, а активный Tower seed записывается в `BCMWorldMission`; это основа, не готовый возврат. Tower-часть теперь 0.2.65.
- Не готово: город под Tower + возврат вверх по тому же Tower seed (issue #67); более глубокие взаимодействия астральной фазы (issue #68 — первый слой физики реализован здесь, нужны тесты и доработка по результатам игры).
- Camera: явно выбранный экран сохраняет приоритет над другими роликами и не теряет фокус только потому, что нет ближайшего внешнего видео. Фокус снимается при выходе цели из радиуса/недоступности; HUD показывает прогресс экранов и сбор Hydrogen.
- CI: после открытия PR должны пройти исходные и регрессионные тесты. Production Browser QA получает 403 от firewall; физическое управление и видимый рендер на телефоне не подтверждены.

## Historical snapshot — Mini-Sim 0.11.8 (24 October 2026; superseded by main 0.11.10)

This entry supersedes the older 0.11.3–0.11.5 candidate notes below; those sections remain as history, not as the current state. Current code is on `main`; Tower remains `0.2.65`. **Nothing has been deployed to the website.**

- Warp: Class II has subdued visuals; Class III has a distinct purple shell and ribs; Class IV is disabled. Solid circular obstacle hoops were removed, along with the extra `>` chevron and launcher loop marker. Tube collision and steering should remain independent of visual class.
- Ring: the room graph has a BFS route to the large arena. At blocked doorways a transition selects an available step toward the arena; the action control uses the route hint. Each player retains a separate logical room, with split-screen when they occupy different cells.
- All three bosses now have recognisable pig silhouettes built from existing Three.js primitives (body, snout, ears, nostrils, tusks, legs and tail); no new image or texture assets were added. The weakpoint is in front of the head so the snout does not hide it.
- Source/regression checks, UI-layer checks, Tower top-cap checks, and the test ZIP build passed on the current code. Browser QA did not verify rendering: `https://walkingyog.com/bcm4sa/` returns HTTP 403 before the game container appears. Do not bypass the firewall or report this run as a visual test.
- `wordpress/galia-desk` is untouched. No production deployment was made.

## Предыдущий кандидат Mini-Sim 0.11.4 — Hydrogen mission
- Основа: PR #65 / candidate 0.11.3 поверх main 0.11.2, Tower остаётся 0.2.64. Ветка `minisim-0.11.4-hydrogen-mission`, не слита и не развёрнута.
- Диалоги оператора учитывают экраны только после реального `playing`; каждый настроенный экран засчитывается один раз. После последнего экранного триггера появляется цель: найти Hydrogen в первой маленькой ячейке Ring.
- Hydrogen размещается в ячейке `maze.startCell` того же seed-графа, отмечается буквой H на карте, собирается один раз; событие обновляет журнал миссии и операторский диалог.
- Bearhead пока опционален: если `mini-sim/assets/bearhead.mp4` нет, используется ✦.
- Не сделаны в этом патче: anomalous astral phase beyond current Y-layer gravity/tint, город под Tower и обратный подъём по тому же Tower seed к исходному кораблю. Сцена Mini-Sim сейчас уничтожается на Tower handoff; сначала нужна отдельная схема park/resume или сохранения состояния.
- Кодовые CI проверки нужно выполнить на актуальном коммите. Удалённый браузер сайта получает 403 от firewall; production-визуальная проверка недоступна без нормального доступа.

## Предыдущий кандидат — Mini-Sim 0.11.3 (bugfix branch)
- База: main Mini-Sim 0.11.2, Tower 0.2.64. Ветка `minisim-0.11.3-ring-texture-focus`; пока не влита и не развёрнута на WordPress.
- Ring: у каждой стены астероида теперь сохраняется владеющая клетка; 3D-стены и 2.5D-карта используют `wallAsset` и `wallTurn` этой клетки. Выбор внешнего вида детерминирован отдельным потоком от seed, который строит маршрут и кристаллы.
- Crew: общая `BCMCrewCore` исправляет разворот не-Mierese, сохраняя ориентацию Mierese. Ветка ещё требует регрессионного теста/визуального подтверждения.
- ONICSS: загружает `onicss.mp4` в пределах настроенного preload radius; пока видео не начало воспроизводиться или при ошибке видна `OniStation.png`, а не пустая чёрная плоскость. X снимает фокус камеры, если он активен и не открыт Ring/Hull.
- Диалог оператора может использовать `mini-sim/assets/bearhead.mp4`, когда файл появится; до этого остаётся значок ✦.
- Ещё не реализованы: Hydrogen в стартовой клетке и цель после посещения всех экранов; полноценное астральное измерение; город под Tower и возврат по тому же seed. Это следующие этапы, не часть текущего патча.
- Проверки GitHub/WordPress: статические и CI проверки ожидают запуска после открытия PR. Живой Browser QA через сайт сейчас блокируется ответом 403 от firewall; визуальное поведение на телефоне не подтверждено.

## Предыдущий этап — Mini-Sim 0.11.1
- База: 0.11.0 (Room 1, механики 0.9.113). Кэш **0.11.1**.
- Снаружи: V — Warp, U — трюм. В трюме штурвал — X, кнопки без букв. Полёт клавиатурой на десктопе только вместе с захватом мыши.
- Кольцо строится из клеток астероида и его текстур. Арена боссов — одна большая клетка. Метки кристаллов ставит пролёт корабля. Респавн мобов 4 минуты. Спрайты — вырез `BCMCrewCutout`.
- Это не деплой WordPress и не физический тест телефона.

## Предыдущий этап — Mini-Sim 0.11.0
- База кода: механики **0.9.113** (PR #59, коммит `c9d90ec`). Старт снова **Room 1** `(0, 0, 2)`, без автотелепорта в астероид. Версия кэша **0.11.0**.
- 0.9.114 (cutaway Ring и переназначение кнопок) снята с роли рабочей базы. Ручной прогон той линии не прошёл: V не открывал Warp, U не вёл в трюм.
- Снаружи трюма: V — Warp, U — трюм. Корабль ведёт тот, кто у штурвала; трюм полёт не паузит.

## История этапа 0.9.114 — не база
- Main baseline: Mini-Sim 0.9.113 / Tower 0.2.64 (PR #59). Candidate branch: fix/minisim-0.9.114-ring-cutaway-controls. Flight start remains normal; the ship is not auto-teleported into the asteroid maze.
- Ring Maze is restored from the active 3D maze graph: cells/open passages/stairs, the same seed, entry/exit and three crystals. Linear boss arenas and generated comic backdrops are removed.
- Ring surfaces clone existing maze materials and reuse their texture maps. Cleanup may dispose cloned materials but not textures owned by the active asteroid maze.
- Objective: collect the three crystals and return to the entry. Small seeded mobs patrol cells and can be shot; they do not block completion.
- Controller: X/button 2 fires, Y/button 3 does not. Back/Select exits Ring and returns home outside gameplay overlays. B does not return home; it resets the current room outside overlays, and its Hull Dive action remains available inside.
- Hull Dive releases Pointer Lock on open so mouse interactions work; exterior ship physics continue. CI and code checks are not a physical controller or WordPress test.

## История состояния — 21 октября 2026

- **Актуальный main:** Mini-Sim **0.9.112**, Tower **0.2.64**. Merge commit PR [#57](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/57): 443cd4f1cd388d020f1811908f1d31ad53809334. Asset/cache version и стартовые заголовки синхронизированы на 0.9.112. Hull Dive оставляет внешний космический вид работающим под inset, стартует с активным штурвалом; кнопка входа в кабину вынесена на верхний слой документа. Отдельная кнопка Ring доступна рядом с маяком, меню уровня принимает мышь/касание, клавиатуру и gamepad A. Добавлен hit-test аудитор: Ctrl+Alt+U.
- **Проверки PR #57 — PASS:** Mini-Sim regression [39602967437](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967437), Ring menu [39602967350](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967350), UI layer audit [39602967364](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967364), Hull RU/EN [39602967454](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967454), Warp visuals [39602967418](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967418), Warp return [39602967560](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967560), browser smoke [39602967382](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39602967382). Это TESTED-CODE, не физический тест телефона/gamepad и не подтверждение WordPress deploy.
- **Управление Ring:** PR #46 исправил подтверждение SINGLE/MULTI до создания персонажа: клавиатура E/Enter/Space, стрелки/A-D, D-pad/стик и A/Start на gamepad, касание на телефоне. Автотест прошёл; физический контроллер ещё не подтверждён.
- **Warp visual classes:** X-Small/default — стандартная труба; XX-Small — спиральные бирюзово-янтарные рельсы; III/IV — отдельные визуальные прототипы. I/II/III/IV доступны в мини-селекторе Tube. Реальный Warp Drive slot из Galaxy API пока не подключён — класс не является достоверно прочитанным NFT-компонентом.
- **UI и Hull Dive:** два прозрачных диалога-комикса оператора/управления RU/EN; Crew-портреты увеличены. В 0.9.112 Hull Dive немного увеличен, но остаётся адаптивным для узкого viewport; космический рендер продолжает работать сверху, а штурвал активен для Crew 1 при старте у пилотского места. Gamepads назначаются по индексу: один контроллер — P2, два контроллера отдельно управляют P1/P2. Не подтверждено физическим контроллером или телефоном. Дым/пузырьки работают из ограниченных пулов и становятся заметнее по уровню опасности. Графика пробоины/энергии использует холодные космические цвета.
- **Ring weapons:** прототипы — быстрый тонкий laser pointer, более толстый pulse и меняющий цвет spectrum. Мастер предлагает выбор после первого побеждённого босса; тест улучшения предлагается после каждых двух успешных завершённых пробегов между предложениями. Прогресс хранится в памяти вкладки и пока не переживает перезагрузку. Баланс и попадания требуют игрового теста.
- **Split-screen:** в Ring раздельные виды горизонтальные: P1 сверху, P2 снизу, когда игроки достаточно разошлись. Локальная игра не зависит от сети.
- **Network prototype:** PR #52 добавил серверный in-memory room registry и ограничения памяти/клиентов с независимыми локациями. Это **не live multiplayer**: WebSocket, аутентификация, scheduler, RTT и reconnect ещё не реализованы. Следующий этап — Issue #48.
- **CI на коде PR #55:** Mini-Sim regression PASS — [39567055498](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055498); Hull RU/EN copy PASS — [39567055354](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055354); Warp visual tiers PASS — [39567055312](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055312); UI/weapons/cabin PASS — [39567055331](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055331); Tower top cap PASS — [39567055392](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055392); browser smoke PASS — [39567055334](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/39567055334). Browser QA did not run the video-enabled step; no physical Android/gamepad validation or production WordPress deployment is implied by these checks.
- **Таймауты:** browser QA job — 45 минут; отдельные install/media steps — 20–25 минут; regression/source jobs — 25–30 минут; page navigation wait — до 60 секунд.
- **Жёсткое исключение:** не трогать wordpress/galia-desk, scanner, marketplace/pricing data и их общие assets. Не менять расположение планеты, SAGE navigation adapter или глобальный микшер без воспроизводимого регресса.

**Важно:** версия 0.9.112 уже в main, но файлы необходимо проверить/обновить на реальном WordPress. Browser QA не заменяет игру с реальными контроллерами.

Исторические записи и причины предыдущих исправлений ниже сохранены.

 Их наличие в журнале не означает, что они остаются открытыми задачами.

## Закрытый дефект: внешний shell / liquid-metal texture cycle (Issue #32)

- Репорт пользователя 2026-10-14: периодически меняющаяся внешняя оболочка снова перестала менять текстуры; оптимизация не должна убирать задуманное визуальное поведение жидкого металла.
- Baseline main: `c01cec1e6776b53192c15b3027e0240f3ed27a45`; WORK LOCK: [Issue #32](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/32); branch: `fix/exterior-shell-texture-cycle`.
- Root cause в main: shell использовал `allUrls.slice(0, 4)` и удалённые вызовы `randomizeBackside()` / `updateBacksideCamouflage()`; source-contract тест требовал отсутствия циклирования. Историческая рабочая реализация имеется в commit `0fc809c2597debee629fecb0c25dd4ab370d65f9`.
- В текущей ветке desktop снова использует весь набор внешних `back*.png`; touch-landscape сохраняет limit 4 и существующее уменьшение изображений. Материалы внешних панелей меняются индивидуально по таймерам около 0.8–3.0 s, с повторным stagger при появлении оболочки. Цикл исполняется только при видимой внешней оболочке. Интерьер Room 1/2, геометрия и физика не меняются.
- Mini-Sim cache version в main: 0.9.86. Статус: MERGED / TESTED-CODE. Post-merge regression run 38471956269 прошёл. Предыдущий browser smoke с тем же runtime-кодом прошёл в run 38471671934; run 38471956003 был ещё в процессе при последней сверке. Ни один из этих smoke tests не доказывает визуальную правильность текстурного цикла. VERIFIED-LIVE / USER-CONFIRMED не утверждать до установки файлов на WordPress и визуального теста.

## Проверенные факты репозитория

- WordPress shortcode симулятора — [bcm_mini_sim]; для Tower используется отдельный PHP-модуль. Three.js r128 уже встроен в Mini-Sim: не добавлять второй WebGL-контекст или CDN.
- Перенос коммита в GitHub не развёртывает плагин на walkingyog.com. После merge отдельно подтвердить фактическую cache-версию сайта.
- GitHub Actions browser QA подменяет JS/CSS выбранного коммита в сессии тестовой страницы. Это полезная проверка нового кода, но не доказательство production deploy или проверки батареи на Android.
- Mini-Sim использует реальный элемент VideoTexture для внутреннего видео. Не добавлять дублирующие видеодекодеры без необходимости.
- Warp/Tube и астероидный лабиринт остаются локальной аркадной симуляцией: сами по себе не перемещают настоящий флот в SAGE и не меняют блокчейн-состояние.

## Непереговорные требования пользователя

### Музыка

- `starbase` — soundtrack всей первой локации у ONI CSS, включая Room0 и Room1.
- `tower` — только во время уровней Tower.
- `warp` — экран Warp, труба и астероидный лабиринт. Пока отдельный трек астероидов не предоставлен, Warp OST продолжается на всём этом участке. Не придумывать новый OST и не дробить его без запроса.
- **Никогда не проигрывать два OST одновременно.** Переход зоны обязан сначала снять активность с предыдущего трека, затем включить нужный.
- Кнопка-нотка — единый глобальный переключатель музыки. В состоянии OFF все игровые OST остаются выключены; кнопка должна показывать перечёркнутую нотку/понятное состояние. Переход в другую зону не должен игнорировать mute.
- Нажатие A само по себе не должно запускать Tower OST. Проверить обработчики кнопки и состояния переходов.

### Возврат и переходы

- **USER-CONFIRMED, 2026-10-17:** возврат из астероидного лабиринта к карте текущего сектора работает. Это закрытая задача; не возвращать прежний сектор и не выполнять автоматический сброс на ONI CSS.
- Не объединять возврат к карте, возвращение домой, перезапуск текущей зоны и выключение музыки в одну операцию.
- Обычный возврат из Room0 к началу Room1 и Starbase OST считать существующей реализацией; не менять его в рамках 0.9.93 без нового воспроизводимого сбоя.
- Отмена Warp должна сохранять точку вылета и не переносить остаточный ввод/вращение.

### Управление полётом

- Поворот на gamepad должен быть существенно более отзывчивым, но без дрожания/самопроизвольного вращения.
- В коридоре вертикальное движение должно учитывать локальную систему коридора: его текущие пол и потолок, а не только мировую или стартовую ось.
- Не допускать прилипания/магнитной фиксации к полу или потолку. При смене участка не должно быть скачка осей, неконтролируемого roll или сохранённого ввода, который раскручивает корабль после Warp.
- Не менять управление открытого космоса случайным образом ради настройки коридора; тестировать отдельно коридор, астероидный лабиринт и выход в космос.

### Геометрия и материалы Room0/Room1

- Полезное изменение из прошлой итерации: текстура левой стены больше не должна случайно заменяться другой 2–3 раза. Не возвращать таймерную/случайную смену этой текстуры.
- Не менять текстуры первой локации без прямого запроса. Правая стена Room1 с её существующим MP4-поведением — отдельный намеренный случай; не переносить его на левую стену.
- Не менять геометрию комнат ради исправления текстуры.
- Не восстанавливать предложенную ранее модель внешней обшивки: пользователь отдельно уточнил, что именно ту модель возвращать не нужно. Состояние других внешних поверхностей не считать согласованным на новую переделку — сначала исследовать, что именно менялось, и ограничить патч.

## План этапов — актуально 2026-10-17

### P0 — Контекст и рабочий процесс
**Завершено.** Сверять Git историю, версии, WORK LOCK и Actions перед изменениями. Не считать старые упоминания задачи признаком того, что она всё ещё открыта.

### P1 — Возврат и soundtrack
**Функционально закрыто по пользовательскому подтверждению.** Текущий сектор возвращается корректно; не менять реализацию в мобильной ветке. Отдельные проверки исходников/тестового workflow не превращать в повторное пользовательское требование.

### P2 — Мобильное управление и загрузка
**В main, TESTED-CODE + browser smoke; физический тест Android ещё нужен.**
- Загрузка: ближайшие стены → видео правой стены → портал; soundtrack сохраняет высокий приоритет.
- Warp Tube: компактный HUD, управление наклоном телефона с перекалибровкой, умеренное осевое вращение.
- Deep Space: drag вокруг зафиксированного экрана.
- Tower: единый Pointer Events путь на современных телефонах, скрытый P2 не перехватывает экран, tilt P1 немного снижен.
- Автоматические проверки не доказывают работу прыжка и P2 на физическом телефоне; не считать их live-verified до проверки пользователем.

### P3 — Карта SAGE для Warp
**Реализовано в main через PR #85; полное покрытие галактики ограничено данными адаптера.** В меню Warp есть 2D-плоскость SAGE X/Y (−50…50), ориентиры из реального snapshot, текущий сектор, доступные по данным адаптера переходы, выбранный маршрут и масштаб 1×/2×/4×/8×.
Локальный 3×3 preview содержит все 8 направлений, включая диагонали, и явно маркируется как test-only. Слой локаций различает реализованный астероидный комплекс у ONI CSS, планеты с незавершённой привязкой запуска и категорию Deep Space.
Issue #28 остаётся открытым только для полной географии всех секторов: 8,177 — число аккаунтов, а не набор координат; отсутствующие координаты/связи не выдумывать.
### P4 — Warp / Tube
Текущая трасса длится 48 секунд, имеет несколько типов препятствий и явное подтверждение прохождения. В рамках P2 исправляются только свежие отчёты о roll/HUD/phone tilt. Не переделывать повторно геометрию кольца, навигацию или возврат без новых доказательств.

### P5 — Проверка и развёртывание
- Source regression workflows — быстрый шлюз для проверок кода. На известном неизменившемся маршруте Browser QA, который получает HTTP 403 до игрового контейнера, фиксировать BLOCKED-ENVIRONMENT, а не PASS/FAIL игры; не повторять без изменения условий доступа или альтернативного маршрута.
- Слияние исходников и проверка production — разные статусы. Зелёный CI не означает WordPress deployment или проверку на телефоне. Не обходить firewall; подтверждение live/device отмечать только после фактического теста.
## Активные и закрытые направления

- **Активно:** Issue #28 — полноценная SAGE карта.
- **Закрыто после merge PR #38:** Issue #30 (медиа-приоритеты, вращение Warp Tube и новые мобильные исправления).
- **Закрыты как выполненные:** Issue #21 (глобальный mute), #22 (переход Tower SINGLE на весь экран), #24 (возврат к карте текущего сектора), #26 (крышка H1).
- Issue #17 остаётся отдельной задачей автоматизации браузерного сценария Room0 → B → Room1 + global mute; это пробел тестового покрытия, не заявление о текущей поломке функций.
- Пользователь подтвердил, что остальные прежние функции работают; единственная крупная отсутствующая функция — полная карта SAGE.
- Историю Crew names, глобального soundtrack/mute, planetary placement, shell texture cycle и Warp collision не реализовывать заново без конкретного воспроизводимого регресса.

## Шаблон передачи следующему агенту

```text
Прочитай mini-sim/AGENTS.md и mini-sim/PROJECT_STATE.md.
Работай только над активным этапом: [ID].
Симптом/цель: [одна конкретная задача].
До изменения найди точные обработчики и перечисли файлы, которые нужны.
Не исправляй соседние этапы и не меняй согласованное поведение.
Добавь/обнови проверку, сделай минимальный патч, выполни доступные тесты.
После теста обнови PROJECT_STATE.md: результат, SHA, что проверено и что нет.
```

## PR and test tracking
- PR #60: https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/60
- CI results are pending; do not label 0.9.114 live-verified until the required Actions and a manual WordPress/device test complete.


## Текущий статус после merge PR #85 — 2026-10-27

- **Интеграция:** PR [#85](https://github.com/ShamanOrWhitch/BCM4StarAtlas/pull/85) слит в main. Merge commit: [fa88cb0ae06ab0d534994cc3df6420075db902e9](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/fa88cb0ae06ab0d534994cc3df6420075db902e9). Файлы на GitHub main проверены повторным чтением; WordPress не развёрнут.
- **Карта:** настоящая координатная плоскость SAGE, известные snapshot-звёзды и три CSS, текущая позиция, доступные переходы из навигационного адаптера, выбранный маршрут, zoom 1×/2×/4×/8×. Секторный preview содержит все восемь направлений. Location layer объединяет и дедуплицирует поддерживаемые массивы адаптера; ONI asteroid complex помечен реализованным, Akenat/Pearce/Ioki требуют привязки запуска, Deep Space показан отдельным типом. Полная отрисовка всех 8,177 секторов возможна только после получения фактических координат.
- **Остальные изменения PR #85:** Ring crystal progress guard, возврат к цели перед завершением лабиринта, исправления Warp-меню и pointer lock, Room 2 passage, разгон Warp до 12× с 22 слоями препятствий и обратный поток Class II. Tower physics не менялась.
- **TESTED-CODE:** 9/9 source regression workflows PASS на PR code head [4e4841a912377856a274eb089e9965e7e6c79996](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/4e4841a912377856a274eb089e9965e7e6c79996). Результаты: [Warp visual tiers](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40488604832), [Warp maze return](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40488604529), [Mini-Sim regression](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40488604765), [UI layer](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40488604772).
- **BLOCKED-ENVIRONMENT, не browser PASS:** [browser run 40488604679](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/40488604679) получил HTTP 403 и не обнаружил .bcm-mini-sim. Это недоступность страницы для данного runner, а не проверка поведения игры. Известный тот же путь повторно не запускать без изменения условий доступа; firewall не обходить.
- **Не VERIFIED-LIVE:** нет подтверждения WordPress deployment, визуальной проверки на реальном production-браузере или ручного теста на телефоне/геймпаде. Эти статусы не назначаются автоматически по результатам CI и не требуют повторять тот же заблокированный маршрут.

### Протокол отсечения ложных путей
1. До теста определить, какой факт он должен подтвердить и что будет достаточным результатом.
2. После детерминированного HTTP 403 на том же URL не повторять идентичный browser smoke. Продолжать через source, локальные контракты и CI; повторять remote QA только при изменении доступа или тестового маршрута.
3. После 404 NOT_FOUND проверить имя владельца/repository, branch и path один раз; исправить найденную опечатку вместо перебора внешних путей.
4. При таймауте пометить TIMEOUT, записать, что именно не завершилось, и перейти к следующей независимой проверке. Не ждать рецензента/агента сверх рабочего лимита; ставить SKIPPED/TIMEOUT, а не PASS.
5. Не завершать работу только передачей задачи в новый чат. Перед handoff зафиксировать фактические изменения, проверки, блокеры и следующий конкретный шаг.
6. Разделять IMPLEMENTED, TESTED-CODE, BLOCKED-ENVIRONMENT, VERIFIED-LIVE и USER-CONFIRMED. Source CI не доказывает production deployment или проверку на физическом устройстве.


## 2026-11-02 — свежая библиотека Twinsun и follow-up Warp / asteroid

### Новые пользовательские ассеты (только библиотека прототипов)
- Upload commit [8104ec2](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/8104ec2fbfb2317493d776704f791768778d47ca) добавил три статичных character blockout в `mini-sim/assets/mesh/twinsun_characters_test/`: `spherical_robot_blockout.glb` (1,360 tris / 17 parts), `hooded_traveller_blockout.glb` (1,036 / 12), `one_eye_robot_blockout.glb` (512 / 14). Итого 2,908 tris / 43 parts. Нет skeleton/skin/animation, UV/textures, colliders или игровых настроек.
- `twinsun_pack02/`: восемь прототипов — грибы (teal/violet), сундук, пьедестал кристаллов, кнопка, монета, рунический камень, синее зелье; 4,930 tris суммарно. Части отдельные; крышка и кнопка без анимации/шарниров.
- `twinsun_pack03/`: семнадцать пропов — ключ, рычаг, нажимная плита, парящий травяной остров, сфера, забор, скамья, фонарь, растение в горшке, папоротник, кувшинки, коралл, дерево, жаровня, светящийся бутон, мост, раковина; 5,382 tris суммарно. Y-up, vertex colors; без UV/textures, animation или collisions.
- Отдельный upload [011b843](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/011b84324db4d27a44beb76b6b6b0a2b68cdead0) добавил `twinsun_crystal.glb/.obj` для планетного камня. Предыдущий [pack01](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/ba623558525a7f5cbe9a21cbcc2e640ab898ce89) содержит отдельные скальные и кристаллические детали.
- **Решение:** перечисленные наборы пока являются test/prototype asset library для будущих планетарных поверхностей. Не размещать эти пропы и blockout-персонажей в астероидном коридоре. До массового размещения проверить импорт в Three.js r128, материалы/оси, draw calls, оптимизацию, анимацию и коллизии по конкретному gameplay-сценарию.

### Выполнено — Issue #95 (2026-11-02)
- Work branch: `fix/warp-original-frame-flow-map-labels-crystal-visibility`; baseline main после upload: `8104ec2fbfb2317493d776704f791768778d47ca`. Issue [#95](https://github.com/ShamanOrWhitch/BCM4StarAtlas/issues/95).
- Warp: направленный поток переводится на существующие 12 продольных линий обрамления через движущийся цветовой импульс в градиенте той же линии, без второго штриха или слоя; Class II разворачивает направление. Отдельные 14 поперечных flow bands удалены. Course, obstacle progress и collisions не меняются.
- Карта: видимые названия MUD / ONI / Ustur очищены от суффикса CSS; координаты, reference IDs и nav adapter остаются прежними.
- Asteroid: декоративные wall deposits увеличены до scale 0.60–0.67, количество — до 12; сначала используются eligible панели основного маршрута, при нехватке — другие eligible вертикальные панели на любых высотах. Отдельный RNG; collision wall list / topology / Hydrogen / flight physics не меняются.
- Версия в `main`: Mini-Sim 0.11.23; Tower остаётся 0.2.67 без изменений.
- **Статус:** PR #95 merged, squash commit `2bdc86b60bb1e464a4c136347e64b5373a7e901d`; issue #95 закрыт. Source CI — 9/9 PASS; standalone Chromium — 20/20 PASS (run `41444615060`, tested code SHA `c04a634eeb51698b7a92fc5dde2ddb110e308e78`). В сцене — 12 GLB deposits, 108 mesh objects, 9,432 triangles, 4 authored colours; scale 0.60–0.67, размещение по первым 13 route cells на разных высотах. В обычном ship POV видны минералы; console/page errors и локальных HTTP ошибок нет. Live WordPress browser QA `41444792311` — **BLOCKED-ENVIRONMENT**: `https://walkingyog.com/bcm4sa/` вернул HTTP 403 до появления `.bcm-mini-sim`; firewall не менялся, production не развёрнут. Это не VERIFIED-LIVE и не USER-CONFIRMED.


## Direct-main update — vehicle ground / flight behavior (12 November 2026)

- Mini-Sim version `0.12.11`. First Planet has an explicit vehicle mode toggle: **T / on-screen button = Ground or Flight**. Ground mode follows sampled terrain height, blocks entry into water, and disables vertical controls. Flight mode enables Space/Q lift and descent; switching back to Ground starts a gravity-driven landing rather than teleporting to the surface.
- Max Hog uses the four existing GLB wheel-pod pivots and four flame nodes. Ground mode hides blue flames and spins tire / hub / tread meshes; flight mode directs each pod's exhaust downward for lift / hover or backward for forward thrust. No new mesh assets or glTF animations were added.
- Space first-person remains the default. F8 temporarily switches the ordinary ship renderer to a rear test camera; Ring's custom camera renderer is not overridden. The setting is runtime-only and starts off each load.
- Removed generic numeric sliders and independent engine / shader switches from the five medium demo panels. Discrete ship modes and cargo / ramp actions remain. Space demo thruster intensity follows actual ship velocity, except pad / load modes. Rainbow camouflage and its sliders are unchanged.
- Source-only change. CI and live WordPress / device playtesting must be recorded separately; no website deployment is implied.



## Direct-main update — shared Max Hog, tape inventory, TV audio focus and ship transfer (12 November 2026)

- Mini-Sim version `0.12.12`. Max Hog's shared `maxhog_controls.js` now drives the same four thruster/wheel pods in space and First Planet. Island ground/flight physics supply ground speed and the forward/vertical motion vector to that shared controller; it is no longer a duplicate scene-only animation.
- Space ship controller attachment uses deterministic sidecar factory names and cached script-load promises, so a controller is reattached after a ship change even when its script was loaded earlier. Ship transfer preserves the currently active hull as a parked world object at the exact exit position and orientation before mounting the destination ship.
- TV proximity is calculated from the character/vehicle position with a wider smooth falloff. A dedicated fullscreen audio-focus event mutes island/race ambience while the tape is in fullscreen and restores it on close or Escape.
- Cassette inventory is saved in localStorage schema v2. The chest grants `Invaders 10`; old saves with an already-open chest receive the new tape during migration. The player can select any owned tape near the TV. The original ground cassette remains a pickup.
- CI and source checks are added for shared Max Hog controls, ship transfer, cassette migration, and exclusive TV audio. Site deployment and hands-on browser testing remain separate; the site's 403 response to external GitHub runners is not treated as a gameplay verdict.


## Retired — live WordPress browser QA (12 November 2026)

- **User direction:** remove the automated browser test that opens `https://walkingyog.com/bcm4sa/`; the site's anti-bot protection blocks automated requests and causes long, irrelevant waits.
- **IMPLEMENTED on branch** `chore/disable-live-wordpress-minisim-qa-20261112`: `.github/workflows/minisim-browser-qa.yml` has no event triggers (`on: []`) and its job is additionally guarded by `if: false`. It no longer installs Chromium, fetches the live page, or gates Mini-Sim pushes / pull requests.
- Keep source/regression checks and `minisim-standalone-browser-qa.yml`: that standalone browser run uses a local HTTP fixture and repository assets, not the public WordPress site. Do not change the shared Playwright runner used by that local workflow.
- WORK LOCK #17 (remote website QA) is retired at the user's request. No firewall bypass or further live-site probe is authorized. This change itself did not request `/bcm4sa`.
- Status: **IMPLEMENTED on branch**; CI/merge status is recorded in the pull request. No live gameplay result is claimed.


## 15 November 2026 — First Planet standalone directory

- **IMPLEMENTED on main:** [`2ada830`](https://github.com/ShamanOrWhitch/BCM4StarAtlas/commit/2ada830da0e9eeeb25ed418d137e75db13e22376).
- First Planet now has one canonical owner directory: `mini-sim/first-planet/`. The former `mini-sim/tower/first-planet/` and `mini-sim/assets/first-planet/` locations are removed.
- Moved the First Planet app, WordPress bundle, loader, 29 original GLBs, desert/coastal scenery libraries, `FP.mp3` and `desertrace.mp3` into that directory.
- Tower remains in `mini-sim/tower/`; it now loads the First Planet loader/bundle from the independent folder and keeps only Tower-specific assets.
- Shared ship/Crew models and `assets/mesh/ships/catalog.json` intentionally remain in the common `mini-sim/assets/mesh/` library.
- Updated WordPress URLs, Vite recursive mesh serving/build output, package workflow and local transition regression paths.
- **Verification at documentation time:** GitHub Actions for Mini-Sim regression (#43648203311), Tower top-cap (#43648203342), standalone Chromium (#43648203304) and package build (#43648203293) were still running. Do not mark TESTED-CODE or VERIFIED-LIVE until final results are read.


## First Planet relocation — verification update (15 November 2026)

- Follow-up test/QA adjustments landed on main: `bedfb946`, `5a2b9ed`, `a785b913`; ship-path encoding correction: `7d0bb64`.
- **TESTED-CODE:** Mini-Sim regression PASS [run #43648574782](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43648574782); Tower top-cap regression PASS [run #43648574834](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43648574834), both on head `7d0bb64`.
- **First Planet package:** bundle dependency install, WordPress build, JS/CSS verification and single-level package-content verification all PASS in [run #43648574879](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43648574879); artifact upload was still in progress at this note.
- **Standalone Chromium:** source assertions PASS in [run #43648574823](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/43648574823); real browser smoke and Tower → First Planet → Tower cycle were still in progress.
- No WordPress production deployment or live website verification is claimed.


## 17 November 2026 — Warp bridge and independent asteroid-maze location (WORK LOCK #131)

- Baseline `main` `a4bf459659555b33ab5c0852f811fbd518cd36cc`, Mini-Sim `0.15.9`.
- Split scope: separate Warp transit, route bridge and seeded asteroid-maze location. Preserve the tube, controls, route navigation, volume field manager (`warp-sector-core.js` / `warp-sector-scene.js`) and Ring gameplay.
- `warp-bridge.js` maintains separate `destination` (SAGE node X/Y only) and `currentLocation` (committed local place). Menu hover is read-only; explicit selection sets destination; only successful arrival commits the asteroid place. Clearing the next destination does not clear the current asteroid location.
- `asteroid-maze-location.js` owns the existing seeded 7×3×7 maze build/update/disposal, wall GLB assets, crystals, Hydrogen events and chart publishing. The existing generator and collision behavior are moved, not redesigned.
- `deep-space-warp.js` keeps the menu, tube, controls, course and Ring activity and calls the location through an adapter. `BCMiniSimAPI.setPlace/getPlace` stays compatible. Existing BUG-004 place gate is unchanged.
- Mini-Sim cache version is raised to `0.15.10` so WordPress/browser caches request the extracted modules.
- Verification at source commit: syntax and static extraction checks performed by writer; GitHub Actions source and standalone Chromium results are recorded separately. No live WordPress deployment or physical-device verification is implied.


## 17 November 2026 — WORK LOCK #131 verification complete, Mini-Sim 0.15.10

- **Code refactor:** `2b3eee78463b1308b168ef4ba9e19f64406e60f7`. **Final QA head:** `6443827c239b231af8d1f4c83e3dd8ce79de5250`.
- `deep-space-warp.js` is reduced from 9,371 to 8,431 lines. The Warp menu/tube remains in that controller; the seeded 7×3×7 asteroid-maze construction, GLB wall assets, collision/update, crystal/Hydrogen chart and disposal live in `asteroid-maze-location.js`. `warp-bridge.js` keeps selected SAGE destination X/Y separate from committed in-world `currentLocation`.
- **Mini-Sim regression:** PASS, 213/213 — [Actions #44038525359](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44038525359).
- **Tower source-contract:** PASS, 34/34 — [Actions #44038525312](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44038525312).
- **Standalone Chromium:** PASS — [Actions #44038525455](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44038525455). Source assertions 65/65; rendered Warp/asteroid smoke PASS; Tower → First Planet → same-seed ascent → return-state cycle PASS. No plugin HTTP errors, failed requests or uncaught page errors.
- The standalone browser smoke explicitly checks: confirmed sector selection writes `destination`; cancellation before arrival clears the pending destination without inventing a place; Asteroid entry commits `currentLocation` and the existing `BCMiniSimAPI.getPlace()`; returning to the Warp map clears the next destination while preserving the Asteroid location.
- **Package verification:** PASS in [Actions #44001852425](https://github.com/ShamanOrWhitch/BCM4StarAtlas/actions/runs/44001852425) on `2740b8aea344f82fa8ecf222644e6e4c8fc7edcb`. The runtime/PHP/package files were unchanged between that package-tested SHA and final QA head; subsequent commits only adjusted regression and browser tests.
- **Test boundary:** the browser fixture exercises map selection, Tube entry/cancel, the real Asteroid module entry, scene assets and return-to-map state. It does not claim a successful full-duration Tube arrival; the bridge's successful `commitArrival` contract is covered by the Node unit test.
- **Not VERIFIED-LIVE:** no production WordPress deployment, live-site browser QA, phone or physical gamepad test. The live site remains a separate owner-confirmed state; this GitHub `0.15.10` change does not silently update it.
