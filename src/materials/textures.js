import * as THREE from 'three';
import {
  mulberry32,
  hash2i,
  smoothstep,
  fbmTileable,
  voronoiTileable,
  heightToNormalCanvas,
} from '../utils/noise.js';

function makeCanvasTexture(canvas, { repeatX = 1, repeatY = 1, srgb = false, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRadialGlowTexture(sharp = false) {
  // Pure monochrome white alpha-graded flare so SpriteMaterial.color tints cleanly for any light temperature.
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(sharp ? 0.14 : 0.18, 'rgba(255, 255, 255, 0.72)');
  g.addColorStop(sharp ? 0.36 : 0.42, 'rgba(255, 255, 255, 0.20)');
  g.addColorStop(0.72, 'rgba(255, 255, 255, 0.04)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextures(maxAniso = 8) {
  const textures = {};

  // A. Crushed Granite Ballast (Albedo, Normal, Roughness)
  {
    const size = 256;
    const cAlb = document.createElement('canvas');
    const cRgh = document.createElement('canvas');
    cAlb.width = cAlb.height = cRgh.width = cRgh.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxR = cRgh.getContext('2d');
    const imgA = ctxA.createImageData(size, size);
    const imgR = ctxR.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const v1 = voronoiTileable(u, v, 18, 101);
        const v2 = voronoiTileable(u + 0.31, v + 0.17, 34, 211);
        const micro = fbmTileable(u, v, 16, 4, 307);
        const macro = fbmTileable(u, v, 4, 3, 409);

        const stone1 = smoothstep(0.02, 0.22, v1.edge);
        const stone2 = smoothstep(0.02, 0.24, v2.edge);
        const h = stone1 * 0.62 + stone2 * 0.26 + micro * 0.12;
        heights[y * size + x] = h;

        const tone = 38 + v1.cellId * 44 + (v2.cellId - 0.5) * 18 + (macro - 0.5) * 20;
        const shade = 0.42 + h * 0.72;
        const warmTint = v1.cellId > 0.68 ? 1.12 : v1.cellId < 0.25 ? 0.92 : 1.0;

        const idx = (y * size + x) * 4;
        imgA.data[idx]     = Math.min(255, Math.max(0, tone * shade * warmTint * 1.03));
        imgA.data[idx + 1] = Math.min(255, Math.max(0, tone * shade * 0.98));
        imgA.data[idx + 2] = Math.min(255, Math.max(0, tone * shade * (2.0 - warmTint) * 0.95));
        imgA.data[idx + 3] = 255;

        const wetPatch = smoothstep(0.56, 0.78, macro);
        const roughVal = Math.round((0.92 - wetPatch * 0.46 - (1 - stone1) * 0.1) * 255);
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = Math.max(60, Math.min(250, roughVal));
        imgR.data[idx + 3] = 255;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const cNrm = heightToNormalCanvas(heights, size, 4.2);

    textures.ballast = {
      map: makeCanvasTexture(cAlb, { repeatX: 7, repeatY: 32, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(cNrm, { repeatX: 7, repeatY: 32, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(cRgh, { repeatX: 7, repeatY: 32, anisotropy: maxAniso }),
    };
  }

  // B. Dark Damp Earth / Ground
  {
    const size = 256;
    const cAlb = document.createElement('canvas');
    const cRgh = document.createElement('canvas');
    cAlb.width = cAlb.height = cRgh.width = cRgh.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxR = cRgh.getContext('2d');
    const imgA = ctxA.createImageData(size, size);
    const imgR = ctxR.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const n1 = fbmTileable(u, v, 6, 4, 521);
        const n2 = fbmTileable(u, v, 24, 3, 631);
        const h = n1 * 0.65 + n2 * 0.35;
        heights[y * size + x] = h;

        const idx = (y * size + x) * 4;
        const wet = smoothstep(0.55, 0.82, n1);
        const base = 18 + h * 26 - wet * 7;
        imgA.data[idx]     = Math.max(8, base * 1.12);
        imgA.data[idx + 1] = Math.max(8, base * 1.04);
        imgA.data[idx + 2] = Math.max(8, base * 0.86);
        imgA.data[idx + 3] = 255;

        const rgh = Math.round((0.94 - wet * 0.45) * 255);
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rgh;
        imgR.data[idx + 3] = 255;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const cNrm = heightToNormalCanvas(heights, size, 2.8);

    textures.earth = {
      map: makeCanvasTexture(cAlb, { repeatX: 16, repeatY: 16, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(cNrm, { repeatX: 16, repeatY: 16, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(cRgh, { repeatX: 16, repeatY: 16, anisotropy: maxAniso }),
    };
  }

  // C. Isotropic Weathered Galvanized / Dark Industrial Steel (for world-space triplanar mapping)
  {
    const size = 512;
    const cAlb = document.createElement('canvas');
    const cRgh = document.createElement('canvas');
    const cMet = document.createElement('canvas');
    cAlb.width = cAlb.height = cRgh.width = cRgh.height = cMet.width = cMet.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxR = cRgh.getContext('2d');
    const ctxM = cMet.getContext('2d');
    const imgA = ctxA.createImageData(size, size);
    const imgR = ctxR.createImageData(size, size);
    const imgM = ctxM.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        // Strictly isotropic tileable noise layers (no UV-border seams, no directional UV stretching)
        const blotch = fbmTileable(u, v, 5, 4, 719);
        const medPatch = fbmTileable(u, v, 11, 4, 823);
        const fine = fbmTileable(u, v, 28, 3, 911);
        const micro = fbmTileable(u, v, 56, 2, 977);
        const spangle = voronoiTileable(u, v, 36, 761).cellId;

        const rustMask = smoothstep(0.55, 0.79, blotch * 0.56 + medPatch * 0.34 + fine * 0.10);

        // Weathered dark galvanized zinc-slate steel with crisp micro-spangle
        let r = 55 + fine * 13 + micro * 5 + (spangle - 0.5) * 11;
        let g = 62 + fine * 14 + micro * 5 + (spangle - 0.5) * 11;
        let b = 71 + fine * 16 + micro * 6 + (spangle - 0.5) * 12;
        let rough = 0.56 + fine * 0.14 + (spangle - 0.5) * 0.06;
        let metal = 0.64 + (spangle - 0.5) * 0.08;

        // Matte iron-oxide rust patches (isotropic grain; vertical drips added in world-space shader)
        r = r * (1 - rustMask) + (96 + fine * 26 + micro * 10) * rustMask;
        g = g * (1 - rustMask) + (49 + fine * 15 + micro * 6) * rustMask;
        b = b * (1 - rustMask) + (31 + fine * 10 + micro * 4) * rustMask;
        rough = rough * (1 - rustMask) + (0.86 + micro * 0.06) * rustMask;
        metal = metal * (1 - rustMask) + 0.18 * rustMask;

        // Subtle muted scuffs / mill wear (isotropic & capped below bright chrome)
        const scuff = smoothstep(0.76, 0.90, medPatch * 0.45 + fine * 0.55) * (1 - rustMask) * 0.36;
        r = r * (1 - scuff) + 100 * scuff;
        g = g * (1 - scuff) + 106 * scuff;
        b = b * (1 - scuff) + 114 * scuff;
        rough = rough * (1 - scuff) + 0.46 * scuff;
        metal = metal * (1 - scuff) + 0.76 * scuff;

        heights[y * size + x] = 0.5 + rustMask * 0.24 - scuff * 0.05 + fine * 0.13 + micro * 0.06;

        const idx = (y * size + x) * 4;
        imgA.data[idx]     = Math.max(0, Math.min(255, r));
        imgA.data[idx + 1] = Math.max(0, Math.min(255, g));
        imgA.data[idx + 2] = Math.max(0, Math.min(255, b));
        imgA.data[idx + 3] = 255;

        const rv = Math.round(Math.max(0.44, Math.min(0.94, rough)) * 255);
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rv;
        imgR.data[idx + 3] = 255;

        const mv = Math.round(Math.max(0.15, Math.min(0.84, metal)) * 255);
        imgM.data[idx] = imgM.data[idx + 1] = imgM.data[idx + 2] = mv;
        imgM.data[idx + 3] = 255;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    ctxM.putImageData(imgM, 0, 0);
    const cNrm = heightToNormalCanvas(heights, size, 2.0);

    textures.steel = {
      map: makeCanvasTexture(cAlb, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(cNrm, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(cRgh, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
      metalnessMap: makeCanvasTexture(cMet, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
    };
  }

  // D. Isotropic Rusted Rail Body & Calibrated Longitudinal Wheel-Wear Crown Maps
  {
    const size = 256;
    const cAlb = document.createElement('canvas');
    const cRgh = document.createElement('canvas');
    cAlb.width = cAlb.height = cRgh.width = cRgh.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxR = cRgh.getContext('2d');
    const imgA = ctxA.createImageData(size, size);
    const imgR = ctxR.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const macro = fbmTileable(u, v, 5, 4, 1021);
        const flake = fbmTileable(u, v, 14, 4, 1063);
        const grit = fbmTileable(u, v, 36, 3, 1103);
        const pit = smoothstep(0.62, 0.85, flake * 0.6 + grit * 0.4);
        heights[y * size + x] = macro * 0.45 + flake * 0.35 + grit * 0.20 - pit * 0.22;

        // Deep dark iron-oxide rust blended with charcoal mill-scale patina (fine-grained, not bright orange)
        const patina = smoothstep(0.36, 0.72, macro * 0.65 + flake * 0.35);
        const rustR = 54 + flake * 30 + grit * 10;
        const rustG = 28 + flake * 15 + grit * 5;
        const rustB = 19 + flake * 9 + grit * 4;
        const darkR = 22 + grit * 9;
        const darkG = 21 + grit * 9;
        const darkB = 22 + grit * 10;

        const idx = (y * size + x) * 4;
        imgA.data[idx]     = Math.min(255, rustR * (1 - patina * 0.68) + darkR * (patina * 0.68));
        imgA.data[idx + 1] = Math.min(255, rustG * (1 - patina * 0.68) + darkG * (patina * 0.68));
        imgA.data[idx + 2] = Math.min(255, rustB * (1 - patina * 0.68) + darkB * (patina * 0.68));
        imgA.data[idx + 3] = 255;

        // Calibrated matte rust / patina roughness (~0.68..0.86)
        const rgh = Math.round((0.70 + (1 - patina) * 0.11 + grit * 0.06) * 255);
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = Math.max(165, Math.min(226, rgh));
        imgR.data[idx + 3] = 255;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const cNrm = heightToNormalCanvas(heights, size, 2.8);

    textures.railRust = {
      map: makeCanvasTexture(cAlb, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(cNrm, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(cRgh, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
    };

    const cSize = 256;
    const cCrownRgh = document.createElement('canvas');
    cCrownRgh.width = cCrownRgh.height = cSize;
    const ctxCR = cCrownRgh.getContext('2d');
    const imgCR = ctxCR.createImageData(cSize, cSize);
    const crownHeights = new Float32Array(cSize * cSize);

    for (let y = 0; y < cSize; y++) {
      for (let x = 0; x < cSize; x++) {
        const u = x / cSize;
        const v = y / cSize;
        // Subtle longitudinal rolling micro-striations along wheel-contact path
        const fineStreak = fbmTileable(u * 10.0, v * 0.5, 6, 3, 1217);
        const broadWear = fbmTileable(u * 3.0, v * 0.25, 4, 3, 1249);
        const microGrain = fbmTileable(u, v, 28, 2, 1277);
        const distFromCenter = Math.abs(u - 0.5) * 2.0;
        // Polished central running band (0.20..0.26), tapering smoothly to weathered shoulder edges (~0.42)
        const shoulderFade = smoothstep(0.58, 1.0, distFromCenter);
        const centerRough = 0.205 + fineStreak * 0.038 + broadWear * 0.018 + (microGrain - 0.5) * 0.012;
        const rough = centerRough * (1 - shoulderFade) + (0.38 + fineStreak * 0.10) * shoulderFade;
        const val = Math.round(Math.max(0.19, Math.min(0.48, rough)) * 255);

        crownHeights[y * cSize + x] = fineStreak * 0.55 + broadWear * 0.30 + microGrain * 0.15;

        const idx = (y * cSize + x) * 4;
        imgCR.data[idx] = imgCR.data[idx + 1] = imgCR.data[idx + 2] = val;
        imgCR.data[idx + 3] = 255;
      }
    }
    ctxCR.putImageData(imgCR, 0, 0);
    const cCrownNrm = heightToNormalCanvas(crownHeights, cSize, 0.85);
    textures.railCrownRoughness = makeCanvasTexture(cCrownRgh, { repeatX: 1, repeatY: 18, anisotropy: maxAniso });
    textures.railCrownNormal = makeCanvasTexture(cCrownNrm, { repeatX: 1, repeatY: 18, anisotropy: maxAniso });
  }

  // E. Weathered Creosote Wooden Sleepers (crisp fibrous grain, drying checks, knots + dedicated end-grain maps)
  {
    const size = 512;
    const cAlb = document.createElement('canvas');
    const cRgh = document.createElement('canvas');
    cAlb.width = cAlb.height = cRgh.width = cRgh.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxR = cRgh.getContext('2d');
    const imgA = ctxA.createImageData(size, size);
    const imgR = ctxR.createImageData(size, size);
    const heights = new Float32Array(size * size);

    // Subtle timber knots that gently bend surrounding wood fibers
    const knots = [
      { cx: 0.24, cy: 0.36, rx: 0.048, ry: 0.028 },
      { cx: 0.72, cy: 0.68, rx: 0.042, ry: 0.024 },
    ];

    // Pre-generate 5 natural discontinuous longitudinal drying cracks (трещины усушки)
    const crackRand = mulberry32(9187);
    const cracks = [];
    for (let i = 0; i < 6; i++) {
      cracks.push({
        y0: (i + 0.25 + crackRand() * 0.5) / 6,
        xStart: crackRand(),
        len: 0.28 + crackRand() * 0.45,
        amp: 0.006 + crackRand() * 0.010,
        freq: 1 + Math.floor(crackRand() * 2),
        phase: crackRand() * Math.PI * 2,
        halfW: 0.0032 + crackRand() * 0.0030,
        depth: 0.65 + crackRand() * 0.35,
      });
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;

        // Smooth domain warp along wood grain so fibers meander organically without synthetic striping
        const warpV = (fbmTileable(u, v, 2, 3, 1301) - 0.5) * 0.14 + (fbmTileable(u, v, 5, 2, 1303) - 0.5) * 0.035;
        const warpU = (fbmTileable(u, v, 3, 2, 1307) - 0.5) * 0.04;

        let knotDeflect = 0;
        let knotDark = 0;
        for (const k of knots) {
          let dx = Math.abs(u - k.cx);
          let dy = Math.abs(v - k.cy);
          if (dx > 0.5) dx = 1 - dx;
          if (dy > 0.5) dy = 1 - dy;
          const nd = Math.hypot(dx / k.rx, dy / k.ry);
          if (nd < 2.2) {
            const inf = smoothstep(2.2, 0.0, nd);
            knotDeflect += inf * 0.048 * (v > k.cy ? 1 : -1);
            knotDark = Math.max(knotDark, smoothstep(1.1, 0.22, nd));
          }
        }

        const uvU = (u + warpU + 2.0) % 1.0;
        const uvV = (v + warpV + knotDeflect + 2.0) % 1.0;

        // Layered realistic timber rings & coarse/fine fibers (coherent along U, readable up close)
        const ringWarp = fbmTileable(uvU, uvV, 3, 3, 1319) * 1.45;
        const growthRings = 0.5 + 0.5 * Math.sin((uvV * 7.0 + ringWarp) * Math.PI * 2);
        const softRings = Math.pow(growthRings, 0.75);
        const broadFiber = fbmTileable(uvU * 1.0, uvV * 6.0, 4, 3, 1321);
        const fineFiber  = fbmTileable(uvU * 2.0, uvV * 16.0, 5, 3, 1409);
        const microSplinter = fbmTileable(uvU * 3.0, uvV * 28.0, 4, 2, 1453);
        const creosoteBlotch = fbmTileable(u, v, 3, 4, 1487);

        // Coherent longitudinal drying cracks with smooth tapered ends & dark weathered lips
        let crack = 0;
        let crackLip = 0;
        for (const cr of cracks) {
          // Wrap longitudinal distance along [0..1)
          let du = u - cr.xStart;
          if (du < 0) du += 1.0;
          if (du < cr.len) {
            const t = du / cr.len;
            const taper = Math.sin(t * Math.PI);
            const yCenter = (cr.y0 + Math.sin(u * cr.freq * Math.PI * 2 + cr.phase) * cr.amp + warpV * 0.45 + 2.0) % 1.0;
            let dv = Math.abs(v - yCenter);
            if (dv > 0.5) dv = 1.0 - dv;
            const w = cr.halfW * (0.35 + 0.65 * taper);
            const c = smoothstep(w * 1.4, w * 0.25, dv) * taper * cr.depth;
            const lip = smoothstep(w * 3.8, w * 1.1, dv) * taper * 0.45;
            if (c > crack) crack = c;
            if (lip > crackLip) crackLip = lip;
          }
        }

        // Physical height field for crisp, flicker-free normal map
        const grainH = softRings * 0.34 + broadFiber * 0.32 + fineFiber * 0.22 + microSplinter * 0.12;
        heights[y * size + x] = grainH - crack * 0.88 - crackLip * 0.10 - knotDark * 0.24;

        // Authentic weathered creosote-soaked railway timber palette:
        // Dark brown-grey weathered wood with silvery-grey dry raised ridges and dark tarry troughs
        const oilPatch = smoothstep(0.38, 0.78, creosoteBlotch * 0.65 + (1 - broadFiber) * 0.35);
        const dryRidge = smoothstep(0.46, 0.84, softRings * 0.55 + fineFiber * 0.45) * (1 - oilPatch * 0.55);

        let r = 34 + grainH * 52;
        let g = 28 + grainH * 43;
        let b = 23 + grainH * 35;

        // Sun/rain-weathered greyish-brown raised fibers
        r = r * (1 - dryRidge * 0.44) + (82 + microSplinter * 16) * (dryRidge * 0.44);
        g = g * (1 - dryRidge * 0.44) + (75 + microSplinter * 15) * (dryRidge * 0.44);
        b = b * (1 - dryRidge * 0.44) + (66 + microSplinter * 14) * (dryRidge * 0.44);

        // Dark creosote/oil soaking
        const oilMul = 1.0 - oilPatch * 0.46;
        r *= oilMul;
        g *= oilMul * 0.96;
        b *= oilMul * 0.92;

        // Darken knots, crack lips, and deep crack interiors
        const darken = (1.0 - knotDark * 0.50) * (1.0 - crackLip * 0.36) * (1.0 - crack * 0.86);
        const idx = (y * size + x) * 4;
        imgA.data[idx]     = Math.max(8, Math.min(255, r * darken));
        imgA.data[idx + 1] = Math.max(7, Math.min(255, g * darken));
        imgA.data[idx + 2] = Math.max(6, Math.min(255, b * darken));
        imgA.data[idx + 3] = 255;

        // Matte weathered timber (0.82..0.95), slightly lower on tarry creosote (~0.70..0.78)
        const rgh = Math.round((0.90 - oilPatch * 0.16 - knotDark * 0.05 + crack * 0.08 + (microSplinter - 0.5) * 0.05) * 255);
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = Math.max(170, Math.min(248, rgh));
        imgR.data[idx + 3] = 255;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const cNrm = heightToNormalCanvas(heights, size, 3.0);

    textures.sleeper = {
      map: makeCanvasTexture(cAlb, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(cNrm, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(cRgh, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
    };

    // Dedicated hardware-mipmapped end-grain texture for cut sleeper ends (concentric growth rings + radial checks, zero barcode & zero shimmer)
    const eSize = 256;
    const eAlb = document.createElement('canvas');
    const eRgh = document.createElement('canvas');
    eAlb.width = eAlb.height = eRgh.width = eRgh.height = eSize;
    const ctxEA = eAlb.getContext('2d');
    const ctxER = eRgh.getContext('2d');
    const imgEA = ctxEA.createImageData(eSize, eSize);
    const imgER = ctxER.createImageData(eSize, eSize);
    const eHeights = new Float32Array(eSize * eSize);

    const endChecks = [
      { ang: 0.45, width: 0.055, minR: 0.06, depth: 0.85 },
      { ang: 2.35, width: 0.050, minR: 0.08, depth: 0.78 },
      { ang: -1.15, width: 0.045, minR: 0.10, depth: 0.72 },
      { ang: -2.65, width: 0.040, minR: 0.14, depth: 0.65 },
    ];

    for (let y = 0; y < eSize; y++) {
      for (let x = 0; x < eSize; x++) {
        const u = x / eSize;
        const v = y / eSize;
        // Slightly off-center heartwood pith
        const dx = (u - 0.46) * 1.15;
        const dy = (v - 0.54) * 1.15;
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);

        const ringJitter = (fbmTileable(u, v, 4, 3, 1721) - 0.5) * 0.065;
        const rings = 0.5 + 0.5 * Math.sin((r + ringJitter) * 11.5 * Math.PI * 2);
        const pores = fbmTileable(u, v, 14, 3, 1747);
        const blotch = fbmTileable(u, v, 3, 3, 1783);
        // Subtle horizontal crosscut saw kerf texture
        const sawMark = fbmTileable(u * 0.5, v * 12.0, 4, 2, 1801) * 0.12;

        let check = 0;
        for (const ec of endChecks) {
          let da = Math.abs(ang - ec.ang);
          if (da > Math.PI) da = Math.PI * 2 - da;
          const arcDist = da * Math.max(r, 0.08);
          const c = smoothstep(ec.width * 0.65, ec.width * 0.12, arcDist) * smoothstep(ec.minR, ec.minR + 0.08, r) * ec.depth;
          if (c > check) check = c;
        }

        const eh = rings * 0.34 + pores * 0.38 + sawMark - check * 0.82;
        eHeights[y * eSize + x] = eh;

        const darkEdge = smoothstep(0.35, 0.78, r) * 0.22;
        const tone = (28 + rings * 24 + pores * 20 + sawMark * 14) * (0.76 + blotch * 0.36) * (1 - darkEdge) * (1 - check * 0.85);
        const idx = (y * eSize + x) * 4;
        imgEA.data[idx]     = Math.max(8, Math.min(255, tone * 1.10));
        imgEA.data[idx + 1] = Math.max(7, Math.min(255, tone * 0.94));
        imgEA.data[idx + 2] = Math.max(6, Math.min(255, tone * 0.80));
        imgEA.data[idx + 3] = 255;

        const ergh = Math.round((0.88 + (pores - 0.5) * 0.08 - blotch * 0.08 + check * 0.08) * 255);
        imgER.data[idx] = imgER.data[idx + 1] = imgER.data[idx + 2] = Math.max(185, Math.min(248, ergh));
        imgER.data[idx + 3] = 255;
      }
    }
    ctxEA.putImageData(imgEA, 0, 0);
    ctxER.putImageData(imgER, 0, 0);
    const eNrm = heightToNormalCanvas(eHeights, eSize, 2.2);

    textures.sleeperEnd = {
      map: makeCanvasTexture(eAlb, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(eNrm, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(eRgh, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
    };
  }

  // F. Weathered Concrete Foundations (with damp capillary base staining)
  {
    const size = 256;
    const cAlb = document.createElement('canvas');
    const cRgh = document.createElement('canvas');
    cAlb.width = cAlb.height = cRgh.width = cRgh.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxR = cRgh.getContext('2d');
    const imgA = ctxA.createImageData(size, size);
    const imgR = ctxR.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const n1 = fbmTileable(u, v, 5, 4, 1601);
        const n2 = fbmTileable(u, v, 24, 3, 1709);
        const drip = fbmTileable(u * 3.0, v * 0.5, 6, 3, 1811);
        const seam = Math.abs(((v * 4) % 1) - 0.5) < 0.015 ? -0.18 : 0.0;
        const pit = n2 < 0.24 ? -0.25 : 0.0;
        heights[y * size + x] = n1 * 0.5 + n2 * 0.5 + seam + pit;

        const dampBase = smoothstep(0.62, 1.0, v + (drip - 0.5) * 0.22);
        const base = (86 + n1 * 34 + n2 * 16 + seam * 45) * (1 - dampBase * 0.42);

        const idx = (y * size + x) * 4;
        imgA.data[idx]     = Math.max(15, base * 0.98);
        imgA.data[idx + 1] = Math.max(15, base * 1.0);
        imgA.data[idx + 2] = Math.max(15, base * 1.02);
        imgA.data[idx + 3] = 255;

        const rgh = Math.round((0.91 - dampBase * 0.36) * 255);
        imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rgh;
        imgR.data[idx + 3] = 255;
      }
    }
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    const cNrm = heightToNormalCanvas(heights, size, 3.0);

    textures.concrete = {
      map: makeCanvasTexture(cAlb, { repeatX: 1, repeatY: 1, srgb: true, anisotropy: maxAniso }),
      normalMap: makeCanvasTexture(cNrm, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
      roughnessMap: makeCanvasTexture(cRgh, { repeatX: 1, repeatY: 1, anisotropy: maxAniso }),
    };
  }

  // G. Darker Weathered Industrial Metal Bar Grating (uniform metric texel density: 1 tile = 0.39 m x 0.39 m)
  {
    const size = 256;
    const cAlb = document.createElement('canvas');
    const cAlpha = document.createElement('canvas');
    cAlb.width = cAlb.height = cAlpha.width = cAlpha.height = size;
    const ctxA = cAlb.getContext('2d');
    const ctxAl = cAlpha.getContext('2d');

    ctxA.fillStyle = '#000000';
    ctxA.fillRect(0, 0, size, size);
    ctxAl.fillStyle = '#000000';
    ctxAl.fillRect(0, 0, size, size);

    // Bearing bars every 32 px (~4.9 cm) with ~7.5 mm width, cross bars every 64 px (~9.8 cm)
    ctxA.fillStyle = '#333b44';
    ctxAl.fillStyle = '#ffffff';
    for (let x = 0; x < size; x += 32) {
      ctxA.fillRect(x, 0, 6, size);
      ctxAl.fillRect(x, 0, 6, size);
    }
    ctxA.fillStyle = '#272e36';
    for (let y = 0; y < size; y += 64) {
      ctxA.fillRect(0, y, size, 5);
      ctxAl.fillRect(0, y, size, 5);
    }
    // Isotropic dark grime & subtle rust flecks across bearing bars (unstretched when repeat matches physical meters)
    for (let i = 0; i < 240; i++) {
      const gx = Math.floor(hash2i(i, 1, 907) * size);
      const gy = Math.floor(hash2i(i, 2, 907) * size);
      const s = 3 + hash2i(i, 3, 907) * 6;
      ctxA.fillStyle = i % 3 === 0 ? 'rgba(72, 43, 28, 0.34)' : 'rgba(14, 17, 20, 0.36)';
      ctxA.fillRect(gx, gy, s, s);
    }

    // Default repeat (31 x 2) matches 12.08 m x 0.78 m catwalk at uniform 0.39 m/tile texel density
    textures.grating = {
      map: makeCanvasTexture(cAlb, { repeatX: 31, repeatY: 2, srgb: true, anisotropy: maxAniso }),
      alphaMap: makeCanvasTexture(cAlpha, { repeatX: 31, repeatY: 2, anisotropy: maxAniso }),
    };
  }

  // H. Calm Low-Frequency Wind-Ripple Normal Map (zero concentric rings/targets) & Organic Edge Alpha
  {
    const size = 256;
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        // Broad, smooth low-frequency wind undulation — no circular centers or bullseye rings
        const broadA = fbmTileable(u, v, 3, 3, 1973);
        const broadB = fbmTileable((u + 0.37) % 1.0, (v + 0.21) % 1.0, 5, 3, 1999);
        const softDrift = fbmTileable((u * 1.0 + 0.13) % 1.0, (v * 1.0 + 0.59) % 1.0, 9, 2, 2029);
        heights[y * size + x] = broadA * 0.56 + broadB * 0.30 + softDrift * 0.14;
      }
    }
    const cRippleNrm = heightToNormalCanvas(heights, size, 0.72);

    const mSize = 256;
    const cMask = document.createElement('canvas');
    cMask.width = cMask.height = mSize;
    const ctxM = cMask.getContext('2d');
    const imgM = ctxM.createImageData(mSize, mSize);
    for (let y = 0; y < mSize; y++) {
      for (let x = 0; x < mSize; x++) {
        const u = x / mSize;
        const v = y / mSize;
        const dx = (u - 0.5) * 2;
        const dy = (v - 0.5) * 2;
        const baseR = Math.hypot(dx, dy);
        // Domain-warped organic noise breaks up the puddle boundary into ragged natural lobes
        const nWarpA = fbmTileable(u, v, 3, 4, 2111) - 0.5;
        const nWarpB = fbmTileable(u + 0.37, v + 0.19, 6, 3, 2207) - 0.5;
        const raggedDist = baseR + nWarpA * 0.52 + nWarpB * 0.26;
        const alpha = Math.round(smoothstep(0.96, 0.42, raggedDist) * 255);
        const idx = (y * mSize + x) * 4;
        imgM.data[idx] = imgM.data[idx + 1] = imgM.data[idx + 2] = alpha;
        imgM.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(imgM, 0, 0);

    textures.puddle = {
      normalMap: makeCanvasTexture(cRippleNrm, { repeatX: 1.35, repeatY: 1.35, anisotropy: maxAniso }),
      alphaMap: makeCanvasTexture(cMask, { repeatX: 1, repeatY: 1, anisotropy: 4 }),
    };
  }

  // I. Warning Signs & Industrial Stencils
  {
    const cHV = document.createElement('canvas');
    cHV.width = cHV.height = 256;
    const ctx = cHV.getContext('2d');
    ctx.fillStyle = '#c99b1e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#1b1d20';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.beginPath();
    ctx.moveTo(128, 36);
    ctx.lineTo(212, 174);
    ctx.lineTo(44, 174);
    ctx.closePath();
    ctx.fillStyle = '#e0b024';
    ctx.fill();
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#151719';
    ctx.stroke();
    ctx.fillStyle = '#151719';
    ctx.beginPath();
    ctx.moveTo(132, 70);
    ctx.lineTo(106, 124);
    ctx.lineTo(128, 124);
    ctx.lineTo(116, 162);
    ctx.lineTo(154, 112);
    ctx.lineTo(132, 112);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#151719';
    ctx.fillText('ВЫСОКОЕ НАПРЯЖ.', 128, 208);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('НЕ ВЛЕЗАЙ — УБЬЁТ!', 128, 232);
    ctx.fillStyle = 'rgba(20, 15, 10, 0.24)';
    for (let i = 0; i < 180; i++) {
      ctx.fillRect(hash2i(i, 1, 77) * 256, hash2i(i, 2, 77) * 256, 3 + hash2i(i, 3, 77) * 10, 2);
    }
    textures.signHV = makeCanvasTexture(cHV, { srgb: true, anisotropy: maxAniso });

    const cNum = document.createElement('canvas');
    cNum.width = 256;
    cNum.height = 128;
    const ctxN = cNum.getContext('2d');
    ctxN.fillStyle = '#c4c8ce';
    ctxN.fillRect(0, 0, 256, 128);
    ctxN.strokeStyle = '#1d2024';
    ctxN.lineWidth = 8;
    ctxN.strokeRect(8, 8, 240, 112);
    ctxN.fillStyle = '#14171c';
    ctxN.font = 'bold 58px monospace';
    ctxN.textAlign = 'center';
    ctxN.textBaseline = 'middle';
    ctxN.fillText('ЖП-14', 128, 66);
    ctxN.fillStyle = 'rgba(45, 30, 18, 0.22)';
    ctxN.fillRect(0, 96, 256, 32);
    textures.signNum = makeCanvasTexture(cNum, { srgb: true, anisotropy: maxAniso });

    const cHaz = document.createElement('canvas');
    cHaz.width = 256;
    cHaz.height = 128;
    const ctxH = cHaz.getContext('2d');
    ctxH.fillStyle = '#c9991f';
    ctxH.fillRect(0, 0, 256, 128);
    ctxH.fillStyle = '#16181c';
    for (let i = -128; i < 384; i += 44) {
      ctxH.beginPath();
      ctxH.moveTo(i, 0);
      ctxH.lineTo(i + 22, 0);
      ctxH.lineTo(i - 42, 128);
      ctxH.lineTo(i - 64, 128);
      ctxH.closePath();
      ctxH.fill();
    }
    ctxH.fillStyle = 'rgba(15, 18, 24, 0.28)';
    ctxH.fillRect(0, 0, 256, 128);
    textures.signHazard = makeCanvasTexture(cHaz, { srgb: true, anisotropy: maxAniso });

    const cRel = document.createElement('canvas');
    cRel.width = 256;
    cRel.height = 384;
    const ctxR = cRel.getContext('2d');
    ctxR.fillStyle = '#6c7a82';
    ctxR.fillRect(0, 0, 256, 384);
    ctxR.strokeStyle = '#2d353b';
    ctxR.lineWidth = 6;
    ctxR.strokeRect(10, 10, 236, 364);
    ctxR.beginPath();
    ctxR.moveTo(128, 10);
    ctxR.lineTo(128, 374);
    ctxR.stroke();
    ctxR.fillStyle = '#22292e';
    for (let y = 268; y < 345; y += 11) {
      ctxR.fillRect(28, y, 82, 4);
      ctxR.fillRect(146, y, 82, 4);
    }
    ctxR.fillStyle = '#edf3f8';
    ctxR.font = 'bold 36px monospace';
    ctxR.textAlign = 'center';
    ctxR.fillText('РШ-14', 70, 88);
    ctxR.beginPath();
    ctxR.moveTo(188, 56);
    ctxR.lineTo(214, 100);
    ctxR.lineTo(162, 100);
    ctxR.closePath();
    ctxR.fillStyle = '#cca028';
    ctxR.fill();
    ctxR.lineWidth = 3;
    ctxR.strokeStyle = '#181a1d';
    ctxR.stroke();
    ctxR.fillStyle = 'rgba(20, 14, 10, 0.25)';
    ctxR.fillRect(0, 325, 256, 59);
    textures.relayFront = makeCanvasTexture(cRel, { srgb: true, anisotropy: maxAniso });
  }

  return textures;
}

/**
 * Creates a matte triplanar world-space concrete MeshStandardMaterial so vertical
 * and horizontal faces share uniform grain density with zero UV stretching, subtle
 * moisture/rust drip stains below anchor plates, and zero parasitic blue specular glare.
 */
export function createTriplanarConcreteMaterial(textures) {
  const mat = new THREE.MeshStandardMaterial({
    map: textures.concrete.map,
    roughnessMap: textures.concrete.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vConcWorldPos;
         varying vec3 vConcWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 cwPos = modelMatrix * vec4(transformed, 1.0);
         vConcWorldPos = cwPos.xyz;
         vConcWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vConcWorldPos;
         varying vec3 vConcWorldNormal;

         float cHash2(vec2 p) {
           p = fract(p * vec2(127.1, 311.7));
           p += dot(p, p + 34.5);
           return fract(p.x * p.y);
         }
         float cNoise2(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(cHash2(i), cHash2(i + vec2(1.0, 0.0)), f.x),
             mix(cHash2(i + vec2(0.0, 1.0)), cHash2(i + vec2(1.0, 1.0)), f.x),
             f.y
           );
         }`
      )
      .replace(
        '#include <map_fragment>',
        `
         vec3 nAbs = pow(abs(normalize(vConcWorldNormal)), vec3(4.0));
         vec3 wTri = nAbs / max(nAbs.x + nAbs.y + nAbs.z, 0.0001);

         float triScale = 0.68;
         vec2 uvX = vConcWorldPos.zy * triScale;
         vec2 uvY = vConcWorldPos.xz * triScale;
         vec2 uvZ = vConcWorldPos.xy * triScale;

         vec3 colX = texture2D(map, uvX).rgb;
         vec3 colY = texture2D(map, uvY).rgb;
         vec3 colZ = texture2D(map, uvZ).rgb;
         vec3 triCol = colX * wTri.x + colY * wTri.y + colZ * wTri.z;

         // Fine aggregate grain variation so surfaces stay crisp up close
         float grain = cNoise2((vConcWorldPos.xz + vConcWorldPos.y * 1.7) * 14.0);
         triCol *= 0.90 + grain * 0.20;

         // Vertical rust & moisture drip streaks descending along side walls below baseplates
         float sideMask = 1.0 - wTri.y;
         float dripCoord = (vConcWorldPos.x * 1.3 + vConcWorldPos.z * 1.3);
         float streakNoise = cNoise2(vec2(dripCoord * 5.2, vConcWorldPos.y * 0.9));
         float fineStreak  = cNoise2(vec2(dripCoord * 13.5, vConcWorldPos.y * 1.6));
         float rustBand = smoothstep(0.32, 0.78, vConcWorldPos.y) * smoothstep(0.56, 0.84, streakNoise * 0.65 + fineStreak * 0.35) * sideMask;

         // Capillary ground dampness darkening near the base
         float baseDamp = smoothstep(0.42, 0.04, vConcWorldPos.y) * (0.45 + 0.55 * streakNoise);

         // Warm rusty brown drip tint + damp darkened base (neutral warm-grey, zero blue sheen)
         triCol = mix(triCol, triCol * vec3(0.72, 0.48, 0.34), rustBand * 0.68);
         triCol *= (1.0 - baseDamp * 0.42);
         triCol *= vec3(1.02, 1.00, 0.96);

         diffuseColor.rgb *= triCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
         float roughnessFactor = roughness;
         float rSide = 1.0 - pow(abs(normalize(vConcWorldNormal)).y, 4.0);
         float rDamp = smoothstep(0.40, 0.04, vConcWorldPos.y);
         // Strictly matte porous concrete (0.84..0.97) — zero glossy blue highlights
         roughnessFactor *= clamp(0.95 - rDamp * 0.11 - rSide * 0.02, 0.82, 0.98);
        `
      );
  };

  return mat;
}

/**
 * Creates a world-space triplanar structural steel MeshStandardMaterial (supports both
 * regular meshes and non-uniformly scaled InstancedMesh beams, braces, gussets & kickplates).
 * Samples albedo, roughness, metalness and tangent-space normal maps at uniform physical
 * texel density (triScale repeats/meter) so long chords and angled diagonals never stretch.
 */
export function createTriplanarSteelMaterial(textures, {
  triScale = 0.88,
  normalStrength = 0.75,
  envMapIntensity = 0.68,
  polygonOffset = false,
  polygonOffsetFactor = -1,
  polygonOffsetUnits = -1,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: textures.steel.map,
    normalMap: textures.steel.normalMap,
    normalScale: new THREE.Vector2(normalStrength, normalStrength),
    roughnessMap: textures.steel.roughnessMap,
    metalnessMap: textures.steel.metalnessMap,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });

  mat.customProgramCacheKey = () => `triplanar-steel-v1-${triScale.toFixed(3)}`;

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSteelWorldPos;
         varying vec3 vSteelWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 stObjN = objectNormal;
         #ifdef USE_INSTANCING
           vec4 swPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
           // Exact inverse-transpose normal transform for orthogonal rotation + non-uniform beam scale
           mat3 stIM = mat3(instanceMatrix);
           vec3 stInstN = (stIM[0] / max(dot(stIM[0], stIM[0]), 1e-8)) * stObjN.x
                        + (stIM[1] / max(dot(stIM[1], stIM[1]), 1e-8)) * stObjN.y
                        + (stIM[2] / max(dot(stIM[2], stIM[2]), 1e-8)) * stObjN.z;
           mat3 stMM = mat3(modelMatrix);
           vSteelWorldNormal = normalize(
               (stMM[0] / max(dot(stMM[0], stMM[0]), 1e-8)) * stInstN.x
             + (stMM[1] / max(dot(stMM[1], stMM[1]), 1e-8)) * stInstN.y
             + (stMM[2] / max(dot(stMM[2], stMM[2]), 1e-8)) * stInstN.z
           );
         #else
           vec4 swPos = modelMatrix * vec4(transformed, 1.0);
           mat3 stMM = mat3(modelMatrix);
           vSteelWorldNormal = normalize(
               (stMM[0] / max(dot(stMM[0], stMM[0]), 1e-8)) * stObjN.x
             + (stMM[1] / max(dot(stMM[1], stMM[1]), 1e-8)) * stObjN.y
             + (stMM[2] / max(dot(stMM[2], stMM[2]), 1e-8)) * stObjN.z
           );
         #endif
         vSteelWorldPos = swPos.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSteelWorldPos;
         varying vec3 vSteelWorldNormal;

         float stHash2(vec2 p) {
           p = fract(p * vec2(127.1, 311.7));
           p += dot(p, p + 34.5);
           return fract(p.x * p.y);
         }
         float stNoise2(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(stHash2(i), stHash2(i + vec2(1.0, 0.0)), f.x),
             mix(stHash2(i + vec2(0.0, 1.0)), stHash2(i + vec2(1.0, 1.0)), f.x),
             f.y
           );
         }`
      )
      .replace(
        '#include <map_fragment>',
        `
         vec3 stWorldN = normalize(vSteelWorldNormal);
         vec3 stNAbs = pow(abs(stWorldN), vec3(5.0));
         vec3 stWTri = stNAbs / max(stNAbs.x + stNAbs.y + stNAbs.z, 0.0001);

         float stTriScale = ${triScale.toFixed(4)};
         vec2 stUvX = vSteelWorldPos.zy * stTriScale;
         vec2 stUvY = vSteelWorldPos.xz * stTriScale + vec2(0.19, 0.37);
         vec2 stUvZ = vSteelWorldPos.xy * stTriScale + vec2(0.53, 0.13);

         vec3 stColX = texture2D(map, stUvX).rgb;
         vec3 stColY = texture2D(map, stUvY).rgb;
         vec3 stColZ = texture2D(map, stUvZ).rgb;
         vec3 stTriCol = stColX * stWTri.x + stColY * stWTri.y + stColZ * stWTri.z;

         // World-space macro variation + gravity-aligned vertical rain/rust drips on non-horizontal faces
         float stSideMask = 1.0 - stWTri.y;
         float wDrip = stNoise2(vec2((vSteelWorldPos.x * 1.13 + vSteelWorldPos.z * 0.87) * 4.4, vSteelWorldPos.y * 0.95));
         float wFine = stNoise2(vec2(vSteelWorldPos.x * 7.5 + vSteelWorldPos.z * 5.3, vSteelWorldPos.y * 4.8));
         float vertDrip = smoothstep(0.60, 0.86, wDrip * 0.68 + wFine * 0.32) * stSideMask;

         // Lower tower splash grime & dark vertical rain-drip streaks near foundation corners
         float lowZone = smoothstep(2.85, 0.85, vSteelWorldPos.y);
         float lowStreak = lowZone * (0.42 + 0.58 * smoothstep(0.32, 0.78, wDrip));

         // Subtle rust & joint oxidation around horizontal truss chords (6.75 & 8.15 m) and tower corners
         float chordDist = min(abs(vSteelWorldPos.y - 6.75), abs(vSteelWorldPos.y - 8.15));
         float nodeZone = smoothstep(0.38, 0.04, chordDist) + smoothstep(0.45, 0.08, abs(abs(vSteelWorldPos.x) - 5.55)) * 0.45;
         float nodeRust = clamp(nodeZone * smoothstep(0.38, 0.76, wFine * 0.65 + wDrip * 0.35), 0.0, 1.0);

         // Lower underside grime along bottom horizontal chord
         float underside = smoothstep(0.1, -0.7, stWorldN.y);
         float bottomGrime = smoothstep(7.05, 6.65, vSteelWorldPos.y) * smoothstep(6.35, 6.72, vSteelWorldPos.y) * (0.35 + 0.65 * underside);

         stTriCol = mix(stTriCol, stTriCol * vec3(1.06, 0.62, 0.44), clamp(nodeRust * 0.48 + vertDrip * 0.22, 0.0, 0.62));
         stTriCol *= (1.0 - lowStreak * 0.44 - bottomGrime * 0.24 - vertDrip * 0.08);
         diffuseColor.rgb *= stTriCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
         float roughnessFactor = roughness;
         #ifdef USE_ROUGHNESSMAP
           float stRghX = texture2D(roughnessMap, stUvX).g;
           float stRghY = texture2D(roughnessMap, stUvY).g;
           float stRghZ = texture2D(roughnessMap, stUvZ).g;
           roughnessFactor *= (stRghX * stWTri.x + stRghY * stWTri.y + stRghZ * stWTri.z);
         #endif
         float rDrip = stNoise2(vec2((vSteelWorldPos.x * 1.13 + vSteelWorldPos.z * 0.87) * 4.4, vSteelWorldPos.y * 0.95));
         float rLow = smoothstep(2.85, 0.85, vSteelWorldPos.y) * (0.4 + 0.6 * rDrip);
         float rChord = smoothstep(0.36, 0.04, min(abs(vSteelWorldPos.y - 6.75), abs(vSteelWorldPos.y - 8.15)));
         // Keep structural steel roughness >= 0.46 to prevent sharp white specular/bloom lines on beam edges
         roughnessFactor = clamp(roughnessFactor + rLow * 0.14 + rChord * 0.08, 0.46, 0.94);
        `
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `
         float metalnessFactor = metalness;
         #ifdef USE_METALNESSMAP
           float stMetX = texture2D(metalnessMap, stUvX).b;
           float stMetY = texture2D(metalnessMap, stUvY).b;
           float stMetZ = texture2D(metalnessMap, stUvZ).b;
           metalnessFactor *= (stMetX * stWTri.x + stMetY * stWTri.y + stMetZ * stWTri.z);
         #endif
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
         #ifdef USE_NORMALMAP
           vec3 stTnx = texture2D(normalMap, stUvX).xyz * 2.0 - 1.0;
           vec3 stTny = texture2D(normalMap, stUvY).xyz * 2.0 - 1.0;
           vec3 stTnz = texture2D(normalMap, stUvZ).xyz * 2.0 - 1.0;
           stTnx.xy *= normalScale;
           stTny.xy *= normalScale;
           stTnz.xy *= normalScale;

           vec3 stNxW = vec3(stTnx.z * stWorldN.x, stTnx.y + stWorldN.y, stTnx.x + stWorldN.z);
           vec3 stNyW = vec3(stTny.x + stWorldN.x, stTny.z * stWorldN.y, stTny.y + stWorldN.z);
           vec3 stNzW = vec3(stTnz.x + stWorldN.x, stTnz.y + stWorldN.y, stTnz.z * stWorldN.z);
           vec3 stTriWorldN = normalize(stNxW * stWTri.x + stNyW * stWTri.y + stNzW * stWTri.z);
           normal = normalize((viewMatrix * vec4(stTriWorldN, 0.0)).xyz * faceDirection);
         #endif
        `
      );
  };

  return mat;
}
