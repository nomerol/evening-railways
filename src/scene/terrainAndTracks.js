import * as THREE from 'three';
import {
  TRACK_LENGTH,
  TRACK_GAUGE,
  TRACK_CENTERS,
  EMBANKMENT_TOP_Y,
  SLEEPER_SPACING,
  PUDDLE_SPOTS,
  SCENE_BG_COLOR,
} from '../config/constants.js';
import { mulberry32, smoothstep } from '../utils/noise.js';

export function getBallastEdgeCenterX(z, side) {
  const phaseA = side > 0 ? 0.8 : -1.1;
  const phaseB = side > 0 ? -0.5 : 1.3;
  return 5.65 + Math.sin(z * 0.24 + phaseA) * 0.42 + Math.sin(z * 0.63 + phaseB) * 0.22;
}

export function getEmbankmentHeight(x, z) {
  const ax = Math.abs(x);
  let h = 0;

  if (ax <= 3.75) {
    h = EMBANKMENT_TOP_Y;
    // Shallow drainage trough between tracks (междупутье)
    const centerDip = Math.exp(-(x * x) / 0.85) * 0.075;
    h -= centerDip;
  } else if (ax < 6.85) {
    const t = smoothstep(3.75, 6.85, ax);
    h = EMBANKMENT_TOP_Y * (1 - t);
  } else {
    // Organic roadside drainage ditches + gentle rolling terrain & earth hummocks (кочки)
    const ditchWave = Math.sin(z * 0.09 + (x > 0 ? 1.1 : -0.7)) * 0.55;
    const ditchCenter = 8.4 + ditchWave;
    const ditch = Math.exp(-Math.pow(ax - ditchCenter, 2) / 2.6) * 0.34;

    const outerMask = smoothstep(6.85, 11.5, ax);
    const rolling =
      (Math.sin(x * 0.14 + z * 0.09) * 0.24 +
        Math.cos(z * 0.13 - x * 0.11 + 1.3) * 0.20 +
        Math.sin(x * 0.31 - z * 0.22) * 0.11) *
      outerMask;

    // Smaller natural bumps / earth hummocks along the embankment skirts
    const hummocks =
      Math.max(0, Math.sin(x * 0.72 + z * 0.58) * Math.cos(z * 0.64 - x * 0.49)) *
      0.16 *
      smoothstep(6.6, 8.8, ax);

    // Gentle distant embankment rise out in the far mist
    const farRise = smoothstep(24.0, 95.0, ax) * (0.45 + 0.35 * Math.sin(z * 0.045 + x * 0.03));

    h = -ditch + rolling + hummocks + farRise;
  }

  const onRail = Math.min(Math.abs(x - TRACK_CENTERS[0]), Math.abs(x - TRACK_CENTERS[1])) < 1.2;
  const jitterScale = onRail ? 0.008 : 0.032;
  h += Math.sin(x * 2.1 + z * 1.4) * Math.cos(z * 1.7 - x * 1.3) * jitterScale;
  return h;
}

function createR65RailGeometries(length) {
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.075, 0.0);
  bodyShape.lineTo(0.075, 0.0);
  bodyShape.lineTo(0.075, 0.012);
  bodyShape.lineTo(0.018, 0.032);
  bodyShape.lineTo(0.010, 0.044);
  bodyShape.lineTo(0.010, 0.128);
  bodyShape.lineTo(0.037, 0.138);
  bodyShape.lineTo(0.037, 0.168);
  bodyShape.lineTo(-0.037, 0.168);
  bodyShape.lineTo(-0.037, 0.138);
  bodyShape.lineTo(-0.010, 0.128);
  bodyShape.lineTo(-0.010, 0.044);
  bodyShape.lineTo(-0.018, 0.032);
  bodyShape.lineTo(-0.075, 0.012);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  bodyGeo.translate(0, 0, -length / 2);

  const segsX = 10;
  const segsZ = 64;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const halfW = 0.0375;
  const crownBaseY = 0.1675;
  const crownRise = 0.0135;

  for (let iz = 0; iz <= segsZ; iz++) {
    const vz = iz / segsZ;
    const z = -length / 2 + vz * length;
    for (let ix = 0; ix <= segsX; ix++) {
      const ux = ix / segsX;
      const s = ux * 2 - 1;
      const x = s * halfW;
      const y = crownBaseY + crownRise * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 3.0)), 0.55);
      const slope = -s * Math.abs(s) * 0.55;
      const nLen = Math.hypot(slope, 1.0);
      positions.push(x, y, z);
      normals.push(-slope / nLen, 1.0 / nLen, 0);
      uvs.push(ux, vz);
    }
  }

  const row = segsX + 1;
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const crownGeo = new THREE.BufferGeometry();
  crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  crownGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  crownGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  crownGeo.setIndex(indices);

  return { bodyGeo, crownGeo };
}

function createAntiTilingGroundMaterial(textures) {
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.earth.map,
    normalMap: textures.earth.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.earth.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.85,
  });

  // World-space multi-scale anti-tiling mud/dry-clay/pebbles shader + radial world-edge fade
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHorizonFadeColor = { value: new THREE.Color(SCENE_BG_COLOR) };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundWorldPos;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 gwPos = modelMatrix * vec4(transformed, 1.0);
         vGroundWorldPos = gwPos.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vGroundWorldPos;
         uniform vec3 uHorizonFadeColor;

         float gHash2(vec2 p) {
           p = fract(p * vec2(123.34, 456.21));
           p += dot(p, p + 45.32);
           return fract(p.x * p.y);
         }

         float gNoise2(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           float a = gHash2(i);
           float b = gHash2(i + vec2(1.0, 0.0));
           float c = gHash2(i + vec2(0.0, 1.0));
           float d = gHash2(i + vec2(1.0, 1.0));
           return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
         }

         float gFbm2(vec2 p) {
           float s = 0.0;
           float a = 0.5;
           mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
           for (int i = 0; i < 4; i++) {
             s += a * gNoise2(p);
             p = rot * p * 2.03 + vec2(17.1, 31.7);
             a *= 0.5;
           }
           return s;
         }`
      )
      .replace(
        '#include <map_fragment>',
        `
         vec2 wp = vGroundWorldPos.xz;
         // 3 rotated world-space projections at non-harmonic scales eliminate any visible tiling
         vec2 uvMacro = wp * 0.042 + vec2(3.1, 7.4);
         vec2 uvMid   = mat2(0.798, -0.602, 0.602, 0.798) * wp * 0.145 + vec2(11.3, 2.7);
         vec2 uvMicro = mat2(0.920,  0.391, -0.391, 0.920) * wp * 0.44 + vec2(5.9, 19.2);

         float nMacro = gFbm2(wp * 0.085);
         float nMid   = gFbm2(wp * 0.31 + vec2(9.2, 4.7));
         float nPebble = gNoise2(wp * 4.6) * gNoise2(wp * 9.3 + vec2(4.1, 7.8));

         vec3 tA = texture2D(map, uvMid).rgb;
         vec3 tB = texture2D(map, uvMacro).rgb;
         vec3 tC = texture2D(map, uvMicro).rgb;
         vec3 baseTex = mix(mix(tA, tB, nMacro * 0.58), tC, 0.28);

         // Wetness concentrates naturally inside ditches/depressions & organic damp blotches
         float lowReliefWet = smoothstep(0.08, -0.26, vGroundWorldPos.y);
         float wetMask = clamp(smoothstep(0.46, 0.74, nMacro * 0.68 + nMid * 0.32) + lowReliefWet * 0.65, 0.0, 1.0);

         // Wet dark mud vs dry earthy clay + occasional lighter micro pebbles
         vec3 wetMudCol = baseTex * vec3(0.44, 0.47, 0.52);
         vec3 dryClayCol = baseTex * vec3(1.18, 1.08, 0.92) + vec3(0.015, 0.012, 0.008) * nMid;
         vec3 earthCol = mix(dryClayCol, wetMudCol, wetMask);
         earthCol += vec3(0.055, 0.052, 0.048) * smoothstep(0.58, 0.86, nPebble);

         diffuseColor.rgb *= earthCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
         float roughnessFactor = roughness;
         vec2 rWp = vGroundWorldPos.xz;
         float rMacro = gFbm2(rWp * 0.085);
         float rMid   = gFbm2(rWp * 0.31 + vec2(9.2, 4.7));
         float rLow   = smoothstep(0.08, -0.26, vGroundWorldPos.y);
         float rWet   = clamp(smoothstep(0.46, 0.74, rMacro * 0.68 + rMid * 0.32) + rLow * 0.65, 0.0, 1.0);
         float rPebble = smoothstep(0.60, 0.86, gNoise2(rWp * 4.6) * gNoise2(rWp * 9.3 + vec2(4.1, 7.8)));

         // Wet dark mud: glossy 0.26..0.40; dry soil/clay: matte 0.86..0.96
         float mudRough = mix(0.93, 0.29, rWet) + (rMid - 0.5) * 0.10 - rPebble * 0.14;
         roughnessFactor *= clamp(mudRough, 0.24, 0.96);
        `
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
         // Radial world-edge fade ensures zero cutoff seam even at minimum fog slider
         float radialFade = smoothstep(140.0, 248.0, length(vGroundWorldPos.xz));
         gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonFadeColor, radialFade);`
      );
  };

  return groundMat;
}

export function createTerrainAndTracks(textures) {
  const group = new THREE.Group();
  const rand = mulberry32(707);

  // 1. Seamless 540x540 m Terrain with Non-Uniform Vertex Density (high detail near tracks, huge horizon radius)
  const worldSize = 540;
  const halfWorld = worldSize * 0.5;
  const groundGeo = new THREE.PlaneGeometry(2, 2, 168, 168);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const nx = gPos.getX(i); // -1..1
    const nz = gPos.getZ(i); // -1..1
    // Cubic warp: densely packed vertices inside +-30 m, stretching smoothly to +-270 m
    const x = nx * (0.20 + 0.80 * nx * nx) * halfWorld;
    const z = nz * (0.20 + 0.80 * nz * nz) * halfWorld;
    let y = getEmbankmentHeight(x, z);
    if (Math.abs(x) < 7.45 && Math.abs(z) < TRACK_LENGTH * 0.5 + 6.5) {
      y -= 0.06;
    }
    gPos.setXYZ(i, x, y, z);
  }
  groundGeo.computeVertexNormals();

  const groundMat = createAntiTilingGroundMaterial(textures);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2. Sculpted Crushed-Stone Ballast Embankment with Ragged FBM Transition into World-Space Mud
  const ballastLen = TRACK_LENGTH + 14;
  const ballastGeo = new THREE.PlaneGeometry(15.6, ballastLen, 108, 176);
  ballastGeo.rotateX(-Math.PI / 2);
  const bPos = ballastGeo.attributes.position;
  const bColors = new Float32Array(bPos.count * 3);

  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const z = bPos.getZ(i);
    let y = getEmbankmentHeight(x, z);

    // Smoothly seat outer ballast edge flush onto groundMesh where gravelWeight is already 0
    const edgeTuck = smoothstep(7.35, 7.80, Math.abs(x));
    y -= edgeTuck * 0.015;

    let puddleWet = 0;
    const wetWarpA = Math.sin(x * 2.7 + z * 1.9) * 0.16 + Math.cos(z * 3.1 - x * 2.3) * 0.12;
    const wetWarpB = Math.sin(x * 5.3 - z * 4.7) * 0.08;
    for (const p of PUDDLE_SPOTS) {
      const ca = Math.cos(-p.rot);
      const sa = Math.sin(-p.rot);
      const rx = (x - p.x) * ca - (z - p.z) * sa;
      const rz = (x - p.x) * sa + (z - p.z) * ca;
      const dx = rx / (p.rx * 1.32);
      const dz = rz / (p.rz * 1.32);
      const d2 = dx * dx + dz * dz + wetWarpA + wetWarpB;
      if (d2 < 1.0) {
        puddleWet = Math.max(puddleWet, smoothstep(1.0, 0.18, d2));
        if (d2 < 0.78) {
          y = Math.min(y, p.y - 0.022 * (1 - d2 / 0.78));
        }
      }
    }
    bPos.setY(i, y);

    const dTrack = Math.min(Math.abs(x - TRACK_CENTERS[0]), Math.abs(x - TRACK_CENTERS[1]));
    const trackGrime = smoothstep(1.3, 0.0, dTrack) * 0.28;
    const shade = Math.max(0.22, 1.0 - trackGrime - puddleWet * 0.62);

    bColors[i * 3]     = shade * (1.0 + trackGrime * 0.18 - puddleWet * 0.08);
    bColors[i * 3 + 1] = shade * (1.0 - trackGrime * 0.04);
    bColors[i * 3 + 2] = shade * (1.0 - trackGrime * 0.14 + puddleWet * 0.10);
  }
  ballastGeo.setAttribute('color', new THREE.BufferAttribute(bColors, 3));
  ballastGeo.computeVertexNormals();

  // Adjust repeat proportionally to embankment width & extended length
  textures.ballast.map.repeat.set(8, Math.round(ballastLen * 0.52));
  textures.ballast.normalMap.repeat.set(8, Math.round(ballastLen * 0.52));
  textures.ballast.roughnessMap.repeat.set(8, Math.round(ballastLen * 0.52));

  const ballastMat = new THREE.MeshStandardMaterial({
    map: textures.ballast.map,
    normalMap: textures.ballast.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: textures.ballast.roughnessMap,
    roughness: 0.94,
    metalness: 0.05,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Seamless noisy FBM transition from crushed ballast gravel into identical world-space mud shader!
  ballastMat.onBeforeCompile = (shader) => {
    shader.uniforms.uEarthMap = { value: textures.earth.map };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBallastWorldPos;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vBallastWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vBallastWorldPos;
         uniform sampler2D uEarthMap;

         float bHash2(vec2 p) {
           p = fract(p * vec2(123.34, 456.21));
           p += dot(p, p + 45.32);
           return fract(p.x * p.y);
         }
         float bNoise2(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(bHash2(i), bHash2(i + vec2(1.0, 0.0)), f.x),
             mix(bHash2(i + vec2(0.0, 1.0)), bHash2(i + vec2(1.0, 1.0)), f.x),
             f.y
           );
         }
         float bFbm2(vec2 p) {
           float s = 0.0;
           float a = 0.5;
           mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
           for (int i = 0; i < 4; i++) {
             s += a * bNoise2(p);
             p = rot * p * 2.03 + vec2(17.1, 31.7);
             a *= 0.5;
           }
           return s;
         }
         float computeGravelWeight(vec2 wp) {
           float phaseA = wp.x > 0.0 ? 0.8 : -1.1;
           float phaseB = wp.x > 0.0 ? -0.5 : 1.3;
           float waveEdge = sin(wp.y * 0.24 + phaseA) * 0.42 + sin(wp.y * 0.63 + phaseB) * 0.22;
           float fbmEdge  = (bFbm2(wp * 0.34) - 0.5) * 1.95 + (bFbm2(wp * 1.25) - 0.5) * 0.68;
           float edgeX = 5.65 + waveEdge + fbmEdge;
           return smoothstep(edgeX + 0.82, edgeX - 0.52, abs(wp.x));
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 bWp = vBallastWorldPos.xz;
         float gravelW = computeGravelWeight(bWp);

         // Identical world-space anti-tiling mud/dry-clay synthesis for 100% invisible edge blend!
         vec2 uvMacro = bWp * 0.042 + vec2(3.1, 7.4);
         vec2 uvMid   = mat2(0.798, -0.602, 0.602, 0.798) * bWp * 0.145 + vec2(11.3, 2.7);
         vec2 uvMicro = mat2(0.920,  0.391, -0.391, 0.920) * bWp * 0.44 + vec2(5.9, 19.2);

         float nMacro = bFbm2(bWp * 0.085);
         float nMid   = bFbm2(bWp * 0.31 + vec2(9.2, 4.7));
         float nPebble = bNoise2(bWp * 4.6) * bNoise2(bWp * 9.3 + vec2(4.1, 7.8));

         vec3 tA = texture2D(uEarthMap, uvMid).rgb;
         vec3 tB = texture2D(uEarthMap, uvMacro).rgb;
         vec3 tC = texture2D(uEarthMap, uvMicro).rgb;
         vec3 baseEarth = mix(mix(tA, tB, nMacro * 0.58), tC, 0.28);

         float lowWet = smoothstep(0.14, -0.22, vBallastWorldPos.y);
         float wetMask = clamp(smoothstep(0.46, 0.74, nMacro * 0.68 + nMid * 0.32) + lowWet * 0.65, 0.0, 1.0);
         vec3 wetMudCol  = baseEarth * vec3(0.44, 0.47, 0.52);
         vec3 dryClayCol = baseEarth * vec3(1.18, 1.08, 0.92) + vec3(0.015, 0.012, 0.008) * nMid;
         vec3 earthCol = mix(dryClayCol, wetMudCol, wetMask);
         earthCol += vec3(0.055, 0.052, 0.048) * smoothstep(0.58, 0.86, nPebble);

         // Dark damp seepage rim along the ragged ballast-mud transition band
         float dampBorder = gravelW * (1.0 - gravelW) * 4.0 * smoothstep(0.32, 0.78, nMid);
         vec3 blended = mix(earthCol, diffuseColor.rgb, gravelW);
         blended *= (1.0 - dampBorder * 0.36);

         diffuseColor.rgb = blended;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         vec2 brWp = vBallastWorldPos.xz;
         float brW = computeGravelWeight(brWp);
         float brMacro = bFbm2(brWp * 0.085);
         float brMid   = bFbm2(brWp * 0.31 + vec2(9.2, 4.7));
         float brLow   = smoothstep(0.14, -0.22, vBallastWorldPos.y);
         float brWet   = clamp(smoothstep(0.46, 0.74, brMacro * 0.68 + brMid * 0.32) + brLow * 0.65, 0.0, 1.0);
         float brRim   = brW * (1.0 - brW) * 4.0 * smoothstep(0.35, 0.78, brMid);
         float earthRough = clamp(mix(0.93, 0.29, brWet) + (brMid - 0.5) * 0.10, 0.24, 0.96);
         roughnessFactor = mix(earthRough, roughnessFactor, brW) - brRim * 0.22;
         roughnessFactor = clamp(roughnessFactor, 0.24, 0.98);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 smoothBaseN = normal;
         #include <normal_fragment_maps>
         normal = normalize(mix(smoothBaseN, normal, computeGravelWeight(vBallastWorldPos.xz)));`
      );
  };

  const ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
  ballastMesh.receiveShadow = true;
  group.add(ballastMesh);

  // 3. Sleepers (InstancedMesh with metric wood grain, authentic end-grain, edge chipping & ballast dampness)
  const sleeperCountPerTrack = Math.floor(TRACK_LENGTH / SLEEPER_SPACING);
  const totalSleepers = sleeperCountPerTrack * TRACK_CENTERS.length;

  const sleeperGeo = new THREE.BoxGeometry(2.72, 0.16, 0.24);
  const sleeperMat = new THREE.MeshStandardMaterial({
    map: textures.sleeper.map,
    roughnessMap: textures.sleeper.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 0.42,
  });

  sleeperMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSleeperNormalMap = { value: textures.sleeper.normalMap };
    shader.uniforms.uSleeperEndMap = { value: textures.sleeperEnd.map };
    shader.uniforms.uSleeperEndNormalMap = { value: textures.sleeperEnd.normalMap };
    shader.uniforms.uSleeperEndRoughMap = { value: textures.sleeperEnd.roughnessMap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSlLocalPos;
         varying vec3 vSlLocalNormal;
         varying vec3 vSlWorldPos;
         varying vec2 vSlLongUv;
         varying vec2 vSlEndUv;
         varying vec2 vSlFlip;
         varying vec3 vSlViewX;
         varying vec3 vSlViewY;
         varying vec3 vSlViewZ;

         // Evaluated strictly once per vertex (never hashed in fragment shader -> zero ULP flicker!)
         float slVertHash(vec2 p) {
           p = fract(p * vec2(127.1, 311.7));
           p += dot(p, p + 34.5);
           return fract(p.x * p.y);
         }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         mat4 slObjToView = modelViewMatrix;
         vec2 slInstKey = vec2(0.0);
         #ifdef USE_INSTANCING
           slObjToView = modelViewMatrix * instanceMatrix;
           slInstKey = floor(instanceMatrix[3].xz * 100.0 + 0.5) * 0.01;
           vSlWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
         #else
           vSlWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         #endif

         float rA = slVertHash(slInstKey * 1.37 + vec2(4.1, 9.2));
         float rB = slVertHash(slInstKey * 2.13 + vec2(11.7, 2.8));
         float flipU = rA > 0.5 ? -1.0 : 1.0;
         float flipV = rB > 0.5 ? -1.0 : 1.0;
         vec2 uvShift = vec2(rA, rB);

         // Smooth linear metric UVs per face -> exact hardware dFdx/dFdy mipmaps & 8x anisotropy
         if (abs(objectNormal.y) > 0.5) {
           vSlLongUv = vec2(transformed.x * 0.42 * flipU, transformed.z * 2.15 * flipV) + uvShift;
         } else {
           vSlLongUv = vec2(transformed.x * 0.42 * flipU, transformed.y * 2.45 * flipV) + uvShift + vec2(0.37, 0.21);
         }
         vSlEndUv = vec2((transformed.z / 0.24 + 0.5) * flipU, (transformed.y / 0.16 + 0.5) * flipV) + vec2(rA * 0.10, rB * 0.10);
         vSlFlip = vec2(flipU, flipV);

         vSlLocalPos = transformed;
         vSlLocalNormal = objectNormal;
         vSlViewX = normalize(mat3(slObjToView) * vec3(1.0, 0.0, 0.0));
         vSlViewY = normalize(mat3(slObjToView) * vec3(0.0, 1.0, 0.0));
         vSlViewZ = normalize(mat3(slObjToView) * vec3(0.0, 0.0, 1.0));`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D uSleeperNormalMap;
         uniform sampler2D uSleeperEndMap;
         uniform sampler2D uSleeperEndNormalMap;
         uniform sampler2D uSleeperEndRoughMap;
         varying vec3 vSlLocalPos;
         varying vec3 vSlLocalNormal;
         varying vec3 vSlWorldPos;
         varying vec2 vSlLongUv;
         varying vec2 vSlEndUv;
         varying vec2 vSlFlip;
         varying vec3 vSlViewX;
         varying vec3 vSlViewY;
         varying vec3 vSlViewZ;

         float slHash2(vec2 p) {
           p = fract(p * vec2(127.1, 311.7));
           p += dot(p, p + 34.5);
           return fract(p.x * p.y);
         }
         float slNoise2(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(slHash2(i), slHash2(i + vec2(1.0, 0.0)), f.x),
             mix(slHash2(i + vec2(0.0, 1.0)), slHash2(i + vec2(1.0, 1.0)), f.x),
             f.y
           );
         }

         // Strictly low-frequency smooth world-space dampness & gentle edge wear (zero shimmer!)
         float getSleeperEdgeWear(vec3 lPos, vec3 wPos) {
           float topEdgeZ = smoothstep(0.098, 0.12, abs(lPos.z)) * smoothstep(0.056, 0.08, lPos.y);
           float endRim = smoothstep(1.325, 1.36, abs(lPos.x));
           float rim = max(topEdgeZ, endRim * 0.72);
           float nWear = slNoise2(vec2(wPos.x * 3.8, wPos.z * 3.8));
           return rim * smoothstep(0.45, 0.82, nWear);
         }

         float getSleeperBallastDamp(vec3 lPos, vec3 wPos) {
           float wick = slNoise2(wPos.xz * 2.2 + vec2(1.7, 5.3));
           float baseDamp = smoothstep(-0.015, -0.078, lPos.y + (wick - 0.5) * 0.036);
           float macroWet = slNoise2(wPos.xz * 0.35 + vec2(3.1, 7.4));
           return clamp(baseDamp * (0.68 + 0.32 * macroWet), 0.0, 1.0);
         }`
      )
      .replace(
        '#include <map_fragment>',
        `
         vec3 slN = normalize(vSlLocalNormal);
         float endMask = smoothstep(0.55, 0.85, abs(slN.x));

         vec3 longCol = texture2D(map, vSlLongUv).rgb;
         vec3 endCol  = texture2D(uSleeperEndMap, vSlEndUv).rgb;
         vec3 woodCol = mix(longCol, endCol, endMask);

         // Subtle weathered lighter edge wear / splinters along chamfered edges
         float edgeWear = getSleeperEdgeWear(vSlLocalPos, vSlWorldPos);
         woodCol = mix(woodCol, woodCol * vec3(1.18, 1.15, 1.10) + vec3(0.004, 0.0035, 0.003), edgeWear * 0.55);

         // Capillary damp darkening strictly near lower ballast contact (sides remain readable!)
         float ballastDamp = getSleeperBallastDamp(vSlLocalPos, vSlWorldPos);
         woodCol *= mix(vec3(1.0), vec3(0.60, 0.61, 0.64), ballastDamp * 0.72);

         // Subtle dark oil/rust grime under tie plates (|x| ~ 0.76)
         float underPlate = smoothstep(0.24, 0.08, abs(abs(vSlLocalPos.x) - 0.76)) * smoothstep(0.02, 0.08, vSlLocalPos.y);
         woodCol *= (1.0 - underPlate * 0.24);

         diffuseColor.rgb *= woodCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
         float roughnessFactor = roughness;
         vec3 slRN = normalize(vSlLocalNormal);
         float slREnd = smoothstep(0.55, 0.85, abs(slRN.x));
         float longRough = texture2D(roughnessMap, vSlLongUv).g;
         float endRough  = texture2D(uSleeperEndRoughMap, vSlEndUv).g;
         float baseWoodRough = mix(longRough, endRough, slREnd);
         float rDamp = getSleeperBallastDamp(vSlLocalPos, vSlWorldPos);
         float rWear = getSleeperEdgeWear(vSlLocalPos, vSlWorldPos);
         float finalRough = mix(baseWoodRough, 0.62, rDamp * 0.52) + rWear * 0.05;
         roughnessFactor *= clamp(finalRough, 0.58, 0.96);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
         #include <normal_fragment_maps>
         {
           vec3 slNN = normalize(vSlLocalNormal);
           vec3 mapLongN = texture2D(uSleeperNormalMap, vSlLongUv).xyz * 2.0 - 1.0;
           vec3 mapEndN  = texture2D(uSleeperEndNormalMap, vSlEndUv).xyz * 2.0 - 1.0;
           float nStr = 1.05;

           vec3 nLocal;
           if (abs(slNN.y) > 0.5) {
             nLocal = normalize(vec3(mapLongN.x * vSlFlip.x * nStr, sign(slNN.y) * max(mapLongN.z, 0.25), mapLongN.y * vSlFlip.y * nStr));
           } else if (abs(slNN.z) > 0.5) {
             nLocal = normalize(vec3(mapLongN.x * vSlFlip.x * nStr, mapLongN.y * vSlFlip.y * nStr, sign(slNN.z) * max(mapLongN.z, 0.25)));
           } else {
             nLocal = normalize(vec3(sign(slNN.x) * max(mapEndN.z, 0.25), mapEndN.y * vSlFlip.y * 0.85, mapEndN.x * vSlFlip.x * 0.85));
           }

           // Soft micro-chamfer edge rounding so box corners catch gentle rim light naturally
           float bevelX = smoothstep(1.338, 1.36, abs(vSlLocalPos.x));
           float bevelY = smoothstep(0.064, 0.08, abs(vSlLocalPos.y));
           float bevelZ = smoothstep(0.104, 0.12, abs(vSlLocalPos.z));
           float edgeAmt = max(bevelY * bevelZ, max(bevelX * bevelY, bevelX * bevelZ));
           if (edgeAmt > 0.01) {
             vec3 outward = normalize(vec3(
               sign(vSlLocalPos.x) * bevelX,
               sign(vSlLocalPos.y) * bevelY,
               sign(vSlLocalPos.z) * bevelZ
             ) + vec3(0.0001));
             nLocal = normalize(mix(nLocal, outward, edgeAmt * 0.42));
           }

           vec3 viewN = nLocal.x * normalize(vSlViewX) + nLocal.y * normalize(vSlViewY) + nLocal.z * normalize(vSlViewZ);
           normal = normalize(viewN) * (gl_FrontFacing ? 1.0 : -1.0);
         }
        `
      );
  };

  const sleepersInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, totalSleepers);
  sleepersInst.castShadow = true;
  sleepersInst.receiveShadow = true;

  // 4. Tie Plates & Spikes/Bolts (InstancedMesh — dark matte corroded iron, zero pinpoint glints)
  const plateGeo = new THREE.BoxGeometry(0.32, 0.022, 0.21);
  const fastenMat = new THREE.MeshStandardMaterial({
    color: '#34241e',
    map: textures.railRust.map,
    roughnessMap: textures.railRust.roughnessMap,
    roughness: 0.94,
    metalness: 0.24,
    envMapIntensity: 0.24,
  });
  const platesInst = new THREE.InstancedMesh(plateGeo, fastenMat, totalSleepers * 2);
  platesInst.receiveShadow = true;

  const spikeGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.045, 6);
  const spikesInst = new THREE.InstancedMesh(spikeGeo, fastenMat, totalSleepers * 4);
  spikesInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let sIdx = 0;
  let pIdx = 0;
  let kIdx = 0;

  const sleeperTopY = EMBANKMENT_TOP_Y + 0.075;
  const halfGauge = TRACK_GAUGE / 2;

  for (const tx of TRACK_CENTERS) {
    for (let i = 0; i < sleeperCountPerTrack; i++) {
      const zBase = -TRACK_LENGTH / 2 + (i + 0.5) * SLEEPER_SPACING;
      // Modest natural shifts/rotations anchored strictly so sleepers NEVER clip tie plates or inter-track puddles
      const jitterX = (rand() - 0.5) * 0.056;
      const jitterZ = (rand() - 0.5) * 0.014;
      const z = zBase + jitterZ;
      const yawJitter = (rand() - 0.5) * 0.014;
      const flip180 = rand() > 0.5 ? Math.PI : 0;
      const pitchJitter = (rand() - 0.5) * 0.0025;
      const scaleX = 0.985 + rand() * 0.030;
      const scaleY = 0.985 + rand() * 0.030;
      const scaleZ = 0.955 + rand() * 0.090;
      // Anchor top surface flush underneath tie plates (zero upward clipping, zero floating air gap!)
      const topOffset = -rand() * 0.0015;

      dummy.position.set(tx + jitterX, sleeperTopY - 0.08 * scaleY + topOffset, z);
      dummy.rotation.set(pitchJitter, yawJitter + flip180, 0);
      dummy.scale.set(scaleX, scaleY, scaleZ);
      dummy.updateMatrix();
      sleepersInst.setMatrixAt(sIdx, dummy.matrix);

      // Rich per-sleeper aging palette: dark tarry creosote, weathered grey-brown, damp earthy timber
      const woodType = rand();
      let rTint, gTint, bTint;
      if (woodType < 0.34) {
        const lum = 0.62 + rand() * 0.24;
        rTint = lum * (0.96 + rand() * 0.07);
        gTint = lum * (0.92 + rand() * 0.05);
        bTint = lum * (0.88 + rand() * 0.05);
      } else if (woodType < 0.68) {
        const lum = 0.80 + rand() * 0.28;
        rTint = lum * (0.97 + rand() * 0.05);
        gTint = lum * (0.98 + rand() * 0.05);
        bTint = lum * (0.99 + rand() * 0.05);
      } else {
        const lum = 0.72 + rand() * 0.26;
        rTint = lum * (1.06 + rand() * 0.07);
        gTint = lum * (0.94 + rand() * 0.05);
        bTint = lum * (0.84 + rand() * 0.05);
      }
      colorTmp.setRGB(rTint, gTint, bTint);
      sleepersInst.setColorAt(sIdx, colorTmp);
      sIdx++;

      for (const side of [-1, 1]) {
        const rx = tx + side * halfGauge;
        dummy.position.set(rx, sleeperTopY + 0.011, z);
        dummy.rotation.set(0, yawJitter * 0.45, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        platesInst.setMatrixAt(pIdx, dummy.matrix);

        const pLum = 0.74 + rand() * 0.36;
        colorTmp.setRGB(pLum * (1.02 + rand() * 0.10), pLum * 0.90, pLum * 0.84);
        platesInst.setColorAt(pIdx, colorTmp);
        pIdx++;

        // Spikes seated cleanly outside the +-0.075 m rail foot, inside the +-0.16 m tie plate
        for (const bSide of [-0.106, 0.106]) {
          dummy.position.set(rx + bSide, sleeperTopY + 0.028, z + (bSide > 0 ? 0.042 : -0.042));
          dummy.rotation.set(0, rand() * Math.PI, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          spikesInst.setMatrixAt(kIdx, dummy.matrix);

          const kLum = 0.70 + rand() * 0.34;
          colorTmp.setRGB(kLum * 1.05, kLum * 0.90, kLum * 0.85);
          spikesInst.setColorAt(kIdx, colorTmp);
          kIdx++;
        }
      }
    }
  }
  sleepersInst.instanceMatrix.needsUpdate = true;
  sleepersInst.instanceColor.needsUpdate = true;
  platesInst.instanceMatrix.needsUpdate = true;
  platesInst.instanceColor.needsUpdate = true;
  spikesInst.instanceMatrix.needsUpdate = true;
  spikesInst.instanceColor.needsUpdate = true;
  group.add(sleepersInst, platesInst, spikesInst);

  // 5. Dual-Material R65 Rails (World-Space Triplanar Dark Rust/Oil Web & Foot + Controlled Satin Crown)
  const { bodyGeo, crownGeo } = createR65RailGeometries(TRACK_LENGTH + 10);
  const railBodyMat = new THREE.MeshStandardMaterial({
    map: textures.railRust.map,
    roughness: 1.0,
    metalness: 0.30,
    envMapIntensity: 0.40,
  });

  railBodyMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRailWorldPos;
         varying vec3 vRailWorldNormal;
         varying vec3 vRailLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 rwPos = modelMatrix * vec4(transformed, 1.0);
         vRailWorldPos = rwPos.xyz;
         vRailWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
         vRailLocalPos = transformed;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRailWorldPos;
         varying vec3 vRailWorldNormal;
         varying vec3 vRailLocalPos;

         float rHash3(vec3 p) {
           p = fract(p * vec3(127.1, 311.7, 74.7));
           p += dot(p, p.yzx + 19.19);
           return fract((p.x + p.y) * p.z);
         }
         float rNoise3(vec3 p) {
           vec3 i = floor(p);
           vec3 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           float n000 = rHash3(i + vec3(0.0, 0.0, 0.0));
           float n100 = rHash3(i + vec3(1.0, 0.0, 0.0));
           float n010 = rHash3(i + vec3(0.0, 1.0, 0.0));
           float n110 = rHash3(i + vec3(1.0, 1.0, 0.0));
           float n001 = rHash3(i + vec3(0.0, 0.0, 1.0));
           float n101 = rHash3(i + vec3(1.0, 0.0, 1.0));
           float n011 = rHash3(i + vec3(0.0, 1.0, 1.0));
           float n111 = rHash3(i + vec3(1.0, 1.0, 1.0));
           float nx00 = mix(n000, n100, f.x);
           float nx10 = mix(n010, n110, f.x);
           float nx01 = mix(n001, n101, f.x);
           float nx11 = mix(n011, n111, f.x);
           return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
         }
         float rFbm3(vec3 p) {
           float s = 0.0;
           float a = 0.5;
           for (int i = 0; i < 3; i++) {
             s += a * rNoise3(p);
             p = p * 2.07 + vec3(13.1, 27.3, 19.7);
             a *= 0.5;
           }
           return s;
         }
         float rBumpHeight(vec3 wp) {
           return rFbm3(wp * 20.0) * 0.55 + rNoise3(wp * 54.0) * 0.45;
         }`
      )
      .replace(
        '#include <map_fragment>',
        `
         vec3 rnAbs = pow(abs(normalize(vRailWorldNormal)), vec3(4.0));
         vec3 rwTri = rnAbs / max(rnAbs.x + rnAbs.y + rnAbs.z, 0.0001);

         // Crisp fine-grained world-space triplanar rust projection (zero UV stretching or blurry camo)
         float rScale = 4.4;
         vec3 triX = texture2D(map, vRailWorldPos.zy * rScale).rgb;
         vec3 triY = texture2D(map, vRailWorldPos.xz * rScale).rgb;
         vec3 triZ = texture2D(map, vRailWorldPos.xy * rScale).rgb;
         vec3 triRust = triX * rwTri.x + triY * rwTri.y + triZ * rwTri.z;

         float macroPatch = rFbm3(vRailWorldPos * 4.2);
         float midFlake   = rFbm3(vRailWorldPos * 14.5 + vec3(4.2, 1.7, 9.3));
         float microGrit  = rNoise3(vRailWorldPos * 46.0);

         // Oily dark grease & brake-dust film gathers inside the web hollow and lower foot fillet
         float webHollow = smoothstep(0.044, 0.011, abs(vRailLocalPos.x)) * smoothstep(0.15, 0.025, vRailLocalPos.y);
         float footZone  = smoothstep(0.042, 0.006, vRailLocalPos.y);
         float oilNoise  = rFbm3(vRailWorldPos * 6.5 + vec3(11.3, 2.9, 6.1));
         float oilFilm   = clamp(smoothstep(0.40, 0.74, oilNoise + webHollow * 0.38 + footZone * 0.24), 0.0, 1.0);
         float patinaMask = clamp(smoothstep(0.36, 0.72, macroPatch * 0.62 + midFlake * 0.38), 0.0, 1.0);

         // Deep nocturnal dark oxide vs charcoal mill-scale patina vs oily grime (muted, not orange camo)
         vec3 rustCol   = triRust * vec3(0.86, 0.70, 0.58) * (0.82 + midFlake * 0.36);
         vec3 patinaCol = triRust * vec3(0.34, 0.36, 0.40) + vec3(0.007, 0.008, 0.010) * (0.6 + microGrit * 0.5);
         vec3 oilCol    = triRust * vec3(0.18, 0.19, 0.21) + vec3(0.004, 0.005, 0.006);

         vec3 railCol = mix(rustCol, patinaCol, patinaMask * 0.66);
         railCol = mix(railCol, oilCol, oilFilm * 0.68);

         diffuseColor.rgb *= railCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
         float roughnessFactor = roughness;
         float rMacro = rFbm3(vRailWorldPos * 4.2);
         float rOilN  = rFbm3(vRailWorldPos * 6.5 + vec3(11.3, 2.9, 6.1));
         float rGrit  = rNoise3(vRailWorldPos * 46.0);
         float rWeb   = smoothstep(0.044, 0.011, abs(vRailLocalPos.x)) * smoothstep(0.15, 0.025, vRailLocalPos.y);
         float rOil   = clamp(smoothstep(0.40, 0.74, rOilN + rWeb * 0.38), 0.0, 1.0);
         float rVal   = mix(0.83, 0.74, rMacro * 0.7) - rOil * 0.10 + (rGrit - 0.5) * 0.05;
         roughnessFactor *= clamp(rVal, 0.65, 0.85);
        `
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
         float metalnessFactor = metalness;
         float mPat = rFbm3(vRailWorldPos * 4.2);
         float mOil = rFbm3(vRailWorldPos * 6.5 + vec3(11.3, 2.9, 6.1));
         metalnessFactor = clamp(mix(0.16, 0.40, mPat * 0.65 + mOil * 0.35), 0.15, 0.42);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
         #include <normal_fragment_maps>
         {
           vec3 wN = normalize(vRailWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
           float eps = 0.003;
           float h0 = rBumpHeight(vRailWorldPos);
           float hX = rBumpHeight(vRailWorldPos + vec3(eps, 0.0, 0.0));
           float hY = rBumpHeight(vRailWorldPos + vec3(0.0, eps, 0.0));
           float hZ = rBumpHeight(vRailWorldPos + vec3(0.0, 0.0, eps));
           vec3 grad = vec3(hX - h0, hY - h0, hZ - h0) / eps;
           vec3 surfGrad = grad - wN * dot(grad, wN);
           vec3 pertW = normalize(wN - surfGrad * 0.008);
           normal = normalize(mat3(viewMatrix) * pertW);
         }
        `
      );
  };

  // Authentic dark rolled carbon-steel rail head — satin highlight without white laser clipping
  const railCrownMat = new THREE.MeshStandardMaterial({
    color: '#58616c',
    roughnessMap: textures.railCrownRoughness,
    normalMap: textures.railCrownNormal,
    normalScale: new THREE.Vector2(0.24, 0.06),
    roughness: 1.0,
    metalness: 0.90,
    envMapIntensity: 0.42,
  });

  railCrownMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vCrownWorldPos;
         varying float vCrownAcross;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vCrownWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vCrownAcross = abs(transformed.x) / 0.0375;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vCrownWorldPos;
         varying float vCrownAcross;
         float rcHash(vec2 p) {
           p = fract(p * vec2(127.1, 311.7));
           p += dot(p, p + 34.5);
           return fract(p.x * p.y);
         }
         float rcNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(rcHash(i), rcHash(i + vec2(1.0, 0.0)), f.x),
             mix(rcHash(i + vec2(0.0, 1.0)), rcHash(i + vec2(1.0, 1.0)), f.x),
             f.y
           );
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float longWear = rcNoise(vec2(vCrownWorldPos.x * 16.0, vCrownWorldPos.z * 0.42));
         float microStreak = rcNoise(vec2(vCrownWorldPos.x * 95.0, vCrownWorldPos.z * 2.8));
         float shoulder = smoothstep(0.62, 1.0, vCrownAcross);
         diffuseColor.rgb *= (0.90 + longWear * 0.14 + (microStreak - 0.5) * 0.07);
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.48, 0.34, 0.26), shoulder * 0.66);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float rLong = rcNoise(vec2(vCrownWorldPos.x * 24.0, vCrownWorldPos.z * 0.55));
         float rMicro = rcNoise(vec2(vCrownWorldPos.x * 110.0, vCrownWorldPos.z * 3.6));
         float rShoulder = smoothstep(0.62, 1.0, vCrownAcross);
         // Satin rolled running band (0.20..0.26) — breaks up hotspot without white laser clipping
         float bandR = clamp(roughnessFactor + (rLong - 0.5) * 0.028 + (rMicro - 0.5) * 0.022, 0.20, 0.26);
         roughnessFactor = mix(bandR, clamp(roughnessFactor + 0.16, 0.36, 0.50), rShoulder);
        `
      );
  };

  const railBaseY = sleeperTopY + 0.022;
  // Tucked cleanly inside the R65 rail web hollow (y = 0.044..0.128, web half-w = 0.010, head half-w = 0.037)
  const fishplateGeo = new THREE.BoxGeometry(0.016, 0.074, 0.78);
  const fishplateJoints = [-25.0, -12.5, 0.0, 12.5, 25.0];
  const fishplateInst = new THREE.InstancedMesh(
    fishplateGeo,
    fastenMat,
    TRACK_CENTERS.length * 4 * fishplateJoints.length
  );
  let fIdx = 0;

  for (const tx of TRACK_CENTERS) {
    for (const side of [-1, 1]) {
      const rx = tx + side * halfGauge;
      const rBody = new THREE.Mesh(bodyGeo, railBodyMat);
      rBody.position.set(rx, railBaseY, 0);
      rBody.castShadow = true;
      rBody.receiveShadow = true;
      group.add(rBody);

      const rCrown = new THREE.Mesh(crownGeo, railCrownMat);
      rCrown.position.set(rx, railBaseY, 0);
      rCrown.receiveShadow = true;
      group.add(rCrown);

      for (const jz of fishplateJoints) {
        for (const fSide of [-0.019, 0.019]) {
          dummy.position.set(rx + fSide, railBaseY + 0.086, jz + (tx > 0 ? 3.2 : -1.8));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          fishplateInst.setMatrixAt(fIdx++, dummy.matrix);
        }
      }
    }
  }
  fishplateInst.instanceMatrix.needsUpdate = true;
  group.add(fishplateInst);

  return group;
}
