/**
 * @file    src/net/reservation-sync.mjs
 * @brief   Relie un magasin de réservations aux tables 3D (état initial, temps réel, réservation).
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Point unique où le réseau modifie le monde : marqueurs, puis notification des
 *          abonnés (clients assis, panneau de préférences, retour haptique…).
 */

import { TABLE_STATUS } from '../config/constants.mjs';
import { applyTableStatuses, setTableStatus, statusFromEvent } from '../world/table-colors.mjs';
import { mergeWithCatalogue } from './table-states.mjs';

/**
 * Crée la synchronisation.
 * @param {{ store: object, tablesGroup: import('three').Group,
 *   onStatusChange?: (tableId: string, status: string) => void }} options Magasin, tables et rappel.
 * @returns {{ start: () => Promise<void>, reserve: (table: object) => Promise<{ success?: true, error?: string }>,
 *   stop: () => void }} Contrôleur de synchronisation.
 */
export function createReservationSync({ store, tablesGroup, onStatusChange = () => {} }) {
  let unsubscribe = null;
  const findTable = (id) => tablesGroup.children.find((child) => child.userData?.id === id);

  const apply = (id, status) => {
    const table = findTable(id);
    if (table && setTableStatus(table, status)) onStatusChange(id, status);
  };

  return {
    async start() {
      let remote = new Map();
      try {
        remote = await store.fetchStates();
      } catch (error) {
        console.warn('[net] États distants illisibles, plan d’origine conservé :', error.message);
      }
      const catalogue = tablesGroup.children.map((child) => child.userData);
      const merged = mergeWithCatalogue(catalogue, remote);
      applyTableStatuses(tablesGroup, merged).forEach((id) => onStatusChange(id, merged.get(id)));
      unsubscribe = store.subscribe((event) => {
        if (event.tableId) apply(event.tableId, statusFromEvent(event));
      });
    },

    async reserve(table) {
      if (table.status !== TABLE_STATUS.AVAILABLE) return { error: 'Cette table n’est pas libre.' };
      const result = await store.reserve(table.id);
      // Mise à jour optimiste : l'évènement temps réel confirmera (ou ne changera rien).
      if (result.success) apply(table.id, TABLE_STATUS.RESERVED);
      return result;
    },

    stop() {
      unsubscribe?.();
      unsubscribe = null;
    },
  };
}
