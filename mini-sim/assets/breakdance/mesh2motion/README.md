# Mesh2Motion — скелет и клипы (CC0)

- **Источник:** github.com/Mesh2Motion/mesh2motion-app, `static/assets/human/`, коммит `342da14956893dab0d2a4687588c2ce09f423e01` (09.12.2026).
- **Лицензия:** CC0 1.0 — модели, риги и анимации (`LICENSE-CC0.MD` из того же репозитория). Персонажи-варианты Mesh2Motion бывают под CC-BY и CC-SA; их здесь нет.
- **Зачем:** IDEA-080 — поклон перед баттлом и в финале, общий скелет Crew (IDEA-065), суставы по ориентирам (IDEA-079). Разрешение владельца 09.12: «да, mesh to motion пригодится».
- **Сжатие:** файлы сжаты `EXT_meshopt_compression`. Загрузчику нужен `MeshoptDecoder` из `three/examples/jsm/libs/meshopt_decoder.module.js`. В Mini-Sim на three r128 эти GLB напрямую не грузятся — сначала их переводят в клип `*.clip.json`.
- **Скелет:** 67 узлов, по образцу UE: `pelvis`, `spine_01..03`, `neck_01`, `head`, `clavicle`, `upperarm`, `lowerarm`, `hand` (с пальцами), `thigh`, `calf`, `foot`, `ball`.

| Файл | Байт | Длина | Что проверено (кривые костей, Node + MeshoptDecoder) |
|---|---|---|---|
| `bow.glb` | 60 292 | 3,67 с | Поклон, а не стрельба (в библиотеке ошибочно помечен «combat · ranged»): `spine_01` наклон 55° к 1,7 с, руки симметрично ~53°, таз на месте. |
| `greeting.glb` | 74 420 | 4,92 с | Приветствие правой рукой: `upperarm_r` 100°. |
| `salute.glb` | 69 384 | 4,37 с | Отдание чести: `upperarm_r` 128°, `lowerarm_r` 102°. |
| `victory.glb` | 62 560 | 1,83 с | Победа: правая рука вверх 173°, таз смещается на 0,52. |
| `clapping.glb` | 61 608 | — | Аплодисменты — для зрителей и финала. |
| `rest-pose.glb` | 56 308 | — | Поза покоя скелета, база для перевода в клип. |
| `skeleton.glb` | 18 688 | — | Скелет без сетки. |

В `art/mesh2motion/animations/` на машине владельца лежат ещё 14 клипов, в репозиторий не добавлены: `dance-*`, `moonwalk`, `walk`, `jog`, `kneel`, `sitting-idle`, `idle-a`, `head-nod`, `cheer-two-arms`, `victory-fist-pump`.
