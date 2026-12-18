/**
 * @file    src/xr/session-config.mjs
 * @brief   Descripteurs `XRSessionInit` des sessions immersive-vr et immersive-ar.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Source unique des fonctionnalités WebXR demandées (testée en Node). Chaque
 *          fonctionnalité optionnelle listée ici est consommée dans la boucle de rendu.
 */

/** Session VR : sol, mains, retour haptique (via gamepad), corps, vues secondaires, couches. */
export const VR_SESSION_INIT = Object.freeze({
  requiredFeatures: Object.freeze([]),
  optionalFeatures: Object.freeze([
    'local-floor',
    'bounded-floor',
    'hand-tracking',
    'body-tracking',
    'secondary-views',
    'layers',
    'webgpu',
  ]),
});

/**
 * Session AR : hit-test obligatoire ; ancres, plans, profondeur, lumière, DOM overlay en option.
 * `webgpu` est requis en AR : sans liaison XRGPUBinding, le renderer WebGPU ne peut pas présenter.
 * @param {HTMLElement|null} overlayRoot Racine du DOM overlay (interface 2D superposée à la caméra).
 * @returns {XRSessionInit} Descripteur à passer à `ARButton.createButton` / `requestSession`.
 */
export function buildArSessionInit(overlayRoot) {
  const init = {
    requiredFeatures: ['hit-test', 'webgpu'],
    optionalFeatures: [
      'local-floor',
      'anchors',
      'plane-detection',
      'depth-sensing',
      'light-estimation',
      'dom-overlay',
      'hand-tracking',
    ],
    depthSensing: {
      usagePreference: ['cpu-optimized', 'gpu-optimized'],
      dataFormatPreference: ['luminance-alpha', 'float32'],
    },
  };
  if (overlayRoot) init.domOverlay = { root: overlayRoot };
  return init;
}

/**
 * Liste lisible des fonctionnalités réellement accordées par le navigateur.
 * @param {XRSession|{ enabledFeatures?: string[] }} session Session active.
 * @returns {string[]} Fonctionnalités accordées (vide si l'API ne les expose pas).
 */
export function grantedFeatures(session) {
  return Array.isArray(session?.enabledFeatures) ? [...session.enabledFeatures] : [];
}
