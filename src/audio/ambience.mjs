/**
 * @file    src/audio/ambience.mjs
 * @brief   Ambiance sonore spatialisée et 100 % procédurale : murmure par table, tintements, fond de salle,
 *          limiteur général.
 * @author  Hazem Bellili — Intégration assets / UI
 * @date    2026-12-18
 * @role    Le son vient de l'endroit où les gens parlent (panoramique HRTF) : en VR, tourner la
 *          tête fait tourner la salle. Aucun fichier audio : rien à licencier, rien à télécharger.
 */

import * as THREE from 'three';

import { createRng } from '../world/people/rng.mjs';
import { synthMurmur } from './voices.mjs';

/** Fréquence des boucles de murmure : la voix lointaine s'arrête vers 3 kHz, 16 kHz suffisent. */
const MURMUR_RATE = 16000;

/**
 * Tintement de verre ou de couverts : partiels inharmoniques à décroissance rapide, attaque de 2 ms
 * (pas de clic) et aucun partiel au-delà de 0,45 × la fréquence d'échantillonnage (pas de repliement).
 */
export function synthClink(sampleRate, seed) {
  const rng = createRng(seed);
  const n = Math.floor(sampleRate * 0.35);
  const out = new Float32Array(n);
  const base = 1600 + rng() * 1400;
  const partials = [1, 2.32, 4.25, 6.63]
    .map((ratio) => [base * ratio, 0.5 / ratio ** 1.5, 9 + rng() * 10])
    .filter(([f]) => f < 0.45 * sampleRate);
  const attack = 0.002 * sampleRate;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    let s = 0;
    for (const [f, a, decay] of partials) s += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-decay * t * 2);
    out[i] = s * 0.6 * Math.min(1, i / attack);
  }
  return out;
}

/** Limiteur doux en sortie : aucun cumul (salle pleine + musique + cuisine) ne peut saturer. */
function createLimiter(ctx) {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  return limiter;
}

/** Niveaux des tablées et du fond de salle, calés à la mesure au siège T13 (voir PROGRESS.md). */
const TABLE_VOLUME = 0.18;
const ROOM_VOLUME = 0.07;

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

  const toBuffer = (ctx, data, rate = ctx.sampleRate) => {
    const buffer = ctx.createBuffer(1, data.length, rate);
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
      // Référence à 2,4 m : une tablée voisine ne couvre jamais la musique, le reste de la salle
      // décroît comme avant.
      audio.setRefDistance(2.4);
      audio.setRolloffFactor(1.4);
      audio.setVolume(TABLE_VOLUME);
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
        listener.setFilter(createLimiter(ctx));
        const murmur = (seed) => toBuffer(ctx, synthMurmur(MURMUR_RATE, 7, seed), MURMUR_RATE);
        babbleBuffers = [11, 23, 37].map(murmur);
        clinkBuffers = [1, 2, 3, 4, 5].map((seed) => toBuffer(ctx, synthClink(ctx.sampleRate, seed)));
        // Fond de salle : les tablées lointaines, une conversation à part, discrète et sans grave.
        room = new THREE.Audio(listener);
        room.setBuffer(murmur(53));
        room.setLoop(true);
        room.setVolume(ROOM_VOLUME);
        const band = ['highpass', 'lowpass'].map((type) => Object.assign(ctx.createBiquadFilter(), { type }));
        band[0].frequency.value = 180;
        band[1].frequency.value = 1600;
        room.setFilters(band);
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
      clinkTimer = 1.5 + rng() * 3.5;
      const point = points[Math.floor(rng() * points.length)];
      const clink = new THREE.PositionalAudio(listener);
      clink.setBuffer(clinkBuffers[Math.floor(rng() * clinkBuffers.length)]);
      clink.setRefDistance(0.8);
      clink.setVolume(0.08 + rng() * 0.12);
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
