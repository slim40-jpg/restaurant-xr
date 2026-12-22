/**
 * @file    src/world/light-pools.mjs
 * @brief   Flaques de lumière chaude : sur chaque plateau et au sol autour de chaque table, le soir.
 * @author  Wassim Hajji — Monde 3D
 * @date    2026-12-22
 * @role    Une salle de luxe le soir n'est pas éclairée uniformément : la lumière tombe sur les tables
 *          et laisse les allées dans la pénombre. Une vraie lumière par table coûterait trop cher ;
 *          un disque additif au dégradé radial produit la même lecture pour le prix d'un quad.
 *          L'intensité suit l'uniform `night` (render/time-of-day.mjs) : rien en plein jour.
 */

import * as THREE from 'three/webgpu';
import { clamp, color, float, pow, uv } from 'three/tsl';

import { night } from '../render/time-of-day.mjs';
import { LEVEL_HEIGHT, TABLE_CATALOGUE } from './layout.mjs';
import { TABLE_TOP_Y, tableTop } from './seat-layout.mjs';

/** Surface du plateau, où se posent les flaques du dessus. */
export const TOP_Y = TABLE_TOP_Y;
/** Réglages des deux flaques : rayon relatif à la table, intensité, profil du dégradé. */
export const POOLS = Object.freeze({
  top: Object.freeze({ scale: 0.95, strength: 0.32, falloff: 1.4, lift: 0.002 }),
  floor: Object.freeze({ scale: 2.3, strength: 0.2, falloff: 2.2, lift: 0.006 }),
});
const WARM = 0xffb36b;

/**
 * Matériau additif : centre chaud qui s'éteint vers le bord, éteint le jour.
 * @param {{ strength: number, falloff: number }} pool Réglage de la flaque.
 * @returns {THREE.MeshBasicNodeMaterial} Matériau partagé par toutes les flaques du même type.
 */
export function poolMaterial({ strength, falloff }) {
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const edge = uv().sub(0.5).length().mul(2);
  material.colorNode = color(WARM);
  material.opacityNode = pow(clamp(float(1).sub(edge), 0, 1), falloff)
    .mul(strength)
    .mul(night);
  return material;
}

const GEO = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);

/**
 * Crée les flaques de toutes les tables du plan.
 * @returns {THREE.Group} Disques additifs, non sélectionnables (`userData.decorative`).
 */
export function createLightPools() {
  const group = new THREE.Group();
  group.name = 'light-pools';
  const materials = { top: poolMaterial(POOLS.top), floor: poolMaterial(POOLS.floor) };
  TABLE_CATALOGUE.forEach((entry) => {
    const { halfLength, halfBreadth } = tableTop(entry);
    const base = LEVEL_HEIGHT[entry.level];
    for (const [kind, y] of [
      ['top', TOP_Y],
      ['floor', 0],
    ]) {
      const pool = new THREE.Mesh(GEO, materials[kind]);
      const { scale, lift } = POOLS[kind];
      pool.scale.set(halfLength * scale, 1, halfBreadth * scale);
      pool.position.set(entry.x, base + y + lift, entry.z);
      pool.rotation.y = entry.rotation;
      pool.renderOrder = 2;
      pool.userData.decorative = true;
      group.add(pool);
    }
  });
  return group;
}
