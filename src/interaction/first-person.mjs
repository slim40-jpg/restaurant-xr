/**
 * @file    src/interaction/first-person.mjs
 * @brief   Visite à hauteur d'œil : glisser pour regarder, clavier pour marcher, clic au sol pour s'y rendre.
 * @author  Wassim Hajji — Logique de réservation / tests
 * @date    2026-12-18
 * @role    Traduire souris, doigt et clavier en intentions, puis déléguer le mouvement à walk-math.
 *          Aucun pointer lock : le curseur reste libre pour cliquer tables, portes et sol.
 */

import { actionFor, isEditableTarget } from './move-keys.mjs';
import { createViewMotion } from './view-motion.mjs';
import { createWalkerState, stepWalker, WALK_DEFAULTS } from './walk-math.mjs';

/** Sensibilité du glisser, en radians par pixel. */
const DRAG_SENSITIVITY = 0.0042;
/** Pas de temps maximal : un onglet en arrière-plan produirait un saut de plusieurs mètres. */
const MAX_STEP_SECONDS = 0.05;
/** Distance (m) à laquelle la marche automatique s'arrête. */
const ARRIVAL = 0.3;

/** Écart angulaire signé le plus court. */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Crée le mode visite.
 * @param {{ camera: Object, domElement: HTMLElement, colliders: Array<Object>,
 *   surfaceHeightAt: (x: number, z: number) => number|null, start?: { x?: number, z?: number, yaw?: number } }} options
 *   Caméra, élément écouteur, volumes et point d'apparition.
 * @returns {{ enable: () => void, disable: () => void, isEnabled: () => boolean, update: (dt: number) => void,
 *   goTo: (x: number, z: number) => void, place: (view: { x: number, z: number, yaw?: number, pitch?: number }) => void,
 *   state: object, dispose: () => void }} Contrôleur.
 */
export function createFirstPerson({
  camera,
  domElement,
  colliders,
  surfaceHeightAt,
  start = { x: 0, z: 6 },
}) {
  const state = createWalkerState({ x: start.x ?? 0, z: start.z ?? 0, y: 0, yaw: start.yaw ?? 0 });
  const world = {
    colliders: Array.isArray(colliders) ? colliders : [],
    surfaceHeightAt,
    defaults: WALK_DEFAULTS,
  };
  const keys = { forward: false, back: false, left: false, right: false, run: false };
  const input = { forward: 0, strafe: 0, run: false, dYaw: 0, dPitch: 0 };
  const motion = createViewMotion();
  let enabled = false;
  let pendingYaw = 0;
  let pendingPitch = 0;
  let travelled = 0;
  let previousSpeed = 0;
  let drag = null;
  let autopilot = null;

  function syncCamera(view = null) {
    camera.rotation.order = 'YXZ';
    camera.position.set(state.x, state.y + WALK_DEFAULTS.eyeHeight + (view ? view.offsetY : 0), state.z);
    camera.rotation.set(state.pitch + (view ? view.pitchOffset : 0), state.yaw, view ? view.roll : 0);
  }

  /** Place le visiteur (sol recalculé) et oriente son regard. */
  function place({ x, z, yaw = state.yaw, pitch = 0 }) {
    const height = typeof surfaceHeightAt === 'function' ? surfaceHeightAt(x, z) : null;
    Object.assign(state, { x, z, yaw, pitch, vx: 0, vz: 0, y: Number.isFinite(height) ? height : 0 });
    autopilot = null;
    syncCamera();
  }

  /** Marche automatique vers un point du sol, interrompue par le clavier ou un obstacle. */
  function goTo(x, z) {
    autopilot = { x, z, best: Infinity, stuck: 0 };
  }

  function autopilotInput(step) {
    const dx = autopilot.x - state.x;
    const dz = autopilot.z - state.z;
    const distance = Math.hypot(dx, dz);
    autopilot.stuck = distance < autopilot.best - 0.01 ? 0 : autopilot.stuck + step;
    autopilot.best = Math.min(autopilot.best, distance);
    if (distance < ARRIVAL || autopilot.stuck > 0.6) {
      autopilot = null;
      return;
    }
    const ux = dx / distance;
    const uz = dz / distance;
    const s = Math.sin(state.yaw);
    const c = Math.cos(state.yaw);
    const slow = Math.min(1, distance / 0.8);
    input.forward = -(s * ux + c * uz) * slow;
    input.strafe = (c * ux - s * uz) * slow;
    // Le regard suit doucement la direction de marche, comme quand on se dirige vers quelqu'un.
    input.dYaw += wrap(Math.atan2(-ux, -uz) - state.yaw) * Math.min(1, step * 2.5);
  }

  function update(dt) {
    if (!enabled) return;
    const raw = Number(dt);
    const step = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), MAX_STEP_SECONDS) : 0;
    if (step === 0) return;
    input.forward = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
    input.strafe = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    input.run = keys.run;
    input.dYaw = pendingYaw;
    input.dPitch = pendingPitch;
    pendingYaw = 0;
    pendingPitch = 0;
    if (input.forward || input.strafe) autopilot = null;
    else if (autopilot) autopilotInput(step);
    stepWalker(state, input, step, world);

    const speed = Math.hypot(state.vx, state.vz);
    travelled += speed * step;
    const acceleration = (speed - previousSpeed) / step;
    previousSpeed = speed;
    syncCamera(
      motion.update(step, { speed, distance: travelled, yawVelocity: input.dYaw / step, acceleration })
    );
  }

  function handleKeyDown(event) {
    if (!enabled || isEditableTarget(event.target)) return;
    if (typeof event.key === 'string' && event.key.toLowerCase() === 'm') {
      motion.setEnabled(!motion.isEnabled());
      return;
    }
    const action = actionFor(event);
    if (action === null) return;
    keys[action] = true;
    if (typeof event.code === 'string' && event.code.startsWith('Arrow')) event.preventDefault();
  }
  function handleKeyUp(event) {
    const action = actionFor(event);
    if (action !== null) keys[action] = false;
  }
  function handlePointerDown(event) {
    if (event.target !== domElement && event.target?.tagName !== 'CANVAS') return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function handlePointerMove(event) {
    if (!enabled || !drag || drag.id !== event.pointerId) return;
    // Glisser « attrape » la vue : tirer vers la droite fait regarder vers la gauche.
    pendingYaw += (event.clientX - drag.x) * DRAG_SENSITIVITY;
    pendingPitch += (event.clientY - drag.y) * DRAG_SENSITIVITY;
    drag.x = event.clientX;
    drag.y = event.clientY;
  }
  const handlePointerUp = () => (drag = null);
  const clearKeys = () => Object.keys(keys).forEach((k) => (keys[k] = false));

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', clearKeys);
  domElement.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);

  return {
    state,
    place,
    goTo,
    update,
    enable() {
      if (enabled) return;
      enabled = true;
      clearKeys();
      syncCamera();
    },
    disable() {
      enabled = false;
      clearKeys();
      autopilot = null;
      drag = null;
    },
    isEnabled: () => enabled,
    dispose() {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearKeys);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    },
  };
}
