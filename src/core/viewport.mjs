/**
 * @file    src/core/viewport.mjs
 * @brief   Garde le canvas et la caméra à la taille de leur conteneur.
 * @author  Wassim Hajji (assisté par Claude) — Socle
 * @date    2026-12-18
 * @role    Fenêtre redimensionnée ou conteneur modifié (ResizeObserver) → renderer et projection à jour.
 */

/**
 * Branche le redimensionnement.
 * @param {{ xrRenderer: { resize: () => { width: number, height: number } },
 *   camera: import('three').PerspectiveCamera, container: HTMLElement }} deps Dépendances.
 * @returns {() => void} Fonction appliquant la taille courante (déjà appelée une fois).
 */
export function bindViewport({ xrRenderer, camera, container }) {
  const apply = () => {
    const { width, height } = xrRenderer.resize();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', apply);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(apply).observe(container);
  apply();
  return apply;
}
