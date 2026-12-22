/**
 * @file    src/app/living-restaurant.mjs
 * @brief   Compose la vie du lieu : foule, portes, effets GPU (WGSL / compute), son spatial et musique.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Un seul abonné au statut des tables propage le changement partout : convives,
 *          colonnes de vapeur, sources sonores et compteurs. Les portes s'ouvrent devant le
 *          client comme devant le personnel, et la cuisine s'entend mieux porte ouverte.
 */

import { Vector3 } from 'three';

import { createAmbience } from '../audio/ambience.mjs';
import { createMusic } from '../audio/music.mjs';
import { createVenueSounds } from '../audio/venue-sounds.mjs';
import { TABLE_STATUS } from '../config/constants.mjs';
import { createDoorController } from '../interaction/doors.mjs';
import { createEffects } from '../render/effects.mjs';
import { night } from '../render/time-of-day.mjs';
import { createAmbienceHud } from '../ui/ambience-hud.mjs';
import { createCrowd } from '../world/people/crowd.mjs';

/**
 * Crée la composition.
 * @param {{ renderer: object, camera: import('three').Camera, restaurant: import('three').Object3D,
 *   tablesGroup: import('three').Group, hudContainer: HTMLElement,
 *   onGreet?: (who: string, text: string) => void }} options Dépendances.
 * @returns {{ onStatusChange: (id: string, status: string) => void,
 *   update: (dt: number, timeSeconds: number) => void, crowd: object, doors: object,
 *   startSound: () => Promise<void> }} Composition.
 */
export function createLivingRestaurant({ renderer, camera, restaurant, tablesGroup, hudContainer, onGreet }) {
  const crowd = createCrowd({ tablesGroup, onGreet });
  restaurant.add(crowd.object3D);

  const effects = createEffects({ renderer, restaurant, tablesGroup });
  const ambience = createAmbience({ camera, parent: restaurant });
  let venue = null;
  let music = null;
  const doors = createDoorController({
    root: restaurant,
    onEvent: (type, door) => venue?.onDoor(type, door),
  });

  /** Démarre salle, lieu et musique (exige un geste de l'utilisateur). */
  async function startSound() {
    await ambience.start();
    const listener = ambience.listener();
    if (!venue && listener) {
      venue = createVenueSounds({ listener, parent: restaurant, getOpenness: doors.openness });
      // Guitare calme au déjeuner, trio de jazz au dîner : la musique suit la lumière du créneau.
      music = createMusic({
        context: listener.context,
        destination: listener.getInput(),
        style: () => (night.value > 0.5 ? 'night' : 'day'),
      });
      music.start();
    }
    hud.setSound(true, music?.playing() ?? false);
  }

  const hud = createAmbienceHud({
    container: hudContainer,
    onToggleSound: async () => {
      if (ambience.playing()) ambience.stop();
      else await startSound();
      return ambience.playing();
    },
    onToggleMusic: async () => {
      if (!music) await startSound();
      else if (music.playing()) music.stop();
      else music.start();
      return music?.playing() ?? false;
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
    doors,
    startSound,
    /** Style de musique en cours (`day`, `night`), `null` tant que le son n'est pas lancé. */
    musicStyle: () => (music?.playing() ? music.style() : null),

    onStatusChange(id, status) {
      crowd.setTableStatus(id, status);
      refresh();
    },

    update(dt, timeSeconds) {
      // Position de l'utilisateur dans le repère du restaurant (identique en AR, où il est réduit).
      restaurant.worldToLocal(camera.getWorldPosition(viewer));
      crowd.update(dt, timeSeconds, viewer);
      doors.update(dt, viewer, crowd.walkers());
      effects.update();
      ambience.update(dt);
      venue?.update(dt);
    },
  };
}
