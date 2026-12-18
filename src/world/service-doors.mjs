/**
 * @file    src/world/service-doors.mjs
 * @brief   Portes de la cuisine (va-et-vient à hublot) et des WC : baies, chambranles et vantaux pivotants.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Les portes sont de vrais pivots (`userData.door`) que le contrôleur fait tourner ;
 *          le mur du fond est percé à leurs emplacements pour laisser voir les pièces arrière.
 */

import * as THREE from 'three/webgpu';

import { ROOM_ANCHORS, ROOM_LAYOUT } from './layout.mjs';
import { MATERIALS as LX } from './materials.mjs';
import { addSoftBox } from './shapes.mjs';

const BACK_Z = -ROOM_LAYOUT.DEPTH / 2;

/** Baies du mur du fond. Largeurs et hauteur en mètres. */
export const SERVICE_DOORS = Object.freeze([
  Object.freeze({ id: 'kitchen', x: ROOM_ANCHORS.kitchen.x, width: 1.1, height: 2.1 }),
  Object.freeze({ id: 'wc', x: ROOM_ANCHORS.wc.x, width: 0.9, height: 2.1 }),
]);

/**
 * Découpe un mur le long de X en tronçons pleins autour des baies.
 * @param {number} minX Début du mur.
 * @param {number} maxX Fin du mur.
 * @param {ReadonlyArray<{ x: number, width: number }>} [openings] Baies.
 * @returns {Array<{ x: number, width: number }>} Tronçons pleins (centre et largeur).
 */
export function wallSegments(minX, maxX, openings = SERVICE_DOORS) {
  const cuts = openings.map((o) => [o.x - o.width / 2, o.x + o.width / 2]).sort((a, b) => a[0] - b[0]);
  const parts = [];
  let cursor = minX;
  for (const [left, right] of cuts) {
    if (left > cursor) parts.push({ x: (cursor + left) / 2, width: left - cursor });
    cursor = Math.max(cursor, right);
  }
  if (maxX > cursor) parts.push({ x: (cursor + maxX) / 2, width: maxX - cursor });
  return parts;
}

const GLASS = new THREE.MeshPhysicalMaterial({
  color: 0xdfe8ea,
  roughness: 0.05,
  transmission: 0.6,
  transparent: true,
  opacity: 0.35,
});

/**
 * Vantail de cuisine : panneau laqué, hublot cerclé de laiton, plaque de poussée et coup de pied.
 * @param {THREE.Group} leaf Groupe du vantail (origine au gond).
 * @param {number} w Largeur.
 * @param {number} h Hauteur.
 * @param {number} dir +1 si le vantail s'étend vers +X depuis le gond, sinon -1.
 * @returns {void}
 */
function kitchenLeaf(leaf, w, h, dir) {
  const cx = (dir * w) / 2;
  addSoftBox(leaf, LX.lacquerEmerald, w, h, 0.05, cx, h / 2, 0);
  addSoftBox(leaf, LX.brass, w - 0.04, 0.26, 0.056, cx, 0.15, 0);
  addSoftBox(leaf, LX.brass, 0.1, 0.32, 0.058, cx + dir * (w / 2 - 0.12), 1.1, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 10, 40), LX.brass);
  ring.position.set(cx, 1.5, 0);
  const pane = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), GLASS);
  pane.position.set(cx, 1.5, 0.028);
  leaf.add(ring, pane);
}

/**
 * Vantail des WC : noyer à cadre mouluré, plaque « WC » et béquille en laiton.
 * @param {THREE.Group} leaf Groupe du vantail.
 * @param {number} w Largeur.
 * @param {number} h Hauteur.
 * @param {number} dir Sens d'extension depuis le gond.
 * @returns {void}
 */
function wcLeaf(leaf, w, h, dir) {
  const cx = (dir * w) / 2;
  addSoftBox(leaf, LX.walnut, w, h, 0.05, cx, h / 2, 0);
  [0.62, 1.48].forEach((y) => addSoftBox(leaf, LX.walnutFluted, w - 0.22, 0.7, 0.06, cx, y, 0));
  const hx = cx + dir * (w / 2 - 0.09);
  addSoftBox(leaf, LX.brass, 0.05, 0.16, 0.012, hx, 1.02, 0.03);
  addSoftBox(leaf, LX.brass, 0.13, 0.02, 0.03, hx - dir * 0.05, 1.05, 0.05);
  const plate = new THREE.Mesh(new THREE.CircleGeometry(0.07, 28), LX.brass);
  plate.position.set(cx, 1.62, 0.033);
  leaf.add(plate);
}

/**
 * Construit chambranles et vantaux des deux portes de service.
 * @returns {THREE.Group} Groupe dont les pivots portent `userData.door`.
 */
export function createServiceDoors() {
  const group = new THREE.Group();
  group.name = 'service-doors';
  const z = BACK_Z + 0.02;

  SERVICE_DOORS.forEach(({ id, x, width, height }) => {
    // Chambranle en laiton brossé et seuil de marbre.
    [-1, 1].forEach((side) =>
      addSoftBox(
        group,
        LX.brassSatin,
        0.08,
        height + 0.08,
        0.3,
        x + side * (width / 2 + 0.04),
        (height + 0.08) / 2,
        z
      )
    );
    addSoftBox(group, LX.brassSatin, width + 0.16, 0.08, 0.3, x, height + 0.04, z);
    addSoftBox(group, LX.nero, width, 0.015, 0.3, x, 0.008, z);

    const dir = id === 'kitchen' ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(x - (dir * width) / 2 + dir * 0.01, 0.01, z - 0.04);
    if (id === 'kitchen') kitchenLeaf(pivot, width - 0.02, height - 0.02, dir);
    else wcLeaf(pivot, width - 0.02, height - 0.02, dir);
    pivot.userData.door = {
      id,
      x,
      z: BACK_Z,
      // Angle positif = vers la pièce arrière ; la cuisine est un va-et-vient qui rebondit.
      openAngle: dir * (id === 'kitchen' ? 1.4 : 1.5),
      swing: id === 'kitchen',
      reach: id === 'kitchen' ? 1.7 : 1.5,
    };
    pivot.traverse((child) => {
      if (child.isMesh) child.userData.doorPivot = pivot;
    });
    group.add(pivot);
  });

  return group;
}
