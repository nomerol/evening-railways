import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  SCENE_BG_COLOR,
  SCENE_DEFAULTS,
  SCENE_FOG_DENSITY,
} from './config/constants.js';
import { createTextures } from './materials/textures.js';
import { createTerrainAndTracks } from './scene/terrainAndTracks.js';
import { createPuddles } from './scene/puddles.js';
import { createPortalGantry } from './scene/portalGantry.js';
import { createTracksideProps } from './scene/tracksideProps.js';
import { createLightingAndVolumetrics } from './lighting/lightingSystem.js';
import { setupPostProcessing } from './postprocessing/composer.js';
import { setupUIAndCamera } from './ui/controls.js';

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'specularMap',
];

function collectTexturesFromBundle(obj, outSet) {
  if (!obj || typeof obj !== 'object') return;
  if (obj.isTexture) {
    outSet.add(obj);
    return;
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectTexturesFromBundle(val, outSet);
    }
  }
}

function disposeSceneGraph(scene, textureBundle) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  collectTexturesFromBundle(textureBundle, textures);

  scene.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      geometries.add(obj.geometry);
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        materials.add(mat);
        for (const slot of TEXTURE_SLOTS) {
          if (mat[slot] && mat[slot].isTexture) textures.add(mat[slot]);
        }
        if (mat.uniforms) {
          for (const uniform of Object.values(mat.uniforms)) {
            const v = uniform && uniform.value;
            if (v && v.isTexture) textures.add(v);
          }
        }
      }
    }
    if (obj.isLight && obj.shadow && obj.shadow.map) {
      obj.shadow.map.dispose();
    }
  });

  for (const geo of geometries) geo.dispose();
  for (const mat of materials) mat.dispose();
  for (const tex of textures) tex.dispose();
  scene.clear();
}

export async function init() {
  // Prevent duplicate listeners / GPU leaks on HMR or re-initialization
  if (typeof window.__disposeEveningRailways === 'function') {
    window.__disposeEveningRailways();
  }

  const container = document.getElementById('canvas-wrap');

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_BG_COLOR);
  scene.fog = new THREE.FogExp2(SCENE_BG_COLOR, SCENE_FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.15, 480);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.maxPolarAngle = Math.PI * 0.486;
  controls.minPolarAngle = 0.12;
  controls.minDistance = 2.4;
  controls.maxDistance = 30.0;
  controls.panSpeed = 0.65;

  // Build procedural PBR textures and scene geometry
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = createTextures(maxAniso);

  scene.add(createTerrainAndTracks(textures));

  const { group: puddlesGroup, puddleMat } = createPuddles(textures);
  scene.add(puddlesGroup);

  const portalMeta = createPortalGantry(textures);
  scene.add(portalMeta.group);

  const propsMeta = createTracksideProps(textures);
  scene.add(propsMeta.group);

  const lightSystem = createLightingAndVolumetrics(scene, portalMeta);

  // Disabled-by-default systems (dust) are never instantiated so they consume zero GPU/CPU/network resources
  let dustSystem = null;
  if (SCENE_DEFAULTS.dustEnabled) {
    const { createDustSystem } = await import('./lighting/dustSystem.js');
    dustSystem = createDustSystem(lightSystem.fixtures);
    dustSystem.points.visible = true;
    scene.add(dustSystem.points);
  }

  const postFx = setupPostProcessing(renderer, scene, camera);
  const ui = setupUIAndCamera(camera, controls, scene, renderer);

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    postFx.composer.setSize(w, h);
    postFx.bloomPass.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  const loader = document.getElementById('loading-overlay');
  let loaderRafId = requestAnimationFrame(() => {
    loaderRafId = 0;
    if (loader) loader.classList.add('hidden');
  });

  let disposed = false;
  let animRafId = 0;
  let elapsed = 0;
  let lastTime = performance.now();

  function animate(now = performance.now()) {
    if (disposed) return;
    animRafId = requestAnimationFrame(animate);

    const dt = Math.min(Math.max((now - lastTime) * 0.001, 0), 0.05);
    lastTime = now;
    elapsed += dt;

    ui.updateCameraTransition(dt);
    controls.update();

    if (controls.target.y < 0.45) controls.target.y = 0.45;
    if (camera.position.y < 0.72) camera.position.y = 0.72;

    lightSystem.updateLighting(elapsed, camera.position);
    if (dustSystem) dustSystem.updateDust(elapsed, SCENE_DEFAULTS);
    propsMeta.grassUniforms.uTime.value = elapsed;

    puddleMat.normalMap.offset.x = elapsed * 0.006;
    puddleMat.normalMap.offset.y = elapsed * 0.004;

    propsMeta.updateSignal(elapsed, SCENE_DEFAULTS.fogMul);

    postFx.composer.render();
  }

  function onVisibilityChange() {
    if (disposed) return;
    if (document.hidden) {
      if (animRafId) {
        cancelAnimationFrame(animRafId);
        animRafId = 0;
      }
    } else if (!animRafId) {
      lastTime = performance.now();
      animRafId = requestAnimationFrame(animate);
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (loaderRafId) {
      cancelAnimationFrame(loaderRafId);
      loaderRafId = 0;
    }
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = 0;
    }

    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', dispose);

    ui.dispose();
    controls.dispose();
    postFx.dispose();
    disposeSceneGraph(scene, textures);
    renderer.dispose();

    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
    if (window.__disposeEveningRailways === dispose) {
      delete window.__disposeEveningRailways;
    }
  }

  window.addEventListener('pagehide', dispose);
  window.__disposeEveningRailways = dispose;

  if (!document.hidden) {
    animate();
  }

  return { dispose };
}

init();
