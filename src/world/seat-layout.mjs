/**
 * @file    src/world/seat-layout.mjs
 * @brief   Places d'une table (plateau rond ou rectangulaire, chaises ou banquette) et emprise au sol.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-17
 * @role    Géométrie pure, sans Three.js : le mobilier 3D, la navigation de la foule et le contrôle
 *          de plan calculent les mêmes places à partir d'une entrée du catalogue.
 */

import { BANQUETTE } from './floor-plan.mjs';
import { LEVELS } from './layout.mjs';

/** Rayon d'encombrement d'une chaise occupée (assise, dossier, recul pour s'asseoir). */
export const CHAIR_RADIUS = 0.25;

/** Écart entre le bord du plateau et le centre d'une chaise. */
const RING_GAP = 0.38;
const SIDE_GAP = 0.36;

/** Une table est adossée à la banquette si son bord arrière la touche presque. */
const BENCH_REACH = 0.35;

/** Dessus du plateau (furniture.mjs : plateau de 4 cm centré à 0,75 m). Vaisselle et plats s'y posent. */
export const TABLE_TOP_Y = 0.77;

/**
 * Dimensions du plateau.
 * @param {{ shape: string, capacity: number }} entry Entrée du plan.
 * @returns {{ isRect: boolean, halfLength: number, halfBreadth: number }} Demi-dimensions (rayon si rond).
 */
export function tableTop({ shape, capacity }) {
  if (shape === 'rect') return { isRect: true, halfLength: capacity >= 6 ? 1.0 : 0.8, halfBreadth: 0.45 };
  const radius = capacity >= 6 ? 0.75 : capacity >= 4 ? 0.55 : 0.4;
  return { isRect: false, halfLength: radius, halfBreadth: radius };
}

/**
 * Indique si la table est poussée contre la banquette : ses places arrière sont alors sur la banquette.
 * @param {{ level: string, x: number, z: number, rotation: number }} entry Entrée du plan.
 * @returns {boolean} `true` pour une table de banquette.
 */
export function isBenchTable(entry) {
  if (entry.level !== LEVELS.GROUND || entry.rotation !== 0) return false;
  const { halfLength, halfBreadth } = tableTop(entry);
  const rear = entry.z - halfBreadth;
  return (
    rear >= BANQUETTE.front &&
    rear <= BANQUETTE.front + BENCH_REACH &&
    entry.x - halfLength >= BANQUETTE.minX &&
    entry.x + halfLength <= BANQUETTE.maxX
  );
}

/** Places régulières autour du plateau, dans le repère de la table. */
function baseSeats(entry) {
  const { isRect, halfLength, halfBreadth } = tableTop(entry);
  const { capacity } = entry;
  const seats = [];
  if (!isRect) {
    const ring = halfLength + RING_GAP;
    const offset = Math.PI / capacity;
    for (let i = 0; i < capacity; i += 1) {
      const angle = offset + (i / capacity) * Math.PI * 2;
      const x = Math.cos(angle) * ring;
      const z = Math.sin(angle) * ring;
      seats.push({ x, z, ry: Math.atan2(-x, -z) });
    }
    return seats;
  }
  const perSide = Math.max(1, Math.ceil(capacity / 2));
  const spacing = perSide > 1 ? (halfLength * 2 - 0.4) / (perSide - 1) : 0;
  for (let i = 0; i < perSide && seats.length < capacity; i += 1) {
    const x = perSide > 1 ? -halfLength + 0.2 + i * spacing : 0;
    seats.push({ x, z: halfBreadth + SIDE_GAP, ry: Math.PI });
    if (seats.length < capacity) seats.push({ x, z: -(halfBreadth + SIDE_GAP), ry: 0 });
  }
  return seats;
}

/**
 * Places d'une table, dans le repère de la table, dans l'ordre où les convives s'installent.
 * Contre la banquette, les places arrière passent sur l'assise et regardent la salle.
 * @param {object} entry Entrée du plan.
 * @returns {Array<{ x: number, z: number, ry: number, bench: boolean }>} Places.
 */
export function tableSeats(entry) {
  const seats = baseSeats(entry);
  if (!isBenchTable(entry)) return seats.map((seat) => ({ ...seat, bench: false }));
  return seats.map((seat) =>
    seat.z < -0.05
      ? { x: seat.x, z: BANQUETTE.seatZ - entry.z, ry: 0, bench: true }
      : { ...seat, bench: false }
  );
}

/**
 * Places d'une table en coordonnées de la salle (même rotation que `Object3D.rotation.y`).
 * @param {object} entry Entrée du plan.
 * @returns {Array<{ x: number, z: number, ry: number, bench: boolean }>} Places.
 */
export function worldSeats(entry) {
  const cos = Math.cos(entry.rotation);
  const sin = Math.sin(entry.rotation);
  return tableSeats(entry).map((seat) => ({
    ...seat,
    x: entry.x + seat.x * cos + seat.z * sin,
    z: entry.z - seat.x * sin + seat.z * cos,
  }));
}

/**
 * Formes au sol d'une table : le plateau, puis une forme par chaise (les places sur banquette
 * n'ajoutent rien, la banquette est déjà un obstacle).
 * @param {object} entry Entrée du plan.
 * @returns {Array<object>} Boîte ou disque du plateau, disques des chaises ; chacun porte `id`.
 */
export function tableShapes(entry) {
  const { isRect, halfLength, halfBreadth } = tableTop(entry);
  const { id, x, z } = entry;
  const shapes = [];
  if (isRect) {
    // Les rectangles du plan ne tournent que par quarts de tour : on échange les demi-axes.
    const quarter = Math.round(entry.rotation / (Math.PI / 2)) % 2 !== 0;
    const hx = quarter ? halfBreadth : halfLength;
    const hz = quarter ? halfLength : halfBreadth;
    shapes.push({ type: 'box', minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, id });
  } else {
    shapes.push({ type: 'disc', x, z, r: halfLength, id });
  }
  for (const seat of worldSeats(entry)) {
    if (!seat.bench) shapes.push({ type: 'disc', x: seat.x, z: seat.z, r: CHAIR_RADIUS, id });
  }
  return shapes;
}
