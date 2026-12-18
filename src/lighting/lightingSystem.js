import * as THREE from 'three';
import {
  TRUSS_BOTTOM_Y,
  TRUSS_DEPTH,
  LIGHT_PALETTE,
  SCENE_BG_COLOR,
  SCENE_DEFAULTS,
} from '../config/constants.js';
import { smoothstep } from '../utils/noise.js';
import { createRadialGlowTexture } from '../materials/textures.js';

function createVolumetricConeMaterial(color, length, opacity = 0.24, fresnelPower = 2.55) {
  const effectiveAlpha = opacity * SCENE_DEFAULTS.intensityMul * SCENE_DEFAULTS.fogMul;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor:        { value: color.clone() },
      uTime:         { value: 0 },
      uBaseAlpha:    { value: effectiveAlpha },
      uLength:       { value: length },
      uFresnelPower: { value: fresnelPower },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vNormalView;
      varying vec3 vPosView;
      varying float vAxial;
      uniform float uLength;

      void main() {
        vAxial = clamp(-position.y / uLength, 0.0, 1.0);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vPosView = mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uBaseAlpha;
      uniform float uFresnelPower;

      varying vec3 vWorldPos;
      varying vec3 vNormalView;
      varying vec3 vPosView;
      varying float vAxial;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * noise3(p);
          p = p * 2.04 + vec3(13.1, 7.7, 5.3);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 viewDir = normalize(-vPosView);
        float ndotv = abs(dot(normalize(vNormalView), viewDir));

        // Stronger Fresnel silhouette softening so cone boundaries dissolve smoothly into night air
        float edgeFade = pow(clamp(ndotv, 0.0, 1.0), uFresnelPower);

        // Smooth birth at fixture lens and gentler axial decay so beams visibly reach ballast & rails
        float nearFade = smoothstep(0.0, 0.045, vAxial);
        float distFade = pow(1.0 - vAxial, 1.32);

        // Soft fade right at ballast/rail height to prevent sharp geometry clipping line
        float groundFade = smoothstep(0.12, 0.96, vWorldPos.y);

        // Soft proximity fade when camera flies near/inside a beam
        float camFade = smoothstep(0.55, 2.7, length(vPosView));

        // Subtle animated drifting mist wisps inside the light shaft
        vec3 windA = vec3(uTime * 0.11, uTime * 0.025, -uTime * 0.07);
        vec3 windB = vec3(-uTime * 0.06, uTime * 0.035, uTime * 0.05);
        float mist1 = fbm3(vWorldPos * 0.34 + windA);
        float mist2 = fbm3(vWorldPos * 0.78 + windB + vec3(4.2, 1.7, 8.9));
        float mist = 0.54 + 0.68 * (mist1 * 0.65 + mist2 * 0.35);

        // Concentrated scatter hotspot directly beneath the floodlight glass
        float hotspot = 1.0 + 1.15 * exp(-vAxial * 5.8);

        float alpha = uBaseAlpha * edgeFade * nearFade * distFade * groundFade * camFade * mist * hotspot;
        alpha *= exp(-length(vPosView) * 0.018);

        gl_FragColor = vec4(uColor * alpha, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

export function createLightingAndVolumetrics(scene, portalMeta) {
  const group = new THREE.Group();

  // 1. Soft Nocturnal Hemisphere + Subtle Moonlight Rim & Gantry Bounce Fill
  // Keeps rear faces of cabinets, beams & ladder readable without crushing into pure black
  const hemiLight = new THREE.HemisphereLight('#1a2b4a', '#0b0d10', 0.34);
  group.add(hemiLight);

  const moonKey = new THREE.DirectionalLight('#5278b8', 0.68);
  moonKey.position.set(-14, 16, 12);
  group.add(moonKey);

  const moonBackRim = new THREE.DirectionalLight('#37578c', 0.44);
  moonBackRim.position.set(16, 14, -14);
  group.add(moonBackRim);

  const trussBounceLeft = new THREE.PointLight('#ffd29c', 11.5, 13.5, 1.85);
  trussBounceLeft.position.set(-3.2, 6.2, 2.3);
  group.add(trussBounceLeft);

  const trussBounceRight = new THREE.PointLight('#b8d6ff', 10.0, 13.5, 1.85);
  trussBounceRight.position.set(3.2, 6.2, 2.3);
  group.add(trussBounceRight);

  // Seamless Night Sky Dome — horizon strictly equals FogExp2 color (#080e1a) so ground blends invisibly!
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uFogColor: { value: new THREE.Color(SCENE_BG_COLOR) },
        uMidSky:   { value: new THREE.Color('#0c172b') },
        uZenith:   { value: new THREE.Color('#03060e') },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uFogColor;
        uniform vec3 uMidSky;
        uniform vec3 uZenith;
        varying vec3 vPos;
        void main() {
          float y = vPos.y;
          // Below and right at horizon: exact FogExp2 color for zero horizon seam
          float lowerMix = smoothstep(0.015, 0.16, y);
          float upperMix = smoothstep(0.14, 0.68, y);
          vec3 col = mix(uFogColor, uMidSky, lowerMix);
          col = mix(col, uZenith, upperMix);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  group.add(skyDome);

  // 2. Industrial Floodlights (6 total, strictly 2 shadow casters @ 2048x2048)
  // Balanced forward tilts so every front fixture reveals its illuminated reflector & glass cleanly
  const floodConfigs = [
    {
      pos: new THREE.Vector3(-2.35, 6.56, 0.80),
      target: new THREE.Vector3(-1.85, 0.56, 6.8),
      angle: 0.50,
      distance: 27,
      intensity: 88,
      castShadow: true,
      mixedRole: 'warm',
      coneLen: 15.8,
      coneAlpha: 0.24,
    },
    {
      pos: new THREE.Vector3(2.35, 6.56, 0.80),
      target: new THREE.Vector3(1.55, 0.56, 5.2),
      angle: 0.48,
      distance: 26,
      intensity: 84,
      castShadow: true,
      mixedRole: 'cold',
      coneLen: 14.6,
      coneAlpha: 0.23,
    },
    {
      pos: new THREE.Vector3(0.0, 6.52, 0.76),
      target: new THREE.Vector3(0.0, 0.52, 4.4),
      angle: 0.47,
      distance: 22,
      intensity: 72,
      castShadow: false,
      mixedRole: 'warm',
      coneLen: 13.0,
      coneAlpha: 0.23,
    },
    {
      pos: new THREE.Vector3(-2.15, 6.56, -0.80),
      target: new THREE.Vector3(-2.05, 0.56, -8.2),
      angle: 0.45,
      distance: 28,
      intensity: 80,
      castShadow: false,
      mixedRole: 'cold',
      coneLen: 17.6,
      coneAlpha: 0.21,
    },
    {
      pos: new THREE.Vector3(2.15, 6.56, -0.80),
      target: new THREE.Vector3(2.15, 0.56, -8.5),
      angle: 0.45,
      distance: 28,
      intensity: 80,
      castShadow: false,
      mixedRole: 'warm',
      coneLen: 17.6,
      coneAlpha: 0.21,
    },
    {
      pos: new THREE.Vector3(-4.15, 6.56, 0.76),
      target: new THREE.Vector3(-4.55, 0.85, 4.8),
      angle: 0.48,
      distance: 22,
      intensity: 78,
      castShadow: false,
      mixedRole: 'warm',
      coneLen: 13.4,
      coneAlpha: 0.21,
    },
  ];

  const housingMat = new THREE.MeshStandardMaterial({
    color: '#343e4b',
    roughness: 0.46,
    metalness: 0.78,
    envMapIntensity: 1.5,
  });
  const yokeMat = new THREE.MeshStandardMaterial({
    color: '#465262',
    roughness: 0.42,
    metalness: 0.84,
    envMapIntensity: 1.55,
  });
  const shroudMat = new THREE.MeshStandardMaterial({
    color: '#1f252e',
    roughness: 0.58,
    metalness: 0.72,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    color: '#28303a',
    roughness: 0.45,
    metalness: 0.85,
  });

  const glowTex = createRadialGlowTexture(true);
  const downAxis = new THREE.Vector3(0, -1, 0);
  const fixtures = [];

  for (const cfg of floodConfigs) {
    const dir = new THREE.Vector3().subVectors(cfg.target, cfg.pos).normalize();

    // 1. Truss Cantilever Support Arm + Vertical Pivot Post
    const chordZ = cfg.pos.z > 0 ? TRUSS_DEPTH * 0.5 : -TRUSS_DEPTH * 0.5;
    const armLen = Math.abs(cfg.pos.z - chordZ);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, armLen + 0.16), yokeMat);
    bracket.position.set(cfg.pos.x, TRUSS_BOTTOM_Y + 0.02, (cfg.pos.z + chordZ) * 0.5);
    bracket.castShadow = true;
    group.add(bracket);

    const mountFlange = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.16), yokeMat);
    mountFlange.position.set(cfg.pos.x, TRUSS_BOTTOM_Y - 0.02, cfg.pos.z);
    group.add(mountFlange);

    // Pivoting U-Shaped Trunnion Yoke (Поворотная U-образная лира крепления к ригелю)
    const yokeGroup = new THREE.Group();
    yokeGroup.position.copy(cfg.pos);
    // Align yoke azimuth horizontally with target direction
    const yaw = Math.atan2(dir.x, dir.z);
    yokeGroup.rotation.y = yaw;

    const yokeTopY = TRUSS_BOTTOM_Y - cfg.pos.y - 0.03;
    const yokeHalfW = 0.275;
    const yokeBar = new THREE.Mesh(new THREE.BoxGeometry(yokeHalfW * 2 + 0.03, 0.032, 0.055), yokeMat);
    yokeBar.position.set(0, yokeTopY, -0.04);
    yokeGroup.add(yokeBar);

    for (const sx of [-1, 1]) {
      const armH = yokeTopY + 0.04;
      const sideArm = new THREE.Mesh(new THREE.BoxGeometry(0.024, armH, 0.052), yokeMat);
      sideArm.position.set(sx * yokeHalfW, yokeTopY * 0.5 - 0.02, -0.04);
      yokeGroup.add(sideArm);

      // Oversized side trunnion pivot bolt + angle-locking washer knob
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.045, 10), yokeMat);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(sx * (yokeHalfW + 0.008), 0, -0.04);
      yokeGroup.add(knob);
    }
    group.add(yokeGroup);

    // Pigtail power conduit from cable tray to rear junction gland of floodlight
    portalMeta.addHangingCable([
      new THREE.Vector3(cfg.pos.x, TRUSS_BOTTOM_Y + 0.14, -TRUSS_DEPTH * 0.5 - 0.10),
      new THREE.Vector3(cfg.pos.x + 0.14, TRUSS_BOTTOM_Y + 0.02, cfg.pos.z * 0.45),
      new THREE.Vector3(cfg.pos.x, cfg.pos.y + 0.10, cfg.pos.z - Math.sign(cfg.pos.z) * 0.16),
    ], 0.012);

    // 2. Detailed Multi-Part Cast-Aluminum Floodlight Head
    const headGroup = new THREE.Group();
    headGroup.position.copy(cfg.pos);
    headGroup.lookAt(cfg.target);

    // Rear ballast/driver compartment + wider flared optical cast body
    const rearDriverBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.23, 0.14), housingMat);
    rearDriverBox.position.set(0, 0, -0.20);
    rearDriverBox.castShadow = true;
    headGroup.add(rearDriverBox);

    const opticalBody = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.33, 0.18), housingMat);
    opticalBody.position.set(0, 0, -0.05);
    opticalBody.castShadow = true;
    headGroup.add(opticalBody);

    // Sculpted rear & top L-profile heatsink cooling fins (9 ribs wrapping back + top!)
    for (let f = -4; f <= 4; f++) {
      const fx = f * 0.044;
      const finBack = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.26, 0.055), yokeMat);
      finBack.position.set(fx, 0.0, -0.29);
      const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.042, 0.26), yokeMat);
      finTop.position.set(fx, 0.175, -0.14);
      headGroup.add(finBack, finTop);
    }

    // Thick-walled front bezel casing (4 chunky frame rails creating deep optical recess)
    const fw = 0.51;
    const fh = 0.35;
    const bt = 0.032;
    const bd = 0.055;
    const bz = 0.058;
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(fw, bt, bd), shroudMat);
    bTop.position.set(0, fh * 0.5 - bt * 0.5, bz);
    const bBot = new THREE.Mesh(new THREE.BoxGeometry(fw, bt, bd), shroudMat);
    bBot.position.set(0, -fh * 0.5 + bt * 0.5, bz);
    const bLft = new THREE.Mesh(new THREE.BoxGeometry(bt, fh, bd), shroudMat);
    bLft.position.set(-fw * 0.5 + bt * 0.5, 0, bz);
    const bRgt = new THREE.Mesh(new THREE.BoxGeometry(bt, fh, bd), shroudMat);
    bRgt.position.set(fw * 0.5 - bt * 0.5, 0, bz);
    headGroup.add(bTop, bBot, bLft, bRgt);

    // Thick-walled 3-sided glare visor / barn-door shroud (top hood + angled side cheeks, 14mm thick!)
    const visorTop = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.01, 0.016, 0.22), shroudMat);
    visorTop.position.set(0, fh * 0.5 + 0.004, 0.16);
    visorTop.rotation.x = 0.14;
    visorTop.castShadow = true;
    headGroup.add(visorTop);

    for (const sx of [-1, 1]) {
      const sideCheek = new THREE.Mesh(new THREE.BoxGeometry(0.014, fh * 0.72, 0.16), shroudMat);
      sideCheek.position.set(sx * (fw * 0.5 + 0.002), 0.03, 0.13);
      sideCheek.rotation.y = -sx * 0.12;
      headGroup.add(sideCheek);
    }

    // 3. Layered Internal Optics: Illuminated Faceted Reflector + Glowing Arc-Tube Burner + Glass + Protective Grille
    const reflectorMat = new THREE.MeshStandardMaterial({
      color: '#dce4ee',
      emissive: new THREE.Color('#ffdfb0'),
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.88,
    });
    // Back + 4 angled inner reflector walls so the bright lit cavity is unmistakably readable from oblique angles!
    const refBack = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.21), reflectorMat);
    refBack.position.set(0, 0, 0.036);
    const refTop = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.08), reflectorMat);
    refTop.position.set(0, 0.125, 0.056);
    refTop.rotation.x = 0.72;
    const refBot = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.08), reflectorMat);
    refBot.position.set(0, -0.125, 0.056);
    refBot.rotation.x = -0.72;
    headGroup.add(refBack, refTop, refBot);

    // Readable glowing tubular HID/halogen lamp burner core in the center of the reflector
    const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffdfb0').multiplyScalar(4.2) });
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 10), lensMat);
    burner.rotation.z = Math.PI / 2;
    burner.position.set(0, 0, 0.052);
    headGroup.add(burner);

    // Protective tempered front glass pane (subtle glowing sheen)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      emissive: new THREE.Color('#ffdfb0'),
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.28), glassMat);
    glassPane.position.set(0, 0, 0.082);
    headGroup.add(glassPane);

    // Protective metallic wire-guard grille bars crossing the front bezel
    const hWireGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.45, 5);
    hWireGeo.rotateZ(Math.PI / 2);
    for (const wy of [-0.07, 0.0, 0.07]) {
      const wBar = new THREE.Mesh(hWireGeo, grilleMat);
      wBar.position.set(0, wy, 0.088);
      headGroup.add(wBar);
    }
    const vWireGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.29, 5);
    for (const wx of [-0.14, 0.0, 0.14]) {
      const vBar = new THREE.Mesh(vWireGeo, grilleMat);
      vBar.position.set(wx, 0, 0.088);
      headGroup.add(vBar);
    }

    const flareMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ffdfb0',
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const flare = new THREE.Sprite(flareMat);
    flare.position.set(0, 0, 0.13);
    flare.scale.set(0.95, 0.95, 1);
    headGroup.add(flare);

    group.add(headGroup);

    const spot = new THREE.SpotLight('#ffdfb0', cfg.intensity, cfg.distance, cfg.angle, 0.72, 1.55);
    spot.position.copy(cfg.pos).addScaledVector(dir, 0.12);
    spot.target.position.copy(cfg.target);
    if (cfg.castShadow) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(2048, 2048);
      spot.shadow.camera.near = 1.6;
      spot.shadow.camera.far = 26;
      spot.shadow.bias = -0.00045;
      spot.shadow.normalBias = 0.028;
      spot.shadow.radius = 2.8;
    }
    group.add(spot, spot.target);

    // Wider, softer dual-layer volumetric cones reaching all the way to the embankment & rails
    const topR = 0.18;
    const botR = topR + cfg.coneLen * Math.tan(cfg.angle * 1.15);
    const outerGeo = new THREE.CylinderGeometry(topR, botR, cfg.coneLen, 42, 22, true);
    outerGeo.translate(0, -cfg.coneLen / 2, 0);
    const outerMat = createVolumetricConeMaterial(new THREE.Color('#ffdfb0'), cfg.coneLen, cfg.coneAlpha, 2.65);
    const outerCone = new THREE.Mesh(outerGeo, outerMat);
    outerCone.position.copy(cfg.pos).addScaledVector(dir, 0.09);
    outerCone.quaternion.setFromUnitVectors(downAxis, dir);
    outerCone.renderOrder = 3;
    group.add(outerCone);

    const coreLen = cfg.coneLen * 0.90;
    const coreBotR = 0.12 + coreLen * Math.tan(cfg.angle * 0.64);
    const coreGeo = new THREE.CylinderGeometry(0.12, coreBotR, coreLen, 32, 16, true);
    coreGeo.translate(0, -coreLen / 2, 0);
    const coreMat = createVolumetricConeMaterial(new THREE.Color('#ffdfb0'), coreLen, cfg.coneAlpha * 0.55, 2.25);
    const coreCone = new THREE.Mesh(coreGeo, coreMat);
    coreCone.position.copy(cfg.pos).addScaledVector(dir, 0.09);
    coreCone.quaternion.setFromUnitVectors(downAxis, dir);
    coreCone.renderOrder = 4;
    group.add(coreCone);

    fixtures.push({
      cfg,
      dir,
      spot,
      lensMat,
      reflectorMat,
      glassMat,
      flareMat,
      outerMat,
      coreMat,
      baseColor: new THREE.Color('#ffdfb0'),
    });
  }

  // Apply locked mixed-spectrum palette and fixed intensity/fog multipliers once at startup
  const { intensityMul, fogMul } = SCENE_DEFAULTS;
  const flareBaseScale = 0.72 * intensityMul * (0.7 + 0.3 * fogMul);

  trussBounceLeft.color.set(LIGHT_PALETTE.warm);
  trussBounceLeft.intensity = 11.5 * intensityMul;
  trussBounceRight.color.set(LIGHT_PALETTE.cold);
  trussBounceRight.intensity = 10.0 * intensityMul;

  for (const f of fixtures) {
    const hex = f.cfg.mixedRole === 'warm' ? LIGHT_PALETTE.warm : LIGHT_PALETTE.cold;
    f.baseColor.set(hex);
    f.spot.color.copy(f.baseColor);
    f.spot.intensity = f.cfg.intensity * intensityMul;
    f.outerMat.uniforms.uColor.value.copy(f.baseColor);
    f.coreMat.uniforms.uColor.value.copy(f.baseColor);
    f.flareMat.color.copy(f.baseColor);
    f.lensMat.color.copy(f.baseColor).multiplyScalar(0.35 + 3.85 * intensityMul);
    f.reflectorMat.emissive.copy(f.baseColor);
    f.reflectorMat.emissiveIntensity = 0.25 + 1.45 * intensityMul;
    f.glassMat.emissive.copy(f.baseColor);
    f.glassMat.emissiveIntensity = 0.12 + 0.42 * intensityMul;
  }

  const tmpToCam = new THREE.Vector3();

  function updateLighting(elapsed, cameraPos) {
    for (let i = 0; i < fixtures.length; i++) {
      const f = fixtures[i];
      f.outerMat.uniforms.uTime.value = elapsed;
      f.coreMat.uniforms.uTime.value = elapsed;

      let facing = 0.65;
      if (cameraPos) {
        tmpToCam.subVectors(cameraPos, f.cfg.pos).normalize();
        const d = tmpToCam.dot(f.dir);
        facing = smoothstep(-0.08, 0.55, d);
      }
      f.flareMat.opacity = THREE.MathUtils.clamp(flareBaseScale * facing, 0.0, 0.92);
    }
  }

  updateLighting(0);

  scene.add(group);
  return { group, fixtures, updateLighting };
}
