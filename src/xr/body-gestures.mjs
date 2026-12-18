/**
 * @file    src/xr/body-gestures.mjs
 * @brief   Reconnaissance d'un signe de la main (« coucou ») à partir du suivi du corps WebXR.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Source par ordre de précision : `XRFrame.body` (body-tracking) → articulations des mains
 *          (hand-tracking) → poignées des manettes. Saluer le portier le fait répondre.
 */

import { Vector3 } from 'three';

/** Poignets selon l'API body-tracking (noms des articulations XRBody). */
const BODY_WRISTS = Object.freeze(['left-hand-wrist', 'right-hand-wrist']);

/**
 * Détecteur pur : main levée au-dessus de la tête et balancée latéralement.
 * @param {{ raise?: number, swings?: number, windowSeconds?: number, cooldown?: number }} [options] Réglages.
 * @returns {{ update: (dt: number, wrist: {x:number,y:number}|null, headY: number) => boolean }} Détecteur.
 */
export function createWaveDetector({ raise = -0.05, swings = 2, windowSeconds = 1.4, cooldown = 4 } = {}) {
  let lastX = null;
  let lastDir = 0;
  let reversals = [];
  let clock = 0;
  let blockedUntil = 0;

  return {
    update(dt, wrist, headY) {
      clock += dt;
      reversals = reversals.filter((t) => clock - t < windowSeconds);
      if (!wrist || wrist.y < headY + raise) {
        lastX = null;
        lastDir = 0;
        return false;
      }
      if (lastX !== null) {
        const dx = wrist.x - lastX;
        if (Math.abs(dx) > 0.004) {
          const dir = Math.sign(dx);
          if (lastDir !== 0 && dir !== lastDir) reversals.push(clock);
          lastDir = dir;
        }
      }
      lastX = wrist.x;
      if (reversals.length >= swings && clock >= blockedUntil) {
        blockedUntil = clock + cooldown;
        reversals = [];
        return true;
      }
      return false;
    },
  };
}

/**
 * Relie le détecteur aux sources XR.
 * @param {{ renderer: object, camera: import('three').Camera, hands: import('three').Object3D[],
 *   controllers: import('three').Object3D[], onWave: (source: string) => void }} deps Dépendances.
 * @returns {{ update: (dt: number, frame: XRFrame|null) => string|null }} Renvoie la source utilisée.
 */
export function createBodyGestures({ renderer, camera, hands, controllers, onWave }) {
  const detectors = [createWaveDetector(), createWaveDetector()];
  const tmp = new Vector3();

  /** Poignets en coordonnées monde, depuis la meilleure source disponible. */
  function wrists(frame) {
    const space = renderer.xr.getReferenceSpace();
    const body = frame?.body;
    if (body && space) {
      const found = BODY_WRISTS.map((name) => {
        const joint = body.get?.(name);
        const pose = joint ? frame.getPose(joint.jointSpace ?? joint, space) : null;
        return pose ? pose.transform.position : null;
      });
      if (found.some(Boolean)) return { source: 'body-tracking', points: found };
    }
    const fromObjects = (objects, pick) =>
      objects.map((o) => {
        const node = pick(o);
        if (!node || !node.visible) return null;
        node.getWorldPosition(tmp);
        return { x: tmp.x, y: tmp.y, z: tmp.z };
      });
    const handPoints = fromObjects(hands, (h) => h.joints?.wrist);
    if (handPoints.some(Boolean)) return { source: 'hand-tracking', points: handPoints };
    return { source: 'controllers', points: fromObjects(controllers, (c) => c) };
  }

  return {
    update(dt, frame) {
      if (!renderer.xr.isPresenting) return null;
      const headY = camera.getWorldPosition(tmp).y;
      const { source, points } = wrists(frame);
      points.forEach((point, i) => {
        if (detectors[i].update(dt, point, headY)) onWave(source);
      });
      return source;
    },
  };
}
