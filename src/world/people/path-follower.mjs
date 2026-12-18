/**
 * @file    src/world/people/path-follower.mjs
 * @brief   Suivi de trajet à vitesse constante, rotation bornée et altitude du sol.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Mathématiques pures du déplacement (aucun Three.js) : testées en Node.
 */

import { ROOM_ANCHORS, ROOM_LAYOUT } from '../layout.mjs';

const HALF_W = ROOM_LAYOUT.WIDTH / 2;
const HALF_D = ROOM_LAYOUT.DEPTH / 2;
const TERRACE = ROOM_ANCHORS.terrace;
/** Le terrain extérieur est 22 cm sous le plancher (garden.mjs). */
export const STREET_Y = -0.22;

/**
 * Altitude du sol pour un piéton : plancher et terrasse à 0, rue en contrebas.
 * @param {number} x Abscisse.
 * @param {number} z Ordonnée.
 * @returns {number} Altitude en mètres.
 */
export function groundHeight(x, z) {
  const inside = x >= -HALF_W && x <= HALF_W && z >= -HALF_D && z <= HALF_D + 0.2;
  const onDeck =
    x >= TERRACE.minX - 0.6 && x <= TERRACE.maxX + 0.6 && z >= TERRACE.minZ - 0.3 && z <= TERRACE.maxZ + 0.1;
  return inside || onDeck ? 0 : STREET_Y;
}

/**
 * Normalise un angle dans ]-π, π].
 * @param {number} a Angle en radians.
 * @returns {number} Angle normalisé.
 */
export function wrapAngle(a) {
  let v = a % (Math.PI * 2);
  if (v > Math.PI) v -= Math.PI * 2;
  if (v <= -Math.PI) v += Math.PI * 2;
  return v;
}

/**
 * Cap (rotation Y) qui oriente +Z vers la direction (dx, dz).
 * @param {number} dx Composante X.
 * @param {number} dz Composante Z.
 * @returns {number} Angle en radians.
 */
export const headingOf = (dx, dz) => Math.atan2(dx, dz);

/**
 * Tourne d'au plus `maxStep` vers `target`, par le plus court chemin.
 * @param {number} current Cap courant.
 * @param {number} target Cap visé.
 * @param {number} maxStep Rotation maximale de cette image.
 * @returns {number} Nouveau cap.
 */
export function turnToward(current, target, maxStep) {
  const delta = wrapAngle(target - current);
  if (Math.abs(delta) <= maxStep) return target;
  return wrapAngle(current + Math.sign(delta) * maxStep);
}

/**
 * Avance un marcheur le long de son trajet.
 * @param {{ x: number, z: number, heading: number, path: Array<{x:number,z:number}>, index: number,
 *   speed: number, turnRate?: number }} w État du marcheur (modifié en place).
 * @param {number} dt Pas de temps (s).
 * @returns {{ moved: number, arrived: boolean }} Distance parcourue et arrivée.
 */
export function stepWalker(w, dt) {
  let budget = w.speed * dt;
  let moved = 0;
  while (budget > 1e-6 && w.index < w.path.length) {
    const target = w.path[w.index];
    const dx = target.x - w.x;
    const dz = target.z - w.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) {
      w.index += 1;
      continue;
    }
    const step = Math.min(budget, dist);
    w.x += (dx / dist) * step;
    w.z += (dz / dist) * step;
    budget -= step;
    moved += step;
    w.heading = turnToward(w.heading, headingOf(dx, dz), (w.turnRate ?? 5) * dt);
    if (step >= dist) w.index += 1;
  }
  return { moved, arrived: w.index >= w.path.length };
}
