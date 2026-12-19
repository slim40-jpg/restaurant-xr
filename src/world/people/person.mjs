/**
 * @file    src/world/people/person.mjs
 * @brief   Assemble un personnage : squelette d'os, corps continu en un maillage, objets tenus en main.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Fabrique de personnages : les os sont animés par `poses.mjs`, le corps (body-shape,
 *          head-shape) se déforme avec eux. Le personnage regarde vers +Z, sa gauche est en +X.
 */

import * as THREE from 'three';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { BODY_BOUNDS, bodyParts } from './body-shape.mjs';
import { headParts } from './head-shape.mjs';
import { BONES, PEOPLE_MATERIAL } from './loft.mjs';
import { isFeminine } from './outfit.mjs';

const cylinder = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sphere = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Longueurs du squelette en mètres, pour une taille de référence de 1,75 m. */
export const SKELETON = Object.freeze({
  hipHeight: 0.9,
  spine: 0.08,
  neck: 0.46,
  head: 0.07,
  shoulderX: 0.19,
  shoulderY: 0.41,
  upperArm: 0.28,
  forearm: 0.25,
  hipX: 0.095,
  thigh: 0.42,
  shin: 0.42,
});

const joint = (name, parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Bone();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};

/** Objets tenus en main, masqués par défaut : verre de vin (gauche), fourchette (droite), plateau. */
function createHandProps(joints) {
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdfe9ee,
    transparent: true,
    opacity: 0.5,
    roughness: 0.1,
  });
  const wineMat = new THREE.MeshStandardMaterial({ color: 0x5a0f1c, roughness: 0.3 });
  const glass = new THREE.Group();
  glass.add(new THREE.Mesh(cylinder(0.003, 0.003, 0.08, 6), glassMat));
  const bowl = new THREE.Mesh(cylinder(0.034, 0.022, 0.07, 10), glassMat);
  bowl.position.y = 0.075;
  const wine = new THREE.Mesh(cylinder(0.026, 0.02, 0.03, 10), wineMat);
  wine.position.y = 0.062;
  glass.add(bowl, wine);
  glass.position.set(0, -0.07, 0.04);
  glass.rotation.x = Math.PI / 2;
  glass.visible = false;
  joints.wristL.add(glass);

  const fork = new THREE.Mesh(
    boxGeo(0.008, 0.16, 0.004),
    new THREE.MeshStandardMaterial({ color: 0xc8c8cc, metalness: 0.9, roughness: 0.25 })
  );
  fork.position.set(0, -0.06, 0.05);
  fork.rotation.x = Math.PI / 2 - 0.4;
  fork.visible = false;
  joints.wristR.add(fork);

  const tray = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.6, roughness: 0.35 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf1e8da, roughness: 0.4 });
  const foodMat = new THREE.MeshStandardMaterial({ color: 0xc98a2e, roughness: 0.8 });
  tray.add(new THREE.Mesh(cylinder(0.2, 0.2, 0.012, 20), trayMat));
  [
    [-0.08, 0.02],
    [0.08, -0.03],
  ].forEach(([x, z]) => {
    const plate = new THREE.Mesh(cylinder(0.075, 0.06, 0.014, 14), plateMat);
    plate.position.set(x, 0.013, z);
    const food = new THREE.Mesh(sphere(0.04, 8, 6), foodMat);
    food.scale.y = 0.45;
    food.position.set(x, 0.03, z);
    tray.add(plate, food);
  });
  tray.position.set(0, -0.06, 0.06);
  tray.rotation.x = Math.PI / 2;
  tray.visible = false;
  joints.wristL.add(tray);

  return { glass, fork, tray };
}

/**
 * Crée un personnage : un squelette d'os pilotés par `poses.mjs` et un corps continu, peint et
 * pondéré, en un seul maillage (un appel de dessin par personne).
 * @param {ReturnType<import('./appearance.mjs').generateAppearance>} look Apparence tirée.
 * @returns {{ root: THREE.Group, joints: Record<string, THREE.Bone>, look: object, body: THREE.SkinnedMesh,
 *   props: { glass: THREE.Object3D, fork: THREE.Object3D, tray: THREE.Object3D } }} Personnage.
 */
export function createPerson(look) {
  const S = SKELETON;
  const b = look.build;
  const root = new THREE.Group();
  root.name = `person-${look.role}`;
  root.userData.isPerson = true;
  root.scale.setScalar(look.height);

  const j = {};
  j.hips = joint('hips', root, 0, S.hipHeight, 0);
  j.spine = joint('spine', j.hips, 0, S.spine, 0);
  j.neck = joint('neck', j.spine, 0, S.neck, 0);
  j.head = joint('head', j.neck, 0, S.head, 0);
  const shoulderX = S.shoulderX * b * (isFeminine(look) ? 0.93 : 1);
  j.shoulderL = joint('shoulderL', j.spine, shoulderX, S.shoulderY, 0);
  j.shoulderR = joint('shoulderR', j.spine, -shoulderX, S.shoulderY, 0);
  j.elbowL = joint('elbowL', j.shoulderL, 0, -S.upperArm, 0);
  j.elbowR = joint('elbowR', j.shoulderR, 0, -S.upperArm, 0);
  j.wristL = joint('wristL', j.elbowL, 0, -S.forearm, 0);
  j.wristR = joint('wristR', j.elbowR, 0, -S.forearm, 0);
  j.hipL = joint('hipL', j.hips, S.hipX * b, -0.04, 0);
  j.hipR = joint('hipR', j.hips, -S.hipX * b, -0.04, 0);
  j.kneeL = joint('kneeL', j.hipL, 0, -S.thigh, 0);
  j.kneeR = joint('kneeR', j.hipR, 0, -S.thigh, 0);

  const geometry = mergeGeometries([...bodyParts(look), ...headParts(look)], false);
  const body = new THREE.SkinnedMesh(geometry, PEOPLE_MATERIAL);
  body.name = 'body';
  body.castShadow = true;
  body.userData.isPersonPart = true;
  // Le corps n'est pas cliquable : le rayon traverse vers la table (et évite la peau au CPU).
  body.raycast = () => {};
  root.add(body);
  root.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(BONES.map((name) => j[name])));
  geometry.boundingSphere = BODY_BOUNDS.clone();
  body.boundingSphere = BODY_BOUNDS.clone();

  return { root, joints: j, look, body, props: createHandProps(j) };
}
