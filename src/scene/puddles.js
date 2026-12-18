import * as THREE from 'three';
import { PUDDLE_SPOTS } from '../config/constants.js';

export function createPuddles(textures) {
  const group = new THREE.Group();

  // Calm dark nocturnal rainwater with subtle low-frequency breeze undulation (no concentric rings),
  // controlled reflections (roughness 0.18..0.28, muted specular/envMap), and soft edge reflection falloff.
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: '#020408',
    roughness: 1.0, // Modulated cleanly to ~0.18..0.28 in fragment shader
    metalness: 0.0,
    ior: 1.333,
    reflectivity: 0.40,
    specularIntensity: 0.32,
    clearcoat: 0.0,
    envMapIntensity: 0.62,
    normalMap: textures.puddle.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    alphaMap: textures.puddle.alphaMap,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  puddleMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vPuddleWorldPos;
         varying vec2 vPuddleUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vPuddleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vPuddleUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vPuddleWorldPos;
         varying vec2 vPuddleUv;

         float pHash2(vec2 p) {
           p = fract(p * vec2(127.1, 311.7));
           p += dot(p, p + 34.5);
           return fract(p.x * p.y);
         }
         float pNoise2(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(pHash2(i), pHash2(i + vec2(1.0, 0.0)), f.x),
             mix(pHash2(i + vec2(0.0, 1.0)), pHash2(i + vec2(1.0, 1.0)), f.x),
             f.y
           );
         }
         float pFbm2(vec2 p) {
           float s = 0.0;
           float a = 0.5;
           mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
           for (int i = 0; i < 4; i++) {
             s += a * pNoise2(p);
             p = rot * p * 2.03 + vec2(11.7, 23.4);
             a *= 0.5;
           }
           return s;
         }

         // Returns vec2(organicAlpha, normalizedDepth) with domain-warped ragged organic edges
         vec2 computePuddleField(vec3 wPos, vec2 localUv) {
           vec2 d = (localUv - 0.5) * 2.0;
           float rad = length(d);

           vec2 wp = wPos.xz;
           vec2 warp = vec2(
             pFbm2(wp * 1.45 + vec2(3.1, 7.2)) - 0.5,
             pFbm2(wp * 1.45 + vec2(11.4, 2.9)) - 0.5
           ) * 0.42;
           vec2 wWarped = wp + warp;

           float nMacro = pFbm2(wWarped * 1.35 + vec2(2.3, 6.1));
           float nMid   = pFbm2(wWarped * 3.80 + vec2(9.4, 1.8));
           float nFine  = pNoise2(wp * 12.0 + vec2(4.7, 13.1));

           float boundary = 1.0 - smoothstep(0.24, 0.96, rad);
           float shapeField = boundary * 0.78 + (nMacro - 0.46) * 0.68 + (nMid - 0.5) * 0.36 + (nFine - 0.5) * 0.16;
           float mask = smoothstep(0.26, 0.48, shapeField) * smoothstep(0.98, 0.80, rad);
           float depth = clamp((shapeField - 0.28) * 2.2, 0.0, 1.0);
           return vec2(mask, depth);
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 pfCol = computePuddleField(vPuddleWorldPos, vPuddleUv);
         float siltNoise = pFbm2(vPuddleWorldPos.xz * 4.2 + vec2(5.1, 8.9));
         // Ultra-dark nocturnal water core — reads as deep wet water, never grey/beige mud
         diffuseColor.rgb *= mix(0.65, 0.30, pfCol.y) * (0.85 + 0.30 * siltNoise);
        `
      )
      .replace(
        '#include <alphamap_fragment>',
        `
         vec2 pfAlpha = computePuddleField(vPuddleWorldPos, vPuddleUv);
         vec3 pViewDirW = normalize(cameraPosition - vPuddleWorldPos);
         float pNdotV = clamp(pViewDirW.y, 0.0, 1.0);
         float pFres = pow(1.0 - pNdotV, 2.6);
         // Steep look-down: semi-translucent dark wet water; grazing angle: calm reflective depth with soft edge fade
         float edgeFade = smoothstep(0.0, 0.45, pfAlpha.y);
         float depthOpacity = mix(0.42, 0.76, pfAlpha.y);
         float viewOpacity = mix(depthOpacity, 0.90, pFres * (0.35 + 0.65 * edgeFade));
         #ifdef USE_ALPHAMAP
           float mapA = texture2D(alphaMap, vPuddleUv).g;
           diffuseColor.a *= pfAlpha.x * smoothstep(0.06, 0.42, mapA) * viewOpacity;
         #else
           diffuseColor.a *= pfAlpha.x * viewOpacity;
         #endif
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
         float roughnessFactor = roughness;
         vec2 pfRgh = computePuddleField(vPuddleWorldPos, vPuddleUv);
         float breeze = pFbm2(vPuddleWorldPos.xz * 1.85 + vec2(14.2, 3.6));
         // Calm glossy water without white glare: ~0.18..0.22 in core, softening to ~0.25..0.28 at puddle edges
         float puddleRough = mix(0.275, 0.185, pfRgh.y) + (breeze - 0.5) * 0.036;
         roughnessFactor *= clamp(puddleRough, 0.18, 0.285);
        `
      );
  };

  const unitGeo = new THREE.PlaneGeometry(2, 2);
  unitGeo.rotateX(-Math.PI / 2);

  for (const p of PUDDLE_SPOTS) {
    const mesh = new THREE.Mesh(unitGeo, puddleMat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.rot;
    mesh.scale.set(p.rx, 1, p.rz);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  return { group, puddleMat };
}
