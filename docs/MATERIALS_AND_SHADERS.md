# Materials, Procedural Textures & GLSL Shaders

All textures, reflection maps, and visual effects are generated procedurally on the client in real time with zero external asset files.

---

## 1. Procedural Noise Foundation (`src/utils/noise.js`)

Periodic (tileable) noise generators eliminate visible seams across large surfaces:
- **`valueNoiseTileable` / `fbmTileable`** — multi-octave periodic fractal noise along `U/V`.
- **`voronoiTileable`** — cellular Voronoi noise (`d1`, `d2`, edge distance `d2 - d1`, random `cellId`) used for sharp crushed granite ballast facets and galvanized zinc spangle.
- **`heightToNormalCanvas`** — converts scalar height fields into tangent-space normal maps via a cyclic `3×3` Sobel filter.

---

## 2. Procedural Canvas PBR Maps (`src/materials/textures.js`)

| Material | Generated Maps | Visual Characteristics |
| --- | --- | --- |
| **Ballast (`ballast`)** | `map`, `normalMap`, `roughnessMap` | Dual-scale Voronoi (`18` and `34` cells), warm/cool granite chips, glossy damp patches in `roughnessMap` |
| **Damp earth (`earth`)** | `map`, `normalMap`, `roughnessMap` | Dark wet loam with moisture and micro-relief variation |
| **Structural steel (`steel`)** | `map`, `normalMap`, `roughnessMap`, `metalnessMap` | Isotropic `512×512` dark galvanized slate-blue steel with zinc spangle and matte iron-oxide rust (`roughness 0.86–0.92`), sampled via world-space triplanar projection (`createTriplanarSteelMaterial`) |
| **Rails (`railRust`, `railCrownRoughness`, `railCrownNormal`)** | `map`, `normalMap`, `roughnessMap` | Matte dark mill-scale rust on web/foot; satin longitudinal wheel-worn steel on the running crown (`roughness 0.20–0.36`, `metalness 0.90`, `envMapIntensity 0.85`) |
| **Wooden sleepers (`sleeper`, `sleeperEnd`)** | `map`, `normalMap`, `roughnessMap` | Longitudinal wood fibers, knots, drying checks, oily creosote staining, plus dedicated concentric end-grain maps for cut sleeper ends |
| **Concrete (`concrete`)** | `map`, `normalMap`, `roughnessMap` | Formwork seams, surface pitting, capillary damp darkening near the base |
| **Catwalk grating (`grating`)** | `map`, `alphaMap` | `256×256` welded bar grating (`alphaTest: 0.35`) mapped at a uniform metric scale (`0.39 m/tile`) along both walkway axes, allowing light and shadows through |
| **Puddles (`puddle`)** | `normalMap`, `alphaMap` | Low-frequency wind ripples + domain-warped organic edge alpha mask |
| **Signage & stencils** | `signHV`, `signNum`, `signHazard`, `relayFront` | Vector-rendered high-voltage plates, `ЖП-14` gantry ID, diagonal hazard chevrons, and `РШ-14` cabinet front with grime |
| **Lens flare (`createRadialGlowTexture`)** | Monochrome radial alpha map | Pure white falloff so `SpriteMaterial.color` tints accurately to warm or cool floodlight spectra |

---

## 3. Procedural Nocturnal PMREM Environment (`src/materials/environment.js`)

To give rail crowns, puddles, and metallic gantry edges realistic night reflections without costly planar reflections or raytracing:
- `THREE.PMREMGenerator.fromScene` bakes a cubemap containing a deep nocturnal sky gradient (`#0c172a` horizon → `#02050b` zenith), 6 smooth radial Gaussian floodlight lobes in the fixed mixed spectrum (`mixed`), and a subtle emerald railway-signal glint.
- Temporary dome geometry, shader material, and `PMREMGenerator` are disposed immediately after baking; the resulting `WebGLRenderTarget` is disposed during `ui.dispose()` on teardown.

---

## 4. Custom GLSL Shaders

### 4.1. Volumetric Floodlight Cones (`src/lighting/lightingSystem.js`)
Dual-layer tapered cones (`13.0–17.6 m`, reaching down to the ballast and rails) rendered with `AdditiveBlending` and `depthWrite: false`:
- **Fresnel silhouette softening:** `pow(abs(dot(vNormalView, viewDir)), 2.65)` (outer cone) and `2.25` (inner core) dissolve hard edges completely.
- **Axial attenuation:** smooth onset at the fixture lens (`smoothstep(0.0, 0.045, vAxial)`) and gradual decay `pow(1.0 - vAxial, 1.32)`.
- **3D drifting mist (`fbm3`):** two-layer world-space 3D noise drifting slowly across the light shafts.
- **Soft cutoffs:** gentle fade near ballast height (`smoothstep(0.12, 0.96, vWorldPos.y)`) and close camera proximity.
- Locked `intensityMul (1.19) × fogMul (1.50)` multipliers are folded directly into `uBaseAlpha` at initialization.

### 4.2. Optional Atmospheric Dust (`src/lighting/dustSystem.js`)
Optional GPU particle module disabled by default (`SCENE_DEFAULTS.dustEnabled = false` — skipped completely at startup with zero network, GPU, or CPU cost). When enabled in `constants.js`, animates drifting motes in the vertex shader with analytical spotlight cone gating.

### 4.3. Wind-Animated Grass (`src/scene/tracksideProps.js`)
Injected into `MeshStandardMaterial` via `grassMat.onBeforeCompile`, applying sinusoidal vertex sway proportional to `bend * bend` and per-instance world-position phase while preserving full PBR lighting and shadow reception.

### 4.4. Anti-Tiling Ground, Triplanar Concrete & Triplanar Steel (`src/scene/terrainAndTracks.js`, `src/materials/textures.js`)
- **Ground & ballast transition:** blends 3 rotated world-space projections (`0.042`, `0.145`, `0.44`) with 2D FBM moisture/roughness variation and a wavy FBM ballast boundary mask so no straight seam exists between gravel and damp soil.
- **Triplanar concrete (`createTriplanarConcreteMaterial`):** projects along all 3 world axes (`scale = 0.68`) to eliminate side-wall stretching, adding vertical rust/moisture drips and porous matte roughness (`0.82–0.98`, `envMapIntensity: 0.24`).
- **Triplanar structural steel (`createTriplanarSteelMaterial`):** world-space triplanar projection (`triScale = 0.88`) across all 4 PBR maps (`map`, Whiteout-blended `normalMap`, `roughnessMap`, `metalnessMap`) using exact inverse-transpose normals for non-uniformly scaled `InstancedMesh` beams, diagonal braces, gusset plates, and kickplates. Ensures uniform grain and rust density across vertical towers, angled diagonals, gussets, and long horizontal chords, layered with world-space gravity drips and joint oxidation.
