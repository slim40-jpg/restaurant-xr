/**
 * @file    src/app/visit.mjs
 * @brief   Visite hors casque : marche, essai de place, clics (table, porte, sol) et carte d'accueil.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Regroupe le parcours du client à l'écran pour que `main.mjs` reste du câblage pur.
 */

import * as THREE from 'three';

import { enablePointerSelection } from '../interaction/pointer.mjs';
import { createSeatPreview } from '../interaction/seat-preview.mjs';
import { createWalkMode } from '../interaction/walk-mode.mjs';
import { createSeatHud } from '../ui/seat-hud.mjs';
import { toast } from '../ui/toast.mjs';
import { createWelcome } from '../ui/welcome.mjs';
import { LEVELS } from '../world/layout.mjs';
import { walkObstacleColliders } from '../world/people/nav-obstacles.mjs';
import { WALK_COLLIDERS, surfaceHeightAt } from '../world/walkable.mjs';

/** Point d'apparition : sur le trottoir, face à la porte d'entrée. */
export const VISIT_START = Object.freeze({ x: 7.2, z: 12.6, yaw: 0 });

/**
 * Crée la visite.
 * @param {{ renderer: object, camera: THREE.Camera, container: HTMLElement, tablesGroup: THREE.Group,
 *   life: { doors: object, startSound: () => Promise<void> }, pickTable: (ray: THREE.Ray) => object|null,
 *   reserveTable: (table: object) => Promise<boolean> }} deps Dépendances.
 * @returns {{ walkMode: object, seatPreview: object, trySeat: (table: object) => void,
 *   update: (dt: number) => void }} Visite.
 */
export function createVisit({ renderer, camera, container, tablesGroup, life, pickTable, reserveTable }) {
  const walkMode = createWalkMode({
    camera,
    domElement: container,
    colliders: [...WALK_COLLIDERS, ...walkObstacleColliders()],
    surfaceHeightAt,
    levels: LEVELS,
    start: VISIT_START,
  });
  walkMode.enable();

  let soundWanted = true;
  const seatHud = createSeatHud({
    getTables: () => tablesGroup.children.map((child) => child.userData),
    onReserve: (table) => reserveTable(table),
    onLeave: () => seatPreview.leave(),
    onNext: (step) => seatPreview.next(step),
  });
  const seatPreview = createSeatPreview({
    camera,
    domElement: container,
    walkMode,
    tablesGroup,
    onChange: (seat) => {
      seatHud.show(seat);
      document.body.classList.toggle('is-seated', Boolean(seat));
    },
  });

  renderer.xr.addEventListener('sessionstart', () => {
    seatPreview.leave();
    walkMode.disable();
  });
  renderer.xr.addEventListener('sessionend', () => walkMode.enable());

  const raycaster = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const floorHit = new THREE.Vector3();

  /** Vantail de porte touché par le rayon (à moins de 6 m), ou `null`. */
  function pickDoor(ray) {
    raycaster.ray.copy(ray);
    const hit = raycaster.intersectObjects(life.doors.meshes, false)[0];
    return hit && hit.distance < 6 ? hit.object.userData.doorPivot : null;
  }

  enablePointerSelection({
    domElement: container,
    camera,
    select: (ray) => {
      const door = pickDoor(ray);
      if (seatPreview.active()) {
        if (door) life.doors.toggle(door);
        return;
      }
      if (pickTable(ray)) return;
      if (door) return life.doors.toggle(door);
      // Clic au sol : le visiteur s'y rend à pied et s'arrête devant un obstacle.
      if (ray.intersectPlane(floor, floorHit) && floorHit.distanceTo(camera.position) < 16) {
        if (surfaceHeightAt(floorHit.x, floorHit.z) !== null) walkMode.goTo(floorHit.x, floorHit.z);
      }
    },
  });

  createWelcome({
    onEnter: (withSound) => {
      soundWanted = withSound;
      if (withSound) void life.startSound();
    },
  });

  return {
    walkMode,
    seatPreview,
    /** S'asseoir à une table (depuis sa fiche) ; le son démarre si le client l'a accepté. */
    trySeat(table) {
      if (!seatPreview.enter(table.id))
        toast('Toutes les chaises de cette table sont prises.', { tone: 'error' });
      else if (soundWanted) void life.startSound();
    },
    update(dt) {
      if (seatPreview.active()) seatPreview.update(dt);
      else if (walkMode.isEnabled()) walkMode.update(dt);
    },
  };
}
