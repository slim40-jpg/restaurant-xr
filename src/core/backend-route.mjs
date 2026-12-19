/**
 * @file    src/core/backend-route.mjs
 * @brief   Choix du backend avant `init()` : WebGPU partout, WebGL2 seulement sur un casque sans XRGPUBinding.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-19
 * @role    Décide une fois, au démarrage, quel backend du même `WebGPURenderer` sert la page, et
 *          traduit le backend obtenu en verdict. Aucune dépendance au DOM : testé en Node.
 */

/** Sessions immersives sondées (dans cet ordre) pour savoir si l'appareil est un casque ou un téléphone XR. */
export const IMMERSIVE_MODES = Object.freeze(['immersive-vr', 'immersive-ar']);

/**
 * Sessions immersives que l'appareil déclare prendre en charge.
 * @param {XRSystem|undefined|null} xr `navigator.xr`.
 * @returns {Promise<string[]>} Modes acceptés (vide hors appareil XR ou en cas d'erreur).
 */
export async function supportedImmersiveModes(xr) {
  if (!xr || typeof xr.isSessionSupported !== 'function') return [];
  const answers = await Promise.all(
    IMMERSIVE_MODES.map((mode) => xr.isSessionSupported(mode).catch(() => false))
  );
  return IMMERSIVE_MODES.filter((_, index) => answers[index] === true);
}

/**
 * Choisit le backend du renderer.
 *
 * WebXR sur WebGPU exige la liaison `XRGPUBinding` et la fonctionnalité de session `webgpu`,
 * encore expérimentales : un casque qui ne les expose pas ne peut rien présenter avec le
 * backend WebGPU (Three.js lève une erreur à `setSession`). Sur un tel appareil seulement,
 * le même renderer démarre sur son backend WebGL2 : mêmes matériaux TSL, même canvas, et le
 * badge l'affiche. Hors appareil immersif, WebGPU reste obligatoire.
 *
 * @param {{ xr?: XRSystem|null, gpuBinding?: boolean }} env `navigator.xr` et présence de `XRGPUBinding`.
 * @returns {Promise<{ kind: 'webgpu'|'webgl2-xr', modes: string[] }>} Backend retenu et sessions possibles.
 */
export async function chooseBackend({ xr = null, gpuBinding = false } = {}) {
  const modes = await supportedImmersiveModes(xr);
  return { kind: modes.length > 0 && !gpuBinding ? 'webgl2-xr' : 'webgpu', modes };
}

/**
 * Traduit le backend obtenu en cause d'échec.
 *
 * Three.js bascule seul sur WebGL2 quand aucun adaptateur GPU n'est accordé : hors route
 * `webgl2-xr`, ce repli silencieux reste refusé.
 *
 * @param {object|null|undefined} backend Backend exposé par le renderer après `init()`.
 * @param {'webgpu'|'webgl2-xr'} [kind] Route choisie par {@link chooseBackend}.
 * @returns {'no-adapter'|'unsupported-backend'|null} Cause d'échec, `null` si le backend est celui attendu.
 */
export function describeBackendFailure(backend, kind = 'webgpu') {
  if (!backend) return 'unsupported-backend';
  if (kind === 'webgl2-xr') return backend.isWebGLBackend === true ? null : 'unsupported-backend';
  // Backend WebGL2 obtenu sans l'avoir choisi = repli interne de Three.js, donc aucun adaptateur WebGPU.
  if (backend.isWebGLBackend === true) return 'no-adapter';
  return backend.isWebGPUBackend === true ? null : 'unsupported-backend';
}

/**
 * Accorde les descripteurs de session au backend : `webgpu` est requis quand le rendu XR passe
 * par WebGPU (XRGPUBinding), et retiré sinon pour ne pas faire échouer `requestSession`.
 * Les tableaux sont modifiés sur place : les boutons VR/AR gardent une référence vers eux.
 * @param {{ requiredFeatures: string[], optionalFeatures?: string[] }} init Descripteur partagé avec le bouton.
 * @param {boolean} webgpu `true` si le renderer tourne sur WebGPU.
 * @returns {typeof init} Le même descripteur.
 */
export function matchSessionToBackend(init, webgpu) {
  for (const list of [init.requiredFeatures, init.optionalFeatures ?? []]) {
    const at = list.indexOf('webgpu');
    if (at >= 0) list.splice(at, 1);
  }
  if (webgpu) init.requiredFeatures.push('webgpu');
  return init;
}
