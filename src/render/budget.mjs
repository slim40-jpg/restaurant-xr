/**
 * @file    src/render/budget.mjs
 * @brief   Budget de rendu : ombres portées réservées aux objets qui en font, carte d'ombre rafraîchie à 10 Hz.
 * @author  Wassim Hajji — Rendu
 * @date    2026-12-22
 * @role    La salle compte ~2 700 maillages dont un millier projetaient une ombre (couverts, feuilles,
 *          huîtres) : la carte d'ombre redessinait toute la vaisselle à chaque image. Les petits objets
 *          ne portent plus d'ombre visible, la carte n'est redessinée que 10 fois par seconde, et le
 *          temps gagné paie l'occlusion ambiante (render/look.mjs).
 */

import * as THREE from 'three/webgpu';

/** En dessous de ce rayon englobant (m), l'ombre portée est invisible à hauteur d'œil. */
export const MIN_CASTER_RADIUS = 0.16;
/** Fréquence de la carte d'ombre : les convives bougent lentement, 10 Hz ne se voit pas. */
export const SHADOW_HZ = 10;

const scale = new THREE.Vector3();
const position = new THREE.Vector3();
const rotation = new THREE.Quaternion();

/**
 * Retire l'ombre portée des maillages trop petits pour en montrer une.
 * @param {THREE.Object3D} root Racine parcourue (la scène).
 * @param {number} [minRadius] Rayon englobant minimal, échelle du monde comprise.
 * @returns {{ kept: number, pruned: number }} Compte des maillages gardés et allégés.
 */
export function pruneShadowCasters(root, minRadius = MIN_CASTER_RADIUS) {
  const counts = { kept: 0, pruned: 0 };
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!object.isMesh || !object.castShadow || object.isSkinnedMesh) return;
    const geometry = object.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    object.matrixWorld.decompose(position, rotation, scale);
    const radius = geometry.boundingSphere.radius * Math.max(scale.x, scale.y, scale.z);
    if (radius < minRadius) {
      object.castShadow = false;
      counts.pruned += 1;
    } else counts.kept += 1;
  });
  return counts;
}

/** Mesure de cadence : mise en route et seuil d'image figée (ms), images à mesurer, abandon (ms). */
export const FPS_WATCH = Object.freeze({ warmup: 2500, stall: 250, minFrames: 120, giveUp: 30000 });

/**
 * Médiane d'une liste d'intervalles convertie en images par seconde.
 * @param {number[]} intervals Durées entre images (ms).
 * @returns {number} Cadence médiane, 0 si la liste est vide.
 */
export function medianFps(intervals) {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a - b);
  return 1000 / sorted[Math.floor(sorted.length / 2)];
}

/**
 * Juge la cadence réelle de la machine, une fois les shaders compilés.
 * Les images figées (compilation d'un shader, capture, onglet en arrière-plan) sont écartées :
 * seule la cadence d'un rendu établi compte. Une machine qui n'aligne jamais `minFrames` images
 * normales avant `giveUp` est jugée trop lente.
 * @param {number} minFps Cadence médiane minimale pour garder la qualité haute.
 * @param {typeof FPS_WATCH} [options] Seuils de mesure.
 * @returns {(now: number) => { mode: 'high'|'low', fps: number }|null} À appeler à chaque image ;
 *   renvoie le verdict une seule fois, `null` avant.
 */
export function createFpsWatch(minFps, options = FPS_WATCH) {
  const intervals = [];
  let first = 0;
  let previous = 0;
  let done = false;
  return (now) => {
    if (done) return null;
    const interval = previous > 0 ? now - previous : 0;
    previous = now;
    if (first === 0) first = now;
    if (now - first < options.warmup) return null;
    if (interval > 0 && interval <= options.stall) intervals.push(interval);
    const measured = intervals.length >= options.minFrames;
    if (!measured && now - first < options.giveUp) return null;
    done = true;
    const fps = Math.round(medianFps(intervals));
    return { mode: measured && fps >= minFps ? 'high' : 'low', fps };
  };
}

/**
 * Passe une lumière en carte d'ombre rafraîchie à fréquence fixe.
 * @param {THREE.Light} light Lumière qui porte l'ombre.
 * @param {number} [hz] Rafraîchissements par seconde.
 * @returns {(dt: number) => void} À appeler à chaque image avec le temps écoulé (s).
 */
export function throttleShadow(light, hz = SHADOW_HZ) {
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  let wait = 0;
  return (dt) => {
    wait -= dt;
    if (wait > 0) return;
    wait = 1 / hz;
    light.shadow.needsUpdate = true;
  };
}
