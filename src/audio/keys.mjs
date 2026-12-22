/**
 * @file    src/audio/keys.mjs
 * @brief   Synthèse du quartette du soir : piano électrique (FM à deux opérateurs), vibraphone, ride,
 *          frottement de balais sur la caisse claire.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Comme guitar.mjs : fonctions pures qui rendent une note en Float32Array, testées en Node.
 *          Aucun échantillon enregistré, aucun droit d'auteur.
 */

import { createRng } from '../world/people/rng.mjs';
import { bandpass, finish, lowpass, noise } from './sfx.mjs';

/** Normalise à 0,9 et fond les 40 dernières ms : aucun clic quand le tampon s'arrête. */
function seal(data, sampleRate) {
  finish(data, sampleRate, 0.9);
  const fade = Math.min(data.length, Math.floor(sampleRate * 0.04));
  for (let i = 0; i < fade; i += 1) data[data.length - 1 - i] *= i / fade;
  return data;
}

/**
 * Piano électrique : porteuse et modulante au même rapport (1:1), indice de modulation qui retombe
 * vite (l'attaque « cloche » de la lame, puis un son rond), petit choc métallique à l'attaque.
 * Les graves tiennent plus longtemps que les aigus, comme sur l'instrument.
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} freq Fréquence fondamentale (Hz).
 * @param {{ seconds?: number, bright?: number }} [options] Durée et brillance de l'attaque (0..1).
 * @returns {Float32Array} Note normalisée à 0,9.
 */
export function synthEPiano(sampleRate, freq, { seconds = 2.4, bright = 0.5 } = {}) {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const tau = Math.min(2.2, Math.max(0.7, 260 / freq));
  const tine = Math.min(freq * 14, sampleRate * 0.45);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const index = 0.6 + 0.6 * bright + (1.2 + 1.6 * bright) * Math.exp(-t * 9);
    const mod = Math.sin(2 * Math.PI * freq * t);
    const body = Math.sin(2 * Math.PI * freq * t + index * mod);
    const bark = 0.12 * bright * Math.sin(2 * Math.PI * tine * t) * Math.exp(-t * 70);
    const attack = Math.min(1, t / 0.004);
    out[i] = (body * Math.exp(-t / tau) + bark) * attack;
  }
  return seal(out, sampleRate);
}

/** Partiels inharmoniques d'une cymbale ride (Hz) et leur poids. */
const RIDE_PARTIALS = [
  [3150, 1],
  [4230, 0.8],
  [5370, 0.7],
  [6620, 0.55],
  [8010, 0.4],
  [9450, 0.3],
];

/**
 * Ride : « ping » de la baguette sur l'arête (partiels inharmoniques) et lavis de bruit aigu qui
 * s'éteint lentement.
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} [seed] Graine.
 * @returns {Float32Array} Frappe normalisée à 0,9.
 */
export function synthRide(sampleRate, seed = 11) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 1.4);
  const wash = bandpass(noise(n, rng), sampleRate, Math.min(7000, sampleRate * 0.4), 0.6);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    let ping = 0;
    for (const [f, w] of RIDE_PARTIALS) {
      if (f < sampleRate / 2) ping += w * Math.sin(2 * Math.PI * f * t + f);
    }
    out[i] = 0.25 * ping * Math.exp(-t * 9) + wash[i] * Math.exp(-t * 2.6) * 1.4;
  }
  return seal(out, sampleRate);
}

/**
 * Balais : frottement de bruit qui enfle en 25 ms puis retombe, grain médium, peau qui sonne à peine.
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} [seed] Graine.
 * @returns {Float32Array} Frappe normalisée à 0,9.
 */
export function synthBrush(sampleRate, seed = 13) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 0.32);
  const grain = lowpass(bandpass(noise(n, rng), sampleRate, 2400, 0.5), sampleRate, 6000);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const swell = Math.min(1, t / 0.025) * Math.exp(-Math.max(0, t - 0.025) * 16);
    out[i] = grain[i] * swell + 0.15 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 30);
  }
  return seal(out, sampleRate);
}

/** Partiels d'une lame de vibraphone (rapports 1 : 4 : 10), poids et extinction (s). */
const VIBE_PARTIALS = [
  [1, 1, 2.2],
  [4, 0.75, 0.9],
  [10, 0.16, 0.25],
];

/**
 * Vibraphone : lame d'aluminium accordée (partiels 1, 4 et 10), mailloche douce, trémolo du moteur
 * (5,5 Hz). Ses partiels aigus portent la mélodie au-dessus du murmure de la salle.
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} freq Fréquence fondamentale (Hz).
 * @param {{ seconds?: number }} [options] Durée.
 * @returns {Float32Array} Note normalisée à 0,9.
 */
export function synthVibes(sampleRate, freq, { seconds = 2.4 } = {}) {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    let bar = 0;
    for (const [ratio, weight, decay] of VIBE_PARTIALS) {
      if (freq * ratio < sampleRate / 2)
        bar += weight * Math.sin(2 * Math.PI * freq * ratio * t) * Math.exp(-t / decay);
    }
    const tremolo = 1 - 0.22 * (0.5 - 0.5 * Math.cos(2 * Math.PI * 5.5 * t));
    out[i] = bar * tremolo * Math.min(1, t / 0.002);
  }
  return seal(out, sampleRate);
}
