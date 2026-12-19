/**
 * @file    src/app/xr-wiring.mjs
 * @brief   Branche toutes les entrées immersives (VR et AR) sur la salle et sur les réservations.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Composition XR hors de main.mjs : manettes et mains (survol haptique, réservation à la
 *          gâchette, téléportation), signe de la main (body-tracking) auquel répond l'accueil,
 *          ardoise d'accueil en couche de composition (layers) et mode AR (hit-test, ancres,
 *          plans, profondeur, lumière, DOM overlay).
 */

import { Vector3 } from 'three/webgpu';

import { TABLE_STATUS } from '../config/constants.mjs';
import { matchSessionToBackend } from '../core/backend-route.mjs';
import { toast } from '../ui/toast.mjs';
import { WALK_COLLIDERS, surfaceHeightAt } from '../world/walkable.mjs';
import { setupAR } from '../xr/ar.mjs';
import { createBodyGestures } from '../xr/body-gestures.mjs';
import { setupControllers } from '../xr/controllers.mjs';
import { playHaptic } from '../xr/haptics.mjs';
import { createMenuLayer } from '../xr/menu-layer.mjs';
import { sessionModeOf, trackSessionModes } from '../xr/session-config.mjs';
import { createVRInput } from '../xr/vr-input.mjs';

/**
 * Installe les entrées XR.
 * @param {{ renderer: object, scene: import('three').Scene, camera: import('three').Camera,
 *   restaurant: import('three').Object3D, tablesGroup: import('three').Group, life: object,
 *   lights: object, statusPanel: object, worldPanel: object,
 *   reserveTable: (table: object) => Promise<boolean>, openTable: (table: object) => void }} deps Dépendances.
 * @returns {{ update: (dt: number, frame: XRFrame|null) => void, onStatusChange: () => void, ar: object,
 *   useBackend: (webgpu: boolean) => void, isAR: () => boolean }}
 *   Boucle XR ; `onStatusChange` remet l'ardoise à jour.
 */
export function createXRWiring(deps) {
  const { renderer, scene, camera, restaurant, tablesGroup, life, statusPanel } = deps;
  const getTables = () => tablesGroup.children.map((child) => child.userData);
  // Avant les boutons : chaque session garde le mode demandé (absent de XRSession).
  trackSessionModes(globalThis.navigator?.xr);
  const { controllers, hands, rays, sessionInit } = setupControllers(renderer, scene);

  // En VR la fiche DOM est invisible : survol → panneau 3D, gâchette → réservation directe.
  const vrInput = createVRInput({
    renderer,
    scene,
    camera,
    restaurant,
    controllers,
    hands,
    rays,
    getTables,
    isWalkable: (x, z) => life.crowd.grid.isFree(x, z),
    surfaceHeightAt,
    colliders: WALK_COLLIDERS,
    onHover: (table) => statusPanel.showTable(table),
    onSelect: async (table, source) => {
      statusPanel.showTable(table);
      if (table.status !== TABLE_STATUS.AVAILABLE) {
        playHaptic(source, 'error');
        return;
      }
      const ok = await deps.reserveTable(table);
      if (ok) statusPanel.showReserved(table);
      playHaptic(source, ok ? 'success' : 'error');
    },
  });

  const viewer = new Vector3();
  const gestures = createBodyGestures({
    renderer,
    camera,
    hands,
    controllers,
    onWave: (source) => {
      restaurant.worldToLocal(camera.getWorldPosition(viewer));
      const who = life.crowd.respondToWave(viewer);
      if (who) toast(`${who === 'doorman' ? 'Le portier' : 'L’hôtesse'} vous rend votre salut (${source}).`);
    },
  });

  // En AR le DOM overlay est actif : toucher une table ouvre la même fiche qu'à l'écran.
  const ar = setupAR({
    renderer,
    scene,
    restaurant,
    lights: deps.lights,
    getTables,
    hidden: [deps.worldPanel.object3D],
    onSelectTable: (table) => {
      statusPanel.showTable(table);
      deps.openTable(table);
    },
  });

  const board = createMenuLayer({ renderer, parent: restaurant, getTables });
  board.refresh();

  return {
    ar,
    onStatusChange: () => board.refresh(),
    isAR: () => sessionModeOf(renderer.xr.getSession()) === 'immersive-ar',
    /** Après `init()` : `webgpu` requis en session seulement si le rendu passe par WebGPU. */
    useBackend(webgpu) {
      matchSessionToBackend(sessionInit, webgpu);
      matchSessionToBackend(ar.sessionInit, webgpu);
    },
    update(dt, frame) {
      board.render();
      if (!renderer.xr.isPresenting) return;
      vrInput.update();
      gestures.update(dt, frame);
      ar.update(frame);
    },
  };
}
