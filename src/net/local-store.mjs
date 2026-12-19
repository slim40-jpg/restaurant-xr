/**
 * @file    src/net/local-store.mjs
 * @brief   Magasin de réservations local (mode invité / hors-ligne), synchronisé entre onglets.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Même contrat que le magasin Supabase : l'application fonctionne sans compte ni réseau,
 *          et deux onglets ouverts voient les réservations de l'autre en direct (BroadcastChannel).
 */

import { rowsAt } from './slot-occupancy.mjs';
import { computeTableStates } from './table-states.mjs';
import { toBackendId, toCatalogueId } from './table-ids.mjs';

// v2 : chaque réservation porte son créneau (date, heure, couverts). Les lignes v1, sans heure,
// bloqueraient la table à tous les créneaux : elles ne sont pas reprises.
export const STORAGE_KEY = 'restaurant-xr:reservations:v2';
const CHANNEL_NAME = 'restaurant-xr:reservations';

/** Identifiant de l'onglet : chaque onglet joue un client distinct en mode invité. */
function tabOwner() {
  try {
    const key = 'restaurant-xr:owner';
    const id = globalThis.sessionStorage.getItem(key) ?? `tab-${Math.random().toString(36).slice(2, 10)}`;
    globalThis.sessionStorage.setItem(key, id);
    return id;
  } catch {
    return 'tab-local';
  }
}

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
 * @returns {{ mode: 'local', fetchStates: (slot?: { date: string, time: string }) => Promise<Map<string,string>>,
 *   reserve: (tableId: string, booking?: { date?: string, time?: string, party?: number,
 *     guestName?: string }) => Promise<{ success?: true, error?: string }>,
 *   cancel: (tableId: string, slot?: { date: string, time: string }) => Promise<{ success: true }>,
 *   subscribe: (cb: Function) => () => void, reset: () => void }} Magasin local.
 */
export function createLocalStore({
  storage = defaultStorage(),
  channel,
  now = () => new Date(),
  owner = tabOwner(),
} = {}) {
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

    async fetchStates(slot) {
      return computeTableStates(rowsAt(read(), slot));
    },

    async reserve(tableId, booking = {}) {
      const backendId = toBackendId(tableId);
      if (backendId === null) return { error: 'Table inconnue.' };
      const { date, time, party, guestName = 'Invité' } = booking;
      const slot = date ? { date, time } : undefined;
      const active = (r) => r.status === 'confirmed' || r.status === 'occupied';
      const rows = read();
      if (rowsAt(rows, slot).some((r) => r.table_id === backendId && active(r))) {
        return { error: 'Cette table est déjà réservée à ce moment-là.' };
      }
      const row = {
        table_id: backendId,
        status: 'confirmed',
        guest_name: guestName,
        owner,
        created_at: now().toISOString(),
      };
      if (slot) Object.assign(row, { date, time, party });
      rows.push(row);
      write(rows);
      emit({ eventType: 'INSERT', tableId: toCatalogueId(backendId), status: 'confirmed', ...slot }, true);
      return { success: true };
    },

    /** Réservations actives d'une date ; `mine` = faites depuis cet onglet (les autres onglets jouent les autres clients). */
    async fetchDay(date) {
      return read()
        .filter((r) => r.date === date && (r.status === 'confirmed' || r.status === 'occupied'))
        .map((r) => ({
          tableId: toCatalogueId(r.table_id),
          time: r.time,
          party: r.party,
          mine: r.owner === owner,
        }));
    },

    async cancel(tableId, slot) {
      const backendId = toBackendId(tableId);
      // On n'annule que ses propres réservations (celles d'un autre onglet restent).
      const hit = (r) =>
        r.table_id === backendId && rowsAt([r], slot).length > 0 && (!r.owner || r.owner === owner);
      write(read().filter((r) => !hit(r)));
      emit({ eventType: 'DELETE', tableId, status: 'cancelled', ...slot }, true);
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
