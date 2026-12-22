/**
 * @file    src/app/visit.mjs
 * @brief   Visite hors casque : marche, essai de place, clics (table, porte, sol) et carte d'accueil.
 * @author  Wassim Hajji
 * @date    2026-12-18
 * @role    Regroupe le parcours du client à l'écran pour que `main.mjs` reste du câblage pur.
 */

import * as THREE from 'three';

import { enablePointerSelection } from '../interaction/pointer.mjs';
import { createSeatPreview } from '../interaction/seat-preview.mjs';
import { createWalkMode } from '../interaction/walk-mode.mjs';
import { formatSlot } from '../net/slots.mjs';
import { fadeHintLater } from '../ui/declutter.mjs';
import { createSeatHud } from '../ui/seat-hud.mjs';
import { toast } from '../ui/toast.mjs';
import { createWelcome } from '../ui/welcome.mjs';
import { LEVELS } from '../world/layout.mjs';
import { walkObstacleColliders } from '../world/people/nav-obstacles.mjs';
import { WALK_COLLIDERS, surfaceHeightAt } from '../world/walkable.mjs';
import { createArrival } from './arrival.mjs';
import { createTour } from './tour.mjs';

/** Point d'apparition : sur le trottoir, face à la porte d'entrée. */
export const VISIT_START = Object.freeze({ x: 7.2, z: 12.6, yaw: 0 });

/**
 * Crée la visite.
 * @param {{ renderer: object, camera: THREE.Camera, container: HTMLElement, tablesGroup: THREE.Group,
 *   life: { doors: object, startSound: () => Promise<void> }, pickTable: (ray: THREE.Ray) => object|null,
 *   reserveTable: (table: object) => Promise<boolean>, slot: () => { date: string, time: string },
 *   partySize: () => number, openTable: (table: object) => void, toolbar: HTMLElement }} deps Dépendances.
 * @returns {{ walkMode: object, seatPreview: object, arrival: object, tour: object,
 *   trySeat: (table: object) => void, update: (dt: number) => void }} Visite.
 */
export function createVisit(deps) {
  const { renderer, camera, container, tablesGroup, life, pickTable, reserveTable } = deps;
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

  const getTables = () => tablesGroup.children.map((child) => child.userData);
  const caption = () => formatSlot(deps.slot()).replace(/^./, (c) => c.toUpperCase());
  const arrival = createArrival({ camera, walkMode, caption });
  const tour = createTour({
    camera,
    walkMode,
    toolbar: deps.toolbar,
    getTables,
    partySize: () => deps.partySize(),
    timeLabel: () => deps.slot().time.replace(':', 'h'),
    onSeat: (table) => trySeat(table),
    onOpenTable: (table) => deps.openTable(table),
  });
  const startHintTimer = fadeHintLater(document.getElementById('nav-hint'));

  renderer.xr.addEventListener('sessionstart', () => {
    arrival.skip();
    tour.stop();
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
      if (arrival.playing() || tour.active()) return;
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

  // Plan large de la rue derrière la carte d'accueil, puis l'entrée par la porte.
  arrival.idle();
  createWelcome({
    onEnter: (withSound) => {
      soundWanted = withSound;
      if (withSound) void life.startSound();
      arrival.play(() => {
        startHintTimer();
        tour.invite();
      });
    },
  });

  /** S'asseoir à une table (depuis sa fiche) ; le son démarre si le client l'a accepté. */
  function trySeat(table) {
    tour.stop();
    if (!seatPreview.enter(table.id))
      toast('Toutes les chaises de cette table sont prises.', { tone: 'error' });
    else if (soundWanted) void life.startSound();
  }

  return {
    walkMode,
    seatPreview,
    arrival,
    tour,
    trySeat,
    update(dt) {
      if (arrival.update(dt) || tour.update(dt)) return;
      if (seatPreview.active()) seatPreview.update(dt);
      else if (walkMode.isEnabled()) walkMode.update(dt);
    },
  };
}
