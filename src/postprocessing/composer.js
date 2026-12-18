import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function setupPostProcessing(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.30, // strength — gentle atmospheric halo on lamps/signal without blowing out water or rails
    0.45, // radius
    1.25  // threshold — raised so puddle reflections and satin rail heads never bloom into bright blocks
  );
  composer.addPass(bloomPass);

  // Applies ACESFilmicToneMapping and linear -> sRGB conversion cleanly
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function dispose() {
    bloomPass.dispose();
    outputPass.dispose();
    renderPass.dispose?.();
    composer.dispose();
  }

  return { composer, bloomPass, dispose };
}
