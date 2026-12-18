/**
 * @file    src/world/facade-details.mjs
 * @brief   Détails de façade aux formes courbes : auvent en quart de cylindre festonné, lanternes à potence.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Sortis de facade.mjs : ce sont eux qui cassaient l'effet « boîtes » vu depuis le trottoir.
 */

import * as THREE from 'three/webgpu';

import { PALETTE, ROOM_ANCHORS, ROOM_LAYOUT } from './layout.mjs';

const Z = ROOM_LAYOUT.DEPTH / 2 + 0.02;
const DOOR = ROOM_ANCHORS.entrance;

const MAT = {
  iron: new THREE.MeshStandardMaterial({ color: 0x1e1e1c, roughness: 0.5, metalness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({
    color: 0x8fa6b2,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.42,
  }),
  awning: new THREE.MeshStandardMaterial({
    color: PALETTE.AWNING_RED,
    roughness: 0.72,
    side: THREE.DoubleSide,
  }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffe3b8 }),
};

/**
 * Auvent rouge : toile inclinée, jupe festonnée, bras laiton.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} width Largeur de l'auvent.
 * @returns {void}
 */
export function addAwning(parent, width) {
  const y = 3.45;
  const depth = 1.2;
  // Toile en quart de cylindre (auvent « à la hollandaise »), tendue du mur vers la rue.
  const cloth = new THREE.Mesh(
    new THREE.CylinderGeometry(depth, depth, width, 40, 1, true, 0, Math.PI / 2),
    MAT.awning
  );
  cloth.rotation.z = Math.PI / 2;
  cloth.position.set(DOOR.x, y - depth, Z);
  cloth.castShadow = true;
  parent.add(cloth);

  // Lambrequin festonné le long du bord avant.
  const valance = new THREE.Shape();
  const teeth = Math.floor(width / 0.3);
  const step = width / teeth;
  valance.moveTo(-width / 2, 0);
  for (let i = 0; i < teeth; i += 1) {
    const x0 = -width / 2 + i * step;
    valance.lineTo(x0, -0.12);
    valance.absarc(x0 + step / 2, -0.12, step / 2, Math.PI, 0, true);
  }
  valance.lineTo(width / 2, 0);
  valance.lineTo(-width / 2, 0);
  const skirt = new THREE.Mesh(new THREE.ShapeGeometry(valance, 6), MAT.awning);
  skirt.position.set(DOOR.x, y - depth, Z + depth);
  parent.add(skirt);
}

/**
 * Applique de façade : potence en fer et lanterne.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} x Abscisse.
 * @returns {void}
 */
export function addWallLantern(parent, x) {
  const lantern = new THREE.Group();
  // Potence en col de cygne.
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, -0.25, 0),
    new THREE.Vector3(0, 0.15, 0.05),
    new THREE.Vector3(0, 0.25, 0.45),
    new THREE.Vector3(0, 0.05, 0.5)
  );
  lantern.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.016, 8, false), MAT.iron));
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20), MAT.iron);
  plate.rotation.x = Math.PI / 2;
  plate.position.set(0, -0.05, 0.015);
  lantern.add(plate);
  // Lanterne hexagonale : chapeau, cage vitrée, ampoule, culot.
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.14, 6), MAT.iron);
  cap.position.set(0, -0.02, 0.5);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.3, 6, 1, true), MAT.glass);
  glass.position.set(0, -0.24, 0.5);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), MAT.glow);
  lamp.position.set(0, -0.22, 0.5);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.05, 0.05, 6), MAT.iron);
  foot.position.set(0, -0.415, 0.5);
  lantern.add(cap, glass, lamp, foot);
  lantern.position.set(x, 3.0, Z);
  parent.add(lantern);
}
