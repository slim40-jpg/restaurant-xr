/**
 * @file    src/xr/session-config.mjs
 * @brief   Descripteurs `XRSessionInit` des sessions immersive-vr et immersive-ar.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Source unique des fonctionnalités WebXR demandées (testée en Node). Chaque
 *          fonctionnalité optionnelle listée ici est consommée dans la boucle de rendu. `webgpu`
 *          n'y figure pas : il est ajouté selon le backend (core/backend-route.mjs).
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
  ]),
});

/**
 * Session AR : hit-test obligatoire ; ancres, plans, profondeur, lumière, DOM overlay en option.
 * `webgpu` s'y ajoute en requis seulement quand le rendu passe par WebGPU (XRGPUBinding).
 * @param {HTMLElement|null} overlayRoot Racine du DOM overlay (interface 2D superposée à la caméra).
 * @returns {XRSessionInit} Descripteur à passer à `ARButton.createButton` / `requestSession`.
 */
export function buildArSessionInit(overlayRoot) {
  const init = {
    requiredFeatures: ['hit-test'],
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

/** Mode demandé pour chaque session : `XRSession.mode` n'existe pas dans la spécification WebXR. */
const SESSION_MODES = new WeakMap();

/**
 * Retient le mode de chaque session demandée ou proposée (`requestSession`, `offerSession`).
 * Les boutons VR/AR appellent `navigator.xr.requestSession` au clic : l'enveloppe les couvre.
 * @param {XRSystem|null|undefined} xr `navigator.xr`.
 * @returns {boolean} `true` si l'enveloppe est en place.
 */
export function trackSessionModes(xr) {
  if (!xr || typeof xr.requestSession !== 'function') return false;
  if (SESSION_MODES.has(xr)) return true;
  for (const name of ['requestSession', 'offerSession']) {
    if (typeof xr[name] !== 'function') continue;
    const original = xr[name].bind(xr);
    xr[name] = async (mode, init) => {
      const session = await original(mode, init);
      SESSION_MODES.set(session, mode);
      return session;
    };
  }
  SESSION_MODES.set(xr, 'tracked');
  return true;
}

/**
 * Mode d'une session : celui retenu à la demande ; sinon `session.mode` (ajouté par certains
 * polyfills) ; sinon déduit du mélange avec le monde réel (opaque = VR, sinon AR).
 * @param {XRSession|null|undefined} session Session active.
 * @returns {'immersive-vr'|'immersive-ar'|'inline'|null} Mode, `null` sans session.
 */
export function sessionModeOf(session) {
  if (!session) return null;
  const known = SESSION_MODES.get(session) ?? session.mode;
  if (known) return known;
  const blend = session.environmentBlendMode;
  return blend && blend !== 'opaque' ? 'immersive-ar' : 'immersive-vr';
}
