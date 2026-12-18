/**
 * @file    src/xr/ar/light-estimation.mjs
 * @brief   Éclaire la maquette avec la lumière réelle de la pièce (WebXR light-estimation).
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Chaque image : harmoniques sphériques → LightProbe, direction et intensité de la source
 *          principale → lumière directionnelle. Les lumières d'origine sont restaurées en sortie.
 */

import * as THREE from 'three/webgpu';

/**
 * Luminance perceptuelle d'une intensité RGB WebXR.
 * @param {{ x: number, y: number, z: number }} rgb Intensité de la source principale.
 * @returns {number} Luminance (Rec. 709).
 */
export function luminance(rgb) {
  return 0.2126 * rgb.x + 0.7152 * rgb.y + 0.0722 * rgb.z;
}

/**
 * Crée l'estimation de lumière.
 * @param {{ scene: THREE.Scene, lights: { ambient: THREE.Light, hemisphere: THREE.Light,
 *   daylight: THREE.DirectionalLight } }} options Scène et lumières pilotées.
 * @returns {{ start: (session: XRSession) => Promise<boolean>, update: (frame: XRFrame) => boolean,
 *   stop: () => void }} Estimation ; `update` renvoie `true` si une estimation a été appliquée.
 */
export function createLightEstimation({ scene, lights }) {
  const probe = new THREE.LightProbe();
  probe.intensity = 0;
  scene.add(probe);
  let xrProbe = null;
  let saved = null;

  return {
    async start(session) {
      if (typeof session.requestLightProbe !== 'function') return false;
      try {
        xrProbe = await session.requestLightProbe();
        saved = {
          ambient: lights.ambient.intensity,
          hemisphere: lights.hemisphere.intensity,
          daylight: lights.daylight.intensity,
          color: lights.daylight.color.clone(),
          position: lights.daylight.position.clone(),
        };
        return true;
      } catch (error) {
        console.warn('[AR] Estimation de lumière refusée :', error.message);
        return false;
      }
    },

    update(frame) {
      if (!xrProbe || !frame) return false;
      const estimate = frame.getLightEstimate(xrProbe);
      if (!estimate) return false;
      probe.sh.fromArray(estimate.sphericalHarmonicsCoefficients);
      probe.intensity = 1;
      const main = estimate.primaryLightIntensity;
      const level = luminance(main);
      const d = estimate.primaryLightDirection;
      lights.daylight.position.set(d.x, d.y, d.z).multiplyScalar(10);
      lights.daylight.color.setRGB(main.x, main.y, main.z).multiplyScalar(1 / Math.max(level, 1e-3));
      lights.daylight.intensity = Math.min(3, level);
      // L'ambiance « bistrot » est remplacée par la pièce réelle : on éteint le fond artificiel.
      lights.ambient.intensity = 0.05;
      lights.hemisphere.intensity = 0.1;
      return true;
    },

    stop() {
      xrProbe = null;
      probe.intensity = 0;
      if (!saved) return;
      lights.ambient.intensity = saved.ambient;
      lights.hemisphere.intensity = saved.hemisphere;
      lights.daylight.intensity = saved.daylight;
      lights.daylight.color.copy(saved.color);
      lights.daylight.position.copy(saved.position);
      saved = null;
    },
  };
}
