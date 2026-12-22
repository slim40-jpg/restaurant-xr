/**
 * @file    src/audio/score.mjs
 * @brief   Partition générative de la guitare espagnole : grille de 16 mesures en la mineur (cadence
 *          andalouse), arpèges en 3-3-2, basse, cajón et mélodie qui change à chaque tour de grille.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Le « quoi jouer », séparé du « comment le jouer » (music.mjs) : fonctions pures, testées.
 *          Déterministe : la mesure n donne toujours les mêmes notes, aucune répétition à l'identique
 *          avant 16 mesures.
 */

import { createRng } from '../world/people/rng.mjs';

/** Note MIDI → fréquence. */
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const BPM = 92;
/** Durée d'une croche (s) ; une mesure à 4/4 en compte 8. */
export const EIGHTH = 60 / BPM / 2;

/** Accords : voicing de guitare (5 cordes, MIDI) et fondamentale de basse. */
const CHORDS = {
  Am: { guitar: [45, 52, 57, 60, 64], root: 33 },
  G: { guitar: [43, 50, 55, 59, 62], root: 31 },
  F: { guitar: [41, 48, 53, 57, 60], root: 29 },
  E7: { guitar: [40, 47, 50, 56, 59], root: 28 },
  Dm: { guitar: [50, 57, 62, 65, 69], root: 38 },
  G7: { guitar: [43, 47, 50, 53, 59], root: 31 },
  C: { guitar: [48, 52, 55, 60, 64], root: 36 },
};

/** Grille : A = cadence andalouse (Am G F E), B = retour par le IV et le relatif majeur. */
export const CHART = Object.freeze(
  ['Am', 'Am', 'G', 'G', 'F', 'F', 'E7', 'E7', 'Dm', 'E7', 'Am', 'Am', 'Dm', 'G7', 'C', 'E7'].map((name) =>
    Object.freeze({ name, ...CHORDS[name] })
  )
);

/** La mineur naturel ; sur E7, sol dièse (couleur andalouse, mode phrygien dominant). */
const SCALE = [9, 11, 0, 2, 4, 5, 7];
const scaleFor = (name) => (name === 'E7' ? SCALE.map((pc) => (pc === 7 ? 8 : pc)) : SCALE);
export const MELODY_RANGE = Object.freeze([62, 79]);

/** Ordres d'arpège sur les 8 croches (indices dans le voicing), accents 3-3-2 sur 0, 3 et 6. */
const ARPEGGIOS = [
  [0, 2, 3, 4, 1, 3, 2, 3],
  [0, 3, 2, 4, 1, 4, 2, 3],
];
const ACCENTS = new Set([0, 3, 6]);

/** Rythmes de mélodie : [croche de départ, durée en croches] ; le dernier ferme une phrase. */
const RHYTHMS = [
  [
    [0, 3],
    [3, 3],
    [6, 2],
  ],
  [
    [0, 2],
    [2, 1],
    [3, 1],
    [4, 4],
  ],
  [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 3],
    [6, 2],
  ],
  [
    [0, 4],
    [4, 2],
    [6, 2],
  ],
];
const CADENCE = [
  [0, 3],
  [3, 5],
];

/** Choisit la note de `allowed` (classes de hauteur) la plus proche de `target`, dans la tessiture. */
function nearest(target, allowed) {
  let best = MELODY_RANGE[0];
  for (let m = MELODY_RANGE[0]; m <= MELODY_RANGE[1]; m += 1) {
    if (allowed.includes(m % 12) && Math.abs(m - target) < Math.abs(best - target)) best = m;
  }
  return best;
}

const melodies = new Map();

/**
 * Mélodie d'un tour de grille (16 mesures) : notes de l'accord sur les appuis, notes de passage
 * conjointes entre les deux, ramenée vers le centre de la tessiture.
 * @param {number} cycle Numéro du tour de grille.
 * @returns {Array<Array<{ at: number, length: number, midi: number }>>} Notes par mesure.
 */
export function melodyFor(cycle) {
  if (melodies.has(cycle)) return melodies.get(cycle);
  const rng = createRng(500 + cycle);
  let note = 69;
  const bars = CHART.map((chord, bar) => {
    const rhythm = bar % 4 === 3 ? CADENCE : RHYTHMS[Math.floor(rng() * RHYTHMS.length)];
    const tones = chord.guitar.map((m) => m % 12);
    return rhythm.map(([at, length], k) => {
      const strong = k === 0 || length >= 3;
      const pull = note > 74 ? -1 : note < 66 ? 1 : rng() < 0.5 ? -1 : 1;
      note = nearest(note + pull * (1 + Math.floor(rng() * 3)), strong ? tones : scaleFor(chord.name));
      return { at, length, midi: note };
    });
  });
  melodies.set(cycle, bars);
  if (melodies.size > 4) melodies.delete(melodies.keys().next().value);
  return bars;
}

/**
 * Tout ce qui se joue dans une mesure, en croches depuis son début.
 * Tour 0 : guitare et basse seules ; le cajón et la mélodie entrent au tour suivant.
 * Mesures 7 et 15 (le E7 qui ramène au la) : rasgueado à la place de l'arpège.
 * @param {number} index Numéro absolu de la mesure.
 * @returns {{ chord: object, events: Array<{ voice: string, at: number, length: number, gain: number,
 *   midi?: number, kind?: string }> }} Accord et événements.
 */
export function barPlan(index) {
  const cycle = Math.floor(index / CHART.length);
  const bar = index % CHART.length;
  const chord = CHART[bar];
  const rng = createRng(9000 + index);
  const lift = bar >= 8 ? 1.1 : 1;
  const events = [];
  if (bar === 7 || bar === 15) {
    for (const [at, gain] of [
      [0, 0.18],
      [3, 0.15],
      [6, 0.11],
      [6.5, 0.13],
      [7, 0.19],
    ]) {
      chord.guitar.forEach((midi, k) => {
        events.push({ voice: 'guitar', midi, at: at + k * 0.03, length: 2, gain: gain * lift });
      });
    }
  } else {
    const order = ARPEGGIOS[(cycle + (bar >> 2)) % ARPEGGIOS.length];
    order.forEach((string, at) => {
      const gain = (ACCENTS.has(at) ? 0.42 : 0.3) * lift * (0.92 + rng() * 0.16);
      events.push({ voice: 'guitar', midi: chord.guitar[string], at, length: string === 0 ? 8 : 3, gain });
    });
  }
  [
    [0, chord.root, 0.55],
    [3, chord.root + 7, 0.4],
    [6, chord.root, 0.45],
  ].forEach(([at, midi, gain]) => events.push({ voice: 'bass', midi, at, length: 3, gain }));
  if (cycle >= 1) {
    events.push({ voice: 'cajon', kind: 'bass', at: 0, length: 1, gain: 0.35 });
    events.push({ voice: 'cajon', kind: 'bass', at: 3, length: 1, gain: 0.25 });
    events.push({ voice: 'cajon', kind: 'slap', at: 2, length: 1, gain: 0.2 });
    events.push({ voice: 'cajon', kind: 'slap', at: 6, length: 1, gain: 0.24 });
    if (rng() < 0.5) events.push({ voice: 'cajon', kind: 'slap', at: 5, length: 1, gain: 0.07 });
    for (const note of melodyFor(cycle)[bar]) events.push({ voice: 'melody', ...note, gain: 0.5 * lift });
  }
  return { chord, events };
}
