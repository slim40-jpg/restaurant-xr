/**
 * @file    src/world/table-colors.mjs
 * @brief   Applique le statut d'une table (libre / réservée / occupée) à son marqueur lumineux.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Seul module qui écrit `userData.status` depuis le réseau. Ne touche QUE le marqueur :
 *          les matériaux du mobilier sont partagés, les repeindre recolorait toute la salle.
 */

import { STATUS_COLORS, TABLE_STATUS } from '../config/constants.mjs';

/**
 * Met à jour le statut et la couleur du marqueur d'une table.
 * @param {import('three').Object3D} table Groupe de table (`userData.isTable`).
 * @param {string} status Nouveau statut (`available`, `reserved`, `occupied`, `unavailable`).
 * @returns {boolean} `true` si le statut a changé.
 */
export function setTableStatus(table, status) {
  const data = table.userData;
  if (!data?.isTable || !(status in STATUS_COLORS)) return false;
  const changed = data.status !== status;
  data.status = status;
  const color = STATUS_COLORS[status];
  // Le matériau du marqueur est propre à chaque table (créé dans furniture.mjs).
  data.marker?.material?.color?.setHex(color);
  data.marker?.material?.emissive?.setHex(color);
  return changed;
}

/**
 * Applique une carte d'états à toutes les tables.
 * @param {import('three').Group} tablesGroup Groupe des tables.
 * @param {Map<string, string>} statuses Statut par identifiant (`T04` → `occupied`).
 * @returns {string[]} Identifiants des tables dont le statut a changé.
 */
export function applyTableStatuses(tablesGroup, statuses) {
  const changed = [];
  for (const table of tablesGroup.children) {
    const next = statuses.get(table.userData?.id);
    if (next && setTableStatus(table, next)) changed.push(table.userData.id);
  }
  return changed;
}

/**
 * Traduit un évènement temps réel en statut de table.
 * @param {{ eventType: string, status?: string }} event Évènement du magasin de réservations.
 * @returns {string} Statut de table résultant.
 */
export function statusFromEvent({ eventType, status }) {
  if (eventType === 'DELETE' || status === 'cancelled') return TABLE_STATUS.AVAILABLE;
  if (status === 'occupied') return TABLE_STATUS.OCCUPIED;
  return TABLE_STATUS.RESERVED;
}
