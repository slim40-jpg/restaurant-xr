/**
 * @file    src/xr/ar/depth.mjs
 * @brief   Lecture de la profondeur réelle (WebXR depth-sensing, CPU) au centre de la vue.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Donne la distance de la surface visée (« surface à 1,24 m ») et la taille de maquette
 *          conseillée : à moins de 60 cm on réduit l'échelle pour qu'elle tienne dans le champ.
 */

/**
 * Échelle de maquette conseillée selon la distance de la surface visée.
 * @param {number|null} meters Distance mesurée.
 * @returns {number} Facteur d'échelle de la maquette (le restaurant fait 22 m de large).
 */
export function scaleForDistance(meters) {
  if (meters === null || !Number.isFinite(meters)) return 0.05;
  return Math.min(0.08, Math.max(0.025, meters * 0.045));
}

/**
 * Crée le lecteur de profondeur.
 * @returns {{ update: (frame: XRFrame, space: XRReferenceSpace) => number|null, last: () => number|null }}
 *   `update` renvoie la distance au centre en mètres, `null` si la profondeur CPU est indisponible.
 */
export function createDepthProbe() {
  let last = null;
  let warned = false;
  return {
    last: () => last,
    update(frame, space) {
      const session = frame?.session;
      if (
        !session ||
        session.depthUsage !== 'cpu-optimized' ||
        typeof frame.getDepthInformation !== 'function'
      ) {
        return null;
      }
      const view = frame.getViewerPose(space)?.views?.[0];
      if (!view) return last;
      try {
        const depth = frame.getDepthInformation(view);
        if (depth) last = depth.getDepthInMeters(0.5, 0.5);
      } catch (error) {
        if (!warned) console.warn('[AR] Profondeur illisible :', error.message);
        warned = true;
      }
      return last;
    },
  };
}
