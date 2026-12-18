/**
 * @file    src/net/local-store.mjs
 * @brief   Magasin de réservations local (mode invité / hors-ligne), synchronisé entre onglets.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Même contrat que le magasin Supabase : l'application fonctionne sans compte ni réseau,
 *          et deux onglets ouverts voient les réservations de l'autre en direct (BroadcastChannel).
 */

import { computeTableStates } from './table-states.mjs';
import { toBackendId, toCatalogueId } from './table-ids.mjs';

export const STORAGE_KEY = 'restaurant-xr:reservations:v1';
const CHANNEL_NAME = 'restaurant-xr:reservations';

/** Stockage mémoire de repli (navigation privée stricte, tests Node). */
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

/** Renvoie `localStorage` s'il est utilisable, sinon un stockage mémoire. */
function defaultStorage() {
  try {
    const probe = '__rxr_probe__';
    globalThis.localStorage.setItem(probe, '1');
    globalThis.localStorage.removeItem(probe);
    return globalThis.localStorage;
  } catch {
    return memoryStorage();
  }
}

/**
 * Crée le magasin local.
 * @param {{ storage?: Storage, channel?: { postMessage: Function, addEventListener?: Function,
 *   close?: Function } | null, now?: () => Date }} [options] Dépendances injectables (tests).
 * @returns {{ mode: 'local', fetchStates: () => Promise<Map<string,string>>,
 *   reserve: (tableId: string, guestName?: string) => Promise<{ success?: true, error?: string }>,
 *   cancel: (tableId: string) => Promise<{ success: true }>,
 *   subscribe: (cb: Function) => () => void, reset: () => void }} Magasin local.
 */
export function createLocalStore({ storage = defaultStorage(), channel, now = () => new Date() } = {}) {
  const listeners = new Set();
  const bus =
    channel !== undefined
      ? channel
      : typeof globalThis.BroadcastChannel === 'function'
        ? new globalThis.BroadcastChannel(CHANNEL_NAME)
        : null;

  const read = () => {
    try {
      const rows = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(rows) ? rows : [];
    } catch {
      return []; // Donnée corrompue : on repart d'une salle vierge plutôt que de planter.
    }
  };
  const write = (rows) => storage.setItem(STORAGE_KEY, JSON.stringify(rows));

  const emit = (event, broadcast) => {
    listeners.forEach((cb) => cb(event));
    if (broadcast && bus) bus.postMessage(event);
  };

  bus?.addEventListener?.('message', (message) => emit(message.data, false));

  return {
    mode: 'local',

    async fetchStates() {
      return computeTableStates(read());
    },

    async reserve(tableId, guestName = 'Invité') {
      const backendId = toBackendId(tableId);
      if (backendId === null) return { error: 'Table inconnue.' };
      const rows = read();
      if (
        rows.some((r) => r.table_id === backendId && (r.status === 'confirmed' || r.status === 'occupied'))
      ) {
        return { error: 'Cette table est déjà réservée.' };
      }
      rows.push({
        table_id: backendId,
        status: 'confirmed',
        guest_name: guestName,
        created_at: now().toISOString(),
      });
      write(rows);
      emit({ eventType: 'INSERT', tableId: toCatalogueId(backendId), status: 'confirmed' }, true);
      return { success: true };
    },

    async cancel(tableId) {
      const backendId = toBackendId(tableId);
      write(read().filter((r) => r.table_id !== backendId));
      emit({ eventType: 'DELETE', tableId, status: 'cancelled' }, true);
      return { success: true };
    },

    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    reset() {
      storage.removeItem(STORAGE_KEY);
    },
  };
}
