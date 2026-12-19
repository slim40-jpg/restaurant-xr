/**
 * @file    tests/unit/booking.test.mjs
 * @brief   Parcours de réservation par créneau : règles des services, salle simulée, magasin et
 *          synchronisation par créneau, lumière de l'heure, fichier d'agenda.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Sans navigateur : vérifie qu'une même table se réserve à deux services différents mais
 *          pas deux fois au même moment, et que la salle d'un samedi soir est plus pleine qu'un mardi midi.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { createLocalStore } from '../../src/net/local-store.mjs';
import { createReservationSync } from '../../src/net/reservation-sync.mjs';
import { MIN_FREE, statusesAt, takenTables } from '../../src/net/slot-occupancy.mjs';
import {
  defaultSlot,
  demandAt,
  formatSlot,
  overlaps,
  serviceOf,
  upcomingDates,
} from '../../src/net/slots.mjs';
import { dayAmount } from '../../src/render/daylight.mjs';
import { buildIcs } from '../../src/ui/booking-confirmation.mjs';
import { TABLE_CATALOGUE as TABLES } from '../../src/world/layout.mjs';

const memory = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
};
const CATALOGUE = TABLES.map((t) => ({ id: t.id, status: t.status }));
const SAT_NIGHT = { date: '2026-12-26', time: '21:00' };
const TUE_LUNCH = { date: '2026-12-22', time: '12:00' };

describe('créneaux', () => {
  it('une tablée tient 2 h : chevauchement le même jour seulement', () => {
    assert.ok(overlaps({ date: '2026-12-26', time: '20:00' }, { date: '2026-12-26', time: '21:30' }));
    assert.ok(!overlaps({ date: '2026-12-26', time: '19:30' }, { date: '2026-12-26', time: '21:30' }));
    assert.ok(!overlaps({ date: '2026-12-26', time: '20:00' }, { date: '2026-12-27', time: '20:00' }));
    assert.ok(!overlaps({ date: '2026-12-26', time: '12:30' }, { date: '2026-12-26', time: '20:30' }));
  });

  it('créneau par défaut : ce midi, ce soir, sinon demain soir', () => {
    assert.deepEqual(defaultSlot(new Date(2026, 11, 19, 10, 0)), { date: '2026-12-19', time: '12:00' });
    assert.deepEqual(defaultSlot(new Date(2026, 11, 19, 16, 0)), { date: '2026-12-19', time: '20:30' });
    assert.deepEqual(defaultSlot(new Date(2026, 11, 19, 23, 0)), { date: '2026-12-20', time: '20:30' });
    assert.equal(upcomingDates(new Date(2026, 11, 30, 9), 3).at(-1), '2027-01-01');
  });

  it('services et libellés', () => {
    assert.equal(serviceOf('13:30').id, 'lunch');
    assert.equal(serviceOf('22:30').id, 'dinner');
    assert.equal(serviceOf('17:00'), null);
    assert.equal(
      formatSlot({ date: '2026-12-19', time: '20:30' }, new Date(2026, 11, 19, 9)),
      'ce soir à 20h30'
    );
  });

  it('un samedi soir est plus plein qu’un mardi midi', () => {
    assert.ok(demandAt(SAT_NIGHT) > 0.75, `samedi ${demandAt(SAT_NIGHT)}`);
    assert.ok(demandAt(TUE_LUNCH) < 0.35, `mardi ${demandAt(TUE_LUNCH)}`);
  });
});

describe('salle simulée', () => {
  it('déterministe, au moins trois tables libres, la table hors service le reste', () => {
    const a = takenTables(CATALOGUE, SAT_NIGHT);
    assert.deepEqual([...a].sort(), [...takenTables(CATALOGUE, SAT_NIGHT)].sort());
    const statuses = statusesAt(CATALOGUE, SAT_NIGHT, new Map());
    const free = [...statuses.values()].filter((s) => s === 'available').length;
    assert.ok(free >= MIN_FREE);
    assert.equal(statuses.get('T08'), 'unavailable');
    assert.ok(takenTables(CATALOGUE, TUE_LUNCH).size < a.size);
  });

  it('les mêmes convives restent d’une demi-heure à l’autre', () => {
    const at = (time) => takenTables(CATALOGUE, { date: '2026-12-26', time });
    const [early, later] = [at('19:30'), at('20:00')];
    const kept = [...early].filter((id) => later.has(id)).length;
    assert.ok(kept >= Math.min(early.size, later.size) - 1, `${kept} tables gardées`);
  });

  it('une réservation enregistrée l’emporte sur la simulation', () => {
    const statuses = statusesAt(CATALOGUE, SAT_NIGHT, new Map([['T13', 'reserved']]));
    assert.equal(statuses.get('T13'), 'reserved');
  });
});

describe('magasin et synchronisation par créneau', () => {
  it('la même table se réserve au déjeuner et au dîner, pas deux fois à 20 h', async () => {
    const store = createLocalStore({ storage: memory(), channel: null });
    const lunch = { date: '2026-12-26', time: '12:30', party: 2 };
    const dinner = { date: '2026-12-26', time: '20:00', party: 2 };
    assert.deepEqual(await store.reserve('T07', lunch), { success: true });
    assert.deepEqual(await store.reserve('T07', dinner), { success: true });
    assert.match((await store.reserve('T07', { ...dinner, time: '21:00' })).error, /à ce moment-là/);
    assert.equal((await store.fetchStates({ date: '2026-12-26', time: '13:00' })).get('T07'), 'reserved');
    assert.equal((await store.fetchStates({ date: '2026-12-27', time: '13:00' })).has('T07'), false);
    await store.cancel('T07', dinner);
    assert.deepEqual(await store.reserve('T07', { ...dinner, time: '21:00' }), { success: true });
  });

  it('changer de créneau recompose la salle ; un évènement d’un autre créneau est ignoré', async () => {
    const tablesGroup = new THREE.Group();
    for (const t of TABLES)
      tablesGroup.add(Object.assign(new THREE.Group(), { userData: { ...t, isTable: true } }));
    let emit = () => {};
    const store = {
      fetchStates: async () => new Map(),
      subscribe: (cb) => ((emit = cb), () => {}),
      reserve: async () => ({ success: true }),
    };
    const sync = createReservationSync({ store, tablesGroup, slot: TUE_LUNCH });
    await sync.start();
    const count = () => tablesGroup.children.filter((c) => c.userData.status === 'occupied').length;
    const quiet = count();
    await sync.setSlot(SAT_NIGHT);
    assert.ok(count() > quiet, `${quiet} → ${count()} tables occupées`);
    const free = tablesGroup.children.find((c) => c.userData.status === 'available').userData;
    emit({ eventType: 'INSERT', tableId: free.id, status: 'confirmed', date: '2026-12-27', time: '21:00' });
    assert.equal(free.status, 'available');
    emit({ eventType: 'INSERT', tableId: free.id, status: 'confirmed', ...SAT_NIGHT });
    assert.equal(free.status, 'reserved');
    const small = tablesGroup.children.find(
      (c) => c.userData.status === 'available' && c.userData.capacity === 2
    );
    assert.match((await sync.reserve(small.userData, 4)).error, /trop petite/);
  });
});

describe('lumière et agenda', () => {
  it('plein jour à midi, nuit à 21 h, crépuscule entre les deux', () => {
    assert.equal(dayAmount(13), 1);
    assert.equal(dayAmount(21), 0);
    assert.ok(dayAmount(18) > 0 && dayAmount(18) < 1);
  });

  it('le fichier .ics porte le créneau, deux heures de table et la table', () => {
    const ics = buildIcs({
      tableId: 'T07',
      slot: SAT_NIGHT,
      party: 2,
      stamp: new Date(Date.UTC(2026, 11, 19)),
    });
    assert.match(ics, /DTSTART:20261226T210000\r\n/);
    assert.match(ics, /DTEND:20261226T230000\r\n/);
    assert.match(ics, /SUMMARY:Dîner .*table T07/);
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('END:VEVENT'));
  });
});
