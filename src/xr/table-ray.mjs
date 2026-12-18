/**
 * @file    src/xr/table-ray.mjs
 * @brief   Intersection rayon / tables par sphères englobantes, et rayon / sol pour la téléportation.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Survol à chaque image sans raycaster les milliers de maillages de la salle (convives
 *          compris) : 20 tests analytiques. Mathématiques pures, testées en Node.
 */

import { tableRadius } from '../world/people/nav-obstacles.mjs';

/** Hauteur du centre de la sphère englobante d'une table (plateau à 0,75 m). */
const TABLE_CENTER_Y = 0.7;

/**
 * Rayon englobant d'une table (plateau + chaises).
 * @param {{ shape: string, capacity: number }} table Entrée du plan.
 * @returns {number} Rayon en mètres.
 */
export function tableBoundingRadius(table) {
  return (table.shape === 'rect' ? (table.capacity >= 6 ? 1.0 : 0.8) : tableRadius(table.capacity)) + 0.35;
}

/**
 * Table la plus proche touchée par un rayon (repère du restaurant).
 * @param {{ origin: {x:number,y:number,z:number}, direction: {x:number,y:number,z:number} }} ray Rayon normalisé.
 * @param {Array<{ id: string, x: number, z: number, shape: string, capacity: number }>} tables Tables.
 * @param {number} [maxDistance=25] Portée maximale.
 * @returns {{ table: object, distance: number }|null} Table touchée, ou `null`.
 */
export function pickTableAlongRay(ray, tables, maxDistance = 25) {
  const { origin: o, direction: d } = ray;
  let best = null;
  for (const table of tables) {
    const cx = table.x - o.x;
    const cy = TABLE_CENTER_Y - o.y;
    const cz = table.z - o.z;
    const along = cx * d.x + cy * d.y + cz * d.z;
    if (along < 0 || along > maxDistance) continue;
    const r = tableBoundingRadius(table);
    const perp2 = cx * cx + cy * cy + cz * cz - along * along;
    if (perp2 > r * r) continue;
    const distance = along - Math.sqrt(r * r - perp2);
    if (!best || distance < best.distance) best = { table, distance };
  }
  return best;
}

/**
 * Point d'impact d'un rayon sur le plan horizontal `y = floorY`.
 * @param {{ origin: {x:number,y:number,z:number}, direction: {x:number,y:number,z:number} }} ray Rayon.
 * @param {number} [floorY=0] Altitude du sol.
 * @param {number} [maxDistance=12] Portée de téléportation.
 * @returns {{ x: number, y: number, z: number }|null} Point au sol, ou `null` (rayon vers le haut, trop loin).
 */
export function intersectFloor(ray, floorY = 0, maxDistance = 12) {
  const { origin: o, direction: d } = ray;
  if (d.y > -1e-3) return null;
  const t = (floorY - o.y) / d.y;
  if (t < 0 || t > maxDistance) return null;
  return { x: o.x + d.x * t, y: floorY, z: o.z + d.z * t };
}

/**
 * Une destination de téléportation est valide si elle est praticable et hors de tout obstacle.
 * @param {{ x: number, z: number }} point Destination.
 * @param {(x: number, z: number) => number|null} surfaceHeightAt Hauteur praticable (walkable.mjs).
 * @param {Array<{ minX: number, maxX: number, minZ: number, maxZ: number, minY: number }>} colliders Volumes.
 * @param {number} [radius=0.25] Rayon du corps.
 * @returns {boolean} `true` si l'on peut s'y tenir.
 */
export function isValidTeleport(point, surfaceHeightAt, colliders, radius = 0.25) {
  if (surfaceHeightAt(point.x, point.z) === null) return false;
  return !colliders.some(
    (c) =>
      c.minY < 1.5 &&
      point.x > c.minX - radius &&
      point.x < c.maxX + radius &&
      point.z > c.minZ - radius &&
      point.z < c.maxZ + radius
  );
}
