# Project Architecture

This document outlines the module layout, dependency graph, metric coordinate system, initialization order, render loop, and resource teardown lifecycle.

---

## 1. Design Principles

- **Native ES modules without a bundler:** the browser loads `./src/main.js` and its dependencies directly over the local HTTP server (`server.js`) or static hosting (GitHub Pages). Three.js `0.170.0` and addons resolve through `<script type="importmap">` in `index.html`.
- **Clear separation of concerns:** each directory under `src/` owns a single layer — configuration (`config/`), math/noise (`utils/`), materials (`materials/`), 3D geometry (`scene/`), lighting (`lighting/`), post-processing (`postprocessing/`), and UI/camera (`ui/`).
- **Determinism:** all procedural textures, grass placement, sleeper micro-offsets, and optional particle seeds use the deterministic `mulberry32` PRNG with fixed seeds so the scene reproduces identically on every load.

---

## 2. Module Graph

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

## 3. Coordinate System & Metric Scale

The scene is built in real-world meters (**1 Three.js unit = 1 meter**):

| Axis / Coordinate | Value | Purpose |
| --- | --- | --- |
| `Y = 0.00` | Surrounding ground level | Embankment toe and drainage ditches (`Y ≈ -0.16` at `|X| ≈ 7.9`) |
| `Y = 0.56` | Top of crushed ballast prism | Track bed plateau dipping to `0.485` in the inter-track trough (`X = 0`) |
| `Y = 0.635` | Top face of wooden sleepers | Seat for steel tie plates and R65 rail bases |
| `Y = 6.75–8.15` | Lower & upper gantry chords | Spatial horizontal steel truss (`1.40 m` deep) |
| `Y = 8.21` | Grated maintenance catwalk | Dual-tier handrails rise to `Y = 9.27 m` |
| `X = ±2.05` | Dual railway track centerlines | Track spacing `4.10 m`, Russian broad gauge `1.52 m` |
| `X = ±5.55` | Vertical portal tower centerlines | Stepped concrete foundations outside the ballast prism |
| `Z ∈ [-28, +28]` | Longitudinal track axis | `56 m` foreground diorama dissolving seamlessly into `FogExp2` |

---

## 4. Initialization Flow (`src/main.js`)

1. Creates `WebGLRenderer` (WebGL2, `antialias: true`, `PCFSoftShadowMap`, `ACESFilmicToneMapping`, `sRGBColorSpace`, `pixelRatio ≤ 2`).
2. Initializes `Scene`, background `#080e1a`, exponential fog `FogExp2` with locked density `SCENE_FOG_DENSITY = 0.03689` (`fogMul = 1.50`), perspective camera (`FOV 48°`), and `OrbitControls`.
3. Generates all procedural PBR textures (`createTextures`) respecting `renderer.capabilities.getMaxAnisotropy()`.
4. Builds and adds scene layers in order:
   - terrain, ballast embankment, sleepers, fasteners, and R65 rails (`createTerrainAndTracks`);
   - rainwater puddles (`createPuddles`);
   - portal gantry, grated catwalk, clamp-fitted handrails, caged ladder, cables, and signs (`createPortalGantry`);
   - railway signal, relay cabinet `РШ-14`, kilometer posts, grass, bushes, and distant silhouettes (`createTracksideProps`);
   - lighting (`intensityMul = 1.19`, `mixed` spectrum, flicker disabled), floodlight fixtures, and GLSL volumetric cones (`createLightingAndVolumetrics`);
   - optional atmospheric dust (`dustSystem.js`) is skipped completely when `SCENE_DEFAULTS.dustEnabled === false`.
5. Configures post-processing (`setupPostProcessing`), camera panel/hotkey bindings (`1`–`3`), and fixed mixed-spectrum `PMREM` reflections (`setupUIAndCamera`).
6. Registers `resize`, `visibilitychange` (pauses RAF while tab is hidden), and `pagehide` (`dispose()` cleanup), fades out `#loading-overlay`, and starts `requestAnimationFrame(animate)`.

---

## 5. Render Loop (`animate`) & Teardown (`dispose`)

Every frame (`dt` clamped to `0.05 s`, zero per-frame heap allocations):
1. Advances active cubic camera preset transitions (`ui.updateCameraTransition`) using pre-allocated `Vector3` buffers.
2. Updates `OrbitControls` and enforces ground-clearance floors (`target.y ≥ 0.45`, `camera.y ≥ 0.72`).
3. Updates volumetric cone drift (`uTime`) and camera-facing lens flare opacities (`lightSystem.updateLighting`).
4. Updates wind-sway grass shader time (`grassUniforms.uTime`), puddle ripple UV scroll, and subtle signal pulse (`fogMul = 1.50`).
5. Renders through `postFx.composer.render()`.

On page unload (`pagehide`) or re-initialization (`window.__disposeEveningRailways`), `dispose()` cancels all pending `requestAnimationFrame` callbacks, removes every window/document/DOM listener, and disposes `OrbitControls`, `EffectComposer`/`UnrealBloomPass`, `PMREM` `WebGLRenderTarget`, all unique geometries, materials, procedural `CanvasTexture` instances, shadow maps, and `WebGLRenderer`.
