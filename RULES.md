# Geometry & Material Authoring Rules (RULES)

Mandatory technical checklist when creating or modifying any 3D geometry, UV mappings, or procedural PBR materials in `eveningRailways`.

---

## 1. Anti-Stretching Texture Policy (Texels per Meter / Triplanar)

- **Never leave default unscaled UVs** on long beams, diagonal braces, kickplates, catwalk decks, concrete blocks, rails, sleepers, or railings — especially on non-uniformly scaled `InstancedMesh` primitives built from `BoxGeometry(1, 1, 1)` or `CylinderGeometry`.
- **For procedural metal, concrete, ballast, and ground textures**, use **world-space triplanar projection** (see `createTriplanarSteelMaterial` and `createTriplanarConcreteMaterial` in `src/materials/textures.js`) or explicit **box projection / UV scaling proportional to physical face dimensions** with a uniform **texels-per-meter** density.
- **Map every PBR channel consistently:** when using triplanar projection, sample not only `map`, but also `normalMap`, `roughnessMap`, and `metalnessMap` in world space, and author the source Canvas texture isotropically (no artificial UV-tile border wear and no directional bias locked to a single UV axis).
- **Non-uniformly scaled instances (`scale(w, len, d)`):** transform vertex normals using the inverse-transpose normal matrix (`col / dot(col, col)`) so diagonal braces, gusset plates, vertical columns, and horizontal chords share identical texture density and shading response.
- **Flat gratings and sheet panels (decks, walkways):** set `repeatX / repeatY` strictly proportional to physical dimensions (`width / tileMeters` and `height / tileMeters`).

---

## 2. Engineered Joint Fittings Instead of Bare Primitive Intersections

- **Whenever stanchions, handrails, pipes, cables, cabinets, or brackets meet**, always add a physical connecting fitting — a **clamp (split/pass-through sleeve), flange, socket collar, gusset plate, splice plate, or cable gland** — rather than a bare primitive-to-primitive intersection.
- **Railings and guardrails:**
  - Handrails must run **continuously and uninterrupted** through pass-through clamps/sleeves (slightly larger diameter collars or split sleeves with a small gap and pinch bolt).
  - Every stanchion base must sit inside a **bolted base flange and socket collar** mounted flush onto a real load-bearing structure (truss chord, concrete foundation, or support beam) rather than terminating in mid-air or over grating openings.
  - Every free pipe or rod end must be closed with a **domed or beveled end cap**.
  - Stanchions and kickplates must not share the same centerline and slice into each other — offset their axes cleanly and tie them together with fastening clips.
- **Eliminate Z-fighting on overlapping plates and flanges:** when seating baseplates, gussets, signs, or flanges flush against a structural surface, apply a small physical clearance or `polygonOffset` (`factor: -1, units: -1`).

---

## 3. Mandatory Close-Up Verification After Geometry or Material Changes

After any edit to geometry or shaders, inspect **close-up views** from multiple angles:
1. **Texture stretching:** verify long cross-beam chords, angled diagonal braces, gusset plates, kickplates, catwalk grating, and concrete faces for stretched stripes and consistent grain/rust density across members of different lengths and angles.
2. **Z-fighting:** orbit around flanges, baseplates, gussets, signs, splice plates, and pipe joints to confirm zero coplanar flickering.
3. **Floating or disconnected ends:** inspect stanchion bases, ladder and safety-cage ends, cable runs, brackets, and handrail corners — nothing may terminate in empty air or pierce an adjacent profile without a proper fitting.
4. **Browser console:** verify zero GLSL shader compilation errors and zero WebGL warnings.
