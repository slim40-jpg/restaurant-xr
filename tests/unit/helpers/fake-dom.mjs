/**
 * @file    tests/unit/helpers/fake-dom.mjs
 * @brief   DOM minimal pour exécuter sous Node les modules qui dessinent dans un <canvas>.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Le chevalet « RESERVADO » et les bulles de dialogue créent une CanvasTexture : sous Node
 *          on fournit un canvas dont le contexte 2D accepte tout appel sans rien dessiner.
 */

/** Contexte 2D factice : toute méthode est un no-op, `measureText` renvoie une largeur plausible,
 * les dégradés acceptent leurs arrêts de couleur. */
function fakeContext() {
  return new Proxy(
    {},
    {
      get(target, key) {
        if (key in target) return target[key];
        if (key === 'measureText') return (text) => ({ width: String(text).length * 8 });
        if (String(key).endsWith('Gradient')) return () => ({ addColorStop() {} });
        return () => {};
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    }
  );
}

/**
 * Installe `globalThis.document` s'il est absent.
 * @returns {void}
 */
export function installFakeDom() {
  if (globalThis.document) return;
  globalThis.document = {
    createElement: (tag) => ({
      tagName: String(tag).toUpperCase(),
      width: 0,
      height: 0,
      style: {},
      getContext: fakeContext,
    }),
  };
}
