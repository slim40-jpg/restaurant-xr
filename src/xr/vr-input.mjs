/**
 * @file    src/xr/vr-input.mjs
 * @brief   Comportement des entrées VR : survol haptique, sélection (gâchette / pincement), téléportation.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    À chaque image : rayon de chaque manette et de chaque main → table survolée (haptique),
 *          poignée maintenue → destination de téléportation validée, relâchée → déplacement via
 *          `XRReferenceSpace.getOffsetReferenceSpace(XRRigidTransform)`.
 */

import * as THREE from 'three/webgpu';

import { RAY_COLORS } from './controllers.mjs';
import { playHaptic } from './haptics.mjs';
import { sessionModeOf } from './session-config.mjs';
import { intersectFloor, isValidTeleport, pickTableAlongRay } from './table-ray.mjs';

/** Point de départ en VR : sur la terrasse, face à la porte et au portier. */
export const VR_SPAWN = Object.freeze({ x: 6.6, z: 9.6 });

const tmpMatrix = new THREE.Matrix4();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

/**
 * Crée le gestionnaire.
 * @param {{ renderer: object, scene: THREE.Scene, camera: THREE.Camera, restaurant: THREE.Object3D,
 *   controllers: THREE.Group[], hands: THREE.Group[], rays: THREE.Line[], getTables: () => object[],
 *   isWalkable: (x: number, z: number) => boolean, surfaceHeightAt: Function, colliders: object[],
 *   onHover?: (table: object|null) => void, onSelect: (table: object, source: XRInputSource|null) => void
 * }} deps Dépendances.
 * @returns {{ update: () => void, hovered: () => object|null }} Gestionnaire.
 */
export function createVRInput(deps) {
  const { renderer, scene, camera, restaurant, controllers, hands, rays, getTables } = deps;
  const pointers = [...controllers, ...hands];
  const state = new Map(pointers.map((p) => [p, { hovered: null, squeezing: false, target: null }]));
  let baseSpace = null;
  let pendingSpawn = false;
  const shift = new THREE.Vector3();

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.3, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: RAY_COLORS.teleport, transparent: true, opacity: 0.85 })
  );
  marker.visible = false;
  scene.add(marker);

  /** Rayon d'une manette (axe -Z) ou d'une main (poignet → métacarpe de l'index), repère restaurant. */
  function localRay(pointer) {
    if (pointer.joints) {
      const wrist = pointer.joints.wrist;
      const knuckle = pointer.joints['index-finger-metacarpal'];
      if (!wrist || !knuckle || !wrist.visible) return null;
      wrist.getWorldPosition(tmpA);
      knuckle.getWorldPosition(tmpB);
      tmpB.sub(tmpA).normalize();
      tmpA.addScaledVector(tmpB, 0.1);
    } else {
      if (!pointer.visible) return null;
      tmpA.setFromMatrixPosition(pointer.matrixWorld);
      tmpB.set(0, 0, -1).applyMatrix4(tmpMatrix.extractRotation(pointer.matrixWorld)).normalize();
    }
    restaurant.updateWorldMatrix(true, false);
    const inverse = tmpMatrix.copy(restaurant.matrixWorld).invert();
    const origin = tmpA.clone().applyMatrix4(inverse);
    const direction = tmpB.clone().transformDirection(inverse);
    return { origin, direction };
  }

  /**
   * Position monde de la tête. Lue dans la pose de l'image XR en cours (repère de base + décalage) :
   * à la première image de la session, la caméra porte encore la position de la visite à pied.
   * @returns {THREE.Vector3} Position (vecteur temporaire).
   */
  function headWorld() {
    const pose = renderer.xr.getFrame?.()?.getViewerPose(baseSpace);
    if (!pose) return camera.getWorldPosition(tmpA);
    const { x, y, z } = pose.transform.position;
    return tmpA.set(x + shift.x, y, z + shift.z);
  }

  function teleportTo(point) {
    if (!baseSpace) return;
    const target = restaurant.localToWorld(new THREE.Vector3(point.x, 0, point.z));
    headWorld();
    shift.x += target.x - tmpA.x;
    shift.z += target.z - tmpA.z;
    const transform = new globalThis.XRRigidTransform({ x: -shift.x, y: 0, z: -shift.z, w: 1 });
    renderer.xr.setReferenceSpace(baseSpace.getOffsetReferenceSpace(transform));
  }

  controllers.forEach((controller) => {
    controller.addEventListener('selectstart', () => {
      const s = state.get(controller);
      if (!s.hovered) return;
      playHaptic(controller.userData.inputSource, 'select');
      deps.onSelect(s.hovered, controller.userData.inputSource ?? null);
    });
    controller.addEventListener('squeezestart', () => (state.get(controller).squeezing = true));
    controller.addEventListener('squeezeend', () => {
      const s = state.get(controller);
      s.squeezing = false;
      if (s.target) {
        teleportTo(s.target);
        playHaptic(controller.userData.inputSource, 'teleport');
      }
      s.target = null;
    });
  });
  hands.forEach((hand) => {
    hand.addEventListener('pinchend', () => {
      const s = state.get(hand);
      if (s.hovered) deps.onSelect(s.hovered, null);
    });
  });

  renderer.xr.addEventListener('sessionstart', () => {
    baseSpace = renderer.xr.getReferenceSpace();
    shift.set(0, 0, 0);
    // En VR uniquement : on entre dans la scène devant la porte, pas au milieu des tables.
    // (window.requestAnimationFrame ne tourne pas pendant une session immersive : on attend la boucle XR.)
    pendingSpawn = sessionModeOf(renderer.xr.getSession()) === 'immersive-vr';
  });
  renderer.xr.addEventListener('sessionend', () => (baseSpace = null));

  return {
    hovered: () => [...state.values()].find((s) => s.hovered)?.hovered ?? null,

    update() {
      if (!renderer.xr.isPresenting || sessionModeOf(renderer.xr.getSession()) !== 'immersive-vr') return;
      if (pendingSpawn) {
        pendingSpawn = false;
        teleportTo(VR_SPAWN);
      }
      marker.visible = false;
      const tables = getTables();
      pointers.forEach((pointer, i) => {
        const s = state.get(pointer);
        const ray = localRay(pointer);
        const hit = ray ? pickTableAlongRay(ray, tables) : null;
        const next = hit?.table ?? null;
        if (next && next !== s.hovered) {
          playHaptic(pointer.userData.inputSource, 'hover');
          deps.onHover?.(next);
        }
        s.hovered = next;

        s.target = null;
        if (s.squeezing && ray) {
          const floor = intersectFloor(ray);
          const ok =
            floor &&
            deps.isWalkable(floor.x, floor.z) &&
            isValidTeleport(floor, deps.surfaceHeightAt, deps.colliders);
          if (floor) {
            marker.position.copy(restaurant.localToWorld(new THREE.Vector3(floor.x, 0.01, floor.z)));
            marker.material.color.setHex(ok ? RAY_COLORS.teleport : 0xff5a5a);
            marker.visible = true;
          }
          s.target = ok ? floor : null;
        }
        const line = rays[i];
        if (line) {
          line.material.color.setHex(
            s.squeezing ? RAY_COLORS.teleport : next ? RAY_COLORS.hover : RAY_COLORS.idle
          );
          line.scale.z = hit ? Math.max(0.2, hit.distance * restaurant.scale.x) : 5;
        }
      });
    },
  };
}
