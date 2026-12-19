/**
 * @file    src/render/look.mjs
 * @brief   Rendu « luxe moderne » : tonemapping filmique, reflets d'environnement et halo des lumières.
 * @author  Wassim Hajji (assisté par Claude) — Rendu
 * @date    2026-12-18
 * @role    Le même décor change de catégorie selon la façon dont la lumière est traitée : ACES pour
 *          des hautes lumières douces, un environnement PMREM pour que laiton, marbre et verre
 *          reflètent, un bloom léger pour que lampes et bougies rayonnent. Le bloom est réservé à
 *          l'écran : en XR on rend directement (coût et compatibilité des sessions).
 */

import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Réglages du rendu, regroupés pour être ajustés au même endroit. */
export const LOOK = Object.freeze({
  exposure: 1.05,
  environmentIntensity: 0.32,
  bloom: Object.freeze({ strength: 0.55, radius: 0.45, threshold: 0.82 }),
});

/**
 * Installe le rendu.
 * @param {{ renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera }} deps Dépendances.
 * @returns {{ init: () => Promise<void>, render: () => void, setBloom: (strength: number) => void }} `init`
 *   après l'initialisation du renderer, `render` à la place de `renderer.render(scene, camera)`, et
 *   l'intensité du halo (forte le soir pour les lampes, faible en plein jour où tout est clair).
 */
export function createLook({ renderer, scene, camera }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;

  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const color = scenePass.getTextureNode('output');
  const { strength, radius, threshold } = LOOK.bloom;
  const glow = bloom(color, strength, radius, threshold);
  pipeline.outputNode = color.add(glow);

  return {
    async init() {
      // Pièce neutre floutée : des reflets crédibles sans image HDR à télécharger.
      const pmrem = new THREE.PMREMGenerator(renderer);
      const target = await pmrem.fromSceneAsync(new RoomEnvironment(), 0.04);
      scene.environment = target.texture;
      scene.environmentIntensity = LOOK.environmentIntensity;
      pmrem.dispose();
    },

    setBloom(value) {
      glow.strength.value = value;
    },

    render() {
      if (renderer.xr.isPresenting) renderer.render(scene, camera);
      else pipeline.render();
    },
  };
}
