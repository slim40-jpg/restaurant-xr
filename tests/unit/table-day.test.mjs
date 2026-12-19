/**
 * @file    tests/unit/table-day.test.mjs
 * @brief   Planning d'une table sur la journée, réservations successives, inscription.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-19
 * @role    Sans navigateur : une réservation tient la table 2 h, le client suivant la prend dès la fin ;
 *          chaque onglet invité est un client distinct ; le formulaire d'inscription refuse l'invalide.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createLocalStore } from '../../src/net/local-store.mjs';
import { translateAuthError } from '../../src/net/session.mjs';
import { takenTables } from '../../src/net/slot-occupancy.mjs';
import { bookingRanges, nextFreeTime, planTableDay } from '../../src/net/table-day.mjs';
import { validateSignUp } from '../../src/ui/auth-panel.mjs';
import { TABLE_CATALOGUE as TABLES } from '../../src/world/layout.mjs';

const DATE = '2026-12-29'; // un mardi : salle calme
const EARLY = new Date(2026, 11, 1, 9); // bien avant : aucune heure passée

/** Table libre (sans clients sur place) à toutes les heures du soir de DATE, pour isoler les réservations. */
function quietTable() {
  const evening = ['19:30', '20:00', '20:30', '21:00', '21:30', '22:00', '22:30'];
  return TABLES.find(
    (t) =>
      t.status !== 'unavailable' &&
      evening.every((time) => !takenTables(TABLES, { date: DATE, time }).has(t.id))
  );
}

const stateAt = (day, time) => day.flatMap((s) => s.times).find((t) => t.time === time).state;

describe('planning d’une table', () => {
  it('une réservation à 19h30 tient la table jusqu’à 21h30, la suivante est possible dès 21h30', () => {
    const table = quietTable();
    assert.ok(table, 'au moins une table calme un mardi soir');
    const rows = [{ tableId: table.id, time: '19:30', party: 2, mine: false }];
    const day = planTableDay({ tableId: table.id, catalogue: TABLES, date: DATE, rows, now: EARLY });
    for (const time of ['19:30', '20:00', '20:30', '21:00']) assert.equal(stateAt(day, time), 'booked', time);
    assert.equal(stateAt(day, '21:30'), 'free');
    assert.equal(nextFreeTime(day, '20:00'), '21:30');
    assert.deepEqual(bookingRanges(day), [{ from: '19:30', until: '21:30', mine: false }]);
  });

  it('distingue sa propre réservation de celle d’un autre client', () => {
    const table = quietTable();
    const rows = [
      { tableId: table.id, time: '19:30', mine: true },
      { tableId: table.id, time: '21:30', mine: false },
    ];
    const day = planTableDay({ tableId: table.id, catalogue: TABLES, date: DATE, rows, now: EARLY });
    assert.equal(stateAt(day, '20:00'), 'mine');
    assert.equal(stateAt(day, '22:00'), 'booked');
    // Le soir est complet : la proposition se replie sur le midi, encore libre.
    assert.ok(nextFreeTime(day, '19:30') < '15:00');
  });

  it('les heures déjà passées aujourd’hui ne sont pas proposées', () => {
    const now = new Date(2026, 11, 29, 20, 10);
    const day = planTableDay({ tableId: 'T01', catalogue: TABLES, date: DATE, rows: [], now });
    assert.equal(stateAt(day, '12:00'), 'past');
    assert.equal(stateAt(day, '20:30'), 'past'); // moins de 30 min d'avance
    assert.notEqual(stateAt(day, '21:00'), 'past');
  });
});

describe('réservations successives (magasin invité)', () => {
  it('deux clients se suivent sur la même table ; chacun ne voit « à moi » que la sienne', async () => {
    const storage = new Map();
    const shared = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    };
    const alice = createLocalStore({ storage: shared, channel: null, owner: 'alice' });
    const bob = createLocalStore({ storage: shared, channel: null, owner: 'bob' });
    assert.ok((await alice.reserve('T07', { date: DATE, time: '19:30', party: 2 })).success);
    assert.ok(
      (await bob.reserve('T07', { date: DATE, time: '20:30', party: 2 })).error,
      'chevauchement refusé'
    );
    assert.ok((await bob.reserve('T07', { date: DATE, time: '21:30', party: 2 })).success, 'après la fin');
    const day = await bob.fetchDay(DATE);
    assert.deepEqual(
      day.map((r) => [r.time, r.mine]),
      [
        ['19:30', false],
        ['21:30', true],
      ]
    );
    // Bob ne peut pas annuler la réservation d'Alice.
    await bob.cancel('T07', { date: DATE, time: '19:30' });
    assert.equal((await alice.fetchDay(DATE)).length, 2);
  });
});

describe('inscription', () => {
  it('refuse un e-mail invalide, un mot de passe court ou différent', () => {
    assert.match(validateSignUp({ email: 'x', password: 'abcdefgh', confirm: 'abcdefgh' }), /e-mail/);
    assert.match(validateSignUp({ email: 'a@b.co', password: 'abc', confirm: 'abc' }), /8 caractères/);
    assert.match(
      validateSignUp({ email: 'a@b.co', password: 'abcdefgh', confirm: 'abcdefgX' }),
      /correspondent/
    );
    assert.equal(validateSignUp({ email: 'a@b.co', password: 'abcdefgh', confirm: 'abcdefgh' }), null);
  });
  it('traduit les erreurs Supabase connues', () => {
    assert.equal(translateAuthError({ code: 'invalid_credentials' }), 'Email ou mot de passe incorrect.');
    assert.equal(translateAuthError({ code: 'inconnu', message: 'Boom' }), 'Boom');
  });
});
