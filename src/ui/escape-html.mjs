/**
 * @file    src/ui/escape-html.mjs
 * @brief   Échappement HTML des données utilisateur avant injection dans le DOM.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Unique point de passage pour toute chaîne non fiable insérée via `innerHTML`.
 */

const ENTITIES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' });

/**
 * Échappe les cinq caractères significatifs du HTML.
 * @param {unknown} value Valeur quelconque (convertie en chaîne ; `null`/`undefined` → '').
 * @returns {string} Chaîne sûre pour un contenu texte ou un attribut entre guillemets.
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char]);
}
