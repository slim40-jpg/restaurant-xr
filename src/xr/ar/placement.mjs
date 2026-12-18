/**
 * @file    src/xr/ar/placement.mjs
 * @brief   Pose de la maquette en AR : hit-test continu, puis ancre WebXR suivie à chaque image.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Le restaurant n'est pas posé « une fois » : sa pose est relue depuis l'ancre à chaque
 *          image (`frame.trackedAnchors`), donc il reste collé à la table quand le suivi se corrige.
 */

import * as THREE from 'three/webgpu';

const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

/**
 * Crée le module de placement.
 * @param {{ scene: THREE.Scene, target: THREE.Object3D }} options Scène (réticule) et objet à poser.
 * @returns {object} `start(session)`, `update(frame, space)`, `place()`, `reset()`, `stop()`, `placed`.
 */
export function createPlacement({ scene, target }) {
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.9 })
  );
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);

  let hitSource = null;
  let lastHit = null;
  let anchor = null;
  let placed = false;
  let mode = 'none';

  /** Applique une pose XR à l'objet : position + seul lacet (la maquette reste horizontale). */
  function applyPose(transform) {
    const { position: p, orientation: o } = transform;
    target.position.set(p.x, p.y, p.z);
    tmpQuat.set(o.x, o.y, o.z, o.w);
    tmpEuler.setFromQuaternion(tmpQuat, 'YXZ');
    target.rotation.set(0, tmpEuler.y, 0);
  }

  return {
    reticle,
    get placed() {
      return placed;
    },
    /** `anchor` (suivi en continu), `hit-test` (pose figée) ou `none`. */
    get mode() {
      return mode;
    },

    async start(session) {
      const viewer = await session.requestReferenceSpace('viewer');
      hitSource = await session.requestHitTestSource({ space: viewer });
    },

    update(frame, space) {
      if (!frame || !space) return;
      if (!placed && hitSource) {
        const hits = frame.getHitTestResults(hitSource);
        lastHit = hits[0] ?? null;
        const pose = lastHit?.getPose(space);
        reticle.visible = Boolean(pose);
        if (pose) reticle.matrix.fromArray(pose.transform.matrix);
      }
      if (placed && anchor && frame.trackedAnchors?.has(anchor)) {
        const pose = frame.getPose(anchor.anchorSpace, space);
        if (pose) applyPose(pose.transform);
      }
    },

    async place() {
      if (!lastHit || placed) return false;
      placed = true;
      reticle.visible = false;
      const pose = new THREE.Matrix4().fromArray(reticle.matrix.elements);
      target.position.setFromMatrixPosition(pose);
      tmpEuler.setFromRotationMatrix(pose, 'YXZ');
      target.rotation.set(0, tmpEuler.y, 0);
      mode = 'hit-test';
      if (typeof lastHit.createAnchor === 'function') {
        try {
          anchor = await lastHit.createAnchor();
          mode = 'anchor';
        } catch (error) {
          console.warn('[AR] Ancre refusée, pose figée conservée :', error.message);
        }
      }
      return true;
    },

    reset() {
      anchor?.delete?.();
      anchor = null;
      placed = false;
      mode = 'none';
    },

    stop() {
      this.reset();
      hitSource?.cancel();
      hitSource = null;
      lastHit = null;
      reticle.visible = false;
    },
  };
}
