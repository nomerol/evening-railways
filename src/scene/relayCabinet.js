import * as THREE from 'three';
import { fbmTileable, hash2i, smoothstep } from '../utils/noise.js';

/**
 * Generates procedural painted cabinet metal textures (subtle hammer-tone shagreen,
 * scuffs along door edges, and dusty damp grime near the bottom).
 */
function createCabinetMetalTextures(maxAniso = 8) {
  const size = 256;
  const cAlb = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  cAlb.width = cAlb.height = cRgh.width = cRgh.height = size;
  const ctxA = cAlb.getContext('2d');
  const ctxR = cRgh.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const shagreen = fbmTileable(u, v, 32, 3, 2111);
      const grime = fbmTileable(u, v, 6, 4, 2203);
      const streak = fbmTileable(u * 3.0, v * 0.5, 8, 3, 2309);

      // Dust & splash grime concentrated near bottom (v -> 1)
      const bottomDust = smoothstep(0.58, 1.0, v + (grime - 0.5) * 0.24);
      // Slight worn metal edges near tile border
      const edge = smoothstep(0.06, 0.0, Math.min(u, 1 - u, v, 1 - v)) * smoothstep(0.4, 0.8, shagreen);

      // Industrial railway slate-green-grey enamel paint
      let r = 82 + shagreen * 16 + (grime - 0.5) * 14;
      let g = 96 + shagreen * 17 + (grime - 0.5) * 14;
      let b = 102 + shagreen * 18 + (grime - 0.5) * 14;

      // Blend bottom road dust / mud splash
      r = r * (1 - bottomDust * 0.55) + (56 + streak * 16) * (bottomDust * 0.55);
      g = g * (1 - bottomDust * 0.58) + (50 + streak * 14) * (bottomDust * 0.58);
      b = b * (1 - bottomDust * 0.62) + (42 + streak * 12) * (bottomDust * 0.62);

      // Subtle light edge scratches
      r = r * (1 - edge * 0.45) + 165 * (edge * 0.45);
      g = g * (1 - edge * 0.45) + 172 * (edge * 0.45);
      b = b * (1 - edge * 0.45) + 178 * (edge * 0.45);

      const idx = (y * size + x) * 4;
      imgA.data[idx]     = Math.min(255, Math.max(0, r));
      imgA.data[idx + 1] = Math.min(255, Math.max(0, g));
      imgA.data[idx + 2] = Math.min(255, Math.max(0, b));
      imgA.data[idx + 3] = 255;

      // Semi-matte enamel (0.56..0.72), dustier near bottom (0.88), shinier on edge scuffs (0.28)
      const rgh = Math.round(
        Math.min(0.95, Math.max(0.24, 0.60 + (shagreen - 0.5) * 0.14 + bottomDust * 0.26 - edge * 0.30)) * 255
      );
      imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rgh;
      imgR.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(cRgh);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { map, roughnessMap };
}

function createStencilPlateTexture(label) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#242c33';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#9aa6b2';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#e8eff7';
  ctx.font = 'bold 52px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 50);
  // Light weathering specks
  ctx.fillStyle = 'rgba(15, 18, 22, 0.25)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect(hash2i(i, 1, 91) * 256, hash2i(i, 2, 91) * 96, 4, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a recessed 3D louvered ventilation grille with dark cavity, angled slats & bolted frame.
 */
function createLouverGrille(width, height, frameMat, slatMat, cavityMat) {
  const g = new THREE.Group();

  // Deep matte dark interior cavity behind the slats
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, height - 0.02, 0.016), cavityMat);
  cavity.position.z = -0.004;
  g.add(cavity);

  // Perimeter steel frame
  const ft = 0.018;
  const fd = 0.022;
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, ft, fd), frameMat);
  top.position.set(0, height * 0.5 - ft * 0.5, 0.005);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(width, ft, fd), frameMat);
  bot.position.set(0, -height * 0.5 + ft * 0.5, 0.005);
  const lft = new THREE.Mesh(new THREE.BoxGeometry(ft, height, fd), frameMat);
  lft.position.set(-width * 0.5 + ft * 0.5, 0, 0.005);
  const rgt = new THREE.Mesh(new THREE.BoxGeometry(ft, height, fd), frameMat);
  rgt.position.set(width * 0.5 - ft * 0.5, 0, 0.005);
  g.add(top, bot, lft, rgt);

  // Angled 3D horizontal louver blades (slanted downward to shed rain)
  const slatCount = Math.max(4, Math.floor((height - 0.04) / 0.032));
  const slatGeo = new THREE.BoxGeometry(width - ft * 2 - 0.004, 0.005, 0.028);
  for (let i = 0; i < slatCount; i++) {
    const t = (i + 0.5) / slatCount;
    const sy = -height * 0.5 + ft + t * (height - ft * 2);
    const slat = new THREE.Mesh(slatGeo, slatMat);
    slat.position.set(0, sy, 0.006);
    slat.rotation.x = 0.52; // Downward rain-shedding angle
    slat.castShadow = true;
    g.add(slat);
  }

  return g;
}

/**
 * Builds a deeply detailed trackside railway relay / transformer cabinet (ШРУ / РШ-14)
 * with double doors, sloped drip-edge roof with stiffening ribs, 3D louvers, handles,
 * hinges, padlock, warning plaques, bottom cable glands, and slope-rooted concrete piers.
 */
export function createRelayCabinet({ x, y, z, rotY = 0.24, concreteMat, textures }) {
  const relGroup = new THREE.Group();
  relGroup.position.set(x, y, z);
  relGroup.rotation.y = rotY;

  const cabTex = createCabinetMetalTextures(8);

  const paintMat = new THREE.MeshStandardMaterial({
    map: cabTex.map,
    roughnessMap: cabTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.42,
    envMapIntensity: 1.1,
  });

  const doorPaintMat = new THREE.MeshStandardMaterial({
    map: cabTex.map,
    roughnessMap: cabTex.roughnessMap,
    color: '#d6dfe4',
    roughness: 0.92,
    metalness: 0.46,
    envMapIntensity: 1.2,
  });

  const hardwareDarkMat = new THREE.MeshStandardMaterial({
    color: '#20262d',
    roughness: 0.46,
    metalness: 0.84,
    envMapIntensity: 1.35,
  });

  const steelTrimMat = new THREE.MeshStandardMaterial({
    color: '#46515b',
    roughness: 0.52,
    metalness: 0.72,
    envMapIntensity: 1.2,
  });

  const cavityMat = new THREE.MeshStandardMaterial({
    color: '#090c10',
    roughness: 0.96,
    metalness: 0.08,
  });

  // 1. Deeply Rooted Concrete Foundation Piers & Steel Channel Sill (Zero Floating on Slope!)
  // Extends down to y = -0.58 relative to center ground height so both downhill & uphill legs embed solidly
  const pierTopY = 0.34;
  const pierH = 0.92;
  for (const lx of [-0.39, 0.39]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.20, pierH, 0.68), concreteMat);
    pier.position.set(lx, pierTopY - pierH * 0.5, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    relGroup.add(pier);
  }
  // Level connecting concrete plinth beam across top of piers
  const plinthBeam = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 0.66), concreteMat);
  plinthBeam.position.set(0, pierTopY - 0.03, 0);
  plinthBeam.castShadow = true;
  plinthBeam.receiveShadow = true;
  relGroup.add(plinthBeam);

  // Heavy steel mounting base channel rails seated strictly on pierTopY
  const basePlateY = pierTopY + 0.04;
  const sillMat = hardwareDarkMat.clone();
  sillMat.polygonOffset = true;
  sillMat.polygonOffsetFactor = -1;
  sillMat.polygonOffsetUnits = -1;

  for (const sz of [-0.26, 0.26]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.055, 0.075), sillMat);
    rail.position.set(0, pierTopY + 0.028, sz);
    rail.castShadow = true;
    relGroup.add(rail);
  }
  // Solid enclosed steel base plinth pan between channel rails (no light gap beneath cabinet floor)
  const basePan = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.056, 0.48), sillMat);
  basePan.position.set(0, pierTopY + 0.028, 0);
  relGroup.add(basePan);

  // 2. Main Cabinet Body Shell
  const cabW = 1.04;
  const cabH = 1.50;
  const cabD = 0.60;
  const cabCenterY = basePlateY + 0.015 + cabH * 0.5;

  const body = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), paintMat);
  body.position.set(0, cabCenterY, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  relGroup.add(body);

  // Vertical corner reinforcement angle irons on all 4 corners
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.032, cabH + 0.01, 0.032), steelTrimMat);
      corner.position.set(sx * (cabW * 0.5 - 0.004), cabCenterY, sz * (cabD * 0.5 - 0.004));
      relGroup.add(corner);
    }
  }

  // Side reinforcement ribs & side upper ventilation louvers
  for (const sx of [-1, 1]) {
    const sideLouv = createLouverGrille(0.32, 0.22, steelTrimMat, hardwareDarkMat, cavityMat);
    sideLouv.rotation.y = sx * (Math.PI / 2);
    sideLouv.position.set(sx * (cabW * 0.5 + 0.006), cabCenterY + 0.42, 0);
    relGroup.add(sideLouv);

    const midRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.032, cabD - 0.08), steelTrimMat);
    midRib.position.set(sx * (cabW * 0.5 + 0.005), cabCenterY - 0.06, 0);
    relGroup.add(midRib);
  }

  // 3. Double Doors with Perimeter Frame, Center Seam, Overlap Strip, Hinges, Handles & Padlock
  const frontZ = cabD * 0.5;
  // Dark recessed door-gap frame plate behind the two leaves
  const seamBacking = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.06, cabH - 0.07, 0.012), cavityMat);
  seamBacking.position.set(0, cabCenterY, frontZ + 0.002);
  relGroup.add(seamBacking);

  // Outer perimeter casing rim around doors
  const frameT = 0.030;
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(cabW, frameT, 0.032), steelTrimMat);
  fTop.position.set(0, cabCenterY + cabH * 0.5 - frameT * 0.5, frontZ + 0.012);
  const fBot = new THREE.Mesh(new THREE.BoxGeometry(cabW, frameT, 0.032), steelTrimMat);
  fBot.position.set(0, cabCenterY - cabH * 0.5 + frameT * 0.5, frontZ + 0.012);
  const fLft = new THREE.Mesh(new THREE.BoxGeometry(frameT, cabH, 0.032), steelTrimMat);
  fLft.position.set(-cabW * 0.5 + frameT * 0.5, cabCenterY, frontZ + 0.012);
  const fRgt = new THREE.Mesh(new THREE.BoxGeometry(frameT, cabH, 0.032), steelTrimMat);
  fRgt.position.set(cabW * 0.5 - frameT * 0.5, cabCenterY, frontZ + 0.012);
  relGroup.add(fTop, fBot, fLft, fRgt);

  // Left & Right Door Leaves (separated by crisp 1.4 cm seam)
  const leafW = (cabW - frameT * 2 - 0.022) * 0.5;
  const leafH = cabH - frameT * 2 - 0.016;
  const leafD = 0.024;
  const leafZ = frontZ + 0.018;

  for (const side of [-1, 1]) {
    const lx = side * (leafW * 0.5 + 0.008);
    const door = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafD), doorPaintMat);
    door.position.set(lx, cabCenterY, leafZ);
    door.castShadow = true;
    door.receiveShadow = true;
    relGroup.add(door);

    // 3 Cylindrical Barrel Hinges per door along outer vertical seam
    for (const hy of [-0.46, 0.0, 0.46]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.072, 8), hardwareDarkMat);
      hinge.position.set(side * (cabW * 0.5 - 0.022), cabCenterY + hy, leafZ + 0.014);
      hinge.castShadow = true;
      relGroup.add(hinge);
    }

    // 3D Louvered Ventilation Grille on lower half of each door
    const doorLouv = createLouverGrille(leafW - 0.11, 0.34, steelTrimMat, hardwareDarkMat, cavityMat);
    doorLouv.position.set(lx, cabCenterY - 0.38, leafZ + leafD * 0.5 + 0.002);
    relGroup.add(doorLouv);

    // Industrial vertical lever handle + lock escutcheon near center seam
    const hx = side * 0.068;
    const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.13, 0.012), hardwareDarkMat);
    escutcheon.position.set(hx, cabCenterY + 0.02, leafZ + leafD * 0.5 + 0.006);
    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.105, 0.028), hardwareDarkMat);
    handleBar.position.set(hx, cabCenterY + 0.02, leafZ + leafD * 0.5 + 0.024);
    handleBar.castShadow = true;
    relGroup.add(escutcheon, handleBar);
  }

  // Center overlapping weatherstrip astragal (нащельник) + heavy padlock hasp & padlock
  const astragal = new THREE.Mesh(new THREE.BoxGeometry(0.026, leafH + 0.004, 0.014), steelTrimMat);
  astragal.position.set(0.004, cabCenterY, leafZ + leafD * 0.5 + 0.005);
  relGroup.add(astragal);

  const hasp = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.032, 0.036), hardwareDarkMat);
  hasp.position.set(0.0, cabCenterY - 0.07, leafZ + leafD * 0.5 + 0.018);
  const padlockBody = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.054, 0.024), hardwareDarkMat);
  padlockBody.position.set(0.0, cabCenterY - 0.118, leafZ + leafD * 0.5 + 0.026);
  const padlockShackle = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0045, 6, 12, Math.PI), steelTrimMat);
  padlockShackle.position.set(0.0, cabCenterY - 0.09, leafZ + leafD * 0.5 + 0.026);
  relGroup.add(hasp, padlockBody, padlockShackle);

  // 4. Stenciled ID Plate "РШ-14" & Bolted Warning Plaque (with polygonOffset)
  const idPlateMat = new THREE.MeshStandardMaterial({
    map: createStencilPlateTexture('РШ-14'),
    roughness: 0.58,
    metalness: 0.28,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const idPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.105, 0.010), idPlateMat);
  idPlate.position.set(-leafW * 0.5 - 0.008, cabCenterY + 0.44, leafZ + leafD * 0.5 + 0.006);
  relGroup.add(idPlate);

  const warnMat = new THREE.MeshStandardMaterial({
    map: textures.signHV,
    roughness: 0.56,
    metalness: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const warnPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.010), warnMat);
  warnPlaque.position.set(leafW * 0.5 + 0.008, cabCenterY + 0.42, leafZ + leafD * 0.5 + 0.006);
  relGroup.add(warnPlaque);

  // 5. Sloped Drip-Edge Roof (Крышка со скосом, капельником и рёбрами жёсткости)
  const roofY = basePlateY + 0.015 + cabH + 0.045;
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, roofY, 0.015);
  roofGroup.rotation.x = 0.085; // Sloped downward toward front for water runoff

  const roofW = cabW + 0.14;
  const roofD = cabD + 0.18;
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.048, roofD), steelTrimMat);
  roofSlab.castShadow = true;
  roofSlab.receiveShadow = true;
  roofGroup.add(roofSlab);

  // Folded downward perimeter drip-edge skirt (капельник) around all 4 edges
  const dripH = 0.046;
  const dripT = 0.016;
  const dFront = new THREE.Mesh(new THREE.BoxGeometry(roofW, dripH, dripT), hardwareDarkMat);
  dFront.position.set(0, -dripH * 0.5, roofD * 0.5 - dripT * 0.5);
  const dBack = new THREE.Mesh(new THREE.BoxGeometry(roofW, dripH, dripT), hardwareDarkMat);
  dBack.position.set(0, -dripH * 0.5, -roofD * 0.5 + dripT * 0.5);
  const dLeft = new THREE.Mesh(new THREE.BoxGeometry(dripT, dripH, roofD), hardwareDarkMat);
  dLeft.position.set(-roofW * 0.5 + dripT * 0.5, -dripH * 0.5, 0);
  const dRight = new THREE.Mesh(new THREE.BoxGeometry(dripT, dripH, roofD), hardwareDarkMat);
  dRight.position.set(roofW * 0.5 - dripT * 0.5, -dripH * 0.5, 0);
  roofGroup.add(dFront, dBack, dLeft, dRight);

  // 4 Longitudinal Stiffening Ribs on top of roof + 2 Corner Lifting Eyebolts
  for (const rx of [-0.38, -0.13, 0.13, 0.38]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, roofD - 0.08), hardwareDarkMat);
    rib.position.set(rx, 0.036, 0);
    rib.castShadow = true;
    roofGroup.add(rib);
  }
  for (const ex of [-0.46, 0.46]) {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 12), hardwareDarkMat);
    eye.position.set(ex, 0.056, 0);
    roofGroup.add(eye);
  }
  relGroup.add(roofGroup);

  // 6. Bottom Cable Glands & Galvanized Conduit Stubs Entering Plinth
  for (const gx of [-0.22, 0.0, 0.22]) {
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.045, 8), hardwareDarkMat);
    gland.position.set(gx, basePlateY + 0.015 - 0.022, -0.06);
    relGroup.add(gland);

    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.36, 8), steelTrimMat);
    riser.position.set(gx, pierTopY - 0.14, -0.06);
    riser.castShadow = true;
    relGroup.add(riser);
  }

  // Side amber indicator lamp inside protective metal cage + grounding lug
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.028, 10), hardwareDarkMat);
  lampBase.rotation.z = -Math.PI / 2;
  lampBase.position.set(cabW * 0.5 + 0.014, cabCenterY + 0.46, 0.14);
  const relLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 10, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffaa38').multiplyScalar(2.6) })
  );
  relLamp.position.set(cabW * 0.5 + 0.034, cabCenterY + 0.46, 0.14);
  relGroup.add(lampBase, relLamp);

  // Dedicated soft nocturnal fill light right in front-above cabinet so doors, louvers & stencil read crisply
  const cabFill = new THREE.PointLight('#a8c2e0', 1.85, 5.2, 1.8);
  cabFill.position.set(0.15, cabCenterY + 0.45, 1.05);
  relGroup.add(cabFill);

  return { group: relGroup };
}
