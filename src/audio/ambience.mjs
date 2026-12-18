/**
 * @file    src/audio/ambience.mjs
 * @brief   Ambiance sonore spatialisée et 100 % procédurale : brouhaha par table, tintements, fond de salle.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Le son vient de l'endroit où les gens parlent (panoramique HRTF) : en VR, tourner la
 *          tête fait tourner la salle. Aucun fichier audio : rien à licencier, rien à télécharger.
 */

import * as THREE from 'three';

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

/**
 * Brouhaha de conversation : plusieurs « voix » (bruit filtré sur un formant) modulées au
 * rythme syllabique (4–6 Hz) et par des tours de parole. Bouclable (fondu aux extrémités).
 * @param {number} sampleRate Fréquence d'échantillonnage.
 * @param {number} seconds Durée.
 * @param {number} seed Graine (deux tables ne chantent pas la même boucle).
 * @returns {Float32Array} Échantillons dans [-1, 1].
 */
export function synthBabble(sampleRate, seconds, seed) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  for (let voice = 0; voice < 4; voice += 1) {
    const band = new Float32Array(n);
    for (let i = 0; i < n; i += 1) band[i] = rng() * 2 - 1;
    bandpass(band, sampleRate, 380 + rng() * 900, 2.2);
    bandpass(band, sampleRate, 900 + rng() * 1500, 1.4);
    const rate = 3.8 + rng() * 2.4;
    const phase = rng() * 6.28;
    const turn = 0.15 + rng() * 0.25;
    const turnPhase = rng() * 6.28;
    for (let i = 0; i < n; i += 1) {
      const t = i / sampleRate;
      const syllable = Math.max(0, Math.sin(2 * Math.PI * rate * t + phase + Math.sin(t * 1.3) * 2));
      const speaking = 0.5 + 0.5 * Math.sin(2 * Math.PI * turn * t + turnPhase);
      out[i] += band[i] * syllable * syllable * speaking * speaking;
    }
  }
  let peak = 1e-6;
  for (let i = 0; i < n; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  const fade = Math.floor(sampleRate * 0.25);
  for (let i = 0; i < n; i += 1) {
    const edge = Math.min(1, i / fade, (n - 1 - i) / fade);
    out[i] = (out[i] / peak) * 0.8 * edge;
  }
  return out;
}

/** Tintement de verre ou de couverts : partiels inharmoniques à décroissance rapide. */
export function synthClink(sampleRate, seed) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 0.35);
  const out = new Float32Array(n);
  const base = 2200 + rng() * 2400;
  const partials = [1, 2.32, 4.25, 6.63].map((ratio) => [base * ratio, 0.5 / ratio, 9 + rng() * 10]);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    let s = 0;
    for (const [f, a, decay] of partials) s += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-decay * t * 2);
    out[i] = s * 0.6;
  }
  return out;
}

/**
 * Crée l'ambiance (inactive tant que `start()` n'a pas été appelé par un geste utilisateur).
 * @param {{ camera: THREE.Camera, parent: THREE.Object3D }} options Caméra (porte l'écouteur), parent des sources.
 * @returns {{ start: () => Promise<void>, stop: () => void, playing: () => boolean,
 *   setSources: (points: Array<{ x: number, z: number }>) => void, update: (dt: number) => void }} Ambiance.
 */
export function createAmbience({ camera, parent }) {
  let listener = null;
  let babbleBuffers = [];
  let clinkBuffers = [];
  const sources = [];
  let points = [];
  let clinkTimer = 1;
  let room = null;
  const rng = createRng(4242);

  const toBuffer = (ctx, data) => {
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    return buffer;
  };

  function rebuildSources() {
    sources.splice(0).forEach((audio) => {
      if (audio.isPlaying) audio.stop();
      audio.removeFromParent();
    });
    if (!listener) return;
    points.forEach((point, i) => {
      const audio = new THREE.PositionalAudio(listener);
      audio.setBuffer(babbleBuffers[i % babbleBuffers.length]);
      audio.setLoop(true);
      audio.setRefDistance(1.2);
      audio.setRolloffFactor(1.4);
      audio.setVolume(0.55);
      audio.panner.panningModel = 'HRTF';
      audio.position.set(point.x, 1.2, point.z);
      parent.add(audio);
      audio.play(rng() * 6);
      sources.push(audio);
    });
  }

  return {
    playing: () => Boolean(listener) && listener.context.state === 'running',
    /** Écouteur partagé (créé au premier `start()`), pour brancher d'autres sources. */
    listener: () => listener,

    async start() {
      if (!listener) {
        listener = new THREE.AudioListener();
        camera.add(listener);
        const ctx = listener.context;
        babbleBuffers = [11, 23, 37].map((seed) => toBuffer(ctx, synthBabble(ctx.sampleRate, 7, seed)));
        clinkBuffers = [1, 2, 3, 4, 5].map((seed) => toBuffer(ctx, synthClink(ctx.sampleRate, seed)));
        room = new THREE.Audio(listener);
        room.setBuffer(babbleBuffers[0]);
        room.setLoop(true);
        room.setVolume(0.08);
        room.setFilter(Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' }));
        room.getFilter().frequency.value = 500;
        room.play();
        rebuildSources();
      }
      await listener.context.resume();
    },

    stop() {
      listener?.context.suspend();
    },

    setSources(next) {
      points = next.slice(0, 12); // borne : 12 sources HRTF suffisent, au-delà le coût CPU monte
      rebuildSources();
    },

    update(dt) {
      if (!listener || listener.context.state !== 'running' || points.length === 0) return;
      clinkTimer -= dt;
      if (clinkTimer > 0) return;
      clinkTimer = 0.5 + rng() * 2.2;
      const point = points[Math.floor(rng() * points.length)];
      const clink = new THREE.PositionalAudio(listener);
      clink.setBuffer(clinkBuffers[Math.floor(rng() * clinkBuffers.length)]);
      clink.setRefDistance(0.8);
      clink.setVolume(0.25 + rng() * 0.35);
      clink.setPlaybackRate(0.9 + rng() * 0.25);
      clink.position.set(point.x + (rng() - 0.5) * 0.8, 0.85, point.z + (rng() - 0.5) * 0.8);
      parent.add(clink);
      clink.onEnded = () => {
        clink.isPlaying = false;
        clink.removeFromParent();
        clink.disconnect();
      };
      clink.play();
    },
  };
}
