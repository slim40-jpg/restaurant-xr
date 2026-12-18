/**
 * @file    src/world/people/person.mjs
 * @brief   Assemble un personnage articulé (hanches, buste, cou, tête, bras, jambes) et ses objets.
 * @author  Slim Selmi — Développement 3D / WebXR
 * @date    2026-12-18
 * @role    Fabrique de personnages : le squelette est fait de groupes Three.js, animés par
 *          `poses.mjs`. Le personnage regarde vers +Z, sa gauche est en +X.
 */

import * as THREE from 'three';

import {
  boxGeo,
  capsule,
  cylinder,
  faceParts,
  hairParts,
  hatParts,
  part,
  segment,
  sphere,
  torsoGeometry,
} from './body-parts.mjs';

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
  const g = new THREE.Group();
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
 * Crée un personnage.
 * @param {ReturnType<import('./appearance.mjs').generateAppearance>} look Apparence tirée.
 * @returns {{ root: THREE.Group, joints: Record<string, THREE.Group>, look: object,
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
  j.shoulderL = joint('shoulderL', j.spine, S.shoulderX * b, S.shoulderY, 0);
  j.shoulderR = joint('shoulderR', j.spine, -S.shoulderX * b, S.shoulderY, 0);
  j.elbowL = joint('elbowL', j.shoulderL, 0, -S.upperArm, 0);
  j.elbowR = joint('elbowR', j.shoulderR, 0, -S.upperArm, 0);
  j.wristL = joint('wristL', j.elbowL, 0, -S.forearm, 0);
  j.wristR = joint('wristR', j.elbowR, 0, -S.forearm, 0);
  j.hipL = joint('hipL', j.hips, S.hipX * b, -0.04, 0);
  j.hipR = joint('hipR', j.hips, -S.hipX * b, -0.04, 0);
  j.kneeL = joint('kneeL', j.hipL, 0, -S.thigh, 0);
  j.kneeR = joint('kneeR', j.hipR, 0, -S.thigh, 0);

  const top = look.vest ?? look.top;
  const shirt = look.vest ? look.top : top;
  const legColor = look.skirt ? look.skin : look.bottom;

  // Bassin, jupe, tablier ou manteau.
  const pelvis = [part(sphere(0.17), look.bottom, { p: [0, 0.02, 0], s: [b, 0.55, 0.68 * b] })];
  if (look.skirt)
    pelvis.push(part(cylinder(0.16 * b, 0.27 * b, 0.42), look.bottom, { p: [0, -0.18, 0], s: [1, 1, 0.75] }));
  if (look.apron) pelvis.push(part(boxGeo(0.34 * b, 0.66, 0.015), look.apron, { p: [0, -0.3, 0.125 * b] }));
  if (look.coat)
    pelvis.push(part(cylinder(0.18 * b, 0.25 * b, 0.6), top, { p: [0, -0.26, 0], s: [1, 1, 0.75] }));
  j.hips.add(segment(pelvis));

  // Buste, col et cravate.
  const torso = [part(torsoGeometry(b), top, { s: [1, 1, 0.64] })];
  torso.push(
    part(new THREE.ConeGeometry(0.06, 0.08, 3), shirt, {
      p: [0, 0.43, 0.085 * b],
      r: [Math.PI, 0, 0],
      s: [1, 1, 0.3],
    })
  );
  if (look.tie) torso.push(part(boxGeo(0.04, 0.26, 0.012), look.tie, { p: [0, 0.3, 0.118 * b] }));
  if (look.apron && look.role !== 'waiter')
    torso.push(part(boxGeo(0.3 * b, 0.3, 0.012), look.apron, { p: [0, 0.2, 0.112 * b] }));
  j.spine.add(segment(torso, true));

  j.neck.add(segment([part(cylinder(0.045, 0.05, 0.1, 10), look.skin, { p: [0, 0.04, 0] })]));
  const head = [part(sphere(0.105, 18, 14), look.skin, { p: [0, 0.11, 0], s: [0.92, 1.12, 1] })];
  head.push(...faceParts(look), ...hairParts(look.hairStyle, look.hair), ...hatParts(look.hat, top));
  j.head.add(segment(head, true));

  // Bras : manche longue, courte ou retroussée.
  const forearmColor = look.sleeves === 'long' ? shirt : look.skin;
  [
    ['L', 1],
    ['R', -1],
  ].forEach(([side]) => {
    j[`shoulder${side}`].add(segment([part(capsule(0.046 * b, 0.19), shirt, { p: [0, -0.14, 0] })]));
    const fore = [part(capsule(0.038 * b, 0.17), forearmColor, { p: [0, -0.125, 0] })];
    if (look.sleeves === 'rolled')
      fore.push(part(cylinder(0.046 * b, 0.046 * b, 0.05, 10), shirt, { p: [0, -0.02, 0] }));
    j[`elbow${side}`].add(segment(fore));
    j[`wrist${side}`].add(
      segment([part(sphere(0.042, 10, 8), look.skin, { p: [0, -0.045, 0.004], s: [0.78, 1.15, 0.52] })])
    );
    j[`hip${side}`].add(segment([part(capsule(0.066 * b, 0.28), legColor, { p: [0, -0.21, 0] })], true));
    j[`knee${side}`].add(
      segment([
        part(capsule(0.05 * b, 0.3), legColor, { p: [0, -0.2, 0] }),
        part(sphere(0.1, 10, 8), look.shoes, { p: [0, -0.4, 0.045], s: [0.5, 0.36, 1.25] }),
      ])
    );
  });

  return { root, joints: j, look, props: createHandProps(j) };
}
