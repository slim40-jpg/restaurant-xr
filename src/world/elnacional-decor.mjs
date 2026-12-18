/**
 * @file    src/world/elnacional-decor.mjs
 * @brief   Éléments secondaires du lieu : roues suspendues et vitrine de maturation.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-11-17
 * @role    Isole les objets décoratifs lourds pour garder `elnacional.mjs` sous 200 lignes.
 */

import * as THREE from 'three/webgpu';

import { createRingChandelier } from './luminaires.mjs';
import { MATERIALS as LX } from './materials.mjs';

/** Matériaux partagés. */
const MAT = {
  iron: LX.brass,
  brass: LX.brass,
  glass: LX.clearGlass,
  meat: new THREE.MeshStandardMaterial({ color: 0x8a2f2c, roughness: 0.75 }),
};

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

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
  const mesh = new THREE.Mesh(UNIT_BOX, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Quatre lustres-anneaux suspendus, signature de la zone braseria.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} x Abscisse du centre de la zone.
 * @param {number} z Ordonnée du centre de la zone.
 * @returns {void}
 */
export function addHangingWheels(parent, x, z) {
  const wheels = [
    [-2.2, 0, 4.6, 1.0],
    [0, 0.8, 5.0, 0.72],
    [2.0, -0.4, 4.4, 0.9],
    [0.4, -1.4, 4.8, 0.6],
  ];

  // Les anciennes roues de fer deviennent des lustres-anneaux de laiton, à des hauteurs étagées.
  wheels.forEach(([dx, dz, y, scale]) => {
    parent.add(
      createRingChandelier({ x: x + dx, y: y - 0.9, z: z + dz, radius: 0.62 * scale, ceiling: 7.6 })
    );
  });
}

/**
 * Vitrine de maturation : caisson sombre, vitre frontale, étagères de viande.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} x Abscisse.
 * @param {number} z Ordonnée.
 * @returns {void}
 */
export function addMaturationCase(parent, x, z) {
  box(parent, MAT.iron, 2.2, 2.2, 0.8, x, 1.1, z);

  const pane = box(parent, MAT.glass, 2.0, 1.9, 0.04, x, 1.1, z - 0.42);
  pane.castShadow = false;

  for (let i = 0; i < 6; i += 1) {
    box(parent, MAT.meat, 0.3, 0.16, 0.28, x - 0.7 + (i % 3) * 0.7, 1.0 + Math.floor(i / 3) * 0.55, z);
  }

  box(parent, MAT.brass, 2.2, 0.05, 0.05, x, 2.2, z - 0.4);
}
