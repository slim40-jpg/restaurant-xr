/**
 * @file    src/world/people/nav-obstacles.mjs
 * @brief   Obstacles au sol pour la navigation des personnages, déduits du plan de salle.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Réunit murs, colonnes, comptoirs, îlots, tables + chaises et haies en formes 2D
 *          (boîtes et disques) : aucune coordonnée n'est recopiée à la main depuis le décor.
 */

import { ROOM_ANCHORS, TABLE_CATALOGUE } from '../layout.mjs';
import { WALK_COLLIDERS } from '../walkable.mjs';

/** Emprise d'une chaise au-delà du plateau (assise + recul pour s'asseoir). */
const CHAIR_REACH = 0.55;

/** Îlots de bar d'El Nacional (voir `elnacional.mjs`) : centre X, Z, longueur. */
export const BAR_ISLANDS = Object.freeze([-6, 0, 6].map((x) => Object.freeze({ x, z: -2.6, length: 4 })));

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

/** Rayon d'encombrement d'un plateau rond, aligné sur `furniture.mjs`. */
export function tableRadius(capacity) {
  if (capacity >= 6) return 0.75;
  if (capacity >= 4) return 0.55;
  return 0.4;
}

/**
 * Forme au sol d'une table et de ses chaises.
 * @param {{ x: number, z: number, shape: string, capacity: number, rotation: number }} t Entrée du plan.
 * @returns {{ type: 'disc', x: number, z: number, r: number } | { type: 'box', minX: number,
 *   maxX: number, minZ: number, maxZ: number }} Forme 2D.
 */
export function tableFootprint(t) {
  if (t.shape !== 'rect') return { type: 'disc', x: t.x, z: t.z, r: tableRadius(t.capacity) + CHAIR_REACH };
  const halfLength = (t.capacity >= 6 ? 1.0 : 0.8) + 0.25;
  const halfBreadth = 0.45 + CHAIR_REACH;
  // Les rectangles du plan ne tournent que par quarts de tour : on échange les demi-axes.
  const quarter = Math.round(t.rotation / (Math.PI / 2)) % 2 !== 0;
  const hx = quarter ? halfBreadth : halfLength;
  const hz = quarter ? halfLength : halfBreadth;
  return { type: 'box', minX: t.x - hx, maxX: t.x + hx, minZ: t.z - hz, maxZ: t.z + hz };
}

const box = (minX, maxX, minZ, maxZ) => ({ type: 'box', minX, maxX, minZ, maxZ });
const disc = (x, z, r) => ({ type: 'disc', x, z, r });

/**
 * Liste complète des obstacles au sol.
 * @returns {Array<object>} Boîtes et disques en mètres.
 */
export function buildObstacles() {
  const fromColliders = WALK_COLLIDERS.filter((c) => c.minY < 1.5).map((c) =>
    box(c.minX, c.maxX, c.minZ, c.maxZ)
  );
  const islands = BAR_ISLANDS.map(({ x, z, length }) =>
    box(x - length / 2, x + length / 2, z - 1.05, z + 0.5)
  );
  const signature = [
    box(-3.3, -0.3, 4.4, 5.4), // bar à huîtres
    box(-4.85, -4.35, 4.25, 4.75), // jambon ibérique
    box(9.4, 11.6, -4.4, -3.6), // vitrine de maturation
    box(10.65, 11, 3.6, 6.4), // étagère à vins
    ...[-0.4, 0.6, 2.4, 3.4].map((z) => disc(9.4, z, 0.22)), // tabourets du comptoir
    disc(ROOM_ANCHORS.menuBoard.x, ROOM_ANCHORS.menuBoard.z, 0.35), // ardoise de l'accueil
  ];
  const plants = [
    [-10.3, 6.4],
    [9.7, 6.2],
    [10.2, -6.4],
    [4.3, 6.0],
    [-10.1, -6.2],
    [10.1, -6.3],
    [-10.2, 6.2],
    [10.2, 6.5],
  ].map(([x, z]) => disc(x, z, 0.35));
  const tables = TABLE_CATALOGUE.map(tableFootprint);
  return [...fromColliders, ...islands, ...signature, ...plants, ...tables];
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
