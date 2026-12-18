/**
 * @file    src/net/table-ids.mjs
 * @brief   Correspondance entre identifiants du plan (`T04`) et clés de la base (`4`).
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Corrige le décalage historique : la base stocke `table_id` entier, le monde `T01..T20`.
 */

/**
 * Convertit un identifiant du plan en clé de base.
 * @param {string} catalogueId Identifiant `T01`..`T99`.
 * @returns {number|null} Entier, ou `null` si le format est invalide.
 */
export function toBackendId(catalogueId) {
  const match = /^T(\d{2})$/.exec(String(catalogueId));
  return match ? Number(match[1]) : null;
}

/**
 * Convertit une clé de base en identifiant du plan. Accepte aussi une chaîne déjà au format `T04`.
 * @param {number|string} backendId Clé de base (`4`, `"4"` ou `"T04"`).
 * @returns {string|null} Identifiant `T04`, ou `null` si la valeur est invalide.
 */
export function toCatalogueId(backendId) {
  if (typeof backendId === 'string' && /^T\d{2}$/.test(backendId)) return backendId;
  const n = Number(backendId);
  if (!Number.isInteger(n) || n < 1 || n > 99) return null;
  return `T${String(n).padStart(2, '0')}`;
}
