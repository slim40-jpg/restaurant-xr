/**
 * @file    src/audio/sfx.mjs
 * @brief   Bruitages synthétisés de la salle : primitives (bruit, filtres, partiels), cuisine, bar, WC.
 * @author  Wassim Hajji
 * @date    2026-12-18
 * @role    Fonctions pures `(sampleRate, seed) → Float32Array` : aucun fichier audio, tout est testable.
 */

import { createRng } from '../world/people/rng.mjs';

/**
 * Filtre passe-bande biquadratique (RBJ), appliqué en place.
 * @param {Float32Array} data Signal.
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} freq Fréquence centrale.
 * @param {number} q Facteur de qualité.
 * @returns {Float32Array} Le signal filtré.
 */
export function bandpass(data, sampleRate, freq, q) {
  const w = (2 * Math.PI * freq) / sampleRate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i += 1) {
    const x = data[i];
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = y;
  }
  return data;
}

/** Bruit blanc. */
export function noise(n, rng) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = rng() * 2 - 1;
  return out;
}

/** Passe-bas à un pôle, en place ; `fc` peut être une fonction de l'indice (balayage). */
export function lowpass(data, sampleRate, fc) {
  let y = 0;
  for (let i = 0; i < data.length; i += 1) {
    const f = typeof fc === 'function' ? fc(i) : fc;
    const a = 1 - Math.exp((-2 * Math.PI * f) / sampleRate);
    y += a * (data[i] - y);
    data[i] = y;
  }
  return data;
}

/** Passe-haut à un pôle (signal moins son passe-bas). */
function highpass(data, sampleRate, fc) {
  const low = lowpass(Float32Array.from(data), sampleRate, fc);
  for (let i = 0; i < data.length; i += 1) data[i] -= low[i];
  return data;
}

/** Normalise au crête `peak` et applique un fondu bouclable (fin fondue dans le début). */
export function finish(data, sampleRate, peak = 0.8, loop = false) {
  let max = 1e-6;
  for (let i = 0; i < data.length; i += 1) max = Math.max(max, Math.abs(data[i]));
  for (let i = 0; i < data.length; i += 1) data[i] = (data[i] / max) * peak;
  if (!loop) return data;
  const fade = Math.floor(sampleRate * 0.4);
  const out = data.slice(0, data.length - fade);
  for (let i = 0; i < fade; i += 1)
    out[i] = out[i] * (i / fade) + data[data.length - fade + i] * (1 - i / fade);
  return out;
}

/** Somme de partiels inharmoniques amortis (métal, verre, cloche). */
export function partials(n, sampleRate, list) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    for (const [f, a, d] of list) out[i] += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-d * t);
  }
  return out;
}

/** Ronronnement de cuisine : hotte (bruit grave) et secteur 50 Hz, bouclable. */
export function synthHum(sampleRate, seconds = 4, seed = 1) {
  const n = Math.floor(sampleRate * seconds);
  const out = lowpass(noise(n, createRng(seed)), sampleRate, 260);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    out[i] = out[i] * 3 + 0.05 * Math.sin(2 * Math.PI * 100 * t) + 0.03 * Math.sin(2 * Math.PI * 150 * t);
  }
  return finish(out, sampleRate, 0.7, true);
}

/** Friture et plancha : souffle aigu crépitant, bouclable. */
export function synthSizzle(sampleRate, seconds = 5, seed = 2) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * seconds);
  const out = highpass(noise(n, rng), sampleRate, 2600);
  for (let i = 0; i < n; i += 1) {
    const crackle = rng() < 0.0016 ? (rng() * 2 - 1) * 6 : 0;
    out[i] = out[i] * (0.55 + 0.45 * Math.sin(i / sampleRate)) + crackle;
  }
  return finish(highpass(out, sampleRate, 900), sampleRate, 0.6, true);
}

/** Casserole ou plaque qui tinte. */
export function synthClang(sampleRate, seed = 3) {
  const rng = createRng(seed);
  const base = 280 + rng() * 420;
  const n = Math.floor(sampleRate * 1.2);
  const out = partials(n, sampleRate, [
    [base, 0.6, 5],
    [base * 2.76, 0.35, 7],
    [base * 5.4, 0.2, 10],
    [base * 8.93, 0.1, 14],
  ]);
  const hit = noise(Math.floor(sampleRate * 0.02), rng);
  hit.forEach((v, i) => (out[i] += v * (1 - i / hit.length)));
  return finish(out, sampleRate, 0.7);
}

/** Buse vapeur du percolateur : souffle aigu qui gargouille. */
export function synthSteam(sampleRate, seed = 4) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 2.8);
  const out = bandpass(noise(n, rng), sampleRate, 4200, 0.6);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.15) * Math.min(1, (2.8 - t) / 0.4);
    out[i] *= env * (0.75 + 0.25 * Math.sin(2 * Math.PI * (9 + Math.sin(t * 3)) * t));
  }
  return finish(out, sampleRate, 0.55);
}

/** Shaker à cocktail : salves de glace au rythme du poignet. */
export function synthShaker(sampleRate, seed = 5) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 2.2);
  const out = new Float32Array(n);
  for (let k = 0; k < 15; k += 1) {
    const start = Math.floor((k / 7) * sampleRate);
    for (let i = 0; i < sampleRate * 0.09 && start + i < n; i += 1) {
      out[start + i] += (rng() * 2 - 1) * Math.exp(-i / (sampleRate * 0.025)) * (rng() < 0.08 ? 3 : 1);
    }
  }
  return finish(bandpass(out, sampleRate, 3800, 0.9), sampleRate, 0.55);
}

/** Chasse d'eau : remous grave qui enfle puis se vide. */
export function synthFlush(sampleRate, seed = 6) {
  const n = Math.floor(sampleRate * 4.5);
  const out = lowpass(noise(n, createRng(seed)), sampleRate, (i) => 1400 - (i / n) * 1100);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    out[i] *= Math.min(1, t / 0.3) * Math.exp(-Math.max(0, t - 1.2) * 0.9) * (0.7 + 0.3 * Math.sin(t * 37));
  }
  return finish(out, sampleRate, 0.6);
}

/** Sèche-mains : souffle large et moteur. */
export function synthDryer(sampleRate, seed = 7) {
  const n = Math.floor(sampleRate * 4);
  const out = bandpass(noise(n, createRng(seed)), sampleRate, 1500, 0.5);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.25) * Math.min(1, (4 - t) / 0.5);
    out[i] = (out[i] + 0.1 * Math.sin(2 * Math.PI * 190 * t)) * env;
  }
  return finish(out, sampleRate, 0.5);
}
