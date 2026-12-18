# Night Railway Portal Gantry (Three.js / WebGL2)

**Live Demo:** https://nomerol.github.io/evening-railways/

<!-- Preview: add a screenshot or GIF at docs/preview.png (or docs/preview.gif) and uncomment below
![Night Railway Portal Gantry Preview](docs/preview.png)
-->

An interactive real-time 3D nocturnal railway scene built with **Three.js (WebGL2)**, depicting a 56 m double-track Russian broad-gauge (`1520 mm`, `R65` rails) line section with a steel lattice lighting portal gantry (`ЖП-14`), dual-layer GLSL volumetric floodlight cones, mirror-like rainwater puddles, and 100% procedural Canvas PBR materials.

Zero external images, 3D models, or npm build dependencies are required: every PBR map, normal map, signage stencil, and PMREM night reflection environment is generated procedurally in the browser on `<canvas>`.

---

## Highlights

- **Procedural PBR & World-Space Triplanar Materials:** isotropic weathered steel (`createTriplanarSteelMaterial`), porous foundation concrete (`createTriplanarConcreteMaterial`), crushed granite ballast with anti-tiling ground transition, creosote wooden sleepers with end-grain maps, and calibrated R65 rail crowns.
- **Detailed Industrial Geometry:** tapered lattice portal gantry with Warren cross-beam, grated catwalk with pass-through split handrail clamps, bolted base flanges, end caps, safety-caged ladder, relay cabinet (`РШ-14`), and 3D mast railway signal (`СМ-3`).
- **Volumetric Lighting & Post-Processing:** 6 mixed-spectrum industrial floodlights (2 shadow casters at `2048×2048`), Fresnel-softened GLSL volumetric light shafts, directional lens flares, `UnrealBloomPass`, and `ACESFilmicToneMapping`.
- **Clean Lifecycle & Performance:** heavy `InstancedMesh` batching, zero per-frame heap allocations, tab-visibility RAF pause, and full WebGL/DOM `dispose()` teardown.

---

## Quick Start

Requires **Node.js 18+** (no `npm install` needed; Three.js `0.170.0` and addons are loaded via `<script type="importmap">` from `esm.sh`).

```bash
npm start
# or directly:
node server.js
```

Then open **http://127.0.0.1:8765** in a WebGL2-capable browser.

Custom host/port via environment variables:

```bash
PORT=3000 HOST=0.0.0.0 node server.js
```

---

## Controls

- **LMB** — Orbit camera around target (`OrbitControls` with damping)
- **RMB** — Pan
- **Scroll** — Zoom (`2.4–30 m`)
- **Keys `1`, `2`, `3`** or the collapsible **Camera** panel — smooth cubic camera transitions:
  1. `Overview` — low 3/4 hero angle beside the tracks
  2. `Track Level` — symmetrical perspective from rail height
  3. `Catwalk View` — elevated view along the grated truss catwalk

---

## Locked Scene Defaults (`src/config/constants.js`)

| Parameter | Value |
| --- | --- |
| Fog & volumetric rays multiplier (`fogMul`) | `1.50` (`SCENE_FOG_DENSITY = 0.03689`) |
| Floodlight intensity multiplier (`intensityMul`) | `1.19` |
| Light temperature (`lightTemp`) | `mixed` (warm `#ffcf94` / cool `#b5d5ff`) |
| Floodlight flicker (`flickerEnabled`) | `false` |
| Atmospheric dust particles (`dustEnabled`) | `false` (not loaded/instantiated at runtime) |

---

## Project Structure

```text
evening-railways/
├── index.html                    # Entry point, English HUD & importmap
├── package.json                  # npm start / dev scripts
├── server.js                     # Zero-dependency Node HTTP server
├── README.md                     # Overview & quick start
├── RULES.md                      # UV/triplanar & joint-fittings rules
├── styles/
│   └── main.css                  # HUD & Camera panel styles
├── src/
│   ├── main.js                   # WebGL2 setup, render loop & dispose()
│   ├── config/
│   │   └── constants.js          # Metric layout, presets & defaults
│   ├── utils/
│   │   └── noise.js              # PRNG, tileable noise & Sobel normals
│   ├── materials/
│   │   ├── textures.js           # Canvas PBR maps & triplanar shaders
│   │   └── environment.js        # Nocturnal PMREM reflection map
│   ├── scene/
│   │   ├── terrainAndTracks.js   # Embankment, ballast, R65 rails & sleepers
│   │   ├── puddles.js            # Rainwater puddles between tracks
│   │   ├── portalGantry.js       # Lattice gantry, catwalk, railings & ladder
│   │   ├── railwaySignal.js      # 3D mast signal, hoods, lenses & beam
│   │   ├── relayCabinet.js       # Relay cabinet (РШ-14) & concrete piers
│   │   └── tracksideProps.js     # Stones, animated grass & silhouettes
│   ├── lighting/
│   │   ├── lightingSystem.js     # 6 floodlights, shadows & GLSL light cones
│   │   └── dustSystem.js         # Optional GPU dust (disabled by default)
│   ├── postprocessing/
│   │   └── composer.js           # RenderPass, UnrealBloom & OutputPass
│   └── ui/
│       └── controls.js           # Camera transitions, 1–3 hotkeys & PMREM
└── docs/
    ├── ARCHITECTURE.md           # Module graph, coords & frame lifecycle
    ├── SCENE_AND_GEOMETRY.md     # Track R65, gantry, railings & props
    ├── MATERIALS_AND_SHADERS.md  # Canvas PBR, triplanar shaders & PMREM
    ├── LIGHTING_AND_POSTFX.md    # Floodlights, shadows, cones & post-FX
    └── PERFORMANCE_AND_UI.md     # Instancing, dispose(), camera & HUD
```

---

## Documentation

| Document | Scope |
| --- | --- |
| [RULES.md](./RULES.md) | Mandatory anti-stretching (triplanar/UV), joint-fittings, and close-up verification rules |
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Module dependencies, metric coordinate system, render loop, and `dispose()` lifecycle |
| [SCENE_AND_GEOMETRY.md](./docs/SCENE_AND_GEOMETRY.md) | R65 rail profile, embankment, puddles, lattice portal gantry, railings, signal, and `РШ-14` |
| [MATERIALS_AND_SHADERS.md](./docs/MATERIALS_AND_SHADERS.md) | Procedural Canvas PBR maps, nocturnal PMREM, and custom GLSL shaders |
| [LIGHTING_AND_POSTFX.md](./docs/LIGHTING_AND_POSTFX.md) | 6 floodlights (`1.50× / 1.19× / mixed`), `2048×2048` shadows, Bloom, and ACES |
| [PERFORMANCE_AND_UI.md](./docs/PERFORMANCE_AND_UI.md) | `InstancedMesh` pools, GPU optimizations, `dispose()` cleanup, camera, and English HUD |
