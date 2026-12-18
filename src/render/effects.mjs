/**
 * @file    src/render/effects.mjs
 * @brief   Effets WebGPU de l'ambiance : flammes WGSL, vapeur des plats et poussière dans la lumière.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Seul module qui dispatche des shaders de calcul. Importé par main.mjs uniquement :
 *          l'aperçu WebGL (tools/preview.html) n'en dépend pas.
 */

import { TABLE_STATUS } from '../config/constants.mjs';
import { BAR_ISLANDS } from '../world/people/nav-obstacles.mjs';
import { upgradeFlames } from './flames.mjs';
import { createParticleSystem } from './particles.mjs';

/** Hauteur d'émission : juste au-dessus du plat partagé (plateau à 0,80 m). */
const DISH_Y = 0.86;

/**
 * Crée les effets et les attache au restaurant (ils suivent donc la maquette en AR).
 * @param {{ renderer: import('three/webgpu').WebGPURenderer, restaurant: import('three').Object3D,
 *   tablesGroup: import('three').Group }} options Renderer, racine du restaurant, tables.
 * @returns {{ refreshEmitters: () => void, update: () => void, flames: number }} Effets.
 */
export function createEffects({ renderer, restaurant, tablesGroup }) {
  const flames = upgradeFlames(restaurant);

  const steam = createParticleSystem({ count: 3072, lifetime: 3.4, rise: 0.3, spread: 0.18, opacity: 0.16 });
  const dust = createParticleSystem({
    count: 1536,
    lifetime: 11,
    rise: 0.015,
    spread: 2.6,
    size: [0.012, 0.018],
    opacity: 0.35,
    color: 0xffd9a0,
    turbulence: 0.12,
  });
  restaurant.add(steam.object3D, dust.object3D);

  // Poussière en suspension dans le halo des lanternes des îlots de bar.
  dust.setEmitters(BAR_ISLANDS.map(({ x, z }) => ({ x, y: 2.2, z })));

  let initialised = false;

  return {
    flames,

    /** Recalcule les émetteurs de vapeur : une colonne par table occupée servant un plat partagé. */
    refreshEmitters() {
      const hot = tablesGroup.children
        .map((child) => child.userData)
        .filter((t) => t.status === TABLE_STATUS.OCCUPIED && (t.capacity >= 4 || t.shape === 'rect'))
        .map((t) => ({ x: t.x, y: DISH_Y, z: t.z }));
      steam.setEmitters(hot);
    },

    /** À appeler à chaque image, après l'initialisation du renderer. */
    update() {
      if (!initialised) {
        renderer.compute([steam.init, dust.init]);
        initialised = true;
      }
      renderer.compute([steam.compute, dust.compute]);
    },
  };
}
