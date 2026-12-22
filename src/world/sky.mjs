/**
 * @file    src/world/sky.mjs
 * @brief   Ciel de l'heure réservée : bleu de midi, nuit étoilée avec halo orangé de la ville et lune.
 * @author  Wassim Hajji — Monde 3D
 * @date    2026-12-22
 * @role    Remplace l'aplat de couleur derrière les vitres. Dôme peint par un shader TSL (dégradé,
 *          pollution lumineuse à l'horizon, étoiles par hachage de direction), fondu jour/nuit par
 *          l'uniform `night`. La lune est dans l'azimut du clair de lune de core/scene.mjs :
 *          ombres portées et astre visible viennent du même côté.
 */

import * as THREE from 'three/webgpu';
import {
  clamp,
  color,
  float,
  floor,
  hash,
  mix,
  normalize,
  positionLocal,
  smoothstep,
  step,
  uv,
} from 'three/tsl';

import { night } from '../render/time-of-day.mjs';

/** Sous la portée de la caméra (FAR = 100 m). */
export const SKY_RADIUS = 90;
export const SKY = Object.freeze({
  day: Object.freeze({ zenith: 0x5a8ccc, horizon: 0xd8e3ec }),
  night: Object.freeze({ zenith: 0x050914, horizon: 0x1b1a2a, cityGlow: 0x5c3520 }),
});
/** Même azimut que le clair de lune (core/scene.mjs), plus haut : visible des tables de la baie. */
export const MOON_DIRECTION = Object.freeze([-18, 25, 8]);

/** Disque additif au dégradé radial, visible la nuit seulement. */
function nightDisc(radius, hex, strength, falloff) {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.blending = THREE.AdditiveBlending;
  const edge = clamp(float(1).sub(uv().sub(0.5).length().mul(2)), 0, 1);
  material.colorNode = color(hex).mul(edge.pow(falloff)).mul(strength).mul(night);
  return new THREE.Mesh(new THREE.CircleGeometry(radius, 40), material);
}

/**
 * Crée le ciel.
 * @returns {THREE.Group} Dôme, lune et son halo.
 */
export function createSky() {
  const group = new THREE.Group();
  group.name = 'sky';
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const direction = normalize(positionLocal);
  const up = direction.y.max(0);
  const day = mix(color(SKY.day.horizon), color(SKY.day.zenith), smoothstep(0, 0.5, up));
  const glow = color(SKY.night.cityGlow).mul(float(1).sub(smoothstep(0, 0.2, up)));
  const cell = floor(direction.mul(700));
  const twinkle = hash(cell.x.add(cell.y.mul(57.1)).add(cell.z.mul(113.3)));
  const stars = step(0.9982, twinkle)
    .mul(smoothstep(0.1, 0.35, up))
    .mul(0.85);
  const evening = mix(color(SKY.night.horizon), color(SKY.night.zenith), smoothstep(0, 0.45, up))
    .add(glow)
    .add(stars);
  material.colorNode = mix(day, evening, night);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 40, 20), material);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  group.add(dome);

  const toward = new THREE.Vector3(...MOON_DIRECTION).normalize().multiplyScalar(SKY_RADIUS - 4);
  const moon = nightDisc(2.6, 0xf4efdf, 2.2, 0.15);
  const halo = nightDisc(11, 0x8f9cc4, 0.35, 2.4);
  for (const disc of [halo, moon]) {
    disc.position.copy(toward);
    disc.lookAt(0, 0, 0);
    disc.renderOrder = -1;
    group.add(disc);
  }
  return group;
}
