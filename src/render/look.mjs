/**
 * @file    src/render/look.mjs
 * @brief   Rendu « luxe moderne » : tonemapping filmique, occlusion ambiante, reflets et halo des lumières.
 * @author  Wassim Hajji — Rendu
 * @date    2026-12-18
 * @role    Le même décor change de catégorie selon la façon dont la lumière est traitée : ACES pour
 *          des hautes lumières douces, un environnement PMREM pour que laiton, marbre et verre
 *          reflètent, une occlusion ambiante (GTAO) qui pose chaises et convives sur le sol, un
 *          bloom léger pour que lampes et bougies rayonnent, un vignettage discret qui tient le
 *          regard au centre. Écran seulement : en XR on rend directement (coût et compatibilité).
 *          Qualité adaptative : sur un GPU logiciel ou sous 28 images/s, l'occlusion est coupée.
 */

import * as THREE from 'three/webgpu';
import { float, int, length, mix, pass, screenUV, smoothstep, uniform, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { boxBlur } from 'three/addons/tsl/display/boxBlur.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { createFpsWatch, pruneShadowCasters, throttleShadow } from './budget.mjs';

/** Réglages du rendu, regroupés pour être ajustés au même endroit. */
export const LOOK = Object.freeze({
  exposure: 1.05,
  environmentIntensity: 0.32,
  bloom: Object.freeze({ strength: 0.55, radius: 0.45, threshold: 0.82 }),
  // Demi-résolution : l'occlusion est un signal doux, la pleine définition ne se voit pas.
  // `scale` est l'exposant de GTAO : à 1 l'ombre de contact reste à peine perceptible.
  // `floor` : plancher de l'occlusion, pour qu'un mur proche ne se couvre jamais de taches noires.
  ao: Object.freeze({
    strength: 0.85,
    radius: 0.55,
    thickness: 0.6,
    scale: 2.4,
    floor: 0.35,
    samples: 16,
    resolution: 0.5,
  }),
  vignette: 0.3,
  /** Cadence minimale (images/s, médiane) mesurée après la mise en route pour garder l'occlusion. */
  minFps: 28,
});

/**
 * Choisit la qualité de départ : `?quality=low|high` l'impose, un adaptateur logiciel la réduit.
 * @param {object} renderer Renderer initialisé.
 * @returns {'high'|'low'|'auto'} Qualité imposée, ou `auto` pour laisser décider la mesure.
 */
export function initialQuality(renderer) {
  const forced = new URLSearchParams(globalThis.location?.search ?? '').get('quality');
  if (forced === 'low' || forced === 'high') return forced;
  const info = renderer.backend?.device?.adapterInfo;
  const software = /swiftshader|llvmpipe|software/i.test(`${info?.architecture} ${info?.vendor}`);
  return software ? 'low' : 'auto';
}

/**
 * Installe le rendu.
 * @param {{ renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera,
 *   shadowLight?: THREE.Light|null }} deps Dépendances ; `shadowLight` passe en carte d'ombre à 10 Hz.
 * @returns {{ init: () => Promise<void>, render: () => void, setBloom: (strength: number) => void,
 *   quality: () => { mode: string, fps: number, casters: object|null },
 *   setQuality: (mode: 'high'|'low') => void }} `init` après l'initialisation du renderer, `render`
 *   à la place de `renderer.render(scene, camera)`, l'intensité du halo et la qualité retenue.
 */
export function createLook({ renderer, scene, camera, shadowLight = null }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;

  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const color = scenePass.getTextureNode('output');
  const { strength, radius, threshold } = LOOK.bloom;
  const glow = bloom(color, strength, radius, threshold);

  const occlusion = ao(scenePass.getTextureNode('depth'), null, camera);
  occlusion.resolutionScale = LOOK.ao.resolution;
  occlusion.radius.value = LOOK.ao.radius;
  occlusion.thickness.value = LOOK.ao.thickness;
  occlusion.samples.value = LOOK.ao.samples;
  occlusion.scale.value = LOOK.ao.scale;
  // Flou 3×3 écarté : efface le grain du demi-échantillonnage sans coût notable.
  const softened = boxBlur(occlusion.getTextureNode(), { size: int(1), separation: int(1) }).r;
  const shade = mix(float(1), softened.max(LOOK.ao.floor), uniform(LOOK.ao.strength));

  const vignette = mix(
    float(1),
    float(1).sub(smoothstep(0.35, 0.95, length(screenUV.sub(0.5)))),
    LOOK.vignette
  );
  const outputs = {
    high: vec4(color.rgb.mul(shade).add(glow.rgb).mul(vignette), 1),
    low: vec4(color.rgb.add(glow.rgb).mul(vignette), 1),
  };

  const state = { mode: 'high', fps: 0, casters: null, decided: false };
  const watch = createFpsWatch(LOOK.minFps);
  let previous = 0;
  const tickShadow = shadowLight ? throttleShadow(shadowLight) : () => {};

  function setQuality(mode) {
    state.mode = mode;
    state.decided = true;
    pipeline.outputNode = outputs[mode];
    pipeline.needsUpdate = true;
  }
  pipeline.outputNode = outputs.high;

  return {
    async init() {
      // Pièce neutre floutée : des reflets crédibles sans image HDR à télécharger.
      const pmrem = new THREE.PMREMGenerator(renderer);
      const target = await pmrem.fromSceneAsync(new RoomEnvironment(), 0.04);
      scene.environment = target.texture;
      scene.environmentIntensity = LOOK.environmentIntensity;
      pmrem.dispose();
      state.casters = pruneShadowCasters(scene);
      const mode = initialQuality(renderer);
      if (mode !== 'auto') setQuality(mode);
    },

    setBloom(value) {
      glow.strength.value = value;
    },

    quality: () => ({ mode: state.mode, fps: state.fps, casters: state.casters }),
    setQuality,

    render() {
      const now = performance.now();
      tickShadow(previous > 0 ? (now - previous) / 1000 : 0);
      if (renderer.xr.isPresenting) {
        previous = now;
        return renderer.render(scene, camera);
      }
      const verdict = state.decided ? null : watch(now);
      if (verdict) {
        setQuality(verdict.mode);
        state.fps = verdict.fps;
      }
      previous = now;
      pipeline.render();
    },
  };
}
