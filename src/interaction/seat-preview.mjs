/**
 * @file    src/interaction/seat-preview.mjs
 * @brief   « S'asseoir pour voir » : la caméra rejoint une chaise libre, s'assoit et laisse regarder autour.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Avant de réserver, le client juge sa place les yeux à 1,18 m : vue, lumière, voisins, bruit.
 *          La marche est en pause pendant l'essai et reprend là où le client s'était arrêté.
 */

import * as THREE from 'three';

/** Hauteur des yeux d'une personne assise (m). */
export const SEATED_EYE = 1.18;
/** Durée du trajet vers la chaise (s). */
const TRAVEL = 1.5;
const DRAG = 0.0042;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Pose d'œil d'une chaise : un peu en retrait du centre de l'assise, tournée vers la table.
 * @param {{ x: number, z: number }} chair Position monde de la chaise.
 * @param {{ x: number, z: number }} table Centre monde de la table.
 * @param {number} floor Altitude du sol.
 * @returns {{ x: number, y: number, z: number, yaw: number, pitch: number }} Pose de caméra.
 */
export function seatPose(chair, table, floor = 0) {
  const dx = table.x - chair.x;
  const dz = table.z - chair.z;
  const d = Math.hypot(dx, dz) || 1;
  return {
    x: chair.x - (dx / d) * 0.06,
    y: floor + SEATED_EYE,
    z: chair.z - (dz / d) * 0.06,
    yaw: Math.atan2(-dx, -dz),
    pitch: -0.2,
  };
}

/**
 * Crée l'essai de place.
 * @param {{ camera: THREE.Camera, domElement: HTMLElement, walkMode: object,
 *   tablesGroup: THREE.Group, onChange?: (seat: object|null) => void }} deps Dépendances.
 * @returns {{ enter: (tableId: string) => boolean, leave: () => void, next: (step: number) => void,
 *   active: () => boolean, update: (dt: number) => void }} Essai de place.
 */
export function createSeatPreview({ camera, domElement, walkMode, tablesGroup, onChange = () => {} }) {
  let current = null; // { table, chairs, index }
  let from = null;
  let to = null;
  let t = 1;
  let look = { yaw: 0, pitch: 0 };
  let drag = null;
  let saved = null;

  const world = new THREE.Vector3();
  const tableWorld = new THREE.Vector3();

  function setMarker(table, visible) {
    if (table.userData.marker) table.userData.marker.visible = visible;
  }

  function freeChairs(table) {
    return table.children.filter((c) => c.userData?.isChair && !c.children.some((k) => k.userData?.isPerson));
  }

  function poseFor(table, chair) {
    chair.getWorldPosition(world);
    table.getWorldPosition(tableWorld);
    return seatPose(world, tableWorld, tableWorld.y);
  }

  function travelTo(pose) {
    from = {
      x: camera.position.x,
      y: camera.position.y,
      z: camera.position.z,
      yaw: camera.rotation.y,
      pitch: camera.rotation.x,
    };
    to = pose;
    look = { yaw: 0, pitch: 0 };
    t = 0;
  }

  function emit() {
    if (!current) return onChange(null);
    const chair = current.chairs[current.index];
    chair.getWorldPosition(world);
    onChange({
      table: current.table.userData,
      index: current.index,
      count: current.chairs.length,
      x: world.x,
      z: world.z,
    });
  }

  function onKey(event) {
    if (!current) return;
    if (event.key === 'Escape') leave();
    else if (event.key === 'ArrowRight') next(1);
    else if (event.key === 'ArrowLeft') next(-1);
  }
  const onDown = (e) => (drag = current ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null);
  const onMove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    look.yaw += (e.clientX - drag.x) * DRAG;
    look.pitch = Math.max(-0.9, Math.min(0.7, look.pitch + (e.clientY - drag.y) * DRAG));
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const onUp = () => (drag = null);
  window.addEventListener('keydown', onKey);
  domElement.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  /** Change de chaise autour de la même table. */
  function next(step) {
    if (!current || current.chairs.length < 2) return;
    current.index = (current.index + step + current.chairs.length) % current.chairs.length;
    travelTo(poseFor(current.table, current.chairs[current.index]));
    emit();
  }

  /** Va s'asseoir à la table `tableId` ; `false` si aucune chaise n'est libre. */
  function enter(tableId) {
    const table = tablesGroup.children.find((c) => c.userData?.id === tableId);
    const chairs = table ? freeChairs(table) : [];
    if (!chairs.length) return false;
    if (!current) saved = walkMode.position();
    else if (current.table !== table) setMarker(current.table, true);
    walkMode.disable();
    // Le jeton de statut flotte à hauteur d'yeux : on le masque pendant l'essai.
    setMarker(table, false);
    // Première chaise : la plus éloignée du centre de la salle, donc tournée vers elle.
    const reach = (c) => c.getWorldPosition(world).setY(0).length();
    const index = chairs.reduce((best, c, i) => (reach(c) > reach(chairs[best]) ? i : best), 0);
    current = { table, chairs, index };
    travelTo(poseFor(table, chairs[index]));
    emit();
    return true;
  }

  /** Se lève et reprend la visite à pied à côté de la table. */
  function leave() {
    if (!current) return;
    const pose = to;
    setMarker(current.table, true);
    current = null;
    walkMode.place(saved ?? { x: pose.x, z: pose.z, yaw: pose.yaw });
    walkMode.enable();
    emit();
  }

  return {
    enter,
    leave,
    next,
    active: () => current !== null,
    update(dt) {
      if (!current || !to) return;
      t = Math.min(1, t + dt / TRAVEL);
      const k = ease(t);
      // Le trajet passe à hauteur debout puis « s'assoit » sur la dernière seconde.
      const standing = from.y + (to.y + 0.47 - from.y) * Math.min(1, k * 1.4);
      const sit = Math.max(0, (t - 0.6) / 0.4);
      camera.rotation.order = 'YXZ';
      camera.position.set(
        from.x + (to.x - from.x) * k,
        standing - 0.47 * ease(sit),
        from.z + (to.z - from.z) * k
      );
      camera.rotation.set(
        from.pitch + (to.pitch + look.pitch - from.pitch) * k,
        from.yaw + wrap(to.yaw + look.yaw - from.yaw) * k,
        0
      );
    },
  };
}
