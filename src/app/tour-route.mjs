/**
 * @file    src/app/tour-route.mjs
 * @brief   Parcours de la visite guidée : points de vue commentés, table finale et pose devant elle.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Données et calculs purs (testés sans navigateur) ; app/tour.mjs les joue à l'écran.
 */

import { ZONES } from '../config/constants.mjs';
import { findMatchingTables } from '../interaction/recommend.mjs';
import { buildObstacles, insideShape } from '../world/people/nav-obstacles.mjs';
import { surfaceHeightAt } from '../world/walkable.mjs';

const EYE = 1.65;
/** Rayon du visiteur debout, comme les serveurs. */
const WALKER = 0.25;

/** Points de vue, dans l'ordre de la visite (repère du restaurant, mètres). */
export const TOUR_STOPS = Object.freeze([
  {
    title: 'L’accueil',
    text: 'L’hôtesse tient le registre du soir ; l’ardoise annonce les plats du jour. On vous place d’ici.',
    pos: [6.3, EYE, 4.4],
    look: [4.4, 1.2, 6.1],
  },
  {
    title: 'Le comptoir',
    text: 'Le grand bar et ses tabourets : on y dîne au coude à coude, face aux cocktails et à la vitrine de maturation.',
    pos: [2.2, EYE, 3],
    look: [10.5, 1.3, 1],
  },
  {
    title: 'Le bar à huîtres',
    text: 'Huîtres sur glace pilée et citrons ; à côté, le jambon affiné, tranché à la main devant vous.',
    pos: [-1.6, EYE, 2.9],
    look: [-2.4, 0.9, 4.9],
  },
  {
    title: 'La grande salle',
    text: 'Plafond drapé, lustres en couronne, miroirs anciens dans les lunettes : des îlots de bar jusqu’aux banquettes du fond.',
    pos: [-0.8, EYE, 3.4],
    look: [-1.2, 2.6, -7],
  },
  {
    title: 'La verrière',
    text: 'Les tables de la baie donnent sur la rue : façades éclairées, réverbères, voitures qui passent.',
    pos: [-7.2, EYE, 1],
    look: [-11, 1.6, -1.5],
  },
]);

/** Allée centrale : la dernière étape y passe pour ne jamais traverser un îlot de bar. */
export const TOUR_HUB = Object.freeze([0, EYE, 3.2]);

/** Distances œil–centre de table essayées à l'arrivée, de la plus aérée à la plus serrée. */
export const TABLE_STANDOFFS = Object.freeze([1.9, 1.6, 1.4]);

/**
 * Meilleure table libre de la salle (hors terrasse) pour le groupe, ou `null` si tout est pris.
 * @param {object[]} tables Tables vivantes (`userData`).
 * @param {number} partySize Couverts demandés.
 * @returns {object|null} Table choisie.
 */
export function pickTourTable(tables, partySize) {
  const indoor = tables.filter((table) => table.zone !== ZONES.TERRACE);
  return findMatchingTables(indoor, { partySize })[0]?.table ?? null;
}

/** Écarts d'angle essayés autour de la direction de l'allée (pas de 0,25 rad), du plus naturel au plus détourné. */
const SWEEP = Array.from({ length: 15 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.25);

/**
 * Point de vue sur une table : debout côté allée centrale, le plateau sous les yeux. Si cette place
 * tombe dans un îlot, une plante ou une autre table, on tourne autour de la table jusqu'à un sol libre.
 * @param {{ x: number, z: number }} table Table visée.
 * @returns {{ pos: number[], look: number[] }} Pose.
 */
export function tableView(table) {
  const toward = Math.atan2(TOUR_HUB[2] - table.z, TOUR_HUB[0] - table.x);
  const obstacles = buildObstacles();
  const spot = (offset, reach = TABLE_STANDOFFS[0]) => [
    table.x + Math.cos(toward + offset) * reach,
    EYE,
    table.z + Math.sin(toward + offset) * reach,
  ];
  const free = ([x, , z]) =>
    surfaceHeightAt(x, z) !== null && !obstacles.some((shape) => insideShape(shape, x, z, WALKER));
  const pos =
    TABLE_STANDOFFS.flatMap((reach) => SWEEP.map((offset) => spot(offset, reach))).find(free) ?? spot(0);
  return { pos, look: [table.x, 0.75, table.z] };
}
