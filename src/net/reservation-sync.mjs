/**
 * @file    src/net/reservation-sync.mjs
 * @brief   Relie un magasin de réservations aux tables 3D pour le créneau choisi (état, temps réel,
 *          réservation, changement de créneau).
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-19
 * @role    Point unique où le réseau modifie le monde : marqueurs, puis notification des
 *          abonnés (clients assis, panneau de préférences, retour haptique…). Changer de créneau
 *          recompose la salle : réservations enregistrées, autres clients simulés, tables libres.
 */

import { TABLE_STATUS } from '../config/constants.mjs';
import { applyTableStatuses, setTableStatus, statusFromEvent } from '../world/table-colors.mjs';
import { statusesAt } from './slot-occupancy.mjs';
import { overlaps } from './slots.mjs';

/**
 * Crée la synchronisation.
 * @param {{ store: object, tablesGroup: import('three').Group, slot: { date: string, time: string },
 *   onStatusChange?: (tableId: string, status: string) => void }} options Magasin, tables, créneau
 *   initial et rappel.
 * @returns {{ start: () => Promise<void>, setSlot: (slot: object) => Promise<void>, slot: () => object,
 *   reserve: (table: object, party?: number) => Promise<{ success?: true, error?: string }>,
 *   cancel: (table: object) => Promise<{ success?: true, error?: string }>, stop: () => void }}
 *   Contrôleur de synchronisation.
 */
export function createReservationSync({
  store,
  tablesGroup,
  slot,
  onStatusChange = () => {},
  onAnyChange = () => {},
}) {
  let unsubscribe = null;
  let current = { ...slot };
  // Statut d'origine du plan : seule l'indisponibilité (table hors service) survit aux créneaux.
  const catalogue = tablesGroup.children.map((child) => ({
    id: child.userData.id,
    status: child.userData.status,
  }));
  const findTable = (id) => tablesGroup.children.find((child) => child.userData?.id === id);

  const apply = (id, status) => {
    const table = findTable(id);
    if (table && setTableStatus(table, status)) onStatusChange(id, status);
  };

  /** Recompose la salle pour le créneau courant. */
  async function refresh() {
    let booked = new Map();
    try {
      booked = await store.fetchStates(current);
    } catch (error) {
      console.warn('[net] États distants illisibles, salle simulée seule :', error.message);
    }
    const statuses = statusesAt(catalogue, current, booked);
    applyTableStatuses(tablesGroup, statuses).forEach((id) => onStatusChange(id, statuses.get(id)));
  }

  return {
    async start() {
      await refresh();
      unsubscribe = store.subscribe((event) => {
        if (!event.tableId) return;
        onAnyChange(event); // le planning d'une table change, même hors du créneau affiché
        // Un évènement d'un autre créneau ne concerne pas la salle affichée.
        if (event.date && !overlaps({ date: event.date, time: event.time }, current)) return;
        if (event.eventType === 'DELETE' || event.status === 'cancelled') void refresh();
        else apply(event.tableId, statusFromEvent(event));
      });
    },

    async setSlot(slot) {
      current = { ...slot };
      await refresh();
    },

    slot: () => ({ ...current }),

    /** Plan d'origine (identifiant et statut hors service), pour les clients simulés. */
    catalogue: () => catalogue.map((t) => ({ ...t })),

    /** Réservations actives d'une date (vide si le magasin ne sait pas les lister). */
    async fetchDay(date) {
      try {
        return (await store.fetchDay?.(date)) ?? [];
      } catch (error) {
        console.warn('[net] Planning illisible :', error.message);
        return [];
      }
    },

    async reserve(table, party = 2) {
      if (table.status !== TABLE_STATUS.AVAILABLE)
        return { error: 'Cette table n’est pas libre à cette heure-là.' };
      if (Number.isFinite(table.capacity) && table.capacity < party)
        return { error: `Cette table compte ${table.capacity} places : trop petite pour ${party}.` };
      const result = await store.reserve(table.id, { ...current, party });
      // Mise à jour optimiste : l'évènement temps réel confirmera (ou ne changera rien).
      if (result.success) apply(table.id, TABLE_STATUS.RESERVED);
      return result;
    },

    async cancel(table) {
      const result = await store.cancel(table.id, current);
      if (result.success) await refresh();
      return result;
    },

    stop() {
      unsubscribe?.();
      unsubscribe = null;
    },
  };
}
