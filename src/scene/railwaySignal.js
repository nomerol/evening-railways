import * as THREE from 'three';

/**
 * Generates a concentric stepped Fresnel lens texture for authentic railway signal optics.
 */
function createFresnelLensTexture(baseHex, ringHex) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.28, baseHex);
  grad.addColorStop(0.82, ringHex);
  grad.addColorStop(1.0, '#040a07');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Concentric stepped Fresnel prism grooves
  for (let r = 10; r < cx - 2; r += 8) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r + 2.2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a watertight, closed, thick-walled railway signal visor (sun hood)
 * with outward FrontSide normals, bevelled downward slope, and zero gaps.
 */
function createSolidVisorGeometry({
  rIn = 0.114,
  rOut = 0.128,
  zBack = -0.012,
  zFrontTop = 0.36,
  zFrontSide = 0.11,
  thetaStart = -0.26,
  thetaEnd = Math.PI + 0.26,
  segments = 28,
} = {}) {
  const positions = [];
  const indices = [];

  function pushQuad(a, b, c, d) {
    const base = positions.length / 3;
    positions.push(
      a[0], a[1], a[2],
      b[0], b[1], b[2],
      c[0], c[1], c[2],
      d[0], d[1], d[2]
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function zFrontAt(theta) {
    // Smooth authentic railway hood overhang: deepest at crown (sin=1), tapering down at sides
    const h = Math.max(0, Math.min(1, (Math.sin(theta) + 0.28) / 1.28));
    return zFrontSide + (zFrontTop - zFrontSide) * Math.pow(h, 0.85);
  }

  const ring = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const th = thetaStart + (thetaEnd - thetaStart) * t;
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    const zf = zFrontAt(th);
    ring.push({
      inBack:   [rIn  * cs, rIn  * sn, zBack],
      outBack:  [rOut * cs, rOut * sn, zBack],
      inFront:  [rIn  * cs, rIn  * sn, zf],
      outFront: [rOut * cs, rOut * sn, zf],
    });
  }

  for (let i = 0; i < segments; i++) {
    const p0 = ring[i];
    const p1 = ring[i + 1];

    // 1. Outer curved hood surface (outward radial normal)
    pushQuad(p0.outBack, p1.outBack, p1.outFront, p0.outFront);

    // 2. Inner curved hood ceiling (inward radial normal)
    pushQuad(p0.inBack, p0.inFront, p1.inFront, p1.inBack);

    // 3. Front slanted thickness rim (forward normal)
    pushQuad(p0.inFront, p0.outFront, p1.outFront, p1.inFront);

    // 4. Back flange wall embedded into shield (backward normal)
    pushQuad(p0.inBack, p1.inBack, p1.outBack, p0.outBack);
  }

  // 5. Right-bottom thickness end-cap (at thetaStart)
  const s = ring[0];
  pushQuad(s.inBack, s.outBack, s.outFront, s.inFront);

  // 6. Left-bottom thickness end-cap (at thetaEnd)
  const e = ring[segments];
  pushQuad(e.inBack, e.inFront, e.outFront, e.outBack);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a closed stadium/rounded-top extrusion shape for the classic railway signal shield.
 */
function createRoundedShieldGeometry(width, height, depth, bevel = 0.004) {
  const r = width * 0.5;
  const straightHalf = Math.max(0.01, height * 0.5 - r);
  const shape = new THREE.Shape();
  shape.absarc(0,  straightHalf, r, 0, Math.PI, false);
  shape.absarc(0, -straightHalf, r, Math.PI, Math.PI * 2, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 20,
  });
  return geo;
}

/**
 * Builds a solid thick-walled cylindrical lens barrel (бленда / стакан) using annular extrusion.
 */
function createLensBarrelGeometry(rIn, rOut, depth) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1,
    curveSegments: 24,
  });
}

/**
 * Creates a subtle, depth-occluded narrow volumetric optical beam starting strictly
 * inside the recessed lens barrel so visors, housing & mast naturally occlude it.
 */
function createSignalBeamMaterial(colorHex, length) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor:    { value: new THREE.Color(colorHex) },
      uOpacity:  { value: 0.14 },
      uLength:   { value: length },
      uFogBoost: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vPosView;
      varying float vAxial;
      uniform float uLength;

      void main() {
        // Local cylinder starts at y = 0 (inside lens) and extends to y = -uLength
        vAxial = clamp(-position.y / uLength, 0.0, 1.0);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vPosView = mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFogBoost;

      varying vec3 vNormalView;
      varying vec3 vPosView;
      varying float vAxial;

      void main() {
        vec3 viewDir = normalize(-vPosView);
        float ndotv = abs(dot(normalize(vNormalView), viewDir));
        float edgeFade = pow(clamp(ndotv, 0.0, 1.0), 2.8);
        float nearFade = smoothstep(0.0, 0.08, vAxial);
        float distFade = pow(1.0 - vAxial, 2.2);
        float camFade = smoothstep(0.35, 1.4, length(vPosView));

        float a = uOpacity * edgeFade * nearFade * distFade * camFade * (0.65 + 0.35 * uFogBoost);
        gl_FragColor = vec4(uColor * a, clamp(a, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Builds a complete, light-tight, solid 3D railway mast signal (мачтовый светофор СМ-3).
 */
export function createRailwaySignal({ x, y, z, rotY = -0.14, concreteMat, darkIronMat }) {
  const sigGroup = new THREE.Group();
  sigGroup.position.set(x, y, z);
  sigGroup.rotation.y = rotY;

  // Strictly opaque FrontSide materials — zero back/side light bleed!
  const housingMat = new THREE.MeshStandardMaterial({
    color: '#1b2027',
    roughness: 0.62,
    metalness: 0.68,
    side: THREE.FrontSide,
    depthWrite: true,
  });

  const shieldBlackMat = new THREE.MeshStandardMaterial({
    color: '#101318',
    roughness: 0.84,
    metalness: 0.18,
    side: THREE.FrontSide,
    depthWrite: true,
  });

  const shieldRimMat = new THREE.MeshStandardMaterial({
    color: '#88929e',
    roughness: 0.78,
    metalness: 0.12,
    side: THREE.FrontSide,
    depthWrite: true,
  });

  const barrelMatteMat = new THREE.MeshStandardMaterial({
    color: '#0a0c0f',
    roughness: 0.88,
    metalness: 0.22,
    side: THREE.FrontSide,
    depthWrite: true,
  });

  const clampMat = new THREE.MeshStandardMaterial({
    color: '#343d48',
    roughness: 0.52,
    metalness: 0.80,
    side: THREE.FrontSide,
    depthWrite: true,
  });

  // 1. Concrete Foundation Plinth & Flanged Mast Base
  const sigBase = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.48, 0.60), concreteMat);
  sigBase.position.y = 0.15;
  sigBase.castShadow = true;
  sigBase.receiveShadow = true;
  sigGroup.add(sigBase);

  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.14, 12), clampMat);
  baseFlange.position.y = 0.44;
  baseFlange.castShadow = true;
  sigGroup.add(baseFlange);

  // 2. Steel Mast Pole + Exact Taper-Matched Black-White Visibility Bands + Top Cap
  const mastBottomY = 0.36;
  const mastHeight = 4.58;
  const mastRBot = 0.082;
  const mastRTop = 0.066;
  const mastSegs = 16;
  const plinthTopY = 0.39; // Top face of sigBase (y = 0.15 + 0.48 * 0.5)

  function mastRadiusAtY(y) {
    const t = THREE.MathUtils.clamp((y - mastBottomY) / mastHeight, 0, 1);
    return THREE.MathUtils.lerp(mastRBot, mastRTop, t);
  }

  const mastPole = new THREE.Mesh(
    new THREE.CylinderGeometry(mastRTop, mastRBot, mastHeight, mastSegs),
    darkIronMat
  );
  mastPole.position.y = mastBottomY + mastHeight * 0.5;
  mastPole.castShadow = true;
  mastPole.receiveShadow = true;
  sigGroup.add(mastPole);

  const mastCap = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.072, 0.07, mastSegs), clampMat);
  mastCap.position.y = mastBottomY + mastHeight + 0.03;
  sigGroup.add(mastCap);

  // Open-ended bands following the exact mast taper (+2.5 mm radial clearance + polygonOffset -> zero clipping/Z-fighting)
  const stripeWhiteMat = new THREE.MeshStandardMaterial({
    color: '#b4bcc6',
    roughness: 0.78,
    metalness: 0.10,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stripeBlackMat = new THREE.MeshStandardMaterial({
    color: '#14171c',
    roughness: 0.82,
    metalness: 0.14,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stripeH = 0.24;
  const stripeStartY = 0.66;
  const stripeClearance = 0.0025;
  for (let i = 0; i < 6; i++) {
    const y0 = stripeStartY + i * stripeH;
    const y1 = y0 + stripeH;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(
        mastRadiusAtY(y1) + stripeClearance,
        mastRadiusAtY(y0) + stripeClearance,
        stripeH,
        mastSegs,
        1,
        true
      ),
      i % 2 === 0 ? stripeWhiteMat : stripeBlackMat
    );
    stripe.position.y = (y0 + y1) * 0.5;
    stripe.receiveShadow = true;
    sigGroup.add(stripe);
  }

  // Rear service ladder seated cleanly onto concrete plinth via base flanges & clamped to mast via standoffs
  const ladTopY = 4.15;
  const ladZ = -0.18;
  const ladHalfW = 0.14;
  const ladH = ladTopY - plinthTopY;
  const ladStileGeo = new THREE.CylinderGeometry(0.012, 0.012, ladH, 10);
  const ladFlangeGeo = new THREE.BoxGeometry(0.064, 0.014, 0.064);
  const ladSocketGeo = new THREE.CylinderGeometry(0.020, 0.022, 0.046, 10);
  const ladCapGeo = new THREE.SphereGeometry(0.013, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);

  const ladFlangeMat = clampMat.clone();
  ladFlangeMat.polygonOffset = true;
  ladFlangeMat.polygonOffsetFactor = -1;
  ladFlangeMat.polygonOffsetUnits = -1;

  for (const lx of [-ladHalfW, ladHalfW]) {
    const rail = new THREE.Mesh(ladStileGeo, clampMat);
    rail.position.set(lx, plinthTopY + ladH * 0.5, ladZ);
    rail.castShadow = true;
    sigGroup.add(rail);

    // Base flange & socket collar anchoring ladder stile flush onto concrete plinth (no floating bottom!)
    const flange = new THREE.Mesh(ladFlangeGeo, ladFlangeMat);
    flange.position.set(lx, plinthTopY + 0.007, ladZ);
    flange.receiveShadow = true;
    sigGroup.add(flange);

    const socket = new THREE.Mesh(ladSocketGeo, clampMat);
    socket.position.set(lx, plinthTopY + 0.030, ladZ);
    sigGroup.add(socket);

    // Domed top end cap
    const topCap = new THREE.Mesh(ladCapGeo, clampMat);
    topCap.position.set(lx, ladTopY, ladZ);
    sigGroup.add(topCap);
  }

  // Horizontal mast-to-ladder clamp collars & standoff brackets at 3 heights
  const stileClampGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.036, 10);
  const standoffBarGeo = new THREE.BoxGeometry(0.022, 0.024, Math.abs(ladZ));
  for (const sy of [1.14, 2.34, 3.54]) {
    const mR = mastRadiusAtY(sy);
    const mastCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(mR + 0.011, mR + 0.011, 0.042, mastSegs),
      clampMat
    );
    mastCollar.position.set(0, sy, 0);
    sigGroup.add(mastCollar);

    const crossTie = new THREE.Mesh(new THREE.BoxGeometry(ladHalfW * 2 + 0.02, 0.024, 0.024), clampMat);
    crossTie.position.set(0, sy, ladZ + 0.02);
    sigGroup.add(crossTie);

    const centralArm = new THREE.Mesh(standoffBarGeo, clampMat);
    centralArm.position.set(0, sy, ladZ * 0.5);
    sigGroup.add(centralArm);

    for (const lx of [-ladHalfW, ladHalfW]) {
      const stileClamp = new THREE.Mesh(stileClampGeo, clampMat);
      stileClamp.position.set(lx, sy, ladZ);
      sigGroup.add(stileClamp);
    }
  }

  const rungGeo = new THREE.CylinderGeometry(0.009, 0.009, ladHalfW * 2, 8);
  rungGeo.rotateZ(Math.PI / 2);
  for (let ry = 0.72; ry <= 4.05; ry += 0.32) {
    const rung = new THREE.Mesh(rungGeo, clampMat);
    rung.position.set(0, ry, ladZ);
    sigGroup.add(rung);
  }

  // 3. Solid Signal Head Assembly (Mounted forward of mast on bolted pipe clamps & bracket arms)
  const headY = 4.18;
  const headZ = 0.44; // Front shield sits cleanly forward of mast (z=0) with solid rear box spanning z=0.10..0.44
  const headGroup = new THREE.Group();
  headGroup.position.set(0, headY, headZ);

  // Heavy mast-to-head pipe clamps & horizontal mounting brackets (connecting mast z=-0.44 to housing back z=-0.34)
  for (const dy of [-0.36, 0.36]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.085, 14), clampMat);
    collar.position.set(0, dy, -headZ);
    collar.castShadow = true;
    headGroup.add(collar);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.18), clampMat);
    arm.position.set(0, dy, -headZ + 0.09);
    arm.castShadow = true;
    headGroup.add(arm);

    // Side clamping bolts on pipe collar
    for (const sx of [-0.095, 0.095]) {
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.045), clampMat);
      bolt.position.set(sx, dy, -headZ + 0.02);
      headGroup.add(bolt);
    }
  }

  // Curved armored signal cable conduit from mast into bottom of signal cabinet
  const conduitCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, -0.78, -headZ + 0.06),
    new THREE.Vector3(0.04, -0.74, -0.24),
    new THREE.Vector3(0.04, -0.56, -0.18),
  ]);
  const conduitMesh = new THREE.Mesh(
    new THREE.TubeGeometry(conduitCurve, 14, 0.018, 8, false),
    new THREE.MeshStandardMaterial({ color: '#14181f', roughness: 0.65, metalness: 0.25 })
  );
  headGroup.add(conduitMesh);

  // 4. Solid Rounded-Top Background Shield (Outer White-Grey Rim Frame + Recessed Matte Black Face)
  const outerRimGeo = createRoundedShieldGeometry(0.54, 1.30, 0.022, 0.004);
  const outerRim = new THREE.Mesh(outerRimGeo, shieldRimMat);
  outerRim.position.z = -0.026;
  outerRim.castShadow = true;
  outerRim.receiveShadow = true;
  headGroup.add(outerRim);

  const innerFaceGeo = createRoundedShieldGeometry(0.47, 1.23, 0.026, 0.003);
  const innerFace = new THREE.Mesh(innerFaceGeo, shieldBlackMat);
  innerFace.position.z = -0.012; // Protrudes cleanly in front of rim (z = +0.014 front face)
  innerFace.castShadow = true;
  innerFace.receiveShadow = true;
  headGroup.add(innerFace);

  // 5. Closed Solid Metallic Rear Housing Box (Замкнутый короб с ребрами жесткости и задней крышкой)
  const boxW = 0.36;
  const boxH = 1.08;
  const boxD = 0.34;
  const mainBox = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxD), housingMat);
  mainBox.position.set(0, 0, -boxD * 0.5 - 0.01); // Spans z = -0.35..-0.01, overlapping tightly into shield!
  mainBox.castShadow = true;
  mainBox.receiveShadow = true;
  headGroup.add(mainBox);

  // Structural stiffening ribs on left & right housing walls
  for (const sx of [-1, 1]) {
    for (const ry of [-0.34, 0.0, 0.34]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, boxD - 0.03), clampMat);
      rib.position.set(sx * (boxW * 0.5 + 0.008), ry, -boxD * 0.5 - 0.01);
      rib.castShadow = true;
      headGroup.add(rib);
    }
    // Vertical corner flange strips
    const vRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, boxH + 0.01, 0.028), clampMat);
    vRib.position.set(sx * (boxW * 0.5 + 0.006), 0, -boxD + 0.01);
    headGroup.add(vRib);
  }

  // Top & bottom housing rain lip / reinforcement caps
  for (const sy of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.03, 0.026, boxD + 0.02), clampMat);
    cap.position.set(0, sy * (boxH * 0.5 + 0.01), -boxD * 0.5 - 0.01);
    headGroup.add(cap);
  }

  // Hinged rear inspection door + hinges + lock latch on back of housing (z = -0.355)
  const backDoor = new THREE.Mesh(new THREE.BoxGeometry(boxW - 0.04, boxH - 0.05, 0.024), clampMat);
  backDoor.position.set(0, 0, -boxD - 0.018);
  backDoor.castShadow = true;
  headGroup.add(backDoor);

  for (const hy of [-0.32, 0.32]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 8), darkIronMat);
    hinge.position.set(-boxW * 0.5 + 0.015, hy, -boxD - 0.025);
    headGroup.add(hinge);
  }
  const backLatch = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.03), darkIronMat);
  backLatch.position.set(boxW * 0.5 - 0.03, 0, -boxD - 0.028);
  headGroup.add(backLatch);

  // Bottom cable gland on underside of housing
  const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.045, 8), clampMat);
  gland.position.set(0.04, -boxH * 0.5 - 0.025, -0.18);
  headGroup.add(gland);

  // 6. Deep Matte Lens Barrels (Бленды / Стаканы), Recessed Fresnel Lenses & Thick Solid Visors
  const barrelGeo = createLensBarrelGeometry(0.092, 0.118, 0.105);
  const visorGeo = createSolidVisorGeometry({
    rIn: 0.114,
    rOut: 0.128,
    zBack: -0.008,
    zFrontTop: 0.36,
    zFrontSide: 0.11,
  });

  // Slightly convex Fresnel lens cap recessed deep inside the barrel
  const lensDomeGeo = new THREE.SphereGeometry(0.115, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.29);
  lensDomeGeo.rotateX(Math.PI / 2);

  // Light-tight rear seal disk inside each barrel behind the lens
  const sealDiskGeo = new THREE.CircleGeometry(0.098, 20);

  const greenFresnelTex = createFresnelLensTexture('#35ff96', '#0d8a48');
  const amberOffTex = createFresnelLensTexture('#3d290c', '#181004');
  const redOffTex = createFresnelLensTexture('#3b0e0e', '#170505');

  const lensSpecs = [
    { y:  0.34, lit: true,  tex: greenFresnelTex, color: '#136b3c', emissive: '#1dff86' },
    { y:  0.00, lit: false, tex: amberOffTex,     color: '#38260c', emissive: '#000000' },
    { y: -0.34, lit: false, tex: redOffTex,       color: '#360d0d', emissive: '#000000' },
  ];

  let activeLensMat = null;
  let internalBounceMat = null;

  for (const ls of lensSpecs) {
    const unit = new THREE.Group();
    unit.position.set(0, ls.y, 0.014); // Flush with front face of black shield!

    // Thick-walled deep matte black lens barrel (z = -0.006..+0.099)
    const barrel = new THREE.Mesh(barrelGeo, barrelMatteMat);
    barrel.position.z = -0.006;
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    unit.add(barrel);

    // Light-tight back plate behind the lens
    const backSeal = new THREE.Mesh(sealDiskGeo, barrelMatteMat);
    backSeal.position.z = 0.002;
    unit.add(backSeal);

    // Thick-walled solid sloped visor tightly fitted around barrel & embedded into shield (zero gaps!)
    const visor = new THREE.Mesh(visorGeo, barrelMatteMat);
    visor.castShadow = true;
    visor.receiveShadow = true;
    unit.add(visor);

    // Recessed convex Fresnel lens (front apex at z = 0.036, deep inside the 10cm barrel & 36cm hood!)
    const lensMat = ls.lit
      ? new THREE.MeshStandardMaterial({
          map: ls.tex,
          color: ls.color,
          emissive: new THREE.Color(ls.emissive),
          emissiveMap: ls.tex,
          emissiveIntensity: 3.4,
          roughness: 0.14,
          metalness: 0.05,
          side: THREE.FrontSide,
        })
      : new THREE.MeshStandardMaterial({
          map: ls.tex,
          color: ls.color,
          roughness: 0.22,
          metalness: 0.08,
          envMapIntensity: 0.65,
          side: THREE.FrontSide,
        });

    if (ls.lit) activeLensMat = lensMat;

    const lens = new THREE.Mesh(lensDomeGeo, lensMat);
    // Dome base sits at z = +0.014, convex apex at z = +0.059 (deep inside 10cm barrel & 36cm hood)
    lens.position.z = -0.056;
    unit.add(lens);

    // For active green lens: subtle internal green reflection strictly on the LOWER inner wall of the barrel!
    if (ls.lit) {
      const bounceGeo = new THREE.CylinderGeometry(
        0.090, 0.090, 0.072, 16, 1, true, -Math.PI * 0.24, Math.PI * 0.48
      );
      bounceGeo.rotateX(Math.PI / 2);
      internalBounceMat = new THREE.MeshBasicMaterial({
        color: '#0e6e3b',
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.BackSide, // Strictly on inner lower wall facing upward into the dark barrel
      });
      const innerBounce = new THREE.Mesh(bounceGeo, internalBounceMat);
      innerBounce.position.z = 0.064;
      unit.add(innerBounce);
    }

    headGroup.add(unit);
  }

  // 7. Narrow Directional Signal SpotLight + Depth-Occluded Narrow Optical Beam Cone
  // Placed strictly inside/at mouth of top barrel pointing forward & slightly down along tracks:
  // ZERO bleed behind or onto the frame/visors!
  const sigLight = new THREE.SpotLight('#22ff88', 15.0, 17.5, 0.27, 0.78, 1.85);
  sigLight.position.set(0, 0.34, 0.12);
  sigLight.target.position.set(0, -1.85, 11.5);
  sigLight.castShadow = true;
  sigLight.shadow.mapSize.set(512, 512);
  sigLight.shadow.camera.near = 0.28;
  sigLight.shadow.camera.far = 16.5;
  sigLight.shadow.bias = -0.0005;
  sigLight.shadow.normalBias = 0.022;
  headGroup.add(sigLight, sigLight.target);

  // Subtle depth-tested narrow volumetric beam cone originating inside top barrel (naturally occluded by visor & mast!)
  const beamLen = 4.2;
  const beamGeo = new THREE.CylinderGeometry(0.084, 0.084 + beamLen * Math.tan(0.18), beamLen, 24, 10, true);
  beamGeo.translate(0, -beamLen * 0.5, 0);
  const beamMat = createSignalBeamMaterial('#22ff88', beamLen);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 0.34, 0.05);
  const sigDir = new THREE.Vector3(0, -1.85 - 0.34, 11.5 - 0.12).normalize();
  beamMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), sigDir);
  beamMesh.renderOrder = 3;
  headGroup.add(beamMesh);

  sigGroup.add(headGroup);

  function updateSignal(elapsed, fogMul = 1.0) {
    const pulse = 0.96 + 0.04 * Math.sin(elapsed * 2.4);
    sigLight.intensity = 15.0 * pulse;
    if (activeLensMat) activeLensMat.emissiveIntensity = 3.4 * pulse;
    if (internalBounceMat) internalBounceMat.opacity = 0.46 * pulse;
    beamMat.uniforms.uFogBoost.value = fogMul;
    beamMat.uniforms.uOpacity.value = 0.13 * pulse;
  }

  return { group: sigGroup, updateSignal };
}
