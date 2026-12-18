/**
 * @file    src/world/plants.mjs
 * @brief   Plantes réalistes : figuier lyre, olivier et boule de buis, en feuilles instanciées.
 * @author  Wassim Hajji (assisté par Claude)
 * @date    2026-12-18
 * @role    Remplace les sphères et icosaèdres par de vraies feuilles (nervure pliée, courbure,
 *          teintes variées), posées sur des pots tournés en céramique émaillée ou en laiton.
 */

import * as THREE from 'three/webgpu';

import { createRng } from './people/rng.mjs';
import { MATERIALS as LX } from './materials.mjs';

/** Matières des pots et du feuillage. */
const MAT = {
  ceramic: new THREE.MeshPhysicalMaterial({ color: 0x1f3d33, roughness: 0.22, clearcoat: 0.8 }),
  sand: new THREE.MeshPhysicalMaterial({ color: 0xb59f82, roughness: 0.55, clearcoat: 0.3 }),
  brass: LX.brassSatin,
  soil: new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 1 }),
  bark: new THREE.MeshStandardMaterial({ color: 0x5b4a3a, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide }),
};

/**
 * Feuille pliée sur sa nervure et recourbée vers l'arrière. Base à l'origine, pointe vers +Y.
 * @param {number} length Longueur.
 * @param {number} width Largeur maximale.
 * @returns {THREE.BufferGeometry} Géométrie de feuille.
 */
function leafGeometry(length, width) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.62, length * 0.12, width * 0.58, length * 0.78, 0, length);
  s.bezierCurveTo(-width * 0.58, length * 0.78, -width * 0.62, length * 0.12, 0, 0);
  const geometry = new THREE.ShapeGeometry(s, 8);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const t = pos.getY(i) / length;
    pos.setZ(i, Math.abs(x) * 0.45 + t * t * length * 0.3);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const LEAVES = {
  fiddle: leafGeometry(0.3, 0.2),
  olive: leafGeometry(0.075, 0.018),
  box: leafGeometry(0.05, 0.03),
};

/** Profil tourné d'un pot : pied, panse, lèvre roulée. */
// Rayon, hauteur : pied, panse, lèvre roulée (par paires).
const POT_PROFILE = [
  0, 0, 0.15, 0, 0.17, 0.02, 0.22, 0.16, 0.245, 0.33, 0.24, 0.42, 0.265, 0.435, 0.262, 0.46, 0.225, 0.455,
];
const POT_GEO = new THREE.LatheGeometry(
  POT_PROFILE.filter((_, i) => i % 2 === 0).map((r, i) => new THREE.Vector2(r, POT_PROFILE[i * 2 + 1])),
  40
);
const SOIL_GEO = new THREE.CircleGeometry(0.225, 24).rotateX(-Math.PI / 2);

const UP = new THREE.Vector3(0, 1, 0);

/** Remplit un nuage de feuilles instanciées : `leaves` = { p: position, d: direction, s: échelle }, teinte `base` variée. */
function addLeaves(group, geometry, leaves, base, rng) {
  const mesh = new THREE.InstancedMesh(geometry, MAT.leaf, leaves.length);
  const dummy = new THREE.Object3D();
  const roll = new THREE.Quaternion();
  const color = new THREE.Color();
  leaves.forEach(({ p, d, s }, i) => {
    dummy.position.copy(p);
    dummy.quaternion.setFromUnitVectors(UP, d.normalize());
    roll.setFromAxisAngle(d, rng() * Math.PI * 2);
    dummy.quaternion.premultiply(roll);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.copy(base).offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.12, (rng() - 0.5) * 0.12);
    mesh.setColorAt(i, color);
  });
  mesh.castShadow = true;
  group.add(mesh);
}

/** Tronc ou branche en tube effilé le long de points. */
function addStem(group, points, radius) {
  const curve = new THREE.CatmullRomCurve3(points);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 6, false), MAT.bark);
  stem.castShadow = true;
  group.add(stem);
  return curve;
}

/** Direction aléatoire, inclinée de `rise` vers le haut. */
function outward(rng, rise) {
  const a = rng() * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a), rise + (rng() - 0.5) * 0.5, Math.sin(a));
}

/** Figuier lyre : tronc élancé, grandes feuilles portées sur le haut. */
function fiddle(group, rng, top) {
  const trunk = addStem(
    group,
    [
      new THREE.Vector3(0, top, 0),
      new THREE.Vector3(0.04, top + 0.6, 0.02),
      new THREE.Vector3(-0.02, top + 1.3, 0),
    ],
    0.022
  );
  const leaves = [];
  for (let i = 0; i < 46; i += 1) {
    const t = 0.25 + (i / 46) * 0.75;
    const d = outward(rng, 0.6 + t * 0.8);
    leaves.push({ p: trunk.getPoint(t).add(d.clone().multiplyScalar(0.03)), d, s: 0.7 + rng() * 0.5 });
  }
  addLeaves(group, LEAVES.fiddle, leaves, new THREE.Color(0x2f5a2a), rng);
}

/** Olivier : tronc noueux en Y, houppier de petites feuilles argentées. */
function olive(group, rng, top) {
  const heads = [
    [0.22, top + 1.25, 0.05],
    [-0.18, top + 1.35, -0.06],
    [0.02, top + 1.55, 0.12],
  ];
  heads.forEach(([x, y, z]) => {
    addStem(
      group,
      [
        new THREE.Vector3(0, top, 0),
        new THREE.Vector3(x * 0.3, top + 0.5, z * 0.3),
        new THREE.Vector3(x, y, z),
      ],
      0.02
    );
  });
  const leaves = [];
  heads.forEach(([x, y, z]) => {
    for (let i = 0; i < 170; i += 1) {
      const d = outward(rng, (rng() - 0.3) * 1.6);
      const r = 0.12 + rng() * 0.22;
      leaves.push({
        p: new THREE.Vector3(x, y, z).addScaledVector(d.clone().normalize(), r),
        d,
        s: 0.8 + rng() * 0.5,
      });
    }
  });
  addLeaves(group, LEAVES.olive, leaves, new THREE.Color(0x6c7c55), rng);
}

/** Boule de buis taillée : coque de petites feuilles sur un cœur sombre. */
function boxwood(group, rng, top) {
  const radius = 0.3;
  const centre = new THREE.Vector3(0, top + radius * 0.92, 0);
  const core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.93, 18, 14), MAT.soil);
  core.position.copy(centre);
  group.add(core);
  const leaves = [];
  for (let i = 0; i < 520; i += 1) {
    const n = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    const d = n.clone().add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.8));
    leaves.push({
      p: centre.clone().addScaledVector(n, radius * (0.9 + rng() * 0.08)),
      d,
      s: 0.9 + rng() * 0.6,
    });
  }
  addLeaves(group, LEAVES.box, leaves, new THREE.Color(0x2e4f25), rng);
}

/**
 * Crée une plante en pot posée à l'origine.
 * @param {{ kind?: 'fiddle'|'olive'|'boxwood', scale?: number, seed?: number,
 *   pot?: 'ceramic'|'sand'|'brass' }} [options] Espèce, échelle, graine, finition du pot.
 * @returns {THREE.Group} Plante complète.
 */
export function createPottedPlant({ kind = 'fiddle', scale = 1, seed = 1, pot = 'ceramic' } = {}) {
  const group = new THREE.Group();
  group.name = `plant-${kind}`;
  const rng = createRng(seed * 7919 + kind.length);
  const vessel = new THREE.Mesh(POT_GEO, MAT[pot] ?? MAT.ceramic);
  vessel.castShadow = true;
  vessel.receiveShadow = true;
  const soil = new THREE.Mesh(SOIL_GEO, MAT.soil);
  soil.position.y = 0.43;
  group.add(vessel, soil);
  if (kind === 'olive') olive(group, rng, 0.42);
  else if (kind === 'boxwood') boxwood(group, rng, 0.42);
  else fiddle(group, rng, 0.42);
  group.scale.setScalar(scale);
  return group;
}
