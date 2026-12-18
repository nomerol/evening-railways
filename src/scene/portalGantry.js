import * as THREE from 'three';
import {
  TRACK_CENTERS,
  TOWER_X,
  TRUSS_BOTTOM_Y,
  TRUSS_TOP_Y,
  TRUSS_DEPTH,
} from '../config/constants.js';
import {
  createTriplanarConcreteMaterial,
  createTriplanarSteelMaterial,
} from '../materials/textures.js';

/**
 * Builds a chamfered concrete block (vertical box with bevelled corners & top/bottom edges)
 * so foundation silhouettes catch crisp, realistic light edges.
 */
function createChamferedBlockGeometry(w, h, d, bevel = 0.024) {
  const hw = w * 0.5 - bevel;
  const hd = d * 0.5 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo( hw, -hd);
  shape.lineTo( hw,  hd);
  shape.lineTo(-hw,  hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  // Center cleanly around Y = 0
  geo.computeBoundingBox();
  const cy = (geo.boundingBox.min.y + geo.boundingBox.max.y) * 0.5;
  geo.translate(0, -cy, 0);
  return geo;
}

export function createPortalGantry(textures) {
  const group = new THREE.Group();

  // 1) World-space triplanar weathered galvanized / dark structural truss steel (zero UV stretching)
  const steelMat = createTriplanarSteelMaterial(textures, {
    triScale: 0.88,
    normalStrength: 0.75,
    envMapIntensity: 0.68,
  });

  // 2) Smoother non-chrome satin painted/galvanized tubular steel for handrails, ladder & safety cage
  const handrailMat = new THREE.MeshStandardMaterial({
    color: '#535e6a',
    roughness: 0.38,
    metalness: 0.68,
    envMapIntensity: 0.60,
  });

  // 2b) Slightly darker cast-iron / galvanized hardware material for pass-through clamps, sleeves & end caps
  const clampMat = new THREE.MeshStandardMaterial({
    color: '#3a4450',
    roughness: 0.46,
    metalness: 0.74,
    envMapIntensity: 0.62,
  });

  // 2c) Clamp base flanges with polygonOffset so plates resting on top chords / concrete have zero Z-fighting
  const clampFlangeMat = new THREE.MeshStandardMaterial({
    color: '#39434f',
    roughness: 0.50,
    metalness: 0.72,
    envMapIntensity: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // 3) Darker slightly rusty bolt & fastener hardware material
  const boltMat = new THREE.MeshStandardMaterial({
    color: '#3f312a',
    map: textures.railRust.map,
    roughnessMap: textures.railRust.roughnessMap,
    roughness: 0.82,
    metalness: 0.52,
    envMapIntensity: 0.46,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#2e3742',
    roughness: 0.56,
    metalness: 0.64,
    envMapIntensity: 0.62,
  });

  const hardwareMat = new THREE.MeshStandardMaterial({
    color: '#4c5662',
    roughness: 0.48,
    metalness: 0.72,
    envMapIntensity: 0.64,
  });

  // Dedicated overlay/baseplate material (triplanar steel + polygonOffset to guarantee zero Z-fighting)
  const overlayPlateMat = createTriplanarSteelMaterial(textures, {
    triScale: 0.88,
    normalStrength: 0.70,
    envMapIntensity: 0.64,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const groutMat = new THREE.MeshStandardMaterial({
    color: '#32373d',
    roughness: 0.92,
    metalness: 0.04,
  });

  const concreteMat = createTriplanarConcreteMaterial(textures);

  const beamMatrices = [];
  const railTubeMatrices = [];
  const clampTubeMatrices = [];
  const clampBoxMatrices = [];
  const cornerHubMatrices = [];
  const endCapMatrices = [];
  const boltMatrices = [];
  const rungMatrices = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  function pushBeam(a, b, w, d = w) {
    tmpDir.subVectors(b, a);
    const len = tmpDir.length();
    if (len < 1e-4) return;
    tmpPos.addVectors(a, b).multiplyScalar(0.5);
    tmpDir.normalize();
    tmpQuat.setFromUnitVectors(upVec, tmpDir);
    tmpScale.set(w, len, d);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    beamMatrices.push(tmpMat.clone());
  }

  function pushRailTube(a, b, diameter) {
    tmpDir.subVectors(b, a);
    const len = tmpDir.length();
    if (len < 1e-4) return;
    tmpPos.addVectors(a, b).multiplyScalar(0.5);
    tmpDir.normalize();
    tmpQuat.setFromUnitVectors(upVec, tmpDir);
    tmpScale.set(diameter, len, diameter);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    railTubeMatrices.push(tmpMat.clone());
  }

  function pushClampTube(a, b, diameter) {
    tmpDir.subVectors(b, a);
    const len = tmpDir.length();
    if (len < 1e-4) return;
    tmpPos.addVectors(a, b).multiplyScalar(0.5);
    tmpDir.normalize();
    tmpQuat.setFromUnitVectors(upVec, tmpDir);
    tmpScale.set(diameter, len, diameter);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    clampTubeMatrices.push(tmpMat.clone());
  }

  function pushClampBox(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    tmpPos.set(x, y, z);
    tmpQuat.setFromEuler(new THREE.Euler(rx, ry, rz));
    tmpScale.set(sx, sy, sz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    clampBoxMatrices.push(tmpMat.clone());
  }

  function pushCornerHub(x, y, z, diameter) {
    tmpPos.set(x, y, z);
    tmpQuat.identity();
    tmpScale.set(diameter, diameter, diameter);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    cornerHubMatrices.push(tmpMat.clone());
  }

  function pushEndCap(pos, dir, diameter) {
    tmpDir.copy(dir).normalize();
    tmpQuat.setFromUnitVectors(upVec, tmpDir);
    tmpScale.set(diameter, diameter, diameter);
    tmpMat.compose(pos, tmpQuat, tmpScale);
    endCapMatrices.push(tmpMat.clone());
  }

  function pushBox(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    tmpPos.set(x, y, z);
    tmpQuat.setFromEuler(new THREE.Euler(rx, ry, rz));
    tmpScale.set(sx, sy, sz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    beamMatrices.push(tmpMat.clone());
  }

  function pushBolt(x, y, z, rx = 0, ry = 0, rz = 0, scale = 1.0) {
    tmpPos.set(x, y, z);
    tmpQuat.setFromEuler(new THREE.Euler(rx, ry, rz));
    tmpScale.set(scale, scale, scale);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    boltMatrices.push(tmpMat.clone());
  }

  // A. Massive Stepped Concrete Foundations (Left & Right) — Strictly Layered, Zero Coplanar Faces!
  const plinthTopY = 0.50;
  const pedTopY = 0.74;
  const concreteCapTopY = 0.785;          // Chamfered concrete cap top face
  const groutH = 0.025;                   // Levelling mortar step (+2.5 cm clear separation above concrete)
  const plateH = 0.048;                   // Heavy steel baseplate thickness
  const plateBottomY = concreteCapTopY + groutH;  // 0.810
  const plateTopY = plateBottomY + plateH;        // 0.858 — exact seat for columns, gussets & anchor washers

  const capFrustumGeo = new THREE.CylinderGeometry(0.96, 1.06, concreteCapTopY - pedTopY, 4);
  capFrustumGeo.rotateY(Math.PI / 4); // Exact 1.50 m -> 1.36 m chamfered square concrete cap

  const washerGeo = new THREE.CylinderGeometry(0.042, 0.044, 0.014, 10);
  const nutGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.028, 6);
  const studGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.042, 8);

  const washerMat = hardwareMat.clone();
  washerMat.polygonOffset = true;
  washerMat.polygonOffsetFactor = -1;
  washerMat.polygonOffsetUnits = -1;

  const plinthGeo = createChamferedBlockGeometry(1.96, 0.72, 1.96, 0.026);
  const pedGeo = createChamferedBlockGeometry(1.50, pedTopY - plinthTopY, 1.50, 0.020);

  for (const side of [-1, 1]) {
    const fx = side * TOWER_X;

    // 1) Buried wider lower chamfered concrete plinth (y = -0.22 .. 0.50)
    const plinth = new THREE.Mesh(plinthGeo, concreteMat);
    plinth.position.set(fx, plinthTopY - 0.36, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    // 2) Upper stepped chamfered concrete pedestal (y = 0.50 .. 0.74)
    const ped = new THREE.Mesh(pedGeo, concreteMat);
    ped.position.set(fx, (plinthTopY + pedTopY) * 0.5, 0);
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    // 3) Chamfered bevelled concrete plinth crown (y = 0.74 .. 0.785)
    const cap = new THREE.Mesh(capFrustumGeo, concreteMat);
    cap.position.set(fx, (pedTopY + concreteCapTopY) * 0.5, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // 4) Non-shrink levelling grout pad (y = 0.785 .. 0.810) raising steel plate cleanly above concrete
    const groutPad = new THREE.Mesh(new THREE.BoxGeometry(1.28, groutH, 1.28), groutMat);
    groutPad.position.set(fx, concreteCapTopY + groutH * 0.5, 0);
    groutPad.castShadow = true;
    groutPad.receiveShadow = true;
    group.add(groutPad);

    // 5) Heavy steel baseplate (y = 0.810 .. 0.858) with polygonOffset — ZERO Z-fighting!
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.22, plateH, 1.22), overlayPlateMat);
    basePlate.position.set(fx, plateBottomY + plateH * 0.5, 0);
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    group.add(basePlate);

    // 6) Welded vertical stiffener gusset ribs sitting flush ON TOP of baseplate (y = 0.858 .. 1.098)
    for (const gx of [-0.46, 0.46]) {
      for (const gz of [-0.46, 0.46]) {
        pushBox(fx + gx, plateTopY + 0.12, gz, 0.032, 0.24, 0.16);
        pushBox(fx + gx, plateTopY + 0.12, gz, 0.16, 0.24, 0.032);
      }
    }

    // 7) 8 Heavy anchor assemblies (washer + hex nut + threaded stud) seated strictly on plateTopY
    const anchorOffsets = [
      [-0.52, -0.32], [-0.52, 0.32], [0.52, -0.32], [0.52, 0.32],
      [-0.32, -0.52], [0.32, -0.52], [-0.32, 0.52], [0.32, 0.52],
    ];
    for (const [ax, az] of anchorOffsets) {
      const washer = new THREE.Mesh(washerGeo, washerMat);
      washer.position.set(fx + ax, plateTopY + 0.007, az);
      washer.receiveShadow = true;
      group.add(washer);

      const nut = new THREE.Mesh(nutGeo, boltMat);
      nut.position.set(fx + ax, plateTopY + 0.014 + 0.014, az);
      nut.castShadow = true;
      group.add(nut);

      const stud = new THREE.Mesh(studGeo, boltMat);
      stud.position.set(fx + ax, plateTopY + 0.042 + 0.021, az);
      group.add(stud);
    }
  }

  // B. Two Tapered Lattice Steel Towers — Cleanly Aligned to TRUSS_BOTTOM_Y (6.75) & TRUSS_TOP_Y (8.15)
  const towerBottomY = plateTopY;
  const towerTopY = TRUSS_TOP_Y;
  const chordHalf = 0.044; // half of 0.088m main tower corner chord
  const lowerBays = 7;     // 7 lattice bays ending strictly on TRUSS_BOTTOM_Y

  function towerHalfWAtY(y) {
    const t = THREE.MathUtils.clamp((y - towerBottomY) / (TRUSS_BOTTOM_Y - towerBottomY), 0, 1);
    return THREE.MathUtils.lerp(0.48, 0.37, t);
  }

  function towerHalfDAtY(y) {
    const t = THREE.MathUtils.clamp((y - towerBottomY) / (TRUSS_BOTTOM_Y - towerBottomY), 0, 1);
    return THREE.MathUtils.lerp(0.48, TRUSS_DEPTH * 0.5, t);
  }

  function towerFrontOuterZ(y) {
    return towerHalfDAtY(y) + chordHalf;
  }

  function towerPointAtY(side, y, cx, cz) {
    return new THREE.Vector3(side * TOWER_X + cx * towerHalfWAtY(y), y, cz * towerHalfDAtY(y));
  }

  for (const side of [-1, 1]) {
    // Lower tapered corner chords (baseplate -> TRUSS_BOTTOM_Y) + vertical portal head chords (TRUSS_BOTTOM_Y -> TRUSS_TOP_Y)
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        const pBase = towerPointAtY(side, towerBottomY, cx, cz);
        const pMid = towerPointAtY(side, TRUSS_BOTTOM_Y, cx, cz);
        const pTop = towerPointAtY(side, towerTopY, cx, cz);
        pushBeam(pBase, pMid, 0.088, 0.088);
        pushBeam(pMid, pTop, 0.090, 0.090);
      }
    }

    // Lower 7 lattice bays ending strictly at TRUSS_BOTTOM_Y (zero random diagonals crossing into horizontal truss!)
    for (let i = 0; i <= lowerBays; i++) {
      const y = THREE.MathUtils.lerp(towerBottomY, TRUSS_BOTTOM_Y, i / lowerBays);
      const yRing = i === 0 ? y + 0.036 : y;
      const c00 = towerPointAtY(side, yRing, -1, -1);
      const c10 = towerPointAtY(side, yRing,  1, -1);
      const c01 = towerPointAtY(side, yRing, -1,  1);
      const c11 = towerPointAtY(side, yRing,  1,  1);

      pushBeam(c00, c10, 0.048);
      pushBeam(c01, c11, 0.048);
      pushBeam(c00, c01, 0.048);
      pushBeam(c10, c11, 0.048);

      if (i > 0) {
        for (const c of [c00, c10, c01, c11]) {
          pushBox(c.x, c.y, c.z, 0.13, 0.15, 0.13);
          pushBolt(c.x, c.y + 0.038, c.z + (c.z > 0 ? 0.072 : -0.072), Math.PI / 2, 0, 0, 0.85);
          pushBolt(c.x, c.y - 0.038, c.z + (c.z > 0 ? 0.072 : -0.072), Math.PI / 2, 0, 0, 0.85);
        }
      }

      if (i < lowerBays) {
        const yNext = THREE.MathUtils.lerp(towerBottomY, TRUSS_BOTTOM_Y, (i + 1) / lowerBays);
        const n00 = towerPointAtY(side, yNext, -1, -1);
        const n10 = towerPointAtY(side, yNext,  1, -1);
        const n01 = towerPointAtY(side, yNext, -1,  1);
        const n11 = towerPointAtY(side, yNext,  1,  1);

        pushBeam(c01, n11, 0.036);
        pushBeam(c11, n01, 0.036);
        pushBeam(c00, n10, 0.036);
        pushBeam(c10, n00, 0.036);

        if (i % 2 === 0) {
          pushBeam(c00, n01, 0.036);
          pushBeam(c10, n11, 0.036);
        } else {
          pushBeam(c01, n00, 0.036);
          pushBeam(c11, n10, 0.036);
        }
      }
    }

    // Dedicated clean upper portal node bay (TRUSS_BOTTOM_Y -> TRUSS_TOP_Y): aligned braces + gussets seated strictly below catwalkY
    const b00 = towerPointAtY(side, TRUSS_BOTTOM_Y, -1, -1);
    const b10 = towerPointAtY(side, TRUSS_BOTTOM_Y,  1, -1);
    const b01 = towerPointAtY(side, TRUSS_BOTTOM_Y, -1,  1);
    const b11 = towerPointAtY(side, TRUSS_BOTTOM_Y,  1,  1);
    const t00 = towerPointAtY(side, TRUSS_TOP_Y, -1, -1);
    const t10 = towerPointAtY(side, TRUSS_TOP_Y,  1, -1);
    const t01 = towerPointAtY(side, TRUSS_TOP_Y, -1,  1);
    const t11 = towerPointAtY(side, TRUSS_TOP_Y,  1,  1);

    // Top ring crossbars & outer side X-braces inside portal head
    pushBeam(t00, t01, 0.052);
    pushBeam(t10, t11, 0.052);
    pushBeam(b01, t11, 0.040);
    pushBeam(b11, t01, 0.040);
    pushBeam(b00, t10, 0.040);
    pushBeam(b10, t00, 0.040);
    if (side > 0) {
      pushBeam(b10, t11, 0.038);
      pushBeam(b11, t10, 0.038);
    } else {
      pushBeam(b00, t01, 0.038);
      pushBeam(b01, t00, 0.038);
    }

    // Upper node gusset plates shifted slightly downward (-0.018 m) so they never pierce catwalk grating!
    for (const c of [t00, t10, t01, t11]) {
      pushBox(c.x, c.y - 0.018, c.z, 0.14, 0.11, 0.14);
      pushBolt(c.x, c.y - 0.005, c.z + (c.z > 0 ? 0.076 : -0.076), Math.PI / 2, 0, 0, 0.85);
      pushBolt(c.x, c.y - 0.045, c.z + (c.z > 0 ? 0.076 : -0.076), Math.PI / 2, 0, 0, 0.85);
    }
  }

  // C. Horizontal Spatial Cross-Beam (Жесткая поперечина — ends cleanly aligned with outer tower/ladder plane)
  const spanHalf = TOWER_X + 0.56;
  const beamBays = 12;
  const halfD = TRUSS_DEPTH * 0.5;
  const beamFrontOuterZ = halfD + 0.0475; // half of 0.095m horizontal main chord

  for (const y of [TRUSS_BOTTOM_Y, TRUSS_TOP_Y]) {
    for (const cz of [-1, 1]) {
      pushBeam(
        new THREE.Vector3(-spanHalf, y, cz * halfD),
        new THREE.Vector3( spanHalf, y, cz * halfD),
        0.095,
        0.095
      );
    }
  }

  for (let i = 0; i <= beamBays; i++) {
    const x = THREE.MathUtils.lerp(-spanHalf, spanHalf, i / beamBays);
    const b0 = new THREE.Vector3(x, TRUSS_BOTTOM_Y, -halfD);
    const b1 = new THREE.Vector3(x, TRUSS_BOTTOM_Y,  halfD);
    const t0 = new THREE.Vector3(x, TRUSS_TOP_Y,    -halfD);
    const t1 = new THREE.Vector3(x, TRUSS_TOP_Y,     halfD);

    pushBeam(b0, t0, 0.052);
    pushBeam(b1, t1, 0.052);
    pushBeam(b0, b1, 0.050);
    pushBeam(t0, t1, 0.050);

    if (i % 2 === 0 && i > 0 && i < beamBays) {
      for (const y of [TRUSS_BOTTOM_Y, TRUSS_TOP_Y]) {
        const gY = y === TRUSS_TOP_Y ? y - 0.018 : y;
        const gH = y === TRUSS_TOP_Y ? 0.11 : 0.14;
        for (const cz of [-1, 1]) {
          pushBox(x, gY, cz * (halfD + 0.01), 0.24, gH, 0.035);
          pushBolt(x - 0.07, gY + 0.025, cz * (halfD + 0.035), Math.PI / 2, 0, 0, 0.8);
          pushBolt(x + 0.07, gY + 0.025, cz * (halfD + 0.035), Math.PI / 2, 0, 0, 0.8);
          pushBolt(x - 0.07, gY - 0.025, cz * (halfD + 0.035), Math.PI / 2, 0, 0, 0.8);
          pushBolt(x + 0.07, gY - 0.025, cz * (halfD + 0.035), Math.PI / 2, 0, 0, 0.8);
        }
      }
    }

    if (i < beamBays) {
      const xNext = THREE.MathUtils.lerp(-spanHalf, spanHalf, (i + 1) / beamBays);
      const nb0 = new THREE.Vector3(xNext, TRUSS_BOTTOM_Y, -halfD);
      const nb1 = new THREE.Vector3(xNext, TRUSS_BOTTOM_Y,  halfD);
      const nt0 = new THREE.Vector3(xNext, TRUSS_TOP_Y,    -halfD);
      const nt1 = new THREE.Vector3(xNext, TRUSS_TOP_Y,     halfD);

      if (i % 2 === 0) {
        pushBeam(b1, nt1, 0.044);
        pushBeam(b0, nt0, 0.044);
        pushBeam(b0, nb1, 0.034);
        pushBeam(t0, nt1, 0.034);
      } else {
        pushBeam(t1, nb1, 0.044);
        pushBeam(t0, nb0, 0.044);
        pushBeam(b1, nb0, 0.034);
        pushBeam(t1, nt0, 0.034);
      }
    }
  }

  // Corner knee braces (подкосы) — seated accurately onto exact tapered tower inner chord coordinates
  const kneeY = THREE.MathUtils.lerp(towerBottomY, TRUSS_BOTTOM_Y, 5 / lowerBays); // exact 5th bay ring!
  for (const side of [-1, 1]) {
    const innerXAtKnee = side * (TOWER_X - towerHalfWAtY(kneeY));
    const innerXAtTop  = side * (TOWER_X - towerHalfWAtY(TRUSS_BOTTOM_Y));
    const kneeHalfD    = towerHalfDAtY(kneeY);
    const beamAttachX  = side * (TOWER_X - 1.95);
    for (const cz of [-1, 1]) {
      const pTower  = new THREE.Vector3(innerXAtKnee, kneeY, cz * kneeHalfD);
      const pBeam   = new THREE.Vector3(beamAttachX, TRUSS_BOTTOM_Y, cz * halfD);
      const pCorner = new THREE.Vector3(innerXAtTop, TRUSS_BOTTOM_Y, cz * halfD);
      pushBeam(pTower, pBeam, 0.076, 0.076);
      const pMid = new THREE.Vector3().lerpVectors(pTower, pBeam, 0.5);
      pushBeam(pMid, pCorner, 0.042);
    }
    const midX = (innerXAtKnee + beamAttachX) * 0.5;
    const midY = (kneeY + TRUSS_BOTTOM_Y) * 0.5;
    const midD = (kneeHalfD + halfD) * 0.5;
    pushBeam(
      new THREE.Vector3(midX, midY, -midD),
      new THREE.Vector3(midX, midY,  midD),
      0.042
    );
  }

  // D. Overhead Suspension Insulators
  const insulatorGeo = new THREE.CylinderGeometry(0.075, 0.088, 0.042, 12);
  const insulatorMat = new THREE.MeshStandardMaterial({
    color: '#2c4654',
    roughness: 0.22,
    metalness: 0.1,
    envMapIntensity: 1.5,
  });
  for (const tx of TRACK_CENTERS) {
    pushBeam(
      new THREE.Vector3(tx, TRUSS_BOTTOM_Y, 0),
      new THREE.Vector3(tx, TRUSS_BOTTOM_Y - 0.62, 0),
      0.026
    );
    for (let k = 0; k < 3; k++) {
      const disc = new THREE.Mesh(insulatorGeo, insulatorMat);
      disc.position.set(tx, TRUSS_BOTTOM_Y - 0.24 - k * 0.09, 0);
      group.add(disc);
    }
    pushBox(tx, TRUSS_BOTTOM_Y - 0.64, 0, 0.16, 0.05, 0.12);
  }

  // E. Darker Matte Grated Catwalk on Top of the Truss with Industrial Pass-Through Handrail Fittings
  const catwalkY = TRUSS_TOP_Y + 0.06;
  const topChordTopY = TRUSS_TOP_Y + 0.0475; // Exact top face of 0.095 m horizontal truss chord (8.1975)
  const catwalkHalfL = spanHalf - 0.07; // -6.04 .. +6.04, ending cleanly right at ladder step-through
  const catwalkLen = catwalkHalfL * 2;
  const catwalkW = 0.778;
  const kickplateZ = 0.382; // Outer kickplate plane flush with grating edge (z = +-0.375..0.389)
  const railZ = 0.422;      // Stanchion & handrail centerline seated squarely over top truss chord (clear of kickplate)
  const railTopH = 1.06;
  const railMidH = 0.54;
  const railTopY = catwalkY + railTopH;
  const railMidY = catwalkY + railMidH;
  const railLeftExt = 0.034; // Short capped overhang past left corner clamps

  // Longitudinal steel stringers supporting the grating & kickplates flush on the truss top crossbars (zero air gap)
  for (const sz of [-1, 1]) {
    pushBox(0, catwalkY - 0.018, sz * 0.380, catwalkLen, 0.036, 0.044);
  }

  // Enforce exact uniform metric texel density (0.39 m/tile) along both length and width of the grating deck
  const gratingTileM = 0.39;
  textures.grating.map.repeat.set(catwalkLen / gratingTileM, catwalkW / gratingTileM);
  textures.grating.alphaMap.repeat.set(catwalkLen / gratingTileM, catwalkW / gratingTileM);

  const gratingMat = new THREE.MeshStandardMaterial({
    map: textures.grating.map,
    alphaMap: textures.grating.alphaMap,
    alphaTest: 0.35,
    roughness: 0.74,
    metalness: 0.46,
    envMapIntensity: 0.36,
    side: THREE.DoubleSide,
  });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(catwalkLen, catwalkW), gratingMat);
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, catwalkY, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Side toe-boards (kickplates) + closed left-end kickplate + right-end side cheek kickplates around ladder entry
  pushBox(0, catwalkY + 0.06,  kickplateZ, catwalkLen, 0.12, 0.014);
  pushBox(0, catwalkY + 0.06, -kickplateZ, catwalkLen, 0.12, 0.014);
  pushBox(-catwalkHalfL, catwalkY + 0.06, 0, 0.014, 0.12, kickplateZ * 2);

  const ladX = spanHalf; // 6.11 — exact outer chord plane of right truss end
  const ladHalfW = 0.21;
  const sideCheekW = kickplateZ - ladHalfW;
  for (const sz of [-1, 1]) {
    pushBox(catwalkHalfL, catwalkY + 0.06, sz * (ladHalfW + sideCheekW * 0.5), 0.014, 0.12, sideCheekW);
  }

  // Helper: add split pass-through clamp assembly (vertical sleeve + dual horizontal collar rings with 6 mm split gap + ears & pinch bolt)
  function addMidPassThroughClamp(px, y, sz) {
    const rz = sz * railZ;
    // Vertical collar sleeve wrapping stanchion
    pushClampTube(new THREE.Vector3(px, y - 0.038, rz), new THREE.Vector3(px, y + 0.038, rz), 0.042);
    // Slightly recessed inner barrel visible inside the 6 mm central split gap
    pushClampTube(new THREE.Vector3(px - 0.034, y, rz), new THREE.Vector3(px + 0.034, y, rz), 0.038);
    // Dual coaxial split clamp rings (slightly larger diameter with crisp gap)
    pushClampTube(new THREE.Vector3(px - 0.034, y, rz), new THREE.Vector3(px - 0.003, y, rz), 0.046);
    pushClampTube(new THREE.Vector3(px + 0.003, y, rz), new THREE.Vector3(px + 0.034, y, rz), 0.046);
    // Split tightening flange ears + horizontal pinch bolt on outer lower edge
    const earZ = rz + sz * 0.022;
    const earY = y - 0.016;
    pushClampBox(px - 0.009, earY, earZ, 0.008, 0.018, 0.016);
    pushClampBox(px + 0.009, earY, earZ, 0.008, 0.018, 0.016);
    pushBolt(px, earY, earZ + sz * 0.004, 0, 0, Math.PI / 2, 0.52);
  }

  // Helper: add top-rail pass-through saddle tee (stanchion seats inside vertical stem; continuous top rail passes cleanly through barrel)
  function addTopPassThroughTee(px, y, sz) {
    const rz = sz * railZ;
    // Vertical socket stem receiving top of stanchion cleanly (zero protruding stub!)
    pushClampTube(new THREE.Vector3(px, y - 0.050, rz), new THREE.Vector3(px, y + 0.004, rz), 0.042);
    // Recessed inner sleeve + dual split horizontal barrel rings around continuous top rail
    pushClampTube(new THREE.Vector3(px - 0.036, y, rz), new THREE.Vector3(px + 0.036, y, rz), 0.038);
    pushClampTube(new THREE.Vector3(px - 0.036, y, rz), new THREE.Vector3(px - 0.003, y, rz), 0.046);
    pushClampTube(new THREE.Vector3(px + 0.003, y, rz), new THREE.Vector3(px + 0.036, y, rz), 0.046);
    // Outer locking set-screw on stem
    pushBolt(px, y - 0.028, rz + sz * 0.023, Math.PI / 2, 0, 0, 0.52);
  }

  // Tubular handrail stanchions seated solidly in bolted base flanges on the top chord, ending inside top pass-through tees!
  const railPostCount = 11;
  for (let i = 0; i <= railPostCount; i++) {
    const px = THREE.MathUtils.lerp(-catwalkHalfL, catwalkHalfL, i / railPostCount);
    const isLeftEnd = i === 0;
    const isRightEnd = i === railPostCount;

    for (const sz of [-1, 1]) {
      const rz = sz * railZ;

      // Vertical stanchion pipe: seated deep inside base flange/socket -> terminates cleanly inside top tee
      pushRailTube(
        new THREE.Vector3(px, topChordTopY + 0.012, rz),
        new THREE.Vector3(px, railTopY - 0.006, rz),
        0.030
      );

      // Heavy bolted base flange seated flush on top truss chord (y = 8.1975..8.2135, clear of kickplate)
      const flangeZ = sz * 0.432;
      pushClampBox(px, topChordTopY + 0.008, flangeZ, 0.096, 0.016, 0.082);
      // Stepped cast collar ring + cylindrical stanchion base socket
      pushClampTube(
        new THREE.Vector3(px, topChordTopY + 0.015, rz),
        new THREE.Vector3(px, topChordTopY + 0.026, rz),
        0.054
      );
      pushClampTube(
        new THREE.Vector3(px, topChordTopY + 0.024, rz),
        new THREE.Vector3(px, topChordTopY + 0.078, rz),
        0.044
      );
      // 4 anchor bolts securing base flange onto top chord
      for (const bx of [-0.033, 0.033]) {
        for (const bz of [-0.026, 0.026]) {
          pushBolt(px + bx, topChordTopY + 0.020, flangeZ + bz, 0, 0, 0, 0.58);
        }
      }

      // Welded/bolted kickplate-to-stanchion fastening clip bridging kickplate (0.389) to stanchion (0.422)
      pushClampBox(px, catwalkY + 0.062, sz * 0.402, 0.024, 0.030, 0.034);
      pushBolt(px, catwalkY + 0.062, rz + sz * 0.017, Math.PI / 2, 0, 0, 0.50);

      // Mid-rail & top-rail pass-through clamps at every stanchion
      addMidPassThroughClamp(px, railMidY, sz);
      addTopPassThroughTee(px, railTopY, sz);

      // Corner 3-way hubs & cross-rail sockets at left closed end
      if (isLeftEnd) {
        for (const ry of [railMidY, railTopY]) {
          pushCornerHub(px, ry, rz, 0.046);
          pushClampTube(
            new THREE.Vector3(px, ry, rz),
            new THREE.Vector3(px, ry, rz - sz * 0.042),
            0.044
          );
        }
      }

      // Right-end transition hubs meeting ladder exit grab-rail & mid closure bar
      if (isRightEnd) {
        pushCornerHub(px, railTopY, rz, 0.046);
        pushCornerHub(px, railMidY, rz, 0.046);
      }
    }
  }

  // Continuous uninterrupted longitudinal handrails passing cleanly through all 12 clamp nodes + domed left-end caps
  for (const ry of [railMidY, railTopY]) {
    for (const sz of [-1, 1]) {
      const rz = sz * railZ;
      pushRailTube(
        new THREE.Vector3(-catwalkHalfL - railLeftExt, ry, rz),
        new THREE.Vector3( catwalkHalfL, ry, rz),
        0.032
      );
      pushEndCap(
        new THREE.Vector3(-catwalkHalfL - railLeftExt, ry, rz),
        new THREE.Vector3(-1, 0, 0),
        0.033
      );
    }
    // Closed left-end cross-rail seated cleanly inside both corner 3-way sockets
    pushRailTube(
      new THREE.Vector3(-catwalkHalfL, ry, -railZ),
      new THREE.Vector3(-catwalkHalfL, ry,  railZ),
      0.032
    );
  }

  // F. Technical Ladder with Closed Safety Cage, Base Flanges, Clamp Fittings & Smooth Handrail Exit
  const ladBottomY = concreteCapTopY;
  const ladRailBendY = railTopY - 0.14; // Smooth curved transition begins 14 cm below top rail
  const cageBottomY = 2.45;
  const cageTopY = railTopY;            // Topmost hoop aligns strictly with top handrail
  const cageMidY = railMidY;            // Mid hoop aligns strictly with mid handrail

  // Ladder vertical stiles seated in concrete base flanges, curving smoothly via coupling sleeves into catwalk top rail
  for (const sz of [-1, 1]) {
    const lz = sz * ladHalfW;
    const rz = sz * railZ;
    pushRailTube(
      new THREE.Vector3(ladX, ladBottomY + 0.012, lz),
      new THREE.Vector3(ladX, ladRailBendY, lz),
      0.034
    );

    // Bolted steel base flange + socket collar anchoring each ladder stile onto right concrete cap
    pushClampBox(ladX, ladBottomY + 0.008, lz, 0.092, 0.016, 0.092);
    pushClampTube(
      new THREE.Vector3(ladX, ladBottomY + 0.016, lz),
      new THREE.Vector3(ladX, ladBottomY + 0.072, lz),
      0.048
    );
    for (const bx of [-0.031, 0.031]) {
      for (const bz of [-0.031, 0.031]) {
        pushBolt(ladX + bx, ladBottomY + 0.020, lz + bz, 0, 0, 0, 0.58);
      }
    }

    // Coupling collar where straight ladder stile transitions into curved grab-rail elbow
    pushClampTube(
      new THREE.Vector3(ladX, ladRailBendY - 0.024, lz),
      new THREE.Vector3(ladX, ladRailBendY + 0.024, lz),
      0.044
    );

    // Smooth curved grab-rail elbow transitioning ladder stile directly into catwalk top handrail corner hub
    const exitCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ladX, ladRailBendY, lz),
      new THREE.Vector3(ladX, railTopY - 0.02, lz),
      new THREE.Vector3(ladX - 0.02, railTopY, lz + sz * 0.07),
      new THREE.Vector3(catwalkHalfL, railTopY, rz),
    ]);
    const exitTube = new THREE.Mesh(new THREE.TubeGeometry(exitCurve, 16, 0.0165, 10, false), handrailMat);
    exitTube.castShadow = true;
    group.add(exitTube);

    // Mid-rail & deck-level horizontal closure bars tying ladder stile cleanly to catwalk end stanchion with end clamps
    const midA = new THREE.Vector3(ladX, cageMidY, lz);
    const midB = new THREE.Vector3(catwalkHalfL, cageMidY, rz);
    pushRailTube(midA, midB, 0.028);
    // Clamp collars at both ends of mid closure bar
    pushClampTube(new THREE.Vector3(ladX, cageMidY - 0.024, lz), new THREE.Vector3(ladX, cageMidY + 0.024, lz), 0.046);
    const midDir = new THREE.Vector3().subVectors(midB, midA).normalize();
    pushClampTube(midA.clone(), midA.clone().addScaledVector(midDir, 0.038), 0.038);
    pushClampTube(midB.clone(), midB.clone().addScaledVector(midDir, -0.038), 0.038);

    const deckBarY = catwalkY + 0.032; // Aligns cleanly into end stanchion base socket collar without clipping kickplate
    const deckA = new THREE.Vector3(ladX, deckBarY, lz);
    const deckB = new THREE.Vector3(catwalkHalfL, deckBarY, rz);
    pushRailTube(deckA, deckB, 0.028);
    pushClampTube(new THREE.Vector3(ladX, deckBarY - 0.024, lz), new THREE.Vector3(ladX, deckBarY + 0.024, lz), 0.046);
    const deckDir = new THREE.Vector3().subVectors(deckB, deckA).normalize();
    pushClampTube(deckA.clone(), deckA.clone().addScaledVector(deckDir, 0.038), 0.038);
    pushClampTube(deckB.clone(), deckB.clone().addScaledVector(deckDir, -0.038), 0.038);
  }

  // Ladder standoffs anchored strictly onto tower bay horizontal rings & truss chords with stile clamps (zero floating ends!)
  const standoffYs = [];
  for (let i = 1; i <= lowerBays; i++) {
    if (i % 2 === 1 || i === lowerBays) {
      standoffYs.push(THREE.MathUtils.lerp(towerBottomY, TRUSS_BOTTOM_Y, i / lowerBays));
    }
  }
  standoffYs.push(TRUSS_TOP_Y);
  for (const by of standoffYs) {
    const txOuter = TOWER_X + towerHalfWAtY(by);
    for (const sz of [-1, 1]) {
      const lz = sz * ladHalfW;
      pushBeam(new THREE.Vector3(txOuter, by, lz), new THREE.Vector3(ladX, by, lz), 0.030);
      // Mounting clamp sleeve on ladder stile + flange clip on tower ring
      pushClampTube(new THREE.Vector3(ladX, by - 0.024, lz), new THREE.Vector3(ladX, by + 0.024, lz), 0.046);
      pushClampBox(txOuter + 0.012, by, lz, 0.024, 0.056, 0.056);
    }
  }

  for (let ry = ladBottomY + 0.22; ry <= catwalkY - 0.04; ry += 0.30) {
    tmpPos.set(ladX, ry, 0);
    tmpQuat.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    tmpScale.set(1, 1, 1);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    rungMatrices.push(tmpMat.clone());
  }

  // Closed U-shaped safety hoops whose ends terminate inside clamp sleeves on the ladder stiles (ladX, +-ladHalfW)
  const cageRadius = 0.37;
  const cageCenterX = ladX + 0.34;
  function createClosedCageHoopGeometry() {
    const pts = [new THREE.Vector3(ladX, 0, -ladHalfW)];
    const segs = 16;
    const startA = -Math.PI * 0.64;
    const endA = Math.PI * 0.64;
    for (let s = 0; s <= segs; s++) {
      const a = THREE.MathUtils.lerp(startA, endA, s / segs);
      pts.push(new THREE.Vector3(cageCenterX + Math.cos(a) * cageRadius, 0, Math.sin(a) * cageRadius));
    }
    pts.push(new THREE.Vector3(ladX, 0, ladHalfW));
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 24, 0.014, 8, false);
  }
  const hoopGeo = createClosedCageHoopGeometry();

  // Evenly spaced lower hoops up to catwalk deck + exact aligned hoops at catwalkY, mid-rail & top-rail!
  const hoopYs = [];
  const lowerHoopCount = 6;
  for (let i = 0; i <= lowerHoopCount; i++) {
    hoopYs.push(THREE.MathUtils.lerp(cageBottomY, catwalkY, i / lowerHoopCount));
  }
  hoopYs.push(cageMidY, cageTopY);

  for (const hy of hoopYs) {
    const hoop = new THREE.Mesh(hoopGeo, handrailMat);
    hoop.position.set(0, hy, 0);
    hoop.castShadow = true;
    group.add(hoop);

    // Clamp collars fastening both ends of each U-hoop onto the ladder stiles (skip top hoop which meets curved exit elbow)
    if (hy < ladRailBendY) {
      for (const sz of [-1, 1]) {
        const lz = sz * ladHalfW;
        pushClampTube(new THREE.Vector3(ladX, hy - 0.020, lz), new THREE.Vector3(ladX, hy + 0.020, lz), 0.045);
      }
    }
  }

  // 5 vertical cage bars fastened with hoop clamp sleeves at every crossing & finished with domed end caps!
  const guardAngles = [-1.05, -0.52, 0.0, 0.52, 1.05];
  for (const ang of guardAngles) {
    const gx = cageCenterX + Math.cos(ang) * cageRadius;
    const gz = Math.sin(ang) * cageRadius;
    pushRailTube(new THREE.Vector3(gx, cageBottomY, gz), new THREE.Vector3(gx, cageTopY, gz), 0.018);
    // Domed end caps sealing top and bottom of every vertical cage bar
    pushEndCap(new THREE.Vector3(gx, cageBottomY, gz), new THREE.Vector3(0, -1, 0), 0.020);
    pushEndCap(new THREE.Vector3(gx, cageTopY, gz), new THREE.Vector3(0, 1, 0), 0.020);
    // Clamp collar at every hoop-to-bar intersection
    for (const hy of hoopYs) {
      pushClampTube(new THREE.Vector3(gx, hy - 0.018, gz), new THREE.Vector3(gx, hy + 0.018, gz), 0.030);
    }
  }

  // G. Cable Trays, Exterior-Mounted Junction Boxes (with brackets, rims, hinges, latches & glands)
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#12161d',
    roughness: 0.62,
    metalness: 0.14,
  });

  function addHangingCable(pts, radius = 0.019) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 24, radius, 6, false);
    const mesh = new THREE.Mesh(geo, cableMat);
    mesh.castShadow = true;
    group.add(mesh);
  }

  // Horizontal cable tray along back bottom chord + vertical tray outside left tower
  pushBox(0, TRUSS_BOTTOM_Y + 0.18, -halfD - 0.11, spanHalf * 1.9, 0.06, 0.12);
  pushBox(-TOWER_X - 0.51, 3.85, -0.22, 0.08, 6.0, 0.14);

  // Helper: mount two steel Unistrut rails + clamps onto front face of tower chords
  function addFrontTowerBrackets(side, yCenter, verticalSpan, targetBackZ) {
    const cx = side * TOWER_X;
    for (const dy of [-verticalSpan * 0.5, verticalSpan * 0.5]) {
      const y = yCenter + dy;
      const hw = towerHalfWAtY(y);
      const chordZ = towerFrontOuterZ(y);
      const railZ = targetBackZ - 0.016;
      const railSpan = hw * 2 + 0.11;
      // Horizontal steel mounting rail sitting cleanly outside the front vertical chords
      pushBox(cx, y, railZ, railSpan, 0.036, 0.032);
      // Short clamping standoffs & bolts anchoring the rail onto left & right vertical chords
      const standoffLen = Math.max(0.03, railZ - (chordZ - 0.04));
      for (const sx of [-1, 1]) {
        const bx = cx + sx * hw;
        pushBox(bx, y, chordZ - 0.01 + standoffLen * 0.5, 0.095, 0.048, standoffLen);
        pushBolt(bx, y, railZ + 0.022, Math.PI / 2, 0, 0, 0.9);
      }
    }
  }

  // Helper: build detailed electrical cabinet (door bezel, hinges, handle/lock, glands, LED)
  function createDetailedCabinet({ w, h, d, ledHex }) {
    const cab = new THREE.Group();

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), darkMetalMat);
    body.castShadow = true;
    body.receiveShadow = true;
    cab.add(body);

    // Sloped weatherproof top rain hood
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.036, 0.032, d + 0.045), steelMat);
    lid.position.set(0, h / 2 + 0.016, 0.012);
    lid.rotation.x = 0.06;
    lid.castShadow = true;
    cab.add(lid);

    // Raised door bezel rim (4 frame bars framing the front panel)
    const rimT = 0.022;
    const rimD = 0.018;
    const fz = d / 2 + rimD * 0.5;
    const rimTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, rimT, rimD), steelMat);
    rimTop.position.set(0, h / 2 - 0.026, fz);
    const rimBot = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, rimT, rimD), steelMat);
    rimBot.position.set(0, -h / 2 + 0.026, fz);
    const rimL = new THREE.Mesh(new THREE.BoxGeometry(rimT, h - 0.052, rimD), steelMat);
    rimL.position.set(-w / 2 + 0.026, 0, fz);
    const rimR = new THREE.Mesh(new THREE.BoxGeometry(rimT, h - 0.052, rimD), steelMat);
    rimR.position.set(w / 2 - 0.026, 0, fz);
    cab.add(rimTop, rimBot, rimL, rimR);

    // Two metallic door hinges on left edge
    const hingeGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.062, 8);
    for (const hy of [-h * 0.28, h * 0.28]) {
      const hinge = new THREE.Mesh(hingeGeo, hardwareMat);
      hinge.position.set(-w / 2 + 0.008, hy, d / 2 + 0.014);
      cab.add(hinge);
    }

    // Rotary handle & padlock latch on right edge
    const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.088, 0.016), hardwareMat);
    lockPlate.position.set(w / 2 - 0.052, 0.0, d / 2 + 0.014);
    const lockHandle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.052, 0.026), hardwareMat);
    lockHandle.position.set(w / 2 - 0.052, -0.006, d / 2 + 0.028);
    cab.add(lockPlate, lockHandle);

    // Status indicator LED with dark bezel collar
    const ledCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.014, 10), hardwareMat);
    ledCollar.rotation.x = Math.PI / 2;
    ledCollar.position.set(w * 0.26, h * 0.29, d / 2 + 0.009);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(ledHex).multiplyScalar(2.6) })
    );
    led.position.set(w * 0.26, h * 0.29, d / 2 + 0.018);
    cab.add(ledCollar, led);

    // Bottom cable glands (compression fittings)
    const glandGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.044, 8);
    for (const gx of [-w * 0.22, w * 0.22]) {
      const gland = new THREE.Mesh(glandGeo, hardwareMat);
      gland.position.set(gx, -h / 2 - 0.02, 0.0);
      cab.add(gland);
    }

    return cab;
  }

  // Left tower front electrical cabinet — mounted strictly OUTSIDE front plane on steel rails!
  const leftCabY = 2.08;
  const leftCabW = 0.46;
  const leftCabH = 0.62;
  const leftCabD = 0.24;
  const leftCabBackZ = towerFrontOuterZ(leftCabY) + 0.042;
  const leftCabCenterZ = leftCabBackZ + leftCabD * 0.5;
  addFrontTowerBrackets(-1, leftCabY, 0.44, leftCabBackZ);

  const leftCab = createDetailedCabinet({ w: leftCabW, h: leftCabH, d: leftCabD, ledHex: '#26ff7e' });
  leftCab.position.set(-TOWER_X, leftCabY, leftCabCenterZ);
  group.add(leftCab);

  // Right tower front electrical cabinet — mounted strictly OUTSIDE front plane on steel rails!
  const rightCabY = 2.15;
  const rightCabW = 0.36;
  const rightCabH = 0.46;
  const rightCabD = 0.20;
  const rightCabBackZ = towerFrontOuterZ(rightCabY) + 0.042;
  const rightCabCenterZ = rightCabBackZ + rightCabD * 0.5;
  addFrontTowerBrackets(1, rightCabY, 0.34, rightCabBackZ);

  const rightCab = createDetailedCabinet({ w: rightCabW, h: rightCabH, d: rightCabD, ledHex: '#ff4433' });
  rightCab.position.set(TOWER_X, rightCabY, rightCabCenterZ);
  group.add(rightCab);

  // Upper left tower side junction box — mounted strictly OUTSIDE outer -X chords on two side rails!
  const upCabY = 6.35;
  const upCabW = 0.32;
  const upCabH = 0.38;
  const upCabD = 0.22;
  const upTowerOuterX = -TOWER_X - towerHalfWAtY(upCabY) - chordHalf;
  const upCabBackX = upTowerOuterX - 0.04;
  for (const dy of [-0.13, 0.13]) {
    const hd = towerHalfDAtY(upCabY + dy);
    pushBox(upCabBackX + 0.016, upCabY + dy, 0, 0.032, 0.034, hd * 2 + 0.09);
    for (const sz of [-1, 1]) {
      pushBox(upTowerOuterX - 0.015, upCabY + dy, sz * hd, 0.06, 0.044, 0.09);
    }
  }
  const upCab = createDetailedCabinet({ w: upCabW, h: upCabH, d: upCabD, ledHex: '#ff9632' });
  upCab.rotation.y = -Math.PI / 2;
  upCab.position.set(upCabBackX - upCabD * 0.5, upCabY, 0);
  group.add(upCab);

  // H. Warning Signs & Gantry ID Plate — strictly OUTSIDE truss face with mounting brackets & polygonOffset!
  const signHVMat = new THREE.MeshStandardMaterial({
    map: textures.signHV,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const signNumMat = new THREE.MeshStandardMaterial({
    map: textures.signNum,
    roughness: 0.55,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const signHazMat = new THREE.MeshStandardMaterial({
    map: textures.signHazard,
    roughness: 0.58,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  for (const side of [-1, 1]) {
    // High-Voltage Yellow Sign (y = 3.12)
    const hvY = 3.12;
    const hvBackZ = towerFrontOuterZ(hvY) + 0.046;
    addFrontTowerBrackets(side, hvY, 0.26, hvBackZ);
    const signHV = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.40, 0.018), signHVMat);
    signHV.position.set(side * TOWER_X, hvY, hvBackZ + 0.009);
    signHV.castShadow = true;
    group.add(signHV);

    // Black-and-Yellow Hazard Bumper/Chevron Plate (y = 1.32, strictly outside diagonals on 2 steel brackets)
    const hazY = 1.32;
    const hazBackZ = towerFrontOuterZ(hazY) + 0.048;
    addFrontTowerBrackets(side, hazY, 0.14, hazBackZ);
    const haz = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.018), signHazMat);
    haz.position.set(side * TOWER_X, hazY, hazBackZ + 0.009);
    haz.castShadow = true;
    group.add(haz);
  }

  // Cross-beam Gantry Number Plate "ЖП-14" — mounted cleanly forward of front truss chords on brackets!
  const numY = (TRUSS_BOTTOM_Y + TRUSS_TOP_Y) * 0.5;
  const numX = -4.35;
  const numBackZ = beamFrontOuterZ + 0.048;
  // Two vertical steel clamp bars bridging from top & bottom horizontal chords behind the sign
  for (const dx of [-0.28, 0.28]) {
    pushBox(numX + dx, numY, numBackZ - 0.015, 0.036, TRUSS_TOP_Y - TRUSS_BOTTOM_Y + 0.04, 0.026);
    for (const cy of [TRUSS_BOTTOM_Y, TRUSS_TOP_Y]) {
      pushBox(numX + dx, cy, (halfD + numBackZ - 0.015) * 0.5, 0.048, 0.056, numBackZ - halfD);
      pushBolt(numX + dx, cy, numBackZ + 0.005, Math.PI / 2, 0, 0, 0.85);
    }
  }
  const numPlate = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.38, 0.020), signNumMat);
  numPlate.position.set(numX, numY, numBackZ + 0.010);
  numPlate.castShadow = true;
  group.add(numPlate);

  // I. Curved Power Cables & Corrugated Conduits from Cabinet Bottom Glands
  // Sweeping draped power cable festoons under horizontal truss
  const drapeXs = [-5.4, -3.6, -1.8, 0.0, 1.8, 3.6, 5.4];
  for (let i = 0; i < drapeXs.length - 1; i++) {
    const x0 = drapeXs[i];
    const x1 = drapeXs[i + 1];
    const xm = (x0 + x1) * 0.5;
    const sag = 0.34 + (i % 2) * 0.14;
    addHangingCable([
      new THREE.Vector3(x0, TRUSS_BOTTOM_Y + 0.08, -halfD - 0.12),
      new THREE.Vector3(xm, TRUSS_BOTTOM_Y - sag,  -halfD - 0.16),
      new THREE.Vector3(x1, TRUSS_BOTTOM_Y + 0.08, -halfD - 0.12),
    ], 0.021);
  }

  // Left cabinet bottom-left gland -> curves smoothly UP along tower leg into vertical cable tray & floodlights
  const leftGlandY = leftCabY - leftCabH * 0.5 - 0.035;
  addHangingCable([
    new THREE.Vector3(-TOWER_X - leftCabW * 0.22, leftGlandY, leftCabCenterZ),
    new THREE.Vector3(-TOWER_X - 0.36, leftGlandY - 0.16, leftCabCenterZ + 0.04),
    new THREE.Vector3(-TOWER_X - 0.54, leftGlandY + 0.12, 0.32),
    new THREE.Vector3(-TOWER_X - 0.52, 3.45, -0.16),
    new THREE.Vector3(-TOWER_X - 0.51, 6.45, -0.20),
  ], 0.022);

  // Left cabinet bottom-right gland -> routes cleanly through plinth clamp toward Relay Cabinet РШ-14
  const leftFeedClamp = createFoundationCableSleeve(-TOWER_X + 0.34, 0.84);
  addHangingCable([
    new THREE.Vector3(-TOWER_X + leftCabW * 0.22, leftGlandY, leftCabCenterZ),
    new THREE.Vector3(-TOWER_X + 0.26, 1.34, leftCabCenterZ + 0.08),
    new THREE.Vector3(-TOWER_X + 0.34, 0.94, 0.84),
    leftFeedClamp,
  ], 0.020);

  // Underground/surface armored link emerging from plinth front edge to underside of Relay Cabinet РШ-14
  addHangingCable([
    new THREE.Vector3(-TOWER_X + 0.34, plinthTopY + 0.02, 0.94),
    new THREE.Vector3(-5.05, 0.38, 1.55),
    new THREE.Vector3(-4.72, 0.42, 2.25),
    new THREE.Vector3(-4.52, 0.68, 2.74),
  ], 0.019);

  // Metallic Cable Entry Sleeves / Compression Glands Bolted onto Concrete Plinth Ledges!
  function createFoundationCableSleeve(x, z) {
    const sleeve = new THREE.Group();
    sleeve.position.set(x, plinthTopY, z);

    // Bolted steel base flange sitting cleanly on plinth ledge (with polygonOffset)
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.16), overlayPlateMat);
    flange.position.y = 0.009;
    flange.castShadow = true;
    flange.receiveShadow = true;
    sleeve.add(flange);

    for (const bx of [-0.055, 0.055]) {
      for (const bz of [-0.055, 0.055]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.018, 6), hardwareMat);
        b.position.set(bx, 0.022, bz);
        sleeve.add(b);
      }
    }

    // Galvanized conduit stub-up pipe + compression collar nut
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.18, 12), hardwareMat);
    pipe.position.y = 0.095;
    pipe.castShadow = true;
    sleeve.add(pipe);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.036, 8), darkMetalMat);
    collar.position.y = 0.185;
    collar.castShadow = true;
    sleeve.add(collar);

    group.add(sleeve);
    return new THREE.Vector3(x, plinthTopY + 0.19, z);
  }

  const leftSleeveTop  = createFoundationCableSleeve(-TOWER_X - 0.34, 0.84);
  const rightSleeveTop = createFoundationCableSleeve( TOWER_X + 0.34, 0.84);

  // Secondary ground earthing/feeder conduit dropping cleanly into left foundation metallic entry sleeve
  addHangingCable([
    new THREE.Vector3(-TOWER_X, leftGlandY, leftCabCenterZ - 0.02),
    new THREE.Vector3(-TOWER_X - 0.18, 1.38, leftCabCenterZ + 0.06),
    new THREE.Vector3(-TOWER_X - 0.34, 0.96, 0.84),
    leftSleeveTop,
  ], 0.018);

  // Right cabinet bottom glands -> 1 conduit curving UP along right front chord, 1 into right foundation metallic sleeve!
  const rightGlandY = rightCabY - rightCabH * 0.5 - 0.035;
  addHangingCable([
    new THREE.Vector3(TOWER_X - rightCabW * 0.22, rightGlandY, rightCabCenterZ),
    new THREE.Vector3(TOWER_X - 0.34, rightGlandY - 0.16, rightCabCenterZ + 0.02),
    new THREE.Vector3(TOWER_X - 0.50, rightGlandY + 0.22, 0.42),
    new THREE.Vector3(TOWER_X - 0.46, 4.40, 0.34),
    new THREE.Vector3(TOWER_X - 0.42, TRUSS_BOTTOM_Y + 0.06, -0.24),
  ], 0.019);

  addHangingCable([
    new THREE.Vector3(TOWER_X + rightCabW * 0.22, rightGlandY, rightCabCenterZ),
    new THREE.Vector3(TOWER_X + 0.26, 1.38, rightCabCenterZ + 0.06),
    new THREE.Vector3(TOWER_X + 0.34, 0.96, 0.84),
    rightSleeveTop,
  ], 0.018);

  // J. Instantiate Shared Structural Pools (separated truss steel, tubular handrails, rusty bolts & ladder rungs)
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const beamsInst = new THREE.InstancedMesh(unitBoxGeo, steelMat, beamMatrices.length);
  beamsInst.castShadow = true;
  beamsInst.receiveShadow = true;
  for (let i = 0; i < beamMatrices.length; i++) {
    beamsInst.setMatrixAt(i, beamMatrices[i]);
  }
  beamsInst.instanceMatrix.needsUpdate = true;
  group.add(beamsInst);

  const unitCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const railTubesInst = new THREE.InstancedMesh(unitCylGeo, handrailMat, railTubeMatrices.length);
  railTubesInst.castShadow = true;
  railTubesInst.receiveShadow = true;
  for (let i = 0; i < railTubeMatrices.length; i++) {
    railTubesInst.setMatrixAt(i, railTubeMatrices[i]);
  }
  railTubesInst.instanceMatrix.needsUpdate = true;
  group.add(railTubesInst);

  // Pass-through clamp sleeves, split collars, base sockets & hoop clamps
  const clampTubesInst = new THREE.InstancedMesh(unitCylGeo, clampMat, clampTubeMatrices.length);
  clampTubesInst.castShadow = true;
  clampTubesInst.receiveShadow = true;
  for (let i = 0; i < clampTubeMatrices.length; i++) {
    clampTubesInst.setMatrixAt(i, clampTubeMatrices[i]);
  }
  clampTubesInst.instanceMatrix.needsUpdate = true;
  group.add(clampTubesInst);

  // Bolted base flanges, kickplate clips & split-clamp tightening ears
  const clampBoxesInst = new THREE.InstancedMesh(unitBoxGeo, clampFlangeMat, clampBoxMatrices.length);
  clampBoxesInst.castShadow = true;
  clampBoxesInst.receiveShadow = true;
  for (let i = 0; i < clampBoxMatrices.length; i++) {
    clampBoxesInst.setMatrixAt(i, clampBoxMatrices[i]);
  }
  clampBoxesInst.instanceMatrix.needsUpdate = true;
  group.add(clampBoxesInst);

  // Rounded 3-way corner hubs at left catwalk end and right ladder transition
  const cornerHubGeo = new THREE.SphereGeometry(0.5, 12, 10);
  const cornerHubsInst = new THREE.InstancedMesh(cornerHubGeo, clampMat, cornerHubMatrices.length);
  cornerHubsInst.castShadow = true;
  cornerHubsInst.receiveShadow = true;
  for (let i = 0; i < cornerHubMatrices.length; i++) {
    cornerHubsInst.setMatrixAt(i, cornerHubMatrices[i]);
  }
  cornerHubsInst.instanceMatrix.needsUpdate = true;
  group.add(cornerHubsInst);

  // Domed industrial end caps (заглушки) on all free pipe ends
  const endCapProfile = [
    new THREE.Vector2(0.515, -0.06),
    new THREE.Vector2(0.515,  0.12),
    new THREE.Vector2(0.495,  0.16),
    new THREE.Vector2(0.43,   0.30),
    new THREE.Vector2(0.30,   0.42),
    new THREE.Vector2(0.14,   0.485),
    new THREE.Vector2(0.0,    0.50),
  ];
  const endCapGeo = new THREE.LatheGeometry(endCapProfile, 12);
  const endCapsInst = new THREE.InstancedMesh(endCapGeo, clampMat, endCapMatrices.length);
  endCapsInst.castShadow = true;
  endCapsInst.receiveShadow = true;
  for (let i = 0; i < endCapMatrices.length; i++) {
    endCapsInst.setMatrixAt(i, endCapMatrices[i]);
  }
  endCapsInst.instanceMatrix.needsUpdate = true;
  group.add(endCapsInst);

  const boltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.032, 6);
  const boltsInst = new THREE.InstancedMesh(boltGeo, boltMat, boltMatrices.length);
  boltsInst.receiveShadow = true;
  const boltColor = new THREE.Color();
  for (let i = 0; i < boltMatrices.length; i++) {
    boltsInst.setMatrixAt(i, boltMatrices[i]);
    const t = ((i * 37) % 17) / 17;
    boltColor.setRGB(0.86 + t * 0.24, 0.80 + t * 0.18, 0.74 + t * 0.16);
    boltsInst.setColorAt(i, boltColor);
  }
  boltsInst.instanceMatrix.needsUpdate = true;
  boltsInst.instanceColor.needsUpdate = true;
  group.add(boltsInst);

  const rungGeo = new THREE.CylinderGeometry(0.014, 0.014, ladHalfW * 2, 8);
  const rungsInst = new THREE.InstancedMesh(rungGeo, handrailMat, rungMatrices.length);
  rungsInst.castShadow = true;
  for (let i = 0; i < rungMatrices.length; i++) {
    rungsInst.setMatrixAt(i, rungMatrices[i]);
  }
  rungsInst.instanceMatrix.needsUpdate = true;
  group.add(rungsInst);

  return { group, steelMat, darkMetalMat, handrailMat, cableMat, addHangingCable };
}
