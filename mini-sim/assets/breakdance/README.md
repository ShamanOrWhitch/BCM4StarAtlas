# Breakdance — комплектация B-boy игры (IDEA-022)

- `moves/` — дорожки движений из видео владельца через DeepMotion Animate 3D (Freemium, некоммерческое использование).
  - `99.glb` — манекен DeepMotion «Adult Male» со скелетом (52 кости, `*_JNT`) и клипом `99_720p` (10,07 с, 30 к/с). Текстура ужата до 1024 px.
  - `99.bvh` — тот же клип без меша, для переноса на наших персонажей.
  - Источник: `G:\StarAtlas Movie\break dance\99 720p.mp4` (зелёный фон). Заход → 99 на одной руке → выход в стойку.
- `backgrounds/` — фоны залов (тренировочные залы больших кораблей и планет). Пока пусто: ждём картинки владельца. Правило: ≤1024 px, JPG/WebP.

Проверка дорожки рядом с видео: `BCM_QA_BROWSER_CHANNEL=msedge node tools/breakdance-lab/shoot.mjs 99 "<путь к видео>"` → `.qa-artifacts/breakdance-lab/`.
