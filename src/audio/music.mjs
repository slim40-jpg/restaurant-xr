/**
 * @file    src/audio/music.mjs
 * @brief   Musique de fond générative : guitare espagnole en nylon, basse acoustique, cajón feutré,
 *          dans la réverbération d'une salle chaleureuse.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Jouée en direct par WebAudio à partir de cordes synthétisées (guitar.mjs) et d'une
 *          partition générative (score.mjs) : aucun fichier, aucun droit d'auteur, hors ligne.
 *          Ordonnanceur à anticipation, une mesure à la fois, sur l'horloge audio.
 */

import { synthCajon, synthPluck, synthRoomResponse } from './guitar.mjs';
import { EIGHTH, barPlan, hz } from './score.mjs';

const BAR = EIGHTH * 8;
/** Les cordes s'arrêtent bien avant 16 kHz : 32 kHz suffisent et coûtent un tiers de moins. */
const MAX_RATE = 32000;
/** Timbre par voix : durée, extinction, brillance, point d'attaque. */
const TIMBRES = {
  guitar: { seconds: 2.6, decay: 2.4, brightness: 0.45, pick: 0.2 },
  melody: { seconds: 2.2, decay: 2.8, brightness: 0.62, pick: 0.13 },
  bass: { seconds: 1.8, decay: 1.6, brightness: 0.15, pick: 0.3 },
};

/**
 * Crée le lecteur.
 * @param {{ context: AudioContext, destination: AudioNode, volume?: number }} options Contexte et sortie.
 * @returns {{ start: () => void, stop: () => void, playing: () => boolean,
 *   setVolume: (v: number) => void }} Lecteur.
 */
export function createMusic({ context: ctx, destination, volume = 0.75 }) {
  const rate = Math.min(ctx.sampleRate, MAX_RATE);
  const buffers = new Map();
  const node = (factory, props = {}) => Object.assign(factory.call(ctx), props);

  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(destination);

  // Corps de la guitare : grave boisé vers 110 Hz, présence vers 2,8 kHz, rien sous 70 Hz.
  const body = [
    node(ctx.createBiquadFilter, { type: 'highpass' }),
    node(ctx.createBiquadFilter, { type: 'peaking' }),
    node(ctx.createBiquadFilter, { type: 'peaking' }),
  ];
  body[0].frequency.value = 70;
  [body[1].frequency.value, body[1].gain.value, body[1].Q.value] = [110, 3, 1];
  [body[2].frequency.value, body[2].gain.value, body[2].Q.value] = [2800, 2.5, 0.8];
  body.reduce((a, b) => a.connect(b)).connect(master);

  const lowpassBass = node(ctx.createBiquadFilter, { type: 'lowpass' });
  lowpassBass.frequency.value = 900;
  lowpassBass.connect(master);

  const reverb = ctx.createConvolver();
  const response = synthRoomResponse(ctx.sampleRate);
  reverb.buffer = ctx.createBuffer(2, response[0].length, ctx.sampleRate);
  response.forEach((data, channel) => reverb.buffer.copyToChannel(data, channel));
  const wet = node(ctx.createGain);
  wet.gain.value = 0.32;
  reverb.connect(wet).connect(master);

  /** Bus d'une voix : panoramique, puis sortie sèche et envoi vers la réverbération. */
  function bus(output, pan, send) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    const toReverb = ctx.createGain();
    toReverb.gain.value = send;
    panner.connect(output);
    panner.connect(toReverb).connect(reverb);
    return panner;
  }
  const buses = {
    guitar: bus(body[0], -0.2, 0.28),
    melody: bus(body[0], 0.15, 0.36),
    bass: bus(lowpassBass, 0, 0.08),
    cajon: bus(master, 0.25, 0.16),
  };

  function sample(event) {
    const key = event.voice === 'cajon' ? `cajon:${event.kind}` : `${event.voice}:${event.midi}`;
    if (!buffers.has(key)) {
      const data =
        event.voice === 'cajon'
          ? synthCajon(rate, event.kind, event.kind === 'slap' ? 3 : 5)
          : synthPluck(rate, hz(event.midi), { ...TIMBRES[event.voice], seed: event.midi });
      const buffer = ctx.createBuffer(1, data.length, rate);
      buffer.copyToChannel(data, 0);
      buffers.set(key, buffer);
    }
    return buffers.get(key);
  }

  let jitter = 0x9e3779b9;
  /** Petit écart pseudo-aléatoire dans [-1, 1] (humanisation, sans état partagé avec le monde). */
  const wobble = () => {
    jitter = (jitter * 1664525 + 1013904223) >>> 0;
    return jitter / 2 ** 31 - 1;
  };

  /** Joue un événement ; la note est étouffée à la fin de sa durée (pas de résonance qui bave). */
  function play(event, barStart) {
    const when = barStart + event.at * EIGHTH + wobble() * 0.006;
    const src = ctx.createBufferSource();
    src.buffer = sample(event);
    const amp = ctx.createGain();
    amp.gain.value = event.gain * (1 + wobble() * 0.08);
    const end = when + event.length * EIGHTH;
    amp.gain.setTargetAtTime(0, end, event.voice === 'melody' ? 0.12 : 0.07);
    src.connect(amp).connect(buses[event.voice]);
    src.start(Math.max(when, ctx.currentTime));
    src.stop(Math.min(end + 0.6, when + src.buffer.duration));
    src.onended = () => amp.disconnect();
  }

  let timer = null;
  let bar = 0;
  let nextBar = 0;
  let target = volume;

  function tick() {
    while (nextBar < ctx.currentTime + 0.5) {
      for (const event of barPlan(bar).events) play(event, nextBar);
      nextBar += BAR;
      bar += 1;
    }
  }

  return {
    start() {
      if (timer) return;
      nextBar = ctx.currentTime + 0.15;
      master.gain.setTargetAtTime(target, ctx.currentTime, 0.8);
      tick();
      timer = setInterval(tick, 120);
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
