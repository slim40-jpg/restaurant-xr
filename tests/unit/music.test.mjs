/**
 * @file    tests/unit/music.test.mjs
 * @brief   Guitare espagnole : justesse des cordes synthétisées, extinction naturelle, partition.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Ce qu'une oreille entendrait tout de suite : une corde fausse, une note qui ne s'éteint
 *          pas, une fausse note dans la gamme, une mélodie qui sort de la tessiture.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { synthCajon, synthPluck, synthRoomResponse } from '../../src/audio/guitar.mjs';
import { BPM, CHART, EIGHTH, MELODY_RANGE, barPlan, hz, melodyFor } from '../../src/audio/score.mjs';

const RATE = 32000;

/** Fréquence fondamentale par autocorrélation (premier pic proche du maximum, affiné par parabole). */
function pitchOf(data, rate) {
  const seg = data.subarray(Math.floor(0.05 * rate), Math.floor(0.3 * rate));
  const corr = (lag) => {
    let a = 0;
    let e1 = 0;
    let e2 = 0;
    for (let i = 0; i + lag < seg.length; i += 1) {
      a += seg[i] * seg[i + lag];
      e1 += seg[i] ** 2;
      e2 += seg[i + lag] ** 2;
    }
    return a / Math.sqrt(e1 * e2);
  };
  const lags = [];
  for (let lag = Math.floor(rate / 1200); lag <= Math.ceil(rate / 35); lag += 1) lags.push([lag, corr(lag)]);
  const max = Math.max(...lags.map(([, r]) => r));
  const k = lags.findIndex(
    ([, r], i) => i > 0 && r > 0.9 * max && r >= lags[i - 1][1] && r >= lags[i + 1][1]
  );
  const [y0, y1, y2] = [lags[k - 1][1], lags[k][1], lags[k + 1][1]];
  return rate / (lags[k][0] + (y0 - y2) / (2 * (y0 - 2 * y1 + y2)));
}

const peak = (data, from, to) => data.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('corde pincée (Karplus-Strong étendu)', () => {
  for (const midi of [28, 45, 64, 79]) {
    it(`MIDI ${midi} est juste à 0,5 % près`, () => {
      const got = pitchOf(synthPluck(RATE, hz(midi), { seed: midi }), RATE);
      assert.ok(Math.abs(got / hz(midi) - 1) < 0.005, `${got.toFixed(2)} Hz pour ${hz(midi).toFixed(2)}`);
    });
  }
  it('la note est bornée, reproductible et s’éteint', () => {
    const a = synthPluck(RATE, hz(57), { seed: 4 });
    assert.ok(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.9 + 1e-6));
    assert.deepEqual(a.slice(0, 500), synthPluck(RATE, hz(57), { seed: 4 }).slice(0, 500));
    assert.ok(peak(a, RATE * 1.8, RATE * 2) < peak(a, 0, RATE * 0.2) / 100, 'au moins −40 dB en 2 s');
    assert.ok(Math.abs(a.at(-1)) < 1e-3, 'fin fondue : aucun clic');
  });
});

describe('cajón et salle', () => {
  it('les frappes sont brèves, bornées et distinctes', () => {
    const bass = synthCajon(RATE, 'bass', 1);
    const slap = synthCajon(RATE, 'slap', 1);
    assert.ok(bass.length <= RATE * 0.4 && slap.length <= RATE * 0.25);
    for (const hit of [bass, slap])
      assert.ok(hit.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.9 + 1e-6));
    assert.notDeepEqual(bass.slice(0, 200), slap.slice(0, 200));
  });
  it('la réponse de salle est stéréo, finie et décroissante', () => {
    const [left, right] = synthRoomResponse(16000, 1.2);
    assert.equal(left.length, right.length);
    assert.notDeepEqual(left.slice(0, 400), right.slice(0, 400));
    const energy = (from, to) => left.slice(from, to).reduce((s, v) => s + v * v, 0);
    assert.ok(energy(0, 3200) > 20 * energy(left.length - 3200, left.length));
  });
});

describe('partition', () => {
  it('tempo et grille : 16 mesures, la4 = 440 Hz, cadence andalouse', () => {
    assert.equal(hz(69), 440);
    assert.equal(EIGHTH, 60 / BPM / 2);
    assert.equal(CHART.length, 16);
    assert.deepEqual(
      CHART.slice(0, 8).map((c) => c.name),
      ['Am', 'Am', 'G', 'G', 'F', 'F', 'E7', 'E7']
    );
    for (const { root, guitar } of CHART) {
      assert.ok(root >= 28 && root <= 40, 'basse sous la guitare');
      assert.ok(
        guitar.every((m) => m >= 40 && m <= 72),
        'voicing jouable sur une guitare'
      );
    }
  });
  it('chaque mesure tient dans ses 8 croches et la guitare seule ouvre le morceau', () => {
    for (let bar = 0; bar < 48; bar += 1) {
      const { events } = barPlan(bar);
      for (const e of events) {
        assert.ok(e.at >= 0 && e.at < 8 && e.length > 0 && e.gain > 0 && e.gain < 1, JSON.stringify(e));
      }
      const voices = new Set(events.map((e) => e.voice));
      assert.equal(voices.has('melody'), bar >= 16, `mesure ${bar}`);
      assert.equal(voices.has('cajon'), bar >= 16, `mesure ${bar}`);
    }
  });
  it('la mélodie reste dans la gamme (sol dièse sur E7) et dans sa tessiture', () => {
    const scale = new Set([9, 11, 0, 2, 4, 5, 7]);
    for (const cycle of [1, 2, 3]) {
      melodyFor(cycle).forEach((notes, bar) => {
        const chord = CHART[bar];
        const allowed = chord.name === 'E7' ? new Set([9, 11, 0, 2, 4, 5, 8]) : scale;
        for (const { midi } of notes) {
          assert.ok(midi >= MELODY_RANGE[0] && midi <= MELODY_RANGE[1], `${midi} hors tessiture`);
          assert.ok(allowed.has(midi % 12), `${midi} hors gamme sur ${chord.name}`);
        }
      });
    }
    assert.notDeepEqual(melodyFor(1), melodyFor(2), 'chaque tour de grille a sa mélodie');
    assert.deepEqual(barPlan(20), barPlan(20), 'déterministe');
  });
});
