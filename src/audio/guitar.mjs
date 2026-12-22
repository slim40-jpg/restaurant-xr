/**
 * @file    src/audio/guitar.mjs
 * @brief   Synthèse d'instruments acoustiques : corde pincée (Karplus-Strong étendu), cajón, réponse
 *          impulsionnelle d'une salle chaleureuse.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Une vraie corde qui vibre plutôt qu'un oscillateur : la note naît d'un bruit filtré qui
 *          circule dans une ligne à retard accordée, et s'éteint comme une corde en nylon.
 *          Fonctions pures (Float32Array), testées en Node.
 */

import { createRng } from '../world/people/rng.mjs';
import { bandpass, lowpass, noise } from './sfx.mjs';

/** Normalise à `peak` et fond les dernières 40 ms (aucun clic quand le tampon s'arrête). */
function seal(data, sampleRate, peak) {
  let max = 1e-9;
  for (let i = 0; i < data.length; i += 1) max = Math.max(max, Math.abs(data[i]));
  const fade = Math.min(data.length, Math.floor(sampleRate * 0.04));
  for (let i = 0; i < data.length; i += 1) {
    const tail = Math.min(1, (data.length - i) / fade);
    data[i] = (data[i] / max) * peak * tail;
  }
  return data;
}

/**
 * Corde pincée. Boucle : retard entier L, moyenne de deux échantillons (½ échantillon, amortit
 * les aigus), passe-tout du premier ordre (fraction de retard : justesse exacte), perte par période
 * réglée pour atteindre −60 dB en `decay` secondes. Excitation : bruit adouci, filtré en peigne
 * selon le point d'attaque (près du chevalet = plus brillant).
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} freq Fréquence fondamentale (Hz).
 * @param {{ seconds?: number, decay?: number, brightness?: number, pick?: number, seed?: number }} [options]
 * @returns {Float32Array} Note normalisée à 0,9.
 */
export function synthPluck(sampleRate, freq, options = {}) {
  const { seconds = 2.5, decay = 2.2, brightness = 0.5, pick = 0.18, seed = 1 } = options;
  const rng = createRng(seed);
  const period = sampleRate / freq;
  const L = Math.max(2, Math.floor(period - 0.5 - 0.1));
  const d = period - 0.5 - L;
  const c = (1 - d) / (1 + d);
  const loss = 10 ** (-3 / (decay * freq));

  const excite = lowpass(noise(L, rng), sampleRate, 1200 + 5200 * brightness);
  const notch = Math.max(1, Math.round(pick * L));
  const shaped = excite.map((v, i) => v - (i >= notch ? excite[i - notch] : 0));
  const mean = shaped.reduce((sum, v) => sum + v, 0) / L;

  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const line = new Float32Array(L + 1);
  for (let i = 0; i < L; i += 1) line[i] = shaped[i] - mean;
  let head = 0;
  let previous = 0;
  let apIn = 0;
  let apOut = 0;
  for (let i = 0; i < n; i += 1) {
    const current = line[head];
    const averaged = 0.5 * (current + previous);
    previous = current;
    const tuned = c * averaged + apIn - c * apOut;
    apIn = averaged;
    apOut = tuned;
    line[head] = tuned * loss;
    head = (head + 1) % L;
    out[i] = current;
  }
  return seal(out, sampleRate, 0.9);
}

/**
 * Cajón : « bass » (frappe au centre, ton grave qui descend) ou « slap » (claque en bord, claire et
 * brève, avec le grésillement des timbres).
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {'bass'|'slap'} kind Type de frappe.
 * @param {number} seed Graine.
 * @returns {Float32Array} Frappe normalisée à 0,9.
 */
export function synthCajon(sampleRate, kind, seed) {
  const rng = createRng(seed);
  const slap = kind === 'slap';
  const n = Math.floor(sampleRate * (slap ? 0.22 : 0.4));
  const out = new Float32Array(n);
  const snare = bandpass(noise(n, rng), sampleRate, slap ? 2600 : 900, slap ? 0.9 : 0.7);
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const pitch = slap ? 210 : 62 + 70 * Math.exp(-t * 30);
    phase += (2 * Math.PI * pitch) / sampleRate;
    const body = Math.sin(phase) * Math.exp(-t * (slap ? 38 : 13));
    const rattle = snare[i] * Math.exp(-t * (slap ? 30 : 60)) * (slap ? 1.6 : 0.35);
    out[i] = (slap ? 0.45 : 1) * body + rattle;
  }
  return seal(out, sampleRate, 0.9);
}

/**
 * Réponse impulsionnelle stéréo d'une salle boisée et garnie (RT60 ≈ 1,1 s) : premières réflexions
 * distinctes, puis queue diffuse dont les aigus meurent plus vite que les graves.
 * @param {number} sampleRate Fréquence d'échantillonnage (celle du contexte : exigée par ConvolverNode).
 * @param {number} [seconds] Durée.
 * @param {number} [seed] Graine.
 * @returns {[Float32Array, Float32Array]} Canaux gauche et droit.
 */
export function synthRoomResponse(sampleRate, seconds = 1.6, seed = 7) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * seconds);
  const reflections = [0.013, 0.019, 0.027, 0.034, 0.041];
  return [0, 1].map((channel) => {
    const data = noise(n, rng);
    for (let i = 0; i < n; i += 1) {
      const t = i / sampleRate;
      data[i] *= Math.exp((-6.9 * t) / 1.1) * Math.min(1, t / 0.012);
    }
    lowpass(data, sampleRate, (i) => 1400 + 6000 * Math.exp((-3 * i) / sampleRate));
    reflections.forEach((delay, k) => {
      const at = Math.floor((delay + channel * 0.0023 * (k % 2 ? 1 : -1) + 0.003) * sampleRate);
      data[at] += (k % 2 === channel ? 0.5 : 0.35) * 0.8 ** k;
    });
    return data;
  });
}
