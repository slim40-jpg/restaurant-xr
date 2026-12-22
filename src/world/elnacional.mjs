/**
 * @file    src/world/elnacional.mjs
 * @brief   Signature du lieu : îlots de bar, cave à vins, roues suspendues (huîtres et jambon : raw-bar.mjs).
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-17
 * @role    Porte les éléments qui identifient El Nacional, d'après la recherche sur le lieu.
 */

import * as THREE from 'three/webgpu';

import { createBarIsland, createBarStool } from './bar-pieces.mjs';
import { addHangingWheels, addMaturationCase } from './elnacional-decor.mjs';
import { HAM_STAND, MATURATION_CASE, OYSTER_BAR, WINE_WALL } from './floor-plan.mjs';
import { MATERIALS as LX } from './materials.mjs';
import { addHamStand, addOysterBar } from './raw-bar.mjs';
import { softBox } from './shapes.mjs';

/** Matériaux partagés par tous les éléments. */
const MAT = {
  marble: LX.nero,
  wood: LX.walnutFluted,
  iron: LX.bronze,
  brass: LX.brass,
  bottleGreen: new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 0.25, metalness: 0.2 }),
  bottleAmber: new THREE.MeshStandardMaterial({ color: 0x7a4a1e, roughness: 0.25, metalness: 0.2 }),
};

/** Géométries réutilisées : une seule instance par forme. */
const GEO = {
  // Bouteille de bordeaux tournée : culot, épaules, goulot ; la capsule est un second maillage.
  bottle: new THREE.LatheGeometry(
    [
      [0, -0.13],
      [0.04, -0.13],
      [0.045, -0.12],
      [0.045, 0.06],
      [0.03, 0.11],
      [0.016, 0.14],
      [0.015, 0.21],
      [0, 0.21],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    16
  ),
  neck: new THREE.CylinderGeometry(0.017, 0.017, 0.06, 10),
};

/**
 * Ajoute une boîte mise à l'échelle.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {THREE.Material} material Matériau.
 * @param {number} w Largeur.
 * @param {number} h Hauteur.
 * @param {number} d Profondeur.
 * @param {number} x Position X.
 * @param {number} y Position Y.
 * @param {number} z Position Z.
 * @returns {THREE.Mesh} Maillage ajouté.
 */
function box(parent, material, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(softBox(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Comptoir central : plateau de marbre, piètement bois et fer, rail de pied en laiton.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} x Abscisse du centre.
 * @param {number} z Ordonnée du centre.
 * @param {number} [length=4] Longueur dans l'axe X.
 * @returns {void}
 */
function addBarIsland(parent, x, z, length = 4) {
  const depth = 1.0;
  const island = createBarIsland(length, depth);
  island.position.set(x, 0, z);
  parent.add(island);

  // Tabourets côté salle, dosseret tourné vers la salle.
  const count = Math.max(3, Math.round(length / 1.1));
  for (let i = 0; i < count; i += 1) {
    const stool = createBarStool();
    stool.position.set(x - length / 2 + (length / (count + 1)) * (i + 1), 0, z - depth / 2 - 0.36);
    parent.add(stool);
  }
}

/**
 * Étagère à vins : trois niveaux, bouteilles vertes et ambrées, magnums.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {{ x: number, z: number, length: number, rotation: number }} place Emprise du plan.
 * @returns {void}
 */
function addWineShelf(parent, { x, z, length, rotation }) {
  // Repère local : étagères le long de Z, bouteilles côté −X ; la rotation les tourne vers la salle.
  const group = new THREE.Group();
  group.name = 'cave-murale';
  const count = Math.floor((length - 0.3) / 0.28) + 1;
  const first = -((count - 1) * 0.28) / 2;
  for (let level = 0; level < 3; level += 1) {
    const y = 1.35 + level * 0.55;
    box(group, MAT.wood, 0.32, 0.05, length, 0, y, 0);
    for (let i = 0; i < count; i += 1) {
      const body = new THREE.Mesh(GEO.bottle, i % 3 === 0 ? MAT.bottleAmber : MAT.bottleGreen);
      body.position.set(-0.02, y + 0.16, first + i * 0.28);
      group.add(body);
      const neck = new THREE.Mesh(GEO.neck, MAT.bottleGreen);
      neck.position.set(-0.02, y + 0.33, first + i * 0.28);
      group.add(neck);
    }
  }
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  parent.add(group);
}

/**
 * Construit les éléments de signature du lieu.
 * @returns {THREE.Group} Groupe autonome, à ajouter au restaurant.
 */
export function createElNacional() {
  const group = new THREE.Group();
  group.name = 'el-nacional';

  // Trois îlots centraux : le marqueur du lieu, avec circulation tout autour.
  [-6, 0, 6].forEach((x) => {
    addBarIsland(group, x, -2.6, 4);
  });

  addOysterBar(group, OYSTER_BAR.x, OYSTER_BAR.z);
  addWineShelf(group, WINE_WALL);
  addHamStand(group, HAM_STAND.x, HAM_STAND.z);
  addHangingWheels(group, -3.4, -3.0);
  addMaturationCase(group, MATURATION_CASE);

  return group;
}
