/**
 * @file    src/world/raw-bar.mjs
 * @brief   Bar à huîtres sur glace pilée et jambon ibérique posé sur son jamonero.
 * @author  Wassim Hajji — Monde 3D
 * @date    2026-12-22
 * @role    Les deux vitrines gourmandes du lieu, modelées pour être reconnues au premier regard :
 *          huîtres ouvertes (coquille, nacre, chair) et citrons sur un lit de glace pilée, vitre de
 *          protection à rail laiton ; jambon galbé au sabot noir, tranche entamée, couteau long.
 *          Les pièces répétées sont instanciées : un appel de dessin par type de pièce.
 */

import * as THREE from 'three/webgpu';

import { createBarIsland } from './bar-pieces.mjs';
import { MATERIALS as LX } from './materials.mjs';
import { roundedSlab, softBox } from './shapes.mjs';

/** Dessus du lit de glace (comptoir à 1,02 m − 0,06 de socle, lit de 12 cm). */
const ICE_TOP = 1.14;

const standard = (options) => new THREE.MeshStandardMaterial(options);
const MAT = {
  iceBed: standard({ color: 0xdfeaed, roughness: 0.4 }),
  iceChunk: standard({ color: 0xf2fafc, roughness: 0.08 }),
  shell: standard({ color: 0x5e584e, roughness: 0.9, side: THREE.DoubleSide }),
  nacre: standard({ color: 0xebe7dd, roughness: 0.2, metalness: 0.15 }),
  flesh: standard({ color: 0xc4b89c, roughness: 0.28 }),
  lemon: standard({ color: 0xf0cf3a, roughness: 0.55 }),
  guard: standard({ color: 0xdbe6e8, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false }),
  skin: standard({ color: 0x7a4626, roughness: 0.5 }),
  fat: standard({ color: 0xeadcc2, roughness: 0.5 }),
  meat: standard({ color: 0x9c2f2b, roughness: 0.42 }),
  hoof: standard({ color: 0x1b1611, roughness: 0.6 }),
  steel: standard({ color: 0xcfd4d6, roughness: 0.22, metalness: 1 }),
};

/** Solide de révolution à partir d'un profil à plat [r0, y0, r1, y1, …]. */
function lathe(flat, segments) {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) points.push(new THREE.Vector2(flat[i], flat[i + 1]));
  return new THREE.LatheGeometry(points, segments);
}

/** Coquille creuse et ovale : profil d'une coupelle, aplatie à l'instanciation. */
const SHELL = lathe([0, 0, 0.03, 0.004, 0.05, 0.013, 0.06, 0.025, 0.062, 0.031], 14);
/** Couches d'une huître ouverte : géométrie, matériau, hauteur sur la coquille, aplatissement. */
const OYSTER_LAYERS = [
  [SHELL, MAT.shell, 0, [1.35, 1, 0.9]],
  [new THREE.CircleGeometry(0.052, 14).rotateX(-Math.PI / 2), MAT.nacre, 0.026, [1.3, 1, 0.85]],
  [new THREE.SphereGeometry(0.036, 10, 6), MAT.flesh, 0.03, [1.2, 0.28, 0.75]],
];
/** Jambon : du talon arrondi (−y) au sabot (+y), galbe de la cuisse au jarret. */
const HAM = lathe(
  [
    0, -0.31, 0.07, -0.29, 0.115, -0.22, 0.135, -0.12, 0.13, -0.02, 0.105, 0.07, 0.07, 0.15, 0.045, 0.21,
    0.035, 0.26, 0.034, 0.3, 0, 0.31,
  ],
  24
);

const dummy = new THREE.Object3D();

/**
 * Instancie une géométrie aux poses données.
 * @param {THREE.BufferGeometry} geometry Géométrie partagée.
 * @param {THREE.Material} material Matériau.
 * @param {Array<{ p: number[], r?: number[], s?: number[] }>} poses Position, rotation (rad) et échelle.
 * @returns {THREE.InstancedMesh} Un seul appel de dessin pour toutes les poses.
 */
function instances(geometry, material, poses) {
  const mesh = new THREE.InstancedMesh(geometry, material, poses.length);
  poses.forEach(({ p, r = [0, 0, 0], s = [1, 1, 1] }, i) => {
    dummy.position.set(...p);
    dummy.rotation.set(...r);
    dummy.scale.set(...s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.receiveShadow = true;
  return mesh;
}

/** Générateur pseudo-aléatoire déterministe (le décor est identique à chaque visite). */
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * Bar à huîtres : comptoir de marbre, lit de glace pilée, huîtres ouvertes, citrons, vitre à rail.
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} x Abscisse du centre.
 * @param {number} z Ordonnée du centre.
 * @returns {void}
 */
export function addOysterBar(parent, x, z) {
  const counter = createBarIsland(3.0, 1.0, { top: LX.calacatta });
  counter.position.set(x, -0.06, z);
  parent.add(counter);
  const bed = new THREE.Mesh(roundedSlab(2.6, 0.7, 0.12, 0.25), MAT.iceBed);
  bed.position.set(x, ICE_TOP - 0.12, z);
  parent.add(bed);

  const rand = seeded(11);
  const chunks = Array.from({ length: 240 }, () => ({
    p: [x + (rand() - 0.5) * 2.4, ICE_TOP + rand() * 0.015, z + (rand() - 0.5) * 0.56],
    r: [rand() * 3, rand() * 3, rand() * 3],
    s: Array(3).fill(0.6 + rand() * 0.7),
  }));
  parent.add(instances(new THREE.IcosahedronGeometry(0.03, 0), MAT.iceChunk, chunks));

  const oysters = [];
  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 8; i += 1) {
      const p = [x - 1.05 + i * 0.3 + row * 0.15, ICE_TOP + 0.012, z - 0.14 + row * 0.28];
      oysters.push({ p, yaw: rand() * Math.PI * 2, tilt: (rand() - 0.5) * 0.2 });
    }
  }
  const pose = (o, dy, s) => ({ p: [o.p[0], o.p[1] + dy, o.p[2]], r: [o.tilt, o.yaw, 0], s });
  // Coquille, nacre puis chair : trois couches, un appel de dessin chacune.
  for (const [geometry, material, dy, scale] of OYSTER_LAYERS)
    parent.add(
      instances(
        geometry,
        material,
        oysters.map((o) => pose(o, dy, scale))
      )
    );
  const lemons = [-0.9, -0.3, 0.3, 0.9].map((dx) => ({ p: [x + dx, ICE_TOP + 0.005, z], r: [0, dx, 0] }));
  const dome = new THREE.SphereGeometry(0.032, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  parent.add(instances(dome, MAT.lemon, lemons));

  // Vitre de protection inclinée, tenue par un rail et deux montants laiton.
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.55), MAT.guard);
  pane.position.set(x, 1.42, z - 0.42);
  pane.rotation.x = 0.5;
  pane.userData.decorative = true;
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.84, 10), LX.brass);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(x, 1.42 + Math.cos(0.5) * 0.275, z - 0.42 - Math.sin(0.5) * 0.275);
  parent.add(pane, rail);
  [-1.38, 1.38].forEach((dx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.62, 8), LX.brass);
    post.position.set(x + dx, 1.38, z - 0.36);
    post.rotation.x = 0.5;
    parent.add(post);
  });
}

/**
 * Jambon ibérique sur jamonero : socle noyer, planche, griffe de sabot, tranche entamée, couteau.
 * Emprise : carré de 0,5 m (floor-plan.mjs, HAM_STAND).
 * @param {THREE.Group} parent Groupe porteur.
 * @param {number} x Abscisse.
 * @param {number} z Ordonnée.
 * @returns {void}
 */
export function addHamStand(parent, x, z) {
  const block = (material, w, h, d, px, py, pz) => {
    const mesh = new THREE.Mesh(softBox(w, h, d), material);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  block(LX.walnutFluted, 0.46, 0.86, 0.36, x, 0.43, z);
  block(LX.walnutFluted, 0.5, 0.05, 0.24, x, 0.885, z);
  block(LX.bronze, 0.035, 0.24, 0.05, x + 0.2, 1.03, z);

  // Axe du jambon couché à ~23° : talon sur la planche, sabot serré dans la griffe.
  const ham = new THREE.Group();
  ham.position.set(x - 0.01, 1.045, z);
  ham.rotation.z = -1.17;
  ham.scale.setScalar(0.78);
  const leg = new THREE.Mesh(HAM, MAT.skin);
  leg.scale.z = 0.82;
  leg.castShadow = true;
  const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.05, 10), MAT.hoof);
  hoof.position.y = 0.325;
  // Tranche entamée sur le dessus : liseré de gras, chair rouge.
  const face = (material, radius, depth) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), material);
    disc.rotation.y = -Math.PI / 2;
    disc.scale.set(1, 1.5, 1);
    disc.position.set(-depth, -0.1, 0);
    return disc;
  };
  ham.add(leg, hoof, face(MAT.fat, 0.072, 0.137), face(MAT.meat, 0.062, 0.139));
  parent.add(ham);
  block(MAT.steel, 0.3, 0.004, 0.025, x - 0.02, 0.913, z + 0.09);
}
