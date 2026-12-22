/**
 * @file    src/audio/jazz-score.mjs
 * @brief   Partition du soir : trio de jazz en fa, grille de 16 mesures en II–V–I, croches ternaires.
 *          Piano électrique en accords sans fondamentale, contrebasse qui marche, balais et ride.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Fonctions pures et déterministes, comme score.mjs (même format d'événements). La grille
 *          est une suite d'accords d'usage courant, pas un standard : aucun droit d'auteur.
 */

import { createRng } from '../world/people/rng.mjs';

export const JAZZ_BPM = 116;
/** Croche « droite » (s) : les positions ternaires sont exprimées en fractions de croche. */
export const JAZZ_EIGHTH = 60 / JAZZ_BPM / 2;
/** Contretemps balancé : la deuxième croche du temps tombe aux deux tiers du temps. */
export const SWING = 4 / 3;

const SHAPES = { maj7: [0, 4, 7, 11], dom7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };
/** Accords : fondamentale de contrebasse (MIDI), couleur, voicing sans fondamentale (main gauche). */
const CHORDS = {
  Fmaj7: { root: 41, shape: 'maj7', voicing: [57, 60, 64, 67] },
  D7: { root: 38, shape: 'dom7', voicing: [54, 59, 60, 64] },
  Gm7: { root: 43, shape: 'm7', voicing: [53, 57, 58, 62] },
  C7: { root: 36, shape: 'dom7', voicing: [52, 57, 58, 62] },
  Am7: { root: 45, shape: 'm7', voicing: [55, 59, 60, 64] },
  Cm7: { root: 36, shape: 'm7', voicing: [58, 62, 63, 67] },
  F7: { root: 41, shape: 'dom7', voicing: [57, 62, 63, 67] },
  Bbmaj7: { root: 46, shape: 'maj7', voicing: [57, 60, 62, 65] },
  Eb7: { root: 39, shape: 'dom7', voicing: [55, 60, 61, 65] },
};

/** Grille : I–VI–II–V, puis III–VI–II–V, montée vers le IV par son II–V, et retour. */
export const JAZZ_CHART = Object.freeze(
  [
    'Fmaj7',
    'D7',
    'Gm7',
    'C7',
    'Am7',
    'D7',
    'Gm7',
    'C7',
    'Cm7',
    'F7',
    'Bbmaj7',
    'Eb7',
    'Am7',
    'D7',
    'Gm7',
    'C7',
  ].map((name) => Object.freeze({ name, ...CHORDS[name], tones: SHAPES[CHORDS[name].shape] }))
);

/** Mesures d'introduction (trio seul) avant l'entrée du vibraphone. */
export const INTRO_BARS = 4;

export const BASS_RANGE = Object.freeze([28, 50]);
export const LEAD_RANGE = Object.freeze([65, 82]);

/** Accompagnement du piano : [croche, durée] ; Charleston, anticipations, 2 et 4. */
const COMPING = [
  [
    [0, 1.5],
    [2 + SWING, 2],
  ],
  [
    [SWING, 1],
    [4 + SWING, 2.5],
  ],
  [
    [2, 1.5],
    [6, 1.5],
  ],
  [[2 + SWING, 4]],
];

/** Phrases de la mélodie : croches ternaires, notes tenues, silences. */
const PHRASES = [
  [0, SWING, 2, 2 + SWING, 4],
  [2, 2 + SWING, 4, 4 + SWING, 6],
  [0, 4],
  [SWING, 2 + SWING, 4 + SWING, 6],
  [],
];

/** Note de `allowed` (décalages depuis `root`) la plus proche de `target`, dans `[lo, hi]`. */
function closest(target, root, allowed, [lo, hi]) {
  let best = lo;
  for (let m = lo; m <= hi; m += 1) {
    if (allowed.includes((((m - root) % 12) + 12) % 12) && Math.abs(m - target) < Math.abs(best - target))
      best = m;
  }
  return best;
}

/** Ligne de contrebasse : fondamentale au 1er temps, notes de l'accord, approche chromatique au 4e. */
function walk(chord, next, rng) {
  const root = closest(chord.root, chord.root, [0], BASS_RANGE);
  const second = closest(root + (rng() < 0.5 ? 3 : 7), root, chord.tones, BASS_RANGE);
  const third = closest(second + (rng() < 0.5 ? -2 : 3), root, chord.tones, BASS_RANGE);
  const target = closest(next.root, next.root, [0], BASS_RANGE);
  const approach = target + (third > target ? 1 : -1);
  return [root, second, third, approach];
}

const SCALES = { maj7: [0, 2, 4, 7, 9, 11], dom7: [0, 2, 4, 7, 9, 10], m7: [0, 2, 3, 5, 7, 10] };

/**
 * Tout ce qui se joue dans une mesure du soir, en croches (fractionnaires) depuis son début.
 * Les quatre premières mesures sont l'introduction du trio ; le vibraphone entre ensuite.
 * @param {number} index Numéro absolu de la mesure.
 * @returns {{ chord: object, events: Array<{ voice: string, at: number, length: number, gain: number,
 *   midi?: number, kind?: string }> }} Accord et événements.
 */
export function jazzBarPlan(index) {
  const bar = index % JAZZ_CHART.length;
  const chord = JAZZ_CHART[bar];
  const next = JAZZ_CHART[(bar + 1) % JAZZ_CHART.length];
  const rng = createRng(7000 + index);
  const events = [];

  walk(chord, next, rng).forEach((midi, beat) => {
    events.push({ voice: 'bass', midi, at: beat * 2, length: 2, gain: beat === 0 ? 0.3 : 0.25 });
  });
  for (const [at, length] of COMPING[Math.floor(rng() * COMPING.length)]) {
    chord.voicing.forEach((midi, k) => {
      events.push({ voice: 'keys', midi, at: at + k * 0.02, length, gain: 0.16 + rng() * 0.04 });
    });
  }
  // Ride « ding, ding-ga-ding » : noires, et la croche balancée avant les temps 2 et 4.
  for (const at of [0, 2, 2 + SWING, 4, 6, 6 + SWING]) {
    const skip = at % 2 !== 0;
    events.push({ voice: 'ride', kind: 'ride', at, length: 1, gain: skip ? 0.13 : 0.2 });
  }
  events.push({ voice: 'brush', kind: 'brush', at: 2, length: 1, gain: 0.32 });
  events.push({ voice: 'brush', kind: 'brush', at: 6, length: 1, gain: 0.36 });
  if (index >= INTRO_BARS) {
    const phrase = PHRASES[Math.floor(rng() * PHRASES.length)];
    let note = 72;
    phrase.forEach((at, k) => {
      const strong = Number.isInteger(at / 2);
      const allowed = strong ? chord.tones : SCALES[chord.shape];
      note = closest(note + (rng() < 0.5 ? -2 : 2), chord.root, allowed, LEAD_RANGE);
      const length = k === phrase.length - 1 ? 8 - at : (phrase[k + 1] ?? 8) - at;
      events.push({
        voice: 'lead',
        midi: note,
        at,
        length: Math.max(0.6, length),
        gain: strong ? 0.42 : 0.34,
      });
    });
  }
  return { chord, events };
}
