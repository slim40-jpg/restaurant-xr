/**
 * @file    src/audio/sfx-street.mjs
 * @brief   Bruitages du passage : rue du soir, portes qui s'ouvrent, pêne, clochette d'entrée.
 * @author  Wassim Hajji
 * @date    2026-12-18
 * @role    Fonctions pures `(sampleRate, …) → Float32Array`, comme sfx.mjs dont elles réutilisent les primitives.
 */

import { createRng } from '../world/people/rng.mjs';
import { finish, lowpass, noise, partials } from './sfx.mjs';

/**
 * Rue du soir : léger fond de ville et deux voitures qui passent, bouclable. Le fond reste discret
 * (un grondement continu se lit comme du bruit, pas comme une rue) et rien sous 90 Hz.
 */
export function synthStreet(sampleRate, seconds = 12, seed = 8) {
  const n = Math.floor(sampleRate * seconds);
  const out = lowpass(noise(n, createRng(seed)), sampleRate, 180);
  const car = lowpass(
    noise(n, createRng(seed + 1)),
    sampleRate,
    (i) => 500 + 300 * Math.sin((i / n) * Math.PI * 4)
  );
  for (let i = 0; i < n; i += 1) {
    const t = i / seconds / sampleRate;
    const pass = Math.exp(-(((t - 0.3) * 9) ** 2)) + 0.7 * Math.exp(-(((t - 0.75) * 7) ** 2));
    out[i] = out[i] * 1.2 + car[i] * pass * 3;
  }
  const rumble = lowpass(Float32Array.from(out), sampleRate, 90);
  for (let i = 0; i < n; i += 1) out[i] -= rumble[i];
  return finish(out, sampleRate, 0.6, true);
}

/** Porte qui s'ouvre : souffle d'air, et grincement pour la porte des WC. */
export function synthDoor(sampleRate, kind = 'kitchen', seed = 9) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 0.9);
  const out = lowpass(noise(n, rng), sampleRate, (i) => 300 + 1200 * (i / n));
  for (let i = 0; i < n; i += 1) out[i] *= Math.sin((Math.PI * i) / n) * 0.6;
  if (kind === 'wc') {
    let phase = 0;
    for (let i = 0; i < n; i += 1) {
      const t = i / sampleRate;
      phase += (2 * Math.PI * (420 + 160 * Math.sin(t * 7) + (rng() - 0.5) * 60)) / sampleRate;
      out[i] += 0.25 * Math.sin(phase) * Math.sin((Math.PI * i) / n) * (rng() < 0.7 ? 1 : 0.3);
    }
  }
  return finish(out, sampleRate, 0.5);
}

/** Pêne qui retombe : clic sec et choc sourd du vantail. */
export function synthLatch(sampleRate) {
  const n = Math.floor(sampleRate * 0.25);
  const out = partials(n, sampleRate, [
    [1250, 0.5, 60],
    [2900, 0.25, 90],
    [85, 0.8, 22],
  ]);
  return finish(out, sampleRate, 0.6);
}

/** Clochette de porte d'entrée : deux tintements de laiton. */
export function synthBell(sampleRate) {
  const n = Math.floor(sampleRate * 1.8);
  const out = new Float32Array(n);
  [0, 0.16].forEach((at, k) => {
    const strike = partials(n, sampleRate, [
      [1980, 0.5, 3.2],
      [4750, 0.3, 5],
      [8120, 0.12, 8],
    ]);
    const offset = Math.floor(at * sampleRate);
    for (let i = 0; i + offset < n; i += 1) out[i + offset] += strike[i] * (k ? 0.7 : 1);
  });
  return finish(out, sampleRate, 0.5);
}
