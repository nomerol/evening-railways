# Архитектура проекта

Документ описывает модульную структуру кода, зависимости между подсистемами, принятую систему координат и порядок выполнения главного цикла рендеринга.

---

## 1. Принципы организации

- **Нативные ES-модули без сборщика:** браузер загружает `./src/main.js` и его зависимости напрямую через локальный HTTP-сервер (`server.js`). Зависимости Three.js резолвятся через `<script type="importmap">` в `index.html`.
- **Чёткое разделение ответственности:** каждый подкаталог в `src/` отвечает за один слой — конфигурацию (`config/`), математику (`utils/`), материалы (`materials/`), 3D-геометрию (`scene/`), свет и частицы (`lighting/`), постобработку (`postprocessing/`) и интерактивный интерфейс (`ui/`).
- **Детерминированность:** все процедурные текстуры, расположение травы, микросмещения шпал и начальные позиции частиц используют детерминированный генератор `mulberry32` с фиксированными сидами — сцена выглядит воспроизводимо при каждом запуске.

---

## 2. Граф модулей

```mermaid
flowchart TD
  HTML["index.html"] --> CSS["styles/main.css"]
  HTML --> MAIN["src/main.js"]
  MAIN --> CFG["config/constants.js"]
  MAIN --> TEX["materials/textures.js"]
  MAIN --> TRK["scene/terrainAndTracks.js"]
  MAIN --> PUD["scene/puddles.js"]
  MAIN --> GAN["scene/portalGantry.js"]
  MAIN --> PRP["scene/tracksideProps.js"]
  MAIN --> LGT["lighting/lightingSystem.js"]
  MAIN -. "if dustEnabled" .-> DST["lighting/dustSystem.js"]
  MAIN --> CMP["postprocessing/composer.js"]
  MAIN --> UI["ui/controls.js"]

  TEX --> NOISE["utils/noise.js"]
  TRK --> NOISE
  TRK --> CFG
  PUD --> CFG
  GAN --> CFG
  PRP --> TRK
  PRP --> SIG["scene/railwaySignal.js"]
  PRP --> REL["scene/relayCabinet.js"]
  PRP --> TEX
  PRP --> NOISE
  LGT --> CFG
  LGT --> TEX
  LGT --> NOISE
  DST --> NOISE
  UI --> CFG
  UI --> ENV["materials/environment.js"]
```

---

## 3. Система координат и масштаб

Сцена построена в реальных метрических единицах (**1 единица Three.js = 1 метр**):

| Ось / координата | Значение | Назначение |
| --- | --- | --- |
| `Y = 0.00` | Уровень внешнего грунта | Подножие насыпи и дренажные канавы (`Y ≈ -0.16` на `|X| ≈ 7.9`) |
| `Y = 0.56` | Верх щебёночной балластной призмы | Плато под путями с понижением до `0.485` в междупутье (`X = 0`) |
| `Y = 0.635` | Верхняя грань шпал | Посадка подкладок и подошвы рельсов Р65 |
| `Y = 6.75–8.15` | Нижний и верхний пояс поперечины | Пространственная горизонтальная ферма высотой `1.40 м` |
| `Y = 8.21` | Решётчатый мостик (настил) | Перила поднимаются до `Y ≈ 9.29 м` |
| `X = ±2.05` | Оси двух ж/д путей | Междупутье `4.10 м`, широкая колея `1.52 м` |
| `X = ±5.55` | Оси вертикальных опор фермы | Бетонные фундаменты вне призмы балласта |
| `Z ∈ [-28, +28]` | Продольная ось перегона | Длина диорамы `56 м`, растворяется в `FogExp2` с обеих сторон |

---

## 4. Порядок инициализации (`src/main.js`)

1. Создаётся `WebGLRenderer` (WebGL2, `antialias: true`, `PCFSoftShadowMap`, `ACESFilmicToneMapping`, `sRGBColorSpace`, `pixelRatio ≤ 2`).
2. Инициализируются `Scene`, фон `#080e1a`, экспоненциальный туман `FogExp2` с зафиксированной плотностью `SCENE_FOG_DENSITY = 0.03689` (`fogMul = 1.50`), перспективная камера (`FOV 48°`) и `OrbitControls`.
3. Генерируется пакет процедурных PBR-текстур (`createTextures`) с учётом `renderer.capabilities.getMaxAnisotropy()`.
4. В сцену последовательно добавляются:
   - земля, насыпь, шпалы, скрепления и рельсы Р65 (`createTerrainAndTracks`);
   - дождевые лужи (`createPuddles`);
   - портальная ферма, мостик, лестница, кабели и таблички (`createPortalGantry`);
   - светофор, релейный шкаф `РШ-14`, столбики, трава и кусты (`createTracksideProps`);
   - освещение (`intensityMul = 1.19`, палитра `mixed`, без моргания), светильники и GLSL-конусы (`createLightingAndVolumetrics`);
   - опциональная система пыли (`dustSystem.js`) не загружается и не инстанцируется при `SCENE_DEFAULTS.dustEnabled === false`.
5. Настраивается стек постобработки (`setupPostProcessing`) и биндинги панели `Camera` / горячих клавиш `1`–`3` + фиксированный `PMREM` (`setupUIAndCamera`).
6. Регистрируются обработчики `resize`, `visibilitychange` (пауза цикла при скрытии вкладки) и `pagehide` (`dispose()` всех ресурсов WebGL/DOM), плавно скрывается оверлей `#loading-overlay` и запускается `requestAnimationFrame(animate)`.

---

## 5. Цикл кадра (`animate`) и освобождение ресурсов (`dispose`)

На каждом кадре (`dt` ограничен сверху `0.05 с`, без выделения новых объектов в памяти):
1. Обновляется кубическая интерполяция активного перелёта камеры (`ui.updateCameraTransition`) с переиспользуемыми `Vector3`-буферами.
2. Обновляется `OrbitControls` и принудительно ограничивается минимальная высота цели (`target.y ≥ 0.45`) и камеры (`camera.y ≥ 0.72`).
3. Обновляются `uTime` объёмных конусов и направленные блики линз (`lightSystem.updateLighting`).
4. Обновляются время покачивания травы (`grassUniforms.uTime`), смещение карты ряби луж и лёгкая пульсация светофора (`fogMul = 1.50`).
5. Выполняется рендер через `postFx.composer.render()`.

При выгрузке страницы (`pagehide`) или повторной инициализации (`window.__disposeEveningRailways`) хэлпер `dispose()` останавливает `requestAnimationFrame`, снимает все DOM/window-слушатели, освобождает `OrbitControls`, `EffectComposer`/`UnrealBloomPass`, `PMREM` `WebGLRenderTarget`, все геометрии, материалы, процедурные `CanvasTexture`, карты теней и `WebGLRenderer`.
