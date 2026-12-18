/**
 * @file    src/net/table-states.mjs
 * @brief   Calcul pur de l'état des tables à partir des lignes de réservation.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Source unique de la règle « occupée > réservée > libre », testable sans réseau.
 */

import { TABLE_STATUS } from '../config/constants.mjs';
import { toCatalogueId } from './table-ids.mjs';

/** Priorité d'affichage : une table occupée reste occupée même si une réservation existe. */
const PRIORITY = Object.freeze({ occupied: 2, reserved: 1 });

/**
 * Traduit un statut de réservation en statut de table.
 * @param {string|undefined} reservationStatus `confirmed`, `occupied`, `cancelled`…
 * @returns {'reserved'|'occupied'|null} Statut de table, `null` s'il ne bloque pas la table.
 */
export function reservationToTableStatus(reservationStatus) {
  if (reservationStatus === 'occupied') return TABLE_STATUS.OCCUPIED;
  if (reservationStatus === 'confirmed') return TABLE_STATUS.RESERVED;
  return null;
}

/**
 * Agrège des lignes de réservation en états de table.
 * @param {Array<{ table_id: number|string, status: string }>} rows Lignes de la table `reservations`.
 * @returns {Map<string, 'reserved'|'occupied'>} États par identifiant du plan (`T04`).
 */
export function computeTableStates(rows) {
  const states = new Map();
  for (const row of rows ?? []) {
    const id = toCatalogueId(row.table_id);
    const status = reservationToTableStatus(row.status);
    if (!id || !status) continue;
    const previous = states.get(id);
    if (!previous || PRIORITY[status] > PRIORITY[previous]) states.set(id, status);
  }
  return states;
}

/**
 * Fusionne les états distants avec l'état initial du plan : une table absente des
 * réservations retrouve son statut d'origine (salle déjà animée au chargement).
 * @param {Array<{ id: string, status: string }>} catalogue Tables du plan.
 * @param {Map<string, string>} remote États calculés par `computeTableStates`.
 * @returns {Map<string, string>} Statut final de chaque table.
 */
export function mergeWithCatalogue(catalogue, remote) {
  const merged = new Map();
  for (const table of catalogue) merged.set(table.id, remote.get(table.id) ?? table.status);
  return merged;
}
