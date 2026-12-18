/**
 * @file    src/xr/ar/planes.mjs
 * @brief   Visualisation des plans détectés (WebXR plane-detection) : sol en vert, tables en ambre.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Montre à l'utilisateur où la maquette peut être posée ; les polygones sont reconstruits
 *          seulement quand `plane.lastChangedTime` change, et retirés quand le plan disparaît.
 */

import * as THREE from 'three/webgpu';

/**
 * Construit une géométrie plate à partir du polygone d'un plan (points dans le repère du plan, y = 0).
 * @param {Array<{ x: number, z: number }>} polygon Sommets du contour.
 * @returns {THREE.BufferGeometry} Géométrie triangulée dans le plan XZ.
 */
export function polygonGeometry(polygon) {
  const shape = new THREE.Shape(polygon.map((p) => new THREE.Vector2(p.x, -p.z)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/**
 * Crée le visualiseur de plans.
 * @param {{ scene: THREE.Scene }} options Scène recevant les maillages.
 * @returns {{ update: (frame: XRFrame, space: XRReferenceSpace) => number, setVisible: (v: boolean) => void,
 *   clear: () => void }} Visualiseur ; `update` renvoie le nombre de plans suivis.
 */
export function createPlaneVisualizer({ scene }) {
  const group = new THREE.Group();
  group.name = 'xr-planes';
  scene.add(group);
  const meshes = new Map();
  const materials = {
    horizontal: new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
    vertical: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    }),
  };

  return {
    update(frame, space) {
      const planes = frame?.detectedPlanes;
      if (!planes || !space) return 0;
      for (const [plane, entry] of meshes) {
        if (!planes.has(plane)) {
          entry.mesh.geometry.dispose();
          group.remove(entry.mesh);
          meshes.delete(plane);
        }
      }
      planes.forEach((plane) => {
        let entry = meshes.get(plane);
        if (!entry || entry.changed !== plane.lastChangedTime) {
          if (entry) entry.mesh.geometry.dispose();
          const material = plane.orientation === 'vertical' ? materials.vertical : materials.horizontal;
          const mesh = entry?.mesh ?? new THREE.Mesh(undefined, material);
          mesh.geometry = polygonGeometry(plane.polygon);
          mesh.matrixAutoUpdate = false;
          if (!entry) group.add(mesh);
          entry = { mesh, changed: plane.lastChangedTime };
          meshes.set(plane, entry);
        }
        const pose = frame.getPose(plane.planeSpace, space);
        entry.mesh.visible = Boolean(pose);
        if (pose) entry.mesh.matrix.fromArray(pose.transform.matrix);
      });
      return meshes.size;
    },
    setVisible(visible) {
      group.visible = visible;
    },
    clear() {
      meshes.forEach(({ mesh }) => mesh.geometry.dispose());
      meshes.clear();
      group.clear();
    },
  };
}
