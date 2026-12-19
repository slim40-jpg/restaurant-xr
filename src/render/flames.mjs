/**
 * @file    src/render/flames.mjs
 * @brief   Flammes de bougie vivantes : matériau nodal dont couleur et forme viennent du WGSL.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Remplace le cône orange figé des bougies par une flamme qui vacille, s'étire et
 *          change de teinte — chaque bougie avec sa propre graine (position monde).
 */

import * as THREE from 'three/webgpu';
import { float, floor, hash, mix, positionLocal, positionWorld, sin, time, vec3 } from 'three/tsl';

import { shaderFlameColor, shaderFlameFlicker } from './shader-library.mjs';

/** Hauteur du cône de flamme de tableware.mjs (centré sur l'origine). */
const FLAME_HEIGHT = 0.05;

/**
 * Construit le matériau de flamme.
 * @returns {THREE.MeshBasicNodeMaterial} Matériau partagé par toutes les bougies.
 */
export function createFlameMaterial() {
  const material = new THREE.MeshBasicNodeMaterial();
  // Graine par bougie : la cellule de 30 cm contenant la flamme (stable, sans attribut dédié).
  const cell = floor(positionWorld.xz.mul(3.3));
  const seed = hash(cell.x.mul(157).add(cell.y.mul(311)).add(4096));
  const flicker = shaderFlameFlicker(time, seed);
  const v = positionLocal.y.div(FLAME_HEIGHT).add(0.5).clamp(0, 1);

  // La pointe ondule plus que la base ; la flamme s'allonge quand elle s'intensifie.
  const sway = sin(time.mul(7.3).add(seed.mul(40)))
    .mul(0.0045)
    .mul(v.mul(v));
  material.positionNode = vec3(
    positionLocal.x.mul(mix(float(1.05), float(0.85), v)).add(sway),
    positionLocal.y.mul(flicker.mul(0.5).add(0.6)),
    positionLocal.z.mul(mix(float(1.05), float(0.85), v))
  );
  material.colorNode = shaderFlameColor(v, flicker);
  material.name = 'rxr-flame';
  return material;
}

/**
 * Remplace le matériau des flammes marquées `userData.flame` dans un graphe de scène.
 * @param {THREE.Object3D} root Racine à parcourir.
 * @returns {number} Nombre de flammes converties.
 */
export function upgradeFlames(root) {
  const material = createFlameMaterial();
  let count = 0;
  root.traverse((node) => {
    if (node.isMesh && node.material?.userData?.flame) {
      node.material = material;
      count += 1;
    }
  });
  return count;
}
