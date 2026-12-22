/**
 * @file    tests/unit/music.test.mjs
 * @brief   Musique du jour et du soir : justesse des cordes et du piano synthétisés, extinction
 *          naturelle, partitions (guitare calme en ré, trio de jazz en fa).
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Ce qu'une oreille entendrait tout de suite : une corde fausse, une note qui ne s'éteint
 *          pas, une fausse note dans la gamme, une mélodie qui sort de la tessiture.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { synthPluck, synthRoomResponse } from '../../src/audio/guitar.mjs';
import {
  BASS_RANGE,
  INTRO_BARS,
  JAZZ_CHART,
  LEAD_RANGE,
  SWING,
  jazzBarPlan,
} from '../../src/audio/jazz-score.mjs';
import { synthBrush, synthEPiano, synthRide } from '../../src/audio/keys.mjs';
import { STYLES } from '../../src/audio/music.mjs';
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

describe('piano électrique, ride, balais et salle', () => {
  for (const midi of [48, 60, 72]) {
    it(`piano MIDI ${midi} juste à 0,5 % près, borné, fin sans clic`, () => {
      const note = synthEPiano(RATE, hz(midi));
      const got = pitchOf(note, RATE);
      assert.ok(Math.abs(got / hz(midi) - 1) < 0.005, `${got.toFixed(2)} Hz pour ${hz(midi).toFixed(2)}`);
      assert.ok(note.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.9 + 1e-6));
      assert.ok(Math.abs(note.at(-1)) < 1e-3);
    });
  }
  it('ride et balais : brefs, bornés, distincts, sans clic final', () => {
    const ride = synthRide(RATE);
    const brush = synthBrush(RATE);
    assert.ok(ride.length <= RATE * 1.5 && brush.length <= RATE * 0.35);
    for (const hit of [ride, brush]) {
      assert.ok(hit.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.9 + 1e-6));
      assert.ok(Math.abs(hit.at(-1)) < 1e-3);
    }
    assert.ok(peak(ride, RATE, RATE * 1.3) < peak(ride, 0, RATE * 0.1) / 5, 'la ride s’éteint');
  });
  it('la réponse de salle est stéréo, finie et décroissante', () => {
    const [left, right] = synthRoomResponse(16000, 1.2);
    assert.equal(left.length, right.length);
    assert.notDeepEqual(left.slice(0, 400), right.slice(0, 400));
    const energy = (from, to) => left.slice(from, to).reduce((s, v) => s + v * v, 0);
    assert.ok(energy(0, 3200) > 20 * energy(left.length - 3200, left.length));
  });
});

describe('partition du jour (guitare calme)', () => {
  it('tempo lent et grille : 16 mesures en ré, la4 = 440 Hz', () => {
    assert.equal(hz(69), 440);
    assert.equal(EIGHTH, 60 / BPM / 2);
    assert.ok(BPM <= 80, 'calme');
    assert.equal(CHART.length, 16);
    assert.deepEqual(
      CHART.slice(0, 4).map((c) => c.name),
      ['Dmaj7', 'Bm7', 'Gmaj7', 'A6']
    );
    for (const { root, guitar } of CHART) {
      assert.ok(root >= 28 && root <= 40, 'basse sous la guitare');
      assert.ok(
        guitar.every((m) => m >= 40 && m <= 72),
        'voicing jouable sur une guitare'
      );
    }
  });
  it('chaque mesure tient dans ses 8 croches, sans percussion ; la mélodie entre au 2e tour', () => {
    for (let bar = 0; bar < 48; bar += 1) {
      const { events } = barPlan(bar);
      for (const e of events) {
        assert.ok(e.at >= 0 && e.at < 8 && e.length > 0 && e.gain > 0 && e.gain < 1, JSON.stringify(e));
      }
      const voices = new Set(events.map((e) => e.voice));
      assert.equal(voices.has('melody'), bar >= 16, `mesure ${bar}`);
      assert.deepEqual(
        [...voices].filter((v) => !['guitar', 'bass', 'melody'].includes(v)),
        []
      );
    }
  });
  it('la mélodie reste en ré majeur et dans sa tessiture', () => {
    const scale = new Set([2, 4, 6, 7, 9, 11, 1]);
    for (const cycle of [1, 2, 3]) {
      melodyFor(cycle).forEach((notes) => {
        for (const { midi } of notes) {
          assert.ok(midi >= MELODY_RANGE[0] && midi <= MELODY_RANGE[1], `${midi} hors tessiture`);
          assert.ok(scale.has(midi % 12), `${midi} hors gamme`);
        }
      });
    }
    assert.notDeepEqual(melodyFor(1), melodyFor(2), 'chaque tour de grille a sa mélodie');
    assert.deepEqual(barPlan(20), barPlan(20), 'déterministe');
  });
});

describe('partition du soir (trio de jazz)', () => {
  const pc = (m) => ((m % 12) + 12) % 12;
  it('contrebasse qui marche : quatre noires, fondamentale au 1er temps, approche chromatique', () => {
    for (let bar = 0; bar < 32; bar += 1) {
      const chord = JAZZ_CHART[bar % 16];
      const next = JAZZ_CHART[(bar + 1) % 16];
      const bass = jazzBarPlan(bar).events.filter((e) => e.voice === 'bass');
      assert.deepEqual(
        bass.map((e) => e.at),
        [0, 2, 4, 6]
      );
      assert.equal(pc(bass[0].midi), pc(chord.root), `mesure ${bar}`);
      assert.ok(bass.every((e) => e.midi >= BASS_RANGE[0] - 1 && e.midi <= BASS_RANGE[1] + 1));
      const lead = pc(bass[3].midi - next.root);
      assert.ok(lead === 1 || lead === 11, 'un demi-ton du prochain accord');
    }
  });
  it('piano : tierce et septième de chaque accord ; ride balancée ; vibraphone après l’introduction', () => {
    for (const chord of JAZZ_CHART) {
      const classes = chord.voicing.map((m) => pc(m - chord.root));
      assert.ok(classes.includes(chord.tones[1]) && classes.includes(chord.tones[3]), chord.name);
    }
    for (let bar = 0; bar < 32; bar += 1) {
      const { events } = jazzBarPlan(bar);
      const ride = events.filter((e) => e.voice === 'ride').map((e) => e.at);
      assert.deepEqual(ride, [0, 2, 2 + SWING, 4, 6, 6 + SWING]);
      assert.ok(
        events.some((e) => e.voice === 'brush'),
        'balais dès la première mesure'
      );
      if (bar < INTRO_BARS)
        assert.ok(!events.some((e) => e.voice === 'lead'), 'introduction sans vibraphone');
      for (const e of events) assert.ok(e.at >= 0 && e.at < 8 && e.gain > 0 && e.gain < 1, JSON.stringify(e));
      for (const e of events.filter((x) => x.voice === 'lead')) {
        assert.ok(e.midi >= LEAD_RANGE[0] && e.midi <= LEAD_RANGE[1]);
      }
    }
    assert.deepEqual(jazzBarPlan(40), jazzBarPlan(40), 'déterministe');
  });
  it('le jour est plus lent et plus réverbéré que le soir', () => {
    assert.ok(STYLES.day.eighth > STYLES.night.eighth);
    assert.ok(STYLES.day.wet > STYLES.night.wet);
  });
});
