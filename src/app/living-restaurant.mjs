/**
 * @file    src/app/living-restaurant.mjs
 * @brief   Compose la vie du lieu : foule, effets GPU (WGSL / compute) et son spatial, liés aux tables.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Un seul abonné au statut des tables propage le changement partout : convives,
 *          colonnes de vapeur, sources sonores et compteurs.
 */

import { Vector3 } from 'three';

import { createAmbience } from '../audio/ambience.mjs';
import { TABLE_STATUS } from '../config/constants.mjs';
import { createEffects } from '../render/effects.mjs';
import { createAmbienceHud } from '../ui/ambience-hud.mjs';
import { createCrowd } from '../world/people/crowd.mjs';

/**
 * Crée la composition.
 * @param {{ renderer: object, camera: import('three').Camera, restaurant: import('three').Object3D,
 *   tablesGroup: import('three').Group, hudContainer: HTMLElement,
 *   onGreet?: (who: string, text: string) => void }} options Dépendances.
 * @returns {{ onStatusChange: (id: string, status: string) => void,
 *   update: (dt: number, timeSeconds: number) => void, crowd: object }} Composition.
 */
export function createLivingRestaurant({ renderer, camera, restaurant, tablesGroup, hudContainer, onGreet }) {
  const crowd = createCrowd({ tablesGroup, onGreet });
  restaurant.add(crowd.object3D);

  const effects = createEffects({ renderer, restaurant, tablesGroup });
  const ambience = createAmbience({ camera, parent: restaurant });
  const hud = createAmbienceHud({
    container: hudContainer,
    onToggleSound: async () => {
      if (ambience.playing()) ambience.stop();
      else await ambience.start();
      return ambience.playing();
    },
  });

  const viewer = new Vector3();
  const tables = () => tablesGroup.children.map((child) => child.userData);

  function refresh() {
    effects.refreshEmitters();
    ambience.setSources(tables().filter((t) => t.status === TABLE_STATUS.OCCUPIED));
    const { diners, staff } = crowd.stats();
    hud.setStats({ diners, staff, free: tables().filter((t) => t.status === TABLE_STATUS.AVAILABLE).length });
  }
  refresh();

  return {
    crowd,

    onStatusChange(id, status) {
      crowd.setTableStatus(id, status);
      refresh();
    },

    update(dt, timeSeconds) {
      // Position de l'utilisateur dans le repère du restaurant (identique en AR, où il est réduit).
      restaurant.worldToLocal(camera.getWorldPosition(viewer));
      crowd.update(dt, timeSeconds, viewer);
      effects.update();
      ambience.update(dt);
    },
  };
}
