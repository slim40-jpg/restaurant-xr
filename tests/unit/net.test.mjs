/**
 * @file    tests/unit/net.test.mjs
 * @brief   Couche réseau : identifiants de table, agrégation des réservations, magasin local multi-onglets.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Verrouille les trois bogues corrigés : `table_id` entier jamais rapproché de `T04`,
 *          `state` écrit au lieu de `status`, et double réservation d'une même table.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RESERVATIONS } from './helpers/mock-data.mjs';
import { STORAGE_KEY, createLocalStore } from '../../src/net/local-store.mjs';
import { toBackendId, toCatalogueId } from '../../src/net/table-ids.mjs';
import {
  computeTableStates,
  mergeWithCatalogue,
  reservationToTableStatus,
} from '../../src/net/table-states.mjs';

/** Stockage clé/valeur en mémoire, compatible avec l'API Storage utilisée. */
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

/** Bus partagé entre plusieurs « onglets » (BroadcastChannel sans l'émetteur). */
function fakeBus() {
  const ends = [];
  return () => {
    const listeners = [];
    const end = {
      postMessage: (data) =>
        ends.filter((e) => e !== end).forEach((e) => e.listeners.forEach((l) => l({ data }))),
      addEventListener: (_type, l) => listeners.push(l),
      listeners,
    };
    ends.push(end);
    return end;
  };
}

describe('table-ids', () => {
  it('convertit dans les deux sens', () => {
    assert.equal(toBackendId('T04'), 4);
    assert.equal(toCatalogueId(4), 'T04');
    assert.equal(toCatalogueId('12'), 'T12');
    assert.equal(toCatalogueId('T07'), 'T07');
  });
  it('rejette les formats invalides', () => {
    for (const bad of ['4', 'T4', 'T100', 'x', null, undefined]) assert.equal(toBackendId(bad), null);
    for (const bad of [0, 100, 2.5, 'abc', null]) assert.equal(toCatalogueId(bad), null);
  });
});

describe('table-states', () => {
  it('traduit les statuts de réservation', () => {
    assert.equal(reservationToTableStatus('confirmed'), 'reserved');
    assert.equal(reservationToTableStatus('occupied'), 'occupied');
    assert.equal(reservationToTableStatus('cancelled'), null);
  });
  it('agrège les lignes de la base en identifiants du plan', () => {
    const states = computeTableStates(RESERVATIONS);
    assert.equal(states.get('T03'), 'reserved');
    assert.ok([...states.keys()].every((id) => /^T\d{2}$/.test(id)));
  });
  it('« occupée » l’emporte sur « réservée » pour une même table', () => {
    const states = computeTableStates([
      { table_id: 5, status: 'confirmed' },
      { table_id: 5, status: 'occupied' },
      { table_id: 5, status: 'confirmed' },
    ]);
    assert.equal(states.get('T05'), 'occupied');
  });
  it('fusionne avec le catalogue : les tables non réservées redeviennent libres', () => {
    const merged = mergeWithCatalogue(
      [
        { id: 'T01', status: 'occupied' },
        { id: 'T02', status: 'available' },
      ],
      new Map([['T02', 'reserved']])
    );
    assert.equal(merged.get('T02'), 'reserved');
    assert.ok(merged.has('T01'));
  });
});

describe('local-store', () => {
  it('réserve, refuse le doublon, puis annule', async () => {
    const store = createLocalStore({ storage: memoryStorage(), channel: null });
    assert.deepEqual(await store.reserve('T07'), { success: true });
    assert.match((await store.reserve('T07')).error, /déjà réservée/);
    assert.equal((await store.fetchStates()).get('T07'), 'reserved');
    await store.cancel('T07');
    assert.equal((await store.fetchStates()).has('T07'), false);
  });
  it('refuse une table inconnue', async () => {
    const store = createLocalStore({ storage: memoryStorage(), channel: null });
    assert.match((await store.reserve('Z9')).error, /inconnue/);
  });
  it('survit à une donnée corrompue', async () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, '{oops');
    const store = createLocalStore({ storage, channel: null });
    assert.equal((await store.fetchStates()).size, 0);
  });
  it('propage une réservation aux autres onglets avec la clé `status`', async () => {
    const storage = memoryStorage();
    const bus = fakeBus();
    const tabA = createLocalStore({ storage, channel: bus() });
    const tabB = createLocalStore({ storage, channel: bus() });
    const seen = [];
    tabB.subscribe((event) => seen.push(event));
    await tabA.reserve('T13');
    assert.deepEqual(seen, [{ eventType: 'INSERT', tableId: 'T13', status: 'confirmed' }]);
    assert.equal((await tabB.fetchStates()).get('T13'), 'reserved');
  });
});
