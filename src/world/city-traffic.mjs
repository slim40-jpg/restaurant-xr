/**
 * @file    src/world/city-traffic.mjs
 * @brief   Circulation des deux rues : voitures qui passent, phares blancs devant, feux rouges derrière.
 * @author  Wassim Hajji — Monde 3D
 * @date    2026-12-22
 * @role    Une ville vue de la baie doit bouger. Douze voitures sur quatre voies, quatre maillages
 *          instanciés (caisses, vitrages, phares, feux) mis à jour juste avant leur propre rendu
 *          (`onBeforeRender`) : aucune boucle à brancher. Les feux ne brillent que le soir.
 */

import * as THREE from 'three/webgpu';
import { color } from 'three/tsl';

import { night } from '../render/time-of-day.mjs';
import { softBox } from './shapes.mjs';

/** Voies : axe, position transversale, étendue, sens de circulation. */
export const LANES = Object.freeze([
  { axis: 'z', at: -16.4, from: -34, to: 34, dir: 1 },
  { axis: 'z', at: -18.8, from: -34, to: 34, dir: -1 },
  { axis: 'x', at: 21.4, from: -21, to: 34, dir: 1 },
  { axis: 'x', at: 24.0, from: -21, to: 34, dir: -1 },
]);
export const CARS_PER_LANE = 3;
const ROAD_Y = -0.2;
const PAINTS = [0x1c2530, 0x6b1d1d, 0xd8d6d0, 0x2b2b2b, 0x274a3a, 0x8a8f94];

/** Voitures : voie, vitesse (m/s) et phase de départ, déterministes. */
export const CARS = Object.freeze(
  LANES.flatMap((lane, l) =>
    Array.from({ length: CARS_PER_LANE }, (_, i) => ({
      lane,
      speed: 8 + ((l * 3 + i * 5) % 5),
      phase: (i + l * 0.37) / CARS_PER_LANE,
      paint: PAINTS[(l * CARS_PER_LANE + i) % PAINTS.length],
    }))
  )
);

/**
 * Position et cap d'une voiture à l'instant `t`.
 * @param {{ lane: object, speed: number, phase: number }} car Voiture.
 * @param {number} t Temps (s).
 * @returns {{ x: number, z: number, yaw: number }} Centre au sol et cap (rad).
 */
export function carPose(car, t) {
  const { lane } = car;
  const length = lane.to - lane.from;
  const run = (((car.phase * length + car.speed * t) % length) + length) % length;
  const along = lane.dir > 0 ? lane.from + run : lane.to - run;
  const yaw = lane.axis === 'z' ? (lane.dir > 0 ? 0 : Math.PI) : lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  return lane.axis === 'z' ? { x: lane.at, z: along, yaw } : { x: along, z: lane.at, yaw };
}

/** Lumière additive, éteinte le jour. */
function lightMaterial(hex, strength) {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.blending = THREE.AdditiveBlending;
  material.colorNode = color(hex).mul(strength).mul(night);
  return material;
}

/**
 * Crée la circulation.
 * @returns {THREE.Group} Voitures animées.
 */
export function createTraffic() {
  const group = new THREE.Group();
  group.name = 'traffic';
  const count = CARS.length;
  const make = (geometry, material, perCar) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count * perCar);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const bodies = make(
    softBox(1.8, 0.7, 4.2),
    new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.6 }),
    1
  );
  const cabins = make(
    softBox(1.6, 0.55, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x15191d, roughness: 0.1 }),
    1
  );
  const lamp = new THREE.SphereGeometry(0.1, 8, 6);
  const heads = make(lamp, lightMaterial(0xfff1d6, 4), 2);
  const tails = make(lamp, lightMaterial(0xff2a1a, 2.5), 2);
  CARS.forEach((car, i) => bodies.setColorAt(i, new THREE.Color(car.paint)));

  const dummy = new THREE.Object3D();
  const frame = new THREE.Object3D();
  const set = (mesh, index, x, y, z) => {
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix.premultiply(frame.matrix));
  };
  function update(t) {
    CARS.forEach((car, i) => {
      const pose = carPose(car, t);
      frame.position.set(pose.x, ROAD_Y, pose.z);
      frame.rotation.set(0, pose.yaw, 0);
      frame.updateMatrix();
      set(bodies, i, 0, 0.5, 0);
      set(cabins, i, 0, 1.08, -0.25);
      [-0.62, 0.62].forEach((side, k) => {
        set(heads, i * 2 + k, side, 0.62, 2.12);
        set(tails, i * 2 + k, side, 0.66, -2.12);
      });
    });
    for (const mesh of [bodies, cabins, heads, tails]) mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  bodies.onBeforeRender = () => update(performance.now() / 1000);
  return group;
}
