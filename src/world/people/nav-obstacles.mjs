/**
 * @file    src/world/people/nav-obstacles.mjs
 * @brief   Obstacles au sol pour la navigation des personnages, déduits du plan de salle.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Réunit murs, colonnes, comptoirs, îlots, tables + chaises et haies en formes 2D
 *          (boîtes et disques) : aucune coordonnée n'est recopiée à la main depuis le décor.
 */

import { fixtureShapes } from '../floor-plan.mjs';
import { ROOM_ANCHORS, TABLE_CATALOGUE } from '../layout.mjs';
import { isBenchTable, tableShapes, tableTop } from '../seat-layout.mjs';
import { WALK_COLLIDERS } from '../walkable.mjs';

export { BAR_ISLANDS } from '../floor-plan.mjs';

/** Points fixes du service, partagés par le personnel et les visiteurs. */
export const SERVICE_POINTS = Object.freeze({
  kitchenPass: Object.freeze({ x: 4.35, z: -6.05, facing: Math.PI }),
  hostDesk: Object.freeze({ x: ROOM_ANCHORS.hostDesk.x, z: ROOM_ANCHORS.hostDesk.z - 0.62, facing: 0 }),
  hostFront: Object.freeze({ x: ROOM_ANCHORS.hostDesk.x + 0.2, z: ROOM_ANCHORS.hostDesk.z + 0.75 }),
  doorInside: Object.freeze({ x: ROOM_ANCHORS.entrance.x, z: ROOM_ANCHORS.entrance.z - 0.9 }),
  doorOutside: Object.freeze({ x: ROOM_ANCHORS.entrance.x, z: ROOM_ANCHORS.entrance.z + 0.9 }),
  gardenGate: Object.freeze({ x: 7.8, z: 16.05 }),
  street: Object.freeze({ x: 7.8, z: 18.4 }),
  doorman: Object.freeze({ x: ROOM_ANCHORS.entrance.x + 1.35, z: ROOM_ANCHORS.entrance.z + 0.55, facing: 0 }),
});

/** Rayon d'un plateau rond, aligné sur `furniture.mjs`. */
export function tableRadius(capacity) {
  return tableTop({ shape: 'round', capacity }).halfLength;
}

/**
 * Enveloppe d'une table et de ses chaises : disque pour une table ronde dégagée, boîte sinon.
 * @param {object} t Entrée du plan.
 * @returns {{ type: 'disc', x: number, z: number, r: number } | { type: 'box', minX: number,
 *   maxX: number, minZ: number, maxZ: number }} Forme 2D.
 */
export function tableFootprint(t) {
  const shapes = tableShapes(t);
  if (t.shape !== 'rect' && !isBenchTable(t)) {
    const r = Math.max(...shapes.map((s) => Math.hypot(s.x - t.x, s.z - t.z) + s.r));
    return { type: 'disc', x: t.x, z: t.z, r };
  }
  const bounds = shapes.map((s) =>
    s.type === 'box' ? s : { minX: s.x - s.r, maxX: s.x + s.r, minZ: s.z - s.r, maxZ: s.z + s.r }
  );
  return {
    type: 'box',
    minX: Math.min(...bounds.map((b) => b.minX)),
    maxX: Math.max(...bounds.map((b) => b.maxX)),
    minZ: Math.min(...bounds.map((b) => b.minZ)),
    maxZ: Math.max(...bounds.map((b) => b.maxZ)),
  };
}

const box = (minX, maxX, minZ, maxZ) => ({ type: 'box', minX, maxX, minZ, maxZ });

/**
 * Liste complète des obstacles au sol.
 * @returns {Array<object>} Boîtes et disques en mètres.
 */
export function buildObstacles() {
  const fromColliders = WALK_COLLIDERS.filter((c) => c.minY < 1.5).map((c) =>
    box(c.minX, c.maxX, c.minZ, c.maxZ)
  );
  const tables = TABLE_CATALOGUE.flatMap(tableShapes);
  return [...fromColliders, ...fixtureShapes(), ...tables];
}

/**
 * Indique si un point est à l'intérieur d'un obstacle gonflé de `margin`.
 * @param {object} shape Boîte ou disque.
 * @param {number} x Abscisse.
 * @param {number} z Ordonnée.
 * @param {number} margin Gonflement (rayon de l'agent).
 * @returns {boolean} `true` si le point est bloqué.
 */
export function insideShape(shape, x, z, margin) {
  if (shape.type === 'disc') return Math.hypot(x - shape.x, z - shape.z) < shape.r + margin;
  return (
    x > shape.minX - margin && x < shape.maxX + margin && z > shape.minZ - margin && z < shape.maxZ + margin
  );
}

/**
 * Obstacles au sol convertis en volumes de collision pour la visite à pied : le client
 * contourne îlots, tables, plantes et vitrines comme le personnel (un disque devient son carré inscrit).
 * @returns {Array<{ minX: number, maxX: number, minZ: number, maxZ: number, minY: number, maxY: number, kind: string }>}
 *   Volumes au format de `WALK_COLLIDERS`.
 */
export function walkObstacleColliders() {
  return buildObstacles()
    .slice(WALK_COLLIDERS.filter((c) => c.minY < 1.5).length)
    .map((shape) => {
      if (shape.type === 'box') return { ...shape, minY: 0, maxY: 1.2, kind: 'furniture' };
      const half = shape.r * 0.8;
      return {
        minX: shape.x - half,
        maxX: shape.x + half,
        minZ: shape.z - half,
        maxZ: shape.z + half,
        minY: 0,
        maxY: 1.2,
        kind: 'furniture',
      };
    });
}
