/**
 * @file    src/audio/score.mjs
 * @brief   Partition du déjeuner : guitare en arpèges calmes, grille de 16 mesures en ré majeur
 *          (accords de septième majeure), basse sur les temps forts, mélodie en notes longues.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Le « quoi jouer » du jour, séparé du « comment le jouer » (music.mjs) : fonctions pures,
 *          testées. Déterministe : la mesure n donne toujours les mêmes notes, aucune percussion.
 */

import { createRng } from '../world/people/rng.mjs';

/** Note MIDI → fréquence. */
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const BPM = 72;
/** Durée d'une croche (s) ; une mesure à 4/4 en compte 8. */
export const EIGHTH = 60 / BPM / 2;

/** Accords : voicing de guitare (5 cordes, MIDI) et fondamentale de basse. */
const CHORDS = {
  Dmaj7: { guitar: [50, 57, 61, 66, 69], root: 38 },
  Bm7: { guitar: [47, 54, 57, 62, 66], root: 35 },
  Gmaj7: { guitar: [43, 50, 54, 59, 62], root: 31 },
  A6: { guitar: [45, 52, 57, 61, 66], root: 33 },
  'F#m7': { guitar: [42, 49, 52, 57, 61], root: 30 },
  Em7: { guitar: [40, 47, 50, 55, 59], root: 28 },
  A7: { guitar: [45, 52, 55, 61, 64], root: 33 },
};

/** Grille : balancement I–vi–IV–V, puis détour par le iii et le ii avant de revenir au ré. */
export const CHART = Object.freeze(
  [
    'Dmaj7',
    'Bm7',
    'Gmaj7',
    'A6',
    'Dmaj7',
    'F#m7',
    'Gmaj7',
    'A7',
    'Bm7',
    'F#m7',
    'Gmaj7',
    'Dmaj7',
    'Em7',
    'A7',
    'Dmaj7',
    'A7',
  ].map((name) => Object.freeze({ name, ...CHORDS[name] }))
);

/** Ré majeur. */
const SCALE = [2, 4, 6, 7, 9, 11, 1];
export const MELODY_RANGE = Object.freeze([62, 79]);

/** Arpèges coulés sur les 8 croches (indices dans le voicing), sans accent marqué. */
const ARPEGGIOS = [
  [0, 2, 3, 4, 3, 2, 1, 3],
  [0, 3, 2, 4, 1, 3, 2, 4],
];

/** Rythmes de mélodie : [croche de départ, durée en croches] ; notes longues, phrases qui respirent. */
const RHYTHMS = [
  [
    [0, 4],
    [4, 4],
  ],
  [
    [0, 3],
    [3, 3],
    [6, 2],
  ],
  [[2, 6]],
  [
    [0, 2],
    [2, 6],
  ],
];
const CADENCE = [[0, 8]];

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
 * Mélodie d'un tour de grille (16 mesures) : notes de l'accord sur les appuis, pas conjoints entre
 * les deux, ramenée vers le centre de la tessiture.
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
      const strong = k === 0 || length >= 4;
      const pull = note > 74 ? -1 : note < 66 ? 1 : rng() < 0.5 ? -1 : 1;
      note = nearest(note + pull * (1 + Math.floor(rng() * 2)), strong ? tones : SCALE);
      return { at, length, midi: note };
    });
  });
  melodies.set(cycle, bars);
  if (melodies.size > 4) melodies.delete(melodies.keys().next().value);
  return bars;
}

/**
 * Tout ce qui se joue dans une mesure, en croches depuis son début.
 * Tour 0 : guitare et basse seules ; la mélodie entre au tour suivant, un tour sur deux plus discrète.
 * @param {number} index Numéro absolu de la mesure.
 * @returns {{ chord: object, events: Array<{ voice: string, at: number, length: number, gain: number,
 *   midi: number }> }} Accord et événements.
 */
export function barPlan(index) {
  const cycle = Math.floor(index / CHART.length);
  const bar = index % CHART.length;
  const chord = CHART[bar];
  const rng = createRng(9000 + index);
  const events = [];
  const order = ARPEGGIOS[(cycle + (bar >> 2)) % ARPEGGIOS.length];
  order.forEach((string, at) => {
    const gain = (at === 0 ? 0.34 : 0.26) * (0.94 + rng() * 0.12);
    events.push({ voice: 'guitar', midi: chord.guitar[string], at, length: string === 0 ? 8 : 4, gain });
  });
  events.push({ voice: 'bass', midi: chord.root, at: 0, length: 4, gain: 0.5 });
  events.push({ voice: 'bass', midi: chord.root + 7, at: 4, length: 4, gain: 0.34 });
  if (cycle >= 1) {
    const level = cycle % 2 ? 0.44 : 0.34;
    for (const note of melodyFor(cycle)[bar]) events.push({ voice: 'melody', ...note, gain: level });
  }
  return { chord, events };
}
