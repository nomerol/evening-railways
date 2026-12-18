# Lighting, Atmosphere & Post-Processing

This document describes the scene's lighting rig, locked atmospheric parameters, shadow budget, and post-processing pipeline.

---

## 1. Lighting Composition (`src/lighting/lightingSystem.js`)

Cinematic nocturnal contrast (warm sodium vs. cool metal-halide against deep blue night mist) is built in four layers:

1. **Night sky dome & exponential fog:**
   - Inverted `skyDome` sphere (`R = 320 m`) whose horizon band matches `FogExp2` (`#080e1a`) exactly and grades smoothly to a dark blue zenith (`#03060e`), eliminating any visible horizon seam.
   - `THREE.FogExp2('#080e1a', SCENE_FOG_DENSITY)` with locked density `0.03689` (`BASE_FOG_DENSITY = 0.031` at `fogMul = 1.50`).
2. **Nocturnal hemisphere & moonlight rim lights (non-shadow-casting):**
   - `HemisphereLight('#1a2b4a', '#0b0d10', 0.34)` keeps rear cabinet faces, trusses, and ladder silhouettes legible without crushing to pure black.
   - `moonKey` (`DirectionalLight`, `#5278b8`, `0.68`) and `moonBackRim` (`#37578c`, `0.44`) define steel edges, bolts, and concrete foundations.
3. **Truss bounce fill:**
   - Two local `PointLight` sources (`trussBounceLeft`, `trussBounceRight`) beneath the cross-beam simulate scattered floodlight bounce illuminating the lower chords, `ЖП-14` ID plate, and draped cables, locked at `intensityMul = 1.19` in the mixed spectrum.
4. **6 industrial floodlights (`SpotLight`):**

| # | Position `(X, Y, Z)` | Target `(X, Y, Z)` | Role (`mixed`) | Shadows | Purpose |
| --- | --- | --- | --- | --- | --- |
| 0 | `(-2.35, 6.56, +0.80)` | `(-1.85, 0.56, +6.8)` | Warm | **Yes (`2048²`)** | Primary key light on Track 1 and foreground puddles |
| 1 | `(+2.35, 6.56, +0.80)` | `(+1.55, 0.56, +5.2)` | Cool | **Yes (`2048²`)** | Primary key light on Track 2 |
| 2 | `(0.00, 6.52, +0.76)` | `(0.00, 0.52, +4.4)` | Warm | No | Focused pool directly beneath the portal gantry |
| 3 | `(-2.15, 6.56, -0.80)` | `(-2.05, 0.56, -8.2)` | Cool | No | Backlight shaft down Track 1 into distant mist |
| 4 | `(+2.15, 6.56, -0.80)` | `(+2.15, 0.56, -8.5)` | Warm | No | Distant specular highlights along Track 2 rails |
| 5 | `(-4.15, 6.56, +0.76)` | `(-4.55, 0.85, +4.8)` | Warm | No | Grazing accent on the left tower and `РШ-14` cabinet |

---

## 2. Shadow Configuration

- Uses `THREE.PCFSoftShadowMap`.
- Strictly **2 key floodlights** (`#0` and `#1`) cast `2048 × 2048` shadows (plus the narrow `512 × 512` railway signal spot).
- Shadow frusta are tightly scoped around the gantry (`near = 1.6`, `far = 26`) with `bias = -0.00045`, `normalBias = 0.028`, and `radius = 2.8` to avoid shadow acne and stair-stepping.

---

## 3. Locked Look-Dev Defaults & Directional Flares

- **Configuration (`SCENE_DEFAULTS` & `LIGHT_PALETTE` in `src/config/constants.js`):**
  - `fogMul = 1.50` — boosts volumetric floodlight cones, signal beam density, and exponential fog (`SCENE_FOG_DENSITY = 0.03689`).
  - `intensityMul = 1.19` — baked once at startup into spotlight intensities, bounce lights, burner/reflector/glass emissives, and volumetric `uBaseAlpha`.
  - `lightTemp = 'mixed'` — fixed warm sodium (`#ffcf94`) vs. cool metal-halide (`#b5d5ff`) contrast.
  - `flickerEnabled = false`, `dustEnabled = false` — flicker and atmospheric dust are disabled and incur zero per-frame cost.
- **Directional lens flares:** sprite opacity is modulated by `smoothstep(-0.08, 0.55, dot(toCamera, spotDir))` so flares appear only when looking toward the front optics and never bleed through the rear housing.

---

## 4. Post-Processing Pipeline (`src/postprocessing/composer.js`)

Rendering runs through `EffectComposer` (with full `dispose()` cleanup for all passes and internal render targets):
1. **`RenderPass`** — HDR scene render.
2. **`UnrealBloomPass`** (`strength: 0.30`, `radius: 0.45`, `threshold: 1.25`) — high threshold isolates soft atmospheric glow to lamp burners, the green signal lens, and cabinet status LEDs without blooming wet rails or puddle reflections.
3. **`OutputPass`** — applies `ACESFilmicToneMapping` (`exposure = 1.08`) and linear-to-sRGB output conversion.
