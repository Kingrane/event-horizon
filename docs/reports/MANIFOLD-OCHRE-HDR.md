# Отчёт: Аполлоний (world 8), порталы в Тессеракте, Охра и HDR-адаптация

- **Ветка:** `codex/bh-nereid-realism` (база `9fcc4bf`; новые изменения пока **не закоммичены**).
- **Проверки:** `npm test` — **50/50 pass**; `npm run build` — чисто; Chrome `1920×1080 Ultra (scale = 1.0)` — `ERRORS: []`.

## 1. Архитектура порталов

- **Континуум (`world 1`):** убраны все порталы других измерений (`whiteGate`, `fractalGate`, `quasarGate`, `supernovaGate`, `manifoldGate`, выход к Весперу). Оставлена **только чёрная дыра возврата назад в Тессеракт (`tessGate`)** и сюжетная запись Orpheus (`memory`).
- **Тессеракт (`world 7`):** теперь **все 8 порталов** в синхронно вырезанных бухтах (`src/tesseract4d.ts` + `src/tesseract4d.glsl`):
  1. `continuumGate` → Континуум (`world 1`)
  2. `tessVesper` → Веспер (`world 2`)
  3. `tessWhite` → Выворот (`world 3`)
  4. `tessFractal` → Фрактал (`world 4`)
  5. `tessQuasar` → Квазар (`world 5`)
  6. `tessSupernova` → Сверхновая (`world 6`)
  7. `tessManifold` → Аполлоний · Калейдоскоп (`world 8`, нижняя бухта)
  8. `tessReturn` → **чёрная дыра возврата обратно в первую систему** (`world 0`, позади спавна)

## 2. Новое физическое 3D-измерение: `Аполлоний · Калейдоскоп` (`world 8`)

- **Источник:** адаптирован `shadertoy_code/fractal_какойто.md` (`apollonian(p)` + извилистый каньон `cos(z * 0.07) * 16`).
- **Файлы:** `src/manifold.ts`, `src/manifold.glsl`, интеграция в `src/system.ts`, `src/flight.ts`, `src/objects.ts`, `src/continuum.ts`, `src/tesseract4d.ts`, `src/tesseract4d.glsl`, `src/renderer.ts`, `src/main.ts`, `src/audio.ts`, `src/catalog.ts`.
- **Физика:** идентичная CPU/GPU SDF-функция (`manifoldDECoords`), аппаратная глубина `gl_FragDepth`, мягкий отскок/скольжение (`resolveManifoldContact`) и клэмп камеры (`clampManifoldCamera`).
- **Визуал:** палитра по референсу пользователя (нефрит/мята, бархатная слива, малина, янтарное золото), 3D-нормали, 2-шаговое AO, сбалансированное объёмное свечение и мини-чёрная дыра возврата в вырезанном гроте.

## 3. Охра, прогрев атмосфер и HDR-адаптация

- **Охра (`src/air-ochre.glsl`, `src/surface-ochre.glsl`):** плавный `belowFade`, согласованные `hzSky`/`fogCol`, усиленный контраст гряд и редкие молнии под облаками (включая сумерки).
- **Прогрев (`src/renderer.ts`):** в `preQueue` добавлены все уникальные `AIR_PROFILES` (`nereid`, `rime`, `ochre`, `prism`).
- **HDR-адаптация (`src/renderer.ts`, `src/post.glsl`):** более плавная кривая зрачка (`dt <= 0.1`), включена на `High`/`Ultra` в мирах `0` и `8`.

## 4. Производительность (`1920×1080 Ultra`, `scale = 1.0`, Intel Arc 140T)

| Сцена | FPS | p50 | p95 |
| --- | ---: | ---: | ---: |
| `apo_spawn` (`world 8`) | **101.7** | 8.3 мс | 16.7 мс |
| `apo_bend` (`world 8`) | **111.5** | 8.3 мс | 16.7 мс |
| `apo_return_bh` (`world 8`) | **106.4** | 8.4 мс | 16.7 мс |
| `continuum_clean` (`world 1`) | **97.1** | 8.4 мс | 16.9 мс |
| `tess_manifold_portal` (`world 7`) | **119.9** | 8.3 мс | 8.5 мс |
| `tess_return_bh` (`world 7`) | **120.0** | 8.3 мс | 8.5 мс |
| `ochre_day` / `ochre_dusk` | **86.6 / 83.6** | 8.4 мс | 16.7–16.8 мс |
