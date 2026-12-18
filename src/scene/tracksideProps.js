import * as THREE from 'three';
import { TOWER_X } from '../config/constants.js';
import { mulberry32 } from '../utils/noise.js';
import { createTriplanarConcreteMaterial } from '../materials/textures.js';
import { getEmbankmentHeight, getBallastEdgeCenterX } from './terrainAndTracks.js';
import { createRailwaySignal } from './railwaySignal.js';
import { createRelayCabinet } from './relayCabinet.js';

export function createTracksideProps(textures) {
  const group = new THREE.Group();
  const rand = mulberry32(9912);

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: '#20262e',
    roughness: 0.56,
    metalness: 0.78,
  });
  const concreteMat = createTriplanarConcreteMaterial(textures);

  // A. Solid 3D Trackside Railway Mast Signal (Мачтовый светофор СМ-3)
  const sigX = 4.25;
  const sigZ = -3.4;
  const sigBaseY = getEmbankmentHeight(sigX, sigZ);
  const { group: sigGroup, updateSignal } = createRailwaySignal({
    x: sigX,
    y: sigBaseY,
    z: sigZ,
    rotY: -0.14,
    concreteMat,
    darkIronMat,
  });
  group.add(sigGroup);

  // B. Detailed Double-Door Relay Cabinet (Релейный шкаф РШ-14)
  const relX = -4.52;
  const relZ = 2.85;
  const relBaseY = getEmbankmentHeight(relX, relZ);
  const { group: relGroup } = createRelayCabinet({
    x: relX,
    y: relBaseY,
    z: relZ,
    rotY: 0.24,
    concreteMat,
    textures,
  });
  group.add(relGroup);

  // C. Roadside Picket & Cable Marker Posts
  const postGeo = new THREE.BoxGeometry(0.12, 0.78, 0.12);
  const postCapGeo = new THREE.BoxGeometry(0.13, 0.18, 0.13);
  const postWhiteMat = new THREE.MeshStandardMaterial({ color: '#b0b8c2', roughness: 0.85 });
  const postDarkMat = new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.85 });

  const postCoords = [
    [-4.15, 9.5], [4.15, 7.8], [-4.3, -9.2], [4.2, -11.5],
    [-4.4, 16.5], [4.3, 15.0], [-4.25, -22.0], [4.25, -24.5],
  ];
  for (const [px, pz] of postCoords) {
    const py = getEmbankmentHeight(px, pz);
    const post = new THREE.Mesh(postGeo, postWhiteMat);
    post.position.set(px, py + 0.34, pz);
    post.rotation.z = (rand() - 0.5) * 0.08;
    post.castShadow = true;
    post.receiveShadow = true;
    const cap = new THREE.Mesh(postCapGeo, postDarkMat);
    cap.position.y = 0.31;
    post.add(cap);
    group.add(post);
  }

  // D. Dense Upright + Pressed/Flattened Dry Grass Along Ragged Embankment Toe (InstancedMesh)
  const grassCount = 6000;
  const bladeGeo = new THREE.PlaneGeometry(0.048, 0.56, 1, 4);
  const bp = bladeGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i) + 0.28;
    const t = y / 0.56;
    const taper = 1.0 - t * 0.88;
    bp.setX(i, bp.getX(i) * taper);
    bp.setY(i, y);
    bp.setZ(i, t * t * 0.15);
  }
  bladeGeo.computeVertexNormals();

  const grassUniforms = { uTime: { value: 0 } };
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#8a7c5e',
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wpGrass = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float sway = sin(uTime * 1.35 + wpGrass.x * 0.7 + wpGrass.z * 0.55) * 0.068;
         float bend = clamp(position.y / 0.56, 0.0, 1.0);
         transformed.x += sway * bend * bend;
         transformed.z += sway * 0.45 * bend * bend;`
      );
  };

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let gIdx = 0;
  const clumpCount = 520;
  for (let c = 0; c < clumpCount && gIdx < grassCount; c++) {
    const side = rand() < 0.5 ? -1 : 1;
    const cz = (rand() - 0.5) * 68;
    // Concentrate tufts along the wavy ballast-to-mud border & outer ditches
    const borderX = getBallastEdgeCenterX(cz, side);
    const onBorder = c < 240;
    const cx = onBorder
      ? side * (borderX - 0.45 + (rand() - 0.35) * 2.1)
      : side * (3.95 + Math.pow(rand(), 1.45) * 11.2);
    if (Math.abs(Math.abs(cx) - TOWER_X) < 1.32 && Math.abs(cz) < 1.32) continue;
    if (Math.hypot(cx - relX, cz - relZ) < 1.15) continue;
    if (Math.hypot(cx - sigX, cz - sigZ) < 0.85) continue;

    const bladesInClump = Math.min(grassCount - gIdx, 8 + Math.floor(rand() * 14));
    const clumpTall = onBorder ? (0.45 + rand() * 0.75) : (0.62 + rand() * 1.05);
    const pressedClump = onBorder && rand() < 0.48; // Pressed / flattened damp grass along embankment foot!

    for (let b = 0; b < bladesInClump; b++) {
      const bx = cx + (rand() - 0.5) * 0.48;
      const bz = cz + (rand() - 0.5) * 0.48;
      const by = getEmbankmentHeight(bx, bz) - 0.03;

      dummy.position.set(bx, by, bz);
      if (pressedClump) {
        const lean = 0.72 + rand() * 0.52;
        dummy.rotation.set(lean * (rand() - 0.5), rand() * Math.PI * 2, side * lean);
      } else {
        dummy.rotation.set((rand() - 0.5) * 0.38, rand() * Math.PI * 2, (rand() - 0.5) * 0.38);
      }
      dummy.scale.set(0.8 + rand() * 0.6, clumpTall * (0.55 + rand() * 0.7), 1);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gIdx, dummy.matrix);

      const dryTone = pressedClump ? (0.34 + rand() * 0.32) : (0.42 + rand() * 0.48);
      cTmp.setRGB(dryTone * 0.96, dryTone * 0.85, dryTone * 0.62);
      grassInst.setColorAt(gIdx, cTmp);
      gIdx++;
    }
  }
  grassInst.count = gIdx;
  grassInst.instanceMatrix.needsUpdate = true;
  grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // D2. Volumetric Scattered 3D Transition Stones Along Ragged Ballast-to-Mud Border (InstancedMesh)
  // Denser near the gravel embankment skirt, sparser farther out in the dark mud!
  const stoneCount = 1800;
  const stoneGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#6b6f75',
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const stonesInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stonesInst.receiveShadow = true;

  let stIdx = 0;
  for (let i = 0; i < stoneCount; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const sz = (rand() - 0.5) * 64;
    const borderX = getBallastEdgeCenterX(sz, side);
    // Exponential falloff outward from the gravel edge into the mud (dense at toe, sparse further out)
    const offset = Math.pow(rand(), 1.75) * 2.6 - 0.95;
    const sx = side * (borderX + offset);
    if (Math.abs(Math.abs(sx) - TOWER_X) < 1.15 && Math.abs(sz) < 1.15) continue;
    if (Math.hypot(sx - relX, sz - relZ) < 0.95) continue;

    const sy = getEmbankmentHeight(sx, sz);
    const baseSize = 0.48 + Math.pow(rand(), 1.9) * 1.65;
    const flatY = baseSize * (0.42 + rand() * 0.35);

    dummy.position.set(sx, sy + flatY * 0.018, sz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(baseSize * (0.8 + rand() * 0.5), flatY, baseSize * (0.8 + rand() * 0.5));
    dummy.updateMatrix();
    stonesInst.setMatrixAt(stIdx, dummy.matrix);

    // Darker muddy stones farther out, lighter granite chips closer to ballast
    const mudFactor = THREE.MathUtils.clamp((offset + 0.5) / 2.2, 0, 1);
    const lum = (0.48 + rand() * 0.46) * (1.0 - mudFactor * 0.42);
    cTmp.setRGB(lum * (1.02 + rand() * 0.08), lum * 0.98, lum * (0.94 - mudFactor * 0.06));
    stonesInst.setColorAt(stIdx, cTmp);
    stIdx++;
  }
  stonesInst.count = stIdx;
  stonesInst.instanceMatrix.needsUpdate = true;
  stonesInst.instanceColor.needsUpdate = true;
  group.add(stonesInst);

  // E. Sparse Dry Scrub Bushes & Low Border Shrubs Along Embankment Toe (InstancedMesh)
  const bushPositions = [
    [-7.2, 6.2, 1.15], [7.4, 4.8, 1.05], [-7.8, -5.6, 1.35],
    [7.1, -8.4, 1.25], [-6.8, 13.5, 0.95], [6.9, 11.8, 1.1],
    [-9.4, -14.2, 1.45], [8.8, -16.8, 1.35], [-10.6, 2.2, 1.30], [10.4, -2.5, 1.28],
    [-6.2, 8.8, 0.68], [6.1, 6.5, 0.62], [-6.5, -2.8, 0.72], [6.4, -5.2, 0.65],
    [-6.0, 1.2, 0.55], [6.0, 2.8, 0.58],
  ];
  const stemsPerBush = 26;
  const stemGeo = new THREE.CylinderGeometry(0.004, 0.016, 1.0, 5);
  stemGeo.translate(0, 0.5, 0);
  const bushMat = new THREE.MeshStandardMaterial({
    color: '#2e2a23',
    roughness: 0.95,
    metalness: 0.02,
  });
  const bushInst = new THREE.InstancedMesh(stemGeo, bushMat, bushPositions.length * stemsPerBush);
  bushInst.receiveShadow = true;
  let bIdx = 0;
  for (const [bx, bz, sc] of bushPositions) {
    const by = getEmbankmentHeight(bx, bz) - 0.04;
    for (let k = 0; k < stemsPerBush; k++) {
      const az = rand() * Math.PI * 2;
      const tilt = 0.22 + rand() * 0.68;
      const h = (0.55 + rand() * 0.85) * sc;
      const ox = (rand() - 0.5) * 0.42 * sc;
      const oz = (rand() - 0.5) * 0.42 * sc;
      dummy.position.set(bx + ox, by, bz + oz);
      dummy.rotation.set(Math.cos(az) * tilt, az, Math.sin(az) * tilt);
      dummy.scale.set(0.8 + rand() * 0.7, h, 0.8 + rand() * 0.7);
      dummy.updateMatrix();
      bushInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  bushInst.instanceMatrix.needsUpdate = true;
  group.add(bushInst);

  // F. Distant Mist Silhouettes (Endless Railway Corridor Depth Cues!)
  // 1) Distant railway catenary / telegraph poles receding into the deep fog
  const silMat = new THREE.MeshStandardMaterial({
    color: '#171f2c',
    roughness: 0.90,
    metalness: 0.25,
  });
  const poleSpecs = [
    { x: -5.4, z: -23.5, h: 9.2, armDir:  1 },
    { x:  5.4, z: -23.5, h: 9.2, armDir: -1 },
    { x: -5.4, z: -41.0, h: 9.2, armDir:  1 },
    { x:  5.4, z: -41.0, h: 9.2, armDir: -1 },
    { x:  5.4, z:  28.0, h: 8.8, armDir: -1 },
    { x: -11.5, z: -18.5, h: 7.4, armDir: 0 }, // Old wooden/concrete telegraph pole
    { x: -11.8, z: -34.0, h: 7.4, armDir: 0 },
  ];
  for (const ps of poleSpecs) {
    const py = getEmbankmentHeight(ps.x, ps.z) - 0.1;
    const pole = new THREE.Group();
    pole.position.set(ps.x, py, ps.z);

    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.28, ps.h, 0.28), silMat);
    mast.position.y = ps.h * 0.5;
    pole.add(mast);

    if (ps.armDir !== 0) {
      // Catenary cantilever console arm reaching toward the tracks
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.09, 0.09), silMat);
      arm.position.set(ps.armDir * 1.3, ps.h - 1.4, 0);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 0.06), silMat);
      brace.position.set(ps.armDir * 1.25, ps.h - 2.05, 0);
      brace.rotation.z = ps.armDir * 0.42;
      pole.add(arm, brace);
    } else {
      // Telegraph T-crossbar with insulator pins
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 0.09), silMat);
      cross.position.set(0, ps.h - 0.65, 0);
      pole.add(cross);
    }
    group.add(pole);
  }

  // 2) Distant dark tree & tall shrub silhouettes flanking the railway in the fog zone
  const treeCoords = [
    [-14.5, -16.0, 1.15], [-19.0, -25.5, 1.45], [-13.2, -32.0, 1.25], [-24.0, -12.0, 1.35],
    [13.8, -14.5, 1.10],  [18.5, -24.0, 1.40],  [14.2, -35.0, 1.30],  [22.5, -9.5, 1.25],
    [-16.5,  14.0, 1.05], [16.0,  15.5, 1.15],  [-21.0, -39.0, 1.50], [20.5, -42.0, 1.55],
    [-11.2, -26.0, 0.85], [11.5, -28.0, 0.90],
  ];
  const treeMat = new THREE.MeshStandardMaterial({
    color: '#10161e',
    roughness: 0.96,
    metalness: 0.0,
  });
  const trunkGeo = new THREE.CylinderGeometry(0.08, 0.18, 1.0, 6);
  trunkGeo.translate(0, 0.5, 0);
  const boughGeo = new THREE.CylinderGeometry(0.015, 0.065, 1.0, 5);
  boughGeo.translate(0, 0.5, 0);

  const trunksInst = new THREE.InstancedMesh(trunkGeo, treeMat, treeCoords.length);
  const boughsPerTree = 9;
  const boughsInst = new THREE.InstancedMesh(boughGeo, treeMat, treeCoords.length * boughsPerTree);

  let trIdx = 0;
  let boIdx = 0;
  for (const [tx, tz, sc] of treeCoords) {
    const ty = getEmbankmentHeight(tx, tz) - 0.12;
    const h = (4.6 + rand() * 3.2) * sc;

    dummy.position.set(tx, ty, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(sc, h, sc);
    dummy.updateMatrix();
    trunksInst.setMatrixAt(trIdx++, dummy.matrix);

    // Organic dark branching crown silhouette
    for (let k = 0; k < boughsPerTree; k++) {
      const az = (k / boughsPerTree) * Math.PI * 2 + rand() * 0.45;
      const startH = h * (0.38 + (k / boughsPerTree) * 0.52);
      const tilt = 0.45 + rand() * 0.55;
      const len = (1.6 + rand() * 1.9) * sc;

      dummy.position.set(tx, ty + startH, tz);
      dummy.rotation.set(Math.cos(az) * tilt, az, Math.sin(az) * tilt);
      dummy.scale.set(sc * 0.9, len, sc * 0.9);
      dummy.updateMatrix();
      boughsInst.setMatrixAt(boIdx++, dummy.matrix);
    }
  }
  trunksInst.instanceMatrix.needsUpdate = true;
  boughsInst.instanceMatrix.needsUpdate = true;
  group.add(trunksInst, boughsInst);

  return { group, grassUniforms, updateSignal };
}
