# Производительность, камера и интерфейс

Документ описывает примененные приёмы оптимизации WebGL2, настройки камеры и архитектуру панели управления.

---

## 1. Оптимизация и бюджет draw calls

Повторяющиеся элементы геометрии сведены в `THREE.InstancedMesh`, что позволяет отображать несколько тысяч деталей за единицы вызовов отрисовки:

| Инстансированная группа | Модуль | Примерное кол-во инстансов | Тени (`cast / receive`) |
| --- | --- | --- | --- |
| Шпалы двух путей | `terrainAndTracks.js` | ~200 | `true / true` |
| Металлические подкладки | `terrainAndTracks.js` | ~400 | `false / true` |
| Костыли / клеммные болты | `terrainAndTracks.js` | ~800 | `false / true` |
| Стыковые накладки рельсов | `terrainAndTracks.js` | 24 | `false / false` |
| Уголки, раскосы, косынки фермы | `portalGantry.js` | ~360 | `true / true` |
| Трубы, проходные хомуты, фланцы и заглушки перил | `portalGantry.js` | ~380 | `true / true` |
| Болты фланцев, хомутов и фундаментов | `portalGantry.js` | ~350 | `false / true` |
| Ступени лестницы | `portalGantry.js` | ~25 | `true / false` |
| Травинки (вертикальные и примятые) | `tracksideProps.js` | ~6000 | `false / true` |
| Камни перехода балласт–грязь | `tracksideProps.js` | 1800 | `false / true` |
| Ветки сухих кустов | `tracksideProps.js` | 416 | `false / true` |
| Дальние деревья в тумане (стволы + кроны) | `tracksideProps.js` | 14 + 126 | `false / false` |

Дополнительные меры производительности и управления памятью:
- `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` — защита от просадок на 4K/Retina-экранах с DPR 3+.
- Только 2 источника света генерируют shadow map (остальные 4 прожектора и 2 bounce-лампы без теневых проходов).
- Система пыли (`dustSystem.js`) отключена по умолчанию (`SCENE_DEFAULTS.dustEnabled = false`) и не загружается/не инстанцируется, не расходуя GPU/CPU-ресурсы.
- Нулевые аллокации в цикле `animate()`: статические параметры прожекторов запекаются один раз при инициализации, а перелёты камеры используют предвыделенные `Vector3`-буферы.
- При скрытии вкладки (`visibilitychange`) цикл `requestAnimationFrame` ставится на паузу и бесшовно возобновляется без скачков анимации.
- Централизованный `dispose()` (подключённый к `pagehide` и `window.__disposeEveningRailways`) отменяет RAF, снимает все слушатели событий и освобождает `OrbitControls`, `EffectComposer`/`UnrealBloomPass`, `PMREM` `WebGLRenderTarget`, все геометрии, материалы, процедурные `CanvasTexture`, карты теней и `WebGLRenderer`.

---

## 2. Камера и `OrbitControls` (`src/main.js`, `src/ui/controls.js`)

- **Демпфирование:** `enableDamping = true`, `dampingFactor = 0.055` для киношной плавности.
- **Защита от ухода под землю:**
  - `maxPolarAngle = Math.PI * 0.486` и `minPolarAngle = 0.12`.
  - В цикле кадра дополнительно гарантируются `controls.target.y ≥ 0.45` и `camera.position.y ≥ 0.72`.
- **Дистанция зума:** `minDistance = 2.4 м`, `maxDistance = 30.0 м`.
- **Пресеты камеры (`CAMERA_PRESETS` в `src/config/constants.js`):**
  - `overview` (`1`) — `pos: [-7.4, 2.45, 17.2]`, `target: [0.0, 3.85, -0.8]`.
  - `tracks` (`2`) — `pos: [-0.04, 1.18, 18.4]`, `target: [0.0, 3.65, -2.6]`.
  - `catwalk` (`3`) — `pos: [5.05, 9.55, 2.05]`, `target: [-1.45, 3.45, -2.8]`.
- Перелёты выполняются за `1.15 с` по кубической кривой `easeInOutCubic` и мгновенно отменяются при начале ручного вращения/зума (`controls.addEventListener('start', ...)`).

---

## 3. Интерфейс HUD (`index.html`, `styles/main.css`, `src/ui/controls.js`)

Интерфейс полностью локализован на английский язык и очищен от отладочных слайдеров/тумблеров:
- **Угловой заголовок:** `KM 42 • Line Section 14` / `Night Railway Gantry` / `R65 • 1520 mm • WebGL2 Volumetric PBR`.
- **Компактная сворачиваемая панель `Camera`** (`backdrop-filter: blur(14px)`, ширина `224 px`) в правом верхнем углу содержит только переключение ракурсов:
  - `Overview` (`1`)
  - `Track Level` (`2`)
  - `Catwalk View` (`3`)
- **Подсказка в левом нижнем углу:** `LMB — Orbit • RMB — Pan • Scroll — Zoom • 1–3 — Views`.
