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
import { softBox } from './shapes.mjs';

/** Matériaux partagés. */
const MAT = {
  iron: LX.brass,
  brass: LX.brass,
  glass: LX.clearGlass,
  meat: new THREE.MeshStandardMaterial({ color: 0x8a2f2c, roughness: 0.75 }),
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
 * Construite dans son repère (longueur sur X, vitre côté −Z), puis posée et tournée.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {{ x: number, z: number, width: number, depth: number, rotation: number }} place
 *   Emprise du plan (floor-plan.mjs).
 * @returns {void}
 */
export function addMaturationCase(parent, { x, z, width, depth, rotation }) {
  const group = new THREE.Group();
  group.name = 'vitrine-maturation';
  box(group, MAT.iron, width, 2.2, depth, 0, 1.1, 0);

  const pane = box(group, MAT.glass, width - 0.2, 1.9, 0.04, 0, 1.1, -depth / 2 - 0.02);
  pane.castShadow = false;

  const pitch = (width - 0.8) / 2;
  for (let i = 0; i < 6; i += 1) {
    box(group, MAT.meat, 0.3, 0.16, 0.28, -pitch + (i % 3) * pitch, 1.0 + Math.floor(i / 3) * 0.55, 0);
  }

  box(group, MAT.brass, width, 0.05, 0.05, 0, 2.2, -depth / 2);
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  parent.add(group);
}
