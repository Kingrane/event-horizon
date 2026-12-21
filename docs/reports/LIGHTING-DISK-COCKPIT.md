# Отражения на обшивке, HDR-экспозиция, диск, кокпит Kepler и микро-оптика

## Ветка и коммиты

- Ветка: `codex/lighting-and-disk` (ответвлена от `1a7f2fb` / `origin/orpheus-timesweep`).
- Коммиты реализации:
  - `4188c5f` — «Enhance hull wrap reflections, HDR adaptation/scattering, and heterogeneous wider disk with outer dust»
  - `8b20b32` — «Soften front outer disk opacity, calm orange toward copper, and make plasma streams silkier»
  - `64c99b2` — «Add Blender first-person Kepler cockpit, GPU cosmic dust streaks, and subtle optical glint/edge chroma»
- Последний коммит ветки — коммит этого отчёта. Ветка отправлена в `origin/codex/lighting-and-disk`, без слияния.

## Что сделано

Объём изменений (`1a7f2fb..64c99b2`): 12 файлов, `+843 / -109`.

1. **Отражённый свет на обшивке Kepler и HDR-экспозиция / рассеяние (`4188c5f`)**
   - `src/engine.ts`: добавлены zero-fetch uniform-отражения полусферы (`hullDiskDir/Col`, `hullPlanetDir/Col`) и мягкий ceramic/clearcoat Fresnel по краю. Сэмпл `probe` (`hullSky`) ограничен сверху (`vec3(2.8)`), чтобы не пересвечивать обшивку.
   - `src/renderer.ts`: считает view-space направление и цвет отражённого света от плоскости диска (с учётом `uFed` при `Y`, затенения `light` и затемнения `dark` за горизонтом) и от ближайшей освещённой планеты (переиспользует `PlanetLight`), аккуратно снижая плоский студийный `ambient` (`×0.54`) и `sun` (`×0.78`). Расширен диапазон HDR-автоэкспозиции (`log(.024)`, target `0.48..1.34`, скорость `2.25/s` вниз / `1.05/s` вверх). `uHalation` оставлен активным на выходе из темноты (`1.04..1.85 Rₛ`).
   - `src/post.glsl`: переиспользованы существующие уровни `b3/b4/b5` для мягкого тёплого объёмного рассеяния при выходе из темноты (`emergeBoost`), без заливки чёрного горизонта; смягчён `acesRolloff` (`3.2..10.5`).
   - `src/space.glsl`: расширен внешний край диска для обоих видов `V` (`5.45..8.95 Rₛ`, хвост до `16.5 Rₛ`), добавлена крупномасштабная спиральная неоднородность `macroWave` (zero-fetch) и редкая внешняя пыль `outerDust` (`6.4..12.8 Rₛ`, 1 выборка `noise3` только при `r > 6.4`).

2. **Прозрачность, цвет и шелковистость плазмы (`8b20b32`)**
   - `src/space.glsl`: снижена оптическая плотность передних внешних слоёв диска примерно на 12–14% (`outerOpen`, `plasmaLegacy`, `outerDust`), чтобы лучше читалась нижняя светящаяся дуга.
   - Оранжевые акценты немного успокоены к тёплой меди (`uSat * .92` в Виде 1 и `uSat * .95` в Виде 2).
   - Снижены азимутальные частоты турбулентности (`wisps`, `ripples`, `knots`, `filigree`, `n2/n3` в `plasma`) при сохранении высокой радиальной детализации — потоки стали связнее и шелковистее без размытия мелких волокон.

3. **Кокпит от первого лица, космическая пыль и микро-оптика (`64c99b2`)**
   - `art/cockpit.py` → `art/KeplerCockpit.blend` и `public/kepler-cockpit.glb` (215 560 байт): отдельная кабина в Blender с материалами Kepler (`Zirconia`, `Tile`, `Vermilion`, матовый антибликовый `Carbon`, `Basalt`, `Titanium`, `Thermal`), панорамными стойками по углам кадра, видимым керамическим носом, тремя MFD-рамками с едва заметными диодами, поручнями, РУД и ручкой. Внешние `art/Kepler.blend`, `art/ship.py`, `public/kepler.glb` и `public/kepler-far.glb` не изменялись.
   - `src/engine.ts`: добавлен `makeCockpit(patina, hullLight)`, объединяющий жёсткие части по материалам и подключающий те же `patina` + `hullLight` отражения.
   - `src/flight.ts`, `src/main.ts`, `src/renderer.ts`: добавлен 6-й режим камеры `Cockpit` / «Кокпит» (клавиша `C`), привязанный к `rig.follow` корпуса, чтобы **ПКМ + мышь** поворачивали голову *внутри* закреплённого фонаря (`±1.12` рад по курсу, `±0.68` рад по тангажу). Внешний меш `ship` скрывается в кокпите; добавлена лёгкая инерция перегрузки (с учётом `Reduced motion`); `aim`/`target`/`lock`/`bearing` отображаются и в кокпите; колесо мыши в кокпите не мутирует `rig.zoom` и управляет тягой.
   - `src/dust.ts`: один draw call `THREE.Points` (140 мягких круглых пылинок с радиальным `exp`-градиентом в зацикленном кубе 36×36×36 полностью в vertex shader, без CPU-цикла). Прозрачность до `0.14`, тонируются под текущий мир, гаснут за горизонтом и на грунте, уважают `Reduced motion`. Заменены линии `LineSegments`, которые мешались вживую.
   - `src/post.glsl`: еле заметный плотный ореол у ярких пиков из `b1` (0 новых проходов; широкий луч `wideX` и плавающий отражённый `ghost` убраны после живой проверки) + очень мягкая микро-хроматика на самых краях кадра (`smoothstep(.15,.42,r2)`, центр ~74% без сдвига).
   - `tools/portable.mjs`: добавлено встраивание `kepler-cockpit.glb` в автономный `dist/Event Horizon.html`.
   - `tests/smoke.mjs`: цикл переключения камер обновлён с `5` на `6`.

## Затронутые файлы

| Файл | Назначение |
| --- | --- |
| `art/cockpit.py`, `art/KeplerCockpit.blend`, `public/kepler-cockpit.glb` | Генератор, исходник Blender и GLB кокпита |
| `src/dust.ts` | GPU-частицы космической пыли по вектору скорости |
| `src/engine.ts` | Wrap-отражения на корпусе и загрузчик `makeCockpit` |
| `src/flight.ts` | 6-й режим в `modes` (`Cockpit`) |
| `src/main.ts` | Название «Кокпит», прицел/маркеры в кокпите, защита `rig.zoom` на колесе |
| `src/post.glsl` | Объёмное рассеяние, `acesRolloff`, оптический блик, краевая микро-хроматика |
| `src/renderer.ts` | Расчёт `hullDisk`/`hullPlanet`, HDR-адаптация, кокпит + инерция, `CosmicDust`, `uChroma` |
| `src/space.glsl` | Ширина диска, `macroWave`, `outerDust`, прозрачность передних слоёв, медь, шелковистость |
| `tests/smoke.mjs` | Проверка 6 режимов камеры вместо 5 |
| `tools/portable.mjs` | Встраивание `kepler-cockpit.glb` в `dist/Event Horizon.html` |

Не изменялись: `AGENTS.md`, `ROADMAP.md`, `PROGRESS.md`, `PERFORMANCE.md`, `README.md`, `package.json`, `package-lock.json`, `art/Kepler.blend`, `art/ship.py`, `public/kepler.glb`, `public/kepler-far.glb`, звук и физика полёта.

## Как посмотреть в игре

1. Запустить `npm run dev` (или открыть `dist/Event Horizon.html`).
2. `V` переключает два вида плазмы чёрной дыры; в Виде 1 и 2 видны отражения на обшивке, более широкий неоднородный диск и пыль у края.
3. Нажать `C` до режима **«Кокпит»** (6-й режим). **ПКМ + мышь** поворачивают голову внутри фонаря.
4. Удерживать **`Shift + W`** — видны штрихи космической пыли, инерция кокпита, мягкий оптический блик и лёгкая микро-хроматика на краях.

## Проверка

- `npm test`: **36/36 pass** (все существующие проверки симуляции, оптики, сфер, Тессеракта, Континуума, Квазара, Сверхновой и поверхностей).
- `npm run build` (`tsc --noEmit && vite build && node tools/portable.mjs`): успешно, автономный `dist/Event Horizon.html` включает все 3 GLB.
- Реальный запуск в Chrome (**Intel Arc 140T GPU, Direct3D11, 1920×1080 Ultra, `scale = 1`**, ошибок JS/WebGL: **0**):

| Сцена | Медиана | P95 | Средний FPS |
| --- | --- | --- | --- |
| База (`1a7f2fb`, Chase 9.5 Rₛ) | 16.6 ms | 16.8 ms | 64.5 FPS |
| Диск/свет (`8b20b32`, Chase 9.5 Rₛ) | 16.7 ms | 25.1 ms | 55.3 FPS |
| Финал (`64c99b2`, Chase 9.5 Rₛ + блик/хроматика) | **16.7 ms** | **16.8 ms** | **60.9 FPS** |
| Финал (`64c99b2`, Cockpit 9.5 Rₛ) | **16.7 ms** | **16.8 ms** | **64.1 FPS** |
| Финал (`64c99b2`, Cockpit Boost + пыль + оптика) | **16.6 ms** | **16.8 ms** | **70.5 FPS** |

- Визуально проверены 1080p-кадры: Chase Hero (Вид 1 и 2), близкий пролёт сверху/снизу диска, орбита Лиры, кокпит Hero/Boost/Close/Free-look/Tesseract, а также выход из темноты.

## Что не проверялось / заметки для интеграции

- `tests/smoke.mjs` обновлён под 6 камер, но полный прогон `smoke.mjs`, `offline.mjs` и `bench.mjs` на финальном коммите не запускался — рекомендуется выполнить перед слиянием в `origin/orpheus-timesweep`.
- При слиянии обратить внимание на `src/space.glsl`, `src/post.glsl`, `src/renderer.ts`, `src/engine.ts` и `tools/portable.mjs` (в `tools/portable.mjs` должен остаться `kepler-cockpit.glb`, иначе автономный HTML не загрузит кокпит).
- Космическая пыль в `src/dust.ts` использует camera-local wrapping и видна во всех мирах; если потребуется, можно настроить её плотность/яркость отдельно для миров 4–7.
- В кокпите `README.md` и строка помощи в `index.html` не редактировались — при интеграции можно при желании дописать пару слов о 6-м режиме и повороте головы ПКМ.
