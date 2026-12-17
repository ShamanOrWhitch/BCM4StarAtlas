# Ganesha — генератор расы слоноголовых жителей

Без Blender, npm и скачивания зависимостей. Node.js, исходная авторская геометрия, цвет вершин, glTF 2.0.

Из корня репозитория:

```sh
node tools/twinsun-elephant-resident/generate.mjs
node tools/twinsun-elephant-resident/generate.mjs --population
node tools/twinsun-elephant-resident/generate.mjs --seed 42 --fable
node tools/twinsun-elephant-resident/generate.mjs --profile path/to/profile.json
node --test scripts/twinsun-elephant-resident.test.mjs scripts/ganesha-population.test.mjs
```

Без параметров воспроизводится первоначальная модель. population строит авторские четыре профиля из profiles.mjs; seed создаёт воспроизводимый новый профиль, с --fable выбирается северная палитра. JSON должен соответствовать полям validateProfile: высота в метрах, относительные ширина, глубина, длина ног, размер головы, ушей и хобота, изгиб хобота, тип одежды (single/cross), четыре RGB-палитры. Изменение пропорций меняет вершины и суставные пивоты, а не только общий масштаб. GLB, PNG и запись manifest сохраняются в mini-sim/assets/mesh/twinsun_characters_test/.

## Текущие жители

| Планета | NPC | Профиль | Рост |
|---|---|---|---|
| Twinsun (`first`) | Сера Венн | sunkeeper | 2.09 м |
| Twinsun | Ламп | market | 1.68 м |
| Fable | Вела Ноктис | aurora | 2.22 м |
| Fable | Мирра Ольх | spore | 1.94 м |

Существующие квесты, места и сохранения не меняются. В игре используются именованные head, ear_L, ear_R, trunk для лёгкой анимации ожидания/разговора. При недоступности GLB остаётся прежняя модель. Лимит загрузчика 3000 треугольников на жителя.

Профили и общий экспортёр можно использовать как основу новых рас. Для существенно другой анатомии потребуются собственные примитивы, топология и контракт суставов. Пока это не скелетная анимация/скиннинг, нет UV. Новые seed-модели не появляются в мире автоматически: после генерации назначается их игровая роль.
