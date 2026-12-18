/**
 * @file    src/audio/music.mjs
 * @brief   Musique de fond générative : trio jazz feutré (piano électrique, contrebasse, balais, ride).
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Jouée en direct par WebAudio, jamais deux fois identique, sans aucun fichier ni droit
 *          d'auteur. Grille II-V-I en ré mineur / do majeur, croches swinguées à 84 BPM.
 */

import { createRng } from '../world/people/rng.mjs';

/** Note MIDI → fréquence. */
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Grille de 8 mesures : fondamentale de basse et voicing sans fondamentale (MIDI). */
export const CHART = Object.freeze([
  { root: 38, chord: [53, 57, 60, 64] }, // Dm9
  { root: 43, chord: [53, 59, 64, 69] }, // G13
  { root: 36, chord: [52, 55, 59, 62] }, // Cmaj9
  { root: 45, chord: [55, 61, 65, 70] }, // A7(b9)
  { root: 41, chord: [52, 57, 60, 67] }, // Fmaj9
  { root: 40, chord: [50, 55, 59, 62] }, // Em7
  { root: 38, chord: [53, 57, 60, 64] }, // Dm9
  { root: 43, chord: [53, 57, 60, 65] }, // G7sus
]);

const BPM = 84;
const BEAT = 60 / BPM;
const SWING = 0.62; // la croche « longue » occupe 62 % du temps

/**
 * Crée le lecteur.
 * @param {{ context: AudioContext, destination: AudioNode, volume?: number }} options Contexte et sortie.
 * @returns {{ start: () => void, stop: () => void, playing: () => boolean,
 *   setVolume: (v: number) => void }} Lecteur.
 */
export function createMusic({ context: ctx, destination, volume = 0.16 }) {
  const rng = createRng(1957);
  const master = ctx.createGain();
  master.gain.value = 0;
  const tone = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
  tone.frequency.value = 6500;
  // Petite pièce : un écho court et une réinjection douce donnent l'air d'un vrai lieu.
  const delay = ctx.createDelay(0.5);
  delay.delayTime.value = 0.11;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  master.connect(tone).connect(destination);
  master.connect(delay).connect(feedback).connect(delay);
  delay.connect(wet).connect(tone);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, data) => (data[i] = rng() * 2 - 1));

  let timer = null;
  let step = 0;
  let nextTime = 0;
  let target = volume;

  /** Note de piano électrique : modulation de fréquence dont l'indice décroît (attaque « tine »). */
  function piano(midi, when, length, gain) {
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const amp = ctx.createGain();
    carrier.frequency.value = mod.frequency.value = hz(midi);
    modGain.gain.setValueAtTime(hz(midi) * 1.6, when);
    modGain.gain.exponentialRampToValueAtTime(hz(midi) * 0.08, when + 0.6);
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(gain, when + 0.006);
    amp.gain.exponentialRampToValueAtTime(gain * 0.35, when + 0.5);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + length + 0.4);
    mod.connect(modGain).connect(carrier.frequency);
    carrier.connect(amp).connect(master);
    [carrier, mod].forEach((o) => {
      o.start(when);
      o.stop(when + length + 0.5);
    });
  }

  /** Contrebasse : triangle filtré, attaque pincée. */
  function bass(midi, when) {
    const osc = Object.assign(ctx.createOscillator(), { type: 'triangle' });
    const filter = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
    filter.frequency.value = 520;
    const amp = ctx.createGain();
    osc.frequency.value = hz(midi);
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(0.5, when + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + BEAT * 0.95);
    osc.connect(filter).connect(amp).connect(master);
    osc.start(when);
    osc.stop(when + BEAT);
  }

  /** Percussion à base de bruit filtré (ride, balais, charleston). */
  function hit(when, { freq, q = 1, gain, decay, attack = 0.002 }) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = Object.assign(ctx.createBiquadFilter(), { type: 'bandpass' });
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(gain, when + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
    src.connect(filter).connect(amp).connect(master);
    src.start(when, rng() * 0.5);
    src.stop(when + attack + decay + 0.05);
  }

  /** Programme une croche : grille, basse marchante, comping, batterie, phrase de vibraphone. */
  function schedule(index, when) {
    const bar = Math.floor(index / 8) % CHART.length;
    const eighth = index % 8;
    const beat = eighth / 2;
    const { root, chord } = CHART[bar];
    const next = CHART[(bar + 1) % CHART.length].root;

    if (eighth % 2 === 0) {
      const walk = [root, root + 7, root + (rng() < 0.5 ? 3 : 4), next + (rng() < 0.5 ? 1 : -1)];
      bass(walk[beat], when);
      hit(when, { freq: 7800, q: 2, gain: 0.05, decay: 0.45 });
      if (beat === 1 || beat === 3) hit(when, { freq: 2200, q: 0.7, gain: 0.07, decay: 0.16, attack: 0.03 });
    } else if (beat === 1.5 || beat === 3.5) {
      hit(when, { freq: 7800, q: 2, gain: 0.03, decay: 0.2 });
    }
    // Comping : accord au premier temps, anticipation aléatoire sur le « et » de 2 ou de 4.
    if (eighth === 0 || ((eighth === 3 || eighth === 7) && rng() < 0.35)) {
      chord.forEach((m, k) => piano(m, when + k * 0.008, eighth === 0 ? BEAT * 1.8 : BEAT * 0.6, 0.05));
    }
    // Vibraphone discret un chorus sur deux : notes de l'accord une octave au-dessus.
    if (Math.floor(index / 64) % 2 === 1 && rng() < 0.42) {
      piano(chord[Math.floor(rng() * chord.length)] + 12, when, BEAT * 0.5, 0.035);
    }
  }

  function tick() {
    while (nextTime < ctx.currentTime + 0.15) {
      schedule(step, nextTime);
      nextTime += (step % 2 === 0 ? SWING : 1 - SWING) * BEAT;
      step += 1;
    }
  }

  return {
    start() {
      if (timer) return;
      nextTime = ctx.currentTime + 0.1;
      master.gain.setTargetAtTime(target, ctx.currentTime, 0.8);
      timer = setInterval(tick, 30);
    },
    stop() {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    },
    playing: () => timer !== null,
    setVolume(v) {
      target = v;
      if (timer) master.gain.setTargetAtTime(v, ctx.currentTime, 0.3);
    },
  };
}
