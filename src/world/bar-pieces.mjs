/**
 * @file    src/world/bar-pieces.mjs
 * @brief   Pièces de bar arrondies : îlot en stade (marbre, noyer cannelé, laiton), tabouret capitonné.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Remplace les comptoirs en parallélépipèdes par des volumes à angles ronds, comme en vrai.
 */

import * as THREE from 'three/webgpu';

import { MATERIALS as LX, tiled } from './materials.mjs';
import { railLoop, roundedSlab } from './shapes.mjs';

/** Profil tourné du coussin d'assise : bombé, avec un passepoil. */
const CUSHION = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.17, 0],
    [0.195, 0.02],
    [0.2, 0.045],
    [0.185, 0.07],
    [0.12, 0.085],
    [0, 0.088],
  ].map(([r, y]) => new THREE.Vector2(r, y)),
  32
);
const PEDESTAL = new THREE.CylinderGeometry(0.028, 0.032, 0.66, 16);
const BASE = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.21, 0],
    [0.215, 0.012],
    [0.06, 0.04],
    [0, 0.045],
  ].map(([r, y]) => new THREE.Vector2(r, y)),
  32
);
const FOOT_RING = new THREE.TorusGeometry(0.17, 0.012, 8, 40).rotateX(Math.PI / 2);
const BACK_RING = new THREE.TorusGeometry(0.18, 0.011, 8, 40, Math.PI * 0.9).rotateX(Math.PI / 2);

/**
 * Tabouret de bar : socle tourné, colonne, repose-pied annulaire, coussin en cuir et dosseret.
 * @param {THREE.Material} [leather] Revêtement de l'assise.
 * @returns {THREE.Group} Tabouret posé à l'origine, dosseret vers -Z.
 */
export function createBarStool(leather = LX.leatherOxblood) {
  const stool = new THREE.Group();
  const add = (geometry, material, y) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    stool.add(mesh);
    return mesh;
  };
  add(BASE, LX.bronze, 0);
  add(PEDESTAL, LX.brassSatin, 0.36);
  add(FOOT_RING, LX.brass, 0.3);
  add(CUSHION, leather, 0.69);
  const back = add(BACK_RING, LX.brass, 0.86);
  back.rotation.y = Math.PI * 0.55;
  [-0.6, 0.6].forEach((a) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), LX.brass);
    post.position.set(Math.sin(a) * 0.18, 0.8, -Math.cos(a) * 0.18);
    stool.add(post);
  });
  return stool;
}

/**
 * Îlot de bar en stade : plateau de marbre débordant, corps en noyer cannelé, plinthe de bronze,
 * repose-pied en laiton sur tout le pourtour.
 * @param {number} length Longueur (X).
 * @param {number} depth Profondeur (Z).
 * @param {{ top?: THREE.Material, body?: THREE.Material }} [finish] Matières du plateau et du corps.
 * @returns {THREE.Group} Îlot centré à l'origine, plateau à 1,08 m.
 */
export function createBarIsland(length, depth, finish = {}) {
  const island = new THREE.Group();
  const top = new THREE.Mesh(roundedSlab(length, depth, 0.06, depth * 0.45), finish.top ?? LX.nero);
  top.position.y = 1.02;
  const body = new THREE.Mesh(
    roundedSlab(length - 0.22, depth - 0.22, 0.86, (depth - 0.22) * 0.45),
    finish.body ?? tiled(LX.walnutFluted, length * 1.5, 1)
  );
  body.position.y = 0.14;
  const plinth = new THREE.Mesh(
    roundedSlab(length - 0.3, depth - 0.3, 0.14, (depth - 0.3) * 0.45),
    LX.bronze
  );
  const rail = new THREE.Mesh(railLoop(length + 0.06, depth + 0.06, (depth + 0.06) * 0.45, 0.022), LX.brass);
  rail.position.y = 0.22;
  const lip = new THREE.Mesh(railLoop(length - 0.02, depth - 0.02, (depth - 0.02) * 0.45, 0.012), LX.brass);
  lip.position.y = 1.02;
  [top, body, plinth, rail].forEach((mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  island.add(top, body, plinth, rail, lip);
  return island;
}
