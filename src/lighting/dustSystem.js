import * as THREE from 'three';
import { mulberry32 } from '../utils/noise.js';

/**
 * Optional GPU-driven atmospheric dust motes (OFF by default).
 * When enabled via HUD, renders ultra-fine soft-gradient motes strictly inside
 * floodlight cones with zero visibility in dark ambient air and no harsh bright pixels.
 */
export function createDustSystem(fixtures) {
  const count = 1400;
  const rand = mulberry32(5515);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3]     = (rand() - 0.5) * 14.0;
    positions[i * 3 + 1] = 0.75 + rand() * 6.2;
    positions[i * 3 + 2] = (rand() - 0.5) * 20.0;

    seeds[i * 3]     = 0.30 + rand() * 0.75;
    seeds[i * 3 + 1] = 0.75 + Math.pow(rand(), 2.4) * 1.45; // Fine subtle motes, never large dots
    seeds[i * 3 + 2] = rand() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const NUM_SPOTS = fixtures.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime:       { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uFogBoost:   { value: 1.0 },
      uSpotPos:    { value: fixtures.map((f) => f.spot.position.clone()) },
      uSpotDir:    { value: fixtures.map((f) => f.dir.clone()) },
      uSpotCos:    { value: fixtures.map((f) => Math.cos(f.cfg.angle * 0.92)) },
      uSpotCol:    { value: fixtures.map((f) => f.baseColor.clone()) },
      uSpotInt:    { value: fixtures.map(() => 1.0) },
    },
    vertexShader: `
      #define NUM_SPOTS ${NUM_SPOTS}
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uFogBoost;
      uniform vec3 uSpotPos[NUM_SPOTS];
      uniform vec3 uSpotDir[NUM_SPOTS];
      uniform float uSpotCos[NUM_SPOTS];
      uniform vec3 uSpotCol[NUM_SPOTS];
      uniform float uSpotInt[NUM_SPOTS];

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        float spd = aSeed.x;
        float ph = aSeed.z;

        p.x += sin(uTime * 0.28 * spd + ph) * 0.55 + mod(uTime * 0.12 * spd, 14.0) - 7.0;
        p.x = mod(p.x + 7.0, 14.0) - 7.0;
        p.y = mod(p.y - uTime * 0.11 * spd + sin(uTime * 0.40 + ph) * 0.14 - 0.75, 6.2) + 0.75;
        p.z += cos(uTime * 0.24 * spd + ph * 1.7) * 0.45;

        vec3 litColor = vec3(0.0);
        float totalLit = 0.0;
        for (int i = 0; i < NUM_SPOTS; i++) {
          vec3 toP = p - uSpotPos[i];
          float dist = length(toP);
          vec3 dirP = toP / max(dist, 0.001);
          float cosA = dot(dirP, uSpotDir[i]);
          // Strict inner-cone gating so motes dissolve completely outside light shafts
          float cone = smoothstep(uSpotCos[i] + 0.01, uSpotCos[i] + 0.14, cosA);
          float atten = 1.0 / (1.0 + dist * dist * 0.065);
          float contrib = cone * atten * uSpotInt[i];
          litColor += uSpotCol[i] * contrib;
          totalLit += contrib;
        }

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float camDist = max(0.5, -mvPos.z);
        // Hide particles close to the lens and strictly zero outside spotlight cones
        float camFade = smoothstep(2.6, 6.2, camDist) * exp(-camDist * 0.032);
        float coneMask = smoothstep(0.035, 0.22, totalLit);
        float twinkle = 0.72 + 0.28 * sin(uTime * 3.2 * spd + ph * 7.3);

        vColor = litColor / max(totalLit, 0.001);
        vAlpha = coneMask * totalLit * 0.75 * twinkle * camFade * clamp(0.45 + 0.55 * uFogBoost, 0.25, 1.4);

        gl_PointSize = aSeed.y * uPixelRatio * (5.2 / max(camDist, 2.0));
        gl_PointSize = clamp(gl_PointSize, 0.8, 3.6);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.003) discard;
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        // Soft Gaussian falloff — zero crisp white pixel edges
        float soft = exp(-d * d * 18.0) * smoothstep(0.5, 0.18, d);
        float a = clamp(vAlpha * soft, 0.0, 0.28);
        gl_FragColor = vec4(vColor * a, a);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.visible = false; // Disabled by default to keep night air clean without floating dots

  function updateDust(elapsed, state) {
    if (!points.visible) return;
    mat.uniforms.uTime.value = elapsed;
    mat.uniforms.uFogBoost.value = state.fogMul;
    for (let i = 0; i < NUM_SPOTS; i++) {
      mat.uniforms.uSpotCol.value[i].copy(fixtures[i].baseColor);
      mat.uniforms.uSpotInt.value[i] = state.intensityMul * fixtures[i].flickerMul;
    }
  }

  return { points, updateDust };
}
