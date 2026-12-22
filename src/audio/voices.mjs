/**
 * @file    src/audio/voices.mjs
 * @brief   Murmure de conversation synthétisé : voix voisées (source glottique, formants de voyelles),
 *          syllabes, intonation et tours de parole, entendues à quelques mètres.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Remplace le bruit blanc filtré, perçu comme un souffle : une salle s'entend comme des voix
 *          indistinctes, avec une hauteur et des voyelles. Fonction pure, testée en Node.
 */

import { createRng } from '../world/people/rng.mjs';
import { finish, lowpass } from './sfx.mjs';

/** Voyelles (F1, F2 en Hz) : a, é, i, o, ou, e. */
const VOWELS = [
  [730, 1090],
  [530, 1840],
  [300, 2250],
  [570, 840],
  [320, 900],
  [500, 1500],
];

/** Durée d'un pas de mise à jour des formants (échantillons) : assez fin pour des glissements lisses. */
const CONTROL = 32;

/** Pré-accentuation du premier ordre : la source glottique seule est trop sombre. */
const PRE_EMPHASIS = 0.9;

/**
 * Résonateur de formant à deux pôles, gain unité au continu (forme de Klatt), en cascade.
 * @returns {{ tune: (f: number, bw: number, rate: number) => void, step: (x: number) => number }} Résonateur.
 */
function formant() {
  let a = 1;
  let b = 0;
  let c = 0;
  let y1 = 0;
  let y2 = 0;
  return {
    tune(freq, bandwidth, rate) {
      c = -Math.exp((-2 * Math.PI * bandwidth) / rate);
      b = 2 * Math.exp((-Math.PI * bandwidth) / rate) * Math.cos((2 * Math.PI * freq) / rate);
      a = 1 - b - c;
    },
    step(x) {
      const y = a * x + b * y1 + c * y2;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}

/** Débit glottique de Rosenberg sur une période (phase 0..1) : ouverture, fermeture, phase close. */
function glottalFlow(phase) {
  if (phase < 0.4) return 0.5 * (1 - Math.cos((Math.PI * phase) / 0.4));
  if (phase < 0.56) return Math.cos((Math.PI * (phase - 0.4)) / 0.32);
  return 0;
}

/**
 * Découpe la boucle en tours de parole : un seul convive parle à la fois, les autres glissent
 * parfois une courte relance (« mm », « oui »).
 * @returns {Array<{ talker: number, start: number, length: number, level: number }>} Énoncés.
 */
function conversation(rng, seconds, talkers) {
  const turns = [];
  let t = rng() * 0.4;
  let last = -1;
  while (t < seconds) {
    let talker = Math.floor(rng() * talkers);
    if (talker === last) talker = (talker + 1) % talkers;
    const length = 1.2 + rng() * 2.2;
    turns.push({ talker, start: t, length, level: 0.8 + rng() * 0.4 });
    if (rng() < 0.4) {
      const other = (talker + 1 + Math.floor(rng() * (talkers - 1))) % talkers;
      turns.push({ talker: other, start: t + length * (0.3 + rng() * 0.5), length: 0.25, level: 0.5 });
    }
    last = talker;
    t += length + 0.15 + rng() * 0.6;
  }
  return turns;
}

/**
 * Une voix qui dit un énoncé : syllabes à 4–6 Hz, voyelles enchaînées, intonation descendante.
 * Le signal est ajouté à `out`.
 */
function speak(out, rate, rng, voice, turn) {
  const tract = [formant(), formant(), formant()];
  const begin = Math.floor(turn.start * rate);
  const total = Math.min(out.length - begin, Math.floor(turn.length * rate));
  let phase = rng();
  let previous = 0;
  let f1 = VOWELS[0][0];
  let f2 = VOWELS[0][1];
  let syllableEnd = 0;
  let syllableStart = 0;
  let target = VOWELS[0];
  let accent = 1;
  for (let i = 0; i < total; i += 1) {
    if (i >= syllableEnd) {
      syllableStart = i;
      syllableEnd = i + Math.floor(rate * (0.14 + rng() * 0.12));
      target = VOWELS[Math.floor(rng() * VOWELS.length)];
      accent = rng() < 0.25 ? 1.12 : 1;
    }
    if (i % CONTROL === 0) {
      // Glissement des formants vers la voyelle visée (~30 ms), voix féminine plus haute.
      const glide = 1 - Math.exp(-CONTROL / (0.03 * rate));
      f1 += (target[0] * voice.formants - f1) * glide;
      f2 += (target[1] * voice.formants - f2) * glide;
      tract[0].tune(f1, 90, rate);
      tract[1].tune(f2, 110, rate);
      tract[2].tune(2600 * voice.formants, 170, rate);
    }
    const progress = i / total;
    const within = (i - syllableStart) / Math.max(1, syllableEnd - syllableStart);
    const pitch = voice.f0 * accent * (1.1 - 0.2 * progress) * (1 + 0.04 * Math.sin(within * Math.PI));
    phase += pitch / rate;
    if (phase >= 1) phase -= 1;
    const flow = glottalFlow(phase);
    const source = (flow - previous) * 8 + (rng() * 2 - 1) * 0.02;
    previous = flow;
    // Enveloppe syllabique : attaque et chute douces, creux bref entre deux syllabes.
    const envelope = Math.sin(Math.PI * Math.min(1, within * 1.15)) ** 0.6;
    const edge = Math.min(1, i / (0.04 * rate), (total - i) / (0.06 * rate));
    out[begin + i] += tract[2].step(tract[1].step(tract[0].step(source))) * envelope * edge * turn.level;
  }
}

/**
 * Murmure d'une tablée : trois ou quatre convives qui se répondent, entendus à quelques mètres
 * (graves allégés, aigus adoucis). Bouclable : la fin est fondue dans le début.
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} seconds Durée de la boucle.
 * @param {number} seed Graine (deux tables ne tiennent pas la même conversation).
 * @returns {Float32Array} Échantillons dans [-0.8, 0.8].
 */
export function synthMurmur(sampleRate, seconds, seed) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * (seconds + 0.4));
  const out = new Float32Array(n);
  const talkers = 3 + Math.floor(rng() * 2);
  const voices = Array.from({ length: talkers }, () => {
    const female = rng() < 0.5;
    return {
      f0: female ? 175 + rng() * 55 : 98 + rng() * 35,
      formants: female ? 1.14 : 1,
    };
  });
  for (const turn of conversation(rng, seconds + 0.4, talkers))
    speak(out, sampleRate, rng, voices[turn.talker], turn);
  // Pré-accentuation (présence de la voix vers 1–3 kHz), puis distance : passe-haut doux et passe-bas à 3 kHz.
  for (let i = n - 1; i > 0; i -= 1) out[i] -= PRE_EMPHASIS * out[i - 1];
  const low = lowpass(Float32Array.from(out), sampleRate, 140);
  for (let i = 0; i < n; i += 1) out[i] -= low[i];
  lowpass(lowpass(out, sampleRate, 3200), sampleRate, 3200);
  return finish(out, sampleRate, 0.8, true);
}
