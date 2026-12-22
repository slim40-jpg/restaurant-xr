/**
 * @file    src/world/floor-plan.mjs
 * @brief   Plan d'implantation du mobilier fixe de la nef : banquette, îlots, vitrines, plantes,
 *          tabourets du comptoir et dégagements des portes de service.
 * @author  Wassim Hajji
 * @date    2026-12-22
 * @role    Source unique des emprises au sol : le décor (props, El Nacional), les collisions du
 *          mode marche, la navigation de la foule et `scripts/check-layout.mjs` lisent tous ces
 *          valeurs. Déplacer un meuble ici le déplace partout, et le contrôle de plan le vérifie.
 */

import { ROOM_ANCHORS, ROOM_LAYOUT } from './layout.mjs';

const HALF_W = ROOM_LAYOUT.WIDTH / 2;
const HALF_D = ROOM_LAYOUT.DEPTH / 2;

/** Rayon des angles courbes : l'axe du mur décrit un quart de cercle centré sur l'angle du bâti. */
export const CORNER_RADIUS = 2.2;

/** En deçà de cette distance à l'angle, on est dans la paroi courbe (axe, demi-épaisseur, plinthe). */
export const CORNER_CLEAR = CORNER_RADIUS + 0.1;

/** Les quatre angles du bâti, centres des parois courbes. */
export const ROOM_CORNERS = Object.freeze(
  [
    [-HALF_W, -HALF_D],
    [HALF_W, -HALF_D],
    [HALF_W, HALF_D],
    [-HALF_W, HALF_D],
  ].map(([x, z]) => Object.freeze({ x, z }))
);

/** Nu intérieur des murs droits (murs de 0,24 m centrés sur l'enveloppe). */
export const INNER_FACE = Object.freeze({ x: HALF_W - 0.12, z: HALF_D - 0.12 });

/** Colonnes de fonte le long des murs (fût et socle compris). */
export const COLUMNS = Object.freeze(
  [-4.4, 0, 4.4].flatMap((z) => [-HALF_W + 0.45, HALF_W - 0.45].map((x) => Object.freeze({ x, z, r: 0.25 })))
);

/**
 * Banquette continue du mur du fond. Elle s'arrête avant la porte de la cuisine et avant la paroi
 * courbe ; `seatZ` est l'assise d'un convive installé côté banquette.
 */
export const BANQUETTE = Object.freeze({
  minX: -8.5,
  maxX: 2.2,
  z: -6.68,
  front: -6.36,
  seatZ: -6.56,
  seatHeight: 0.47,
});

/** Îlots de bar d'El Nacional : centre X, Z, longueur (tabourets côté banquette). */
export const BAR_ISLANDS = Object.freeze([-6, 0, 6].map((x) => Object.freeze({ x, z: -2.6, length: 4 })));

/** Tabourets du comptoir, devant le bar du mur est. */
export const BAR_STOOLS = Object.freeze([-0.4, 0.6, 2.4, 3.4].map((z) => Object.freeze({ x: 9.4, z })));

/** Bar à huîtres, jambon et vitrines : centre, dimensions au sol, orientation de la face avant. */
export const OYSTER_BAR = Object.freeze({ x: -1.8, z: 4.9, length: 3.0, depth: 1.0 });
export const HAM_STAND = Object.freeze({ x: -4.6, z: 4.5, size: 0.5 });

/** Vitrine de maturation adossée au mur est, vitre tournée vers la salle (−X). */
export const MATURATION_CASE = Object.freeze({
  x: INNER_FACE.x - 0.4,
  z: -2.85,
  width: 2.2,
  depth: 0.8,
  rotation: Math.PI / 2,
});

/** Cave murale : étagères à 1,35 m et plus, sur le mur d'entrée, bouteilles face à la salle. */
export const WINE_WALL = Object.freeze({
  x: -6.6,
  z: INNER_FACE.z - 0.16,
  length: 2.6,
  rotation: -Math.PI / 2,
});

/** Plantes en pot : devant les parois courbes libres et à côté de l'accueil. */
export const PLANTS = Object.freeze(
  [
    { x: -8.4, z: 5.51, scale: 1.15, kind: 'olive', pot: 'sand' },
    { x: 9.06, z: 5.06, scale: 1.1, kind: 'fiddle', pot: 'ceramic' },
    { x: 9.75, z: -4.35, scale: 1.0, kind: 'fiddle', pot: 'brass' },
    { x: 3.15, z: 6.35, scale: 0.8, kind: 'boxwood', pot: 'brass' },
  ].map((p) => Object.freeze(p))
);

/** Rayon d'encombrement au sol d'une plante en pot (feuillage bas compris). */
export const PLANT_RADIUS = 0.35;

/** Zones à laisser libres devant les portes de service (battant et passe-plat). */
export const DOOR_CLEARANCES = Object.freeze([
  Object.freeze({ id: 'kitchen', minX: 2.6, maxX: 4.4, minZ: -HALF_D, maxZ: -5.3 }),
  Object.freeze({
    id: 'wc',
    minX: ROOM_ANCHORS.wc.x - 0.55,
    maxX: ROOM_ANCHORS.wc.x + 0.55,
    minZ: -HALF_D,
    maxZ: -5.6,
  }),
]);

const box = (minX, maxX, minZ, maxZ, id) => ({ type: 'box', minX, maxX, minZ, maxZ, id });
const disc = (x, z, r, id) => ({ type: 'disc', x, z, r, id });

/**
 * Emprises au sol du mobilier fixe, hors murs et hors tables.
 * @returns {Array<object>} Boîtes et disques, en mètres, chacun avec un `id` lisible.
 */
export function fixtureShapes() {
  const islands = BAR_ISLANDS.map(({ x, z, length }) =>
    box(x - length / 2, x + length / 2, z - 1.05, z + 0.5, `îlot ${x}`)
  );
  const vitrine = MATURATION_CASE;
  return [
    ...islands,
    box(
      OYSTER_BAR.x - OYSTER_BAR.length / 2,
      OYSTER_BAR.x + OYSTER_BAR.length / 2,
      OYSTER_BAR.z - OYSTER_BAR.depth / 2,
      OYSTER_BAR.z + OYSTER_BAR.depth / 2,
      'bar à huîtres'
    ),
    box(
      HAM_STAND.x - HAM_STAND.size / 2,
      HAM_STAND.x + HAM_STAND.size / 2,
      HAM_STAND.z - HAM_STAND.size / 2,
      HAM_STAND.z + HAM_STAND.size / 2,
      'jambon'
    ),
    box(
      vitrine.x - vitrine.depth / 2,
      vitrine.x + vitrine.depth / 2,
      vitrine.z - vitrine.width / 2,
      vitrine.z + vitrine.width / 2,
      'vitrine de maturation'
    ),
    ...BAR_STOOLS.map(({ x, z }) => disc(x, z, 0.22, 'tabouret du comptoir')),
    disc(ROOM_ANCHORS.menuBoard.x, ROOM_ANCHORS.menuBoard.z, 0.35, "ardoise de l'accueil"),
    ...PLANTS.map(({ x, z }) => disc(x, z, PLANT_RADIUS, 'plante')),
  ];
}
