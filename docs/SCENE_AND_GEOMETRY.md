# Scene & 3D Geometry

This document describes the geometric layout of the nocturnal railway diorama, the R65 track assembly, the steel portal gantry, and trackside structures.

---

## 1. Embankment, Terrain & Seamless Horizon (`src/scene/terrainAndTracks.js`)

The ground surface is built from two matched meshes:
- **Outer terrain (`540 × 540 m`):** `PlaneGeometry(2, 2, 168, 168)` with a non-linear cubic vertex distribution (dense tessellation within `±30 m` of the tracks, smoothly expanding to `±270 m`). `getEmbankmentHeight(x, z)` carves longitudinal drainage ditches (`|x| ≈ 8.4`), natural mounds, and gentle terrain undulation.
- **Crushed ballast prism (`15.6 × 102 m`):** trapezoidal profile featuring a wavy FBM gravel-to-mud edge transition (including smooth fade-out of the gravel normal map along the toe), a central inter-track drainage trough (`x ≈ 0`), and shallow depressions under `PUDDLE_SPOTS`.
- **Vertex colors:** darken ballast along track centerlines, create damp halos around each puddle, and blend the embankment toe seamlessly into the surrounding soil.

---

## 2. Railway Track (R65 Profile, 1520 mm Gauge)

- **R65 rail geometry (`createR65RailGeometries`):** each of the 4 rails is split into two precisely aligned meshes with distinct PBR materials:
  1. *Lower rail body (150 mm foot, web, head sides):* extruded via `ExtrudeGeometry` from an accurate R65 cross-section and shaded with matte oxidized iron scale.
  2. *Running crown surface:* parametric convex ribbon (`10 × 48` segments) with analytically computed smooth normals so specular floodlight streaks glide continuously along the rail head from every camera angle.
- **Fishplates (joint bars):** paired bolted splice bars on both sides of the rail web every `12.5 m` (`InstancedMesh`).
- **Sleepers, tie plates & spikes:**
  - Creosote-soaked wooden sleepers (`2.72 × 0.16 × 0.24 m`, `0.56 m` spacing) with per-instance micro-jitter in position, tilt, and tone (`setColorAt`).
  - Steel tie plates and 4 fastener spikes/bolts per sleeper — fully batched via `InstancedMesh`.

---

## 3. Rainwater Puddles (`src/scene/puddles.js`)

- 14 organic rainwater pockets placed strictly on level surfaces: 6 elongated pools in the inter-track trough (`y = 0.506`) and 8 compact pools centered between sleepers on both tracks (`y = 0.556`).
- Geometry uses flat quads with a procedural organic `alphaMap` mask and `depthWrite: false`, eliminating hard polygonal edges.

---

## 4. Steel Lighting Portal Gantry (`src/scene/portalGantry.js`)

A heavy U-shaped lattice steel frame stands in the `Z = 0` plane:
- **Stepped concrete foundations (`X = ±5.55`):** two-tier chamfered monolithic blocks with buried lower plinth, levelling grout pad, heavy steel baseplate (`polygonOffset`), welded stiffener gussets, and 8 anchor bolt assemblies per tower.
- **Tapered vertical lattice towers:** tapering upward (`0.96 m → 0.74 m`) across 7 lower lattice bays plus a clean upper portal head bay with 4 corner chords, horizontal rings, cross-bracing, gusset plates, and bolts.
- **Horizontal spatial cross-beam (`Y = 6.75..8.15`, span `12.22 m`):** 12 panels with Warren diagonals, upper and lower wind bracing, bolted gusset plates, and corner knee braces transferring load to the towers.
- **Maintenance catwalk, handrails & caged ladder:**
  - Along the top of the truss (`Y = 8.21`) runs a uniform-scale grated walkway supported on flush stringers, bordered by toe-boards (kickplates) and dual-tier handrails (`1.06 m` high).
  - Stanchions sit outside the kickplates (`Z = ±0.422`) in bolted 4-bolt base flanges with stepped socket collars mounted squarely on the upper truss chords (`Y = 8.1975`) and tied to the kickplates via bolted clips.
  - Continuous uninterrupted handrails pass cleanly through split pass-through clamps (dual rings with a `6 mm` gap, clamping ears, and pinch bolts) and top-rail saddle tees, finished with 3-way corner hubs and domed pipe end caps.
  - On the outer face of the right tower stands a vertical service ladder anchored in bolted concrete base flanges, with standoff clamps, `InstancedMesh` rungs, curved top exit grab-rails, and a safety cage above `Y = 2.45 m` with hoop clamps and domed end caps on all 5 vertical bars.
- **Cables, electrical cabinets & signage (zero truss clipping):**
  - All 3 junction cabinets, yellow high-voltage signs, hazard chevron plates, and the `ЖП-14` cross-beam ID plate are offset cleanly forward of the outer truss faces on steel Unistrut brackets with clamps and bolts.
  - Cabinets include raised door bezels, cylindrical hinges, rotary handles, rain hoods, status LEDs, and bottom compression glands.
  - Sweeping power conduits (`TubeGeometry` along `CatmullRomCurve3`) route cleanly from cabinet glands up to the cable trays and down into bolted foundation entry sleeves / the `РШ-14` relay cabinet.
  - Overhead suspension ceramic insulators hang above both track centerlines.

---

## 5. Trackside Props & Distant Environment (`src/scene/tracksideProps.js`)

- **Mast railway signal (`src/scene/railwaySignal.js`, `X = +4.25, Z = -3.4`):**
  - Enclosed sheet-metal housing with stiffening ribs, hinged rear access door, lock, bottom cable gland/conduit, mast clamps, and rear service ladder.
  - Rounded backing shield (`ExtrudeGeometry`, `FrontSide`, `depthWrite: true`) with matte-black face and white-grey border.
  - Thick-walled (`14 mm`) tapered hoods seamlessly integrated into the shield, deep matte-black lens barrels (`roughness: 0.88`) with recessed Fresnel domes, subtle emerald internal bounce, a narrow shadow-casting `SpotLight` (`angle: 0.27`, `512×512`), and a depth-tested volumetric green signal beam.
- **Relay cabinet `РШ-14` (`src/scene/relayCabinet.js`, `X = -4.52, Z = +2.85`):**
  - Double doors in a recessed frame with center astragal, 6 hinges, handles, padlock, `РШ-14` stencil, high-voltage emblem, sloped drip-edge roof with stiffening ribs and lifting eyebolts, and 3D louvered vents on doors and sides.
  - Deeply rooted concrete piers, steel sill channels, enclosed plinth pan with 3 cable risers, and soft local facade fill lighting.
- **Kilometer posts:** 8 black-and-white trackside markers along the embankment shoulders.
- **Transition stones & vegetation:** 1,800 instanced 3D ballast-transition stones, 6,000 wind-animated grass blades (including flattened damp verge grass), and 16 dry bushes (`InstancedMesh`).
- **Distant fog silhouettes:** catenary poles with cantilevers, telegraph poles, and 14 dark branching tree/shrub silhouettes (`InstancedMesh`) placed `12–46 m` down the line to extend the corridor infinitely into the mist.
