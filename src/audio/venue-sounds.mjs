/**
 * @file    src/audio/venue-sounds.mjs
 * @brief   Sources sonores fixes du lieu : cuisine, bar, toilettes, rue et portes, en audio spatial HRTF.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Faire entendre au client, depuis sa future place, ce qu'il y a autour : la cuisine
 *          derrière sa porte (étouffée quand elle est fermée), le percolateur, les WC, la rue.
 */

import * as THREE from 'three';

import { ROOM_ANCHORS } from '../world/layout.mjs';
import { createRng } from '../world/people/rng.mjs';
import * as STREET from './sfx-street.mjs';
import * as SFX from './sfx.mjs';

/** Positions des sources (repère du restaurant). */
export const SOUND_SPOTS = Object.freeze({
  kitchen: Object.freeze({ x: ROOM_ANCHORS.kitchen.x, y: 1.4, z: -8.2 }),
  wc: Object.freeze({ x: ROOM_ANCHORS.wc.x, y: 1.3, z: -8.3 }),
  bar: Object.freeze({ x: ROOM_ANCHORS.bar.counterX - 0.3, y: 1.2, z: ROOM_ANCHORS.bar.z }),
  island: Object.freeze({ x: 0, y: 1.2, z: -2.6 }),
  street: Object.freeze({ x: ROOM_ANCHORS.entrance.x, y: 1.5, z: 9.5 }),
  entrance: Object.freeze({ x: ROOM_ANCHORS.entrance.x, y: 2.1, z: ROOM_ANCHORS.entrance.z - 0.2 }),
});

/** Événements ponctuels : où, quoi, à quel rythme (s), à quel volume. */
const EVENTS = [
  { spot: 'kitchen', sound: 'clang', every: [2.5, 7], volume: 0.6 },
  { spot: 'bar', sound: 'steam', every: [25, 50], volume: 0.5 },
  { spot: 'bar', sound: 'shaker', every: [20, 45], volume: 0.55 },
  { spot: 'island', sound: 'shaker', every: [35, 70], volume: 0.4 },
  { spot: 'wc', sound: 'flush', every: [40, 75], volume: 0.7 },
  { spot: 'wc', sound: 'dryer', every: [55, 95], volume: 0.55 },
];

/**
 * Crée les sources du lieu, branchées sur l'écouteur existant.
 * @param {{ listener: THREE.AudioListener, parent: THREE.Object3D, getOpenness: (kind: string) => number }} options
 *   Écouteur de la caméra, parent des sources et ouverture des portes (0..1).
 * @returns {{ update: (dt: number) => void, onDoor: (type: string, door: { kind: string, spec: object }) => void }}
 *   Mise à jour par image et réaction aux portes.
 */
export function createVenueSounds({ listener, parent, getOpenness }) {
  const ctx = listener.context;
  const rate = ctx.sampleRate;
  const rng = createRng(77);
  const buffer = (data) => {
    const b = ctx.createBuffer(1, data.length, rate);
    b.copyToChannel(data, 0);
    return b;
  };
  const buffers = {
    hum: buffer(SFX.synthHum(rate)),
    sizzle: buffer(SFX.synthSizzle(rate)),
    street: buffer(STREET.synthStreet(rate)),
    clang: [1, 2, 3].map((s) => buffer(SFX.synthClang(rate, s))),
    steam: [buffer(SFX.synthSteam(rate))],
    shaker: [buffer(SFX.synthShaker(rate))],
    flush: [buffer(SFX.synthFlush(rate))],
    dryer: [buffer(SFX.synthDryer(rate))],
    door: { kitchen: buffer(STREET.synthDoor(rate, 'kitchen')), wc: buffer(STREET.synthDoor(rate, 'wc')) },
    latch: buffer(STREET.synthLatch(rate)),
    bell: buffer(STREET.synthBell(rate)),
  };

  /** Source positionnelle ; `muffle` ajoute un passe-bas piloté par l'ouverture d'une porte. */
  function source(spot, { loop = false, ref = 1.2, rolloff = 1.3, muffle = false } = {}) {
    const audio = new THREE.PositionalAudio(listener);
    audio.panner.panningModel = 'HRTF';
    audio.setRefDistance(ref);
    audio.setRolloffFactor(rolloff);
    audio.setLoop(loop);
    const at = SOUND_SPOTS[spot];
    audio.position.set(at.x, at.y, at.z);
    if (muffle) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      audio.setFilter(filter);
    }
    parent.add(audio);
    return audio;
  }

  /** Lit un tampon une fois à une position, avec une légère variation de hauteur. */
  function oneShot(spot, buf, volume, muffle = false) {
    const audio = source(spot, { muffle });
    audio.setBuffer(buf);
    audio.setVolume(volume);
    audio.setPlaybackRate(0.92 + rng() * 0.16);
    if (muffle) audio.getFilter().frequency.value = 500 + 7000 * getOpenness(spot);
    audio.onEnded = () => {
      audio.isPlaying = false;
      audio.removeFromParent();
      audio.disconnect();
    };
    audio.play();
  }

  // Fonds continus : hotte et plancha en cuisine (étouffés porte fermée), rue devant l'entrée.
  const loops = [
    {
      audio: source('kitchen', { loop: true, ref: 1.5, muffle: true }),
      buf: buffers.hum,
      base: 0.55,
      door: 'kitchen',
    },
    {
      audio: source('kitchen', { loop: true, ref: 1.2, muffle: true }),
      buf: buffers.sizzle,
      base: 0.45,
      door: 'kitchen',
    },
    {
      audio: source('street', { loop: true, ref: 2.5, rolloff: 1, muffle: true }),
      buf: buffers.street,
      base: 0.6,
      door: 'entrance',
    },
  ];
  loops.forEach(({ audio, buf, base }) => {
    audio.setBuffer(buf);
    audio.setVolume(base);
    audio.play(rng() * 2);
  });

  const timers = EVENTS.map((e) => e.every[0] * rng());

  return {
    update(dt) {
      loops.forEach(({ audio, base, door }) => {
        const open = getOpenness(door);
        audio.getFilter().frequency.setTargetAtTime(550 + 8000 * open * open, ctx.currentTime, 0.08);
        audio.setVolume(base * (0.45 + 0.55 * open));
      });
      EVENTS.forEach((event, i) => {
        timers[i] -= dt;
        if (timers[i] > 0) return;
        const [min, max] = event.every;
        timers[i] = min + rng() * (max - min);
        const list = buffers[event.sound];
        const inside = event.spot === 'kitchen' || event.spot === 'wc';
        oneShot(event.spot, list[Math.floor(rng() * list.length)], event.volume, inside);
      });
    },

    onDoor(type, door) {
      if (door.kind === 'entrance') {
        if (type === 'open') oneShot('entrance', buffers.bell, 0.45);
        return;
      }
      if (type === 'open') oneShot(door.kind, buffers.door[door.kind], 0.6);
      else if (door.kind === 'wc') setTimeout(() => oneShot('wc', buffers.latch, 0.6), 650);
    },
  };
}
