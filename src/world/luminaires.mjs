/**
 * @file    src/world/luminaires.mjs
 * @brief   Luminaires du décor luxe : suspensions en dôme de laiton et lustres-anneaux à ampoules.
 * @author  Wassim Hajji (assisté par Claude) — Monde 3D
 * @date    2026-12-18
 * @role    Les luminaires font l'ambiance : coques tournées (LatheGeometry) au profil doux,
 *          diffuseurs opalins et ampoules assez lumineux pour déclencher le halo (render/look.mjs).
 *          Purement décoratifs : l'éclairage réel reste dans core/scene.mjs (budget de lumières).
 */

import * as THREE from 'three/webgpu';

import { MATERIALS } from './materials.mjs';

/** Profil d'un dôme (rayon, hauteur), du sommet au bord, légèrement évasé en bas. */
const DOME_PROFILE = [
  [0.0, 0.3],
  [0.05, 0.3],
  [0.07, 0.27],
  [0.16, 0.22],
  [0.24, 0.13],
  [0.29, 0.04],
  [0.3, 0.0],
].map(([r, y]) => new THREE.Vector2(r, y));

const shellMaterial = MATERIALS.brassSatin.clone();
shellMaterial.side = THREE.DoubleSide;

const GEO = {
  dome: new THREE.LatheGeometry(DOME_PROFILE, 40),
  diffuser: new THREE.CircleGeometry(0.27, 32).rotateX(Math.PI / 2),
  cap: new THREE.CylinderGeometry(0.035, 0.05, 0.06, 16),
  cable: new THREE.CylinderGeometry(0.006, 0.006, 1, 6),
  ring: new THREE.TorusGeometry(1, 0.022, 12, 96),
  bulb: new THREE.SphereGeometry(0.032, 12, 8),
  socket: new THREE.CylinderGeometry(0.014, 0.014, 0.05, 8),
};

/**
 * Câble vertical entre deux hauteurs.
 * @param {number} x Abscisse.
 * @param {number} z Ordonnée.
 * @param {number} bottom Bas du câble.
 * @param {number} top Point d'accroche.
 * @returns {THREE.Mesh} Câble.
 */
function cable(x, z, bottom, top) {
  const mesh = new THREE.Mesh(GEO.cable, MATERIALS.bronze);
  mesh.scale.y = Math.max(0.01, top - bottom);
  mesh.position.set(x, (top + bottom) / 2, z);
  return mesh;
}

/**
 * Suspension en dôme de laiton satiné, diffuseur opalin allumé dessous.
 * @param {{ x: number, y: number, z: number, ceiling: number }} at Bord bas du dôme et plafond.
 * @returns {THREE.Group} Luminaire.
 */
export function createDomePendant({ x, y, z, ceiling }) {
  const group = new THREE.Group();
  group.name = 'dome-pendant';
  const dome = new THREE.Mesh(GEO.dome, shellMaterial);
  dome.position.set(x, y, z);
  dome.castShadow = true;
  const diffuser = new THREE.Mesh(GEO.diffuser, MATERIALS.opal);
  diffuser.position.set(x, y + 0.01, z);
  const cap = new THREE.Mesh(GEO.cap, MATERIALS.brass);
  cap.position.set(x, y + 0.33, z);
  group.add(dome, diffuser, cap, cable(x, z, y + 0.36, ceiling));
  return group;
}

/**
 * Lustre-anneau : cercle de laiton poli couronné d'ampoules, suspendu par trois câbles.
 * @param {{ x: number, y: number, z: number, radius: number, ceiling: number, bulbs?: number }} at
 *   Centre de l'anneau, rayon, plafond et nombre d'ampoules.
 * @returns {THREE.Group} Luminaire.
 */
export function createRingChandelier({ x, y, z, radius, ceiling, bulbs = 14 }) {
  const group = new THREE.Group();
  group.name = 'ring-chandelier';
  const ring = new THREE.Mesh(GEO.ring, MATERIALS.brass);
  ring.scale.setScalar(radius);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, y, z);
  ring.castShadow = true;
  group.add(ring);
  for (let i = 0; i < bulbs; i += 1) {
    const a = (i / bulbs) * Math.PI * 2;
    const bx = x + Math.cos(a) * radius;
    const bz = z + Math.sin(a) * radius;
    const socket = new THREE.Mesh(GEO.socket, MATERIALS.brass);
    socket.position.set(bx, y + 0.035, bz);
    const bulb = new THREE.Mesh(GEO.bulb, MATERIALS.filament);
    bulb.position.set(bx, y + 0.085, bz);
    group.add(socket, bulb);
  }
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    group.add(cable(x + Math.cos(a) * radius, z + Math.sin(a) * radius, y, ceiling));
  }
  return group;
}
