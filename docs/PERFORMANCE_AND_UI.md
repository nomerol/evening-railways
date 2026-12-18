# Performance, Camera & User Interface

This document details WebGL2 batching optimizations, memory/resource lifecycle management, camera controls, and the HUD layout.

---

## 1. Instancing & Draw-Call Budget

Repeating structural and environmental elements are merged into `THREE.InstancedMesh` pools so thousands of parts render in a handful of draw calls:

| Instanced Pool | Module | Approx. Instances | Shadows (`cast / receive`) |
| --- | --- | --- | --- |
| Wooden sleepers (both tracks) | `terrainAndTracks.js` | ~200 | `true / true` |
| Steel rail tie plates | `terrainAndTracks.js` | ~400 | `false / true` |
| Rail spikes / clip bolts | `terrainAndTracks.js` | ~800 | `false / true` |
| Rail splice fishplates | `terrainAndTracks.js` | 24 | `false / false` |
| Gantry chords, braces & gussets | `portalGantry.js` | ~360 | `true / true` |
| Handrail tubes, pass-through clamps, flanges & end caps | `portalGantry.js` | ~380 | `true / true` |
| Flange, clamp & foundation bolts | `portalGantry.js` | ~350 | `false / true` |
| Ladder rungs | `portalGantry.js` | ~25 | `true / false` |
| Grass blades (upright & verge) | `tracksideProps.js` | ~6,000 | `false / true` |
| Ballast-to-soil transition stones | `tracksideProps.js` | 1,800 | `false / true` |
| Dry bush stems | `tracksideProps.js` | 416 | `false / true` |
| Distant fog trees (trunks + boughs) | `tracksideProps.js` | 14 + 126 | `false / false` |

Additional performance and memory-management measures:
- `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` caps HiDPI fill-rate cost on 4K/Retina displays.
- Only 2 floodlights (plus the narrow signal spot) cast shadow maps; the remaining 4 floodlights and 2 bounce lights are shadow-free.
- Optional atmospheric dust (`dustSystem.js`) is disabled by default (`SCENE_DEFAULTS.dustEnabled = false`) and never imported or instantiated, consuming zero network, GPU, or CPU resources.
- Zero per-frame heap allocations in `animate()`: static lighting parameters are baked once at startup and camera preset transitions reuse pre-allocated `Vector3` buffers.
- Tab visibility handling (`visibilitychange`) pauses `requestAnimationFrame` while the tab is hidden and resumes seamlessly without animation jumps.
- Full `dispose()` teardown (wired to `pagehide` and `window.__disposeEveningRailways`) cancels pending RAF callbacks, removes all event listeners, and disposes `OrbitControls`, `EffectComposer`/`UnrealBloomPass`, `PMREM` `WebGLRenderTarget`, all unique geometries, materials, procedural `CanvasTexture` instances, shadow maps, and `WebGLRenderer`.

---

## 2. Camera & `OrbitControls` (`src/main.js`, `src/ui/controls.js`)

- **Damping:** `enableDamping = true`, `dampingFactor = 0.055` for smooth cinematic motion.
- **Ground clearance limits:**
  - `maxPolarAngle = Math.PI * 0.486` and `minPolarAngle = 0.12`.
  - Per-frame floor clamps enforce `controls.target.y ≥ 0.45` and `camera.position.y ≥ 0.72`.
- **Zoom range:** `minDistance = 2.4 m`, `maxDistance = 30.0 m`.
- **Camera presets (`CAMERA_PRESETS` in `src/config/constants.js`):**
  - `overview` (`1`) — `pos: [-7.4, 2.45, 17.2]`, `target: [0.0, 3.85, -0.8]`.
  - `tracks` (`2`) — `pos: [-0.04, 1.18, 18.4]`, `target: [0.0, 3.65, -2.6]`.
  - `catwalk` (`3`) — `pos: [5.05, 9.55, 2.05]`, `target: [-1.45, 3.45, -2.8]`.
- Preset transitions run over `1.15 s` with `easeInOutCubic` interpolation and cancel immediately on manual orbit/pan/zoom (`controls.addEventListener('start', ...)`).

---

## 3. HUD Interface (`index.html`, `styles/main.css`, `src/ui/controls.js`)

The HUD is minimal and focused purely on scene navigation:
- **Top-left title badge:** `KM 42 • Line Section 14` / `Night Railway Gantry` / `R65 • 1520 mm • WebGL2 Volumetric PBR`.
- **Collapsible top-right `Camera` panel** (`backdrop-filter: blur(14px)`, width `224 px`) containing viewpoint buttons with hotkey indicators:
  - `Overview` (`1`)
  - `Track Level` (`2`)
  - `Catwalk View` (`3`)
- **Bottom-left control hint:** `LMB — Orbit • RMB — Pan • Scroll — Zoom • 1–3 — Views`.
