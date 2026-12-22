/**
 * @file    src/audio/music.mjs
 * @brief   Musique de fond générative selon l'heure : guitare calme au déjeuner, trio de jazz le soir
 *          (piano électrique, contrebasse, balais et ride), dans la réverbération de la salle.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Jouée en direct par WebAudio à partir de notes synthétisées (guitar.mjs, keys.mjs) et de
 *          partitions génératives (score.mjs, jazz-score.mjs) : aucun fichier, aucun droit d'auteur.
 *          Ordonnanceur à anticipation, une mesure à la fois ; le style change à la barre de mesure.
 */

import { synthPluck, synthRoomResponse } from './guitar.mjs';
import { JAZZ_EIGHTH, jazzBarPlan } from './jazz-score.mjs';
import { synthBrush, synthEPiano, synthRide, synthVibes } from './keys.mjs';
import { EIGHTH, barPlan, hz } from './score.mjs';

/** Les notes s'arrêtent bien avant 16 kHz : 32 kHz suffisent et coûtent un tiers de moins. */
const MAX_RATE = 32000;

/** Les deux styles : durée d'une croche, partition, part de réverbération, niveau (mesuré, voir audio-mix). */
export const STYLES = Object.freeze({
  day: Object.freeze({ eighth: EIGHTH, plan: barPlan, wet: 0.4, level: 1 }),
  night: Object.freeze({ eighth: JAZZ_EIGHTH, plan: jazzBarPlan, wet: 0.26, level: 0.42 }),
});

/** Timbre par voix : durée, extinction, brillance, point d'attaque (cordes) ou attaque (piano). */
const TIMBRES = {
  guitar: { seconds: 2.8, decay: 2.8, brightness: 0.35, pick: 0.22 },
  melody: { seconds: 2.6, decay: 3, brightness: 0.48, pick: 0.15 },
  bass: { seconds: 1.8, decay: 1.4, brightness: 0.12, pick: 0.32 },
  keys: { seconds: 2.4, bright: 0.6 },
  lead: { seconds: 2.4 },
};

/** Synthèse d'une note ou d'une frappe, selon la voix. */
function render(rate, event) {
  if (event.voice === 'ride') return synthRide(rate);
  if (event.voice === 'brush') return synthBrush(rate);
  const freq = hz(event.midi);
  const timbre = TIMBRES[event.voice];
  if (event.voice === 'keys') return synthEPiano(rate, freq, timbre);
  if (event.voice === 'lead') return synthVibes(rate, freq, timbre);
  return synthPluck(rate, freq, { ...timbre, seed: event.midi });
}

/**
 * Crée le lecteur.
 * @param {{ context: AudioContext, destination: AudioNode, volume?: number, style?: () => 'day'|'night' }}
 *   options Contexte, sortie et style voulu (lu à chaque mesure ; le jour par défaut).
 * @returns {{ start: () => void, stop: () => void, playing: () => boolean, style: () => string,
 *   setVolume: (v: number) => void }} Lecteur.
 */
export function createMusic({ context: ctx, destination, volume = 0.75, style = () => 'day' }) {
  const rate = Math.min(ctx.sampleRate, MAX_RATE);
  const buffers = new Map();
  function filter(type, frequency, gain = 0, Q = 1) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    [node.frequency.value, node.gain.value, node.Q.value] = [frequency, gain, Q];
    return node;
  }

  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(destination);

  // Corps des instruments : rien sous 70 Hz, bois vers 110 Hz, présence vers 2,8 kHz.
  const body = [filter('highpass', 70), filter('peaking', 110, 3), filter('peaking', 2800, 2.5, 0.8)];
  body.reduce((a, b) => a.connect(b)).connect(master);
  const lowpassBass = filter('lowpass', 900);
  lowpassBass.connect(master);

  const reverb = ctx.createConvolver();
  const response = synthRoomResponse(ctx.sampleRate);
  reverb.buffer = ctx.createBuffer(2, response[0].length, ctx.sampleRate);
  response.forEach((data, channel) => reverb.buffer.copyToChannel(data, channel));
  const wet = ctx.createGain();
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
  // Placement du trio comme sur une petite scène : piano à gauche, ride à droite, basse au centre.
  const buses = {
    guitar: bus(body[0], -0.2, 0.3),
    melody: bus(body[0], 0.15, 0.4),
    bass: bus(lowpassBass, 0, 0.08),
    keys: bus(body[0], -0.3, 0.24),
    lead: bus(body[0], 0.1, 0.3),
    ride: bus(master, 0.35, 0.12),
    brush: bus(master, 0.15, 0.1),
  };

  function sample(event) {
    const key = event.kind ?? `${event.voice}:${event.midi}`;
    if (!buffers.has(key)) {
      const data = render(rate, event);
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
  function play(event, barStart, eighth) {
    const when = barStart + event.at * eighth + wobble() * 0.006;
    const src = ctx.createBufferSource();
    src.buffer = sample(event);
    const amp = ctx.createGain();
    amp.gain.value = event.gain * STYLES[current].level * (1 + wobble() * 0.08);
    const end = when + event.length * eighth;
    amp.gain.setTargetAtTime(0, end, event.voice === 'melody' || event.voice === 'lead' ? 0.12 : 0.07);
    src.connect(amp).connect(buses[event.voice]);
    src.start(Math.max(when, ctx.currentTime));
    src.stop(Math.min(end + 0.6, when + src.buffer.duration));
    src.onended = () => amp.disconnect();
  }

  let timer = null;
  let bar = 0;
  let nextBar = 0;
  let target = volume;
  let current = null;

  function tick() {
    while (nextBar < ctx.currentTime + 0.5) {
      const wanted = STYLES[style()] ? style() : 'day';
      if (wanted !== current) {
        // Changement d'heure : la partition repart du début, la salle réverbère un peu plus ou moins.
        current = wanted;
        bar = 0;
        wet.gain.setTargetAtTime(STYLES[current].wet, nextBar, 0.5);
      }
      const { eighth, plan } = STYLES[current];
      for (const event of plan(bar).events) play(event, nextBar, eighth);
      nextBar += eighth * 8;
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
    style: () => current ?? 'day',
    setVolume(v) {
      target = v;
      if (timer) master.gain.setTargetAtTime(v, ctx.currentTime, 0.3);
    },
  };
}
