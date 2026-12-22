/**
 * @file    src/render/daylight.mjs
 * @brief   La lumière de l'heure réservée : plein jour au déjeuner, soirée aux lampes au dîner.
 * @author  Wassim Hajji
 * @date    2026-12-19
 * @role    Le client voit sa table telle qu'elle sera : soleil par la baie et ciel clair à midi,
 *          lampes chaudes et nuit bleutée le soir. Deux réglages complets, fondus en ~1 s quand le
 *          créneau change. Inactif en AR, où l'estimation de lumière WebXR pilote les mêmes lampes.
 */

import * as THREE from 'three';

import { sessionModeOf } from '../xr/session-config.mjs';
import { night } from './time-of-day.mjs';

/** Réglages extrêmes : soirée (0) et plein jour (1). */
export const PRESETS = Object.freeze({
  evening: Object.freeze({
    background: 0x1a1a2e,
    fog: [0x1a120d, 18, 46],
    // Peu de lumière diffuse : ce sont les lampes et les flaques sur les tables qui sculptent
    // la salle, les allées restent dans la pénombre (mesure : scripts/measure-look.mjs).
    ambient: [0xffe2c4, 0.05],
    hemisphere: [0x5d6f8f, 0x2a1a10, 0.12],
    sun: [0x9fb4dc, 0.35, -18, 11, 8],
    lamps: 1.3,
    bloom: 0.6,
    exposure: 1.12,
    environment: 0.16,
  }),
  day: Object.freeze({
    background: 0xbcd2e6,
    fog: [0xe2dfd8, 45, 140],
    ambient: [0xf4f7fb, 0.6],
    hemisphere: [0xe3eefa, 0xa08a70, 1.9],
    sun: [0xfff2df, 1.5, -16, 15, 5],
    lamps: 0.15,
    bloom: 0.06,
    exposure: 0.8,
    environment: 0.75,
  }),
});

/**
 * Part de jour à une heure donnée : 1 jusqu'à 16 h, crépuscule jusqu'à 20 h, puis nuit.
 * @param {number} hour Heure décimale (20,5 = 20 h 30).
 * @returns {number} 0 (nuit) à 1 (plein jour).
 */
export function dayAmount(hour) {
  if (hour < 7) return 0;
  if (hour <= 16) return 1;
  if (hour >= 20) return 0;
  const t = (hour - 16) / 4;
  return 1 - t * t * (3 - 2 * t);
}

const ca = new THREE.Color();
const cb = new THREE.Color();
const mixColor = (target, a, b, t) => target.copy(ca.setHex(a)).lerp(cb.setHex(b), t);
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Crée le contrôleur de lumière.
 * @param {{ scene: THREE.Scene, renderer: object, setBloom?: (strength: number) => void, lights: { ambient: THREE.AmbientLight,
 *   hemisphere: THREE.HemisphereLight, daylight: THREE.DirectionalLight, lamps: THREE.PointLight[] } }} deps
 *   Scène, renderer et lumières de `addLighting`.
 * @returns {{ setHour: (hour: number) => void, amount: () => number, update: (dt: number) => void }}
 *   Contrôleur : `setHour` fixe la cible, `update` fond la lumière vers elle.
 */
export function createDaylight({ scene, renderer, lights, setBloom = () => {} }) {
  const base = lights.lamps.map((lamp) => lamp.intensity);
  let target = 0;
  let current = -1; // force une première application
  scene.background = scene.background ?? new THREE.Color();

  function apply(t) {
    const { evening: e, day: d } = PRESETS;
    mixColor(scene.background, e.background, d.background, t);
    if (scene.fog) {
      mixColor(scene.fog.color, e.fog[0], d.fog[0], t);
      scene.fog.near = mix(e.fog[1], d.fog[1], t);
      scene.fog.far = mix(e.fog[2], d.fog[2], t);
    }
    mixColor(lights.ambient.color, e.ambient[0], d.ambient[0], t);
    lights.ambient.intensity = mix(e.ambient[1], d.ambient[1], t);
    mixColor(lights.hemisphere.color, e.hemisphere[0], d.hemisphere[0], t);
    mixColor(lights.hemisphere.groundColor, e.hemisphere[1], d.hemisphere[1], t);
    lights.hemisphere.intensity = mix(e.hemisphere[2], d.hemisphere[2], t);
    mixColor(lights.daylight.color, e.sun[0], d.sun[0], t);
    lights.daylight.intensity = mix(e.sun[1], d.sun[1], t);
    lights.daylight.position.set(
      mix(e.sun[2], d.sun[2], t),
      mix(e.sun[3], d.sun[3], t),
      mix(e.sun[4], d.sun[4], t)
    );
    const lampScale = mix(e.lamps, d.lamps, t);
    lights.lamps.forEach((lamp, i) => (lamp.intensity = base[i] * lampScale));
    renderer.toneMappingExposure = mix(e.exposure, d.exposure, t);
    setBloom(mix(e.bloom, d.bloom, t));
    scene.environmentIntensity = mix(e.environment, d.environment, t);
    night.value = 1 - t;
    current = t;
  }

  return {
    setHour(hour) {
      target = dayAmount(hour);
      if (current < 0) apply(target);
    },
    amount: () => current,
    update(dt) {
      if (renderer.xr?.isPresenting && sessionModeOf(renderer.xr.getSession?.()) === 'immersive-ar') return;
      // L'environnement PMREM est posé après coup par look.init() : on réimpose l'intensité.
      if (current === target) {
        scene.environmentIntensity = mix(PRESETS.evening.environment, PRESETS.day.environment, current);
        return;
      }
      const step = Math.sign(target - current) * Math.min(Math.abs(target - current), dt * 1.2);
      apply(current + step);
    },
  };
}
