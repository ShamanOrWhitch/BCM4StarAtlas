# NOW — первая страница проекта (читать первой, держать короткой)

Обновлено: 13.12.2026, Claude Code. Каждый агент, закончив шаг, правит этот файл: строку в «Сейчас» и пункты списков. Длинная история — в архивных журналах (ссылки внизу). Цель: ≤10 КБ.

20.12.2026 · 0.17.591 Calico — Tab и стрелки синхронизируют рамку чертежа с выбором геймпада. В пробе duct-gamepad отпускание стика перенесено в кадр начала шага, проверка комнаты усилена. Логика выбора 7/7 изолированно, Chromium локально отсутствует, приёмка в CI ожидается.

20.12.2026 · 0.17.593 · C1/C3 — стрелки выбора чертежа обработаны до блокировки клавиш полёта. На .591 duct-gamepad PASS, меню FAIL на ArrowDown. Кадры входа и выбора в calico-build-menu-gamepad, проверка CI запрошена.

20.12.2026 · 0.17.594 · First Planet — браузерная проба учитывает 840 с и фазу 0,06 на Fable, ждёт отрисовки вместо 150 мс. Сравнения солнца, неба и тумана сохранены. Кадры полудня и полуночи в island-day-night.

20.12.2026 · 0.17.595 · C1/C3, два игрока — P1 наводит курсор до подтверждения стройки P2. Проверка одновременного движения и работы начинается с нажатия A, сохранены проверки прибытия, постройки и расхода трёх единиц лома. Кадры calico-coop.

20.12.2026 · 0.17.596 · C1 — крестовина обоих пилотов ведёт героя с учётом поворота камеры. Кнопки приоритетнее дрейфа стика. Проверка calico-duct-gamepad идёт первым шагом на крестовине, дальше стиком, кадры входа, шага и нового отсека.

20.12.2026 · 0.17.597 · T1 — карта двух бортов по HOLD_SIDES в трюме. Метка идёт за пилотом, активный отсек и название в строке состояния зависят от борта. Три зоны физики урона сохранены. Кадры calico-hold-cargo при входе и переносе.

20.12.2026 · 0.17.598 · C2 — A, пробел и сенсорная кнопка перед стеллажом используют общий перенос. Занятый стеллаж оставляет груз в руках. Проба calico-build-resume после стройки загружает сохранение с грузом на полке, проверяет перенос в руки и обратно, ID предмета и общий запас.

20.12.2026 · 0.17.599 · C2, исправление .598 — передача в пределах одной клетки сразу, с проверкой прохода, занятости и состояния героя. В .598 CI не дождался получения предмета. Новый прогон отдельно сверяет начальное положение груза и направление героя.

20.12.2026 · 0.17.600 · C2 — короткий зелёный индикатор свободной полки и длинный янтарный занятой. В CI .599 герой взял остаток лома: в сохранении пробы два предмета на одной полке. Проба меняет лом и банку местами, сохраняет оба, сверяет индикатор, ID и запасы.

21.12.2026 · 0.17.601 · Исправление standalone .600 — P1 может идти в соседнюю клетку под своей моделью во время стройки P2. Наведение P1 точнее, проверка одновременности сохранена.

21.12.2026 · 0.17.602 · T2 — счётчик повреждённых пластин и непрерывный ремонт второй пластины в пределах досягаемости того же отсека. Проба Calico → трюм → Calico: низ, верх, общие HP и расход комплектов. .600 regression PASS, coop standalone исправлен .601, шаг двух пилотов PASS.

21.12.2026 · 0.17.603 · C3 — объёмное превью всех шести построек до подтверждения. Модель из общего кеша, голубой — готово, янтарный — нехватка лома или питания, красный — место закрыто. Пробы стеллажа и грядки проверяют модель до стройки.

21.12.2026 · 0.17.604 · T3 — двойное нажатие насоса в трюме Calico включает непрерывную откачку текущего отсека тем же героем. Остановка при движении, смене работы или повторном нажатии. Возврат показывает количество размещённых грузов и воду до/после. Кадры calico-hold-cargo.

## Как работаем (владелец, 13.12.2026)

- Всё меняется прямо в `main` на GitHub. Запретов на области нет, кроме защищённых зон из `CLAUDE.md` (кошелёк/SAGE, galia-desk bundle, production WordPress, firewall). Все разрешено менять — и нужно менять.
- Никто никому не мешает: следующий продолжает с фактического результата в `main`.
- **Синхронизация обязательна.** Локальная копия на компьютере владельца = GitHub. Начало шага — `fetch` + `merge origin/main`; конец шага — `push`. Локальных коммитов «на потом» не бывает: облачные агенты видят только GitHub. 9–13.12 из-за этого копия отстала на 325 коммитов.
- Каждый шаг — строка в [AUTOPILOT_LOG.md](AUTOPILOT_LOG.md) и правка этого файла. Сделано = видно в игре (A1/A2 в `AGENTS.md`).
- Одна игра, одна вселенная: мини-игры — части одного путешествия экипажа и флота (Ship Core / Crew Core), см. «Направление» ниже.

14.12 — First Planet derby 0.17.335: независимая отдача тарана, броня носа и щит атакующего, ограничение тяжёлых ударов, 300/270/240 с. Проверка формул и синтаксиса runtime; wp-dist точечно синхронизирован, штатная сборка и браузер не выполнены (нет сетевого доступа shell). Классы массы ещё не привязаны к каталогу.

17.12 — 0.17.525: Arena import. Ganesha/elephant resident Twinsun (2.09 m, 2248 tris, 23 joint nodes), eight Warp T37 stones/ice; reproducible generators and original source archives in `art/arena-*.zip`. Local Node 10/10 + T37 QA 88/88; asset intake only, neither model family connected to live gameplay yet. No First Planet source changes; wp-dist unchanged. AUDIO FREEZE.

17.12 — 0.17.527: Ganesha population. Four distinct low-poly jointed profiles: Sera/Lamp on Twinsun, Vela/Mirra on Fable, with grounded ear/trunk idle motion and dialogue head turn. Existing quest slots and fallback retained. Seeded/custom generation; isolated GLB + delivered-bundle loader/animation tests 6/6, syntax PASS. First Planet src and wp-dist synchronized surgically; clean build and browser/site acceptance not run (offline npm cache, Chromium binary missing). AUDIO FREEZE.

## Живой тест владельца 16.12.2026 (сайт 0.17.360)

- Пересадка в другой корабль и вход в Tower работают.
- **Tower:** новые полы платформ хорошие, но между плитами на стыке видна треугольная пустота. Закрывать её отдельной деталью-клином или скосом, смягчать «квадратизм» (Grok, пакет «Tower по планетам», п.3).
- **Tower:** на разных планетах — разные существа на башнях, у каждого свои повадки (Grok, п.1).
- **Calico Voyager:** владелец снова видит меню, ничего живого не заметил (внутрь не заходил). Работа GPT 0.17.412–435 на сайт ещё не выложена, она уйдёт автовыкладкой. Но первый экран Calico должен быть палубой с экипажем, а не меню: проверить, что при входе сразу видна сцена.

## Сеть и открытый мир (стрим Star Atlas, 16.12.2026)

Шардинг большой локации на участки с незаметным переходом, общие планеты и корабли, совместное строительство и оборона планеты, проба «N игроков → ровно N аватаров» — в [NETWORK_MULTIPLAYER_DESIGN.md](NETWORK_MULTIPLAYER_DESIGN.md), последний раздел. Сеть — область Dr Sol (вернётся 19.12).

## Конец стрима Star Atlas (16.12.2026)

Следующий режим у них — «как Destiny»: стрельба с добычей снаряжения для экипажа и корабля. У нас это стык уже начатого: оружие экипажа (`crew-core.js`), корабельное оружие (DESIGN_SHIP_WEAPONS.md), трофеи с волн и боссов, тиры 1–5. Отдельной спицей после трюма и Calico.

## Корабельное оружие (16.12.2026)

Владелец прислал расшифровку стрима Star Atlas о шести типах оружия. Схема для нашего боя: [DESIGN_SHIP_WEAPONS.md](DESIGN_SHIP_WEAPONS.md) — энергия/кинетика, луч, пушка, дробовик, рельса, бронерейтинг по классу, тиры, точки подвеса. Свободная область для Grok (не Calico-файлы GPT); турель Calico подключать после спиц.

## Из видео владельца — в игру (16.12.2026)

Владелец: «выгружал видео с идеями планет, приземления кораблей, брейкданс… было бы интересно, если бы оно фиксировалось реально в игре, чтобы она начинала оживать». Описание каждого видео — [REFERENCES.md](REFERENCES.md), таблица видео. Для Grok или GPT после спиц трюма и Calico:
- [ ] **Посадка без загрузок**: у планеты с кольцами → ангар → полёт над горами → посадочная плита одним кадром (`star atlass mechanics`, `razrabotki`). Переход — модуль V1 из DESIGN_HOLD_CALICO.md.
- [ ] **Брейк-данс у конуса**: 6 попыток, вращение вокруг конуса в центре, ✓/✗ на каждую (`break dance/gameplay`). Зал B-boy.
- [ ] **Стадо, бегущее от пешего пилота** по склону (`creatures mechanics on planet`). Крабы и существа на поверхностях планет.
- [ ] **Шторм на воде**: высокие волны, буи-маркеры, ховербайк (`water on planet mechanics`). Pearce.
- [ ] **Великан в пыльной буре** в каньоне (`big creature`). Событие на Opus или Twinsun.
- [ ] **Гонки**: шевроны поворотов, таймер, круги, зрительский режим (`busan/planet race`, `race ships models`).
- [ ] Твинсан 0.17.462: шляпа-зонтик Серы и отдых у домов, скал и оазиса (теней пока нет — владелец 16.12: сначала производительность; игра говорит «у дома/у скалы/у оазиса», не «тень») — первый «рецепт выживания». Дальше так же: на каждой суровой планете — свой рецепт (Pearce — тёплый плащ, Opus — запас воздуха, Fable — тихий шаг).

## ГЛАВНЫЙ ПРИОРИТЕТ — живой корабль изнутри (владелец 13.12.2026, 22:40)

18.12 — GPT 0.17.552 R7: Start дважды → шлюз → A, стик ведёт по астероиду; действие A при возврате не подбирает автоматически только что доставленный груз. Chromium standard gamepad emulation PASS 4 этапа, native 52/52.

18.12 — GPT 0.17.551 R7: физический выход из кормового шлюза к астероиду, общий воздух экипажа, лом переносится на борт и зачисляется только после возврата. Chromium 375×812 PASS (4 этапа), native 50/50. Спасение оставленного снаружи экипажа — следующий уровень R7.

18.12 — GPT 0.17.550: мобильная подсказка палубы закрыта по умолчанию, доступна по ?; при смене режима закрывается. На .549 реальный телефонный проход до склада, перенос ящика в лазарет PASS; Tower → First Planet → Tower → Space локальная приёмка PASS. CI .496 18/23, standalone 16/17; .497 19/23, standalone 15/17.

17.12 — GPT 0.17.515: хвост crop CI — GLB позднего роста появляется на 2/3 цикла, когда реальная стадия 3 видна на палубе и в трюме, а сбор остаётся после полного созревания. Native 37/37; полный Chromium повтор запущен.

17.12 — GPT 0.17.514 R6: тяга Calico зависит от живого пилота у физического штурвала, пустой пост сохраняется, модель гаснет; Chromium touch/gamepad PASS (уход, reload, возврат), native 76/76. CI .493 targeted 19/23, standalone 16/17; .496 3/23, .497 очередь.

17.12 — GPT 0.17.513 R5: вместо неверного названия отсека — значок разреза борта, голубой левый / жёлтый правый, с доступным именем. Chromium touch/gamepad PASS: переход через физический люк, цвет и видимые системы совпадают.

17.12 — GPT 0.17.512 R4: физический насос (GLB water_filter) и щитовой излучатель (GLB radar) на палубе и в трюме; размещение вне сохранённых строек, насос A/тап переключает общую систему. Chromium touch/gamepad PASS, native 37/37. CI .493: 16 PASS, 4 FAIL (C5 ×3, crop missing prop medbay); .496/.497 в очереди.

17.12 — GPT 0.17.511 R1: Calico 406 клеток, 0.376 × 0.312 м, 3 продольных ряда на старый; миграция груза/построек/растущего урожая атомарно, повторная загрузка не смещает координаты. Chromium 375×812 PASS; старые другие корабли сохранены.

17.12 — GPT 0.17.510 R3: кнопка действия A на сенсорной панели героя, та же команда, что у геймпада. Реальный Chromium 375×812 и gamepad: занятие койки, восстановление энергии, расход воды/еды, прекращение отдыха PASS.

17.12 — GPT 0.17.509 R3: занятая построенная койка восстанавливает энергию и HP через единственный таймер сессии, только в безопасном отсеке; вода/еда расходуются, закрытие палубы и трюм прекращают отдых. Native 37/37, браузерная проверка койки ожидается.

17.12 — GPT 0.17.508 V1: точный midpoint вычисляется по progress=.5, не обратным вычислением из дробного времени. Исправляет потенциально бесконечный доворот, регрессия 10/10.

17.12 — GPT 0.17.507 C5: вертикальный телефон не блокируется landscape warning, управление 44px и стратегия ниже Warp; canvas полёта не перехватывает выход из открытого трюма. Тест реального hit-test добавлен. Headless Chromium 158, 375×812: полный цикл PASS на идентичной правке до rebase (локальная сборка .506).

17.12 — GPT 0.17.505 R3: физическая бочка воды, без ярлыков груза/строек; прогресс растит геометрию, предупреждение питания значком, койка доступна соседнему герою A/тап, занятость светом. Восстановление потребностей на койке отдельно. Chromium ожидается.

17.12 — GPT 0.17.504 R2: подписи привязаны к head/helmet своего GLB, точка наследует движение и поворот, не проекция всего прямоугольника фигуры. QA сверяет координаты head/label. Chromium ожидается.

17.12 — GPT 0.17.503 R1: клетки Calico расширены по реальным сечениям корпуса с запасом у стен, BFS/стройка/груз используют ту же сетку и старые координаты. Квадратная сетка и универсальная миграция ещё открыты. Chromium ожидается.

17.12 — GPT 0.17.497: C5 pad — меню Warp закрывается в pollGamepadMenu до tacticalPoll того же кадра; B повторно открывал стратегию, следующий B закрывал её. Передаём ownership кадра, сохраняем edge до отпускания, добавлен строгий ассерt cockpit после Warp. Chromium ожидается.

17.12 — GPT 0.17.496: transition .479 report показывает ready/play и ноль Start после timeout на проверке DOM. Независимый от RAF polling 150 ms, прежний timeout 20 s и все проверки включая скрытые Start оставлены. Chromium ожидается.

17.12 — GPT 0.17.493: V1 реальный кадр доворота ровно 50% в обе стороны даже при пропуске кадров, без задержки reduced motion; Chromium требует точные 0.5, не ближайшие кадры. PNG с WebGL после render, не макет. Приёмка ожидается.

17.12 — GPT 0.17.492: T3 cargo mouse/touch .479 — цель вне hero-camera. Реальный переключатель колонии, ожидание полного обзора, свежая проекция и проверка попадания в viewport; перенос двух стеков, насос, возврат и все старые ассерты сохранены. Chromium ожидается.

17.12 — GPT 0.17.491: Ring boss order .477 — кадр ошибки показывает стену лабиринта после прямого переноса корабля. Проба теперь использует 42-секундный Warp, общий QA подход к маяку с корректным swept segment, настоящую механику входа и все прежние проверки форм. Новый Chromium ожидается.

17.12 — GPT 0.17.488: поздние красные .477 manufacture-resume и duct-gamepad: устаревшие координаты камеры героя перед выбором Crew/клапана. Реальный переход в колонию, проверка zoom=1, свежие screen coordinates, кадры pad press/release. Ассерты производства/клапанов оставлены, Chromium ожидается.

17.12 — GPT 0.17.486: C5/T4 touch .477 — кнопки Warp/трюма разнесены, трюм-CTA в flight root; проверка непересечения. C4 probe .477 — после нового hero-follow переключает реальной кнопкой в обзор колонии, берёт свежие экранные координаты, точные цели не ослаблены. Ring boss transition timeout отдельно, не исправлен.

17.12 — GPT 0.17.485: C5/T4 красный .477, cockpit Hold в body под fullscreen; перенос в active fullscreen host с cleanup. QA pad ждёт реальные кадры на press/release, дополнительно проверяет hit-test кнопки выхода. Повторная браузерная приёмка нужна.

17.12 — GPT 0.17.484: CHNOPS H/O — физическая вода грядки постепенно становится H₂O в газовых слоях, вентиляция не уничтожает пар, фильтр возвращает 1 воду только при достаточной влажности и питании. Баланс игрового масштаба, не реальная химия; свежий Chromium ожидается.

17.12 — GPT 0.17.482: V1 оригинальные кадры .475 получены; новый QA сохраняет непосредственно отрисованный промежуточный кадр обоих направлений, прогресс 0.1–0.9, mouse/tap/pad. Дополнительный Chromium ожидается.

17.12 — GPT 0.17.481: красная standalone-space .475 (piratesHurt=false, attack=false): проба теперь выбирает настоящий Pearce X5 через экран экипажа, проверяет сохранение ID и атаку после Warp, не подменяет ShipDamage. PROCESS-A1 уже исправлен .478/.480: 1172 файла, 0 unregistered. Chromium повторно ожидается.

17.12 — 0.17.479 биомасса (первый шаг CHNOPS): гидропоника расходует реальный CO₂ своего отсека пропорционально слоям, возвращает столько же O₂, сохраняет углерод в физическом урожае. При отсутствии CO₂ или питания рост стоит; метка CO₂→O₂ / Нет CO₂. Старые сохранения поддержаны, без отдельного газа или запасов. Проверка 49/49 native; C4 browser дополнен проверкой углерода еды. Остальные элементы CHNOPS, химия воды и переработка сорбента остаются. CI новых кадров открыт.

17.12 — C5+T4 0.17.477: вход с Warp-карты и тактического флота без отмены цели/приказов; lease замораживает полёт без сброса скорости и сохраняет исходный экран. X на Warp, Y в стратегии, View на палубе возвращает к тому же виду; защита от повторного срабатывания удержанного X/Y. Из кабины U/R3 — трюм с общей ShipDamage и переходом, возврат в кабину. Targeted 3-device probe и 8 кадров на устройство; 80/80 native, Chromium нужен из CI (локальный бинарник отсутствует). Не считать визуальную приёмку завершённой. Следом — хвосты вентиляции/газа/биомассы.

17.12 — 0.17.475: первичная диагностика V1 run 49894093821 — все T2/T3 mouse/touch/pad PASS, единственный FAIL dance-room до игры: apt Microsoft Ubuntu 26.04 HTTP 403. Повтор назначен, browser runner закреплён на Ubuntu 24.04 LTS. C4 probe теперь проверяет остановку роста при реальном отключении engine ShipDamage и снимает кадр; V1 probe снимает оба доворота. Существующие ассерты сохранены. 21/21 native; новые кадры требуют Chromium CI (локально отсутствует бинарник).

16.12 — V1 0.17.473: общий data-driven scene-transition track 720 мс (reduced-motion без задержки), фокус героя и доворот камеры палуба ↔ трюм, переход по двери с приближением и названием. Палуба остаётся в памяти, физические предметы/выбранный Crew не пересоздаются, часы не догоняют скрытое время. Камера возвращается из разреза; targeted T2/T3 дополнены строгой проверкой прежнего canvas и обоих переходов. 83/83 Node, Chromium CI открыт (нет локального бинарника); не считать визуальную приёмку завершённой. Далее C5+T4.

17.12 — V1/T3 Edge Windows на 012a12d9: штатный переход палуба ↔ трюм, перенос ящика и лома, откачка воды и возврат к тому же canvas прошли с мышью. Исправлен ENOENT в T2/T3: снимки пишутся через fileURLToPath. Тесты перехода 2/2. Геймпад и тач в этой смене не прогонялись.

16.12 — C4 0.17.472: рост грядки следует фактической мощности ShipDamage (при нуле пауза, при 50% половина темпа), ожидание воды/груза и физическая доставка урожая даже после отмены в cargo. Видимые стадии посева/полива/роста/сбора/кладовой. 48/48 Node; точные старые C1/T2 кадры восстановлены из 466-QA.zip. Новый C4 Chromium gate с пятью кадрами по устройству; локальный повтор блокирован отсутствием бинарника Chromium, CI ещё не подтверждён. Следующая спица V1.

16.12 — 0.17.470: закрыта фактическая красная причина native-runtime-9 run 49880734034 — 52 author deck WebP отсутствовали в строгой описи. 11 активных floor/wall имеют проверяемые runtime anchors, 41 отдельно stock карточки/пропы/варианты будущих отсеков, без ложных подключений. ASSET-GATE 7/7, unregistered 0. Exact 469 T2 3/3 и T3 3/3 Chromium PASS, 104/104 native, C3 full PASS. Tower/audio untouched.

16.12 — T3 touch follow-up 0.17.469: тап на предмет/свободный пол с грузом задаёт физическое движение (не телепорт), затем ближайшая законная pickup/drop; закрытая переборка, ручной ввод, работа и недееспособность отменяют маршрут. Chromium T3 mouse+pad PASS на 468 и 375×812 touch PASS на исправленном tree: те же crate-1 и scrap-1, новые клетки, stock неизменен; вода 25%→3.4/3.2/4.0%, 6 кадров на устройство. 55/55 native. Следующая спица C4.

16.12 — T3 0.17.468: вход в тот же трюм и без аварии (X/тап), общий объект груза и перенос crate/scrap в руках из бокового вида (G/RB/тап), выбор ближайшей свободной клетки на общей палубе, физический ручной насос того же ShipDamage. 97/97 native; локальная реальная проба подняла оба предмета, уточнена точка доставки лома, полный перезапуск идёт; targeted Chromium 3 устройства и кадры настроены. C3 полный desktop/pad + 375×812 crop/build PASS, кадры плана/постройки.

16.12 — C3 0.17.467: отдельный непотраченный план с голубым/красным 3D-контуром всех клеток, стоимостью, остатком лома, предупреждением реального питания, подтверждением A/тап и отменой B/тап; после подтверждения прежняя физическая доставка и работа. 45/45 native; дополнена полноценная браузерная проба строительства/грядки и кадры C3, локальная приёмка в процессе.

16.12 — T2 0.17.466: повреждённый отсек на палубе, вход тем же членом экипажа в боковой трюм, ремонт того же ShipDamage, возврат в исходный отсек/выбор. Реальный Chromium mouse/touch 375×812/gamepad: нос 266.67→320 HP, 53 инструмента из 100, 4 кадра на устройство; исходный C1 direct 3/3 и полная duct probe PASS. Исправлен зависавший colony renderer (false вместо отсутствующего героя), C2 desktop/touch manufacture PASS. 96/96 native. CI artifacts настроены; V1 плавный переход и T3 перенос груза между масштабами далее.

16.12 — C2 0.17.465: шесть физических визуалов (грузовой GLB, GLB воды/руды/обломка, отдельные низкополигональные паёк и банка); стартовая еда разделена без изменения запаса, старые ID сохранены. При reuse пула заменяется 3D-шаблон, не ID/груз. 61/61 native; локальный кадр всех предметов получен, полная доставка desktop/touch в процессе. C1 Chromium direct-only 3/3: клавиатура, 375×812 тап, игровой пад прошли мостик→лазарет (tree 0.17.464). Полный duct probe отдельный timeout, не считать PASS.

16.12 — C1 follow-up 0.17.464: локальный Chromium воспроизвёл перехват WASD оконным guard; клавиши теперь передаются герою до guard, виден кадр pilot из мостика в лазарет с названием; добавлены видимая кнопка режимов, touch D-pad, защита от фонового gamepad menu. Расширена проба реального ввода 3 устройств, кадры в targeted CI; полная приёмка ещё открыта.

16.12 — C1 direct 0.17.463: герой по WASD/стрелкам/стик, один соседний проход с проверкой препятствий, переносимый груз остаётся в руках; камера следует, название отсека, R3/кнопка возвращают колонию. Изолированная проверка JS; Chromium и кадры входа/другого отсека запрошены в duct probe, не подтверждены. C1 не закрывать без кадров.

**16.12.2026 — колесо идёт спицами подряд: трюм ↔ Calico.** Как должны выглядеть и играться обе игры, какие детали куда и порядок спиц C1, T1, C2, T2… — в [DESIGN_HOLD_CALICO.md](DESIGN_HOLD_CALICO.md). Детали палубы нарезаны: mini-sim/assets/textures/deck/ (52 шт., опись deck-kit.json).

Владелец: трюм и Calico — до сих пор меню Voyager. Нет ничего общего ни с корпусом, ни с экипажем, ни с постройками внутри, ни с ящиками, которые переносят, ни с выращиванием еды, ни с управлением. Максимум — смотреть издалека, кто чем занят. Нужен жанр колонии на корабле (вид сверху, прямое управление экипажем), а не панель с кнопками.

**Референс владельца:** [art/трюм/hold-ref-cutaway.webp](../art/трюм/hold-ref-cutaway.webp) — корабль в разрезе, 11 живых отсеков; [art/трюм/hold-ref-props.webp](../art/трюм/hold-ref-props.webp) — набор предметов. Подробно — art/трюм/README.md.

Что сделать (одна сцена вместо меню + 2D-разреза):
- [ ] **Внутренность из настоящего корпуса.** 3D-палуба внутри того же GLB, что виден снаружи; вид сверху/изометрия, крыша срезана; отсеки — реальные комнаты с дверями и коридорами, не цветные плиты.
- [ ] **Экипаж — те же 3D Crew** (общий меш и ходьба), ходят по палубе с поиском пути; клик/стик выбирает, приказ «иди / работай / неси»; вселиться в члена экипажа — прямое управление (уже есть в Crew Core).
- [ ] **Предметы физически:** ящики груза, лом, руда, еда, вода лежат на полу и в стеллажах; экипаж берёт и несёт их в руках; запас — это то, что лежит на корабле, а не число в таблице.
- [ ] **Постройки внутри:** режим строительства на сетке палубы — грядка гидропоники, фильтр воды, верстак, койка, стеллаж, турельный пост; ставятся из лома, их строят руками экипажа.
- [ ] **Еда растёт:** грядка — посадить, поливать, собрать; повар/сборщик несёт урожай на склад.
- [ ] **Посты управления:** штурвал, радар, турель, щиты — стулья, к которым член экипажа подходит и садится; пилотирование и бой начинаются с поста, а не с кнопки «Взять штурвал».
- [ ] **Пожар, пробоина, ремонт** — в той же сцене (BUG-071: «починка не даёт видимой реакции»).
- [ ] Трюм Hull Dive и панель Calico становятся видом этой же палубы; меню остаётся только для торговли на станции.

Шаг 1 (Dr GPT): основной WebGL-вид палубы, GLB корпуса с clipping, 3 jointed Crew, BFS через двери и приказы; RED/GREEN по состоянию. Связной: исходная проба 97dc32a2 mouse + 375×812 tap PASS, GLB/Crew 3, errors 0; визуально не принято. Доводка: немодальный fullscreen, тёмный настил, низкие стены, сетка при выборе, адаптивный Crew + роли и 12 GLB props, новый CI probe. Связной: 031c60aa desktop/phone PASS, Crew 44px, 12 props, errors 0; кадр не принят. Исправление: подгонка по реальному сечению hull_mid/fwd/rear вместо bbox крыльев, сплошной тёмный настил без z-fighting, hull clip ниже пола, низкие тёмные стены с красным кантом, адаптивная высота props. Новые QA измерения; повторный браузерный кадр, общий clock и вселение открыты.

Шаг 2 (Dr GPT): независимый ship-deck-items.js — crate/scrap/ore/food/water, клетка или carrier ID, pickup/drop, запас из физических объектов, Node v22.16.0 штатный node --test: RED 0/8 → GREEN 8/8; VM loader вместо require ESM, ассерты сохранены. Связной принял 14/14 логики шагов 2–3. Интеграция шага 2: оба модуля загружаются, физические ящики/лом/еда/вода на палубе, BFS pickup/drop, GLB в сокете груди Crew, B отменяет, запас из объектов и сохранение по кораблю. Node 16/16 на точных core/items/builds + controller/test. Связной 23:55: browser 12cf9873 дважды зависал на drop medbay (2,6), pickup и chest GLB подтверждены. Исправление: floor intent выше расширенного Crew hit, точный mesh hit может выбирать, занятая цель перенаправляется в ближайшую свободную клетку своего отсека (BFS), replan при поздней занятости. Node RED 2/4 → GREEN 4/4, вместе с items/builds 18/18; exact tested blobs. Browser probe сохраняет точную цель при свободной клетке и проверяет конкретный fallback при занятости, без повышения таймаута. Связной 14.12 00:20: 7/7 Node; Edge desktop + 375×812 tap PASS, phone 2,6→2,5, stock crate 2 unchanged. Шаг 2 принят в игре; унификация Voyager открыта.

Шаг 3 (Dr GPT): ship-deck-builds.js — каталог 6 построек, BFS до/после, оплата физическим ломом на клетке, работа соседа, hydro_bed с физической водой и урожаем. Node v22.16.0: 6/6, вместе с items 14/14. Живая интеграция: меню шести построек, призрак/прогресс, выбранный Crew несёт лом, строит, по приказу сажает и возит воду/урожай; 3 стадии роста. Node 20/20 (включая 2 новых live tests), проверены точные blobs. Сохранение items+sites вместе; Связной 00:30: Node 23/23, Edge дошёл до стадии 3 и renderer Target crashed до переноса урожая. Исправление: реестр 1 view на ID + пул максимум 1, переиспользование меша лома для урожая, общий GLB/материалы, кеш статического QA и экранных рамок, без лишних DOM записей. Реальный Node RED 2/3 → GREEN 21/21 (локальный набор из 4 файлов); 1800 тиков без дублирования и роста view. Edge повторно не запускался, причина native crash не доказана; проба проверяет actual glbLoads/liveMeshes/GPU counters. Связной 00:50: Edge дошёл до building, затем timeout 60s, без нового crash; браузерная причина пока не подтверждена. RED с реальным контроллером/пулом: третий Crew поздно занимает footprint (progress 5.9999999999999885/6), built блокируется; дополнительно старый .1s/frame тормозит на медленном рендере. Исправление: idle Crew пешком освобождает площадку, активные задания и груз сохраняются, elapsed simulation substeps <=.1s, max 1s/frame, reset visibility. Node RED 3/5 → GREEN 23/23 (4 файла, Node 22.16), exact blobs. Probe не ослаблена, добавлена диагностика progress/crew/лом/clock при timeout. Edge desktop+phone ещё не принят. Цены/секунды предварительные; фильтр/верстак/посты пока только строительство, не функциональные системы.

14.12 04:19 — BUILD-01: занятый anchor доставки лома освобождается при отказе orderSupply; тест состояния RED 5/6 → GREEN 6/6 в изолированном JS (реальные контроллеры и тела тестов; не штатный Node runner). Отдельный CI-шаг физической палубы включён. Edge/CI ещё не подтверждены; BUILD-02 следующий.

14.12 — BUILD-02: два Crew, остановившиеся на одной клетке стройплощадки, освобождают её без пересечения зарезервированных маршрутов и не занимают единственный выход друг другу. RED 6/7 → GREEN 7/7 в изолированном JS. Общий collision avoidance вне эвакуации площадки, BUILD-03/04 и браузерная приёмка открыты.

14.12 — BUILD-03: при занятом отсеке Crew ищет свободную клетку в других отсеках через двери, без телепорта и без удаления груза. Если вся палуба заполнена, чертёж показывает причину ожидания; после освобождения клетки стройка возобновляется. RED 7/9 → GREEN 9/9 (изолированный JS). BUILD-04 и браузерная приёмка открыты.

14.12 — BUILD-04: свободный Crew с ящиком в руках освобождает чертёж пешком, не бросая груз; активные приказы остаются неприкосновенны. RED 9/10 → GREEN 10/10 (изолированный JS), браузерная приёмка открыта.

14.12 — BUILD-02 follow-up: существующий пеший приказ не обрывается при превращении чертежа в твёрдую постройку; стройка ждёт проходящего Crew, после чего освобождает площадку. RED 10/11 → GREEN 11/11 (изолированный JS). Mini-Sim 0.17.266; браузерная приёмка открыта.

Порядок: 1) палуба из корпуса + Crew ходят по приказу; 2) ящики несутся руками; 3) строительство + грядки; 4) посты; 5) пожары/ремонт. Каждый шаг виден в игре и проверяется снимком.

## Бой — замечание владельца 14.12.2026

Боевые уровни проработаны плохо: «не пойми какой лазер, не пойми к чему крепился, оружия в руках нет».
- [ ] Ближний бой: удары руками (серия «тук-тук-тук»), толчок, добивание; у Crew анимация удара (общий скелет), попадание по реальной геометрии, отдача и вспышка.
- [ ] Мобы: обычных 2D-мобов можно использовать на части уровней; GLB-мобы маленькие и лёгкие — ставить их группами.
- [ ] Оружие держится в руке: видимая модель лазера на кисти, луч из ствола, а не из центра тела.
- [ ] Механики боя единые для Ring, Orbis, поверхностей планет и палубы корабля (абордаж).

14.12 — Ring: ствол лазера привязан к фактическому отверстию оружия при движении, развороте и мигании неуязвимости; старый muzzle очищается при хвате. Целевой RED → GREEN в JS; визуальная приёмка открыта.

## Tower — уточнение владельца 13.12.2026, 23:59 (что на самом деле чинить)

В старых версиях башни лава, лёд и платформы почти везде лежали на своих местах — это было правильно. Единственная настоящая проблема была в **движущихся платформах (лифтах)**: они со всех сторон выглядели как боковая текстура, и сверху на них была видна «прилепленная боковушка». Исправление должно было касаться только этого, а покатилось во всё подряд.

- [ ] Сверить с последней принятой версией башни, где лава/лёд/платформы стояли на местах (git-история tower.js, bcm-tower.php), и вернуть то размещение; не переизобретать.
- [ ] Лифты сделать GLB (верх — палуба, бока — свои), чтобы двигать проще и сверху не было боковушки. Образец — сами спрайты lift.png / liftlice.png / liftwood.png / liftlava.png (изометрия: верх + балка с заклёпками и полосами + ножки). Верх: лава — paltformlava 2/3/12, лёд — platformice 2/9/10. Прежний Арена-кит mesh/platforms/lift_1–4.glb владелец отверг на живой игре — делать заново по спрайтам (задача Арене T37).
- [ ] Лава: верх paltformlava 2/3/12, бока 1/4/5/7 — сделано 13.12 (Claude, тест tower-lava-faces); узкие 0/6/8–11/13/14 — стойки, а не грани.
- [ ] Скользящие зоны (лёд): 14.12 Dr GPT — низкое сцепление в общей физике Crew для льда и ледяных лифтов; отпускание стика сохраняет инерцию, смена поверхности возвращает обычное торможение. Целевой JS RED → GREEN, браузерная приёмка открыта. Генерация: 5/128 сидов без льда → 128/128 с льдом; изменены только 5 обычных клеток, маршрут и объекты сохранены. Регрессия tower-ice-slide включена в CI; native Node и браузер ещё не проверены.
- [ ] На разных планетах разные существа, которые сбрасывают игрока с башни.
  - Владелец 16.12: брать готовых существ из **Ring** и **SupaFlex** с их механиками, а не рисовать новых. Ring: `mini-sim/assets/js/ring-mobs.js` — чистая математика без THREE (`BCMRingMobs.create(kind,{offset,dir,limit})`, `step` даёт смещение, высоту, хитбокс и опасности), 9 видов: base, spiky (спина в шипах — бить в морду), ice (скользит), toxic (ядовитые лужи — перепрыгнуть), drill (разгон и таран), tank (снаряд по полу — перепрыгнуть), spider (с потолка), angel (пикирует), amethyst. Платформа башни = клетка Ring: offset вдоль дуги платформы. SupaFlex — мобы `first-planet/src/game/supaflex/levels-mobs.ts`.
  - По планетам: Opus (лёд) — ice и spider; Akenat (металл) — tank и drill; Pearce (бежевые скалы) — toxic и base; Ioki/Fable (тёмная гора) — spiky и angel; First (кирпич) — base и amethyst. Сброс с башни — удар/таран, отталкивающий за край.
- [x] Башни разные по планетам (16.12 Claude, 0.17.459 / Tower 0.3.5): Pearce — бежевые скалы, Ioki и Fable — тёмная скала-гора, Opus — ледяная гора, Akenat — металл, First — кирпич. Тайлы из art/tower-ring-kits, проба scripts/tower-shell-probe.mjs 6/6.
- [x] 14.12 (Claude, Tower 0.3.0): лифты — GLB T37 (лёд ×3, лава ×3, дерево); ледяные платформы — верх platformice ""/1/3/9/10, бока-сосульки 4/6/7/8/11/12 (убран процедурный узор трещин); стартовая H — плоская площадка на полу, не стоячая карточка-«дверь».
- [x] 14.12 (Claude): звезда H лежит вдоль платформы овалом по изгибу башни; бочка JET даёт +2 прыжка с огнём в воздухе после обычного двойного (прыжок → двойной → огонь → огонь), пробник tower-lift-glb-probe.
- [ ] Стыки между платформами: мягкий переход — в середину стыка мини-клин/треугольник, скругляющий путь по плитам; соблюдать радиус башни.
- [ ] Иногда платформы лесенкой: маршрут не только вниз, но и вверх ступенями. 14.12 Dr GPT: физические ответвления с подъёмом на 1–2 этажа, отдельный порядок route при сохранении spine path; 32/128 сидов, обычный прыжок проверен в JS. Native Node/браузер открыты.
- [ ] Стартовая платформа (на ней стоит Crew в начале) — бежевый процедурный камень, владелец: «не придумали, что делать». Подобрать настоящую текстуру верха/боков.
- [ ] Фон: НЕ вращать картинку целиком (кружится голова, владелец отверг 14.12). Фон стоит на месте; оживить отдельные фрактальные кругляши по бокам — каждый своим вращением/пульсацией. Нужны отдельные спрайты этих кругляшей (Арена) поверх неподвижного фона.
- [ ] Движения джетпака — поискать подходящие клипы в art/mesh2motion (и плагин mesh2motion).

## Сейчас

- 16.12 — T1 0.17.461: shared physical section map nose/hold/stern covers all six Calico rooms; Hull Dive uses same owner floor/wall tiles in actual side-view bands, current named compartment in HUD, existing damage/repair geometry unchanged. Exact mapping fixture RED→GREEN. Added existing hold repair browser scenario to targeted matrix, waits for all six textured sections and captures breach/weld screenshots. Screenshots/native pending. No Tower/audio edits.

- 16.12 — C1 0.17.460: DESIGN_HOLD_CALICO adopted. Existing six rooms plus corridor use owner deck-kit actual repeating floor/wall materials on shared geometry, no room-card backgrounds; no walk/collision changes. First-screen gate retains hidden menus, waits for all seven room maps, saves C1 entry screenshot on each device in CI. RED→GREEN shared material/UV fixture; actual screenshot/browser pending. Tower/audio untouched.

- 16.12 — 0.17.458: physical gas filter housing alongside duct valve/fan, Crew walks to operate, cancellation/stale/hull swap guarded, independent fan/hatch; off/wait/operating/full colors, cartridge load on order status. Three-device Chromium probe extends existing evidence with actual CO2 capture and persistent captured inventory, no old assertion removed. Real transport source fixture RED→GREEN, syntax checked; native/Chromium pending. No cartridge replacement yet, tuning provisional. AUDIO FREEZE; tower/** untouched.

- 16.12 — 0.17.457: selective duct sorbent in actual pressure-driven advection, captures CO2/CO/CH4 into finite per-duct inventory, no oxygen/nitrogen removal, no capture without powered fan/open duct, reversible flow, saturation/bypass, persisted hull-specific state; passive diffusion unchanged. Game tuning capacity .20 normalized inventory, 85% efficiency at full power. Real source fixture RED→GREEN, native/browser pending. Next physical filter control. AUDIO FREEZE; tower/** untouched.

- 16.12 — 0.17.456: confirmed 434 exact CI targeted 12/12 (desktop mouse, 375×812 touch, gamepad actual valve/fan PASS), full regression 434 30/30 and 409 30/30, Library-8 4/4. 426/430 pre-bind browser failures superseded. Owner saw legacy menu on live 360; solo entry now unconditionally selects living deck even if module late, explicit retry on missing module or GLB failure, never silent fallback; online fit unchanged. First-screen Chromium assertion before/after real canvas. Entry source fixture RED→GREEN. Current 456 browser pending, no production deploy claimed. AUDIO FREEZE; tower/** untouched.

- 16.12 — 0.17.455: hidden Feist Tufa keeps target-facing emergence but active orbit flight now follows actual displacement, with bounded smooth heading inherited from unfolding attitude; weapon aim independent. Source + executable heading regression added. All 3 orientation changes committed in main; browser validation still required. AUDIO and Tower untouched.

- 16.12 — 0.17.454: tactical owned fleet now turns toward actual velocity when moving, brakes before reversal, takes next waypoint heading at rest before acceleration; smooth 3D pitch/yaw, persistent hull heading across orders. Local execution of real route integrator: no displacement during first 0.5s reverse turn, arrived within 1.3m; full browser/CI pending. Manual pilot controls unchanged.

- 16.12 — 0.17.453: pirate hull heading follows actual post-avoidance displacement with bounded 3.4 rad/s yaw/pitch, holds at rest, independent weapon aim unchanged. Added directional/reversal test. Galia live evidence 49839036736 PASS: 344 records, 63 current unique models, slot 482263318, 4/4 tests; artifact 17020290952. Browser pirate appearance pending; manual flight unchanged.

- 16.12 — 0.17.452: owner: moving ships must face direction of travel, turn before reversing. Station local traffic now brakes and turns toward the outbound route before departure thrust; heading uses actual post-avoidance displacement, holds stable attitude at berth, no random yaw on vertical motion; evasion priority unchanged. Added 120s seeded behavioral nose alignment regression; native/browser CI pending. No changes to manual flight, Tower, AUDIO.

- 16.12 — 0.17.451: particles spoke, physical hold smoke and water pools distribute active particles across whole compartment even at low density; skip invisible smoke transforms/material writes, retain existing counts and intensity thresholds. Added executable spatial distribution and source guard tests. No visual acceptance yet; no AUDIO/Tower edits. Research spoke remains next.

- 16.12 — 0.17.450: Calico/Hull shared gas filtration now pauses cartridge lifetime when all vents are closed, resumes only with powered life support and an open vent; panel distinguishes active/paused. Added isolated valve/cartridge regression. Existing 0.17.446 Calico three-device and manufacture Chromium PASS; new behavior CI pending.

- 16.12 — 0.17.449: repair SAGE live ship evidence 49836264543: mainnet-beta returned 344 Ship accounts, each 278 bytes, Game update 13; prior zero-based sizeClass validation rejected actual data. Official SDK SizeClass https://staratlasmeta.github.io/star-atlas-programs/sage/enums/SizeClass.html codes 1..7, Titan 9 (8 reserved raw). Preserve raw numeric codes 1..9, reject outside range with precise diagnostic; regression added. Live rerun pending. 0.17.446 targeted native deck/Runtime-9, FP typecheck/package/WordPress build and Calico mouse/touch/gamepad + manufacture Chromium PASS; tower-cycle FAIL (investigate independently), no Tower changes.

- 16.12 — 0.17.448: settings spoke, bilingual search over existing audio/control/graphics/diagnostic settings, no game hotkeys while typing, always keep close accessible, text-only transition dialogue stays text-only on SafeMode changes. Executable search regression added. All new CI/browser tests pending. 0.17.443 full regression/targeted PASS; live ship diagnostic and browser evidence still pending.

- 16.12 — 0.17.447: local multiplayer input reliability, central Crew Core tracks physical keyboard aliases per player, release of one alias doesn't cancel another; Ring clears input on blur/tab hide, removes listeners on exit. Independent two-player executable tests appended to crew fixture. No new 3+ player mode yet, no server required for existing two-player Ring. Native/browser validation pending.

- 16.12 — 0.17.446: first shared BCM operating coefficient matrix integrated in Ship Core step (cargo load, engine/hull health, crew, atmosphere, fuel); neutral preserves existing profiles; no fuel stops thrust without deleting drift, explicit per-hull setOperating and fuel multiplier. Simulation coefficients not official SAGE specs. Added native behavioral fixture. Scene state wiring/actual fuel debit and First Planet bundle still open; tests pending.

- 16.12 — 0.17.445: actual SAGE ship evidence 49827791114 native 2/2 PASS, RPC probe failed. Preserve strict packed decoder, allow only zero allocation padding (SDK minimum-size contract), record per-endpoint errors, exact account lengths and active update interval diagnostics, reject nonzero unknown extensions, new test. No confirmed live ship stats yet; new targeted CI pending. Galia and other game spokes continue independently.

- 16.12 — 0.17.444: contextual text-only radio transit for Room1/2, Warp arrival station/solid planet/gas giant/lore/open sector/hostiles, Hull Dive return to helm; no Panda replay or overwrite control/choice dialogue; preserve existing landing mechanics. Executable dialog gate regression, existing repeat-portal regression updated to assert text-only API. 0.17.443 Package/UI/Tower PASS, full regression/browser pending. 0.17.442 regression PASS; ship live probe FAIL after 2/2 tests, exact RPC reason not reported (next diagnostic). No Tower/audio edits.

- 16.12 — 0.17.443: owner reports repetitive portal cutscenes and requests contextual dialogues, distinct transitions per element. Actual Room1↔Room2 portal now introduces each direction once per browser session, repeat travel bypasses MP4, lands at existing anchors, synchronizes ship/camera/interior immediately and shows short RU/EN arrival dialogue. Clear stale media callbacks, skip repeat preloads; first playback lock preserved. Added executable route-memory/repeat bypass regression to existing portal tests. Other transitions and browser acceptance remain open; no AUDIO changes. Proposed shared transition registry, parameter matrix, local/online play and research/settings spokes are design requests, not completed runtime.

- 16.12 — 0.17.442: next wheel spoke, real Starbased Ship account decoder (official @staratlas/sage IDL: movement/cargo/misc, active game update interval, mint join), Galia ship sheet raw stats, dedicated read-only Mainnet artifact and native fixtures. No HP/mass/armor invented; C4 data and race bridge remain open. 0.17.441 repeat Mainnet 81 recipes/80 mints, no missing decimals or fee mints; target tests PASS, root typecheck still fails PWA/auth. New ship live probe pending. AUDIO untouched.

- 16.12 — 0.17.441: VERIFIED Mainnet run 49825936087 (slot 482246128, domain CDomRWNWkogCRNfk7gYRmrqc1nFinNxqAL2iTj5z6cJN): 81 active recipes, 80 mints, zero missing decimals/fee mints; artifact 17012714952 downloaded and inspected; all 10 target tests PASS; full root typecheck FAIL in existing grok-pwa-shared.mjs and missing sign-out-plan.mjs. New code persists validated last-known snapshot atomically on server, explicitly stale after restart/RPC failure; Galia JSON export and non-product upgrade labeling; validation tests added, new CI pending. No wallet writes, AUDIO unchanged.

- 16.12 — 0.17.440: dedicated read-only Galia Crafting Mainnet evidence workflow runs exact native parser/cost/balance/order tests, locked root dependencies and typecheck, then actual production loader against public RPC; saves complete recipe snapshot and slot/domain/count/missing mint report even when metadata gates fail. No fake recipe count or external writes; results pending. This is verification of Galia spoke, not gameplay acceptance.

- 16.12 — 0.17.439: Galia crafting exact raw SPL + Token-2022 balances for existing public wallet address; both reads must succeed, no metadata filtering, aggregate same mint input/tool/fee needs and exact deficits for one cycle, unknown fee prevents ready. New synthetic tests appended to canonical crafting-core suite. Wallet scan is read-only, no signing. Live RPC/browser/native CI not confirmed; Galia one spoke.

- 16.12 — 0.17.438: Galia crafting cost estimate from real market asks, fee-mint decimals and optional manual network-fee estimate, output ask/bid comparison, no unknown-as-zero, nonconsumables excluded from consumption cost. Fix exact CI inventory failure (153506761932) by assigning crafting core/cost and existing market order tests to runtime-10 once each; synthetic tests added, native/real RPC/browser and market depth unverified. Galia remains one spoke of game wheel; no audio/wallet writes.

- 16.12 — 0.17.437: Galia read-only Starbased Crafting recipe loader uses official Game domain, one full filtered getProgramAccounts call, exact u64 strings, separate consumables/tools/multiple outputs, batched fee-mint and mint decimals, ten-minute cache and stale label; Market panel lists recipe rows and links accounts. Synthetic parser tests added; live RPC, native suite and browser not yet verified. No real transactions, wallet/SAGE writes or AUDIO changes.

- 16.12 — 0.17.436: Gemini market audit follow-up: server order parser now requires 201-byte accounts, known side, nonzero u64 fields and correct quote mint; sorts asks/bids with exact bigint before existing numeric display conversion. Native Node 22.16 test 3/3 (u64 max adjacent ranks, invalid rows, decimals/multiple assets/ties/8-level cap), package test glob includes new test. UI price/qty remain approximate Number; PHP parser, full typecheck/live RPC and current CI not verified. Historical 362 package CI success, unrelated browser/regression failures not claimed closed. No wallet/SAGE/agent FLOW/audio changes.

- 16.12 — 0.17.435: historical 409 regression 30/30 PASS, Library-8 4/4 byte-exact PASS (49757989744/153285513273); 426 native Runtime-9 126/126, deck 75/75, ONI/LOD 2/2 PASS. All three 426 Chromium jobs fail before input, rendered actors but empty ducts/hatches, consistent with 432 preflight binding fix. Added actual ShipDamage + actual binder/host/cycle integration covering powered gas flow, closed/flight clock isolation, separate hull and persisted reload; isolated source integration PASS. 434 exact SHA CI queued; no browser pass yet. tower/** untouched, AUDIO FREEZE.

- 16.12 — 0.17.434: suspend actual voyage clock when preflight is closed (or hidden tab/wrong hull), retain simulation in visible preflight living/voyage panels and running flight; no double-step when host owns damage clock. Actual cycle fixture RED→GREEN, seven state transitions. 425 targeted CI 9/10 PASS, sole failure initial duct visibility repaired in 432; 430/409 Library-8 still queued. Native and Chromium current SHA pending, filtration deferred. AUDIO FREEZE.

- 16.12 — 0.17.433: strengthen failed initial duct Chromium probe into explicit living deck → selected physical hull identity → two visible ducts gates, without starting flight. Diagnostics report selected/session/physical hull, runtime clock and status text. After real valve/fan cycle reload same hull and assert sealed gas pressure, valves, fan and stock persist, no reseeding. Source contract checked; actual browser pending. AUDIO FREEZE.

- 16.12 — 0.17.432: Chromium 425 FAIL at initial duct readiness, before input (job 153348362439). Root cause in code: physical ShipDamage bound only by running flight tick, while Calico opens preflight; no shared hull/visible ducts and idle clock refused preflight. Bind same selected catalogue hull on solo deck open, reuse flight binder, advance atmosphere only while preflight living deck visible or running host idle, never when flight/Hull Dive owns clock. Source fixture RED→GREEN. Native 425 Runtime-9 126/126, physical deck 75/75, ONI/LOD 2/2 PASS (run 49776498914). 409 Library-8 still queued, 430 target queued; browser fix pending CI. AUDIO FREEZE.

- 2026-12-16 — First Planet/SupaFlex: штатный npm run build:wordpress, wp-dist синхронизирован с исходниками, целевые native Node тесты PASS; 0.17.431. CI 49776499100; исходники adcca07f1be5719ffa57a64c9703988800666636; отдельная Chromium-приёмка ожидается.

- 16.12 — 0.17.430: current-SHA native targeted deck job now runs full canonical Library-8 selection directly from regression matrix (race-landmark, race-gates, ship-lod, ownership), plus unchanged ONI test; no new runner slot or removed assertions. Selector verified against actual workflow. Compare 409→429: no changes to library generator/test/asset files; historical run 49757989744 still 29/30, Library-8 queued, not claimed green. 427 targeted run 49776866499 still queued (all 12); no new mechanics until native/browser evidence. AUDIO FREEZE.

- 16.12 — 0.17.429: physical flow arrow contract extracted from actual render path; browser gate must prove measured flow and visible arrow both directions then close valve with zero flow, no arrow and unchanged hatch/stock. Exact source fixture RED→GREEN for both axes/orientations, zero/invalid/closed states. Browser pending, no assertions removed. AUDIO FREEZE.

- 16.12 — 0.17.428: actual Calico analog cursor dead-zone discontinuity reproduced at 10fps; continuous remap above 0.18 with unchanged full speed, probe proportional steering updated. Exact source fixture RED→GREEN. 427 CI all 12 targeted jobs queued; 409 29/30, Library-8 queued. Isolated complete bodies: cargo 9/9, living deck 7/7, damage 26/27 (TS dynamic import unsupported; not native). Native/browser remain unconfirmed. AUDIO FREEZE.

- 16.12 — 0.17.427: narrow Calico valve/fan/hatch controls now have bounded projected hit targets for phone and analog cursor, separated by nearest marker spacing. Direct ray hit remains primary, other Crew/cargo occlusion blocks selection, selected operator can access its own control. Pure real picking fixture RED→GREEN, nine scenarios, view syntax checked; browser pending. No audio edits. AUDIO FREEZE.

- 16.12 — 0.17.426: duct/fan Chromium acceptance split into three independently reported device jobs; no scenario removed. Observe actual pending/moving Crew before input and retain proof across fast completion, capture failure stage/actors/pressure/cursor and screenshot; standalone report records exact SHA. Earlier 422/424 jobs still queued, no browser PASS claimed. AUDIO FREEZE.

- 16.12 — 0.17.425: Runtime-9 obsolete Start detach regex replaced with actual gate proof and zero accessible count; fixture executes exact browser predicate for hidden/duplicate/text/aria/value Start controls and invalid island states. Existing HUD/no-click/physical roundtrip checks unchanged. Isolated predicate PASS; Chromium Tower 419 PASS, regression 409 29/30 PASS (Library-8 queued). Native 425 and duct/fan Chromium pending. AUDIO FREEZE.

- 16.12 — 0.17.424: Calico physical fan control beside each valve cycles sternward/noseward/stop only after selected Crew reaches its side. Reject carried cargo, incapacitated Crew, stale/cancelled/other-hull actions. Fan color off/powered/no thrust; arrow shows signed actual flow, not command. Independent valve/hatch unchanged. Exact real controller fixture RED→GREEN, view syntax checked; Chromium three-device probe extended to fan modes, native/browser pending. AUDIO FREEZE.

- 16.12 — 0.17.423: directional powered duct fans in shared ShipDamage: passive/off, noseward, sternward. Existing life-support system power and engine/flood breaker limit bounded 18% pressure head and conductance; no free gas, severe adverse pressure wins, no-power fallback passive, closed/flooded duct isolated. Signed flow carries smoke, species conserved, fan commands persist per ship. Exact two new isolated test bodies RED 0/2 → GREEN 2/2; native and physical controls pending. AUDIO FREEZE.

- 16.12 — 0.17.422: Chromium duct acceptance for mouse, 375x812 touch and analog gamepad A: restore mild pressure delta, select Crew, observe pending walk, valve arrival, actual signed gas flow, unchanged sealed hatches and stock; pageerror and screenshots. QA snapshot reports sides/color/task. Native targeted job installs locked First Planet dependencies for ship-damage-core import. Liaison reports 33/33 native 421 PASS. Tower 419 and new browser gate queued; browser not yet proven. AUDIO FREEZE.

- 16.12 — 0.17.421: physical Calico deck renders one narrow duct and separate round valve per shared compartment boundary (purple closed, green open). Mouse/touch/gamepad picking orders selected Crew to the reachable side before changing the actual ShipDamage valve; no remote action, carried cargo/closed hatches/cancel/old hull protected. Debug snapshot exposes actual signed flow. Isolated real transport/core fixture RED→GREEN, view syntax checked; native/browser pending. Targeted native gate includes full ship-damage-core tests, no removals. AUDIO FREEZE.

- 16.12 — 0.17.420: shared ShipDamage now has two independent normally-closed narrow duct valves. Pressure-driven transport/diffusion reuses the same nine gas species, limited conductance, smoke/thermal exchange; closed hatches continue blocking Crew/water and no flame spreads through ducts. Flooded duct blocks flow. Per-ship persistence stores valves only, not transient flow. Two exact new test bodies in isolated JS RED 0/2 → GREEN 2/2; native and Calico controls/visualization pending. AUDIO FREEZE.

- 16.12 — 0.17.419: Tower-cycle 418 failed on Start locator detach although failure DOM showed Akenat play/ready and zero Start buttons. Poll real DOM gate and live island atomically, including hidden buttons and aria names, then independently require zero accessible Start buttons; original 20s timeout, physical checkpoint, HUD and ascent checks unchanged. Native physical deck 418 PASS; targeted 415–417 PASS, 409 regression 23/30 PASS (Library-2 green, Library-8 queued). Chromium 419 pending; intermittent locator cause remains hypothesis. AUDIO FREEZE.

- 16.12 — 0.17.418: physical Calico construction, manufacturing and hydroponics now consume actual shared ShipDamage compartment air/gas/fire/smoke/flood/temperature safety, using existing voyage habitableRoom and deck compartment projection, no parallel atmosphere. Unsafe work pauses and preserves progress/physical inputs; watered crops pause in vacuum and resume after repressurization, incapacitated crew cannot work. Visible labels for unsafe atmosphere and crew. Two actual controller isolated JS tests RED→GREEN, native/browser pending. AUDIO FREEZE.

- 16.12 — 0.17.417: Tower-cycle 411 failed waiting for Start detach after actual playable ready gate; 412 same scenario passed. Targeted Tower now builds exact First Planet TS source before browser like dance job, removing stale wp-dist ambiguity. Keep original timeout and Start absence/HUD/physical transitions, add explicit hidden island Start absence and failure snapshot of all island roots, Start DOM nodes and bundle URL. Root cause intermittent, not proven; no source gameplay or audio changes. Actual Chromium pending.

- 16.12 — 0.17.416: B-boy targeted 412 timed out at pre-start pad hint (job 153293922297, no page errors). Emulate actual gamepadconnected neutral event before button-16 edge rather than assume 350ms wall delay established sampler baseline during WebGL startup. Require neutral connection preserves pointer hint, existing pad/keyboard/dance gates and 10s timeout unchanged, add failure diagnostics focus/device/seq/DOM. Source input-device listener explicitly establishes baseline on connection; browser recheck pending. No audio or game runtime changes beyond version. 409 regression still 18/30, 415 targeted all queued.

- 16.12 — 0.17.415: add focused actual Chromium Calico manufacturing resume QA on desktop and 375x812 touch, canonical save with built workbench + interrupted physical output away from anchor and remaining ore, reload, select second worker, click site, require exact output visibly carried/attached and delivered to cargo, no duplicate cycle, unchanged stock, zero page errors. Separate native job runs all five physical deck test files and original exact ONI/ship generator rebuild tests, no exclusions. 409 full regression 18 PASS/12 queued at prior check; 412 native/browser queue still pending. Existing full living-deck probe preserved. Syntax check only for new browser script; real run pending. AUDIO FREEZE.

- 16.12 — 0.17.414: exact 411/412 Chromium shows main station 37549/40000, Mik 2965 actually drawn 119/118 frames, all 37 hulls loaded. Aimed second view at 253m omitted Mik under distance-only ordering (37804 triangles). Prioritize camera-centred distant hulls within 3° cone after near interactables, before peripheral distant hulls; no budget increase or visibility override, same authored options. Synthetic exact planner regression RED→GREEN; original wrapper mock adapted, stronger second-view budget gate requires actual Mik draws. Browser recheck pending. AUDIO FREEZE.

- 16.12 — 0.17.413: fix exact PROCESS-A1 evidence failure on 411/412 (jobs 153293094972/153293921395), stale Unibomba single-tier return anchor after accepted Mik was added. Replace with exact shared predicate and require preload guard; add explicit live registry source anchor checks for both hulls. Old missing evidence reproduced, all new anchors present in exact runtime, full native pending. Actual 411 station PASS 37549/40000, 210 frames, 119 Mik draws at 2965, all 37 hulls loaded; secondary aimed sample lacks Mik, next fix. AUDIO FREEZE.

- 16.12 — 0.17.412: return to physical Calico deck. Cancelled workbench/condenser output delivery could leave a product on another deck cell, then reload/new worker would start a second production cycle instead of retrieving it. Find exact unfinished product by site ID anywhere outside cargo or on output anchor, respect another worker's claim and report inaccessible product, preserve physical items and ore. New real live-controller test builds workshop, refines, cancels carry, drops in workshop, reloads items/sites and has another crew recover same product to cargo; RED→GREEN isolated JS. Native/browser pending. Full 409 regression and 411 station Mik sample still queued. AUDIO FREEZE.

- 16.12 — 0.17.411: station measurement now adds actual Mik-facing Room1 flight sample after original full catalogue loading/peak measurement; normal teleport orientation, no renderer/visibility overrides. Count actual Mik draw submissions and distinguish original vs LOD during real render, verify 27208/2965 attached models, require visible Mik LOD draws only and <=40000 peak with zero unaccounted/field triangles. Original seven scenario gates unchanged. Target workflow now triggers on runtime JS changes. 408 previous (without Mik) 36177/40000 over 223 frames; new runtime sample pending Chromium. AUDIO FREEZE.

- 16.12 — 0.17.410: admit exact Mik sweep blob 07fa09149db8bec387889684e7b2ae524b14a1d3 after actual 407/408 Chromium 36-frame PASS. 408 distant front/reverse/top IoU .965625/.950450/.974825, all interior holes zero, RGB 11.17/12.46/6.24. Single LOD1 preloaded and lazy retry from same candidate path, exact default emerald source match, original near/boarding intact, old 2547 archive excluded. Native/catalogue and actual attached 36-frame checks updated, thresholds unchanged; runtime station measurement pending. 408 targeted 15+80+29 native PASS, full 409 regression queued. AUDIO FREEZE.

- 16.12 — 0.17.409: fix remaining native asset library-2 failure 153119704134. T34 Ring crystal crabs are independently authored in art/T34-oni-crystal-crabs.zip, not original T05 procedural output. ONI library rebuild now restores three exact archived GLBs via strict ZIP central/local path, size, CRC, GLB v2 and 800-triangle checks; original nine generated props unchanged. Temporary CI fixture copies real archive and helper, retains exact whole directory listing and byte-for-byte comparison, no exclusions. Verified all three actual GitHub GLB byte lengths and CRC against archive central records in isolated JS; full native ZIP inflate/rebuild pending. AUDIO FREEZE.

- 16.12 — 0.17.408: full CI library-8 405 failed because original ship-lod generator omitted the new sweep file from its output list. Generate repaired sweep via the same verified buildMikSweep on source-root GLB in ALL/STATION batches, retain legacy T19/T21 and rejected archival output unchanged, copy both generator modules in isolated rebuild fixture. Exact directory equality and per-file byte comparison cover all LODs, plus exact rejected archive; 3000 triangle cap unchanged. Update stock task evidence. Native library rebuild pending; no gameplay/audio changes.

- 16.12 — 0.17.407: exact 403/406 Chromium 36-frame runs completed, Mik sweep FAIL solely reverse distant eroded holes 4.17% (IoU .9459, RGB 12.52). Native Runtime-4, PROCESS-A1 and targeted native-9 PASS; 406 station peak 36177/40000 across 199 frames, all 37 hulls loaded. Repair candidate using authored source triangles selected by perspective coverage at 81 combinations of view, scale and pixel phase, not threshold relaxation: 11 missing samples → 0, 8 restored source faces, 2965 triangles / 50516 bytes; CPU reference still passes. Exact generator executed, fresh binary and report, old browser gate all 36 frames retained. Chromium of repaired candidate pending; remains off runtime. AUDIO FREEZE.

- 16.12 — 0.17.406: Mik admission evidence remains blocked by queued Chromium 0.17.403 job 153116342011 (no real browser result). Keep original active, do not claim PASS. Strengthen successor probe to record exact checked-out SHA and Git blob hash of each of five actual successful browser GLB HTTP responses (original Mik, rejected archive, new sweep, original/LOD Unibomba), require every response equals audited binary, no new model admission. Preserve all 36 screenshot and existing quality/geometry gates. Target native job now also executes full unfiltered PROCESS-A1 and ship-menu-preview contracts before npm install, exact SHA. 404 updated test body exercised against all 15 real GitHub GLBs in isolated JS PASS; full native pending. AUDIO FREEZE.

- 16.12 — 0.17.405: PROCESS-A1 job 153084377954 named two unregistered actual assets. Register actual accepted Unibomba LOD1 by exact runtime evidence, move rejected Mik 2547-triangle GLB byte-identically outside deployable inventory to art/qa/station-lod, preserve old comparative browser/geometry QA through fixture-only route and generator archive path. Register new 2957-triangle sweep as exact stock awaiting Chromium (not a fake consumer). Add strict asset disposition tests; full inventory native pending. No gameplay/audio changes.

- 16.12 — 0.17.404: Runtime-4 job 153084378630 failed old 7-family count after accepted Unibomba (not Mik). Replace stale count with exact 8-entry ID/stem mapping, verify original seven still have both LOD tiers, Unibomba only accepted LOD1 (2165 triangles), no LOD2, actual catalogue source and runtime single-tier selector, original triangle/no-texture gates plus GLB v2/length and byte budgets. Exact native full test pending CI. No runtime/audio changes.

- 16.12 — 0.17.403: Mik source-topology sweep reconstruction: original 27,208 triangles, candidate 2,957 / 50,196 bytes. Preserves six source colour parts, exact bounds and original position/colour pairs; joins actual capped tube segments into reduced continuous surfaces and resamples wing skins, preserves compact authored pieces. Real decoded GLB CPU distant IoU .9636/.9802/.9718, zero interior holes, RGB error 13.07/12.55/11.62 (old 25.36/23.52/24.10). New binary kept off runtime map pending real Chromium; retain old rejected GLB and all 24 old frames, add 12 exact candidate frames with independent stricter gate. Exact reproducibility/geometry/visual test body executed before fast-forward; original 3000/150k and station 40k cap unchanged. AUDIO FREEZE.

- 16.12 — 0.17.402: standalone hold posts 153078314737 failed only bubbleOutside despite shields postPower=1 and all station/weapon checks passing. Shield visibility was updated only by updatePhysics (early return on externalPause while hold owns clock); separate visual sync runs each active render after final sector collision, no extra damage tick, bolt or physics changes. Exact new test with real damage core RED→GREEN in isolated JS: creation, movement, flood shutdown, recovery, unstaffing and reuse. Existing browser gate retained plus actual pose/visibility wait. Chromium pending. AUDIO FREEZE.

- 16.12 — 0.17.401: PERF-SPACE standalone job 153084378259 failed before Chromium because profiling anchor still expected raw renderer.render. Instrument actual renderStationFlight callback (including station budget and visibility restoration), keep legacy/tactical/custom exclusions and fail closed on unknown anchors. Actual main source RED→GREEN, five exact test bodies PASS in isolated JS. No runtime/audio changes. 400 targeted CI 49696921252 all seven PASS: package 198+59/typecheck/real build; runtime9 78/78 and geometry 28/28; dance/Tower/Ring PASS; station 36177/40000 across 172 frames, 37/37 loaded; 24 Chromium hull frames PASS, Unibomba distant IoU .942–.955/no interior loss; Mik rejected (.902–.951, up to .0417 interior loss). Full regression and repaired PERF-SPACE Chromium pending.

- 16.12 — 0.17.400: targeted Chromium visual QA uses actual loaded yard original/active LOD, same Three WebGL renderer and isolated light/camera fixture, 24 PNGs at 22/165m and three directions. Captures rejected Mik only off-scene, asserts no runtime Mik LOD, genuine model counts, distant Unibomba coverage/color and full catalogue; restores render state. Saves PNG/report via existing CI artifact. Probe syntax PASS; actual Chromium execution not yet available (CI queued; shell DNS). Reference CPU frames already committed 398. AUDIO FREEZE.

- 16.12 — 0.17.399: CPU visual audit found Mik strip distortion and openings; two component-aware clustering alternatives evaluated (local grid cannot meet 3000, global component grid worsens silhouettes), rejected. Remove Mik LOD from runtime map/preload, keep original model and candidate binary for reproducibility/rework. Unibomba stays active (distant silhouette >95%, zero eroded interior missing pixels in reference views). Tests now explicitly reject Mik admission; exact two test bodies PASS. No claim of station peak <=40k, original Mik may be culled at distance by existing budget. AUDIO FREEZE.

- 16.12 — 0.17.398: actual four GLBs decoded and CPU reference-rendered at same close projection and distant apparent size from three directions. PNG evidence + source blob SHAs and pixel comparisons in art/qa/station-lod; independent CPU renderer, NOT a game screenshot. Interior missing pixels are measured, not silently accepted; visual/browser acceptance still pending.

- 16.12 — 0.17.397: actual source/LOD GLB contract verifies source node/part transforms, per-part bounds, original position+colour pairs, full used palette, normalized colours, valid/nondegenerate indices, 2165/2547 triangles and unchanged 3000/150k cap. Exact test executed against all four real GitHub binaries PASS. Add existing sector-space test to targeted native job, trigger on generator/LOD changes, distinguish STATION generator batch from existing T22. 388 runtime2 native 173/173 PASS; 386–388 package 198+59 PASS. Exact 394 station/dance/package still queued; no audio changes.

- 16.12 — 0.17.396: preload genuine LOD1 of two heavy coloured parked hulls before original admission, attach at exact original berth transform and select initial distance tier. Shared validated attach path, 8s bounded fallback, late load disposal; original still available for near/boarding and asset inventory. Exact mocked loader/transform regression and JS syntax PASS. Native/Chromium pending.

- 16.12 — 0.17.395: add real source-derived colour-preserving LOD1 to Unibomba/Mik parked hulls unibomba_blue_off 2165 triangles / 56148 bytes; mik_emerald_off 2547 triangles / 37332 bytes. Original 28,874/27,208 triangles unchanged. Existing 3000 triangle and byte caps maintained; no LOD2 because preserving protected details at 800 could not be guaranteed. Generator retains previous T19/T21 path; new export preserves part bounds, nodes, palette and source geometry. Actual GLBs generated, native rebuild/visual acceptance pending. AUDIO FREEZE.

- 16.12 — 0.17.394: actual station peak QA now samples continuously through real asynchronous ship catalogue completion plus >=1.6s afterward; runtime exposes copied yard load counters and failed IDs (no geometry substitution), test requires all real catalogue entries loaded, retains 40k station/120k field limits and peak attribution. Added station-frame-cost to existing exact-SHA targeted matrix; full probe remains unchanged outside live sampling. JS/probe syntax PASS; browser peak on 390+ and full catalogue evidence pending CI. Old 386/387 peaks 24148 are not proof of new limiter.

- 16.12 — 0.17.393: focused exact-SHA First Planet CI job added to existing targeted acceptance. Runs locked npm ci, full TS typecheck, unfiltered npm test (198 script tests plus TS tests), real build:wordpress, then publishes wp-dist with source SHA and hashes. No changes to full regression or existing acceptance gates. Needed because 385 full package job fails at the eight already restored 386 template contracts, 386+ full package jobs remain queued; shell GitHub DNS unavailable. 385 runtime5/8/9/10 PASS, 386 runtime8 PASS. New job not yet executed.

- 16.12 — 0.17.392: old 385 standalone-island 153044450470 reaches real dance room then times out on R exit (line 75); handle physical R/X/Escape edge in active dance through original stepDance(0), preserve bow behavior and outside-hall respawn. Strengthen actual browser test with complete trusted R tap between paused frames and require return before any frame. Source + corresponding wp-dist handler 16 isolated cases PASS, full bundle syntax PASS. 387 native runtime9 78/78, Tower cycle PASS, BUG-061 actual beams 20 PASS; old 386/387 station peak 24148 PASS (385 59252 FAIL). Fresh 389–392 acceptance still pending; no audio changes.

- 16.12 — 0.17.391: add QA-only per-mesh actual renderer triangle deltas at station peak (top 12 named sources, attributed/unattributed), preserve original 40k/120k checks and restore all callbacks. New native regression runs exact station wrapper with authored LOD/late GLB, boarded and player-parked ships, traffic, renderer exception and exterior pass; isolated exact test PASS, probe syntax PASS. Real Chromium peak still pending. No gameplay/audio changes.

- 16.12 — 0.17.390: station frame peak 55,608 vs 40,000 (CI 153019073999), no asteroid field. Add station-only real frustum triangle admission for external yard/traffic, choose already loaded authored lower LOD before temporarily culling over-budget distant hulls; preserve nearby/boardable hulls, exact original models, logical visibility and tactical/open-space rendering. Budget 38k with 2k headroom; near hulls protected even if mandatory geometry exceeds it. Executed actual planner/cost regression (synthetic 55k-class load, grouped/instanced/off-frustum geometry), JS syntax PASS. Browser actual peak not yet measured, no claim of <=40k acceptance. AUDIO FREEZE.

- 16.12 — 0.17.389: hall CI 153019073411 timed out after trusted Digit1 (hall ready, rival ready, no errors); sampled held-key start can lose a tap between WebGL frames. Handle Digit1/2 at keydown through existing startDance guard, only active play, not repeat/recovery/incapacitated. Strengthen browser probe with trusted complete tap while clock paused, require solo before next frame; retain all original room/asset/battle checks. Exact source and committed wp-dist handler 16 isolated cases PASS, bundle syntax PASS; wp-dist targeted equivalent edit, full Vite rebuild/native Chromium pending (shell DNS). AUDIO FREEZE.

- 16.12 — 0.17.388: standalone 16918da1 job 153019073865 had obsolete reverse ONICSS playbackRate=-1 / elapsed source gates. Keep original clip selection and space-return loader gates; exercise exact decoded reverse driver with delayed decoder and stalled decoder, require descending decoded frames, bounded stride, no overwritten pending seek, final zero frame visible >=80ms and watchdog completion. Exact test body PASS in isolated JS. 385–387 full CI and targeted 387 still queued; no runtime/audio changes.

- 16.12 — 0.17.387: targeted 16918da1 all four jobs PASS (native runtime-9, Tower/ONICSS, dance, Ring); 174de96b targeted native/Tower/dance PASS, BUG-061 job 153019511103 FAIL only beam witness (waves moved=6, beams=0, errors=0). Probe used F=melee, not Q=laser. Wait for real moving wave, then 24 trusted Q presses, retain exact beam creation/expiry/zero/error gates. Add actual Crew Core P1/P2 melee vs fire and release regression; isolated exact binding checks PASS. Full native regression and exact Chromium acceptance pending; no runtime/audio changes.

- 16.12 — 0.17.386: First Planet package job 153003185793 had 190/198, eight failures from missing template app-env and OG skill/reference. Add non-secret local VITE_AUTH_ENABLED=false per existing template contract (explicit env override still wins; WordPress build command unchanged), reconstruct OG guide from shipped AGENTS/script contracts and atomic handover reference. No tests removed/changed, no production wallet/auth or audio changes. Actual parser and documentation contracts checked in isolated JS; full package/native build CI pending.

- 16.12 — 0.17.385: Runtime-8 four stale Ring/Tower checks now target actual split Ring, Crew Core keyboard/pad/touch edge semantics, real hidden Tower listener suppression and dynamic PHP/JS version agreement. Route collection exercises locked, distant, actual pickup, mission HUD, duplicates and cap. Four exact test bodies passed in isolated JS; native CI pending (shell Git DNS unavailable). No gameplay/audio changes.

- 16.12 — 0.17.384: runtime-5 job 153004176934 failed race-arena witness at stale minifier index (actual emitted for(let[t,i]...) rather than old named const loop). Discover actual emitted swept contact loop and helper symbols structurally; execute exact committed wp-dist, preserve original 20m sweep/hull/recoil/nose assertions and add both obstacle orders, destroyed crate stops before hulk, airborne and other-elevation bypass. Exact source+bundle test body executed in isolated JS PASS (five scenarios), no runtime/asset/audio or bundle change; full native CI pending. Runtime-8 remaining Ring/Tower outdated source gates and First Planet package missing template files remain open.

- 16.12 — 0.17.383: runtime-10 job 153004176699 failed old Warp literal generator/maze marker; runtime-8 job 153004176744 also had obsolete 12x curve. Replace old random-type/string and static angle assertions with actual eight-family 24-layer generation across 64 seeds, rendered shared geometry/collision complement, real boost pickup, steering, all-layer completion and current 4x→24x/42s contract (32 distinct seeds, speed monotonic/endpoints/caps). Keep automatic ONI arrival/refuel and controls, use real asteroid-module extraction boundary. Three updated assertions groups executed against exact Warp source in isolated JS PASS; no game or audio changes, native CI pending.

- 16.12 — 0.17.382: native runtime-9 exact 8292a9ef job 153004177137 PASS 73/73 (previous 4fa7070a 58/71). Runtime-8 job 153004176744: bboy-capture imported Vite extensionless battle before the existing TS resolver (ERR_MODULE_NOT_FOUND spring); register existing island resolver and dynamic import, all capture assertions unchanged. Crew hint expectation contradicted shared last-input contract on hybrid touchscreen; preserve pad ownership/motion checks, add actual input-device+crew-core event witness fine-pointer touch→keyboard. Exact JS modules exercised in isolated JS PASS (pointer→touch→pointer, unchanged .55128 pad move), full native capture/controls pending; no gameplay/audio changes. Targeted 16918da1/174de96b all queued, 0.17.381 full browser queued.

- 16.12 — 0.17.381: Ring split co-op boss isolation: shared arena attacks target only Crew in large cells (legacy current/arena fallback retained); waves use same arena-only list, continue on world dt and use actual impact X for knockback. Small cell pilots sharing X no longer absorb waves or attract boss. Actual extracted old wave hit small-cell pilot RED; actual new runtime helper GREEN for moving wave, airborne miss, arena hit/removal, empty arena, legacy fallbacks. Added native regression to existing ring-boss-arena-mechanics; full Node/Chromium pending. AUDIO FREEZE.

- 16.12 — 0.17.380: BUG-061 standalone 0.17.372 timed out before combat: old probe moved ship to a stale beacon after 5s instead of waiting for 42s Warp completion. Use same real course + swept asteroid approach + owner-facing Ring intro skip as passed Ring/Warp probe, require all 24 layers resolved. QA-only readback of live mesh UUIDs, position/life; sample real animation frames during 24 trusted key presses and require moving shockwave, created/expired beams, zero remaining meshes and zero errors. Full Chromium not run locally (Git DNS); targeted CI pending. No game mechanics/audio change.

- 16.12 — 0.17.379: unfinished acceptance split into targeted exact-SHA workflow: complete native runtime-9 matrix extracted from existing regression definition (10 files verified), plus Tower decoder native test; independent full existing Chromium Tower-cycle, dance-room fresh build, Ring shockwave jobs with artifacts. No original CI removed, no threshold changes, no gameplay/audio change. Previous 0.17.376–378 CI and runtime-9 all queued; completed 0.17.372 standalone reports reverse gate and BUG-061 entry timeout. Local Git shell DNS unavailable; targeted CI not yet run.

- 16.12 — 0.17.378: rebuilt exact bundle Tower acceptance job 153001742713 / artifact 16943261693 failed only reverse clip gate at that checkpoint: both actual upper collisions and seed/mode PASS, ONICSS decoded 7 samples, peak .272866s, rewind .0998s (<.25). Old reverse writes currentTime every RAF even during decoder seeks and finishes before decoded final frame. New runtime waits for completed seek + ready frame and >=80ms display, bounded 2x stride, starts at clip end and displays final frame before return, finite decoder/metadata watchdogs; forward departure unchanged. Actual local Chromium 3s generated silent MP4 fixture with exact helper decoded 16 strictly descending frames 2.96→0; Node 22.16 isolated slow/stalled decoder tests 2/2 PASS. Original full game >.25 rewind and upper collisions/restore assertions unchanged; full ONICSS browser pending. AUDIO FREEZE.

- 16.12 — 0.17.377: Ring asset follow-up: fetched actual six agreed GLB blobs via GitHub base64 and verified magic/version, complete declared file length, aligned in-bounds JSON/BIN chunks, rear material, 2 images, all four idle/hit/transform_out/transform_in clips and report depth/height .541–.542. 6/6 PASS, model index and lab report PASS. Strengthened native asset parser to scan past JSON into BIN, reject truncated files and bad chunks; Node 22.16.0 isolated parser fixture 1/1 PASS (valid and three corrupt cases). Native full runtime-9 queued; expanded Tower job 152997709279 transition step FAIL, job still running and log retrieval returned 404; no cause claimed. AUDIO FREEZE.

- 16.12 — 0.17.376: standalone-island 0.17.372 job 152997709428 failed when the 1.9s opening bow button detached during Playwright click. Probe installs Chromium clock, pauses only for timed battle interaction, advances actual rendered frames, checks both Crew flex/facing and unchanged 20s timer, uses real pointer at unobscured target, captures trusted click while bow still active and requires immediate skip before clock resumes. Local Chromium fixture verified paused-clock actual RAF and trusted click (not the full game); exact game browser CI pending. BUG-065 A3/full hints PASS job 152997709279; SupaFlex seed1 18 wins/996 inputs/0 errors job 152997709075, seed2/3 PASS. Runtime-9 0.17.374/375 queued; expanded Tower pending. No gameplay/audio change.

- 16.12 — 0.17.375: runtime-9 CI old Ring source tests read removed Warp runtime or pre-refactor literals. Point to ring-platformer, retain phase order/GLB, actual move-specific vulnerability and telegraph/recovery, real route objective/door contacts/shared rubble, Crew input normalization, cleanup; replace obsolete tap-jet and camera literal checks with actual per-second fuel/breath at 30/60/120Hz and exact portrait/landscape/split projection checks. New form reveal requires only target group visible, old Pig hidden and animation/move initialization; no requirement for old Pig decorative ring on every form. 20 isolated executable/source assertions passed (asset file checks not rerun). Native runtime-9 and full CI pending; no runtime or audio change. 0.17.371 Ring/Warp course actual Chromium PASS job 152996868086; 0.17.372 sync build PASS, exact expanded Tower browser queued.

- 16.12 — 0.17.374: runtime-9 ring-flight-inertia failed central hatch clearance. Real panel generator had cleared only bottom two rows; restore full-height 3-column shaft for both crew, retain obstacle scenery outside shaft and all route checks. Native-style isolated actual generator across 512 seeds × up/down/both: 390 old blocked shafts, 1536 new clear and crossable; broaden original 512-seed test to all three vertical exit types. Full CI/browser pending. AUDIO FREEZE.

- 16.12 — 0.17.373: runtime-9 CI 49670664273: network-locations treated story-only Sirius as a landing room and dereferenced undefined. Preserve strict canonical planet/sector checks; explicitly verify story marker bounds, lookup identity, story content, no planet or invented network room, and presence of Sirius. Exact game map/registry isolated RED→GREEN; full Node CI pending. Other runtime-9 failures and browser regressions remain open. AUDIO FREEZE.

- 16.12 — 0.17.372: expand accepted Tower cycle beyond prior simulated upper-exit checkpoint. Loopback-only final-drop staging supports explicit ascent phase and actual top landing cell; P1 upper collision must wait for P2, both real reachedExit states recorded across reload with exact seed/session. No fabricated space-return event; actual muted decoded ONICSS reverse video samples must show >.25s rewind before return; 60s navigation budget now includes real video, all existing restoration/HUD/zero-page-error/audio checks retained. Extracted staging tests PASS for both phases and invalid phase; Chromium pending. FP walking to beacon and intermediate platform route remain explicit QA boundaries. No audio changes.

- 16.12 — 0.17.371: BUG-070 real seed3 99060cd1 artifact 16940326149: room14 g3-26036-wm, 13 wins, 3 stalled attempts/227 moves, both chips, empty plates, no page errors/catches. Critic equal-depth outcomes now tie-break by immediate visible score (same 3-move depth, slips, hesitation, retries, rules, timers and strict 15-win gate). Local Node replay on exact core/input/levels/authored blob hashes (critic algorithm reproduced locally, not the repository full test runner): seed3 old first attempt stalled 83, retry won 111; new first attempt 30 actions, 15/15 first tries; seed1/2 15/15 with one catch/retry on seed1. Added repository native sequential 15-room seed3 test without certificates, room14 <=60 and first try. Browser/actual native CI pending. No game or audio change.

- 16.12 — 0.17.370: First Planet wp-dist published 60ff1de9, CI 49662526961 all three exact-SHA Chromium probes PASS incl Tower physical final drops→FP→same seed ascent→space restoration, zero pageErrors; hold acceptance 49667776543 on 94544751 native 12/12 + Chromium PASS, 3 station actions unchanged vents/hatches and shield/gun/helm checks, 0 errors. Ring/Warp course 99060cd1 CI job 152974495788 failed before flight: START WARP never stable for 30s. Move selected destination and launch/cancel to fixed sibling command strip outside scrolling variable-height map details, preserve all map content and map-only mode. Added source RED/GREEN and actual browser bounding-box invariance on scroll, original unforced launch and 24-layer/Ring assertions retained. Exact cause of repeated layout movement not proven; new Chromium pending. AUDIO FREEZE.

- 16.12 — 0.17.369: CI 49662526961 sync SUCCESS, actual npm build:wordpress, 192/192 native, published wp-dist JS in main 60ff1de9 (0.17.368); CSS unchanged, exact published-SHA acceptance queued. 0.17.365 standalone CI 49659821007 step21 SUCCESS full Tower→FP→same-seed ascent→space return using physical final drops (full JSON artifact not yet available); old step23 posts FAIL predates fix 99060cd1. Dedicated targeted hold-posts CI runs all existing native post tests and real Chromium probe, without removing full standalone acceptance. Probe now requires free correct station before X, observes acknowledgement on real frame, records exact SHA and before/after vents/hatches/ownership, rejects unintended equipment action and keeps all shield/gun/helm shot checks. New exact-SHA post/browser reports pending. AUDIO FREEZE.

- 2026-12-15 — First Planet/SupaFlex: штатный npm run build:wordpress, wp-dist синхронизирован с исходниками, целевые native Node тесты PASS; 0.17.368. CI 49662526961; исходники 99060cd169a391db685c7e3229d6806eeb0f1fe8; отдельная Chromium-приёмка ожидается.

- 16.12 — 0.17.367: IDEA-032 hold-posts actual Chromium 164f575f job 152933220552 FAIL at shields x=1.00: X toggled adjacent vent .72 instead of taking post, then subsequent X took shields while probe expected to leave. Fix X/LB station priority over nearby vent/hatch/equipment; same-station tripped breaker still resettable; explicit pointer controls retained; forward vent gets its own free floor zone by narrowing helm left edge. RED reproduced using actual extracted runtime + real ship damage core; GREEN covers shields at 1.001/1.8, door/vents outside station, helm/gun, explicit pointer vent. Full browser rerun pending. Calico living desktop + 375x812 tap actual Chromium PASS on 164f575f: physical cargo, hydro construction/harvest/delivery, stable resources, 0 page errors; post probe remains separate. AUDIO FREEZE.

- 16.12 — 0.17.366: CI 49657765370 native 191/191 + actual build PASS; publication correctly refused when main advanced dd1b11e→a46ac3d. Publisher now fetches current main before build, labels artifact by actual checkout SHA, and retries up to 3 times on concurrent source changes, rebuilding/retesting exact latest inputs; journal-only changes can rebase; non-force push and exact published-SHA browser acceptance retained. No bypass of test gate. 0.17.363 CI 49653722034 SupaFlex real seed1 PASS 18 wins, 970 inputs, zero page errors, no peek; older Tower cycle failed, new physical probe still pending. New publisher workflow not yet executed. AUDIO FREEZE.

- 16.12 — 0.17.365: transition browser QA stages both pilots individually 0.68m above real landing contact; requires P1 finished/P2 unfinished without ready event, then P2 collision, both finished, stopped Tower RAF and one genuine planet-ready event. No manual preload/ready dispatch; strict island markers/HUD, same-seed ascent, unmounted island, existing ship/crew/mission/Warp restoration and zero page errors retained. Failure report includes actual readiness markers and Tower frame state. Prior 06bd6ba0 job 152922644198: 0 uncaught pageErrors; blocked external Crew art errors and still-active Tower physics at timeout. Loopback-only staging fixture tested; full Chromium pending. Generated build artifact 16934583107 unchanged; sync reruns after test change. AUDIO FREEZE.

- 16.12 — 0.17.364: actual First Planet build 164f575f CI 49653722215 PASS (Vite 903 ms; JS SHA256 e7d63923311a47bd0eeeec1a9424ac8281222c8c54f5af91b0cb8af1a5d0636b, CSS 75a3e0184215fb4d73e49e08417d4d632a154102cac8a403cd069cd4d597b90f; artifact 16934583107). Native 190/191: only readiness assertion rejected Vite's removal of redundant !!world.current. Downloaded generated JS confirms all three conjunction operands. Test accepts either coercion, checks all 32 combinations and rejects omission of each operand (isolated PASS). Test edits now trigger explicit sync workflow; publication and exact-SHA Chromium acceptance still pending. Earlier 0.17.358 transition artifact 16934782182: Tower/crew/seed/ship handoff correct; host remains is-preloading with Tower visible and first-planet location, 0 page errors; 90s timeout. No runtime or audio changes.

- 15.12 — 0.17.363: CI on 0.17.358 (run 49649184139): full in-game BUG-065 step success; SupaFlex seed1 Chromium PASS 18 ownWins, 824 inputs, 324942ms, no peek/page errors. Package on 0.17.361 (run 49651939434) actual npm run build:wordpress step success, generated files not yet committed. Explicit sync workflow builds, records hashes, uploads exact JS/CSS, retains all native tests and adds transition-cycle tests before lease-safe main publication; three independent full Chromium probes use published SHA. Bundle readiness test evaluates emitted conjunction for 32 combinations, independent of minifier local names; original scene/HUD gates retained. No audio/runtime changes; publication and latest-SHA three probes pending. Galia crew cache 0.17.362 preserved.

- 15.12 — 0.17.362: Gemini external review cross-check: Mini-Sim crew catalog transient read v3/write v2 mismatch fixed (same v3 key, 30 min TTL). Isolated PHP function with mocked WordPress/Galaxy RED on second read → GREEN (cache hit, one request, TTL, crew filtering, no empty-cache poisoning); package CI now runs the PHP regression. Full WordPress/CI pending. No wallet/SAGE, audio, agent FLOW or production changes. Further audit candidates: u64 precision and malformed orders, RPC HTTP 429/cooldown, late holdings consumer and stale scan isolation; existing WP tape cap 400/autoload false, cache/fallback and holdings snapshot retained. AUDIO FREEZE.

- 15.12 — 0.17.361: SupaFlex BUG-070 seed1 CI artifact 16921974824 confirms room13 g3-26036m, chips 2/2, no catches/errors, three stalled attempts; 12 actual wins. Critic now uses bounded one-to-one available-rock/plate assignment instead of double-counting the nearest rock; floor-jammed rocks and uphill supply excluded; explosives/large rooms retain old estimate. Exact served core, level generator, stepper and source critic at 250ms virtual pace: room13 3 attempts/268 moves → 1/22, rooms14/15 1/19 and 1/22 unchanged. Added fixture and cost assertions; no change to game rules, retries, pace, 15-win strict gate or audio. Actual sequential real-input browser 15 wins and full critic matrix still pending; no game bundle change/rebuild required for this critic-only patch. AUDIO FREEZE.

- 15.12 — 0.17.360: BUG-065 A3 isolated real Chromium 144.0.7559.96 RED old help order (mouse seq 1/1/1) → GREEN corrected order (keyboard seq 2/2, mouse seq 3), 6 trusted native browser events each. Tested exact input-device.js blob f7e125f4863f4b21b46fd4fafd2e641ea009158a (git hash-object match), Python Playwright harness. Added equivalent standalone JS Chromium witness to CI; full flight/hold Panda probe unchanged, pending CI. No runtime threshold/audio changes. Full repository unavailable locally due DNS; full A3 NOT closed. AUDIO FREEZE.

- 15.12 — 0.17.359: Tower cycle timeout traced to gate-only planet title/Start checks: real Tower entry initializes phase play. Persistent island planet/phase/ready markers on main (source + exact served JS patch); readiness requires live ready world, correct Akenat, visible host, hidden Tower, nonzero canvas and actual HUD, no second Start. New predicate 10/10 isolated state checks; bundle syntax PASS; browser/full native build pending (shell DNS unavailable). 0.17.358 A3 and SupaFlex seed 1 CI queued; no closure claimed. AUDIO FREEZE.

- 15.12 — 0.17.358: BUG-065 A3 browser probe no longer clicks Settings help after setting its keyboard baseline (real click selects mouse). Open help first, release pointer lock, position cursor, send real Playwright key, then compare 5/40px motion; original exact sequence/count/hint assertions retained, added explicit small-motion keyboard assertion. Actual input-device.js with deterministic clock/events reproduced CI RED (mouse seq3/3/3) → GREEN (keyboard seq4/4, mouse seq5). No input threshold/runtime or audio change; real Chromium rerun pending. Tower cycle and Ring boss acceptance still open. AUDIO FREEZE.

- 15.12 — 0.17.357: First Planet package PWA tests now use an empty temporary workspace by default, not the real Desert Island site.json/public card. All original assertions retained; explicit game workspace identity test added. Eight failing CI scenarios reproduced RED 0/8 → GREEN 8/8 against the actual shared module with an isolated FS/Buffer model; native Node/CI still pending. No production PWA/auth settings changed. Remaining missing-template/auth-env tests open. AUDIO FREEZE.

- 15.12 — 0.17.356: runtime-5 / standalone source gate: Hull Dive local breaker test now imports actual VENT_X declaration from the served source (RED ReferenceError → GREEN 11 isolated assertions against real localControl and ship-damage-core). All original breaker checks retained; added remote pointer rejection and real local vent toggle checks. Latest completed CI 0.17.355: SupaFlex seeds 2/3 15 wins, seed 1 12; TS typecheck PASS, package 181/197, runtime-8/9/10 and browser acceptance still open. Native Node/CI not rerun here; shell DNS unavailable. AUDIO FREEZE.

- 15.12 — 0.17.355: derby static obstacle collision uses first swept contact along the previous/current trajectory, regardless of obstacle list order; actual normal drives recoil and localized damage, air/height guards retained, destroyed crate stops this step before any hulk behind it. 7 isolated exact served-bundle checks RED → GREEN, syntax PASS, integration witness added. One obstacle per car per step; native build/TS/browser and multi-contact validation pending. AUDIO FREEZE.

- 15.12 — 0.17.354: addressed remaining reported First Planet TS diagnostics: correct pad label in Orbis source and served bundle, typed TextureLoader images, explicit recursive tutting return, legacy script readyState and v1 save migration typing. Four source/bundle hint checks and JS syntax PASS; full TypeScript rerun/native build/browser pending (shell DNS unavailable). No audio changes. AUDIO FREEZE.

- 15.12 — 0.17.353: derby fixed solid obstacles have distinct bounded damage curve (28 m/s ≈12.56 HP, max 20, slow contact safe), crate and car-car calibration preserved; wrecked-car neutral input includes required handbrake=false (CI TS2345). Original arena assertion retained; new direct player witness added. Exact source/runtime formula 13 checks PASS and bundle syntax PASS; native rebuild, integration test and browser pending (shell DNS unavailable). AUDIO FREEZE.

- 15.12 — 0.17.352: Calico living deck physical hatch controls via scene marker and selected Crew walk order (mouse/touch/gamepad cursor); no remote toggle, actual shared pressure warning on opening, cancellation/stale/other-hull action guards. Isolated JS RED → GREEN (12 checks), syntax PASS. Marker hit targets and browser/mobile acceptance pending; still shared three-compartment projection. AUDIO FREEZE.

- 15.12 — 0.17.351: living Calico deck now shares physical hull hatch constraints between Crew orders, construction routing, cargo flow and visible gate barriers. Mid-edge closure causes walking retreat, cannot pick up/store through closed hatch; reopen permits retry. Existing compartment projection retained. Isolated JS RED → GREEN (10 checks), syntax PASS; native Node/browser and in-scene hatch controls pending. AUDIO FREEZE.

- 15.12 — 0.17.350: Calico loose physical cargo moves cell-by-cell along actual signed shared hatch flow, reverses with pressure, stops at sealed hatches, obstacles, crew and reserved build sites; held/racked cargo stays put, heavier stacks slower, canonical stock conserved and saved. Pickup re-targets a shifted item on arrival. Existing three-compartment deck projection, not per-room CFD; no exterior breach projection or continuous sliding yet. Isolated JS RED → GREEN (9 checks), voyage syntax PASS; native Node/browser pending. AUDIO FREEZE.

- 15.12 — 0.17.349: Hull Dive external breach jet is derived from actual molar loss in the gas solver, pulls free Crew horizontally toward the damaged plate only within its room, weakened by bracing and patching, extinguished by sealing, empty atmosphere or flooding; active plate pulses ice-blue. Isolated JS RED → GREEN (12 checks), hull syntax PASS; native Node/browser pending. No vertical eject/cargo impulse yet. AUDIO FREEZE.

- 15.12 — 0.17.348: PLANET-CORE: a successfully mounted Tower descent records a real route milestone, all local players must finish, distinct seed can branch back after a local milestone, replay of the same recorded route is ignored; direct Orbis arrival records visit only. No phase mutation on preloading/failed mount. Targeted isolated JS fixture RED → GREEN (8 checks); native Node/browser, surface quest hooks and authored phase scenes pending. AUDIO FREEZE.

- 14.12 — 0.17.347: PLANET-CORE nonlinear persistent event graph for first/akenat/pearce/ioki/fable/opus/orbis/sirius; Warp phase card and actual arrival, station contract milestone; Sirius children/game governance/sky islands map cards, provisional graph 1→3→2→5 with optional later apocalypse. Isolated JS branching/reload PASS, syntax PASS; surface gameplay hooks and authored phase scenes not yet integrated, browser pending.

- 14.12 — 0.17.346: Sirius School of Magicians TALE-008 from recovered 08.06.2023 chat summaries; separate story landmark at provisional empty [-39,34], selectable Warp route, actual void-sector arrival and persistent discovery, story location/rule cards, no fake planet landing, official SAGE untouched. Exact map data test and syntax PASS; browser and school gameplay pending; original full text missing.

- 14.12 — 0.17.345: Hull Dive decompression draft from actual signed hatch gas flow, local bounded push on free crew, reduced by ladders/water, no movement through sealed doors, 16 reusable flow streaks and pressure-difference warning. 21 isolated JS ship tests PASS; async First Planet/browser pending. No loose cargo impulse or external breach suction yet.

- 14.12 — 0.17.344: shared ship gas inventories H2/He/CH4/H2O/N2/CO/O2/Ar/CO2, two vertical layers with mass-based buoyancy, temperature-dependent pressure, conservative bulk flow and diffusion through open hatches, vacuum leaks, breathing/fire consumption, powered purge, local height exposure. Legacy air/CO2 accessors and save migration. Hull kPa/composition/hatch flow arrows, Calico pressure/hazards. 20 isolated JS tests PASS (19 old+1 new), async First Planet integration/native/browser pending. Gameplay acceleration, not CFD; no external gas supply network, reactions/condensation, flood displacement or decompression force yet.

- 14.12 — 0.17.343: Deep Space pirate squad uses existing swept obstacle steering against nearby live allies and pilot, ignores defeated ships, no per-frame full rock copy unless local hulls nearby. Exact JS 600 crossing ticks and 240 pilot bypass ticks PASS; syntax PASS; native/browser pending.

- 14.12 — 0.17.342: Calico unified habitable-room guard (temperature, gas, fire, water) for refuge/stations, weighted heat-aware route, rescue counts air exposure separately from thermal risk, shows same saved local vent state as Hull Dive. Isolated exact JS test/syntax PASS; full browser/Node pending. No change to physical hatch geometry.

- 14.12 — 0.17.341: derby relative mass from actual loaded catalogue raceLength, bounded .65–1.8, inverse-mass impulse/separation and independent recoil. Equal mass retains 24-hit baseline; light vs heavy verified by exact runtime helper. Runtime bundle patched in sync, not native rebuild; full Node/TS/browser pending. Length is gameplay proxy, not published ship tonnage.

- 14.12 — 0.17.340: Ring toxic mobs use authored green SupaFlex slime GLB (byte-identical 27564 B, active cell cache, sprite fallback); squash/stretch, animated poison surface, foot-contact/jump splash and short fading trail, maximum 32 reusable meshes for both pilots, no damage changes. Isolated JS footstep test and syntax PASS; actual GLB render and visual/browser acceptance pending. AUDIO FREEZE.

- 14.12 — 0.17.339: Ring toxic mobs deposit poison after resolved movement, puddles grow on their own side of walls, warn harmlessly for .55 s, then damage and evaporate. Rendered width follows collision extent, warning opacity and damage gate in live scene. 600 ticks exact JS regression PASS, syntax PASS; browser/full Node pending.

- 14.12 — 0.17.338: Deep Space pirate hulls steer around solid asteroids using bounded look-ahead, bypass preference, speed cap and final swept contact; 600 actual JS movement ticks verify clearance and destination. Full browser/native suite pending; multi-ship avoidance not yet implemented.

- 14.12 — 0.17.337: Hull Dive physical local vent wheels (X/touch at the valve, green/open amber/closed), each room independently isolates powered air, CO₂ scrubbing and climate flow, saved per ship; breathing-only ticks report state changes. Isolated exact JS test PASS, syntax PASS; full browser/Node pending. No duct network yet.

- 14.12 — 0.17.336: Hull Dive/Calico shared CO₂ inventory (crew breathing, fire, venting, conservative hatch exchange, powered scrubber/filter); unsafe CO₂ consumes suit reserve, blocks posts/refuge, displayed in both views. Old saves migrate to .04%. Isolated JS behavioral test PASS, syntax PASS, full native/browser pending. Nominal-volume gas tracer, not complete partial-pressure/duct solver; coefficients provisional. Next derby wheel: mass/ship classes, native rebuild and browser acceptance.

- 14.12 — 0.17.334: T34 three authored Oni crystal-crab GLBs extracted from repository ZIP (CRC32 verified, 145472 bytes total, 658–686 triangles each), wired into non-astral Ring ground fauna with deterministic variation, existing movement/HP/collision state, uniform size fit inside actual hitbox and clearance for joint gait. Feet align to collision floor; only active-room clones, shared world GLTF cache, sprite fallback, cleanup. Added asset registry and tests for fit, variants, binary joints/triangle budgets. Initial isolated JS test RED→GREEN; browser and native full suite pending. No changes to sand crab resource collection or audio.

- 14.12 — 0.17.333: SupaFlex live QA seed1 failed on 4579f7e (1 win, waitForFunction 1500ms, no page errors). Real sphere-world blocks input once deadlock proof finishes; observer now treats visible proved deadlock as interruption, never a successful move. Outer loop re-reads state and uses existing restart/attempt policy, no threshold or pace relaxation. Exact helper/test isolated JS RED 5/6 → GREEN 6/6; native/browser pending. Timeout cause plausible from source, not confirmed by failure artifact. No production puzzle or TS bundle changes.

- 14.12 — 0.17.332: Calico physical deck binds existing authored T03 floor/wall/trim maps by ship kit (6 kits, 18 source PNGs). Continuous world UVs, three active textures, guarded disposal on close, procedural fallback on missing files; dark tint retained. Exact-source isolated UV test RED 0/1 → GREEN 1/1. Living deck browser probe now requires actual three bound textures on desktop/phone; browser/visual acceptance pending. No new assets or TS bundle changes.

- 14.12 — 0.17.331: Hull Dive/Calico share saved compartment temperature in BCMShipDamage. Fire heats, open hatches exchange heat, powered life support regulates toward 22°C, flood cools; extreme heat/cold injures Crew and blocks safe recovery. Hull HUD and Calico room tooltip/tint read the same state. Owner's ONI: Spaced Out extension to Barotrauma: separate gas species, pressure, ducts/valves, coolant pipes, Cave 3D → Deep Cave 2D colony remain open. Gameplay coefficients provisional, not ideal-gas physics.

- 14.12 — 0.17.330: SupaFlex seed3 at 0.17.324 actual FAIL: room14 13 wins, 2/2 chips, one empty plate and two floor-jammed rock pairs in downloaded end.png. Critic now scores visible permanent rock jams and shortage above chip gain; no solver, no increased depth/tries, no level or physics changes. Native isolated Node 22.16 helper 4/4 PASS exact blob; added source-bound score regression to existing critic suite, full Node/real-input pending. PERF-SPACE 0.17.323 actual Chromium PASS 15.276 FPS vs 6; Calico damage/outfit/net/voyage/coop/clock PASS. AUDIO FREEZE.

- 14.12 — 0.17.329: First Planet handoff cache now keys the effective mounted party (including direct players), session and hull dimensions; Tower progress and unused reserves no longer invalidate the renderer, but changed active species/identity/mode do. Normalize Crew mint/displayName/spec aliases. Isolated native Node 22.16 regression on extracted exact helper and test body 1/1 PASS; full transition Chromium and Node matrix pending. No TS bundle edits. AUDIO FREEZE.

- 14.12 — 0.17.328: SupaFlex real-input: a gravity tick could falsely acknowledge a key, and W counted without observing an actual idle step. Browser-only observer wraps actual game.hackMove transparently and counts requested direction; real keyboard only, stale snapshots and room changes do not count, key always released. Native Node 22.16 exact helper/test blobs 5/5 PASS. Prior 0.17.324 CI still queued, actual 15 wins / 8 min gate unchanged. No production JS/TS or audio changes except Mini-Sim version. AUDIO FREEZE.

- 14.12 — 0.17.327: Library-3 old job runner shutdown; split ground/ship-decals/day sky into independent exact-name jobs. Local Node 22.16 regenerated ship-decals (24384 bytes, blob 066ccc34b5eef31ff20c607fc7ac63688af39f2d exact) plus prior 24 ground + 6 sky = 31/31 for Library-3. Add all 29 omitted top-level test files to runtime matrix, coverage gate verifies every file assigned once except arena name shards; explicit First Planet npm typecheck/test/build job. CI full results pending, no weakened assertions. AUDIO FREEZE.

- 14.12 — 0.17.326: Tower→First Planet transition browser: downloaded failed report and screenshot; Akenat rendered and meshes ready, but private controls wait timed out. Probe now reads exact Tower context, checks live loader, actual island/canvas, Start→HUD and original seeds/crew; diagnostics on failure. Loader passes selected Crew identities instead of progress-only rows to island. Return contract source assertions follow actual arrivalShip guard and forwarding. Browser and full Node pending. AUDIO FREEZE.

- 14.12 — 0.17.325: BUG-065: old browser probe repeated automatic once-only Panda, and exited modes left stale hints. Add explicit Settings Show hint action (automatic gate unchanged), close only matching Hull/Warp hint on exit; update probe to use real Settings and correct current LB wording, verify no auto repeat. Browser/Node full run pending. AUDIO FREEZE.

- 14.12 — 0.17.324: SupaFlex real-input FAIL seeds 1/2/3 (12/13/13 own wins; all stuck before unchanged 15 threshold). Fix browser observer: preserve relay masks, acknowledge real keyboard by actual board tick, reject stale plan, release key on timeout. Count genuine progress toward plates and reset old visit penalties only on new best; report replan count. Native Node 22.16 helper tests 3/3; source-bound critic push test added. No gameplay/source bundle change, no certificate replay, medium profile and strict gate unchanged. Live pass pending. AUDIO FREEZE.

- 14.12 — 0.17.323: PERF-SPACE browser failed before launch (ordinary scene render anchor changed). Instrument both historic ordinary draw and current tactical/ordinary branch; tactical/custom/hidden frames excluded without changing renderer or FPS thresholds, unknown/duplicate anchors fail. Native Node 22.16 helper tests 3/3 PASS; CI runs them before real flight profile. Actual browser FPS pending. AUDIO FREEZE.

- 14.12 — 0.17.322: Calico browser FAIL (49324965379): cargo view retirement used removeFromParent unavailable in served Three.js; use actual parent.remove for carried pivot and shadow, idempotent cleanup. Native Node 22.16 isolated reproduction old throws / fixed passes (2/2); source-bound regression checks legacy adapter. Five pageerror gates and crate reuse need browser re-run. AUDIO FREEZE.

- 14.12 — 0.17.321: T03 hold plates: original 0.17.26 box downsample via shared stock-textures shrink (no forced seam, matches shipped bytes), Node 22.16 rebuild 18/18 PNG matches budget Git blob SHA, 1088776 bytes, 256x256/256x32. Isolated library gate copies helper. All five optimized kits now 60/60 PNG rebuilt without modifying images or weakening checks; other library shards pending. AUDIO FREEZE.

- 14.12 — 0.17.320: Ring/Warp browser run 49324965379: actual 42s/24 layers PASS; Ring entrance timed out before MULTI. Probe now relocates using actual engine.teleport and fresh swept collision origin (loopback+QA flag only), waits for normal maze entry, uses visible intro skip, captures final state. Native isolated Node test of exact guard/relocation 1/1, probe syntax PASS. Re-run pending; no production entry/audio changes. AUDIO FREEZE.

- 14.12 — 0.17.319: T10/T23 Sky day/night: original 0.17.25 shared stock-textures shrink with horizontal seam; Node 22.16 rebuild 12/12 PNG matches committed Git blob SHA, 209269 bytes; copy exact helper into isolated kit test. T17/T08/T10/T23 42/42 PNG, no asset or assertion weakened. AUDIO FREEZE.

- 14.12 — 0.17.318: T08 Planet Ground: восстановлен 2×2 downsample 512→256 с исходной палитрой, бесшовными краями и точным LZ77 (hash251/16-bit/48 candidates). Реальный Node 22.16.0 rebuild: 24/24 PNG шести планет совпали с Git blob SHA бюджета 0.17.27, 615094 байт. T17+T08 30/30; PNG не менялись, проверки не ослаблены. Sky day/night, прочие kits, полный Node/TS и browser pending. AUDIO FREEZE.

- 14.12 — 0.17.317: T17 Warp Atmosphere: восстановлен исходный 2×2 downsample 512→256, adaptive PNG filters и deterministic fixed-Huffman LZ77; Node 22.16.0 пересборка 6/6 PNG совпала с committed blob SHA, debris_sparks дополнительно cmp PASS. 81 009 байт, игровые PNG и строгие проверки не изменены. Остальные asset kits / полный Node/TS / браузер pending. AUDIO FREEZE.

- 14.12 — 0.17.316: отдельный standalone browser gate Ring/Warp: реальный 42-секундный цикл всех 24 слоёв (QA no-damage), две WebGL render targets и соответствие P1 верхней/P2 нижней панели на 1280×720 и 960×540; JSON и кадры в Actions. Node 22 `--check` нового probe PASS (точный blob); фактический браузер и полный Node/TS/asset rebuild ещё не подтверждены (checkout в контейнере недоступен, предыдущий CI queued). AUDIO FREEZE.

- 14.12 — Runtime-3 Warp: replace obsolete 12x/random layers/RAF/roll expectations with 42s 4–24x course, actual 24-layer 64-seed collision-safe lane witness, single RAF, active clock roll and FPS-independent steering. JS fixture RED 0/5 → GREEN 5/5; native/browser pending. 0.17.315.

- 14.12 — Runtime-3/7: Ring comic page P1 upper/P2 lower including fallback divider; return objective and crystal route actual logic; hull camouflage dirty replacement tested for per-hull color uploads/restoration. JS fixture RED 0/4 → GREEN 4/4; native/browser pending. 0.17.314.

- 14.12 — Asset library-1: repeated runner shutdown at 27s (not an assertion failure); split six planet rebuilds by planet and five independent CI groups; preserve every file/byte/budget assertion, add exact-once matrix coverage and generator timing diagnostics. JS matrix check 30/30; actual byte rebuild CI pending. 0.17.313.

- 14.12 — Runtime-7 Orbis/SupaFlex: strict D-pad spell edges, flight B/H hack gate, RB/Space/touch disk gate, touch hints tied to actual controls; actual edge tests suppress held buttons across contexts. JS fixture RED 0/4 → GREEN 5/5 targeted (full TS simulation/native CI pending). 0.17.312.

- 14.12 — Runtime-1/7 turret: current synchronous exterior gun contract, aimed gunner vs straight pilot, legacy event compatibility, power/cooldown guards and ammo only on accepted exterior shot. JS fixture RED 0/2 → GREEN 3/3; native CI pending. 0.17.311.

- 14.12 — Runtime-2: deterministic stream resume, physical Tower exit/retry, race course and Orbis return hull validation; actual seed/exit/snapshot checks. JS fixture RED 0/4 → GREEN 7/7 (targeted; native CI pending). 0.17.310.

- 14.12 — Runtime-1 Crew ledge: physical pull-up test checks scaled grip, .72s mantle, bounded motion, foot clearance, lost support and solid obstruction; preserves hold/drop and pose checks. JS fixture RED 0/1 → GREEN 1/1; native/browser pending. 0.17.309.

- 14.12 — Ring regression: strict current beam dispatch, hanging input guards, physical checkpoint respawn, recoil and boss camera projection; real dispatch/respawn and viewport geometry tests. JS fixture RED 8/13 → GREEN 14/14; native/browser pending. 0.17.308.

- 14.12 — Runtime-3 Calico: queued-close fixture now exercises real living view, CSS cleanup, focus restoration and pause ownership; stale close must do nothing. JS fixture RED 0/1 → GREEN 1/1; native/browser pending. 0.17.307.

- 14.12 — Runtime-6: Warp paints leading and trailing hazard contact at the ship rim, pickups retain center-only crossing; physical collision and rendering tested together with actual code, resolved layers cannot hit twice. JS fixture RED 1/2 → GREEN 2/2; native CI/browser pending. 0.17.306.

- 14.12 — Runtime-4: ship selection test executes real resolver (Calico default, explicit and saved variant, fleet precedence); hull disposal fixture loads actual bitmap ownership helpers and checks owned bitmap closes once. JS fixture RED 0/2 → GREEN 2/2; native CI pending. 0.17.305.

- 14.12 — Runtime-5: Tower tests exercise actual Crew Core air-jump + Tower jet charges, rejected jump/fall budget and 6s hint timer; obsolete signatures replaced with current strict contracts. JS fixture RED 1/4 → GREEN 6/6; native CI pending. 0.17.304.

- 14.12 — First Planet/SupaFlex: штатный build:wordpress, wp-dist синхронизирован с исходниками, целевые native Node тесты без падений; 0.17.303.

- 14.12 — Orbis: отменённый вылет грузчика освобождает резерв в тот же тик, физический возврат начинается на следующем; сохранён cargo уже на борту. Crew walk: штатный TS loader для реального rig. 0.17.302, native gate + wp-dist.

- 14.12 — Tower: учёт и GPU-evict всех текстур GLB-лифтов, запрет позднего attach к прошлому seed. 0.3.4. Старый probe 1 geometry/0 texture → 1/0 → 1/1 на seed 12346; CPU kit 344124 B. Повторный браузерный gate без изменения ассертов.

- 14.12 — regression: прежние 146 файла распределены на 7 runtime-групп и изолированные Arena rebuild-группы, все проверки сохранены. 0.17.301; CI запущен.

- 14.12 — Deep Space: пират сначала целится 0.6 с, затем летит видимый снаряд; уклонение и укрытие за астероидом работают, урон только при swept контакте. 0.17.300.

- 14.12 — Ring: аметистовый страж предупреждает и выпускает две низкие кристаллические волны, затем восстанавливается; стены гасят волны, можно перепрыгнуть. 0.17.299.

- 14.12 — Calico: стеллаж принимает один физический ящик с соседней клетки, выдаёт его обратно, сохраняется вместе с предметами. 0.17.298, целевые JS 16/16.

- 14.12 — First Planet/SupaFlex: штатный build:wordpress, wp-dist синхронизирован с исходниками, целевые native Node тесты без падений; 0.17.297.

- 14.12 — SupaFlex: сохранены исходные seeded комнаты 13/14, новые реле перенесены в 23/24; восстановление native critic/deadlock, сборка wp-dist с расширенным gate. 0.17.296.

- 14.12 — Deep Space: восстановлена загрузка реального исходника в тесте ONI atlas ownership; ассерты сохранены. 0.17.295.

- 14.12 — Tower: восстановлен контракт базовой численности 38 для First Planet, число реально используется в профиле; другие виды сохранены. 0.3.3.

- 14.12 — Deep Space: у обломков настоящие капсулы ремонтного груза с безопасной точкой подхода, сбор на малой скорости за 1.5 с, метка в тактическом виде, полученный груз не возрождается при возврате в сектор в той же сессии. 0.17.294.

- 14.12 — Tower: пять планетарных видов летающей фауны, разные силуэты, частоты/амплитуды полёта, частота заходов и сила сбивания; сохранён исходный Twinsun. Tower 0.3.4.

- 14.12 — Calico: рабочий конденсатор воды, Crew подходит, обслуживает 18 секунд, забирает физический ящик воды на склад; без автоматической генерации. 0.17.293, JS 15/15.

- 14.12 — First Planet/SupaFlex: штатный build:wordpress, wp-dist синхронизирован с исходниками, целевые native Node тесты без падений; 0.17.292.

- 14.12 — SupaFlex: новые реле приведены к штатному размеру 21×11, восстановлен стабильный порядок исходных реле и слотов 16/17; ассерты SupaFlex не изменены. Ring: проверка лазера указывает на фактический hit.mob. 0.17.291.

- 14.12 — Ring: физическое отбрасывание от серии ударов и удара сверху, тяжёлые враги сопротивляются, финишер даёт длинное оглушение; стены останавливают тело, лазер не отбрасывает. 0.17.290, JS RED → GREEN.

- 14.12 — SupaFlex: две новые обязательные двухсторонние головоломки, независимые линии реле и три гравитационных реле; четыре ориентации каждой выиграны в изолированном движке без мобов. 0.17.289, wp-dist требует новой сборки.

- 14.12 — Calico: функциональный верстак, Crew приносит руду, 8 секунд перерабатывает 1 руду в 2 лома, несёт результат на склад; видимый прогресс и ожидание руды. 0.17.288, целевые JS тесты 14/14; браузер открыт.

- 14.12 — Calico: после отмены уборки Crew доставляет уже выращенный ящик еды до новой посадки, включая восстановление сохранения; 0.17.287, JS RED → GREEN.

- 14.12 — Deep Space: лазер попадает в ближайшую поверхность камня, не в ближайший центр; время полёта до поверхности. 0.17.286, JS RED → GREEN.

- 14.12 — Orbis: стартовые припасы освобождённого поселения занимают склад до вывоза, производство не переполняет депо; 0.17.285, целевой JS RED → GREEN, wp-dist не пересобран.

- 14.12 — Twinsun / First Planet: при изменении Crew или варианта корпуса подготовленная сцена того же seed пересоздаётся, повторный ready той же команды не дублирует сцену. 0.17.284, JS RED → GREEN.

- 14.12 — Warp: столкновения у шва кольца и при отсутствующем угле камня; нормализация угла за постоянное время, 0.17.283, JS RED → GREEN.

- 14.12 — SupaFlex: слабые диагонали стика и противоположные D-pad не двигают шар и не запускают лишний ход мобов; 0.17.282, целевой JS RED → GREEN, wp-dist не пересобран.

- 14.12 — Net: повреждённая поза участника не прерывает обработку комнаты; 0.17.281, JS RED → GREEN.

- 14.12 — Space: астероид прикрывает пирата от лазера; 0.17.280, JS RED → GREEN.

- 14.12 — Fleet: появление корабля вне зоны игрока; 0.17.279, JS RED → GREEN.

- 14.12 — B-boy: первый фриз начисляет полную стоимость удержания, повторный половину, независимо от FPS; 0.17.278, исходники JS RED → GREEN, wp-dist не пересобран.

- 14.12 — SupaFlex: отпускание направления начинает полный интервал ожидания; 0.17.277, исходники JS RED → GREEN, wp-dist не пересобран (нет доступа к git/npm из shell).

- 14.12 — Calico: стройка сообщает причину ожидания лома; 0.17.276, JS RED → GREEN; Node/браузер открыты.

- 14.12 — First Planet: отказ входа в Tower восстанавливает живую планету и currentLocation; 0.17.275, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Crew combat: луч проверяет крайнюю точку дальности, стена на границе блокирует попадание; 0.17.274, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Orbis / Ship Core: радиальная ориентация при входе больше не блокирует тягу; 0.17.273, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Warp: первое пересечение поверхности вместо ближайшей точки к центру, корректная нормаль лобового удара; 0.17.272, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Asteroid Maze: стена перекрывает попадание по завалу за ней; 0.17.271, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Room 0: дистанция начала объезда зависит от скорости; 0.17.270, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Calico: при блокировке занятого ребра Crew возвращается пешком, новый приказ не телепортирует; 0.17.269, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Hull Dive: один Crew не ремонтирует две детали за кадр; два Crew работают независимо. 0.17.268, JS RED → GREEN; Node/браузер открыты.

- 14.12 — Ring: удар сверху не проходит через стены; 0.17.267, целевой JS RED → GREEN; Node/браузер открыты.

- 14.12 — release: Tower 0.3.0 → 0.3.1 (лёд, лифты, лесенки), Mini-Sim 0.17.264 → 0.17.265 (Calico BUILD-01–04, Ring muzzle; Ring uses shared Mini-Sim release). Это версия исходников, не подтверждение деплоя.

- Asset gate: 6 ring-comic текстур явно зарегистрированы (RED 6 → GREEN 0 на целевом fixture); полный regression ожидает проверки CI.

- `main`: Mini-Sim 0.17.431 (First Planet/SupaFlex), Tower 0.3.4. Сайт: последняя выкладка — по журналу `PROJECT_STATE.md`.
- Автопилот: связной Claude каждые 15 минут (двигает Dr GPT, пишет журнал, пушит). Dr Sol (Codex) — смены 06:02 и 18:02, около 2,5 ч.
- Приоритет владельца: локальная игра вдвоём, включая стратегию Calico. На палубе Calico можно выбрать двух игроков, каждый ведёт своего члена экипажа. P1 отдаёт приказы мышью, P2 своим курсором на геймпаде. NET-2 остаётся отдельной проверкой.

## Замечания владельца 13.12.2026 (снимок ~0.17.238) — открыто

Полный текст: `JOURNAL_BUGS.md`, раздел «Приёмка владельца 13.12.2026».

- [ ] Tower: вид сверху у платформ и материалы по месту; вернуть лёд и лаву; убрать корабельный пол и башню там, где маршрут с горы. Летающая платформа — вернуть прежнюю форму (наблюдение 11.12).
- [ ] Warp: направление axial roll отделено от Class II/profile flow, качка на active clock; реальный showTube → tick → геометрия RED/GREEN (оба направления, 0 обратных кадров за 1 с). Живую визуальную читаемость ещё проверить. warp-visual-tiers: 13/13 в JS fixture runner, Node/CI — проверка связным.
- [x] Orbis: ориентация/тяга/исходный arrival hull/вылет, SupaFlex cancel и телефон ≥44 px приняты связным: orbis-takeoff 10/10, build:wordpress exit 0, msedge 14/14 (375×812 tap, Start→A, Calico GLB 200, без page errors).
- [ ] Twinsun: устранён дубль при выходе из пересаженного B (старый A освобождён, B становится player hull, RED 2 → GREEN 1); проверить живой перелёт/посадку. При пересадке в космосе сохраняется точный вариант, проверен обработчик. Полный полёт и пересадка в браузере ещё открыты.
- [ ] Поверхности планет: общий меш и ходьба с коленями и локтями; полный цикл краба на Twinsun.
- [ ] Voyager и трюм: живой экипаж в сцене вместо портретов; выход в космос, разбор обломков, строительство, пожары и урон.
- [ ] Танцевальный зал: ввод, реакция поз, попадание в музыку.
- [ ] Ring: комикс на внешнее кольцо, игровая сцена отдельно; застревание у первой бочки.

## Открытые баги (JOURNAL_BUGS, статус OPEN)

- BUG-021 — отчёт владельца по живому сайту 19.11.2026 (Mini-Sim 0.15.28+)
- BUG-033 — Кнопка выключения музыки в гонке не работает
- BUG-038 — Gamepad A несколько раз на разных уровнях включает второй саундтрек First Planet
- BUG-063 — ONI CSS показывает задник Fable; Fable выглядит как Twinsun и ONI CSS
- BUG-065 — Подсказки управления не по устройству: на геймпаде показывают клавиатуру
- BUG-066 — Корабль рисуется два-три раза внутри себя, игра тормозит
- BUG-067 — Зал B-boy: нет геймпада и телефона, переход обрывает связку, второй игрок без подсказки
- BUG-069 — Орбис: меню капитана не управляется геймпадом
- BUG-070 — Supaflex: дёрганое движение, «крестик» слишком быстрый, второй уровень непроходим
- BUG-071 — Трюм: панель занимает много пустого места, починка не даёт видимой реакции
- BUG-075 — Завал в лабиринте: в 3D проход закрыт, в 2D-разрезе Ring открыт
- BUG-076 — Deep Space: на геймпаде не стрелять лазером по камням и пиратам
- BUG-083 — Hull Dive перехватывает геймпад пилота при входе в трюм — соло-пилот исправлен на 9e011a41, Edge проверил тягу, выход со штурвала, ходьбу и закрытие трюма, выбор устройств в меню впереди

## Направление (владелец 13.12.2026)

- Свести полётные механики в Ship Core, управление экипажем — в Crew Core. Выбранные члены экипажа летят; остальные тоже где-то размещены и могут лететь. Может быть целый флот, перемещение флотами — это стратегия.
- Вид сверху для управления снаружи (не как Dungeon Keeper) с возможностью вселиться в члена экипажа — эта часть уже проработана, на неё опираемся.

## Журналы — задача на оптимизацию

Сейчас 2,5 МБ текста: `DECISIONS.md` 535 КБ, `JOURNAL_IDEAS.md` 441 КБ, `JOURNAL_BUGS.md` 265 КБ, `PROJECT_STATE.md` 262 КБ. Следующий шаг любого агента, у которого есть время:
- [ ] сделать `scripts/journal-now.mjs`, который собирает списки этого файла (открытые баги, приёмка, WORK LOCK) автоматически, и CI-проверку, что NOW.md не старше последнего изменения журналов;
- [ ] закрытые записи (FIXED/USER-CONFIRMED старше 7 дней) перенести в `archive/` по месяцам, в журнале оставить строку-ссылку;
- [ ] `JOURNAL_IDEAS.md`: отметить устаревшие и уже сделанные идеи, живые — короткий список сюда.

## Архив и подробности

[JOURNAL_BUGS.md](JOURNAL_BUGS.md) · [JOURNAL_IDEAS.md](JOURNAL_IDEAS.md) · [JOURNAL_KIT.md](JOURNAL_KIT.md) · [PROJECT_STATE.md](PROJECT_STATE.md) · [DECISIONS.md](DECISIONS.md) · [OWNER_ACCEPTANCE_2026-12-11.md](OWNER_ACCEPTANCE_2026-12-11.md) · [AUTOPILOT_LOG.md](AUTOPILOT_LOG.md)

## Ассеты из art, ещё НЕ подключённые к игре (сверка Claude 14.12)
- `art/T34-oni-crystal-crabs.zip` — три GLB подключены в Ring (0.17.334), браузерная приёмка и размещение в других подходящих сценах открыты.
- `art/mesh2motion/` — 14 клипов не в игре: walk, jog, idle-a, kneel, sitting-idle, head-nod, cheer-two-arms, victory-fist-pump, moonwalk, dance-* (5). В игре только 7 (bow, clapping, greeting, rest-pose, salute, skeleton, victory) в `assets/breakdance/mesh2motion/`. Walk/jog/idle/sitting — для живой палубы (экипаж ходит, сидит на постах).
- `art/space/kalpavriksha.jpg`, `art/creatures/*` (Don Zion и Шаман, свинья-воин, DJ-раса) — референсы владельца, только на диске владельца (тяжёлые); описание словами — по запросу.
- Тайлы и текстуры Tower (`paltform*.jpg`, `lava*.jpg`, `ice.jpg`) грузятся из медиатеки сайта по regex-пулам `bcm-tower.php`, в репозитории их нет намеренно.
- Ещё не скачано из Арены: T35 (материалы льда/лавы), T36 (предметы палубы).

## Не подключено (refs-daily 17.12)

- `mini-sim/assets/mesh/warp_tube_rocks/*.glb` (T37, 8 камней) — препятствия в трубе Warp, IDEA-012; в коде не используются.
- `art/arena-asset-source-recipes-2026-12-17.zip` — генераторы orbis-props, oni-crystal-crabs, tower-platform-materials, tower-textures отсутствуют в `tools/`; распаковать и сверить.
