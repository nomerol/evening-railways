import * as THREE from 'three';
import { CAMERA_PRESETS } from '../config/constants.js';
import { createNightEnvironment } from '../materials/environment.js';

export function setupUIAndCamera(camera, controls, scene, renderer) {
  const presets = Object.fromEntries(
    Object.entries(CAMERA_PRESETS).map(([k, v]) => [
      k,
      {
        pos: new THREE.Vector3(...v.pos),
        target: new THREE.Vector3(...v.target),
      },
    ])
  );

  // Set initial hero 3/4 camera angle
  camera.position.copy(presets.overview.pos);
  controls.target.copy(presets.overview.target);
  controls.update();

  // Pre-allocated transition buffers so preset switches never allocate Vector3 instances
  const transStartPos = new THREE.Vector3();
  const transEndPos = new THREE.Vector3();
  const transStartTarget = new THREE.Vector3();
  const transEndTarget = new THREE.Vector3();
  let transitionActive = false;
  let transitionProgress = 0;
  const transitionDuration = 1.15;

  const panel = document.getElementById('control-panel');
  const panelToggle = document.getElementById('panel-toggle');
  const camPresetsEl = document.getElementById('cam-presets');
  const camButtons = camPresetsEl ? Array.from(camPresetsEl.querySelectorAll('.cam-btn')) : [];

  function startCameraPreset(key) {
    const preset = presets[key];
    if (!preset) return;
    transStartPos.copy(camera.position);
    transEndPos.copy(preset.pos);
    transStartTarget.copy(controls.target);
    transEndTarget.copy(preset.target);
    transitionProgress = 0;
    transitionActive = true;
    for (const btn of camButtons) {
      btn.classList.toggle('active', btn.dataset.cam === key);
    }
  }

  function onControlStart() {
    transitionActive = false;
  }
  controls.addEventListener('start', onControlStart);

  function updateCameraTransition(dt) {
    if (!transitionActive) return;
    transitionProgress = Math.min(1, transitionProgress + dt / transitionDuration);
    const t = transitionProgress;
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(transStartPos, transEndPos, ease);
    controls.target.lerpVectors(transStartTarget, transEndTarget, ease);
    if (t >= 1) transitionActive = false;
  }

  // Generate fixed mixed-spectrum nocturnal PMREM reflection environment
  const envTarget = createNightEnvironment(renderer);
  scene.environment = envTarget.texture;

  function onPanelToggle() {
    if (panel) panel.classList.toggle('collapsed');
  }
  if (panelToggle) panelToggle.addEventListener('click', onPanelToggle);

  function onPresetClick(e) {
    const btn = e.target.closest('.cam-btn');
    if (!btn) return;
    startCameraPreset(btn.dataset.cam);
  }
  if (camPresetsEl) camPresetsEl.addEventListener('click', onPresetClick);

  function onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === '1') startCameraPreset('overview');
    else if (e.key === '2') startCameraPreset('tracks');
    else if (e.key === '3') startCameraPreset('catwalk');
  }
  window.addEventListener('keydown', onKeyDown);

  function dispose() {
    controls.removeEventListener('start', onControlStart);
    if (panelToggle) panelToggle.removeEventListener('click', onPanelToggle);
    if (camPresetsEl) camPresetsEl.removeEventListener('click', onPresetClick);
    window.removeEventListener('keydown', onKeyDown);
    scene.environment = null;
    envTarget.dispose();
  }

  return { updateCameraTransition, dispose };
}
